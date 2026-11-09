import { idbGet, idbKeys, idbDelete, idbGetAll, idbAtomicUpdate } from './idb';
import { inferenceFetch, settleInferenceResponse } from './inferenceBroker';
import { newActionId } from './requestTrace';
import { withPriority, RESOURCES, type WorkPriority } from './knowing/workPriority';

// ── Semantic search over the archive ─────────────────────────────────────────
// Each record's PROMPT is embedded once and cached forever at emb:<id>; searches
// embed only the query and rank by cosine entirely in the browser.
//
// v3.9.5 — TWO BACKENDS.
//   'local'  — all-MiniLM-L6-v2 running in this browser via transformers.js.
//              384 dims. No key, no per-query cost, nothing leaves the machine
//              after the one-time model download.
//   'openai' — text-embedding-3-small, 512 dims. Needs an OpenAI key; indexing a
//              3,000-record archive costs about half a cent.
//
// ⚠️ VECTORS FROM DIFFERENT MODELS ARE NOT COMPARABLE. A cosine between a
// 384-dim MiniLM vector and a 512-dim OpenAI one is meaningless even before the
// length mismatch — the coordinate spaces are unrelated. So every cached vector
// now records WHICH backend produced it, ranking ignores vectors from any other
// backend, and switching backends re-indexes rather than silently returning
// nonsense rankings. Legacy bare-array records predate this and are treated as
// OpenAI, which is what they are.

export type EmbedBackend = 'local' | 'openai';

const BACKEND_KEY = 'grok_embed_backend';
const OPENAI_MODEL = 'text-embedding-3-small';
const OPENAI_DIMS = 512;
/** Small, fast, and good at short prompt-like text. ~23 MB quantized. */
export const LOCAL_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';

export function getEmbedBackend(): EmbedBackend {
  try {
    const v = localStorage.getItem(BACKEND_KEY);
    return v === 'openai' ? 'openai' : 'local';
  } catch { return 'local'; }
}
export function setEmbedBackend(b: EmbedBackend) {
  try { localStorage.setItem(BACKEND_KEY, b); } catch { /* private mode */ }
}

/* ── v6.8.6.5 Gate 3 (E01/E02) — one record per archive entry, one vector per VECTOR SPACE ──────────────────────────
   `emb:<id>` (same key, so backup, export and Gallery deletion are unchanged) now holds every space's vector side by
   side: `{ s: { "<backend>/<model>/<dims>": { v, h } } }`. Switching backends keeps the other space's work, so returning
   to it costs nothing (E01). `h` fingerprints the exact embedded input: an edited prompt no longer matches, so its old
   vector is never reused, and an in-flight result for the old text can never pass as current (E02). Legacy records
   (a bare array = OpenAI, or `{v, m}`) are read in place and carry no fingerprint ("legacy, unverified"); the Gallery's
   save handler drops them when a prompt changes. Nothing is rewritten or re-embedded in bulk. */
export interface SpaceVec { v: number[]; /** fingerprint of the embedded input; absent = legacy, unverified */ h?: string }
export interface StoredVecs { s: Record<string, SpaceVec> }

export const SPACES: Record<EmbedBackend, string> = { local: `local/${'Xenova/all-MiniLM-L6-v2'}/384`, openai: 'openai/text-embedding-3-small/512' };
export const spaceOf = (b: EmbedBackend): string => SPACES[b];

/** FNV-1a over the exact input (plus its length). Identity of the text embedded, not a security hash. */
export function inputFingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16).padStart(8, '0')}:${text.length}`;
}
/** The text actually embedded for a record. */
export const embeddedInput = (prompt: string | undefined): string => (prompt ?? '').slice(0, 2000);

export function parseStored(raw: unknown): StoredVecs | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    // Legacy: a bare array, written before backends existed. Those are OpenAI.
    if (Array.isArray(parsed)) return { s: { [SPACES.openai]: { v: parsed as number[] } } };
    if (parsed && parsed.s && typeof parsed.s === 'object') return parsed as StoredVecs;
    if (parsed && Array.isArray(parsed.v)) return { s: { [SPACES[(parsed.m === 'local' ? 'local' : 'openai') as EmbedBackend]]: { v: parsed.v as number[] } } };
  } catch { /* corrupt entry — treated as missing */ }
  return null;
}
/** The vector for this space, if it was made from exactly this input (or is a legacy vector with no fingerprint). */
export function usableVector(stored: StoredVecs | null, space: string, input: string | null): number[] | null {
  const sv = stored?.s[space];
  if (!sv || !Array.isArray(sv.v)) return null;
  if (input !== null && sv.h !== undefined && sv.h !== inputFingerprint(input)) return null;
  return sv.v;
}

/** Test seam: replace the embedding call (fixtures only). */
type EmbedFn = (inputs: string[], backend: EmbedBackend, apiKey: string, onStatus?: (m: string) => void, signal?: AbortSignal) => Promise<number[][]>;
let embedOverride: EmbedFn | null = null;
export function setEmbedderForTests(fn: EmbedFn | null): void { embedOverride = fn; }

// ── Local backend ────────────────────────────────────────────────────────────

type Extractor = (text: string | string[], opts: { pooling: 'mean'; normalize: boolean })
  => Promise<{ tolist: () => number[] | number[][] }>;

let extractorPromise: Promise<Extractor> | null = null;

/**
 * Loads the model on first use. The import is DYNAMIC so transformers.js (~9 MB)
 * never enters the main bundle — someone who only uses cloud embeddings, or who
 * never opens semantic search, downloads none of it.
 *
 * ⚠️ FIRST RUN FETCHES WEIGHTS over the network from the Hugging Face CDN
 * (~23 MB, cached by the browser afterwards). "Local" here means every
 * subsequent embedding is computed on this machine and no prompt text ever
 * leaves it — not that the first load is offline. Say so plainly in the UI.
 *
 * v5.1.9 — transformers.js v4 needs an explicit browser env (no node backends,
 * wasm not webgpu-by-default) or the pipeline hangs / throws on a missing
 * onnxruntime-node import that Vite cannot serve.
 */
async function getExtractor(onStatus?: (m: string) => void): Promise<Extractor> {
  if (!extractorPromise) {
    onStatus?.('Loading the local model (one-time download, ~23 MB)…');
    extractorPromise = (async () => {
      const tf = await import('@huggingface/transformers');
      const env = tf.env;
      // Browser-only: never try the node ORT package, and don't look for
      // models next to the app (we always fetch Xenova's from the Hub).
      env.allowLocalModels = false;
      env.allowRemoteModels = true;
      env.useBrowserCache = true;
      if (env.backends?.onnx?.wasm) {
        // wasm is the portable path. WebGPU is faster when it works and silent
        // when it doesn't — pin wasm so a GPU-less session still embeds.
        env.backends.onnx.wasm.numThreads = 1;
      }
      onStatus?.('Downloading weights from Hugging Face…');
      const pipe = await tf.pipeline('feature-extraction', LOCAL_MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (ev: { status?: string; file?: string; progress?: number }) => {
          if (!onStatus) return;
          if (ev.status === 'progress' && typeof ev.progress === 'number') {
            onStatus(`Downloading ${ev.file ?? 'model'}… ${Math.round(ev.progress)}%`);
          } else if (ev.status === 'ready') {
            onStatus('Model ready — embedding on this machine');
          }
        },
      } as Parameters<typeof tf.pipeline>[2]);
      return pipe as unknown as Extractor;
    })().catch(err => {
      // Never cache a failed load, or one offline moment poisons the session.
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
}

function asRows(out: { tolist: () => number[] | number[][] }, n: number): number[][] {
  const raw = out.tolist();
  if (n === 1) {
    // A single input can return a 1-d vector or a nested [[...]].
    if (Array.isArray(raw[0])) return raw as number[][];
    return [raw as number[]];
  }
  return raw as number[][];
}

async function embedLocal(inputs: string[], onStatus?: (m: string) => void): Promise<number[][]> {
  const extractor = await getExtractor(onStatus);
  const out = await extractor(inputs.length === 1 ? inputs[0] : inputs, { pooling: 'mean', normalize: true });
  const rows = asRows(out, inputs.length);
  if (rows.length !== inputs.length) {
    throw new Error(`Local embedder returned ${rows.length} vector(s) for ${inputs.length} input(s)`);
  }
  return rows;
}

// ── OpenAI backend ───────────────────────────────────────────────────────────

async function embedOpenAI(apiKey: string, inputs: string[], signal?: AbortSignal): Promise<number[][]> {
  if (!apiKey) throw new Error('Cloud embeddings need an OpenAI key — or switch to the local model in Account.');
  const inputChars = inputs.reduce((n, text) => n + text.length, 0);
  const estimatedTokens = Math.max(1, Math.ceil(inputChars / 4));
  const estimatedUsd = estimatedTokens * 0.02 / 1_000_000;
  const res = await inferenceFetch({
    actionId: newActionId('openai-embedding'), surface: 'Semantic Search · OpenAI Embeddings', provider: 'openai',
    model: OPENAI_MODEL, endpoint: '/openai/v1/embeddings', kind: 'embedding', estimatedCostUsd: estimatedUsd,
    context: [{ source: 'Embedding inputs', chars: inputChars, items: inputs.length }],
  }, '/openai/v1/embeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: OPENAI_MODEL, input: inputs, dimensions: OPENAI_DIMS }),
    /* v6.8.6.5 E03: a superseded search can stop a request not yet sent; an abort after dispatch does not prove it was unbilled. */
    ...(signal ? { signal } : {}),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Embeddings ${res.status}: ${t.slice(0, 180)}`);
  }
  const data = await res.json() as { data: Array<{ index: number; embedding: number[] }>; usage?: { prompt_tokens?: number; total_tokens?: number } };
  const inputTokens = Number(data.usage?.prompt_tokens ?? data.usage?.total_tokens ?? estimatedTokens);
  settleInferenceResponse(res, {
    inputTokens, usd: Math.max(0, inputTokens) * 0.02 / 1_000_000, confidence: 'derived',
    source: 'OpenAI embeddings usage × text-embedding-3-small list price', pricingAsOf: '2026-09-08', estimatedUsd,
  });
  const out: number[][] = new Array(inputs.length);
  for (const d of data.data) out[d.index] = d.embedding;
  if (out.some(v => !v)) throw new Error('OpenAI embeddings response was missing one or more vectors.');
  return out;
}

async function embed(
  inputs: string[],
  backend: EmbedBackend,
  apiKey: string,
  onStatus?: (m: string) => void,
  signal?: AbortSignal,
  priority: WorkPriority = 'interactive',
): Promise<number[][]> {
  const run = () => embedOverride ? embedOverride(inputs, backend, apiKey, onStatus, signal) : backend === 'local' ? embedLocal(inputs, onStatus) : embedOpenAI(apiKey, inputs, signal);
  /* v6.8.6.5 Gate 5: the in-tab local model is one shared worker: a search query goes ahead of indexing batches. Cloud
     embeddings are a network call, not a shared local worker, so they are not queued. */
  return backend === 'local' ? withPriority(RESOURCES.browserEmbedder, priority, run, { signal }) : run();
}

/** One-shot health check used by Account. Does not write to the archive. */
export async function probeEmbedder(
  backend: EmbedBackend,
  apiKey: string,
  onStatus?: (m: string) => void,
): Promise<{ ok: true; dims: number; ms: number } | { ok: false; error: string }> {
  const t0 = performance.now();
  try {
    const [vec] = await embed(['locai semantic search probe'], backend, apiKey, onStatus);
    const ms = Math.round(performance.now() - t0);
    if (!vec?.length) return { ok: false, error: 'The model returned an empty vector.' };
    return { ok: true, dims: vec.length, ms };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ── Indexing ─────────────────────────────────────────────────────────────────

/* v6.8.6.5 Gate 3 (E03): indexing work in flight, per space and record, shared by every search that needs it. A newer
   search reuses running work instead of embedding the same inputs again; cancelling one search stops it from STARTING
   new batches, while a batch already sent finishes and its vectors are kept (they are still useful). */
const inflight = new Map<string, Promise<void>>();
const inflightKey = (space: string, id: string, h: string) => `${space}|${id}|${h}`;

export async function ensureEmbeddings(
  records: Array<{ id: string; prompt?: string }>,
  apiKey: string,
  onProgress?: (done: number, total: number) => void,
  onStatus?: (msg: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const backend = getEmbedBackend();
  const space = spaceOf(backend);
  /* v5.2.2: ONE transaction for the whole scan (idbGetAll), not one per key. */
  const rows = await idbGetAll('emb:');
  const stored = new Map<string, StoredVecs | null>();
  for (const { key, value } of rows) stored.set(key.slice(4), parseStored(value));

  const wanted = records.filter(r => (r.prompt ?? '').trim().length > 2)
    .map(r => ({ id: r.id, input: embeddedInput(r.prompt) }))
    .filter(r => !usableVector(stored.get(r.id) ?? null, space, r.input));
  const shared: Promise<void>[] = [];
  const need: typeof wanted = [];
  for (const r of wanted) {
    const running = inflight.get(inflightKey(space, r.id, inputFingerprint(r.input)));
    if (running) shared.push(running); else need.push(r);
  }
  if (need.length === 0) { if (shared.length) await Promise.allSettled(shared); return; }

  // Local runs in this tab, so a 400-item batch would freeze the UI; cloud is a
  // network round trip where big batches are the whole point.
  const BATCH = backend === 'local' ? 32 : 400;
  let done = 0;
  for (let i = 0; i < need.length; i += BATCH) {
    if (signal?.aborted) break;   // never START a batch for a search nobody is waiting for
    const chunk = need.slice(i, i + BATCH);
    const job = (async () => {
      const vecs = await embed(chunk.map(r => r.input), backend, apiKey, onStatus, signal, 'background');
      await writeSpaceVectors(space, chunk.map((r, j) => ({ id: r.id, input: r.input, v: vecs[j] })));
    })();
    for (const r of chunk) {
      const k = inflightKey(space, r.id, inputFingerprint(r.input));
      inflight.set(k, job);
      void job.then(() => inflight.delete(k), () => inflight.delete(k));
    }
    await job;
    done += chunk.length;
    onProgress?.(done, need.length);
    // Yield so the progress line actually paints between local batches.
    if (backend === 'local') await new Promise(r => setTimeout(r, 0));
  }
  if (shared.length) await Promise.allSettled(shared);
}

/** Merge new vectors into their records atomically: other spaces' vectors are kept. */
async function writeSpaceVectors(space: string, rows: Array<{ id: string; input: string; v: number[] | undefined }>): Promise<void> {
  const ok = rows.filter(r => Array.isArray(r.v) && r.v.length);
  if (!ok.length) return;
  const keys = ok.map(r => `emb:${r.id}`);
  await idbAtomicUpdate(keys, values => {
    const out: Record<string, string> = {};
    for (const r of ok) {
      const prev = parseStored(values[`emb:${r.id}`]) ?? { s: {} };
      out[`emb:${r.id}`] = JSON.stringify({ s: { ...prev.s, [space]: { v: r.v as number[], h: inputFingerprint(r.input) } } } satisfies StoredVecs);
    }
    return out;
  });
}

/** E02: a record's prompt changed. Its vectors in every space describe the old text, so they go (the record stays). */
export async function invalidateEmbedding(id: string): Promise<void> {
  await idbDelete([`emb:${id}`]);
}

function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0; // different models — not comparable
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  const d = Math.sqrt(na) * Math.sqrt(nb);
  return d ? dot / d : 0;
}

export async function semanticRank(
  query: string,
  apiKey: string,
  candidates: Array<string | { id: string; prompt?: string }>,
  onStatus?: (msg: string) => void,
  signal?: AbortSignal,
): Promise<Array<{ id: string; score: number }>> {
  const backend = getEmbedBackend();
  const space = spaceOf(backend);
  if (signal?.aborted) return [];
  const [qvec] = await embed([query], backend, apiKey, onStatus, signal);
  const scored: Array<{ id: string; score: number }> = [];
  const list = candidates.map(c => typeof c === 'string' ? { id: c, input: null as string | null } : { id: c.id, input: embeddedInput(c.prompt) });
  const CHUNK = 300;
  for (let i = 0; i < list.length; i += CHUNK) {
    if (signal?.aborted) return [];
    const part = list.slice(i, i + CHUNK);
    const vals = await Promise.all(part.map(c => idbGet(`emb:${c.id}`)));
    part.forEach((c, j) => {
      // Only this space's vector, and only if it was made from the record's current text (E01/E02). Another space's
      // vector, or a stale one, is skipped rather than scored: a wrong ranking is worse than a missing one.
      const v = usableVector(parseStored(vals[j]), space, c.input);
      if (!v || v.length !== qvec.length) return;
      scored.push({ id: c.id, score: cosine(qvec, v) });
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

/** Counts of cached vectors per backend — shown in Account so the cost of a
 *  switch is visible before it is made. */
export async function embeddingStats(): Promise<{ local: number; openai: number; total: number }> {
  // v5.2.2 — one transaction, same as the indexing scan. This runs on every
  // Account render, so a per-key round trip here was paid for by people who
  // never opened semantic search at all.
  const rows = await idbGetAll('emb:');
  let local = 0, openai = 0;
  for (const { value } of rows) {
    const stored = parseStored(value);
    if (!stored) continue;
    if (stored.s[SPACES.local]) local++;
    if (stored.s[SPACES.openai]) openai++;
  }
  return { local, openai, total: rows.length };
}

/** Drops vectors from one backend (or all). Indexing is cheap to redo and these
 *  are the largest regenerable thing in the archive. */
export async function clearEmbeddings(which?: EmbedBackend): Promise<number> {
  // v5.2.2 — read once, delete once. The old loop was a read transaction AND a
  // delete transaction per vector: clearing a large index took long enough that
  // it looked like it had failed, on the one control whose whole job is to
  // recover from a bad index.
  if (!which) {
    const keys = await idbKeys('emb:');
    if (keys.length) await idbDelete(keys);
    return keys.length;
  }
  // v6.8.6.5 E01: a record can hold both spaces; clearing one keeps the other.
  const rows = await idbGetAll('emb:');
  const space = spaceOf(which);
  const doomed: string[] = [];
  const keep: string[] = [];
  for (const { key, value } of rows) {
    const stored = parseStored(value);
    if (!stored?.s[space]) continue;
    if (Object.keys(stored.s).length === 1) doomed.push(key); else keep.push(key);
  }
  if (doomed.length) await idbDelete(doomed);
  if (keep.length) await idbAtomicUpdate(keep, values => {
    const out: Record<string, string> = {};
    for (const key of keep) { const st = parseStored(values[key]); if (!st) continue; const { [space]: _gone, ...rest } = st.s; void _gone; out[key] = JSON.stringify({ s: rest }); }
    return out;
  });
  return doomed.length + keep.length;
}

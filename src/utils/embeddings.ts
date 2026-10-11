import { idbGet, idbPut, idbKeys, idbDelete, idbGetAll } from './idb';
import { inferenceFetch, settleInferenceResponse } from './inferenceBroker';
import { newActionId } from './requestTrace';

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

interface StoredVec { v: number[]; m: EmbedBackend }

function parseStored(raw: unknown): StoredVec | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    // Legacy: a bare array, written before backends existed. Those are OpenAI.
    if (Array.isArray(parsed)) return { v: parsed as number[], m: 'openai' };
    if (parsed && Array.isArray(parsed.v)) return { v: parsed.v as number[], m: parsed.m as EmbedBackend };
  } catch { /* corrupt entry — treated as missing */ }
  return null;
}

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

async function embedOpenAI(apiKey: string, inputs: string[]): Promise<number[][]> {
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
): Promise<number[][]> {
  return backend === 'local' ? embedLocal(inputs, onStatus) : embedOpenAI(apiKey, inputs);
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

export async function ensureEmbeddings(
  records: Array<{ id: string; prompt?: string }>,
  apiKey: string,
  onProgress?: (done: number, total: number) => void,
  onStatus?: (msg: string) => void,
): Promise<void> {
  const backend = getEmbedBackend();

  /* Only vectors from the CURRENT backend count as "already indexed".
   *
   * ⚠️ v5.2.2 — THIS SCAN WAS THE "SEMANTIC SEARCH DOESN'T WORK" REPORT.
   * It read `idbKeys('emb:')` and then awaited `idbGet` ONCE PER KEY, each a
   * separate IndexedDB transaction, and JSON-parsed a 384-float array for every
   * one — on an archive with a few thousand entries that is a few thousand
   * round trips before a single search begins. The status line sat on
   * "Checking index…" for long enough to read as a hang, and it ran again on
   * every Enter because nothing about it is cached.
   *
   * `idbGetAll` was already in utils/idb.ts and already does this in ONE
   * transaction; this file simply never used it. Read the working
   * implementation first — the v4.9.1 lesson, applied to a helper rather than
   * to a component.
   *
   * The marker test avoids parsing the vector at all in the common case: the
   * only thing this pass needs from a stored record is which backend wrote it.
   * A record that does not match the marker (a legacy bare array) still goes
   * through the full parse, so nothing is missed. */
  const rows = await idbGetAll('emb:');
  const marker = `"m":"${backend}"`;
  const have = new Set<string>();
  for (const { key, value } of rows) {
    if (typeof value !== 'string' || !value) continue;
    if (value.includes(marker)) { have.add(key.slice(4)); continue; }
    const stored = parseStored(value);
    if (stored && stored.m === backend) have.add(key.slice(4));
  }

  const need = records.filter(r => (r.prompt ?? '').trim().length > 2 && !have.has(r.id));
  if (need.length === 0) return;

  // Local runs in this tab, so a 400-item batch would freeze the UI; cloud is a
  // network round trip where big batches are the whole point.
  const BATCH = backend === 'local' ? 32 : 400;
  let done = 0;
  for (let i = 0; i < need.length; i += BATCH) {
    const chunk = need.slice(i, i + BATCH);
    const vecs = await embed(chunk.map(r => (r.prompt ?? '').slice(0, 2000)), backend, apiKey, onStatus);
    await Promise.all(chunk.map((r, j) =>
      vecs[j]
        ? idbPut(`emb:${r.id}`, JSON.stringify({ v: vecs[j], m: backend } satisfies StoredVec))
        : Promise.resolve(null),
    ));
    done += chunk.length;
    onProgress?.(done, need.length);
    // Yield so the progress line actually paints between local batches.
    if (backend === 'local') await new Promise(r => setTimeout(r, 0));
  }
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
  candidateIds: string[],
  onStatus?: (msg: string) => void,
): Promise<Array<{ id: string; score: number }>> {
  const backend = getEmbedBackend();
  const [qvec] = await embed([query], backend, apiKey, onStatus);
  const scored: Array<{ id: string; score: number }> = [];
  const CHUNK = 300;
  for (let i = 0; i < candidateIds.length; i += CHUNK) {
    const ids = candidateIds.slice(i, i + CHUNK);
    const vals = await Promise.all(ids.map(id => idbGet(`emb:${id}`)));
    ids.forEach((id, j) => {
      const stored = parseStored(vals[j]);
      // Vectors from the other backend are skipped rather than scored as 0 —
      // a wrong ranking is worse than a missing one.
      if (!stored || stored.m !== backend) return;
      scored.push({ id, score: cosine(qvec, stored.v) });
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
    if (stored.m === 'local') local++; else openai++;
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
  const rows = await idbGetAll('emb:');
  const doomed: string[] = [];
  for (const { key, value } of rows) {
    const stored = parseStored(value);
    if (stored && stored.m === which) doomed.push(key);
  }
  if (doomed.length) await idbDelete(doomed);
  return doomed.length;
}

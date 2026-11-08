// v6.8.6.5 Gate 3 — search data tells the truth (Astra E01–E03). Fake embedder (counts every input, by backend), isolated
// fake IndexedDB, synthetic records. $0, no network, no paid call.
//   E01 switching backends keeps each space's vectors; returning reuses them (no second cloud indexing)
//   E02 an edited prompt is re-embedded once; unchanged and date-only edits stay cached; a stale vector is never ranked
//   E03 duplicate indexing is shared; a cancelled search starts no new batch and embeds no query
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  ensureEmbeddings, semanticRank, setEmbedBackend, setEmbedderForTests, invalidateEmbedding, embeddingStats, clearEmbeddings,
  parseStored, SPACES, type EmbedBackend,
} from '../../src/utils/embeddings';
import { idbPutStrict, idbGet } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const calls: Array<{ backend: EmbedBackend; inputs: string[] }> = [];
let gate: Promise<void> | null = null;
/** Deterministic vectors: a word's letters → dims. Query and archive use the same function per backend. */
const vec = (t: string, dims: number) => { const v = new Array(dims).fill(0); for (const ch of t.toLowerCase()) v[ch.charCodeAt(0) % dims] += 1; return v; };
setEmbedderForTests(async (inputs, backend, _key, _s, signal) => {
  calls.push({ backend, inputs: [...inputs] });
  if (gate) await gate;
  if (signal?.aborted) throw new Error('aborted');
  return inputs.map(t => vec(t, backend === 'local' ? 384 : 512));
});
const QUERIES = new Set(['red bicycle', 'obsolete query']);
/** Archive (indexing) inputs only; query embeddings are counted separately. */
const archiveInputs = (b: EmbedBackend) => calls.filter(c => c.backend === b && !(c.inputs.length === 1 && QUERIES.has(c.inputs[0]))).reduce((n, c) => n + c.inputs.length, 0);
const records = [{ id: 'e-1', prompt: 'red bicycle on a hill' }, { id: 'e-2', prompt: 'blue ocean at dawn' }, { id: 'e-3', prompt: 'green forest path' }];

try {
  await provesAsync({ claim: 'v6865.search_integrity', id: 'v6865.g3.e01_backend_switch_keeps_reusable_vectors', evidence: 'production-behavior', sourceRef: 'embeddings.ensureEmbeddings: emb:<id> holds one vector per space (backend/model/dims)' }, async () => {
    calls.length = 0;
    setEmbedBackend('openai'); await ensureEmbeddings(records, 'key');
    const first = await semanticRank('red bicycle', 'key', records);
    setEmbedBackend('local'); await ensureEmbeddings(records, 'key');
    setEmbedBackend('openai'); await ensureEmbeddings(records, 'key');
    assert.equal(archiveInputs('openai'), 3, 'the three cloud vectors are reused on return, not recomputed');
    assert.equal(archiveInputs('local'), 3);
    assert.deepEqual((await semanticRank('red bicycle', 'key', records)).map(r => r.id), first.map(r => r.id), 'unchanged ranking');
    const stored = parseStored(await idbGet('emb:e-1'));
    assert.ok(stored?.s[SPACES.local] && stored.s[SPACES.openai], 'both spaces kept side by side');
    assert.deepEqual(await embeddingStats(), { local: 3, openai: 3, total: 3 });
    // Clearing one space keeps the other.
    await clearEmbeddings('local');
    assert.deepEqual(await embeddingStats(), { local: 0, openai: 3, total: 3 });
  });

  await provesAsync({ claim: 'v6865.search_integrity', id: 'v6865.g3.e02_edited_prompt_reembedded_once_stale_never_ranked', evidence: 'production-behavior', sourceRef: 'embeddings input fingerprint (h) + usableVector; Gallery save → invalidateEmbedding' }, async () => {
    setEmbedBackend('local'); calls.length = 0;
    const a = [{ id: 'e2-a', prompt: 'red bicycle seen' }];
    await ensureEmbeddings(a, '');
    await ensureEmbeddings(a, '');
    assert.equal(archiveInputs('local'), 1, 'unchanged: cached');
    const edited = [{ id: 'e2-a', prompt: 'blue ocean' }];
    // Before re-indexing, the old vector is not ranked for the new text.
    assert.deepEqual(await semanticRank('red bicycle', '', edited), [], 'a stale vector is skipped, not scored');
    await ensureEmbeddings(edited, '');
    assert.deepEqual(calls.at(-1)!.inputs, ['blue ocean'], 're-embedded once with the new text');
    await ensureEmbeddings(edited, '');
    assert.equal(archiveInputs('local'), 2, 'and then cached');
    // Legacy vectors (no fingerprint) are read as before; the Gallery's prompt-edit handler drops them.
    await idbPutStrict('emb:e2-legacy', JSON.stringify({ v: vec('old words', 384), m: 'local' }));
    const legacy = [{ id: 'e2-legacy', prompt: 'old words' }];
    calls.length = 0; await ensureEmbeddings(legacy, '');
    assert.equal(calls.length, 0, 'legacy vectors are reused, never bulk re-embedded');
    await invalidateEmbedding('e2-legacy');
    await ensureEmbeddings([{ id: 'e2-legacy', prompt: 'new words' }], '');
    assert.deepEqual(calls.at(-1)!.inputs, ['new words']);
    assert.equal(parseStored(JSON.stringify([1, 2]))?.s[SPACES.openai]?.v.length, 2, 'a bare legacy array is OpenAI');
  });

  await provesAsync({ claim: 'v6865.search_integrity', id: 'v6865.g3.e03_duplicate_indexing_shared_and_cancelled_search_stops', evidence: 'production-behavior', sourceRef: 'embeddings in-flight map + AbortSignal between batches; semanticRank(signal); Gallery ownership check before ranking' }, async () => {
    setEmbedBackend('local'); calls.length = 0;
    const many = Array.from({ length: 70 }, (_, i) => ({ id: `e3-${i}`, prompt: `prompt number ${i} words` }));
    let release!: () => void; gate = new Promise(r => { release = r; });
    // A: two Enter presses before the first batch is written.
    const first = ensureEmbeddings(many.slice(0, 32), '');
    await new Promise(r => setTimeout(r, 5));
    const second = ensureEmbeddings(many.slice(0, 32), '');
    release(); gate = null;
    await Promise.all([first, second]);
    assert.equal(archiveInputs('local'), 32, 'shared archive inputs computed once');
    // B: cancel during indexing: the running batch finishes and is kept; no new batch starts; no query is embedded.
    calls.length = 0;
    let releaseB!: () => void; gate = new Promise(r => { releaseB = r; });
    const ac = new AbortController();
    const run = ensureEmbeddings(many, '', undefined, undefined, ac.signal);
    await new Promise(r => setTimeout(r, 5));
    ac.abort(); releaseB(); gate = null;
    await run.catch(() => undefined);
    assert.equal(calls.length, 1, 'no batch started after cancellation');
    const ranked = await semanticRank('obsolete query', '', many, undefined, ac.signal);
    assert.deepEqual(ranked, []); assert.equal(calls.length, 1, 'no query embedding for a cancelled search');
  });
} finally { setEmbedderForTests(null); }

finishEvidenceSuite('v6.8.6.5 Gate 3 — search integrity E01–E03 (fake embedder)');

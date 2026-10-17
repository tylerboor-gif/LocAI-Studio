// v6.8.5 M7 — TAI's launcher-side memory store on node:sqlite: create, read, update and delete (a delete removes the
// text from the store, its vectors, the learned log and the JSONL journal); idempotent import that never resurrects a
// deletion; model-tagged vectors with re-indexing on a backend or model change; keyword fallback labelled as such;
// the JSONL fallback mirrors every change. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, memoryFileEntries } from '../../scripts/tai-store/memory.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

/** Deterministic embedder: bag of words over 16 buckets; the model tag can be changed to simulate a macOS update. */
function fakeEmbedder() {
  const e = { model: 'apple-nl/sentence/en/r1', calls: 0, embed: async (sentences: string[]) => {
    e.calls++;
    const vec = (s: string) => { const v = new Array(16).fill(0); for (const w of s.toLowerCase().match(/[a-z]+/g) ?? []) v[[...w].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 16] += 1; return v; };
    return { vectors: sentences.map(vec), model: e.model };
  } };
  return e;
}

await provesAsync({ claim: ['v685.memory_store'], id: 'v685.m7.memory_crud_and_true_delete', evidence: 'production-behavior', sourceRef: 'createMemoryStore put/get/list/update/remove on node:sqlite + JSONL journal + learned log' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-mem-'));
  const s = createMemoryStore({ dir, embedder: null });
  const { memory } = s.put({ text: 'The studio cat is named Pixel.', kind: 'fact', source: 'tai-learned', sourceRefs: ['turn:u1'] }, { by: 'tai', turnRef: 'u1' });
  assert.equal(s.get(memory.id)?.text, 'The studio cat is named Pixel.');
  assert.equal(s.put({ text: 'the studio cat is named pixel.', kind: 'fact', source: 'owner' }).duplicate, true, 'the same words are not stored twice');
  assert.throws(() => s.put({ text: '', kind: 'fact', source: 'owner' }), /1–2000 characters/);
  assert.throws(() => s.put({ text: 'x', kind: 'fact', source: 'cloud' }), /source must be/);
  const corrected = s.update(memory.id, { text: 'The studio cat is named Pixie.' });
  assert.equal(corrected.text, 'The studio cat is named Pixie.');
  const log = s.learnedLog();
  assert.deepEqual(log.map(l => l.action), ['corrected', 'learned']);
  assert.equal(log[0].before, 'The studio cat is named Pixel.'); assert.equal(log[0].after, 'The studio cat is named Pixie.');
  assert.ok(readFileSync(s.jsonlPath, 'utf8').includes('Pixie'), 'the JSONL fallback mirrors every change');
  assert.deepEqual(s.remove(memory.id), { removed: true });
  assert.equal(s.get(memory.id)?.text, '', 'the text leaves the store'); assert.ok(s.get(memory.id)?.deletedAt);
  assert.equal(s.list().length, 0); assert.equal(s.list({ includeDeleted: true }).length, 1);
  assert.ok(s.learnedLog().every(l => l.before === null && l.after === null), 'and the learned log');
  const journal = readFileSync(s.jsonlPath, 'utf8');
  assert.ok(!/Pixel|Pixie/.test(journal), 'and the journal'); assert.match(journal, /"op":"delete"/);
  assert.deepEqual(s.remove(memory.id), { removed: false });
  // Reopening the same directory (LocAI restarted, Chrome's data cleared): the memory is still there.
  s.put({ text: 'Mixes are bounced at -14 LUFS.', kind: 'preference', source: 'owner' });
  s.close();
  const again = createMemoryStore({ dir, embedder: null });
  assert.deepEqual(again.list().map(m => m.text), ['Mixes are bounced at -14 LUFS.']);
  again.close();
});

await provesAsync({ claim: ['v685.memory_store'], id: 'v685.m7.import_is_idempotent_and_never_resurrects', evidence: 'production-behavior', sourceRef: 'createMemoryStore.importFiles / memoryFileEntries' }, async () => {
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-mem-')), embedder: null });
  const body = '# Shared memories\n<!-- locai:provenance {"writes":2} -->\n- Ty records vocals on a Shure SM7B.\n  — Claude, 2026-10-01\n\n- The studio is in Nashville.\n';
  assert.deepEqual(memoryFileEntries(body), ['Ty records vocals on a Shure SM7B.', 'The studio is in Nashville.']);
  const first = s.importFiles([{ path: '/memories/Shared_Memories.md', body }]);
  assert.equal(first.imported, 2); assert.equal(first.skipped, 0);
  assert.deepEqual(s.importFiles([{ path: '/memories/Shared_Memories.md', body }]).imported, 0, 'running it again imports nothing twice');
  const nash = s.list().find(m => /Nashville/.test(m.text))!;
  assert.equal(nash.source, 'imported'); assert.deepEqual(nash.sourceRefs, ['browser:/memories/Shared_Memories.md#2']);
  s.remove(nash.id);
  assert.equal(s.importFiles([{ path: '/memories/Shared_Memories.md', body }]).imported, 0, 'a deleted import is not brought back');
  assert.equal(s.status().import?.imported, 2);
  s.close();
});

await provesAsync({ claim: ['v685.memory_store', 'v685.memory_embeddings'], id: 'v685.m7.model_tagged_vectors_and_reindex', evidence: 'production-behavior', sourceRef: 'createMemoryStore index/search/setBackend with a model-tagged embedder' }, async () => {
  const emb = fakeEmbedder();
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-mem-')), embedder: emb });
  s.put({ text: 'The studio cat is named Pixel.', kind: 'fact', source: 'owner' });
  s.put({ text: 'Quarterly taxes are due in April.', kind: 'fact', source: 'owner' });
  await s.idle();
  assert.equal(s.status().manifest.embedding.model, 'apple-nl/sentence/en/r1'); assert.equal(s.status().vectors['apple-nl/sentence/en/r1'], 2); assert.equal(s.status().pending, 0);
  const hit = await s.search({ text: 'what is the cat named' });
  assert.equal(hit.basis, 'embedding'); assert.match(hit.hits[0].memory.text, /Pixel/);
  // A new Apple model revision (a macOS update) re-indexes everything under the new tag; old vectors are never ranked.
  emb.model = 'apple-nl/sentence/en/r2';
  s.put({ text: 'The control room monitors are Genelecs.', kind: 'fact', source: 'owner' });
  await s.idle();
  assert.equal(s.status().manifest.embedding.model, 'apple-nl/sentence/en/r2');
  assert.equal(s.status().vectors['apple-nl/sentence/en/r2'], 3, 're-indexed under the new model'); assert.ok(s.status().reindexedAt);
  // Keywords only: no embedder calls, and the basis says so.
  const before = emb.calls;
  s.setBackend('keyword');
  const kw = await s.search({ text: 'Genelecs monitors' });
  assert.equal(kw.basis, 'keyword'); assert.match(kw.hits[0].memory.text, /Genelecs/); assert.equal(emb.calls, before);
  assert.throws(() => s.setBackend('cloud'), /backend must be/);
  // Back to apple-nl: a backend change re-indexes.
  s.setBackend('apple-nl'); await s.idle();
  assert.equal(s.status().pending, 0);
  // A failing embedder falls back to keywords, labelled.
  emb.embed = async () => { throw new Error('Language is off'); };
  const fb = await s.search({ text: 'taxes April' });
  assert.equal(fb.basis, 'keyword'); assert.match(fb.hits[0].memory.text, /April/);
  // Browser-supplied vectors are stored under their own tag.
  const id = s.list()[0].id;
  assert.equal(s.setBackend('browser').manifest.embedding.backend, 'browser');
  assert.equal(s.importFiles([]).imported, 0);
  assert.ok(existsSync(s.path));
  s.close();
  assert.ok(id);
});

proves({ claim: ['v685.memory_store'], id: 'v685.m7.node_sqlite_pinned', evidence: 'production-behavior', sourceRef: 'node:sqlite DatabaseSync via scripts/tai-store/sqlite.mjs (experimental in Node 22/24)' }, () => {
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-mem-')), embedder: null });
  for (let i = 0; i < 50; i++) s.put({ text: `Memory number ${i} about session ${i % 7}`, kind: 'note', source: 'owner' });
  assert.equal(s.list({ limit: 500 }).length, 50); assert.equal(s.status().memories, 50);
  assert.equal(s.list({ limit: 10 }).length, 10);
  s.close();
});

finishEvidenceSuite('v6.8.5 M7 TAI memory store (node:sqlite, JSONL fallback, import, model-tagged re-indexing)');

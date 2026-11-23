// v6.8.6.6 Gate 3c — the Shelf finds by meaning, locally, and keeps every v6.8.6.5 guarantee. Production hybridRank,
// shelfRelevance, knowing/shelf (index, vectors per exact revision, hybrid search) and TAI's Shelf reader, with a test
// embedder standing in for Apple's sentence vectors (the owner's Mac probe `shelf-relevance` runs the same set with the
// real ones). Covers: the relevance set side by side (words only vs hybrid), an unavailable embedder (words only, said),
// incremental re-indexing after an edit, a model change, and revoked or deleted sources' vectors never appearing.
// $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createShelf } from '../../scripts/tai-store/shelf.mjs';
import { setShelfTransportForTests, setShelfEmbedderForTests, previewShelfFolder, addShelfFolder, indexShelfFolder, shelfCatchUp, searchShelfDetailed, revokeShelfFolder, resetShelfForTests, type ShelfEmbedder } from '../../src/utils/knowing/shelf';
import { evaluateRelevance, sweepThresholds, SWEEP_GRID, RELEVANCE_DOCS, RELEVANCE_QUESTIONS } from '../../src/utils/knowing/shelfRelevance';
import { exactTokens, rankHybrid } from '../../src/utils/knowing/hybridRank';
import { withShelf } from '../../src/utils/tai/senses/shelfReader';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
/* A test embedder with a little "meaning": words map to shared concepts (car ~ vehicle, cost ~ dollars, ship ~ boats),
   every other word to its own hashed dimension. Normalised. Model tag configurable to simulate a macOS update. */
const CONCEPTS: Record<string, string[]> = {
  car: ['car', 'cars', 'vehicle', 'vehicles', 'automobile'], price: ['cost', 'costs', 'dollars', 'price', 'much', 'quoted', 'quote', 'paid', 'fee'],
  month: ['month', 'monthly'], stay: ['leave', 'stay', 'overnight', 'park'], guarantee: ['guaranteed', 'guarantee', 'coverage', 'warranty', 'lasts', 'long'],
  appliance: ['appliance', 'dishwasher'], ship: ['ship', 'boats', 'boat', 'ferry', 'sail', 'pier', 'island'], time: ['time', 'morning', 'afternoon', 'when', 'thursday'],
  teeth: ['teeth', 'dentist', 'cleaning', 'dr', 'alvarez'], appointment: ['appointment', 'moved', 'visit'], roof: ['roof', 'shingles', 'contractor', 'replacing'],
};
const conceptOf = new Map(Object.entries(CONCEPTS).flatMap(([c, ws]) => ws.map(w => [w, c] as const)));
const DIMS = [...Object.keys(CONCEPTS), ...Array.from({ length: 64 }, (_, i) => `h${i}`)];
const hash = (w: string) => `h${[...w].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 64}`;
function vec(text: string): number[] {
  const v = new Array(DIMS.length).fill(0);
  for (const w of text.toLowerCase().match(/[a-z]+/g) ?? []) { if (w.length < 3 && !conceptOf.has(w)) continue; const c = conceptOf.get(w); v[DIMS.indexOf(c ?? hash(w))] += c ? 1 : 0.35; }
  const n = Math.hypot(...v) || 1; return v.map(x => x / n);
}
let model = 'fixture-nl@1', embedCalls: Array<{ purpose: string; n: number }> = [], embedOff = false;
const fixtureEmbedder: ShelfEmbedder = { async embed(texts, purpose) { if (embedOff) throw new Error('Language is off'); if (texts[0] !== 'Shelf model check.') embedCalls.push({ purpose, n: texts.length }); return { vectors: texts.map(vec), model }; } };
const embed = async (texts: string[]) => ({ vectors: texts.map(vec), model });

proves({ ...C, id: 'v6866.g3c.exact_tokens', evidence: 'production-behavior', sourceRef: 'hybridRank.exactTokens' }, () => {
  assert.deepEqual(exactTokens('INV-20931'), ['inv-20931']);
  assert.deepEqual(exactTokens('what was paid on 14 October 2026'), ['14', '2026']);
  assert.deepEqual(exactTokens('find "the blue folder" please'), ['the blue folder']);
  assert.deepEqual(exactTokens('how long is the warranty'), []);
});

await provesAsync({ ...C, id: 'v6866.g3c.relevance_set_words_vs_hybrid', evidence: 'production-behavior', sourceRef: 'shelfRelevance.evaluateRelevance → hybridRank.rankHybrid' }, async () => {
  const r = await evaluateRelevance(embed, 0.5);
  const line = (n: string, s: typeof r.words) => `${n}: ${s.hits}/${s.total} (meaning ${s.byKind.meaning.hits}/${s.byKind.meaning.total}, exact ${s.byKind.exact.hits}/${s.byKind.exact.total}, similar ${s.byKind.similar.hits}/${s.byKind.similar.total}, no-answer ${s.byKind['no-answer'].hits}/${s.byKind['no-answer'].total})`;
  console.log(`  relevance ${line('words only', r.words)} · ${line('hybrid', r.hybrid!)} · similarity answered p50 ${r.similarity.answeredP50}, no-answer max ${r.similarity.noAnswerMax}`);
  assert.equal(r.words.byKind.meaning.hits, 0, 'word search alone cannot answer a question in other words');
  assert.equal(r.hybrid!.byKind.meaning.hits, r.hybrid!.byKind.meaning.total, 'meaning search finds each one');
  assert.equal(r.words.byKind.exact.hits, r.words.byKind.exact.total); assert.equal(r.hybrid!.byKind.exact.hits, r.hybrid!.byKind.exact.total, 'exact matches still win with meaning on');
  assert.equal(r.hybrid!.byKind.similar.hits, r.hybrid!.byKind.similar.total, 'the look-alike ranks below the answer');
  assert.equal(r.hybrid!.byKind['no-answer'].hits, r.hybrid!.byKind['no-answer'].total, 'nothing close enough: nothing is cited');
  assert.equal(r.words.byKind['no-answer'].hits, r.words.byKind['no-answer'].total);
  assert.ok(r.hybrid!.hits > r.words.hits);
  assert.equal(RELEVANCE_QUESTIONS.length, 13); assert.equal(RELEVANCE_DOCS.length, 8);
});

proves({ ...C, id: 'v6866.g3c.exact_beats_meaning', evidence: 'production-behavior', sourceRef: 'hybridRank exact bonus' }, () => {
  // A passage that only "means" the same must not outrank the one with the exact code.
  const chunks = [{ id: 'near', text: 'The studio mix invoice was settled last autumn.', tf: { studio: 1, mix: 1, invoice: 1, settled: 1, autumn: 1 }, len: 5, vector: vec('invoice studio mix paid') },
    { id: 'exact', text: 'Payment reference INV-20931 cleared.', tf: { payment: 1, reference: 1, inv: 1, '20931': 1, cleared: 1 }, len: 5, vector: vec('payment reference cleared') }];
  const r = rankHybrid('invoice INV-20931', chunks, { queryVector: vec('invoice INV-20931'), minSimilarity: 0.3 });
  assert.equal(r[0].id, 'exact'); assert.equal(r[0].exact, true);
});

/* ── the Shelf itself ─────────────────────────────────────────────────────────────────────────────────────────── */
const root = join(mkdtempSync(join(tmpdir(), 'locai-shelf-meaning-')), 'Docs');
mkdirSync(root, { recursive: true });
for (const d of RELEVANCE_DOCS) writeFileSync(join(root, `${d.id}.md`), d.text);
/* v6.8.8 Gate 0: the drive check stands in, as the location rule does, so this tests the Shelf the same way on a Mac (where the real check fails closed without LocAI Senses). */ const launcher = createShelf({ dir: mkdtempSync(join(tmpdir(), 'locai-shelf-meaning-state-')), locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }) });
setShelfTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await launcher.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch);
let folderId = '';

await provesAsync({ ...C, id: 'v6866.g3c.unavailable_embedder_is_words_only_and_said', evidence: 'production-behavior', sourceRef: 'knowing/shelf embedChunks/searchShelfDetailed; shelfReader WORDS_ONLY_COPY' }, async () => {
  resetShelfForTests(); embedOff = true; setShelfEmbedderForTests(fixtureEmbedder);
  const p = await previewShelfFolder(root); folderId = (await addShelfFolder(root, p.digest)).id;
  const rep = await indexShelfFolder(folderId);
  assert.equal(rep.added, 8, 'indexing never waits on the embedder');
  const r = await searchShelfDetailed('What does it cost to leave my car there for a month?', { folders: [folderId] });
  assert.deepEqual(r.search, { mode: 'words', why: 'embedder-unavailable' });
  assert.equal(r.passages.length, 0);
  // TAI says it searched by words only, and that the Shelf doesn't answer it; no model is asked.
  let asked = 0;
  const brain = { source: 'qwen', respond: async () => { asked++; return 'x'; } } as unknown as TaiResponder;
  const said = await withShelf(brain).respond('Shelf: what does it cost to leave my car there for a month?', { turnIndex: 1, origin: 'typed', sessionId: 's' } as TaiResponderContext);
  assert.match(said, /didn't find anything in your Shelf documents that answers that\. I searched by words only: meaning search isn’t available right now/);
  assert.equal(asked, 0);
});

await provesAsync({ ...C, id: 'v6866.g3c.backfill_then_hybrid', evidence: 'production-behavior', sourceRef: 'runIndex → backfillVectors; searchShelfDetailed hybrid' }, async () => {
  embedOff = false; resetShelfForTests(); setShelfEmbedderForTests(fixtureEmbedder); embedCalls = [];
  const rep = await indexShelfFolder(folderId);
  assert.equal(rep.unchanged, 8); assert.equal(rep.embedded, 8, 'files indexed before meaning search get vectors; their text is not re-read');
  const r = await searchShelfDetailed('What does it cost to leave my car there for a month?', { folders: [folderId] });
  assert.deepEqual(r.search, { mode: 'hybrid', model: 'fixture-nl@1' });
  assert.equal(r.passages[0]?.rel, 'parking.md'); assert.equal(r.passages[0]?.via, 'meaning');
  assert.equal((await searchShelfDetailed('INV-20931', { folders: [folderId] })).passages[0]?.rel, 'invoice.md');
  assert.equal((await searchShelfDetailed("When is my dog's vaccination due?", { folders: [folderId] })).passages.length, 0, 'no answer: nothing');
  assert.equal((await indexShelfFolder(folderId)).embedded, 0, 'nothing left to embed');
});

await provesAsync({ ...C, id: 'v6866.g3c.incremental_after_edit_and_delete', evidence: 'production-behavior', sourceRef: 'indexOne embeds only the changed revision; purgeRevision removes its vectors' }, async () => {
  embedCalls = [];
  writeFileSync(join(root, 'ferry.md'), 'Boats to the island now leave pier 5 at 8:15 each morning.');
  const rep = await indexShelfFolder(folderId);
  assert.equal(rep.updated, 1); assert.equal(rep.unchanged, 7);
  assert.deepEqual(embedCalls, [{ purpose: 'index', n: 1 }], 'only the edited file was embedded');
  const r = await searchShelfDetailed('What time does the ship sail?', { folders: [folderId] });
  assert.equal(r.passages[0]?.rel, 'ferry.md'); assert.match(r.passages[0].text, /8:15/, 'the new revision, never the old vector');
  unlinkSync(join(root, 'dentist.md'));
  await indexShelfFolder(folderId);
  assert.equal((await searchShelfDetailed('When is my teeth appointment?', { folders: [folderId] })).passages.length, 0, "a deleted file's vectors never appear");
});

await provesAsync({ ...C, id: 'v6866.g3c.model_change_reembeds', evidence: 'production-behavior', sourceRef: 'searchShelfDetailed model check; backfillVectors' }, async () => {
  model = 'fixture-nl@2';   // a macOS update changed Apple's model
  // Until re-embedded, the old vectors are not used with the new model's query: words only, said.
  const before = await searchShelfDetailed('What does it cost to leave my car there for a month?', { folders: [folderId] });
  assert.deepEqual(before.search, { mode: 'words', why: 'model-changed' });
  // The search noticed the new model and started re-embedding in the background; an index run finishes it.
  embedCalls = [];
  await indexShelfFolder(folderId);
  assert.ok(embedCalls.filter(c => c.purpose === 'index').reduce((n, c) => n + c.n, 0) >= 7, 'every file re-embedded under the new model');
  assert.deepEqual((await searchShelfDetailed('What does it cost to leave my car there for a month?', { folders: [folderId] })).search, { mode: 'hybrid', model: 'fixture-nl@2' });
});

await provesAsync({ ...C, id: 'v6866.g3c.threshold_sweep_picks_by_the_rule', evidence: 'production-behavior', sourceRef: 'shelfRelevance.sweepThresholds' }, async () => {
  const grid = [0.3, 0.4, 0.5, 0.6, 0.7];   // the fixture embedder's own range; Apple's real grid (SWEEP_GRID) is swept by the Mac probe
  assert.deepEqual([...SWEEP_GRID], [0.26, 0.28, 0.3, 0.32, 0.34]);
  const sw = await sweepThresholds(embed, grid);
  assert.deepEqual(sw.rows.map(r => r.threshold), grid, 'every grid value is reported');
  const ok = sw.rows.filter(r => r.meetsBar);
  assert.ok(sw.best !== null && ok.some(r => r.threshold === sw.best), 'the best value meets the bar');
  assert.ok(sw.rows.find(r => r.threshold === sw.best)!.falsePositives === 0, 'zero no-answer false positives');
  assert.ok(ok.every(r => r.hits <= sw.rows.find(x => x.threshold === sw.best)!.hits), 'most correct hits wins');
  // Nothing meets the bar (an embedder that thinks everything is alike): no value is picked; words only stays primary.
  const flat = await sweepThresholds(async (t: string[]) => ({ vectors: t.map(() => [1, 0, 0]), model }), grid);
  assert.equal(flat.best, null); assert.ok(flat.rows.every(r => r.falsePositives > 0));
});

await provesAsync({ ...C, id: 'v6866.shelf.catch_up_is_bounded_and_said', evidence: 'production-behavior', sourceRef: 'shelf.shelfCatchUp; shelfReader withShelf' }, async () => {
  resetShelfForTests(); embedOff = false;
  const slow: ShelfEmbedder = { async embed(texts, purpose) { await new Promise(r => setTimeout(r, texts[0] === 'Shelf model check.' ? 0 : 500)); return fixtureEmbedder.embed(texts, purpose); } };
  setShelfEmbedderForTests(slow);
  writeFileSync(join(root, 'catchup.md'), 'A file added while LocAI was closed: the lift code is 4471.');
  void indexShelfFolder(folderId);                                     // what the start-up catch-up does
  const early = await shelfCatchUp([folderId], { waitMs: 60 });
  assert.equal(early.done, false); assert.deepEqual(early.pending, [folderId], 'bounded wait: still catching up, said so');
  const late = await shelfCatchUp([folderId], { waitMs: 5000 });
  assert.equal(late.done, true, 'given time, the folders catch up');
  assert.equal((await shelfCatchUp([folderId], { waitMs: 60 })).done, true, 'nothing running: no wait');
  setShelfEmbedderForTests(fixtureEmbedder);
});

await provesAsync({ ...C, id: 'v6866.g3c.revoked_vectors_never_ranked', evidence: 'production-behavior', sourceRef: 'revokeShelfFolder → retrievableRecord; purgeRevision' }, async () => {
  assert.ok((await searchShelfDetailed('How long is the appliance guaranteed?', { folders: [folderId] })).passages.length);
  await revokeShelfFolder(folderId);
  assert.equal((await searchShelfDetailed('How long is the appliance guaranteed?')).passages.length, 0, 'revoked: gone from meaning search at once');
  setShelfEmbedderForTests('launcher');
});

finishEvidenceSuite();

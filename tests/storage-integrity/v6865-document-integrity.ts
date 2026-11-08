// v6.8.6.5 Gate 3 — documents tell the truth (Astra DOC01, DOC04–DOC06, DOCX budget) and Shelf extraction is bounded.
// Synthetic files only, isolated fake IndexedDB, $0. Covers the plan's acceptance cases: a parallel edit while indexing,
// duplicate names and moved files, a change near the end of a large file, an old citation, and a restart during publication.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  buildDeepWorkIndex, loadValidPreparedIndex, searchSourceIndexes, resolveCitation, sha256Text, paragraphsWithLines, parsePdf, parseDocx,
  setPdfModuleForTests, projectDeepWorkKey, ExtractionLimitError,
} from '../../src/utils/documentSources';
import { classifyFile, extractBounded, SHELF_LIMITS } from '../../src/utils/knowing/extractionLimits';
import { createZip } from '../../src/utils/zip';
import { idbPutStrict, idbGet } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const read = (text: string, l: { lineStart: number; lineEnd: number }) => text.split('\n').slice(l.lineStart - 1, l.lineEnd).join('\n');

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.doc05_locators_follow_the_original_lines', evidence: 'production-behavior', sourceRef: 'documentSources.paragraphsWithLines → buildDeepWorkIndex v2 → searchSourceIndexes; exact read by line' }, async () => {
  const text = `${'A'.repeat(6000)}\n\n\n\n\nTARGET line`;
  const idx = await buildDeepWorkIndex({ id: 'd5', name: 'big.md', text });
  const hit = searchSourceIndexes([idx], 'TARGET')[0];
  assert.deepEqual([hit.locator.lineStart, hit.locator.lineEnd], [6, 6], 'TARGET is on line 6, not 3–4');
  assert.match(read(text, hit.locator), /TARGET/);
  for (const t of ['\n\n\nlead\n\nTARGET two', 'one\r\n\r\nTARGET crlf', 'p1\n\np2\n\n\n\nTARGET far']) {
    const canon = t.replace(/\r\n?/g, '\n');
    const i = await buildDeepWorkIndex({ id: 'd5x', name: 'x.md', text: t }, 'custom', 4);
    const h = searchSourceIndexes([i], 'TARGET')[0];
    assert.match(read(canon, h.locator), /TARGET/, JSON.stringify(t));
  }
  assert.deepEqual(paragraphsWithLines('\n\na\nb\n\n\nc').map(p => [p.lineStart, p.lineEnd]), [[3, 4], [7, 7]]);
});

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.doc06_fresh_index_accepts_itself_and_rejects_change', evidence: 'production-behavior', sourceRef: 'buildDeepWorkIndex + loadValidPreparedIndex share sha256Text on untrimmed text' }, async () => {
  const f = { id: 'd6', name: 'ws.md', text: '\nTARGET\n' };
  await buildDeepWorkIndex(f);
  assert.ok((await loadValidPreparedIndex(f)).index, 'unchanged source with surrounding whitespace is fresh');
  assert.equal((await loadValidPreparedIndex({ ...f, text: '\nCHANGED\n' })).index, null);
  // A version-1 index (old locator rules) is never navigated even when its hash matches.
  await idbPutStrict(projectDeepWorkKey('d6old'), JSON.stringify({ manifest: { version: 1, sourceHash: await sha256Text('x'), stale: false }, chunks: [] }));
  assert.deepEqual(await loadValidPreparedIndex({ id: 'd6old', name: 'o', text: 'x' }), { index: null, reason: 'stale-index' });
});

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.acceptance_edit_while_indexing_large_file_end_change_old_citation', evidence: 'production-behavior', sourceRef: 'buildDeepWorkIndex (hash of the text it indexed) → loadValidPreparedIndex; resolveCitation' }, async () => {
  // Parallel edit while indexing: the index describes the text it read; the edited file never validates against it.
  const before = 'para one\n\npara two TARGET';
  const building = buildDeepWorkIndex({ id: 'dp', name: 'p.md', text: before });
  const after = 'para one\n\npara two CHANGED';
  await building;
  assert.equal((await loadValidPreparedIndex({ id: 'dp', name: 'p.md', text: after })).index, null);
  // A change near the end of a large file invalidates the whole index (no stale locator survives).
  const large = Array.from({ length: 4000 }, (_, i) => `line ${i} of the long document`).join('\n\n');
  const idx = await buildDeepWorkIndex({ id: 'dl', name: 'long.md', text: large });
  const changed = `${large.slice(0, -5)}EDITS`;
  assert.equal((await loadValidPreparedIndex({ id: 'dl', name: 'long.md', text: changed })).index, null);
  // An old citation to that revision is unavailable, never redirected to the new text.
  const hit = searchSourceIndexes([idx], 'line 3999')[0];
  const ok = await resolveCitation(hit.locator, idx.manifest.sourceHash, { text: large });
  assert.equal(ok.ok, true); assert.match((ok as { text: string }).text, /line 3999/);
  const old = await resolveCitation(hit.locator, idx.manifest.sourceHash, { text: changed });
  assert.deepEqual(old.ok, false); assert.equal((old as { reason: string }).reason, 'source-changed');
  assert.equal((await resolveCitation(hit.locator, idx.manifest.sourceHash, null) as { reason: string }).reason, 'source-missing');
});

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.acceptance_duplicate_names_moves_and_restart_during_publication', evidence: 'production-behavior', sourceRef: 'Deep Work indexes keyed by source id; one strict put publishes a complete index' }, async () => {
  const a = await buildDeepWorkIndex({ id: 'dup-1', name: 'notes.md', text: 'alpha TARGET' });
  const b = await buildDeepWorkIndex({ id: 'dup-2', name: 'notes.md', text: 'beta TARGET' });
  const hits = searchSourceIndexes([a, b], 'TARGET');
  assert.deepEqual(new Set(hits.map(h => h.locator.sourceId)), new Set(['dup-1', 'dup-2']), 'same name, two sources');
  // A move/rename keeps the id; the index stays valid for the same bytes.
  assert.ok((await loadValidPreparedIndex({ id: 'dup-1', name: 'moved/notes.md', text: 'alpha TARGET' })).index);
  // Restart during publication: building fails midway (hashing dies); the previous complete index is untouched.
  const prior = await idbGet(projectDeepWorkKey('dup-1'));
  const subtle = globalThis.crypto.subtle; let n = 0;
  const realDigest = subtle.digest.bind(subtle);
  Object.defineProperty(subtle, 'digest', { configurable: true, value: async (alg: AlgorithmIdentifier, data: BufferSource) => { if (++n > 2) throw new Error('process stopped'); return realDigest(alg, data); } });
  try { await assert.rejects(buildDeepWorkIndex({ id: 'dup-1', name: 'notes.md', text: 'x\n\ny\n\nz\n\nw' }, 'custom', 1)); }
  finally { Object.defineProperty(subtle, 'digest', { configurable: true, value: realDigest }); }
  assert.equal(await idbGet(projectDeepWorkKey('dup-1')), prior, 'nothing half-published');
});

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.doc01_pdf_task_destroyed_exactly_once', evidence: 'production-behavior', sourceRef: 'documentSources.parsePdf try/finally task.destroy (PDF.js-shaped stub)' }, async () => {
  const run = async (mode: 'ok' | 'load' | 'page' | 'text' | 'pages') => {
    let destroyed = 0;
    const page = { getTextContent: async () => { if (mode === 'text') throw new Error('text failed'); return { items: [{ str: 'Hello', hasEOL: true }] }; }, cleanup: () => {} };
    const doc = { numPages: mode === 'pages' ? 9 : 1, getPage: async () => { if (mode === 'page') throw new Error('page failed'); return page; } };
    setPdfModuleForTests({ GlobalWorkerOptions: {}, getDocument: () => ({ promise: mode === 'load' ? Promise.reject(new Error('load failed')) : Promise.resolve(doc), destroy: async () => { destroyed++; } }) });
    let out: unknown, error: unknown;
    try { out = await parsePdf(new Blob([new Uint8Array([1])]), { maxPages: 5 }); } catch (e) { error = e; }
    return { destroyed, out, error };
  };
  try {
    const ok = await run('ok');
    assert.equal(ok.destroyed, 1); assert.equal((ok.out as { text: string }).text, 'Hello');
    for (const m of ['load', 'page', 'text'] as const) { const r = await run(m); assert.equal(r.destroyed, 1, m); assert.match(String((r.error as Error).message), new RegExp(`${m === 'load' ? 'load' : m === 'page' ? 'page' : 'text'} failed`), 'the original error stands'); }
    const pages = await run('pages');
    assert.ok(pages.error instanceof ExtractionLimitError); assert.equal(pages.destroyed, 1);
  } finally { setPdfModuleForTests(null); }
});

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.docx_expands_only_text_parts_within_budget', evidence: 'production-behavior', sourceRef: 'parseDocx → readZipDetailed(select, maxEntryBytes, maxTotalBytes)' }, async () => {
  const enc = new TextEncoder();
  const xml = '<w:document><w:body><w:p><w:r><w:t>Hello Word</w:t></w:r></w:p></w:body></w:document>';
  const docx = createZip([{ name: 'word/document.xml', data: enc.encode(xml) }, { name: 'word/media/image1.png', data: new Uint8Array(200_000) }]);
  const out = await parseDocx(docx, { maxEntryBytes: 64 * 1024, maxTotalBytes: 128 * 1024 });
  assert.match(out.text, /Hello Word/, 'the 200 KB image is never expanded, so it does not count against the budget');
  const big = createZip([{ name: 'word/document.xml', data: enc.encode(`<w:document><w:body><w:p><w:r><w:t>${'x'.repeat(100_000)}</w:t></w:r></w:p></w:body></w:document>`) }]);
  await assert.rejects(parseDocx(big, { maxEntryBytes: 64 * 1024 }), ExtractionLimitError, 'a limit is an error, never a truncated source');
});

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.shelf_extraction_is_bounded', evidence: 'production-behavior', sourceRef: 'knowing/extractionLimits.classifyFile + extractBounded' }, async () => {
  assert.deepEqual(classifyFile('a.zip'), { ok: false, reason: 'archive-excluded', detail: 'Archives are not read in this build.' });
  assert.equal(classifyFile('photo.heic').ok, false);
  assert.deepEqual(classifyFile('Notes.MD'), { ok: true, type: 'markdown' });
  const small = { ...SHELF_LIMITS, maxFileBytes: 10 };
  const tooBig = await extractBounded({ name: 'a.txt', size: 11, blob: new Blob(['x'.repeat(11)]) }, small);
  assert.equal(tooBig.ok, false); assert.equal((tooBig as { reason: string }).reason, 'too-large');
  const ok = await extractBounded({ name: 'a.md', size: 5, blob: new Blob(['# Hi\n']) });
  assert.equal(ok.ok, true); assert.equal((ok as { text: string }).text, '# Hi\n');
  const ac = new AbortController(); ac.abort();
  assert.equal((await extractBounded({ name: 'a.md', size: 5, blob: new Blob(['# Hi\n']) }, SHELF_LIMITS, ac.signal) as { reason: string }).reason, 'cancelled');
  // A parse that hangs is stopped at the time limit (PDF.js-shaped stub that never resolves) and its task destroyed.
  let destroyed = 0;
  setPdfModuleForTests({ GlobalWorkerOptions: {}, getDocument: () => ({ promise: new Promise(() => {}), destroy: async () => { destroyed++; } }) });
  try {
    const slow = await extractBounded({ name: 'slow.pdf', size: 1, blob: new Blob([new Uint8Array([1])]) }, { ...SHELF_LIMITS, maxParseMs: 30 });
    assert.equal(slow.ok, false); assert.equal((slow as { reason: string }).reason, 'timeout');
    assert.equal(destroyed >= 1, true, 'the stopped parse released its task');
  } finally { setPdfModuleForTests(null); }
});

finishEvidenceSuite('v6.8.6.5 Gate 3 — document integrity and bounded extraction (synthetic files)');

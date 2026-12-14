// v6.8.8.8 session 2, Gate S mounted: TIA › Today's "What she changed" (the real TaiKeptChanges, as TaiToday mounts it) and the Memory
// screen's list (the real TaiMemoryPanel). Both on stub transports (sleep, memory, native); made-up changes, memories and note lines,
// fixed dates, no network, no model, no clock of today. $0.
// Proves: a change a test run taught is listed first with the badge TEST_RUN_WORDS, then the memories and the note lines a test run
// taught, then the changes that are not marked; UNDO_ALL_WORDS is there only when something is marked; nothing is POSTed on mount;
// pressing it POSTs `undo-test-runs` once and reads again; a change's own Undo POSTs `undo` with its id; the help line carries
// "N changes while you were away" when the unseen read returns some. S3: with 25 made-up memories and 3 conversation summaries the
// list holds all 25 (no cut at 20), has class `is-whole`, and the line over it is rememberedLine(25, 3).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiKeptChanges, TEST_RUN_WORDS, UNDO_ALL_WORDS } from '../../src/components/TaiKeptChanges';
import { TaiMemoryPanel, rememberedLine } from '../../src/components/TaiMemoryPanel';
import { setSleepTransportForTests, sleepChanges, type SleepChange } from '../../src/utils/tai/sleep/client';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const words = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(80); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const T0 = Date.UTC(2026, 10, 20, 12);
/** One function for the whole file: TaiKeptChanges' own default is a new function each render (see the reads-once proof). */
const UNSEEN = () => sleepChanges({ unseen: true });

/* ── the sleep launcher, stubbed ── */
const change = (id: string, text: string, extra: Partial<SleepChange & { testRun: boolean }> = {}) => ({ id, at: T0, passId: 'p1', stepId: 's1', step: 'tidy', kind: 'memory-retire', reason: 'Said the same as another memory.', text, testRun: false, ...extra }) as SleepChange & { testRun: boolean };
let kept = { changes: [] as Array<SleepChange & { testRun: boolean }>, memories: [] as Array<{ id: string; text: string; kind: string; source: string; createdAt: number }>, noteLines: [] as Array<{ text: string }>, counts: { standing: 0, testRun: 0 } };
let unseen: Array<{ id: string; at: number }> = [];
const posts: Array<{ path: string; body: any }> = []; const gets: string[] = [];
const fetchSleep = (async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/sleep/', ''); const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (init?.method === 'POST') { posts.push({ path, body: init.body ? JSON.parse(String(init.body)) : undefined }); return ok(path === 'undo-test-runs' ? { ok: true, changes: 1, memories: 1, noteLines: 1, failed: [] } : { ok: true }); }
  gets.push(path);
  if (path.startsWith('kept')) return ok(kept);
  if (path.startsWith('changes?unseen=1')) return ok({ changes: unseen });
  return ok({});
}) as typeof fetch;
setSleepTransportForTests(fetchSleep);
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;

const MARKED = change('c-test', 'The made-up lighthouse keeper is Odile.', { testRun: true });
const PLAIN_A = change('c-a', 'Ty takes his tea black.'), PLAIN_B = change('c-b', 'Ty walks the dog at six.');
const stand = () => { kept = { changes: [PLAIN_A, MARKED, PLAIN_B], memories: [{ id: 'm-test', text: 'The ferry leaves at noon on the made-up island.', kind: 'fact', source: 'tai-noticed', createdAt: T0 }], noteLines: [{ text: 'Ty is planning a trip to the made-up island.' }], counts: { standing: 3, testRun: 3 } }; };

await provesAsync({ ...C, id: 'v6888.s2.today.what_a_test_run_taught_is_listed_first_marked_and_the_rest_follow', sourceRef: 'TaiKeptChanges.tsx (TaiToday main column) ← sleep/client sleepKept' }, async () => {
  stand(); unseen = []; posts.length = 0;
  const m = await mount(<TaiKeptChanges unseen={UNSEEN} />);
  const rows = qa(m.host, '[data-tai-kept-list] > li');
  assert.deepEqual(rows.map(r => r.getAttribute('data-tai-kept-change') ?? (r.hasAttribute('data-tai-kept-memory') ? 'memory' : r.hasAttribute('data-tai-kept-note-line') ? 'note' : '?')), ['c-test', 'memory', 'note', 'c-a', 'c-b'], 'marked change, then the marked memory and note line, then the unmarked in their order');
  for (const r of rows.slice(0, 3)) { assert.ok(words(r).includes(TEST_RUN_WORDS), 'a marked row carries the badge words'); assert.equal(r.getAttribute('data-test-run'), 'true'); }
  for (const r of rows.slice(3)) { assert.ok(!words(r).includes(TEST_RUN_WORDS), 'an unmarked row does not'); assert.equal(r.getAttribute('data-test-run'), 'false'); }
  assert.ok(words(rows[1]!).includes('ferry leaves at noon')); assert.ok(words(rows[2]!).includes('planning a trip'));
  assert.equal(qa(m.host, '[data-tai-kept-undo]').length, 3, 'each change has its own Undo');
  assert.deepEqual(posts, [], 'nothing is undone, or posted, on mount');
  await m.unmount();
});

await provesAsync({ ...C, id: 'v6888.s2.today.the_undo_all_button_is_there_only_when_something_is_marked', sourceRef: 'TaiKeptChanges.tsx testRunLine, SurfaceHead actions' }, async () => {
  const has = async () => { const m = await mount(<TaiKeptChanges unseen={UNSEEN} />); const found = qa(m.host, 'button').some(b => words(b) === UNDO_ALL_WORDS); await m.unmount(); return found; };
  stand(); assert.equal(await has(), true, 'a marked change, a memory and a note line: the button is there');
  kept = { ...kept, changes: [PLAIN_A, PLAIN_B], memories: [], noteLines: [], counts: { standing: 2, testRun: 0 } }; assert.equal(await has(), false, 'nothing marked: no button');
  kept = { ...kept, changes: [PLAIN_A], memories: [{ id: 'm-test', text: 'A made-up fact.', kind: 'fact', source: 'tai-noticed', createdAt: T0 }] }; assert.equal(await has(), true, 'only a memory marked: the button is there');
  kept = { ...kept, memories: [], noteLines: [{ text: 'A made-up note line.' }] }; assert.equal(await has(), true, 'only a note line marked: the button is there');
  kept = { changes: [], memories: [], noteLines: [], counts: { standing: 0, testRun: 0 } };
  const m = await mount(<TaiKeptChanges unseen={UNSEEN} />); assert.ok(q(m.host, '[data-tai-kept-empty]'), 'no change standing: it says so'); await m.unmount();
  assert.equal(posts.length, 0, 'none of that posted anything');
});

await provesAsync({ ...C, id: 'v6888.s2.today.pressing_undo_all_posts_once_and_reads_again_and_a_changes_own_undo_posts_its_id', sourceRef: 'TaiKeptChanges.tsx undoAll, undoOne ← sleepUndoTestRuns, sleepUndo' }, async () => {
  stand(); posts.length = 0; gets.length = 0;
  const m = await mount(<TaiKeptChanges unseen={UNSEEN} />);
  const keptReads = () => gets.filter(g => g.startsWith('kept')).length; const before = keptReads();
  assert.equal(posts.length, 0);
  await click(qa(m.host, 'button').find(b => words(b) === UNDO_ALL_WORDS)!);
  assert.deepEqual(posts.map(p => p.path), ['undo-test-runs'], 'one POST, to undo-test-runs'); assert.equal(keptReads(), before + 1, 'it read the list again');
  assert.match(words(q(m.host, '[role=status]')), /Undone: 1 change, 1 memory, 1 note line/);
  posts.length = 0;
  await click(q(m.host, '[data-tai-kept-undo="c-a"]'));
  assert.deepEqual(posts, [{ path: 'undo', body: { changeId: 'c-a' } }], 'a change\'s own Undo posts its id, and only that');
  await m.unmount();
});

await provesAsync({ ...C, id: 'v6888.s2.today.the_help_line_carries_the_unseen_count_in_words', sourceRef: 'TaiKeptChanges.tsx help ← sleepChanges({ unseen }), TaiDelivery.pillLabel' }, async () => {
  stand(); unseen = [{ id: 'c-a', at: T0 }, { id: 'c-b', at: T0 }, { id: 'c-test', at: T0 }];
  const m = await mount(<TaiKeptChanges unseen={UNSEEN} />);
  assert.match(words(q(m.host, '[data-tai-today-kept]')), /3 changes while you were away/);
  await m.unmount(); unseen = [];
  const n = await mount(<TaiKeptChanges unseen={UNSEEN} />); assert.ok(!/while you were away/.test(words(q(n.host, '[data-tai-today-kept]'))), 'none unseen: no such words'); await n.unmount();
});

await provesAsync({ ...C, id: 'v6888.s2.today.mounted_as_today_mounts_it_it_reads_once_and_does_not_poll', sourceRef: 'TaiKeptChanges.tsx read/useEffect with the default props (as TaiToday mounts it)' }, async () => {
  stand(); unseen = []; gets.length = 0; let reads = 0;
  const base = fetchSleep; setSleepTransportForTests((async (url: string, init?: RequestInit) => { if (String(url).includes('/kept')) { if (++reads > 25) return new Promise<Response>(() => undefined); } return base(url, init); }) as typeof fetch);
  try {
    const m = await mount(<TaiKeptChanges />); await act(async () => { await settle(300); });
    const first = reads; await act(async () => { await settle(300); });
    assert.ok(first >= 1, 'it read the list'); assert.ok(reads <= 2, `it reads the list once (twice at most), not on every render: ${reads} reads`); assert.equal(reads, first, 'and does not keep reading');
    await m.unmount();
  } finally { setSleepTransportForTests(base); }
});

/* ── S3: the Memory screen ── */
const memory = (i: number, extra: Record<string, unknown> = {}) => ({ id: `mem-${i}`, text: `Made-up fact number ${i} about the pottery shed.`, kind: 'fact', source: 'owner', tier: 'known', createdAt: T0 - i * 1000, updatedAt: T0 - i * 1000, sourceRefs: [], ...extra });
const MEMS = [...Array.from({ length: 25 }, (_, i) => memory(i + 1)), ...Array.from({ length: 3 }, (_, i) => memory(100 + i, { kind: 'episode', text: `A made-up summary of conversation ${i + 1}.`, tier: 'noticed', source: 'tai-noticed' }))];
const memoryStub = (async (url: string) => {
  const path = String(url).replace('/launcher/tai/memory/', '').split('?')[0]!; const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (path === 'status') return ok({ manifest: { schema: 'made-up' }, memories: MEMS.length, bySource: {}, vectors: {}, pending: 0, import: null, reindexedAt: null, path: '/made-up', journal: '/made-up/j', embedderAvailable: false, episodes: 3 });
  if (path === 'list') return ok({ memories: MEMS });
  if (path === 'learned') return ok({ log: [] });
  if (path === 'handover') return ok({ note: null });
  if (path === 'forget-noticed') return ok({ noticed: 0, known: 0, episodes: 0 });
  return ok({});
}) as unknown as typeof fetch;
setMemoryTransportForTests(memoryStub); setNativeTransportForTests(memoryStub);

await provesAsync({ ...C, id: 'v6888.s2.memory.the_list_is_every_memory_the_count_includes_with_no_cut_and_no_inner_scroll', sourceRef: 'TaiMemoryPanel.tsx shown (no slice), is-whole, rememberedLine' }, async () => {
  const m = await mount(<TaiMemoryPanel />);
  for (let i = 0; i < 40 && !q(m.host, '[data-memory-list]'); i++) await act(async () => { await settle(30); });
  const list = q(m.host, '[data-memory-list]')!; assert.ok(list, 'the list is on screen');
  const ids = qa(list, '[data-memory]').map(li => li.getAttribute('data-memory'));
  assert.equal(ids.length, 25, 'all 25 are listed (no cut at 20)'); assert.ok(ids.includes('mem-25') && ids.includes('mem-21'), 'the ones past the old cut are there');
  assert.ok(!ids.some(id => String(id).startsWith('mem-10') && Number(String(id).slice(4)) >= 100), 'no conversation summary is in it');
  assert.ok(list.classList.contains('is-whole'), 'the list has the class that removes its own scroll');
  const help = words(q(m.host, '[data-tai-memory-main]'));
  assert.ok(help.includes(rememberedLine(25, 3)), 'the line over it is rememberedLine(25, 3)');
  assert.match(rememberedLine(25, 3), /^25 things remembered/); assert.match(rememberedLine(25, 3), /3 conversation summaries/);
  await m.unmount();
});

finishEvidenceSuite('v6.8.8.8 s2 Gate S mounted: Today lists what a test run taught first with the badge and one Undo-all of his press; the Memory screen lists every memory it counts');

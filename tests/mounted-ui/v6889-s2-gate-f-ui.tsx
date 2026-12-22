// v6.8.8.9 session 2, Gate F mounted (F1 to F3): every brain's use in one place. The real PrivateCloudUse (Check-up › System & Spend) with
// its BrainUseList and TiaQuotaChip over stand-in readers of made-up numbers; the paid spend (brains/paidSpend.ts) over the REAL
// launcher use service (scripts/locai-paid-account.mjs, with the launcher's own guard and body reader) served on loopback, so
// the stand-in obeys the real gate (house rule 22). No model, no Mac, no network beyond loopback. $0.
// Proves: the list holds four rows in the order he chooses brains (pcc, cloud-pro, local, paid), each with its words (turns, tokens,
//   dollars today and this month, what is left, an outside estimate said as one, a call without a price counted); a part that
//   cannot be read says "not read", never zero; it says it is reading first; the chip's hover carries every brain's line; the
//   paid spend moves the browser's rows to the launcher once (the browser's copy is dropped, a second move is refused and nothing
//   is counted twice) and then reads the launcher's; a new paid call is written to the launcher; with no launcher the browser's
//   own rows stand in.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer, type Server } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivateCloudUse, BrainUseList } from '../../src/components/PrivateCloudUse';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { setPccAccountTransportForTests, resetPccAccountForTests, type PccAccount, type PccUse } from '../../src/utils/tai/brains/pccAccount';
import { brainUseRows, brainUseLine, type BrainUse } from '../../src/utils/tai/brains/brainUse';
import { syncPaidSpend, noteSpend, paidSpendRows, resetPaidSpendForTests, PAID_SPEND_KEY, PAID_SPEND_MOVED_KEY } from '../../src/utils/tai/brains/paidSpend';
import { setPaidChoice, resetPaidChoiceForTests, paidModelOf, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidChoice';
import { createBrainUseService } from '../../scripts/locai-paid-account.mjs';
import { guardRequest, readBoundedJson } from '../../scripts/locai-local-services.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const realFetch = globalThis.fetch;   // the loopback server below is reached with the real one
const noLauncher = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
globalThis.fetch = noLauncher;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: Element | Document, sel: string) => h.querySelector(sel) as HTMLElement | null;
const mountNode = async (node: React.ReactNode, ms = 120) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(ms); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const NOW = Date.UTC(2031, 0, 15, 15);   // a made-up fixed clock
const counts = (answered: number) => ({ answered, refused: 0, notReached: 0, byKind: { conversation: answered, sleep: 0, checks: 0, overrides: 0, proving: 0 } });
const USE: PccUse = { at: NOW, days: 30, today: '2031-01-15', dayRows: [{ day: '2031-01-15', calls: 12, routes: { pcc: counts(12), 'cloud-pro': counts(0) } }], conversations: [] } as unknown as PccUse;
const route = (id: string, answered: number, limit: number, basis: string) => ({ route: id, used: answered, answered, refused: 0, notReached: 0, byKind: { conversation: answered, sleep: 0, checks: 0, overrides: 0, proving: 0 }, refusals: [], limit: { value: limit, basis, at: null, from: 0 }, left: limit - answered, limited: null, turnFirst: false, reserve: 0 });
const ACCOUNT = { at: NOW, windowMs: 86_400_000, routes: { pcc: route('pcc', 12, 140, 'outside-estimate'), 'cloud-pro': route('cloud-pro', 3, 50, 'learned') }, checks: { used: 0, budget: 40, left: 40, sleepUsed: 0, sleepCap: 15, sleepLeft: 15 }, down: null } as unknown as PccAccount;
const BRAIN_USE: BrainUse = { at: NOW, moved: true,
  paid: { today: { calls: 3, usd: 0.0412, unpriced: 1 }, month: { calls: 10, usd: 1.5, unpriced: 1 }, todayByModel: [{ model: 'gemini-4-hydrogen', calls: 3, usd: 0.0412, unpriced: 1 }] },
  local: { today: { turns: 5, promptTokens: 1200, cachedPromptTokens: 800, outputTokens: 300, probes: 2 }, month: { turns: 40, promptTokens: 9000, cachedPromptTokens: 6000, outputTokens: 2000 }, usd: 0 } };
const rowTexts = (host: Element) => [...host.querySelectorAll('[data-brain-use-row]')].map(r => [r.getAttribute('data-brain-use-row'), r.textContent]);

proves({ ...C, evidence: 'production-behavior', id: 'v6889.s2.f3.the_four_rows_in_words_and_a_part_that_cannot_be_read_is_not_read_never_zero', sourceRef: 'brains/brainUse.ts brainUseRows, brainUseLine' }, () => {
  resetPaidChoiceForTests();
  const names = { local: 'Qwen 3.5 4B', paid: 'Gemini 4 Hydrogen' };
  assert.deepEqual(brainUseRows(ACCOUNT, BRAIN_USE, names).map(brainUseLine), [
    'Private cloud: 12 answered in the last 24 hours · $0.00 today · $0.00 this month · 128 of about 140 left (an outside estimate)',
    'Cloud Pro: 3 answered in the last 24 hours · $0.00 today · $0.00 this month · 47 of about 50 left',
    'On this Mac: Qwen 3.5 4B: 5 turns today · 1,500 tokens · $0.00 today · $0.00 this month',
    'Paid brain (Gemini 4 Hydrogen): 3 calls today · $0.04 today · $1.50 this month · 1 without a price']);
  assert.deepEqual(brainUseRows(null, null, { local: 'Qwen 3.5 4B' }).map(brainUseLine), [
    'Private cloud: not read · $0.00 today · $0.00 this month', 'Cloud Pro: not read · $0.00 today · $0.00 this month',
    'On this Mac: Qwen 3.5 4B: not read · $0.00 today · $0.00 this month', 'Paid brain: not read · dollars today not read · dollars this month not read'], 'unknown is never shown as zero');
  assert.match(brainUseLine(brainUseRows(ACCOUNT, { ...BRAIN_USE, paid: { ...BRAIN_USE.paid, today: { calls: 1, usd: 0.5, unpriced: 0 } } }, names)[3]!), /^Paid brain \(Gemini 4 Hydrogen\): 1 call today/, 'one call, not "1 calls"');
});

await provesAsync({ ...C, id: 'v6889.s2.f3.private_cloud_use_shows_a_row_per_brain_with_its_words_above_the_private_clouds_own_detail', sourceRef: 'src/components/PrivateCloudUse.tsx BrainUseList' }, async () => {
  resetPaidChoiceForTests(); const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  const m = await mountNode(<PrivateCloudUse read={async () => USE} readAccount={async () => ACCOUNT} readUse={async () => BRAIN_USE} />);
  try {
    const list = q(m.host, '[data-brain-use]')!; assert.equal(list.getAttribute('data-brain-use'), 'read'); assert.equal(list.getAttribute('aria-label'), "Every brain's use");
    const rows = rowTexts(m.host);
    assert.deepEqual(rows.map(r => r[0]), ['pcc', 'cloud-pro', 'local', 'paid'], 'a row per brain, in the order he chooses them');
    assert.equal(rows[0]![1], 'Private cloud: 12 answered in the last 24 hours · $0.00 today · $0.00 this month · 128 of about 140 left (an outside estimate)');
    assert.equal(rows[1]![1], 'Cloud Pro: 3 answered in the last 24 hours · $0.00 today · $0.00 this month · 47 of about 50 left');
    assert.match(String(rows[2]![1]), /^On this Mac: .+: 5 turns today · 1,500 tokens · \$0\.00 today · \$0\.00 this month$/, 'the model on this Mac: turns, tokens, $0');
    assert.equal(rows[3]![1], `Paid brain (${h.label}): 3 calls today · $0.04 today · $1.50 this month · 1 without a price`);
    assert.ok(list.compareDocumentPosition(q(m.host, '[data-use-today-pcc]')!) & 4, 'above the private cloud\'s own numbers');
    assert.equal(q(m.host, '[data-private-cloud-use]')!.getAttribute('data-private-cloud-use'), 'read', 'the private cloud\'s own detail is still there');
  } finally { await m.unmount(); resetPaidChoiceForTests(); }
});

await provesAsync({ ...C, id: 'v6889.s2.f3.the_list_says_it_is_reading_first_and_not_read_where_the_launcher_does_not_answer', sourceRef: 'PrivateCloudUse.tsx BrainUseList (reading, null readers)' }, async () => {
  let release: (u: BrainUse | null) => void = () => {};
  const slow = new Promise<BrainUse | null>(r => { release = r; });
  const a = await mountNode(<BrainUseList readAccount={async () => ACCOUNT} readUse={() => slow} />, 30);
  try {
    assert.equal(q(a.host, '[data-brain-use]')!.getAttribute('data-brain-use'), 'reading'); assert.match(a.host.textContent ?? '', /Every brain's use: reading…/); assert.equal(a.host.querySelectorAll('[data-brain-use-row]').length, 0);
    await act(async () => { release(BRAIN_USE); await settle(60); });
    assert.equal(q(a.host, '[data-brain-use]')!.getAttribute('data-brain-use'), 'read'); assert.equal(a.host.querySelectorAll('[data-brain-use-row]').length, 4);
  } finally { await a.unmount(); }
  const b = await mountNode(<BrainUseList readAccount={async () => { throw new Error('down'); }} readUse={async () => null} />);
  try {
    const rows = rowTexts(b.host); assert.equal(rows.length, 4, 'four rows even when nothing could be read');
    for (const r of rows) assert.match(String(r[1]), /not read/, `${r[0]}: said as not read`); assert.ok(!rows.some(r => /: 0 (turns|calls|answered)/.test(String(r[1]))), 'none of them says zero');
  } finally { await b.unmount(); }
});

await provesAsync({ ...C, id: 'v6889.s2.f3.the_chip_hover_carries_every_brains_line', sourceRef: 'src/components/TiaQuotaChip.tsx (readBrainUse, brainUseRows, brainUseLine)' }, async () => {
  resetPccAccountForTests(); resetPaidChoiceForTests(); setPccAccountTransportForTests((async () => new Response(JSON.stringify(ACCOUNT), { status: 200 })) as unknown as typeof fetch);
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => { asked.push(String(url)); return String(url) === '/launcher/tai/use/brains' ? new Response(JSON.stringify(BRAIN_USE), { status: 200 }) : new Response('{}', { status: 404 }); }) as unknown as typeof fetch;
  const m = await mountNode(<TiaQuotaChip />, 150);
  try {
    const title = q(m.host, '[data-tia-quota-chip]')!.getAttribute('title')!;
    assert.ok(asked.includes('/launcher/tai/use/brains'), 'the chip read the launcher\'s use'); assert.match(title, /Every call, day by day: Check-up › System & Spend › Every brain's use/);
    assert.match(title, /Every brain: Private cloud: 12 answered in the last 24 hours/); assert.match(title, /On this Mac: .+: 5 turns today/); assert.match(title, /Paid brain: 3 calls today · \$0\.04 today/);
  } finally { await m.unmount(); globalThis.fetch = noLauncher; setPccAccountTransportForTests(null); resetPccAccountForTests(); }
  setPccAccountTransportForTests((async () => new Response(JSON.stringify(ACCOUNT), { status: 200 })) as unknown as typeof fetch);
  const bare = await mountNode(<TiaQuotaChip />, 150);
  try { assert.doesNotMatch(q(bare.host, '[data-tia-quota-chip]')!.getAttribute('title')!, /Every brain:/, 'with no use to read the hover is what it was'); } finally { await bare.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

/* ── F1: the paid spend over the real launcher use service ── */
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
interface Launcher { base: string; fetchImpl: typeof fetch; rows: () => Promise<Array<Record<string, any>>>; post: (path: string, body: unknown) => Promise<{ code: number; body: any }>; close: () => Promise<void> }
async function launcher(): Promise<Launcher> {
  const svc = createBrainUseService({ dir: mkdtempSync(join(tmpdir(), 'locai-use-ui-')), now: () => Date.now(), guardRequest, readBoundedJson });
  const server: Server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const fetchImpl = ((url: string, init?: RequestInit) => realFetch(`${base}${String(url).replace(/^\/launcher/, '')}`, init)) as typeof fetch;
  const post = async (path: string, body: unknown) => { const r = await realFetch(`${base}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { code: r.status, body: await r.json() }; };
  return { base, fetchImpl, post, rows: async () => (await (await realFetch(`${base}/tai/use/paid/rows`, { headers: H })).json()).rows, close: () => new Promise<void>(r => server.close(() => r())) };
}
const T = Date.now();   // the rows are made up; they only need to be in the past and inside the retention window
const BROWSER_ROWS = [{ at: T - 3 * 3_600_000, run: 'r0', conversation: 'conv-a', model: 'gemini-4-hydrogen', usd: 0.01, what: 'answer' }, { at: T - 2 * 3_600_000, run: 'r0', conversation: 'conv-a', model: 'gemini-4-hydrogen', usd: null, what: 'query' }];
const clean = () => { resetPaidSpendForTests(); globalThis.fetch = noLauncher; };

await provesAsync({ ...C, id: 'v6889.s2.f1.the_browsers_paid_rows_move_to_the_launcher_once_and_are_then_read_from_there', sourceRef: 'brains/paidSpend.ts syncPaidSpend (read, move, marker); scripts/locai-paid-account.mjs /tai/use/paid/move' }, async () => {
  clean(); const L = await launcher();
  try {
    globalThis.localStorage.setItem(PAID_SPEND_KEY, JSON.stringify(BROWSER_ROWS));
    assert.equal(paidSpendRows().length, 2, 'before the launcher answers, the browser\'s own rows stand in'); await settle(30); resetPaidSpendForTests(); globalThis.localStorage.setItem(PAID_SPEND_KEY, JSON.stringify(BROWSER_ROWS));
    assert.equal(await syncPaidSpend(L.fetchImpl), true, 'the launcher answered');
    const held = await L.rows(); assert.deepEqual(held.map(r => [r.model, r.usd, r.what]), [['gemini-4-hydrogen', 0.01, 'answer'], ['gemini-4-hydrogen', null, 'query']], 'the browser\'s rows are in the launcher, oldest first, a missing price kept as none');
    assert.equal(globalThis.localStorage.getItem(PAID_SPEND_KEY), null, 'the browser\'s copy is dropped'); assert.equal(globalThis.localStorage.getItem(PAID_SPEND_MOVED_KEY), '1', 'and the browser remembers it moved');
    assert.deepEqual(paidSpendRows().map(r => [r.model, r.usd, r.what, r.conversation]), [['gemini-4-hydrogen', 0.01, 'answer', 'conv-a'], ['gemini-4-hydrogen', null, 'query', 'conv-a']], 'now read from the launcher, with the conversation id');
    // a second move is refused and nothing is counted twice
    const again = await L.post('/tai/use/paid/move', { rows: BROWSER_ROWS }); assert.equal(again.code, 409); assert.deepEqual(again.body, { moved: 0, already: true });
    globalThis.localStorage.setItem(PAID_SPEND_KEY, JSON.stringify(BROWSER_ROWS)); resetPaidSpendForTests(); globalThis.localStorage.setItem(PAID_SPEND_MOVED_KEY, '1');   // a new page: its storage was refilled by an old tab
    await syncPaidSpend(L.fetchImpl); assert.equal((await L.rows()).length, 2, 'the launcher still holds two rows, not four'); assert.equal(paidSpendRows().length, 2);
  } finally { clean(); await L.close(); }
});

await provesAsync({ ...C, id: 'v6889.s2.f1.a_new_paid_call_is_written_to_the_launcher_and_shown_at_once', sourceRef: 'brains/paidSpend.ts noteSpend → postRow → /tai/use/paid' }, async () => {
  clean(); const L = await launcher();
  try {
    globalThis.localStorage.setItem(PAID_SPEND_KEY, JSON.stringify(BROWSER_ROWS)); assert.equal(await syncPaidSpend(L.fetchImpl), true);
    noteSpend(0.0234, { conversation: 'conv-b', model: 'claude-sonnet-5-5', what: 'answer', at: T - 60_000 });
    assert.equal(paidSpendRows().length, 3, 'shown at once'); for (let i = 0; i < 100 && (await L.rows()).length < 3; i++) await settle(10);
    const held = await L.rows(); assert.equal(held.length, 3, 'and kept by the launcher'); assert.deepEqual(held.at(-1), { at: T - 60_000, model: 'claude-sonnet-5-5', usd: 0.0234, what: 'answer', conversation: 'conv-b', run: held.at(-1)!.run });
    assert.equal(globalThis.localStorage.getItem(PAID_SPEND_KEY), null, 'nothing is written to the browser\'s storage any more');
  } finally { clean(); await L.close(); }
});

await provesAsync({ ...C, id: 'v6889.s2.f1.with_no_launcher_the_browsers_own_rows_stand_in_and_a_call_is_kept_there', sourceRef: 'brains/paidSpend.ts readRows (launcherRows null), noteSpend' }, async () => {
  clean();
  globalThis.localStorage.setItem(PAID_SPEND_KEY, JSON.stringify(BROWSER_ROWS));
  assert.equal(await syncPaidSpend(noLauncher), false, 'the launcher did not answer'); assert.equal(paidSpendRows().length, 2, 'the browser\'s rows are shown'); assert.equal(globalThis.localStorage.getItem(PAID_SPEND_MOVED_KEY), null, 'nothing is marked moved');
  noteSpend(0.01, { model: 'gemini-4-hydrogen', what: 'lesson', at: T - 1000 }); assert.equal(paidSpendRows().length, 3); assert.equal(JSON.parse(globalThis.localStorage.getItem(PAID_SPEND_KEY)!).length, 3, 'kept in the browser until the launcher answers');
  clean();
});

finishEvidenceSuite('v6.8.8.9 s2 Gate F mounted: a row per brain in the use list and the chip; the paid spend moved to the launcher once and read from there');

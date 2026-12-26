// v6.8.8.13 session 3 (Gate 0.4): why a read of his browser tab saw what it saw is on the turn's record, as LocAI's own codes and the
// browser's name, never an address or a title. Real here: senses/desktopBridge.ts (desktopWhy, readDesktop, desktopDataText) through
// turn/deepTools.ts runDeepTool (the desktop_context call). Stand-ins: the dispatch readDesktop is given (made-up LocAI Senses answers),
// the deep seat, and `location` (LocAI's own origin). Made-up addresses and titles; no Mac, no model, no network. $0.
// Proves: desktopWhy for LocAI's own tab, a private window, no browser, not a web page, the window behind LocAI, an ordinary page,
// LocAI's own address without the code, an unknown browser and hostile values; and that the route of a desktop_context turn carries
// those codes and nothing else.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { desktopWhy, readDesktop, type BrowserTab } from '../../src/utils/tai/senses/desktopBridge';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const HERE = 'http://localhost:5173';
Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: HERE, port: '5173' } });
const PAGE = 'https://private.example/ledger?id=7', TITLE = 'Tax return - private.example';

/** Each made-up answer from LocAI Senses, and the codes it may leave on the record. */
const CASES: Array<[string, BrowserTab, Record<string, unknown>]> = [
  ['LocAI\'s own tab', { browser: 'Google Chrome', bundleId: 'com.google.Chrome', reason: 'locai-tab' }, { reason: 'locai-tab', browser: 'Google Chrome' }],
  ['a private window', { browser: 'Safari', private: true, reason: 'private' }, { reason: 'private', browser: 'Safari' }],
  ['a private window with no reason', { browser: 'Google Chrome', private: true }, { reason: 'private', browser: 'Google Chrome' }],
  ['a window it could not read', { browser: 'Safari', private: true, reason: 'window-unreadable' }, { reason: 'window-unreadable', browser: 'Safari' }],
  ['no browser', { browser: null, reason: 'no-browser' }, { reason: 'no-browser', browser: null }],
  ['no browser, no reason', { browser: null }, { reason: 'no-browser', browser: null }],
  ['not a web page', { browser: 'Google Chrome', reason: 'not-a-web-page' }, { reason: 'not-a-web-page', browser: 'Google Chrome' }],
  ['the window behind LocAI', { browser: 'Google Chrome', url: PAGE, title: TITLE, behindLocAI: true }, { browser: 'Google Chrome', behindLocAI: true }],
  // v6.9 S1 (A2): where a page not in front was found is a code too
  ['another tab', { browser: 'Google Chrome', url: PAGE, title: TITLE, reason: 'other-tab', others: 2, behindLocAI: true }, { reason: 'other-tab', browser: 'Google Chrome', behindLocAI: true }],
  ['a minimized window', { browser: 'Google Chrome', url: PAGE, title: TITLE, reason: 'minimized-window', others: 0 }, { reason: 'minimized-window', browser: 'Google Chrome' }],
  ['behind a tools window', { browser: 'Google Chrome', url: PAGE, title: TITLE, reason: 'next-window', others: 0 }, { reason: 'next-window', browser: 'Google Chrome' }],
  ['an ordinary page', { browser: 'Google Chrome', url: PAGE, title: TITLE }, { browser: 'Google Chrome' }],
  ['LocAI\'s own address without the code', { browser: 'Google Chrome', url: 'http://127.0.0.1:5173/tia', title: 'LocAI' }, { reason: 'locai-tab', browser: 'Google Chrome' }],
  ['an unknown browser', { browser: 'Zed Browser', url: PAGE, title: TITLE }, { browser: 'other' }],
];
const HOSTILE: Array<[string, BrowserTab]> = [
  ['a sentence for a reason', { browser: 'Google Chrome', reason: 'He was reading his tax return' }],
  ['an address for a reason', { browser: 'Google Chrome', reason: PAGE }],
  ['a title for a reason', { browser: 'Google Chrome', reason: TITLE }],
  ['a title for a browser', { browser: TITLE }],
  ['an address for a browser', { browser: PAGE }],
  ['things for codes', { browser: 'Google Chrome', reason: { url: PAGE } as never, behindLocAI: false }],
];

proves({ ...C, id: 'v68813.s3.desktopwhy.each_answer_gives_its_codes_and_the_browsers_name_only', sourceRef: 'senses/desktopBridge.ts desktopWhy' }, () => {
  for (const [name, tab, want] of CASES) assert.deepEqual(desktopWhy('browser_tab', tab), want, name);
  for (const [name, tab] of HOSTILE) {
    const got = desktopWhy('browser_tab', tab);
    assert.equal(got.reason, undefined, name); assert.ok(!/private\.example|Tax return|reading/.test(JSON.stringify(got)), `${name}: ${JSON.stringify(got)}`);
    assert.ok(got.browser === 'Google Chrome' || got.browser === 'other', name);
  }
  // only a browser read has any
  for (const kind of ['finder', 'clipboard'] as const) assert.deepEqual(desktopWhy(kind, { browser: 'Google Chrome', reason: 'private' }), {});
  assert.deepEqual(desktopWhy('browser_tab', null), {}); assert.deepEqual(desktopWhy('browser_tab', 'Google Chrome'), {});
});

/* ── through the turn ── */
const seat = (): TaiResponder => ({ source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {},
  async respond() { return 'Here is what I saw.'; } }) as unknown as TaiResponder;
async function turn(tab: BrowserTab) {
  const routes: Array<Record<string, any>> = [];
  const dispatch = (async () => ({ status: 'ran', result: { value: tab } })) as never;
  await runDeepTool({ text: 'What is this page?', words: '', calls: [{ id: 'call_1', name: 'desktop_context', arguments: '{"kind":"browser_tab"}' }], seat: seat(),
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'dt-1', sessionId: 's-dt', history: [], signal: new AbortController().signal, onText: () => undefined, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: { replay: () => false, desktopOn: () => ['browser_tab'], readDesktop: ((kind: never, o: never) => readDesktop(kind, o, { dispatch })) as never } });
  return { routes, read: routes.filter(r => r.desktopRead).at(-1)!.desktopRead as Record<string, unknown> };
}

await provesAsync({ ...C, id: 'v68813.s3.desktopwhy.the_turns_record_carries_those_codes_and_no_address_or_title', sourceRef: 'turn/deepTools.ts runDeepTool (desktop_context); senses/desktopBridge.ts readDesktop' }, async () => {
  for (const [name, tab, want] of CASES) {
    const r = await turn(tab);
    assert.deepEqual(r.read, { kind: 'browser_tab', ok: true, status: 'ran', ...want }, name);
    const all = JSON.stringify(r.routes);
    assert.ok(!/private\.example|Tax return|Zed Browser|127\.0\.0\.1|localhost|https?:/.test(all), `${name}: ${all}`);
  }
  for (const [name, tab] of HOSTILE) {
    const all = JSON.stringify((await turn(tab)).routes);
    assert.ok(!/private\.example|Tax return|reading|https?:/.test(all), `${name}: ${all}`);
  }
  // a read macOS refused: its code, never its message
  const routes = await (async () => {
    const got: Array<Record<string, any>> = [];
    const dispatch = (async () => ({ status: 'failed', error: Object.assign(new Error(`Could not read ${PAGE}`), { code: 'automation-denied' }) })) as never;
    const out = await readDesktop('browser_tab', {}, { dispatch }); got.push(out.why ?? {});
    return got;
  })();
  assert.deepEqual(routes, [{ reason: 'automation-denied' }]);
});

finishEvidenceSuite('v6.8.8.13 s3 Gate 0.4: why a tab read saw what it saw, as codes only');

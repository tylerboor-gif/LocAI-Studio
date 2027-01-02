// v6.8.8.11 session 2, Gate C (the Desktop Bridge's first grant): macOS asks once per app whether LocAI Senses may control Finder,
// Chrome or Safari, and the read's 5 s ended it before he could press Allow. "Test permission" (testDesktopBridge) brings the
// question up in Settings. Real here: senses/desktopBridge.ts, the governed dispatcher, nativeClient, and browser/computerUse.ts
// (runWebErrand with its own tab read). Stand-ins: the launcher's transport, which hands each call to fixture-senses.mjs's
// desktopBridge twin (the same rules as the Swift module). Made-up files and addresses. No Mac, no model, no network. $0.
// Proves: Finder's card asks Finder once and the browser card asks Chrome then Safari; the lines for allowed, not open, refused and
// unanswered; Stop before the next app; nothing is sent while off; no ordinary read sends firstGrant; an unanswered question is a
// failure or a refusal, never "uncertain"; she shows what she is reading; the web errand's tab read ends with Stop.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { testDesktopBridge, readDesktop, DESKTOP_CAPABILITY_IDS } from '../../src/utils/tai/senses/desktopBridge';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { currentWork, resetWorkForTests } from '../../src/utils/tai/hands/events';
import { runWebErrand, NO_SITE_LINE } from '../../src/utils/tai/browser/computerUse';
import { setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, draftFor } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS, DESKTOP_PAGE_DEADLINE_MS } from '../../scripts/tai-native/desktop-bridge.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ── the launcher: each call goes to the stand-in's module ── */
const behave = new Set<string>();
let twin = createSensesTwins({ behave }).desktopBridge as unknown as { invoke(call: unknown): void };
type Sent = { module: string; op: string; args: Record<string, unknown>; deadlineMs?: number; signal?: AbortSignal | null };
let sent: Sent[] = [];
/** A call the launcher holds until the page gives it up (macOS's question still on his screen). */
let hold: ((s: Sent) => boolean) | null = null, held: (() => void) | null = null;
let override: { code: string; message: string } | null = null;
setNativeTransportForTests((async (_input: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body)), s: Sent = { module: b.module, op: b.op, args: b.args, deadlineMs: b.deadlineMs, signal: init?.signal };
  sent.push(s);
  if (hold?.(s)) {
    assert.ok(init?.signal, 'a held call carries a signal to end it with');
    await new Promise<void>((_, reject) => { init!.signal!.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true }); held?.(); });
  }
  let frame: unknown = null;
  const receipt = { callId: 'c', module: b.module, op: b.op, resultClass: 'ok', ms: 1 };
  if (override) frame = { t: 'error', ...override, receipt };
  else twin.invoke({ op: b.op, args: b.args, finish: (result: unknown) => { frame = { t: 'result', result, receipt }; }, fail: (code: string, message: string) => { frame = { t: 'error', code, message, receipt }; } });
  return new Response(`${JSON.stringify(frame)}\n`, { status: 200 });
}) as typeof fetch);

const LEDGERS = ['desktop-finder', 'desktop-browser', 'desktop-clipboard'];
let armed = true;
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(),
  native: { apps: { senses: { state: 'ready', modules: [{ id: 'desktopBridge', version: '1', operations: ['finderSelection', 'browserTab', 'clipboard'], readiness: 'ready', readinessReason: '', permission: 'not-required' }] } } } as never,
  consent: { capabilities: LEDGERS.map(id => ({ id, kind: 'standing', armed, standing: armed, canStand: true })) as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));

function fresh(...on: string[]) {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetWorkForTests(); localStorage.clear();
  for (const id of DESKTOP_CAPABILITY_IDS) setCapabilitySwitch(id, true);
  behave.clear(); for (const b of on) behave.add(b);
  twin = createSensesTwins({ behave }).desktopBridge as never;
  sent = []; hold = null; held = null; override = null; armed = true;
}
const CHROME = 'com.google.Chrome', SAFARI = 'com.apple.Safari';
/** What was sent, without his never-touch list (checked on its own) and the port LocAI is open at (v6.8.8.13 s1). */
const bare = (s: Sent) => { const { neverTouch, pausedSeeds, ownPort, ...args } = s.args; return [s.op, args]; };
const lines = async (kind: 'finder' | 'browser_tab' | 'clipboard') => (await testDesktopBridge(kind)).map(l => [l.app, l.ok, l.line]);

await provesAsync({ ...C, id: 'v68811.s2.gc.finder_is_asked_once_and_the_browser_card_asks_chrome_then_safari', sourceRef: 'senses/desktopBridge.ts testDesktopBridge and the executors' }, async () => {
  fresh();
  const asked: string[] = [];
  assert.deepEqual(await testDesktopBridge('finder', { onApp: a => asked.push(a) }), [{ app: 'Finder', ok: true, line: 'Finder: allowed.' }]);
  assert.deepEqual(sent.map(bare), [['finderSelection', { firstGrant: true }]]);
  assert.equal(sent[0]!.deadlineMs, DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS);
  sent = [];
  assert.deepEqual(await testDesktopBridge('browser_tab', { onApp: a => asked.push(a) }), [{ app: 'Google Chrome', ok: true, line: 'Google Chrome: allowed.' }, { app: 'Safari', ok: true, line: 'Safari: allowed.' }]);
  assert.deepEqual(sent.map(bare), [['browserTab', { firstGrant: true, browser: CHROME }], ['browserTab', { firstGrant: true, browser: SAFARI }]]);
  assert.ok(sent.every(s => s.deadlineMs === DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS && Array.isArray(s.args.neverTouch) && Array.isArray(s.args.pausedSeeds)), 'each carries his never-touch list');
  assert.deepEqual(asked, ['Finder', 'Google Chrome', 'Safari']);
  sent = [];
  assert.deepEqual(await testDesktopBridge('clipboard'), []); assert.equal(sent.length, 0, 'the clipboard needs no such permission');
});

await provesAsync({ ...C, id: 'v68811.s2.gc.each_answer_has_its_line_not_open_refused_and_unanswered', sourceRef: 'testDesktopBridge lines over the stand-in' }, async () => {
  fresh('desktop-app-closed');
  assert.deepEqual(await lines('browser_tab'), [['Google Chrome', null, 'Google Chrome is not open, so it was not asked.'], ['Safari', null, 'Safari is not open, so it was not asked.']]);
  fresh('desktop-automation-denied');
  assert.deepEqual(await lines('finder'), [['Finder', false, 'macOS has not let LocAI Senses read Finder. Allow it in System Settings › Privacy & Security › Automation.']]);
  fresh('desktop-automation-pending');
  const [[app, ok, line]] = await lines('finder') as [[string, boolean, string]];
  assert.deepEqual([app, ok], ['Finder', false]); assert.match(line, /^macOS may be asking whether LocAI Senses may control Finder\. Choose Allow there/); assert.ok(line.length <= 240);
});

await provesAsync({ ...C, id: 'v68811.s2.gc.stop_ends_the_question_and_the_next_app_is_not_asked', sourceRef: 'testDesktopBridge signal → dispatchCapability → nativeInvoke' }, async () => {
  fresh(); const ac = new AbortController();
  hold = () => true; const reached = new Promise<void>(r => { held = r; });
  const run = testDesktopBridge('browser_tab', { signal: ac.signal });
  await reached; ac.abort();
  assert.equal(sent[0]!.signal!.aborted, true, 'the call to the launcher is ended too');
  const out = await run;
  assert.deepEqual(out.map(l => [l.app, l.ok]), [['Google Chrome', false]]);
  assert.deepEqual(sent.map(s => s.args.browser), [CHROME], 'Safari is never asked');
  sent = []; assert.deepEqual(await testDesktopBridge('browser_tab', { signal: ac.signal }), []); assert.equal(sent.length, 0);
});

await provesAsync({ ...C, id: 'v68811.s2.gc.nothing_is_sent_while_the_ability_is_off', sourceRef: 'dispatcher readiness and switches over testDesktopBridge' }, async () => {
  for (const off of [() => { for (const id of DESKTOP_CAPABILITY_IDS) setCapabilitySwitch(id, false); }, () => { armed = false; }]) {
    fresh(); off();
    const out = [...await testDesktopBridge('finder'), ...await testDesktopBridge('browser_tab')];
    assert.deepEqual(out.map(l => l.ok), [false, false, false]); assert.ok(out.every(l => l.line && !/allowed\.$/.test(l.line)));
    assert.equal(sent.length, 0);
  }
});

await provesAsync({ ...C, id: 'v68811.s2.gc.no_ordinary_read_sends_firstGrant_whatever_its_args_carry', sourceRef: 'senses/desktopBridge.ts executors (testing), readDesktop' }, async () => {
  fresh();
  for (const kind of ['finder', 'browser_tab', 'clipboard'] as const) assert.equal((await readDesktop(kind)).ok, true, kind);
  for (const id of DESKTOP_CAPABILITY_IDS) for (const firstGrant of ['true', 1, false, undefined]) {
    const r = await dispatchCapability({ id, requestedBy: 'conductor', args: { firstGrant, browser: SAFARI, app: 'Finder' }, why: 'test' });
    assert.equal(r.status, 'ran', r.reason);
  }
  assert.equal(sent.length, 3 + 12);
  for (const s of sent) assert.deepEqual(bare(s)[1], {}, `${s.op}: ${JSON.stringify(s.args)}`);
  assert.equal(sent.find(s => s.op === 'finderSelection')!.deadlineMs, DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS);
  assert.equal(sent.find(s => s.op === 'clipboard')!.deadlineMs, DESKTOP_PAGE_DEADLINE_MS);
});

await provesAsync({ ...C, id: 'v68811.s2.gc.an_unanswered_question_is_a_failure_never_uncertain', sourceRef: 'dispatch.ts isUncertainError over AUTOMATION_PENDING' }, async () => {
  const go = () => dispatchCapability({ id: 'sense.desktop.finder', requestedBy: 'conductor', args: {}, why: 'test' });
  fresh('desktop-automation-pending');
  const r = await go(); assert.ok(r.status === 'failed' || r.status === 'refused', r.status);
  assert.match(String((r.error as Error | undefined)?.message ?? r.reason), /Choose Allow there/);
  const read = await readDesktop('finder'); assert.equal(read.ok, false); assert.notEqual(read.status, 'uncertain'); assert.match(read.text, /not read\. macOS may be asking/);
  // the same assertion does catch a reason worded as a timeout: a stand-in launcher that says one
  fresh(); override = { code: 'AUTOMATION_PENDING', message: 'Finder timed out.' };
  assert.equal((await go()).status, 'uncertain');
});

await provesAsync({ ...C, id: 'v68811.s2.gc.she_shows_what_she_is_reading_while_macOS_may_be_asking', sourceRef: 'dispatch.ts READ_WORK' }, async () => {
  for (const [id, caption] of [['sense.desktop.finder', 'Reading your Finder selection'], ['sense.desktop.browser', 'Reading your browser tab']] as const) {
    fresh(); const ac = new AbortController(); hold = () => true; const reached = new Promise<void>(r => { held = r; });
    const run = dispatchCapability({ id, requestedBy: 'conductor', args: {}, signal: ac.signal, why: 'test' });
    await reached; assert.equal(currentWork()?.caption, caption); ac.abort(); await run; assert.equal(currentWork(), null);
  }
  // his Test permission reads nothing, so it does not say it is reading
  fresh(); hold = () => true; const reached = new Promise<void>(r => { held = r; }); const ac = new AbortController();
  const run = testDesktopBridge('finder', { signal: ac.signal });
  await reached; assert.equal(currentWork()?.caption, 'Asking macOS for permission'); ac.abort(); await run;
});

await provesAsync({ ...C, id: 'v68811.s2.gc.the_web_errands_tab_read_ends_with_stop', sourceRef: 'browser/computerUse.ts runWebErrand → activeTabUrl(ctx.signal)' }, async () => {
  fresh(); saveCloudPrefs({ zeroEgress: false }); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true); setPaidChoice(draftFor('anthropic'));
  const ac = new AbortController(); hold = () => true; const reached = new Promise<void>(r => { held = r; });
  let opened = 0;
  const deps = { allowed: () => true, ops: () => { opened++; return {} as never; } };
  const run = runWebErrand({ goal: 'hours' }, { signal: ac.signal }, deps);
  await reached; assert.deepEqual(sent.map(bare), [['browserTab', {}]]);
  ac.abort(); assert.equal(sent[0]!.signal!.aborted, true, 'Stop ends the tab read');
  const x = await run; assert.deepEqual([x.ok, x.said], [false, NO_SITE_LINE]); assert.equal(opened, 0);
  let given: AbortSignal | undefined; const other = new AbortController();
  await runWebErrand({ goal: 'hours' }, { signal: other.signal }, { ...deps, activeTab: async (signal?: AbortSignal) => { given = signal; return null; } });
  assert.equal(given, other.signal);
});

await provesAsync({ ...C, id: 'v69.s1.a2.a_web_errand_starts_only_from_a_page_he_has_on_screen', sourceRef: 'browser/computerUse.ts activeTabUrl; fixture-senses.mjs desktop-browser-*' }, async () => {
  const deps = { allowed: () => true, ops: () => ({}) as never };   // no browser behind it: a page taken fails at "open"
  for (const [behaviour, taken] of [[null, true], ['desktop-browser-locai', true], ['desktop-browser-utility', true], ['desktop-browser-locai-tabs', false], ['desktop-browser-minimized', false], ['desktop-browser-only-locai', false]] as const) {
    fresh(...(behaviour ? [behaviour] : [])); saveCloudPrefs({ zeroEgress: false }); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true); setPaidChoice(draftFor('anthropic'));
    const x = await runWebErrand({ goal: 'hours' }, {}, deps);
    assert.deepEqual(sent.map(s => s.op), ['browserTab'], String(behaviour));
    assert.deepEqual([x.state, x.said], taken ? ['failed', "I couldn't open example.com in my browser."] : ['refused', NO_SITE_LINE], String(behaviour));
  }
});

setNativeTransportForTests(null); setDispatchInputsForTests(null); resetDispatcherForTests(); resetShortcutPrefsForTests(); resetPaidBrainForTests(); setPaidKeysForTests(null as never);
finishEvidenceSuite('v6.8.8.11 s2 Gate C — Test permission, firstGrant only on his press, an unanswered question is not uncertain, Stop ends the tab read');

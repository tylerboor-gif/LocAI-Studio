// v6.8.8.3 corrective G2b, mounted: Ty's seven notes on TIA's rail and pages (docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md, G2b).
//   The Companion's right rail in Ty's order, with no fold in it; every brain card shown; Qwen's pills only with Qwen; the hybrid
//   card's parameters and its Deep brain radiogroups (v6.8.8.11 s5, rule 19: the Local brain switch and the setup recap are removed; Tools and Wake
//   phrases open from quiet pills; the history link is one of the rail's links); "Working on" is only work running now; the minutes card's
//   Settings pill and popover; the shared DetailPill (nothing mounted until asked, Escape returns focus).
// jsdom has no layout: order is document order, never pixels (the browser layout is scripts/boot-check.mjs). The real
// TestLab / TaiAppHost mount, the real launcher store for the Activity records. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { DetailPill } from '../../src/components/ui';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import type { SleepStatus } from '../../src/utils/tai/sleep/client';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { loadDeepBrainChoice, DEEP_BRAIN_OPTIONS } from '../../src/utils/tai/brains/deepSeat';
import { setActivityTransportForTests, activityAppend, activityList, activityDelete, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined, what = 'something to click') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const escape = (el: EventTarget) => { const e = document.createEvent('Event') as Event & { key: string }; e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: 'Escape' }); el.dispatchEvent(e); };
// The test DOM has no focus model: record focus() calls (as export-button-portal does). Never hand a DOM node to assert.equal:
// printing a linkedom node on failure never finishes.
const elementProto = Object.getPrototypeOf(Object.getPrototypeOf(document.createElement('button')));
let focusedNode: Element | null = null;
Object.defineProperty(elementProto, 'focus', { configurable: true, value(this: Element) { focusedNode = this; } });
Object.defineProperty(document, 'activeElement', { configurable: true, get: () => focusedNode });
const html = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ');

// The launcher: the real store for the Activity records; every other call answers like a stopped launcher (no provider, no network).
const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setActivityTransportForTests(localFetch); setMemoryTransportForTests(localFetch);
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const u = String(input);
  assert.ok(u.startsWith('/launcher/'), `no provider endpoint: ${u}`);
  if (/^\/launcher\/tai\/remote\/(inbox|stop)\b/.test(u)) return Response.json({ enabled: false, item: null, seq: 0 });
  if (/^\/launcher\/tai\/(activity|triggers)/.test(u)) return Response.json(/triggers/.test(u) ? { triggers: [], runs: [], pending: [], loadError: null, now: 0 } : { entries: [], retention: '1-year' });
  if (u.startsWith('/launcher/tai/memory/')) return Response.json({ error: 'not in this test' }, { status: 503 });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;

async function mountCompanion() {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div');
  host.className = 'app-shell'; document.body.append(host, rail, usage);
  const root = createRoot(host);
  saveTaiTransportPreference('qwen-apple');
  await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(250);
  return { host, rail, usage, close: async () => { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); saveTaiTransportPreference('qwen-apple'); } };
}
/** Document order of selectors inside one container: every one must exist, and each must come after the one before it. */
function assertOrder(within: Element, sels: string[], what: string) {
  const all = [...within.querySelectorAll('*')];   // the test DOM's compareDocumentPosition is not reliable; index in document order
  const at = sels.map(s => { const el = within.querySelector(s); assert.ok(el, `${what}: ${s} is present`); return all.indexOf(el!); });
  sels.forEach((s, i) => { if (i) assert.ok(at[i]! > at[i - 1]!, `${what}: ${s} comes after ${sels[i - 1]}`); });
}

const host = document.createElement('div'); document.body.appendChild(host);
const root = createRoot(host);
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
try {
  /* ── 1–5: the Companion's right rail, hybrid card chosen ─────────────────────────────────────────────────────────── */
  const m = await mountCompanion();
  try {
    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.rail_in_ty_order_and_usage_slot_ends_with_session_usage', evidence: ['production-mount'], sourceRef: 'TaiCompanion TaiStage (settings) + TaiConversation parts + TaiAppHost usage slot' }, async () => {
      const ctx = m.rail.querySelector('[data-tai-contextual-settings]')!;
      assert.ok(ctx, 'the Companion settings are in the right rail');
      assert.match(ctx.querySelector('h3')!.textContent!, /^TIA · intelligence & session$/, 'the rail\'s heading');
      assert.ok(m.rail.querySelector('[data-tai-brain-settings]'), 'the hybrid card is chosen, so its brain settings are present');
      assert.equal(m.rail.querySelector('[data-tai-mode-selector]')!.getAttribute('data-tai-picked'), 'qwen-apple');
      // v6.8.8.11 s5 (Gate B, Ty 12-22 locked) replaces Gate R's order: working mode, style, cards, Deep brain, parameters, session
      // start, then the quiet pills (Tools, Wake phrases). (v6886-gate-r-rail-order.tsx runs it for every card.)
      assertOrder(ctx, ['h3', '[data-tai-working-mode]', '[data-tai-behavior-fold]', '[data-taui-session="cards"]', '[data-taui-session="cards"] [data-tai-mode-selector]',
        '[data-tai-brain-settings]', '[data-tai-model-settings]', '[data-taui-session="start"]', '[data-taui-session="start"] [data-tai-disclosure]',
        '[data-tai-rail-folds="session"]', '[data-tai-rail-fold="tools"]', '[data-tai-rail-fold="wake"]'], 'the rail');
      assert.equal(ctx.querySelector('[data-tai-setup], [data-tai-history-link], [data-taui-session="history"]'), null, 'no setup recap and no second way to Activity');
      assert.ok(ctx.querySelector('[data-taui-session="start"] [data-tai-disclosure]'), 'the cost and privacy block is in the start part');
      assert.equal(m.rail.querySelector('[data-tai-usage-context]'), null, 'with a usage slot the rail itself carries no usage');
      // the usage slot: the Shortcuts and Readiness pills, the status, the links, the retired notice, then TIA session usage LAST
      // (the retired-Background-presence notice appears only for an owner who had it on; when it shows it sits before the usage)
      const slot = ['[data-tai-rail-fold="shortcuts"]', '[data-tai-rail-fold="readiness"]', '[data-tai-diagnostics-slot]', '[data-tai-rail-status]', '[data-tai-rail-links]', ...(m.usage.querySelector('[data-tai-background-presence-retired]') ? ['[data-tai-background-presence-retired]'] : []), '[data-tai-usage-session]'];
      assertOrder(m.usage, slot, 'the usage slot');
      assert.ok(m.usage.lastElementChild!.querySelector('[data-tai-usage-session]') || m.usage.lastElementChild!.hasAttribute('data-tai-usage-session'), 'TIA session usage is the last block in the slot');
    });

    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.no_fold_and_no_deleted_lines_in_the_rail', evidence: ['production-mount'], sourceRef: 'TaiConversation / TaiCompanion rail parts, TaiSessionUsage' }, async () => {
      for (const [name, el] of [['rail', m.rail], ['usage slot', m.usage]] as const) {
        assert.equal(el.querySelectorAll('details, summary, .ui-disclosure, .ui-disclosure-button').length, 0, `no fold in the ${name}`);
        assert.doesNotMatch(html(el), /These controls reuse the Studio settings rail/, `${name}: the explanatory line is gone`);
        assert.doesNotMatch(html(el), /Retained session facts/, `${name}: the retained-facts line is gone`);
        assert.equal(el.querySelector('[data-tai-usage-provenance]'), null, `${name}: no usage provenance line`);
      }
      assert.equal(m.rail.querySelector('[data-tai-other-voices]'), null, 'no Other voices fold');
    });

    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.every_brain_card_shown_cloud_cards_ordinary', evidence: ['production-mount'], sourceRef: 'TaiConversation brain chooser' }, async () => {
      const ids = [...m.rail.querySelectorAll('[data-tai-mode-selector] [data-tai-model-card]')].map(c => c.getAttribute('data-tai-model-card')!);
      for (const id of ['qwen-apple', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid']) assert.ok(ids.includes(id), `${id} is shown`);
      // v6.8.8.13 s5 (C2, rule 19): Apple on its own waits under More brains, and is an ordinary card of the same chooser there
      assert.ok(!ids.includes('apple-intelligence'), 'put away until asked');
      await click(m.rail.querySelector('[data-tai-more-brains]'));
      assert.equal(!!m.rail.querySelector('[data-tai-mode-selector] [data-tai-model-card="apple-intelligence"]'), true, 'apple-intelligence under More brains');
      await click(m.rail.querySelector('[data-tai-more-brains]'));
      assert.ok(!ids.includes('qwen'), 'the Qwen card is retired (v6.8.8.9 s2, E2)');
      assert.ok(ids.indexOf('xai-realtime') > ids.indexOf('qwen-apple') && ids.indexOf('gemini-live-free') > ids.indexOf('xai-realtime'), 'Grok and Gemini follow the local cards');
      for (const id of ['xai-realtime', 'gemini-live-free']) assert.ok(m.rail.querySelector(`[data-tai-model-card="${id}"]`)!.closest('[data-tai-mode-selector]'), `${id} is an ordinary card in the one chooser`);
    });

    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.hybrid_params_apple_only_and_no_qwen_card', evidence: ['production-mount'], sourceRef: 'TaiModelSettings (hybrid: the Apple on-device pill); the Qwen card is retired (v6.8.8.9 s2, E2)' }, async () => {
      // hybrid chosen: Apple's section; there is no Qwen card to pick (it was retired in v6.8.8.9 session 2)
      const params = m.rail.querySelector('[data-tai-model-settings]')!;
      // v6.8.8.11 Gate Z.0 (rule 19): Apple's parameters open from their pill of one line, so the deep brain's own stand right under its choice.
      assert.equal(params.querySelector('[data-tai-config-section="apple"]'), null, 'not spread out in the rail');
      await click(params.querySelector('[data-tai-apple-fold] .ui-detail-pill'), 'the Apple pill');
      assert.ok(document.querySelector('.ui-popover [data-tai-config-section="apple"]'), 'the hybrid card shows Apple\'s parameters');
      await click(document.querySelector('.ui-popover [aria-label*="Close"]'), 'close');
      assert.equal(m.rail.querySelector('[data-tai-card-pick="qwen"], [data-tai-model-card="qwen"]'), null, 'no Qwen card to pick');
    });

    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.no_qwen_pills_on_any_card', evidence: ['production-mount'], sourceRef: 'TaiConversation brainCard (taui-model-modes): the Qwen card and its pills are retired (v6.8.8.9 s2, E2)' }, async () => {
      assert.equal(m.rail.querySelector('.taui-model-modes'), null, 'hybrid chosen: no Qwen pills');
      assert.equal(m.rail.querySelector('[data-tai-mode-option="qwen-text"], [data-tai-mode-option="qwen-local"]'), null);
      await click(m.rail.querySelector('[data-tai-more-brains]'));   // v6.8.8.13 s5 (C2, rule 19): Apple on its own waits there
      await click(m.rail.querySelector('[data-tai-model-card="apple-intelligence"] .taui-model-pick'));
      assert.equal(m.rail.querySelector('.taui-model-modes'), null, 'another card chosen: still none');
      await click(m.rail.querySelector('[data-tai-model-card="qwen-apple"] .taui-model-pick'));
      assert.equal(m.rail.querySelector('[data-tai-mode-selector]')!.getAttribute('data-tai-picked'), 'qwen-apple');
      await click(m.rail.querySelector('[data-tai-more-brains]'));   // put away again
    });

    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.deep_brain_is_a_radiogroup_that_saves', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiBrainSettings → Segmented → saveDeepBrain' }, async () => {
      const box = m.rail.querySelector('[data-tai-brain-settings] [data-tai-deep-brain]')!;
      assert.ok(box, 'Deep brain is in the brain settings');
      assert.match(m.rail.querySelector('[data-tai-brain-settings]')!.textContent!, /Deep brain/); assert.equal(box.querySelector('select, [role="listbox"]'), null, 'not a dropdown');
      assert.ok(box.querySelector('[role="radiogroup"]'), 'a radiogroup');
      // v6.8.8.8 s9 (P2, rule 19): the selector holds his choice (Cloud Pro among them), read by loadDeepBrainChoice.
      const deepWas = loadDeepBrainChoice(), deepPick = box.querySelector(`[role="radio"]:not([data-segment="${deepWas}"])`) as HTMLElement;
      assert.ok(deepPick && DEEP_BRAIN_OPTIONS.some(o => o.value === deepPick.dataset.segment));
      await click(deepPick); assert.equal(loadDeepBrainChoice(), deepPick.dataset.segment, 'choosing a Deep brain segment saves it'); assert.notEqual(loadDeepBrainChoice(), deepWas);
      assert.equal(m.rail.querySelector('[data-tai-local-brain]'), null, 'no Local brain switch');
    });

    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.detail_pill_in_the_stage_opens_advanced_horizon_tuning', evidence: ['production-mount'], sourceRef: 'TaiCompanion "Advanced horizon tuning" (DetailPill)' }, async () => {
      // v6.8.8.10 s5 (Gate A, rule 19): the stage's graphics controls moved from the left pane into the Visuals drawer (opened from the readout's handle).
      await click(m.host.querySelector('[data-taui-drawer-handle]'));
      const pill = document.querySelector('[data-taui-drawer] .tai-horizon-advanced .ui-detail-pill') as HTMLElement; assert.ok(pill, 'the pill is in the Visuals drawer');
      assert.equal(document.querySelector('.ui-detail-popover'), null, 'the tuning is not mounted until asked');
      await click(pill);
      const pop = document.querySelector('.ui-detail-popover')!; assert.ok(pop);
      for (const label of ['Opacity', 'Depth', 'Photon ring']) assert.ok([...pop.querySelectorAll('label.tai-range span')].some(s => s.textContent === label), `${label} is inside the popover`);
      await click(pop.querySelector('button[aria-label="Close"]')); assert.equal(document.querySelector('.ui-detail-popover'), null);
      await click(m.host.querySelector('[data-taui-drawer-handle]')); assert.equal(document.querySelector('[data-taui-drawer]'), null, 'the drawer is closed again');
    });
  } finally { await m.close(); }

  /* ── 7: Activity › Working on ────────────────────────────────────────────────────────────────────────────────────── */
  const DAY = 86_400_000;
  const entry = (o: Partial<ActivityEntryInput> & { createdAt?: number }): ActivityEntryInput => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
    why: { turnId: 'turn-1', sessionId: 's', paraphrase: 'Save “Smoke” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: Date.now(), what: 'text' },
    inputs: 'text', verification: { spec: null, channel: null }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], ...o } as ActivityEntryInput);
  const wipeActivity = async () => { const all = await activityList({ limit: 500 }); if (all.length) await activityDelete(all.map(e => e.id)); resetPendingActivityForTests(); };
  const idle = async () => ({ state: 'idle' }) as unknown as SleepStatus;
  try {
    await provesAsync({ claim: undefined as never, id: 'v6883.g2b.working_on_is_only_work_running_now', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger running (action in progress, queue jobs, sleep) + the quiet Last line' }, async () => {
      await wipeActivity();
      await activityAppend(entry({ title: 'Yesterday note', id: 'act-g2b-old', createdAt: Date.now() - DAY }));
      const queue = createJobQueue();
      const show = async (readSleep: () => Promise<SleepStatus>) => { await act(async () => root.render(<TaiActivityLedger queue={queue} readSleep={readSleep} />)); await settle(150); };
      await show(idle);
      const latest = () => q('[data-tai-activity-latest]')!;
      assert.equal(latest().dataset.taiActivityRunning, '0');
      assert.match(html(latest()), /Working on\s*Nothing running/, 'nothing running: the value says so');
      assert.doesNotMatch(latest().querySelector('.tai-activity-latest')!.textContent!, /Yesterday note/, 'a record from yesterday is never the Working on value');
      const last = q('[data-tai-activity-last]')!; assert.ok(last, 'a quiet Last line');
      assert.match(last.textContent!, /^Last: Yesterday note · /); assert.match(last.textContent!, /· (Mon|Tue|Wed|Thu|Fri|Sat|Sun),? /, 'not today: a weekday, not a bare time');
      // a running job (a Hub job among them) is what she is working on
      await act(async () => { queue.mirror({ id: 'hub-g2b', kind: 'hub', title: 'Hub job: tidy the shelf', state: 'running', progress: 'Drafting', createdAt: Date.now(), hub: { jobId: 'g2b' } } as never); }); await settle(80);
      assert.equal(latest().dataset.taiActivityRunning, '1');
      assert.match(html(latest()), /Working on\s*Hub job: tidy the shelf/); assert.match(latest().textContent!, /Hub job · Drafting/, 'a hub job reads Hub job');
      assert.equal(q('[data-tai-activity-last]'), null, 'no Last line while something runs');
      await act(async () => { queue.unmirror('hub-g2b'); }); await settle(80);
      assert.match(html(latest()), /Nothing running/, 'a job that is not running does not count');
      // a running sleep pass
      await show(async () => ({ state: 'running', open: { passId: 'p1', done: 2, steps: 5 } }) as unknown as SleepStatus);
      assert.match(html(latest()), /Working on\s*Sleep pass/); assert.match(latest().textContent!, /Step 2 of 5/);
      assert.equal(latest().dataset.taiActivityRunning, '1');
      await act(async () => root.render(<></>)); await wipeActivity();
    });
  } finally { await act(async () => root.render(<></>)); }

  /* ── 8: Abilities › the minutes card ─────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ claim: undefined as never, id: 'v6883.g2b.minutes_card_keeps_the_ability_settings_open_in_a_popover', evidence: ['mounted-ui'], sourceRef: 'TaiCapabilitiesView minutesPill → Popover .tai-minutes-popover' }, async () => {
    resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS });
    setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true }));
    await act(async () => root.render(<TaiCapabilitiesView minutes={<div data-test-minutes-node>Minutes settings node</div>} />)); await settle(200);
    try {
      const card = q('[data-tai-capability="scribe.start"]')!; assert.ok(card, 'the minutes card (scribe.start)');
      const pill = card.querySelector('[data-tai-minutes-settings-open]') as HTMLElement;
      assert.ok(pill && pill.textContent === 'Settings' && pill.getAttribute('aria-haspopup') === 'dialog', 'a Settings pill');
      assert.equal(card.querySelector('.tai-capability-settings, [data-test-minutes-node]'), null, 'no inline settings under the card');
      assert.equal(q('[data-test-minutes-node]'), null, 'the minutes node is not mounted until asked');
      await click(pill);
      const pop = q('.tai-minutes-popover[data-tai-minutes-capability]')!; assert.ok(pop, 'the popover opens');
      assert.ok(pop.querySelector('[data-test-minutes-node]'), 'it holds the minutes node');
      escape(pop); await settle();
      assert.equal(q('.tai-minutes-popover'), null, 'Escape closes it'); assert.equal(q('[data-test-minutes-node]'), null);
    } finally { await act(async () => root.render(<></>)); setDispatchInputsForTests(null); resetShortcutPrefsForTests(); resetDispatcherForTests(); }
  });

  /* ── 9: DetailPill ───────────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ claim: undefined as never, id: 'v6883.g2b.detail_pill_mounts_on_demand_and_returns_focus', evidence: ['mounted-ui'], sourceRef: 'ui DetailPill → Popover (portaled to .app-shell)' }, async () => {
    await act(async () => root.render(<div className="app-shell" data-test-shell><DetailPill title="More detail" hint="when you ask"><span data-detail-body>The detail.</span></DetailPill></div>));
    const pill = q('.ui-detail-pill') as HTMLButtonElement; assert.ok(pill);
    assert.equal(pill.getAttribute('aria-haspopup'), 'dialog'); assert.equal(pill.getAttribute('aria-expanded'), 'false');
    assert.equal(document.querySelector('[data-detail-body]'), null, 'content is not mounted until the pill is pressed');
    await click(pill);
    const body = document.querySelector('[data-detail-body]'); assert.ok(body, 'pressed: the content mounts');
    assert.equal(pill.getAttribute('aria-expanded'), 'true');
    const dialog = body!.closest('[role="dialog"]') as HTMLElement; assert.ok(dialog && dialog.getAttribute('aria-label') === 'More detail');
    assert.ok(dialog.closest('.app-shell'), 'portaled onto the app shell');
    escape(dialog); await settle();
    assert.equal(document.querySelector('[data-detail-body]'), null, 'Escape closes it and unmounts the content');
    assert.ok(document.activeElement === pill, `focus returns to the pill (focused: ${document.activeElement?.tagName} "${document.activeElement?.textContent?.slice(0, 30)}")`);
    await click(pill); await click(document.querySelector('.ui-detail-popover button[aria-label="Close"]'));
    assert.equal(document.querySelector('[data-detail-body]'), null); assert.ok(document.activeElement === pill, 'the Close button returns focus too');
    await act(async () => root.render(<></>));
  });
} finally {
  await act(async () => root.unmount()); host.remove();
}

setActivityTransportForTests(null); setMemoryTransportForTests(null); globalThis.fetch = realFetch;
services.shutdown(); await services.tai?.native.shutdown(); await new Promise<void>(r => server.close(() => r()));
finishEvidenceSuite('v6.8.8.3 corrective G2b — the rail in Ty\'s order, brain cards and Qwen pills, brain settings, Working on, minutes popover, DetailPill (no pixels claimed)');

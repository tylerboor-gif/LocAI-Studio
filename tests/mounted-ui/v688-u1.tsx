// v6.8.8 U1 — TAI's own surfaces, mounted for real: Mini TAI's status spot says what TAI is doing (a Hub job he started,
// a job of his own, a lookup) and shows the Hands simulation line and its Stop only while a simulation runs (item 1); a
// Hub job Ty accepted, rejected or stopped leaves Today's "What TAI is working on" at once and stays in Activity history
// (item 2); "Said by your automations" is in What TAI can do › Automations, and the Vision fold shows on the main space
// only (item 3); Apple Cloud is one three-way choice over the same two stored settings (item 4); the old-style switches
// on these panels are the shared Toggle (item 5). Real components and stores; in-process trigger store; fake transports.
// $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { TaiJobs, TaiDoingLine, doingNow } from '../../src/components/TaiJobs';
import { actionLine } from '../../src/components/TaiDelivery';
import { AppleCloudSettings, MacGptSettings, APPLE_CLOUD_POINTER } from '../../src/components/TaiCloudLanes';
import { loadDeepBrain, saveDeepBrain, DEEP_BRAIN_KEY } from '../../src/utils/tai/brains/deepSeat';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';   // v6.8.8.9 s9 (S1)
import { TaiTriggersPanel } from '../../src/components/TaiTriggersPanel';
import { TaiActionsWorkspace } from '../../src/components/TaiActionsWorkspace';
import { createJobQueue, type Job } from '../../src/utils/tai/jobs/queue';
import { loadCloudPrefs, saveCloudPrefs, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { setTriggersTransportForTests, saveTrigger, enableTrigger, runTriggerNow, nextTriggerRun, postTriggerOutcome } from '../../src/utils/tai/triggers/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
setStandingTransportForTests((async (url: string) => (String(url).endsWith('prefs') ? ok({ seeApps: true, speakUp: 'important', quietHours: null, idleWork: true }) : ok({}, 404))) as typeof fetch);
setNativeTransportForTests((async () => ok({ capabilities: [] })) as typeof fetch);
globalThis.fetch = (async () => ok({}, 404)) as typeof fetch;

async function mount(node: React.ReactNode) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await new Promise(r => setTimeout(r, 90)); });
  return { host, root, q: (sel: string) => host.querySelector(sel) as HTMLElement | null, qa: (sel: string) => Array.from(host.querySelectorAll(sel)) as HTMLElement[],
    unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 40)); }); };
const hubRow = (jobId: string, state: Job['state'], progress: string) => ({ id: `hub-${jobId}`, kind: 'hub', title: `Hub job: ${jobId}`, state, progress, createdAt: Date.now(), hub: { jobId } });

/* ── item 1: the one line, from TAI's own board (pure) ── */
await provesAsync({ claim: 'v688.u1.mini_says_what_tai_is_doing', id: 'v688.u1.doing_line_reads_tais_board', evidence: 'production-behavior', sourceRef: 'TaiJobs.doingNow ← jobs/queue.ts (Hub rows, in-turn lookups, own jobs)' }, async () => {
  const q = createJobQueue();
  assert.equal(doingNow(q.jobs()), null, 'nothing open: nothing to say');
  q.mirror(hubRow('Coin flip', 'running', 'The crew is working: 1 of 3 tasks done.'));
  let d = doingNow(q.jobs())!;
  assert.equal(d.kind, 'hub'); assert.equal(d.line, 'Hub job: Coin flip · The crew is working: 1 of 3 tasks done.', 'a Hub job he started, and its state, in his own words');
  q.mirror(hubRow('Coin flip', 'waiting-on-you', 'Waiting on you: the plan is ready (about $0.12). Hub › Mission Control › Coin flip › Go.'));
  assert.equal(doingNow(q.jobs())!.line, 'Hub job: Coin flip · Waiting on you', 'waiting on Ty: the short state word, not the long Hub line');
  // A lookup a turn is waiting on comes first: it is what he is doing this second.
  let release!: () => void;
  const look = q.submit({ kind: 'web-lookup', title: 'Looking up the weather in Raleigh', origin: 'conversation', heavy: true, inTurn: true }, ctl => { ctl.progress('Reading the forecast.'); return new Promise<void>(r => { release = r; }); });
  await new Promise(r => setTimeout(r, 20));
  d = doingNow(q.jobs())!;
  assert.equal(d.kind, 'lookup'); assert.equal(d.line, 'Looking up the weather in Raleigh · Reading the forecast. · 1 more', 'the lookup, and that one more thing is open');
  release(); await look.done;
  // Ended Hub rows (accepted, rejected or stopped) are not "doing".
  const e = createJobQueue(); e.mirror(hubRow('Done one', 'done', 'Accepted by you.')); e.mirror(hubRow('Stopped one', 'cancelled', 'Stopped.'));
  assert.equal(doingNow(e.jobs()), null);
});

/* ── item 1: Mini TAI's status spot, mounted ── */
await provesAsync({ claim: 'v688.u1.mini_says_what_tai_is_doing', id: 'v688.u1.mini_shows_simulation_only_while_it_runs', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCompanion (dock: handsStatus/handsStop, HANDS_LIVE) ← TaiAppHost hands + doing={<TaiDoingLine />}' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests();
  const q = createJobQueue(); let stops = 0;
  q.mirror(hubRow('Coin flip', 'running', 'The crew is working: 1 of 3 tasks done.'));
  const mini = (state: 'completed' | 'acting' | 'awaiting owner approval' | 'paused/stopped' | 'uncertain' | null) =>
    <TaiCompanion active selected={false} stageVisible={false} webgl={false} doing={<TaiDoingLine queue={q} />}
      hands={state ? { id: 'sim-1', state, detail: '', onStop: () => { stops++; } } : undefined} />;
  const m = await mount(mini('completed'));
  try {
    const dock = () => m.q('[data-tai-dock]');
    assert.ok(dock(), 'TAI rests as the Mini');
    const stopButton = () => m.qa('[data-tai-dock] button').find(b => b.textContent === 'Stop simulation') ?? null;
    // Ty's case: a finished simulation and real work on the board.
    assert.equal(m.q('[data-tai-hands-state]'), null, 'no "Simulation · completed" for a finished simulation');
    assert.equal(stopButton(), null, 'no "Stop simulation" when nothing is simulating');
    assert.doesNotMatch(dock()!.textContent ?? '', /Simulation/);
    // v6.8.8.2 E2 (Ty, 11-25): what she is doing is the action line in Mini TIA's bubble (TaiDelivery actionLine), not floating
    // text under the orb. The line itself is the same one.
    assert.equal(m.qa('[data-tai-dock] [data-tai-doing]').length, 0, 'no floating doing line under the Mini orb');
    assert.equal(actionLine({ doing: doingNow(q.jobs())?.line ?? null }), 'Hub job: Coin flip · The crew is working: 1 of 3 tasks done.', 'the bubble says what he is really doing');
    for (const s of ['paused/stopped', 'uncertain'] as const) {
      await act(async () => { m.root.render(mini(s)); }); await settle();
      assert.equal(m.q('[data-tai-hands-state]'), null, `${s}: not running, so no simulation line`); assert.equal(stopButton(), null);
    }
    // A simulation that is really running: its line and its Stop, in the same one spot.
    for (const s of ['acting', 'awaiting owner approval'] as const) {
      await act(async () => { m.root.render(mini(s)); }); await settle();
      assert.equal(m.q('[data-tai-dock] [data-tai-hands-state]'), null, 'v6.8.8.2 E2: the simulation line is in the bubble');
      assert.equal(actionLine({ hands: `Simulation · ${s}`, doing: doingNow(q.jobs())?.line ?? null }), `Simulation · ${s}`, 'still one line (the simulation is what he is doing)');
      assert.ok(stopButton() && !(stopButton() as HTMLButtonElement).disabled, 'Stop simulation, and it works');
    }
    await click(stopButton()); assert.equal(stops, 1);
    // Nothing open and nothing simulating: the spot is empty.
    q.mirror(hubRow('Coin flip', 'done', 'Accepted by you.'));
    await act(async () => { m.root.render(mini(null)); }); await settle();
    assert.equal(m.q('[data-tai-doing]'), null, 'nothing to say: nothing shown');
  } finally { await m.unmount(); __resetTaiSessionForTests(); __resetTaiDockForTests(); }
});

/* ── item 2: accepted, rejected or stopped leaves Today at once; Activity history keeps it ── */
await provesAsync({ claim: 'v688.u1.ended_hub_jobs_leave_today', id: 'v688.u1.ended_hub_jobs_leave_today_at_once', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiJobs (Today: no ended Hub rows; history: all) ← jobs/queue.ts mirror; TaiActionsWorkspace <TaiJobs history />' }, async () => {
  const q = createJobQueue();
  for (const id of ['acc', 'rej', 'stop', 'open']) q.mirror(hubRow(id, 'waiting-on-you', 'Waiting on you: the crew has a result for you to accept or send back.'));
  const own = q.submit({ kind: 'note', title: 'Writing up the notes', origin: 'conversation', heavy: false }, () => new Promise<string>(() => undefined));
  void own.done.catch(() => undefined); await new Promise(r => setTimeout(r, 20));
  const today = await mount(<TaiJobs queue={q} />), history = await mount(<TaiJobs queue={q} history />);
  try {
    const ids = (m: typeof today) => m.qa('[data-tai-job]').map(r => r.getAttribute('data-tai-job')).sort();
    assert.deepEqual(ids(today), ['hub-acc', 'hub-open', 'hub-rej', 'hub-stop', own.job.id].sort());
    await act(async () => {
      q.mirror({ ...hubRow('acc', 'done', 'Accepted by you.'), result: 'A coin flip page.' });
      q.mirror(hubRow('rej', 'cancelled', 'Rejected by you.'));
      q.mirror(hubRow('stop', 'cancelled', 'Stopped.'));
    }); await settle();
    assert.deepEqual(ids(today), ['hub-open', own.job.id].sort(), 'accepted, rejected and stopped: gone from Today at once, no restart');
    assert.deepEqual(ids(history), ['hub-acc', 'hub-open', 'hub-rej', 'hub-stop', own.job.id].sort(), 'Activity history still lists them');
    assert.match(history.q('[data-tai-job="hub-acc"]')!.textContent ?? '', /Done[\s\S]*Accepted by you\.[\s\S]*The result \(accepted\)/);
    assert.match(history.q('[data-tai-job="hub-rej"]')!.textContent ?? '', /Cancelled.*Rejected by you\./);
    q.cancel(own.job.id, 'never-mind'); await settle();
    // v6.8.8 Gate C (item 6, Ty's decision 2026-11-20): a job of his own that Ty cancels now leaves Today too; history keeps it.
    assert.equal(today.q(`[data-tai-job="${own.job.id}"]`), null, 'a job of his own that Ty cancelled leaves Today at once');
    assert.ok(history.q(`[data-tai-job="${own.job.id}"]`), 'Activity history still lists it');
  } finally { await today.unmount(); await history.unmount(); }
  // Activity history (TAI Activity › Actions) is the history view.
  const a = await mount(<TaiActionsWorkspace />);
  // v6.8.8.3 corrective G2: the page's jobs list is TaiJobs history with hideEmpty, so with no jobs there is no empty "Jobs" card (tested with a job in v6883-corrective-g2).
  try { assert.equal(a.q('[data-tai-jobs]'), null, 'no empty jobs card on the Activity page'); assert.ok(a.q('[data-tai-actions-workspace] [data-tai-activity]'), 'the Activity ledger is the page'); } finally { await a.unmount(); }
});

/* ── item 3: "Said by your automations" in Automations; the Vision fold on the main space only ── */
await provesAsync({ claim: 'v688.u1.said_in_automations', id: 'v688.u1.said_moves_to_automations_and_vision_once', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiTriggersPanel (board panel "said") ← trigger store; TaiCapabilitiesWorkspace vision (discover only) ← TaiAppHost' }, async () => {
  let clock = new Date(2026, 10, 19, 9, 0).getTime();
  const store = createTriggers({ dir: mkdtempSync(join(tmpdir(), 'locai-u1-')), now: () => clock, autoTick: false });
  setTriggersTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid')), body = init?.body ? JSON.parse(String(init.body)) : {};
    let code = 0, out: unknown = null;
    await store.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; out = b; }, async () => ({ body }));
    return new Response(JSON.stringify(out), { status: code || 404 });
  }) as typeof fetch);
  try {
    const v = await saveTrigger({ name: 'Stretch', kind: 'schedule', schedule: { time: '10:00', days: [1, 2, 3, 4, 5] }, calendar: null, action: { kind: 'say', text: 'Stand up' }, quietHours: null, delivery: { mac: false, remote: false, nextConversation: true }, allowEgress: false, standing: [] });
    const say = v.triggers.find(t => t.action.kind === 'say')!;
    await enableTrigger(say.id, true); await runTriggerNow(say.id);
    const { run } = await nextTriggerRun(0, 'u1-runner');
    await postTriggerOutcome({ runId: run!.id, status: 'done', summary: 'Said aloud: “Stand up”.', actions: [], text: null });
    const panel = await mount(<TaiTriggersPanel />);
    try {
      await settle(300);
      const said = panel.q('[data-tai-panel="said"] [data-tai-trigger-said]');
      assert.ok(said, 'What TAI can do › Automations lists what the automation said');
      assert.match(said!.textContent ?? '', /Said by your automations[\s\S]*Said aloud: “Stand up”\./);
    } finally { await panel.unmount(); }
    const activity = await mount(<TaiActionsWorkspace />);
    try { await settle(300); assert.equal(activity.q('[data-tai-trigger-said]'), null, 'no longer in TAI Activity'); } finally { await activity.unmount(); }
  } finally { setTriggersTransportForTests(null); clock = 0; }

  resetDispatcherForTests(); resetShortcutPrefsForTests();
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));
  const w = await mount(<TaiCapabilitiesWorkspace vision={<section data-tai-vision-preferences>Vision</section>} />);
  try {
    const tab = (label: string) => w.qa('.tai-ability-tabs [role="tab"]').find(b => b.textContent === label);
    // v6.8.8.9 s9 (S1): Abilities opens on Controls; the Vision fold is under This Mac, once
    assert.equal(w.qa('[data-tai-vision-preferences]').length, 0, 'not on Controls'); await click(tab('This Mac')); await settle();
    assert.equal(w.qa('[data-tai-vision-preferences]').length, 1, 'This Mac: the Vision fold, once');
    await click(tab('Automations')); await settle();
    assert.ok(w.q('[data-tai-triggers]'), 'Automations is open'); assert.equal(w.q('[data-tai-vision-preferences]'), null, 'no second Vision fold under Automations');
    await click(tab('Files she can read')); await settle();
    assert.equal(w.q('[data-tai-vision-preferences]'), null, 'nor under Files she can read');
    await click(tab('This Mac')); await settle();
    assert.equal(w.qa('[data-tai-vision-preferences]').length, 1, 'back on This Mac: there it is');
  } finally { await w.unmount(); setDispatchInputsForTests(null); }
});

/* ── item 4, rewritten for v6.8.8.2 B9 (Ty, 11-25): the three-way Apple Cloud choice is retired; one control, Deep brain ── */
await provesAsync({ claim: 'v688.u1.apple_cloud_three_way', id: 'v688.u1.apple_cloud_points_to_the_one_deep_brain_control', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCloudLanes.AppleCloudSettings (pointer, no control) · deepSeat.ts loadDeepBrain/saveDeepBrain → cloudPrefs appleCloud' }, async () => {
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); try { localStorage.removeItem(DEEP_BRAIN_KEY); } catch { /* none */ }
  const m = await mount(<AppleCloudSettings />);
  try {
    const lane = () => m.q('[data-tai-cloud-lane="apple-cloud"]')!;
    assert.equal(lane().querySelectorAll('[role="switch"], [role="radiogroup"], select, [aria-haspopup="listbox"]').length, 0, 'no control here: it points to Deep brain');
    assert.equal(m.q('[data-tai-cloud-pointer]')!.textContent, APPLE_CLOUD_POINTER);
    assert.match(APPLE_CLOUD_POINTER, /Deep brain/); assert.match(APPLE_CLOUD_POINTER, /no longer answers turns/);
    // The saved choice migrates: Apple Cloud off → Qwen; on → Private cloud. Saving Deep brain sets Apple Cloud to match.
    assert.equal(loadDeepBrain(), 'pcc', 'the defaults (Apple Cloud on) read as Private cloud');
    try { localStorage.removeItem(DEEP_BRAIN_KEY); } catch { /* none */ }
    saveCloudPrefs({ appleCloud: false }); assert.equal(loadDeepBrain(), 'qwen', 'Apple Cloud off migrates to Qwen');
    saveDeepBrain('pcc'); assert.equal(loadCloudPrefs().appleCloud, true); saveDeepBrain('qwen'); assert.equal(loadCloudPrefs().appleCloud, false);
    assert.equal(loadCloudPrefs().macgptShare, CLOUD_PREF_DEFAULTS.macgptShare, 'the other cloud settings are untouched');
  } finally { await m.unmount(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); try { localStorage.removeItem(DEEP_BRAIN_KEY); } catch { /* none */ } }
});

/* ── item 5: the old-style switches on these panels are the shared Toggle ── */
await provesAsync({ claim: 'v688.u1.current_toggles', id: 'v688.u1.old_switches_are_the_shared_toggle', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCloudLanes.MacGptSettings, TaiCapabilitiesView (Let TAI decide, Zero-egress, each capability) → ui Toggle' }, async () => {
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS });
  const g = await mount(<MacGptSettings />);
  try {
    const t = g.q('[data-tai-macgpt-share] [role="switch"]') as HTMLButtonElement;
    assert.ok(t?.classList.contains('ui-toggle'), 'MacGPT sharing is the shared Toggle'); assert.equal(t.getAttribute('aria-checked'), 'false');
    await click(t); assert.equal(loadCloudPrefs().macgptShare, true, 'the same stored setting');
    await click(g.q('[data-tai-macgpt-share] [role="switch"]')); assert.equal(loadCloudPrefs().macgptShare, false);
  } finally { await g.unmount(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); }
  resetDispatcherForTests(); resetShortcutPrefsForTests();
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true }));
  // v6.8.8.9 s9 (S1): Abilities opens on Controls (TaiControls: every master is the shared Toggle too); the ability cards are its areas
  const ctl = await mount(<TaiCapabilitiesWorkspace />);
  try {
    await settle(150); const masters = ctl.qa('[data-tai-controls] [role="switch"]');
    assert.ok(masters.length >= 8 && masters.every(s => s.tagName === 'BUTTON' && s.classList.contains('ui-toggle')), 'every master on Controls is the shared Toggle');
    assert.equal(ctl.qa('input[type="checkbox"], .gp-switch-track').length, 0);
  } finally { await ctl.unmount(); }
  const w = await mount(<TaiCapabilitiesView />);
  try {
    await settle(150);
    assert.equal(w.qa('input[type="checkbox"], .gp-switch-track').length, 0, 'no raw-checkbox switches on What TAI can do');
    const switches = w.qa('[data-tai-capabilities] [role="switch"]');
    assert.ok(switches.length >= 3 && switches.every(s => s.tagName === 'BUTTON' && s.classList.contains('ui-toggle')), 'every switch is the shared Toggle');
    const zero = () => w.q('[data-tai-zero-egress] [role="switch"]') as HTMLButtonElement;
    await click(zero()); assert.equal(loadCloudPrefs().zeroEgress, true); assert.equal(w.q('[data-tai-zero-egress]')!.getAttribute('data-tai-zero-egress'), 'on');
    await click(zero()); assert.equal(loadCloudPrefs().zeroEgress, false);
  } finally { await w.unmount(); setDispatchInputsForTests(null); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); resetShortcutPrefsForTests(); }
});

finishEvidenceSuite('v6.8.8 U1 · TAI’s surfaces: what he is doing, Today’s jobs, Automations, Apple Cloud, the switches · mounted · $0');

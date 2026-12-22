// v6.8.5.1 #54/#60 — the rail beside TAI keeps what is used while talking to him (session settings from the companion,
// session usage, ambient listening with a legible "Hey Ty" switch, a short native status line). The engineering
// diagnostics moved, unchanged, to TAI Tuning → Diagnostics; model judgement (Apple probe, benchmarks) to Decision Lab →
// Native capabilities. Nothing reads until its fold is opened; the chosen Tuning area survives tab switches; one TAI.
// Launcher answers are scripted; no microphone, WebGL pixels or Mac layout is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { placeOfTab, subscribeLabView, takePendingLabView } from '../../src/utils/tai/insights/labNav';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { NativeAppsPanel } from '../../src/components/TaiNativeRail';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const calls: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0]; calls.push(path);
  if (path === '/tai/native/status') return Response.json({ mode: 'fixture', apps: { voice: { state: 'stopped', lastError: null }, senses: { state: 'stopped', lastError: null } } });
  if (path === '/tai/speech/tuning') return Response.json({ path: 'broker', voiceRunning: false, parameters: [], defaults: {}, active: {}, activeHash: 'abcd1234', source: 'defaults' });
  if (path === '/tai/speech/levels') return Response.json({ path: 'broker', voiceRunning: false, capturing: false });
  if (path === '/tai/speech/retained-stats') return Response.json({ since: 1, voiceRunning: false, bargeIn: {}, ambient: {}, basis: 'counts' });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const summaries = (el: Element) => [...el.querySelectorAll('summary')].map(s => s.textContent);
// v6.8.6.5 Gate 4b (rewrite): "What the model saw" joins the diagnostics, after Telemetry data.
// v6.8.8 Gate A item 9 (Ty's ruling, 11-22): her places read TIA, so their new names are kept out of the rail too.
const DIAGNOSTICS = ['Intelligence · last 50 turns', 'TAI activity', 'TAI memory', 'TIA activity', 'TIA memory', 'Native apps', 'Telemetry data', 'What the model saw', 'Speed pass · whole turns', 'Acceptance'];

await provesAsync({ claim: ['v6851.rail_rehome'], id: 'v6851.e.rail_keeps_live_controls_diagnostics_in_tuning', evidence: ['production-mount'], sourceRef: 'TestLab usage-rail portal (TaiSessionUsage, BackgroundPresenceRetiredNotice, TaiRailStatus) · TaiTuningWorkspace areas; status line → Decision Lab (insights/labNav)' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    saveTaiTransportPreference('qwen-apple');   // R-08: Ambient listening is shown on the local voice cards' settings
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    // The rail: live controls and a status line, no diagnostics stack.
    assert.ok(rail.querySelector('[data-tai-contextual-settings]'), "TAI's session settings stay in the rail");
    // v6.8.6.5 Gate 1b (rewrite): Background presence is removed; its panel no longer sits beside TAI.
    assert.equal(usage.querySelector('[data-tai-always-on]'), null, 'Background presence is gone from the rail');
    assert.ok(usage.querySelector('[data-tai-rail-status]'), 'a short native status line');
    assert.equal(usage.querySelector('[data-tai-native-rail]'), null, 'the diagnostics stack left the rail');
    for (const s of [...DIAGNOSTICS, 'Apple probe', 'Benchmarks']) assert.ok(!summaries(usage).includes(s), `${s} is not in the rail`);
    assert.equal(calls.filter(c => /telemetry|receipts|perf|acceptance/.test(c)).length, 0, 'rendering reads no diagnostics');
    // "Hey Ty": a visible track and an On/Off word, not prose with an invisible checkbox over it.
    // v6.8.6.3 Gate S round 2 (CORR-07, R-08): Ambient listening and its wake-phrase fold moved into TAI's settings rail,
    // beneath Apple Cloud.
    // v6.8.8 Gate T item 10 (Ty, 11-22): the Hey Ty switch is retired: neither the settings rail nor the usage rail has it.
    // v6.8.8.11 s5 (Gate B, rule 19): Wake phrases opens from its quiet pill in the settings rail.
    await click(rail.querySelector('[data-tai-rail-fold="wake"] .ui-detail-pill'));
    assert.ok(document.querySelector('.ui-popover [data-tai-wake-phrases] [data-tai-ambient-setup]'), 'Wake phrases and time is under Ambient listening, from the rail\'s pill');
    assert.equal([...rail.querySelectorAll('[role="switch"]'), ...usage.querySelectorAll('[role="switch"]')].filter(e => /Hey Ty/.test(e.getAttribute('aria-label') ?? '')).length, 0, 'no “Hey Ty” switch in either rail');
    assert.doesNotMatch(document.querySelector('.ui-popover [data-tai-ambient-setup]')!.textContent ?? '', /Hey Ty/, 'and no “Hey Ty” text in the wake card');
    await click(document.querySelector('.ui-popover [aria-label*="Close"]'));
    // v6.8.7.2 D9 (rewrite): model health is one press from the rail; TAI Diagnostics is retired, so no Test Lab area holds a
    // diagnostics stack. v6.8.8.11 s5 (Gate B, rule 19): the press is the "Check-up" link among the rail's links.
    let asked = 0; const off = subscribeLabView(() => { asked++; });
    await click(usage.querySelector('[data-tai-rail-link="checkup"]'));
    off();
    assert.equal(asked, 1, 'one request to open Check-up');
    assert.equal(takePendingLabView()?.lens, 'tai', "about TIA's own models");
    assert.equal(host.querySelector('[data-tl-experiment="tai-diagnostics"]'), null, 'no TAI Diagnostics pill');
    assert.equal(host.querySelector('[data-tai-native-rail]'), null, 'no diagnostics stack anywhere in Test Lab');
    // v6.8.8.3 Gate B: the app's route (TIA's sidebar) chooses the page; only the open page is mounted; the Companion and back keeps it.
    const show = async (view: string) => { await act(async () => root.render(<><BannerSlot /><TestLab view={view} active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(); };
    assert.equal(host.querySelector('[data-ttune-area]'), null, 'no second row of area pills inside the view');
    await show('tai-voice');
    assert.equal(host.querySelector('[data-tai-tuning]')!.getAttribute('data-ttune-view'), 'voice');
    await show('tai-activity');
    assert.equal(host.querySelectorAll('[data-tai-tuning]').length, 1, 'only the open area is mounted');
    await show('tai-companion');
    assert.equal(host.querySelector('[data-tai-tuning]'), null);
    await show('tai-activity');
    assert.equal(host.querySelector('[data-tai-tuning]')!.getAttribute('data-ttune-view'), 'activity', 'the area is its page');
    assert.equal(host.querySelector('[data-tai-activity-memory]'), null, "TIA's memory is no longer a panel of Activity");
    await show('tai-memory');
    assert.equal(host.querySelector('[data-tai-tuning]')!.getAttribute('data-ttune-view'), 'memory', "TIA's memory is its own page");
    assert.ok(host.querySelector('[data-tai-memory-page]'), 'with the memory panel in it');
    assert.ok(rail.querySelector('[data-tai-contextual-settings]'), 'and the rail still holds the session settings');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); }
});

provesStatic({ claim: ['v6851.rail_rehome'], id: 'v6851.e.model_judgement_lives_in_decision_lab', sourceRef: 'src/utils/tai/insights/labNav.ts placeOfTab · src/components/insights/InsightsLab.tsx, InsightsScoreboard.tsx · src/components/TaiNativeRail.tsx' }, () => {
  // v6.8.7.2 D8/D9 (rewrite): model judgement — trying a prompt (Workbench) and check-ups (Skills) — lives in the
  // Check-up, once (v6.8.8.11 s5, rule 19: the Workbench is an area of its Lab, the skills stand on its Scoreboard). Behaviour is proven in v6872-insights-workbench / -skills; this keeps one home.
  const lab = readFileSync('src/components/insights/InsightsLab.tsx', 'utf8'), board = readFileSync('src/components/insights/InsightsScoreboard.tsx', 'utf8'), rail = readFileSync('src/components/TaiNativeRail.tsx', 'utf8');
  assert.deepEqual(['skills', 'workbench'].map(n => placeOfTab(n)), [{ tab: 'scoreboard' }, { tab: 'lab', area: 'workbench' }]);
  assert.match(lab, /<InsightsWorkbench/); assert.match(board, /<InsightsSkills /);
  assert.doesNotMatch(rail, /AppleProbePanel|BenchmarksPanel|InsightsWorkbench/, 'one home, not two');
  assert.doesNotMatch(readFileSync('src/pages/DecisionLab.tsx', 'utf8'), /<NativeCapabilitiesLab/, 'one Native capabilities component, in Test Lab');
});

await provesAsync({ claim: ['v6851.rail_rehome'], id: 'v6851.r1.native_build_202_observed_until_finished_or_failed', evidence: ['production-mount'], sourceRef: 'NativeAppsPanel → one POST → status-only observation → terminal status, no polling after done/unmount' }, async () => {
  const oldFetch = globalThis.fetch;
  for (const ok of [true, false]) {
    let phase = 'idle', reads = 0, afterPost = 0, posts = 0; const states: boolean[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path.endsWith('/build')) { posts++; phase = 'building'; return Response.json({ ok: true, building: true }, { status: 202 }); }
      if (path.endsWith('/receipts')) return Response.json({ receipts: [] });
      /* v6.8.8.11 s5. Cause: every address ending in /status was counted as the panel's, and on a busy machine the abilities' own read of
         the private cloud's status (capabilities/dispatch.ts refreshInputs) landed in the 1.7 s after the unmount. Only the panel's counts. */
      assert.ok(path.endsWith('/status'), path); if (!path.endsWith('/tai/native/status')) return Response.json({}); reads++;
      if (phase === 'building' && ++afterPost >= 2) phase = 'finished';
      states.push(phase === 'building');
      return Response.json({ mode: 'native', platform: 'darwin', building: phase === 'building', apps: { voice: { state: 'stopped', restarts: 0 }, senses: { state: 'stopped', restarts: 0 } }, build: { voice: { bundle: 'LocAI Voice.app', freshness: 'fresh' }, senses: { bundle: 'LocAI Senses.app', freshness: 'fresh' } }, lastBuild: phase === 'finished' ? { ok, reason: ok ? null : 'Swift fixture compile failure', apps: {} } : null });
    }) as typeof fetch;
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const until = async (test: () => boolean) => { const end = Date.now() + 5000; while (!test() && Date.now() < end) await settle(30); assert.ok(test(), 'bounded native build transition completed'); };
    try {
      await act(async () => root.render(<NativeAppsPanel/>)); await until(() => !!host.querySelector('[data-native-apps]'));
      const build = [...host.querySelectorAll('button')].find(b => /Build if changed/.test(b.textContent!))!;
      await click(build); await click(build);
      assert.equal(posts, 1, '202 does not cause repeated build POSTs');
      assert.ok(host.textContent?.includes('Building…'), 'build initiation is not reported as completion');
      await until(() => !!host.querySelector(`[data-native-build-result="${ok ? 'finished' : 'failed'}"]`));
      assert.ok(states.includes(true) && states.at(-1) === false, 'building → terminal actually read');
      assert.equal(build.disabled, false, 'retry available after terminal failure/success');
      if (!ok) assert.match(host.textContent!, /Swift fixture compile failure/);
      const doneReads = reads; await settle(1700); assert.equal(reads, doneReads, 'no background polling after terminal result');
      phase = 'building'; afterPost = -100; await click([...host.querySelectorAll('button')].find(b => b.textContent === 'Refresh')!);
      await act(async () => root.unmount()); const unmountedReads = reads; await settle(1700); assert.equal(reads, unmountedReads, 'unmount cancels build observation');
    } finally { if (host.querySelector('[data-native-apps]')) await act(async () => root.unmount()); host.remove(); globalThis.fetch = oldFetch; }
  }
});

finishEvidenceSuite('v6.8.5.1 #54/#60 — rail keeps live controls; diagnostics in TAI Tuning; model judgement in Decision Lab (mounted; no Mac layout claimed)');

// v6.8.5.1 #54/#60 — the rail beside TAI keeps what is used while talking to him (session settings from the companion,
// session usage, ambient listening with a legible "Hey Ty" switch, a short native status line). The engineering
// diagnostics moved, unchanged, to TAI Tuning → Diagnostics; model judgement (Apple probe, benchmarks) to Decision Lab →
// Native capabilities. Nothing reads until its fold is opened; the chosen Tuning area survives tab switches; one TAI.
// Launcher answers are scripted; no microphone, WebGL pixels or Mac layout is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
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
const props = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const toggle = async (el: Element, checked: boolean) => { await act(async () => props(el).onChange!({ target: { checked } })); await settle(); };
const summaries = (el: Element) => [...el.querySelectorAll('summary')].map(s => s.textContent);
// v6.8.6.5 Gate 4b (rewrite): "What the model saw" joins the diagnostics, after Telemetry data.
const DIAGNOSTICS = ['Intelligence · last 50 turns', 'TAI activity', 'TAI memory', 'Native apps', 'Telemetry data', 'What the model saw', 'Speed pass · whole turns', 'Acceptance'];

await provesAsync({ claim: ['v6851.rail_rehome'], id: 'v6851.e.rail_keeps_live_controls_diagnostics_in_tuning', evidence: ['production-mount'], sourceRef: 'TestLab usage-rail portal (TaiSessionUsage, BackgroundPresenceRetiredNotice, TaiRailStatus) · TaiTuningWorkspace areas (Voice calibration | Diagnostics → TaiNativeRail)' }, async () => {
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
    const heyTy = rail.querySelector('input[aria-label="Also wake on Hey Ty"]') as HTMLInputElement;
    assert.ok(heyTy, 'the Hey Ty switch is in the settings rail (under Ambient listening)');
    assert.equal(usage.querySelector('input[aria-label="Also wake on Hey Ty"]'), null, 'and no longer duplicated beside TAI');
    const label = heyTy.closest('label')!;
    assert.ok(label.querySelector('.gp-switch-track'), 'the switch is drawn');
    assert.equal(label.querySelector('[data-switch-state]')!.textContent, 'Off', 'never silently on');
    await toggle(heyTy, true);
    assert.equal(label.querySelector('[data-switch-state]')!.textContent, 'On');
    assert.equal(label.getAttribute('data-switch-on'), 'true');
    await toggle(heyTy, false);
    // The status line opens TAI Tuning on Diagnostics: the same panels, unchanged.
    await click(usage.querySelector('[data-open-diagnostics]'));
    const tuning = host.querySelector('[data-tai-tuning]')!;
    assert.equal(tuning.getAttribute('data-ttune-view'), 'diagnostics');
    const diag = tuning.querySelector('[data-tai-native-rail]')!;
    assert.ok(diag, 'diagnostics are in TAI Tuning');
    assert.deepEqual(summaries(diag), ['Speed · main-thread stalls', ...DIAGNOSTICS]);
    assert.ok(!summaries(diag).includes('Apple probe'), 'model judgement is in Decision Lab, not duplicated here');
    // v6.8.6.3 Gate C (R-13): the Test Lab header pills choose the area (TAI Voice ↔ TAI Diagnostics); the status line
    // selected the TAI Diagnostics pill. Only the open area is mounted; switching to the Companion and back keeps it.
    assert.equal(host.querySelector('[data-tl-experiment="tai-diagnostics"]')!.getAttribute('aria-selected'), 'true', 'the TAI Diagnostics pill is selected');
    assert.equal(host.querySelector('[data-ttune-area]'), null, 'no second row of area pills inside the view');
    await click(host.querySelector('[data-tl-experiment="tai-voice"]'));
    assert.equal(host.querySelector('[data-tai-tuning]')!.getAttribute('data-ttune-view'), 'voice');
    assert.equal(host.querySelector('[data-tai-tuning] [data-tai-native-rail]'), null, 'only the open area is mounted');
    await click(host.querySelector('[data-tl-experiment="tai-diagnostics"]'));
    await click(host.querySelector('[data-tl-experiment="tai-companion"]'));
    assert.equal(host.querySelector('[data-tai-tuning]'), null);
    await click(host.querySelector('[data-tl-experiment="tai-diagnostics"]'));
    assert.equal(host.querySelector('[data-tai-tuning]')!.getAttribute('data-ttune-view'), 'diagnostics', 'the area is its pill');
    assert.ok(rail.querySelector('[data-tai-contextual-settings]'), 'and the rail still holds the session settings');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); }
});

provesStatic({ claim: ['v6851.rail_rehome'], id: 'v6851.e.model_judgement_lives_in_decision_lab', sourceRef: 'src/pages/DecisionLab.tsx (Native capabilities view) · src/components/TaiNativeRail.tsx' }, () => {
  const lab = readFileSync('src/pages/DecisionLab.tsx', 'utf8'), rail = readFileSync('src/components/TaiNativeRail.tsx', 'utf8');
  // v6.8.6.3 Gate C (R-13): Native capabilities itself moved to Test Lab (Decision Lab keeps a link); Apple probe and
  // benchmarks compare models, so they stay in Decision Lab, once. Stage 3 U.7 (rewrite R-22): the "moved" notice is gone,
  // the tab is named for what it holds ("Apple probe"), and the link to Native capabilities stays in its heading.
  assert.match(lab, /mode === "Apple probe" && <>[\s\S]{0,300}data-dl-apple-bench[\s\S]{0,300}data-dl-open-native[\s\S]{0,300}<LazyDetails summary="Apple probe"><AppleProbePanel \/><\/LazyDetails>\s*<LazyDetails summary="Benchmarks"><BenchmarksPanel \/><\/LazyDetails>/);
  assert.doesNotMatch(lab, /data-dl-native-moved|moved to Test Lab<\/h2>/, 'no transitional notice');
  assert.doesNotMatch(lab, /<NativeCapabilitiesLab/, 'one Native capabilities component, in Test Lab');
  assert.doesNotMatch(rail, /AppleProbePanel|BenchmarksPanel/, 'one home, not two');
});

await provesAsync({ claim: ['v6851.rail_rehome'], id: 'v6851.r1.native_build_202_observed_until_finished_or_failed', evidence: ['production-mount'], sourceRef: 'NativeAppsPanel → one POST → status-only observation → terminal status, no polling after done/unmount' }, async () => {
  const oldFetch = globalThis.fetch;
  for (const ok of [true, false]) {
    let phase = 'idle', reads = 0, afterPost = 0, posts = 0; const states: boolean[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path.endsWith('/build')) { posts++; phase = 'building'; return Response.json({ ok: true, building: true }, { status: 202 }); }
      if (path.endsWith('/receipts')) return Response.json({ receipts: [] });
      assert.ok(path.endsWith('/status'), path); reads++;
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

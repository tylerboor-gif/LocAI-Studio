// v6.8.5 voice closure — TAI Tuning (#60) mounted in the real Test Lab page. One TAI: the same controller, session,
// transcript and companion (its host element is created once and never again) while the owner switches TAI Companion ↔
// TAI Tuning, also while TAI is speaking. Unsaved slider changes survive the switch; Apply/Revert/Save go to the
// launcher's tuning route only when clicked; nothing is added to the settings rail; since v6.8.5.3 leaving Test Lab keeps the
// session (TAI persists app-wide with visible state and Stop). Launcher answers are scripted here; LocAI Voice's side is tested in
// tests/live-session/tai-voice-tuning.ts. No WebGL pixels, microphone, audio or Mac layout is claimed.
import '../support/setup';
import { setFixtureTransports } from '../../src/utils/tai/voicePrefs';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { VOICE_TUNING_DEFAULTS } from '../../src/utils/tai/tuning/voiceTuning';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

// ── scripted launcher ───────────────────────────────────────────────────────────────────────────────
const calls: Array<{ path: string; method: string; body?: Record<string, unknown> }> = [];
let active: Record<string, number> = { ...VOICE_TUNING_DEFAULTS }, previous: Record<string, number> | null = null, source = 'defaults', saved: Record<string, number> | null = null, revision = 0;
const tuningState = () => ({ path: 'broker', voiceRunning: true, parameters: [], defaults: { ...VOICE_TUNING_DEFAULTS }, active: { ...active }, activeHash: 'abcd1234', source, previous, previousSource: previous ? 'defaults' : null,
  saved: saved ? { source: 'saved', savedAt: 1, hash: 'beef', values: saved, note: null } : { source: 'defaults', savedAt: null, hash: null, values: null, note: null },
  activeIsSaved: !!saved && JSON.stringify(saved) === JSON.stringify(active), activeIsDefault: JSON.stringify(active) === JSON.stringify(VOICE_TUNING_DEFAULTS),
  native: { effective: { ...active }, revision, appliedRevision: revision }, nativeError: null });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0], method = init?.method ?? 'GET';
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, method, body });
  if (path === '/tai/speech/tuning' && method === 'POST') {
    if (body.action === 'apply') { previous = { ...active }; active = { ...active, ...body.values }; source = 'applied'; revision++; }
    else if (body.action === 'revert') { active = previous!; previous = null; source = 'defaults'; revision++; }
    else if (body.action === 'save') { saved = { ...active }; source = 'saved'; }
    return Response.json({ ...tuningState(), pushed: true });
  }
  if (path === '/tai/speech/tuning') return Response.json(tuningState());
  if (path === '/tai/speech/levels') return Response.json({ path: 'broker', voiceRunning: true, capturing: true, levelMilli: 12.3, levelPeakMilli: 20.1, channelsMilli: [11.8, 12.6], channelPeaksMilli: [19, 21], channelDcMilli: [0, 0],
    noiseFloorMilli: 1.1, thresholdMilli: 6, ownerLevelMilli: 14, ownerSamples: 9, ownerLevelKnown: true, holdMs: 80, holdNeededMs: active.speechHoldMs, playback: true, ownerSpeaking: false, turnHeld: false, energyQualifiedAgoMs: -1,
    device: { sampleRate: 48000, channels: 2, interleaved: false, sampleFormat: 'float32' }, analyzer: { sampleRate: 16000, channels: 1, interleaved: true, sampleFormat: 'int16' }, tuningRevision: revision });
  if (path === '/tai/speech/retained-stats') return Response.json({ since: 1, voiceRunning: true, bargeIn: { episodes: 3, bargeIn: 2, energyQualified: 2, 'input.speechMilli.asr.10-15': 40, 'input.speechMilli.ch0.10-15': 38, 'input.speechMilli.ch1.10-15': 41 }, ambient: {}, basis: 'counts' });
  if (path === '/tai/native/status') return Response.json({ mode: 'fixture', apps: { voice: { hello: { build: { id: 'fixture' }, os: { version: 'fixture', build: 'FIXTURE' } } } } });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const tuningCalls = () => calls.filter(c => c.path.startsWith('/tai/speech/tuning') || c.path === '/tai/speech/levels' || c.path === '/tai/speech/retained-stats');

// ── remount detector: TaiCompanion creates its host element once per mount ──────────────────────────
const created: HTMLElement[] = [];
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = createElement(tag, o); if (tag === 'div') created.push(el); return el; }) as typeof document.createElement;
const companionHosts = () => created.filter(e => e.className === 'tai-host').length;

// jsdom's computed style for the dock's pane avoidance (useTaiDock); the stage stays mounted (hidden) in the Tuning view.
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void; onClick?: () => void; onKeyDown?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };

await provesAsync({ claim: ['v685.tai_tuning_workspace'], id: 'v685.tuning.one_tai_two_views', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab → TestLabShell tabs (TAI Companion | TAI Voice …) → one TaiCompanion + TaiTuningWorkspace sharing the controller session; createTuningSession drafts' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host); let isActive = true;
  const page = () => <><BannerSlot /><TestLab active={isActive} settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>;
  try {
    await act(async () => root.render(page())); await settle();
    // The pill sits beside TAI Companion in the Test Lab header (LocalSurfaceHeader → the page-header banner), not in the rail.
    // v6.8.6.3 Gate C (R-11): TAI Tuning is retired into the header's settings pills; voice calibration is TAI Voice.
    assert.ok(host.querySelector('.studio-banner [data-page-header-nav="test-lab"] [data-tl-experiment="tai-voice"]'), 'in the page header nav');
    const tabs = [...host.querySelectorAll('[data-tl-experiment]')].map(b => b.textContent);
    // v6.8.7.2 D9: TAI Diagnostics is retired; model health is in the Decision Lab.
    /* v6.8.8 Gate A item 9 (Ty's ruling, 11-22): her spaces read TIA; it replaces Gate T's "places keep TAI". */ 
    assert.deepEqual(tabs, ['TIA Companion', 'Today', 'TIA Voice', 'What TIA can do', 'TIA Activity', 'What TIA may do without asking', 'Native capabilities', 'Desk Lab'] /* v6.8.7.4 Gate 6: Today first, and the one page of what TAI may do without asking */);
    assert.equal(host.querySelectorAll('[data-page-header-nav="test-lab"] [aria-selected="true"]').length, 1, 'one selected pill');
    assert.equal(host.querySelector('.is-planned'), null, 'no placeholder pills');
    assert.equal(companionHosts(), 1, 'one companion');
    assert.deepEqual(tuningCalls(), [], 'rendering Test Lab reads no tuning or levels');

    // A rehearsal session, TAI speaking.
    // v6.8.5.3 Gate E: the fixture transport is a diagnostics fixture now (TAI Tuning › Diagnostics switch).
    await act(async () => setFixtureTransports(true)); await settle();
    await act(async () => { (rail.querySelector('[data-tai-mode-option="fixture"]') as HTMLElement).click(); }); await settle();
    await click(document.querySelector('[data-tai-session="start"]'));
    await settle(150);
    const composer = host.querySelector('textarea#tl-command')!;
    await act(async () => props(composer).onChange!({ target: { value: 'Tell me a long story please', selectionStart: 27 } })); await settle();
    await act(async () => props(composer).onKeyDown!({ key: 'Enter', preventDefault() {}, shiftKey: false })); await settle(300);
    for (let n = 0; n < 50 && !/Fixture reply 1/.test(host.textContent! + rail.textContent!); n++) await settle(20);
    assert.match(host.textContent!, /Fixture reply 1/, 'TAI is answering');

    // An unsaved behavior prompt in the rail (owner, #54: no lost prompt draft when toggling views).
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    const prompt = () => rail.querySelector('textarea[aria-label="TIA owner behavior"]') as HTMLTextAreaElement;
    // v6.8.5.3 Gate C: the owner's own prompt is the Custom communication style (Casual is the default).
    await click(rail.querySelector('[data-tai-profile="custom"]'));
    assert.ok(prompt(), 'the behavior prompt is in the rail');
    await act(async () => props(prompt()).onChange!({ target: { value: 'Speak briefly. UNSAVED-DRAFT-42' } })); await settle();

    // → TAI Tuning, while TAI speaks.
    await click(host.querySelector('[data-tl-experiment="tai-voice"]'));
    await settle(400);
    const ws = host.querySelector('[data-tai-tuning]');
    assert.ok(ws, 'the tuning workspace is in the main area');
    assert.equal(rail.querySelector('.ttune, [data-tai-tuning], [data-ttune-control]'), null, 'nothing is added to the settings rail');
    assert.ok(rail.querySelector('[data-tai-contextual-settings]'), 'the live session settings stay in the rail beside TAI');
    assert.match(rail.textContent!, /Active: fixture/);
    assert.ok(host.querySelector('[data-tai-dock] button:is([aria-label="Stop reply"],[aria-label="End session"])'), 'Stop stays one click away on the docked TAI');
    assert.equal(prompt().value, 'Speak briefly. UNSAVED-DRAFT-42', 'the unsaved behavior prompt is still there');
    assert.equal((host.querySelector('[data-taui]') as HTMLElement).hidden, true, 'the companion stage is hidden, not unmounted');
    assert.ok(host.querySelector('[data-tai-dock]'), 'TAI is docked, still the same TAI'); assert.ok(host.querySelector('[data-tai-dock-live]'), 'and still live');
    assert.equal(companionHosts(), 1, 'switching views did not remount the companion');
    assert.match(host.querySelector('[data-ttune-session]')!.textContent!, /fixture · (speaking|thinking|listening)/, 'the same session keeps running');
    assert.equal(host.querySelector('[data-ttune-live]')!.getAttribute('data-ttune-live'), 'on');
    assert.equal(host.querySelectorAll('[data-ttune-channel]').length, 2, 'every device channel shown (diagnostic)');
    assert.match(host.querySelector('[data-ttune-device]')!.textContent!, /48 kHz · 2 ch · float32 · non-interleaved/);
    assert.match(host.querySelector('[data-ttune-heard-by]')!.textContent!, /recognizer’s signal was mostly 10-15 ‰; channel 1 10-15 ‰, channel 2 10-15 ‰/);
    assert.equal(calls.filter(c => c.method === 'POST' && c.path === '/tai/speech/tuning').length, 0, 'opening the view changes nothing');

    // An unsaved change survives switching away and back.
    const hold = host.querySelector('[data-ttune-control="speechHoldMs"] input[type=range]')!;
    await act(async () => props(hold).onChange!({ target: { value: '260' } })); await settle();
    assert.equal(host.querySelector('[data-ttune-control="speechHoldMs"] [data-ttune-value]')!.textContent, '260 ms');
    assert.ok(host.querySelector('[data-ttune-control="speechHoldMs"]')!.classList.contains('is-changed'));
    assert.equal((host.querySelector('[data-ttune-action="apply"]') as HTMLButtonElement).disabled, false);
    assert.match(host.querySelector('[data-ttune-source]')!.textContent!, /Unapplied changes/);

    await click(host.querySelector('[data-tl-experiment="tai-companion"]'));
    await settle(150);
    assert.equal(host.querySelector('[data-tai-tuning]'), null);
    assert.ok(host.querySelector('[data-taui]'), 'the companion stage is back');
    assert.equal(host.querySelector('[data-tai-dock]'), null, 'TAI returned to full size by itself');
    assert.equal((host.querySelector('[data-taui]') as HTMLElement).hidden, false);
    assert.equal(prompt().value, 'Speak briefly. UNSAVED-DRAFT-42', 'the prompt draft survived the round trip');
    assert.equal(companionHosts(), 1, 'still the same companion');
    assert.match(host.textContent!, /Tell me a long story please/, 'the conversation is intact'); assert.match(host.textContent!, /Fixture reply 1/);

    await click(host.querySelector('[data-tl-experiment="tai-voice"]'));
    await settle(150);
    assert.equal(host.querySelector('[data-ttune-control="speechHoldMs"] [data-ttune-value]')!.textContent, '260 ms', 'the unsaved change is still there');

    // Apply → the launcher's tuning route, only now; readback shown. Revert. Apply again and Save.
    await click(host.querySelector('[data-ttune-action="apply"]'));
    await settle(100);
    const posts = () => calls.filter(c => c.method === 'POST' && c.path === '/tai/speech/tuning').map(c => c.body!);
    assert.equal(posts()[0].action, 'apply'); assert.equal((posts()[0].values as Record<string, number>).speechHoldMs, 260);
    assert.match(host.querySelector('[data-ttune-applied]')!.textContent!, /Applied without restarting TIA or the microphone\. LocAI Voice now uses revision 1/);
    assert.match(host.querySelector('[data-ttune-source]')!.textContent!, /Applied · not saved/);
    assert.equal(companionHosts(), 1, 'applying did not remount anything');
    assert.ok(!calls.some(c => c.path === '/tai/speech/command' || c.path === '/tai/speech/stop' || c.path === '/tai/speech/launch'), 'no capture or LocAI Voice restart was asked for');
    await click(host.querySelector('[data-ttune-action="revert"]'));
    assert.equal(posts()[1].action, 'revert');
    assert.equal(host.querySelector('[data-ttune-control="speechHoldMs"] [data-ttune-value]')!.textContent, '200 ms');
    await act(async () => props(host.querySelector('[data-ttune-control="finalTurnDelayMs"] input[type=range]')!).onChange!({ target: { value: '1200' } })); await settle();
    assert.equal((host.querySelector('[data-ttune-action="save"]') as HTMLButtonElement).disabled, true, 'Save keeps what TAI uses: apply first');
    await click(host.querySelector('[data-ttune-action="apply"]'));
    await click(host.querySelector('[data-ttune-action="save"]'));
    assert.deepEqual(posts().map(p => p.action), ['apply', 'revert', 'apply', 'save']);
    assert.equal(posts()[3].values, undefined, 'Save sends no values: it keeps the active ones');
    assert.match(host.querySelector('[data-ttune-source]')!.textContent!, /Saved calibration/);

    // Export: scalars and the owner's answers, unanswered ones as not tested.
    await click(host.querySelector('[data-ttune-question="live-apply"] [role=radio]'));
    let exported = '';
    const anchor = Object.getPrototypeOf(createElement('a')) as { click: () => void };
    const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL, realClick = anchor.click;
    URL.createObjectURL = ((b: Blob) => { void b.text().then(t => { exported = t; }); return 'blob:report'; }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = () => undefined; anchor.click = function () { /* no navigation in jsdom */ };
    try { await click(host.querySelector('[data-ttune-action="export"]')); await settle(100); } finally { URL.createObjectURL = realCreate; URL.revokeObjectURL = realRevoke; anchor.click = realClick; }
    const report = JSON.parse(exported);
    assert.equal(report.schema, 'locai-tai-voice-calibration-report/1');
    assert.equal(report.ownerAnswers['live-apply'], 'yes'); assert.equal(report.ownerAnswers['bargein.qwen-apple'], 'not-tested');
    assert.equal(report.calibration.active.finalTurnDelayMs, 1200); assert.equal(report.levels.device.channels, 2);
    assert.ok(!/"text"|transcript|audio"/.test(JSON.stringify(report.levels)), 'no words or audio in the report');

    // v6.8.5.3 Gate A: leaving Test Lab no longer ends the session (TAI persists app-wide with visible state and Stop);
    // the hidden Tuning view still reads nothing and polls nothing.
    isActive = false; await act(async () => root.render(page())); await settle(150);
    assert.equal(host.querySelector('[data-tai-tuning]'), null, 'the hidden page reads nothing');
    const readsWhileHidden = tuningCalls().length; await settle(600);
    assert.equal(tuningCalls().length, readsWhileHidden, 'no polling while Test Lab is not shown');
    isActive = true; await act(async () => root.render(page())); await settle(300);
    assert.doesNotMatch(host.querySelector('[data-ttune-session]')!.textContent!, /Not running/, 'the same session continued across the round trip');
    assert.equal(companionHosts(), 1);
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); document.createElement = createElement as typeof document.createElement; }
});

provesStatic({ claim: ['v685.tai_tuning_workspace'], id: 'v685.tuning.layout_contract', sourceRef: 'src/styles/68-tai-native.css (.ttune …)' }, () => {
  const css = readFileSync('src/styles/68-tai-native.css', 'utf8');
  const block = css.slice(css.indexOf('/* v6.8.5 voice closure — TAI Tuning'));
  assert.ok(block.length > 2000);
  assert.match(block, /\.ttune\{[^}]*overflow-x:hidden/, 'the workspace never scrolls sideways');
  assert.match(block, /@media \(max-width:1100px\)\{\.ttune-grid\{grid-template-columns:minmax\(0,1fr\)\}/, 'narrow desktop: one column');
  assert.match(block, /@media \(max-width:760px\)/);
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(block), false, 'theme tokens only (light and dark follow the theme)');
  for (const m of block.matchAll(/grid-template-columns:([^;}]+)/g)) assert.ok(!/\d+px\s+\d+px/.test(m[1]) || /minmax/.test(m[1]), `no fixed multi-column tracks: ${m[1]}`);
});

finishEvidenceSuite('v6.8.5 voice closure: TAI Tuning mounted in Test Lab — one TAI, two views; no WebGL pixels, mic or Mac layout claimed');

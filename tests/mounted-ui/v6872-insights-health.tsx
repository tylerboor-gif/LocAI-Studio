// v6.8.7.2 Gate 4 — the Health tab, mounted with the real tab props and a stubbed launcher.
// Behaviour only: it reads live once a second while it is on screen and never while hidden, the four meters and the
// per-model speed Ty sees, memory and heat over time, saved check-ups, and LocAI's own parts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InsightsHealth, LIVE_EVERY_MS, laneSummary, receiptWords } from '../../src/components/insights/InsightsHealth';
import type { InsightsTabProps } from '../../src/components/insights/types';
import type { HardwareSample, InsightsSummary, SpeedPoint } from '../../src/utils/tai/insights/client';
import { takeRequestedTestLabView } from '../../src/utils/tai/hostBridge';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import type { FeelsFast } from '../../src/utils/tai/telemetry/client';
import { soundLine, unheardLine, silentlyReplacedLine, targetViews } from '../../src/components/insights/FeelsFast';
import { registerSpeedScriptHost, runSpeedScript, speedScriptPart, type SpeedScriptProgress } from '../../src/utils/tai/telemetry/speedScript';
const SPEED_PART = speedScriptPart('speed');   // Checkpoint A: the speed check is the script's first part (fifteen sentences)
import { skillRows } from '../../src/utils/tai/insights/skillsView';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6872.g4_insights_health', evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const DAY = 86_400_000, NOW = Date.UTC(2026, 10, 12, 12);
const GB = 1e9;

const pts = (n: number, f: (i: number) => number, model: string): SpeedPoint[] => Array.from({ length: n }, (_, i) => ({ value: f(i), at: NOW - (n - i) * 3_600_000, model, mode: 'voice', macosBuild: '27A100' }));
const sample = (over: Partial<HardwareSample> = {}): HardwareSample => ({
  at: NOW, memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: true, totalMemBytes: 32 * GB, freeMemBytes: 4 * GB, availableMemBytes: 6.6e9, availableBasis: 'vm_stat', otherBytes: 21.4 * GB, osBuild: '27A100',
  processes: { qwen: { running: true, residentBytes: 6.2 * GB }, voice: { running: true, residentBytes: 0.2 * GB }, senses: { running: true, residentBytes: 0.1 * GB }, browser: { running: false, residentBytes: null }, launcher: { running: true, residentBytes: 0.1 * GB } },
  systemSource: 'LocAI Senses', ...over,
});
const history: HardwareSample[] = Array.from({ length: 6 }, (_, i) => sample({ at: NOW - (6 - i) * 3_600_000, memoryPressure: i === 2 ? 'warning' : i === 4 ? 'critical' : 'normal', thermalState: i >= 3 ? 'fair' : 'nominal' }));
const summary = (over: Partial<InsightsSummary> = {}): InsightsSummary => ({
  generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 40, retentionDays: 30,
  models: {
    apple: { turns: 30, lastUsed: NOW, firstWordsMs: pts(30, i => 900 + (i % 5) * 50, 'apple'), wordsPerSecond: pts(30, () => 18, 'apple'), wholeTurnMs: pts(30, i => 3000 + i * 10, 'apple') },
    qwen: { turns: 4, lastUsed: NOW - DAY, firstWordsMs: pts(4, () => 2500, 'qwen'), wordsPerSecond: pts(4, () => 9, 'qwen'), wholeTurnMs: pts(4, () => 8000, 'qwen') },
  },
  routing: { apple: 30, appleAssisted: 0, qwen: 4, web: 0, cloud: 0, none: 0 }, skills: [], lastCheckup: null, hardware: history, ...over,
});

// ── a stubbed launcher ──
const calls: string[] = [];
let feelsReply: FeelsFast | null = null;
let liveReply: HardwareSample = sample();
let receiptReply: unknown = { receipts: [{ stage: 'native-apps', at: NOW - 3_600_000, valid: true, pass: 4, fail: 2, notRun: 1, failing: [{ id: 'native-check', title: 'Native apps launch, answer and restart', code: 'APP_DID_NOT_START' }, { id: 'x', title: 'LocAI Browser opens its own window', code: null }] }, { stage: 'foundations', at: NOW - 2 * DAY, valid: true, pass: 5, fail: 0, notRun: 0, failing: [] }] };
let receiptStatus = 200;
const appStatus = (state: string) => ({ app: 'senses', state, pid: 1, lastError: null, restarts: 0, heartbeatAgeMs: 10, rttMs: 12, hello: { os: { version: '27.0', build: '27A100' } }, inFlight: 0,
  manifest: [{ id: 'appleModel', version: '1', operations: [], readiness: 'ready', readinessReason: 'ready' }, { id: 'vision', version: '1', operations: [], readiness: 'needs-permission' }] });
const NATIVE = { mode: 'native', platform: 'darwin', building: false, protocol: '1', receipts: 0, hint: null, lastBuild: { ok: true, reason: null, signing: null, apps: {} },
  build: { voice: { freshness: 'fresh', bundle: 'LocAI Voice.app', bundleId: 'v' }, senses: { freshness: 'fresh', bundle: 'LocAI Senses.app', bundleId: 's' }, browser: { freshness: 'fresh', bundle: 'LocAI Browser.app', bundleId: 'b' } },
  apps: { voice: { ...appStatus('stopped'), app: 'voice', manifest: null }, senses: appStatus('ready'), browser: { ...appStatus('stopped'), app: 'browser', manifest: null } } };
globalThis.fetch = (async (url: string) => {
  const path = String(url).replace('/launcher', ''); calls.push(path);
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === '/tai/insights/health') return ok(liveReply);
  if (path.startsWith('/tai/insights/receipts')) return ok(receiptReply, receiptStatus);
  if (path === '/tai/native/status') return ok(NATIVE);
  if (path === '/tai/native/receipts') return ok({ receipts: [] });
  if (path.startsWith('/tai/telemetry/feels-fast')) return feelsReply ? ok(feelsReply) : ok({ error: 'no store' }, 503);
  return ok({}, 404);
}) as typeof fetch;
const count = (p: string) => calls.filter(c => c.startsWith(p)).length;

// Count the timers the tab starts and stops.
const realSet = globalThis.setInterval, realClear = globalThis.clearInterval;
const live = new Map<unknown, () => void>(); let started = 0;
globalThis.setInterval = ((fn: () => void, ms?: number, ...a: unknown[]) => { const id = realSet(() => undefined, 1e9); if (ms === LIVE_EVERY_MS) { started++; live.set(id, fn); } else realClear(id); return id; }) as unknown as typeof setInterval;
globalThis.clearInterval = ((id: never) => { live.delete(id); realClear(id); }) as unknown as typeof clearInterval;

const opened: Array<[string, unknown]> = [];
const props = (s: InsightsSummary | null, over: Partial<InsightsTabProps> = {}): InsightsTabProps => ({ summary: s, error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: (t, c) => { opened.push([t, c]); }, ...over });
const mount = async (p: InsightsTabProps) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<InsightsHealth {...p} />); await settle(60); });
  return { host, update: async (n: InsightsTabProps) => { await act(async () => { root.render(<InsightsHealth {...n} />); await settle(60); }); }, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
// v6.8.7.3: every series drawn in "Over time" (lines, the critical dot, each model's turn marks) has a legend entry with
// a plain-word name and a mark in its own shape; returns series → label.
const legendFor = (h: Element) => {
  const plotted = new Set(qa(h, '[data-ins-overtime] svg [data-series]').map(e => e.dataset.series!));
  const entries = qa(h, '[data-ins-overtime-legend] [data-legend-series]');
  const key = new Map(entries.map(e => [e.dataset.legendSeries!, q(e, '.ui-legend-label')!.textContent!.trim()]));
  for (const s of plotted) assert.ok(key.get(s), `plotted series "${s}" has a legend label`);
  for (const e of entries) assert.equal(q(e, '.ui-legend-mark')?.getAttribute('aria-hidden'), 'true', 'the mark only repeats what the words say');
  for (const s of key.keys()) assert.ok(plotted.has(s), `legend entry "${s}" is drawn in the chart`);
  return key;
};
const click = async (el: Element | null) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); await settle(); }); };

await provesAsync({ ...C, id: 'v6872.g4.health_live_only_while_visible', sourceRef: 'InsightsHealth → liveHealth (once a second, cleared when hidden or unmounted)' }, async () => {
  calls.length = 0; started = 0;
  const hidden = await mount(props(summary(), { visible: false }));
  assert.equal(count('/tai/insights/health'), 0, 'hidden: no live read'); assert.equal(count('/tai/insights/receipts'), 0); assert.equal(count('/tai/native/status'), 0, 'hidden: nothing is read at all');
  assert.equal(started, 0, 'hidden: no timer started');
  await hidden.update(props(summary(), { visible: true }));
  assert.equal(count('/tai/insights/health'), 1, 'a first reading as soon as it is shown'); assert.equal(live.size, 1, 'one timer, one second apart');
  const [tick] = [...live.values()]; await act(async () => { tick(); await settle(); }); await act(async () => { tick(); await settle(); });
  assert.equal(count('/tai/insights/health'), 3, 'each tick reads once');
  assert.equal(count('/tai/insights/receipts'), 1, 'check-ups are read once, not every second'); assert.equal(count('/tai/native/status') >= 1, true);
  const before = count('/tai/insights/health');
  await hidden.update(props(summary(), { visible: false }));
  assert.equal(live.size, 0, 'hiding clears the timer'); await act(async () => { tick(); await settle(); });
  await settle(LIVE_EVERY_MS + 200); assert.equal(count('/tai/insights/health'), before, 'hidden: no reads, even from a stale tick');
  await hidden.update(props(summary(), { visible: true })); assert.equal(live.size, 1, 'shown again, reading again');
  await hidden.unmount(); assert.equal(live.size, 0, 'unmounting clears the timer');
});

await provesAsync({ ...C, id: 'v6872.g4.health_now_meters', sourceRef: 'InsightsHealth → macNowView / speedView → VerdictMeter + What this means' }, async () => {
  liveReply = sample({ memoryPressure: 'warning', thermalState: 'nominal' });
  const m = await mount(props(summary(), { model: 'apple' }));
  try {
    for (const id of ['memory', 'heat', 'speed', 'responsiveness']) assert.ok(q(m.host, `[data-ins-health-meter="${id}"] [role="meter"]`), `meter: ${id}`);
    assert.match(q(m.host, '[data-ins-health-meter="memory"]')!.textContent!, /OK/); assert.match(q(m.host, '[data-ins-health-meter="memory"]')!.textContent!, /tight|room|Memory/i);
    assert.match(q(m.host, '[data-ins-health-meter="heat"]')!.textContent!, /Good/);
    assert.ok(q(m.host, '[data-ins-health-meter="speed"] [data-meter-normal]'), 'speed marks your normal once there is history');
    assert.match(q(m.host, '[data-ins-health-meter="speed"] [role="meter"]')!.getAttribute('aria-valuetext')!, /your normal/);
    assert.match(q(m.host, '[data-ins-health-meter="responsiveness"]')!.textContent!, /Not measured/);
    for (const id of ['memory', 'heat', 'speed', 'responsiveness']) assert.ok(q(m.host, `[data-ins-health-meter="${id}"] [data-ins-why]`), `what this means: ${id}`);
    assert.match(q(m.host, '[data-ins-health-now]')!.textContent!, /Low Power Mode is on/);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.health_speed_per_model', sourceRef: 'InsightsHealth → speedView (first words, writing speed, whole turn) → Trend' }, async () => {
  const both = await mount(props(summary(), { model: 'both' }));
  try {
    assert.deepEqual(qa(both.host, '[data-ins-health-model]').map(e => e.dataset.insHealthModel), ['apple', 'qwen'], "'both' shows both");
    const apple = q(both.host, '[data-ins-health-model="apple"]')!;
    for (const k of ['first-words', 'writing-speed', 'whole-turn']) { const t = q(apple, `[data-ins-trend="${k}"]`)!; assert.ok(t, k); assert.ok(t.querySelector('path.ui-trend-line'), `${k} draws a line`); assert.match(t.textContent!, /30 turns/); }
    assert.ok(q(apple, '[data-ins-metric="first-words"] .ui-verdict') && q(apple, '[data-ins-metric="writing-speed"] .ui-verdict'), 'a verdict for first words and writing speed');
    assert.match(q(apple, '[data-ins-whole-turn]')!.textContent!, /Not scored/); assert.match(q(apple, '[data-ins-whole-turn]')!.textContent!, /Typically 3\.1 s/);
  } finally { await both.unmount(); }
  const one = await mount(props(summary(), { model: 'qwen' }));
  try { assert.deepEqual(qa(one.host, '[data-ins-health-model]').map(e => e.dataset.insHealthModel), ['qwen'], 'the model filter narrows it'); } finally { await one.unmount(); }
  const handed = await mount(props(summary(), { model: 'both', context: { model: 'apple' } }));
  try { assert.deepEqual(qa(handed.host, '[data-ins-health-model]').map(e => e.dataset.insHealthModel), ['apple'], 'context preselects the model'); } finally { await handed.unmount(); }
  const none = await mount(props(summary({ models: { apple: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } } }), { model: 'apple' }));
  try { assert.match(q(none.host, '[data-ins-health-model="apple"]')!.textContent!, /Not measured/); assert.match(q(none.host, '[data-ins-whole-turn]')!.textContent!, /Not measured/); } finally { await none.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.health_over_time', sourceRef: 'InsightsHealth → OverTime (stored samples, model turns marked)' }, async () => {
  const m = await mount(props(summary(), { model: 'apple' }));
  try {
    const svg = q(m.host, '[data-ins-overtime] svg')!;
    assert.ok(q(m.host, '[data-ins-lane="memory"] path') && q(m.host, '[data-ins-lane="heat"] path'), 'a line each for memory and heat');
    assert.equal(qa(m.host, '[data-ins-turn-marks] .ins-ot-turn').length, 30, 'every Apple turn in range is marked'); assert.equal(qa(m.host, '[data-ins-turn-marks] .is-qwen').length, 0, 'Qwen turns are not marked when only Apple is shown');
    assert.match(svg.getAttribute('aria-label')!, /Memory, 6 readings: normal 4, tight 1, critical 1/); assert.match(svg.getAttribute('aria-label')!, /Heat, 6 readings: cool 3, warm 3, hot 0/); assert.match(svg.getAttribute('aria-label')!, /30 model turns marked/);
    assert.match(q(m.host, '[data-ins-overtime-text]')!.textContent!, /Memory, 6 readings/);
    const key = legendFor(m.host);
    assert.deepEqual([...key.keys()].sort(), ['critical', 'heat', 'memory', 'turns-apple'], 'Apple only: every plotted series, and nothing else, has a legend entry');
    assert.match(key.get('memory')!, /^Memory/); assert.match(key.get('heat')!, /^Heat/); assert.match(key.get('critical')!, /critical/); assert.match(key.get('turns-apple')!, /Apple on-device turns/);
  } finally { await m.unmount(); }
  const both = await mount(props(summary()));
  try {
    assert.equal(qa(both.host, '[data-ins-turn-marks] .is-qwen').length, 4);
    const key = legendFor(both.host);
    assert.match(key.get('turns-qwen')!, /Qwen turns/); assert.match(key.get('turns-apple')!, /Apple on-device turns/);
  } finally { await both.unmount(); }
  const thin = await mount(props(summary({ hardware: [sample()] })));
  try { assert.equal(q(thin.host, '[data-ins-overtime]'), null); assert.match(q(thin.host, '[data-ins-health-over-time]')!.textContent!, /Not enough readings yet/); } finally { await thin.unmount(); }
  assert.match(laneSummary([], { id: 'memory', label: 'Memory', levels: {}, words: ['a', 'b', 'c'] } as never), /not measured/);
});

await provesAsync({ ...C, id: 'v6872.g4.health_checkups', sourceRef: 'InsightsHealth → /tai/insights/receipts (read only) → plain verdict and failing check names; acceptance checks open on a click' }, async () => {
  receiptReply = { receipts: (receiptReply as { receipts: unknown[] }).receipts }; receiptStatus = 200;
  const m = await mount(props(summary()));
  try {
    const first = q(m.host, '[data-ins-receipt="native-apps"]')!;
    assert.match(first.textContent!, /2 failed/); assert.match(first.textContent!, /Native apps launch, answer and restart/); assert.match(first.textContent!, /LocAI Browser opens its own window/);
    assert.match(q(m.host, '[data-ins-receipt="foundations"]')!.textContent!, /All passed/);
    assert.deepEqual(qa(m.host, '[data-ins-receipt]').map(e => e.dataset.insReceipt), ['native-apps', 'foundations'], 'newest first');
    assert.equal(q(m.host, '[data-acceptance]'), null, 'acceptance checks are not mounted until opened');
    await click(q(m.host, '[data-ins-acceptance] .ui-detail-pill')); assert.ok(q(document, '[data-acceptance]'), 'opening shows the Mac acceptance checks (a pill\'s popover, v6.8.8.3 G2b)');
    assert.equal(q(document, '[data-acceptance] select'), null, 'no native select');
    await click(q(document, '.ui-detail-popover button[aria-label="Close"]')); assert.equal(q(document, '[data-acceptance]'), null, 'closing unmounts it');
    const n = count('/tai/insights/receipts'); await click(q(m.host, '[data-ins-receipts-refresh]')); assert.equal(count('/tai/insights/receipts'), n + 1, 'Read again reads again');
  } finally { await m.unmount(); }
  assert.deepEqual([receiptWords({ pass: 3, fail: 0, notRun: 0, valid: true }).label, receiptWords({ pass: 3, fail: 1, notRun: 0, valid: true }).label, receiptWords({ pass: 3, fail: 0, notRun: 2, valid: true }).label], ['All passed', '1 failed', '2 not run']);
  receiptReply = { receipts: [] };
  const empty = await mount(props(summary()));
  try { assert.match(q(empty.host, '[data-ins-health-checkups]')!.textContent!, /No check-ups have been saved on this Mac yet/); } finally { await empty.unmount(); }
  receiptReply = { error: 'Check-up receipts unavailable' }; receiptStatus = 503;
  const bad = await mount(props(summary()));
  try { assert.match(q(bad.host, '[data-ins-health-checkups]')!.textContent!, /Check-up receipts unavailable/); } finally { await bad.unmount(); }
  receiptStatus = 200;
});

await provesAsync({ ...C, id: 'v6872.g4.health_side_column', sourceRef: "InsightsHealth → What's running, Apple Intelligence, Native apps, Senses" }, async () => {
  receiptReply = { receipts: [] }; liveReply = sample();
  const m = await mount(props(summary()));
  try {
    assert.deepEqual(qa(m.host, '[data-ins-process]').map(e => e.dataset.insProcess), ['qwen', 'voice', 'senses', 'browser'], "only LocAI's own parts");
    assert.match(q(m.host, '[data-ins-process="qwen"]')!.textContent!, /Running.*6\.2 GB/); assert.match(q(m.host, '[data-ins-process="browser"]')!.textContent!, /Not running/);
    assert.match(q(m.host, '[data-ins-process="voice"]')!.textContent!, /0\.2 GB/);
    assert.equal(q(m.host, '[data-ins-everything-else]')!.textContent, 'Everything else on this Mac: about 21.4 GB.');
    // v6.8.7.3 Gate 0: available (free plus what macOS can reclaim), never "free".
    assert.equal(q(m.host, '[data-ins-available]')!.textContent, 'Memory available to apps: about 6.6 GB of 32.0 GB, counting what macOS can free up at once.');
    assert.doesNotMatch(m.host.textContent!, /\bfree memory\b|\bGB free\b/i);
    const apple = q(m.host, '[data-ins-health-apple]')!.textContent!;
    assert.match(apple, /Ready/); assert.match(apple, /27A100/); assert.match(apple, /Low Power Mode.*On/);
    assert.match(q(m.host, '[data-ins-health-native] [data-native-apps]')!.textContent!, /LocAI Senses/, 'the native apps panel');
    assert.equal(m.host.querySelectorAll('select, input[type="checkbox"], details').length, 0, 'only shared blocks');
    assert.match(q(m.host, '[data-ins-senses-line]')!.textContent!, /LocAI Senses is running, 1 of 2 abilities ready/);
    takeRequestedTestLabView(); await click(q(m.host, '[data-ins-open-senses]'));
    assert.equal(takeRequestedTestLabView(), 'tai-native', 'the link asks Test Lab for Native capabilities'); assert.ok(q(m.host, '[data-ins-senses-note]'));
    liveReply = sample({ otherBytes: null, availableMemBytes: null, processes: {} }); await m.update(props(summary(), { visible: false })); await m.update(props(summary(), { visible: true }));
    assert.match(q(m.host, '[data-ins-everything-else]')!.textContent!, /not measured/); assert.match(q(m.host, '[data-ins-available]')!.textContent!, /not measured/); assert.match(q(m.host, '[data-ins-process="qwen"]')!.textContent!, /Not measured/);
  } finally { await m.unmount(); }
  const gap = await mount(props(null, { error: "LocAI isn't answering." }));
  try { assert.match(gap.host.textContent!, /LocAI isn't answering/); } finally { await gap.unmount(); }
});

// v6.8.7.4 D0: "Feels fast" (end of speech to first sound by who answered, replies never heard, against the targets),
// the speed check, a Desk Lab run marked in "Over time", and "Stays fast" in seconds from the same real turns.
await provesAsync({ ...C, id: 'v6874.d0.health_feels_fast_card_and_speed_check', sourceRef: 'InsightsHealth → FeelsFastCard → /tai/telemetry/feels-fast; speedScript.runSpeedScript through the registered TAI host' }, async () => {
  const stat = (n: number, medianMs: number | null, worstTenthMs: number | null) => ({ n, medianMs, worstTenthMs });
  feelsReply = { generatedAt: NOW, days: 7, since: NOW - 7 * DAY, turns: 154,
    toSound: { all: stat(112, 10_400, 31_000), apple: stat(70, 3200, 9000), qwen: stat(42, 14_800, 55_000) },
    unheard: { n: 42, share: 42 / 150, of: 150, replacedBeforeSound: 4, interrupted: 27, cancelled: 15, reasons: { replaced: 20, 'desk-event': 12, 'talked-over': 2, 'not-recorded': 8 } },
    waits: { 'memory-recall': stat(90, 180, 900), 'desk-look': stat(6, 34_000, 55_000) }, beforeRouting: stat(90, 200, 8000), splits: {},
    qwen: { turns: 42, promptRead: stat(40, 5900, 9000), medianCachedTokens: 0, turnsReported: 40, turnsWithCache: 0 },
    targets: { measures: { lightFirstSound: stat(30, 2600, 4000), thinkingAck: stat(20, 1800, 2400), thinkingAnswer: stat(20, 7200, 12_000), followUpFirstSound: stat(0, null, null),
      lightRoutingWaits: { n: 30, waited: 2 }, qwenPromptRead: stat(40, 5900, 9000), finishComplete: { ...stat(12, 700, 900), completeRequest: 12, byDefault: 40 },
      deskAck: stat(0, null, null), deskAnswer: stat(0, null, null) } } };
  const fullReply = feelsReply;
  const m = await mount(props(summary()));
  try {
    const card = q(m.host, '[data-ins-feels-fast]')!;
    assert.equal(count('/tai/telemetry/feels-fast?days=7') >= 1, true, 'read from the turn records when Health opens');
    assert.match(q(card, '[data-ins-feels-who="all"]')!.textContent!, /Every reply10s.*Worst tenth 31 s · 112 replies/);
    assert.match(q(card, '[data-ins-feels-who="apple"]')!.textContent!, /Apple answered3\.2s/); assert.match(q(card, '[data-ins-feels-who="qwen"]')!.textContent!, /The deep brain answered15s.*Worst tenth 55 s/);
    assert.equal(q(card, '[data-ins-feels-who="cloud"]'), null, 'a model that answered nothing has no row');
    // v6.8.7.4 D1: each target, measured against it in plain words; met and missed read differently; nothing provisional.
    const met = (k: string) => q(card, `[data-ins-feels-measure="${k}"]`)!.dataset.insFeelsMet;
    assert.deepEqual(['lightFirstSound', 'thinkingAck', 'thinkingAnswer', 'followUpFirstSound', 'lightRoutingWaits', 'qwenPromptRead', 'finishComplete', 'deskAck', 'deskAnswer', 'unheard'].map(met),
      ['met', 'met', 'missed', 'not-measured', 'missed', 'missed', 'met', 'not-measured', 'not-measured', 'missed']);
    assert.ok(q(card, '[data-ins-feels-measure="thinkingAnswer"]')!.className.includes('is-bad') && q(card, '[data-ins-feels-measure="lightFirstSound"]')!.className.includes('is-ok'));
    assert.match(q(card, '[data-ins-feels-measure="lightFirstSound"]')!.textContent!, /2\.6s.*Target within 3 s · met · 30 turns/);
    assert.match(q(card, '[data-ins-feels-measure="deskAnswer"]')!.textContent!, /Not measured yet · target within 10 s/);
    assert.match(q(card, '[data-ins-feels-unheard]')!.textContent!, /28%.*Target under 10% · missed · 150 replies/);
    assert.doesNotMatch(card.textContent!, /provisional/i);
    assert.match(q(card, '[data-ins-feels-unheard-why]')!.textContent!, /42 of 150 replies were never heard: 20 a newer turn replaced it, 12 the Desk Lab handed her something, 8 recorded before reasons were kept, 2 you talked over her\./);
    assert.match(q(card, '[data-ins-feels-replaced-silently]')!.textContent!, /4 more were replaced by a newer question before TIA said anything/);
    assert.equal(q(document, '[data-ins-feels-wait]'), null, 'the waits are not mounted until the pill opens');
    await click(q(card, '[data-ins-feels-waits] .ui-detail-pill'));
    assert.deepEqual(qa(document, '[data-ins-feels-wait]').map(li => li.dataset.insFeelsWait), ['desk-look', 'memory-recall'], 'the slowest wait first');
    assert.match(q(document, '[data-ins-feels-wait="desk-look"]')!.textContent!, /Looking at the desk \(whole look\): 34 s typical, 55 s worst tenth \(6 turns\)/);
    assert.match(q(document, '[data-ins-feels-qwen]')!.textContent!, /The model on this Mac read its prompt in 5\.9 s typically; 0 of 40 turns reused part of an earlier prompt/);
    await click(q(document, '.ui-detail-popover button[aria-label="Close"]')); assert.equal(q(document, '[data-ins-feels-wait]'), null, 'closing unmounts the waits');
    // The speed check button: with TAI not open here it says so, and nothing is typed.
    registerSpeedScriptHost(null);
    await click(q(card, '[data-ins-speed-check-start]'));
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.match(q(card, '[data-ins-speed-check="failed"]')!.textContent!, new RegExp(`Stopped after 0 of ${SPEED_PART.length}: TIA is not open in this window\\.`));
  } finally { await m.unmount(); }
  feelsReply = null;
  const down = await mount(props(summary()));
  try { assert.match(q(down.host, '[data-ins-feels-fast]')!.textContent!, /Couldn’t read the turn records: no store/); } finally { await down.unmount(); }
  assert.match(soundLine('Every reply', { n: 0, medianMs: null, worstTenthMs: null }), /no replies with a sound yet/);
  assert.equal(unheardLine({ turns: 0 } as FeelsFast), 'No replies in this period.');
  // A launcher from before Gate 1 sends no target measures: every target reads "not measured", never met.
  const old = { ...fullReply, unheard: { ...fullReply.unheard, replacedBeforeSound: undefined }, targets: undefined } as FeelsFast;
  assert.ok(targetViews(old).filter(v => v.key !== 'unheard').every(v => v.met === null));
  assert.equal(silentlyReplacedLine(old), null);
  const withCost = { ...fullReply, unheard: { ...fullReply.unheard, replacedBeforeSound: 3, replaced: { count: 3, costMedianMs: 800, costTotalMs: 2400, costKnown: 3, delayKnown: 2, delayMedianMs: 1200, delayedOver1s: 1 } } } as FeelsFast;
  assert.equal(silentlyReplacedLine(withCost), '3 replies were replaced before any sound, costing 0.8 s each (median). Not counted above. 1 of them delayed your answer by more than a second.');

  // The script itself: one question at a time, the next only when the reply before it has finished; Stop ends it.
  const typed: string[] = []; let active = false;
  registerSpeedScriptHost({ say: async text => { assert.equal(active, false, 'never typed over a reply still under way'); typed.push(text); active = true; return { accepted: true, done: new Promise<void>(r => setTimeout(() => { active = false; r(); }, 5)) }; }, replyActive: () => active });
  const seen: SpeedScriptProgress[] = [];
  const end = await runSpeedScript({ settleMs: 0, onProgress: p => seen.push(p) });
  assert.deepEqual([end.state, end.done, end.total], ['finished', SPEED_PART.length, SPEED_PART.length]); assert.deepEqual(typed, SPEED_PART.map(t => t.text));
  assert.deepEqual(['light', 'thinking', 'follow-up', 'apple-may-refuse'].map(k => SPEED_PART.filter(t => t.kind === k).length), [5, 5, 3, 2]);
  const ac = new AbortController(); typed.length = 0;
  const stopped = await runSpeedScript({ settleMs: 0, signal: ac.signal, onProgress: p => { if (p.done === 2) ac.abort(); } });
  assert.equal(stopped.state, 'stopped'); assert.ok(typed.length <= 3, 'Stop ends the script: no further question is typed');
  registerSpeedScriptHost({ say: async () => ({ accepted: false, reason: 'TAI is still starting.' }), replyActive: () => false });
  { const r = await runSpeedScript({ settleMs: 0 }); assert.deepEqual([r.done, r.total, r.state, r.reason, r.part], [0, SPEED_PART.length, 'failed', 'TAI is still starting.', 'speed']); }
  registerSpeedScriptHost(null);
});

await provesAsync({ ...C, id: 'v6874.d0.desk_lab_run_marked_and_stays_fast_in_seconds', sourceRef: 'InsightsHealth → OverTime (desk-lab readings share a run id); skillsView.skillRows → view.speedSkillView (the latency skill)' }, async () => {
  const run = (i: number, rate: number): HardwareSample => sample({ at: NOW - 2 * 3_600_000 + i * 5000, source: 'desk-lab', refId: 'run-1', memoryPressure: 'warning', analysisPerSecond: rate, cpuPercent: 60 });
  const m = await mount(props(summary({ hardware: [...history, run(0, 15), run(1, 14), run(2, 5)].sort((a, b) => a.at - b.at) })));
  try {
    assert.equal(qa(m.host, '[data-ins-desk-runs] rect').length, 1, 'three readings of one run are one band');
    assert.match(q(m.host, '[data-ins-overtime-text]')!.textContent!, /1 Desk Lab run marked \(3 readings, about 14 frames analysed a second\)/);
    assert.match(legendFor(m.host).get('desk-lab')!, /The Desk Lab was running/);
  } finally { await m.unmount(); }
  const plain = await mount(props(summary()));
  try { assert.equal(qa(plain.host, '[data-ins-desk-runs] rect').length, 0); assert.equal(legendFor(plain.host).has('desk-lab'), false, 'no Desk Lab run: no legend entry for one'); } finally { await plain.unmount(); }

  // "Stays fast": two passes of two used to read Good whatever the seconds. The verdict is now the real turns' first words.
  const latency = (subject: string) => ({ skillId: 'latency', subject, runs: [{ runId: 'r1', at: NOW - 1000, size: 'quick' as const, engine: 'locai-checker', judge: null, samples: 5, passed: 5, graded: { good: 5 }, osBuild: '27A100', failures: [], metrics: { coldFirstWordsMs: 900, warmFirstWordsMs: 700, q3FirstWordsMs: 800 } }] });
  const slow = summary({ skills: [latency('apple'), latency('qwen')], models: { ...summary().models, qwen: { turns: 8, lastUsed: NOW, firstWordsMs: pts(8, () => 7400, 'qwen'), wordsPerSecond: pts(8, () => 9, 'qwen'), wholeTurnMs: pts(8, () => 15_000, 'qwen') } } });
  const row = skillRows(slow, null, 'both', null).find(r => r.skillId === 'latency')!;
  const qwen = row.columns.find(c => c.id === 'qwen')!.view, apple = row.columns.find(c => c.id === 'apple')!.view;
  assert.equal(qwen.passRate, 100); assert.equal(qwen.verdict.word, 'Struggling', '7.4 s to first words is past the ceiling, whatever the pass rate');
  assert.deepEqual(qwen.speed, { seconds: 7.4, wholeTurnSeconds: 15, aloneSeconds: 0.8 });
  assert.equal(apple.verdict.word, 'Good'); assert.equal(apple.verdict.metricId, 'first-words');
  const none = skillRows(summary({ skills: [latency('qwen')], models: { ...summary().models, qwen: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } } }), null, 'qwen', null).find(r => r.skillId === 'latency')!.columns[0].view;
  assert.equal(none.speed!.seconds, null); assert.match(none.verdict.meaning + none.verdict.display + none.verdict.word, /Not measured|hasn't answered/i, 'no real turn yet is "not measured", never Good');
});

globalThis.setInterval = realSet; globalThis.clearInterval = realClear;
finishEvidenceSuite('v6.8.7.2 Gate 4 Health tab · mounted · $0');

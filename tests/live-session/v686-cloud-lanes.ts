// v6.8.6 Gate B — Apple Cloud and MacGPT on TAI's existing router. Trigger matrix (automatic from the typed route,
// explicit phrases, disabled, not set up, MacGPT never automatic and never a fallback), the owner's per-lane data
// policy, the prompt budget, fallback paths, receipts (destination, inclusion flags, no prompt text), MacGPT as a
// selected brain, a long answer spoken first sentence first through the real Apple speech adapter, and abort mid-run.
// The Shortcuts transport is scripted here (its process behaviour is Gate A's simulation); $0, no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import { withCloudLanes, createMacGptBrain, runCloudLane, autoEscalates, laneReadiness, resetCloudLaneReadinessForTests, CloudLaneError, LANE_COST_COPY } from '../../src/utils/tai/brains/cloudLane';
import { buildCloudPrompt, CLOUD_PROMPT_BUDGET_CHARS, IMAGE_TEXT_PREFIX } from '../../src/utils/tai/brains/cloudPrompt';
import { explicitCloudLane, APPLE_CLOUD_PHRASES, MACGPT_PHRASES } from '../../src/utils/tai/brains/cloudIntents';
import { BRAIN_MANIFESTS, brainForMode } from '../../src/utils/tai/brains/manifests';
import { brainManifestProblems } from '../../src/utils/tai/contracts';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { TRANSPORT_ORDER, TRANSPORT_LABEL } from '../../src/utils/tai/host';
import { loadTaiTransportPreference, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { ShortcutRunError, LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { routeChip, type TaiTurnRoute, type TaiTurnV1, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { AppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TurnMemory } from '../../src/utils/tai/memory/withMemory';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

/* ── scripted pieces ── */
const runs: Array<{ name: string; input: string | null }> = [];
type RunMode = 'ok' | 'fail' | 'empty' | 'hang' | 'slow';
let runMode: RunMode = 'ok', answer = 'First sentence from the cloud. Second sentence follows. Third one ends it.';
const fakeRun = (async (name: string, input: string | null, opts: { signal?: AbortSignal; onHeartbeat?: (ms: number) => void }) => {
  runs.push({ name, input });
  if (opts.signal?.aborted) throw new ShortcutRunError('cancelled', 'The shortcut was cancelled.', { name, outcome: 'cancelled', text: null, exitCode: null, ms: 0, outputBytes: 0, outputKind: 'empty', stderr: '', heartbeats: 0, killed: false, receipt: null });
  const res = (outcome: ShortcutRunResult['outcome'], extra: Partial<ShortcutRunResult> = {}): ShortcutRunResult => ({ name, outcome, text: null, exitCode: 0, ms: 40, outputBytes: 0, outputKind: 'empty', stderr: '', heartbeats: 2, killed: false, receipt: null, ...extra });
  opts.onHeartbeat?.(1000); opts.onHeartbeat?.(2000);
  if (runMode === 'hang' || runMode === 'slow') await new Promise<void>((r, j) => { const t = setTimeout(r, runMode === 'slow' ? 60 : 1e9); opts.signal?.addEventListener('abort', () => { clearTimeout(t); j(new ShortcutRunError('cancelled', 'The shortcut was cancelled.', res('cancelled', { note: 'The request may still have completed on Apple’s side and counted against the daily limit.' }))); }); });
  if (runMode === 'fail') throw new ShortcutRunError('nonzero-exit', 'The shortcut failed (exit 1).', res('nonzero-exit', { exitCode: 1, stderr: 'Error: Use Model failed. The request could not be completed.' }));
  if (runMode === 'empty') throw new ShortcutRunError('empty', 'The shortcut returned nothing, so the run failed.', res('empty'));
  return res('ok', { text: answer, outputKind: 'text', outputBytes: answer.length });
}) as never;
let listed = [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt];
const fakeList = (async () => ({ names: listed, folderMissing: false, ms: 1 })) as never;
let prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS };
const deps = (extra: Record<string, unknown> = {}) => ({ run: fakeRun, list: fakeList, prefs: () => prefs, readinessTtlMs: 0, bridgeDelayMs: 10_000, ...extra });

const localAnswers: string[] = [];
const qwen: TaiResponder = { source: 'qwen-local', label: 'qwen', streaming: true, async respond(text, c) { const a = `Local answer to: ${text}`; localAnswers.push(text); c.onText?.(a); return a; } };
const apple = { manifest: BRAIN_MANIFESTS['apple-intelligence'], source: 'apple-intelligence', label: 'apple', streaming: true, lastMetrics: null, readiness: null, async prepare() {}, async prewarm() {}, async summarize() { return { summary: '', ms: 0 }; }, async respond() { return 'apple'; } } as unknown as AppleBrain;
let decision: Partial<RouteDecision> = {};
const typed = (d: Partial<RouteDecision>) => { decision = d; };
const hybrid = () => createHybridBrain({ qwen, apple, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 'test', intent: 'technical', fastLaneOk: false, needsFreshInformation: false, reasoningDepth: 'moderate', needsFrontier: false, ...decision }) });
async function turn(brain: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) {
  const routes: TaiTurnRoute[] = [], deltas: string[] = [];
  let merged: TaiTurnRoute = { answeredBy: 'none' };
  const out = await brain.respond(text, { turnIndex: 1, onRoute: r => { routes.push(r); merged = { ...merged, ...r }; }, onText: d => deltas.push(d), ...extra });
  return { out, routes, merged, deltas };
}
const reset = () => { runs.length = 0; localAnswers.length = 0; runMode = 'ok'; prefs = { ...CLOUD_PREF_DEFAULTS }; listed = [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt]; resetCloudLaneReadinessForTests(); decision = {}; };

proves({ claim: ['v686.cloud_lanes'], id: 'v686.b.manifests_and_selection', evidence: 'production-behavior', sourceRef: 'BRAIN_MANIFESTS, brainManifestProblems, host TRANSPORT_ORDER, voicePrefs' }, () => {
  for (const id of ['apple-cloud', 'macgpt'] as const) {
    const m = BRAIN_MANIFESTS[id];
    assert.deepEqual(brainManifestProblems(m), []);
    assert.equal(m.streaming, false); assert.equal(m.typedOutput, false); assert.equal(m.tools, false); assert.equal(m.imageInput, false);
    assert.equal(m.contextTokens, null); assert.equal(m.contextBasis, 'unknown'); assert.equal(m.metering, 'free-daily-limit');
  }
  assert.equal(BRAIN_MANIFESTS['apple-cloud'].residency, 'apple-cloud'); assert.equal(BRAIN_MANIFESTS.macgpt.residency, 'third-party-cloud-via-apple');
  assert.equal(BRAIN_MANIFESTS.macgpt.label, 'MacGPT');
  assert.ok(brainManifestProblems({ ...BRAIN_MANIFESTS['grok-realtime'], metering: 'free-daily-limit' }).length > 0, 'a paid cloud brain cannot claim the free lane metering');
  assert.ok(TRANSPORT_ORDER.includes('macgpt') && !TRANSPORT_ORDER.includes('apple-cloud' as never), 'MacGPT is selectable; Apple Cloud is not a top-level selection');
  assert.equal(TRANSPORT_ORDER[1], 'qwen-apple', 'MacGPT is never the default');
  assert.match(TRANSPORT_LABEL.macgpt, /MacGPT/);
  assert.equal(brainForMode('macgpt').id, 'macgpt');
  saveTaiTransportPreference('macgpt'); assert.equal(loadTaiTransportPreference(), 'macgpt', 'the selection persists');
  saveTaiTransportPreference('qwen-apple');
  // v6.8.6.3 Gate A (PROGRESS R-02): the store gained Zero-egress (off by default); the three lane defaults are unchanged.
  assert.deepEqual(loadCloudPrefs(), { appleCloud: true, autoEscalate: true, macgptShare: false, zeroEgress: false, appleCloudOffBySwitch: false }, 'defaults: Apple Cloud on, automatic on, MacGPT sharing off');
  saveCloudPrefs({ macgptShare: true }); assert.equal(loadCloudPrefs().macgptShare, true); saveCloudPrefs({ macgptShare: false });
});

proves({ claim: ['v686.cloud_triggers'], id: 'v686.b.explicit_phrases', evidence: 'production-behavior', sourceRef: 'brains/cloudIntents.ts explicitCloudLane' }, () => {
  for (const p of ['Think harder about my mix bus', 'can you think deeper on this', 'use the cloud for this one', "Ask Apple’s cloud what it thinks", 'ok deep think: why'])
    assert.equal(explicitCloudLane(p), 'apple-cloud', p);
  for (const p of ['Ask ChatGPT about reverb tails', 'ask MacGPT', "get ChatGPT's take on this chord", 'I want a second opinion from ChatGPT', 'ask chatgpt to think harder'])
    assert.equal(explicitCloudLane(p), 'macgpt', p);
  for (const p of ['what is a compressor', "don't use the cloud for this", 'I think harderware is a word', 'thinking of chatgpt alternatives'])
    assert.equal(explicitCloudLane(p), null, p);
  assert.ok(APPLE_CLOUD_PHRASES.length >= 6 && MACGPT_PHRASES.length >= 6, 'one data file holds both lists');
});

proves({ claim: ['v686.cloud_triggers'], id: 'v686.b.auto_rule', evidence: 'production-behavior', sourceRef: 'cloudLane.ts autoEscalates' }, () => {
  assert.equal(autoEscalates({ tier: 'apple-model', reasoningDepth: 'deep' }), true);
  assert.equal(autoEscalates({ tier: 'apple-model', reasoningDepth: 'light', needsFrontier: true }), true);
  assert.equal(autoEscalates({ tier: 'apple-model', reasoningDepth: 'deep', needsFreshInformation: true }), false, 'PCC has no web access');
  assert.equal(autoEscalates({ tier: 'apple-model', reasoningDepth: 'moderate' }), false);
  assert.equal(autoEscalates({ tier: 'rules', reasoningDepth: 'deep' }), false, 'looks, file search and owner commands are rules, never auto-escalated');
  assert.equal(autoEscalates({ tier: 'keyword-fallback', reasoningDepth: 'deep' }), false);
});

await provesAsync({ claim: ['v686.cloud_triggers'], id: 'v686.b.trigger_matrix', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withCloudLanes(createHybridBrain) → cloudAuto(typed route) | explicit phrase → runCloudLane → runShortcut' }, async () => {
  reset();
  const brain = withCloudLanes(hybrid(), deps());
  typed({ reasoningDepth: 'deep' });
  let r = await turn(brain, 'Why does parallel compression sound louder?');
  assert.deepEqual(runs.map(x => x.name), ['TAI Cloud']); assert.equal(r.merged.answeredBy, 'cloud'); assert.equal(r.merged.cloud?.trigger, 'auto'); assert.equal(r.merged.cloud?.state, 'answered');
  assert.equal(r.out, answer); assert.deepEqual(localAnswers, []);
  reset(); typed({ reasoningDepth: 'light', needsFrontier: true });
  r = await turn(brain, 'Compare two mastering philosophies'); assert.deepEqual(runs.map(x => x.name), ['TAI Cloud'], 'needs_frontier escalates');
  reset(); typed({ reasoningDepth: 'deep', needsFreshInformation: true });
  r = await turn(brain, 'What are plugin prices today?'); assert.deepEqual(runs, [], 'fresh information stays with Qwen'); assert.equal(localAnswers.length, 1);
  reset(); typed({ reasoningDepth: 'moderate' });
  await turn(brain, 'Explain sidechain'); assert.deepEqual(runs, []);
  reset(); prefs.autoEscalate = false; typed({ reasoningDepth: 'deep' });
  await turn(brain, 'Why does parallel compression sound louder?'); assert.deepEqual(runs, [], 'automatic off');
  r = await turn(brain, 'Think harder: why does parallel compression sound louder?'); assert.deepEqual(runs.map(x => x.name), ['TAI Cloud'], 'explicit still works'); assert.equal(r.merged.cloud?.trigger, 'explicit');
  reset(); prefs.appleCloud = false; typed({ reasoningDepth: 'deep' });
  r = await turn(brain, 'Think harder about it'); assert.deepEqual(runs, [], 'lane off: nothing leaves'); assert.match(String(r.routes[0]?.reason), /Apple Cloud is off/);
  reset(); listed = [LANE_SHORTCUTS.macgpt]; typed({ reasoningDepth: 'deep' });
  await turn(brain, 'Why does parallel compression sound louder?'); assert.deepEqual(runs, [], 'not set up: no automatic run');
  reset(); typed({ reasoningDepth: 'deep' });
  r = await turn(brain, 'Ask ChatGPT why parallel compression sounds louder'); assert.deepEqual(runs.map(x => x.name), ['TAI ChatGPT'], 'explicit MacGPT for one turn'); assert.equal(r.merged.cloud?.lane, 'macgpt');
  reset(); typed({ reasoningDepth: 'deep' });
  await turn(brain, 'Think harder and look at my screen'); assert.deepEqual(runs, [], 'a look never goes to a cloud lane');
});

await provesAsync({ claim: ['v686.cloud_triggers', 'v686.cloud_fallback'], id: 'v686.b.macgpt_never_automatic_or_fallback', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withCloudLanes(hybrid): Apple Cloud failure → hybrid route; never TAI ChatGPT' }, async () => {
  reset(); runMode = 'fail'; typed({ reasoningDepth: 'deep', needsFrontier: true });
  const brain = withCloudLanes(hybrid(), deps());
  for (const t of ['Why is the sky blue in depth?', 'Think harder: what is entropy?']) await turn(brain, t);
  assert.ok(runs.every(x => x.name === 'TAI Cloud'), `only Apple Cloud ran: ${runs.map(x => x.name).join(', ')}`);
  assert.equal(localAnswers.length, 2, 'each failure fell back to the local brain');
});

await provesAsync({ claim: ['v686.cloud_fallback', 'v686.cloud_receipts'], id: 'v686.b.fallback_and_receipts', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runCloudLane receipts through onRoute; withCloudLanes fallback' }, async () => {
  reset(); runMode = 'fail'; typed({ reasoningDepth: 'deep' });
  const brain = withCloudLanes(hybrid(), deps());
  const r = await turn(brain, 'SECRET-TURN-TEXT why does tape saturate?');
  const c = r.merged.cloud!;
  assert.equal(c.state, 'failed'); assert.equal(c.outcome, 'nonzero-exit'); assert.equal(c.reason, 'Apple Cloud unavailable (may be the daily limit)');
  assert.match(String(r.merged.escalationReason), /^escalation-failed: Apple Cloud unavailable/); assert.match(c.rawError ?? '', /Use Model failed/, 'the raw error is retained');
  assert.equal(r.merged.answeredBy, 'qwen', 'the brain the route chose answered');
  assert.match(r.deltas.join(''), /Apple’s cloud didn’t come through/, 'never silent');
  assert.match(routeChip(r.merged), /Apple Cloud unavailable \(may be the daily limit\) → answered on this Mac/);
  reset();
  const ok = await turn(brain, 'Think harder: SECRET-TURN-TEXT why does tape saturate?');
  const a = ok.merged.cloud!;
  assert.equal(a.lane, 'apple-cloud'); assert.equal(a.shortcut, 'TAI Cloud'); assert.equal(a.outcome, 'ok'); assert.equal(a.leftThisMac, true);
  assert.equal(a.destination, 'apple-private-cloud-compute'); assert.ok((a.promptChars ?? 0) > 0); assert.equal(a.droppedTurns, 0); assert.equal(typeof a.ms, 'number');
  assert.ok(ok.routes.some(x => x.cloud?.state === 'running' && x.cloud.elapsedMs === 2000 && x.cloud.lastHeartbeatAt), 'heartbeats update the live state');
  assert.doesNotMatch(JSON.stringify(ok.routes), /SECRET-TURN-TEXT/, 'no prompt text in the route record');
  const chip = routeChip(ok.merged);
  assert.match(chip, /Apple Private Cloud Compute/); assert.match(chip, /\$0 to LocAI/); assert.doesNotMatch(chip, /local|on-device|on this Mac/i);
  assert.match(LANE_COST_COPY, /daily limit applies/); assert.doesNotMatch(LANE_COST_COPY, /\d+ (left|remaining)/);
  reset(); runMode = 'empty';
  const e = await turn(withCloudLanes(qwen, deps()), 'think harder about EQ');
  assert.equal(e.merged.cloud?.outcome, 'empty', 'empty output is a failed run'); assert.equal(localAnswers.length, 1);
});

/* ── data policy ── */
const at = 1_700_000_000_000;
const memory: TurnMemory = { full: { text: 'MEMORY-FULL: the owner mixes in a treated room and prefers warm tape.', ids: ['m1'], chars: 70, basis: 'keyword' }, compact: { text: 'MEMORY-COMPACT: warm tape.', ids: ['m1'], chars: 26, basis: 'keyword' }, ms: 2 };
const u = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 });
const a = (id: string, text: string, image = false): TaiAssistantTurnV1 => ({ id, role: 'assistant', responseId: id, source: 'qwen-apple', generatedText: text, heardText: text, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at,
  ...(image ? { generationReceipt: { requestId: 'r', modelId: 'q', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'x', contextTokens: 1, image: { source: 'screen', consent: 'screen-look', outcome: 'answered', discarded: true } } } : {}) });
const history: TaiTurnV1[] = [
  u('u1', 'Hi TAI'), a('a1', 'Hello!'),
  u('u2', 'Look at my screen'), a('a2', 'SEEN: I see Logic Pro with a red clip light on the master bus at /Users/ty/.locai/native/x/look-0123456789abcdef.jpg', true),
  u('u3', `${IMAGE_TEXT_PREFIX}:\n\nOCR-TEXT invoice 42`), a('a3', 'Got it.'),
  u('u4', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg== is a pasted thing'), a('a4', 'Let me think on that one. A plain reply.'),
];
proves({ claim: ['v686.cloud_data_policy'], id: 'v686.b.data_policy_per_lane', evidence: 'production-behavior', sourceRef: 'brains/cloudPrompt.ts buildCloudPrompt' }, () => {
  const base = { persona: 'PERSONA', turn: 'NOW-TURN', history, memory };
  const pcc = buildCloudPrompt({ lane: 'apple-cloud', ...base });
  assert.match(pcc.text, /MEMORY-FULL/); assert.match(pcc.text, /SEEN: I see Logic Pro/); assert.match(pcc.text, /OCR-TEXT/);
  assert.equal(pcc.memoryIncluded, true); assert.equal(pcc.sensoryIncluded, true); assert.equal(pcc.excludedSensoryTurns, 0);
  assert.ok(pcc.text.indexOf('PERSONA') < pcc.text.indexOf('MEMORY-FULL') && pcc.text.indexOf('MEMORY-FULL') < pcc.text.indexOf('Hi TAI') && pcc.text.indexOf('Hi TAI') < pcc.text.indexOf('NOW-TURN'), 'persona, memory, conversation, turn');
  const off = buildCloudPrompt({ lane: 'macgpt', ...base, share: false });
  assert.doesNotMatch(off.text, /MEMORY/); assert.doesNotMatch(off.text, /SEEN:|Look at my screen|OCR-TEXT/);
  assert.equal(off.memoryIncluded, false); assert.equal(off.sensoryIncluded, false); assert.equal(off.excludedSensoryTurns, 3);
  assert.match(off.text, /Hi TAI/); assert.match(off.text, /NOW-TURN/); assert.match(off.text, /PERSONA/);
  const on = buildCloudPrompt({ lane: 'macgpt', ...base, share: true });
  assert.match(on.text, /MEMORY-FULL/); assert.match(on.text, /SEEN:/); assert.equal(on.sensoryIncluded, true);
  for (const p of [pcc, off, on]) {
    assert.doesNotMatch(p.text, /data:image|base64,|look-[a-f0-9]{8,}\.jpg|\/x\/look/, 'no image bytes or capture paths');
    assert.doesNotMatch(p.text, /Let me think on that one/, 'bridge lines are not sent back');
  }
});

proves({ claim: ['v686.cloud_data_policy'], id: 'v686.b.budget_trimming', evidence: 'production-behavior', sourceRef: 'buildCloudPrompt budget: oldest turns, then compact memory, then no memory' }, () => {
  const long: TaiTurnV1[] = Array.from({ length: 40 }, (_, i) => i % 2 ? a(`a${i}`, `reply ${i} ${'y'.repeat(900)}`) : u(`u${i}`, `question ${i} ${'x'.repeat(900)}`));
  const p = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', history: long, memory });
  assert.ok(p.promptChars <= CLOUD_PROMPT_BUDGET_CHARS); assert.ok(p.droppedTurns > 0); assert.equal(p.memoryForm, 'full');
  assert.doesNotMatch(p.text, /question 0 /, 'the oldest turn went first'); assert.match(p.text, /reply 39 /, 'the newest stayed');
  // Budgets measured from the prompt itself: room for the compact memory but not the full one, then for no memory.
  const compactOnly = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', memory: { ...memory, full: memory.compact } }).promptChars;
  const noMemory = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', memory: null }).promptChars;
  const tight = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', history: long, memory, budgetChars: compactOnly });
  assert.equal(tight.memoryForm, 'compact'); assert.equal(tight.droppedTurns, long.length, 'every turn dropped before memory was compacted');
  const tighter = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', memory, budgetChars: noMemory });
  assert.equal(tighter.memoryForm, 'none'); assert.equal(tighter.memoryIncluded, false);
  assert.throws(() => buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T'.repeat(400), budgetChars: 300 }), /too long|characters/);
});

await provesAsync({ claim: ['v686.cloud_data_policy'], id: 'v686.b.policy_reaches_the_shortcut', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runCloudLane → buildCloudPrompt → runShortcut input text; receipt inclusion flags' }, async () => {
  reset();
  const ctx = { history, memory };
  let r = await turn(withCloudLanes(qwen, deps()), 'Ask ChatGPT about my master bus', ctx);
  assert.doesNotMatch(runs[0].input ?? '', /MEMORY|SEEN:/); assert.equal(r.merged.cloud?.memoryIncluded, false); assert.equal(r.merged.cloud?.sensoryIncluded, false);
  assert.equal(r.merged.cloud?.destination, 'openai-via-apple'); assert.match(routeChip(r.merged), /OpenAI via Apple’s ChatGPT integration.*memory and what TIA saw not shared/);
  reset(); prefs.macgptShare = true;
  r = await turn(withCloudLanes(qwen, deps()), 'Ask ChatGPT about my master bus', ctx);
  assert.match(runs[0].input ?? '', /MEMORY-FULL/); assert.match(runs[0].input ?? '', /SEEN:/); assert.equal(r.merged.cloud?.sensoryIncluded, true);
  reset();
  r = await turn(withCloudLanes(qwen, deps()), 'Think harder about my master bus', ctx);
  assert.match(runs[0].input ?? '', /MEMORY-FULL/); assert.match(runs[0].input ?? '', /SEEN:/); assert.equal(r.merged.cloud?.memoryIncluded, true);
  reset();
  r = await turn(withCloudLanes(qwen, deps()), `Think harder: ${'z'.repeat(30000)}`);
  assert.equal(r.merged.cloud?.outcome, 'too-long'); assert.equal(r.merged.cloud?.leftThisMac, false); assert.deepEqual(runs, [], 'nothing sent'); assert.equal(localAnswers.length, 1);
});

await provesAsync({ claim: ['v686.macgpt_selected'], id: 'v686.b.macgpt_selected_brain', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createMacGptBrain(fallback) wrapped by withCloudLanes' }, async () => {
  reset();
  let prepared = 0;
  const fallback: TaiResponder = { ...qwen, async prepare() { prepared++; } };
  const mac = withCloudLanes(createMacGptBrain({ fallback, deps: deps() }), deps());
  assert.equal(mac.source, 'macgpt');
  for (const t of ['What is a limiter?', 'And a clipper?']) await turn(mac, t);
  assert.deepEqual(runs.map(x => x.name), ['TAI ChatGPT', 'TAI ChatGPT'], 'every turn while selected'); assert.equal(prepared, 0, 'the local brain is not loaded while MacGPT answers');
  reset();
  await turn(mac, 'ask ChatGPT what a limiter is'); assert.deepEqual(runs.map(x => x.name), ['TAI ChatGPT'], 'an explicit MacGPT request runs once, not twice');
  reset();
  await turn(mac, 'Think harder about limiters'); assert.deepEqual(runs.map(x => x.name), ['TAI Cloud'], 'Apple Cloud on explicit request');
  reset();
  const look = await turn(mac, 'Look at my screen'); assert.deepEqual(runs, []); assert.match(String(look.routes[0].reason), /cannot see images/); assert.equal(localAnswers.length, 1);
  reset(); runMode = 'fail';
  const f = await turn(mac, 'What is a limiter?');
  assert.match(f.out, /^MacGPT is unavailable right now/); assert.equal(f.merged.cloud?.reason, 'MacGPT is unavailable (may be the daily limit)'); assert.equal(prepared, 1, 'the default local brain answered'); assert.equal(localAnswers.length, 1);
  reset(); listed = [];
  const brain = createMacGptBrain({ fallback, deps: deps() });
  const av = await brain.availability!();
  assert.equal(av.available, false); assert.equal(av.state, 'not-set-up'); assert.match(String(av.reason), /TAI ChatGPT/);
  await assert.rejects(brain.prepare!(new AbortController().signal), /TAI ChatGPT/);
  assert.equal((await laneReadiness('apple-cloud', deps())).readiness, 'not-set-up');
});

await provesAsync({ claim: ['v686.cloud_speech'], id: 'v686.b.non_streamed_answer_first_sentence_first', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiSessionController → createAppleSpeechAdapter(macgpt) → MacGPT lane onText(whole answer) → SpeechSegments → native speak commands' }, async () => {
  reset();
  let push: (e: HelperEvent) => void = () => {};
  const speaks: string[] = [];
  const bridge: SpeechBridge = {
    get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
    post: async (_path, body) => {
      const b = (body ?? {}) as Record<string, unknown>;
      if (b.cmd === 'hello') queueMicrotask(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }));
      if (b.cmd === 'start') queueMicrotask(() => push({ type: 'micStarted' }));
      if (b.cmd === 'speak') { speaks.push(String(b.text)); queueMicrotask(() => { push({ type: 'ttsStarted', utteranceId: b.utteranceId }); push({ type: 'ttsEnded', utteranceId: b.utteranceId, completed: true, heardText: b.text, heardMs: 100 }); }); }
      return { ok: true, status: 200, body: {} };
    },
    events: async (fn, signal) => { push = fn; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
  };
  const c = new TaiSessionController({ adapters: { macgpt: () => createAppleSpeechAdapter({ bridge, mode: 'macgpt', allowFixtureSpeech: true, responder: withCloudLanes(createMacGptBrain({ fallback: qwen, deps: deps() }), deps()) }) } });
  try {
    await c.start('macgpt'); await new Promise(r => setTimeout(r, 10));
    push({ type: 'final', turnId: 'u1', text: 'Explain dither in three sentences.' });
    for (let i = 0; i < 400 && speaks.length < 3; i++) await new Promise(r => setTimeout(r, 5));
    assert.deepEqual(speaks.map(s => s.trim()), ['First sentence from the cloud.', 'Second sentence follows.', 'Third one ends it.'], 'one native utterance per sentence, first one first');
    const t = c.getSnapshot().turns.find((x): x is TaiAssistantTurnV1 => x.role === 'assistant')!;
    assert.equal(t.source, 'macgpt'); assert.equal(t.route?.answeredBy, 'cloud'); assert.equal(t.route?.cloud?.lane, 'macgpt'); assert.equal(t.speechSource, 'apple-native');
    assert.equal(t.generatedText, answer);
  } finally { await c.stop(); }
});

await provesAsync({ claim: ['v686.cloud_fallback'], id: 'v686.b.abort_mid_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runCloudLane signal → runShortcut cancel → CloudLaneError(cancelled), no fallback' }, async () => {
  reset(); runMode = 'hang';
  const ac = new AbortController();
  const routes: TaiTurnRoute[] = [];
  setTimeout(() => ac.abort(), 20);
  await assert.rejects(withCloudLanes(qwen, deps()).respond('think harder about masking', { turnIndex: 1, signal: ac.signal, onRoute: r => routes.push(r) }), (e: unknown) => e instanceof CloudLaneError && e.outcome === 'cancelled');
  assert.equal(routes.at(-1)?.cloud?.state, 'cancelled'); assert.match(routes.at(-1)?.cloud?.note ?? '', /daily limit/);
  assert.deepEqual(localAnswers, [], 'an owner Stop is not a failure to fall back from');
  await assert.rejects(runCloudLane('apple-cloud', 'x', { turnIndex: 1, signal: AbortSignal.abort() }, { trigger: 'explicit', deps: deps() }));
});

finishEvidenceSuite('v6.8.6 Gate B cloud lanes — scripted Shortcuts transport; owner-Mac PCC/MacGPT reachability is Gate S');

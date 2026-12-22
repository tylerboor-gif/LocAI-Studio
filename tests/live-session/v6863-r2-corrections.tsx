// v6.8.6.3 Gate S round 2 — the corrective reissue's regressions (CORR-01…07), each through production code:
//   CORR-01 held Qwen speech → a terminal text-only reply, through the REAL speech adapter, controller and reducer;
//   CORR-02 one Check Readiness (no microphone, no session, no consent, no cloud; no redundant start; one shared warm);
//   CORR-03 the MOUNTED composer → the host's typed-turn path → the controller → a responder, with no microphone;
//   CORR-04 small talk and simple turns: deterministic routing, and no tools offered to Apple for them;
//   CORR-05 calendar phrasings LocAI does not read itself go to Apple's calendar tool by LocAI's rule;
//   CORR-06 smoke verdicts need receipts; cloud settings isolated in memory; the cloud transport intercepted;
//   CORR-07 Ambient listening is a CapabilitySwitch card directly beneath Apple Cloud.
// Scripted LocAI Voice bridge and stub brains; $0, no model, no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { useRef } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiSessionEvent, TaiAssistantTurnV1, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { setVoiceReadinessTransportForTests, resetVoiceReadinessForTests, voiceDiagnostics, ensureVoiceWarm } from '../../src/utils/tai/voiceReadiness';
import { resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { LabComposer } from '../../src/components/LabComposer';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import { checkTaiReadiness, type ReadinessDeps } from '../../src/utils/tai/taiReadiness';
import { TaiReadinessCheck } from '../../src/components/TaiReadinessCheck';
import { deterministicIntent, smallTalk, createTypedRouter } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain, type AppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { calendarToolRequest, calendarReadRequest } from '../../src/utils/tai/senses/calendarRange';
import { dispatchLog, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { withCloudLanes, setCloudTransportIntercept, resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { loadCloudPrefs, saveCloudPrefs, setCloudPrefsIsolation } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS } from '../../src/utils/tai/senses/shortcuts';
import { modelToolProof, type SmokeTurn } from '../support/v6863-claim-proofs';
import { AmbientListeningSetting } from '../../src/components/TaiAlwaysOnPanel';
import { TaiModelSettings, TaiBrainSettings } from '../../src/components/TaiModelSettings';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 5000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await delay(10); } };
const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 20) => act(async () => { await delay(ms); });

/* ── a scripted LocAI Voice: hold (Qwen voice not ready), speak, or speak until interrupted ── */
type VoiceMode = 'hold' | 'speak' | 'until-interrupt';
let voiceMode: VoiceMode = 'speak', on: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let playing: string | null = null;
const bridge: SpeechBridge = {
  async get() { return { ok: true, status: 200, body: { state: 'running', built: true } }; },
  async post(path, body) {
    const c = (body ?? {}) as Record<string, unknown>; if (path === '/tai/speech/command') commands.push(c);
    if (c.cmd === 'hello') setTimeout(() => on({ type: 'ready', transcriberAvailable: true, fixture: true }), 0);
    if (c.cmd === 'speakGenerated') {
      const id = String(c.utteranceId);
      setTimeout(() => {
        if (voiceMode === 'hold') {   // the launcher's holdSilent: ttsWarming → ttsHeld → ttsEnded{held, completed}
          on({ type: 'ttsWarming', utteranceId: id, waitMs: 1000 }); on({ type: 'ttsHeld', utteranceId: id, reason: 'slow-first-audio', detail: 'first audio not ready within 1000 ms' });
          on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: '', heardMs: 0, held: true });
        } else {
          on({ type: 'ttsStarted', utteranceId: id, voiceId: 'qwen3-tts' }); playing = id;
          if (voiceMode === 'speak') setTimeout(() => { playing = null; on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(c.text), heardMs: 20 }); }, 15);
        }
      }, 5);
    }
    if (c.cmd === 'interrupt' && playing) { const id = playing; playing = null; setTimeout(() => on({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: 'First', heardMs: 5 }), 5); }
    return { ok: true, status: 202, body: {} };
  },
  async events(cb) { on = cb; await new Promise(() => {}); },
};
const replyText = 'Here is the first sentence. And a second one.';
const echo: TaiResponder = { source: 'local-echo', label: 'echo', streaming: false, async respond() { return replyText; } } as never;
setVoiceReadinessTransportForTests((async () => new Response(JSON.stringify({ state: 'ready' }), { headers: { 'Content-Type': 'application/json' } })) as typeof fetch);
const lastAssistant = (c: TaiSessionController) => [...c.getSnapshot().turns].reverse().find(t => t.role === 'assistant') as TaiAssistantTurnV1;

try {
  await provesAsync({ claim: 'v6863.r2_held_voice_terminal', id: 'v6863.r2.held_reply_terminates_text_only_through_the_controller', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter finishReply → response.text-only → reduceTaiSession → TaiSessionController; reply reference cleared; voiceDiagnostics' }, async () => {
    resetTtsPrefsForTests(); resetVoiceReadinessForTests();
    const seen: TaiSessionEvent[] = [];
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: echo, speechTimeoutMs: 5000 }) }, observe: e => seen.push(e) });
    await c.start('qwen-local', { voiceId: 'pocket:jean', capture: false });
    assert.equal(c.getSnapshot().state, 'listening'); assert.equal(c.getSnapshot().captureActive ?? false, false, 'typed-only start: no microphone');
    assert.equal(commands.filter(x => x.cmd === 'start').length, 0, 'LocAI Voice was never asked to capture');
    // 1. Every sentence held (the voice was not ready): the reply ends, as text only, with nothing reported heard.
    voiceMode = 'hold';
    const held = await c.submitTyped('hello');
    assert.equal(held.outcome, 'accepted'); if (held.outcome === 'accepted') await held.done;
    await until(() => !c.getSnapshot().activeResponseId, 'held reply released');
    const a = lastAssistant(c), s = c.getSnapshot();
    assert.equal(a.delivery, 'text-only'); assert.equal(a.generatedText, replyText); assert.equal(a.heardText, replyText, 'what was shown is the text'); assert.equal(a.heardMs, 0, 'no invented audio');
    assert.equal(a.heardBasis, 'text-shown'); assert.equal(a.textOnlyReason, 'slow-first-audio'); assert.equal(s.state, 'listening'); assert.equal(s.activeResponseId, null);
    assert.equal(seen.filter(e => 'responseId' in e && e.responseId === a.responseId && ['playback.ended', 'response.text-only', 'response.cancelled'].includes(e.type)).map(e => e.type).join(','), 'response.text-only', 'exactly one terminal event, and it is text-only');
    assert.equal(a.speechPlayback?.held, 'slow-first-audio'); assert.equal(a.speechPlayback?.sentences, 0);
    const diag = voiceDiagnostics();
    assert.ok(diag.some(d => d.kind === 'held' && d.reason === 'slow-first-audio' && /1000 ms/.test(d.detail ?? '')), 'the hold and the launcher’s detail are recorded');
    assert.ok(diag.some(d => d.kind === 'reply-ended' && d.reason === 'text-only:slow-first-audio'));
    // 2. The next turn is answered aloud, and nothing "interrupts" the finished reply (round 1's stale-reply risk).
    voiceMode = 'speak'; const interruptsBefore = commands.filter(x => x.cmd === 'interrupt').length;
    const next = await c.submitTyped('again'); if (next.outcome === 'accepted') await next.done;
    await until(() => lastAssistant(c).delivery === 'heard', 'second reply heard');
    assert.equal(commands.filter(x => x.cmd === 'interrupt').length, interruptsBefore, 'no interrupt for a finished reply');
    assert.equal(c.getSnapshot().turns.filter(t => t.role === 'assistant' && t.delivery === 'cancelled').length, 0, 'the text-only reply was not turned into "cancelled"');
    // 3. A reply that is really playing is interrupted once, and the conversation goes on.
    voiceMode = 'until-interrupt';
    const third = await c.submitTyped('a long one'); assert.equal(third.outcome, 'accepted');
    await until(() => c.getSnapshot().state === 'speaking', 'speaking');
    const before = commands.filter(x => x.cmd === 'interrupt').length;
    await c.interrupt('stop-control'); if (third.outcome === 'accepted') await third.done;
    await until(() => !c.getSnapshot().activeResponseId, 'released after interrupt');
    assert.equal(lastAssistant(c).delivery, 'interrupted');
    assert.equal(commands.filter(x => x.cmd === 'interrupt').length - before, 1, 'one interrupt, no duplicate error-interrupt');
    voiceMode = 'speak';
    const fourth = await c.submitTyped('still there?'); if (fourth.outcome === 'accepted') await fourth.done;
    await until(() => lastAssistant(c).delivery === 'heard', 'conversation recovered');
    await c.stop();
  });

  await provesAsync({ claim: 'v6863.r2_typed_composer', id: 'v6863.r2.mounted_composer_sends_without_a_microphone', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'LabComposer + useLabComposer → typedTurn.submitTypedTurn (TaiAppHost) → TaiSessionController.start(capture:false)/submitTyped → adapter → responder' }, async () => {
    commands.length = 0; voiceMode = 'speak';
    const answered: string[] = [];
    const brain: TaiResponder = { source: 'local-echo', label: 'echo', streaming: false, async respond(t: string) { answered.push(t); await delay(30); return `You said ${t}.`; } } as never;
    const make = () => new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: brain, speechTimeoutMs: 5000 }),
      'qwen-text': () => createLocalTextAdapter({ source: 'qwen-local', label: 'q', streaming: false, async respond(t: string) { answered.push(t); return `Text answer to ${t}.`; } } as never) } });
    const navigations: string[] = [];
    function Harness({ c, preferred }: { c: TaiSessionController; preferred: 'qwen-local' | 'qwen-text' | 'xai-realtime' }) {
      const starting = useRef(false);
      const m = useLabComposer({ active: true, onNavigate: async plan => { navigations.push(plan.destination); return 'committed'; },
        onSay: t => submitTypedTurn(c, t, { preferredMode: preferred, starting, start: async mode => { await c.start(mode, { voiceId: 'pocket:jean', capture: false }); } }) });
      return <LabComposer m={m} quick conversationHint="Enter sends" />;
    }
    const c = make();
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<Harness c={c} preferred="qwen-local" />); }); await settle();
    const area = () => r.root.findAll(n => n.type === 'textarea')[0];
    const type = async (v: string) => { await act(async () => { area().props.onChange({ target: { value: v } }); }); };
    const key = async (k: string, shiftKey = false) => { await act(async () => { area().props.onKeyDown({ key: k, shiftKey, nativeEvent: {}, preventDefault() {} }); }); await settle(60); };
    // Enter, on a fresh LocAI (no session): the local option starts for typing only, the turn is accepted and answered.
    assert.equal(c.getSnapshot().mode, 'text');
    await type('What is 12 plus 30?'); await key('Enter');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'heard'), 'typed turn answered aloud');
    assert.equal(c.getSnapshot().mode, 'qwen-local'); assert.equal(c.getSnapshot().captureActive ?? false, false);
    assert.equal(commands.filter(x => x.cmd === 'start').length, 0, 'the microphone was never started');
    assert.deepEqual(answered, ['What is 12 plus 30?']); assert.equal(area().props.value, '', 'accepted: the draft is cleared');
    // Shift+Enter adds a line and sends nothing; Send (the button) sends.
    await type('Second question'); await key('Enter', true);
    assert.equal(answered.length, 1, 'Shift+Enter never sends');
    const send = r.root.findAll(n => n.type === 'button' && n.props['data-composer-send'] !== undefined)[0];
    await act(async () => { send.props.onClick(); }); await settle(80);
    await until(() => answered.length === 2, 'Send answered');
    // A double Enter submits once.
    await until(() => !c.getSnapshot().activeResponseId, 'idle');
    await type('Only once please');
    await act(async () => { const ev = { key: 'Enter', shiftKey: false, nativeEvent: {}, preventDefault() {} }; area().props.onKeyDown(ev); area().props.onKeyDown(ev); }); await settle(120);
    await until(() => answered.length === 3, 'third answered');
    await delay(100); assert.equal(answered.filter(t => t === 'Only once please').length, 1, 'no double submission');
    // A slash command navigates and sends nothing.
    await type('/hub'); await key('Enter');
    assert.ok(navigations.length >= 1, 'the destination opened'); assert.equal(answered.length, 3, 'a command is never a turn');
    // v6.8.7.1.3 (Ty): the session started by typing switches to voice in place: LocAI Voice is asked to capture once;
    // the session, its mode and its turns are unchanged. A second request is refused (the microphone is already on).
    const sid = c.getSnapshot().sessionId, turnsBefore = c.getSnapshot().turns.length;
    assert.deepEqual(await c.startCapture(), { started: true });
    assert.equal(commands.filter(x => x.cmd === 'start').length, 1, 'LocAI Voice now captures');
    assert.equal(c.getSnapshot().sessionId, sid, 'the same session'); assert.equal(c.getSnapshot().mode, 'qwen-local'); assert.equal(c.getSnapshot().turns.length, turnsBefore);
    assert.equal((await c.startCapture()).started, false);
    assert.equal(commands.filter(x => x.cmd === 'start').length, 1, 'never a second capture');
    await act(async () => r.unmount()); await c.stop();
    assert.equal((await c.startCapture()).started, false, 'nothing to switch once the session ended');
    // Blocked: a paid option cannot be started by typing. The draft survives and the reason is shown.
    const p = make();
    await act(async () => { r = TestRenderer.create(<Harness c={p} preferred="xai-realtime" />); }); await settle();
    await type('Do not lose me'); await key('Enter');
    assert.equal(area().props.value, 'Do not lose me', 'the draft survives a refused send');
    assert.match(text(r.root), /Not sent: .*needs its own Start/);
    assert.equal(p.getSnapshot().turns.length, 0);
    await act(async () => r.unmount());
    // Text-only Qwen also works from typing, with no voice at all.
    const q = make();
    await act(async () => { r = TestRenderer.create(<Harness c={q} preferred="qwen-text" />); }); await settle();
    await type('Plain text please'); await key('Enter');
    await until(() => q.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'text-only'), 'text answer');
    await act(async () => r.unmount()); await q.stop();
  });

  await provesAsync({ claim: 'v6863.r2_readiness', id: 'v6863.r2.check_readiness_prepares_without_listening', evidence: ['production-callsite', 'production-behavior', 'production-mount'], sourceRef: 'taiReadiness.checkTaiReadiness (injected launcher deps) + voiceReadiness.ensureVoiceWarm (one shared warm) + TaiReadinessCheck' }, async () => {
    const calls: string[] = [];
    let senses = 'stopped', qwen = 'stopped', polls = 0;
    const deps = (over: Partial<ReadinessDeps> = {}): Partial<ReadinessDeps> => ({
      deepIsPcc: () => false,   // v6.8.8.2 Gate B: Qwen in the deep seat (with the private cloud there, Qwen is on demand: v6865-keep-ready.ts)
      nativeStatus: async () => { calls.push('status'); return { mode: 'native', apps: { senses: { state: senses }, voice: { state: 'ready' } } } as never; },
      nativeEnsure: async app => { calls.push(`ensure:${app}`); if (app === 'senses') senses = 'ready'; return { state: 'ready', lastError: null } as never; },
      nativeConsent: async () => { calls.push('consent'); return { capabilities: [{ id: 'calendar-read', armed: false, standing: false } as never] }; },
      qwenStatus: async () => { calls.push('qwen-status'); if (qwen === 'loading' && ++polls > 2) qwen = 'ready'; return { state: qwen === 'loading' ? 'starting' : qwen, configured: { pythonExists: true, modelExists: true } }; },
      qwenLaunch: async () => { calls.push('qwen-launch'); qwen = 'loading'; },
      appleAvailability: async () => { calls.push('apple'); return { available: true }; },
      warmVoice: async v => { calls.push(`warm:${v}`); return { voiceId: v, state: 'warming', at: Date.now() }; },
      checkVoice: async v => { calls.push(`check:${v}`); return { voiceId: v, state: 'warming', at: Date.now() }; },
      sleep: () => delay(1), ...over });
    const r1 = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:jean', deps: deps() });
    const by = Object.fromEntries(r1.items.map(i => [i.id, i]));
    assert.equal(by.senses.state, 'ready'); assert.equal(by.senses.started, true); assert.equal(by['voice-app'].reason, 'Already running.');
    assert.equal(by.qwen.state, 'ready'); assert.equal(by.apple.state, 'ready'); assert.equal(by['tai-voice'].state, 'warming');
    assert.equal(by.calendar.state, 'degraded', 'consent off is reported'); assert.match(String(by.calendar.action), /never turns it on/);
    assert.equal(by.microphone.state, 'not-needed'); assert.match(String(by.microphone.reason), /Not opened/);
    assert.deepEqual(r1.guarantees, { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' });
    assert.ok(calls.includes('ensure:senses') && !calls.includes('ensure:voice'), 'only what was not running is started');
    // A second check finds everything healthy: nothing is started again.
    calls.length = 0;
    const r2 = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:jean', deps: deps() });
    assert.ok(!calls.some(x => x.startsWith('ensure:') || x === 'qwen-launch'), `no redundant initialization: ${calls.join(',')}`);
    assert.equal(r2.items.find(i => i.id === 'qwen')!.reason, 'Already loaded.');
    // Bounded: a launcher that never answers is reported (unknown), never as ready.
    const r3 = await checkTaiReadiness({ mode: 'apple-intelligence', voiceId: null, deadlines: { nativeMs: 30, consentMs: 30, appleMs: 30 }, deps: deps({ nativeStatus: () => new Promise(() => {}), nativeEnsure: () => new Promise(() => {}), nativeConsent: () => new Promise(() => {}) }) });
    assert.equal(r3.items.find(i => i.id === 'senses')!.state, 'unknown'); assert.equal(r3.overall, 'not-ready', 'Apple Intelligence alone cannot answer without LocAI Senses');
    // Missing Qwen is honest.
    const r4 = await checkTaiReadiness({ mode: 'qwen-text', voiceId: null, deps: deps({ qwenStatus: async () => ({ state: 'stopped', configured: { pythonExists: false, modelExists: false } }) }) });
    assert.equal(r4.items.find(i => i.id === 'qwen')!.state, 'unavailable'); assert.equal(r4.items.find(i => i.id === 'voice-app')!.state, 'not-needed');
    // One shared warm path: concurrent callers (Check Readiness, the voice menu, a turn) make one launcher request.
    resetVoiceReadinessForTests();
    const posts: string[] = [];
    setVoiceReadinessTransportForTests((async (u: RequestInfo | URL, init?: RequestInit) => { posts.push(`${init?.method ?? 'GET'} ${String(u).split('?')[0]}`); await delay(20); return new Response(JSON.stringify({ state: 'cold' }), { headers: { 'Content-Type': 'application/json' } }); }) as typeof fetch);
    await Promise.all([ensureVoiceWarm('pocket:jean'), ensureVoiceWarm('pocket:jean'), ensureVoiceWarm('pocket:jean')]);
    assert.equal(posts.filter(p => p.startsWith('POST')).length, 1, `one warm request (${posts.join(' | ')})`);
    setVoiceReadinessTransportForTests((async () => new Response(JSON.stringify({ state: 'ready' }), { headers: { 'Content-Type': 'application/json' } })) as typeof fetch);
    // Mounted: one click shows the per-part report; nothing runs on render.
    let ran = 0;
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiReadinessCheck mode="qwen-apple" modeLabel="Qwen + Apple Intelligence" voiceId="pocket:jean" check={async o => { ran++; return checkTaiReadiness({ ...o, deps: deps() }); }} />); });
    assert.equal(ran, 0, 'nothing on render');
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-tai-readiness-check'] !== undefined)[0].props.onClick(); }); await settle(50);
    assert.equal(ran, 1); assert.match(text(r.root), /She is not listening/);
    assert.equal(r.root.findAll(n => n.props['data-tai-readiness-item'] !== undefined && typeof n.type === 'string').length, 8, 'v6.8.8.6 B2: eight parts, the Notifications item is the new one (old: 7)');
    await act(async () => r.unmount());
  });

  await provesAsync({ claim: 'v6863.r2_routing_tool_scope', id: 'v6863.r2.simple_turns_route_deterministically_without_tools', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'router.smallTalk/deterministicIntent → hybridBrain SIMPLE_INTENTS toolScope none → appleBrain onTool out-of-scope (no dispatch); calendarToolRequest' }, async () => {
    for (const t of ['Hi TAI, how is your day going?', 'hello there', 'how are you today?', 'Good morning TAI', 'thanks so much', 'How have you been?']) assert.equal(deterministicIntent(t), 'small-talk', t);
    for (const t of ['Hi TAI, can you check my calendar?', 'hello, take me to projects', 'how are you going to fix this mix?', 'thanks, now open my notes', 'how is the weather today']) { assert.equal(smallTalk(t), false, t); assert.notEqual(deterministicIntent(t), 'small-talk', t); }
    assert.equal(deterministicIntent('what is 17 times 23?'), 'math');
    // The hybrid: small talk and math go to Apple by LocAI's rule with NO tools; the router model is not asked.
    const appleCalls: Array<{ text: string; toolScope?: string }> = [], qwenCalls: string[] = []; let decides = 0;
    const apple = { manifest: BRAIN_MANIFESTS['apple-intelligence'], source: 'apple-intelligence', label: 'apple', streaming: true, lastMetrics: null, readiness: null,
      async prepare() {}, async prewarm() {}, async summarize() { return { summary: '', ms: 0 }; }, offeredToolNames: () => ['calendar_read', 'projects_files_list'], toolNames: () => ['calendar_read'],
      async respond(t: string, ctx: TaiResponderContext) { appleCalls.push({ text: t, toolScope: ctx.toolScope }); if (/appointments/.test(t)) ctx.onRoute?.({ answeredBy: 'apple', tools: [{ name: 'calendar_read', capability: 'sense.calendar.read', ms: 3, outcome: 'ok', resultChars: 10 }] }); ctx.onText?.('ok'); return 'ok'; } } as unknown as AppleBrain;
    const qwen: TaiResponder = { source: 'qwen-local', label: 'q', streaming: true, async respond(t: string) { qwenCalls.push(t); return 'q'; } } as never;
    const hybrid = createHybridBrain({ qwen, apple, route: createTypedRouter({ decide: async () => { decides++; return { values: { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false }, ms: 1 }; }, rules: async () => ({ rules: [] }) as never, record: () => undefined }) });
    await hybrid.prepare!(new AbortController().signal);
    const turn = async (t: string) => { let route: TaiTurnRoute = { answeredBy: 'none' }; await hybrid.respond(t, { turnIndex: 1, onRoute: x => { route = { ...route, ...x }; }, onText: () => undefined }); return route; };
    let route = await turn('Hi TAI, how is your day going?');
    assert.equal(route.answeredBy, 'apple'); assert.equal(route.tier, 'rules'); assert.equal(route.intent, 'small-talk'); assert.equal(appleCalls.at(-1)!.toolScope, 'none');
    route = await turn('what is 17 times 23?');
    assert.equal(route.intent, 'math'); assert.equal(appleCalls.at(-1)!.toolScope, 'none', 'math is offered no tools');
    assert.equal(decides, 0, 'the router model was not asked for either');
    route = await turn('Ask Qwen: in three sentences, what makes a mix sound muddy?');
    assert.equal(route.answeredBy, 'qwen'); assert.equal(qwenCalls.length, 1, 'a pinned Qwen turn goes to Qwen');
    // CORR-05: an unambiguous calendar phrasing LocAI does not read itself goes to Apple's calendar tool by rule.
    assert.equal(calendarReadRequest('What appointments are coming up tomorrow?'), false); assert.equal(calendarToolRequest('What appointments are coming up tomorrow?'), true);
    assert.equal(calendarToolRequest('Anything on my plate for tomorrow?'), true); assert.equal(calendarToolRequest('What plans do you have for the chorus?'), false); assert.equal(calendarToolRequest('Move my meeting tomorrow to 3pm'), false);
    route = await turn('What appointments are coming up tomorrow?');
    assert.equal(route.intent, 'calendar'); assert.equal(route.tier, 'rules'); assert.equal(route.read, 'model-tool'); assert.equal(appleCalls.at(-1)!.toolScope, undefined, 'a calendar turn keeps its tools');
    assert.equal(decides, 0);
    // The real Apple brain: with toolScope none, a tool call is refused before the dispatcher; the receipt says so.
    resetDispatcherForTests();
    const invoked: Array<{ op: string; args: Record<string, unknown> }> = [];
    const invoke = (async (_app: string, _m: string, op: string, args: Record<string, unknown>, o: { onChunk?: (c: unknown) => void }) => {
      invoked.push({ op, args });
      if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'x' }, receipt: { resultClass: 'ok', osBuild: 'x' } };
      if (op === 'respond') { o.onChunk?.({ type: 'toolCall', callId: 'c1', name: 'calendar_read', arguments: {} }); await delay(10); return { result: { text: '391', ttftMs: 1, totalMs: 2, chars: 3, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0 }, receipt: { resultClass: 'ok', osBuild: 'x' } }; }
      return { result: {}, receipt: { resultClass: 'ok', osBuild: 'x' } };
    }) as never;
    const real = createAppleBrain({ invoke, tools: true });
    let rr: TaiTurnRoute = { answeredBy: 'none' };
    await real.respond('what is 17 times 23?', { turnIndex: 1, toolScope: 'none', onRoute: x => { rr = { ...rr, ...x }; } });
    assert.equal(rr.toolScope, 'none'); assert.deepEqual(rr.tools?.map(t => t.outcome), ['out-of-scope']);
    assert.equal(dispatchLog().length, 0, 'nothing reached the dispatcher');
    assert.match(String(invoked.find(x => x.op === 'toolResult')?.args.error), /No tools are needed/);
    assert.match(String(invoked.find(x => x.op === 'respond')?.args.prompt), /No tools are needed for this/);
  });

  await provesAsync({ claim: 'v6863.r2_smoke_verdicts', id: 'v6863.r2.verdicts_need_receipts_and_cloud_is_isolated', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'test support modelToolProof; cloudPrefs.setCloudPrefsIsolation; cloudLane.setCloudTransportIntercept (withCloudLanes → runCloudLane)' }, async () => {
    const t = (over: Partial<SmokeTurn>): SmokeTurn => ({ id: 'u', reply: null, ms: 1, firstAudioMs: 1, dispatches: [], outcome: 'completed', heldSpokenEvents: 0, ...over });
    const toolOk = [{ name: 'calendar_read', capability: 'sense.calendar.read', ms: 1, outcome: 'ok', resultChars: 5 }];
    assert.equal(modelToolProof(t({ route: { answeredBy: 'apple', intent: 'calendar', read: 'model-tool', tools: toolOk }, dispatchesBy: ['sense.calendar.read:ran:apple-tool-call'] })).proven, true);
    assert.equal(modelToolProof(t({ route: { answeredBy: 'apple', intent: 'calendar', read: 'model-tool', tools: toolOk }, dispatchesBy: [] })).proven, false, 'a receipt without the governed dispatch is not proof');
    assert.equal(modelToolProof(t({ route: { answeredBy: 'qwen', intent: 'unknown' } })).cause, 'classification:unknown', 'round 1 B.5');
    assert.equal(modelToolProof(t({ route: { answeredBy: 'apple', intent: 'calendar', read: 'host-first' } })).cause, 'took-host-first');
    assert.equal(modelToolProof(t({ route: { answeredBy: 'qwen', intent: 'calendar', reason: 'Calendar: Apple has no calendar tool now, so Qwen answers' } })).cause, 'apple-tools-unavailable');
    assert.equal(modelToolProof(t({ route: { answeredBy: 'apple', intent: 'calendar', tools: [{ ...toolOk[0], outcome: 'refused' }] } })).cause, 'authorization-refused');
    assert.equal(modelToolProof(t({ outcome: 'cancelled' })).cause, 'turn-cancelled');
    // Isolation: the owner's stored settings are never written; a damaged record fails closed through the same parser.
    const KEY = 'locai:tai:cloud-lanes:v1';
    saveCloudPrefs({ appleCloud: true, autoEscalate: true });
    const stored = localStorage.getItem(KEY);
    setCloudPrefsIsolation({ raw: '{damaged' });
    assert.equal(loadCloudPrefs().appleCloud, false); assert.ok(loadCloudPrefs().unreadable);
    saveCloudPrefs({ macgptShare: true });
    assert.equal(localStorage.getItem(KEY), stored, 'a save while isolated never reaches the owner’s storage');
    setCloudPrefsIsolation(null);
    assert.equal(localStorage.getItem(KEY), stored); assert.equal(loadCloudPrefs().appleCloud, true); assert.equal(loadCloudPrefs().unreadable, undefined);
    setCloudPrefsIsolation({ prefs: { autoEscalate: false } }); assert.equal(loadCloudPrefs().autoEscalate, false); setCloudPrefsIsolation(null);
    // Interception: a lane that gets past every setting is stopped before its shortcut runs, and counted.
    resetDispatcherForTests(); resetCloudLaneReadinessForTests();
    const runs: string[] = [], attempts: string[] = [];
    const run = (async (name: string) => { runs.push(name); return { name, outcome: 'ok', text: 'cloud answer', exitCode: 0, ms: 1, outputBytes: 12, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null }; }) as never;
    const list = (async () => ({ names: [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt], folderMissing: false, ms: 1 })) as never;
    const local: TaiResponder = { source: 'qwen-local', label: 'q', streaming: true, async respond() { return 'local answer'; } } as never;
    const brain = withCloudLanes(local, { run, list, prefs: () => ({ appleCloud: true, autoEscalate: true, macgptShare: false, zeroEgress: false }), readinessTtlMs: 0, bridgeDelayMs: 10_000 } as never);
    setCloudTransportIntercept(a => attempts.push(`${a.lane}:${a.trigger}`));
    let out = '';
    try { out = await brain.respond('Think harder: why is the sky blue?', { turnIndex: 1, onRoute: () => undefined }); } finally { setCloudTransportIntercept(null); }
    assert.deepEqual(runs, [], 'no shortcut ran: nothing left this Mac'); assert.deepEqual(attempts, ['apple-cloud:explicit']); assert.match(out, /local answer$/, 'the turn still gets a local answer (with the usual one-line fallback note)');
  });

  await provesAsync({ claim: 'v6863.r2_ambient_card', id: 'v6863.r2.ambient_listening_card_beneath_apple_cloud', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel.AmbientListeningSetting (CapabilitySwitch) in TaiModelSettings after AppleCloudSettings' }, async () => {
    const armed: Array<{ wakePhrases: string[]; minutes: number }> = []; let disarmed = 0;
    const off = { armed: false, wakePhrases: ['Hey TAI', 'TAI'], until: null, endedBy: null };
    const card = (ambient: typeof off | { armed: true; wakePhrases: string[]; until: number; endedBy: null }, canArm = true) => <AmbientListeningSetting ambient={ambient as never} modeLabel="Qwen + Apple Intelligence" canArm={canArm} onArm={o => armed.push(o)} onDisarm={() => { disarmed++; }} />;
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(card(off)); });
    // v6.8.8.3 G2b: the rail's parts are separate. The brain parameters hold neither Deep brain nor Ambient listening; Deep brain and
    // nothing else is TaiBrainSettings (Qwen + Apple only; v6.8.8.11 s5, rule 19: the Local brain switch is removed); Ambient listening and its wake phrases are the rail's own.
    const has = (root: TestRenderer.ReactTestRenderer, attr: string) => root.root.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined).length > 0;
    let params!: TestRenderer.ReactTestRenderer, brains!: TestRenderer.ReactTestRenderer;
    await act(async () => { params = TestRenderer.create(<TaiModelSettings mode="qwen-apple" live={false} />); brains = TestRenderer.create(<TaiBrainSettings />); });
    const order: string[] = [];
    if (has(params, 'data-tai-deep-brain') || has(brains, 'data-tai-deep-brain')) order.push('deep-brain');
    assert.equal(has(params, 'data-tai-deep-brain') || has(params, 'data-tai-ambient-setting'), false, 'the parameters hold neither Deep brain nor Ambient listening');
    assert.ok(has(brains, 'data-tai-deep-brain') && !has(brains, 'data-tai-local-brain'), 'Deep brain is in the brain settings, with no Local brain switch');
    if (has(r, 'data-tai-ambient-setting')) order.push('ambient');
    await act(async () => { params.unmount(); brains.unmount(); });
    assert.ok(order.includes('deep-brain') && order.includes('ambient'), 'Deep brain and Ambient listening are both offered for the Qwen + Apple card');
    assert.equal(order.includes('apple-cloud'), false, 'no second Apple Cloud control on the Qwen + Apple card');
    /* v6.8.8 U1 (item 4): Apple Cloud's two switches are one three-way choice (Off; When I say "think harder"; When TAI
       decides) over the same stored settings. Ambient listening keeps its switch, beneath it. */
    const switches = r.root.findAll(n => n.type === 'button' && n.props.role === 'switch').map(n => String(n.props['aria-label']).split(':')[0]);
    // v6.8.8 Gate T item 10 (Ty, 11-22): the Hey Ty switch is retired ("Also wake on Hey Ty" was the last switch, under the card).
    assert.equal(switches.at(-1), 'Ambient listening', 'Ambient listening keeps the accepted CapabilitySwitch treatment, and is the last switch');
    assert.equal(switches.filter(l => /Hey Ty/.test(l)).length, 0, 'no “Hey Ty” switch under the card');
    assert.ok(!switches.includes('Apple Cloud') && !switches.includes('Let TAI use Apple’s private cloud when he needs to'), 'no Apple Cloud switches left');
    assert.equal(r.root.findAll(n => n.props['data-tai-cloud-use'] !== undefined).length, 0, 'v6.8.8.2 B9: the three-way Apple Cloud choice is retired');
    const amb = () => r.root.findAll(n => n.type === 'button' && n.props.role === 'switch' && String(n.props['aria-label']).startsWith('Ambient listening'))[0];
    // v6.8.8 Gate C: wake phrases and time are open, in a card under Ambient listening (no longer a fold).
    assert.ok(r.root.findAll(n => n.props['data-tai-ambient-setup'] !== undefined).length >= 1, 'wake phrases and time are under Ambient listening');
    await act(async () => { r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Wake phrases')[0].props.onChange({ target: { value: 'Hey TAI, Computer' } }); });
    await act(async () => { amb().props.onClick(); });
    assert.deepEqual(armed, [{ wakePhrases: ['Hey TAI', 'Computer'], minutes: armed[0]?.minutes }], 'switching on arms with the owner’s phrases'); assert.ok(armed[0].minutes > 0);
    await act(async () => { r.update(card({ armed: true, wakePhrases: ['Hey TAI'], until: Date.now() + 60000, endedBy: null })); });
    assert.equal(amb().props['aria-checked'], true); await act(async () => { amb().props.onClick(); }); assert.equal(disarmed, 1, 'switching off disarms');
    await act(async () => { r.update(card(off, false)); });
    assert.equal(amb().props.disabled, true, 'not armable while a live session runs or a non-local option is chosen');
    // Which modes offer it is the host's wakePhrases(mode) (AMBIENT_MODES); the setting itself is mode-free.
    await act(async () => r.unmount());
  });
} finally { setVoiceReadinessTransportForTests(null); resetTtsPrefsForTests(); setCloudPrefsIsolation(null); setCloudTransportIntercept(null); }

finishEvidenceSuite('v6.8.6.3 Gate S round 2 — corrective reissue regressions (CORR-01…07)');

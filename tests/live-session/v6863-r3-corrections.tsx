// v6.8.6.3 Gate S round 3 — the corrective reissue's regressions, each through production code:
//   VOICE-01 every synthesis job keeps a bounded receipt (held, cancelled and failed included); "ready" needs a recent real
//            synthesis in this voice within the limit, never weights in memory alone; a held sentence no longer mutes the
//            rest of its reply (the adapter keeps prefetching and the reply is heard in the same Qwen voice);
//   READY-01 one Check Readiness: the composer's button runs the shared coordinator (the option's own availability is one
//            part of it); the rail only shows that report; the smoke check presses that same button;
//   TOOLS-01 a model-selected personal-data tool runs only when the turn is about that data; simple turns recall no memory
//            and carry no date line; a calendar question routed to Apple's tool may use only that tool;
//   B4-01    the calendar smoke samples are classified separately (host-first, Apple's tool, Apple without it, fallback).
// Fixture launcher (fixture Qwen3-TTS, fixture LocAI Voice) and scripted bridges; $0, no model, no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import TestRenderer, { act } from 'react-test-renderer';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { setVoiceReadinessTransportForTests, resetVoiceReadinessForTests, ensureVoiceWarm, checkVoiceReadiness } from '../../src/utils/tai/voiceReadiness';
import { resetTtsPrefsForTests, saveTtsPrefs } from '../../src/utils/tai/ttsPrefs';
import { checkTaiReadiness, type ReadinessDeps } from '../../src/utils/tai/taiReadiness';
import { TaiReadinessReport } from '../../src/components/TaiReadinessCheck';
import { createAppleBrain, scopeLine } from '../../src/utils/tai/brains/appleBrain';
import { toolEligibility } from '../../src/utils/tai/capabilities/toolRelevance';
import { registerCapabilityExecutor, resetDispatcherForTests, dispatchLog, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import { simpleTurn } from '../../src/utils/tai/router/router';
import { calendarSampleClass, SMOKE_CHECKS as CHECKS, type SmokeTurn } from '../../src/utils/tai/v6863Smoke';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
type Receipt = Record<string, unknown> & { utteranceId?: string; purpose?: string; outcome?: string };
const receipts = async (L: { request: (p: string) => Promise<Response> }): Promise<Receipt[]> => (await (await L.request('status')).json()).receipts;

/* ── VOICE-01: receipts and readiness through the real launcher routes (fixture Qwen3-TTS + fixture LocAI Voice) ── */
{
  const L = await ttsLauncher('all-downloaded,slow-load');
  try {
    await L.listen();
    await provesAsync({ claim: 'v6863.r3_voice_evidence', id: 'v6863.r3.receipts_and_verified_readiness', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tts-service.mjs synthesize receipts + readiness/warm (verified synthesis) → status.receipts; locai-tai-services.mjs speakGenerated noteReceipt; voiceReadiness.ensureVoiceWarm' }, async () => {
      const ready = async (v: string, bound?: number) => (await (await L.request(`readiness?voiceId=${encodeURIComponent(v)}${bound ? `&boundMs=${bound}` : ''}`)).json());
      assert.equal((await ready('qwen:preset:Ryan')).state, 'cold');
      // A live sentence in Ryan's voice loads the model (2.5 s) and is spoken; its receipt has the queue, load, first audio,
      // its deadline and when LocAI Voice acknowledged the first chunk.
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'v1', replyId: 'rv', voiceId: 'qwen:preset:Ryan', text: 'One sentence in this voice.', whenNotReady: 'wait', waitMs: 5000 });
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'v1'), 'v1 spoken', 9000);
      const v1 = (await receipts(L)).find(r => r.utteranceId === 'v1')!;
      assert.equal(v1.purpose, 'live'); assert.equal(v1.outcome, 'completed'); assert.equal(v1.voice, 'preset:Ryan', 'a label, never a path or the words');
      assert.equal(v1.loadMs, 2500); assert.equal(typeof v1.queueWaitMs, 'number'); assert.equal(typeof v1.ttfaMs, 'number'); assert.equal(v1.deadlineMs, 5000);
      assert.equal(typeof v1.playAckMs, 'number', 'native playback acknowledged the first chunk'); assert.equal(typeof v1.freeMemoryMb, 'number');
      assert.ok(!JSON.stringify(v1).includes('One sentence'), 'no words on a receipt');
      // Ryan was heard: ready, with its evidence. The same model, another voice (Serena) never heard: loaded, NOT ready.
      const r = await ready('qwen:preset:Ryan');
      assert.equal(r.state, 'ready'); assert.equal(r.evidence.withinBound, true); assert.equal(typeof r.evidence.ageMs, 'number');
      assert.equal((await ready('qwen:preset:Ryan', 200)).state, r.evidence.ttfaMs <= 200 ? 'ready' : 'slow', 'judged against the live limit it is asked about');
      const serena = await ready('qwen:preset:Serena');
      assert.equal(serena.state, 'loaded', 'weights in memory are not readiness'); assert.match(serena.reason, /not been heard recently/);
      // The browser's one warm path treats "loaded" as not ready: it asks for a real test phrase in that voice.
      setVoiceReadinessTransportForTests(L.fetcher); resetVoiceReadinessForTests();
      assert.equal((await checkVoiceReadiness('qwen:preset:Serena')).state, 'loaded');
      assert.equal((await ensureVoiceWarm('qwen:preset:Serena')).state, 'warming');
      let s = await ready('qwen:preset:Serena'); const t0 = Date.now();
      while (s.state !== 'ready' && Date.now() - t0 < 5000) { await delay(50); s = await ready('qwen:preset:Serena'); }
      assert.equal(s.state, 'ready');
      assert.ok((await receipts(L)).some(x => x.purpose === 'warm' && x.voice === 'preset:Serena' && x.outcome === 'completed'), 'the warm-up is a real synthesis, on the record');
      // An interrupt cancels a running job: its receipt says cancelled, why and when (round 2: cancelled jobs left nothing).
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'v2', replyId: 'rv2', voiceId: 'qwen:preset:Ryan', text: 'A long sentence that will be interrupted before it is finished speaking, with plenty of words in it to keep it going.', whenNotReady: 'wait', waitMs: 3000 });
      await until(() => L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'v2'), 'v2 started');
      await L.bridge.post('/tai/speech/command', { cmd: 'interrupt', cause: 'stop-control' });
      let v2: Receipt | undefined; const t1 = Date.now();
      while (Date.now() - t1 < 4000) { v2 = (await receipts(L)).find(x => x.utteranceId === 'v2'); if (v2 && v2.outcome !== 'running') break; await delay(50); }
      assert.equal(v2?.outcome, 'cancelled', JSON.stringify(v2)); assert.equal(v2!.cancelReason, 'interrupt'); assert.equal(typeof v2!.cancelledAt, 'number');
      assert.ok((await receipts(L)).length <= 10, 'bounded: the newest 10 are reported');
    });
  } finally { await L.close(); setVoiceReadinessTransportForTests(null); resetVoiceReadinessForTests(); }
}

/* ── VOICE-01: the adapter, when the first sentence is held and the rest are spoken ── */
await provesAsync({ claim: 'v6863.r3_voice_evidence', id: 'v6863.r3.held_first_sentence_reply_still_heard', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter prefetchNext (no held stop) / ttsHeld heldSentences / finishReply → response.speech-playback' }, async () => {
  resetTtsPrefsForTests(); saveTtsPrefs({ warmWaitMs: 1000 });
  let on: (e: HelperEvent) => void = () => {};
  const commands: Record<string, unknown>[] = [], facts: Array<Record<string, unknown>> = [];
  let n = 0;
  const bridge = {
    async get() { return { ok: true, status: 200, body: { state: 'running', built: true, saved: [], presets: [] } }; },
    async post(_p: string, raw?: Record<string, unknown>) {
      const body = raw ?? {};
      commands.push(body);
      if (body.cmd === 'hello') on({ type: 'ready', transcriberAvailable: true });
      if (body.cmd === 'speakGenerated') {
        const id = String(body.utteranceId), k = ++n;
        // The launcher's wait mode: sentence 1 misses its first-audio limit (held, shown as text); the rest speak in Qwen.
        setTimeout(() => { if (k === 1) { on({ type: 'ttsWarming', utteranceId: id, waitMs: 1000 }); on({ type: 'ttsHeld', utteranceId: id, reason: 'slow-first-audio', detail: 'no audio within 1000 ms (waited 0 ms in the queue, running 1000 ms)' }); on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: '', heardMs: 0, held: true }); }
          else { on({ type: 'ttsStarted', utteranceId: id, voiceId: 'qwen3-tts' }); setTimeout(() => on({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(body.text), heardMs: 10 }), 20); } }, 5);
      }
      return { ok: true, status: 202, body: {} };
    },
    async events(cb: (e: HelperEvent) => void) { on = cb; await new Promise(() => {}); },
  } as unknown as SpeechBridge;
  const adapter = createAppleSpeechAdapter({ bridge, responder: { source: 'local-echo', label: 'test', streaming: false, async respond() { return 'First sentence here. Second sentence follows. Third one now.'; } } as never });
  const ac = new AbortController();
  await adapter.connect({ sink: { emit: (e: Record<string, unknown>) => facts.push(e) }, signal: ac.signal, voiceId: 'qwen:preset:Ryan', sessionId: 's', behavior: { text: '' } } as never);
  await adapter.sendText('u1', 'hello');
  await until(() => facts.some(f => f.type === 'response.speech-playback'), 'playback', 6000);
  assert.ok(commands.some(c => c.cmd === 'ttsPrefetch'), 'later sentences are still prepared after the first was held');
  const pb = facts.find(f => f.type === 'response.speech-playback')!.playback as { held: string; heldSentences: number; sentences: number; engine: string };
  assert.equal(pb.held, 'slow-first-audio'); assert.equal(pb.heldSentences, 1); assert.equal(pb.sentences, 2, 'the rest of the reply was heard'); assert.equal(pb.engine, 'qwen');
  assert.ok(facts.some(f => f.type === 'playback.ended'), 'it ends as a heard reply'); assert.ok(!facts.some(f => f.type === 'response.text-only'));
  assert.ok(!commands.some(c => c.cmd === 'speak'), 'no Apple voice');
  ac.abort(); adapter.dispose(); resetTtsPrefsForTests();
});

/* ── READY-01: one Check Readiness ── */
await provesAsync({ claim: 'v6863.r3_check_readiness', id: 'v6863.r3.one_check_readiness_control', evidence: ['production-callsite', 'production-behavior', 'production-mount'], sourceRef: 'TaiAppHost checkReadiness (composer ComposerReadiness onProbe) → taiReadiness.checkTaiReadiness(transportAvailability); TaiReadinessReport (rail, no button); smokeHost.readiness clicks button[data-composer-readiness]' }, async () => {
  const host = readFileSync('src/components/TaiAppHost.tsx', 'utf8');
  assert.ok(!/<TaiReadinessCheck\b/.test(host), 'the rail no longer mounts a second Check Readiness button');
  assert.match(host, /<ComposerReadiness [^>]*onProbe=\{\(\) => void checkReadiness\(composerMode\)/, 'the composer button runs the readiness coordinator');
  assert.match(host, /querySelector<HTMLButtonElement>\('button\[data-composer-readiness\]'\)[\s\S]{0,400}button\.click\(\)/, 'the smoke check presses that same button');
  assert.match(host, /<TaiReadinessReport report=\{readiness\?\.mode === composerMode/, 'the rail shows the composer button’s report');
  // The coordinator includes the option's own availability (what the composer button used to run alone) as one part.
  let transportCalls = 0;
  const deps: Partial<ReadinessDeps> = {
    nativeStatus: async () => ({ mode: 'fixture', apps: { senses: { state: 'ready' }, voice: { state: 'ready' } } }) as never, nativeEnsure: async () => { throw new Error('not needed'); },
    nativeConsent: async () => ({ capabilities: [{ id: 'calendar-read', armed: true, standing: true }] }) as never,
    qwenStatus: async () => ({ state: 'ready' }), qwenLaunch: async () => undefined, appleAvailability: async () => ({ available: true }),
    warmVoice: async () => ({ voiceId: 'qwen:preset:Ryan', state: 'loaded', reason: 'Loaded, not yet heard.', at: 1 }),
    transportAvailability: async () => { transportCalls++; return { available: true }; },
  };
  const report = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'qwen:preset:Ryan', deps });
  assert.equal(transportCalls, 1); assert.equal(report.items[0].id, 'transport'); assert.equal(report.items[0].state, 'ready');
  const voice = report.items.find(i => i.id === 'tai-voice')!;
  assert.equal(voice.state, 'warming', 'a voice merely loaded is never reported ready'); assert.equal(report.overall, 'partial');
  assert.deepEqual(report.guarantees, { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' });
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<TaiReadinessReport report={report} modeLabel="Qwen + Apple Intelligence" />); });
  assert.equal(r.root.findAll(n => n.type === 'button').length, 0, 'the rail view has no button of its own');
  assert.equal(r.root.findAll(n => n.props['data-tai-readiness-item'] !== undefined).length, report.items.length);
  await act(async () => { r.update(<TaiReadinessReport report={null} modeLabel="Qwen + Apple Intelligence" />); });
  assert.match(JSON.stringify(r.toJSON()), /Check Readiness/, 'unchecked: it points at the composer button');
  r.unmount();
  assert.ok(CHECKS.some(c => c.id === 'R.1' && /composer’s Check Readiness button/.test(c.how)), 'R.1 tells the owner it presses that button');
});

/* ── TOOLS-01: least privilege for model-selected personal-data tools ── */
await provesAsync({ claim: 'v6863.r3_tool_relevance', id: 'v6863.r3.unrelated_turns_read_no_personal_data', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'capabilities/toolRelevance.toolEligibility → appleBrain onTool (not-relevant, before the dispatcher) + scopeLine + route.toolEligibility; withMemory simpleTurn' }, async () => {
  const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
  const inputs = () => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), mod('appleModel', { operations: ['respond', 'toolResult'] })] }, voice: { state: 'ready', modules: [] } } },
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false },
    reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true }) as never;
  resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  let calendarReads = 0, projectReads = 0;
  registerCapabilityExecutor('sense.calendar.read', async (a) => { calendarReads++; return { value: { events: [], ms: 1, start: String(a.start ?? new Date().toISOString()), end: String(a.end ?? new Date().toISOString()) } }; });
  registerCapabilityExecutor('projects.files.list', async () => { projectReads++; return { value: { project: 'Mix', files: [] } }; });
  const prompts: string[] = [], results: Array<Record<string, unknown>> = [];
  const invoke = (async (_a: string, _m: string, op: string, args: Record<string, unknown>, o: { onChunk?: (c: unknown) => void }) => {
    if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'x' }, receipt: { resultClass: 'ok', osBuild: 'x' } };
    if (op === 'toolResult') results.push(args);
    if (op === 'respond') {
      prompts.push(String(args.prompt));
      // Round 2 A2.4's behaviour: the model reaches for the calendar and Projects whatever it was asked.
      o.onChunk?.({ type: 'toolCall', callId: 'c1', name: 'calendar_read', arguments: { start: '2026-11-04', end: '2026-11-04' } });
      o.onChunk?.({ type: 'toolCall', callId: 'c2', name: 'projects_files_list', arguments: { project: 'Mix' } });
      await delay(20);
      return { result: { text: 'ok', ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0 }, receipt: { resultClass: 'ok', osBuild: 'x' } };
    }
    return { result: {}, receipt: { resultClass: 'ok', osBuild: 'x' } };
  }) as never;
  const apple = createAppleBrain({ invoke, tools: true, sessionPrefix: 'r3' });
  const turn = async (t: string, extra: Partial<TaiResponderContext> = {}) => { let route: TaiTurnRoute = { answeredBy: 'none' }; await apple.respond(t, { turnIndex: 1, onRoute: x => { route = { ...route, ...x }; }, ...extra }); return route; };
  // Unrelated: neither personal-data tool runs; both calls are refused before the dispatcher; the model is told so.
  let route = await turn('How does sidechain compression work?');
  assert.deepEqual(route.tools?.map(t => `${t.capability}:${t.outcome}`).sort(), ['projects.files.list:not-relevant', 'sense.calendar.read:not-relevant']);
  assert.equal(calendarReads + projectReads, 0, 'no calendar or project data was read');
  assert.equal(dispatchLog().filter(d => d.id === 'sense.calendar.read' || d.id === 'projects.files.list').length, 0, 'nothing reached the dispatcher');
  assert.match(prompts.at(-1)!, /Do not use any tools for this question/);
  assert.deepEqual(route.toolEligibility?.map(e => e.eligible), [false, false]); assert.ok(route.toolEligibility!.every(e => !/sidechain/i.test(e.reason)), 'reasons never repeat the request');
  assert.ok(results.every(r => /not needed/.test(String(r.error))));
  // A calendar question routed to Apple's tool: only the calendar tool runs, and the model is told to read now.
  route = await turn('What appointments are coming up tomorrow?', { toolFocus: 'calendar' });
  assert.equal(calendarReads, 1); assert.equal(projectReads, 0, 'the project tool is not part of a calendar question');
  assert.equal(route.toolFocus, 'calendar'); assert.match(prompts.at(-1)!, /Read the calendar with the calendar_read tool/);
  // A project question may list files (and still not read the calendar).
  await turn('Which files are in my Mix project?');
  assert.equal(projectReads, 1); assert.equal(calendarReads, 1);
  // Simple turns: no date line (round 2 R.2), and no memory recall at all.
  await turn('What is 12 plus 30?', { toolScope: 'none' });
  assert.ok(!/^Right now it is/.test(prompts.at(-1)!), 'a simple turn carries no date line'); assert.match(prompts.at(-1)!, /^Answer directly\. No tools/);
  assert.equal(scopeLine(undefined, false, false), '', 'no tools offered: no extra line');
  assert.equal(toolEligibility('sense.calendar.read', 'Am I free on Friday?').eligible, true);
  assert.equal(toolEligibility('sense.spotlight.search', 'Find the PDF called invoice').eligible, true);
  assert.equal(toolEligibility('retrieval.weather', 'How does sidechain compression work?').eligible, true, 'not personal data: unchanged');
  let searches = 0;
  const inner: TaiResponder = { source: 'local-echo', label: 'x', streaming: false, async respond(_t: string, c: TaiResponderContext) { return c.memory ? 'with memory' : 'plain'; } } as never;
  const remembering = withMemory(inner, { search: (async () => { searches++; return { hits: [], basis: 'keyword' }; }) as never });
  for (const t of ['What is 12 plus 30?', 'Hi TAI, how are you today?', 'convert 5 km to miles']) { assert.equal(simpleTurn(t), true, t); await remembering.respond(t, { turnIndex: 1 }); }
  assert.equal(searches, 0, 'simple turns recall nothing');
  await remembering.respond('What did I say about the chorus yesterday?', { turnIndex: 1 });
  assert.equal(searches, 1, 'other turns still recall');
  setDispatchInputsForTests(null); resetDispatcherForTests();
});

/* ── B4-01: calendar samples are classified, never merged into one verdict ── */
await provesAsync({ claim: 'v6863.r3_smoke_verdicts', id: 'v6863.r3.calendar_samples_classified', evidence: 'production-behavior', sourceRef: 'v6863Smoke calendarSampleClass + B.4 order (model-tool first) + A2.4 leastPrivilege' }, async () => {
  const base = { id: 'u', reply: null, ms: 1, dispatches: [], outcome: 'completed', heldSpokenEvents: 0 } as unknown as SmokeTurn;
  const tool = calendarSampleClass({ ...base, firstAudioMs: 900, route: { answeredBy: 'apple', read: 'model-tool', tools: [{ name: 'calendar_read', capability: 'sense.calendar.read', ms: 3, outcome: 'ok', resultChars: 9 }] }, dispatchesBy: ['sense.calendar.read:ran:apple-tool-call'] });
  assert.deepEqual(tool, { hostFirstRead: false, appleCalledTool: true, appleAnsweredWithoutTool: false, fallbackAnswered: false, firstAudioMeasurable: true });
  const skipped = calendarSampleClass({ ...base, firstAudioMs: 7270, route: { answeredBy: 'apple-then-qwen', escalationReason: "Apple answered a calendar question without reading the calendar; Qwen answered from LocAI's read." }, dispatchesBy: [] });
  assert.deepEqual(skipped, { hostFirstRead: false, appleCalledTool: false, appleAnsweredWithoutTool: true, fallbackAnswered: true, firstAudioMeasurable: true }, 'round 2 B.4’s second sample, as it was');
  const host = calendarSampleClass({ ...base, firstAudioMs: null, route: { answeredBy: 'apple', read: 'host-first' } });
  assert.equal(host.hostFirstRead, true); assert.equal(host.firstAudioMeasurable, false);
  const b4 = CHECKS.find(c => c.id === 'B.4')!, a24 = CHECKS.find(c => c.id === 'A2.4')!;
  assert.match(b4.how, /FIRST, then/); assert.match(a24.how, /least-privilege fact/, 'A2.4 (whose third prompt is round 2’s trigger) reports reads separately');
  const src = readFileSync('src/utils/tai/v6863Smoke.ts', 'utf8'), b4src = src.slice(src.indexOf("case 'B.4':"), src.indexOf("case 'B.5':"));
  assert.ok(b4src.indexOf("'What appointments are coming up tomorrow?'") < b4src.indexOf(`"What's on my calendar tomorrow?"`), 'the tool sample runs before the host-first one');
});

finishEvidenceSuite('v6.8.6.3 Gate S round 3 — corrective reissue');

// v6.8.6.3 Gate S round 3 — the corrective reissue's regressions, each through production code:
//   VOICE-01 every synthesis job keeps a bounded receipt (held, cancelled and failed included); "ready" needs a recent real
//            synthesis in this voice within the limit, never weights in memory alone; a held sentence no longer mutes the
//            rest of its reply (the adapter keeps prefetching and the reply is heard in the same Qwen voice);
//   READY-01 one Check Readiness: the composer's button runs the shared coordinator (the option's own availability is one
//            part of it); the rail only shows that report; the composer button remains the sole entry point;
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
import { calendarSampleClass, type SmokeTurn } from '../support/v6863-claim-proofs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
type Receipt = Record<string, unknown> & { utteranceId?: string; purpose?: string; outcome?: string };
const receipts = async (L: { request: (p: string) => Promise<Response> }): Promise<Receipt[]> => (await (await L.request('status')).json()).receipts;

/* v6.8.6.6 Gate 5d: VOICE-01's Qwen3-TTS receipts and readiness proofs left with Qwen3-TTS (feature removed). Pocket's
   receipts and readiness are proved in v6865-keep-ready.ts and v6866-voice-receipts.ts. */
/* ── READY-01: one Check Readiness ── */
await provesAsync({ claim: 'v6863.r3_check_readiness', id: 'v6863.r3.one_check_readiness_control', evidence: ['production-callsite', 'production-behavior', 'production-mount'], sourceRef: 'TaiAppHost checkReadiness (Settings › This Mac TaiReadinessCheck; startSession, quiet) → taiReadiness.checkTaiReadiness(transportAvailability); TaiReadinessReport (rail, no button); readiness is invoked only by the visible composer button' }, async () => {
  const host = readFileSync('src/components/TaiAppHost.tsx', 'utf8');
  // v6.8.8.9 s9 Gate C (C1, rule 19) [Ty, 12-13, 12-18]: the button left the composer; its one place is Settings › This Mac
  // (the host's `native` tab), and readiness is checked by itself when a conversation starts. Still one button.
  assert.equal((host.match(/<TaiReadinessCheck\b/g) ?? []).length, 1, 'one Check Readiness button');
  // v6.8.8.13 s5 (rule 19): System & Remote's short cards share one column, and the button's card is first in it.
  assert.match(host, /native=\{<><div className="ttune-native-side" data-tai-native-side><TaiReadinessCheck [^>]*check=\{o => checkReadiness\(o\.mode\)\}/, 'it is in Settings › System & Remote, first in the short cards’ column, and runs the readiness coordinator');
  assert.ok(!/<ComposerReadiness\b/.test(host) && !/<ErrandPill where="composer"/.test(host), 'the composer has neither Check Readiness nor Start an errand');
  assert.match(host, /if \(mode !== 'text' && mode !== 'fixture'\) void checkReadiness\(mode, \{ quiet: true \}\)/, 'a conversation starting checks readiness by itself, quietly');
  // v6.8.8.11 s5 (rule 19): the rail's report opens from its Readiness pill, fed by that same check of the picked brain.
  assert.match(host, /const checkedNow = readiness\?\.mode === composerMode \? readiness : null/, 'the report is the picked brain’s');
  assert.match(host, /<TaiReadinessReport report=\{readinessNow\.report\}/, 'the rail shows that check’s report');
  // The coordinator includes the option's own availability (what the composer button used to run alone) as one part.
  let transportCalls = 0;
  const deps: Partial<ReadinessDeps> = {
    nativeStatus: async () => ({ mode: 'fixture', apps: { senses: { state: 'ready' }, voice: { state: 'ready' } } }) as never, nativeEnsure: async () => { throw new Error('not needed'); },
    nativeConsent: async () => ({ capabilities: [{ id: 'calendar-read', armed: true, standing: true }] }) as never,
    qwenStatus: async () => ({ state: 'ready' }), qwenLaunch: async () => undefined, appleAvailability: async () => ({ available: true }),
    // v6.8.6.6 Gate 5d: TAI's voice is Pocket (Qwen3-TTS removed); a voice still loading is reported as warming, never ready.
    warmVoice: async () => ({ voiceId: 'pocket:jean', state: 'warming', at: 1 }), checkVoice: async () => ({ voiceId: 'pocket:jean', state: 'warming', at: 1 }),
    transportAvailability: async () => { transportCalls++; return { available: true }; },
  };
  const report = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:jean', deps });
  assert.equal(transportCalls, 1); assert.equal(report.items[0].id, 'transport'); assert.equal(report.items[0].state, 'ready');
  const voice = report.items.find(i => i.id === 'tai-voice')!;
  assert.equal(voice.state, 'warming', 'a voice merely loaded is never reported ready'); assert.equal(report.overall, 'partial');
  assert.deepEqual(report.guarantees, { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' });
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<TaiReadinessReport report={report} modeLabel="Qwen + Apple Intelligence" />); });
  assert.equal(r.root.findAll(n => n.type === 'button').length, 0, 'the rail view has no button of its own');
  assert.equal(r.root.findAll(n => n.props['data-tai-readiness-item'] !== undefined).length, report.items.length);
  await act(async () => { r.update(<TaiReadinessReport report={null} modeLabel="Qwen + Apple Intelligence" />); });
  assert.match(JSON.stringify(r.toJSON()), /Check Readiness/, 'unchecked: it names the button');
  assert.match(JSON.stringify(r.toJSON()), /Settings › System & Remote/, 's9 C1: and points at Settings › System & Remote, not the composer'); assert.doesNotMatch(JSON.stringify(r.toJSON()), /composer/, 'never at the composer');
  r.unmount();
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
  assert.match(prompts.at(-1)!, /Do not use any tools/);
  assert.deepEqual(route.toolEligibility?.map(e => e.eligible), [false, false]); assert.ok(route.toolEligibility!.every(e => !/sidechain/i.test(e.reason)), 'reasons never repeat the request');
  assert.ok(results.every(r => /not needed/.test(String(r.error))));
  // A calendar question routed to Apple's tool: only the calendar tool runs, and the model is told to read now.
  route = await turn('What appointments are coming up tomorrow?', { toolFocus: 'calendar' });
  assert.equal(calendarReads, 1); assert.equal(projectReads, 0, 'the project tool is not part of a calendar question');
  assert.equal(route.toolFocus, 'calendar'); assert.match(prompts.at(-1)!, /Read Ty's calendar now to answer this/);
  // A project question may list files (and still not read the calendar).
  await turn('Which files are in my Mix project?');
  assert.equal(projectReads, 1); assert.equal(calendarReads, 1);
  // Simple turns: no date line (round 2 R.2), and no memory recall at all.
  await turn('What is 12 plus 30?', { toolScope: 'none' });
  assert.ok(!/^Right now it is/.test(prompts.at(-1)!), 'a simple turn carries no long date line'); assert.match(prompts.at(-1)!, /^It is \w+day, .*, by Ty's Mac clock\.\n\nAnswer directly\. No tools/, 'v6.8.8.2 C1: every answering path gets today\'s short date line, then the no-tools line');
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
  assert.ok(searches >= 1, 'other turns still recall (a question about an earlier conversation also looks through past conversations)');
  setDispatchInputsForTests(null); resetDispatcherForTests();
});

/* ── B4-01: calendar samples are classified, never merged into one verdict ── */
await provesAsync({ claim: 'v6863.r3_smoke_verdicts', id: 'v6863.r3.calendar_samples_classified', evidence: 'production-behavior', sourceRef: 'test support calendarSampleClass; separate Stage 1 cloud-scope claim retained in historical smoke receipts' }, async () => {
  const base = { id: 'u', reply: null, ms: 1, dispatches: [], outcome: 'completed', heldSpokenEvents: 0 } as unknown as SmokeTurn;
  const tool = calendarSampleClass({ ...base, firstAudioMs: 900, route: { answeredBy: 'apple', read: 'model-tool', tools: [{ name: 'calendar_read', capability: 'sense.calendar.read', ms: 3, outcome: 'ok', resultChars: 9 }] }, dispatchesBy: ['sense.calendar.read:ran:apple-tool-call'] });
  assert.deepEqual(tool, { hostFirstRead: false, appleCalledTool: true, appleAnsweredWithoutTool: false, fallbackAnswered: false, firstAudioMeasurable: true });
  const skipped = calendarSampleClass({ ...base, firstAudioMs: 7270, route: { answeredBy: 'apple-then-qwen', escalationReason: "Apple answered a calendar question without reading the calendar; Qwen answered from LocAI's read." }, dispatchesBy: [] });
  assert.deepEqual(skipped, { hostFirstRead: false, appleCalledTool: false, appleAnsweredWithoutTool: true, fallbackAnswered: true, firstAudioMeasurable: true }, 'round 2 B.4’s second sample, as it was');
  const host = calendarSampleClass({ ...base, firstAudioMs: null, route: { answeredBy: 'apple', read: 'host-first' } });
  assert.equal(host.hostFirstRead, true); assert.equal(host.firstAudioMeasurable, false);
});

finishEvidenceSuite('v6.8.6.3 Gate S round 3 — corrective reissue');

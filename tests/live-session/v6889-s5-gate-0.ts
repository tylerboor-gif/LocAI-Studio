import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createQwenService, roomVerdict, workerLine, QWEN_PROTOCOL, STAY_UP_FLOOR_GB } from '../../scripts/locai-qwen-service.mjs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { failedStartOf, localFailureLine, localStartLineOf, noteLocalStart, seatedLocalModel, type LocalModelProfile } from '../../src/utils/tai/localModels';
import { checkTaiReadiness, type ReadinessDeps } from '../../src/utils/tai/taiReadiness';
import { __resetWarmWalkForTests, runWarmWalk, warmingLine, warmWalkDone, warmWalkState, type WarmWalkDeps } from '../../src/utils/tai/warmWalk';
import { loadTtsPrefs, resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import { sayAloud, resetSayForTests } from '../../src/utils/tai/triggers/sayAloud';
import { ttsLauncher, until as untilTts } from '../support/v6861-tts-launcher';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createFixtureResponder, type TaiResponder } from '../../src/utils/tai/responder';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import { voiceExitLine, voiceExitOf } from '../../src/utils/tai/voiceStartFailure';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import type { TaiSessionEvent, TaiVoiceExit } from '../../src/utils/tai/sessionProtocol';
import { exitCauseOf, jetsamSince, memoryWasLow } from '../../scripts/tai-native/exit-record.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.9 s5 Gate 0: LocAI Voice's exit is said with its cause and no longer ends a conversation (0.1, 0.1c); a start that fails says its
// step (0.2); the launcher checks room before a local model loads (0.1b); the readiness walk names the seated model (0.1d); everything is
// warm in order before he speaks and no Apple voice stands in for hers (0.1e); the prefix cache's ceiling (0.6). The real controller, adapter,
// launcher service and worker functions with stand-ins for what is outside the page. Made-up data only; the profile list is read from
// scripts/local-models.json, never written here.
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const SIMPLE = 'qwen-apple' as const;

/* ───────────────────────── 1. the exit's cause, and the line he sees ───────────────────────── */
const dirs: string[] = [];
const tmp = (p: string) => { const d = mkdtempSync(join(tmpdir(), p)); dirs.push(d); return d; };
const ips = (name: string, body: unknown, mtimeMs?: number, dir?: string) => {
  const d = dir ?? tmp('locai-s5-jetsam-'); const f = join(d, name);
  writeFileSync(f, `${JSON.stringify({ app_name: 'made-up', timestamp: 'made-up' })}\n${JSON.stringify(body)}`);
  if (mtimeMs != null) utimesSync(f, new Date(mtimeMs), new Date(mtimeMs));
  return d;
};
const LOW = { availableMb: 1300, pressure: 'warning' };
const FINE = { availableMb: 9000, pressure: 'normal' };

proves({ ...C, id: 'v6889s5.0_1.exit_cause_by_what_is_known_in_order', sourceRef: 'exit-record.mjs exitCauseOf, memoryWasLow' }, () => {
  const base = { exitCodeKnown: false, exitCode: -1, uptimeMs: 5000 };
  assert.equal(exitCauseOf({ lastExit: { ...base, byLocAI: true }, memory: LOW }).cause, 'locai', 'LocAI stopped it: never blamed on memory');
  assert.equal(exitCauseOf({ lastExit: { ...base, byHeartbeat: true }, memory: LOW }).cause, 'heartbeat');
  assert.equal(exitCauseOf({ lastExit: { ...base, byHeartbeat: true }, memory: LOW }).memoryLow, true);
  const crash = exitCauseOf({ lastExit: { ...base, crashReportNewer: true, crashSignal: 11 }, jetsam: { jetsamNamed: true }, memory: LOW });
  assert.equal(crash.cause, 'crash', 'a crash report wins over memory'); assert.equal(crash.signal, 11);
  const jet = exitCauseOf({ lastExit: base, jetsam: { jetsamNamed: true }, memory: FINE });
  assert.deepEqual([jet.cause, jet.jetsam, jet.memoryLow], ['memory', true, true], 'macOS named it: memory even when it reads fine now');
  const low = exitCauseOf({ lastExit: base, jetsam: { jetsamNamed: false }, memory: LOW });
  assert.deepEqual([low.cause, low.memoryLow, low.availableMb, low.pressure], ['memory', true, 1300, 'warning'], 'no crash report while memory was low');
  assert.equal(exitCauseOf({ lastExit: base, memory: FINE }).cause, 'unknown');
  assert.equal(exitCauseOf({}).cause, 'unknown', 'nothing known is not guessed');
  const coded = exitCauseOf({ lastExit: { ...base, exitCodeKnown: true, exitCode: 3, crashReportNewer: true } });
  assert.equal(coded.code, 3);
  // low memory: pressure not normal, or less available than the floor
  assert.equal(memoryWasLow({ availableMb: 9000, pressure: 'critical' }, 2048), true);
  assert.equal(memoryWasLow({ availableMb: 2000, pressure: 'normal' }, 2048), true);
  assert.equal(memoryWasLow({ availableMb: 2100, pressure: 'normal' }, 2048), false);
  assert.equal(memoryWasLow(null, 2048), false); assert.equal(memoryWasLow({ availableMb: -1, pressure: 'normal' }, 2048), false, 'an unread memory is not low');
});

proves({ ...C, id: 'v6889s5.0_1.jetsam_report_names_locai_voice_only_when_new_and_naming_it', sourceRef: 'exit-record.mjs jetsamSince' }, () => {
  const since = 1_000_000;
  const named = ips('JetsamEvent-2026-01-01-000000.ips', { processes: [{ name: 'SomethingElse', reason: 'x' }, { name: 'LocAIVoice', reason: 'per-process-limit' }] }, since + 5000);
  assert.deepEqual(jetsamSince('LocAIVoice', since, named), { jetsamNamed: true });
  assert.deepEqual(jetsamSince('LocAISenses', since, named), { jetsamNamed: false }, 'another app is not named');
  const old = ips('JetsamEvent-old.ips', { processes: [{ name: 'LocAIVoice', reason: 'per-process-limit' }] }, since - 5000);
  assert.deepEqual(jetsamSince('LocAIVoice', since, old), { jetsamNamed: false }, 'a report from before its launch is not its end');
  const plain = ips('JetsamEvent-plain.ips', { processes: [{ name: 'LocAIVoice' }] }, since + 1);
  assert.deepEqual(jetsamSince('LocAIVoice', since, plain), { jetsamNamed: false }, 'listed with no kill reason or delta');
  const killed = ips('JetsamEvent-killdelta.ips', { processes: [{ name: 'LocAIVoice', killDelta: 3 }] }, since + 1);
  assert.deepEqual(jetsamSince('LocAIVoice', since, killed), { jetsamNamed: true });
  const junk = tmp('locai-s5-jetsam-'); writeFileSync(join(junk, 'JetsamEvent-bad.ips'), 'not json\nnot json either'); utimesSync(join(junk, 'JetsamEvent-bad.ips'), new Date(since + 9), new Date(since + 9));
  assert.deepEqual(jetsamSince('LocAIVoice', since, junk), { jetsamNamed: false }, 'an unreadable report is not counted');
  assert.deepEqual(jetsamSince('LocAIVoice', since, join(tmpdir(), 'locai-s5-no-such-folder')), { jetsamNamed: false });
  const other = ips('Other-report.ips', { processes: [{ name: 'LocAIVoice', reason: 'x' }] }, since + 1);
  assert.deepEqual(jetsamSince('LocAIVoice', since, other), { jetsamNamed: false }, 'only JetsamEvent reports are read');
});

proves({ ...C, id: 'v6889s5.0_1.the_line_says_macos_and_memory_or_unexpected_with_a_code', sourceRef: 'voiceStartFailure.ts voiceExitLine, voiceExitOf' }, () => {
  const mem: TaiVoiceExit = { cause: 'memory', code: null, signal: null, availableMb: 1536, pressure: 'warning', memoryLow: true };
  assert.equal(voiceExitLine(mem), 'LocAI Voice was stopped by macOS (memory was low: 1.5 GB free)');
  assert.equal(voiceExitLine({ ...mem, availableMb: -1 }), 'LocAI Voice was stopped by macOS (memory was low)');
  assert.equal(voiceExitLine({ ...mem, cause: 'crash', code: 7 }), 'LocAI Voice stopped unexpectedly (code 7)');
  assert.equal(voiceExitLine({ ...mem, cause: 'crash', code: null, signal: 11 }), 'LocAI Voice stopped unexpectedly (code 11)');
  assert.equal(voiceExitLine({ ...mem, cause: 'crash' }), 'LocAI Voice stopped unexpectedly (code unknown)');
  assert.equal(voiceExitLine(null), 'LocAI Voice stopped unexpectedly (code unknown)');
  assert.match(voiceExitLine({ ...mem, cause: 'heartbeat' }), /stopped answering.*memory was low/);
  assert.match(voiceExitLine({ ...mem, cause: 'locai' }), /stopped by LocAI/);
  // read field by field from the launcher's event
  assert.equal(voiceExitOf('x'), null); assert.equal(voiceExitOf(null), null);
  const x = voiceExitOf({ cause: 'memory', code: 'no', signal: 9.5, availableMb: 1300.4, pressure: 'warning', memoryLow: true, jetsam: true, uptimeMs: 12345.6, extra: 'dropped' })!;
  assert.deepEqual(x, { cause: 'memory', code: null, signal: null, availableMb: 1300, pressure: 'warning', memoryLow: true, jetsam: true, uptimeMs: 12346 });
  assert.equal(voiceExitOf({ cause: 'made-up' })!.cause, 'unknown');
});

/* ───────────────────────── 2. a LocAI Voice that exits mid-reply ───────────────────────── */
/** A stand-in LocAI Voice: ready on hello; the first sentence of a reply starts and never ends until the test delivers the exit. */
function helper(exitOnReady?: unknown) {
  let receive: (e: HelperEvent) => void = () => {}; const commands: any[] = [], posts: string[] = []; let exited = false, spoke = 0;
  const ok = { ok: true, status: 200, body: {} };
  const bridge: SpeechBridge = { async get() { return ok; }, async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; },
    async post(path, body: any) {
      posts.push(path);
      if (body) { commands.push(body);
        if (body.cmd === 'hello') setTimeout(() => { receive({ type: 'ready', transcriberAvailable: true }); if (exitOnReady) receive({ type: 'helperExited', code: null, signal: null, exit: exitOnReady }); }, 0);   // the exit lands in the same tick as ready: before the start is over
        if (body.cmd === 'speak' && !exited) {
          setTimeout(() => receive({ type: 'ttsStarted', utteranceId: body.utteranceId }), 0);
          if (spoke++ > 0) setTimeout(() => receive({ type: 'ttsEnded', utteranceId: body.utteranceId, completed: true, heardText: body.text, heardMs: 5 }), 2);   // the first sentence never ends (the helper is about to die); any later one, said by a helper started again, does
        }
      }
      if (path === '/tai/speech/launch') exited = false;   // a started helper is a healthy one
      return ok; } };
  return { bridge, commands, posts, deliver: (e: HelperEvent) => receive(e), die() { exited = true; }, launches: () => posts.filter(p => p === '/tai/speech/launch').length, speaks: () => commands.filter(c => c.cmd === 'speak') };
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
/** A streaming responder (as the local model's is): the reply arrives as sentences while the first is already being said. */
function streamingResponder(): TaiResponder {
  return { source: 'fixture', label: 'Streaming stand-in', streaming: true,
    async respond(userText, o) {
      const parts = [`Here is the first sentence of the made-up answer to ${userText.slice(0, 20)}. `, 'Here is the second sentence of the same made-up answer, still being written. ', 'And a third one that closes the reply.'];
      for (const [i, part] of parts.entries()) { o.onText?.(part); if (i < parts.length - 1) await sleep(40); }
      return parts.join('');
    } } as TaiResponder;
}
/** A responder that answers in one piece (streaming: false): the reply is spoken as one utterance, final. */
function wholeResponder(): TaiResponder {
  return { source: 'fixture', label: 'Whole stand-in', streaming: false, async respond(userText) { return `Here is the whole made-up answer to ${userText.slice(0, 20)}, said as one utterance.`; } } as TaiResponder;
}
function rig(whole = false) {
  const h = helper(), events: TaiSessionEvent[] = [];
  const c = new TaiSessionController({ adapters: { [SIMPLE]: () => createAppleSpeechAdapter({ bridge: h.bridge, responder: whole ? wholeResponder() : streamingResponder(), mode: SIMPLE }) }, observe: e => { events.push(e); } });
  const type = (text: string) => submitTypedTurn(c, text, { preferredMode: SIMPLE, starting: { current: false }, start: async mode => { await c.start(mode, { capture: false }); } });
  return { h, c, events, type };
}
const MEMORY_EXIT = { cause: 'memory', code: null, signal: null, availableMb: 1300, pressure: 'warning', memoryLow: true };
const lostEvents = (events: TaiSessionEvent[]) => events.filter(e => e.type === 'voice.lost') as Extract<TaiSessionEvent, { type: 'voice.lost' }>[];

await provesAsync({ ...C, id: 'v6889s5.0_1c.voice_lost_mid_reply_keeps_the_conversation_the_reply_whole_and_starts_it_again_once', sourceRef: 'appleSpeechAdapter onVoiceLost; sessionProtocol voice.lost, response.text-only voice-lost' }, async () => {
  const { h, c, events, type } = rig();
  try {
    const out = await type('A made-up question about boats.'); assert.equal(out.accepted, true);
    await until(() => h.speaks().length >= 1, 'the first sentence is speaking');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'playing'), 'it is playing');
    assert.equal(h.launches(), 1, 'the helper was started once');
    const before = c.getSnapshot().turns.find(t => t.role === 'assistant')!; assert.ok(before.generatedText, 'the whole reply was generated');
    h.die();
    h.deliver({ type: 'helperExited', code: null, signal: null, exit: MEMORY_EXIT });
    await until(() => lostEvents(events).some(e => e.restart === 'ready'), 'started again');
    const lost = lostEvents(events);
    assert.deepEqual(lost.map(e => e.restart), ['starting', 'ready']);
    assert.match(lost[0]!.line, /^LocAI Voice was stopped by macOS \(memory was low: 1\.3 GB free\)/); assert.match(lost[0]!.line, /Starting it again\.$/);
    assert.equal(lost[0]!.exit?.cause, 'memory');
    assert.equal(events.some(e => e.type === 'error'), false, 'no error ends the session');
    assert.equal(events.some(e => e.type === 'session.stopped'), false);
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery !== 'playing' && t.delivery !== 'generated' && t.delivery !== 'queued'), 'the reply ends');
    const s = c.getSnapshot();
    assert.notEqual(s.state, 'error'); assert.equal(s.error, undefined);
    const reply = s.turns.find(t => t.role === 'assistant')!;
    assert.equal(reply.delivery, 'text-only'); assert.equal((reply as any).textOnlyReason, 'voice-lost');
    assert.equal((reply as any).heardText, reply.generatedText, 'the transcript shows the generated text, whole');
    assert.equal(s.voiceLost?.restart, 'ready'); assert.equal(s.voiceLost?.exit?.cause, 'memory');
    assert.equal(s.activeResponseId, null);
    assert.equal(h.launches(), 2, 'LocAI Voice was started exactly once more');
    // the export keeps it
    const rec = taiTranscriptRecord(s) as any; assert.equal(rec.session.voiceLost.restart, 'ready'); assert.equal(rec.session.voiceLost.exit.cause, 'memory');
    // a typed turn after that is answered
    const out2 = await type('A second made-up question.'); assert.equal(out2.accepted, true);
    await until(() => c.getSnapshot().turns.filter(t => t.role === 'assistant').length === 2, 'the second turn is answered');
    assert.match(String(c.getSnapshot().turns.filter(t => t.role === 'assistant')[1]!.generatedText), /A second made-up/);
  } finally { await c.stop('test over'); }
});

await provesAsync({ ...C, id: 'v6889s5.0_1c.voice_lost_while_a_reply_is_said_as_one_utterance_ends_it_as_text_whole', sourceRef: 'appleSpeechAdapter onVoiceLost (whole), finishReply' }, async () => {
  const { h, c, events, type } = rig(true);
  try {
    const out = await type('A made-up question about kites.'); assert.equal(out.accepted, true);
    await until(() => h.speaks().length >= 1, 'the whole reply is speaking');
    assert.equal(h.speaks()[0]!.final, true, 'said as one utterance, final');
    h.die();
    h.deliver({ type: 'helperExited', code: null, signal: null, exit: MEMORY_EXIT });
    await until(() => lostEvents(events).some(e => e.restart === 'ready'), 'started again');
    assert.equal(lostEvents(events).length >= 1, true, 'a voice.lost event');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'text-only'), 'the reply ends as text');
    const s = c.getSnapshot(); const reply = s.turns.find(t => t.role === 'assistant')!;
    assert.equal(reply.delivery, 'text-only'); assert.equal((reply as any).textOnlyReason, 'voice-lost');
    assert.equal((reply as any).heardText, reply.generatedText, 'the transcript shows the whole text'); assert.ok(reply.generatedText);
    assert.notEqual(s.state, 'speaking'); assert.equal(s.activeResponseId, null);
    assert.equal(events.some(e => e.type === 'response.text-only' && (e as any).reason === 'voice-lost'), true, 'response.text-only voice-lost');
    assert.equal(h.launches(), 2, 'one relaunch');
  } finally { await c.stop('test over'); }
});

await provesAsync({ ...C, id: 'v6889s5.0_1c.a_second_exit_is_not_started_again_and_typing_still_works', sourceRef: 'appleSpeechAdapter onVoiceLost (voiceRestarted)' }, async () => {
  const { h, c, events, type } = rig();
  try {
    await type('First made-up question.');
    await until(() => h.speaks().length >= 1, 'speaking');
    h.deliver({ type: 'helperExited', code: null, signal: null, exit: MEMORY_EXIT });
    await until(() => lostEvents(events).some(e => e.restart === 'ready'), 'started again once');
    assert.equal(h.launches(), 2);
    h.deliver({ type: 'helperExited', code: 1, signal: null, exit: { cause: 'crash', code: 1, signal: null, availableMb: 8000, pressure: 'normal', memoryLow: false } });
    await until(() => lostEvents(events).some(e => e.restart === 'failed'), 'the second exit says failed');
    const last = lostEvents(events).at(-1)!;
    assert.equal(last.restart, 'failed'); assert.match(last.line, /stopped unexpectedly \(code 1\)/); assert.match(last.line, /Typing to her still works\./);
    assert.equal(h.launches(), 2, 'no third launch');
    assert.equal(events.some(e => e.type === 'error'), false);
    assert.equal(c.getSnapshot().voiceLost?.restart, 'failed');
    const out = await type('A typed turn with the voice down.'); assert.equal(out.accepted, true);
    await until(() => c.getSnapshot().turns.filter(t => t.role === 'assistant')[1]?.delivery === 'text-only', 'typing is answered with LocAI Voice down');
    const second = c.getSnapshot().turns.filter(t => t.role === 'assistant')[1]!;
    assert.equal(second.delivery, 'text-only', 'shown, not spoken'); assert.equal(h.speaks().filter(x => /typed turn with the voice down/.test(String(x.text))).length, 0, 'nothing was sent to the dead helper');
  } finally { await c.stop('test over'); }
});

await provesAsync({ ...C, id: 'v6889s5.0_1.an_exit_before_the_start_is_over_is_an_error_with_the_line_and_VOICE_EXITED', sourceRef: 'appleSpeechAdapter onVoiceLost (before session.connected)' }, async () => {
  const h = helper(MEMORY_EXIT), events: TaiSessionEvent[] = [];
  const c = new TaiSessionController({ adapters: { [SIMPLE]: () => createAppleSpeechAdapter({ bridge: h.bridge, responder: streamingResponder(), mode: SIMPLE }) }, observe: e => { events.push(e); } });
  try {
    await c.start(SIMPLE, { capture: false }).catch(() => undefined);
    await until(() => events.some(e => e.type === 'error'), 'an error event');
    const err = events.find(e => e.type === 'error') as Extract<TaiSessionEvent, { type: 'error' }>;
    assert.equal(err.code, 'VOICE_EXITED'); assert.equal(err.reason, 'LocAI Voice was stopped by macOS (memory was low: 1.3 GB free)'); assert.equal(err.exit?.cause, 'memory');
    assert.equal(lostEvents(events).length, 0, 'before the start is over it is the start\'s failure, not a lost voice');
    assert.equal(h.launches(), 1, 'it is not started again behind a failed start');
    assert.equal(c.getSnapshot().error?.code, 'VOICE_EXITED'); assert.equal(c.getSnapshot().error?.exit?.cause, 'memory');
  } finally { await c.stop('test over'); }
});


/* ───────────────────────── the profile list is the file's, never a list of this test's ───────────────────────── */
type FileProfile = LocalModelProfile & { modelFolder: string; python: string; prefixCacheMaxGiB?: number; prefixCacheTightGiB?: number };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; stayUpFloorGb: number; profiles: FileProfile[] };
const SIZED = FILE.profiles.filter(p => Number.isFinite(p.memoryGb) && Number.isFinite(p.prefixCacheMaxGiB) && Number.isFinite(p.prefixCacheTightGiB) && p.prefixCacheMaxGiB! > p.prefixCacheTightGiB!);
assert.ok(SIZED.length >= 2, 'every profile in the file states its memory and its two prefix cache ceilings');
assert.equal(SIZED.length, FILE.profiles.length, 'no profile is left unmeasured');
assert.equal(STAY_UP_FLOOR_GB, FILE.stayUpFloorGb, 'the launcher reads the floor from the file');
const FLOOR = FILE.stayUpFloorGb, GIB = 1.073741824, r1 = (x: number) => Math.round(x * 10) / 10;
const loweredBy = (p: FileProfile) => (p.prefixCacheMaxGiB! - p.prefixCacheTightGiB!) * GIB;   // GB given up by lowering the prefix cache
const mb = (gb: number) => Math.round(gb * 1024);

/* ───────────────────────── 3. the launcher checks room before a local model loads ───────────────────────── */
const homes: string[] = [], realHome = process.env.HOME; const children: ChildProcess[] = [], servers: Server[] = [];
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
let home = '';
/** Fake HOME holding each installed profile's (empty) Python and model folder, as the service looks for them. */
const installUnderHome = (profiles: FileProfile[]) => { for (const p of profiles) for (const f of [p.python, join(p.modelFolder, 'config.json')]) { const at = join(home, f.replace(/^~\//, '')); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, '{}'); } };
type Svc = ReturnType<typeof createQwenService>;
async function svcRig(o: { installed?: FileProfile[]; memoryNow?: () => Promise<{ availableMb: number; pressure: string } | null>; freeIdle?: () => Promise<string[]>;
  script?: string; fetchImpl?: typeof fetch; loadTimeoutMs?: number } = {}) {
  home = mkdtempSync(join(tmpdir(), 'locai-s5-home-')); homes.push(home); process.env.HOME = home; installUnderHome(o.installed ?? FILE.profiles);
  const spawned: Array<Record<string, string>> = [];
  const spawnImpl = (_exe: string, _args: string[], opt: { env?: Record<string, string> }) => {
    spawned.push(opt.env ?? {});
    const c = spawn(python, ['-c', o.script ?? 'import time; time.sleep(30)'], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); return c;
  };
  const svc: Svc = createQwenService({ selfRoot: process.cwd(), envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, loadTimeoutMs: o.loadTimeoutMs ?? 5000, autoRestart: false,
    ...(o.memoryNow ? { memoryNow: o.memoryNow } : {}), ...(o.freeIdle ? { freeIdle: o.freeIdle } : {}), ...(o.fetchImpl ? { fetchImpl: o.fetchImpl } : {}) } as never);
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = async (path: string, body?: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return { code: r.status, body: await r.json() as Record<string, any> }; };
  return { svc, spawned, post };
}

try {
  proves({ ...C, id: 'v6889s5.0_1b.roomVerdict_is_pure_and_says_how_short_in_gb', sourceRef: 'locai-qwen-service.mjs roomVerdict' }, () => {
    const p = SIZED[0]!;
    const fits = roomVerdict(p, mb(p.memoryGb! + FLOOR + 3));
    assert.deepEqual([fits.known, fits.fits, fits.floorGb], [true, true, FLOOR]); assert.equal(fits.needGb, r1(p.memoryGb!)); assert.equal(fits.leftGb, r1(FLOOR + 3));
    const short = roomVerdict(p, mb(p.memoryGb! + FLOOR - 1));
    assert.deepEqual([short.known, short.fits], [true, false]); assert.equal(short.shortGb, r1(1)); assert.equal(short.availableGb, r1(p.memoryGb! + FLOOR - 1));
    const exactly = roomVerdict(p, mb(p.memoryGb! + FLOOR)); assert.equal(exactly.fits, true, 'exactly the floor left is enough');
    const lowered = roomVerdict(p, mb(p.memoryGb! + FLOOR - 1), { loweredGiB: p.prefixCacheMaxGiB! - p.prefixCacheTightGiB! });
    assert.equal(lowered.needGb, r1(p.memoryGb! - loweredBy(p)), 'a lowered prefix cache lowers what she needs');
    for (const unknown of [-1, NaN, undefined as unknown as number]) assert.deepEqual([roomVerdict(p, unknown).known, roomVerdict(p, unknown).fits], [false, true], 'a memory not read is "not known": she starts');
    assert.deepEqual([roomVerdict({ ...p, memoryGb: null }, mb(1)).known, roomVerdict({ ...p, memoryGb: null }, mb(1)).fits], [false, true], 'a profile with no measured need is not refused');
  });

  await provesAsync({ ...C, id: 'v6889s5.0_1b.a_profile_that_does_not_fit_is_refused_507_no_room_with_the_numbers_and_nothing_is_spawned', sourceRef: 'locai-qwen-service.mjs roomFor, launch → 507, noteFailedStart(room)' }, async () => {
    for (const p of SIZED) {
      const available = p.memoryGb! - loweredBy(p) + FLOOR - 1;   // short even with the prefix cache lowered
      let freed = 0;
      const { svc, spawned, post } = await svcRig({ memoryNow: async () => ({ availableMb: mb(available), pressure: 'warning' }), freeIdle: async () => { freed++; return []; } });
      const r = await post('/tai/local/launch', { profile: p.key });
      assert.equal(r.code, 507, `${p.key}: ${JSON.stringify(r.body)}`); assert.equal(r.body.code, 'no-room');
      assert.equal(spawned.length, 0, 'nothing was spawned'); assert.equal(freed, 1, 'what is LocAI\'s own was offered first');
      const room = r.body.room as Record<string, number>;
      for (const k of ['needGb', 'availableGb', 'floorGb']) assert.ok(Number.isFinite(room[k]), `${k} is a number`);
      assert.equal(room.floorGb, FLOOR); assert.equal(room.availableGb, r1(available));
      assert.equal(r.body.room.fits, false);
      for (const n of [room.needGb, room.availableGb, room.floorGb]) assert.ok(String(r.body.error).includes(`${n} GB`), `the line names ${n} GB: ${r.body.error}`);
      assert.ok(String(r.body.error).includes(p.label), 'and the model');
      const st = await svc.status(); const f = st.failedStarts[p.key];
      assert.deepEqual([f.step, f.code, f.profile], ['room', 'no-room', p.key]); assert.equal(f.message, r.body.error);
      assert.equal(st.owned, false); svc.shutdown();
    }
  });

  await provesAsync({ ...C, id: 'v6889s5.0_1b.freeing_LocAIs_own_idle_memory_makes_room_and_the_launch_says_so', sourceRef: 'locai-qwen-service.mjs roomFor (freeIdle) → 202 body roomLine' }, async () => {
    const p = SIZED[0]!; let freedYet = false;
    const { svc, spawned, post } = await svcRig({ memoryNow: async () => ({ availableMb: mb(freedYet ? p.memoryGb! + FLOOR + 2 : p.memoryGb! + FLOOR - 1), pressure: 'normal' }), freeIdle: async () => { freedYet = true; return ['document-worker']; } });
    const r = await post('/tai/local/launch', { profile: p.key });
    assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(spawned.length, 1);
    assert.equal(typeof r.body.roomLine, 'string'); assert.deepEqual(r.body.room.freed, ['document-worker']);
    assert.ok(String(r.body.roomLine).includes(p.label) && /document reader/.test(r.body.roomLine), r.body.roomLine);
    assert.equal(spawned[0]!.LOCAI_PREFIX_CACHE_MAX_GIB, undefined, 'her prefix cache keeps its ceiling when freeing was enough');
    assert.equal((await svc.status()).lastRoom.fits, true);
    await post('/tai/local/stop', {}); svc.shutdown();
  });

  await provesAsync({ ...C, id: 'v6889s5.0_1b.when_only_a_lower_prefix_cache_fits_the_worker_starts_with_the_tight_ceiling', sourceRef: 'locai-qwen-service.mjs roomFor (prefixCacheTightGiB) → spawn env LOCAI_PREFIX_CACHE_MAX_GIB' }, async () => {
    for (const p of SIZED) {
      const available = p.memoryGb! - loweredBy(p) + FLOOR + 0.05;   // fits only with her prefix cache lowered
      assert.ok(available < p.memoryGb! + FLOOR, 'the case is one where only the lowering fits');
      const { svc, spawned, post } = await svcRig({ memoryNow: async () => ({ availableMb: mb(available), pressure: 'normal' }), freeIdle: async () => [] });
      const r = await post('/tai/local/launch', { profile: p.key });
      assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(spawned.length, 1);
      assert.equal(spawned[0]!.LOCAI_PREFIX_CACHE_MAX_GIB, String(p.prefixCacheTightGiB), `${p.key}: the lowered ceiling reaches the worker`);
      assert.deepEqual(r.body.room.freed, ['prefix-cache']); assert.equal(r.body.room.prefixCacheGiB, p.prefixCacheTightGiB);
      assert.ok(/kept less of her conversation ready/.test(r.body.roomLine), r.body.roomLine);
      await post('/tai/local/stop', {}); svc.shutdown();
    }
    // a Mac with plenty of room, and one whose memory could not be read, both start her with the profile's own ceiling
    for (const memoryNow of [async () => ({ availableMb: mb(64), pressure: 'normal' }), async () => null, async () => { throw new Error('vm_stat failed'); }]) {
      const p = SIZED[0]!; const { svc, spawned, post } = await svcRig({ memoryNow });
      const r = await post('/tai/local/launch', { profile: p.key }); assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(spawned[0]!.LOCAI_PREFIX_CACHE_MAX_GIB, undefined);
      await post('/tai/local/stop', {}); svc.shutdown();
    }
  });

  /* ───────────────────────── 4. a start that fails says at which step ───────────────────────── */
  await provesAsync({ ...C, id: 'v6889s5.0_2.a_missing_folder_is_step_check_and_a_worker_that_exits_is_step_load', sourceRef: 'locai-qwen-service.mjs noteFailedStart (check, load), workerLine, workerLines (last 20)' }, async () => {
    const p = SIZED[0]!;
    const none = await svcRig({ installed: [] });
    const miss = await none.post('/tai/local/launch', { profile: p.key }); assert.equal(miss.code, 424); assert.equal(miss.body.code, 'missing');
    const f0 = (await none.svc.status()).failedStarts[p.key]; assert.deepEqual([f0.step, f0.code], ['check', 'missing']); assert.equal(f0.label, p.label); none.svc.shutdown();
    // exits before it is ready: 30 stderr lines, the home folder in one of them, then code 3
    const script = 'import sys, os, time\nfor i in range(1, 31):\n    print("line %d %s" % (i, os.environ["HOME"] + "/made-up/model.py"), file=sys.stderr)\nsys.stderr.flush()\ntime.sleep(0.4)\nsys.exit(3)';
    const ex = await svcRig({ script });
    assert.equal((await ex.post('/tai/local/launch', { profile: p.key })).code, 202);
    for (const end = Date.now() + 8000; !(await ex.svc.status()).failedStarts[p.key]; await settle(50)) if (Date.now() > end) throw new Error('no failed start recorded');
    const st = await ex.svc.status(), f = st.failedStarts[p.key];
    assert.deepEqual([f.step, f.code, f.profile], ['load', 'exited', p.key]); assert.match(f.message, /stopped while loading \(code 3\)/);
    assert.ok(f.lines.length <= 20 && f.lines.length >= 10, `at most 20 lines (${f.lines.length})`); assert.ok(st.workerLines.length <= 20);
    assert.ok(f.lines.at(-1).startsWith('line 30 '), 'the last lines are kept, not the first'); assert.ok(!f.lines.some((l: string) => l.includes('line 1 ')), 'the first lines are dropped');
    assert.ok(f.lines.every((l: string) => !l.includes(home)), 'no line holds the home folder'); assert.ok(f.lines.at(-1).includes('~/made-up/model.py'), 'it is written as ~');
    assert.equal(st.state, 'failed'); ex.svc.shutdown();
    assert.equal(workerLine('x'.repeat(500), '/nowhere').length, 300, 'a line is bounded'); assert.equal(workerLine('see /Users/made/up/x', '/Users/made'), 'see ~/up/x');
    // killed by macOS while loading
    const kill = await svcRig({ script: 'import os, signal, time\ntime.sleep(0.3)\nos.kill(os.getpid(), signal.SIGKILL)' });
    await kill.post('/tai/local/launch', { profile: p.key });
    for (const end = Date.now() + 8000; !(await kill.svc.status()).failedStarts[p.key]; await settle(50)) if (Date.now() > end) throw new Error('no failed start recorded');
    const fk = (await kill.svc.status()).failedStarts[p.key]; assert.deepEqual([fk.step, fk.code], ['load', 'killed']); assert.match(fk.message, /stopped by macOS while loading/); kill.svc.shutdown();
  });

  await provesAsync({ ...C, id: 'v6889s5.0_2.a_worker_that_reports_failed_gives_its_step_and_seconds_in_and_ready_clears_it', sourceRef: 'locai-qwen-service.mjs status (health failed → noteFailedStart fromWorker; ready → delete)' }, async () => {
    const p = SIZED[0]!; let health: Record<string, unknown> = {};
    const script = `import json, time\nprint(json.dumps({"protocol": ${JSON.stringify(QWEN_PROTOCOL)}, "port": 41234}), flush=True)\ntime.sleep(30)`;
    const fetchImpl = (async () => new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, ...health }), { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
    const { svc, post } = await svcRig({ script, fetchImpl });
    await post('/tai/local/launch', { profile: p.key });
    const waitFor = async (f: () => Promise<boolean>) => { for (const end = Date.now() + 8000; !(await f()); await settle(30)) if (Date.now() > end) throw new Error('timed out'); };
    health = { state: 'failed', error: { code: 'x', message: 'm', step: 'self-check', secondsIn: 2 } };
    await waitFor(async () => (await svc.status()).failedStarts[p.key] != null);
    const f = (await svc.status()).failedStarts[p.key];
    assert.deepEqual([f.code, f.message, f.step, f.secondsIn], ['x', 'm', 'self-check', 2]);
    assert.equal((await svc.status()).state, 'failed');
    // a step the page does not know is "load"; ready clears the record
    svc.shutdown();
    const second = await svcRig({ script, fetchImpl }); health = { state: 'failed', error: { code: 'y', message: 'n', step: 'made-up-step', secondsIn: 'soon' } };
    await second.post('/tai/local/launch', { profile: p.key });
    await waitFor(async () => (await second.svc.status()).failedStarts[p.key] != null);
    const g = (await second.svc.status()).failedStarts[p.key]; assert.equal(g.step, 'load'); assert.equal(typeof g.secondsIn, 'number');
    health = { state: 'ready' };
    await waitFor(async () => (await second.svc.status()).state === 'ready');
    assert.equal((await second.svc.status()).failedStarts[p.key], undefined, 'ready clears the last failed start'); second.svc.shutdown();
  });

  /* ───────────────────────── 4 (page). the line, the error that carries it, the export ───────────────────────── */
  const SEAT = seatedLocalModel();
  proves({ ...C, id: 'v6889s5.0_2.the_failure_line_names_the_model_the_step_the_seconds_and_the_reason', sourceRef: 'localModels.ts localFailureLine, failedStartOf' }, () => {
    const f = { profile: SEAT.key, label: 'Made Up B', code: 'x', step: 'self-check', message: 'm', secondsIn: 2 };
    const line = localFailureLine(f); assert.match(line, /^Made Up B did not start \(.+, 2 s in\): m$/); assert.ok(!/self-check/.test(line), 'the step is said in words');
    assert.notEqual(localFailureLine({ ...f, step: 'load' }), line, 'each step has its own words'); assert.notEqual(localFailureLine({ ...f, step: 'check' }), localFailureLine({ ...f, step: 'load' }));
    assert.equal(localFailureLine({ ...f, secondsIn: undefined }).includes(' s in'), false, 'no seconds, none said');
    assert.equal(localFailureLine({ profile: SEAT.key, label: undefined, code: 'x', step: 'load', message: 'm' }).startsWith(`${SEAT.label} did not start`), true, 'the profile\'s own label when none is given');
    assert.match(localFailureLine({ ...f, message: '' }), /no reason was given/);
    assert.equal(localFailureLine({ ...f, code: 'no-room', message: 'Made Up B was not started: she needs 6.4 GB.' }), 'Made Up B was not started: she needs 6.4 GB.', 'a no-room line is the launcher\'s own, with the numbers');
    const status = { failedStarts: { [SEAT.key]: { code: 'x', step: 'load', message: 'm', secondsIn: 3, label: 'Made Up B', lines: Array.from({ length: 30 }, (_, i) => `l${i}`).concat([5 as unknown as string]) }, bad: { step: 'load' } } };
    const got = failedStartOf(status, SEAT.key)!; assert.deepEqual([got.code, got.step, got.secondsIn, got.label], ['x', 'load', 3, 'Made Up B']); assert.equal(got.lines!.length, 20, 'the last 20 lines, text only'); assert.equal(got.lines!.at(-1), 'l29');
    assert.equal(failedStartOf(status, 'bad'), null, 'a record with no code is not a record'); assert.equal(failedStartOf(null, SEAT.key), null); assert.equal(failedStartOf({}, SEAT.key), null);
  });

  await provesAsync({ ...C, id: 'v6889s5.0_2.prepare_throws_the_line_with_the_launchers_record_and_the_page_holds_it', sourceRef: 'qwenResponder.ts prepare (failWith) → Error.localStart; localModels.ts noteLocalStart / localStartLineOf' }, async () => {
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    const failedAt = { code: 'x', step: 'self-check', message: 'm', secondsIn: 2, label: SEAT.label, lines: ['last line of hers'] };
    const make = (status: Record<string, unknown>, launch: () => Response) => createQwenResponder({ systemPrompt: 'made-up', pollMs: 1, readyTimeoutMs: 2000,
      fetchImpl: (async (input: RequestInfo | URL) => { const path = String(input); return path.endsWith('/launch') ? launch() : path.endsWith('/status') ? json(status) : json({}); }) as typeof fetch } as never);
    noteLocalStart(SEAT.key, null);
    // a worker that failed while loading
    const a = make({ state: 'failed', failedStarts: { [SEAT.key]: failedAt } }, () => json({ ok: true }, 202));
    const err = await a.prepare!(new AbortController().signal).then(() => null, e => e as Error & { localStart?: Record<string, unknown>; code?: string });
    assert.ok(err, 'prepare throws');
    assert.equal(err!.message, localFailureLine({ profile: SEAT.key, ...failedAt })); assert.match(err!.message, /did not start \(.*2 s in\): m$/);
    assert.deepEqual([err!.localStart?.profile, err!.localStart?.code, err!.localStart?.step, err!.localStart?.secondsIn], [SEAT.key, 'x', 'self-check', 2]); assert.deepEqual(err!.localStart?.lines, ['last line of hers']);
    assert.equal(err!.code, 'LOCAL_START_FAILED');
    assert.deepEqual([localStartLineOf(SEAT.key)?.line, localStartLineOf(SEAT.key)?.failed], [err!.message, true]);
    // a launch the launcher refuses for room: its line, the step "room"
    const roomLine = `${SEAT.label} was not started: she needs 6.4 GB, 2.9 GB is free, and her voice needs 2 GB beside her.`;
    const b = make({ state: 'stopped' }, () => json({ error: roomLine, code: 'no-room', room: {} }, 507));
    const e2 = await b.prepare!(new AbortController().signal).then(() => null, e => e as Error & { localStart?: Record<string, unknown>; code?: string });
    assert.equal(e2!.message, roomLine); assert.equal(e2!.code, 'LOCAL_NO_ROOM'); assert.deepEqual([e2!.localStart?.step, e2!.localStart?.code], ['room', 'no-room']);
    // the room it made is said when she starts (a note, not a failure), and a clean start with no room made leaves no note
    noteLocalStart(SEAT.key, null);
    const identity = { id: SEAT.id, runtime: SEAT.runtime, runtimeVersion: SEAT.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: SEAT.contextTokens ?? 8192, fixture: false, profile: SEAT.key };
    const started = (launchBody: Record<string, unknown>) => make({ state: 'ready', configured: { profile: SEAT.key }, health: { identity } }, () => json(launchBody, 202));
    await started({ ok: true, roomLine: 'LocAI made room.' }).prepare!(new AbortController().signal);
    assert.deepEqual([localStartLineOf(SEAT.key)?.line, localStartLineOf(SEAT.key)?.failed], ['LocAI made room.', false]);
    await started({ ok: true }).prepare!(new AbortController().signal);
    assert.equal(localStartLineOf(SEAT.key), null, 'a start that needed no room leaves no note');
    noteLocalStart(SEAT.key, null); assert.equal(localStartLineOf(SEAT.key), null);
  });

  await provesAsync({ ...C, id: 'v6889s5.0_2.the_session_error_carries_localStart_and_the_export_keeps_voiceLost', sourceRef: 'sessionController.ts connect catch → error.localStart; sessionProtocol TaiSessionErrorV1; transcriptStore taiTranscriptRecord' }, async () => {
    const localStart = { profile: SEAT.key, code: 'x', step: 'self-check', message: 'm', secondsIn: 2, lines: ['a line'] };
    const line = localFailureLine({ ...localStart, label: SEAT.label });
    const h = helper();
    const responder = { ...createFixtureResponder(), async prepare() { throw Object.assign(new Error(line), { code: 'LOCAL_START_FAILED', localStart }); } };
    const c = new TaiSessionController({ adapters: { [SIMPLE]: () => createAppleSpeechAdapter({ bridge: h.bridge, responder, mode: SIMPLE }) } });
    await c.start(SIMPLE, { capture: false }).catch(() => undefined);
    const s = c.getSnapshot();
    assert.equal(s.error?.reason, line); assert.equal(s.error?.code, 'LOCAL_START_FAILED'); assert.deepEqual(s.error?.localStart, localStart);
    const rec = taiTranscriptRecord(s) as any; assert.deepEqual(rec.session.error.localStart, localStart, 'the export carries the failed start');
    assert.equal('voiceLost' in rec.session, false, 'no lost voice, none exported');
  });

  /* ───────────────────────── 5. the readiness walk names the seated profile ───────────────────────── */
  await provesAsync({ ...C, id: 'v6889s5.0_1d.readiness_launches_the_seated_profile_and_waits_for_its_own_ready', sourceRef: 'taiReadiness.ts checkTaiReadiness (seatedLocal, qwenLaunch(profile), mine())' }, async () => {
    let running: string | null = 'made-up-a', loadedB = false; const launches: string[] = []; let clock = 0, statusCallsAfterLaunch = 0;
    const deps = { nativeStatus: async () => ({ apps: { senses: { state: 'ready' }, voice: { state: 'ready' } } }), nativeEnsure: async () => ({ state: 'ready' }), nativeConsent: async () => ({ capabilities: [] }),
      qwenStatus: async () => {
        if (launches.length) statusCallsAfterLaunch++;
        if (launches.length && statusCallsAfterLaunch >= 4) loadedB = true;   // the new worker finishes loading a few polls later
        return { state: loadedB || !launches.length ? 'ready' : 'loading', configured: { pythonExists: true, modelExists: true, profile: launches.length ? 'made-up-b' : running! } };
      },
      qwenLaunch: async (profile: string) => { launches.push(profile); running = profile; },
      seatedLocal: () => ({ key: 'made-up-b', label: 'Made Up B' }), deepIsPcc: () => false,
      appleAvailability: async () => ({ available: true }), prewarmApple: async () => undefined, warmVoice: async () => ({ state: 'ready' }), checkVoice: async () => ({ state: 'ready' }),
      now: () => (clock += 50), sleep: async () => undefined } as unknown as Partial<ReadinessDeps>;
    const rep = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: null, deps, staggerMs: 0 });
    const row = rep.items.find(i => i.id === 'qwen')!;
    assert.deepEqual(launches, ['made-up-b'], 'another profile\'s worker was ready, so hers was launched by name');
    assert.equal(row.label, 'Made Up B (local model)'); assert.equal(row.state, 'ready', row.reason);
    assert.ok(statusCallsAfterLaunch >= 4, 'it did not report ready until a status named her profile ready'); assert.equal(row.started, true);
    // her worker already ready: nothing is launched
    launches.length = 0; statusCallsAfterLaunch = 0; loadedB = true;
    const again = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: null, deps: { ...deps, qwenStatus: async () => ({ state: 'ready', configured: { pythonExists: true, modelExists: true, profile: 'made-up-b' } }) } as never, staggerMs: 0 });
    assert.deepEqual(launches, []); assert.equal(again.items.find(i => i.id === 'qwen')!.state, 'ready');
    // her worker failed: the launcher's own record for her is the reason
    const failed = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: null, staggerMs: 0, deps: { ...deps, qwenStatus: async () => ({ state: 'failed', configured: { pythonExists: true, modelExists: true, profile: 'made-up-b' }, failedStarts: { 'made-up-b': { message: 'Made Up B did not start (loading, 4 s in): made-up reason' } } }) } as never });
    const frow = failed.items.find(i => i.id === 'qwen')!; assert.equal(frow.state, 'unavailable'); assert.match(frow.reason ?? '', /made-up reason/);
    // not needed: the row still carries her name
    const off = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: null, staggerMs: 0, deps: { ...deps, deepIsPcc: () => true } as never });
    assert.equal(off.items.find(i => i.id === 'qwen')!.label, 'Made Up B (local model)'); assert.equal(off.items.find(i => i.id === 'qwen')!.state, 'not-needed');
  });

  /* ───────────────────────── 6. the warm walk ───────────────────────── */
  const deferred = () => { let resolve!: (v: any) => void; const promise = new Promise<any>(r => { resolve = r; }); return { promise, resolve }; };
  await provesAsync({ ...C, id: 'v6889s5.0_1e.warm_walk_runs_voice_then_senses_then_the_model_each_after_the_one_before', sourceRef: 'warmWalk.ts runWarmWalk, warmingLine, warmWalkDone' }, async () => {
    __resetWarmWalkForTests();
    const log: string[] = [], gates = { voice: deferred(), senses: deferred(), model: deferred() };
    const deps: WarmWalkDeps = { voice: async () => { log.push('voice:start'); const r = await gates.voice.promise; log.push('voice:end'); return r; },
      senses: async () => { log.push('senses:start'); const r = await gates.senses.promise; log.push('senses:end'); return r; },
      seatedModel: () => ({ key: 'made-up-b', label: 'Made Up B' }),
      model: async () => { log.push('model:start'); const r = await gates.model.promise; log.push('model:end'); return r; } };
    let doneAt = '';
    const run = runWarmWalk(deps); void warmWalkDone().then(() => { doneAt = log.join(','); });
    await settle(); assert.deepEqual(log, ['voice:start'], 'only the voice has started');
    assert.equal(warmingLine(warmWalkState()), 'Getting ready: her voice, LocAI Senses, Made Up B');
    gates.voice.resolve({ ok: true }); await settle(); assert.deepEqual(log, ['voice:start', 'voice:end', 'senses:start'], 'senses starts after the voice is ready');
    assert.equal(warmingLine(warmWalkState()), 'Getting ready: LocAI Senses, Made Up B');
    gates.senses.resolve({ ok: true }); await settle(); assert.deepEqual(log, ['voice:start', 'voice:end', 'senses:start', 'senses:end', 'model:start'], 'the model loads last');
    assert.equal(warmingLine(warmWalkState()), 'Getting ready: Made Up B'); assert.equal(doneAt, '', 'warmWalkDone has not resolved: the model is still loading');
    gates.model.resolve('ready'); const end = await run; await settle();
    assert.ok(doneAt.endsWith('model:end'), 'warmWalkDone resolved only after the model step'); assert.equal(warmingLine(end), null); assert.equal(warmWalkState().done, true);
    assert.deepEqual(end.order, ['voice', 'senses', 'model']); assert.deepEqual(end.parts, { voice: 'ready', senses: 'ready', model: 'ready' });
    assert.equal(runWarmWalk(deps), run, 'a second call is the first');
  });

  await provesAsync({ ...C, id: 'v6889s5.0_1e.a_failed_part_is_said_and_the_walk_goes_on_and_no_seated_model_is_not_needed', sourceRef: 'warmWalk.ts step (failed, reasons), seatedModel null' }, async () => {
    __resetWarmWalkForTests();
    const log: string[] = [];
    const end = await runWarmWalk({ voice: async () => { log.push('voice'); return { ok: false, reason: 'her voice did not load' }; }, senses: async () => { log.push('senses'); throw new Error('Senses refused'); },
      seatedModel: () => null, model: async () => { log.push('model'); return 'ready'; } });
    assert.deepEqual(log, ['voice', 'senses'], 'the model is never loaded when none is seated');
    assert.deepEqual(end.parts, { voice: 'failed', senses: 'failed', model: 'not-needed' }); assert.equal(end.reasons.voice, 'her voice did not load'); assert.match(end.reasons.senses ?? '', /Senses refused/);
    assert.equal(end.done, true); assert.equal(warmingLine(end), null); await warmWalkDone();
    __resetWarmWalkForTests();
    const failedRead = await runWarmWalk({ voice: async () => ({ ok: true }), senses: async () => ({ ok: true }), seatedModel: () => ({ key: 'k', label: 'Made Up B' }), model: async () => 'failed' });
    assert.equal(failedRead.parts.model, 'failed'); assert.ok(failedRead.reasons.model);
    __resetWarmWalkForTests(); assert.equal(warmWalkState().startedAt, null); assert.equal(warmingLine(warmWalkState()), null, 'before it starts, nothing is warming');
  });

  /* ───────────────────────── 7. no Apple voice stands in for hers ───────────────────────── */
  await provesAsync({ ...C, id: 'v6889s5.0_1e.a_pocket_voice_is_never_stood_in_for_and_the_two_removed_settings_are_not_read_even_if_stored', sourceRef: 'appleSpeechAdapter.ts speechVoiceFields (whenNotReady); ttsPrefs.ts normalize' }, async () => {
    resetTtsPrefsForTests();
    globalThis.localStorage.setItem('locai:tai:voice-engines:v1', JSON.stringify({ appleWhileWarming: true, pocketPreload: 'start', warmWaitMs: 5000, keepReady: true }));
    const { speechVoiceFields } = await import('../../src/utils/tai/appleSpeechAdapter');
    const prefs = loadTtsPrefs() as unknown as Record<string, unknown>;
    assert.equal('appleWhileWarming' in prefs, false); assert.equal('pocketPreload' in prefs, false); assert.equal(prefs.warmWaitMs, 5000, 'the settings that remain are read');
    for (const voice of ['pocket:alba', 'pocket:paul']) { const f = speechVoiceFields(voice, true); assert.equal(f.whenNotReady, 'wait', `${voice}: wait, never "apple"`); assert.equal(f.waitMs, 5000); }
    resetTtsPrefsForTests();
  });

  await provesAsync({ ...C, id: 'v6889s5.0_1e.the_launcher_holds_a_pocket_sentence_that_is_not_ready_as_text_and_no_apple_voice_speaks_it', sourceRef: 'locai-tai-services.mjs speakGeneratedInner (appleAllowed false): ttsHeld, no ttsFallback, no Apple speak' }, async () => {
    const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'missing-voice:vera' });
    try {
      await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'n1', replyId: 'r-n1', voiceId: 'pocket:vera', fallbackVoiceId: 'fixture.voice.ava', text: 'This voice is not installed.', whenNotReady: 'wait', waitMs: 500, firstAudioMs: 500, final: true });
      await untilTts(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'n1'), 'the sentence ended');
      assert.ok(L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 'n1'), 'held as text');
      assert.equal(L.events.find(e => e.type === 'ttsEnded' && e.utteranceId === 'n1')?.held, true);
      assert.ok(!L.events.some(e => e.type === 'ttsFallback'), 'no fallback to Apple');
      assert.ok(!L.events.some(e => e.type === 'ttsStarted' && e.voiceId === 'fixture.voice.ava'), 'the Apple voice never started');
    } finally { await L.close(); }
  });

  await provesAsync({ ...C, id: 'v6889s5.0_1e.no_path_speaks_a_reply_or_a_say_in_an_apple_voice_for_her_pocket_voice', sourceRef: 'sayAloud.ts (no warmOrAppleMs); locai-tai-services.mjs speakGeneratedInner; appleSpeechAdapter.ts speechVoiceFields' }, async () => {
    // a Say whose Pocket voice did not load: unavailable, no speak command of any kind
    const posted: Array<{ path: string; body: any }> = [];
    const bridge = { get: async () => ({ ok: true, status: 200, body: { state: 'running', subscribed: false } }), events: (_cb: unknown, signal: AbortSignal) => new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })),
      post: async (path: string, body?: unknown) => { posted.push({ path, body }); return path === '/tai/pocket/warm' ? { ok: false, status: 500, body: { reason: 'made-up: no model' } } : { ok: true, status: 200, body: {} }; } };
    resetSayForTests();
    const r = await sayAloud('Note written.', { id: 's5', name: 'TIA' }, { bridge: bridge as never, voiceId: () => 'pocket:alba', warmFirst: true });
    assert.deepEqual([r.outcome, r.voiceFailed], ['unavailable', true]); assert.equal(posted.some(x => x.path === '/tai/speech/command' && String(x.body?.cmd).startsWith('speak')), false, 'no speak command of any kind was sent');
    // without warmFirst the sentence goes out as her voice asking to wait, never as an Apple voice
    resetSayForTests(); posted.length = 0;
    await sayAloud('Note written.', { id: 's6', name: 'TIA' }, { bridge: bridge as never, voiceId: () => 'pocket:alba' }).catch(() => undefined);
    const cmds = posted.filter(x => x.path === '/tai/speech/command' && String(x.body?.cmd).startsWith('speak')).map(x => x.body); assert.ok(cmds.length >= 1, 'the sentence was asked for');
    for (const c of cmds) { assert.equal(c.cmd, 'speakGenerated'); assert.equal(c.whenNotReady, 'wait'); assert.equal(c.voiceId, 'pocket:alba'); }
    resetSayForTests();
    // the code: no option, no setting and no launcher branch lets an Apple voice stand in for hers
    const read = (f: string) => readFileSync(f, 'utf8');
    for (const f of ['src/utils/tai/triggers/sayAloud.ts', 'src/components/TaiAppHost.tsx', 'src/utils/tai/ttsPrefs.ts', 'src/components/TaiVoiceDelivery.tsx', 'src/components/TaiPocketVoices.tsx']) assert.doesNotMatch(read(f), /warmOrAppleMs|appleWhileWarming\s*[:=]\s*(true|v\.|on)|HER_VOICE_WAIT_MS/, f);
    const launcher = read('scripts/locai-tai-services.mjs'); assert.match(launcher, /const appleAllowed = false;/);
    assert.equal([...launcher.matchAll(/type: 'ttsFallback'/g)].length, 1, 'the one fallback event left is the retired Qwen-voice id path');
  });

  /* ───────────────────────── 8. the prefix cache's ceiling ───────────────────────── */
  proves({ ...C, id: 'v6889s5.0_6.the_workers_prefix_cache_ceiling_is_the_profiles_the_launchers_lowered_one_bounded_025_to_4', sourceRef: 'scripts/locai-qwen-worker.py prefix_cache_ceiling, PREFIX_CACHE_MAX_GB' }, () => {
    const workerPath = join(process.cwd(), 'scripts/locai-qwen-worker.py');
    const load = `import importlib.util, json\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(workerPath)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\n`;
    const run = (script: string, env: Record<string, string> = {}) => { const r = spawnSync(python, ['-c', load + script], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').at(-1)!); };
    const p = SIZED[0]!;
    const j = run(`print(json.dumps([w.prefix_cache_ceiling({"prefixCacheMaxGiB": 1.5}, {}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 1.5}, {"LOCAI_PREFIX_CACHE_MAX_GIB": "0.5"}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 1.5}, {"LOCAI_PREFIX_CACHE_MAX_GIB": "0.01"}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 1.5}, {"LOCAI_PREFIX_CACHE_MAX_GIB": "99"}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 99}, {}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 0.01}, {}), w.prefix_cache_ceiling({}, {}), w.prefix_cache_ceiling(None, {}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 2}, {"LOCAI_PREFIX_CACHE_MAX_GIB": "not a number"}), w.prefix_cache_ceiling({"prefixCacheMaxGiB": 2}, {"LOCAI_PREFIX_CACHE_MAX_GIB": ""})]))`);
    assert.deepEqual(j, [1.5, 0.5, 0.25, 4, 4, 0.25, 1, 1, 1, 2], 'profile value, env overrides it, both bounded 0.25 to 4; a missing value is 1; a value that is not a number falls to 1; an empty override is none');
    // the worker's own ceiling, for each profile in the file, and under the launcher's lowered one
    for (const q of SIZED) assert.equal(run('print(json.dumps(w.PREFIX_CACHE_MAX_GB))', { LOCAI_LOCAL_MODEL: q.key }), Math.min(4, Math.max(0.25, q.prefixCacheMaxGiB!)), `${q.key}: the profile's own ceiling`);
    assert.equal(run('print(json.dumps(w.PREFIX_CACHE_MAX_GB))', { LOCAI_LOCAL_MODEL: p.key, LOCAI_PREFIX_CACHE_MAX_GIB: String(p.prefixCacheTightGiB) }), p.prefixCacheTightGiB, 'the lowered one the launcher passes');
  });
} finally {
  for (const c of children) { try { c.kill('SIGKILL'); } catch { /* gone */ } }
  for (const s of servers) s.close();
  process.env.HOME = realHome; for (const d of [...homes, ...dirs]) { try { rmSync(d, { recursive: true, force: true }); } catch { /* gone */ } }
}

finishEvidenceSuite('v6.8.8.9 s5 Gate 0: LocAI Voice exit and loss, room before a load, failed starts, warm walk, no Apple voice, prefix cache ceiling');

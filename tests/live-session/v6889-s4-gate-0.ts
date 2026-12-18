import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { readFileSync } from 'node:fs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createFixtureResponder } from '../../src/utils/tai/responder';
import { createAppleSpeechAdapter, VOICE_SLOW_START_LINE, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { replayStarted, replayEnded } from '../../src/utils/tai/telemetry/replayGate';
import { replayRow, failCodeOf } from '../../src/utils/tai/telemetry/replay';
import { registerSpeedScriptHost, runSpeedScript, type SpeedScriptHost, type SpeedScriptTurn } from '../../src/utils/tai/telemetry/speedScript';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import { replayVerdict } from '../../scripts/probe/probes/replay-lib.mjs';
import { lastRun } from '../../scripts/probe/probes/replay.mjs';
import { DEFAULT_VALUES, modelConfigValues, resetModelConfigForTests, saveModelSection } from '../../src/utils/tai/modelConfig';
import { DEFAULT_LOCAL_MODEL } from '../../src/utils/tai/localModels';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.9 s4 Gate 0: a silent replay starts no helper (0.2); a spoken start that misses "ready" asks twice and names the
// failure (0.2); a failed run carries its code to its row and the probe's verdict (0.2); the profile's temperature (0.3).
// The real controller, adapter, typed turn and speed script with a stand-in helper. Made-up data only.
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const SIMPLE = 'qwen-apple' as const;

/** A stand-in LocAI Voice: `readyOn` is the hello (1-based) that answers ready; 0 never answers. */
function helper(readyOn: number) {
  let receive: (e: HelperEvent) => void = () => {}; const commands: any[] = [], posts: string[] = [];
  const result = { ok: true, status: 200, body: {} };
  const bridge: SpeechBridge = { async get() { return result; }, async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; },
    async post(path, body: any) { posts.push(path); if (body) { commands.push(body); if (body.cmd === 'hello' && readyOn > 0 && commands.filter(x => x.cmd === 'hello').length === readyOn) receive({ type: 'ready', transcriberAvailable: true }); } return result; } };
  return { bridge, commands, posts, hellos: () => commands.filter(x => x.cmd === 'hello').length };
}
const controllerFor = (h: ReturnType<typeof helper>) => new TaiSessionController({ adapters: { [SIMPLE]: () => createAppleSpeechAdapter({ bridge: h.bridge, responder: createFixtureResponder(), mode: SIMPLE }) } });
/** The host the app registers (TaiAppHost.tsx): the real typed turn, a capture-less start, a stop between conversations. */
function hostFor(c: TaiSessionController, last: { code?: string }): SpeedScriptHost {
  const starting = { current: false };
  return {
    say: async text => { const o = await submitTypedTurn(c, text, { preferredMode: SIMPLE, starting, start: async mode => { await c.start(mode, { capture: false }); } }); last.code = o.code; return o; },
    replyActive: () => { const s = c.getSnapshot(); return !['idle', 'stopped', 'error'].includes(s.state) && s.activeResponseId != null; },
    endConversation: async () => { await c.stop('test: next conversation'); },
    conversationLive: () => { const s = c.getSnapshot(); return !!s.sessionId && !['idle', 'stopped', 'error'].includes(s.state); },
  };
}
const FAST = { settleMs: 0, restartSettleMs: 0, quietMs: 0, warmReading: () => false, scripted: { open: async () => 'w1', close: async () => undefined } };
const turn = (conversation: string, i: number, text: string): SpeedScriptTurn => ({ id: `${conversation}${i}`, kind: 'replay', part: 'replay', text, conversation });
const TURNS: SpeedScriptTurn[] = [
  turn('a', 1, 'What is a good name for a small blue boat?'), turn('a', 2, 'Make it two words.'), turn('a', 3, 'Thank you.'),
  turn('b', 1, 'Tell me a fact about lighthouses.'), turn('b', 2, 'Is that true everywhere?'),
];
/** Fake `setTimeout` for a case that waits out the helper's 8 s bound twice: each hello arms one; advance it when it is sent. */
async function withReadyClock<T>(h: ReturnType<typeof helper>, fn: () => Promise<T>): Promise<T> {
  mock.timers.enable({ apis: ['setTimeout'] });
  let ticked = 0; const pump = setInterval(() => { if (h.hellos() > ticked) { ticked = h.hellos(); mock.timers.tick(8000); } }, 1);
  try { return await fn(); } finally { clearInterval(pump); mock.timers.reset(); }
}

await provesAsync({ ...C, id: 'v6889s4.silent_two_conversation_replay_finishes_with_a_helper_that_never_says_ready', sourceRef: 'Actual controller, Apple adapter, typedTurn, runSpeedScript; stand-in helper that never answers hello' }, async () => {
  const h = helper(0), c = controllerFor(h), last: { code?: string } = {}, seen: number[] = [];
  registerSpeedScriptHost(hostFor(c, last)); replayStarted({ silent: true });
  try {
    const end = await runSpeedScript({ part: 'replay', turns: TURNS, ...FAST, onProgress: p => { seen.push(p.done); } });
    assert.deepEqual([end.state, end.done, end.total], ['finished', 5, 5], JSON.stringify(end));
    const s = c.getSnapshot();   // the second conversation is ended by the run's last step; its record is the last session kept
    assert.equal(h.commands.filter(x => x.cmd === 'hello').length, 0, 'no hello: the helper was never asked');
    assert.equal(h.posts.includes('/tai/speech/launch'), false, 'no launch');
    assert.equal(h.commands.some(x => x.cmd === 'start'), false, 'no microphone start');
    assert.equal(h.commands.some(x => x.cmd === 'replyEnd' || x.cmd === 'stop') || h.posts.includes('/tai/speech/stop'), false, 'no replyEnd and no stop to the helper');
    assert.equal(last.code, undefined);
    assert.deepEqual(s.voiceStart, { skipped: 'replay-silent' });
  } finally { replayEnded(); registerSpeedScriptHost(null); await c.stop('test over'); }
});

await provesAsync({ ...C, id: 'v6889s4.silent_replay_records_every_reply', sourceRef: 'Actual controller; one conversation read before it ends' }, async () => {
  const h = helper(0), c = controllerFor(h), last: { code?: string } = {};
  const host = hostFor(c, last); let replies = 0, users = 0;
  const base = host.endConversation!; host.endConversation = async () => { const t = c.getSnapshot().turns; replies += t.filter(x => x.role === 'assistant' && x.generatedText).length; users += t.filter(x => x.role === 'user').length; await base(); };
  registerSpeedScriptHost(host); replayStarted({ silent: true });
  try {
    const end = await runSpeedScript({ part: 'replay', turns: TURNS, ...FAST });
    assert.equal(end.state, 'finished');
    assert.equal(users, 5, 'every sentence is a user turn'); assert.equal(replies, 5, 'every sentence has its reply recorded');
    assert.equal(h.hellos(), 0);
  } finally { replayEnded(); registerSpeedScriptHost(null); await c.stop('test over'); }
});

await provesAsync({ ...C, id: 'v6889s4.spoken_start_missing_ready_twice_says_voice_slow_start_to_the_row_and_verdict', sourceRef: 'appleSpeechAdapter ensureHelper; sessionController error code; typedTurn; speedScript; replay.ts replayRow; probes replay.mjs lastRun, replay-lib.mjs replayVerdict' }, async () => {
  // The connect itself: two hellos, then the line and the code.
  const h1 = helper(0), c1 = controllerFor(h1);
  const t0 = Date.now();
  await withReadyClock(h1, async () => { await c1.start(SIMPLE, { capture: false }).catch(() => undefined); });
  const s1 = c1.getSnapshot();
  assert.equal(h1.hellos(), 2, 'exactly two hellos');
  assert.equal(s1.error?.reason, VOICE_SLOW_START_LINE); assert.equal(s1.error?.code, 'VOICE_SLOW_START');
  assert.equal(s1.voiceStart, undefined, 'no start is recorded for a start that failed');
  // The typed turn returns the code.
  const h2 = helper(0), c2 = controllerFor(h2);
  const out = await withReadyClock(h2, () => submitTypedTurn(c2, 'A made-up question', { preferredMode: SIMPLE, starting: { current: false }, start: async m => { await c2.start(m, { capture: false }); } }));
  assert.equal(out.accepted, false); assert.equal(out.code, 'VOICE_SLOW_START'); assert.equal(out.reason, VOICE_SLOW_START_LINE); assert.equal(h2.hellos(), 2);
  // The run fails with the code; its row and the probe's verdict keep it.
  const h3 = helper(0), c3 = controllerFor(h3); registerSpeedScriptHost(hostFor(c3, {}));
  try {
    const end = await withReadyClock(h3, () => runSpeedScript({ part: 'replay', turns: TURNS, ...FAST }));
    assert.deepEqual([end.state, end.done, end.code], ['failed', 0, 'VOICE_SLOW_START']);
    const row = replayRow(1000, end, 2000);
    assert.equal((row as any).failCode, 'VOICE_SLOW_START'); assert.equal(row.state, 'failed');
    const run = lastRun([row]); assert.equal(run?.failCode, 'VOICE_SLOW_START');
    assert.deepEqual(replayVerdict({}, run), { status: 'fail', code: 'RUN_FAILED_VOICE_SLOW_START' });
    const old = { ...row } as any; delete old.failCode;
    assert.deepEqual(replayVerdict({}, lastRun([old])), { status: 'fail', code: 'RUN_FAILED' }, 'an older row reads plain RUN_FAILED');
    assert.equal('failCode' in replayRow(1000, { state: 'finished', done: 5, total: 5 }, 2000), false, 'a run that did not fail has no failCode');
    assert.equal(failCodeOf(undefined), 'UNKNOWN'); assert.equal(failCodeOf('not taken!'), 'NOT_TAKEN_');
  } finally { registerSpeedScriptHost(null); }
  console.log(`  case b ran in ${Date.now() - t0} ms (the 8 s bound is not patched: setTimeout is faked and advanced by 8 s per hello)`);
});

await provesAsync({ ...C, id: 'v6889s4.speed_script_codes_for_no_host_and_a_refused_say', sourceRef: 'speedScript.runSpeedScript code' }, async () => {
  registerSpeedScriptHost(null);
  const none = await runSpeedScript({ part: 'replay', turns: TURNS, ...FAST });
  assert.deepEqual([none.state, none.code], ['failed', 'TIA_NOT_OPEN']);
  registerSpeedScriptHost({ say: async () => ({ accepted: false }), replyActive: () => false });
  try { const r = await runSpeedScript({ part: 'replay', turns: TURNS, ...FAST }); assert.deepEqual([r.state, r.code], ['failed', 'NOT_TAKEN']); } finally { registerSpeedScriptHost(null); }
});

await provesAsync({ ...C, id: 'v6889s4.helper_ready_on_the_second_hello_starts_with_two_tries', sourceRef: 'appleSpeechAdapter ensureHelper; session voiceStart' }, async () => {
  const h = helper(2), c = controllerFor(h);
  try {
    await withReadyClock(h, () => c.start(SIMPLE, { capture: false }));
    const s = c.getSnapshot();
    assert.equal(h.hellos(), 2); assert.equal(s.error, undefined);
    assert.ok(s.voiceStart && 'tries' in s.voiceStart); assert.equal((s.voiceStart as any).tries, 2); assert.equal(typeof (s.voiceStart as any).ms, 'number');
  } finally { await c.stop('test over'); }
  const h1 = helper(1), c1 = controllerFor(h1);
  try { await c1.start(SIMPLE, { capture: false }); assert.equal((c1.getSnapshot().voiceStart as any)?.tries, 1, 'a first-hello ready is one try'); } finally { await c1.stop('test over'); }
});

const PROFILE = (() => { const j = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')); return j.profiles.find((p: { key: string }) => p.key === j.default).sampling as { temperature: number; topP: number }; })();
const key = 'locai.tai.modelConfig.v1';
const record = (values: unknown) => { resetModelConfigForTests(); localStorage.setItem(key, JSON.stringify({ schema: 'locai.tai.modelConfig/1', values, savedAt: 1 })); };

proves({ ...C, id: 'v6889s4.qwen_temperature_follows_the_profile_unless_he_saved_another', sourceRef: 'modelConfig.ts DEFAULT_VALUES, loadModelConfig, saveModelSection' }, () => {
  const p = PROFILE;
  resetModelConfigForTests();
  assert.equal(modelConfigValues().qwen.temperature, p.temperature, 'no record: the profile'); assert.equal(modelConfigValues().qwen.topP, p.topP); assert.equal(DEFAULT_VALUES.qwen.temperature, p.temperature);
  record({ qwen: { temperature: 0.6, topP: 0.95, maxTokens: 512 } });
  assert.deepEqual(modelConfigValues().qwen, { temperature: p.temperature, topP: p.topP, topK: null, maxTokens: 512 }, 'the old carried default reads as not his');
  record({ qwen: { temperature: 0.45, topP: 0.95, maxTokens: 512 } });
  assert.deepEqual(modelConfigValues().qwen, { temperature: 0.45, topP: 0.95, topK: null, maxTokens: 512 }, 'any other saved value is kept (the old `qwen` record is the default model\'s; it has no top-k)');
  record({ qwen: { temperature: 0.6, topP: 0.9, maxTokens: 512 } });
  assert.equal(modelConfigValues().qwen.topP, 0.9, 'a record that differs in one value is his');
  resetModelConfigForTests();
  saveModelSection('apple', { temperature: 0.4, maxTokens: 320, guardrails: 'default' }, 5);
  const saved = JSON.parse(localStorage.getItem(key)!);
  assert.deepEqual(Object.keys(saved.values), ['apple'], 'saving Apple on an empty record writes no Qwen section');
  assert.equal(modelConfigValues().qwen.temperature, p.temperature);
  saveModelSection('qwen', { temperature: 0.2, topP: 0.95, topK: null, maxTokens: 512 }, 6);
  assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem(key)!).values).sort(), ['apple', 'local'], 'v6.8.8.9 s6 (0b.1): the saved sections plus the seated local model\'s own section (`local`, by profile key)');
  assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem(key)!).values.local), [DEFAULT_LOCAL_MODEL.key]);
  resetModelConfigForTests();
});

finishEvidenceSuite('A silent replay starts no helper, a slow spoken start names itself and its code reaches the row and the probe, and the local seat follows its profile temperature; stand-in helper, no Mac claim');

import '../support/setup';
import { strict as assert } from 'node:assert';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createFixtureResponder, type TaiResponder } from '../../src/utils/tai/responder';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { replayStarted, replayEnded, replaySilent, REPLAY_SILENT } from '../../src/utils/tai/telemetry/replayGate';
import { replayRunLine, replayRow, replaySeat } from '../../src/utils/tai/telemetry/replay';
import { LIVE_TOOL_WORDING, toolWordingNow } from '../../src/utils/tai/router/intents';
import { judgeTurn } from '../../scripts/probe/probes/replay-lib.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.9 s3 Gate 0: W1 live for the local seat (0.1); the silent Conversation replay (0.2). Made-up data only.
const until = async (fn: () => boolean) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise(r => setTimeout(r, 2)); assert.ok(fn()); };
function helper() {
  let receive: (e: HelperEvent) => void = () => {}; const commands: any[] = [];
  const result = { ok: true, status: 200, body: {} };
  const bridge: SpeechBridge = { async get() { return result; }, async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; }, async post(_path, body: any) { if (body) { commands.push(body); if (body.cmd === 'hello') receive({ type: 'ready', transcriberAvailable: true }); if (body.cmd === 'voices') receive({ type: 'voices', voices: [{ id: 'native-a', label: 'Installed A' }] }); } return result; } };
  return { bridge, commands, emit: (e: HelperEvent) => receive(e) };
}
/** The fixture responder, reporting a route as every real brain does (the reducer writes `silent` onto an existing route). */
function routedResponder(): TaiResponder {
  const f = createFixtureResponder();
  return { ...f, respond: (text: string, ctx: any) => { ctx?.onRoute?.({ answeredBy: 'apple', reason: 'fixture route' }); return f.respond(text, ctx); } } as TaiResponder;
}
/** One turn through the real adapter and controller; `silent` runs it inside a silent replay. */
async function oneTurn(silent: boolean) {
  const h = helper(), c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge: h.bridge, responder: routedResponder() }) } });
  if (silent) replayStarted({ silent: true });
  try {
    await c.start('apple-local'); await c.say('A question');
    if (silent) { await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'text-only')); await new Promise(r => setTimeout(r, 30)); }
    else await until(() => h.commands.some(x => x.cmd === 'speak'));
    const turn = c.getSnapshot().turns.find(t => t.role === 'assistant');
    return { commands: [...h.commands], turn: turn as any };
  } finally { if (silent) replayEnded(); await c.stop(); }
}
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const spokeCmd = (x: any) => x.cmd === 'speak' || x.cmd === 'speakGenerated';

await provesAsync({ ...C, id: 'v6889s3.silent_run_equals_spoken_run_but_for_speech', sourceRef: 'Actual Apple adapter + shared session controller; stand-in helper bridge' }, async () => {
  const spoken = await oneTurn(false), silent = await oneTurn(true);
  assert.equal(replaySilent(), false, 'the gate is back after replayEnded');
  assert.ok(spoken.commands.some(spokeCmd), 'the spoken run sent a speak command');
  assert.ok(spoken.turn && silent.turn);
  assert.equal(silent.turn.generatedText, spoken.turn.generatedText, 'same generated text');
  assert.equal(silent.commands.filter(spokeCmd).length, 0, 'the silent run sent no speak or speakGenerated command');
  assert.equal(silent.commands.some(x => x.cmd === 'speakAck' || x.cmd === 'ack' || x.cmd === 'playAck'), false, 'no acknowledgment line');
  assert.equal(silent.turn.delivery, 'text-only'); assert.equal(silent.turn.textOnlyReason, REPLAY_SILENT);
  assert.equal(silent.turn.route?.silent, 'replay-silent', "the turn's route says silent");
  assert.notEqual(spoken.turn.delivery, 'text-only'); assert.equal(spoken.turn.route?.silent, undefined);
});

await provesAsync({ ...C, id: 'v6889s3.silent_gate_is_per_run_and_default_off', sourceRef: 'telemetry/replayGate.ts' }, async () => {
  assert.equal(replaySilent(), false); replayStarted(); assert.equal(replaySilent(), false, 'a spoken replay is not silent'); replayEnded();
  replayStarted({ silent: true }); assert.equal(replaySilent(), true); replayEnded(); assert.equal(replaySilent(), false);
});

proves({ ...C, id: 'v6889s3.judge_counts_a_silent_reply_as_heard', sourceRef: 'scripts/probe/probes/replay-lib.mjs judgeTurn (oneReply counts replies heard)' }, () => {
  const turn = { id: 'z1', conversation: 'z', act: 'answer', text: 'A made-up sentence', expect: { oneReply: true } };
  const rec = (route: any, stages: any) => ({ at: 1, text: { prompt: 'A made-up sentence', response: 'A made-up answer.' }, stages, route });
  const oneReply = (r: any) => judgeTurn(turn, [r]).checks.find((c: any) => c.name === 'oneReply');
  assert.equal(oneReply(rec({ silent: 'replay-silent' }, {})).ok, true, 'a silent reply with no first audio is heard');
  assert.equal(oneReply(rec({}, {})).ok, false, 'neither silent nor sounded: no reply was heard');
  assert.equal(oneReply(rec({}, { firstAudioOut: 5 })).ok, true, 'a spoken reply still counts');
});

proves({ ...C, id: 'v6889s3.run_line_and_row_say_silent_or_spoken', sourceRef: 'telemetry/replay.ts replayRunLine, replayRow' }, () => {
  const seat = replaySeat();
  assert.match(replayRunLine('as-is', seat), /· silent · /); assert.doesNotMatch(replayRunLine('as-is', seat), /spoken/);
  assert.match(replayRunLine('as-is', seat, true), /· silent · /);
  assert.match(replayRunLine('as-is', seat, false), /· spoken · /); assert.doesNotMatch(replayRunLine('as-is', seat, false), /silent/);
  const p = { state: 'running', done: 0, total: 30 } as const;
  assert.equal((replayRow(1, p, null, 'as-is', true).metrics as any).silent, 1);
  assert.equal('silent' in replayRow(1, p, null, 'as-is', false).metrics, false); assert.equal('silent' in replayRow(1, p, null, 'as-is').metrics, false);
});

proves({ ...C, id: 'v6889s3.local_seat_wording_is_w1_others_w0', sourceRef: 'router/intents.ts LIVE_TOOL_WORDING, toolWordingNow' }, () => {
  assert.equal(LIVE_TOOL_WORDING.local, 'W1'); assert.equal(LIVE_TOOL_WORDING.pcc, 'W0'); assert.equal(LIVE_TOOL_WORDING.paid, 'W0');
  assert.equal(toolWordingNow('pcc'), 'W0'); assert.equal(toolWordingNow('paid'), 'W0');
});

finishEvidenceSuite('Silent replay proven at the adapter and controller boundary with a stand-in helper; audible speech needs owner Mac acceptance');

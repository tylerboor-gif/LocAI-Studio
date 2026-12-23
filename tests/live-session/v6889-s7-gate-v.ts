import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { HEARTBEAT_MS, HEARTBEAT_TIMEOUT_MS, MAIN_STUCK_MS, SILENCE_KILL_MS, tickLateMs } from '../../scripts/tai-native/heartbeat.mjs';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, launcherSpeechBridge, LATE_JOIN_MS } from '../../src/utils/tai/appleSpeechAdapter';
import { createFixtureResponder } from '../../src/utils/tai/responder';
import { voiceSilenceOf, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiVoiceSilence } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.9 s7 Gate V: silence under 30 s is never a kill and is recorded (V1, V2); a late launcher tick is not the app's silence
// (V1); a restarted LocAI Voice numbers his turns on from the page's next number (V3). The real supervisor against the stand-in
// app, the real adapter against the fixture LocAI Voice behind the real launcher service. Made-up data only.
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 6000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(10); } };
const fast = { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 };
const sup = (extra: Record<string, unknown> = {}) => createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', backoff: fast, helloTimeoutMs: 4000, ...extra });

proves({ ...C, id: 'v6889s7.v1.the_one_bound_for_silence_is_the_stuck_bound_and_the_recorded_silence_stays_3_5_s', sourceRef: 'heartbeat.mjs SILENCE_KILL_MS, HEARTBEAT_TIMEOUT_MS, tickLateMs' }, () => {
  assert.equal(SILENCE_KILL_MS, MAIN_STUCK_MS); assert.equal(SILENCE_KILL_MS, 30_000); assert.equal(HEARTBEAT_TIMEOUT_MS, 3500);
  assert.equal(tickLateMs(1000), 0); assert.equal(tickLateMs(2000), 0, 'exactly two intervals is not late'); assert.equal(tickLateMs(2001), 1001);
  assert.equal(tickLateMs(6000, 1000), 5000); assert.equal(tickLateMs(600, 100), 500); assert.equal(tickLateMs(150, 100), 0);
  assert.equal(tickLateMs(NaN), 0); assert.equal(tickLateMs(undefined as never), 0); assert.equal(tickLateMs(-5000), 0); assert.equal(tickLateMs(1_000_000, HEARTBEAT_MS), 999_000);
});

/* The next four each wait on real time with their own supervisor and stand-in app, so they start now and run while the
   scenarios below do. Each is reported at the end of the file. */
const early = (run: () => Promise<void>) => { const p = run(); p.catch(() => undefined); return () => p; };
const answersLater = early(async () => {
  const s = sup({ fixtureArgs: ['--behave', 'silent-6s'], heartbeatMs: 100, heartbeatTimeoutMs: 1000 });
  const heard: Array<{ app: string; silence: any }> = []; const off = s.onSilence(x => heard.push(x));
  try {
    const pid = (await s.ensure('senses')).pid;
    await until(() => (s.status().apps.senses.silences?.length ?? 0) >= 1, 'its silence is recorded', 12_000);
    const a = s.status().apps.senses;
    assert.equal(a.state, 'ready'); assert.equal(a.pid, pid, 'the same process'); assert.equal(a.exitCount, 0, 'no exit recorded'); assert.equal(a.restarts, 0);
    const sl = a.silences[0]; assert.ok(sl.ms > 5000 && sl.ms < 30_000, `silence ms ${sl.ms}`); assert.equal(typeof sl.at, 'number');
    assert.ok(sl.loopLagMs >= 0); assert.ok(sl.mainLagMs == null || sl.mainLagMs >= 0);
    assert.equal(heard.length, 1, 'the listener was called once'); assert.equal(heard[0]!.app, 'senses'); assert.ok(heard[0]!.silence.ms > 5000);
    off();
  } finally { await s.shutdown(); }
});
const wholeBound = early(async () => {
  const s = sup({ fixtureArgs: ['--behave', 'no-pong'], heartbeatMs: 50, heartbeatTimeoutMs: 100, silenceKillMs: 300 });
  try {
    const pid = (await s.ensure('senses')).pid;
    await until(() => s.status().apps.senses.exitCount >= 1, 'it is ended', 5000);
    const e = s.status().apps.senses.lastExit; assert.equal(e.byHeartbeat, true); assert.notEqual(e.byStuck, true);
    await until(() => s.status().apps.senses.state === 'ready' && s.status().apps.senses.pid !== pid, 'it is restarted', 5000);
    assert.ok(s.status().apps.senses.restarts >= 1);
  } finally { await s.shutdown(); }
});
const underBound = early(async () => {
  const s = sup({ fixtureArgs: ['--behave', 'no-pong'], heartbeatMs: 50, heartbeatTimeoutMs: 100 });   // default silenceKillMs: 30 s
  try {
    const pid = (await s.ensure('senses')).pid;
    await sleep(1500);   // 15 times the recorded bound
    const a = s.status().apps.senses; assert.equal(a.exitCount, 0); assert.equal(a.pid, pid); assert.equal(a.state, 'ready');
  } finally { await s.shutdown(); }
});
const exits = early(async () => {
  const s = sup({ heartbeatMs: 100, heartbeatTimeoutMs: 1000 });
  try {
    const pid = (await s.ensure('senses')).pid;
    s.killForTest('senses');
    await until(() => s.status().apps.senses.state === 'ready' && s.status().apps.senses.pid !== pid, 'restarted', 4000);
    assert.equal(s.status().apps.senses.exitCount >= 1, true); assert.notEqual(s.status().apps.senses.lastExit.byHeartbeat, true, 'a process that exits is not a heartbeat end');
  } finally { await s.shutdown(); }
  const x = sup({ fixtureArgs: ['--behave', 'exit-after-hello'], heartbeatMs: 100 });
  try {
    await x.ensure('senses').catch(() => undefined);
    await until(() => x.status().apps.senses.exitCount >= 1, 'exit recorded', 4000);
    assert.notEqual(x.status().apps.senses.lastExit.byHeartbeat, true);
  } finally { await x.shutdown(); }
});

await provesAsync({ ...C, id: 'v6889s7.v1.a_launcher_tick_5_s_late_ends_nothing_and_its_lateness_is_kept_as_loop_lag', sourceRef: 'supervisor.mjs startHeartbeat (tickLateMs → quietFrom, loopLagMs, maxLoopLagMs); injected now' }, async () => {
  let jump = 0; const real = () => Date.now() + jump;
  const s = sup({ fixtureArgs: ['--behave', 'no-pong'], heartbeatMs: 100, heartbeatTimeoutMs: 1000, silenceKillMs: 3000, now: real });
  try {
    const pid = (await s.ensure('senses')).pid;
    await sleep(250);   // a few ticks, still inside the bound
    assert.equal(s.status().apps.senses.exitCount, 0);
    jump += 5000;       // the launcher's own loop stood still for 5 s: the next tick sees the clock 5 s on
    await sleep(350);
    const a = s.status().apps.senses;
    assert.equal(a.exitCount, 0, 'not ended: the stall was the launcher\'s'); assert.equal(a.pid, pid); assert.equal(a.state, 'ready');
    assert.ok(a.loopLagMs != null && a.loopLagMs >= 4000 && a.loopLagMs <= 6500, `loopLagMs ${a.loopLagMs}`);
    assert.ok(a.maxLoopLagMs >= a.loopLagMs && a.maxLoopLagMs <= 6500, `maxLoopLagMs ${a.maxLoopLagMs}`);
    // and real silence after it still ends the app once the bound passes on the app's own time
    await until(() => s.status().apps.senses.exitCount >= 1, 'a real silence still ends it', 8000);
    assert.equal(s.status().apps.senses.lastExit.byHeartbeat, true);
  } finally { await s.shutdown(); }
});

/* ───────────────────────── V3: a restarted LocAI Voice numbers his turns on ───────────────────────── */
const realFetch = globalThis.fetch;
await provesAsync({ ...C, id: 'v6889s7.v3.a_sentence_spoken_to_a_restarted_voice_is_a_new_turn_and_is_answered_the_first_two_unchanged', sourceRef: 'appleSpeechAdapter turnsNumbered → start turnFrom; locai-tai-services VERBS.start turnFrom; fixture-broker start turnFrom' }, async () => {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' } as Record<string, string>)[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!(await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const commands: any[] = []; let startsAnswered = 0;
  const loopback = ((input: string, init?: RequestInit) => { const cmd = String(input).endsWith('/speech/command') && init?.body ? JSON.parse(String(init.body)) : null; if (cmd) commands.push(cmd); const sent = realFetch(`http://127.0.0.1:${port}${String(input).slice('/launcher'.length)}`, init); return cmd?.cmd === 'start' ? sent.then(r => { if (r.ok) startsAnswered++; return r; }) : sent; }) as typeof fetch;
  const bridge = launcherSpeechBridge(loopback);
  const events: TaiSessionEvent[] = [];
  let skew = 0;   // the adapter's clock, moved on by hand: the late-join window is measured on it
  const pastLateJoin = () => { skew += LATE_JOIN_MS + 300; };   // past the window in which more words are the same sentence (appleSpeechAdapter LATE_JOIN_MS)
  const c = new TaiSessionController({ adapters: { 'qwen-apple': () => createAppleSpeechAdapter({ bridge, responder: createFixtureResponder(), mode: 'qwen-apple', allowFixtureSpeech: true, now: () => Date.now() + skew }) }, observe: e => { events.push(e); } });
  const say = async (text: string) => { assert.equal((await bridge.post('/tai/speech/command', { cmd: 'simulate', text })).ok, true); };
  const users = () => c.getSnapshot().turns.filter(t => t.role === 'user') as Array<{ id: string; text: string; status: string }>;
  const answered = () => c.getSnapshot().turns.filter(t => t.role === 'assistant' && (t as any).delivery !== 'playing' && (t as any).delivery !== 'queued' && (t as any).delivery !== 'generated').length;
  try {
    await c.start('qwen-apple', { voiceId: (await createAppleSpeechAdapter({ bridge }).voices())[0].id });
    await until(() => c.getSnapshot().state === 'listening', 'listening');
    await say('First made up sentence about boats.'); await until(() => users().some(u => u.text.includes('First') && u.status === 'final') && answered() >= 1, 'first answered');
    pastLateJoin();
    await say('Second made up sentence about trains.'); await until(() => users().length === 2 && answered() >= 2, 'second answered', 10_000).catch(e => { throw new Error(`${e.message} :: ${JSON.stringify(c.getSnapshot().turns.map(t => [t.role, (t as any).id, (t as any).text ?? (t as any).generatedText, (t as any).status, (t as any).delivery]))}`); });
    pastLateJoin();
    const before = users().map(u => ({ id: u.id, text: u.text })); assert.equal(before.length, 2);
    const pid = services.tai!.native.supervisor.status().apps.voice.pid;
    services.tai!.native.supervisor.killForTest('voice');
    await until(() => c.getSnapshot().voiceLost?.restart === 'ready' && services.tai!.native.supervisor.status().apps.voice.state === 'ready' && services.tai!.native.supervisor.status().apps.voice.pid !== pid, 'LocAI Voice restarted', 12_000);
    await until(() => startsAnswered >= 2, 'capture started again');
    const starts = commands.filter(x => x.cmd === 'start'); assert.equal(starts[0]!.turnFrom, 1); assert.equal(starts.at(-1)!.turnFrom, 3, 'the page hands over the next number');
    pastLateJoin();
    await say('Third made up sentence about gardens.');
    await until(() => users().length === 3, 'a third user turn', 8000);
    await until(() => answered() >= 3 || c.getSnapshot().turns.some(t => t.role === 'assistant' && /third made up/i.test(String((t as any).generatedText))), 'the third is answered', 10_000);
    const after = users();
    assert.equal(after.length, 3); assert.deepEqual(after.slice(0, 2).map(u => ({ id: u.id, text: u.text })), before, 'the first two are unchanged');
    assert.equal(before.map(u => u.id).includes(after[2]!.id), false, 'the third turn id is not one of the first two'); assert.match(after[2]!.text, /Third made up/);
  } finally { await c.stop('test over'); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

/* ───────────────────────── V2: the silence in the session and the export ───────────────────────── */
proves({ ...C, id: 'v6889s7.v2.voice_silence_of_checks_each_field_and_the_reducer_keeps_the_last_ten', sourceRef: 'sessionProtocol.ts voiceSilenceOf, reduceTaiSession voice.silence; transcriptStore.ts voiceSilences' }, () => {
  const ok = voiceSilenceOf({ at: 1000.4, ms: 5200.6, mainLagMs: 210, loopLagMs: 4800, availableMb: 8123.2, pressure: 'normal' })!;
  assert.deepEqual(ok, { at: 1000, ms: 5201, mainLagMs: 210, loopLagMs: 4800, availableMb: 8123, pressure: 'normal' });
  assert.deepEqual(voiceSilenceOf({ at: 1, ms: 5000 }), { at: 1, ms: 5000, mainLagMs: null, loopLagMs: 0, availableMb: -1, pressure: 'unknown' }, 'missing fields take their stated defaults');
  assert.equal(voiceSilenceOf({ at: 1, ms: 5000, mainLagMs: 'x', loopLagMs: -9 })!.mainLagMs, null); assert.equal(voiceSilenceOf({ at: 1, ms: 5000, loopLagMs: -9 })!.loopLagMs, 0);
  assert.equal(voiceSilenceOf({ at: 1, ms: 5000, pressure: 'x'.repeat(50) })!.pressure.length, 20, 'the pressure word is cut');
  for (const bad of [null, undefined, 5, 'x', {}, { at: 1 }, { ms: 5 }, { at: 'a', ms: 5 }, { at: 1, ms: -1 }, { at: 1, ms: NaN }]) assert.equal(voiceSilenceOf(bad), null, JSON.stringify(bad));
  const base = { version: 1, sessionId: 's', mode: 'qwen-apple', turns: [], epoch: 1 } as unknown as TaiSessionV1;
  let st = base; const mk = (i: number): TaiVoiceSilence => ({ at: i, ms: 4000 + i, mainLagMs: null, loopLagMs: 0, availableMb: 5000, pressure: 'normal' });
  for (let i = 1; i <= 12; i++) st = reduceTaiSession(st, { type: 'voice.silence', epoch: 1, at: i, silence: mk(i) });
  assert.equal(st.voiceSilences!.length, 10); assert.deepEqual(st.voiceSilences!.map(x => x.at), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'the last ten, oldest first');
  assert.equal(st.turns.length, 0, 'nothing else changes'); assert.equal(st.state, base.state);
  assert.equal((taiTranscriptRecord(st) as any).session.voiceSilences.length, 10, 'the export keeps them');
  assert.equal('voiceSilences' in (taiTranscriptRecord(base) as any).session, false, 'none, none in the export');
});

await provesAsync({ ...C, id: 'v6889s7.v1.an_app_silent_for_6_s_then_answering_is_not_ended_and_its_silence_is_recorded', sourceRef: 'supervisor.mjs startHeartbeat (silenceKillMs), pong → noteSilence, onSilence; fixture --behave silent-6s' }, answersLater);
await provesAsync({ ...C, id: 'v6889s7.v1.an_app_silent_for_the_whole_bound_is_ended_as_heartbeat_and_restarted', sourceRef: 'supervisor.mjs startHeartbeat (now − quietFrom > silenceKillMs) → byHeartbeat; fixture --behave no-pong' }, wholeBound);
await provesAsync({ ...C, id: 'v6889s7.v1.silence_past_the_recorded_bound_but_under_the_kill_bound_ends_nothing', sourceRef: 'supervisor.mjs startHeartbeat: heartbeatTimeoutMs no longer kills' }, underBound);
await provesAsync({ ...C, id: 'v6889s7.v1.an_app_that_exits_is_restarted_at_once_as_before', sourceRef: 'supervisor.mjs onClosed; fixture --behave exit-after-hello; killForTest' }, exits);

finishEvidenceSuite('v6.8.8.9 s7 Gate V: silence is a kill only at the one bound and is recorded, a late launcher tick is not silence, a restarted LocAI Voice numbers on');

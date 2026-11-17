// v6.8.7.4 the close (onit-close): the probe runner's repairs (R1 waiting for Ty never counts toward a step's limit, and a
// step that times out takes its question and its waits with it; R2 never silent for 30 s), and the close parts' steps on
// fake records. node --test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, copyFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runModuleProbe, loadProbeList } from './kit.mjs';
import { sanitizeResult } from './receipt.mjs';
import * as K from './probes/onit-close-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = 1_800_000_000_000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mod = (run) => ({ load: async () => ({ run }) });

test('R1: time waiting for Ty never counts toward a step\'s limit', async () => {
  const def = { module: 'x', timeoutSec: 0.3, title: 'A step' };
  const ask = async () => { await wait(700); return 'y'; };   // Ty takes longer than the whole limit to answer
  const r = await runModuleProbe(def, { ask, out: { write: () => undefined } }, mod(async (ctx) => { const a = await ctx.ask('Ready?'); await ctx.sleep(100); return { status: 'pass', code: a === 'y' ? 'ASKED' : 'X', metrics: { waited: Math.round(ctx.waitedForTyMs() / 100) } }; }));
  assert.deepEqual([r.status, r.code], ['pass', 'ASKED'], JSON.stringify(r));
  assert.ok(r.metrics.waited >= 6);
});

test('R1: a step that times out cancels its own question and its own waits, so the terminal is free and nothing of it runs on', async () => {
  const def = { module: 'x', timeoutSec: 0.3, title: 'A step' };
  let loops = 0, questionSignal = null;
  const r = await runModuleProbe(def, { ask: async (_q, o) => { questionSignal = o.signal; return 'y'; }, out: { write: () => undefined } }, mod(async (ctx) => { await ctx.ask('Go?'); for (;;) { loops++; await ctx.sleep(50); } }));
  assert.equal(r.code, 'TIMEOUT');
  assert.equal(questionSignal.aborted, true, 'the question it asked is cancelled with it');
  const at = loops; await wait(200); assert.equal(loops, at, 'its polling stopped');
  // A question still on the screen when the step stops is cancelled: readline's question rejects at once on that signal.
  let pending = null;
  const r2 = await runModuleProbe({ ...def, timeoutSec: 0.25 }, { ask: (_q, o) => { pending = o.signal; return new Promise((_res, rej) => o.signal.addEventListener('abort', () => rej(new Error('cancelled')), { once: true })); }, out: { write: () => undefined } },
    mod(async (ctx) => { await ctx.sleep(400); await ctx.ask('Late question'); return { status: 'pass', code: 'NEVER' }; }));
  assert.equal(r2.code, 'TIMEOUT'); assert.equal(pending, null, 'the step never got to ask after its time was up');
});

test('R2: a silent step says what it is doing at least every 30 s (not while Ty\'s question is on the screen)', async () => {
  const lines = [];
  const def = { module: 'x', timeoutSec: 30, title: 'Heartbeat after sleep: something' };
  await runModuleProbe(def, { out: { write: (t) => lines.push(String(t)) } }, { ...mod(async (ctx) => { ctx.event('waiting for the wake beat'); await wait(260); return { status: 'pass', code: 'OK' }; }), quietSayMs: 100 });
  assert.ok(lines.some((l) => /still working .*waiting for the wake beat/.test(l)), lines.join('|'));
  const quiet = [];
  await runModuleProbe(def, { ask: async () => { await wait(260); return 'y'; }, out: { write: (t) => quiet.push(String(t)) } }, { ...mod(async (ctx) => { await ctx.ask('Q'); return { status: 'pass', code: 'OK' }; }), quietSayMs: 100 });
  assert.equal(quiet.filter((l) => /still working/.test(l)).length, 0, 'never over Ty\'s question');
  assert.equal(K.waitFor.length >= 4, true);
  const said = []; let t = T;
  const w = await K.waitFor({ now: () => t, sleep: async (ms) => { t += ms; }, out: { write: (x) => said.push(x) }, pollMs: 5000 }, 'the beat', 95_000, async () => ({ ok: false }));
  assert.equal(w.ok, false); assert.ok(said.length >= 4, `said at 0, 30, 60 and 90 s: ${said.length}`);
});

/* ── onit-close-jobs ── */
const job = (o = {}) => ({ id: 'job-a1b2', kind: 'handover-note', origin: 'conversation', state: 'done', createdAt: T + 1000, startedAt: T + 5000, endedAt: T + 20_000, delivered: 'spoken', held: 1, ...o });
const rec = (at, o = {}) => ({ turnId: `t${at}`, at, answeredBy: 'apple', stages: { turnStart: at + 10, firstAudioOut: at + 1500, turnEnd: at + 4000 }, outcome: { delivery: 'heard' }, text: { prompt: o.prompt ?? 'What time is it?', response: 'never read' } });
test('onit-close-jobs: done and delivered passes, held or not; a turn that ends the job fails; a waiting job is named by its card\'s reason; counts only', () => {
  const m = K.closeJobsMetrics(job(), [rec(T + 2000)], { since: T });
  assert.deepEqual(K.closeJobsVerdict(m), { status: 'pass', code: 'HELD_RESUMED_AND_SAID' });
  assert.deepEqual([m.jobHeld, m.turnsDuringJob, m.turnsDuringJobAnswered, m.timeAskDuringJob, m.jobMs, m.jobBeforePart], [1, 1, 1, true, 19_000, false]);
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(job({ delivered: 'board' }), [rec(T + 2000)])).code, 'HELD_RESUMED_AND_ON_THE_BOARD');
  assert.deepEqual(K.closeJobsVerdict(K.closeJobsMetrics(job({ held: 0 }), [])), { status: 'pass', code: 'WRITTEN_AND_SAID' }, 'J1: Ty need not talk; a hold is reported, not required');
  assert.deepEqual(K.closeJobsVerdict(K.closeJobsMetrics(job({ state: 'cancelled', why: 'turn-ended', delivered: null }), [rec(T + 2000)])), { status: 'fail', code: 'A_TURN_ENDED_THE_JOB' }, 'C1');
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(job({ state: 'cancelled', why: 'never-mind' }), [rec(T + 2000)])).code, 'CANCELLED_BY_NEVER_MIND');
  const waiting = job({ state: 'queued', endedAt: null, delivered: null, waitReason: 'heavy-job', progress: 'Waiting for “Writing my note for next time” to finish.' });
  const wm = K.closeJobsMetrics(waiting, [], { reasons: ['heavy-job', 'heavy-job'], ownPassRunningAtStart: true, checks: 13 });
  assert.deepEqual(K.closeJobsVerdict(wm, waiting), { status: 'fail', code: 'STILL_WAITING_FOR_ANOTHER_JOB' }, 'J1: named by the reason on its card');
  assert.deepEqual([wm.waitedForAnotherJob, wm.waitedWhileYouTalk, wm.ownPassRunningAtStart, wm.checks], [true, false, true, 13]);
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(job({ state: 'queued', endedAt: null }), []), job({ state: 'queued' })).code, 'STILL_WAITING_NO_REASON_GIVEN');
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(job({ state: 'queued', endedAt: null }), []), job({ state: 'queued', waitReason: 'turn' })).code, 'STILL_WAITING_WHILE_YOU_TALK');
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(job({ state: 'running', endedAt: null }), [])).code, 'STILL_WRITING_AFTER_THREE_MINUTES');
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(job({ delivered: null }), [rec(T + 2000)])).code, 'RESULT_NOT_DELIVERED');
  assert.equal(K.closeJobsVerdict(K.closeJobsMetrics(null, [rec(T + 2000)])).code, 'NO_REWRITE_JOB_FOUND');
  assert.equal(K.pickNoteJob([job({ origin: 'heartbeat' })], T), null, 'TAI\'s own note is not the one Ty asked for');
  assert.equal(K.pickNoteJob([job({ createdAt: T - 60_000, state: 'queued' })], T)?.state, 'queued', 'J1: a "Rewrite now" still waiting from before the part is seen');
  assert.equal(K.pickNoteJob([job({ createdAt: T - 60_000 })], T), null, 'a finished one from before is not');
  assert.equal(K.cardLine(waiting), 'Waiting · Waiting for “Writing my note for next time” to finish.');
  assert.doesNotMatch(JSON.stringify(wm), /never read|What time|Writing my note/);
});

test('onit-close-jobs: one y, a line every 15 s with the job\'s state and its card, never more than three minutes', async () => {
  let t = T, asks = 0; const lines = [];
  const rows = (at) => {
    const own = { id: 'job-own1', kind: 'handover-note', origin: 'heartbeat', title: 'Writing my note for next time', heavy: true, createdAt: T - 90_000, state: 'running', progress: 'Waiting until the Mac is idle.' };
    if (at < T + 10_000) return [own];
    const mine = { id: 'job-mine', kind: 'handover-note', origin: 'conversation', title: 'Writing my note for next time', heavy: true, createdAt: T + 10_000, state: 'queued', waitReason: 'heavy-job', progress: 'Waiting for “Writing my note for next time” to finish.' };
    return [own, mine];
  };
  const fetchImpl = async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes('/tai/activity/jobs') ? { jobs: rows(t) } : String(url).includes('/tai/telemetry/turns') ? { turns: [] } : {}) });
  const ctx = { now: () => t, sleep: async (ms) => { t += ms; }, out: { write: (x) => lines.push(String(x)) }, silent: true, fetchImpl, ask: async () => { asks++; t += 20_000; return 'y'; } };
  const r = await K.closeJobsStep(ctx);
  assert.deepEqual([r.status, r.code], ['fail', 'STILL_WAITING_FOR_ANOTHER_JOB']);
  assert.equal(asks, 1);
  const checks = lines.filter((l) => /^\[\d+ s\]/.test(l));
  assert.equal(checks.length, 13, `0, 15, … 180 s: ${checks.length}`);
  assert.ok(r.metrics.waitedMs <= K.JOBS_LIMIT_MS, 'never more than three minutes after the y');
  assert.match(checks[0], /^\[0 s\] Writing my note for next time: Waiting · Waiting for “Writing my note for next time” to finish\.  \(state queued, waiting: heavy-job\)/);
  assert.match(lines.join('\n'), /running now: Writing my note for next time \(Working · Waiting until the Mac is idle\.\)/);
  assert.equal(r.metrics.ownPassRunningAtStart, true);
});

/* ── onit-close-heartbeat ── */
const st = (o = {}) => ({ heartbeat: { lastBeatAt: T, lastReason: 'timer', beats: 9, ...(o.heartbeat ?? {}) }, mailMarker: null, loops: [], dismissals: {}, board: o.board ?? [], counts: { beatsStartUp: 1, beatsWake: 0, beatsTimer: 3, spoke: 0, boarded: 0, droppedByStop: 0, notificationsShown: 0, notificationsOpened: 0, ...(o.counts ?? {}) } });
const fetchSeq = (states) => { let i = 0; return async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes('/tai/standing/state') ? states[Math.min(i++, states.length - 1)] : {}) }); };
const hctx = (states, extra = {}) => { let t = T; return { now: () => t, sleep: async (ms) => { t += ms; }, out: { write: () => undefined }, silent: true, ask: async () => 'y', fetchImpl: fetchSeq(states), pollMs: 1000, ...extra }; };
test('onit-close-heartbeat: start-up beat counted and last (C4); the Say spoken and counted (R3); a wake beat with its gap (C3)', async () => {
  K.resetCloseForTests();
  const before = st(), after = st({ counts: { beatsStartUp: 2 }, heartbeat: { lastReason: 'start-up' } });
  const s = await K.closeStartStep(hctx([before, before, before, after]));
  assert.deepEqual([s.status, s.code, s.metrics.startUpBeatsRose, s.metrics.lastReasonStartUp], ['pass', 'START_UP_BEAT_SEEN', 1, true]);
  K.resetCloseForTests();
  const stale = st({ counts: { beatsStartUp: 2 }, heartbeat: { lastReason: 'timer' } });
  assert.equal((await K.closeStartStep(hctx([before, before, stale]))).code, 'LAST_BEAT_REASON_NOT_START_UP');
  const said = st({ counts: { beatsStartUp: 2, spoke: 1 }, board: [{ id: 'b', at: T, kind: 'notice', text: 'Stretch', why: 'TAI said this: you set it' }] });
  const sp = await K.closeSpeakStep(hctx([before, said]));
  assert.deepEqual([sp.status, sp.code, sp.metrics.setByTyRose], ['pass', 'SAY_AUTOMATION_SPOKEN_AND_COUNTED', 1]);
  assert.doesNotMatch(JSON.stringify(sp), /Stretch/, 'the Say\'s words never reach a result');
  assert.equal((await K.closeSpeakStep(hctx([before], { speakByMs: 0 }))).code, 'SAY_AUTOMATION_NOT_COUNTED');
  const woke = st({ counts: { beatsWake: 1 }, heartbeat: { lastReason: 'wake', gapMs: 168_000 } });
  const w = await K.closeWakeStep(hctx([before, before, woke]));
  assert.deepEqual([w.status, w.code, w.metrics.wakeGapMs], ['pass', 'WAKE_BEAT_SEEN', 168_000]);
  const none = await K.closeWakeStep(hctx([before], { wakeWaitMs: 5000 }));
  assert.deepEqual([none.status, none.code, none.metrics.anyBeatRose], ['fail', 'WAKE_BEAT_NOT_SEEN', false]);
});

/* ── onit-close-week: one on-device fm call ── */
test('C6: one on-device fm call on LocAI\'s own sentence; report only; never the private cloud', async () => {
  const calls = [];
  const r = await K.fmOnDeviceStep({ fmRun: async (cmd, args) => { calls.push([cmd, ...args]); return { ms: 1800, code: 0, chars: 31 }; } });
  assert.deepEqual([r.status, r.code, r.metrics.calls, calls.length], ['pass', 'ON_DEVICE_ANSWERED', 1, 1]);
  assert.deepEqual(calls[0], ['fm', 'respond', K.FM_SENTENCE]); assert.ok(!calls[0].includes('pcc'), 'no --model pcc');
  const bad = await K.fmOnDeviceStep({ fmRun: async () => ({ ms: 40, code: 1, chars: 0, stderrFirst: 'The model is not available.' }) });
  assert.deepEqual([bad.status, bad.code, bad.detail.stderr], ['not-run', 'FM_DID_NOT_ANSWER', 'The model is not available.']);
  assert.equal(sanitizeResult('onit-close-fm', bad, { allowDetail: true }).code, 'FM_DID_NOT_ANSWER');
  assert.equal((await K.fmOnDeviceStep({ fmRun: async () => ({ ms: 2, code: 'ENOENT', chars: 0 }) })).code, 'FM_NOT_FOUND');
  assert.equal((await K.fmOnDeviceStep({ platform: 'linux' })).code, 'PLATFORM');
});

test('onit-close: four stages, thin step files, honest titles, only the corrected parts and the week', () => {
  const { list } = loadProbeList(ROOT);
  assert.deepEqual(Object.keys(list.stages).filter((s) => s.startsWith('onit-close')), ['onit-close-speed', 'onit-close-jobs', 'onit-close-heartbeat', 'onit-close-week']);
  for (const [id, p] of Object.entries(list.probes).filter(([id]) => id.startsWith('onit-close-'))) {
    assert.ok(readFileSync(join(ROOT, p.module), 'utf8').includes('onit-close-lib.mjs'), `${id} is a thin step file`);
    assert.match(p.title, /\babout\b|no new action|under a minute|report only/i, `${id}: the title says how long`);
  }
  assert.ok(!list.stages['onit-close-heartbeat'].includes('onit-b-heartbeat-mail'), 'R5: Mail is left out of the close');
  assert.ok(list.stages['onit-close-week'].includes('onit-close-fm') && !list.stages['onit-close-week'].includes('onit-a-pcc'), 'C6');
  assert.ok(!list.stages['onit-close-jobs'].some((id) => /lookup|web/.test(id)), 'no web lookup');
});

test('onit-close-speed: the thinking-only script is the speed part\'s light and thinking sentences', () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-close-'));
  try {
    mkdirSync(join(root, 'scripts', 'probe'), { recursive: true }); copyFileSync(join(ROOT, 'scripts', 'probe', 'onit-script.json'), join(root, 'scripts', 'probe', 'onit-script.json'));
    const s = K.thinkingScript(root);
    assert.equal(s.length, 10); assert.deepEqual([...new Set(s.map((t) => t.kind))].sort(), ['light', 'thinking']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

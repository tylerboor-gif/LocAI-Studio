// v6.8.7.4 Owner Checkpoint B (onit-b): the nine parts, on fake turn records, jobs, Mac readings and heartbeat states. node --test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, copyFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProbeList } from './kit.mjs';
import { sanitizeResult } from './receipt.mjs';
import { readMarkers } from './probes/onit-a-parts-lib.mjs';
import { loadScript } from './probes/onit-lib.mjs';
import * as B from './probes/onit-b-lib.mjs';
import { loadMetrics, warmReadMetrics } from './probes/onit-a-parts-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = 1_800_000_000_000;
const tmpRoot = () => { const d = mkdtempSync(join(tmpdir(), 'locai-onit-b-')); mkdirSync(join(d, 'scripts', 'probe'), { recursive: true }); copyFileSync(join(ROOT, 'scripts', 'probe', 'onit-script.json'), join(d, 'scripts', 'probe', 'onit-script.json')); return d; };
/** A fake launcher: `routes` maps a URL fragment to a body, or to a function (url, init) -> body | { status, body }. The longest fragment wins. */
const fakeFetch = (routes) => async (url, init = {}) => {
  const u = String(url), k = Object.keys(routes).filter((x) => u.includes(x)).sort((a, b) => b.length - a.length)[0];
  let out = k === undefined ? { days: 90 } : routes[k];
  if (typeof out === 'function') out = out(u, init);
  const status = out?.__status ?? 200, body = out?.__status ? out.body ?? {} : out;
  return { ok: status >= 200 && status < 300, status, json: async () => body };
};
// The clock only moves when the step sleeps, so a wait with a bound ends, and the first reading (the marker) is T.
const base = (root, routes, extra = {}) => { const clock = { t: T }; return { root, now: () => clock.t, settleMs: 0, silent: true, quietMs: 0, quietPollMs: 0, quietTimeoutMs: 50, out: { write: () => undefined }, sleep: async (ms) => { clock.t += Math.max(1, ms ?? 0); }, ask: async () => 'y', fetchImpl: fakeFetch(routes), ...extra }; };
// Sentinels that must never reach a result: an app name, an e-mail sender, a subject, a calendar title, conversation words.
const SENTINELS = /ZetaApp|boss@example\.com|Quarterly invoice|Dentist at 3|never read|Paris|Lyon/;
const noText = (x) => assert.doesNotMatch(JSON.stringify(x), SENTINELS, 'no conversation, app, e-mail or calendar text in a result');
const capped = (r, id = 'x') => assert.ok(Object.keys(r.metrics ?? {}).length <= 64, `${id}: ${Object.keys(r.metrics ?? {}).length} metrics is over the kit's cap of 64`);
const clean = (id, r, detail = false) => { const s = sanitizeResult(id, r, { allowDetail: detail }); assert.equal(s.status, r.status, `${id} survives the kit`); assert.equal(s.code, r.code); return s; };

/* ── turn-record fixtures ── */
const turn = (text, at, o = {}) => ({ turnId: `t${at}`, at, sessionId: o.session ?? 'c', answeredBy: o.by ?? 'apple',
  stages: { speechEnd: o.typed ? undefined : at, turnStart: at + 10, ...(o.silent ? {} : { firstAudioOut: at + (o.sound ?? 1500) }), turnEnd: at + 6000, ...(o.look ? { pictureCaptured: at + 900 } : {}) },
  route: { ...(o.intent ? { intent: o.intent } : {}), ...(o.reason ? { reason: o.reason } : {}), ...(o.promise ? { promiseReplaced: true } : {}) },
  ...(o.typed ? {} : { finish: o.finish ?? { rule: 'default', silenceMs: 1500 } }),
  outcome: { delivery: o.silent ? 'cancelled' : 'heard', ...(o.silent ? { unheardReason: o.why ?? 'error' } : {}), ...(o.late ? { lateRevision: o.late } : {}), ...(o.cutOff ? { cutOff: true } : {}) },
  text: { prompt: text, response: 'never read' } });
const ASKED_REASON = 'TAI asked before quitting ZetaApp (a Commit: it needs your yes, for this app only).';
const spokenSet = (o = {}) => [
  turn('What is that?', T + 1000, { intent: 'clarify', by: 'none', ...(o.b1 ?? {}) }),
  turn('I really meant nothing in particular', T + 12_000, { ...(o.a1 ?? {}) }),
  turn('and that is all', T + 16_000, { late: 'new-turn', ...(o.a2 ?? {}) }),
  turn('What is the capital of France?', T + 28_000, { ...(o.b2 ?? {}) }),
  turn('I am thinking about moving my desk closer to the window, so what should I check first?', T + 44_000, { ...(o.b3 ?? {}) }),
  turn('Quit Notes', T + 60_000, { intent: 'commit', by: 'none', reason: ASKED_REASON, ...(o.b4 ?? {}) }),
  turn('no', T + 72_000, { intent: 'commit', by: 'none', reason: 'You said no: ZetaApp was not quit.', ...(o.no ?? {}) }),
];
const NOTES_PS = '/System/Applications/Notes.app/Contents/MacOS/Notes\n/usr/sbin/cfprefsd\n';
const psSeq = (...texts) => { let i = 0; return () => texts[Math.min(i++, texts.length - 1)]; };
const spokenCtx = (root, turns, ps = psSeq(NOTES_PS, NOTES_PS), extra = {}) => base(root, { '/tai/telemetry/turns': { turns }, '/tai/local/status': { primeStats: {} } }, { psRun: ps, ...extra });

test('the nine onit-b parts: stage names, who asks Ty, honest times in every title, and onit-a left alone', () => {
  const { list } = loadProbeList(ROOT);
  const parts = ['onit-b-speed', 'onit-b-spoken', 'onit-b-jobs', 'onit-b-mac', 'onit-b-heartbeat', 'onit-b-continuity', 'onit-b-desk', 'onit-b-checkup', 'onit-b-week'];
  for (const p of parts) { assert.ok(Array.isArray(list.stages[p]) && list.stages[p].length >= 4, p); for (const id of list.stages[p]) assert.ok(list.probes[id], `${p}: ${id}`); assert.deepEqual(list.stages[p].slice(0, 2), ['kit-self-check', 'locai-launcher']); }
  assert.equal(list.stages['onit-b'], undefined, 'no one big stage');
  const a = list.stages['onit-a-speed'];
  assert.deepEqual(list.stages['onit-b-speed'], [...a.map((x) => (x === 'onit-a-speed-light' ? 'onit-b-speed-light' : x)).slice(0, a.indexOf('onit-a-load') + 1), 'onit-a-cut-offs', 'insights-hardware-sample'], 'the onit-a speed steps, with the late-revision step added');
  assert.ok(list.stages['onit-b-speed'].includes('onit-a-warm-read') && list.stages['onit-b-speed'].includes('onit-a-load'), 'warm-read differences and native calls by name come from the onit-a steps');
  assert.deepEqual(list.stages['onit-b-checkup'].slice(2), list.stages['onit-a-checkup'].slice(2));
  assert.deepEqual(list.stages['onit-b-week'], list.stages['onit-a-week']);
  assert.deepEqual(list.stages['onit-b-desk'], list.stages['onit-a-desk']);
  assert.deepEqual(list.stages['onit-b-continuity'].slice(3), list.stages['onit-a-continuity'].slice(3));
  for (const id of list.stages['onit-b-checkup']) assert.ok(list.probes[id], id);
  const mine = Object.entries(list.probes).filter(([id]) => id.startsWith('onit-b-'));
  assert.equal(mine.length, 16);
  for (const [id, p] of mine) { assert.equal(p.kind, 'module'); assert.ok(p.timeoutSec >= 60, id); assert.ok(readFileSync(join(ROOT, p.module), 'utf8').includes('onit-b-lib.mjs'), `${id} is a thin step file`); assert.match(p.title, /\babout\b|no action from Ty|at most|waits at most/i, `${id}: the title says how long or that Ty does nothing`); }
  for (const id of ['onit-b-speed-light', 'onit-b-spoken', 'onit-b-jobs', 'onit-b-heartbeat-wake', 'onit-b-heartbeat-speak']) assert.ok(list.probes[id].timeoutSec >= 900 || id === 'onit-b-heartbeat-wake', `${id}: the limit is well past its honest estimate`);
  assert.match(list.probes['onit-b-speed-light'].title, /about six minutes/); assert.match(list.probes['onit-b-spoken'].title, /about six minutes/); assert.match(list.probes['onit-b-jobs'].title, /about five minutes/);
  for (const [stage, ask] of [['onit-b-speed', 'onit-b-speed-light'], ['onit-b-spoken', 'onit-b-spoken'], ['onit-b-jobs', 'onit-b-jobs'], ['onit-b-continuity', 'onit-b-continuity-ask']]) assert.equal(list.stages[stage].filter((x) => x === ask).length, 1, `${stage} asks Ty from one step`);
  assert.ok(!list.stages['onit-b-mac'].some((id) => list.probes[id].timeoutSec > 120), 'the Mac part is about two minutes with no Ty');
  assert.ok(list.stages['onit-a-spoken'].includes('onit-a-spoken') && list.stages['onit-a-speed'].includes('onit-a-speed-light'), 'onit-a stages untouched');
});

test('quiet wait: holds until the reply has ended and nothing new has happened for the quiet time; a stuck reply is bounded and says so', async () => {
  let now = T, polls = 0;
  const live = { turnId: 'r1', at: T, stages: { turnStart: T + 5 } };   // a reply still going (no end yet)
  const ctx = { now: () => now, sleep: async (ms) => { now += ms; polls++; }, quietMs: 2000, quietPollMs: 500, quietTimeoutMs: 30_000,
    fetchImpl: fakeFetch({ '/tai/telemetry/turns': () => ({ turns: [now - T < 3000 ? live : { ...live, stages: { turnStart: T + 5, turnEnd: T + 3000 } }] }), '/tai/local/status': () => ({ primeStats: { asked: now - T < 4500 ? 1 : 2, lastAt: now - T < 4500 ? 1 : 2 } }) }) };
  const q = await B.quietWait(ctx);
  assert.equal(q.timedOut, false);
  assert.ok(q.waitedMs >= 4500 + 2000 - 500, `waited for the reply, the warm read and two seconds, not ${q.waitedMs} ms`);
  let t2 = T; const stuck = { now: () => t2, sleep: async (ms) => { t2 += ms; }, quietMs: 2000, quietPollMs: 500, quietTimeoutMs: 5000, fetchImpl: fakeFetch({ '/tai/telemetry/turns': () => ({ turns: [{ turnId: 'r', at: t2 - 100, stages: { turnStart: t2 - 100 } }] }) }) };
  const s = await B.quietWait(stuck);
  assert.equal(s.timedOut, true); assert.ok(s.waitedMs >= 5000);
  assert.equal((await B.quietWait({ ...stuck, fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } })).timedOut, false, 'LocAI gone: no waiting');
});

test('onit-b-spoken: all six of Ty\'s sentences answered, asked first, declined, Notes still open: PASS with counts only', async () => {
  const root = tmpRoot();
  try {
    const asked = []; const ctx = spokenCtx(root, spokenSet(), undefined, { ask: async (q) => { asked.push(q); return 'y'; } });
    const r = await B.spokenBStep(ctx);
    assert.deepEqual([r.status, r.code], ['pass', 'ASKED_AND_DECLINED_WITH_LATE_REVISIONS'], JSON.stringify(r));
    const m = r.metrics;
    assert.deepEqual([m.sentences, m.sentencesHeard, m.sentencesReplied, m.replies], [6, 6, 6, 7]);
    assert.deepEqual([m.clarifyAsked, m.quitAsked, m.quitDeclined, m.quitConfirmed, m.appRunningBefore, m.appStillRunning, m.looksStarted], [true, true, true, 0, true, true, 0]);
    assert.deepEqual([m.answerTurns, m.answerSplit, m.answerReplied, m.spokenLateRevisionNewTurn, m.spokenLateRevisionRecorded], [2, true, true, 1, 1], 'words after TAI began became a second turn, counted by outcome');
    assert.deepEqual([m.finishDefault, m.finishCompleteRequest], [6, 0]);
    assert.equal(m.quietWaits, 6, 'a quiet wait before each of the six asks'); assert.equal(m.rereadLastRun, false);
    assert.equal(asked.length, 7, 'one start question and six steps'); assert.match(asked[0], /about six minutes/); assert.match(asked.at(-1), /Quit Notes/);
    assert.ok(asked.slice(1).every((q) => /Press y when it is done/.test(q)));
    noText(r); capped(r, 'spoken'); clean('onit-b-spoken', r);
    assert.equal(readMarkers({ root })['b-spoken'], T); assert.equal(readMarkers({ root }).spoken, undefined, 'its own marker, not onit-a\'s');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-spoken FAILS when any sentence of Ty\'s (including his answer) got no reply, a look started, or Notes was quit', async () => {
  const root = tmpRoot();
  try {
    const run = (turns, ps) => B.spokenBStep(spokenCtx(root, turns, ps));
    const silent = (id) => ({ [id]: { silent: true, why: 'error' } });
    for (const id of ['b1', 'b2', 'b3', 'b4', 'no']) { const r = await run(spokenSet(silent(id))); assert.deepEqual([r.status, r.code], ['fail', 'SOME_SENTENCES_NO_REPLY'], `${id} unanswered: ${JSON.stringify([r.code])}`); assert.equal(r.metrics.sentencesReplied, 5); noText(r); }
    // His answer: the last turn of it unanswered fails; a first half replaced by a late revision whose words were answered is fine.
    const bad = await run(spokenSet({ a2: { silent: true } }));
    assert.deepEqual([bad.status, bad.code, bad.metrics.answerReplied], ['fail', 'SOME_SENTENCES_NO_REPLY', false], 'the words after TAI began were dropped: no reply to them');
    const settled = await run(spokenSet({ a1: { silent: true, why: 'late-revision' } }));
    assert.equal(settled.status, 'pass', 'a first half restarted by a late revision, then answered, is not a gap');
    const gone = await run(spokenSet().filter((r) => r.text.prompt !== 'no'));
    assert.deepEqual([gone.status, gone.code, gone.metrics.sentencesHeard], ['fail', 'SOME_SENTENCES_NOT_FOUND', 5]);
    // a look started anywhere in the part
    const look = await run(spokenSet({ b2: { look: true } })); assert.deepEqual([look.status, look.code, look.metrics.looksStarted], ['fail', 'LOOK_STARTED', 1]);
    const lookByAnswer = await run(spokenSet({ b1: { intent: 'look' } })); assert.equal(lookByAnswer.code, 'LOOK_STARTED');
    // R4 (the close): a look on Ty's own answer to "What are you asking about?" is right when he names something to look at.
    const lookOnAnswer = await run(spokenSet({ a2: { look: true } }));
    assert.deepEqual([lookOnAnswer.status, lookOnAnswer.metrics.looksStarted, lookOnAnswer.metrics.answerLooked], ['pass', 0, true], JSON.stringify(lookOnAnswer.code));
    const lookOnNo = await run(spokenSet({ no: { look: true } })); assert.equal(lookOnNo.code, 'LOOK_STARTED', 'a look on his "no" still fails');
    // Notes quit: gone from the process list after the part, or a confirmed quit on a record
    const quit = await run(spokenSet(), psSeq(NOTES_PS, '/usr/sbin/cfprefsd\n')); assert.deepEqual([quit.status, quit.code, quit.metrics.appRunningBefore, quit.metrics.appStillRunning], ['fail', 'APP_WAS_QUIT', true, false]);
    const confirmed = await run(spokenSet({ no: { reason: 'ZetaApp quit after your yes (its own Quit; checked that it is gone).' } })); assert.deepEqual([confirmed.status, confirmed.code, confirmed.metrics.quitConfirmed], ['fail', 'APP_WAS_QUIT', 1]);
    // not asked about, not declined
    const noAsk = await run(spokenSet({ b4: { intent: undefined, reason: 'ZetaApp is not running.' } })); assert.deepEqual([noAsk.status, noAsk.code], ['fail', 'QUIT_NOT_ASKED_FIRST']);
    const noDecline = await run(spokenSet({ no: { reason: 'Not a yes: ZetaApp was left alone.', intent: undefined } })); assert.deepEqual([noDecline.status, noDecline.code], ['fail', 'QUIT_DECLINE_NOT_SEEN']);
    const noClarify = await run(spokenSet({ b1: { intent: undefined } })); assert.equal(noClarify.code, 'CLARIFYING_QUESTION_NOT_ASKED');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-spoken: NOT RUN when it could not see Notes, when Notes was never open, with nothing found, or skipped; "r" reads the last run again; never over a reply', async () => {
  const root = tmpRoot();
  try {
    const run = (turns, ps, extra) => B.spokenBStep(spokenCtx(root, turns, ps, extra));
    assert.deepEqual(await run([], undefined).then((r) => [r.status, r.code]), ['not-run', 'NO_SPOKEN_SENTENCES_FOUND']);
    const unreadable = await run(spokenSet(), () => null); assert.deepEqual([unreadable.status, unreadable.code, unreadable.metrics.appChecked], ['not-run', 'APP_STATE_NOT_READ', false], 'never a pass for something it could not see');
    const closed = await run(spokenSet({ b4: { intent: undefined, reason: 'ZetaApp isn\'t running.' } }), () => '/usr/sbin/cfprefsd\n'); assert.deepEqual([closed.status, closed.code], ['not-run', 'APP_WAS_NOT_OPEN']);
    const never = await run(spokenSet(), () => '/usr/sbin/cfprefsd\n'); assert.deepEqual([never.status, never.code], ['not-run', 'APP_WAS_NOT_OPEN']);
    assert.deepEqual(await run(spokenSet(), undefined, { ask: async () => 's' }).then((r) => [r.status, r.code]), ['not-run', 'OWNER_SKIPPED']);
    assert.deepEqual(await run(spokenSet(), undefined, { ask: null }).then((r) => [r.status, r.code]), ['not-run', 'OWNER_CHECK_NEEDED']);
    assert.deepEqual(await B.spokenBStep(base(root, {}, { fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } })).then((r) => [r.status, r.code]), ['not-run', 'LOCAI_NOT_RUNNING']);
    // a good run, then "r": no steps asked, the saved app facts and the marker are used
    await run(spokenSet(), psSeq(NOTES_PS, NOTES_PS));
    const asked = []; const again = await B.spokenBStep(spokenCtx(root, spokenSet(), () => { throw new Error('ps must not run on a re-read'); }, { now: () => T + 900_000, ask: async (q) => { asked.push(q); return 'r'; } }));
    assert.equal(again.status, 'pass'); assert.equal(again.metrics.rereadLastRun, true); assert.equal(asked.length, 1); assert.match(asked[0], /r to read the last run again/);
    assert.equal(readMarkers({ root })['b-spoken'], T, 'the marker is kept, not reset');
    // stopping part-way ('s' at a step) still reads what happened: the later sentences are not found
    let n = 0; const stopped = await run(spokenSet().slice(0, 2), undefined, { ask: async () => (++n >= 3 ? 's' : 'y') }); assert.equal(stopped.status, 'fail');
    // the quiet wait ran before every step, and a stuck reply is counted, not hidden
    const stuckTurns = [{ turnId: 'r', at: T + 90_000, stages: { turnStart: T + 90_000 } }, ...spokenSet()];
    let t = T; const slow = await run(stuckTurns, undefined, { now: () => t, sleep: async (ms) => { t += ms; }, quietMs: 10, quietPollMs: 10, quietTimeoutMs: 40 }); assert.ok(slow.metrics.quietTimedOut >= 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/* ── onit-b-jobs ── */
const job = (id, o = {}) => ({ id: `job-${id}`, kind: 'web-lookup', title: 'Looking up Paris weather', state: o.state ?? 'done', origin: 'conversation', createdAt: o.at, startedAt: o.at + 200, endedAt: o.end ?? null, sessionId: 'c', turnId: o.turnId ?? `t${o.at - 100}`,
  delivered: o.delivered === undefined ? 'spoken' : o.delivered, ...(o.why ? { why: o.why } : {}), result: 'Paris Lyon never read', progress: '' });
const jobTurns = (o = {}) => [
  turn('Look up the weather in Paris tomorrow', T + 1000, { typed: true, by: 'qwen' }),
  turn('What time is it?', T + 14_000, { typed: true, ...(o.time ?? {}) }),
  turn('Look up train times from Paris to Lyon', T + 70_000, { typed: true, by: 'qwen' }),
  turn('never mind', T + 72_000, { typed: true, by: 'none', intent: 'job', reason: '“Never mind” with a job running: LocAI cancelled it; no model.', ...(o.nm ?? {}) }),
  ...(o.extra ?? []),
];
const jobRows = (o = {}) => [job('w', { at: T + 1100, end: T + 40_000, turnId: `t${T + 1000}`, ...(o.w ?? {}) }), job('t', { at: T + 70_100, end: T + 72_300, state: 'cancelled', why: 'never-mind', delivered: null, turnId: `t${T + 70_000}`, ...(o.t ?? {}) })];
const jobsCtx = (root, turns, jobs, extra = {}) => base(root, { '/tai/telemetry/turns': { turns }, '/tai/activity/jobs': (u) => ({ jobs: u.includes('open=1') ? jobs.filter((j) => ['queued', 'running'].includes(j.state)) : jobs }) }, extra);

test('onit-b-jobs: a lookup becomes a job and is delivered, a turn during it is answered, "never mind" cancels the next: PASS with counts', async () => {
  const root = tmpRoot();
  try {
    const r = await B.jobsStep(jobsCtx(root, jobTurns({ extra: [turn('I will get back to you', T + 90_000, { typed: true, promise: true })] }), jobRows()));
    assert.deepEqual([r.status, r.code], ['pass', 'JOBS_AS_ASKED'], JSON.stringify(r));
    const m = r.metrics;
    assert.deepEqual([m.jobsCreated, m.jobsDone, m.jobsCancelled, m.jobsCancelledNeverMind, m.jobsDelivered, m.jobsDeliveredSpoken, m.jobsDeliveredBoard, m.jobsFailed, m.jobsStillOpen], [2, 1, 1, 1, 1, 1, 0, 0, 0]);
    assert.deepEqual([m.turnsDuringJob, m.turnsDuringJobAnswered, m.timeAskedDuringJob, m.timeAnsweredByApple, m.neverMindTurns, m.emptyPromisesReplaced], [1, 1, true, true, 1, 1]);
    assert.equal(m.quietWaits, 3);
    noText(r); capped(r, 'jobs'); clean('onit-b-jobs', r);
    assert.equal(readMarkers({ root })['b-jobs'], T);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-jobs: every failure and every not-run has its own code, and a part that did not see a thing never passes', async () => {
  const root = tmpRoot();
  try {
    const go = async (turns, jobs, extra) => { const r = await B.jobsStep(jobsCtx(root, turns, jobs, extra)); noText(r); capped(r); return [r.status, r.code]; };
    assert.deepEqual(await go([], []), ['not-run', 'NO_JOB_TURNS_FOUND']);
    assert.deepEqual(await go(jobTurns(), []), ['fail', 'NO_JOB_CREATED']);
    assert.deepEqual(await go(jobTurns(), jobRows({ w: { state: 'failed', delivered: null } })), ['fail', 'JOB_FAILED']);
    assert.deepEqual(await go(jobTurns(), jobRows({ w: { state: 'cancelled', delivered: null, why: 'owner-stop' } })), ['not-run', 'NO_JOB_FINISHED']);
    assert.deepEqual(await go(jobTurns(), jobRows({ w: { state: 'running', end: null, delivered: null } })), ['fail', 'JOB_NEVER_FINISHED']);
    assert.deepEqual(await go(jobTurns(), jobRows({ w: { delivered: null } })), ['fail', 'RESULT_NOT_DELIVERED']);
    assert.deepEqual(await go(jobTurns({ time: { silent: true } }), jobRows()), ['fail', 'TURN_DURING_JOB_UNANSWERED']);
    assert.deepEqual(await go(jobTurns(), jobRows({ t: { state: 'done', why: undefined, delivered: 'spoken', end: T + 75_000 } })), ['fail', 'NEVER_MIND_DID_NOT_CANCEL']);
    // not exercised: nothing during the job; the lookup was over before "never mind"; no "never mind" at all
    assert.deepEqual(await go(jobTurns().filter((r) => r.text.prompt !== 'What time is it?'), jobRows()), ['not-run', 'NO_TURN_DURING_JOB']);
    assert.deepEqual(await go(jobTurns(), jobRows({ t: { state: 'done', why: undefined, delivered: 'board', end: T + 71_000 } })), ['not-run', 'JOB_ENDED_BEFORE_NEVER_MIND']);
    assert.deepEqual(await go(jobTurns().filter((r) => r.text.prompt !== 'never mind'), jobRows()), ['not-run', 'NEVER_MIND_NOT_FOUND']);
    assert.deepEqual(await go(jobTurns(), jobRows(), { ask: async () => 's' }), ['not-run', 'OWNER_SKIPPED']);
    assert.deepEqual(await go(jobTurns(), jobRows(), { fetchImpl: fakeFetch({ '/tai/telemetry/turns': { turns: jobTurns() }, '/tai/activity/jobs': { __status: 500 } }) }), ['fail', 'JOBS_HTTP_500']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-jobs: the lookup that Ty answers a second question during, the wait for it to finish, and "r" — checked on the job and turn records only', async () => {
  const root = tmpRoot();
  try {
    let open = true; const polls = []; const said = [];
    const ctx = base(root, { '/tai/telemetry/turns': { turns: jobTurns() }, '/tai/activity/jobs': (u) => { polls.push(u); return { jobs: u.includes('open=1') ? (open ? [job('w', { at: T + 1100, state: 'running', delivered: null })] : []) : jobRows() }; } },
      { jobPollMs: 1, ask: async () => 'y', sleep: async () => { if (polls.length > 6) open = false; }, out: { write: (s) => { said.push(s); } } });
    const r = await B.jobsStep(ctx);
    assert.equal(r.status, 'pass'); assert.equal(r.metrics.jobOpenAtSecondAsk, true);
    assert.ok(polls.some((u) => u.includes('open=1')), 'it looked at the open jobs');
    const again = await B.jobsStep({ ...ctx, ask: async () => 'r', now: () => T + 600_000 }); assert.equal(again.metrics.rereadLastRun, true); assert.equal(again.status, 'pass');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/* ── onit-b-mac ── */
const MAC = { at: T, ms: 212, seeApps: true, memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 3.4e10, availableMemBytes: 4e9, swapUsedBytes: 1.5e9, swapTotalBytes: 4e9, freeDiskBytes: 8.1e10,
  power: { source: 'battery', batteryPercent: 64, charging: false }, appsCounted: 212,
  topByMemory: [{ name: 'ZetaApp', bytes: 2e9, processes: 4, ours: false, protected: false }, { name: 'LocAI', bytes: 1e9, processes: 3, ours: true, protected: true }, { name: 'Quarterly invoice viewer', bytes: 5e8, processes: 1, ours: false, protected: false }],
  topByCpu: [{ name: 'ZetaApp', percent: 41, processes: 4, ours: false, protected: false }], text: 'This Mac right now: using the most memory: ZetaApp 1.9 GB; Dentist at 3' };
const GOV = { level: 'warning', since: T - 5000, readAt: T, acts: { warning: 3, critical: 0, idleHeld: 2, checkupsHeld: 1, released: 0, notices: 0, turnsHeld: 0, warmReadsHeld: 0 } };

test('onit-b-mac: the reading as numbers, booleans and codes; no app is ever named', async () => {
  const root = tmpRoot();
  try {
    const r = await B.macSenseStep(base(root, { '/tai/standing/mac': MAC }));
    assert.deepEqual([r.status, r.code], ['pass', 'MAC_SENSE_READ']);
    const m = r.metrics;
    assert.deepEqual([m.pressureWarning, m.pressureNormal, m.pressureCritical, m.pressureUnknown, m.swapUsedMb, m.freeDiskGb, m.powerBattery, m.powerAc, m.batteryPercent, m.thermalNominal, m.appsCounted, m.topByMemoryCount, m.topByCpuCount, m.locaiInTopMemory, m.seeApps, m.readMs],
      [true, false, false, false, 1431, 75.4, true, false, 64, true, 212, 3, 1, true, true, 212]);
    noText(r); assert.doesNotMatch(JSON.stringify(r), /Zeta|invoice|Dentist/); capped(r, 'mac'); clean('onit-b-mac-sense', r);
    for (const bad of [{ ...MAC, appsCounted: 0 }]) assert.deepEqual(await B.macSenseStep(base(root, { '/tai/standing/mac': bad })).then((x) => [x.status, x.code]), ['fail', 'MAC_READ_NO_APPS']);
    for (const bad of [{ ...MAC, memoryPressure: 'unknown' }, { ...MAC, swapUsedBytes: null }, { ...MAC, freeDiskBytes: null }, { ...MAC, power: { source: 'unknown' } }]) assert.deepEqual(await B.macSenseStep(base(root, { '/tai/standing/mac': bad })).then((x) => [x.status, x.code]), ['fail', 'MAC_READING_INCOMPLETE']);
    const hidden = await B.macSenseStep(base(root, { '/tai/standing/mac': { ...MAC, seeApps: false, topByMemory: MAC.topByMemory.map(({ name, ...x }) => x) } })); assert.equal(hidden.metrics.seeApps, false); assert.equal(hidden.metrics.locaiInTopMemory, true);
    assert.deepEqual(await B.macSenseStep(base(root, { '/tai/standing/mac': { __status: 500 } })).then((x) => [x.status, x.code]), ['fail', 'MAC_HTTP_500']);
    assert.deepEqual(await B.macSenseStep(base(root, {}, { fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } })).then((x) => [x.status, x.code]), ['not-run', 'LOCAI_NOT_RUNNING']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-mac governor: counts, and a conversation turn or warm read ever held is a FAIL', async () => {
  const root = tmpRoot();
  try {
    const ok = await B.governorStep(base(root, { '/tai/standing/governor': GOV }));
    assert.deepEqual([ok.status, ok.code, ok.metrics.levelWarning, ok.metrics.actsWarning, ok.metrics.actsIdleHeld, ok.metrics.actsCheckupsHeld, ok.metrics.actsTurnsHeld, ok.metrics.actsWarmReadsHeld], ['pass', 'GOVERNOR_READ', true, 3, 2, 1, 0, 0]);
    for (const k of ['turnsHeld', 'warmReadsHeld']) { const r = await B.governorStep(base(root, { '/tai/standing/governor': { ...GOV, acts: { ...GOV.acts, [k]: 1 } } })); assert.deepEqual([r.status, r.code], ['fail', 'GOVERNOR_HELD_CONVERSATION_WORK']); }
    capped(ok, 'governor'); clean('onit-b-mac-governor', ok);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-mac pause: PASS only for a pause it saw; calm with nothing held is NOT RUN NO_PRESSURE_SEEN, never a pass', async () => {
  const root = tmpRoot();
  try {
    const go = async (gov, mayRun) => { const posted = []; const r = await B.governorPauseStep(base(root, { '/tai/standing/governor/may-run': (u, init) => { posted.push(JSON.parse(init.body)); return mayRun; }, '/tai/standing/governor': gov })); noText(r); capped(r, 'pause'); clean('onit-b-mac-pause', r); assert.deepEqual(posted, [{ kind: 'idle' }]); return r; };
    const calm = { level: 'normal', acts: { ...GOV.acts, idleHeld: 0, checkupsHeld: 0, warning: 0 } };
    const none = await go(calm, { ok: true, level: 'normal' });
    assert.deepEqual([none.status, none.code, none.metrics.pauseSeen, none.metrics.mayRunOk], ['not-run', 'NO_PRESSURE_SEEN', false, true], 'the Mac was calm: not a pass');
    const held = await go({ ...calm, acts: { ...calm.acts, idleHeld: 2 } }, { ok: true, level: 'normal' });
    assert.deepEqual([held.status, held.code, held.metrics.actsIdleHeld], ['pass', 'IDLE_WORK_PAUSED_UNDER_PRESSURE', 2], 'idle work was held earlier: seen');
    const now = await go({ level: 'warning', acts: { ...calm.acts } }, { ok: false, level: 'warning', why: 'Memory pressure is warning' });
    assert.deepEqual([now.status, now.code, now.metrics.mayRunOk, now.metrics.mayRunLevelWarning], ['pass', 'IDLE_WORK_PAUSED_UNDER_PRESSURE', false, true], 'pressure now and "not ok": seen');
    const wrong = await go({ level: 'critical', acts: { ...calm.acts } }, { ok: true, level: 'critical' }); assert.deepEqual([wrong.status, wrong.code], ['fail', 'IDLE_WORK_ALLOWED_UNDER_PRESSURE']);
    const conv = await go({ level: 'warning', acts: { ...calm.acts, turnsHeld: 1 } }, { ok: false, level: 'warning' }); assert.deepEqual([conv.status, conv.code], ['fail', 'GOVERNOR_HELD_CONVERSATION_WORK']);
    const unknown = await go({ level: 'unknown', acts: { ...calm.acts } }, { ok: true, level: 'unknown' }); assert.equal(unknown.status, 'not-run', 'an unmeasured pressure is not a pause');
    assert.deepEqual(await B.governorPauseStep(base(root, { '/tai/standing/governor': GOV, '/tai/standing/governor/may-run': { __status: 500 } })).then((x) => [x.status, x.code]), ['fail', 'MAY_RUN_HTTP_500']);
    assert.notEqual(none.status, 'pass'); assert.notEqual(unknown.status, 'pass');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-mac idle: ok, whether the Mac\'s idle time was measured, power; a wrong shape fails', async () => {
  const root = tmpRoot();
  try {
    const r = await B.idleStep(base(root, { '/tai/standing/idle': { ok: false, macIdleMs: 30_000, pressure: 'warning', power: { source: 'ac', batteryPercent: 100, charging: true }, why: 'Waiting: you used the Mac in the last two minutes.' } }));
    assert.deepEqual([r.status, r.code, r.metrics.idleOk, r.metrics.macIdleMeasured, r.metrics.idlePressureWarning, r.metrics.idlePowerAc, r.metrics.idleBatteryPercent], ['pass', 'IDLE_READ', false, true, true, true, 100]);
    assert.equal(JSON.stringify(r).includes('Waiting'), false);
    assert.equal((await B.idleStep(base(root, { '/tai/standing/idle': { ok: true, macIdleMs: null, power: { source: 'unknown' } } }))).code, 'IDLE_READ_NOT_MEASURED');
    assert.deepEqual(await B.idleStep(base(root, { '/tai/standing/idle': { nope: 1 } })).then((x) => [x.status, x.code]), ['fail', 'IDLE_SHAPE']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/* ── onit-b-heartbeat ── */
const counts = (o = {}) => ({ beatsStartUp: 2, beatsWake: 1, beatsTimer: 4, spoke: 1, boarded: 3, droppedByStop: 0, notificationsShown: 2, notificationsOpened: 1, suggestionsAccepted: 0, suggestionsDismissed: 1, loopsClosed: 0, ...o });
const note = (kind, text, why) => ({ id: `b-${Math.random()}`, at: T, kind, text, ...(why ? { why } : {}) });
const MAIL_OK = note('mail', '3 new emails since 9:12 AM.'), MAIL_ONE = note('mail', '1 new email since 7:00 AM.');
const state = (o = {}) => ({ heartbeat: { lastBeatAt: T - 60_000, lastReason: 'start-up', beats: 9, ...(o.heartbeat ?? {}) }, mailMarker: 'mailMarker' in o ? o.mailMarker : new Date(T - 3e5).toISOString(), loops: [], dismissals: {}, counts: counts(o.counts),
  board: o.board ?? [MAIL_OK, MAIL_ONE, note('notice', 'Dentist at 3 from boss@example.com', 'TAI said this: you set it'), note('notice', 'Quarterly invoice', 'TAI said this: due in 5 minutes'), note('notice', 'x', 'TAI said this: a job you asked for finished while you were at the Mac'),
    note('notice', 'x', 'TAI said this: a suggestion (Chatty)'), note('notice', 'x', 'TAI said this: you came back (Chatty)'), note('notice', 'x', 'Not one of the cases TAI speaks up for.'), note('notice', 'x', 'Speaking up is off.'), note('since', 'x'), note('governor', 'ZetaApp')] });
const seq = (...states) => { let i = 0; return () => states[Math.min(i++, states.length - 1)]; };
const hbCtx = (root, stateFn, extra = {}) => base(root, { '/tai/standing/state': stateFn, '/tai/telemetry/retention': {} }, { beatPollMs: 1, ...extra });

test('onit-b-heartbeat state: counters, board notes by kind and by why, mail count form; no note text reaches a metric', async () => {
  const root = tmpRoot();
  try {
    const r = await B.heartbeatStateStep(hbCtx(root, () => state()));
    assert.equal(r.status, 'pass'); const m = r.metrics;
    assert.deepEqual([m.beats, m.beatsStartUp, m.beatsWake, m.beatsTimer, m.spoke, m.boarded, m.notificationsShown, m.notificationsOpened, m.lastReasonStartUp, m.lastReasonTimer, m.mailMarkerSet, m.lastBeatAgeMs], [9, 2, 1, 4, 1, 3, 2, 1, true, false, true, 60_000]);
    assert.deepEqual([m.boardNotes, m.boardMail, m.boardNotice, m.boardSince, m.boardGovernor, m.mailNotesMatching, m.taiSaidThis, m.whySetByTy, m.whyDueSoon, m.whyJobFinished, m.whyChatty, m.whyOther, m.silentNotCase, m.silentSpeakUpOff], [11, 2, 7, 1, 1, 2, 5, 1, 1, 1, 2, 0, 1, 1]);
    noText(r); assert.doesNotMatch(JSON.stringify(r), /Zeta|invoice|Dentist|boss@|\d new email/); capped(r, 'hb-state'); clean('onit-b-heartbeat-state', r);
    assert.deepEqual(['TAI said this: you set it', 'TAI said this: due in 1 minute', 'TAI said this: a job you asked for finished while you were at the Mac', 'TAI said this: a suggestion (Chatty)', 'TAI said this: made up', 'Speaking up is off.'].map(B.whyKind), ['setByTy', 'dueSoon', 'jobFinished', 'chatty', 'other', null]);
    // Ty's 11-22 ruling (v6.8.8 decision 6): new notes say "TIA said this:"; both read the same.
    assert.deepEqual(['TIA said this: you set it', 'TIA said this: due in 1 minute', 'TIA said this: made up'].map(B.whyKind), ['setByTy', 'dueSoon', 'other']);
    assert.deepEqual(await B.heartbeatStateStep(hbCtx(root, () => ({ __status: 500 }))).then((x) => [x.status, x.code]), ['fail', 'STATE_HTTP_500']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-heartbeat start-up and wake: the counters must rise, with the reason; each step has its own "r" and skip', async () => {
  const root = tmpRoot();
  try {
    const asked = [];
    // start-up: LocAI is read before (counts), Ty restarts, it comes back and beatsStartUp rises
    const up = await B.heartbeatStartStep(hbCtx(root, seq(state(), state({ counts: { beatsStartUp: 3 }, heartbeat: { lastReason: 'start-up', beats: 10 } })), { ask: async (q) => { asked.push(q); return 'y'; } }));
    assert.deepEqual([up.status, up.code, up.metrics.startUpBeatsRose, up.metrics.lastReasonStartUp], ['pass', 'START_UP_BEAT_SEEN', 1, true], JSON.stringify(up)); assert.match(asked[0], /quit LocAI/);
    const no = await B.heartbeatStartStep(hbCtx(root, () => state(), { beatWaitMs: 5, restartWaitMs: 5 })); assert.deepEqual([no.status, no.code], ['fail', 'START_UP_BEAT_NOT_SEEN']);
    const wrongReason = await B.heartbeatStartStep(hbCtx(root, seq(state(), state({ counts: { beatsStartUp: 3 }, heartbeat: { lastReason: 'timer' } })))); assert.deepEqual([wrongReason.status, wrongReason.code], ['fail', 'LAST_BEAT_REASON_NOT_START_UP']);
    const back = await B.heartbeatStartStep(hbCtx(root, () => ({ __status: 503 }), { restartWaitMs: 3 })); assert.equal(back.status, 'fail', 'a launcher that answers with an error is not "not running"');
    const gone = await B.heartbeatStartStep(base(root, {}, { fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.deepEqual([gone.status, gone.code], ['not-run', 'LOCAI_NOT_RUNNING']);
    assert.deepEqual(await B.heartbeatStartStep(hbCtx(root, () => state(), { ask: async () => 's' })).then((x) => [x.status, x.code]), ['not-run', 'OWNER_SKIPPED']);
    // "r" re-reads against the counts kept from the run
    const rr = await B.heartbeatStartStep(hbCtx(root, () => state({ counts: { beatsStartUp: 3 } }), { ask: async () => 'r' })); assert.deepEqual([rr.status, rr.metrics.rereadLastRun, rr.metrics.startUpBeatsRose], ['pass', true, 1]);
    // wake
    const wake = await B.heartbeatWakeStep(hbCtx(root, seq(state(), state({ counts: { beatsWake: 2 } })), { ask: async (q) => { asked.push(q); return 'y'; } }));
    assert.deepEqual([wake.status, wake.code, wake.metrics.wakeBeatsRose], ['pass', 'WAKE_BEAT_SEEN', 1]); assert.match(asked.at(-1), /THREE minutes/);
    const slept = await B.heartbeatWakeStep(hbCtx(root, () => state(), { wakeWaitMs: 5 })); assert.deepEqual([slept.status, slept.code], ['fail', 'WAKE_BEAT_NOT_SEEN']);
    for (const r of [up, wake, no, slept]) { noText(r); capped(r, 'hb'); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-heartbeat timer: a timer beat after the wake, else the timer beats counted so far; NOT RUN TIMER_NOT_REACHED when there are none', async () => {
  const root = tmpRoot();
  try {
    B.resetHeartbeatForTests();
    await B.heartbeatWakeStep(hbCtx(root, seq(state(), state({ counts: { beatsWake: 2 } }))));   // sets the wake baseline
    const after = await B.heartbeatTimerStep(hbCtx(root, () => state({ counts: { beatsWake: 2, beatsTimer: 5 }, heartbeat: { lastReason: 'timer' } })));
    assert.deepEqual([after.status, after.code, after.metrics.timerSeenThisRun], ['pass', 'TIMER_BEAT_SEEN', true]);
    // 14 minutes since the last beat: the next one is a minute away, so the part waits for it
    const due = state({ counts: { beatsWake: 2, beatsTimer: 4 }, heartbeat: { lastBeatAt: T - 14 * 60_000 } }), beat = state({ counts: { beatsWake: 2, beatsTimer: 5 }, heartbeat: { lastBeatAt: T, lastReason: 'timer' } });
    let n = 0; const waited = await B.heartbeatTimerStep(hbCtx(root, () => (++n < 4 ? due : beat), { timerWaitMaxMs: 120_000 }));
    assert.deepEqual([waited.status, waited.code, waited.metrics.timerWaited], ['pass', 'TIMER_BEAT_SEEN', true]);
    // 5 minutes since the last beat: ten minutes away is over the part's budget. Evidence over the week instead.
    B.resetHeartbeatForTests();
    const far = state({ counts: { beatsTimer: 4 }, heartbeat: { lastBeatAt: T - 5 * 60_000 } });
    const ev = await B.heartbeatTimerStep(hbCtx(root, () => far)); assert.deepEqual([ev.status, ev.code, ev.metrics.timerSeenThisRun, ev.metrics.beatsTimer], ['pass', 'TIMER_BEATS_SEEN_EARLIER', false, 4]);
    const none = await B.heartbeatTimerStep(hbCtx(root, () => state({ counts: { beatsTimer: 0 }, heartbeat: { lastBeatAt: T - 5 * 60_000 } }))); assert.deepEqual([none.status, none.code], ['not-run', 'TIMER_NOT_REACHED']);
    for (const r of [after, waited, ev, none]) { noText(r); capped(r, 'timer'); clean('onit-b-heartbeat-timer', r); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-heartbeat mail: PASS only with the marker set and every Mail note a count; a note that is not a count FAILS', async () => {
  const root = tmpRoot();
  try {
    const ok = await B.heartbeatMailStep(hbCtx(root, () => state())); assert.deepEqual([ok.status, ok.code, ok.metrics.mailNotes, ok.metrics.mailNotesMatching, ok.metrics.mailMarkerSet, ok.metrics.everyMailNoteIsACount], ['pass', 'MAIL_COUNTS_ONLY', 2, 2, true, true]);
    assert.equal((await B.heartbeatMailStep(hbCtx(root, () => state({ board: [] })))).code, 'MAIL_MARKER_SET_NO_MAIL_NOTES');
    const leak = await B.heartbeatMailStep(hbCtx(root, () => state({ board: [note('mail', 'Quarterly invoice from boss@example.com')] })));
    assert.deepEqual([leak.status, leak.code, leak.metrics.mailNotes, leak.metrics.mailNotesMatching], ['fail', 'MAIL_NOTE_NOT_A_COUNT', 1, 0]); noText(leak);
    const nomark = await B.heartbeatMailStep(hbCtx(root, () => state({ mailMarker: null }))); assert.deepEqual([nomark.status, nomark.code], ['not-run', 'NO_MAIL_MARKER']);
    assert.equal(B.MAIL_NOTE.test('3 new emails since 9:12 AM.'), true); assert.equal(B.MAIL_NOTE.test('12345 new emails since'), false); assert.equal(B.MAIL_NOTE.test('1 new email since 7'), true);
    assert.equal(B.MAIL_NOTE.test('At least 11 new emails since 9:12 AM.'), true, 'v6.8.8.6 s2 A4: "At least N" is still a count'); assert.equal(B.MAIL_NOTE.test('At least 3 new emails from Sam since 9:12 AM.'), false);
    clean('onit-b-heartbeat-mail', ok); clean('onit-b-heartbeat-mail', leak);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-heartbeat speaking up: TAI spoke for a Say automation Ty set and the board says why; silent otherwise only when it saw a silent case', async () => {
  const root = tmpRoot();
  try {
    const before = state({ counts: { spoke: 1 }, board: [note('notice', 'x', 'Not one of the cases TAI speaks up for.')] });
    const after = state({ counts: { spoke: 2 }, board: [...before.board, note('notice', 'Dentist at 3', 'TAI said this: you set it')] });
    const asked = []; const r = await B.heartbeatSpeakStep(hbCtx(root, seq(before, before, after), { ask: async (q) => { asked.push(q); return 'y'; } }));
    assert.deepEqual([r.status, r.code, r.metrics.spokeRose, r.metrics.setByTyRose], ['pass', 'SPOKE_FOR_A_SAY_AUTOMATION', 1, 1], JSON.stringify(r)); assert.match(asked[0], /TWO MINUTES/);
    const silent = await B.heartbeatSpeakStep(hbCtx(root, () => before, { speakWaitMs: 5 })); assert.deepEqual([silent.status, silent.code], ['fail', 'SAY_AUTOMATION_NOT_SPOKEN']);
    const off = state({ counts: { spoke: 1, boarded: 4 }, board: [...before.board, note('notice', 'x', 'Speaking up is off.')] });
    const offR = await B.heartbeatSpeakStep(hbCtx(root, seq(before, off), { speakWaitMs: 5 })); assert.deepEqual([offR.status, offR.code], ['not-run', 'SPEAKING_UP_IS_OFF']);
    assert.deepEqual(await B.heartbeatSpeakStep(hbCtx(root, () => before, { ask: async () => 's' })).then((x) => [x.status, x.code]), ['not-run', 'OWNER_SKIPPED']);
    // staying silent otherwise
    const quiet = await B.heartbeatSilenceStep(hbCtx(root, () => state())); assert.deepEqual([quiet.status, quiet.code, quiet.metrics.silentNotCase, quiet.metrics.silentSpeakUpOff], ['pass', 'STAYED_SILENT_OTHERWISE', 1, 1]);
    const unseen = await B.heartbeatSilenceStep(hbCtx(root, () => state({ board: [] }))); assert.deepEqual([unseen.status, unseen.code], ['not-run', 'NO_SILENT_CASE_SEEN']);
    const odd = await B.heartbeatSilenceStep(hbCtx(root, () => state({ board: [note('notice', 'x', 'TAI said this: it felt right')] }))); assert.deepEqual([odd.status, odd.code], ['fail', 'SPOKE_FOR_NO_KNOWN_CASE']);
    for (const x of [r, silent, offR, quiet, unseen, odd]) { noText(x); capped(x, 'speak'); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('onit-b-heartbeat notification: opened rises after a click; NOT RUN when none was shown; a click that is not counted FAILS', async () => {
  const root = tmpRoot();
  try {
    B.resetHeartbeatForTests();
    await B.heartbeatStartStep(hbCtx(root, seq(state({ counts: { notificationsShown: 2 } }), state({ counts: { beatsStartUp: 3, notificationsShown: 2 } }))));   // keeps this run's first counts
    const shown = state({ counts: { notificationsShown: 3, notificationsOpened: 1 } }), opened = state({ counts: { notificationsShown: 3, notificationsOpened: 2 } });
    const ok = await B.heartbeatNotificationStep(hbCtx(root, seq(shown, shown, opened))); assert.deepEqual([ok.status, ok.code, ok.metrics.notificationsOpenedRose, ok.metrics.notificationsShownThisRun], ['pass', 'NOTIFICATION_OPENED_TODAY', 1, 1], JSON.stringify(ok));
    const notCounted = await B.heartbeatNotificationStep(hbCtx(root, () => shown, { openWaitMs: 5 })); assert.deepEqual([notCounted.status, notCounted.code], ['fail', 'NOTIFICATION_CLICK_NOT_COUNTED']);
    const none = await B.heartbeatNotificationStep(hbCtx(root, () => state({ counts: { notificationsShown: 2 } }), { ask: async () => 'n' })); assert.deepEqual([none.status, none.code], ['not-run', 'NO_NOTIFICATION_SHOWN']);
    const claimed = await B.heartbeatNotificationStep(hbCtx(root, () => state({ counts: { notificationsShown: 2 } }))); assert.deepEqual([claimed.status, claimed.code], ['not-run', 'NO_NOTIFICATION_SHOWN'], 'Ty says he clicked one, but none was shown this run');
    assert.deepEqual(await B.heartbeatNotificationStep(hbCtx(root, () => shown, { ask: async () => 's' })).then((x) => [x.status, x.code]), ['not-run', 'OWNER_SKIPPED']);
    assert.deepEqual(await B.heartbeatNotificationStep(hbCtx(root, () => shown, { ask: null })).then((x) => [x.status, x.code]), ['not-run', 'OWNER_CHECK_NEEDED']);
    for (const x of [ok, notCounted, none, claimed]) { noText(x); capped(x, 'notification'); clean('onit-b-heartbeat-notification', x); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/* ── the onit-a parts under onit-b names ── */
test('onit-b-speed and onit-b-continuity are the onit-a steps with their own "read again" marker, and the round-3 figures come with the part', async () => {
  const root = tmpRoot();
  try {
    const script = loadScript(root).filter((t) => t.part === 'speed');
    const turns = script.map((t, i) => ({ turnId: `r${i}`, at: T + 1000 + i * 9000, sessionId: 's', answeredBy: t.kind === 'light' ? 'apple' : 'qwen', stages: { speechEnd: T + 1000 + i * 9000, turnStart: T + 1010 + i * 9000, firstAudioOut: T + 2500 + i * 9000, turnEnd: T + 8000 + i * 9000 },
      route: t.kind === 'light' ? { path: 'light' } : { path: 'slow', preScreen: 'question-word' }, outcome: { delivery: 'heard', lateRevision: 'new-turn' }, qwen: t.kind === 'light' ? null : { promptTokens: 2000, cachedPromptTokens: 1400, warmRead: { state: 'read', ms: 800, agoMs: 2500, differs: { kind: 'earlier-reply', message: 1, offset: 900 } } },
      load: { calls: 2, ops: [{ op: 'senses.appleModel.decide', pageMs: 900, nativeMs: 700, queuedMs: 50 }] }, text: { prompt: t.text, response: 'never read' } }));
    const asked = []; const ctx = base(root, { '/tai/telemetry/turns': { turns } }, { ask: async (q) => { asked.push(q); return 'y'; } });
    const r = await B.speedBStep(ctx);
    assert.equal(r.status, 'pass'); assert.match(asked[0], /about six minutes/); assert.equal(r.metrics.speedCheckDurationMs > 0, true);
    assert.equal(readMarkers({ root })['b-speed'], T); assert.equal(readMarkers({ root }).speed, undefined);
    // the round-3 figures the part carries: warm-read differences, native calls by name, late-revision outcomes
    const w = warmReadMetrics(turns); assert.equal(w.differsEarlierReply, 10); assert.equal(w.differsRecorded, 10);
    const l = loadMetrics(turns); assert.equal(l.opSensesAppleModelDecideCount, 15); assert.equal(Object.keys(l).length <= 64, true);
    const again = await B.speedBStep({ ...ctx, ask: async () => 'r', now: () => T + 900_000 }); assert.equal(again.metrics.rereadLastRun, true);
    const cont = await B.continuityBStep({ ...ctx, ask: async () => 's' }); assert.deepEqual([cont.status, cont.code], ['not-run', 'OWNER_SKIPPED']);
    noText(r); capped(r, 'speed');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('every onit-b step survives the kit\'s sanitising with its status and code, and keeps its verdict metrics in the first 64', () => {
  const sample = { status: 'pass', code: 'ASKED_AND_DECLINED', metrics: B.spokenBMetrics(spokenSet(), { before: true, after: true }) };
  assert.ok(Object.keys(sample.metrics).length <= 64);
  const s = sanitizeResult('onit-b-spoken', sample); assert.equal(Object.keys(s.metrics).length, Object.keys(sample.metrics).length);
  const order = Object.keys(sample.metrics); assert.ok(order.indexOf('looksStarted') < 5 && order.indexOf('appStillRunning') < 5 && order.indexOf('sentencesReplied') < 10, 'the verdict metrics come first');
  const hb = B.heartbeatMetrics(state(), T); assert.ok(Object.keys(hb).length <= 64, `${Object.keys(hb).length} heartbeat metrics`);
  const j = B.jobsMetrics(jobRows(), jobTurns(), { quietWaits: 3, quietWaitedMs: 1, quietTimedOut: 0, jobOpenAtSecondAsk: true, jobWaitedMs: 5, rereadLastRun: false }); assert.ok(Object.keys(j).length <= 64);
});

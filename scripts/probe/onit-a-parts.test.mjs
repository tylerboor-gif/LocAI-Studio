// v6.8.7.4 Owner Checkpoint A — the split probe parts and the correctives' measurements, on fixtures. node --test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { warmReadMetrics, voiceStartMetrics, voiceStartCode, headStartMetrics, headStartCode, loadMetrics, loadCode, spokenMatch, spokenMetrics, SPOKEN, ownerPart, readMarkers,
  checkupGatedStep, pccStep, fmFacts, opMetrics, opKey, spokenStep, PCC_MAX_CALLS, PCC_SENTENCE, kindCountsStep, speedLightStep, ASK_SPEED, ASK_SPOKEN, ASK_DESK } from './probes/onit-a-parts-lib.mjs';
import { loadScript, lateRevisionCounts, warmDifferenceMetrics, neverHeardCounts, turnMetrics } from './probes/onit-lib.mjs';
import { unheardMetrics, cutOffMetrics } from './probes/onit-a-lib.mjs';
import { sanitizeResult, renderComment, buildReceipt, scrubText } from './receipt.mjs';
import { turnKind, unheardOf } from '../tai-store/turn-measures.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const T = 1_800_000_000_000;
const tmpRoot = () => { const d = mkdtempSync(join(tmpdir(), 'locai-parts-')); mkdirSync(join(d, 'scripts', 'probe'), { recursive: true }); copyFileSync(join(ROOT, 'scripts', 'probe', 'onit-script.json'), join(d, 'scripts', 'probe', 'onit-script.json')); return d; };
const fetchWith = (routes) => async (url) => { const u = String(url), k = Object.keys(routes).find((x) => u.includes(x)); return { ok: true, status: 200, json: async () => (k ? routes[k] : { days: 90 }) }; };
const q = (at, o = {}) => ({ at, sessionId: o.session ?? 's', answeredBy: 'qwen', stages: { speechEnd: at, turnStart: at + 10, turnEnd: at + (o.len ?? 8000) }, route: {}, outcome: { delivery: 'heard' },
  qwen: { promptTokens: 2000, cachedPromptTokens: o.cached ?? 1400, promptReadMs: o.read ?? 1200, ...(o.warm ? { warmRead: o.warm } : {}) }, text: { prompt: 'x', response: 'y' } });

test('C5 warm read: outcomes counted, and the cached share back to back against after a pause', () => {
  const recs = [q(T, { cached: 700, warm: { state: 'read', history: false, ms: 900, agoMs: 300 } }), q(T + 9000, { cached: 1000, read: 1700, warm: { state: 'yielded', history: true } }),
    q(T + 20_000, { cached: 1100, warm: { state: 'pending', history: true } }), q(T + 200_000, { cached: 1800, read: 500, warm: { state: 'read', history: true, ms: 1500, agoMs: 2400 } })];
  const m = warmReadMetrics(recs);
  assert.deepEqual([m.qwenTurns, m.withWarmRecord, m.warmRead, m.warmYielded, m.warmPending, m.warmWithHistory], [4, 4, 2, 1, 1, 1]);
  // Round 2 (Q1): "after a pause" = the warm read had finished at least 1.5 s before the turn (the speed check now waits for it).
  assert.deepEqual([m.backToBackTurns, m.afterPauseTurns, m.afterPauseCachedSharePct, m.afterPauseReadMedianMs], [3, 1, 90, 500], 'a turn that began while the warm read ran, gave way, or had just ended is back to back');
  assert.equal(warmReadMetrics([q(T)]).withWarmRecord, 0, 'records from before this build simply have no warm-read record');
});

test('C6 voice start: the parts per turn, and the code names the largest', () => {
  const v = (o) => ({ at: T, answeredBy: o.by ?? 'qwen', voiceStart: o });
  const m = voiceStartMetrics([v({ wordsToRequestMs: 400, requestToSoundMs: 4200, queueWaitMs: 100, synthFirstAudioMs: 4000, brainStillWriting: true, firstSentenceChars: 60 }),
    v({ wordsToRequestMs: 500, requestToSoundMs: 3800, queueWaitMs: 120, synthFirstAudioMs: 3600, brainStillWriting: true, firstSentenceChars: 80 }),
    v({ wordsToRequestMs: 450, requestToSoundMs: 700, queueWaitMs: 80, synthFirstAudioMs: 600, brainStillWriting: false, firstSentenceChars: 50 }),
    v({ by: 'apple', wordsToRequestMs: 100, requestToSoundMs: 120, brainStillWriting: false })]);
  assert.deepEqual([m.qwenWithParts, m.qwenBrainStillWriting, m.qwenSoundWhileWritingMedianMs, m.qwenSoundAfterWritingMedianMs, m.appleRequestToSoundMedianMs], [3, 2, 4000, 700, 120]);
  assert.equal(voiceStartCode(m), 'SYNTHESIS_WHILE_QWEN_WRITES');
  assert.equal(voiceStartCode(voiceStartMetrics([v({ wordsToRequestMs: 300, requestToSoundMs: 3000, behindAckMs: 2600, synthFirstAudioMs: 300, queueWaitMs: 50 })])), 'LARGEST_BEHIND_ACKNOWLEDGMENT');
  assert.equal(voiceStartCode(voiceStartMetrics([{ at: T, answeredBy: 'qwen' }])), 'NOT_RECORDED_ON_THIS_BUILD');
});

test('C9 head start: adopted and dropped counted with their costs; a loss is said, never assumed', () => {
  const h = (headStart, o = {}) => ({ at: T, answeredBy: headStart === 'adopted' ? 'qwen' : 'apple', route: { headStart, preScreen: 'question-word', tier: 'apple-model' }, stages: { speechEnd: T, firstAudioOut: T + (o.answer ?? 5000) },
    waits: [{ name: 'routing-decision', ms: o.decision ?? 1400 }], apple: headStart === 'dropped' ? { ttftMs: o.ttft ?? 2800 } : null, qwen: headStart === 'adopted' ? { promptReadMs: 900 } : null });
  const plainApple = { at: T, answeredBy: 'apple', route: { path: 'light' }, stages: {}, apple: { ttftMs: 1700 } };
  const loss = headStartMetrics([h('adopted'), h('dropped'), h('dropped'), h('dropped'), h('dropped'), plainApple]);
  assert.deepEqual([loss.adopted, loss.dropped, loss.droppedCostToAppleMs], [1, 4, 1100]);
  assert.equal(headStartCode(loss), 'LOSS_MORE_DROPPED_THAN_ADOPTED');
  assert.equal(headStartCode(headStartMetrics([h('adopted'), h('adopted'), h('adopted'), h('dropped'), h('dropped')])), 'GAIN_MORE_ADOPTED_THAN_DROPPED');
  assert.equal(headStartCode(headStartMetrics([h('adopted')])), 'TOO_FEW_TO_JUDGE', 'one adopted head start (onit-a) is not enough to judge');
  assert.equal(headStartCode(headStartMetrics([plainApple])), 'NO_HEAD_STARTS');
});

test('load: the code names where the slowest call went', () => {
  const l = (load) => ({ at: T, load });
  assert.equal(loadCode(loadMetrics([l({ calls: 3, pageWorstMs: 4100, launcherWorstMs: 40, nativeWorstMs: 12, lagWorstMs: 80, stalledWorstMs: 3900 })])), 'SLOWEST_BROWSER_HELD_REQUESTS');
  assert.equal(loadCode(loadMetrics([l({ calls: 3, pageWorstMs: 4100, launcherWorstMs: 4000, nativeWorstMs: 3900, lagWorstMs: 60, stalledWorstMs: 5 })])), 'SLOWEST_NATIVE_APP_SLOW');
  assert.equal(loadCode(loadMetrics([l({ calls: 3, pageWorstMs: 4100, launcherWorstMs: 4000, nativeWorstMs: 20, lagWorstMs: 60, stalledWorstMs: 5 })])), 'SLOWEST_LAUNCHER_SLOW');
  assert.equal(loadCode(loadMetrics([l({ calls: 3, pageWorstMs: 4100, launcherWorstMs: 30, nativeWorstMs: 20, lagWorstMs: 3800, stalledWorstMs: 5 })])), 'SLOWEST_PAGE_THREAD_BUSY');
  assert.equal(loadCode(loadMetrics([l({ calls: 2, pageWorstMs: 90, lagWorstMs: 0 })])), 'NO_SLOW_CALLS');
  assert.equal(loadCode(loadMetrics([{ at: T }])), 'NOT_RECORDED_ON_THIS_BUILD');
});

test('P4 spoken part: five sentences found by their words; how each was closed, cut-offs, restarts, starts; no text in the numbers', () => {
  assert.equal(SPOKEN.length, 5);
  assert.deepEqual([spokenMatch('what is that'), spokenMatch('What is the capital of France'), spokenMatch('tell me in one sentence why the sky is blue'), spokenMatch('thanks that helps'), spokenMatch('play some music')], ['p1', 'p2', 'p3', 'p5', null]);
  const s = (text, at, o = {}) => ({ at, answeredBy: 'apple', stages: { speechEnd: at, firstAudioOut: at + (o.sound ?? 1500), turnEnd: at + 5000 }, finish: o.finish, waits: o.waits ?? [{ name: 'end-of-speech-delay', ms: o.finish?.silenceMs ?? 2200 }],
    outcome: { delivery: o.why ? 'cancelled' : 'heard', ...(o.why ? { unheardReason: o.why } : {}), ...(o.cutOff ? { cutOff: true } : {}) }, ...(o.ack ? { ack: o.ack } : {}), text: { prompt: text, response: 'never read' } });
  const quick = { rule: 'complete-request', silenceMs: 350 }, slow = { rule: 'default', silenceMs: 2200 };
  const recs = [s('What is that?', T, { finish: quick }), s('What is the capital of France?', T + 10_000, { finish: quick }),
    s('Tell me', T + 20_000, { finish: slow, why: 'late-revision', cutOff: true }), s('Tell me, in one sentence, why the sky is blue.', T + 20_400, { finish: slow, cutOff: true, waits: [{ name: 'revision-settle', ms: 380 }, { name: 'end-of-speech-delay', ms: 2200 }], ack: { doing: 'thinking', line: 0, heard: true } }),
    s('I am thinking about moving my desk closer to the window so what should I check first', T + 40_000, { finish: quick }), s('Thanks, that helps.', T + 50_000, { finish: slow })];
  const m = spokenMetrics(recs, [{ kind: 'conversation-start', outcome: 'answered', firstSoundMs: 2100 }]);
  assert.deepEqual([m.sentencesHeard, m.replies, m.finishCompleteRequest, m.finishDefault, m.finishCompleteMedianMs, m.cutOffs, m.restarts, m.revisionSettleMedianMs, m.pointingClosedEarly, m.starts, m.startsAnswered, m.ackHeard],
    [5, 5, 3, 2, 350, 1, 0, 380, true, 1, 1, 1], '"Tell me" alone matched no sentence; the full sentence carries the cut-off');
  assert.doesNotMatch(JSON.stringify(m), /sky|France|desk|never read/);
  // Round 2 (Q6, R1–R3, R7): sentence 1 is asked about and starts no look; Ty's own answer follows it; sentence 4 starts nothing.
  const ask = { ...s('What is that?', T, { finish: { rule: 'default', silenceMs: 1400, early: { partials: 2, held: 0, qualified: false, finalQualified: true, sinceChangeMs: 1400 } } }), sessionId: 'c', answeredBy: 'none', route: { intent: 'clarify' } };
  const own = { ...s('the mug in my hand', T + 6000, { finish: slow, waits: [{ name: 'pointing-read', ms: 900 }, { name: 'look-capture', ms: 700 }] }), sessionId: 'c', route: { intent: 'look' } };
  const m2 = spokenMetrics([ask, own, ...recs.slice(1).map((r) => ({ ...r, sessionId: 'c' }))], []);
  assert.deepEqual([m2.pointingAsked, m2.pointingLooked, m2.answerFound, m2.answerReadByModel, m2.answerReadMs, m2.answerLooked, m2.sentence4Found, m2.sentence4Looked], [true, false, true, true, 900, true, true, false]);
  assert.deepEqual([m2.pointingPartials, m2.pointingLastPartialComplete, m2.pointingFinalComplete, m2.defaultClosesCompleteOnlyAtFinal], [2, false, true, 1], 'why the short silence did not close sentence 1 is on the receipt');
  const looked = spokenMetrics([ask, { ...recs[4], sessionId: 'c', route: { intent: 'look' } }], []);
  assert.equal(looked.sentence4Looked, true, 'a look on the desk sentence is seen');
  assert.ok(Object.keys(m2).length <= 64, `${Object.keys(m2).length} metrics fit a receipt`);
});

test('P3: a step that waits says so with a sound, sets its marker, and "r" reads the last run again without resetting it', async () => {
  const root = tmpRoot();
  try {
    let out = ''; const asked = [];
    const ctx = (answer, now) => ({ root, now: () => now, settleMs: 0, silent: true, out: { write: (s) => { out += s; } }, ask: async (qn) => { asked.push(qn); return answer; }, fetchImpl: fetchWith({}) });
    const first = await ownerPart(ctx('y', T), 'speed', ASK_SPEED);
    assert.deepEqual([first.since, first.reread, readMarkers({ root }).speed], [T, false, T]);
    assert.match(out, /\u0007/); assert.match(out, /WAITING FOR YOU/);
    assert.doesNotMatch(asked[0], /r to read the last run/, 'nothing to read again the first time');
    const again = await ownerPart(ctx('r', T + 600_000), 'speed', ASK_SPEED);
    assert.deepEqual([again.since, again.reread, readMarkers({ root }).speed], [T, true, T], 'the marker from the run itself is used and kept');
    assert.match(asked[1], /r to read the last run again/);
    assert.equal((await ownerPart(ctx('s', T + 700_000), 'speed', ASK_SPEED)).out.code, 'OWNER_SKIPPED');
    assert.equal(readMarkers({ root }).speed, T);
    for (const a of [ASK_SPEED, ASK_SPOKEN, ASK_DESK]) assert.match(a, /about (five|four) minutes|sandbox VM/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('P2: the speed step states the real duration; a reply the script ended is not "never heard"; kinds are counted by what LocAI did', async () => {
  const root = tmpRoot();
  try {
    const script = loadScript(root).filter((t) => t.part === 'speed');
    const turns = script.map((t, i) => ({ turnId: `r${i}`, at: T + 1000 + i * 9000, sessionId: 's', answeredBy: t.kind === 'light' ? 'apple' : 'qwen',
      stages: { speechEnd: T + 1000 + i * 9000, turnStart: T + 1010 + i * 9000, firstAudioOut: T + 2500 + i * 9000, turnEnd: T + 8000 + i * 9000 },
      route: t.kind === 'light' ? { path: 'light' } : t.id === 't3' ? { path: 'slow', preScreen: 'follow-up' } : t.kind === 'follow-up' ? { path: 'slow', preScreen: 'follow-up' } : { path: 'slow', preScreen: 'question-word' },
      outcome: { delivery: 'interrupted', unheardReason: 'script-ended' }, qwen: null, apple: null, text: { prompt: t.text, response: 'never read' } }));
    const ctx = { root, now: () => T, settleMs: 0, silent: true, out: { write: () => undefined }, ask: async () => 'y', fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns } }) };
    const r = await speedLightStep(ctx);
    assert.equal(r.status, 'pass');
    assert.deepEqual([r.metrics.turns, r.metrics.speedCheckDurationMs, r.metrics.scriptEnded], [5, 14 * 9000 + 6990, 15], 'fifteen sentences in about two minutes here; the receipt carries the real figure');
    assert.deepEqual([unheardOf(turns).n, unheardOf(turns).of], [0, 15], 'ended by the script after its first sound: heard');
    const k = await kindCountsStep(ctx);
    assert.deepEqual([k.code, k.metrics.thinkingByScript, k.metrics.thinkingByWhatLocaiDid, k.metrics.followUpByScript, k.metrics.followUpByWhatLocaiDid, k.metrics.relabelled], ['SOME_TURNS_COUNTED_BY_WHAT_LOCAI_DID', 5, 4, 3, 4, 1],
      'a "thinking" sentence LocAI kept with Qwen as a follow-up counts as a follow-up, here and on the Health card');
    assert.equal(turnKind({ route: { path: 'slow', preScreen: 'follow-up' } }, 'thinking'), 'follow-up');
    assert.equal(turnKind({ route: {} }, 'thinking'), 'thinking', 'the script\'s label decides only when the record says nothing');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('P5: the check-up runs only when the prompt text changed since the last passing run on this Mac', async () => {
  const root = tmpRoot();
  try {
    let runs = 0, text = { old: 'old layout', new: 'new layout' };
    const ctx = () => ({ root, now: () => T, checkupInstructions: async () => text, checkupRun: async () => { runs++; return { status: 'pass', code: 'CHECKUP_NEW_AT_LEAST_OLD', metrics: {} }; } });
    assert.equal((await checkupGatedStep(ctx())).code, 'CHECKUP_NEW_AT_LEAST_OLD');
    const second = await checkupGatedStep(ctx());
    assert.deepEqual([second.status, second.code, runs], ['not-run', 'PROMPT_UNCHANGED_SINCE_PASS', 1], 'same text: not run, and never called a pass');
    // Round 2 (Q5): the passing run's scores come back with it; a marker from before this build (no scores) runs once more.
    writeFileSync(join(root, '.locai', 'probe', 'onit-checkup-pass.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(root, '.locai', 'probe', 'onit-checkup-pass.json'), 'utf8')), metrics: { contextQwenOldPassed: 4, contextQwenNewPassed: 5 } }));
    const withScores = await checkupGatedStep(ctx());
    assert.deepEqual([withScores.status, withScores.metrics.contextQwenNewPassed, withScores.metrics.scoresFromEarlierRun, runs], ['not-run', 5, true, 1]);
    const marker = JSON.parse(readFileSync(join(root, '.locai', 'probe', 'onit-checkup-pass.json'), 'utf8')); delete marker.metrics;
    writeFileSync(join(root, '.locai', 'probe', 'onit-checkup-pass.json'), JSON.stringify(marker));
    const old = await checkupGatedStep(ctx());
    assert.deepEqual([old.code, old.metrics.ranAgainForItsScores, runs], ['CHECKUP_NEW_AT_LEAST_OLD', true, 2], 'no scores kept: it runs once more so the receipt has them');
    runs = 1;
    text = { old: 'old layout', new: 'new layout, one line changed' };
    const third = await checkupGatedStep(ctx());
    assert.deepEqual([third.code, third.metrics.promptChangedSincePass, runs], ['CHECKUP_NEW_AT_LEAST_OLD', true, 2]);
    const failing = { root, now: () => T, checkupInstructions: async () => ({ old: 'a', new: 'b' }), checkupRun: async () => ({ status: 'fail', code: 'CHECKUP_NEW_WORSE', metrics: {} }) };
    await checkupGatedStep(failing); let again = 0;
    await checkupGatedStep({ ...failing, checkupRun: async () => { again++; return { status: 'fail', code: 'CHECKUP_NEW_WORSE', metrics: {} }; } });
    assert.equal(again, 1, 'a failing run is never remembered as passing');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('P6: fm respond --model pcc on LocAI\'s own sentence and a synthetic picture, at most two calls; report only', async () => {
  const calls = [];
  const fmRun = async (cmd, args) => { calls.push([cmd, ...args]); return { ms: args.includes('--image') ? 4200 : 2100, code: 0, chars: 30 }; };
  const cloud = { at: T - 1000, answeredBy: 'cloud', stages: { speechEnd: T - 1000, firstAudioOut: T + 5000 }, waits: [{ name: 'private-cloud', ms: 5200 }] };
  const r = await pccStep({ fmRun, now: () => T, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [cloud] } }) });
  assert.deepEqual([r.status, r.code, r.metrics.calls, r.metrics.textMs, r.metrics.pictureMs, r.metrics.shortcutTurnsWeek, r.metrics.shortcutWaitMedianMs], ['pass', 'MEASURED_TEXT_AND_PICTURE', 2, 2100, 4200, 1, 5200]);
  assert.ok(calls.length <= PCC_MAX_CALLS && calls.every((c) => c[0] === 'fm' && c[1] === 'respond' && c[3] === 'pcc'));
  assert.equal(calls[0].at(-1), PCC_SENTENCE, 'only LocAI\'s own fixed sentence is sent, never a turn\'s words');
  assert.doesNotMatch(JSON.stringify(r), /sky|shape/);
  assert.equal((await pccStep({ fmRun: async () => ({ ms: 3, code: 'ENOENT', chars: 0 }), now: () => T, fetchImpl: fetchWith({}) })).code, 'FM_NOT_FOUND');
  const noPic = await pccStep({ fmRun: async (_c, a) => (a.includes('--image') ? { ms: 50, code: 2, chars: 0 } : { ms: 1900, code: 0, chars: 12 }), now: () => T, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [] } }) });
  assert.deepEqual([noPic.code, noPic.metrics.pictureExit], ['MEASURED_TEXT_ONLY', 2], 'a picture the tool will not take is reported with its exit code, not as a failure of LocAI');
});

// ── Corrective round 3 ──
const noText2 = (x) => assert.doesNotMatch(JSON.stringify(x), /never read|sky|shape/);

test('Q2: the step runs its own tool calls, never the kit\'s spawnSync; on a miss the receipt says what this process saw of fm', async () => {
  // The c4e3f88 receipt: ctx.exec is the kit's spawnSync wrapper (no ms/code/chars). It must be left alone.
  let kitExecCalled = 0;
  const kitExec = () => { kitExecCalled++; return { status: 0, stdout: '' }; };
  const enoent = Object.assign(new Error('x'), { code: 'ENOENT' }), eperm = Object.assign(new Error('x'), { code: 'EPERM' });
  const fs = { existsSync: () => true, lstatSync: () => ({ isSymbolicLink: () => false, isFile: () => true }), realpathSync: () => '/usr/bin/fm', accessSync: () => { throw eperm; }, X_OK: 1 };
  const whichRun = async () => ({ ms: 4, code: 0, chars: 12, out: '/usr/bin/fm' });
  const calls = [];
  const fmRun = async (cmd, args) => { calls.push([cmd, ...args]); return cmd === '/usr/bin/script' ? { ms: 30, code: 1, chars: 0, error: 'Operation not permitted', stderrFirst: 'Operation not permitted' } : { ms: 20, code: 'SPAWN_FAILED', chars: 0, error: 'EPERM', errno: 'EPERM' }; };
  const r = await pccStep({ exec: kitExec, fmRun, fs, whichRun, env: { PATH: '/bin:/usr/bin' }, now: () => T, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [] } }) });
  assert.equal(kitExecCalled, 0, 'the kit\'s spawnSync wrapper is never used for fm');
  assert.deepEqual([r.status, r.code, r.metrics.calls <= PCC_MAX_CALLS, calls.length], ['not-run', 'FM_DID_NOT_ANSWER', true, 2], 'a launch that fails at once is retried inside a terminal: two calls, no more');
  assert.deepEqual([r.metrics.fmExists, r.metrics.fmIsFile, r.metrics.fmIsSymlink, r.metrics.fmExecutable, r.metrics.usrBinOnPath, r.metrics.whichFound, r.metrics.textExit, r.metrics.textInTerminalExit, r.metrics.textCouldNotStart],
    [true, true, false, false, true, true, -1, 1, true]);
  assert.deepEqual([r.detail.fmType, r.detail.fmRealpath, r.detail.fmAccess, r.detail.whichResult, r.detail.textEnd, r.detail.textErrno, r.detail.textInTerminalStderr],
    ['file', 'same-path', 'EPERM', '/usr/bin/fm', 'SPAWN_FAILED', 'EPERM', 'Operation not permitted']);
  // A signal, and a tool that is simply not there.
  const killed = await pccStep({ fmRun: async () => ({ ms: 9000, code: 'KILLED', chars: 0, signal: 'SIGKILL', error: 'ended by SIGKILL' }), fs, whichRun: async () => ({ ms: 3, code: 1, chars: 0, error: '' }), env: { PATH: '/bin' }, now: () => T, fetchImpl: fetchWith({}) });
  assert.deepEqual([killed.detail.textSignal, killed.metrics.usrBinOnPath, killed.metrics.whichFound, killed.detail.whichResult], ['SIGKILL', false, false, 'exit 1']);
  const gone = await pccStep({ fmRun: async () => ({ ms: 3, code: 'ENOENT', chars: 0, errno: 'ENOENT' }), fs: { ...fs, existsSync: () => false, lstatSync: () => { throw enoent; }, realpathSync: () => { throw enoent; }, accessSync: () => { throw enoent; } }, whichRun: async () => ({ ms: 3, code: 1, chars: 0 }), env: {}, now: () => T, fetchImpl: fetchWith({}) });
  assert.deepEqual([gone.code, gone.metrics.fmExists, gone.detail.fmType, gone.detail.fmRealpath, gone.detail.fmAccess], ['FM_NOT_FOUND', false, 'none', 'unresolvable-ENOENT', 'ENOENT']);
  // fmFacts alone: a symlink into the system area.
  const link = await fmFacts({ fs: { ...fs, lstatSync: () => ({ isSymbolicLink: () => true, isFile: () => false }), realpathSync: () => '/System/Cryptexes/OS/usr/bin/fm', accessSync: () => undefined }, whichRun, env: { PATH: '/usr/bin' } });
  assert.deepEqual([link.detail.fmType, link.detail.fmRealpath, link.detail.fmAccess, link.metrics.fmExecutable], ['symlink', 'system', 'OK', true]);
  // The detail reaches the receipt (the probe list marks onit-a-pcc "detail": true) and the comment the owner reads before posting; it is scrubbed.
  const withHome = { ...r, detail: { ...r.detail, textStderr: 'cannot open /Users/someone/x for ty@example.com' } };
  const clean = sanitizeResult('onit-a-pcc', withHome, { allowDetail: true });
  assert.equal(clean.detail.fmAccess, 'EPERM'); assert.doesNotMatch(JSON.stringify(clean), /someone|example\.com/);
  const ident = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false, expectedCommit: 'a'.repeat(40) };
  const receipt = buildReceipt({ identity: ident, stage: 'onit-a-week', probeListSha256: 'c'.repeat(64), mac: {}, results: [{ id: 'onit-a-pcc', ...withHome }], startedAt: '2026-11-17T10:00:00Z', finishedAt: '2026-11-17T10:01:00Z', detailFor: () => true });
  assert.match(renderComment(receipt), /fmAccess: EPERM/); assert.match(renderComment(receipt), /whichResult: \/usr\/bin\/fm/);
  assert.ok(JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8')).probes['onit-a-pcc'].detail === true, 'the probe list lets the not-run result carry detail');
  noText2(r);
});

test('Q3: one rule for "never heard": the speed check\'s own ended replies are counted apart, in onit-week and in onit-a-unheard alike', () => {
  const rec = (at, why, delivery = why ? 'cancelled' : 'heard') => ({ at, answeredBy: 'apple', stages: {}, outcome: { delivery, ...(why ? { unheardReason: why } : {}) } });
  const recs = [rec(1), rec(2), rec(3, 'script-ended', 'interrupted'), rec(4, 'script-ended', 'interrupted'), rec(5, 'script-ended', 'interrupted'), rec(6, 'replaced-before-sound'), rec(7, 'talked-over', 'interrupted'), rec(8, undefined, 'interrupted')];
  const shared = neverHeardCounts(recs);
  assert.deepEqual([shared.neverHeard, shared.of, shared.scriptEnded, shared.replacedBeforeSound, shared.reasons], [2, 7, 3, 1, { TalkedOver: 1, NotRecorded: 1 }]);
  const week = turnMetrics(recs), um = unheardMetrics([], recs);
  assert.deepEqual([week.neverHeard, week.scriptEnded, week.replacedBeforeSound, week.neverHeardOf, week.unheardTalkedOver], [2, 3, 1, 7, 1], 'onit-week no longer counts the script-ended replies as never heard');
  assert.deepEqual([um.weekNeverHeard, um.weekScriptEnded, um.weekReplacedBeforeSound, um.weekTurns], [week.neverHeard, week.scriptEnded, week.replacedBeforeSound, 8], 'both probes give the same numbers');
  assert.deepEqual([unheardOf(recs).n, unheardOf(recs).of], [2, 7], 'and the same as Health');
  for (const k of Object.keys(week)) assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/);
});

test('Q4: the spoken part FAILS when a sentence gets no reply or is not found', async () => {
  const root = tmpRoot();
  try {
    const ctx = (turns) => ({ root, now: () => T, settleMs: 0, silent: true, out: { write: () => undefined }, ask: async () => 'y', fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns } }) });
    const turn = (i, text, o = {}) => ({ turnId: `s${i}`, at: T + 1000 + i * 9000, sessionId: 'c', answeredBy: o.none ? 'none' : 'apple', stages: { speechEnd: T + 1000 + i * 9000, turnStart: T + 1010 + i * 9000, ...(o.silent ? {} : { firstAudioOut: T + 2500 + i * 9000 }), turnEnd: T + 8000 + i * 9000 },
      route: o.intent ? { intent: o.intent } : {}, finish: { rule: 'default', silenceMs: 1500 }, outcome: { delivery: o.silent ? 'cancelled' : 'heard', ...(o.silent ? { unheardReason: 'error' } : {}) }, text: { prompt: text, response: 'never read' } });
    const all = (o = {}) => SPOKEN.map((x, i) => turn(i, x.text, { ...(i === 0 ? { intent: 'clarify', none: true } : {}), ...(o[x.id] ?? {}) }));
    const one = await spokenStep(ctx([all()[0]]));
    assert.deepEqual([one.status, one.code, one.metrics.sentencesHeard], ['fail', 'SOME_SENTENCES_NOT_FOUND', 1], 'one of five found: a fail, no longer a pass');
    const silent = await spokenStep(ctx(all({ p3: { silent: true } })));
    assert.deepEqual([silent.status, silent.code, silent.metrics.sentencesHeard, silent.metrics.sentencesReplied], ['fail', 'SOME_SENTENCES_NO_REPLY', 5, 4]);
    const good = await spokenStep(ctx(all()));
    assert.equal(good.status, 'pass'); assert.equal(good.metrics.sentencesReplied, 5);
    noText2(good);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('R-K1: late revisions by outcome and the finish rule, for the speed check and the week', () => {
  const lr = (kind, rule) => ({ at: T, transcriptionReceipt: { voiceTiming: { closedOn: 'final', lateRevision: kind } }, ...(rule ? { finish: { rule, silenceMs: 400 } } : {}), outcome: { delivery: 'heard' } });
  const week = [lr('new-turn', 'default'), lr('new-turn', 'complete-request'), lr('restarted', 'default'), lr('kept-reply-audible'), lr('kept-look-in-progress'), { at: T, outcome: { delivery: 'heard' } }, lr('bogus')];
  const m = lateRevisionCounts(week, 'week');
  assert.deepEqual([m.weekLateRevisionRecorded, m.weekLateRevisionNewTurn, m.weekLateRevisionRestarted, m.weekLateRevisionKeptReplyAudible, m.weekLateRevisionKeptLookInProgress], [5, 2, 1, 1, 1]);
  const c = cutOffMetrics([lr('restarted', 'complete-request')], week).metrics;
  assert.deepEqual([c.scriptLateRevisionRestarted, c.weekLateRevisionNewTurn, c.weekFinishCompleteRequest, c.weekFinishDefault, c.scriptFinishCompleteRequest], [1, 2, 1, 2, 1]);
  assert.ok(Object.keys(c).length <= 64);
  for (const k of Object.keys(c)) assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/);
  assert.equal(lateRevisionCounts([], 'script').scriptLateRevisionRecorded, 0, 'records that carry nothing say so');
});

test('R-K3: the warm read\'s difference by kind, with the median offset of each kind present, beside the cached figures', () => {
  const d = (kind, offset) => q(T, { warm: { state: 'read', differs: { kind, message: 2, offset } } });
  const recs = [d('none', 0), d('system-slow', 100), d('system-slow', 300), d('earlier-reply', 4000), d('this-turn', 50), q(T + 1, {}), q(T + 2, { warm: { state: 'read' } })];
  const m = warmDifferenceMetrics(recs, 'week');
  assert.deepEqual([m.weekDiffersRecorded, m.weekDiffersNone, m.weekDiffersSystemFixed, m.weekDiffersSystemSlow, m.weekDiffersSystemSlowOffsetMedian, m.weekDiffersEarlierOwner, m.weekDiffersEarlierReply, m.weekDiffersEarlierReplyOffsetMedian, m.weekDiffersThisTurn],
    [5, 1, 0, 2, 200, 0, 1, 4000, 1]);
  assert.equal('weekDiffersSystemFixedOffsetMedian' in m, false, 'no median for a kind that is not present');
  const w = warmReadMetrics(recs);
  assert.deepEqual([w.differsSystemSlow, w.differsSystemSlowOffsetMedian, w.qwenTurns], [2, 200, 7], 'in the warm-read step\'s figures');
  assert.ok(Object.keys(warmDifferenceMetrics([d('none', 1), d('system-fixed', 1), d('system-slow', 1), d('earlier-owner', 1), d('earlier-reply', 1), d('this-turn', 1)], 'week')).length <= 14);
});

test('R-K4: the five most frequent native calls by name: count, median and worst app time, median queue wait, median page time; keys are metric-safe', () => {
  const op = (name, page, native, queued) => ({ op: name, pageMs: page, ...(native != null ? { nativeMs: native } : {}), ...(queued != null ? { queuedMs: queued } : {}) });
  const turn = (ops) => ({ at: T, load: { calls: ops.length, ops, slowQueuedMs: Math.max(0, ...ops.map((o) => o.queuedMs ?? 0)) } });
  const recs = [turn([op('senses.appleModel.decide', 900, 800, 40), op('voice.speak', 200, 150, 10), op('a.b', 5, 1, 0)]), turn([op('senses.appleModel.decide', 1500, 1400, 500), op('voice.speak', 300, 250, 30)]),
    turn([op('senses.appleModel.decide', 700, 600, 20), op('c.d', 9), op('e.f', 9), op('g.h', 9), op('i.j', 9), op('k.l', 9)])];
  const m = opMetrics(recs);
  assert.deepEqual([opKey('senses.appleModel.decide'), m.opSensesAppleModelDecideCount, m.opSensesAppleModelDecideNativeMedianMs, m.opSensesAppleModelDecideNativeWorstMs, m.opSensesAppleModelDecideQueuedMedianMs, m.opSensesAppleModelDecidePageMedianMs],
    ['opSensesAppleModelDecide', 3, 800, 1400, 40, 900]);
  assert.deepEqual([m.opVoiceSpeakCount, m.opVoiceSpeakNativeMedianMs, m.opVoiceSpeakQueuedMedianMs], [2, 200, 20]);
  assert.equal(Object.keys(m).filter((k) => /Count$/.test(k)).length, 5, 'five names, the most frequent first');
  assert.equal(m.opNames, 8);
  assert.equal('opCDNativeMedianMs' in m, false, 'a call with no native time has no median for it');
  for (const k of Object.keys(m)) assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/);
  const lm = loadMetrics(recs);
  assert.deepEqual([lm.slowQueuedMedianMs, lm.slowQueuedWorstMs, lm.opSensesAppleModelDecideCount], [40, 500, 3], 'in the load step\'s figures');
  // A full, worst-case load figure still fits the kit\'s 64 metrics.
  const full = { calls: 5, pageWorstMs: 1, launcherWorstMs: 1, nativeWorstMs: 1, lagWorstMs: 1, stalledWorstMs: 1, firstByteWorstMs: 1, openWorst: 7, openKinds: { events: 1, reply: 1, desk: 1, poll: 1, warm: 1, call: 1 }, stalledNativeMs: 1, stalledStoreMs: 1, stalledModelMs: 1, slowQueuedMs: 1,
    ops: ['a.a', 'b.b', 'c.c', 'd.d', 'e.e', 'f.f'].map((n) => op(n, 1, 1, 1)) };
  const worst = loadMetrics([{ at: T, load: full, route: { decideMs: 100 }, waits: [{ name: 'routing-decision', ms: 1 }] }]);
  assert.ok(Object.keys(worst).length <= 64, `${Object.keys(worst).length} load metrics fit a receipt`);
  noText2(m);
});

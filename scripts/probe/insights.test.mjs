// v6.8.7.2 insights probes: exact Apple counts, one hardware sample, the LocAIEvals package build. Fake launcher only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run as appleCount } from './probes/insights-apple-count.mjs';
import { run as hardware } from './probes/insights-hardware-sample.mjs';
import { run as evalsBuild } from './probes/evals-package-build.mjs';

const ndjson = (frames) => new Response(frames.map(f => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
const json = (b, status = 200) => new Response(JSON.stringify(b), { status });

test('insights-apple-count: native counts pass; unsupported names the code; LocAI down is NOT RUN', async () => {
  const ok = await appleCount({ platform: 'darwin', fetchImpl: async () => ndjson([{ t: 'result', result: { counts: [5, 8, 12], basis: 'native' } }]) });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'EXACT'); assert.equal(ok.metrics.text3Tokens, 12);
  const no = await appleCount({ platform: 'darwin', fetchImpl: async () => ndjson([{ t: 'error', code: 'unsupported', message: 'no SDK' }]) });
  assert.equal(no.code, 'COUNT_UNSUPPORTED');
  const fixture = await appleCount({ platform: 'darwin', fetchImpl: async () => ndjson([{ t: 'result', result: { counts: [1, 2, 3], basis: 'fixture' } }]) });
  assert.equal(fixture.code, 'NOT_NATIVE', 'a fixture count is never reported as exact');
  const down = await appleCount({ platform: 'darwin', fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } });
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
  assert.equal((await appleCount({ platform: 'linux' })).status, 'not-run');
});

test('insights-hardware-sample: every field present passes; unknown heat or a missing process fails with names', async () => {
  const sample = { memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32e9, freeMemBytes: 8e9, availableMemBytes: 12e9, availableBasis: 'os', otherBytes: 20e9,
    processes: { voice: { running: true, residentBytes: 50e6 }, senses: { running: true, residentBytes: 40e6 }, browser: { running: false, residentBytes: null }, qwen: { running: true, residentBytes: 6e9 }, launcher: { running: true, residentBytes: 1e8 } } };
  const ok = await hardware({ platform: 'linux', fetchImpl: async () => json(sample) });
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.qwenMb, Math.round(6e9 / 1048576)); assert.equal(ok.metrics.browserRunning, false);
  const bad = await hardware({ platform: 'linux', fetchImpl: async () => json({ ...sample, thermalState: 'unknown', processes: { ...sample.processes, qwen: undefined }, systemSource: 'no LocAI app running' }) });
  assert.equal(bad.code, 'FIELDS_MISSING'); assert.match(bad.detail.missing, /thermalKnown/); assert.match(bad.detail.missing, /qwenMissing/);
});

test('evals-package-build: NOT RUN off macOS', async () => {
  assert.deepEqual(await evalsBuild({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

// Grid modernization (2026-11-17): a Mac with only the Command Line Tools (the sandbox VM) cannot build the package's
// tests; that is NOT APPLICABLE (v6.8.8.4 A6; was NOT RUN) with its reason, before any build is attempted. A Mac with Xcode still builds and is graded.
test('evals-package-build: NOT APPLICABLE (needs full Xcode) with only the Command Line Tools', async () => {
  const r = await evalsBuild({ platform: 'darwin', root: '/nonexistent' }, { chooseToolchain: () => ({ developerDir: null, basis: 'command-line-tools-only', selected: '/Library/Developer/CommandLineTools' }) });
  assert.equal(r.status, 'not-applicable', 'by design on that machine, not left undone (v6.8.8.4 A6)'); assert.equal(r.code, 'NEEDS_FULL_XCODE');
  assert.equal(r.metrics.xcodeUsed, false); assert.match(r.detail.why, /full Xcode.*check-up probe/);
});

// v6.8.7.2 insights-a — the Evaluations probe: Apple three judged samples through Apple's framework, then Qwen.
import { run as insightsEvals } from './probes/insights-evals.mjs';
const evalsLauncher = (over = {}) => {
  const results = { apple: { engine: 'apple-evaluations', judge: 'apple-on-device', samples: [{ scores: { correct: 1 } }, { scores: { correct: 0.5 } }, { judgeMissing: 'answer-refused-or-empty' }] }, qwen: { engine: 'apple-evaluations', judge: 'apple-on-device', samples: [{ scores: { correct: 4 } }, { scores: { correct: 4 } }, { scores: { correct: 4 } }] }, ...over.results };
  let subject = 'apple', n = 0;
  return async (url, init) => {
    const u = String(url);
    if (u.endsWith('/tai/evals/status')) return json({ engine: over.engine ?? 'swift', ready: true });
    if (u.endsWith('/tai/evals/run')) { const b = JSON.parse(init.body); subject = b.subjects[0]; assert.equal(b.size, 'probe'); assert.deepEqual(b.skills, ['fast-lane-quality']); n++; return json({ runId: `r${n}`, state: 'running', done: 0 }, 202); }
    if (u.includes('/tai/evals/progress')) return json({ runId: `r${n}`, state: over.state ?? 'done', done: 3, ...(over.clock ? { clock: over.clock } : {}) });
    if (u.includes('/tai/evals/result')) { const r = results[subject]; return json({ results: [{ suiteId: 'fast-lane-quality', subject, engine: r.engine, judge: r.judge, summary: { samples: r.samples.length, passed: 2 }, samples: r.samples, ...(r.timing ? { timing: r.timing } : {}) }] }); }
    return json({}, 404);
  };
};
test('insights-evals: Apple through the framework with a judge score, then Qwen, passes; each failure names its step', async () => {
  const ok = await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher() });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'EVALUATIONS_RAN'); assert.equal(ok.metrics.appleJudgeScored, 2); assert.equal(ok.metrics.qwenSamples, 3);
  assert.equal((await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher({ engine: 'fixture' }) })).code, 'ENGINE_NOT_SWIFT');
  assert.equal((await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher({ results: { apple: { engine: 'locai-checker', judge: 'apple-on-device', samples: [{}, {}, {}] } } }) })).code, 'FRAMEWORK_NOT_USED');
  assert.equal((await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher({ results: { apple: { engine: 'apple-evaluations', judge: 'apple-on-device', samples: [{}, {}, {}] } } }) })).code, 'JUDGE_NO_SCORE');
  const failed = await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher({ state: 'failed' }) });
  assert.equal(failed.code, 'APPLE_RUN_FAILED');
  assert.equal((await insightsEvals({ platform: 'linux' })).status, 'not-run');
});

// v6.8.7.2 insights-b — the check-up probes against a fake launcher (stateful: runs, samples, retention, voice).
import { readFileSync } from 'node:fs';
import { run as checkupQuick } from './probes/insights-checkup-quick.mjs';
import { run as checkupCancel } from './probes/insights-checkup-cancel.mjs';
import { run as checkupYield } from './probes/insights-checkup-yield.mjs';
import { run as summaryRoute } from './probes/insights-summary-route.mjs';
import { run as samplesRetention } from './probes/insights-samples-retention.mjs';
import { run as liveStops } from './probes/insights-live-stops.mjs';
import { run as noOllama } from './probes/insights-no-ollama.mjs';

const fakeLauncher = (o = {}) => {
  const st = { run: null, runs: 0, samples: o.samples ?? [{ at: Date.now() - 86_400_000 }], voice: false, sleepers: 0 };
  const f = async (url, init = {}) => {
    const u = String(url), post = init.method === 'POST', body = post ? JSON.parse(init.body) : null;
    if (u.endsWith('/tai/evals/status')) return json({ engine: o.engine ?? 'swift', ready: true });
    if (u.endsWith('/tai/evals/run')) {
      if (o.busy) return json({ code: 'busy', error: 'busy' }, 409);
      st.runs++; const total = body.size === 'full' ? 100 : 6;
      st.run = { runId: `r${st.runs}`, state: 'running', done: 0, total, body, reads: 0 };
      return json(st.run, 202);
    }
    if (u.includes('/tai/evals/progress')) {
      const r = st.run; r.reads++;
      if (r.state === 'running') {
        if (o.finishFast || r.body.size !== 'full') r.state = o.endState ?? 'done', r.done = r.total;
        else if (st.voice) r.state = 'yielded';
        else r.done += 5;
      }
      return json({ ...r, body: undefined });
    }
    if (u.endsWith('/tai/evals/cancel')) { const was = st.run.state === 'running'; if (was) st.run.state = 'cancelled'; if (o.cancelKeepsRunning) st.run.state = 'running'; return json({ cancelled: was }); }
    if (u.includes('/tai/evals/result')) {
      const eng = o.resultEngine ?? 'apple-evaluations';
      return json({ results: ['apple', 'qwen'].flatMap((subject) => ['routing-accuracy', 'latency'].map((suiteId) => ({ suiteId, subject, engine: eng, summary: { samples: 5, passed: 4 }, samples: [] }))).filter((r) => !(o.noQwen && r.subject === 'qwen')) });
    }
    if (u.endsWith('/tai/speech/status')) return json({ ok: true });
    if (u.endsWith('/tai/speech/command')) { if (body.cmd === 'start') { if (o.voiceRefused) return json({ error: 'no voice' }, 409); st.voice = true; } if (body.cmd === 'stop') st.voice = false; return json({ ok: true }, 202); }
    if (u.includes('/tai/telemetry/samples')) return json({ samples: st.samples });
    if (u.endsWith('/tai/telemetry/retention')) return json({ days: o.retentionDays ?? 90 });
    if (u.endsWith('/tai/insights/health')) { if (post) return json({ error: 'GET only.' }, 405); if (o.liveStores) st.samples.push({ at: Date.now() }); return json({ memoryPressure: 'normal' }); }
    if (u.includes('/tai/insights/summary')) {
      const range = new URL(u).searchParams.get('range');
      const b = { range, turns: 4, models: { apple: {}, qwen: {} }, routing: {}, byIntent: {}, skills: [], lastCheckup: null, hardware: [{}], retentionDays: null };
      if (o.dropSection) delete b[o.dropSection];
      return json(b);
    }
    if (u.endsWith('/status')) return json({ comfy: false, forge: false, repo: true, ...(o.status ?? {}) });
    return json({}, 404);
  };
  f.st = st;
  // the evaluation run records one sample when it finishes
  const inner = f; const wrapped = async (url, init) => { const r = await inner(url, init); if (String(url).includes('/tai/evals/progress') && st.run.state === 'done' && !st.run.stored && !o.noStore) { st.run.stored = true; st.samples.push({ at: Date.now() }); } return r; };
  wrapped.st = st; return wrapped;
};
const ctxOf = (o, extra = {}) => ({ platform: 'darwin', pollMs: 1, sleep: async () => {}, fetchImpl: fakeLauncher(o), ...extra });

test('insights-checkup-quick: both models complete with per-skill pass counts; each failure names its step', async () => {
  const ok = await checkupQuick(ctxOf());
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'CHECKUP_DONE'); assert.equal(ok.metrics.routingAccuracyApplePassed, 4); assert.equal(ok.metrics.latencyQwenPassed, 4); assert.equal(ok.metrics.engineIsAppleEvaluations, true); assert.ok(ok.metrics.durationMs >= 0);
  assert.equal((await checkupQuick(ctxOf({ engine: 'fixture' }))).code, 'ENGINE_NOT_SWIFT');
  assert.equal((await checkupQuick(ctxOf({ resultEngine: 'fixture' }))).code, 'FRAMEWORK_NOT_USED');
  assert.equal((await checkupQuick(ctxOf({ endState: 'failed' }))).code, 'CHECKUP_FAILED');
  assert.equal((await checkupQuick(ctxOf({ noQwen: true }))).code, 'SUBJECT_NO_RESULT');
  assert.equal((await checkupQuick(ctxOf({ busy: true }))).code, 'RUN_BUSY');
  assert.equal((await checkupQuick({ platform: 'linux' })).status, 'not-run');
  const down = await checkupQuick({ platform: 'darwin', fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } });
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
});

test('insights-checkup-cancel: cancelled mid-way and done stops moving; a refused cancel or early finish fails by name', async () => {
  const ok = await checkupCancel(ctxOf());
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'CANCELLED_AND_STOPPED'); assert.ok(ok.metrics.doneBeforeCancel > 0); assert.equal(ok.metrics.doneAfterCancel, ok.metrics.doneAfterSecondRead);
  assert.equal((await checkupCancel(ctxOf({ finishFast: true }))).code, 'FINISHED_BEFORE_CANCEL');
  assert.equal((await checkupCancel(ctxOf({ cancelKeepsRunning: true }, { cancelDeadlineMs: 20 }))).code, 'STILL_RUNNING_AFTER_CANCEL');
  assert.equal((await checkupCancel(ctxOf({ busy: true }))).code, 'RUN_BUSY');
});

test('insights-checkup-yield: voice start yields the run; no owner is NOT RUN; refused voice start fails by name', async () => {
  const ok = await checkupYield(ctxOf({}, { ask: async () => 'y' }));
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'YIELDED');
  const twin = await checkupYield(ctxOf({}, { twin: true, platform: 'linux' }));
  assert.equal(twin.code, 'YIELDED');
  assert.equal((await checkupYield(ctxOf())).code, 'OWNER_CHECK_NEEDED');
  assert.equal((await checkupYield(ctxOf({}, { ask: async () => 's' }))).code, 'OWNER_SKIPPED');
  assert.equal((await checkupYield(ctxOf({ voiceRefused: true }, { ask: async () => 'y' }))).code, 'VOICE_START_409');
  assert.equal((await checkupYield(ctxOf({ finishFast: true }, { ask: async () => 'y' }))).code, 'FINISHED_BEFORE_VOICE');
});

test('insights-summary-route: every section for today, 7d and 30d; a missing section is named', async () => {
  const ok = await summaryRoute(ctxOf());
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.range30dHardwareSamples, 1); assert.equal(ok.metrics['range7dHasLastCheckup'], false);
  const bad = await summaryRoute(ctxOf({ dropSection: 'lastCheckup' }));
  assert.equal(bad.code, 'SECTION_MISSING'); assert.equal(bad.detail.missing, 'lastCheckup');
  assert.equal((await summaryRoute(ctxOf({ dropSection: 'retentionDays' }))).detail.missing, 'retentionDays');
});

test('insights-samples-retention: a run adds a sample; an unpruned old sample or a missing sample fails by name', async () => {
  const ok = await samplesRetention(ctxOf());
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'STORED_AND_PRUNED'); assert.equal(ok.metrics.added, 1); assert.equal(ok.metrics.retentionDays, 90);
  assert.equal((await samplesRetention(ctxOf({ noStore: true }))).code, 'SAMPLE_NOT_STORED');
  const old = await samplesRetention(ctxOf({ samples: [{ at: Date.now() - 100 * 86_400_000 }] }));
  assert.equal(old.code, 'NOT_PRUNED_TO_RETENTION'); assert.equal(old.metrics.olderThanRetention, 1);
});

test('insights-live-stops: three live reads store nothing and POST is refused; a stored read fails by name', async () => {
  const ok = await liveStops(ctxOf());
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.reads, 3); assert.equal(ok.metrics.postRefused, true); assert.equal(ok.metrics.before, ok.metrics.after);
  assert.equal((await liveStops(ctxOf({ liveStores: true }))).code, 'LIVE_READ_STORED');
});

test('insights-no-ollama: absent passes; an ollama field at any depth fails with where; LocAI down is NOT RUN', async () => {
  assert.equal((await noOllama(ctxOf())).code, 'ABSENT');
  const bad = await noOllama(ctxOf({ status: { backends: { Ollama: true } } }));
  assert.equal(bad.code, 'OLLAMA_PRESENT'); assert.equal(bad.detail.at, 'backends.Ollama');
  const down = await noOllama({ fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } });
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
});

test('insights-b: the stage is insights-a plus the seven check-up probes (apple count stays), each with failure detail', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  const added = ['insights-checkup-quick', 'insights-checkup-cancel', 'insights-checkup-yield', 'insights-summary-route', 'insights-samples-retention', 'insights-live-stops', 'insights-no-ollama'];
  assert.deepEqual(list.stages['insights-b'], [...list.stages['insights-a'], ...added]);
  assert.ok(list.stages['insights-b'].includes('insights-apple-count'));
  for (const id of added) { assert.equal(list.probes[id].detail, true, id); assert.equal(list.probes[id].kind, 'module'); }
});

// v6.8.7.2 insights-a — fixed test files on the Mac: apple-bridge alone, and the four models' request shapes.
import { runTestFiles } from './probes/test-files.mjs';
import { run as appleBridge, FILES as BRIDGE_FILES } from './probes/insights-apple-bridge.mjs';
import { run as modelShapes, FILES as SHAPE_FILES } from './probes/insights-model-shapes.mjs';
test('test-files probes: each failing file names itself, its first assertion and last line; a pass runs every file', async () => {
  const seen = [];
  const ok = await runTestFiles({}, ['a.ts', 'b.ts'], { runFile: async f => { seen.push(f); return { exitCode: 0, output: '' }; } });
  assert.deepEqual([ok.status, ok.code, ok.metrics.passed, seen.length], ['pass', 'OK', 2, 2]);
  const bad = await runTestFiles({}, ['a.ts'], { runFile: async () => ({ exitCode: 1, timedOut: true, output: 'FAIL x — y: timed out: TAI waiting for heard\nlast line' }) });
  assert.equal(bad.code, 'TESTS_FAILED'); assert.equal(bad.detail.file1, 'a.ts'); assert.equal(bad.detail.file1TimedOut, true); assert.ok(bad.detail.file1LastLine.length);
  assert.deepEqual(BRIDGE_FILES, ['tests/live-session/apple-bridge.ts']);
  assert.ok(SHAPE_FILES.some(f => f.includes('gemini-carbon-hydrogen')) && SHAPE_FILES.some(f => f.includes('fable52-terra')));
  const ran = []; await appleBridge({}, { runFile: async f => { ran.push(f); return { exitCode: 0, output: '' }; } }); await modelShapes({}, { runFile: async f => { ran.push(f); return { exitCode: 0, output: '' }; } });
  assert.deepEqual(ran, [...BRIDGE_FILES, ...SHAPE_FILES]);
});

// v6.8.7.3 Gate 0 (pickup-a) — apple-bridge in its temp root: a failure carries the failing step's own code.
import { bridgeCode } from './probes/insights-apple-bridge.mjs';
test('insights-apple-bridge: the failing wait, a real-store write or an assertion each name their own code', async () => {
  assert.equal(bridgeCode('FAIL v683.b.apple_end_to_end — a, b: timed out: TAI speaking (state thinking; turns 1)'), 'WAIT_TAI_SPEAKING');
  assert.equal(bridgeCode('Error: timed out: mic granted (state idle)'), 'WAIT_MIC_GRANTED');
  assert.equal(bridgeCode('FAIL v6873.g0.apple_bridge_temp_root — x: REAL_STORE_WRITTEN: /.locai/tai/x'), 'REAL_STORE_WRITTEN');
  assert.equal(bridgeCode('FAIL v683.b.tai_route_guard — AssertionError: 403 !== 200'), 'ASSERTION_FAILED');
  const bad = await appleBridge({}, { runFile: async () => ({ exitCode: 1, output: 'FAIL v683.b.apple_end_to_end — c: timed out: second reply (state speaking; turns 3)\nlast' }) });
  assert.equal(bad.status, 'fail'); assert.equal(bad.code, 'WAIT_SECOND_REPLY'); assert.match(bad.detail.wait, /second reply/); assert.equal(bad.metrics.tempRoot, true);
  const ok = await appleBridge({}, { runFile: async () => ({ exitCode: 0, output: '' }) });
  assert.equal(ok.code, 'OK');
});

// v6.8.7.3 D15 (probe first) — the receipt names the error class and the hosts of refused foreign requests on their own.
import { bridgeFacts } from './probes/insights-apple-bridge.mjs';
import { sanitizeResult } from './receipt.mjs';
test('insights-apple-bridge: the error class, foreign hosts and count survive as their own receipt fields', async () => {
  const line = 'FAIL v683.b.apple_end_to_end — a, b, c, d: timed out: TAI speaking (state stopped; turns 2; error GENERATED_VOICE_NEEDS_LOCAI_VOICE; foreign requests 2 [launcher-proxy x2]; last events: response.generated, response.completed, error, spend.updated, session.stopped)';
  assert.deepEqual(bridgeFacts(line), { foreignRequests: 2, foreignHosts: 'launcher-proxy x2', error: 'GENERATED_VOICE_NEEDS_LOCAI_VOICE' });
  assert.deepEqual(bridgeFacts('timed out: x (state idle; turns 0; error none; foreign requests 0; last events: none)'), { foreignRequests: 0 });
  assert.deepEqual(bridgeFacts('foreign requests 1 [127.0.0.1:11434 x1]').foreignHosts, '127.0.0.1:11434 x1');
  const bad = await appleBridge({}, { runFile: async () => ({ exitCode: 1, output: line }) });
  assert.equal(bad.code, 'WAIT_TAI_SPEAKING'); assert.equal(bad.metrics.foreignRequests, 2);
  const kept = sanitizeResult('insights-apple-bridge', bad, { allowDetail: true });
  assert.equal(kept.detail.error, 'GENERATED_VOICE_NEEDS_LOCAI_VOICE'); assert.equal(kept.detail.foreignHosts, 'launcher-proxy x2'); assert.equal(kept.metrics.foreignRequests, 2);
  const leak = await appleBridge({}, { runFile: async () => ({ exitCode: 1, output: "FAIL v683.b.apple_end_to_end — AssertionError: the fixture lists only the helper's Apple voices (a Pocket voice here came from outside the temp root: 1 listed)" }) });
  assert.equal(leak.code, 'POCKET_VOICE_LEAKED');
});

// v6.8.7.3 Gate 0 (pickup-a) — the check-up's time split, a reason for every missing judge score, and a phase deadline.
import { overDeadline, splitMetrics, SAMPLES_BUDGET_MS } from './probes/insights-evals.mjs';
test('insights-evals: the time split and judge reasons reach the receipt; an unexplained missing score or a slow phase fails by name', async () => {
  const timing = { buildMs: 900, startMs: 1200, samplesMs: 20000, sessionMs: 9, generationMs: 9000, judgeMs: 9000, unaccountedMs: 1991,
    perSample: [{ id: 'f01', generationMs: 3000, firstWordsMs: 300, judgeMs: 3000 }, { id: 'f05', generationMs: 3000, judgeMs: 3000 }, { id: 'f09', generationMs: 3000 }] };
  const ok = await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher({ results: { apple: { engine: 'apple-evaluations', judge: 'apple-on-device', timing, samples: [{ scores: { correct: 4 } }, { scores: { correct: 4 } }, { judgeMissing: 'model-call-failed:answer-too-long' }] } } }) });
  assert.equal(ok.code, 'EVALUATIONS_RAN');
  assert.equal(ok.metrics.appleBuildMs, 900); assert.equal(ok.metrics.appleStartMs, 1200); assert.equal(ok.metrics.appleGenerationMs, 9000); assert.equal(ok.metrics.appleJudgeMs, 9000);
  assert.equal(ok.metrics.appleS1GenMs, 3000); assert.equal(ok.metrics.appleS1FirstWordsMs, 300); assert.equal(ok.metrics.appleS2JudgeMs, 3000);
  assert.equal(ok.metrics.appleJudgeMissing, 1); assert.equal(ok.metrics.appleJudgeMissing_MODEL_CALL_FAILED_ANSWER_TOO_L, true);
  assert.equal(ok.metrics.appleSamplesBudgetMs, SAMPLES_BUDGET_MS);
  for (const k of Object.keys(ok.metrics)) assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, `${k} is a valid receipt metric name`);
  assert.ok(Object.keys(ok.metrics).length <= 64, 'within the receipt\'s metric budget');
  const blank = await insightsEvals({ platform: 'darwin', pollMs: 1, fetchImpl: evalsLauncher({ results: { apple: { engine: 'apple-evaluations', judge: 'apple-on-device', samples: [{ scores: { correct: 4 } }, {}, { judgeMissing: 'not-reported' }] } } }) });
  assert.equal(blank.code, 'APPLE_JUDGE_SCORE_UNEXPLAINED'); assert.equal(blank.metrics.appleJudgeMissing, 2);
  const slow = await insightsEvals({ platform: 'darwin', pollMs: 1, deadlines: { samples: 5 }, fetchImpl: evalsLauncher({ state: 'running', clock: { phase: 'samples', buildMs: 800, startMs: 1000, sinceSpawnMs: 9000, sinceStartedMs: 6 } }) });
  assert.equal(slow.code, 'APPLE_RUN_TIMEOUT_SAMPLES'); assert.equal(slow.metrics.appleBuildMs, 800); assert.equal(slow.detail.phase, 'samples');
  assert.equal(overDeadline({ clock: { phase: 'building', sinceSpawnMs: 10 } }, 10), null);
  assert.equal(overDeadline({ clock: { phase: 'building', sinceSpawnMs: 901_000 } }, 0), 'BUILDING');
  assert.equal(overDeadline({ clock: { phase: 'samples', sinceStartedMs: SAMPLES_BUDGET_MS + 1 } }, 0), 'SAMPLES');
  assert.equal(overDeadline({}, 600_001), 'LEGACY');
  assert.deepEqual(splitMetrics('qwen', { samples: [{ scores: { a: 1 } }] }).metrics, { qwenJudgeMissing: 0 });
});

// v6.8.7.3 Gate 0 (pickup-a) — the hardware sample carries available memory and Qwen's real footprint (numbers only).
test('insights-hardware-sample: available memory and Qwen\'s footprint reach the receipt; on macOS a missing basis fails by name', async () => {
  const base = { memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 16 * 2 ** 30, freeMemBytes: 171 * 2 ** 20, availableMemBytes: 6 * 2 ** 30, availableBasis: 'vm_stat', otherBytes: 5e9,
    processes: { voice: { running: true, residentBytes: 1e7 }, senses: { running: true, residentBytes: 1e7 }, browser: { running: false, residentBytes: null },
      qwen: { running: true, residentBytes: 2600 * 2 ** 20, footprintBytes: 2600 * 2 ** 20, rssBytes: 61 * 2 ** 20, memoryBasis: 'footprint-top', processCount: 1 }, launcher: { running: true, residentBytes: 4e7 } } };
  const ok = await hardware({ platform: 'darwin', fetchImpl: async () => json(base) });
  assert.equal(ok.code, 'OK');
  assert.equal(ok.metrics.availableMb, 6144); assert.equal(ok.metrics.freeMb, 171); assert.equal(ok.metrics.availableFromVmStat, true);
  assert.equal(ok.metrics.qwenFootprintMb, 2600); assert.equal(ok.metrics.qwenRssMb, 61); assert.equal(ok.metrics.qwenMb, 2600); assert.equal(ok.metrics.qwenFootprintFromTop, true); assert.equal(ok.metrics.qwenProcesses, 1);
  for (const k of Object.keys(ok.metrics)) assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/);
  assert.equal((await hardware({ platform: 'darwin', fetchImpl: async () => json({ ...base, availableBasis: 'os' }) })).code, 'AVAILABLE_NOT_FROM_VM_STAT');
  const rss = await hardware({ platform: 'darwin', fetchImpl: async () => json({ ...base, processes: { ...base.processes, qwen: { running: true, residentBytes: 61 * 2 ** 20, rssBytes: 61 * 2 ** 20, footprintBytes: null, memoryBasis: 'rss' } } }) });
  assert.equal(rss.code, 'QWEN_FOOTPRINT_NOT_READ'); assert.equal(rss.detail.basis, 'rss');
  assert.match((await hardware({ platform: 'darwin', fetchImpl: async () => json({ ...base, availableMemBytes: undefined }) })).detail.missing, /availableMissing/);
});

// v6.8.7.3 Gate 0 (pickup-a) — exact counting on the web-answer path: same shape, size and wait as the app.
import { run as webCount, webShapedTexts, webCountDeadlineMs } from './probes/pickup-web-count.mjs';
test('pickup-web-count: eight web-shaped texts with the app\'s wait; exact passes, a deadline or estimate fails by name', async () => {
  const texts = webShapedTexts();
  assert.equal(texts.length, 8); assert.ok(texts.slice(2).every(t => t.length > 1200 && t.length < 1500));
  let asked = null;
  const answer = (frame) => async (url, init) => { asked = JSON.parse(init.body); return new Response(`${JSON.stringify(typeof frame === 'function' ? frame(asked) : frame)}\n`, { status: 200 }); };
  const ok = await webCount({ platform: 'darwin', fetchImpl: answer(b => ({ t: 'result', result: { counts: b.args.texts.map(() => 300), basis: 'native' } })) });
  assert.equal(ok.code, 'EXACT'); assert.equal(ok.metrics.contextCountingExact, true); assert.equal(ok.metrics.texts, 8); assert.equal(ok.metrics.tokens, 2400);
  assert.equal(asked.op, 'countTokens'); assert.equal(asked.deadlineMs, webCountDeadlineMs(8)); assert.equal(asked.deadlineMs, 2800);
  assert.equal(typeof ok.metrics.fitsOldDeadline, 'boolean');
  assert.equal((await webCount({ platform: 'darwin', fetchImpl: answer({ t: 'error', code: 'deadline', message: 'Deadline passed.' }) })).code, 'COUNT_DEADLINE');
  assert.equal((await webCount({ platform: 'darwin', fetchImpl: answer({ t: 'result', result: { counts: [1, 2, 3, 4, 5, 6, 7, 8], basis: 'estimate' } }) })).code, 'NOT_NATIVE');
  assert.equal((await webCount({ platform: 'linux' })).status, 'not-run');
});

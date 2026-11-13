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
  const sample = { memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32e9, freeMemBytes: 8e9, otherBytes: 20e9,
    processes: { voice: { running: true, residentBytes: 50e6 }, senses: { running: true, residentBytes: 40e6 }, browser: { running: false, residentBytes: null }, qwen: { running: true, residentBytes: 6e9 }, launcher: { running: true, residentBytes: 1e8 } } };
  const ok = await hardware({ platform: 'linux', fetchImpl: async () => json(sample) });
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.qwenMb, Math.round(6e9 / 1048576)); assert.equal(ok.metrics.browserRunning, false);
  const bad = await hardware({ platform: 'linux', fetchImpl: async () => json({ ...sample, thermalState: 'unknown', processes: { ...sample.processes, qwen: undefined }, systemSource: 'no LocAI app running' }) });
  assert.equal(bad.code, 'FIELDS_MISSING'); assert.match(bad.detail.missing, /thermalKnown/); assert.match(bad.detail.missing, /qwenMissing/);
});

test('evals-package-build: NOT RUN off macOS', async () => {
  assert.deepEqual(await evalsBuild({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

// v6.8.7.2 insights-a — the Evaluations probe: Apple three judged samples through Apple's framework, then Qwen.
import { run as insightsEvals } from './probes/insights-evals.mjs';
const evalsLauncher = (over = {}) => {
  const results = { apple: { engine: 'apple-evaluations', judge: 'apple-on-device', samples: [{ scores: { correct: 1 } }, { scores: { correct: 0.5 } }, {}] }, qwen: { engine: 'apple-evaluations', judge: 'apple-on-device', samples: [{}, {}, {}] }, ...over.results };
  let subject = 'apple', n = 0;
  return async (url, init) => {
    const u = String(url);
    if (u.endsWith('/tai/evals/status')) return json({ engine: over.engine ?? 'swift', ready: true });
    if (u.endsWith('/tai/evals/run')) { const b = JSON.parse(init.body); subject = b.subjects[0]; assert.equal(b.size, 'probe'); assert.deepEqual(b.skills, ['fast-lane-quality']); n++; return json({ runId: `r${n}`, state: 'running', done: 0 }, 202); }
    if (u.includes('/tai/evals/progress')) return json({ runId: `r${n}`, state: over.state ?? 'done', done: 3 });
    if (u.includes('/tai/evals/result')) { const r = results[subject]; return json({ results: [{ skillId: 'fast-lane-quality', subject, engine: r.engine, judge: r.judge, summary: { samples: r.samples.length, passed: 2 }, samples: r.samples }] }); }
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

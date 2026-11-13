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

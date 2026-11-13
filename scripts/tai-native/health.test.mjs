// v6.8.7.2 D10: the hardware sampler reads LocAI's own processes and system totals only, never starts an app, and stores
// only the samples it is asked to record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHealthSampler, residentBytesOf } from './health.mjs';

test('a sample: pressure and heat from a running app, LocAI processes by name, everything else as one number', async () => {
  const calls = [];
  const supervisor = { invoke: async (app, module, op, args, opts) => { calls.push({ app, module, op, launch: opts.launch }); if (app === 'browser') throw new Error('not running'); return { result: { residentBytes: 100e6, memoryPressure: 'warning', thermalState: 'fair', lowPowerMode: false, osBuild: '27C5' } }; } };
  const stored = [];
  const execFile = (cmd, args, o, cb) => { assert.equal(cmd, 'ps'); assert.deepEqual(args, ['-o', 'rss=', '-p', '4242']); cb(null, ' 2048000\n'); };
  const h = createHealthSampler({ supervisor, qwen: { status: async () => ({ pid: 4242, state: 'ready' }) }, telemetry: { putSample: (x) => stored.push(x) }, execFile, platform: 'darwin', os: { totalmem: () => 16e9, freemem: () => 4e9, loadavg: () => [2.5, 2, 1] } });
  const s = await h.sample();
  assert.ok(calls.every(c => c.module === 'system' && c.op === 'resources' && c.launch === false), 'never starts an app');
  assert.equal(s.memoryPressure, 'warning'); assert.equal(s.thermalState, 'fair'); assert.equal(s.lowPowerMode, false);
  assert.equal(s.processes.browser.running, false); assert.equal(s.processes.voice.residentBytes, 100e6);
  assert.equal(s.processes.qwen.residentBytes, 2048000 * 1024);
  assert.deepEqual(Object.keys(s.processes).sort(), ['browser', 'launcher', 'qwen', 'senses', 'voice'], 'LocAI processes only');
  assert.ok(s.otherBytes >= 0 && s.otherBytes < 12e9, 'everything else is one number');
  assert.match(s.notMeasured.graphicsLoad, /admin rights/);
  assert.equal(stored.length, 0, 'a live sample is not stored');
  await h.record({ source: 'evaluation', refId: 'eval-1' });
  assert.equal(stored.length, 1); assert.equal(stored[0].source, 'evaluation'); assert.equal(stored[0].id, 'evaluation:eval-1');
});

test('no app running: pressure and heat are not measured, and say so', async () => {
  const h = createHealthSampler({ supervisor: { invoke: async () => { throw new Error('down'); } }, platform: 'linux' });
  const s = await h.sample();
  assert.equal(s.memoryPressure, 'unknown'); assert.equal(s.thermalState, 'unknown'); assert.match(s.systemSource, /not measured/);
  assert.equal(await residentBytesOf(0), null);
});

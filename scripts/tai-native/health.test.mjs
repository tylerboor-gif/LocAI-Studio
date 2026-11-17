// v6.8.7.2 D10: the hardware sampler reads LocAI's own processes and system totals only, never starts an app, and stores
// only the samples it is asked to record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHealthSampler, residentBytesOf, parseVmStat, availableFromVmStat, parsePsTable, processTree, parseTopMem, parseVmmapFootprint, processTreeMemory } from './health.mjs';

test('a sample: pressure and heat from a running app, LocAI processes by name, everything else as one number', async () => {
  const calls = [];
  const supervisor = { invoke: async (app, module, op, args, opts) => { calls.push({ app, module, op, launch: opts.launch }); if (app === 'browser') throw new Error('not running'); return { result: { residentBytes: 100e6, memoryPressure: 'warning', thermalState: 'fair', lowPowerMode: false, osBuild: '27C5' } }; } };
  const stored = [];
  // Linux: no vm_stat or top; Qwen's resident size from ps, available from os.freemem().
  const execFile = (cmd, args, o, cb) => { assert.equal(cmd, 'ps'); if (args[0] === '-A') return cb(null, ' 4242 1 2048000\n 1 0 100\n'); assert.deepEqual(args, ['-o', 'rss=', '-p', '4242']); cb(null, ' 2048000\n'); };
  const h = createHealthSampler({ supervisor, qwen: { status: async () => ({ pid: 4242, state: 'ready' }) }, telemetry: { putSample: (x) => stored.push(x) }, execFile, platform: 'linux', os: { totalmem: () => 16e9, freemem: () => 4e9, loadavg: () => [2.5, 2, 1] } });
  const s = await h.sample();
  assert.ok(calls.every(c => c.module === 'system' && c.op === 'resources' && c.launch === false), 'never starts an app');
  assert.equal(s.memoryPressure, 'warning'); assert.equal(s.thermalState, 'fair'); assert.equal(s.lowPowerMode, false);
  assert.equal(s.processes.browser.running, false); assert.equal(s.processes.voice.residentBytes, 100e6);
  assert.equal(s.processes.qwen.residentBytes, 2048000 * 1024); assert.equal(s.processes.qwen.memoryBasis, 'rss');
  assert.equal(s.availableMemBytes, 4e9); assert.equal(s.availableBasis, 'os');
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

// v6.8.7.3 Gate 0: available memory (free + what macOS can reclaim) and Qwen's real footprint, from fixture output.
const VM_STAT = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               10437.
Pages active:                            245127.
Pages inactive:                          243045.
Pages speculative:                         3005.
Pages throttled:                              0.
Pages wired down:                        151563.
Pages purgeable:                          15282.
"Translation faults":                 3006385424.
Pages copy-on-write:                   98186254.
File-backed pages:                       150318.
Pages stored in compressor:             1017296.
Pages occupied by compressor:            354290.
`;
const PS = `    1     0   14000
 4242  4200   62464
 4250  4242  150000
 4300     1   99999
`;
const TOP = (pid, mem) => `Processes: 612 total, 3 running, 609 sleeping, 3011 threads
2026/11/13 10:00:00
Load Avg: 2.10, 2.30, 2.40
PhysMem: 15G used (2400M wired, 3100M compressor), 171M unused.

PID    MEM
${pid}  ${mem}
`;

test('vm_stat: available is free + inactive + speculative + purgeable pages, never above total', () => {
  const v = parseVmStat(VM_STAT);
  assert.equal(v.pageSize, 16384); assert.equal(v.pages.free, 10437); assert.equal(v.pages['wired-down'], 151563);
  assert.equal(availableFromVmStat(v), (10437 + 243045 + 3005 + 15282) * 16384);
  assert.ok(availableFromVmStat(v) / 2 ** 20 > 4000, 'about 4.2 GB available where free alone is about 163 MB');
  assert.equal(availableFromVmStat(v, 1e9), 1e9);
  assert.equal(parseVmStat('not vm_stat'), null); assert.equal(availableFromVmStat(null), null);
});

test('Qwen: the whole process tree, by footprint from top (else vmmap, else resident size), with the basis named', async () => {
  const rows = parsePsTable(PS);
  assert.deepEqual(processTree(rows, 4242), [4242, 4250], 'the worker and its child, not unrelated processes');
  assert.equal(parseTopMem(TOP(4242, '2510M+'), 4242), 2510 * 2 ** 20); assert.equal(parseTopMem(TOP(4242, '1.5G'), 4242), 1.5 * 2 ** 30);
  assert.equal(parseTopMem(TOP(4242, '61M'), 999), null, 'another pid is not read');
  assert.equal(parseVmmapFootprint('Process: python [4242]\nPhysical footprint:         2.5G\nPhysical footprint (peak):  2.7G\n'), Math.round(2.5 * 2 ** 30));
  const calls = [];
  const exec = (fail) => (cmd, args, o, cb) => {
    calls.push(cmd);
    if (cmd === 'ps') return cb(null, PS);
    if (cmd === 'top') return fail.includes('top') ? cb(new Error('no')) : cb(null, TOP(Number(args.at(-1)), Number(args.at(-1)) === 4242 ? '2400M' : '100M'));
    if (cmd === 'vmmap') return fail.includes('vmmap') ? cb(new Error('no')) : cb(null, 'Physical footprint:         1.0G\n');
    cb(new Error(`unexpected ${cmd}`));
  };
  const top = await processTreeMemory(4242, { execFile: exec([]), platform: 'darwin' });
  assert.equal(top.memoryBasis, 'footprint-top'); assert.equal(top.footprintBytes, 2500 * 2 ** 20); assert.equal(top.residentBytes, top.footprintBytes);
  assert.equal(top.rssBytes, (62464 + 150000) * 1024); assert.equal(top.processCount, 2);
  const vm = await processTreeMemory(4242, { execFile: exec(['top']), platform: 'darwin' });
  assert.equal(vm.memoryBasis, 'footprint-vmmap'); assert.equal(vm.footprintBytes, 2 * 2 ** 30);
  const rss = await processTreeMemory(4242, { execFile: exec(['top', 'vmmap']), platform: 'darwin' });
  assert.equal(rss.memoryBasis, 'rss'); assert.equal(rss.footprintBytes, null); assert.equal(rss.residentBytes, (62464 + 150000) * 1024);
});

test('a macOS sample: available from vm_stat, Qwen by footprint, everything else from memory in use', async () => {
  const execFile = (cmd, args, o, cb) => cmd === 'vm_stat' ? cb(null, VM_STAT) : cmd === 'ps' ? cb(null, PS) : cmd === 'top' ? cb(null, TOP(Number(args.at(-1)), '1000M')) : cb(new Error('no'));
  let t = 0;
  const h = createHealthSampler({ qwen: { status: () => ({ pid: 4242, state: 'ready' }) }, execFile, platform: 'darwin', now: () => t, os: { totalmem: () => 16 * 2 ** 30, freemem: () => 171 * 2 ** 20, loadavg: () => [1] } });
  const s = await h.sample();
  assert.equal(s.availableBasis, 'vm_stat'); assert.equal(s.availableMemBytes, (10437 + 243045 + 3005 + 15282) * 16384);
  assert.equal(s.freeMemBytes, 171 * 2 ** 20, 'free is kept for older readers');
  assert.equal(s.processes.qwen.memoryBasis, 'footprint-top'); assert.equal(s.processes.qwen.residentBytes, 2000 * 2 ** 20);
  const ours = Object.values(s.processes).reduce((n, p) => n + (p.residentBytes ?? 0), 0);
  assert.equal(s.otherBytes, Math.max(0, 16 * 2 ** 30 - s.availableMemBytes - ours));
});

// v6.8.7.4 D0: a running Desk Lab's five-second readings are all kept (one id each) and carry its analysis rate.
test('a Desk Lab reading is stored with its run, its own id and the Desk Lab numbers', async () => {
  const stored = []; let t = 1_800_000_000_000;
  const h = createHealthSampler({ supervisor: { invoke: async () => { throw new Error('down'); } }, telemetry: { putSample: (x) => stored.push(x) }, platform: 'linux', now: () => (t += 5000) });
  const a = await h.record({ source: 'desk-lab', refId: 'run-1', each: true, extra: { analysisPerSecond: 14.6, cpuPercent: 61 } });
  const b = await h.record({ source: 'desk-lab', refId: 'run-1', each: true, extra: { analysisPerSecond: 5 } });
  assert.notEqual(a.id, b.id, 'each reading of a run is its own row');
  assert.deepEqual(stored.map((x) => [x.source, x.refId, x.analysisPerSecond, x.cpuPercent]), [['desk-lab', 'run-1', 14.6, 61], ['desk-lab', 'run-1', 5, undefined]]);
  const c = await h.record({ source: 'evaluation', refId: 'r9' });
  assert.equal(c.id, 'evaluation:r9', 'a check-up run still has one reading under its own id');
});

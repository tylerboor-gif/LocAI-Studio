// v6.8.8.9 session 6, Gate 0b (0b.3), rule 19: the list is the measured profile's own (scripts/local-models.json `measure.sampling`), not a fixed four; this file now
// reads the profile list, proves a stand-in worker receives exactly the profile's settings (top-k only when the profile names one), and a made-up third profile's list runs.
// v6.8.8.9 session 3, Gate 0 (0.3): the replay-qwen-sampling step (probes/replay-qwen-sampling.mjs, replay-readers-lib.mjs runQwenSampling):
// the 30 replay sentences asked of Qwen through the local worker (v6.9.1 s1, rule 19: one list and one
// wording now, no W1 to name) at temperature 0.6, 0.3, 0 and 0.6 again. A stand-in launcher at
// http://127.0.0.1:8890 (as replay-qwen-wordings.test.mjs), the real app bundle, a fixed clock; $0, no Mac, no model, no network. Made-up rows.
// Proves: four runs send temperature 0.6, 0.3, 0, 0.6, topP only above 0, all with the one list and its rule; the metrics t06aRight, t03Right, t0Right, t06bRight, each
// MissMask and Failed, and repeatDiffer; no /tai/pcc/ URL; samplingMetrics and masksDiffer on made-up rows; the probe-list entry.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runQwenSampling, samplingMetrics, masksDiffer, samplingKey, samplingRunsOf, samplingRunsFor, samplingOfRun, SAMPLING_RUNS, SAMPLING_LIST, seatCode } from './probes/replay-readers-lib.mjs';
import * as step from './probes/replay-qwen-sampling.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let seat;
before(async () => { seat = await seatCode(root); });

const profiles = JSON.parse(readFileSync(join(root, 'scripts', 'local-models.json'), 'utf8'));
const profileOf = (key) => profiles.profiles.find((p) => p.key === key);
const QWEN = profiles.default, GEMMA = 'gemma4-e4b';
const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
/* v6.9.1 s1 (rule 19): her calls are the one list's tools, each with its action. */
const CALL = { look_up: (t) => ['web', { action: 'search', query: t.text }], remember: (t) => ['memory', { action: 'remember', fact: t.text }], wait: () => ['wait', {}], calendar: () => ['calendar', { action: 'read' }], errand: (t) => ['errand', { request: t.text }] };
const callOf = (t) => { const c = CALL[t.act]?.(t); return c ? { name: c[0], arguments: JSON.stringify(c[1]) } : null; };
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
const sentenceOf = (b) => { const said = b.messages.at(-1).content; return script.find((t) => said.endsWith(t.text)); };
/** The one list and the tools' rule, in the live turn's system message. */
const liveTools = (b) => b.messages[0].content.includes('Use a tool only when it is needed') && JSON.stringify(b.tools.map((t) => t.function.name)) === JSON.stringify(LIST);
/** Her frames: the right act, but where `wrong(runIndex, t)` names a tool, that tool. `fail(runIndex, t)` makes the ask fail. */
function stub({ wrong = () => null, fail = () => false, ready = true } = {}) {
  const log = { profile: undefined, urls: [], generate: [], launch: 0, stop: 0 }; let state = ready ? 'ready' : 'stopped';
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/local/status') return json({ state, configured: { profileKnown: true, pythonExists: true, modelExists: true, profile: log.profile, profiles: [{ key: QWEN, pythonExists: true, modelExists: true }, { key: GEMMA, pythonExists: true, modelExists: true }] }, health: state === 'ready' ? { features: { tools: { enabled: true } } } : {} });
    if (path === '/tai/local/launch') { log.launch++; state = 'ready'; log.profile = body?.profile; return json({ ok: true }); }
    if (path === '/tai/local/stop') { log.stop++; state = 'stopped'; return json({ ok: true }); }
    if (path === '/tai/local/generate') {
      const run = Math.floor(log.generate.length / script.length); log.generate.push(body);
      const t = sentenceOf(body); if (!t) return ndjson([{ type: 'error', code: 'unknown-sentence' }]);
      if (fail(run, t)) return ndjson([{ type: 'error', code: 'worker-failed' }]);
      const call = wrong(run, t) ?? callOf(t);
      return ndjson([{ type: 'started' }, ...(call ? [{ type: 'tool', id: 'c1', ...call }] : [{ type: 'text', text: 'Fine.' }]), { type: 'completed', metrics: { completionMs: 100 } }]);
    }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], seat, root, now: () => NOW, pollMs: 1, ...over });
const wait = { name: 'wait', arguments: '{}' };
const bit = (id) => 1 << script.findIndex((t) => t.id === id);

test('the four runs: temperature 0.6, 0.3, 0, 0.6, each sent, top-p only above 0, all with the one list and its rule, 120 asks, no /tai/pcc/ URL', async () => {
  const s = stub();
  const r = await runQwenSampling(base({ fetchImpl: s.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  assert.equal(s.log.generate.length, 4 * script.length); assert.equal(r.metrics.asked, 4 * script.length);
  assert.deepEqual(SAMPLING_RUNS.map((x) => x.temperature), [0.6, 0.3, 0, 0.6]);
  assert.deepEqual(samplingRunsFor(root).map((x) => [x.key, x.temperature, x.topP, x.topK]), profileOf(QWEN).measure.sampling.map((x, i) => [['t06a', 't03', 't0', 't06b'][i], x.temperature, x.topP, x.topK]), 'Qwen\'s runs are read from his profile');
  assert.ok(s.log.generate.every((g) => g.topK === null), 'Qwen\'s requests carry an explicit topK null (none: the worker reads it as no top-k; v6.8.8.10 s1 0.3, rule 19)');
  const n = script.length;
  [0.6, 0.3, 0, 0.6].forEach((temp, i) => {
    const run = s.log.generate.slice(i * n, (i + 1) * n);
    assert.ok(run.every((g) => g.temperature === temp), `run ${i} sends temperature ${temp}`);
    // s9 (0.10), rule 19: the sampling is the live turn's (samplingFields): topP rides with every ask, temperature 0 included (greedy ignores it).
    assert.ok(run.every((g) => g.topP === 0.95 && g.maxTokens === 512), `run ${i} sends topP and the live 512 tokens`);
    assert.ok(run.every(liveTools), `run ${i} carries the one list and its rule`);
  });
  assert.deepEqual(s.log.urls.filter((u) => u.includes('/tai/pcc/')), [], 'no private-cloud route, ever');
});

test('the metrics: right, miss mask and failed per run, and repeatDiffer between the two 0.6 runs; numbers only', async () => {
  // a1 missed in run 0 and 3; b1 missed only in run 0; c1 missed only in run 3; 0.3 misses a1 and fails c1's ask; 0 is all right.
  const s = stub({
    wrong: (run, t) => ((run === 0 && ['a1', 'b1'].includes(t.id)) || (run === 3 && ['a1', 'c1'].includes(t.id)) || (run === 1 && t.id === 'a1') ? wait : null),
    fail: (run, t) => run === 1 && t.id === 'c1' });
  const r = await runQwenSampling(base({ fetchImpl: s.fetchImpl })), m = r.metrics, n = script.length;
  assert.equal(r.code, 'MEASURED');
  assert.equal(m.t06aRight, n - 2); assert.equal(m.t06aMissMask, (bit('a1') | bit('b1')) >>> 0); assert.equal(m.t06aFailed, 0);
  assert.equal(m.t03Right, n - 2); assert.equal(m.t03MissMask, (bit('a1') | bit('c1')) >>> 0); assert.equal(m.t03Failed, 1);
  assert.equal(m.t0Right, n); assert.equal(m.t0MissMask, 0); assert.equal(m.t0Failed, 0);
  assert.equal(m.t06bRight, n - 2); assert.equal(m.t06bMissMask, (bit('a1') | bit('c1')) >>> 0); assert.equal(m.t06bFailed, 0);
  assert.equal(m.repeatDiffer, 2, 'b1 and c1 were judged differently by the two 0.6 runs; a1 alike');
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, k === 'withHerReplies' ? 'boolean' : 'number', `${k}: numbers only`);
});

test('samplingMetrics and masksDiffer on made-up rows', () => {
  const S = [{ id: 'x1', act: 'answer' }, { id: 'x2', act: 'look_up' }, { id: 'x3', act: 'wait' }];
  const rows = [{ id: 'x1', ok: true, act: 'answer' }, { id: 'x2', ok: true, act: 'answer' }, { id: 'x3', ok: false, code: 'timeout' }];
  assert.deepEqual(samplingMetrics('t0', rows, S), { t0Right: 1, t0MissMask: 0b110, t0Failed: 1 });
  assert.equal(masksDiffer(0b1010, 0b0110), 2); assert.equal(masksDiffer(5, 5), 0); assert.equal(masksDiffer(0, 0xFFFFFFFF), 32);
});

test('loaded for the step and stopped at its end when the step started her; left alone when she was loaded; other lists make it NOT_SELECTED', async () => {
  const s = stub({ ready: false }); await runQwenSampling(base({ fetchImpl: s.fetchImpl }));
  assert.equal(s.log.launch, 1); assert.equal(s.log.stop, 1); assert.equal(s.log.urls.at(-1), '/tai/local/stop');
  const t = stub(); await runQwenSampling(base({ fetchImpl: t.fetchImpl })); assert.equal(t.log.launch, 0); assert.equal(t.log.stop, 0);
  assert.equal(SAMPLING_LIST, 'sampling-30');
  const u = stub(); assert.deepEqual((({ status, code }) => [status, code])(await runQwenSampling(base({ fetchImpl: u.fetchImpl, onlyList: 'turns-30' }))), ['not-run', 'NOT_SELECTED']); assert.equal(u.log.generate.length, 0);
  const v = stub(); assert.equal((await runQwenSampling(base({ fetchImpl: v.fetchImpl, onlyList: 'sampling-30' }))).code, 'MEASURED');
  assert.equal((await runQwenSampling(base({ platform: 'linux', fetchImpl: stub().fetchImpl }))).code, 'PLATFORM');
});

test('the list: replay-qwen-sampling is a part of replay-qwen in stage replay-1, darwin, needs no --with-calls', () => {
  const e = list.probes['replay-qwen-sampling'];
  assert.ok(e, 'the entry exists'); assert.equal(e.partOf, 'replay-qwen'); assert.equal(e.withCalls, false); assert.equal(e.platform, 'darwin'); assert.equal(e.kind, 'module'); assert.equal(e.module, 'scripts/probe/probes/replay-qwen-sampling.mjs');
  assert.equal(step.run, runQwenSampling);
  const stage = list.stages['replay-1']; assert.ok(stage.includes('replay-qwen-sampling')); assert.ok(stage.indexOf('replay-qwen-sampling') > stage.indexOf('replay-qwen'));
});

test('a profile\'s own list is what the stand-in worker receives: Gemma\'s five settings (s7 G3: temperature 0 last), whole, top-k only where the profile names one', async () => {
  const list = profileOf(GEMMA).measure.sampling; assert.equal(list.length, 5, 'v6.8.8.9 s7 (G3): four settings and temperature 0 last'); assert.equal(list.at(-1).temperature, 0);
  const s = stub();
  const r = await runQwenSampling(base({ fetchImpl: s.fetchImpl, localModel: GEMMA })), n = script.length, m = r.metrics;
  assert.equal(s.log.launch, 1, 'Qwen was loaded: Gemma is launched by her profile'); assert.equal(s.log.profile, GEMMA);
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  assert.equal(s.log.generate.length, list.length * n);
  const keys = samplingRunsFor(root, GEMMA).map((x) => x.key); assert.deepEqual(keys, ['t10k64', 't06k64', 't03k64', 't03', 't0']);
  list.forEach((x, i) => {
    const run = s.log.generate.slice(i * n, (i + 1) * n);
    assert.ok(run.every((g) => g.temperature === x.temperature && g.topP === (x.topP ?? profileOf(GEMMA).sampling.topP ?? 0.95)), `run ${i} sends temperature ${x.temperature}, topP ${x.topP} (the live turn's fields: topP rides with temperature 0 too)`);
    if (x.topK == null) assert.ok(run.every((g) => g.topK === null), `run ${i} sends an explicit topK null (none; v6.8.8.10 s1 0.3, rule 19)`); else assert.ok(run.every((g) => g.topK === x.topK), `run ${i} sends topK ${x.topK}`);
    assert.equal(m[`${keys[i]}Temperature`], x.temperature); assert.equal(m[`${keys[i]}TopP`], x.temperature > 0 ? x.topP : -1); assert.equal(m[`${keys[i]}TopK`], x.topK ?? -1);
    assert.equal(m[`${keys[i]}Right`], n);
  });
  assert.ok(!('repeatDiffer' in m), 'no setting repeats: no repeat count');
  assert.equal(s.log.urls.filter((u) => u.includes('/tai/pcc/')).length, 0);
});

test('a made-up third profile\'s list runs with no code change; keys name each setting, a repeat gets a and b; temperature 0 sends no topP', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-s6-measure-')); mkdirSync(join(dir, 'scripts'));
  const made = [{ temperature: 0.5, topP: 0.9, topK: 40 }, { temperature: 0, topP: 0.9, topK: null }, { temperature: 0.5, topP: 0.9, topK: 40 }];
  writeFileSync(join(dir, 'scripts', 'local-models.json'), JSON.stringify({ default: 'made-up', profiles: [{ key: 'made-up', measure: { sampling: made } }, { key: 'no-list' }] }));
  const runs = samplingRunsFor(dir, 'made-up'); assert.deepEqual(runs.map((x) => x.key), ['t05p90k40a', 't0p90', 't05p90k40b']);
  assert.deepEqual(samplingRunsFor(dir, 'no-list').map((x) => x.key), SAMPLING_RUNS.map((x) => x.key), 'a profile that names no list measures Qwen\'s today');
  assert.equal(samplingKey({ temperature: 1, topP: 0.95, topK: 64 }), 't10k64'); assert.equal(samplingKey({ temperature: 0.3, topP: 0.95, topK: null }), 't03');
  assert.deepEqual(samplingOfRun({ temperature: 0, topP: 0.9, topK: 40 }), { temperature: 0, topK: 40 }); assert.deepEqual(samplingOfRun({ temperature: 0.3, topP: 0.95, topK: null }), { temperature: 0.3, topP: 0.95 });
  assert.deepEqual(samplingRunsOf([]), []);
  const s = stub(); const r = await runQwenSampling(base({ fetchImpl: s.fetchImpl, samplingRuns: runs })), n = script.length;
  assert.equal(r.code, 'MEASURED'); assert.equal(s.log.generate.length, 3 * n);
  assert.ok(s.log.generate.slice(0, n).every((g) => g.temperature === 0.5 && g.topP === 0.9 && g.topK === 40));
  assert.ok(s.log.generate.slice(n, 2 * n).every((g) => g.temperature === 0 && g.topP === 0.9 && g.topK === null), 'temperature 0: the live fields (topP rides, an explicit topK null for none; v6.8.8.10 s1 0.3, rule 19)');
  assert.equal(r.metrics.t05p90k40aTopK, 40); assert.equal(r.metrics.t0p90TopP, -1, 'temperature 0: top-p not sent, receipt says none'); assert.equal(r.metrics.repeatDiffer, 0, 'a repeated setting gets its repeat count');
});

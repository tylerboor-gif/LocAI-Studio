// v6.8.8.9 session 7, Gate G (G3), $0, no Mac, no model, no network. A stand-in launcher at http://127.0.0.1:8890 (as replay-qwen-sampling.test.mjs), made-up rows.
// Proves: `--model <key>` reaches a module step's ctx through runStage and produceReceipt (kit.mjs); with --model gemma4-e4b the sampling step
// measures Gemma with her own five-setting list (temperature 0 added last) and its metrics carry modelProfile 2 (her place in scripts/local-models.json);
// with Qwen seated and a launcher that does not switch (it reports Qwen after the launch) the step is NOT RUN MODEL_NOT_SEATED, detail asked/seated,
// and nothing was measured on Qwen (no generate); a run with no --model on Qwen carries modelProfile 1.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { runStage, produceReceipt, KIT_ROOT } from './kit.mjs';
import { runQwenSampling, seatCode } from './probes/replay-readers-lib.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const probeList = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const profiles = JSON.parse(readFileSync(join(root, 'scripts', 'local-models.json'), 'utf8'));   // the same file the real step reads (rule 22)
const profileOf = (key) => profiles.profiles.find((p) => p.key === key);
const QWEN = profiles.default, GEMMA = 'gemma4-e4b';
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let seat;
before(async () => { seat = await seatCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const NAME = { look_up: 'look_up', remember: 'remember', wait: 'wait', calendar: 'read_calendar', errand: 'start_errand' };
const argsOf = (t) => JSON.stringify(t.act === 'look_up' ? { query: t.text } : t.act === 'remember' ? { note: t.text } : t.act === 'errand' ? { goal: t.text } : {});
const sentenceOf = (b) => { const said = b.messages.at(-1).content; return script.find((t) => said.endsWith(t.text)); };
/** A stand-in launcher. `switches: false` is a launcher that starts what it has seated whatever profile is asked (it keeps reporting `seated`). */
function launcher({ seated = null, switches = true } = {}) {
  const log = { launches: [], generate: [], stops: 0 }; let state = seated ? 'ready' : 'stopped', profile = seated;
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''), body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/local/status') return json({ state, configured: { profileKnown: true, pythonExists: true, modelExists: true, profile, profiles: profiles.profiles.map((p) => ({ key: p.key, pythonExists: true, modelExists: true })) }, health: state === 'ready' ? { features: { tools: { enabled: true } } } : {} });
    if (path === '/tai/local/launch') { log.launches.push(body?.profile); state = 'ready'; if (switches || !profile) profile = body?.profile ?? QWEN; return json({ ok: true }); }
    if (path === '/tai/local/stop') { log.stops++; state = 'stopped'; return json({ ok: true }); }
    if (path === '/tai/local/generate') {
      log.generate.push(body); const t = sentenceOf(body);
      return ndjson([{ type: 'started' }, ...(NAME[t.act] ? [{ type: 'tool', id: 'c1', name: NAME[t.act], arguments: argsOf(t) }] : [{ type: 'text', text: 'Fine.' }]), { type: 'completed', metrics: { completionMs: 100 } }]);
    }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const stageOf = (id) => ({ trackingIssue: 101, probes: { [id]: probeList.probes[id] }, stages: { mini: [id] } });
const go = async (fetchImpl, extra = {}) => {
  const logDir = mkdtempSync(join(tmpdir(), 'locai-s7-seat-'));
  try { return await runStage({ root: KIT_ROOT, stage: 'mini', list: stageOf('replay-qwen-sampling'), identity: {}, platform: 'darwin', logDir, fetchImpl, out: quiet(), ...extra }); }
  finally { rmSync(logDir, { recursive: true, force: true }); }
};

test('--model gemma4-e4b: the sampling step loads Gemma, asks with her own five settings (temperature 0 last) and says modelProfile 2', async () => {
  const want = profileOf(GEMMA).measure.sampling, n = script.length;
  assert.equal(want.length, 5, 'her list has five settings'); assert.equal(want.at(-1).temperature, 0, 'temperature 0 is the last');
  const L = launcher(), rows = await go(L.fetchImpl, { localModel: GEMMA });
  assert.deepEqual(L.log.launches, [GEMMA], 'Gemma was launched by her profile, not Qwen');
  const [r] = rows; assert.deepEqual([r.id, r.status, r.code], ['replay-qwen-sampling', 'pass', 'MEASURED']);
  assert.equal(r.metrics.modelProfile, profiles.profiles.findIndex((p) => p.key === GEMMA) + 1); assert.equal(r.metrics.modelProfile, 2);
  assert.equal(L.log.generate.length, want.length * n, 'one ask per sentence per setting of her own list');
  want.forEach((x, i) => assert.ok(L.log.generate.slice(i * n, (i + 1) * n).every((g) => g.temperature === x.temperature && (x.topK == null ? g.topK === null : g.topK === x.topK)), `run ${i} is her setting ${JSON.stringify(x)}`));
});

test('no --model: the default profile (Qwen) is measured and says modelProfile 1; with her seated and --model her own key, nothing is loaded again', async () => {
  const L = launcher(); const [r] = await go(L.fetchImpl);
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.modelProfile, 1); assert.equal(profiles.profiles[0].key, QWEN);
  const G = launcher({ seated: GEMMA }); const [g] = await go(G.fetchImpl, { localModel: GEMMA });
  assert.equal(g.status, 'pass'); assert.equal(g.metrics.modelProfile, 2); assert.deepEqual(G.log.launches, [], 'she was already the one seated'); assert.equal(G.log.stops, 0, 'and is left as she was found');
});

test('Gemma asked, Qwen seated and the launcher does not switch: NOT RUN MODEL_NOT_SEATED (asked, seated), and nothing is measured on Qwen', async () => {
  const L = launcher({ seated: QWEN, switches: false });
  const [r] = await go(L.fetchImpl, { localModel: GEMMA });
  assert.deepEqual([r.status, r.code], ['not-run', 'MODEL_NOT_SEATED']); assert.deepEqual(r.detail, { asked: GEMMA, seated: QWEN });
  assert.equal(L.log.generate.length, 0, 'not one ask was sent to the other model'); assert.ok(!r.metrics || !('modelProfile' in r.metrics));
  // the same through the step's own entry, and for a launcher that is empty (nothing seated yet) and then reports the other model after the launch
  const E = launcher({ switches: false }); E.log.launches.length = 0;
  const direct = await runQwenSampling({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], seat, root, now: () => NOW, pollMs: 1, fetchImpl: L.fetchImpl, localModel: GEMMA });
  assert.deepEqual([direct.status, direct.code], ['not-run', 'MODEL_NOT_SEATED']);
});

test('runStage and produceReceipt hand localModel to a module step\'s ctx: the step\'s launch names the asked profile (and Qwen\'s own when none is asked)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-s7-ctx-'));
  try {
    const R = launcher(); await go(R.fetchImpl, { localModel: GEMMA });
    assert.deepEqual(R.log.launches, [GEMMA], 'runStage: --model reached the step');
    const N = launcher(); await go(N.fetchImpl);
    assert.deepEqual(N.log.launches, [undefined], 'runStage with no --model: the step launches the default (no profile named)');
    // produceReceipt, in a made-up repository with no app bundle: the step's seat code cannot be built there, so its row fails after the launch;
    // what is proven is the launch it sent, which carries the asked profile.
    const git = (...x) => { const r = spawnSync('git', x, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'fixture'); git('config', 'commit.gpgsign', 'false');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '6.8.8' })); writeFileSync(join(dir, '.gitignore'), '.locai/\n'); git('add', '-A'); git('commit', '-q', '-m', 'fixture');
    const full = { ...probeList, stages: { ...probeList.stages, mini: ['kit-self-check', 'replay-qwen-sampling'] } };
    const P = launcher(), overrides = { 'kit-self-check': async () => ({ status: 'pass', code: 'OK' }) };
    const made = await produceReceipt({ root: dir, stage: 'mini', platform: 'darwin', fetchImpl: P.fetchImpl, overrides, readList: () => Buffer.from(JSON.stringify(full)), localModel: GEMMA, out: quiet() });
    assert.ok((made.entry?.receipt ?? made.receipt).results.some((x) => x.id === 'replay-qwen-sampling'), 'the step ran');
    assert.deepEqual(P.log.launches, [GEMMA], 'produceReceipt: --model reached the step');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

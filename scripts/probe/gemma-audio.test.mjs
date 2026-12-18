// v6.8.8.9 session 7, Gate A (A3), $0, no Mac, no model, no network. The step `gemma-audio` (scripts/probe/probes/gemma-audio.mjs): its list entry
// (stage replay-1, withCalls, requires say and afconvert, darwin, a module that exists, runs only when named) and its receipt shape.
// A stand-in launcher at http://127.0.0.1:8890 (status ready, tools enabled, profile gemma4-e4b; generate answers NDJSON with metrics) and a stand-in
// `ctx.run` that records what `say` was asked and writes a small valid WAV for afconvert's output path. The stand-in hears what the made-up clips say
// (the clip's first sample is its sentence's number) and gets 18 of 20 names right and 7 of 10 pairs told apart, so the receipt's numbers are checked
// against the ones the stand-in was built to give. Proves: the metrics hold every number the spec names and only numbers; a conversation-sized request
// carries `audio` only when it asks with a clip; the probe's temp folder is gone at the end (also when a clip was refused); the worker refusing
// `audio-unsupported` makes it NOT RUN AUDIO_AUDIO_UNSUPPORTED; say or afconvert failing makes it NOT RUN RECORDING_FAILED; the pure helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runStage, KIT_ROOT } from './kit.mjs';
import { run, AUDIO_NAMES, AUDIO_PAIRS, AUDIO_LENGTHS, wavSeconds, nameRight, toldAs } from './probes/gemma-audio.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const probeList = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const profiles = JSON.parse(readFileSync(join(root, 'scripts', 'local-models.json'), 'utf8'));   // the file the step reads (rule 22)
const GEMMA = 'gemma4-e4b';
const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);

/** A small valid 16 kHz mono 16-bit WAV: `ms` of sound; its first sample says which made-up sentence it holds. */
function wavOf(tag, ms = 100) {
  const n = Math.round(16 * ms), data = Buffer.alloc(n * 2); data.writeInt16LE(tag, 0);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
/** A stand-in for say and afconvert: `say` is asked for a sentence (kept by its AIFF path), `afconvert` writes a valid WAV for its output path. */
function recorder({ failSay = false, failAfconvert = false } = {}) {
  const said = [], byAiff = new Map(), wavs = [];
  const exec = async (cmd, args) => {
    if (cmd === 'say') { if (failSay) return { ok: false }; byAiff.set(args[args.indexOf('-o') + 1], args.at(-1)); said.push(args.at(-1)); return { ok: true }; }
    if (cmd === 'afconvert') {
      if (failAfconvert) return { ok: false };
      assert.deepEqual(args.slice(0, 6), ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1'], 'afconvert writes a 16 kHz mono 16-bit WAV');
      const out = args.at(-1), text = byAiff.get(args.at(-2)); assert.ok(text, 'say made the clip afconvert converts');
      writeFileSync(out, wavOf(said.indexOf(text) + 1)); wavs.push(out); return { ok: true };
    }
    return { ok: false };
  };
  return { exec, said, wavs };
}
/** A stand-in launcher: `refuse` is the worker's refusal code for any clip. Counts what it was sent. */
function launcher({ rec, refuse = null, profile = GEMMA, seated = true } = {}) {
  const log = { generate: [], launches: [], stops: 0 }; let state = seated ? 'ready' : 'stopped';
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''), body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/local/status') return json({ state, configured: { profileKnown: true, pythonExists: true, modelExists: true, profile, profiles: profiles.profiles.map((p) => ({ key: p.key, pythonExists: true, modelExists: true })) }, health: state === 'ready' ? { features: { tools: { enabled: true }, audio: { enabled: !refuse } } } : {} });
    if (path === '/tai/local/launch') { log.launches.push(body?.profile); state = 'ready'; return json({ ok: true }); }
    if (path === '/tai/local/stop') { log.stops++; state = 'stopped'; return json({ ok: true }); }
    if (path === '/tai/local/generate') {
      log.generate.push(body);
      if (body.audio && refuse) return json({ error: { code: refuse, message: 'made up' } }, 409);
      const tag = body.audio ? wavSample(body.audio.data) : 0, said = tag ? rec.said[tag - 1] : '';
      const withClip = !!body.audio, id = String(body.requestId);
      let text = 'Fine.';
      if (/-name\d+-/.test(id)) { const name = AUDIO_NAMES.find((n) => said.includes(n)); text = AUDIO_NAMES.indexOf(name) < 18 ? name : 'Somebody'; }
      if (/-pair\d+[sq]-/.test(id)) { const k = Number(id.match(/pair(\d+)/)[1]), asked = said.endsWith('?') ? 'question' : 'statement'; text = k < 7 ? asked : 'question statement'; }
      return ndjson([{ type: 'started' }, { type: 'text', text }, { type: 'metrics', firstGeneratedTokenMs: withClip ? 900 + body.audio.data.length % 50 : 400, cachedPromptTokens: /-cache2a-/.test(id) ? 120 : /-cache2t-/.test(id) ? 640 : 0, mlxPeakMemoryGb: withClip ? 7.25 : 6.5, outputTokens: 3 }, { type: 'completed', metrics: { completionMs: 100 } }]);
    }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const wavSample = (b64) => Buffer.from(b64, 'base64').readInt16LE(44);
const ctxOf = (L, rec, extra = {}) => ({ platform: 'darwin', twin: true, out: quiet(), fetchImpl: L.fetchImpl, run: rec.exec, localModel: GEMMA, pollMs: 1, ...extra });
const fresh = () => mkdtempSync(join(tmpdir(), 'locai-gemma-audio-test-'));

test('the list entry: stage replay-1, a darwin module that exists, withCalls, requires say and afconvert, named to run, not a part of replay-qwen', () => {
  const d = probeList.probes['gemma-audio'];
  assert.ok(d, 'gemma-audio is in the list'); assert.ok(probeList.stages['replay-1'].includes('gemma-audio'));
  assert.deepEqual([d.kind, d.platform, d.withCalls, d.module], ['module', 'darwin', true, 'scripts/probe/probes/gemma-audio.mjs']);
  assert.deepEqual(d.requires, ['say', 'afconvert']); assert.ok(!('partOf' in d), 'it is its own step: --only replay-qwen does not run it');
  assert.ok(existsSync(join(root, d.module)), 'the module exists'); assert.ok(d.timeoutSec >= 600);
  assert.match(d.title, /gemma4-e4b/); assert.match(d.title, /--only gemma-audio/);
  assert.equal(probeList.stages['replay-1'].filter((x) => x === 'gemma-audio').length, 1);
});

test('through runStage: not named, it does not run (ASKED_FOR_ONLY); named without say or afconvert, TOOLCHAIN_MISSING; named on Linux, PLATFORM', async () => {
  const stage = { trackingIssue: 101, probes: { 'gemma-audio': probeList.probes['gemma-audio'] }, stages: { mini: ['gemma-audio'] } };
  const logDir = fresh(), L = launcher({ rec: recorder() });
  try {
    const base = { root: KIT_ROOT, stage: 'mini', list: stage, identity: {}, platform: 'darwin', logDir, fetchImpl: L.fetchImpl, out: quiet() };
    const has = { status: 0 }, none = { status: 1 };
    const [a] = await runStage({ ...base, exec: () => has });
    assert.deepEqual([a.status, a.code], ['not-run', 'ASKED_FOR_ONLY']); assert.equal(L.log.generate.length, 0);
    const [b] = await runStage({ ...base, exec: () => none, only: ['gemma-audio'] });
    assert.deepEqual([b.status, b.code], ['not-run', 'TOOLCHAIN_MISSING']);
    const [c] = await runStage({ ...base, platform: 'linux', exec: () => has, only: ['gemma-audio'] });
    assert.deepEqual([c.status, c.code], ['not-run', 'PLATFORM']); assert.equal(L.log.generate.length, 0);
    // named, with the tools "found" but no real say on this machine: nothing was recorded, so it says so (and asks the model nothing)
    const [d] = await runStage({ ...base, exec: () => has, only: ['gemma-audio'], localModel: GEMMA });
    if (process.platform !== 'darwin') { assert.deepEqual([d.status, d.code], ['not-run', 'RECORDING_FAILED']); assert.equal(L.log.generate.length, 0); }
  } finally { rmSync(logDir, { recursive: true, force: true }); }
});

test('the receipt: every number the spec names, only numbers, the made-up counts the stand-in was built to give, modelProfile 2, and the temp folder gone', async () => {
  const rec = recorder(), L = launcher({ rec }), tmpRoot = fresh();
  try {
    const r = await run(ctxOf(L, rec, { tmpRoot }));
    assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
    const m = r.metrics;
    for (const k of ['clip5FirstMs', 'clip15FirstMs', 'clip30FirstMs', 'text5FirstMs', 'text15FirstMs', 'text30FirstMs', 'clipPeakGb', 'secondTurnCachedWithClip', 'secondTurnCachedWithoutClip', 'namesRight', 'namesAsked', 'pairsToldApart', 'pairsAsked', 'modelProfile']) assert.ok(k in m, `the receipt has ${k}`);
    for (const [k, v] of Object.entries(m)) assert.ok(typeof v === 'number' && Number.isFinite(v), `${k} is a number, not ${typeof v}`);
    assert.equal(m.namesAsked, 20); assert.equal(m.namesRight, 18); assert.equal(m.pairsAsked, 10); assert.equal(m.pairsToldApart, 7);
    assert.equal(m.modelProfile, 2); assert.equal(m.modelProfile, profiles.profiles.findIndex((p) => p.key === GEMMA) + 1);
    assert.equal(m.clipPeakGb, 7.25); assert.equal(m.secondTurnCachedWithClip, 120); assert.equal(m.secondTurnCachedWithoutClip, 640);
    for (const L2 of AUDIO_LENGTHS) { assert.ok(m[`clip${L2.seconds}FirstMs`] >= 900 && m[`text${L2.seconds}FirstMs`] === 400, `first word, ${L2.seconds} s`); }
    assert.equal(m.audioFailed, 0);
    // what was recorded: twenty names, ten sentences each said twice, the three lengths and the second-turn clip
    assert.equal(rec.said.filter((t) => AUDIO_NAMES.some((n) => t.includes(n))).length, 20);
    assert.equal(rec.said.filter((t) => AUDIO_PAIRS.some((s) => t === `${s}.`)).length, 10); assert.equal(rec.said.filter((t) => AUDIO_PAIRS.some((s) => t === `${s}?`)).length, 10);
    assert.equal(rec.wavs.length, rec.said.length); assert.equal(rec.wavs.length, 3 + 1 + 20 + 20);
    assert.deepEqual(readdirSync(tmpRoot), [], 'the probe\'s temp folder is removed at its end');
    assert.ok(rec.wavs.every((p) => !existsSync(p)));
  } finally { rmSync(tmpRoot, { recursive: true, force: true }); }
});

test('what is sent: a clip is { format: wav, data: base64 } of a WAV and only the asks that give one carry `audio`; the text asks and the first cache turn carry none', async () => {
  const rec = recorder(), L = launcher({ rec }), tmpRoot = fresh();
  try {
    await run(ctxOf(L, rec, { tmpRoot }));
    const withClip = L.log.generate.filter((b) => 'audio' in b), without = L.log.generate.filter((b) => !('audio' in b));
    assert.equal(withClip.length, 3 + 1 + 20 + 20); assert.equal(without.length, 3 + 1 + 1, 'three text asks, the first cache turn and the second turn\'s text');
    for (const b of withClip) { assert.deepEqual(Object.keys(b.audio).sort(), ['data', 'format']); assert.equal(b.audio.format, 'wav'); const bytes = Buffer.from(b.audio.data, 'base64'); assert.equal(bytes.subarray(0, 4).toString(), 'RIFF'); }
    assert.ok(withClip.every((b) => /^gemma-audio-/.test(b.requestId) && b.temperature === 0 && b.maxTokens === 40), 'the measure asks as itself, at temperature 0, a short answer');
    assert.equal(L.log.generate.filter((b) => JSON.stringify(b).includes('"image"')).length, 0);
    assert.equal(L.log.launches.length, 0, 'Gemma was already the one seated: nothing was loaded'); assert.equal(L.log.stops, 0, 'and she is left as found');
  } finally { rmSync(tmpRoot, { recursive: true, force: true }); }
});

test('the worker refusing audio-unsupported: NOT RUN AUDIO_AUDIO_UNSUPPORTED after one ask, the temp folder gone; the same for audio-not-ready', async () => {
  for (const [refuse, code] of [['audio-unsupported', 'AUDIO_AUDIO_UNSUPPORTED'], ['audio-not-ready', 'AUDIO_AUDIO_NOT_READY']]) {
    const rec = recorder(), L = launcher({ rec, refuse }), tmpRoot = fresh();
    try {
      const r = await run(ctxOf(L, rec, { tmpRoot }));
      assert.deepEqual([r.status, r.code], ['not-run', code]);
      assert.ok(L.log.generate.length <= 2, `it stops at the first clip (${L.log.generate.length} asks)`); assert.deepEqual(readdirSync(tmpRoot), []);
      assert.ok(!('namesRight' in (r.metrics ?? {})), 'no measure is reported for a model that cannot hear');
    } finally { rmSync(tmpRoot, { recursive: true, force: true }); }
  }
});

test('say or afconvert failing: NOT RUN RECORDING_FAILED, nothing asked of the model, the temp folder gone', async () => {
  for (const f of [{ failSay: true }, { failAfconvert: true }]) {
    const rec = recorder(f), L = launcher({ rec }), tmpRoot = fresh();
    try {
      const r = await run(ctxOf(L, rec, { tmpRoot }));
      assert.deepEqual([r.status, r.code], ['not-run', 'RECORDING_FAILED']); assert.equal(L.log.generate.length, 0); assert.deepEqual(readdirSync(tmpRoot), []);
    } finally { rmSync(tmpRoot, { recursive: true, force: true }); }
  }
});

test('a model seated that is not the one asked is not measured (MODEL_NOT_SEATED)', async () => {
  const rec = recorder(), L = launcher({ rec, profile: profiles.default });
  const r = await run(ctxOf(L, rec, { tmpRoot: fresh() }));
  assert.deepEqual([r.status, r.code], ['not-run', 'MODEL_NOT_SEATED']); assert.equal(L.log.generate.length, 0);
});

test('the pure helpers: twenty names, ten pairs, three lengths; wavSeconds; nameRight; toldAs', () => {
  assert.equal(AUDIO_NAMES.length, 20); assert.equal(new Set(AUDIO_NAMES).size, 20); assert.equal(AUDIO_PAIRS.length, 10); assert.deepEqual(AUDIO_LENGTHS.map((x) => x.seconds), [5, 15, 30]);
  assert.equal(wavSeconds(44 + 32000 * 5), 5); assert.equal(wavSeconds(44), 0); assert.equal(wavSeconds(10), 0);
  assert.ok(nameRight('The name is orlavin.', 'Orlavin')); assert.ok(nameRight('O-r-l-a-v-i-n', 'Orlavin')); assert.ok(!nameRight('Orlavan', 'Orlavin')); assert.ok(!nameRight('', 'Orlavin')); assert.ok(!nameRight(null, 'Orlavin'));
  assert.equal(toldAs('Question.'), 'question'); assert.equal(toldAs(' statement'), 'statement'); assert.equal(toldAs('a question or a statement'), null); assert.equal(toldAs('hm'), null); assert.equal(toldAs(undefined), null);
});

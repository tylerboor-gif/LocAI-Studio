// v6.8.8.4 Gate A4 — the Smart Turn trial's pure functions (scripts/turn-trial.mjs), its on/off switch, the model installer
// (scripts/turn-setup.mjs, with a fake fetch: no network) and, where a Swift toolchain exists, the recorder
// (scripts/tai-native/Voice/TurnTrial.swift, Foundation only). Temp folders only; nothing reaches a network or a model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, statSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { clipOf, wavSamples, lastEightSeconds, keptTalking, closeFor, trialCounts, main, trialDir, KEPT_TALKING_MS } from './turn-trial.mjs';
import { setupTurnModel, turnModelPath, turnModelUrl, TURN_MODEL } from './turn-setup.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'locai-turn-trial-'));
function wav(samples, rate = 16000) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(s, 44 + i * 2));
  return b;
}

test('clipOf reads the close time and turn id from a clip name, and nothing else', () => {
  assert.deepEqual(clipOf('1764000000123-apple-u7.wav'), { at: 1764000000123, turnId: 'apple-u7' });
  for (const bad of ['notes.wav', '123-apple-u7.wav', '1764000000123-apple-u7.mp3', '1764000000123-.wav', '1764000000123-a b.wav']) assert.equal(clipOf(bad), null, bad);
});

test('wavSamples reads 16-bit mono PCM as floats, and refuses anything else', () => {
  const r = wavSamples(wav([0, 16384, -32768]));
  assert.equal(r.rate, 16000); assert.deepEqual([...r.samples], [0, 0.5, -1]);
  assert.equal(wavSamples(Buffer.from('not a wav file at all, but long enough to pass the length check........')), null);
  assert.equal(wavSamples(Buffer.alloc(10)), null);
  const stereo = wav([1, 2]); stereo.writeUInt16LE(2, 22);
  assert.equal(wavSamples(stereo), null, 'stereo is refused');
});

test('lastEightSeconds keeps the end of long input and pads the front of short input with zeros', () => {
  const long = Float32Array.from({ length: 8 * 16000 + 5 }, (_, i) => i);
  const l = lastEightSeconds(long);
  assert.equal(l.length, 128000); assert.equal(l[0], 5); assert.equal(l[127999], long.length - 1);
  const s = lastEightSeconds(Float32Array.from([1, 2, 3]));
  assert.equal(s.length, 128000); assert.deepEqual([...s.slice(-3)], [1, 2, 3]); assert.equal(s[0], 0); assert.equal(s[127996], 0);
});

test('keptTalking: a recognizer result within 3 s after the close, and no other', () => {
  assert.equal(KEPT_TALKING_MS, 3000);
  const ev = (at, kind = 'result') => ({ kind, at });
  assert.equal(keptTalking([ev(1000)], 1000), false, 'not after');
  assert.equal(keptTalking([ev(1001)], 1000), true);
  assert.equal(keptTalking([ev(4000)], 1000), true, 'at the 3 s edge');
  assert.equal(keptTalking([ev(4001)], 1000), false, 'past it');
  assert.equal(keptTalking([ev(2000, 'close')], 1000), false, 'other kinds do not count');
  assert.equal(keptTalking([null, ev(2000)], 1000), true, 'a null entry is skipped');
});

test('closeFor picks the nearest close of the same turn within 2 s', () => {
  const clip = { at: 10000, turnId: 'apple-u1' };
  const events = [{ kind: 'close', turnId: 'apple-u1', at: 11500 }, { kind: 'close', turnId: 'apple-u1', at: 10200 }, { kind: 'close', turnId: 'apple-u2', at: 10000 }, { kind: 'result', turnId: 'apple-u1', at: 10000 }];
  assert.equal(closeFor(events, clip).at, 10200);
  assert.equal(closeFor([{ kind: 'close', turnId: 'apple-u1', at: 12100 }], clip), null, 'more than 2 s away');
  assert.equal(closeFor([], clip), null);
});

test('trialCounts: scored closes, kept talking, would have held, would have delayed wrongly, median time', () => {
  const m = trialCounts([
    { complete: 0.2, kept: true, ms: 30 }, { complete: 0.9, kept: true, ms: 10 }, { complete: 0.1, kept: false, ms: 20 },
    { complete: 0.8, kept: false, ms: 40 }, { complete: NaN, kept: true, ms: 5 },
  ]);
  assert.deepEqual(m, { closesScored: 4, closesWhereHeKeptTalking: 2, modelWouldHaveHeld: 1, closesModelWouldDelayWrongly: 1, scoringMedianMs: 30 });
  assert.equal(trialCounts([]).scoringMedianMs, null);
});

test('main on / off: the switch file, the 0700 folder, and off deletes the clips', async () => {
  const root = tmp(), out = [];
  assert.equal(await main({ root, args: ['on'], log: x => out.push(x) }), 0);
  const dir = trialDir(root);
  assert.ok(existsSync(join(dir, 'enabled'))); assert.equal(statSync(dir).mode & 0o777, 0o700); assert.equal(statSync(join(dir, 'enabled')).mode & 0o777, 0o600);
  writeFileSync(join(dir, '1764000000123-apple-u1.wav'), wav([1, 2, 3])); writeFileSync(join(dir, 'keep.txt'), 'x');
  assert.equal(await main({ root, args: ['off'], log: x => out.push(x) }), 0);
  assert.ok(!existsSync(join(dir, 'enabled'))); assert.deepEqual(readdirSync(dir), ['keep.txt'], 'only the clips are deleted');
  assert.match(out.at(-1), /Deleted 1 clip/);
  assert.equal(await main({ root, args: ['bogus'], log: () => {} }), 2);
  assert.equal(await main({ root, args: [], log: () => {} }), 1, 'score with no model installed refuses');
});

test('setupTurnModel: a wrong size is refused, a right size is installed 0600, a second run changes nothing', async () => {
  const root = tmp(), logs = [], urls = [];
  const fakeFetch = (n) => async (u) => { urls.push(u); return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(n).buffer }; };
  const small = await setupTurnModel({ root, fetchImpl: fakeFetch(100), log: x => logs.push(x) });
  assert.deepEqual([small.ok, small.code], [false, 'UNEXPECTED_SIZE']); assert.ok(!existsSync(turnModelPath(root)));
  assert.deepEqual(readdirSync(join(root, '.locai', 'models', 'smart-turn')), [], 'no staging file left behind');
  const huge = await setupTurnModel({ root, fetchImpl: fakeFetch(TURN_MODEL.maxBytes + 1), log: () => {} });
  assert.equal(huge.code, 'UNEXPECTED_SIZE');
  const http = await setupTurnModel({ root, fetchImpl: async () => ({ ok: false, status: 404 }), log: () => {} });
  assert.equal(http.code, 'HTTP_404');
  const down = await setupTurnModel({ root, fetchImpl: async () => { throw new Error('offline'); }, log: () => {} });
  assert.equal(down.code, 'DOWNLOAD_FAILED');
  // The fake bytes: 2,000,000 zeros. The install path pins their own sha256 (the real pin is checked below).
  const FAKE = createHash('sha256').update(Buffer.alloc(2_000_000)).digest('hex');
  const pinned = { ...TURN_MODEL, sha256: FAKE };
  const ok = await setupTurnModel({ root, fetchImpl: fakeFetch(2_000_000), log: x => logs.push(x), model: pinned });
  assert.deepEqual([ok.ok, ok.code], [true, 'INSTALLED']); assert.match(ok.sha256, /^[0-9a-f]{64}$/);
  assert.equal(statSync(turnModelPath(root)).mode & 0o777, 0o600); assert.equal(statSync(join(root, '.locai', 'models', 'smart-turn')).mode & 0o777, 0o700);
  assert.ok(urls.every(u => u === turnModelUrl()), 'only the pinned URL is asked for');
  const n = urls.length;
  assert.equal(ok.sha256, FAKE);
  const again = await setupTurnModel({ root, fetchImpl: fakeFetch(2_000_000), log: () => {}, model: pinned });
  assert.equal(again.code, 'ALREADY_INSTALLED'); assert.equal(urls.length, n, 'no download when installed'); assert.equal(again.sha256, FAKE);
});

test('TURN_MODEL pins the sha256 of the model Ty installed', () => {
  assert.equal(TURN_MODEL.sha256, '2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f');
});

test('setupTurnModel: a download whose sha256 differs from the pin is refused and nothing is installed', async () => {
  const root = tmp(), logs = [];
  const other = { ...TURN_MODEL, sha256: createHash('sha256').update('a different file').digest('hex') };
  const fetchImpl = async () => ({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array(2_000_000).buffer });
  const r = await setupTurnModel({ root, fetchImpl, log: x => logs.push(x), model: other });
  assert.deepEqual([r.ok, r.code], [false, 'HASH_MISMATCH']); assert.match(r.sha256, /^[0-9a-f]{64}$/); assert.notEqual(r.sha256, other.sha256);
  assert.ok(!existsSync(turnModelPath(root)), 'the model file was not installed');
  assert.deepEqual(readdirSync(join(root, '.locai', 'models', 'smart-turn')), [], 'no staging file left behind');
  assert.ok(logs.some(l => /nothing was installed/.test(l)), 'the owner is told nothing was installed');
});

test('setupTurnModel: an installed file whose sha256 differs is reported HASH_MISMATCH and left in place, never downloaded over or deleted', async () => {
  const root = tmp(), logs = [], urls = [];
  const dir = join(root, '.locai', 'models', 'smart-turn');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const mine = Buffer.from('the owner\'s own file, not the pinned model');
  writeFileSync(turnModelPath(root), mine);
  const r = await setupTurnModel({ root, fetchImpl: async u => { urls.push(u); throw new Error('must not download'); }, log: x => logs.push(x) });
  assert.deepEqual([r.ok, r.code], [false, 'HASH_MISMATCH']); assert.equal(r.sha256, createHash('sha256').update(mine).digest('hex'));
  assert.ok(existsSync(turnModelPath(root)), 'left in place'); assert.deepEqual(readFileSync(turnModelPath(root)), mine, 'unchanged');
  assert.equal(urls.length, 0, 'nothing was downloaded over it');
  assert.ok(logs.some(l => /left as it is/.test(l)));
});

// The recorder (TurnTrial.swift): compiled with the Linux or macOS swiftc when there is one; NOT RUN (skipped) without it.
const swiftc = [process.env.LOCAI_SWIFTC, 'swiftc'].filter(Boolean).find(c => spawnSync(c, ['--version']).status === 0);
test('TurnTrialRecorder keeps the last 8 s and writes a 16 kHz mono WAV clip, 0600', { skip: swiftc ? false : 'NOT RUN: no swiftc (needs a Swift toolchain)' }, () => {
  const dir = tmp(), src = join(dir, 'main.swift'), exe = join(dir, 'sim'), clips = join(dir, 'clips');
  writeFileSync(src, `import Foundation
let r = TurnTrialRecorder(dir: URL(fileURLWithPath: "${clips}"), rate: 100)
var a = [Int16](repeating: 7, count: 500); r.append(int16: &a, count: 500)
var b = [Float](repeating: 0.5, count: 400); r.append(float: &b, count: 400)
let s = r.snapshot()
print("count=\\(s.count) first=\\(s.first!) last=\\(s.last!)")
print("wrote=\\(r.writeClip(turnId: "apple-u1/../x", at: 1764000000123))")
`);
  const c = spawnSync(swiftc, ['-swift-version', '5', '-o', exe, src, resolve('scripts/tai-native/Voice/TurnTrial.swift')], { encoding: 'utf8', timeout: 600000 });
  assert.equal(c.status, 0, c.stderr);
  const run = spawnSync(exe, [], { encoding: 'utf8' });
  assert.match(run.stdout, /count=800 first=7 last=16383/, 'eight seconds at the given rate, oldest first, floats scaled');
  assert.match(run.stdout, /wrote=true/);
  const name = readdirSync(clips).find(f => f.endsWith('.wav'));
  assert.equal(name, '1764000000123-apple-u1x.wav', 'the turn id is sanitised');
  assert.equal(statSync(join(clips, name)).mode & 0o777, 0o600);
  const w = wavSamples(readFileSync(join(clips, name)));
  assert.equal(w.rate, 100); assert.equal(w.samples.length, 800);
});

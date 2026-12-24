// v6.8.8.13 session 1 (A5, Ty's rule D56 "one pair of ears"): while the phone has TIA's ears, LocAI Voice closes the Mac's microphone
// and keeps the conversation and the chosen microphone; an iPhone that goes away as the Mac's microphone is resting, not lost; the ears
// go back when asked, or after 12 s with no sign of the phone. Here: the five voice operations, the JS twin of the rules
// (remote-ears.mjs), the stand-in LocAI Voice through the launcher's real supervisor (--behave remote-fast: waits 100 times shorter),
// and the promises of VoiceModule.swift that Swift cannot run here. The Swift rules: tests/live-session/v68813-s1-one-pair-of-ears.ts.
//   node --test scripts/tai-native/native-operations.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NATIVE_OPERATIONS, nativeOperationProblem } from './native-operations.mjs';
import { capabilityFor } from './consent.mjs';
import { createNativeSupervisor } from './supervisor.mjs';
import { createRemoteEars, remoteReturnAction, REMOTE_AUDIO_MAX_CHUNK_BYTES, REMOTE_EARS_TIMEOUT_MS, REMOTE_PROBLEMS } from './remote-ears.mjs';

const EARS_OPS = ['holdForRemote', 'releaseFromRemote', 'remoteAudioStart', 'remoteAudioChunk', 'remoteAudioEnd'];
const IPHONE = 'fixture-iphone-mic';
const swift = () => readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');

test('the five operations of the phone\'s ears are in the one list, real, ask the ledger nothing and equal LocAI Voice\'s manifest', () => {
  for (const op of EARS_OPS) {
    assert.ok(NATIVE_OPERATIONS.voice.includes(op), op);
    assert.equal(nativeOperationProblem('voice', op), null, op);
    assert.equal(capabilityFor('voice', op, {}), null, op);
  }
  const listed = swift().match(/"operations": \[("hello",[^\]]*)\]/)?.[1];
  assert.ok(listed, 'the voice manifest was found');
  assert.deepEqual(JSON.parse(`[${listed}]`).sort(), [...NATIVE_OPERATIONS.voice].sort());
});

test('twin: what the Mac does at release follows what it was doing, and whether a capture runs', () => {
  const next = (was, running) => { const e = createRemoteEars(); e.hold('phone', was, 1000); return e.release(running); };
  assert.deepEqual([next('conversation', true), next('conversation', false), next('ambient', true), next('ambient', false), next('idle', true), next('idle', false)],
    ['resume', 'nothing', 'restart-ambient', 'restart-ambient', 'stop', 'nothing']);
  assert.equal(createRemoteEars().release(true), 'not-held');
  const e = createRemoteEars(); e.hold('phone', 'conversation', 1000); e.hold('again', 'idle', 5000);
  assert.deepEqual([e.macWas, e.facts(6000).heldMs, e.reason], ['conversation', 5000, 'again'], 'held again changes nothing the Mac was doing');
  e.macIs('idle'); assert.equal(e.release(false), 'nothing', 'a conversation he ended is not resumed');
});

test('twin: the ears go back at 12,000 ms without a sign of the phone; a refused piece is no sign', () => {
  assert.equal(REMOTE_EARS_TIMEOUT_MS, 12_000);
  const e = createRemoteEars(); e.hold('phone', 'conversation', 0);
  assert.deepEqual([e.msUntilRelease(11_999), e.msUntilRelease(12_000)], [1, 0]);
  for (const [at, sign] of [[1000, () => e.hold('phone', 'conversation', 1000)], [2000, () => e.startAudio(16000, 1, 2000)], [3000, () => e.chunk(1, 2, 3000)], [4000, () => e.endAudio(4000)]]) {
    sign(); assert.equal(e.msUntilRelease(at), 12_000, `sign of life at ${at}`);
  }
  e.startAudio(16000, 1, 5000); e.chunk(3, 2, 5000);
  assert.deepEqual([e.chunk(3, 2, 9000), e.chunk(4, 3, 9000), e.chunk(4, REMOTE_AUDIO_MAX_CHUNK_BYTES + 2, 9000), e.startAudio(8000, 1, 9000)], ['out-of-order', 'bad-chunk', 'chunk-too-large', 'bad-format']);
  assert.equal(e.msUntilRelease(9000), 8000);
});

test('twin: the pieces of sound, and the three answers after a release', () => {
  const e = createRemoteEars();
  assert.deepEqual([e.startAudio(16000, 1, 0), e.chunk(1, 2, 0), e.endAudio(0)], ['not-held', 'not-held', 'not-held']);
  e.hold('phone', 'idle', 0);
  assert.deepEqual([e.chunk(1, 2, 0), e.startAudio(16000, 2, 0), e.startAudio(48000, 1, 0)], ['not-started', 'bad-format', 'bad-format']);
  e.startAudio(16000, 1, 0);
  assert.deepEqual([e.chunk(1, 2, 0), e.chunk(4, REMOTE_AUDIO_MAX_CHUNK_BYTES, 0), e.chunk(4, 2, 0), e.chunk(0, 2, 0), e.chunk(5, 0, 0), e.chunk(5, 321, 0)],
    [null, null, 'out-of-order', 'bad-chunk', 'bad-chunk', 'bad-chunk']);
  assert.deepEqual([e.facts(0).chunks, e.facts(0).missed], [2, 2]);
  assert.deepEqual([e.endAudio(0), e.chunk(6, 2, 0)], [null, 'not-started']);
  assert.deepEqual([remoteReturnAction(0, true), remoteReturnAction(29_999, false), remoteReturnAction(30_000, false)], ['listening', 'retry', 'input-lost']);
});

/* ── the stand-in through the launcher's supervisor ── */
async function standIn(run, behave = []) {
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', fixtureArgs: behave.length ? ['--behave', behave.join(',')] : [], platform: 'linux' });
  const events = [], waiting = new Set();
  sup.onEvent(({ module, event }) => { if (module !== 'voice') return; events.push(event); for (const w of [...waiting]) w(); });
  /** Resolves at the first event from `from` on that matches. The 10 s only ends a run that would never end. */
  const next = (type, match = () => true, from = 0) => new Promise((resolve, reject) => {
    const look = () => { const hit = events.slice(from).find(e => e.type === type && match(e)); if (hit) { waiting.delete(look); clearTimeout(t); resolve(hit); } };
    const t = setTimeout(() => { waiting.delete(look); reject(new Error(`no ${type} event; got ${events.slice(from).map(e => e.type).join(' ')}`)); }, 10_000);
    waiting.add(look); look();
  });
  const call = async (op, args = {}) => (await sup.invoke('voice', 'voice', op, args)).result;
  const refused = (op, args, code) => assert.rejects(call(op, args), (e) => { assert.equal(e.code, code); assert.equal(e.message, REMOTE_PROBLEMS[code]); return true; });
  /** The events one call caused (they arrive before its answer). */
  const during = async (op, args = {}) => { const at = events.length, result = await call(op, args); return { result, types: events.slice(at).map(e => e.type), events: events.slice(at) }; };
  const piece = (seq, bytes = 320) => ({ seq, pcmBase64: Buffer.alloc(bytes).toString('base64') });
  try { await run({ call, refused, during, next, events, piece }); } finally { await sup.shutdown(); }
}
const count = (events, type) => events.filter(e => e.type === type).length;

test('stand-in: a conversation is held, rests through a lost iPhone, takes the phone\'s sound and comes back at once', () => standIn(async ({ call, refused, during, events, piece }) => {
  await refused('remoteAudioStart', { sampleRate: 16000, channels: 1 }, 'not-held');
  await refused('remoteAudioChunk', piece(1), 'not-held');
  await call('start', { inputUID: IPHONE });
  const held = await during('holdForRemote', { reason: 'phone' });
  assert.deepEqual([held.result.held, held.result.macWas], [true, 'conversation']);
  assert.ok(held.types.includes('remoteEars') && !held.types.includes('micStopped'), held.types.join(' '));
  const lost = await during('simulate', { deviceLost: true });
  assert.deepEqual(lost.types, ['remoteResting'], 'resting, not lost');
  assert.equal(lost.events[0].action, 'remote-resting');
  await refused('remoteAudioChunk', piece(1), 'not-started');
  await refused('remoteAudioStart', { sampleRate: 48000, channels: 1 }, 'bad-format');
  await call('remoteAudioStart', { sampleRate: 16000, channels: 1 });
  const one = await during('remoteAudioChunk', piece(1));
  assert.deepEqual(one.events.filter(e => e.type === 'remoteAudioAck').map(e => [e.kind, e.seq]), [['remoteAudioAck', 1]]);
  await call('remoteAudioChunk', piece(4, REMOTE_AUDIO_MAX_CHUNK_BYTES));
  await refused('remoteAudioChunk', piece(4), 'out-of-order');
  await refused('remoteAudioChunk', piece(5, 321), 'bad-chunk');
  await refused('remoteAudioChunk', piece(5, REMOTE_AUDIO_MAX_CHUNK_BYTES + 2), 'chunk-too-large');
  assert.equal(count(events, 'remoteAudioAck'), 2, 'only what was taken is acknowledged');
  await call('remoteAudioEnd');
  await refused('remoteAudioChunk', piece(5), 'not-started');
  await call('simulate', { deviceBack: true });
  const back = await during('releaseFromRemote');
  assert.deepEqual([back.result.next, back.result.cause, back.result.held, back.result.chunks, back.result.missed], ['resume', 'released', false, 2, 2]);
  assert.ok(back.types.includes('remoteEarsReturned') && !back.types.includes('micStopped'), back.types.join(' '));
  await refused('remoteAudioChunk', piece(6), 'not-held');
  assert.equal((await call('releaseFromRemote')).next, 'not-held');
  assert.equal(count(events, 'inputLost') + count(events, 'deviceChanged'), 0);
}));

test('stand-in: a phone that goes silent gives the ears back by itself, and the conversation resumes', () => standIn(async ({ call, next, events, piece }) => {
  await call('start');
  await call('holdForRemote');
  const out = await next('remoteEars', e => e.held === false);
  assert.deepEqual([out.cause, out.next], ['timeout', 'resume']);
  await next('remoteEarsReturned');
  assert.equal(count(events, 'micStopped'), 0);
  await assert.rejects(call('remoteAudioChunk', piece(1)), { code: 'not-held' });
}, ['remote-fast']));

test('stand-in: an iPhone that wakes late is waited for, then opened', () => standIn(async ({ call, during, next, events }) => {
  await call('start', { inputUID: IPHONE });
  await call('holdForRemote');
  await call('simulate', { deviceLost: true });
  const out = await during('releaseFromRemote');
  assert.ok(out.types.includes('remoteEarsWaiting'), out.types.join(' '));
  assert.equal(out.events.find(e => e.type === 'remoteEarsWaiting').uid, IPHONE);
  await call('simulate', { deviceBack: true });
  await next('remoteEarsReturned');
  assert.equal(count(events, 'inputLost') + count(events, 'micStopped'), 0);
}));

test('stand-in: an iPhone that never comes back is a lost microphone after the wait, as before', () => standIn(async ({ call, next, events }) => {
  await call('start', { inputUID: IPHONE });
  await call('holdForRemote');
  await call('simulate', { deviceLost: true });
  await call('releaseFromRemote');
  const stopped = await next('micStopped');
  assert.equal(stopped.reason, 'device-lost');
  assert.deepEqual(events.filter(e => ['inputLost', 'deviceChanged'].includes(e.type)).map(e => e.type), ['inputLost', 'deviceChanged']);
  assert.equal(count(events, 'remoteEarsReturned') + count(events, 'micStarted') - 1, 0, 'no other microphone was opened');
}, ['remote-fast']));

test('stand-in: listening for "Hey TIA" stops while the phone has the ears and starts again at release, unless he turned it off', () => standIn(async ({ call, during }) => {
  const ambient = { ambient: { wakePhrases: ['hey tia'] }, maxSeconds: 600 };
  await call('start', ambient);
  const held = await during('holdForRemote');
  assert.equal(held.result.macWas, 'ambient');
  assert.deepEqual(held.events.filter(e => e.type === 'micStopped').map(e => [e.reason, e.ambient]), [['remote-ears', true]]);
  const refusedAmbient = await during('start', ambient);
  assert.deepEqual(refusedAmbient.events.map(e => [e.type, e.code]), [['error', 'remote-ears-held']]);
  const back = await during('releaseFromRemote');
  assert.equal(back.result.next, 'restart-ambient');
  assert.ok(back.types.includes('ambientArmed'), back.types.join(' '));
  await call('holdForRemote');
  await call('start');   // the phone starts a conversation: what the Mac was doing is not forgotten
  const after = await during('releaseFromRemote');
  assert.equal(after.result.next, 'restart-ambient');
  assert.deepEqual(after.events.filter(e => e.type === 'micStopped').map(e => e.reason), ['remote-ears-released']);
  assert.ok(after.types.includes('ambientArmed'), after.types.join(' '));
  await call('holdForRemote');
  await call('stop');
  const off = await during('releaseFromRemote');
  assert.equal(off.result.next, 'nothing');
  assert.deepEqual(off.types, ['remoteEars'], 'not started again');
}));

test('stand-in: a conversation started while the phone has the ears opens no microphone and ends at release', () => standIn(async ({ call, during, refused }) => {
  await call('holdForRemote');
  const started = await during('start', { inputUID: IPHONE, voiceProcessing: true });
  assert.ok(!started.types.includes('permission'), 'no microphone permission is asked for');
  const mic = started.events.find(e => e.type === 'micStarted');
  assert.deepEqual([mic.remote, mic.input.route, mic.input.uid], [true, 'remote', null]);
  const back = await during('releaseFromRemote');
  assert.equal(back.result.next, 'stop');
  assert.deepEqual(back.events.filter(e => e.type === 'micStopped').map(e => e.reason), ['remote-ears-released']);
  /* From idle, the phone's start of sound opens that same capture itself. */
  await call('holdForRemote');
  const audio = await during('remoteAudioStart', { sampleRate: 16000, channels: 1 });
  assert.equal(audio.events.find(e => e.type === 'micStarted')?.remote, true);
  await call('releaseFromRemote');
  await refused('remoteAudioEnd', {}, 'not-held');
}));

test('stand-in: minutes and the phone never share the ears', () => standIn(async ({ call, during, refused }) => {
  await call('scribeStart');
  await refused('holdForRemote', {}, 'scribing');
  await call('scribeStop');
  await call('holdForRemote');
  const out = await during('scribeStart');
  assert.deepEqual(out.events.map(e => [e.type, e.code]), [['error', 'remote-ears-held']]);
  assert.deepEqual(await call('scribeStatus'), { scribing: false, fixture: true });
}));

/* ── what Swift cannot run here ── */
/** From `func name(` (or `case "name":`) to the next one at the same depth. */
const block = (src, from, to) => { const i = src.indexOf(from); assert.ok(i >= 0, from); const j = src.indexOf(to, i + from.length); assert.ok(j > i, `end of ${from}`); return src.slice(i, j); };

test('LocAI Voice never sets the Mac\'s input: only AudioInputs.swift names the default input, and no voice file writes a system property', () => {
  const dir = 'scripts/tai-native/Voice';
  const files = readdirSync(dir).filter(f => f.endsWith('.swift'));
  assert.deepEqual(files.filter(f => readFileSync(`${dir}/${f}`, 'utf8').includes('kAudioHardwarePropertyDefaultInputDevice')), ['AudioInputs.swift']);
  assert.deepEqual(files.filter(f => /AudioObjectSetPropertyData\(\s*AudioObjectID\(kAudioObjectSystemObject\)/.test(readFileSync(`${dir}/${f}`, 'utf8'))), []);
});

test('the phone\'s sound is never written, a capture for the phone opens no microphone and asks nothing, and his stop ends what would restart', () => {
  const src = swift();
  const ears = block(src, '// ── v6.8.8.13 session 1 (A5, D56): one pair of ears ──', '    func onBuffer(');
  assert.doesNotMatch(ears, /FileManager|FileHandle|\.write\(|AVAudioFile/, 'memory only');
  const remote = block(ears, 'func beginRemoteCapture(', '    func startRemoteAudio(');
  assert.doesNotMatch(remote, /engine\.|installTap|openInputGraph|requestAccess|authorizationStatus/);
  assert.match(src, /if !remote \{ switch AVCaptureDevice\.authorizationStatus\(for: \.audio\)/);
  assert.match(src, /if !l\.remoteEars\.remoteEarsHeld \{[^\n]*\n\s+l\.ambientStart = wake == nil \? nil :/, 'a conversation the phone starts keeps what would restart');
  assert.match(block(ears, 'private func openAfterRemote(', 'private func armRemoteWatch('), /let opened = present && reopenInput\(/, 'nothing is opened on no device');
  assert.match(block(src, '        case "stop":', '        case "scribeStart"'), /l\.ambientStart = nil; l\.remoteEars\.macIs\(\.idle\)/);
});

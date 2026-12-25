// A phone's voice into her ears, and her voice back (v6.8.8.14 session 1): node --test scripts/remote/phone-voice.test.mjs
// The real link and the real Remote access, a phone with a real P-256 key on a real socket. LocAI Voice's stand-in is the ears' own
// rules (tai-native/remote-ears.mjs); her mind is scripted and says what happened through link.fromHome (house rule 22).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTiaLink } from './tia-link.mjs';
import { createRemoteTai } from './remote-tai.mjs';
import { createRemoteEars, REMOTE_PROBLEMS } from '../tai-native/remote-ears.mjs';
import { LAST_WORDS_MS, SETTLE_MS, createPhoneEars } from './link-ears.mjs';
import { APPLE_VOICE, NO_VOICE, SENTENCE_MAX, pieces } from './link-speech.mjs';
import { CHECK_PAGE } from './link-check-page.mjs';
import { RUN_HEADERS } from './link-tickets.mjs';
import { readEvent } from './tia-link-protocol.mjs';
import { OWNER, makeDevice, pairDevice, phoneHeaders, phoneLine } from '../../tests/support/linkClient.mjs';

const START = Date.UTC(2031, 0, 5, 12), SETTLE = 40, PCM = Buffer.alloc(640).toString('base64');
const open = [];
afterEach(async () => { while (open.length) await open.pop().close(); });

const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const until = async (f, what) => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 2)); } throw new Error(`never: ${what}`); };
const http = (port, path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => { const text = Buffer.concat(c).toString(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } resolve({ status: res.statusCode, headers: res.headers, json, text }); }); });
  req.on('error', reject); req.end(body === undefined ? undefined : JSON.stringify(body));
});

function voiceStandIn() {
  const ears = createRemoteEars(), ops = [];
  const invoke = async (op, args) => {
    ops.push(op);
    const bad = (code) => { if (code) throw Object.assign(new Error(REMOTE_PROBLEMS[code]), { code }); };
    if (op === 'holdForRemote') ears.hold(args.reason, 'conversation', START);
    else if (op === 'releaseFromRemote') { const macWas = ears.macWas; return { next: ears.release(true), macWas }; }
    else if (op === 'remoteAudioStart') bad(ears.startAudio(args.sampleRate, args.channels, START));
    else if (op === 'remoteAudioChunk') bad(ears.chunk(args.seq, Buffer.from(args.pcmBase64, 'base64').length, START));
    else if (op === 'remoteAudioEnd') bad(ears.endAudio(START));
    else throw new Error(`unknown op ${op}`);
    return {};
  };
  return { ears, ops, invoke };
}

/** `R.mind`: what the scripted mind does with what it is asked. `R.synth`: how her voice model behaves. */
async function rig({ macListening, times = {} } = {}) {
  const R = { dir: mkdtempSync(join(tmpdir(), 'tia-voice-')), lines: [], asked: [], made: [], activity: [], mindUp: true, mind: {}, synth: null, seq: 0 };
  R.voice = voiceStandIn();
  const home = { available: () => R.mindUp, ask: async (kind, body) => {
    R.asked.push({ kind, body });
    if (R.mind[kind]) return R.mind[kind](body);
    if (kind === 'turn') await R.mac('outbox', { id: body.id, status: 'answered', reply: 'made-up reply' });   // or three waiting turns fill her
    return { ok: true };
  } };
  const synthesize = async (args, onChunk, signal, info) => {
    const call = { ...args, signal, info }; R.made.push(call);
    if (R.synth) return R.synth(call, onChunk, signal);
    onChunk({ sampleRate: 24000, pcm16: PCM }); onChunk({ sampleRate: 24000, pcm16: PCM });
  };
  R.link = createTiaLink({ dir: R.dir, version: '1.0.0', now: () => START, egress: () => null, home, synthesize, invokeVoice: R.voice.invoke,
    ...(macListening ? { macListening } : {}), times: { pingEvery: 60_000, settle: SETTLE, lastWords: 60, ...times }, activity: async (row) => { R.activity.push(row); } });
  R.port = await freePort();
  R.remote = createRemoteTai({ dir: R.dir, port: R.port, link: R.link, egress: () => null, now: () => START });
  R.mac = async (path, body) => { let out; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code, b) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.close = async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); rmSync(R.dir, { recursive: true, force: true }); };
  open.push(R);
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  R.turns = () => R.asked.filter((a) => a.kind === 'turn').map((a) => a.body);
  /** Says what her mind would. */
  R.say = (type, body) => R.link.fromHome(type, body);
  /** One event of LocAI Voice. */
  R.hear = (type, more = {}) => R.link.voiceEvent({ type, ...more });
  return R;
}
async function phone(R, name = 'iPhone') {
  const d = makeDevice(name), post = (path, body) => http(R.port, path, { method: 'POST', headers: phoneHeaders(), body }).then((r) => ({ ...r.json, status: r.status }));
  const r = await pairDevice(post, d, (await R.mac('pair/start', {})).body.code);
  assert.ok(r.id, JSON.stringify(r));
  assert.equal((await R.mac('pair/confirm', { id: d.id, match: true })).code, 200);
  const line = await phoneLine(R.port, d); assert.equal(line.status, 101);
  line.device = d; R.lines.push(line); return line;
}
/** Waits until Home has read everything this line sent, and the line everything Home said before. */
async function sync(line) { const n = line.of('pong').length; line.send('ping'); await line.until(() => line.of('pong').length > n, 'pong'); }
const START_BODY = { sampleRate: 16000, channels: 1 };
async function hold(line, more = {}) { const n = line.of('voice.go').length, a = await line.ask('voice.start', { ...START_BODY, ...more }); assert.equal(a.ok, true, JSON.stringify(a)); await line.until(() => line.of('voice.go').length > n, 'voice.go'); }
const bodies = (line, type) => line.of(type).map((m) => m.body);
/** The next voice.heard after `n` of them. */
const heard = async (line, n) => { await line.until(() => line.of('voice.heard').length > n, 'voice.heard'); return bodies(line, 'voice.heard')[n]; };

test('the Mac is listening: the phone is told which microphone, and nothing is held until it says take', async () => {
  let mac = { ambient: false };
  const R = await rig({ macListening: async () => mac }), line = await phone(R);
  assert.equal(R.hear('micStarted', { input: { name: 'Studio Mic' } }), false);
  let a = await line.ask('voice.start', START_BODY);
  assert.equal(a.ok, false); assert.equal(a.code, 'busy');
  assert.deepEqual(bodies(line, 'voice.busy').map(({ owner, input, code }) => ({ owner, input, code })), [{ owner: 'mac', input: 'Studio Mic', code: 'mac-listening' }]);
  mac = { ambient: true };
  a = await line.ask('voice.start', START_BODY);
  assert.equal(a.ok, false); assert.equal(bodies(line, 'voice.busy').at(-1).code, 'mac-ambient');
  assert.ok(!R.voice.ops.includes('holdForRemote'), 'her ears were not touched');
  await hold(line, { take: true });
  assert.ok(R.voice.ops.includes('holdForRemote')); assert.equal(R.voice.ears.held, true);
});

test('a macListening that fails does not keep the phone out', async () => {
  const R = await rig({ macListening: async () => { throw new Error('no answer'); } }), line = await phone(R);
  await hold(line);
  assert.equal(line.of('voice.busy').length, 0);
});

test('what he says is shown as he says it and becomes this phone’s message; its events are kept from the window', async () => {
  const R = await rig(), line = await phone(R);
  for (const [type, more] of [['speechStarted', {}], ['partial', { turnId: 'a', text: 'hi' }], ['final', { turnId: 'a', text: 'hi' }], ['micStarted', { input: { name: 'Mic' } }], ['ambientArmed', {}], ['micStopped', {}]]) assert.equal(R.hear(type, more), false, `${type} with no phone is the window’s`);
  await hold(line, { take: true });
  assert.equal(R.hear('micStarted', { remote: true }), true);
  assert.equal(R.hear('remoteAudioAck', { seq: 1 }), true);
  assert.equal(R.hear('ttsStarted'), false); assert.equal(R.hear('bargeIn'), false);
  assert.equal(R.hear('speechStarted', { turnId: 'v1' }), true);
  assert.equal(R.hear('partial', { turnId: 'v1', text: 'what is' }), true);
  assert.deepEqual(await heard(line, 0), { text: 'what is', final: false });
  assert.equal(R.hear('final', { turnId: 'v1', text: 'what is the time' }), true);
  const h = await heard(line, 1);
  assert.equal(h.text, 'what is the time'); assert.equal(h.final, true);
  await until(() => R.turns().length === 1, 'the mind was given it');
  const t = R.turns()[0];
  assert.deepEqual([t.kind, t.id, t.text, t.deviceId, t.via], ['turn', h.turn, 'what is the time', line.device.id, 'link']);
  assert.equal(R.hear('micStopped', {}), true, 'the phone’s own capture ended');
});

test('a sentence is said once: the settled one, only what is new when he goes on, and never an echo or a check', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line);
  R.hear('final', { turnId: 'v1', text: 'turn on', provisional: true });
  R.hear('final', { turnId: 'v1', text: 'turn on the lamp' });   // settled before the wait ran out
  assert.equal((await heard(line, 0)).text, 'turn on the lamp');
  R.hear('final', { turnId: 'v1', text: 'turn on the lamp' });   // the same words again
  assert.deepEqual(await heard(line, 1), { text: '', final: false });
  R.hear('turnReopened', { turnId: 'v1' });
  R.hear('final', { turnId: 'v1', text: 'turn on the lamp and the fan' });
  assert.equal((await heard(line, 2)).text, 'and the fan');
  R.hear('final', { turnId: 'v2', text: 'never settled', provisional: true });   // taken as it stands after the wait
  assert.equal((await heard(line, 3)).text, 'never settled');
  R.hear('partial', { turnId: 'v3', text: 'her own words' }); R.hear('echoSuppressed', { turnId: 'v3' });
  assert.deepEqual(await heard(line, 5), { text: '', final: false });
  await sync(line);
  assert.deepEqual(R.turns().map((t) => t.text), ['turn on the lamp', 'and the fan', 'never settled']);
  assert.equal((await line.ask('voice.end')).ok, true);
  await hold(line, { check: true });
  const n = line.of('voice.heard').length;
  R.hear('final', { turnId: 'c1', text: 'testing' });
  assert.deepEqual(await heard(line, n), { text: 'testing', final: true, code: 'check' });
  await sync(line); assert.equal(R.turns().length, 3, 'a check sends no message');
});

test('Done with half a sentence open takes its last words first, then gives the ears back with what the Mac does next', async () => {
  const R = await rig({ times: { lastWords: 5000 } }), line = await phone(R);
  await hold(line);
  R.hear('partial', { turnId: 'v1', text: 'and one more' });
  const id = line.send('voice.end');
  await until(() => R.voice.ops.includes('remoteAudioEnd'), 'the sound ended');
  await new Promise((r) => setImmediate(r));
  assert.ok(!R.voice.ops.includes('releaseFromRemote'), 'she is still waiting for his last words');
  R.hear('final', { turnId: 'v1', text: 'and one more thing' });
  const ack = (await line.until((m) => m.type === 'ack' && m.body.id === id, 'the answer to voice.end')).body;
  assert.equal(ack.ok, true); assert.deepEqual(ack.result, { next: 'resume', macWas: 'conversation' });
  assert.deepEqual(R.turns().map((t) => t.text), ['and one more thing']);
  assert.ok(line.got.findIndex((m) => m.type === 'voice.heard' && m.body.final) < line.got.findIndex((m) => m.type === 'ack' && m.body.id === id));
});

test('no final ever comes: what was heard is taken after the wait; a line that breaks mid-sentence sends nothing', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line);
  R.hear('partial', { turnId: 'v1', text: 'half heard' });
  assert.equal((await line.ask('voice.end')).ok, true);
  await until(() => R.turns().length === 1, 'the words were taken');
  assert.equal(R.turns()[0].text, 'half heard');
  await hold(line);
  R.hear('partial', { turnId: 'v2', text: 'this breaks off' });
  const n = R.voice.ops.filter((o) => o === 'releaseFromRemote').length;
  await line.cut();
  await until(() => R.voice.ops.filter((o) => o === 'releaseFromRemote').length > n, 'the ears went back');
  assert.equal(R.hear('final', { turnId: 'v2', text: 'this breaks off here' }), false, 'no phone holds them now');
  assert.equal(R.turns().length, 1);
});

test('a message that is refused is told in voice.heard: the daily limit, or nobody to answer', async () => {
  const R = await rig(), line = await phone(R);
  R.mind['brain.pick'] = () => ({ ok: true, result: { phone: { id: 'paid:made-up', name: 'Made-up', choice: { model: 'm', level: 'low', maxOutput: 100 } } } });
  R.mind.turn = () => ({ ok: true });
  assert.equal((await R.mac('settings', { remoteDailySpendCapUsd: 0.25 })).code, 200);
  assert.equal((await line.ask('brain.pick', { brain: 'paid:made-up' })).ok, true);
  assert.equal((await line.ask('say', { text: 'the one that fits' })).ok, true);
  await hold(line);
  R.hear('final', { turnId: 'v1', text: 'one too many' });
  const h = await heard(line, 0);
  assert.equal(h.code, 'spend-cap'); assert.match(h.why, /\$0\.25/); assert.equal(h.turn, undefined); assert.equal(h.final, true);
  R.mindUp = false;
  R.hear('final', { turnId: 'v2', text: 'is anyone there' });
  const none = await heard(line, 1);
  assert.equal(none.code, 'tia-not-available'); assert.ok(none.why);
  await sync(line); assert.equal(R.turns().length, 1);
});

/* ── her voice ── */
/** He speaks, the message goes, and her mind begins to answer it. Gives the reply's id. */
async function speak(R, line, { aloud = true } = {}) {
  await hold(line, { aloud });
  const n = line.of('voice.heard').length, k = ++R.seq;
  R.hear('final', { turnId: `v${k}`, text: `question ${k}` });
  const { turn } = await heard(line, n);
  R.say('turn.user', { turnId: `u${k}`, text: `question ${k}`, where: 'home', asked: turn });
  R.say('response.started', { responseId: `r${k}`, turnId: `u${k}`, where: 'home' });
  return `r${k}`;
}
const sentence = (R, responseId, index, text = 'A made-up sentence.', voice = 'pocket:paul') => R.say('response.sentence', { responseId, index, text, voice });
const said = (line, id) => bodies(line, 'voice.said').filter((b) => b.responseId === id);
const over = async (line, id) => { await line.until((m) => m.type === 'voice.said' && m.body.responseId === id && m.body.over, `the end of ${id}`); return said(line, id); };

test('a spoken question is answered aloud, in order, to that phone only; a typed one is not', async () => {
  const R = await rig(), line = await phone(R), other = await phone(R, 'iPad');
  const id = await speak(R, line);
  sentence(R, id, 0, 'First.'); sentence(R, id, 1, 'Second.');
  R.say('response.completed', { responseId: id, text: 'First. Second.' });
  const got = await over(line, id);
  assert.deepEqual(got.map((b) => [b.index, b.part ?? null, b.last ?? false, b.over ?? false]), [[0, 1, false, false], [0, 2, false, false], [0, null, true, false], [1, 1, false, false], [1, 2, false, false], [1, null, true, false], [1, null, false, true]]);
  assert.equal(got[0].sampleRate, 24000); assert.equal(got[0].pcm, PCM);
  assert.ok(line.of('voice.said').every((m) => readEvent(m).ok), 'each fits the contract');
  assert.deepEqual(R.made.map((c) => [c.voiceId, c.text]), [['pocket:paul', 'First.'], ['pocket:paul', 'Second.']]);
  await sync(other); assert.equal(other.of('voice.said').length, 0);
  const typed = (await line.ask('say', { text: 'typed' })).result.turn;
  R.say('turn.user', { turnId: 'u-typed', text: 'typed', where: 'home', asked: typed });
  R.say('response.started', { responseId: 'r-typed', turnId: 'u-typed', where: 'home' });
  sentence(R, 'r-typed', 0); R.say('response.completed', { responseId: 'r-typed', text: 'x' });
  await sync(line);
  assert.equal(said(line, 'r-typed').length, 0); assert.equal(R.made.length, 2);
});

test('a voice the phone cannot have, or one that cannot be made: he is told why and hears nothing else', async () => {
  const R = await rig(), line = await phone(R);
  let id = await speak(R, line);
  sentence(R, id, 0, 'Words.', 'com.apple.voice.premium.en-US.Ava');
  let got = await over(line, id);
  assert.deepEqual(got.map((b) => [b.why, b.pcm]), [[APPLE_VOICE, undefined]]); assert.equal(R.made.length, 0);
  id = await speak(R, line);
  R.synth = async () => { throw new Error('the model fell over'); };
  sentence(R, id, 0);
  got = await over(line, id);
  assert.deepEqual(got.map((b) => [b.why, b.pcm]), [[NO_VOICE, undefined]]);
});

test('a new spoken message, Stop, Done and a lost line each stop her voice being made, and nothing more is sent', async () => {
  const R = await rig(), line = await phone(R);
  const late = [];
  R.synth = (call, onChunk, signal) => new Promise((done) => signal.addEventListener('abort', () => { onChunk({ sampleRate: 24000, pcm16: PCM }); late.push(call); done(); }));
  const talking = async () => { const id = await speak(R, line), n = R.made.length; sentence(R, id, 0); await until(() => R.made.length > n, 'she began'); return { id, signal: R.made[n].signal }; };
  const quiet = async (t) => { const got = await over(line, t.id); assert.equal(t.signal.aborted, true); await sync(line); assert.deepEqual(said(line, t.id).map((b) => [b.over, b.pcm]), [[true, undefined]]); assert.equal(got.length, 1); };

  const first = await talking();
  R.hear('final', { turnId: 'next', text: 'never mind that' });
  await quiet(first);
  const second = await talking();
  assert.equal((await line.ask('stop', { responseId: second.id })).ok, true);
  await quiet(second);
  const third = await talking();
  assert.equal((await line.ask('voice.end')).ok, true);
  await quiet(third);
  const fourth = await talking();
  await line.cut();
  await until(() => fourth.signal.aborted, 'the lost line stopped it');
  assert.equal(said(line, fourth.id).length, 0);
  assert.equal(late.length, 4);
});

test('pieces() cuts a long sentence between words, at most 400 to a piece', () => {
  const words = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' '), out = pieces(words);
  assert.equal(SENTENCE_MAX, 400); assert.ok(out.length > 1); assert.ok(out.every((p) => p.length <= 400)); assert.equal(out.join(' '), words);
  assert.deepEqual(pieces('x'.repeat(900)).map((p) => p.length), [400, 400, 100]);
  assert.deepEqual(pieces('  '), []);
});

test('turn.failed reaches only the phone that asked, when her mind refuses it or says so later', async () => {
  const R = await rig(), line = await phone(R), other = await phone(R, 'iPad');
  R.mind.turn = () => ({ ok: false, code: 'refused', reason: 'Not that one.' });
  const first = (await line.ask('say', { text: 'refused at once' })).result.turn;
  assert.deepEqual((await line.until((m) => m.type === 'turn.failed', 'turn.failed')).body, { asked: first, reason: 'Not that one.' });
  R.mind.turn = () => ({ ok: true });
  const later = (await line.ask('say', { text: 'refused later' })).result.turn;
  await until(() => R.turns().length === 2, 'she was asked');
  assert.equal((await R.mac('outbox', { id: later, status: 'refused', reason: 'Changed her mind.' })).code, 200);
  await line.until(() => line.of('turn.failed').length === 2, 'the second');
  assert.deepEqual(line.of('turn.failed')[1].body, { asked: later, reason: 'Changed her mind.' });
  await sync(other); assert.equal(other.of('turn.failed').length, 0);
});

test('spend gives the day’s limit and what of it is used and held', async () => {
  const R = await rig(), line = await phone(R);
  const a = await line.ask('spend');
  assert.equal(a.ok, true);
  assert.deepEqual(a.result, { capUsd: 5, spentUsd: 0, heldUsd: 0, day: a.result.day });
  assert.match(a.result.day, /^\d{4}-\d\d-\d\d$/);
});

test('the sealed preview check is a ticket for its own page, under the run frame’s headers, and writes no Activity row', async () => {
  const R = await rig(), line = await phone(R);
  const a = await line.ask('file.open', { check: 'sealed-preview' });
  assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.result.kind, 'run'); assert.match(a.result.url, /^\/link\/v1\/run\//);
  const page = await http(R.port, a.result.url, { headers: phoneHeaders({ Origin: null }) });
  assert.equal(page.status, 200); assert.equal(page.text, CHECK_PAGE);
  for (const [k, v] of Object.entries(RUN_HEADERS)) assert.equal(page.headers[k.toLowerCase()], v, k);
  assert.equal(R.activity.length, 0);
});

test('a phone’s own brain is told to it with the Mac’s beside it', async () => {
  const R = await rig(), line = await phone(R);
  R.say('brains', { chosen: { id: 'local', name: 'Local', paid: false }, list: [{ id: 'local', name: 'Local' }, { id: 'paid:made-up', name: 'Made-up', paid: true }] });
  R.mind['brain.pick'] = () => ({ ok: true, result: { phone: { id: 'paid:made-up', name: 'Made-up', choice: { model: 'm', level: 'low', maxOutput: 100 } } } });
  const a = await line.ask('brain.pick', { brain: 'paid:made-up' });
  assert.equal(a.ok, true); assert.equal(a.result.yours, true);
  const m = await line.until((x) => x.type === 'brains' && x.body.chosen.yours, 'its own brains'), read = readEvent(m);
  assert.equal(read.ok, true);
  assert.deepEqual(read.message.body.mac, { id: 'local', name: 'Local', paid: false });
  assert.equal(read.message.body.chosen.id, 'paid:made-up');
});
test('ears by themselves: the times, a late settled sentence is not said twice, and the end of a hold leaves nothing behind', () => {
  assert.ok(SETTLE_MS < LAST_WORDS_MS);
  const said = [], told = [], timers = []; const c = { send: (t, b) => told.push([t, b]) };
  const ears = createPhoneEars({ submit: (who, text) => { assert.equal(who, c); said.push(text); return { ok: true, turn: `rt-${said.length}` }; }, setTimer: (f) => timers.push(f) - 1, clearTimer: (i) => { if (i != null) timers[i] = null; } });
  const final = (text, provisional = false) => ears.event({ type: 'final', turnId: 'u1', text, provisional });
  assert.equal(final('before any phone'), false);
  ears.begin(c, { aloud: true }); final('turn the lamp', true); assert.deepEqual(said, []); timers.at(-1)(); assert.deepEqual(said, ['turn the lamp']);
  final('turn the lamp on'); assert.deepEqual(said, ['turn the lamp', 'on'], 'only what is new');
  final('turn a lamp on'); assert.equal(said.length, 2, 'the same words heard better are not said twice');
  ears.event({ type: 'partial', turnId: 'u2', text: 'half a' }); ears.end(c); assert.equal(final('late'), false); assert.equal(said.length, 2);
});

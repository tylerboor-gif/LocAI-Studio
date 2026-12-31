// He goes on speaking into his iPhone (v6.9 session 6, B2 and B3): node --test scripts/remote/phone-goes-on.test.mjs
// The real link and the real Remote access, a phone with a real P-256 key on a real socket, as in phone-voice.test.mjs. LocAI
// Voice's stand-in is the ears' own rules; her mind is scripted and says what happened through link.fromHome. The clock is the
// test's own and moves only when a check moves it. Made-up words. No network beyond 127.0.0.1, no model. $0.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTiaLink, GOES_ON_LATE_MS, GOES_ON_MS } from './tia-link.mjs';
import { createRemoteTai } from './remote-tai.mjs';
import { createRemoteEars, REMOTE_PROBLEMS } from '../tai-native/remote-ears.mjs';
import { readEvent } from './tia-link-protocol.mjs';
import { askHttp, OWNER, makeDevice, pairDevice, phoneHeaders, phoneLine } from '../../tests/support/linkClient.mjs';

const START = Date.UTC(2031, 0, 5, 12), PCM = Buffer.alloc(640).toString('base64');
const open = [];
afterEach(async () => { while (open.length) await open.pop().close(); });

const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const until = async (f, what) => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 2)); } throw new Error(`never: ${what}`); };

function voiceStandIn() {
  const ears = createRemoteEars();
  const invoke = async (op, args) => {
    const bad = (code) => { if (code) throw Object.assign(new Error(REMOTE_PROBLEMS[code]), { code }); };
    if (op === 'holdForRemote') ears.hold(args.reason, 'conversation', START);
    else if (op === 'releaseFromRemote') { const macWas = ears.macWas; return { next: ears.release(true), macWas }; }
    else if (op === 'remoteAudioStart') bad(ears.startAudio(args.sampleRate, args.channels, START));
    else if (op === 'remoteAudioChunk') bad(ears.chunk(args.seq, Buffer.from(args.pcmBase64, 'base64').length, START));
    else if (op === 'remoteAudioEnd') bad(ears.endAudio(START));
    return {};
  };
  return { ears, invoke };
}

/** `settle`: how long a sentence closed on a pause waits for LocAI Voice to settle it. Long, so that only a settled result sends it. */
async function rig({ settle = 60_000 } = {}) {
  const R = { dir: mkdtempSync(join(tmpdir(), 'tia-goes-on-')), lines: [], asked: [], mind: {}, mindUp: true, clock: START };
  const now = () => R.clock;
  R.voice = voiceStandIn();
  const home = { available: () => R.mindUp, ask: async (kind, body) => { R.asked.push({ kind, body }); return R.mind[kind] ? R.mind[kind](body) : { ok: true }; } };
  const synthesize = async (args, onChunk) => { onChunk({ sampleRate: 24000, pcm16: PCM }); };
  R.link = createTiaLink({ dir: R.dir, version: '1.0.0', now, egress: () => null, home, synthesize, invokeVoice: R.voice.invoke,
    times: { pingEvery: 60_000, settle, lastWords: 60 }, activity: async () => {} });
  const attach = R.link.attachRemote;   // what the link itself is given of Remote access, kept for the one case only the Mac can make
  R.link.attachRemote = (api) => { R.api = api; return attach.call(R.link, api); };
  R.port = await freePort();
  R.remote = createRemoteTai({ dir: R.dir, port: R.port, link: R.link, egress: () => null, now });
  R.mac = async (path, body) => { let out; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code, b) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.close = async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); rmSync(R.dir, { recursive: true, force: true }); };
  open.push(R);
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  R.turns = () => R.asked.filter((a) => a.kind === 'turn').map((a) => a.body);
  R.say = (type, body) => R.link.fromHome(type, body);
  R.hear = (type, more = {}) => R.link.voiceEvent({ type, ...more });
  return R;
}
async function phone(R, name = 'iPhone') {
  const d = makeDevice(name), post = (path, body) => askHttp(R.port, path, { method: 'POST', headers: phoneHeaders(), body }).then((r) => ({ ...r.json, status: r.status }));
  const r = await pairDevice(post, d, (await R.mac('pair/start', {})).body.code);
  assert.ok(r.id, JSON.stringify(r));
  assert.equal((await R.mac('pair/confirm', { id: d.id, match: true })).code, 200);
  const line = await phoneLine(R.port, d); assert.equal(line.status, 101);
  line.device = d; R.lines.push(line); return line;
}
async function sync(line) { const n = line.of('pong').length; line.send('ping'); await line.until(() => line.of('pong').length > n, 'pong'); }
async function hold(line, more = {}) { const n = line.of('voice.go').length, a = await line.ask('voice.start', { sampleRate: 16000, channels: 1, ...more }); assert.equal(a.ok, true, JSON.stringify(a)); await line.until(() => line.of('voice.go').length > n, 'voice.go'); }
const heards = (line) => line.of('voice.heard').map((m) => m.body);
const sentences = (line) => heards(line).filter((b) => b.final);
const sent = async (R, line, n) => { await sync(line); await until(() => R.turns().length >= n, `${n} messages`); await sync(line); assert.equal(R.turns().length, n, JSON.stringify(R.turns().map((t) => t.text))); return R.turns()[n - 1]; };
const pause = (R, turnId, text) => R.hear('final', { turnId, text, provisional: true });
const reopen = (R, turnId) => R.hear('turnReopened', { turnId });
const final = (R, turnId, text) => R.hear('final', { turnId, text });
/** Her mind begins to answer the message and its first sentence sounds on the phone. */
async function sounds(R, line, asked, k = 1) {
  R.say('turn.user', { turnId: `u${k}`, text: 'made up', where: 'home', asked });
  R.say('response.started', { responseId: `r${k}`, turnId: `u${k}`, where: 'home' });
  R.say('response.sentence', { responseId: `r${k}`, index: 0, text: 'A made-up sentence.', voice: 'pocket:paul' });
  await line.until(() => line.of('voice.said').some((m) => m.body.responseId === `r${k}` && m.body.pcm), 'her voice sounded');
}

/** Her mind has answered it, and longer ago than a late word of his still belongs to it. */
async function answered(R, id) { await R.mac('outbox', { id, status: 'answered', reply: 'made-up reply' }); R.clock += GOES_ON_LATE_MS + 1; }

const HALF = 'Leaving January 12th and coming back', WHOLE = 'Leaving January 12th and coming back January 14th.';

test('a sentence closed on a pause is not sent until LocAI Voice settles it; going on before that leaves one message', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line);
  pause(R, 'v1', 'turn on the lamp');
  await sent(R, line, 0);
  final(R, 'v1', 'turn on the lamp');
  const lamp = await sent(R, line, 1);
  assert.equal(lamp.text, 'turn on the lamp');
  await answered(R, lamp.id);   // answered a while ago: what he says next is its own

  pause(R, 'v2', HALF);
  reopen(R, 'v2');
  R.hear('partial', { turnId: 'v2', text: WHOLE });
  await sent(R, line, 1);
  final(R, 'v2', WHOLE);
  const t = await sent(R, line, 2);
  assert.equal(t.text, WHOLE);
  assert.ok(!R.turns().some((x) => x.text === HALF || x.text === 'January 14th.'));
});

test('he goes on while she is still answering: the whole sentence again, in the first one’s place', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line, { aloud: true });
  final(R, 'v1', HALF);
  const first = await sent(R, line, 1);
  reopen(R, 'v1');
  final(R, 'v1', WHOLE);
  const second = await sent(R, line, 2);
  assert.equal(second.text, WHOLE); assert.equal(second.goesOn, first.id); assert.equal(second.spoken, true);
  assert.equal(second.deviceId, line.device.id);
  const said = sentences(line).at(-1);
  assert.deepEqual([said.text, said.turn, said.instead], [WHOLE, second.id, first.id]);
  assert.ok(!R.turns().some((x) => x.text === 'January 14th.'));
  for (const m of line.of('voice.heard')) assert.ok(readEvent(m).ok, JSON.stringify(m));
});

test('his next words as a new sentence: they belong to the message before until her answer has been heard a while', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line, { aloud: true });
  final(R, 'v1', HALF);
  const first = await sent(R, line, 1);
  await sounds(R, line, first.id, 1);
  R.clock += GOES_ON_MS - 1;
  final(R, 'v2', 'January 14th.');
  const second = await sent(R, line, 2);
  assert.equal(second.text, `${HALF} January 14th.`); assert.equal(second.goesOn, first.id);
  assert.equal(sentences(line).at(-1).instead, first.id);

  await sounds(R, line, second.id, 2);
  R.clock += GOES_ON_MS;   // it has sounded that long: what he says now is the next thing
  final(R, 'v3', 'What is the time?');
  const third = await sent(R, line, 3);
  assert.equal(third.text, 'What is the time?'); assert.equal(third.goesOn, undefined);
  assert.equal(sentences(line).at(-1).instead, undefined);

  await R.mac('outbox', { id: third.id, status: 'answered', reply: 'made-up reply' });
  R.clock += GOES_ON_LATE_MS + 1;
  final(R, 'v4', 'And the date?');
  const fourth = await sent(R, line, 4);
  assert.equal(fourth.text, 'And the date?'); assert.equal(fourth.goesOn, undefined);
});

test('an answer that is whole and unheard only takes the very sentence LocAI Voice opened again, and only for a moment', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line);
  final(R, 'v1', HALF);
  const first = await sent(R, line, 1);
  await R.mac('outbox', { id: first.id, status: 'answered', reply: 'made-up reply' });
  R.clock += GOES_ON_LATE_MS + 1;
  reopen(R, 'v1');
  final(R, 'v1', WHOLE);
  const late = await sent(R, line, 2);
  assert.equal(late.goesOn, undefined, 'too long after her answer: it is a message of its own');
});

test('three pauses in one sentence end as one message; words heard better are carried into the whole', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line);
  pause(R, 'v1', 'Book parking'); reopen(R, 'v1');
  pause(R, 'v1', 'Book parking on the practice site'); reopen(R, 'v1');
  pause(R, 'v1', 'Book parking on the practice site for a trip'); reopen(R, 'v1');
  await sent(R, line, 0);
  final(R, 'v1', 'Book parking on the practice site for a trip in January.');
  assert.equal((await sent(R, line, 1)).text, 'Book parking on the practice site for a trip in January.');

  await answered(R, R.turns()[0].id);
  final(R, 'v2', 'Call Ann');
  const a = await sent(R, line, 2);
  reopen(R, 'v2'); final(R, 'v2', 'Call Anna tomorrow');
  const b = await sent(R, line, 3);
  assert.equal(b.goesOn, a.id); assert.equal(b.text, 'Call Anna tomorrow');

  const before = line.of('voice.heard').length;
  reopen(R, 'v2'); final(R, 'v2', 'Call Anna tomorrow');
  await sent(R, line, 3);
  assert.deepEqual(heards(line).slice(before).filter((h) => h.final), [], 'nothing new: nothing sent');
});

test('a first message still waiting is replaced, not doubled, and its held money comes back', async () => {
  const R = await rig(), line = await phone(R);
  const id = line.device.id;
  R.mind['brain.pick'] = () => ({ ok: true, result: { phone: { id: 'paid:made-up', name: 'Made-up', choice: { model: 'm', level: 'low', maxOutput: 100 } } } });
  assert.equal((await line.ask('brain.pick', { brain: 'paid:made-up' })).ok, true);
  R.mindUp = false;   // nobody to hand it to yet: it waits in the queue
  const d = R.api.device(id);
  const one = R.api.say(d, HALF, { paid: true, spoken: true });
  assert.equal(one.ok, true, JSON.stringify(one));
  const held = R.api.spend.view().heldUsd;
  assert.ok(held > 0, 'a paid message is held against the day’s limit');
  const two = R.api.say(d, WHOLE, { paid: true, spoken: true, goesOn: one.turn });
  assert.equal(two.ok, true, JSON.stringify(two));
  assert.equal(R.api.spend.view().heldUsd, held, 'one hold, not two');
  const items = [];
  for (let i = 0; i < 3; i++) { const { body } = await R.mac('inbox'); if (body.item) items.push(body.item); }
  assert.deepEqual(items.map((x) => [x.id, x.text, x.goesOn ?? null]), [[two.turn, WHOLE, null]]);
});

test('the message he went on from does not count among the three at a time, and ending it as joined is no failure', async () => {
  const R = await rig(), line = await phone(R);
  const d = () => R.api.device(line.device.id);
  const ids = ['one', 'two', 'three'].map((text) => { const r = R.api.say(d(), text, { paid: false, spoken: true }); assert.equal(r.ok, true); return r.turn; });
  const fourth = R.api.say(d(), 'four', { paid: false, spoken: true });
  assert.equal(fourth.ok, false); assert.equal(fourth.code, 'busy');
  const longer = R.api.say(d(), 'three and a half', { paid: false, spoken: true, goesOn: ids[2] });
  assert.equal(longer.ok, true, JSON.stringify(longer));
  const out = await R.mac('outbox', { id: ids[2], status: 'joined' });
  assert.equal(out.code, 200, JSON.stringify(out.body));
  await sync(line);
  assert.equal(line.of('turn.failed').length, 0);
});

test('a result with no letter and no digit is never a message, and leaves the words of one that has them', async () => {
  const R = await rig(), line = await phone(R);
  await hold(line);
  let k = 0;
  for (const mark of ['.', '?', '…', '—', '...', ' . ']) {
    R.hear('partial', { turnId: `n${++k}`, text: mark }); final(R, `n${k}`, mark);
    pause(R, `n${++k}`, mark); final(R, `n${k}`, mark);
  }
  await sent(R, line, 0);
  assert.deepEqual(sentences(line), []);

  pause(R, 'w1', 'turn on the lamp');
  final(R, 'w1', '.');
  assert.equal((await sent(R, line, 1)).text, 'turn on the lamp');
  assert.deepEqual(sentences(line).map((h) => h.text), ['turn on the lamp']);
});

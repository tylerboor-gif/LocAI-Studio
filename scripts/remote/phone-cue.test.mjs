// Her word for his iPhone while she works (v6.9 session 7, B2): node --test scripts/remote/phone-cue.test.mjs
// link-speech.mjs itself, with a stand-in for the Mac's voice model and a phone that keeps what it is sent. The wait before
// the word is the module's own option, made short. Made-up words. No network, no model. $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLinkSpeech, cueId, CUE_AFTER_MS } from './link-speech.mjs';

const AFTER = 5, PCM = 'AAAA';
const wait = (ms = AFTER * 8) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 2)); } throw new Error(`never: ${what}`); };
const LABEL = { label: 'Opening practice site…', asked: 't1', voice: 'pocket:paul', cue: 'On it, boss.' };

/** `hold`: a synthesis waits until the test lets it go, and may go on making sound after it is called off. */
function rig({ hold = false, cueAfterMs = AFTER } = {}) {
  const made = [], sent = [];
  const synthesize = async (args, onChunk, signal) => {
    const one = { args, onChunk, signal }; made.push(one);
    if (hold) await new Promise((r) => { one.release = r; signal.addEventListener('abort', () => r()); });
    else onChunk({ sampleRate: 24000, pcm16: PCM });
  };
  const speech = createLinkSpeech({ synthesize, cueAfterMs });
  const phone = { send: (type, body) => { sent.push({ type, body }); return true; } };
  const said = () => sent.filter((m) => m.type === 'voice.said').map((m) => m.body);
  const cueSound = () => said().filter((b) => b.cue && b.pcm);
  /** Her turn for his message begins, and her reply to it. */
  const answers = () => { speech.event('turn.user', { turnId: 'h1', asked: 't1' }); speech.event('response.started', { responseId: 'r1', turnId: 'h1' }); };
  return { speech, phone, made, said, cueSound, answers, works: (more = {}) => speech.event('mind.working', { ...LABEL, ...more }) };
}

test('the word is said once, after the wait, under the message’s name, and marked as no part of her answer', async () => {
  const r = rig(); assert.equal(CUE_AFTER_MS, 2200);
  r.speech.expect('t1', r.phone);
  assert.deepEqual([r.speech.soundedMs('t1'), r.speech.awaited('t1')], [null, true]);
  r.works();
  assert.equal(r.made.length, 0, 'not before the wait');
  await until(() => r.said().some((b) => b.over), 'her word');
  r.works(); r.works({ label: 'Working on practice site…' }); await wait();
  assert.deepEqual(r.made.map((m) => m.args), [{ voiceId: 'pocket:paul', text: 'On it, boss.' }]);
  assert.deepEqual(r.said(), [{ responseId: cueId('t1'), index: 0, part: 1, sampleRate: 24000, pcm: PCM, cue: true }, { responseId: 'cue:t1', index: 0, over: true, cue: true }]);
  assert.deepEqual([r.speech.soundedMs('t1'), r.speech.awaited('t1')], [null, true], 'it counts for nothing of her answer');
});

test('what she is doing coming after the wait is still said then', async () => {
  const r = rig(); r.speech.expect('t1', r.phone);
  await wait(); assert.equal(r.made.length, 0);
  r.works();
  await until(() => r.cueSound().length === 1, 'her word');
});

for (const [what, act] of [
  ['her reply’s first sentence came first', (r) => { r.answers(); r.speech.event('response.sentence', { responseId: 'r1', index: 0, text: 'Here it is.', voice: 'pocket:paul' }); }],
  ['her reply’s first words came first', (r) => { r.answers(); r.speech.event('response.delta', { responseId: 'r1', text: 'Here' }); }],
  ['the work ended', (r) => r.speech.event('mind.working', { label: null, asked: 't1' })],
  ['the work ended, said without his message', (r) => r.speech.event('mind.working', { label: null })],
  ['he said to stop', (r) => r.speech.hush(r.phone)],
  ['his line ended', (r) => r.speech.gone(r.phone)],
]) test(`no word when ${what}`, async () => {
  const r = rig(); r.speech.expect('t1', r.phone); r.works(); act(r); r.works(); await wait();
  assert.deepEqual([r.cueSound(), r.made.filter((m) => m.args.text === LABEL.cue)], [[], []]);
});

test('no word for a message he typed, nor in one of Apple’s voices', async () => {
  const typed = rig(); typed.works(); await wait(); assert.deepEqual([typed.made.length, typed.said().length], [0, 0]);
  const apple = rig(); apple.speech.expect('t1', apple.phone); apple.works({ voice: 'com.apple.voice.premium.en-US.Zoe' }); await wait(); assert.deepEqual([apple.made.length, apple.said().length], [0, 0]);
});

test('her answer beginning while the word is made calls it off, and nothing more of it is sent', async () => {
  const r = rig({ hold: true }); r.speech.expect('t1', r.phone); r.works();
  await until(() => r.made.length === 1, 'the word to be made');
  const word = r.made[0];
  r.answers(); r.speech.event('response.delta', { responseId: 'r1', text: 'Here' });
  assert.equal(word.signal.aborted, true);
  word.onChunk({ sampleRate: 24000, pcm16: PCM }); await wait();
  assert.deepEqual(r.said(), [{ responseId: 'cue:t1', index: 0, over: true, cue: true }]);
  assert.equal(r.speech.soundedMs('t1'), null);
});

test('he hushes the word itself by its name', async () => {
  const r = rig({ hold: true }); r.speech.expect('t1', r.phone); r.works();
  await until(() => r.made.length === 1, 'the word to be made');
  assert.equal(r.speech.hush(r.phone, cueId('t1')), true);
  assert.equal(r.made[0].signal.aborted, true);
});

// v6.8.7.4 onit-a Step 8 (D1.10) — Apple against Qwen on a picture, report only. The probe's five synthetic pictures, the
// fixture twin of `appleModel.respondImage`, and every code the step can report. No answer text ever reaches a result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { PICTURES, PICTURE_SIZE, answerHits, base64Of, pictureImage, pngOf } from './probes/onit-a-apple-picture-pictures.mjs';
import { applePictureMeasureStep, median } from './probes/onit-a-apple-picture-lib.mjs';
import { run } from './probes/onit-a-apple-picture.mjs';
import { fixtureRespondImage, imageSize } from '../tai-native/fixture-apple-picture.mjs';

const OPS = ['availability', 'open', 'prewarm', 'respond', 'decide', 'close', 'toolResult', 'countTokens'];
const ANSWER_WORDS = /circle|square|LOCAI|triangle|left|picture/i;

/** A fake launcher: /tai/native/status lists `ops`; /tai/native/invoke answers respondImage with `answer(args)`. */
function launcher(ops, answer, calls = []) {
  return async (url, init) => {
    const u = String(url);
    if (u.endsWith('/tai/native/status')) return { ok: true, status: 200, json: async () => ({ apps: { senses: { manifest: [{ id: 'appleModel', operations: ops }] } } }) };
    if (u.endsWith('/tai/native/invoke')) {
      const body = JSON.parse(init.body); calls.push(body);
      const frame = answer(body.args);
      return { ok: true, status: 200, text: async () => JSON.stringify(frame) + '\n' };
    }
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  };
}
const viaFixture = (opts) => (args) => { const o = fixtureRespondImage(args, opts); return o.result ? { t: 'result', result: o.result } : { t: 'error', code: o.code }; };

test('the five pictures are real PNGs drawn in the probe, small enough for the local bridge', () => {
  assert.equal(PICTURES.length, 5);
  for (const p of PICTURES) {
    const png = Buffer.from(pngOf(p.id));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.deepEqual(imageSize(png, 'image/png'), { width: PICTURE_SIZE, height: PICTURE_SIZE });
    const idat = png.indexOf('IDAT'), len = png.readUInt32BE(idat - 4);
    const raw = inflateSync(png.subarray(idat + 4, idat + 4 + len));
    assert.equal(raw.length, PICTURE_SIZE * (PICTURE_SIZE + 1), 'one filter byte per row, one palette index per pixel');
    assert.ok(raw.some((b, i) => i % (PICTURE_SIZE + 1) !== 0 && b !== 0), 'something is drawn');
    assert.equal(base64Of(pngOf(p.id)), png.toString('base64'));
    assert.ok(pictureImage(p.id).base64.length < 200 * 1024, 'under the launcher request limit');
  }
  assert.equal(new Set(PICTURES.map((p) => pictureImage(p.id).base64)).size, 5, 'five different pictures');
});

test('answers are compared inside the probe against every expected word', () => {
  const [circle, , word, triangles, arrow] = PICTURES;
  assert.equal(answerHits(circle, 'A red circle.'), true);
  assert.equal(answerHits(circle, 'A circle.'), false, 'the colour is needed too');
  assert.equal(answerHits(word, 'It says LocAI'), true);
  assert.equal(answerHits(triangles, 'There are 3.'), true);
  assert.equal(answerHits(arrow, 'Right.'), false);
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5); assert.equal(median([]), null);
});

test('the fixture twin keeps Swift\'s bounds and codes', () => {
  const ok = { prompt: 'What is this?', image: pictureImage('red-circle') };
  assert.equal(fixtureRespondImage(ok).result.text, 'A red circle.');
  assert.equal(fixtureRespondImage(ok).result.tools, 0); assert.equal(fixtureRespondImage(ok).result.historyIncluded, false);
  assert.equal(fixtureRespondImage({ ...ok, prompt: '' }).code, 'invalid');
  assert.equal(fixtureRespondImage({ ...ok, image: { ...ok.image, mime: 'image/gif' } }).code, 'invalid');
  assert.equal(fixtureRespondImage(ok, { sdkHasImages: false }).code, 'unavailable');
  assert.equal(fixtureRespondImage(ok, { modelState: 'apple-intelligence-off' }).code, 'unavailable');
  assert.equal(fixtureRespondImage({ ...ok, image: { base64: 'A'.repeat(6_000_000), mime: 'image/png' } }).code, 'too-large');
  assert.equal(fixtureRespondImage({ ...ok, image: { base64: '!!!', mime: 'image/png' } }).code, 'decode-failed');
  assert.equal(fixtureRespondImage({ ...ok, image: { ...ok.image, mime: 'image/jpeg' } }).code, 'decode-failed', 'a PNG labelled JPEG');
  const wide = Buffer.from(pngOf('red-circle')); wide.writeUInt32BE(4096, 16);
  assert.equal(fixtureRespondImage({ ...ok, image: { base64: wide.toString('base64'), mime: 'image/png' } }).code, 'too-large', 'longest side over 2,048');
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 30, 0, 40, 1, 1, 0x11, 0, 0, 0xff, 0xd9]);
  assert.deepEqual(imageSize(jpeg, 'image/jpeg'), { width: 40, height: 30 });
  assert.equal(fixtureRespondImage({ prompt: 'x', image: { base64: jpeg.toString('base64'), mime: 'image/jpeg' } }).result.text, 'A picture of 40 by 30 pixels.');
  assert.equal(fixtureRespondImage({ ...ok, prompt: 'GUARDRAIL' }).code, 'guardrail-refusal');
});

test('an older LocAI Senses without the operation: NOT RUN APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE, nothing asked', async () => {
  const calls = [];
  const r = await run({ fetchImpl: launcher(OPS, viaFixture(), calls) });
  assert.deepEqual([r.status, r.code, r.metrics.bridgeRead, r.metrics.appleTakesPicture], ['not-run', 'APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE', true, false]);
  assert.equal(calls.length, 0);
  const down = async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); };
  assert.deepEqual([(await run({ fetchImpl: down })).status, (await run({ fetchImpl: down })).code], ['not-run', 'LOCAI_NOT_RUNNING']);
});

test('the operation answers unavailable: NOT RUN APPLE_PICTURE_UNAVAILABLE_ON_THIS_MAC after one try', async () => {
  const calls = [];
  const r = await run({ fetchImpl: launcher([...OPS, 'respondImage'], viaFixture({ sdkHasImages: false }), calls) });
  assert.deepEqual([r.status, r.code, r.metrics.appleAvailable], ['not-run', 'APPLE_PICTURE_UNAVAILABLE_ON_THIS_MAC', false]);
  assert.equal(calls.length, 1);
});

test('Apple measured alone (Qwen has no route for a probe picture): MEASURED_APPLE_ONLY with counts and times, no text', async () => {
  const calls = [];
  const r = await run({ fetchImpl: launcher([...OPS, 'respondImage'], viaFixture(), calls) });
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED_APPLE_ONLY']);
  assert.equal(calls.length, 5, 'each picture asked once');
  assert.deepEqual(calls.map((c) => [c.module, c.op, c.args.prompt]), PICTURES.map((p) => ['appleModel', 'respondImage', p.question]));
  const m = r.metrics;
  assert.deepEqual([m.pictures, m.appleAsked, m.appleAnswered, m.appleKeywordHits, m.appleGuardrail, m.appleErrors, m.appleSkippedForTime, m.appleMedianMs, m.appleTtftKnown, m.qwenTakesProbePicture],
    [5, 5, 5, 5, 0, 0, 0, 40, 0, false]);
  assert.equal(m.appleTtftMedianMs, undefined, 'no time to first token is invented');
  assert.equal(m.appleHitRedCircle, true);
  for (const v of Object.values(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  assert.doesNotMatch(JSON.stringify([r.status, r.code, Object.values(m)]), ANSWER_WORDS, 'no answer text, only numbers and true/false');
});

test('wrong answers, a refusal and an error are counted, not hidden; all refused is a FAIL', async () => {
  const answers = [{ t: 'result', result: { text: 'A blue circle.', ms: 900, ttftMs: 300 } }, { t: 'error', code: 'guardrail-refusal' }, { t: 'result', result: { text: 'It says LOCAI.', ms: 1100, ttftMs: 500 } }, { t: 'error', code: 'apple-image-error' }, { t: 'result', result: { text: 'Left.', ms: 1300 } }];
  let i = 0;
  const r = await run({ fetchImpl: launcher([...OPS, 'respondImage'], () => answers[i++]) });
  const m = r.metrics;
  assert.deepEqual([r.code, m.appleAnswered, m.appleKeywordHits, m.appleGuardrail, m.appleErrors, m.appleMedianMs, m.appleTtftMedianMs, m.appleTtftKnown, m.appleHitRedCircle],
    ['MEASURED_APPLE_ONLY', 3, 2, 1, 1, 1100, 400, 2, false]);
  const refused = await run({ fetchImpl: launcher([...OPS, 'respondImage'], () => ({ t: 'error', code: 'guardrail-refusal' })) });
  assert.deepEqual([refused.status, refused.code, refused.metrics.appleGuardrail], ['fail', 'APPLE_ANSWERED_NO_PICTURE', 5]);
});

test('with a Qwen route (stand-in): MEASURED, both models on the same five pictures', async () => {
  const asked = [];
  const qwenAsk = async (_ctx, p) => { asked.push(p.id); return { ok: true, text: p.id === 'arrow-left' ? 'Right.' : 'A red circle, blue square, LOCAI, three.', ms: 4000, ttftMs: 1200 }; };
  const r = await applePictureMeasureStep({ qwenAsk, fetchImpl: launcher([...OPS, 'respondImage'], viaFixture()) });
  assert.deepEqual([r.status, r.code, r.metrics.qwenTakesProbePicture, r.metrics.qwenAnswered, r.metrics.qwenMedianMs, r.metrics.qwenTtftMedianMs, r.metrics.appleAnswered], ['pass', 'MEASURED', true, 5, 4000, 1200, 5]);
  assert.equal(r.metrics.qwenHitArrowLeft, false);
  assert.deepEqual(asked, PICTURES.map((p) => p.id));
});

test('a slow Mac: pictures not asked within the budget are counted as skipped', async () => {
  const slow = launcher([...OPS, 'respondImage'], viaFixture());
  const fetchImpl = async (url, init) => { if (String(url).endsWith('/invoke')) await new Promise((res) => setTimeout(res, 400)); return slow(url, init); };
  const r = await run({ fetchImpl, budgetMs: 2600 });
  assert.equal(r.metrics.appleErrors, 0, 'a shrinking deadline is still a whole number of milliseconds');
  assert.equal(r.code, 'MEASURED_APPLE_ONLY');
  assert.ok(r.metrics.appleSkippedForTime >= 1);
  assert.equal(r.metrics.appleAsked + r.metrics.appleSkippedForTime, 5);
});

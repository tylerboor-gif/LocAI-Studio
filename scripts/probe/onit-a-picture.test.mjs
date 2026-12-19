// v6.8.7.4 onit-a Step 8 (D1.10) — the five synthetic pictures and the fixture twin of `appleModel.respondImage`, which the
// Workbench's "Try Apple on a picture" panel, pcc-1 and the desk parts still use. No answer text ever reaches a result.
// v6.8.8.9 s10 (Z8, rule 19): the probe step onit-a-apple-picture was retired (it asked Apple a fixed picture question, not a
// turn); its tests (every code the step could report, the budget, the Qwen stand-in) left with it, and the pictures' and the
// twin's tests stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { PICTURES, PICTURE_SIZE, answerHits, base64Of, pictureImage, pngOf } from './probes/onit-a-apple-picture-pictures.mjs';
import { fixtureRespondImage, imageSize } from '../tai-native/fixture-apple-picture.mjs';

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

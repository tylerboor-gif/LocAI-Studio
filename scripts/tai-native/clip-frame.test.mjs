// v6.8.8.9 session 10 (Z7, Lane H's finding): a 30 s clip (960,044 bytes of WAV, 1,280,060 base64 characters) was over the native
// frame's 1 MiB cap, so LocAI Voice's answer was refused and no clip reached the model. The launcher now asks for at most
// CLIP_ASK_MAX_MS; Voice's clip (that plus its 0.5 s, 16 kHz mono 16-bit) in its frame fits under the cap. Pure arithmetic and
// the real frame writer's own check; no Mac, no model. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIP_ASK_MAX_MS, clipAskMs } from '../locai-tai-services.mjs';
import { MAX_FRAME } from './supervisor.mjs';

const wavBytes = (ms) => 44 + Math.ceil((ms / 1000) * 16000) * 2;
const frame = (ms) => JSON.stringify({ id: 'x'.repeat(36), ok: true, result: { turnId: 't'.repeat(80), format: 'wav', ms, data: Buffer.alloc(wavBytes(ms)).toString('base64') } });

test('the longest clip the launcher asks for, with Voice\'s half second, fits the native frame', () => {
  assert.ok(Buffer.byteLength(frame(CLIP_ASK_MAX_MS + 500)) < MAX_FRAME, `${Buffer.byteLength(frame(CLIP_ASK_MAX_MS + 500))} < ${MAX_FRAME}`);
  assert.ok(Buffer.byteLength(frame(30_000 + 500)) >= MAX_FRAME, 'the old 30 s ask did not fit: the cause');
});
test('the asked length is the page\'s, bounded; none asks the longest', () => {
  assert.equal(clipAskMs(4200), 4200); assert.equal(clipAskMs(30_000), CLIP_ASK_MAX_MS); assert.equal(clipAskMs(undefined), CLIP_ASK_MAX_MS); assert.equal(clipAskMs(-5), 0);
});

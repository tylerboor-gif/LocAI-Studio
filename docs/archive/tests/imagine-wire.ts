import assert from 'node:assert/strict';
import { buildImagineVideoExtensionBody, runImagineWireSelfTest } from '../src/utils/xaiImagine.js';

const checks = runImagineWireSelfTest();
assert.equal(checks.length, 7, 'Wire Lab must retain seven representative request shapes.');
for (const check of checks) assert.equal(check.ok, true, `${check.id}: ${check.detail}`);
assert.deepEqual(buildImagineVideoExtensionBody({
  prompt: '  next shot  ', video: { url: 'data:video/mp4;base64,AAAA' }, duration: 6,
}), {
  model: 'grok-imagine-video', prompt: 'next shot',
  video: { url: 'data:video/mp4;base64,AAAA' }, duration: 6,
});
console.log(`Imagine Wire Lab: ${checks.filter(check => check.ok).length}/${checks.length} passed ($0, no network).`);

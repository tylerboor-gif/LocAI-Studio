import * as assert from 'node:assert/strict';
import { buildVeoRequestBody } from '../src/utils/gemini.js';

const png = (data: string) => `data:image/png;base64,${data}`;

assert.deepEqual(buildVeoRequestBody({
  prompt: '  cross the room  ',
  aspectRatio: '9:16',
  resolution: '1080p',
  negativePrompt: '  blur  ',
  imageDataUri: png('FIRST'),
  lastFrameDataUri: png('LAST'),
  subjectRefs: [png('ONE'), png('TWO'), png('THREE')],
}), {
  instances: [{
    prompt: 'cross the room',
    image: { inlineData: { mimeType: 'image/png', data: 'FIRST' } },
    lastFrame: { inlineData: { mimeType: 'image/png', data: 'LAST' } },
    referenceImages: [
      { image: { inlineData: { mimeType: 'image/png', data: 'ONE' } }, referenceType: 'asset' },
      { image: { inlineData: { mimeType: 'image/png', data: 'TWO' } }, referenceType: 'asset' },
      { image: { inlineData: { mimeType: 'image/png', data: 'THREE' } }, referenceType: 'asset' },
    ],
  }],
  parameters: { aspectRatio: '9:16', negativePrompt: 'blur', resolution: '1080p' },
});

assert.deepEqual(buildVeoRequestBody({ prompt: 'scene' }), {
  instances: [{ prompt: 'scene' }],
  parameters: { aspectRatio: '16:9' },
});

assert.throws(() => buildVeoRequestBody({
  prompt: 'too many',
  subjectRefs: [png('1'), png('2'), png('3'), png('4')],
}), /at most three/);

console.log('Veo Wire: 3/3 passed ($0, no network).');

// v6.8.7.4 D1.10 trial — fixture twin of `appleModel.respondImage` (AppleModelModule.swift), used by fixture-broker.mjs.
// Same argument checks, bounds and error codes as the Swift operation; the "answer" comes from a fixture: the five probe
// pictures (scripts/probe/probes/onit-a-apple-picture-pictures.mjs) get fixed sentences, any other picture a neutral one.
// Not Apple's model. Callable only by the probe and the Workbench trial panel; no turn calls it.
import { PICTURES, pictureImage } from '../probe/probes/onit-a-apple-picture-pictures.mjs';

export const IMAGE_TRIAL = Object.freeze({ maxBytes: 4 * 1024 * 1024, maxSide: 2048, maxPromptChars: 2000, mimes: ['image/png', 'image/jpeg'],
  instruction: 'Answer the question about the picture in one short sentence.' });
const FIXTURE_ANSWERS = { 'red-circle': 'A red circle.', 'blue-square': 'A blue square.', 'word-locai': 'It says LOCAI.', 'three-triangles': 'There are three triangles.', 'arrow-left': 'It points to the left.' };
const MAGIC = { 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/jpeg': [0xff, 0xd8, 0xff] };

/** Pixel size from the header (PNG IHDR, JPEG SOFn), or null when it cannot be read. */
export function imageSize(bytes, mime) {
  if (mime === 'image/png') return bytes.length >= 24 ? { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } : null;
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1], len = bytes.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  return null;
}

/** `{ result }` or `{ code, message, cls }` exactly as the Swift operation answers.
 *  v6.8.8 P0: `image.path` (a file in the exchange directory) is read through `readExchange(path)` FIRST, on every path,
 *  as the Swift operation reads and deletes it before anything else: `{ bytes }` or `{ code, message }`. */
export function fixtureRespondImage(args, { sdkHasImages = true, modelState = 'available', readExchange = null } = {}) {
  const prompt = args?.prompt, raw = args?.image;
  const path = raw && typeof raw.path === 'string' ? raw.path : null;
  const exchanged = path ? (readExchange ? readExchange(path) : { code: 'invalid', message: "Pictures are read only from LocAI's exchange directory." }) : null;
  const image = exchanged?.bytes ? { ...raw, base64: exchanged.bytes.toString('base64') } : raw;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > IMAGE_TRIAL.maxPromptChars || !image || (typeof image.base64 !== 'string' && !path) || !IMAGE_TRIAL.mimes.includes(image.mime)) {
    return { code: 'invalid', message: 'respondImage needs a prompt (≤ 2,000 characters) and an image { base64 or path, mime: image/png | image/jpeg }.', cls: 'invalid' };
  }
  if (!sdkHasImages) return { code: 'unavailable', message: 'Apple\'s model takes a picture only with the macOS 27 SDK and runtime.', cls: 'unavailable' };
  if (modelState !== 'available') return { code: 'unavailable', message: `${modelState}: Apple's on-device model is not available.`, cls: 'unavailable' };
  if (exchanged && !exchanged.bytes) return { code: exchanged.code, message: exchanged.message, cls: exchanged.code === 'too-large' ? 'refused' : 'invalid' };
  if (image.base64.length > Math.ceil(IMAGE_TRIAL.maxBytes / 3) * 4 + 4) return { code: 'too-large', message: 'The picture is over 4 MB.', cls: 'refused' };
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(image.base64)) return { code: 'decode-failed', message: 'The picture could not be decoded.', cls: 'invalid' };
  const bytes = Buffer.from(image.base64, 'base64');
  if (!bytes.length) return { code: 'decode-failed', message: 'The picture could not be decoded.', cls: 'invalid' };
  if (bytes.length > IMAGE_TRIAL.maxBytes) return { code: 'too-large', message: 'The picture is over 4 MB.', cls: 'refused' };
  if (!MAGIC[image.mime].every((b, i) => bytes[i] === b)) return { code: 'decode-failed', message: 'The picture is not the PNG or JPEG it says it is.', cls: 'invalid' };
  const size = imageSize(bytes, image.mime);
  if (!size || !size.width || !size.height) return { code: 'decode-failed', message: 'The picture could not be decoded.', cls: 'invalid' };
  if (Math.max(size.width, size.height) > IMAGE_TRIAL.maxSide) return { code: 'too-large', message: `The picture's longest side is over ${IMAGE_TRIAL.maxSide} pixels.`, cls: 'refused' };
  if (prompt.includes('GUARDRAIL')) return { code: 'guardrail-refusal', message: "Apple's guardrails declined this picture.", cls: 'guardrail-refusal' };
  const known = PICTURES.find((p) => pictureImage(p.id).base64 === image.base64);
  const text = known ? FIXTURE_ANSWERS[known.id] : `A picture of ${size.width} by ${size.height} pixels.`;
  return { result: { text, ms: 40, ttftMs: null, imageWidth: size.width, imageHeight: size.height, tools: 0, historyIncluded: false, route: 'apple-on-device', trial: true, fixture: true } };
}

// v6.8.7.4 D1.10 trial — the five synthetic test pictures, drawn here (never the owner's pictures) and encoded as PNG with
// no dependency: a palette image, stored (uncompressed) deflate blocks, CRC-32 and Adler-32 written out below. Shared by
// the probe step `onit-a-apple-picture` and the Workbench's "Try Apple on a picture" panel, so both ask about the same
// bytes. Runs in Node and in the browser (Uint8Array only; no Buffer, no zlib, no canvas).
//
// Each picture is 256 × 256 with five colours, about 66 KB as PNG (base64 about 88 KB), well under the launcher's 300 KB
// request limit and LocAI Senses' 1 MiB frame.

export const PICTURE_SIZE = 256;
const PALETTE = [[255, 255, 255], [220, 30, 30], [30, 70, 220], [30, 160, 60], [0, 0, 0]];   // white, red, blue, green, black
const WHITE = 0, RED = 1, BLUE = 2, GREEN = 3, BLACK = 4;

// ── drawing ────────────────────────────────────────────────────────────────────────────────────────────────────────
function canvas() { return new Uint8Array(PICTURE_SIZE * PICTURE_SIZE).fill(WHITE); }
function paint(px, colour, inside) {
  for (let y = 0; y < PICTURE_SIZE; y++) for (let x = 0; x < PICTURE_SIZE; x++) if (inside(x + 0.5, y + 0.5)) px[y * PICTURE_SIZE + x] = colour;
}
const side = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
function inTriangle(a, b, c) {
  return (x, y) => { const d1 = side(...a, ...b, x, y), d2 = side(...b, ...c, x, y), d3 = side(...c, ...a, x, y); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
}
// A 5 × 7 block font with just the letters of "LOCAI".
const FONT = {
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
};
function word(px, text, colour, scale) {
  const cols = text.length * 6 - 1, x0 = Math.floor((PICTURE_SIZE - cols * scale) / 2), y0 = Math.floor((PICTURE_SIZE - 7 * scale) / 2);
  [...text].forEach((ch, i) => FONT[ch].forEach((row, r) => [...row].forEach((bit, c) => {
    if (bit !== '1') return;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) px[(y0 + r * scale + dy) * PICTURE_SIZE + x0 + (i * 6 + c) * scale + dx] = colour;
  })));
}

const DRAW = {
  'red-circle': (px) => paint(px, RED, (x, y) => (x - 128) ** 2 + (y - 128) ** 2 <= 96 ** 2),
  'blue-square': (px) => paint(px, BLUE, (x, y) => x >= 56 && x < 200 && y >= 56 && y < 200),
  'word-locai': (px) => word(px, 'LOCAI', BLACK, 8),
  'three-triangles': (px) => { for (const cx of [44, 128, 212]) paint(px, GREEN, inTriangle([cx, 96], [cx - 36, 164], [cx + 36, 164])); },
  'arrow-left': (px) => { paint(px, BLACK, (x, y) => x >= 104 && x < 220 && y >= 112 && y < 144); paint(px, BLACK, inTriangle([36, 128], [110, 70], [110, 186])); },
};

/** The five pictures: what is drawn, the one-line question, and the words a right answer contains (compared on this Mac
 *  only; answer text never leaves the probe or the panel). */
export const PICTURES = Object.freeze([
  { id: 'red-circle', label: 'A red circle', question: 'What shape and colour is this?', expected: [/\b(circle|round|disc|disk)\b/i, /\bred\b/i] },
  { id: 'blue-square', label: 'A blue square', question: 'What shape and colour is this?', expected: [/\bsquare\b/i, /\bblue\b/i] },
  { id: 'word-locai', label: 'The word LOCAI', question: 'What word is written here?', expected: [/\blocai\b/i] },
  { id: 'three-triangles', label: 'Three green triangles', question: 'How many triangles are there?', expected: [/\b(3|three)\b/i] },
  { id: 'arrow-left', label: 'An arrow pointing left', question: 'Which way does the arrow point?', expected: [/\bleft\b/i] },
].map(Object.freeze));

/** True when the answer contains every expected word for that picture. */
export function answerHits(picture, text) { return typeof text === 'string' && picture.expected.every((re) => re.test(text)); }

// ── PNG encoding ───────────────────────────────────────────────────────────────────────────────────────────────────
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function adler32(bytes) { let a = 1, b = 0; for (const x of bytes) { a = (a + x) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
function chunk(type, data) {
  const head = [...type].map((c) => c.charCodeAt(0)), body = new Uint8Array(4 + data.length);
  body.set(head, 0); body.set(data, 4);
  return [...u32(data.length), ...body, ...u32(crc32(body))];
}
/** zlib stream of stored deflate blocks (at most 65,535 bytes each). */
function zlibStored(raw) {
  const out = [0x78, 0x01];
  for (let i = 0; i < raw.length || i === 0; i += 65535) {
    const part = raw.subarray(i, Math.min(raw.length, i + 65535)), last = i + 65535 >= raw.length ? 1 : 0;
    out.push(last, part.length & 255, part.length >>> 8, ~part.length & 255, (~part.length >>> 8) & 255, ...part);
    if (last) break;
  }
  out.push(...u32(adler32(raw)));
  return out;
}
export function encodePalettePng(px, width, height, palette) {
  const raw = new Uint8Array(height * (width + 1));
  for (let y = 0; y < height; y++) raw.set(px.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);   // filter 0 per row
  const ihdr = new Uint8Array([...u32(width), ...u32(height), 8, 3, 0, 0, 0]);
  const bytes = [137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', ihdr), ...chunk('PLTE', new Uint8Array(palette.flat())), ...chunk('IDAT', new Uint8Array(zlibStored(raw))), ...chunk('IEND', new Uint8Array(0))];
  return new Uint8Array(bytes);
}

const cache = new Map();
/** The picture's PNG bytes (drawn once per process). */
export function pngOf(id) {
  if (!DRAW[id]) throw new Error(`No test picture ${id}.`);
  if (!cache.has(id)) { const px = canvas(); DRAW[id](px); cache.set(id, encodePalettePng(px, PICTURE_SIZE, PICTURE_SIZE, PALETTE)); }
  return cache.get(id);
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64Of(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >>> 18) & 63] + B64[(n >>> 12) & 63] + (i + 1 < bytes.length ? B64[(n >>> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return s;
}
/** `{ base64, mime }` as `appleModel.respondImage` takes it. */
export function pictureImage(id) { return { base64: base64Of(pngOf(id)), mime: 'image/png' }; }

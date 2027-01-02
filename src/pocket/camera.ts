// ── pocket/camera.ts (v6.8.8.14 session 2, Gate B2) — a picture of his, made ready to leave the phone ──
//
// Whatever it comes from (the camera on this screen, iOS's own camera, his photo library), a picture is drawn again on a canvas at a size a model reads, so what the camera wrote
// beside it (where he was, which phone, when) is left behind; what iOS's own encoder writes beside a new one is cut out as well. Then its SHA-256 is taken: that is the picture
// Home expects, and no other. Nothing is kept: the bytes live as long as the sending does.
import { hex, sha256Bytes } from './deviceKey';
export interface Ready { blob: Blob; sha256: string; width: number; height: number; /** for showing it here */ url: string }
/** `LONGEST`: what a model reads. `GALLERY_LONGEST` (v6.9 S2, A3): one he keeps in his Gallery stays crisp there. */
export const LONGEST = 1600, GALLERY_LONGEST = 3072, MOST_BYTES = 6 * 1024 * 1024;

const joined = (keep: Uint8Array[]): Uint8Array<ArrayBuffer> => { const out = new Uint8Array(keep.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of keep) { out.set(p, at); at += p.length; } return out; };
/** What a PNG may carry beside the picture: EXIF, words and a time. */
const PNG_NOTES = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']), isPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
/** A JPEG or PNG without what is written beside the picture: EXIF and the like (APP1, APP13; `PNG_NOTES`) and comments. What decodes the picture stays, colour profile included. Pure. */
export function withoutNotes(b: Uint8Array): Uint8Array<ArrayBuffer> {
  if (isPng(b)) {
    const keep: Uint8Array[] = [b.subarray(0, 8)]; let i = 8;
    while (i + 12 <= b.length) { const n = ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0, end = i + 12 + n; if (end > b.length) break; if (!PNG_NOTES.has(String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!))) keep.push(b.subarray(i, end)); i = end; }
    return joined(keep);
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return new Uint8Array(b);
  const keep: Uint8Array[] = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1]!; if (m === 0xda || m === 0xd9) break; const n = (b[i + 2]! << 8) | b[i + 3]!, end = i + 2 + n; if (n < 2 || end > b.length) break;
    if (m !== 0xe1 && m !== 0xed && m !== 0xfe) keep.push(b.subarray(i, end)); i = end;
  }
  keep.push(b.subarray(i)); return joined(keep);
}
const toBlob = (c: HTMLCanvasElement, q: number, type = 'image/jpeg') => new Promise<Blob | null>(r => c.toBlob(r, type, q));
/** Draws what he shows, at most `maxDim` on its long side, and gives it ready to send. `png`: it was one, and stays one if it fits (a screenshot's letters, what is clear in it). */
export async function readyPicture(from: CanvasImageSource, width: number, height: number, maxDim = LONGEST, png = false): Promise<Ready> {
  if (!width || !height) throw new Error('There is no picture yet.');
  const k = Math.min(1, maxDim / Math.max(width, height)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) throw new Error('This phone could not draw the picture.'); const draw = (ground: boolean) => { x.clearRect(0, 0, w, h); if (ground) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); } x.drawImage(from, 0, 0, w, h); };
  const tries: Array<[type: string, q: number]> = [...(png ? [['image/png', 1] as [string, number]] : []), ...(maxDim > LONGEST ? [['image/jpeg', .92] as [string, number]] : []), ['image/jpeg', .88], ['image/jpeg', .75], ['image/jpeg', .6]]; let drawn = '';
  for (const [type, q] of tries) {
    if (drawn !== type) { draw(type === 'image/jpeg'); drawn = type; }
    const made = await toBlob(c, q, type); if (!made) break; if (made.type && made.type !== type) continue; const bytes = withoutNotes(new Uint8Array(await made.arrayBuffer())); if (bytes.length > MOST_BYTES) continue;
    c.width = c.height = 0; const blob = new Blob([bytes], { type }); return { blob, sha256: hex(await sha256Bytes(bytes)), width: w, height: h, url: URL.createObjectURL(blob) };
  }
  throw new Error('That picture could not be made ready.');
}
/** One he chose or took with iOS's own camera. iOS turns it upright as it reads it. */
export async function readyFile(f: Blob, maxDim = LONGEST): Promise<Ready> {
  const url = URL.createObjectURL(f);
  try { const i = new Image(); i.decoding = 'async'; await new Promise<void>((ok, no) => { i.onload = () => ok(); i.onerror = () => no(new Error('That is not a picture this phone can read.')); i.src = url; }); return await readyPicture(i, i.naturalWidth, i.naturalHeight, maxDim, maxDim > LONGEST && f.type === 'image/png'); } finally { URL.revokeObjectURL(url); }
}
export const letGo = (r: Ready | null | undefined): void => { if (r) URL.revokeObjectURL(r.url); };
/** The camera on the back of the phone, for as long as the screen that shows it is open. */
export async function openCamera(video: HTMLVideoElement, media: Pick<MediaDevices, 'getUserMedia'> | undefined = navigator.mediaDevices): Promise<() => void> {
  if (!media?.getUserMedia) throw Object.assign(new Error('This page has no camera of its own here.'), { name: 'NotFoundError' });
  const s = await media.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false }), stop = () => { for (const t of s.getTracks()) t.stop(); if (video.srcObject === s) video.srcObject = null; };
  try { video.srcObject = s; video.muted = true; video.playsInline = true; await video.play(); } catch (e) { stop(); throw e; }
  return stop;
}
/** Why the camera did not open, in his words; the picture button of iOS is always there instead. */
export function cameraWords(e: unknown): string {
  const n = (e as { name?: string })?.name ?? '';
  return n === 'NotAllowedError' || n === 'SecurityError' ? 'This iPhone has not let TIA use the camera here. Use iOS’s own camera instead.' : n === 'NotReadableError' || n === 'AbortError' ? 'Another app has the camera now. Use iOS’s own camera instead.' : 'The camera did not open here. Use iOS’s own camera instead.';
}

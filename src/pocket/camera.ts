// ── pocket/camera.ts (v6.8.8.14 session 2, Gate B2) — a picture of his, made ready to leave the phone ──
//
// Whatever it comes from (the camera on this screen, iOS's own camera, his photo library), a picture is drawn again on a canvas at a size a model reads, so what the camera wrote
// beside it (where he was, which phone, when) is left behind; what iOS's own encoder writes beside a new one is cut out as well. Then its SHA-256 is taken: that is the picture
// Home expects, and no other. Nothing is kept: the bytes live as long as the sending does.
import { hex, sha256Bytes } from './deviceKey';
export interface Ready { blob: Blob; sha256: string; width: number; height: number; /** for showing it here */ url: string }
export const LONGEST = 1600, MOST_BYTES = 6 * 1024 * 1024;

/** A JPEG without what is written beside the picture: EXIF and the like (APP1, APP13) and comments. What decodes the picture stays, colour profile included. Pure. */
export function withoutNotes(b: Uint8Array): Uint8Array<ArrayBuffer> {
  if (b[0] !== 0xff || b[1] !== 0xd8) return new Uint8Array(b);
  const keep: Uint8Array[] = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1]!; if (m === 0xda || m === 0xd9) break; const n = (b[i + 2]! << 8) | b[i + 3]!, end = i + 2 + n; if (n < 2 || end > b.length) break;
    if (m !== 0xe1 && m !== 0xed && m !== 0xfe) keep.push(b.subarray(i, end)); i = end;
  }
  keep.push(b.subarray(i)); const out = new Uint8Array(keep.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of keep) { out.set(p, at); at += p.length; } return out;
}
const toBlob = (c: HTMLCanvasElement, q: number) => new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', q));
/** Draws what he shows, at most `LONGEST` on its long side, and gives it ready to send. */
export async function readyPicture(from: CanvasImageSource, width: number, height: number): Promise<Ready> {
  if (!width || !height) throw new Error('There is no picture yet.');
  const k = Math.min(1, LONGEST / Math.max(width, height)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) throw new Error('This phone could not draw the picture.'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(from, 0, 0, w, h);
  for (const q of [.88, .75, .6]) {
    const made = await toBlob(c, q); if (!made) break; const bytes = withoutNotes(new Uint8Array(await made.arrayBuffer())); if (bytes.length > MOST_BYTES) continue;
    c.width = c.height = 0; const blob = new Blob([bytes], { type: 'image/jpeg' }); return { blob, sha256: hex(await sha256Bytes(bytes)), width: w, height: h, url: URL.createObjectURL(blob) };
  }
  throw new Error('That picture could not be made ready.');
}
/** One he chose or took with iOS's own camera. iOS turns it upright as it reads it. */
export async function readyFile(f: Blob): Promise<Ready> {
  const url = URL.createObjectURL(f);
  try { const i = new Image(); i.decoding = 'async'; await new Promise<void>((ok, no) => { i.onload = () => ok(); i.onerror = () => no(new Error('That is not a picture this phone can read.')); i.src = url; }); return await readyPicture(i, i.naturalWidth, i.naturalHeight); } finally { URL.revokeObjectURL(url); }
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

// ── senses/cloudPicture.ts (v6.8.8.10 session 3, Gate C) — one confirmed frame for a cloud brain ──
// [Ty, 12-20: "What am I holding?" for Gemini Live 1, and pictures for the paid brain behind "pictures and looks".] A look
// is taken as every look is (senses/lookDirect.ts: his request, the per-use camera grant, LocAI Senses' single-use capture,
// the warmed second frame of an empty one). What a cloud brain is sent is the frame LocAI showed (the capture's preview),
// only when its SHA-256 is the slot's own (the bytes the launcher holds), so what leaves is exactly what was captured; the
// launcher's slot is then discarded. The bytes are handed over once, by reference to the request, never written into a
// request record, a transcript or a log; the turn keeps counts only (bytes, size, hash).
import type { LookCapture } from './look';

export interface CloudPicture { mimeType: 'image/jpeg' | 'image/png'; data: string; bytes: number; sha256: string; imageRef: string; width: number; height: number }
/** The most a frame sent to a cloud brain may weigh (Google's inline limit is well above it; a camera frame is far below). */
export const CLOUD_PICTURE_MAX_BYTES = 4 * 1024 * 1024;
export class CloudPictureError extends Error { constructor(readonly code: 'preview-missing' | 'preview-mismatch' | 'too-large', message: string) { super(message); } }
/** The frame a cloud brain may be sent from one capture: its preview, checked against the slot's hash. Throws a
 *  CloudPictureError when the preview is not the captured bytes. `sha256Of` is look.ts previewSha256 (tests pass their own). */
export async function cloudPictureOf(capture: Pick<LookCapture, 'preview' | 'sha256' | 'imageRef' | 'width' | 'height'>, sha256Of: (dataUri: string) => Promise<string>): Promise<CloudPicture> {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(capture.preview ?? '');
  if (!m) throw new CloudPictureError('preview-missing', 'The captured frame could not be read; nothing was sent.');
  const bytes = Math.floor((m[2]!.length * 3) / 4) - (m[2]!.endsWith('==') ? 2 : m[2]!.endsWith('=') ? 1 : 0);
  if (bytes > CLOUD_PICTURE_MAX_BYTES) throw new CloudPictureError('too-large', 'The captured frame is too large to send; nothing was sent.');
  if ((await sha256Of(capture.preview)) !== capture.sha256) throw new CloudPictureError('preview-mismatch', 'The frame shown is not the frame captured; nothing was sent.');
  return { mimeType: m[1] as CloudPicture['mimeType'], data: m[2]!, bytes, sha256: capture.sha256, imageRef: capture.imageRef, width: capture.width, height: capture.height };
}

/* The handover to the paid brain: one picture per request id, taken once (paidBrain.ts paidGenerate), then forgotten. */
const handed = new Map<string, { picture: CloudPicture; discard: () => Promise<unknown> }>();
export function handPicture(requestId: string, picture: CloudPicture, discard: () => Promise<unknown>): void {
  handed.set(requestId, { picture, discard });
  while (handed.size > 4) { const [k, v] = handed.entries().next().value!; handed.delete(k); void v.discard().catch(() => undefined); }   // never more than a few held
}
export function takePicture(requestId: string): { picture: CloudPicture; discard: () => Promise<unknown> } | null {
  const h = handed.get(requestId) ?? null; handed.delete(requestId); return h;
}
/** What a turn's record keeps of a picture sent to a cloud brain: counts and the hash, never the bytes. Pure. */
export const pictureFacts = (p: CloudPicture) => ({ mimeType: p.mimeType, bytes: p.bytes, width: p.width, height: p.height, sha256: p.sha256 });
export function resetCloudPicturesForTests(): void { handed.clear(); }

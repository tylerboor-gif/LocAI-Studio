// ── applePicture.ts (v6.8.7.4 D1.10 trial) — ask Apple's on-device model one question about one picture ──
//
// A TRIAL for the Workbench's "Try Apple on a picture" panel only. Nothing in src/utils/tai/brains, router or senses may
// call this (or `appleModel.respondImage`); it is wired into no turn. TAI's conversations still send pictures to Qwen.
// The picture goes only to LocAI Senses on this Mac through the local launcher; nothing is stored, and the call is made
// with trace off so it leaves no Activity or request-trace row.
import { nativeInvoke, NativeCallError } from '../nativeClient';
import { PICTURES, base64Of, pictureImage, type TestPicture } from '../../../../scripts/probe/probes/onit-a-apple-picture-pictures.mjs';

export type PictureMime = 'image/png' | 'image/jpeg';
export interface PictureImage { base64: string; mime: PictureMime }
export type ApplePictureOutcome =
  | { ok: true; text: string; ms: number; ttftMs: number | null; wallMs: number }
  | { ok: false; code: string; message: string };

/** The five built-in synthetic pictures (the probe's own), each with its data URL for the preview. */
export const BUILT_IN_PICTURES: ReadonlyArray<TestPicture & { image: PictureImage; dataUrl: string }> = PICTURES.map(p => {
  const image = pictureImage(p.id);
  return { ...p, image, dataUrl: `data:${image.mime};base64,${image.base64}` };
});

/** What the local bridge can carry in one request: the launcher reads at most 300 KB per request (base64 grows a
 *  picture by a third), so a dropped picture must be about 200 KB or less. Apple's own bound is 4 MB and 2,048 px. */
export const BRIDGE_MAX_PICTURE_BYTES = 200 * 1024;

const PLAIN: Record<string, string> = {
  unavailable: "Apple's model can't look at pictures on this Mac. It needs macOS 27 and Apple Intelligence turned on.",
  'unknown-op': "This copy of LocAI Senses is older and can't hand Apple a picture yet. Restart LocAI after pulling the latest version.",
  policy: "This copy of LocAI Senses is older and can't hand Apple a picture yet. Restart LocAI after pulling the latest version.",
  'guardrail-refusal': 'Apple declined to answer about this picture.',
  'decode-failed': "Apple couldn't read that picture. Try a PNG or JPEG.",
  'too-large': 'That picture is too large (over 4 MB, or wider or taller than 2,048 pixels).',
  busy: 'Apple is still answering the last picture. Try again in a moment.',
  'launcher-offline': "LocAI isn't answering, so nothing was asked. Start LocAI and try again.",
  cancelled: 'Stopped.',
};
export const plainPictureError = (code: string, fallback = 'Apple could not answer about this picture.') => PLAIN[code] ?? fallback;

export async function askApplePicture(prompt: string, image: PictureImage, signal?: AbortSignal): Promise<ApplePictureOutcome> {
  const t0 = performance.now();
  try {
    const { result } = await nativeInvoke<{ text?: string; ms?: number; ttftMs?: number | null }>('senses', 'appleModel', 'respondImage', { prompt, image }, { signal, deadlineMs: 60_000, trace: false });
    const wallMs = Math.round(performance.now() - t0);
    return { ok: true, text: String(result?.text ?? ''), ms: typeof result?.ms === 'number' ? result.ms : wallMs, ttftMs: typeof result?.ttftMs === 'number' ? result.ttftMs : null, wallMs };
  } catch (e) {
    const code = e instanceof NativeCallError ? e.code : 'error';
    return { ok: false, code, message: plainPictureError(code, e instanceof Error ? e.message : String(e)) };
  }
}

/** A dropped file as `{ base64, mime }`, or the plain reason it can't be used. Read in memory only, never saved. */
export async function readDroppedPicture(file: Blob): Promise<{ image: PictureImage } | { problem: string }> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') return { problem: 'Drop a PNG or JPEG picture.' };
  if (file.size > BRIDGE_MAX_PICTURE_BYTES) return { problem: 'That picture is over 200 KB, more than the local bridge carries in one go. Try a smaller screenshot or a JPEG.' };
  try { return { image: { mime: file.type, base64: base64Of(new Uint8Array(await file.arrayBuffer())) } }; }
  catch { return { problem: "That picture couldn't be read." }; }
}

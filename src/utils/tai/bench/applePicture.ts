// ── applePicture.ts (v6.8.7.4 D1.10 trial) — ask Apple's on-device model one question about one picture ──
//
// Made as a TRIAL for the Workbench's "Try Apple on a picture" panel. Nothing in src/utils/tai/brains or router may call
// this (or `appleModel.respondImage`), and it is wired into no turn: TAI's conversations still send pictures to Qwen.
// ONE exception, Ty's own (2026-11-20, v6.8.8 D2): the Desk Lab's hand-over with NO conversation open
// (senses/deskLook.ts DeskLooks.appleLook: a copy handed to TAI, or its ask button) asks Apple's on-device model about the
// view showing, and that answer is the one text answer beside him. Nothing else in senses may call it. That use is TAI
// acting, so deskLook writes the same TAI Activity row a Qwen look writes (without the picture).
// The picture goes only to LocAI Senses on this Mac through the local launcher; nothing is stored, and the call is made
// with trace off so the picture is never in a request-trace row. (It stays in bench/: no test or lint pins this folder
// as trial-only; checked when the exception was made.)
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

/** v6.8.7.4 Checkpoint A (C8): a picture as a data URI (a desk look's) made ready for the bridge. The 200 KB limit is
 *  LocAI's own (the launcher reads at most 300 KB per request), so a larger picture is scaled down here, in this page,
 *  until it fits: nothing is uploaded and the original is not changed. Returns null when it cannot be read or made to fit. */
export async function pictureFromDataUri(dataUri: string, maxBytes: number = BRIDGE_MAX_PICTURE_BYTES): Promise<{ image: PictureImage; scaled: boolean } | null> {
  const m = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri);
  if (!m) return null;
  const bytesOf = (b64: string) => Math.floor(b64.length * 3 / 4);
  if (bytesOf(m[2]!) <= maxBytes) return { image: { base64: m[2]!, mime: m[1] as PictureMime }, scaled: false };
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('unreadable')); img.src = dataUri; });
    for (let side = 1280; side >= 256; side = Math.round(side * 0.75)) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); if (!g) return null;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const b64 = c.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
      if (b64 && bytesOf(b64) <= maxBytes) return { image: { base64: b64, mime: 'image/jpeg' }, scaled: true };
    }
  } catch { /* fall through */ }
  return null;
}

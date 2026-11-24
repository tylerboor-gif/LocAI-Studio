// ── applePicture.ts (v6.8.7.4 D1.10 trial) — ask Apple's on-device model one question about one picture ──
//
// Made as a TRIAL for the Workbench's "Try Apple on a picture" panel. Nothing in src/utils/tai/brains or router may call
// this (or `appleModel.respondImage`), and it is wired into no turn: TAI's conversations still send pictures to Qwen.
// ONE exception, Ty's own (2026-11-20, v6.8.8 D2): the Desk Lab's hand-over with NO conversation open
// (senses/deskLook.ts DeskLooks.appleLook: a copy handed to TIA, or its ask button) asks Apple's on-device model about the
// view showing, and that answer is the one text answer beside him. Nothing else in senses may call it. That use is TIA
// acting, so deskLook writes the same TAI Activity row a Qwen look writes (without the picture).
// The picture goes only to LocAI Senses on this Mac through the local launcher; nothing is stored, and the call is made
// with trace off so the picture is never in a request-trace row. (It stays in bench/: no test or lint pins this folder
// as trial-only; checked when the exception was made.)
import { nativeExchangeImage, nativeInvoke, NativeCallError } from '../nativeClient';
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
  return askAppleWith(prompt, async () => ({ ...image }), signal);
}

/** v6.8.8 P0 (Ty, 2026-11-20: the Workbench takes any picture) — the Workbench's own route, for a picture of any size
 *  within Apple's bound. A picture the bridge carries in one request goes as askApplePicture sends it; a larger one is
 *  handed over through LocAI's exchange directory on this Mac (`/tai/native/exchange`, the bridge's route for large
 *  data), which LocAI Senses reads once and deletes at once, and the launcher deletes when the call ends. Nothing is kept.
 *  v6.8.8.1 C1: the Desk Lab's no-conversation hand-over (deskLook.ts appleLook) uses this same rule. */
export async function askApplePictureAnySize(prompt: string, image: PictureImage, signal?: AbortSignal): Promise<ApplePictureOutcome> {
  if (bytesOfBase64(image.base64) <= INLINE_MAX_PICTURE_BYTES) return askApplePicture(prompt, image, signal);
  return askAppleWith(prompt, async () => {
    const { path } = await nativeExchangeImage(`data:${image.mime};base64,${image.base64}`);
    return { path, mime: image.mime };
  }, signal);
}

async function askAppleWith(prompt: string, imageArg: () => Promise<Record<string, unknown>>, signal?: AbortSignal): Promise<ApplePictureOutcome> {
  const t0 = performance.now();
  try {
    const image = await imageArg();
    const { result } = await nativeInvoke<{ text?: string; ms?: number; ttftMs?: number | null }>('senses', 'appleModel', 'respondImage', { prompt, image }, { signal, deadlineMs: 60_000, trace: false });
    const wallMs = Math.round(performance.now() - t0);
    return { ok: true, text: String(result?.text ?? ''), ms: typeof result?.ms === 'number' ? result.ms : wallMs, ttftMs: typeof result?.ttftMs === 'number' ? result.ttftMs : null, wallMs };
  } catch (e) {
    const code = e instanceof NativeCallError ? e.code : 'error';
    return { ok: false, code, message: plainPictureError(code, e instanceof Error ? e.message : String(e)) };
  }
}

/** Apple's own bound on a picture (AppleImageTrial in AppleModelModule.swift): 4 MB and 2,048 px on the longest side. */
export const APPLE_MAX_PICTURE_BYTES = 4 * 1024 * 1024;
export const APPLE_MAX_SIDE = 2048;
/** What one bridge request carries inline: LocAI Senses takes at most 256 KiB of arguments (supervisor.mjs MAX_ARGS_BYTES)
 *  and base64 grows a picture by a third, so a picture up to 180 KB goes inline; a larger one through the exchange directory. */
export const INLINE_MAX_PICTURE_BYTES = 180 * 1024;
const bytesOfBase64 = (b64: string) => Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);

/** Pixel size from a PNG's IHDR or a JPEG's SOFn header, or null when it cannot be read. Pure. */
export function pictureSize(bytes: Uint8Array, mime: PictureMime): { width: number; height: number } | null {
  const u16 = (i: number) => (bytes[i]! << 8) | bytes[i + 1]!, u32 = (i: number) => ((bytes[i]! << 24) >>> 0) + (bytes[i + 1]! << 16) + (bytes[i + 2]! << 8) + bytes[i + 3]!;
  if (mime === 'image/png') {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (bytes.length < 24 || !sig.every((b, i) => bytes[i] === b)) return null;
    const width = u32(16), height = u32(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1]!, len = u16(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) { const width = u16(i + 7), height = u16(i + 5); return width > 0 && height > 0 ? { width, height } : null; }
    i += 2 + len;
  }
  return null;
}

export interface FittedPicture { image: PictureImage; scaled: boolean; width: number; height: number }

/** v6.8.8 P0: any PNG or JPEG made to fit Apple's bound (4 MB, 2,048 px), in this page: a picture already inside it is
 *  used as it is; a larger one is drawn smaller on a canvas here (JPEG) until it fits. Nothing is uploaded or stored and
 *  the original is not changed. `scaled` says it was made smaller. */
export async function fitPictureForApple(bytes: Uint8Array, mime: PictureMime): Promise<FittedPicture | { problem: string }> {
  const size = pictureSize(bytes, mime);
  if (!size) return { problem: "That picture couldn't be read." };
  if (bytes.length <= APPLE_MAX_PICTURE_BYTES && Math.max(size.width, size.height) <= APPLE_MAX_SIDE) return { image: { mime, base64: base64Of(bytes) }, scaled: false, ...size };
  if (typeof document === 'undefined' || typeof Image === 'undefined' || typeof URL?.createObjectURL !== 'function') return { problem: "That picture is larger than Apple takes, and this page can't make it smaller." };
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('unreadable')); img.src = url; });
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    for (let side = Math.min(APPLE_MAX_SIDE, longest), quality = 0.9; side >= 256; side = Math.round(side * 0.8), quality = Math.max(0.7, quality - 0.05)) {
      const k = Math.min(1, side / longest), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); if (!g) break;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const b64 = c.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      if (b64 && bytesOfBase64(b64) <= APPLE_MAX_PICTURE_BYTES) return { image: { base64: b64, mime: 'image/jpeg' }, scaled: true, width: c.width, height: c.height };
    }
  } catch { /* fall through */ }
  finally { URL.revokeObjectURL(url); }
  return { problem: "That picture couldn't be made small enough for Apple." };
}

/** A dropped file, made to fit Apple's bound (fitPictureForApple), or the plain reason it can't be used. Read in memory
 *  only, never saved. v6.8.8 P0: any size is taken (it was refused over 200 KB). */
export async function readDroppedPicture(file: Blob): Promise<FittedPicture | { problem: string }> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') return { problem: 'Drop a PNG or JPEG picture.' };
  try { return await fitPictureForApple(new Uint8Array(await file.arrayBuffer()), file.type); }
  catch { return { problem: "That picture couldn't be read." }; }
}

/** A picture as a data URI (a desk look's), made to fit Apple's bound for the Workbench side-by-side, or null. */
export async function fittedFromDataUri(dataUri: string): Promise<FittedPicture | null> {
  const m = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri);
  if (!m) return null;
  try {
    const bin = atob(m[2]!), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const r = await fitPictureForApple(bytes, m[1] as PictureMime);
    return 'problem' in r ? null : r;
  } catch { return null; }
}

/** v6.8.7.4 Checkpoint A (C8): a picture as a data URI (a desk look's) made ready for the bridge. A larger picture is
 *  scaled down here, in this page, until it fits: nothing is uploaded and the original is not changed. Returns null when
 *  it cannot be read or made to fit.
 *  v6.8.8 K2 (item 7): it fits to INLINE_MAX_PICTURE_BYTES (180 KB). Cause: the default was BRIDGE_MAX_PICTURE_BYTES
 *  (200 KB), but the Desk Lab's hand-over sends the picture inline (askApplePicture) and one bridge request carries
 *  180 KB, so a desk copy of 192 to 200 KB was passed on unscaled and failed when handed to Apple. */
export async function pictureFromDataUri(dataUri: string, maxBytes: number = INLINE_MAX_PICTURE_BYTES): Promise<{ image: PictureImage; scaled: boolean } | null> {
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

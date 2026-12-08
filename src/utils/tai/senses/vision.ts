// ── senses/vision.ts (v6.8.5 M6) — text recognition on images TIA receives and on one owner-chosen screen capture ──
// Goes through the ImageSourceContract: the source produces one still inside LocAI Senses and Vision reads it there.
// Each call needs its own consent grant, created by the owner's action (the drop, or the capture click). The camera is
// not reachable from here: its only path is the Acceptance camera smoke (acceptance.ts).
import { nativeConsentGrant, nativeExchangeImage, nativeInvoke } from '../nativeClient';
import { toImageSourceManifest, type ImageSourceManifest, type RecognizedText } from '../contracts';

const DEADLINE_MS = 30000;

/** The image sources LocAI Senses offers (drop, screen, camera), with readiness and consent requirement. */
export async function imageSources(): Promise<{ sources: ImageSourceManifest[]; taiCameraUse: boolean }> {
  const { result } = await nativeInvoke<{ sources: Array<{ id: string; kind: string; consent: string; readiness: string; detail?: string }>; taiCameraUse: boolean }>('senses', 'imageSource', 'list', {}, { deadlineMs: 8000 });
  return { sources: result.sources.map(toImageSourceManifest), taiCameraUse: result.taiCameraUse };
}

/** Text in an image the owner dropped or chose. The bytes pass through the 0700 exchange directory and are deleted when read. */
export async function readDroppedImageText(dataUri: string, opts: { signal?: AbortSignal } = {}): Promise<RecognizedText> {
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(dataUri)) throw new Error('Only PNG, JPEG or WebP images can be read.');
  const grant = await nativeConsentGrant('vision-text');
  const { path } = await nativeExchangeImage(dataUri);
  return (await nativeInvoke<RecognizedText>('senses', 'vision', 'recognizeText', { source: 'drop', path }, { consentRef: grant.consentRef, signal: opts.signal, deadlineMs: DEADLINE_MS })).result;
}

/** v6.8.8.6 session 5A (Gate F3): Apple Vision's table reading, beside the text reading. Each table as rows of cell texts.
 *  The same per-use approval as reading text (an image Ty gave her); nothing is kept. A LocAI Senses build without the table
 *  reader answers `tables-not-compiled` (VisionTables.swift). */
export interface RecognizedTables { tables: Array<{ rows: string[][] }>; source: string; width: number; height: number; captureMs: number; recognizeMs: number; kept: false }
export async function readDroppedImageTables(dataUri: string, opts: { signal?: AbortSignal } = {}): Promise<RecognizedTables> {
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(dataUri)) throw new Error('Only PNG, JPEG or WebP images can be read.');
  const grant = await nativeConsentGrant('vision-text');
  const { path } = await nativeExchangeImage(dataUri);
  return (await nativeInvoke<RecognizedTables>('senses', 'vision', 'recognizeTable', { source: 'drop', path }, { consentRef: grant.consentRef, signal: opts.signal, deadlineMs: DEADLINE_MS })).result;
}
/** A table as plain text, a row a line, cells joined by " | " (bounded), for her to read out or quote as data. Pure. */
export function tableText(t: { rows: string[][] }, maxRows = 50): string {
  return t.rows.slice(0, maxRows).map(r => r.map(c => c.replace(/\s+/g, ' ').trim()).join(' | ')).join('\n');
}

/** Displays and windows the owner can choose for one capture. */
export async function screenTargets(): Promise<{ targets: Array<{ kind: 'display' | 'window'; id: string; label: string; named?: string }>; permission: string }> {
  return (await nativeInvoke<{ targets: Array<{ kind: 'display' | 'window'; id: string; label: string; named?: string }>; permission: string }>('senses', 'imageSource', 'targets', {}, { deadlineMs: 15000 })).result;
}

/** One capture of the window or display the owner chose, read for text. Asked every time; nothing is kept. */
export async function captureScreenText(target: string, opts: { signal?: AbortSignal } = {}): Promise<RecognizedText> {
  const grant = await nativeConsentGrant('screen-capture');
  return (await nativeInvoke<RecognizedText>('senses', 'vision', 'recognizeText', { source: 'screen', target }, { consentRef: grant.consentRef, signal: opts.signal, deadlineMs: DEADLINE_MS })).result;
}

/** The bundled fixture image (no owner content): the Vision smoke and micro-bench. */
export async function recognizeFixtureImage(opts: { fast?: boolean; signal?: AbortSignal } = {}): Promise<RecognizedText & { receiptMs: number }> {
  const { result, receipt } = await nativeInvoke<RecognizedText>('senses', 'vision', 'recognizeText', { source: 'fixture', fast: opts.fast === true }, { signal: opts.signal, deadlineMs: DEADLINE_MS });
  return { ...result, receiptMs: receipt.ms };
}

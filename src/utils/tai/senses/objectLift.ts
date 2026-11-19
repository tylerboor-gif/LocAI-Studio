// ── senses/objectLift.ts (v6.8.7.3 D7) — the replicator's lift, from the page ──
//
// LocAI Senses' module `objectLift` through the launcher: `standby` (hold the close-up camera warm), `release`, and
// `lift` (one full-resolution still → the object in hand, cut out, as a PNG with transparency, in memory only).
// Consent, the safer arrangement: every lift, every standby and every look takes its OWN one-use `desk-lab` grant (two
// minutes, consumed by the call). Nothing reuses the running Desk Lab's grant and nothing stands. The launcher adds two
// rules of its own: a lift or standby is refused unless a Desk Lab run is on, and when the run ends it forgets the
// cut-outs and releases the close-up camera (scripts/tai-native/services.mjs).
// `liftLook` is the one way a cut-out reaches the local model: the launcher puts the cut-out it remembers for that lift
// (named by SHA-256; the page never uploads bytes) in the model's single-use slot, and the result goes down the existing
// look path (look.ts: showCapture → confirmLook → the owner's turn). It is called only when a replica is enlarged.
import { launcherPost, nativeConsentGrant, nativeInvoke, NativeCallError } from '../nativeClient';
import { liftedCapture, type LookCapture } from './look';
import type { DeskSideMeasureInfo } from './deskProtocol';

export const DESK_LAB_PURPOSE = 'desk-lab';
export type LiftMiss = 'no-hand' | 'no-object-near-hand' | 'only-the-hand' | 'no-clear-object' | 'vision-failed' | 'no-picture';
export interface LiftBox { x: number; y: number; w: number; h: number }
interface LiftFacts { stillWidth: number; stillHeight: number; hands: number; stillMs: number; totalMs: number; warm: boolean; camera: string }
/** What a lift reports besides the picture: numbers only (the probes read these). */
export type LiftNumbers = LiftFacts & { analyzeMs: number | null; width: number | null; height: number | null; bytes: number | null };
export type LiftResult =
  | ({ found: true; /** the cut-out, PNG with transparency */ png: Uint8Array; dataUri: string; sha256: string; width: number; height: number; bytes: number; /** where the object was in the still, 0–1 */ box: LiftBox; analyzeMs: number } & LiftFacts)
  | ({ found: false; reason: LiftMiss } & LiftFacts)
  | { found: false; reason: 'camera-gone' | 'desk-lab-off' | 'failed'; message: string };

/** Where to look, 0–1 of the desk camera's picture (top-left origin, not mirrored). `held`: the hand nearest this box
 *  holds the object. `framed`: the object is inside this box (Ty framed it with both hands). */
export interface LiftAim { focus: LiftBox; mode: 'held' | 'framed' }
interface RawLift extends Partial<LiftFacts> { found?: boolean; reason?: string; cutout?: string; sha256?: string; width?: number; height?: number; bytes?: number; box?: LiftBox; analyzeMs?: number }
const grant = async () => (await nativeConsentGrant('desk-lab', { purpose: DESK_LAB_PURPOSE })).consentRef;
const facts = (r: RawLift): LiftFacts => ({ stillWidth: Number(r.stillWidth) || 0, stillHeight: Number(r.stillHeight) || 0, hands: Number(r.hands) || 0, stillMs: Number(r.stillMs) || 0, totalMs: Number(r.totalMs) || 0, warm: r.warm === true, camera: String(r.camera ?? '') });
export function pngBytes(base64: string): Uint8Array { const bin = atob(base64), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
export function pngDataUri(bytes: Uint8Array): string { let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return `data:image/png;base64,${btoa(bin)}`; }
const unit = (n: unknown) => Math.max(0, Math.min(1, Number(n) || 0));

/** One still from `deviceId` → the object in hand. Never throws: a miss or a failure comes back as `found: false`. */
export async function liftObject(deviceId: string, opts: { signal?: AbortSignal; aim?: LiftAim | null } = {}): Promise<LiftResult> {
  try {
    const { result: r } = await nativeInvoke<RawLift>('senses', 'objectLift', 'lift', { deviceId, ...(opts.aim ? { focus: opts.aim.focus, mode: opts.aim.mode } : {}) }, { consentRef: await grant(), deadlineMs: 15_000, signal: opts.signal, trace: false });
    if (r.found !== true || typeof r.cutout !== 'string' || typeof r.sha256 !== 'string') {
      const reason = (['no-hand', 'no-object-near-hand', 'only-the-hand', 'no-clear-object', 'vision-failed', 'no-picture'] as const).find(x => x === r.reason) ?? 'no-object-near-hand';
      return { found: false, reason, ...facts(r) };
    }
    const png = pngBytes(r.cutout), b = r.box ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.2 };
    return { found: true, png, dataUri: `data:image/png;base64,${r.cutout}`, sha256: r.sha256, width: Number(r.width) || 0, height: Number(r.height) || 0, bytes: png.length,
      box: { x: unit(b.x), y: unit(b.y), w: unit(b.w), h: unit(b.h) }, analyzeMs: Number(r.analyzeMs) || 0, ...facts(r) };
  } catch (e) {
    const code = e instanceof NativeCallError ? e.code : '';
    return { found: false, reason: code === 'camera-gone' ? 'camera-gone' : code === 'desk-lab-off' ? 'desk-lab-off' : 'failed', message: String((e as Error)?.message ?? e).slice(0, 200) };
  }
}
/** v6.8.7.3 Desk Lab rework (D5): the copy of an object the desk knows comes from the picture desk memory took of it at
 *  rest, with no hand on it (`objectId`: the id LocAI Senses knows that picture by). No still is taken. Never throws. */
export async function liftKnownObject(objectId: number, opts: { signal?: AbortSignal } = {}): Promise<LiftResult> {
  try {
    const { result: r } = await nativeInvoke<RawLift>('senses', 'objectLift', 'lift', { object: objectId }, { consentRef: await grant(), deadlineMs: 10_000, signal: opts.signal, trace: false });
    if (r.found !== true || typeof r.cutout !== 'string' || typeof r.sha256 !== 'string') return { found: false, reason: 'no-picture', ...facts(r) };
    const png = pngBytes(r.cutout), b = r.box ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.2 };
    return { found: true, png, dataUri: `data:image/png;base64,${r.cutout}`, sha256: r.sha256, width: Number(r.width) || 0, height: Number(r.height) || 0, bytes: png.length,
      box: { x: unit(b.x), y: unit(b.y), w: unit(b.w), h: unit(b.h) }, analyzeMs: Number(r.analyzeMs) || 0, ...facts(r) };
  } catch (e) {
    const code = e instanceof NativeCallError ? e.code : '';
    return { found: false, reason: code === 'desk-lab-off' ? 'desk-lab-off' : 'failed', message: String((e as Error)?.message ?? e).slice(0, 200) };
  }
}
/** Where is the object? One still, no picture made or sent: only its box (0–1 of the still), for the border the Desk Lab
 *  draws around what it has found. Never throws; a miss is `found: false`. */
export async function spotObject(deviceId: string, aim: LiftAim, opts: { signal?: AbortSignal } = {}): Promise<{ found: true; box: LiftBox; ms: number } | { found: false; ms: number }> {
  const t = Date.now();
  try {
    const { result: r } = await nativeInvoke<RawLift>('senses', 'objectLift', 'lift', { deviceId, focus: aim.focus, mode: aim.mode, boxOnly: true }, { consentRef: await grant(), deadlineMs: 10_000, signal: opts.signal, trace: false });
    const b = r.box;
    return r.found === true && b ? { found: true, box: { x: unit(b.x), y: unit(b.y), w: unit(b.w), h: unit(b.h) }, ms: Date.now() - t } : { found: false, ms: Date.now() - t };
  } catch { return { found: false, ms: Date.now() - t }; }
}
/** v6.8.8 D0, the Desk Lab's measuring switch: one still from the close-up camera measured four ways around the largest
 *  hand in it (deskMeasure.ts). No picture is made or sent. `restPalm2`: the object's area at rest in square palm lengths,
 *  from the desk camera's try. Never throws: a still that could not be taken is null. */
export async function liftMeasure(deviceId: string, restPalm2: number, opts: { signal?: AbortSignal } = {}): Promise<{ hands: number; reason: string | null; measure: DeskSideMeasureInfo | null } | null> {
  try {
    const { result: r } = await nativeInvoke<RawLift & { measure?: DeskSideMeasureInfo }>('senses', 'objectLift', 'lift', { deviceId, boxOnly: true, measure: true, restPalm2 }, { consentRef: await grant(), deadlineMs: 15_000, signal: opts.signal, trace: false });
    return { hands: Number(r.hands) || 0, reason: typeof r.reason === 'string' ? r.reason : null, measure: r.measure && typeof r.measure === 'object' ? r.measure : null };
  } catch { return null; }
}
export function liftNumbers(r: LiftResult): LiftNumbers | null {
  if (!('stillMs' in r)) return null;
  const { stillWidth, stillHeight, hands, stillMs, totalMs, warm, camera } = r;
  return { stillWidth, stillHeight, hands, stillMs, totalMs, warm, camera, analyzeMs: r.found ? r.analyzeMs : null, width: r.found ? r.width : null, height: r.found ? r.height : null, bytes: r.found ? r.bytes : null };
}

/** Hold the close-up camera connected and warm (frames are dropped in LocAI Senses; nothing is analysed or shown). */
export async function liftStandby(deviceId: string): Promise<{ ok: true; ms: number } | { ok: false; message: string }> {
  const t = Date.now();
  try { await nativeInvoke('senses', 'objectLift', 'standby', { deviceId }, { consentRef: await grant(), deadlineMs: 15_000, trace: false }); return { ok: true, ms: Date.now() - t }; }
  catch (e) { return { ok: false, message: String((e as Error)?.message ?? e).slice(0, 200) }; }
}
/** End standby: the close-up camera turns off. Needs no grant; it only ever turns a camera off. */
export async function liftRelease(): Promise<void> { try { await nativeInvoke('senses', 'objectLift', 'release', {}, { deadlineMs: 8000, trace: false }); } catch { /* LocAI Senses is gone: so is the camera */ } }

/** The owner enlarged a replica: its cut-out into the local model's single-use slot, as a look capture the page then
 *  confirms by hash (look.ts). `dataUri` is what the page shows; the launcher checks the hash against its own copy. */
export async function liftLook(o: { sha256: string; dataUri: string; width: number; height: number; bytes: number }, signal?: AbortSignal): Promise<LookCapture> {
  const held = await launcherPost<{ imageRef: string; expiresAt: number; sha256: string; fixture?: boolean }>('/tai/native/lift-look', { app: 'senses', sha256: o.sha256, consentRef: await grant() }, signal);
  return liftedCapture(held, o);
}

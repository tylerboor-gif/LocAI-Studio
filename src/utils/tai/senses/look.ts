// ── senses/look.ts (v6.8.5.1, #59) — show TAI one image: an owner-approved camera still or window/display capture ──
//
// The owner starts every look (Test Lab → Look). One per-use consent grant → one capture in LocAI Senses → the
// launcher holds the still in the local Qwen service's single-use slot (two minutes) and answers with an opaque
// reference and scalar facts. Pixels never reach the browser. The look is then ARMED for one turn: the next owner turn
// (or exactly the question typed with it) carries the reference to Qwen, which receives the pixels once; the slot is
// gone after that, and the worker discards the decoded image when the answer ends.
//
// This module also keeps the one look state the UI and TAI's ring follow, so nothing visual runs ahead of what
// actually happened: choosing → capturing → captured (armed) → looking (Qwen has the pixels) → answered / refused /
// failed / cancelled → discarded. Apple Intelligence cannot see pixels; looks are offered only with a Qwen option.
import { nativeConsentGrant, nativeLook, launcherGet, launcherPost, nativeInvoke, type NativeReceipt } from '../nativeClient';
import { CAMERA_LOOK_PURPOSE } from '../cameraPolicy';
import type { TaiImageReceipt, TaiSessionMode } from '../sessionProtocol';

export type LookSource = 'camera' | 'screen';
export const LOOK_TTL_MS = 120_000;

/** What the launcher returns for one capture (no pixels). */
export interface LookCapture {
  imageRef: string; expiresAt: number; source: LookSource; width: number; height: number; bytes: number; captureMs: number | null;
  cameraStopped?: boolean; target?: string; meanLuminance: number | null; luminanceSpread: number | null; kept: false; fixture: boolean;
  receipt?: NativeReceipt;
}
export interface VisionCheckCase { id: string; answer: string; passed: boolean; ms: number; imageTokens: number }
export interface VisionCheck { passed: boolean; cases: VisionCheckCase[]; mlxPeakMemoryGb?: number; fixture: boolean; at: number; ms: number; error?: { code: string; message: string } }
export interface QwenVisionStatus {
  state: string; fixture: boolean; check: VisionCheck | null;
  limits: { protocol: string; perRequest: number; formats: string[]; sources: string[]; maxBytes: number; maxPixels: number } | null;
  pending: { source: LookSource; expiresAt: number; width: number | null; height: number | null } | null;
  lastDiscard: { reason: string; at: number; source: LookSource; bytes: number } | null;
}

/** Only Qwen options can see pixels; the others say so before anything is captured. */
export const LOOK_MODES: readonly TaiSessionMode[] = ['qwen-apple', 'qwen-local', 'qwen-text'];
export function lookUnsupportedReason(mode: TaiSessionMode): string | null {
  if (LOOK_MODES.includes(mode)) return null;
  if (mode === 'apple-intelligence') return "Apple Intelligence can't see images. Choose a Qwen option to let TAI look.";
  if (mode === 'xai-realtime' || mode === 'gemini-live-free' || mode === 'gemini-live-paid') return 'Looks stay on this Mac: cloud voice options never receive images. Choose a Qwen option.';
  return 'This option has no model that can see images. Choose a Qwen option.';
}

// ── launcher calls ───────────────────────────────────────────────────────────────────────────────
export async function qwenVisionStatus(): Promise<QwenVisionStatus> {
  const s = await launcherGet<{ state: string; health?: { identity?: { fixture?: boolean } } | null; vision?: Omit<QwenVisionStatus, 'state' | 'fixture'> }>('/tai/local/status');
  return { state: s.state, fixture: s.health?.identity?.fixture === true, check: s.vision?.check ?? null, limits: s.vision?.limits ?? null, pending: s.vision?.pending ?? null, lastDiscard: s.vision?.lastDiscard ?? null };
}
/** Runs the loaded model on two synthetic images (a known answer and a blank-image control). No owner content. */
export const runVisionCheck = () => launcherPost<VisionCheck>('/tai/local/vision-check', {});
export async function lookCameras(): Promise<Array<{ id: string; label: string; kind: string }>> {
  return (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {}, { deadlineMs: 8000 })).result.cameras;
}
/** One capture on the owner's click: its own grant (purpose from the grant for the camera), then the launcher's look route. */
export async function captureLook(opts: { source: LookSource; deviceId?: string; target?: string }): Promise<LookCapture> {
  const grant = opts.source === 'camera' ? await nativeConsentGrant('camera-look', { purpose: CAMERA_LOOK_PURPOSE }) : await nativeConsentGrant('screen-look');
  return nativeLook<LookCapture>({ source: opts.source, ...(opts.deviceId ? { deviceId: opts.deviceId } : {}), ...(opts.target ? { target: opts.target } : {}), consentRef: grant.consentRef });
}
export const discardCapture = (imageRef: string) => launcherPost<{ ok: true; discarded: boolean }>('/tai/local/vision/discard', { imageRef });

// ── the one look state ───────────────────────────────────────────────────────────────────────────
export type LookPhase = 'idle' | 'choosing' | 'capturing' | 'captured' | 'looking' | 'answered' | 'refused' | 'failed' | 'cancelled' | 'discarded';
export interface ArmedLook { capture: LookCapture; question: string | null; targetLabel?: string; armedAt: number; expiresAt: number }
export interface LookState { phase: LookPhase; source: LookSource | null; armed: ArmedLook | null; detail: string | null; at: number; receipt: TaiImageReceipt | null }

let now: () => number = () => Date.now();
let state: LookState = { phase: 'idle', source: null, armed: null, detail: null, at: now(), receipt: null };
const listeners = new Set<(s: LookState) => void>();
let expiry: ReturnType<typeof setTimeout> | null = null;
const emit = () => { for (const fn of listeners) { try { fn(state); } catch { /* a listener never breaks the look */ } } };
function set(patch: Partial<LookState>) { state = { ...state, ...patch, at: now() }; emit(); }

export const lookState = () => state;
export function subscribeLook(fn: (s: LookState) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
/** UI-driven phases before a capture exists (the owner is choosing; the capture call is in flight). */
export function setLookPhase(phase: 'idle' | 'choosing' | 'capturing' | 'refused' | 'failed', patch: { source?: LookSource | null; detail?: string | null } = {}) {
  set({ phase, ...('source' in patch ? { source: patch.source ?? null } : {}), detail: patch.detail ?? null, ...(phase === 'choosing' || phase === 'capturing' ? { receipt: null } : {}) });
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Arm a capture for one turn. With a question, only that exact question takes it; without, the next owner turn does. */
export function armLook(capture: LookCapture, opts: { question?: string; targetLabel?: string } = {}): ArmedLook {
  if (state.armed && state.armed.capture.imageRef !== capture.imageRef) void discardCapture(state.armed.capture.imageRef).catch(() => undefined);
  const armed: ArmedLook = { capture, question: opts.question?.trim() || null, targetLabel: opts.targetLabel, armedAt: now(), expiresAt: Math.min(capture.expiresAt, now() + LOOK_TTL_MS) };
  if (expiry) clearTimeout(expiry);
  expiry = setTimeout(() => { if (state.armed === armed) clearLook('expired'); }, Math.max(0, armed.expiresAt - now()));
  (expiry as { unref?: () => void }).unref?.();
  set({ phase: 'captured', source: capture.source, armed, detail: null, receipt: null });
  return armed;
}
/** Whether this owner turn would take the armed look (no side effects). */
export function lookFor(userText: string): ArmedLook | null {
  const a = state.armed;
  if (!a || now() > a.expiresAt) return null;
  return a.question && norm(a.question) !== norm(userText) ? null : a;
}
/** Take the armed look for this turn: single use, so the next turn has no image. */
export function takeLook(userText: string): ArmedLook | null {
  const a = lookFor(userText);
  if (!a) return null;
  if (expiry) { clearTimeout(expiry); expiry = null; }
  set({ phase: 'looking', armed: null, detail: null });
  return a;
}
/** Qwen's answer (or refusal) for the look it took. */
export function finishLook(outcome: TaiImageReceipt['outcome'], receipt: TaiImageReceipt, detail: string | null = null) {
  set({ phase: outcome === 'answered' ? 'answered' : outcome === 'cancelled' ? 'cancelled' : outcome === 'failed' ? 'failed' : 'refused', receipt, detail });
}
/** Drop an armed capture (owner, session stop, expiry or option change). The launcher zeroes the slot. */
export function clearLook(reason: 'owner' | 'expired' | 'session-ended' | 'mode-changed' = 'owner') {
  if (expiry) { clearTimeout(expiry); expiry = null; }
  const a = state.armed;
  if (a) void discardCapture(a.capture.imageRef).catch(() => undefined);
  set({ phase: a ? 'discarded' : state.phase === 'choosing' || state.phase === 'capturing' ? 'idle' : state.phase, armed: null, detail: a ? `Capture discarded (${reason.replace('-', ' ')}).` : state.detail });
}
/** Tests only. */
export function resetLookForTests(clock?: () => number) {
  if (expiry) clearTimeout(expiry);
  expiry = null; now = clock ?? (() => Date.now()); listeners.clear();
  state = { phase: 'idle', source: null, armed: null, detail: null, at: now(), receipt: null };
}

/** The instruction Qwen receives on a look turn only (appended to its one system message). */
export function lookInstruction(look: ArmedLook): string {
  const what = look.capture.source === 'camera' ? 'one camera still the owner just took for you' : `one capture of ${look.targetLabel ? `"${look.targetLabel}"` : 'the window or display the owner chose'}`;
  return [
    `LOOK (this reply only): the owner approved ${what}; it is attached to their latest message. You can see that single image now. You could not see before it, and it is discarded after this reply, so do not offer to keep watching.`,
    'Describe only what is actually visible. If something is unclear, small, cut off or ambiguous, say you are not sure rather than guess. Never invent objects, text or details.',
    look.capture.source === 'screen'
      ? 'For a screen: name concrete visible problems (text clipped or cut off, content overflowing its box or the window, overlapping elements, misalignment, uneven spacing, unreadable contrast) and where they are. Use two labelled parts: "What I can see" (visible evidence only) and "Possible causes" (your guesses, marked as guesses). If nothing looks wrong, say so.'
      : 'For a camera still: say what the owner appears to be holding or showing and how sure you are. Do not identify people or guess their age, ethnicity, health or other personal traits.',
  ].join('\n');
}

/** A truthful host sentence when a look could not be shown to Qwen (spoken as TAI's reply; never a model answer). */
export function lookRefusalText(code: string, message: string): { outcome: TaiImageReceipt['outcome']; text: string } {
  if (code === 'blank-image') return { outcome: 'blank-image', text: "I couldn't see anything: the capture came back blank, so it wasn't shown to me. Check the camera or the window you chose and try Look again." };
  if (code === 'image-expired') return { outcome: 'expired', text: 'That capture expired before I could look at it, so it was discarded unseen. Take a new one with Look.' };
  if (code === 'vision-not-ready') return { outcome: 'refused', text: "I can't look yet: my local model hasn't passed its vision readiness check. Nothing was shown to me." };
  if (code === 'memory-budget') return { outcome: 'refused', text: "I couldn't look: there wasn't enough free memory for the image, so it wasn't processed. Try again with fewer apps open." };
  return { outcome: 'failed', text: `I couldn't look at that capture (${message.slice(0, 140)}). Nothing was kept.` };
}

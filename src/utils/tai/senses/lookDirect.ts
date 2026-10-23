// ── senses/lookDirect.ts (v6.8.5.3 Gate B) — conversation is the control ─────────────────────────────────────────────
//
// A deliberate owner request to look ("look at my screen, what's wrong?", "TAI, camera analysis") is the app-level
// authorization for ONE scoped capture and ONE local analysis on that same turn. The host runs it end to end; the
// retired "Show TAI this image" card is not shown for direct owner turns. Every security property of the v6.8.5.1/2 look
// survives, enforced here rather than by a click:
//   · origin is set by the host from the real transport, never inferred from text: `typed` and `active-speech` are
//     sufficient; `ambient-wake` (or an unknown origin) gets a short, visible, cancelable confirmation that expires
//     FAIL-CLOSED after 8 s;
//   · the source is explicit or clarified; several cameras / displays with no safe default → TAI asks which;
//   · native permissions and the per-use consent grant still apply (captureLook); denied/unavailable fails closed;
//   · one operation binds one source/target, one capture, its freshness, the exact bytes and this turn's inference:
//     the page recomputes the preview's SHA-256 and the launcher binds the slot to it (confirmLook, automatic), and the
//     armed look is taken by operation id for this turn only (takeArmedLook) — no replay, swap or later reuse;
//   · the workspace the look was asked on is bound; a route change before capture cancels it (noteLookSurface).
import type { TaiSessionMode } from '../sessionProtocol';
import { NativeCallError } from '../nativeClient';
import { screenTargets } from './vision';
import {
  captureLook, confirmLook, ensureVisionReady, lookCameras, lookOperationCurrent, lookOperationSignal, lookState, requestLook, setLookPhase, showCapture, takeArmedLook,
  type ArmedLook, type LookCapture, type LookSource,
} from './look';

/** Where an owner turn came from, set by the transport that produced it. */
export type TaiTurnOrigin = 'typed' | 'active-speech' | 'ambient-wake';
export const AMBIENT_LOOK_CONFIRM_MS = 8000;

// ── the one retained approval: ambient-originated look requests ───────────────────────────────────────────────────
export interface LookConsentRequest { id: number; heard: string; source: LookSource; expiresAt: number }
let pending: (LookConsentRequest & { resolve: (allowed: boolean) => void }) | null = null;
let consentSeq = 0;
const consentListeners = new Set<() => void>();
const notifyConsent = () => { for (const f of consentListeners) f(); };
export const lookConsentRequest = (): LookConsentRequest | null => pending && { id: pending.id, heard: pending.heard, source: pending.source, expiresAt: pending.expiresAt };
export const subscribeLookConsent = (f: () => void) => { consentListeners.add(f); return () => { consentListeners.delete(f); }; };
/** The owner's Allow / Cancel. Only the request currently shown can be answered. */
export function answerLookConsent(id: number, allowed: boolean): boolean {
  if (!pending || pending.id !== id) return false;
  const p = pending; pending = null; notifyConsent(); p.resolve(allowed); return true;
}
/** Ask the owner to confirm an ambient look; resolves false on Cancel, timeout (fail-closed), abort or a newer request. */
export function confirmAmbientLook(heard: string, source: LookSource, signal?: AbortSignal, ms = AMBIENT_LOOK_CONFIRM_MS): Promise<boolean> {
  if (pending) answerLookConsent(pending.id, false);
  return new Promise<boolean>(resolve => {
    const id = ++consentSeq;
    const done = (v: boolean) => { clearTimeout(timer); signal?.removeEventListener('abort', abort); resolve(v); };
    const abort = () => answerLookConsent(id, false);
    const timer = setTimeout(() => answerLookConsent(id, false), ms);
    pending = { id, heard: heard.slice(0, 120), source, expiresAt: Date.now() + ms, resolve: done };
    signal?.addEventListener('abort', abort, { once: true });
    notifyConsent();
    if (signal?.aborted) abort();
  });
}

// ── the owner's standing choice: save direct-look images with the conversation (local, quota-bound; off by default) ──
const RETAIN_KEY = 'locai.tai.lookRetain';
const retainListeners = new Set<() => void>();
export const lookRetainPreference = (): boolean => { try { return globalThis.localStorage?.getItem(RETAIN_KEY) === '1'; } catch { return false; } };
export function setLookRetainPreference(on: boolean) { try { if (on) localStorage.setItem(RETAIN_KEY, '1'); else localStorage.removeItem(RETAIN_KEY); } catch { /* a convenience */ } for (const f of retainListeners) f(); }
export const subscribeLookRetain = (f: () => void) => { retainListeners.add(f); return () => { retainListeners.delete(f); }; };

// ── target choice: TAI asks when there is no safe default ─────────────────────────────────────────────────────────
export interface LookTargetOption { id: string; label: string }
interface PendingChoice { source: LookSource; question: string | null; options: LookTargetOption[]; until: number }
let choice: PendingChoice | null = null;
export const LOOK_CHOICE_TTL_MS = 60_000;
export const lookChoicePending = () => !!choice && Date.now() < choice.until;
/** The owner's answer to "Which camera / screen?": an option, a cancellation, or null (not an answer). */
export function lookChoiceAnswer(text: string): { option: LookTargetOption; source: LookSource; question: string | null } | 'cancel' | null {
  if (!choice || Date.now() >= choice.until) { choice = null; return null; }
  const t = text.toLowerCase().replace(/^\s*(?:hey\s+)?tai\b[\s,.:!-]*/, '').trim();
  if (/^\W*(?:never ?mind|cancel|neither|no(?:pe| thanks)?|not now|forget it|stop)\W*$/.test(t)) { choice = null; return 'cancel'; }
  const ordinal = ['first', 'second', 'third', 'fourth'].findIndex(w => new RegExp(`\\b${w}\\b`).test(t));
  const digit = /\b([1-4])\b/.exec(t);
  const byLabel = choice.options.filter(o => o.label.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2).some(w => t.includes(w)));
  const option = byLabel.length === 1 ? byLabel[0] : ordinal >= 0 ? choice.options[ordinal] : digit ? choice.options[Number(digit[1]) - 1] : undefined;
  if (!option) return null;
  const c = choice; choice = null;
  return { option, source: c.source, question: c.question };
}
export const clearLookChoice = () => { choice = null; };

// ── the direct look ───────────────────────────────────────────────────────────────────────────────────────────────
export interface DirectLookDeps {
  cameras(): Promise<Array<{ id: string; label: string; kind?: string }>>;
  displays(): Promise<LookTargetOption[]>;
  ready(): Promise<unknown>;
  capture(o: { source: LookSource; deviceId?: string; target?: string; signal: AbortSignal }): Promise<LookCapture>;
  /** The launcher's slot binding (tests inject; production posts /tai/local/vision/confirm). */
  bind?: (imageRef: string, sha256: string) => Promise<{ ok: true; confirmed: true }>;
}
export const NATIVE_LOOK: DirectLookDeps = {
  cameras: lookCameras,
  displays: async () => (await screenTargets()).targets.filter(t => t.kind === 'display').map(t => ({ id: t.id, label: t.label })),
  ready: ensureVisionReady,
  capture: o => captureLook(o),
};
export type DirectLookResult = { kind: 'look'; look: ArmedLook } | { kind: 'reply'; text: string; reason: string };
const REFUSED = new Set(['consent', 'policy', 'refused', 'permission', 'denied', 'vision-not-ready', 'unsupported-model']);
const say = (text: string, reason: string): DirectLookResult => ({ kind: 'reply', text, reason });

/**
 * Run one owner-requested look and return it ARMED for this turn (or the truthful sentence TAI says instead).
 * `target` is set when the owner already chose (an answer to "Which screen?").
 */
export async function directLook(o: { source: LookSource; question: string | null; origin: TaiTurnOrigin | undefined; heard: string; mode?: TaiSessionMode; signal?: AbortSignal; deps?: DirectLookDeps; target?: LookTargetOption }): Promise<DirectLookResult> {
  const deps = o.deps ?? NATIVE_LOOK;
  const what = o.source === 'camera' ? 'camera' : 'screen';
  if (o.origin !== 'typed' && o.origin !== 'active-speech') {
    // Ambient audio can be the TV, another person or a mis-hearing: one visible, cancelable confirmation, fail-closed.
    const allowed = await confirmAmbientLook(o.heard, o.source, o.signal);
    if (!allowed) return say(`I didn't look at your ${what}. Nothing was captured.`, 'Ambient look request not confirmed (cancelled or expired); nothing captured.');
  }
  const operationId = requestLook(o.source, o.question, { direct: true });
  const current = () => lookOperationCurrent(operationId);
  const gone = () => say(`I stopped before looking: the ${what} I was asked about changed or the look was cancelled. Nothing was captured.`, 'Direct look cancelled before capture (surface change, cancel or newer request).');
  setLookPhase('selecting', { source: o.source }, operationId);
  let deviceId: string | undefined, target: string | undefined, targetLabel: string | undefined;
  try {
    if (o.target) { (o.source === 'camera' ? (deviceId = o.target.id) : (target = o.target.id)); targetLabel = o.target.label; }
    else if (o.source === 'camera') {
      const cams = await deps.cameras(); if (!current()) return gone();
      const builtIn = cams.filter(c => /built.?in|facetime/i.test(`${c.kind ?? ''} ${c.label}`));
      const pick = cams.length === 1 ? cams[0] : builtIn.length === 1 ? builtIn[0] : null;
      if (!cams.length) { setLookPhase('refused', { source: o.source, detail: 'No camera is available.' }, operationId); return say("I can't look: this Mac reported no camera. Nothing was captured.", 'No camera available.'); }
      if (!pick) return ask(cams.map(c => ({ id: c.id, label: c.label })));
      deviceId = pick.id; targetLabel = pick.label;
    } else {
      const displays = await deps.displays(); if (!current()) return gone();
      if (!displays.length) { setLookPhase('refused', { source: o.source, detail: 'No display is available.' }, operationId); return say("I can't look: no screen is available to capture. Nothing was captured.", 'No display available.'); }
      if (displays.length > 1) return ask(displays);
      target = displays[0].id; targetLabel = displays[0].label;
    }
    await deps.ready(); if (!current()) return gone();
    setLookPhase('capturing', { source: o.source }, operationId);
    const capture = await deps.capture({ source: o.source, signal: lookOperationSignal(), ...(deviceId ? { deviceId } : {}), ...(target ? { target } : {}) });
    if (!current() || !showCapture(capture, { targetLabel, operationId })) return gone();
    // The integrity check stays; only the manual click goes: hash of the exact bytes, bound by the launcher.
    const opts = { question: o.question ?? undefined, retain: lookRetainPreference() };
    await (deps.bind ? confirmLook(opts, deps.bind) : confirmLook(opts));
    const look = takeArmedLook(operationId);
    return look ? { kind: 'look', look } : gone();
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 200);
    if (current() && lookState().phase !== 'refused') setLookPhase(e instanceof NativeCallError && REFUSED.has(e.code) ? 'refused' : 'failed', { source: o.source, detail: msg }, operationId);
    if (!current() && (e as Error)?.name === 'AbortError') return gone();   // cancelled; integrity failures say why
    return say(`I couldn't look at your ${what}: ${msg} Nothing was shown to me.`, `Direct look failed before inference: ${msg}`);
  }
  function ask(options: LookTargetOption[]): DirectLookResult {
    choice = { source: o.source, question: o.question, options: options.slice(0, 4), until: Date.now() + LOOK_CHOICE_TTL_MS };
    setLookPhase('idle', {}, operationId);
    const names = choice.options.map((x, i) => `${['first', 'second', 'third', 'fourth'][i]}: ${x.label}`).join('; ');
    return say(`Which ${o.source === 'camera' ? 'camera' : 'screen'} should I look at? ${names}.`, `Several ${o.source === 'camera' ? 'cameras' : 'displays'} and no safe default: asked which. Nothing captured.`);
  }
}

/** Tests only. */
export function __resetDirectLookForTests() { if (pending) answerLookConsent(pending.id, false); pending = null; choice = null; consentListeners.clear(); }

// ── senses/lookDirect.ts (v6.8.5.3 Gate B) — conversation is the control ─────────────────────────────────────────────
//
// A deliberate owner request to look ("look at my screen, what's wrong?", "TAI, camera analysis") is the app-level
// authorization for ONE scoped capture and ONE local analysis on that same turn. The host runs it end to end; the
// retired "Show TAI this image" card is not shown for direct owner turns. Every security property of the v6.8.5.1/2 look
// survives, enforced here rather than by a click:
//   · origin is set by the host from the real transport, never inferred from text: `typed` and `active-speech` are
//     sufficient; `ambient-wake` (or an unknown origin) gets a short, visible, cancelable confirmation that expires
//     FAIL-CLOSED after 8 s;
//   · the source is explicit or clarified; several cameras / displays with no safe default → TIA asks which;
//   · native permissions and the per-use consent grant still apply (captureLook); denied/unavailable fails closed;
//   · one operation binds one source/target, one capture, its freshness, the exact bytes and this turn's inference:
//     the page recomputes the preview's SHA-256 and the launcher binds the slot to it (confirmLook, automatic), and the
//     armed look is taken by operation id for this turn only (takeArmedLook) — no replay, swap or later reuse;
//   · the workspace the look was asked on is bound; a route change before capture cancels it (noteLookSurface).
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import type { TaiSessionMode } from '../sessionProtocol';
import { NativeCallError, nativeInvoke } from '../nativeClient';
import { screenTargets } from './vision';
import {
  iphoneLookHint, captureLook, confirmLook, ensureVisionReady, lookCameras, lookOperationCurrent, lookOperationSignal, lookRequest, lookState, lookSurface, requestLook, setLookPhase, showCapture, takeArmedLook,
  type ArmedLook, type LookBrain, type LookCapture, type CaptureSource as LookSource, type LookSubject,
} from './look';

/** Where an owner turn came from, set by the transport that produced it. */
export type TaiTurnOrigin = 'typed' | 'active-speech' | 'ambient-wake' | 'ambient-follow-up';
export const AMBIENT_LOOK_CONFIRM_MS = 8000;

// ── the one retained approval: ambient-originated look requests ───────────────────────────────────────────────────
export interface LookConsentRequest { id: number; heard: string; source: LookSource; expiresAt: number; desk?: boolean }
let pending: (LookConsentRequest & { resolve: (allowed: boolean) => void }) | null = null;
let pendingRequest: LookConsentRequest | null = null;
let consentSeq = 0;
const consentListeners = new Set<() => void>();
const notifyConsent = () => { for (const f of consentListeners) f(); };
export const lookConsentRequest = (): LookConsentRequest | null => pendingRequest;
export const subscribeLookConsent = (f: () => void) => { consentListeners.add(f); return () => { consentListeners.delete(f); }; };
/** The owner's Allow / Cancel. Only the request currently shown can be answered. */
export function answerLookConsent(id: number, allowed: boolean): boolean {
  if (!pending || pending.id !== id) return false;
  const p = pending; pending = null; pendingRequest = null; notifyConsent(); p.resolve(allowed); return true;
}
/** Ask the owner to confirm an ambient look; resolves false on Cancel, timeout (fail-closed), abort or a newer request. */
export function confirmAmbientLook(heard: string, source: LookSource, signal?: AbortSignal, ms = AMBIENT_LOOK_CONFIRM_MS, desk = false): Promise<boolean> {
  if (pending) answerLookConsent(pending.id, false);
  return new Promise<boolean>(resolve => {
    const id = ++consentSeq;
    const done = (v: boolean) => { clearTimeout(timer); signal?.removeEventListener('abort', abort); resolve(v); };
    const abort = () => answerLookConsent(id, false);
    const timer = setTimeout(() => answerLookConsent(id, false), ms);
    // useSyncExternalStore requires stable public identity until this request changes. Never expose the resolver.
    pendingRequest = Object.freeze({ id, heard: heard.slice(0, 120), source, expiresAt: Date.now() + ms, ...(desk ? { desk: true } : {}) });
    pending = { ...pendingRequest, resolve: done };
    signal?.addEventListener('abort', abort, { once: true });
    notifyConsent();
    if (signal?.aborted) abort();
  });
}

// ── the owner's standing choice: save direct-look images with the conversation (local, quota-bound; off by default) ──
const RETAIN_KEY = 'locai.tai.lookRetain';
const retainListeners = new Set<() => void>();
export const lookRetainPreference = (): boolean => { try { return taiPrefGet(RETAIN_KEY) === '1'; } catch { return false; } };
export function setLookRetainPreference(on: boolean) { try { if (on) taiPrefSet(RETAIN_KEY, '1'); else taiPrefSet(RETAIN_KEY, null); } catch { /* a convenience */ } for (const f of retainListeners) f(); }
export const subscribeLookRetain = (f: () => void) => { retainListeners.add(f); return () => { retainListeners.delete(f); }; };

// ── the owner's preferred sources (v6.8.5.3 Gate E corrective) ─────────────────────────────────────────────────────
// An explicit owner choice in TAI Tuning › Diagnostics, never inferred from array order, a model or a device name. It only
// picks WHICH device a direct look uses; native permission and the per-use capture grant are unchanged and still apply.
// A preferred device that is not connected is never silently replaced: TIA asks.
export interface LookPreferredTarget { id: string; label: string }
/** v6.8.6.6 — `desk`: the camera a desk look uses when Desk View is not offered (for example a webcam pointed at the desk). */
export type LookPreferenceKind = LookSource | 'desk';
const PREFERRED_KEY: Record<LookPreferenceKind, string> = { camera: 'locai.tai.lookPreferredCamera', screen: 'locai.tai.lookPreferredDisplay', desk: 'locai.tai.lookPreferredDesk' };
const preferredListeners = new Set<() => void>();
const preferredCache: Partial<Record<LookPreferenceKind, { raw: string | null; value: LookPreferredTarget | null }>> = {};
export function lookPreferredTarget(source: LookPreferenceKind): LookPreferredTarget | null {
  let raw: string | null;
  try { raw = taiPrefGet(PREFERRED_KEY[source]) ?? null; } catch { return null; }
  const hit = preferredCache[source];
  if (hit && hit.raw === raw) return hit.value;   // stable identity for useSyncExternalStore
  let value: LookPreferredTarget | null = null;
  try { const v = raw ? JSON.parse(raw) : null; if (v && typeof v.id === 'string' && v.id && typeof v.label === 'string') value = { id: v.id.slice(0, 200), label: v.label.slice(0, 80) }; } catch { value = null; }
  preferredCache[source] = { raw, value };
  return value;
}
export function setLookPreferredTarget(source: LookPreferenceKind, target: LookPreferredTarget | null) {
  try { if (target) taiPrefSet(PREFERRED_KEY[source], JSON.stringify({ id: target.id, label: target.label })); else taiPrefSet(PREFERRED_KEY[source], null); } catch { /* a convenience */ }
  for (const f of preferredListeners) f();
}
export const subscribeLookPreferred = (f: () => void) => { preferredListeners.add(f); return () => { preferredListeners.delete(f); }; };

// ── target choice: TIA asks when there is no safe default ─────────────────────────────────────────────────────────
// v6.8.5.3 Gate E corrective: the pending choice keeps the ORIGINAL question bound to its request, session, workspace,
// origin and expiry. An unclear answer ("60" for "C960") never clears it and never becomes a general model turn: the host
// asks again. A valid answer runs exactly one look for the original question. A cancel, a new unrelated request, a stop,
// a newer look, a workspace change, a different session or the expiry ends it with nothing captured.
export interface LookTargetOption { id: string; label: string; /** v6.8.8.2 R4: the device's kind (built-in, continuity, desk-view…), for its spoken name */ kind?: string }
interface PendingChoice { source: LookSource; subject: LookSubject; question: string | null; options: LookTargetOption[]; until: number; operationId: number; sessionId: string | null; surface: string | null; origin: TaiTurnOrigin | undefined; unclear: number }
let choice: PendingChoice | null = null;
export const LOOK_CHOICE_TTL_MS = 60_000;
/** Unclear answers TIA asks about before it gives up (nothing captured). */
export const LOOK_CHOICE_MAX_UNCLEAR = 3;
type Lapse = 'expired' | 'cancelled' | 'moved';
function lapseOf(c: PendingChoice): Lapse | null {
  if (Date.now() >= c.until) return 'expired';
  if (!lookOperationCurrent(c.operationId)) return 'cancelled';          // stop, session end, mode change, Discard, newer look
  if (lookSurface() !== c.surface) return 'moved';
  return null;
}
const sameSession = (c: PendingChoice, sessionId: string | undefined) => c.sessionId === (sessionId ?? null);
/** Whether a choice is pending for this session (no side effects). */
export const lookChoicePending = (sessionId?: string) => !!choice && sameSession(choice, sessionId) && !lapseOf(choice);
export const clearLookChoice = () => { choice = null; };

// Words that never identify one device on their own ("camera feed" must not guess the iPhone).
const GENERIC = new Set(['camera', 'cameras', 'cam', 'webcam', 'screen', 'screens', 'display', 'displays', 'monitor', 'feed', 'video', 'hd', 'the', 'my', 'built', 'in', 'builtin', 'device', 'usb', 'external', 'this', 'that', 'default', 'main', 'phone', 'mac', 'studio', 'retina', 'continuity', 'smartcam', 'pro']);
const FILLER = new Set(['the', 'a', 'an', 'please', 'use', 'pick', 'choose', 'take', 'go', 'with', 'i', 'mean', 'meant', 'want', 'it', 'its', 's', 'is', 'that', 'um', 'uh', 'umm', 'ok', 'okay', 'select', 'let', 'lets', 'try', 'number', 'option', 'tai', 'hey', 'say', 'said', 'thanks', 'thank', 'you']);
const CARDINAL: Record<string, number> = { one: 0, two: 1, three: 2, four: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
const ORDINAL_INDEX: Record<string, number> = { first: 0, second: 1, third: 2, fourth: 3, '1st': 0, '2nd': 1, '3rd': 2, '4th': 3 };
const tokensOf = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** Distinctive label words per option: not generic, not shared with another option, at least two characters. */
function distinctive(options: readonly LookTargetOption[]): string[][] {
  const words = options.map(o => [...new Set(tokensOf(o.label).filter(w => w.length >= 2 && !GENERIC.has(w)))]);
  return words.map((ws, i) => ws.filter(w => !words.some((other, j) => j !== i && other.includes(w))));
}
/**
 * Which option an answer names, if exactly one. Pure. Ordinals ("second", "number two", "2"), a distinctive label word
 * ("the eMeet", "C960", "e meet", "iPhone") or, with one option, a yes. Partial words ("60") and generic words
 * ("camera feed") identify nothing; an ordinal and a label that disagree identify nothing.
 */
export function parseLookTarget(text: string, options: readonly LookTargetOption[]): number | null {
  const tokens = tokensOf(text);
  if (!tokens.length || !options.length) return null;
  const said = new Set(tokens);
  for (let i = 0; i + 1 < tokens.length; i++) said.add(tokens[i] + tokens[i + 1]);   // "e meet" → emeet, "c 960" → c960
  const picks = new Set<number>();
  distinctive(withAliases(options)).forEach((ws, i) => { if (ws.some(w => said.has(w))) picks.add(i); });
  const ordinals = tokens.filter(w => w in ORDINAL_INDEX).map(w => ORDINAL_INDEX[w]);
  ordinals.forEach(i => picks.add(i));
  tokens.forEach((w, i) => { if ((w === 'number' || w === 'option' || w === 'camera' || w === 'screen' || w === 'display') && tokens[i + 1] in CARDINAL) picks.add(CARDINAL[tokens[i + 1]]); });
  let rest = tokens.filter(w => !FILLER.has(w) && !GENERIC.has(w));
  if (ordinals.length) rest = rest.filter(w => w !== 'one');                       // "the second one"
  if (rest.length === 1 && rest[0] in CARDINAL) picks.add(CARDINAL[rest[0]]);
  if (options.length === 1 && /^\W*(?:yes|yeah|yep|yup|sure|ok(?:ay)?|go ahead|do it|use it|please)\b/i.test(text.trim())) picks.add(0);
  // v6.8.6 Gate F: the "camera or its screen?" question for the iPhone — "the screen" / "mirroring" or "the camera".
  if (!picks.size && options.some(o => o.id.startsWith('screen:')) && options.some(o => o.id.startsWith('camera:'))) {
    const kind = said.has('screen') || said.has('mirroring') || said.has('mirror') ? 'screen:' : said.has('camera') || said.has('cam') ? 'camera:' : null;
    const of = kind ? options.map((o, i) => o.id.startsWith(kind) ? i : -1).filter(i => i >= 0) : [];
    if (of.length === 1) picks.add(of[0]);
  }
  // v6.8.8.2 R4: "the tyPhone camera" when the iPhone camera and Desk View share "tyPhone": the one option whose every
  // distinctive-or-shared label word was said (and no other's) is meant.
  if (!picks.size) { const full = fullyNamed(said, options); if (full !== null) picks.add(full); }
  // v6.8.8.2 Gate F (F3.1): his answer naming a device by its sound or spelling ("the Thai phone").
  if (!picks.size && options.length > 1) { const bySound = namedBySound(text, options); if (bySound !== null) picks.add(bySound); }
  if (picks.size !== 1) return null;
  const [i] = picks;
  return i < options.length ? i : null;
}
/** v6.8.8.2 R4: the iPhone camera answers to "iPhone" whatever Ty named his phone (its label is "tyPhone Camera"). */
const withAliases = (options: readonly LookTargetOption[]) => options.map(o => (o.kind === 'continuity' ? { ...o, label: `${o.label} iphone` } : o));
/** Label words that can name a device: not generic, two letters or more. */
const nameWords = (o: LookTargetOption) => [...new Set(tokensOf(o.label).filter(w => w.length >= 2 && !GENERIC.has(w)))];
function fullyNamed(said: ReadonlySet<string>, options: readonly LookTargetOption[]): number | null {
  const hits = options.map((o, i) => { const ws = nameWords(o); return ws.length && ws.every(w => said.has(w)) ? i : -1; }).filter(i => i >= 0);
  return hits.length === 1 ? hits[0] : null;
}
/* v6.8.8.2 Gate F (F3.1, Ty's tai-mwxomm98-gvze7s: "Now what am I holding? Use the tyPhone camera" heard as "Thai phone").
   Cause: the device was matched by exact label words only, so "thai phone" (and its joined "thaiphone") named nothing and
   she asked which camera. A heard word, or two adjacent heard words joined, now also names a device when it SOUNDS like
   one of that device's own distinctive label words (soundKey: a consonant skeleton) or is spelt nearly like it (at least
   80% the same letters, by edit distance). Only the device list's own names are compared; no list of misspellings. */
/** A word's sound: its first letter, then its consonants with common spellings of one sound folded (ph→f, th→t, ck/c/q→k,
 *  z→s), vowels, y, h and w dropped, doubles collapsed. "thaiphone" and "typhone" both give "tfn". Pure. */
export function soundKey(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z]/g, '').replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/[cq]/g, 'k').replace(/z/g, 's');
  if (!w) return '';
  const rest = w.slice(1).replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
  return (w[0] + rest).replace(/(.)\1+/g, '$1');
}
/** How alike two spellings are: 1 − edit distance / the longer length. Pure. */
export function spellingLikeness(a: string, b: string): number {
  if (!a || !b) return 0;
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return 1 - prev[n]! / Math.max(m, n);
}
export const NAME_LIKENESS = 0.8;
/** Does a heard word (or joined pair) sound or spell like a device's own label word? Both at least four letters. */
const soundsLike = (heard: string, name: string) => heard.length >= 4 && name.length >= 4 && !/\d/.test(name)
  && ((soundKey(heard).length >= 3 && soundKey(heard) === soundKey(name)) || spellingLikeness(heard, name) >= NAME_LIKENESS);
/** The one option a heard text names by sound or spelling (its distinctive words), or null. Pure. */
export function namedBySound(text: string, options: readonly LookTargetOption[]): number | null {
  const tokens = tokensOf(text).filter(w => !FILLER.has(w));
  const heard = new Set(tokens.filter(w => !GENERIC.has(w)));
  for (let i = 0; i + 1 < tokens.length; i++) heard.add(tokens[i] + tokens[i + 1]);
  const picks = new Set<number>();
  distinctive(withAliases(options)).forEach((ws, i) => { if (ws.some(w => [...heard].some(h => soundsLike(h, w)))) picks.add(i); });
  return picks.size === 1 ? [...picks][0]! : null;
}
/** v6.8.8.2 R4 (Ty's r1: "What am I holding? You can use the tyPhone camera"): the device named in the request itself, by
 *  its label words only (never an ordinal or a number, which a question can hold for other reasons). Gate F (F3.1): or by
 *  the sound or spelling of its own name (namedBySound). Pure. */
export function namedInRequest(text: string, options: readonly LookTargetOption[]): number | null {
  const tokens = tokensOf(text);
  if (!tokens.length || options.length < 2) return null;
  const said = new Set(tokens);
  for (let i = 0; i + 1 < tokens.length; i++) said.add(tokens[i] + tokens[i + 1]);
  const picks = new Set<number>();
  const d = distinctive(withAliases(options));
  d.forEach((ws, i) => { if (ws.some(w => said.has(w))) picks.add(i); });
  if (!picks.size) { const full = fullyNamed(said, options); if (full !== null) picks.add(full); }
  if (!picks.size) { const bySound = namedBySound(text, options); if (bySound !== null) picks.add(bySound); }
  return picks.size === 1 ? [...picks][0] : null;
}
/* v6.8.8.2 Gate F (F3.3, the same session: the next "What am I holding?" asked which camera again). Cause: a chosen camera
   was used for one look and forgotten (resolveLookChoice clears the choice; only the Settings preference persists). The
   camera he chose or named in this conversation is now kept for it, per source, and used while it is still connected, until
   he names another. A new conversation starts without it. */
const conversationPick = new Map<string, { source: LookSource; id: string; label: string }>();
const pickKey = (sessionId: string | undefined, source: LookSource) => `${sessionId ?? 'none'}|${source}`;
export function rememberConversationPick(sessionId: string | undefined, source: LookSource, o: { id: string; label: string }) {
  if (!sessionId) return;
  conversationPick.set(pickKey(sessionId, source), { source, id: o.id, label: o.label });
  if (conversationPick.size > 20) conversationPick.delete(conversationPick.keys().next().value!);
}
export const conversationPickOf = (sessionId: string | undefined, source: LookSource) => (sessionId ? conversationPick.get(pickKey(sessionId, source)) ?? null : null);
export const forgetConversationPicksForTests = () => conversationPick.clear();
/** v6.8.8.2 R4: how she says a device out loud: "the Emeet webcam", "your iPhone", "Desk View", "the built-in camera".
 *  No model numbers (any word with a digit) and no all-capitals spelling. Pure. */
export function spokenDeviceName(o: LookTargetOption, source: LookSource = 'camera'): string {
  if (o.id.startsWith('screen:')) return 'its screen in iPhone Mirroring';   // the phone question's screen option
  if (o.id.startsWith('camera:') && o.kind === 'continuity') return "your iPhone's camera";
  if (source === 'camera') {
    if (o.kind === 'desk-view' || /\bdesk\s*view\b/i.test(o.label)) return 'Desk View';
    if (o.kind === 'continuity') return 'your iPhone';
    if (/^built.?in$/i.test(o.kind ?? '')) return 'the built-in camera';
  }
  if (source === 'screen') return `the ${o.label.split(/\s+/).filter(w => w && !/\d/.test(w)).join(' ') || 'screen'}`;   // a display's own name
  const words = o.label.split(/\s+/).filter(w => w && !/\d/.test(w) && !/^(?:camera|webcam|smartcam|cam|hd|usb|device|display|monitor|screen)$/i.test(w))
    .map(w => (w.length > 3 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
  const kindWord = source === 'camera' ? (/webcam|smartcam|cam\b/i.test(o.label) ? 'webcam' : 'camera') : 'screen';
  return words.length ? `the ${words.slice(0, 2).join(' ')} ${kindWord}` : `the ${kindWord}`;
}
/** The options as she says them; a name two options share falls back to their labels without model numbers. */
export function spokenOptions(options: readonly LookTargetOption[], source: LookSource): string[] {
  const names = options.map(o => spokenDeviceName(o, source));
  return names.map((n, i) => (names.filter(x => x === n).length > 1 ? `the ${options[i]!.label.replace(/\S*\d\S*/g, '').replace(/\s+/g, ' ').trim() || n}` : n));
}

/* v6.8.8.2 R4: while "Which camera?" is pending, his reply goes to the look reader: the rules above first, then Apple's
   on-device model reads it (noise around an answer, a longer sentence). Typed choice, nothing leaves this Mac. */
export type LookChoiceRead = number | 'cancel' | 'other';
export type LookChoiceReader = (reply: string, options: readonly LookTargetOption[], source: LookSource, signal?: AbortSignal) => Promise<LookChoiceRead | null>;
export const LOOK_CHOICE_READ_MS = 3000;
const READ_CHOICES = ['first', 'second', 'third', 'fourth'] as const;
export const LOOK_CHOICE_READ_INSTRUCTIONS = 'TIA asked Ty which device to look through, and listed the options. Read his reply. Choose the option he picked, even when other words, noise or a half-heard word are around it. cancel: he does not want her to look. other: his reply is not an answer to the question at all (a new request or question).';
export const appleLookChoiceReader: LookChoiceReader = async (reply, options, source, signal) => {
  const n = Math.min(options.length, READ_CHOICES.length);
  const listed = options.slice(0, n).map((o, i) => `${READ_CHOICES[i]}: ${spokenDeviceName(o, source)} (${o.label})`).join('; ');
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', {
    prompt: `The options: ${listed}.\nTy's reply: "${reply.replace(/\s+/g, ' ').trim().slice(0, 300)}"`, instructions: LOOK_CHOICE_READ_INSTRUCTIONS,
    schema: { name: 'look_choice', fields: [{ name: 'choice', kind: 'enum', choices: [...READ_CHOICES.slice(0, n), 'cancel', 'other'], description: 'The option his reply picks, cancel, or other.' }] }, temperature: 0,
  }, { signal, deadlineMs: LOOK_CHOICE_READ_MS, trace: false });
  const v = result.values?.choice;
  const i = (READ_CHOICES as readonly unknown[]).indexOf(v);
  return i >= 0 && i < n ? i : v === 'cancel' ? 'cancel' : v === 'other' ? 'other' : null;
};
const CANCEL = /^\W*(?:never ?mind|cancel(?: that| it)?|neither(?: one)?|no(?:pe| thanks| thank you)?|not now|forget it|stop|don'?t(?: bother)?|skip it)\W*$/;
/** A turn that is clearly not an answer to "Which camera?": a new look request, a long turn, or a new question. */
function newIntent(text: string): boolean {
  const n = tokensOf(text).length;
  if (lookRequest(text)) return true;
  if (n > 8) return true;
  return n >= 3 && /^\W*(?:what|who|why|how|when|where|can|could|would|will|is|are|do|does|did|tell|explain|write|remind|play|set|open|search|find)\b/.test(text);
}
export type LookChoiceTurn =
  | { kind: 'none' }
  | { kind: 'new-intent' }
  | { kind: 'cancel' }
  | { kind: 'lapsed'; why: Lapse; source: LookSource }
  | { kind: 'unclear'; heard: string; source: LookSource; options: LookTargetOption[]; attempt: number; gaveUp: boolean }
  | { kind: 'chosen'; option: LookTargetOption; source: LookSource; question: string | null; origin: TaiTurnOrigin | undefined; subject?: LookSubject };
const stripWake = (text: string) => text.replace(/^\s*(?:hey\s+|ok(?:ay)?\s+)?tai\b[\s,.:!-]*/i, '').trim();
/**
 * The owner's turn while TIA waits for "Which camera / screen?". Consumes the choice on a pick, cancel, lapse, give-up
 * or new intent; keeps it (with the original question) on an unclear answer.
 */
export function resolveLookChoice(text: string, sessionId?: string): LookChoiceTurn {
  const c = choice;
  if (!c) return { kind: 'none' };
  if (!sameSession(c, sessionId)) { choice = null; return { kind: 'none' }; }   // another session's question never carries over
  const t = stripWake(text), lower = t.toLowerCase();
  const lapse = lapseOf(c);
  const picked = parseLookTarget(t, c.options);
  if (lapse) { choice = null; return newIntent(t) && picked === null ? { kind: 'new-intent' } : { kind: 'lapsed', why: lapse, source: c.source }; }
  if (CANCEL.test(lower)) { choice = null; return { kind: 'cancel' }; }
  if (picked !== null) { choice = null; return { kind: 'chosen', option: c.options[picked], source: c.source, question: c.question, origin: c.origin, ...(c.subject ? { subject: c.subject } : {}) }; }
  if (newIntent(t)) { choice = null; return { kind: 'new-intent' }; }
  c.unclear++;
  const gaveUp = c.unclear >= LOOK_CHOICE_MAX_UNCLEAR;
  if (gaveUp) choice = null;
  return { kind: 'unclear', heard: t.replace(/\s+/g, ' ').slice(0, 60), source: c.source, options: c.options, attempt: c.unclear, gaveUp };
}
/** v6.8.8.2 R4: the pending choice read with the model when the rules cannot settle it (unclear, or a longer turn that
 *  might be a new request). The rules' pick, cancel and lapse are as before; the model's answer is said in `read`. A
 *  reader that is unavailable or slow leaves the rules' verdict. */
export async function readLookChoice(text: string, sessionId: string | undefined, reader: LookChoiceReader | null, signal?: AbortSignal): Promise<LookChoiceTurn & { read?: 'rules' | 'model' }> {
  const c = choice;
  if (!c || !reader || !sameSession(c, sessionId) || lapseOf(c)) return resolveLookChoice(text, sessionId);
  const t = stripWake(text);
  if (parseLookTarget(t, c.options) !== null || CANCEL.test(t.toLowerCase())) return { ...resolveLookChoice(text, sessionId), read: 'rules' };
  const r = await reader(t, c.options, c.source, signal).catch(() => null);
  if (choice !== c) return { kind: 'none' };   // replaced or ended meanwhile
  if (typeof r === 'number' && r < c.options.length) { choice = null; return { kind: 'chosen', option: c.options[r]!, source: c.source, question: c.question, origin: c.origin, ...(c.subject ? { subject: c.subject } : {}), read: 'model' }; }
  if (r === 'cancel') { choice = null; return { kind: 'cancel', read: 'model' }; }
  if (r === 'other') { choice = null; return { kind: 'new-intent', read: 'model' }; }
  return resolveLookChoice(text, sessionId);
}
/**
 * Routing (hybrid brain, conductor): does this turn belong to the pending choice? An answer, an unclear answer or a
 * cancel does; a lapsed choice answered by a pick does (TIA says it lapsed). A new unrelated request ends the choice
 * here, so it never resurfaces later, and is routed as an ordinary turn.
 */
export function lookChoiceOwnsTurn(text: string, sessionId?: string): boolean {
  const c = choice;
  if (!c) return false;
  if (!sameSession(c, sessionId)) { choice = null; return false; }
  const t = stripWake(text);
  if (parseLookTarget(t, c.options) !== null || CANCEL.test(t.toLowerCase())) return true;
  if (lapseOf(c)) { choice = null; return false; }
  // v6.8.8.2 R4: an answer with noise around it, or a longer turn, goes to the look reader (readLookChoice): the model
  // reads whether it picks a device or is a new request. Only a new look request leaves the choice here.
  if (lookRequest(t)) { choice = null; return false; }
  return true;
}
const optionList = (options: readonly LookTargetOption[], source: LookSource = 'camera') => {
  const names = spokenOptions(options, source);   // v6.8.8.2 R4: as she says them
  return names.length <= 2 ? names.join(' or ') : `${names.slice(0, -1).join(', ')}, or ${names.at(-1)}`;
};
/** The host's sentence for an unclear answer: what it heard, the original options, and how to answer. */
export function lookChoiceClarification(r: Extract<LookChoiceTurn, { kind: 'unclear' }>): string {
  const what = r.source === 'camera' ? 'camera' : 'screen';
  if (r.gaveUp) return `I still couldn't tell which ${what} you meant, so I didn't look. Nothing was captured. Ask me again whenever you're ready.`;
  const heard = r.heard ? `I heard “${r.heard.replace(/[.!?]+$/, '')}.”` : "I didn't catch that.";
  return r.options.length > 1 ? `${heard} Did you mean ${optionList(r.options, r.source)}? Or say cancel.` : `${heard} Should I use ${optionList(r.options, r.source)}? Or say cancel.`;
}
export function lookChoiceLapsedText(why: Lapse, source: LookSource): string {
  const what = source === 'camera' ? 'camera' : 'screen';
  const reason = why === 'expired' ? 'timed out' : why === 'moved' ? 'ended when the workspace changed' : 'was cancelled';
  return `My question about which ${what} to use ${reason}, so I didn't look. Nothing was captured. Ask me again and I'll pick up from there.`;
}

// ── the direct look ───────────────────────────────────────────────────────────────────────────────────────────────
export interface DirectLookDeps {
  cameras(): Promise<Array<{ id: string; label: string; kind?: string }>>;
  displays(): Promise<LookTargetOption[]>;
  /** v6.8.6 Gate F — named window targets (iPhone Mirroring). Optional: absent means none. */
  namedWindows?(): Promise<Array<LookTargetOption & { named: string }>>;
  ready(): Promise<unknown>;
  capture(o: { source: LookSource; deviceId?: string; target?: string; signal: AbortSignal; for?: LookBrain; /** Gate F (F3.2): let the camera settle a few frames first */ warm?: boolean }): Promise<LookCapture>;
  /** The launcher's slot binding (tests inject; production posts /tai/local/vision/confirm). */
  bind?: (imageRef: string, sha256: string) => Promise<{ ok: true; confirmed: true }>;
}
export const NATIVE_LOOK: DirectLookDeps = {
  cameras: lookCameras,
  displays: async () => (await screenTargets()).targets.filter(t => t.kind === 'display').map(t => ({ id: t.id, label: t.label })),
  namedWindows: async () => (await screenTargets()).targets.filter(t => t.kind === 'window' && t.named).map(t => ({ id: t.id, label: t.label, named: t.named! })),
  ready: ensureVisionReady,
  capture: o => captureLook(o),
};
export type DirectLookResult = { kind: 'look'; look: ArmedLook } | { kind: 'reply'; text: string; reason: string };
/** v6.8.8.2 Gate F (F3.2): the bound on the warmed second capture of an empty frame. */
export const LOOK_WARM_RETRY_MS = 6000;
/** An empty or all-dark frame, from LocAI Senses' own measures: almost no spread of brightness (the smoke test's "almost
 *  uniform", under 4), a mean under 8 of 255 (black), or a content box with no area. Unknown measures are not empty. Pure. */
export function blankCapture(c: Pick<LookCapture, 'meanLuminance' | 'luminanceSpread' | 'geometry'>): boolean {
  const g = c.geometry;
  const box = g && [g.contentX0, g.contentY0, g.contentX1, g.contentY1].every(v => typeof v === 'number') ? (g.contentX1! - g.contentX0!) * (g.contentY1! - g.contentY0!) : null;
  return (typeof c.luminanceSpread === 'number' && c.luminanceSpread < 4) || (typeof c.meanLuminance === 'number' && c.meanLuminance < 8) || box === 0;
}
const blankWhy = (c: Pick<LookCapture, 'meanLuminance' | 'luminanceSpread' | 'geometry'>) => `mean ${c.meanLuminance ?? '?'}, spread ${c.luminanceSpread ?? '?'}, box ${c.geometry ? [c.geometry.contentX0, c.geometry.contentY0, c.geometry.contentX1, c.geometry.contentY1].join(',') : '?'}`;
const REFUSED = new Set(['consent', 'policy', 'refused', 'permission', 'denied', 'vision-not-ready', 'unsupported-model']);
const say = (text: string, reason: string): DirectLookResult => ({ kind: 'reply', text, reason });

/**
 * Run one owner-requested look and return it ARMED for this turn (or the truthful sentence TIA says instead).
 * `target` is set when the owner already chose (an answer to "Which screen?"); it is revalidated before capture.
 */
export async function directLook(o: { source: LookSource; question: string | null; origin: TaiTurnOrigin | undefined; heard: string; mode?: TaiSessionMode; signal?: AbortSignal; deps?: DirectLookDeps; target?: LookTargetOption; sessionId?: string; confirmed?: boolean; subject?: LookSubject;
  /** v6.8.8.2 R1: the brain that will receive the picture. Qwen's vision check runs only when it is Qwen (or unnamed). */
  brain?: LookBrain }): Promise<DirectLookResult> {
  const deps = o.deps ?? NATIVE_LOOK;
  // v6.8.6 Gate F: "look at my phone" may mean the iPhone's camera or its screen in iPhone Mirroring. A chosen option
  // from that question carries its own source ("screen:" ids).
  if (o.target?.id.startsWith('screen:')) return directLook({ ...o, source: 'screen', target: { id: o.target.id.slice(7), label: o.target.label } });
  if (o.target?.id.startsWith('camera:')) return directLook({ ...o, source: 'camera', target: { id: o.target.id.slice(7), label: o.target.label } });   // (each once: the ids lose their prefix)
  // Corrective round 2: a look ordered for the desk (subject) is a desk look whatever the words were: Desk View or Ty's
  // chosen desk camera, never another camera.
  const hint = o.target ? null : (iphoneLookHint(o.heard) ?? (o.source === 'camera' && o.subject === 'desk' ? 'desk' : null));
  // v6.8.6.6 — a desk look ("TAI, look at my desk", "what's on my desk?") is a camera look with its own visual state.
  const subject: LookSubject = o.source === 'camera' && (hint === 'desk' || o.subject === 'desk') ? 'desk' : null;
  const what = hint === 'phone' ? 'phone' : subject === 'desk' ? 'desk' : o.source === 'camera' ? 'camera' : 'screen';
  if (o.origin !== 'typed' && o.origin !== 'active-speech' && !o.confirmed) {
    // Ambient audio can be the TV, another person or a mis-hearing: one visible, cancelable confirmation, fail-closed.
    const allowed = await confirmAmbientLook(o.heard, o.source, o.signal, AMBIENT_LOOK_CONFIRM_MS, subject === 'desk');
    if (!allowed) return say(`I didn't look at your ${what}. Nothing was captured.`, 'Ambient look request not confirmed (cancelled or expired); nothing captured.');
  }
  const operationId = requestLook(o.source, o.question, { direct: true, subject });
  const current = () => lookOperationCurrent(operationId);
  const gone = () => say(`I stopped before looking: the ${what} I was asked about changed or the look was cancelled. Nothing was captured.`, 'Direct look cancelled before capture (surface change, cancel or newer request).');
  setLookPhase('selecting', { source: o.source }, operationId);
  let deviceId: string | undefined, target: string | undefined, targetLabel: string | undefined;
  try {
    // Every look lists what is connected now: an owner's earlier answer or preference is revalidated, never assumed.
    let available: Array<LookTargetOption & { kind?: string }> = o.source === 'camera' ? await deps.cameras() : await deps.displays();
    if (!current()) return gone();
    // An answer naming a window (iPhone Mirroring) is revalidated against the named windows on screen now.
    if (o.source === 'screen' && o.target?.id.startsWith('window-')) available = [...available, ...(await deps.namedWindows?.() ?? [])];
    if (hint) {
      let phoneCams = o.source === 'camera' ? available.filter(c => hint === 'desk' ? c.kind === 'desk-view' : c.kind === 'continuity' || c.kind === 'desk-view') : [];
      const mirror = hint === 'desk' ? [] : (await deps.namedWindows?.() ?? []).filter(w => w.named === 'iphone-mirroring');
      if (!current()) return gone();
      if (hint === 'desk' && !phoneCams.length) {
        // v6.8.6.6 — Desk View first; otherwise the owner's chosen desk camera. Never a silent substitute for either.
        const desk = lookPreferredTarget('desk'), deskCam = desk ? available.find(c => c.id === desk.id) : undefined;
        if (deskCam) phoneCams = [deskCam];
        else if (desk) { setLookPhase('refused', { source: 'camera', detail: 'Desk camera not connected.' }, operationId); return say(`Desk View isn't offered right now and your desk camera, ${desk.label}, isn't connected, so I didn't switch to another camera. Nothing was captured.`, 'Desk look: Desk View not offered and the preferred desk camera is missing; nothing captured.'); }
        else { setLookPhase('refused', { source: 'camera', detail: 'Desk View is not offered.' }, operationId); return say("Desk View isn't offered right now: your iPhone needs to be near this Mac, locked, with Continuity Camera on. You can also choose a desk camera in TIA Tuning. Nothing was captured.", 'Desk View requested but not offered and no desk camera chosen; nothing captured.'); }
      }
      if (hint === 'mirroring' && !mirror.length) { setLookPhase('refused', { source: 'screen', detail: 'iPhone Mirroring is not open.' }, operationId); return say("iPhone Mirroring isn't open on this Mac, so I didn't look. Open it and ask again. Nothing was captured.", 'iPhone Mirroring requested but its window was not found; nothing captured.'); }
      if (hint === 'phone') {
        const options = [...phoneCams.map(c => ({ id: `camera:${c.id}`, label: c.label, ...(c.kind ? { kind: c.kind } : {}) })), ...mirror.map(w => ({ id: `screen:${w.id}`, label: w.label }))];
        if (!options.length) { setLookPhase('refused', { source: o.source, detail: 'No iPhone source.' }, operationId); return say("I don't see your iPhone's camera or iPhone Mirroring right now. Nothing was captured.", 'Phone look requested; no Continuity Camera, Desk View or iPhone Mirroring available.'); }
        // v6.8.8.2 Gate F (F3.1, F3.3): the one he named in this breath (by sound too), else the one chosen in this conversation.
        if (options.length > 1) {
          const named = namedInRequest(o.heard, options), kept = conversationPickOf(o.sessionId, 'camera');
          const chosen = named !== null ? options[named]! : kept ? options.find(x => x.id === `camera:${kept.id}`) ?? null : null;
          if (chosen) { setLookPhase('idle', {}, operationId); return directLook({ ...o, target: chosen, confirmed: true }); }
          return ask(options, undefined, 'Phone look: both the iPhone camera and iPhone Mirroring are available; asked which. Nothing captured.');
        }
        setLookPhase('idle', {}, operationId);
        return directLook({ ...o, target: options[0], confirmed: true });   // the owner already confirmed this turn (ambient)
      }
      available = hint === 'mirroring' ? mirror : phoneCams;
    }
    if (!available.length) {
      setLookPhase('refused', { source: o.source, detail: `No ${o.source === 'camera' ? 'camera' : 'display'} is available.` }, operationId);
      return say(o.source === 'camera' ? "I can't look: this Mac reported no camera. Nothing was captured." : "I can't look: no screen is available to capture. Nothing was captured.", `No ${o.source === 'camera' ? 'camera' : 'display'} available.`);
    }
    const preferred = hint ? null : lookPreferredTarget(o.source);
    let pick: LookTargetOption | null = null;
    if (o.target) {
      pick = available.find(x => x.id === o.target!.id) ?? null;
      if (!pick) return ask(available, `The ${o.target.label} isn't available any more, so I didn't look.`, 'Chosen target disappeared before capture: asked again. Nothing captured.');
    } else if (preferred) {
      // The owner's explicit preference is the safe default; a missing one is never silently replaced.
      pick = available.find(x => x.id === preferred.id) ?? null;
      if (!pick) return ask(available, `Your preferred ${what}, ${preferred.label}, isn't available right now, so I didn't switch to another one.`, `Preferred ${what} unavailable: asked instead of substituting. Nothing captured.`);
    } else if (available.length === 1) pick = available[0];
    else if (o.source === 'camera') {
      // Gate B's one safe default: exactly one camera the system reports as built in (device type, not its name).
      const builtIn = available.filter(c => /^built.?in$/i.test(c.kind ?? ''));
      pick = builtIn.length === 1 ? builtIn[0] : null;
    }
    // v6.8.8.2 R4: a device he named in the same breath is used rather than asked about (Gate F: by its sound too), and it
    // replaces the one kept for this conversation. Gate F (F3.3): else the one chosen earlier in this conversation.
    let namedNow = false;
    if (!o.target) {
      const named = available.length > 1 ? namedInRequest(o.heard, available) : null;
      if (named !== null) { pick = available[named]!; namedNow = true; }
      else if (!preferred && available.length > 1) { const kept = conversationPickOf(o.sessionId, o.source); const k = kept ? available.find(x => x.id === kept.id) : undefined; if (k) pick = k; }
    }
    if (!pick) return ask(available);
    if (o.target || namedNow) rememberConversationPick(o.sessionId, o.source, pick);   // his choice, or the one he named
    if (o.source === 'camera') deviceId = pick.id; else target = pick.id;
    targetLabel = pick.label;
    // v6.8.8.2 R1: Qwen's vision check only when Qwen will look; the private cloud and Apple on device never wait on it.
    if ((o.brain ?? 'qwen') === 'qwen') { await deps.ready(); if (!current()) return gone(); }
    setLookPhase('capturing', { source: o.source }, operationId);
    let capture = await deps.capture({ source: o.source, signal: lookOperationSignal(), ...(deviceId ? { deviceId } : {}), ...(target ? { target } : {}), ...(o.brain ? { for: o.brain } : {}) });
    /* v6.8.8.2 Gate F (F3.2, Ty's first tyPhone capture: black, content box 0,0,0,0, 4.2 s). Cause: LocAI Senses keeps the
       FIRST frame a camera delivers (CameraSource.still, frames: 1), and a Continuity camera's first frames after it
       opens are often dark (ObjectLiftModule skips them for that reason); nothing checked the frame before it was sent.
       An empty or all-dark camera frame is now taken again once, with the camera warmed (a few frames let pass first),
       within LOOK_WARM_RETRY_MS; nothing is sent until a frame has content. Only if the second is also empty does she
       say so, and nothing is sent. */
    if (o.source === 'camera' && blankCapture(capture)) {
      if (!current()) return gone();
      const bound = AbortSignal.any([lookOperationSignal(), AbortSignal.timeout(LOOK_WARM_RETRY_MS)]);
      const again = await deps.capture({ source: o.source, signal: bound, warm: true, ...(deviceId ? { deviceId } : {}), ...(o.brain ? { for: o.brain } : {}) }).catch(() => null);
      if (!current()) return gone();
      if (!again || blankCapture(again)) {
        setLookPhase('refused', { source: o.source, detail: 'The camera gave only an empty or dark picture.' }, operationId);
        const spoken = spokenDeviceName({ id: `camera:${deviceId ?? ''}`, label: targetLabel ?? 'camera', ...(pick.kind ? { kind: pick.kind } : {}) }, 'camera');
        const name = /^(?:the|your) /i.test(spoken) ? spoken : `the ${spoken}`;
        return say(`${name[0]!.toUpperCase()}${name.slice(1)} gave me only a dark, empty picture, twice, so I didn't send anything. Check it's awake and pointed at you, then ask again.`,
          `Camera frame empty or all dark (${blankWhy(capture)}); taken again warmed: ${again ? `still empty (${blankWhy(again)})` : 'no second frame'}. Nothing sent.`);
      }
      capture = again;
    }
    if (!current() || !showCapture(capture, { targetLabel, operationId })) return gone();
    // The integrity check stays; only the manual click goes: hash of the exact bytes, bound by the launcher.
    const opts = { question: o.question ?? undefined, retain: lookRetainPreference() };
    await (deps.bind ? confirmLook(opts, deps.bind) : confirmLook(opts));
    const look = takeArmedLook(operationId);
    return look ? { kind: 'look', look: o.brain ? { ...look, brain: o.brain } : look } : gone();
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 200);
    if (current() && lookState().phase !== 'refused') setLookPhase(e instanceof NativeCallError && REFUSED.has(e.code) ? 'refused' : 'failed', { source: o.source, detail: msg }, operationId);
    if (!current() && (e as Error)?.name === 'AbortError') return gone();   // cancelled; integrity failures say why
    return say(`I couldn't look at your ${what}: ${msg} Nothing was shown to me.`, `Direct look failed before inference: ${msg}`);
  }
  function ask(all: LookTargetOption[], lead?: string, reason?: string): DirectLookResult {
    const options = all.slice(0, 4).map(x => ({ id: x.id, label: x.label, ...((x as { kind?: string }).kind ? { kind: (x as { kind?: string }).kind } : {}) }));
    // Bound to this look operation: a stop, session end, Discard or newer look replaces it and ends the choice.
    choice = { source: o.source, subject, question: o.question, options, until: Date.now() + LOOK_CHOICE_TTL_MS, operationId, sessionId: o.sessionId ?? null, surface: lookSurface(), origin: o.origin, unclear: 0 };
    setLookPhase('idle', {}, operationId);
    // v6.8.8.2 R4 (Ty): the options said as she would say them ("the Emeet webcam, your iPhone, or Desk View?"), never
    // "first: …; second: …" or model numbers. Ordinals and labels still answer it (parseLookTarget).
    const spoken = spokenOptions(options, o.source);
    const names = spoken.length <= 2 ? spoken.join(' or ') : `${spoken.slice(0, -1).join(', ')}, or ${spoken.at(-1)}`;
    const q = options.length === 1 ? `Should I use ${spoken[0]}?` : what === 'phone' ? `${names[0]!.toUpperCase()}${names.slice(1)}?` : `Which ${what === 'desk' ? 'camera' : what}: ${names}?`;
    return say(lead ? `${lead} ${q}` : q, reason ?? `Several ${o.source === 'camera' ? 'cameras' : 'displays'} and no owner preference: asked which. Nothing captured.`);
  }
}

/** Tests only. */
export function __resetDirectLookForTests() { if (pending) answerLookConsent(pending.id, false); pending = null; pendingRequest = null; choice = null; consentListeners.clear(); for (const k of Object.keys(preferredCache)) delete preferredCache[k as LookSource]; conversationPick.clear(); }

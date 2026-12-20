// ── brains/deepChoice.ts (v6.8.8.7 session 2, Gate D2) — the depth chart: who answers when the private cloud cannot ──
// Ty (planner, 12-07): when Apple's private cloud cannot answer (at its limit, not running, or an error before any word),
// Cloud Pro answers if it can; if not, she tells him and he chooses: try again, or Qwen (and, from session 3, the paid
// brain). Apple's on-device model no longer takes deep turns (Gate D3).
//   · The standing choice, in Abilities as pills: "Ask me", "Cloud Pro, then ask" (default), "Cloud Pro, then Qwen".
//   · The offer: when she asks him, his question waits here with the choices that are real now (Try again only when the
//     private cloud is not at its limit: while it is, LocAI sends it nothing until its wait has passed). The pills beside
//     the composer (TaiDeepChoice.tsx) show it; pressing one sends his question again, marked with his pick, and the
//     hybrid brain hands that one message straight to the deep seat (the errand pill's pattern). Nothing reads his words
//     to decide it.
// v6.8.8.8 session 9 (Track 2, P1): "Ask Cloud Pro" beside the composer, at any time. It is not an offer's resend: pressing it
//   marks his next message (the errand pill's pattern), the hybrid brain takes the mark once as his pick, and the deep seat
//   hands that message to Cloud Pro (deepSeat.ts). The message after goes back. Pressing it again takes the mark back.
// v6.8.8.8 session 10 (Track 2, P1, P2; Ty 12-13): the pill is gone from the composer. He asks for Cloud Pro in his own
//   words, said or typed: "Ask Cloud Pro, …" or "Use Cloud Pro …" (askedBrainOf below). The brain is matched against LocAI's
//   own brain table (ASKABLE_BRAINS: Cloud Pro in this build) by the one name rule (scripts/tai-native/music-library.mjs
//   nameFold), as the router's "ask Qwen" rule is, and the hybrid brain takes it as his pick for that one turn: nothing
//   is added to the on-device reader's tools, and no model reads his words to decide it. "Ask Cloud Pro." with nothing
//   after it marks his next message (armCloudPro), as the pill did.
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { seatedName } from '../localModels';   // v6.8.8.9 s6 (0b.6): the seat's name
import { nameFold } from '../../../../scripts/tai-native/music-library.mjs';
import { DEEP_BRAIN_LABEL } from './deepBrainNames';

export type DeepFallback = 'ask' | 'cloud-pro-ask' | 'cloud-pro-qwen';
export const DEEP_FALLBACK_KEY = 'locai:tai:deep-fallback:v1';
export const DEFAULT_DEEP_FALLBACK: DeepFallback = 'cloud-pro-ask';
export const DEEP_FALLBACK_OPTIONS: ReadonlyArray<{ value: DeepFallback; label: string }> = Object.freeze([
  { value: 'ask', label: 'Ask me' }, { value: 'cloud-pro-ask', label: 'Cloud Pro, then ask' }, { value: 'cloud-pro-qwen', get label() { return `Cloud Pro, then ${seatedName()}`; } }]);
const FALLBACKS = new Set<string>(DEEP_FALLBACK_OPTIONS.map(o => o.value));

let revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a listener never breaks the chart */ } } };
export const subscribeDeepChoice = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const deepChoiceRevision = () => revision;

/** The standing choice. Anything unreadable reads the default. */
export function loadDeepFallback(): DeepFallback {
  try { const v = taiPrefGet(DEEP_FALLBACK_KEY); return v && FALLBACKS.has(v) ? v as DeepFallback : DEFAULT_DEEP_FALLBACK; } catch { return DEFAULT_DEEP_FALLBACK; }
}
export function saveDeepFallback(v: DeepFallback): void {
  if (!FALLBACKS.has(v)) return;
  try { taiPrefSet(DEEP_FALLBACK_KEY, v); } catch { /* the earlier choice stands */ }
  changed();
}

/* ── the offer, and his pick ── */
/** v6.8.8.7 s3 (L1.3): `paid`: he pressed "Ask" with the paid model's name. */
export type DeepPick = 'retry' | 'qwen' | 'paid' | /** v6.8.8.8 s9 (P1): Ask Cloud Pro, for his next message */ 'cloud-pro';
export interface DeepOffer { text: string; retry: boolean; until: number | null; at: number; /** L1.3: the paid model he may ask instead (its name), when one is ready */ paid?: string | null }
/** An offer, and a pick, last ten minutes (the errand pill's mark does too). */
export const DEEP_OFFER_MS = 10 * 60_000;
let offer: DeepOffer | null = null, pick: { pick: DeepPick; at: number } | null = null;
let host: { resend: (text: string) => unknown } | null = null;

/** The deep seat asks him: his question, and whether Try again is a real choice now. */
export function offerDeepChoice(o: { text: string; retry: boolean; until?: number | null; paid?: string | null }, now = Date.now()): void { offer = { text: o.text, retry: o.retry, until: o.until ?? null, at: now, ...(o.paid ? { paid: o.paid } : {}) }; changed(); }
export function currentDeepOffer(now = Date.now()): DeepOffer | null {
  if (offer && now - offer.at >= DEEP_OFFER_MS) { offer = null; }
  if (offer && offer.until != null && !offer.retry && now >= offer.until) return { ...offer, retry: true };   // its wait passed: trying again is real now
  return offer;
}
export function clearDeepOffer(): void { if (offer) { offer = null; changed(); } }
/** The app host: how a pressed pill sends his question again (the composer's typed turn). */
export function registerDeepChoiceHost(h: { resend: (text: string) => unknown } | null): void { host = h; }
/** He pressed a pill: his question goes again, marked for the deep seat with his pick. False when there is nothing to send. */
export function pickDeep(p: DeepPick, now = Date.now()): boolean {
  const o = currentDeepOffer(now);
  if (!o || !host || (p === 'retry' && !o.retry) || (p === 'paid' && !o.paid)) return false;
  pick = { pick: p, at: now }; offer = null; changed();
  void Promise.resolve().then(() => host?.resend(o.text)).catch(() => undefined);
  return true;
}
/** P1: his next message goes to Cloud Pro, once (s10: he said "Ask Cloud Pro." with nothing after it); off takes the mark
 *  back. Nothing is sent now. */
export function armCloudPro(on: boolean, now = Date.now()): void {
  if (on) pick = { pick: 'cloud-pro', at: now }; else if (pick?.pick === 'cloud-pro') pick = null;
  changed();
}
/* ── s10 (P2): a brain he asks for by name ── */
/** LocAI's own table of the brains he may ask for by name for one turn, and the pick each is. Cloud Pro in this build. */
export const ASKABLE_BRAINS: ReadonlyArray<{ pick: Extract<DeepPick, 'cloud-pro'>; name: string }> = Object.freeze([{ pick: 'cloud-pro', name: DEEP_BRAIN_LABEL['cloud-pro'] }]);
/** The words that address a brain, first in his sentence (the router's "ask Qwen" rule has the same two). */
const ASKING = new Set(['ask', 'use']);
const WORD = /[\p{L}\p{N}'\u2019&]+/gu;
/** A brain's name is at most this many of his words ("the Cloud Pro" is three). */
const NAME_MAX_WORDS = 4;
export interface AskedBrain { pick: Extract<DeepPick, 'cloud-pro'>; name: string; /** his words after the brain's name (the address taken off); '' when there are none */ question: string }
/** s10 (P2): his sentence begins "Ask" or "Use" and then names a brain of ASKABLE_BRAINS, by the one name rule (nameFold:
 *  "Cloud Pro", "cloud pro", "CloudPro" and "the Cloud Pro" are one name). The question is his words after the name, with
 *  the marks right after it taken off ("Ask Cloud Pro, why …?" asks "why …?"). Null for any other sentence. Pure. */
export function askedBrainOf(said: string): AskedBrain | null {
  const words = [...String(said ?? '').matchAll(WORD)];
  if (words.length < 2 || !ASKING.has(nameFold(words[0]![0]))) return null;
  for (const b of ASKABLE_BRAINS) {
    const key = nameFold(b.name), from = words[1]!.index!;
    for (let i = 1; i < words.length && i <= NAME_MAX_WORDS; i++) {
      const end = words[i]!.index! + words[i]![0].length;
      if (nameFold(said.slice(from, end)) !== key) continue;
      return { pick: b.pick, name: b.name, question: said.slice(end).replace(/^[\s,.:;!?\-\u2013\u2014]+/u, '').trim() };
    }
  }
  return null;
}
/** s10 (P2): her line when he asked a brain by name with nothing after it; his next message goes to it. Pure. */
export const askWhatLine = (name: string) => `What would you like to ask ${name}?`;
/** The hybrid brain's read: his pick, once, for the message the pill sent (then it is gone). */
export function takeDeepPick(now = Date.now()): DeepPick | null {
  const p = pick && now - pick.at < DEEP_OFFER_MS ? pick.pick : null;
  if (pick) { pick = null; changed(); }
  return p;
}
export function resetDeepChoiceForTests(): void { offer = null; pick = null; host = null; revision = 0; }

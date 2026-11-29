// ── floor/finishRule.ts (v6.8.7.4 D1.3) — knowing when Ty has finished ──
//
// LocAI Voice closes a spoken turn after its own silence (Ty's tuned partial- and final-turn delays, 1.6 s and 0.9 s by
// default; scripts/tai-native/Voice/BargeIn.swift `result` → `closeTurn`). When the words so far already make a complete
// request (`completeRequest`, router/conversation.ts), LocAI closes the turn itself after a short silence instead. Ty's
// tuned values are the maximum: the short silence is never longer than either of his delays, and when his value is
// already shorter it is kept. Anything else keeps LocAI Voice's own close, unchanged.
import { completeRequest } from '../router/conversation';

/** The short silence after a complete request. */
export const COMPLETE_REQUEST_SILENCE_MS = 350;
/** LocAI Voice's defaults (VoiceTurnEngine.Tuning), used until the voice reports Ty's values. */
export const DEFAULT_CLOSE_DELAYS = { partialTurnDelayMs: 1600, finalTurnDelayMs: 900 } as const;
export interface CloseDelays { partialTurnDelayMs: number; finalTurnDelayMs: number }

/** The silence after which LocAI closes a turn whose words so far are `text`; null when the default close applies. */
/** Checkpoint A (C2): `completeRequest` needs five words, so "What's this?" (Ty's desk question, two words) never closed
 *  early and waited his full 2.2 s. A short question that points at something and lacks nothing is complete too:
 *  "what's this", "what is that", "who is that", "what are these", "where does this go". Two to six words, opens with a
 *  question word, names its subject with this/that/these/those/it. */
export function shortPointingQuestion(text: string): boolean {
  const t = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const n = t ? t.split(' ').length : 0;
  if (n < 2 || n > 6) return false;
  return /^(what|what's|whats|who|who's|whos|which|where|where's|wheres)\b/.test(t) && /\b(this|that|these|those|it)\b/.test(t);
}
/** The words so far lack nothing: LocAI may close the turn after the short silence. */
export const closesEarly = (text: string): boolean => completeRequest(text) || shortPointingQuestion(text);

export function finishSilenceMs(text: string, tuned: CloseDelays = DEFAULT_CLOSE_DELAYS): number | null {
  if (!closesEarly(text)) return null;
  const caps = [tuned.partialTurnDelayMs, tuned.finalTurnDelayMs].filter(n => Number.isFinite(n) && n > 0);
  return Math.min(COMPLETE_REQUEST_SILENCE_MS, ...caps);
}

/** Corrective round 3 (K1, Ty's decision 2026-11-16): LocAI's own early close is OFF for now. In Ty's session
 *  tai-mwjxxavm-p1504q LocAI closed "What is that?" after 350 ms while LocAI Voice kept the same turn open, so what he said
 *  next arrived as revisions of a turn already answered and was dropped. Turns close on Ty's tuned delays (LocAI Voice's
 *  own close). The rule above is kept, switched off; `setEarlyClose` turns it back on (tests of the rule itself). */
let earlyCloseOn = false;
export const earlyCloseEnabled = (): boolean => earlyCloseOn;
export function setEarlyClose(on: boolean): void { earlyCloseOn = on; }

const normWord = (t: string) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9']+/g, '').replace(/'/g, '');
/** K1: the words of `revised` that come after everything already answered (`answered`), as written; '' when the revision
 *  adds no words (a re-recognition of the same request). The answered words are found as a common start; when the
 *  recognizer re-heard one of them differently ("what is" → "what's"), the last answered word marks where the new words
 *  begin; failing both, the count of answered words does. */
export function wordsBeyond(answered: string, revised: string): string {
  const a = answered.split(/\s+/).map(normWord).filter(Boolean);
  const tokens = revised.trim().split(/\s+/).filter(t => normWord(t)), r = tokens.map(normWord);
  if (!a.length || r.length <= a.length - 1) return '';
  let k = 0; while (k < a.length && k < r.length && a[k] === r[k]) k++;
  let cut = a.length;
  if (k < a.length) {
    const last = a[a.length - 1];
    const at = r.lastIndexOf(last, Math.min(r.length - 1, a.length + 1));
    cut = at >= Math.max(0, a.length - 3) ? at + 1 : a.length;
  }
  return cut < tokens.length ? tokens.slice(cut).join(' ') : '';
}

/** v6.8.8.4 A3 (Ty's tai-mx2bw3w7: "…Oh is Oh is thati…"): how many of `next`'s first words repeat the last words of
 *  `before` (the recognizer re-reporting the tail it already gave, in front of what is new); 0 when none do. Pure. */
export function repeatsTail(before: string, next: string): number {
  const b = before.split(/\s+/).map(normWord).filter(Boolean), n = next.split(/\s+/).map(normWord).filter(Boolean);
  for (let k = Math.min(b.length, n.length); k > 0; k--) if (b.slice(-k).every((w, i) => w === n[i])) return k;
  return 0;
}
/** `text` without its first `k` words (as written). Pure. */
export function withoutFirstWords(text: string, k: number): string {
  const tokens = text.trim().split(/\s+/).filter(t => normWord(t));
  return tokens.slice(k).join(' ');
}
/** v6.8.8.2 F2 (Ty's tai-mwwhxzon-sfv0w7 u1): a late result whose words are all in the turn already answered, in the same
 *  order ("sure SM7B for recording vocals?" after "What do you think about the sure SM7B for recording vocals?"), says
 *  nothing new: it is absorbed, never a turn of its own. Pure. */
export function containedInAnswered(words: string, answered: string): boolean {
  const w = words.split(/\s+/).map(normWord).filter(Boolean), a = answered.split(/\s+/).map(normWord).filter(Boolean);
  if (!w.length) return true;
  let i = 0; for (const x of a) if (i < w.length && x === w[i]) i++;
  return i === w.length;
}
/** v6.8.8.2 F2 (Ty's tai-mwwhxzon-sfv0w7 u4 and u9). Cause: the recognizer's final was shorter than the partial before it and
 *  began part-way through it: he said "Does it need a lot of gain?" (the partial) and the final was "lot of gain."; "Give me
 *  a sec" became "me a second.". The final is the recognizer's word for the words it kept; the words it dropped from the
 *  front were already on screen. When a final has fewer words than its partial and its first two words (one, for a
 *  one-word final) are the partial's words from a later position, the partial's words before that position are put back
 *  in front of it. Otherwise null. Pure; no word list. */
export function keepLostBeginning(partial: string, final: string): string | null {
  const pTok = partial.trim().split(/\s+/).filter(t => normWord(t)), fTok = final.trim().split(/\s+/).filter(t => normWord(t));
  const p = pTok.map(normWord), f = fTok.map(normWord);
  if (!f.length || f.length >= p.length) return null;
  const need = Math.min(2, f.length);
  for (let k = 1; k + need <= p.length; k++) {
    let ok = true;
    for (let j = 0; j < need; j++) {
      const last = j === need - 1 && k + j === p.length - 1;   // a partial's last word may be cut short ("sec" for "second")
      if (!(p[k + j] === f[j] || (last && f[j]!.startsWith(p[k + j]!)))) { ok = false; break; }
    }
    if (ok) return `${pTok.slice(0, k).join(' ')} ${final.trim()}`;
  }
  return null;
}

// ── hostText.ts (v6.8.8.2 Gate C, C2) — text LocAI presented itself is never given back to a model as conversation ──
// Cause ("Stretch your legs", in replies on 11-06, 11-07, 11-09, 11-13, 11-17, 11-20 and 11-24): Ty's Automation reminder
// was queued for the next conversation (scripts/tai-standing triggers, keepSayForNext). triggers/nextConversation.ts put
// it before her reply as host text and took it out of the history again, but only through `presentedTexts`, a list that
// lived in that responder's memory. In a later conversation the carried history (memory/thread.ts, ids `carried:…`), and
// every summary made from the saved transcript (memory/observer.ts → the noticer's episode → the handover note), gave the
// reminder to the model as part of what was said. Nothing marked it as LocAI's own.
// Now the stored turn carries the mark (`route.host`, kept with the transcript), and every history path reads a turn
// through `modelText`: Apple's catch-up and the follow-up exchange (appleBrain.ts deliveredText), Qwen's history
// (qwenResponder.ts), the cloud prompt (cloudPrompt.ts), the carried thread (thread.ts), and the noticer, episode and
// handover note (observer.ts reads deliveredText). It reads a mark, never the words: no phrase list.
import type { TaiTurnV1, TaiTurnRoute } from './sessionProtocol';

/** What LocAI presented on an assistant turn: the whole reply, or its first `leadChars` characters (a reminder said before
 *  her answer). `kind` says what it was. */
export interface HostText { kind: 'reminder' | 'brief' | 'status' | 'locai'; whole?: boolean; leadChars?: number }

/** The route fact a presenter reports. Merged into the turn's route like any other fact. */
export const hostFact = (host: HostText): TaiTurnRoute => ({ host } as TaiTurnRoute);

const hostOf = (t: TaiTurnV1): HostText | null => (t.role === 'assistant' ? ((t.route as (TaiTurnRoute & { host?: HostText }) | undefined)?.host ?? null) : null);
export const isHostOnly = (t: TaiTurnV1): boolean => hostOf(t)?.whole === true;

/** An assistant turn's text with what LocAI presented taken out (the same for generated and heard text). */
export function withoutHost(text: string, host: HostText | null): string {
  if (!host) return text;
  if (host.whole) return '';
  const n = Number.isInteger(host.leadChars) && host.leadChars! > 0 ? host.leadChars! : 0;
  return n ? text.slice(n).trimStart() : text;
}

/** The turn as a model may read it: a host-only reply becomes empty; a reminder before her answer is dropped. User turns
 *  are unchanged. */
export function modelTurn<T extends TaiTurnV1>(t: T): T {
  const host = hostOf(t);
  if (!host || t.role !== 'assistant') return t;
  const generatedText = withoutHost(t.generatedText, host);
  const heard = t.heardText ?? '';
  // What was heard is cut the same way: a heard range shorter than the host lead heard none of her answer.
  const heardText = host.whole ? '' : heard.length > (host.leadChars ?? 0) ? withoutHost(heard, host) : '';
  return { ...t, generatedText, heardText };
}

/** A history as models may read it: host-only replies left out, host leads cut. */
export function modelHistory(turns: readonly TaiTurnV1[] | undefined): TaiTurnV1[] {
  return (turns ?? []).map(modelTurn).filter(t => t.role !== 'assistant' || !!t.generatedText.trim() || !!(t.heardText ?? '').trim());
}

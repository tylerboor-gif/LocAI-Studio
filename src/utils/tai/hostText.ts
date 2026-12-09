// ── hostText.ts (v6.8.8.2 Gate C, C2) — text LocAI presented itself is never given back to a model as conversation ──
// Cause ("Stretch your legs", in replies on 11-06, 11-07, 11-09, 11-13, 11-17, 11-20 and 11-24): Ty's Automation reminder
// was queued for the next conversation (scripts/tai-standing triggers, keepSayForNext). triggers/nextConversation.ts put
// it before her reply as host text and took it out of the history again, but only through `presentedTexts`, a list that
// lived in that responder's memory. In a later conversation the carried history (memory/thread.ts, ids `carried:…`), and
// every summary made from the saved transcript (memory/observer.ts → the noticer's episode → the handover note), gave the
// reminder to the model as part of what was said. Nothing marked it as LocAI's own.
// Now the stored turn carries the mark (`route.host`, kept with the transcript), and every history path reads a turn
// through `modelTurn`: Apple's catch-up and the follow-up exchange (appleBrain.ts deliveredText), Qwen's history
// (qwenResponder.ts), the cloud prompt (cloudPrompt.ts), the carried thread (thread.ts), and the noticer, episode and
// handover note (observer.ts reads deliveredText). It reads a mark, never the words: no phrase list.
import type { TaiTurnV1, TaiTurnRoute } from './sessionProtocol';

/** What LocAI presented on an assistant turn: the whole reply, or its first `leadChars` characters (a reminder said before
 *  her answer). `kind` says what it was. */
export type HostText = NonNullable<TaiTurnRoute['host']>;

/** The route fact a presenter reports. Merged into the turn's route like any other fact. */
export const hostFact = (host: HostText): TaiTurnRoute => ({ host } as TaiTurnRoute);   // no answeredBy: the reducer keeps the one reported

const hostOf = (t: TaiTurnV1): HostText | null => (t.role === 'assistant' ? t.route?.host ?? null : null);
export const isHostOnly = (t: TaiTurnV1): boolean => hostOf(t)?.whole === true;

const tailOf = (host: HostText) => (Number.isInteger(host.tailChars) && host.tailChars! > 0 ? host.tailChars! : 0);
/** An assistant turn's text with what LocAI presented taken out (the same for generated and heard text). v6.8.8.7 s5 (F9):
 *  and LocAI's line at its end (`tailChars`). */
export function withoutHost(text: string, host: HostText | null): string {
  if (!host) return text;
  if (host.whole) return '';
  const tail = tailOf(host);
  if (tail) return withoutHost(text.slice(0, Math.max(0, text.length - tail)).trimEnd(), { ...host, tailChars: 0 });
  const n = Number.isInteger(host.leadChars) && host.leadChars! > 0 ? host.leadChars! : 0;
  // v6.8.8.6 B5: LocAI's text may sit after her own bridge: only that span is cut. 6C (K2) retired the bridge; turns stored
  // from 12-05 to 12-07 still carry leadAt, so it is still read.
  const at = Number.isInteger(host.leadAt) && host.leadAt! > 0 ? host.leadAt! : 0;
  if (!n) return text;
  return at ? `${text.slice(0, at).trimEnd()} ${text.slice(at + n).trimStart()}`.trim() : text.slice(n).trimStart();
}
/** How much of a heard range is hers: the bridge before LocAI's span, and what follows it once the span was heard. */
function heardWithoutHost(heard: string, host: HostText): string {
  const n = host.leadChars ?? 0, at = host.leadAt ?? 0;
  if (heard.length <= at) return heard;
  return heard.length > at + n ? withoutHost(heard, host) : heard.slice(0, at).trimEnd();
}

/** The turn as a model may read it: a host-only reply becomes empty; a reminder before her answer is dropped. User turns
 *  are unchanged. */
export function modelTurn<T extends TaiTurnV1>(t: T): T {
  const host = hostOf(t);
  if (!host || t.role !== 'assistant') return t;
  const generatedText = withoutHost(t.generatedText ?? '', host);
  // F9: a heard range is a start of the reply: LocAI's line at the end is cut where it begins in the whole reply.
  const tail = tailOf(host), whole = t.generatedText ?? '';
  const heard = tail ? (t.heardText ?? '').slice(0, Math.max(0, whole.length - tail)).trimEnd() : t.heardText ?? '';
  // What was heard is cut the same way: a heard range shorter than the host lead heard none of her answer.
  const heardText = host.whole ? '' : heardWithoutHost(heard, tail ? { ...host, tailChars: 0 } : host);
  return { ...t, generatedText, heardText };
}

/** A history as models may read it: host-only replies left out, host leads cut. */
export function modelHistory(turns: readonly TaiTurnV1[] | undefined): TaiTurnV1[] {
  return (turns ?? []).map(modelTurn).filter(t => t.role !== 'assistant' || !!(t.generatedText ?? '').trim() || !!(t.heardText ?? '').trim());
}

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
import { PERSONA_RECORD } from './personaRecord';
import { commandToolCall, type MacCommand } from './mac/macCommand';
import { callFor } from './turn/spine';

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

/* v6.8.8.8 s3 (C6). Cause (Ty's turns after "Timer set for 30 seconds.", and session 1's D1, an errand started twice): a line
   LocAI said about something it did was held back from every model like any host line, so the next deep turn did not know
   a timer was set, a keep was made or an errand had started. Now such a line is given to the next deep turn as a fact
   marked as LocAI's, not as her words (qwenResponder.ts history). Which line it is comes from the turn's own record (a Mac
   command run, asked or declined; a keep; an errand started), never from its words; a line that only narrates ("Checking
   the schedule…") has no such record and stays held back. */
/** The host part of an assistant turn's text: the whole reply, its lead, or its tail. Pure. */
export function hostPart(text: string, host: HostText): string {
  /* v6.8.8.8 s5 (Gate H, found by the boundary test). Cause: on a paid turn LocAI says "<model> is answering." first (its own
     status lead, deepSeat.ts, `leadChars`), then the Mac command's line makes the turn wholly LocAI's (`whole`). The deed
     was the whole text, lead and all, so the next request gave the paid model LocAI's status line as her line. The deed is
     the text after that lead. */
  if (host.whole) {
    const n = Number.isInteger(host.leadChars) && host.leadChars! > 0 ? host.leadChars! : 0, at = Number.isInteger(host.leadAt) && host.leadAt! > 0 ? host.leadAt! : 0;
    return n ? `${text.slice(0, at)} ${text.slice(at + n)}`.trim() : text;
  }
  const tail = tailOf(host);
  if (tail) return text.slice(Math.max(0, text.length - tail)).trim();
  const n = Number.isInteger(host.leadChars) && host.leadChars! > 0 ? host.leadChars! : 0, at = Number.isInteger(host.leadAt) && host.leadAt! > 0 ? host.leadAt! : 0;
  return n ? text.slice(at, at + n).trim() : '';
}
const KEPT_OUTCOMES = new Set(['kept', 'corrected', 'already', 'not-kept']);
/** C6: LocAI's own line about what it did on this turn, by the turn's record, or null (bounded to 300 characters). Pure. */
export function hostDeed(t: TaiTurnV1): string | null {
  const host = hostOf(t);
  if (!host || t.role !== 'assistant') return null;
  const r = (t.route ?? {}) as TaiTurnRoute & { macCommand?: unknown; kept?: { outcome?: string }; errand?: { id?: string } };
  const did = !!r.macCommand || KEPT_OUTCOMES.has(String(r.kept?.outcome ?? '')) || !!r.errand?.id;
  if (!did) return null;
  const line = hostPart(t.generatedText ?? '', host).replace(/\s+/g, ' ').trim();
  return line ? line.slice(0, 300) : null;
}
/* v6.8.8.8 s4 (X1). Cause (Ty's turns of 12-11): C6's note, "[LocAI, not TIA, did this on that turn and said: …]", rode at
   the start of his next message, and the private cloud read it as something to do: after a timer set and a time-left,
   "Cancel the timer." made it set a timer and ask the time left again. What LocAI did is now given as her earlier tool call
   with its result (turn/deepHistory.ts), written as the tool the request offers; a request with no tools gets one plain
   past-tense line in that turn's own reply. */
/** X1: what LocAI did on an assistant turn as the calls she would have made, each with LocAI's line for it as the result,
 *  written as the tools this request offers; null when any cannot be (then the plain line). `asked`: his message on that
 *  turn (what a keep or an errand was asked with). Pure. */
export function deedCalls(t: TaiTurnV1, offered: ReadonlySet<string>, asked: string): Array<{ name: string; args: Record<string, unknown>; result: string }> | null {
  const line = hostDeed(t);
  if (!line) return null;
  const r = ((t.role === 'assistant' ? t.route : null) ?? {}) as TaiTurnRoute;
  if (r.macCommand) {
    const steps = r.macCommand.steps ?? [];
    if (!steps.length) return null;   // a turn recorded before X1: the plain line
    const out: Array<{ name: string; args: Record<string, unknown>; result: string }> = [];
    for (const s of steps) { const c = commandToolCall(s.cmd as unknown as MacCommand, offered); if (!c) return null; out.push({ ...c, result: deedResult(s.line || line, s.outcome) }); }
    return out;
  }
  const what = asked.replace(/\s+/g, ' ').trim();
  if (!what) return null;
  // v6.9.1 s1 (A1): an old turn's keep or errand is written as the tool offered today, whichever list was offered then.
  const call = KEPT_OUTCOMES.has(String(r.kept?.outcome ?? '')) ? callFor('remember', { fact: what.slice(0, 500) }, offered) : r.errand?.id ? callFor('start_errand', { request: what.slice(0, 300) }, offered) : null;
  return call ? [{ ...call, result: line }] : null;
}
/* v6.8.8.8 s6 (T1). Cause, at the request (Ty's conversation of 12-11 on the private cloud: the same named play asked twice;
   the second time no tool was called and she said the first turn's line word for word). The body the private cloud was
   sent for the second request held, for the first: his sentence; her call (on_this_mac, the play); its result, LocAI's line
   "Playing … in Music."; then that same line as her reply; then his same sentence again. The result was her spoken line in
   the present tense, so the history said the play was going on now and gave, for that very sentence, a finished answer in
   her voice; and nothing in the instructions said a request made again is a new one (the only "again" there tells her
   never to call remember again for something asked earlier). A model reading that continues the exchange it was shown: the
   line alone. The result is now what LocAI did on that turn, in the past, with what came of it, and the line he heard kept
   as LocAI's words; the tools rule says a request made again is new (turn/tools.ts TURN_TOOLS_RULE). A reply that is
   still one of those lines on a turn where nothing ran is not said as done (capabilities/actionTruth.ts). */
/** T1: an earlier command's result, as the next request carries it: done or not done on that turn, and LocAI's line. Pure. */
export const deedResult = (line: string, outcome: string) => `${outcome === 'done' ? 'Done' : 'Not done'} on that turn. LocAI told ${PERSONA_RECORD.boss.name} then: "${line}"`;
/** X1: what LocAI did, as one plain past-tense line in that turn's own reply, for a request that carries no tools. Pure. */
export const deedLine = (line: string) => `On that turn LocAI told ${PERSONA_RECORD.boss.name}: "${line}"`;

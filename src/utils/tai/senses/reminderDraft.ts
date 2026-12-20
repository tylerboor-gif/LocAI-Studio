// ── senses/reminderDraft.ts (v6.8.8.8 session 10, A2) — "remind me to …" as an exact draft, or what is missing; pure ──
// Moved whole from senses/reminderCreate.ts (v6.8.8.6 session 2, Gate B3; 2B's length from now; s8 X2's line) so the
// on-device command read (router/commandRead.ts) can ask whether his words make a reminder before it acts, without the
// dispatcher, the review or LocAI Senses. reminderCreate.ts re-exports what it exported before. Nothing here writes.
import { dayOf, timesOf, readOf, unclearLine } from './calendarDraft';
import { checkFields, type DraftFields, type FieldRefusal } from './draftFields';   // v6.8.8.9 s6 (Gate E)
import { sayDate } from '../dateWords';

const DAY = 86400000;
export const tidy = (t: string) => t.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
// v6.8.8.8 s7 Gate S: the one way she says a date (dateWords.ts); an all-day reminder has no time.
export const dueWords = (iso: string, allDay: boolean, now?: Date) => sayDate(iso, { time: !allDay, now });

/** The words Ty gave as the reminder itself: quoted, or after "remind me to" / "a reminder to", up to the time words. */
function titleOf(original: string, cut: readonly string[]): string | null {
  const q = /["“]([^"”]{2,200})["”]/.exec(original);
  if (q) return q[1].trim();
  const t = tidy(original);
  const m = /\bremind me to\s+(.+)/i.exec(t) ?? /\breminder\s+(?:to|for|about|called|titled|that says)\s+(.+)/i.exec(t);
  if (!m) return null;
  let phrase = m[1];
  // The time words Ty said end the title ("call the venue tomorrow at 3 pm" → "call the venue").
  for (const said of cut) { const i = phrase.toLowerCase().indexOf(said.toLowerCase()); if (i > 0) phrase = phrase.slice(0, i); }
  phrase = phrase.replace(/(?:\s+(?:on|at|by|for|this|next|in|to|my|the))+\s*$/i, '').replace(/\s+(?:on|to|in) (?:my|the) [\w ]{1,30} list\b.*$/i, '').replace(/[.,!?\s]+$/, '').trim();
  if (phrase.length < 2) return null;
  return (phrase[0].toUpperCase() + phrase.slice(1)).slice(0, 200);
}

/* v6.8.8.6 session 2B (Gate B2b item 8): "Remind me to stretch in one minute" gave Ty no reminder he could use: the draft
   read only a day and a clock time, so "in one minute", "in 20 minutes", "in an hour" stayed in the title and the reminder
   had no due time. A length of time from now is a due time: now plus that length, to the nearest minute (Reminders keeps
   minutes), and the card says the exact time it worked out and from when. */
/** The count words a length is said in (s10Z, F5b: also the timer's unit tuned in router/commandRead.ts; one table for both). */
export const COUNT_WORDS: Readonly<Record<string, number>> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90 };
/** "in 20 minutes", "in an hour", "in half an hour", "in an hour and a half", "in 2 hours 30 minutes": minutes from now, and
 *  the words said. Null when the text names no length of time. Pure. */
export function lengthFromNow(t: string): { minutes: number; said: string } | null {
  // "twenty five" and "twenty-five" alike: a tens word and a unit word add up.
  const n = (w: string): number | null => { if (/^\d{1,4}$/.test(w)) return Number(w); if (COUNT_WORDS[w] != null) return COUNT_WORDS[w]!; const [t, u] = w.split(/[-\s]+/); const tv = t ? COUNT_WORDS[t] : undefined, uv = u ? COUNT_WORDS[u] : undefined; return tv != null && uv != null && tv >= 20 && tv % 10 === 0 && uv < 10 ? tv + uv : null; };
  let m = /\bin\s+(?:about\s+)?half an hour\b/.exec(t);
  if (m) return { minutes: 30, said: m[0] };
  m = /\bin\s+(?:about\s+)?(a|an|one)\s+hour and a half\b/.exec(t);
  if (m) return { minutes: 90, said: m[0] };
  m = /\bin\s+(?:about\s+)?(\d{1,4}|[a-z]+(?:[-\s][a-z]+)?)\s*(hours?|hrs?|minutes?|mins?)\b(?:\s*(?:and\s+)?(\d{1,4}|[a-z]+(?:[-\s][a-z]+)?)\s*(minutes?|mins?)\b)?/.exec(t);
  if (!m) return null;
  const a = n(m[1]!), b = m[3] ? n(m[3]) : 0;
  if (a == null || b == null || a <= 0) return null;
  const minutes = (/^h/.test(m[2]!) ? a * 60 : a) + (m[3] ? b : 0);
  return minutes > 0 && minutes <= 60 * 24 * 7 ? { minutes, said: m[0] } : null;
}
const clockOf = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export type ReminderDraft =
  | { kind: 'draft'; title: string; due: Date | null; allDay: boolean; listName: string | null; /** a length of time from now, as worked out */ workedOut?: string; /** s6 (E1) */ refused?: FieldRefusal[] }
  | { kind: 'unclear'; missing: string[]; sentence: string; /** s10Z (F5a): what it did read (readOf: its title, day, time) */ read: string[]; /** s6 (E1) */ refused?: FieldRefusal[];
      /** v6.8.8.10 s1 (0.1): whether a day, a time or a length from now was read from his words; absent: yes */ when?: boolean };

/** The exact reminder Ty asked for, or what is missing. Never writes; never guesses AM/PM or the title. A day with no time
 *  is an all-day reminder; a time with no day is today (said back on the card), or asked about once it has passed. Pure. */
export function draftReminder(text: string, now = new Date(), fields?: DraftFields | null): ReminderDraft {
  const t = tidy(text).toLowerCase();
  // v6.8.8.9 s6 (E1, E2): the brain's fields first, each checked (draftFields.ts); empty or refused: read from his words.
  const f = checkFields(fields, text, now, { dayOf, timesOf, norm: (x: string) => tidy(x).toLowerCase() });
  const span = f.day || f.time ? null : lengthFromNow(t), day = span ? null : f.day ?? dayOf(t, now), times = span ? null : f.time ?? timesOf(t);
  const listName = /\b(?:on|to|in) (?:my|the) ([\w ]{1,30}?) list\b/i.exec(tidy(text))?.[1]?.trim() ?? null;
  const title = f.title ?? titleOf(text, [span?.said, day?.said, times?.said, listName ? `${listName} list` : undefined].filter((x): x is string => !!x));
  const extra = f.refused.length ? { refused: f.refused } : {};
  const missing: string[] = [];
  if (!title) missing.push('what the reminder should say');
  if (times?.start === 'ambiguous') missing.push('whether the time is AM or PM');
  // v6.8.8.8 s8 (X2): what she did read is said with what she needs.
  const read = readOf(title, span?.said ?? day?.said, times && times.start !== 'ambiguous' ? times.said : null);
  if (missing.length) return { kind: 'unclear', missing, read, sentence: unclearLine('I didn’t make a reminder yet', read, missing, '“Remind me to call the venue tomorrow at 3 PM.”'), when: !!(span || day || times), ...extra };
  if (span) {
    const due = new Date(Math.round((now.getTime() + span.minutes * 60_000) / 60_000) * 60_000);   // to the nearest minute (Reminders keeps minutes)
    return { kind: 'draft', title: title!, due, allDay: false, listName, workedOut: `${span.said.replace(/^in\s+/, 'in ')}, from ${clockOf(now)}: ${clockOf(due)}`, ...extra };
  }
  if (!day && !times) return { kind: 'draft', title: title!, due: null, allDay: false, listName, ...extra };
  const base = day?.day ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!times) {
    if (base.getTime() + DAY <= now.getTime()) return { kind: 'unclear', missing: ['a day that hasn’t passed'], read, sentence: 'I didn’t make a reminder: that day has already passed.' };
    return { kind: 'draft', title: title!, due: base, allDay: true, listName, ...extra };
  }
  const c = times.start as { h: number; m: number };
  const due = new Date(base.getFullYear(), base.getMonth(), base.getDate(), c.h, c.m);
  if (due.getTime() < now.getTime() - 60000) return { kind: 'unclear', missing: ['a time that hasn’t passed'], read, sentence: `I didn’t make a reminder: ${dueWords(due.toISOString(), false, now)} has already passed. Which day did you mean?` };
  if (due.getTime() - now.getTime() > 2 * 366 * DAY) return { kind: 'unclear', missing: ['a day within two years'], read, sentence: 'I didn’t make a reminder: that day is more than two years away. Please check the year.' };
  return { kind: 'draft', title: title!, due, allDay: false, listName, ...extra };
}


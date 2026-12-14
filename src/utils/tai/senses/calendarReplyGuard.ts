// ── senses/calendarReplyGuard.ts (v6.8.6.3 Gate B, audit A05 · KNOWN-DATE-01) — a calendar answer is held to the
// dates LocAI actually read ──────────────────────────────────────────────────────────────────────────────────────────
//
// For a recognized date question the host reads exactly the interval the owner named ([start, end), local days) and the
// brain answers from that read. This guard checks every date and weekday the answer states, sentence by sentence, before
// the sentence is shown or spoken:
//   - a weekday ("Monday") must be the weekday of a day inside the interval;
//   - a calendar date ("November 3", "Nov 3", "11/3", "the 3rd") must be a day inside the interval;
//   - a weekday written with a date ("Tuesday, November 3") must agree with that date;
//   - "today" / "tomorrow" / "yesterday" must name a day inside the interval;
//   - a sentence naming an event the read returned may only put it on that event's own day.
// On a mismatch the rest of the answer is replaced by LocAI's own sentence built from the read (no model), and the
// mismatch is recorded on the turn's route. Deterministic, local, model-free. Beyond year and month (calendarReplyContradicts).
import type { CalendarEvent } from './calendar';
import { sayDate, sayDateRange } from '../dateWords';

const DAY = 86400000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

export interface CalendarRead { start: Date; end: Date; events: readonly CalendarEvent[]; label?: string }
export interface GuardMismatch { sentence: string; problem: string }

/** The local days inside [start, end) (DST-safe: by calendar day, not by 24-hour steps). Bounded to 92 days. */
export function daysIn(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  for (let d = midnight(start); d.getTime() < end.getTime() && out.length < 92; d = addDays(d, 1)) out.push(d);
  return out;
}
/** The local day an event belongs to (an all-day event: its own day; a timed event: the day it starts). */
export const eventDay = (e: CalendarEvent) => midnight(new Date(e.start));

const MONTH_DAY = new RegExp(`\\b(${MONTHS.map(m => `${m}|${m.slice(0, 3)}`).join('|')})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi');
const DAY_MONTH = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS.map(m => `${m}|${m.slice(0, 3)}`).join('|')})\\b`, 'gi');
const SLASH = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g;
const NTH = /\bthe\s+(\d{1,2})(?:st|nd|rd|th)\b/gi;
const WEEKDAY_RE = new RegExp(`\\b(${WEEKDAYS.join('|')}|${WEEKDAYS.map(w => w.slice(0, 3)).join('|')})\\b`, 'gi');

/** Resolve a month/day to the nearest such date around the read (the read's year, or the next/previous one). */
function resolveMonthDay(month: number, day: number, around: Date): Date | null {
  const candidates = [-1, 0, 1].map(dy => new Date(around.getFullYear() + dy, month, day)).filter(d => d.getMonth() === month && d.getDate() === day);
  if (!candidates.length) return null;
  return candidates.sort((a, b) => Math.abs(a.getTime() - around.getTime()) - Math.abs(b.getTime() - around.getTime()))[0];
}

/** Every date a sentence names, with its position (weekday words are handled separately). */
function datesIn(sentence: string, read: CalendarRead): Array<{ at: number; text: string; date: Date | null }> {
  const out: Array<{ at: number; text: string; date: Date | null }> = [];
  const around = read.start;
  for (const m of sentence.matchAll(MONTH_DAY)) { const mo = MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3))); out.push({ at: m.index!, text: m[0], date: resolveMonthDay(mo, Number(m[2]), around) }); }
  for (const m of sentence.matchAll(DAY_MONTH)) { const mo = MONTHS.findIndex(x => x.startsWith(m[2].toLowerCase().slice(0, 3))); out.push({ at: m.index!, text: m[0], date: resolveMonthDay(mo, Number(m[1]), around) }); }
  for (const m of sentence.matchAll(SLASH)) {
    const mo = Number(m[1]) - 1, d = Number(m[2]);
    if (mo < 0 || mo > 11 || d < 1 || d > 31) continue;   // not a date (a ratio, a score…)
    out.push({ at: m.index!, text: m[0], date: m[3] ? new Date(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), mo, d) : resolveMonthDay(mo, d, around) });
  }
  for (const m of sentence.matchAll(NTH)) {
    if (out.some(o => Math.abs(o.at - m.index!) < 14)) continue;   // already part of "November 3rd"
    const d = Number(m[1]);
    const inside = daysIn(read.start, read.end).find(x => x.getDate() === d);
    out.push({ at: m.index!, text: m[0], date: inside ?? resolveMonthDay(read.start.getMonth(), d, around) });
  }
  return out;
}

/** Check one sentence against the read. Returns the problem in plain words, or null. */
export function checkSentence(sentence: string, read: CalendarRead, now = new Date()): string | null {
  const days = daysIn(read.start, read.end), inside = new Set(days.map(key));
  const weekdaysInside = new Set(days.map(d => d.getDay()));
  const today = midnight(now);
  const lower = sentence.toLowerCase().replace(/[’']/g, "'");
  for (const [word, d] of [['today', today], ['tonight', today], ['tomorrow', addDays(today, 1)], ['yesterday', addDays(today, -1)]] as const) {
    if (new RegExp(`\\b${word}\\b`).test(lower) && !new RegExp(`day after ${word}`).test(lower) && !inside.has(key(d))) return `it says “${word}”, but LocAI read ${read.label ?? 'other days'}`;
  }
  const dates = datesIn(sentence, read);
  for (const x of dates) {
    if (!x.date) return `it names ${x.text}, which is not a real date`;
    if (!inside.has(key(x.date))) return `it names ${x.text}, which is outside the days LocAI read`;
  }
  for (const m of sentence.matchAll(WEEKDAY_RE)) {
    const wd = WEEKDAYS.findIndex(w => w.startsWith(m[1].toLowerCase().slice(0, 3)));
    if (wd < 0) continue;
    if (/^(sat|sun|mon|tue|wed|thu|fri)$/i.test(m[1]) && !/^[A-Z]/.test(m[1])) continue;   // lower-case "sat", "sun" are words
    // A weekday written with a date must be that date's weekday.
    const near = dates.find(x => x.date && x.at > m.index! && x.at - m.index! <= m[0].length + 3);
    if (near?.date && near.date.getDay() !== wd) return `it calls ${near.text} a ${WEEKDAYS[wd][0].toUpperCase()}${WEEKDAYS[wd].slice(1)}, but it is a ${WEEKDAYS[near.date.getDay()][0].toUpperCase()}${WEEKDAYS[near.date.getDay()].slice(1)}`;
    if (!weekdaysInside.has(wd)) return `it says ${m[1]}, but none of the days LocAI read is a ${WEEKDAYS[wd][0].toUpperCase()}${WEEKDAYS[wd].slice(1)}`;
  }
  // An event the read returned, named in this sentence, may only be put on its own day.
  const ns = norm(sentence);
  for (const e of read.events) {
    const title = norm(e.title);
    if (title.length < 3 || !ns.includes(title)) continue;
    const own = eventDay(e);
    for (const x of dates) if (x.date && key(x.date) !== key(own)) return `it puts “${e.title}” on ${x.text}, but it is on ${sayDate(own, { now })}`;
    for (const m of sentence.matchAll(WEEKDAY_RE)) {
      const wd = WEEKDAYS.findIndex(w => w.startsWith(m[1].toLowerCase().slice(0, 3)));
      if (wd >= 0 && /^[A-Z]/.test(m[1]) && wd !== own.getDay()) return `it puts “${e.title}” on ${m[1]}, but it is on ${WEEKDAYS[own.getDay()][0].toUpperCase()}${WEEKDAYS[own.getDay()].slice(1)}`;
    }
    for (const [word, d] of [['today', today], ['tomorrow', addDays(today, 1)]] as const) if (new RegExp(`\\b${word}\\b`).test(lower) && key(d) !== key(own)) return `it puts “${e.title}” ${word}, but it is on ${sayDate(own, { now })}`;
  }
  return null;
}

/** LocAI's own sentence(s) for the read: what the correction says instead of the model (no model involved). */
export function readAnswerText(read: CalendarRead, now = new Date()): string {
  const day = (d: Date) => sayDate(d, { now });   // v6.8.8.8 s7 Gate S: the one way she says a date (dateWords.ts)
  const days = daysIn(read.start, read.end);
  const span = days.length <= 1 ? day(days[0] ?? read.start) : sayDateRange(days[0], days[days.length - 1], { now });
  if (!read.events.length) return `Here is what your calendar actually shows: nothing on ${span}.`;
  const item = (e: CalendarEvent) => `${e.title} ${e.allDay ? `on ${day(eventDay(e))} (all day)` : `on ${sayDate(e.start, { time: true, now })}`}`;
  const list = read.events.slice(0, 8).map(item);
  return `Here is what your calendar actually shows for ${span}: ${list.join('; ')}${read.events.length > 8 ? `; and ${read.events.length - 8} more` : ''}.`;
}

/** Split streamed text into complete sentences (the same boundary the speech queue uses). */
function takeSentences(buffer: string): { done: string[]; rest: string } {
  const done: string[] = []; let rest = buffer;
  for (;;) { const m = /[.!?](?:["”’)\]]*)\s|\n/.exec(rest); if (!m) break; const end = m.index + m[0].length; done.push(rest.slice(0, end)); rest = rest.slice(end); }
  return { done, rest };
}

export interface ReplyGuard {
  /** Wraps the brain's onText: sentences pass through only after they are checked. */
  onText: (delta: string) => void;
  /** Flush the last (unterminated) sentence; returns the text actually shown. */
  finish: () => string;
  readonly mismatch: GuardMismatch | null;
  readonly sentencesChecked: number;
}

/** Hold a streamed calendar answer to the read. `emit` receives only checked text (and the correction). */
export function createCalendarReplyGuard(read: CalendarRead, emit: (text: string) => void, now = new Date()): ReplyGuard {
  let buffer = '', shown = '', mismatch: GuardMismatch | null = null, checked = 0;
  const pass = (sentence: string) => {
    if (mismatch) return;
    checked++;
    const problem = checkSentence(sentence, read, now);
    if (problem) {
      mismatch = { sentence: sentence.trim().slice(0, 200), problem };
      const fix = (shown && !/\s$/.test(shown) ? ' ' : '') + readAnswerText(read, now);
      shown += fix; emit(fix); return;
    }
    shown += sentence; emit(sentence);
  };
  return {
    onText(delta: string) { if (mismatch) return; buffer += delta; const { done, rest } = takeSentences(buffer); buffer = rest; for (const s of done) pass(s); },
    finish() { if (buffer.trim()) pass(buffer); buffer = ''; return shown; },
    get mismatch() { return mismatch; },
    get sentencesChecked() { return checked; },
  };
}

/** Guard a complete (non-streamed) answer. */
export function guardCalendarAnswer(text: string, read: CalendarRead, now = new Date()): { text: string; mismatch: GuardMismatch | null; sentencesChecked: number } {
  let out = '';
  const g = createCalendarReplyGuard(read, t => { out += t; }, now);
  g.onText(text); g.finish();
  return { text: out, mismatch: g.mismatch, sentencesChecked: g.sentencesChecked };
}
export { DAY as CALENDAR_GUARD_DAY_MS };

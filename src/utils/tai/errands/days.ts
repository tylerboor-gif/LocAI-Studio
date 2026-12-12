// ── errands/days.ts (v6.8.8.6 session 5A, Gate F) — a day Ty names, as a calendar day ──
// "Saturday", "Dec 12", "the 12th", "2026-12-12": a correction to an errand's date is said the way people say days, and the
// host, not a model, turns it into a day (Apple's on-device model is not trusted with date arithmetic). A weekday is the
// one nearest the day it corrects (so "actually Saturday" after Friday Dec 11 is Saturday Dec 12), else the next one from
// today. Calendar words only (weekday and month names); nothing here reads what Ty means. Pure.

import { sayDate, sayDateRange } from '../dateWords';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A YYYY-MM-DD day as a local Date at noon (noon keeps DST shifts off the date). */
export function dayDate(day: string): Date | null {
  const m = DAY.exec(day);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}
/** A Date's local day as YYYY-MM-DD. */
export function dayOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
/** "Saturday, December 12" (", 2027" in another year): the one way she says a date (dateWords.ts, v6.8.8.8 s7 Gate S). */
export function sayDay(day: string, now?: number): string {
  const d = dayDate(day);
  return d ? sayDate(d, { now }) : day;
}
/** Two YYYY-MM-DD days as one span: "Saturday, December 12 to Monday, December 14"; one day when they are the same. */
export function sayDays(from: string, to: string, now?: number): string {
  const a = dayDate(from), b = dayDate(to);
  return a && b ? sayDateRange(a, b, { now }) : `${sayDay(from, now)} to ${sayDay(to, now)}`;
}

const monthIn = (w: string) => MONTHS.findIndex(m => w.length >= 3 && m.startsWith(w));
/** The day `said` names, or null. `near`: the day it corrects (YYYY-MM-DD); `today`: today's day. */
export function resolveDay(said: string, o: { near?: string | null; today: string }): string | null {
  const t = String(said ?? '').toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(t);
  if (iso && dayDate(iso[1])) return iso[1];
  const today = dayDate(o.today), near = o.near ? dayDate(o.near) : null;
  if (!today) return null;
  const words = t.split(' ');
  if (words.includes('today')) return dayOf(today);
  if (words.includes('tomorrow')) return dayOf(addDays(today, 1));
  // A month name with a day number, either order: "dec 12", "december 12th", "12 december".
  for (let i = 0; i < words.length; i++) {
    const mi = monthIn(words[i]!);
    if (mi < 0) continue;
    const num = (w?: string) => { const m = /^(\d{1,2})(st|nd|rd|th)?$/.exec(w ?? ''); return m ? Number(m[1]) : NaN; };
    const n = Number.isFinite(num(words[i + 1])) ? num(words[i + 1]) : num(words[i - 1]);
    if (!Number.isFinite(n) || n < 1 || n > 31) continue;
    const base = near ?? today;
    for (const y of [base.getFullYear(), base.getFullYear() + 1]) {
      const d = new Date(y, mi, n, 12);
      if (d.getMonth() !== mi) return null;
      if (near || d >= addDays(today, -1)) return dayOf(d);
    }
  }
  // A weekday: the one nearest the day it corrects (within three days), else the next one from today.
  // A short form ("sat", "thurs") counts only in a short answer: in a sentence "sat" or "sun" is usually not a day.
  const wi = WEEKDAYS.findIndex(w => words.some(x => x === w || x === `${w}s` || (words.length <= 3 && x.length >= 3 && w.startsWith(x))));
  if (wi >= 0) {
    if (near) {
      for (const k of [0, 1, -1, 2, -2, 3, -3]) { const d = addDays(near, k); if (d.getDay() === wi) return dayOf(d); }
    }
    for (let k = 0; k < 7; k++) { const d = addDays(today, k); if (d.getDay() === wi) return dayOf(d); }
  }
  // "the 12th": that day in the month of the day it corrects (or this month, else next).
  const nth = /\b(?:the\s+)?(\d{1,2})(st|nd|rd|th)\b/.exec(t);
  if (nth) {
    const n = Number(nth[1]), base = near ?? today;
    for (const k of near ? [0] : [0, 1]) {
      const d = new Date(base.getFullYear(), base.getMonth() + k, n, 12);
      if (d.getDate() === n && (near || d >= addDays(today, -1))) return dayOf(d);
    }
  }
  return null;
}

/** v6.8.8.6 session 6: a time of day he says ("6:30 pm", "18:30", "6pm") as HH:MM, or null. The same reading as the
 *  launcher's (scripts/tai-native/site-step.mjs timeOf), which checks it again. Clock words only. Pure. */
export function clockOf(said: unknown): string | null {
  const t = String(said ?? '');
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\s*$/i.exec(t) ?? /^\s*(\d{1,2}):(\d{2})\s*$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] ?? 0), ap = m[3]?.toLowerCase();
  if (min > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (ap === 'p' && h < 12) h += 12;
  if (ap === 'a' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

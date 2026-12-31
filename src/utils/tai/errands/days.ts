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
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
const ORDINAL = `(?:(twenty|thirty)[\\s-]?)?(${[...ORDINALS, 'thirtieth'].join('|')})`;
const ordinalNumber = (tens: string | undefined, w: string) => (w === 'thirtieth' ? 30 : ORDINALS.indexOf(w) + 1 + (tens === 'twenty' ? 20 : tens === 'thirty' ? 30 : 0));
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
/** His words as both readers below take them: lower case, no punctuation, "January the twelfth" and "the 12th of January" with the number beside the
 *  month, and a dash between two days as "to". */
const plainDays = (said: unknown) => String(said ?? '').toLowerCase().replace(/[.,!?;()"“”]/g, ' ').replace(/\s+/g, ' ')
  .replace(new RegExp(`\\b(${MONTH}) (?:the )?${ORDINAL}\\b`, 'g'), (_m, mo: string, tens: string | undefined, w: string) => `${mo} ${ordinalNumber(tens, w)}`)
  .replace(new RegExp(`\\b${ORDINAL} (?:of )?(${MONTH})\\b`, 'g'), (_m, tens: string | undefined, w: string, mo: string) => `${ordinalNumber(tens, w)} ${mo}`)
  .replace(new RegExp(`\\b(${MONTH} \\d{1,2}(?:st|nd|rd|th)? (?:to|through|thru|until|till|and)) (?:the )?${ORDINAL}\\b`, 'g'), (_m, lead: string, tens: string | undefined, w: string) => `${lead} ${ordinalNumber(tens, w)}`)
  .replace(new RegExp(`\\bthe ${ORDINAL}\\b`, 'g'), (_m, tens: string | undefined, w: string) => { const n = ordinalNumber(tens, w); return `the ${n}${[1, 21, 31].includes(n) ? 'st' : [2, 22].includes(n) ? 'nd' : [3, 23].includes(n) ? 'rd' : 'th'}`; })
  .replace(new RegExp(`\\b(${MONTH}) the (\\d)`, 'g'), '$1 $2').replace(new RegExp(`\\b(\\d{1,2}(?:st|nd|rd|th)?) of (${MONTH})\\b`, 'g'), '$1 $2')
  .replace(new RegExp(`\\b(${MONTH} \\d{1,2}(?:st|nd|rd|th)?) ?[-–—] ?`, 'g'), '$1 to ').trim();
/** v6.9 session 6 (A2): of days a year or a month apart, the one meant: near the day it corrects when there is one, else the next to come. Cause: a
 *  correction across the new year ("January 2nd" for December 30) took the corrected day's own year, a day long past. */
const meant = (days: Date[], today: Date, near: Date | null): Date | null => {
  const ahead = days.filter(d => d >= addDays(today, -1)).sort((a, b) => a.getTime() - b.getTime());
  return near ? [...(ahead.length ? ahead : days)].sort((a, b) => Math.abs(a.getTime() - near.getTime()) - Math.abs(b.getTime() - near.getTime()))[0] ?? null : ahead[0] ?? null;
};
/** The day `said` names, or null. `near`: the day it corrects (YYYY-MM-DD); `today`: today's day. */
export function resolveDay(said: string, o: { near?: string | null; today: string }): string | null {
  const t = plainDays(said);
  if (!t) return null;
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(t);
  if (iso && dayDate(iso[1])) return iso[1];
  const today = dayDate(o.today), near = o.near ? dayDate(o.near) : null;
  if (!today) return null;
  const words = t.split(' ');
  if (words.includes('today')) return dayOf(today);
  if (words.includes('tomorrow')) return dayOf(addDays(today, 1));
  const inMonth = (y: number, m: number, n: number) => { const d = new Date(y, m, n, 12); return d.getDate() === n ? d : null; }, some = (xs: Array<Date | null>) => xs.filter((d): d is Date => !!d);
  // A month name with a day number, either order: "dec 12", "december 12th", "12 december"; with its year when he says one.
  for (let i = 0; i < words.length; i++) {
    const mi = monthIn(words[i]!);
    if (mi < 0) continue;
    const num = (w?: string) => { const m = /^(\d{1,2})(st|nd|rd|th)?$/.exec(w ?? ''); return m ? Number(m[1]) : NaN; };
    const after = Number.isFinite(num(words[i + 1])), n = after ? num(words[i + 1]) : num(words[i - 1]);
    if (!Number.isFinite(n) || n < 1 || n > 31) continue;
    const year = /^20\d\d$/.exec(words[i + (after ? 2 : 1)] ?? '');
    if (year) { const d = inMonth(Number(year[0]), mi, n); return d ? dayOf(d) : null; }
    const base = (near ?? today).getFullYear(), d = meant(some([base - 1, base, base + 1].map(y => inMonth(y, mi, n))), today, near);
    return d ? dayOf(d) : null;
  }
  // "1/12": the month first, as he writes it.
  const slash = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/.exec(t);
  if (slash && Number(slash[1]) >= 1 && Number(slash[1]) <= 12) {
    const mi = Number(slash[1]) - 1, n = Number(slash[2]), base = (near ?? today).getFullYear();
    const d = slash[3] ? inMonth(Number(slash[3]) + (slash[3].length === 2 ? 2000 : 0), mi, n) : meant(some([base - 1, base, base + 1].map(y => inMonth(y, mi, n))), today, near);
    return d ? dayOf(d) : null;
  }
  // "the 12th": that day in the month of the day it corrects or a month beside it (or this month, else next). "Tuesday the 12th" is that day, whatever weekday he took it for.
  const nth = /\b(?:the\s+)?(\d{1,2})(st|nd|rd|th)\b/.exec(t);
  if (nth) {
    const base = near ?? today, d = meant(some((near ? [-1, 0, 1] : [0, 1]).map(k => { const m = new Date(base.getFullYear(), base.getMonth() + k, 1, 12); return inMonth(m.getFullYear(), m.getMonth(), Number(nth[1])); })), today, near);
    return d ? dayOf(d) : null;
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
  return null;
}

/* ── v6.9 session 6 (A2): the days a whole message names ──
   Cause (Ty, 12-31): "Book parking on the practice site for a trip leaving January 12th and coming back January 14th" had its days read by nothing: Apple's
   read had no field for them and put them in the place. The read has the fields now, and this is the host's own reading of the same words, for what the
   read leaves out and against what it makes up. Calendar words and the words beside them only. Pure. */
export interface SaidDays { leaves?: string; returns?: string; /** every day named, in his order, each once */ all: string[] }
const DAY_IN = new RegExp(`\\b(?:\\d{4}-\\d{2}-\\d{2}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?: 20\\d\\d)?(?![\\d:/])|\\d{1,2}(?:st|nd|rd|th)? ${MONTH}(?: 20\\d\\d)?|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)\\b`, 'g');
const LOOSE_IN = new RegExp(`\\b(?:today|tomorrow|${WEEKDAYS.join('|')}|(?:the )?\\d{1,2}(?:st|nd|rd|th))\\b`, 'g'), A_WEEKDAY = new RegExp(`^(?:${WEEKDAYS.join('|')})$`);
/** "… to the 14th", "… through 14": the end of a span begun by a whole day. */
const SPAN_END = /^ (?:to|through|thru|until|till|and) (?:the )?(\d{1,2})(?:st|nd|rd|th)?\b(?! ?(?:[:/]|am\b|pm\b|a m\b|p m\b|days?\b|nights?\b|cars?\b|people\b))/;
const BACK = /\b(?:return\w*|com(?:e|es|ing) (?:back|home)|(?:get|gets|getting|be|am|i'?m|we'?re|are) (?:back|home)|back|pick\w*(?: \w+){0,3} up|pick\w*|ends?|ending)\b/g, AWAY = /\b(?:leav\w*|depart\w*|go(?:ing|es)?|head\w*|drop\w*|starts?|starting|begins?|beginning|from|fly\w*)\b/g;
const lastOf = (re: RegExp, t: string) => [...t.matchAll(re)].at(-1)?.index ?? -1;
/** The day he comes back, from the words he says it in, after the day he leaves. A day with no month is the first one after leaving; one that would fall before it
 *  is next year's when that is a trip and not a year away. May still be before `leaves`: then he is asked. Pure. */
export function resolveReturn(said: string, o: { leaves?: string | null; today: string }): string | null {
  if (!o.leaves) return resolveDay(said, { today: o.today });
  const whole = new RegExp(`\\b${MONTH}\\b|\\d/\\d|\\d{4}-\\d|\\btoday\\b|\\btomorrow\\b`).test(plainDays(said));
  if (!whole) return resolveDay(said, { today: o.leaves });
  const d = resolveDay(said, { today: o.today }), l = dayDate(o.leaves), at = d ? dayDate(d) : null;
  if (!d || !l || !at || at >= l || /\b20\d\d\b/.test(plainDays(said))) return d;
  const next = new Date(at.getFullYear() + 1, at.getMonth(), at.getDate(), 12);
  return next.getTime() - l.getTime() <= 60 * 86_400_000 ? dayOf(next) : d;
}
type Found = { said: string; from: number; to: number; way: 'leaves' | 'returns' | null };
/** Every day his words name, in his order. `all`: also a weekday, "tomorrow" or "the 13th" with no word that says which day it is. */
function findDays(text: string, all: boolean): Found[] {
  const t = plainDays(text), found: Found[] = [];
  const note = (said: string, from: number, to: number) => {
    const before = t.slice(found.at(-1)?.to ?? 0, from), back = lastOf(BACK, before), away = lastOf(AWAY, before);
    found.push({ said, from, to, way: found.length && / (?:to|through|thru|until|till)(?: the)? $/.test(before) ? 'returns' : back < 0 && away < 0 ? null : back > away ? 'returns' : 'leaves' });
  };
  for (const m of t.matchAll(DAY_IN)) {
    const to = m.index + m[0].length, month = new RegExp(MONTH).exec(m[0])?.[0], end = month ? SPAN_END.exec(t.slice(to)) : null;
    note(m[0], m.index, to);
    if (end && Number(end[1]) <= 31) { const n = Number(end[1]), from = Number(/\d{1,2}/.exec(m[0])![0]), mi = monthIn(month!); found.push({ said: n >= from ? `${month} ${n}` : `${MONTHS[(mi + 1) % 12]} ${n}`, from: to, to: to + end[0].length, way: found.at(-1)!.way === 'returns' ? null : 'returns' }); }
  }
  // Weekdays, "tomorrow" and "the 12th" alone count only beside a word that says which day it is: in a sentence they are often about something else.
  for (const m of t.matchAll(LOOSE_IN)) if (!found.some(f => m.index < f.to && m.index + m[0].length > f.from)) {
    // "Tuesday, January 12th" and "Tuesday the 12th" are one day, and its number says which.
    if (A_WEEKDAY.test(m[0]) && (/^ (?:the |on )?\d{1,2}(?:st|nd|rd|th)\b/.test(t.slice(m.index + m[0].length)) || found.some(f => /^ (?:the |on )?$/.test(t.slice(m.index + m[0].length, f.from)) || (f.to <= m.index && /^ (?:on )?(?:a )?$/.test(t.slice(f.to, m.index)))))) continue;
    const prev = found.filter(f => f.to <= m.index).at(-1), before = t.slice(prev?.to ?? 0, m.index).slice(-40), back = lastOf(BACK, before), away = lastOf(AWAY, before);
    const way = prev && / (?:to|through|thru|until|till) $/.test(before) ? 'returns' as const : back < 0 && away < 0 ? null : back > away ? 'returns' as const : 'leaves' as const;
    if (way || (all && m[0] !== 'today')) { found.push({ said: m[0], from: m.index, to: m.index + m[0].length, way }); found.sort((a, b) => a.from - b.from); }
  }
  return found;
}
/** Every day his words name, near the days there are: for telling whether a yes names another day than the one it is a yes to. Pure. */
export const daysNamed = (text: string, o: { near?: string | null; today: string }): string[] => [...new Set(findDays(text, true).map(f => resolveDay(f.said, o)).filter((d): d is string => !!d))];
export function daysSaid(text: string, today: string): SaidDays {
  const found = findDays(text, false);
  let l = found.find(f => f.way === 'leaves'), r = found.find(f => f.way === 'returns' && f !== l);
  const free = found.filter(f => f !== l && f !== r && !f.way);
  if (!l && (r || free.length > 1)) l = free.shift();
  if (l && !r) r = free.find(f => f.from > l!.from);
  const leaves = l ? resolveDay(l.said, { today }) : null, returns = r ? resolveReturn(r.said, { leaves, today }) : null;
  const all = [...new Set(found.map(f => (f === r ? returns : f === l ? leaves : resolveDay(f.said, { today }))).filter((d): d is string => !!d))];
  return { ...(leaves ? { leaves } : {}), ...(returns ? { returns } : {}), all };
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

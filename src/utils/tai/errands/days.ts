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
 *  month, and a dash between two days as "to"; a span's month stands before its first day. */
const plainDays = (said: unknown) => String(said ?? '').toLowerCase().replace(/[.,!?;()"“”]/g, ' ').replace(/\s+/g, ' ')
  .replace(new RegExp(`\\b(${MONTH}) (?:the )?${ORDINAL}\\b`, 'g'), (_m, mo: string, tens: string | undefined, w: string) => `${mo} ${ordinalNumber(tens, w)}`)
  .replace(new RegExp(`\\b${ORDINAL} (?:of )?(${MONTH})\\b`, 'g'), (_m, tens: string | undefined, w: string, mo: string) => `${ordinalNumber(tens, w)} ${mo}`)
  .replace(new RegExp(`\\b(${MONTH} \\d{1,2}(?:st|nd|rd|th)? (?:to|through|thru|until|till|and)) (?:the )?${ORDINAL}\\b`, 'g'), (_m, lead: string, tens: string | undefined, w: string) => `${lead} ${ordinalNumber(tens, w)}`)
  .replace(new RegExp(`\\bthe ${ORDINAL}\\b`, 'g'), (_m, tens: string | undefined, w: string) => { const n = ordinalNumber(tens, w); return `the ${n}${[1, 21, 31].includes(n) ? 'st' : [2, 22].includes(n) ? 'nd' : [3, 23].includes(n) ? 'rd' : 'th'}`; })
  .replace(new RegExp(`\\b(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (to|through|thru|until|till|and) (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})\\b`, 'g'), '$4 $1 $2 $3')   // "the 12th to the 14th of January"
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
  // "a week from Friday", "next Friday" (the one in the week that begins next Monday), "the Friday after": counted from the day they are counted from, never taken for the first Friday there is.
  const weeks = new RegExp(`\\b(a|one|two) weeks? from (today|tomorrow|${WEEKDAYS.join('|')})\\b`).exec(t), base = weeks ? resolveDay(weeks[2]!, { today: o.today }) : null;
  if (weeks && base) return dayOf(addDays(dayDate(base)!, weeks[1] === 'two' ? 14 : 7));
  const nextWeek = new RegExp(`\\bnext (${WEEKDAYS.join('|')})\\b`).exec(t), afterIt = new RegExp(`\\bfollowing (${WEEKDAYS.join('|')})\\b|\\b(${WEEKDAYS.join('|')}) after\\b`).exec(t);
  if (nextWeek && !/\d/.test(t)) { const monday = addDays(today, 7 - ((today.getDay() + 6) % 7)); return dayOf(addDays(monday, (WEEKDAYS.indexOf(nextWeek[1]!) + 6) % 7)); }
  if (afterIt && !/\d/.test(t)) { const wd = WEEKDAYS.indexOf(afterIt[1] ?? afterIt[2]!); for (let k = 1; k <= 7; k++) if (addDays(today, k).getDay() === wd) return dayOf(addDays(today, k)); }
  if (words.includes('today') || words.includes('tonight') || /\bthis (?:morning|afternoon|evening)\b/.test(t)) return dayOf(today);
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
const LOOSE_IN = new RegExp(`\\b(?:(?:a|one|two) weeks? from (?:today|tomorrow|${WEEKDAYS.join('|')})|today|tonight|tomorrow|(?:(?:this|next|coming|following) )?(?:${WEEKDAYS.join('|')})(?: after)?|(?:the )?\\d{1,2}(?:st|nd|rd|th))\\b`, 'g'), A_WEEKDAY = new RegExp(`^(?:(?:this|next|coming|following) )?(?:${WEEKDAYS.join('|')})$`);
/** "… to the 14th", "… through 14", "January 12th and 14th": the end of a span begun by a whole day. After "and" a bare number is a day only where nothing is counted by it ("and 2 kids"). */
const SPAN_END = /^ (?:(?:to|through|thru|until|till) (?:the )?(\d{1,2})(?:st|nd|rd|th)?\b(?! ?(?:[:/]|am\b|pm\b|a m\b|p m\b|days?\b|nights?\b|cars?\b|people\b))|and (?:the )?(\d{1,2})(?:(?:st|nd|rd|th)\b|(?= *(?:$|¶|on\b|at\b|for\b|please\b))))/;
/** "The 12th to the 14th", "Tuesday to Thursday": the first of two days said as a span. */
const A_SPAN = new RegExp(`^ (?:to|through|thru|until|till) (?:the )?(?:\\d{1,2}(?:st|nd|rd|th)\\b|${WEEKDAYS.join('\\b|')}\\b)`);
/** Words beside a day that say which one it is. "Pick a lot" and "go back to the practice site" say nothing of a day; "pick up" and "going back" do. `ARRIVES` is either: the first day when he also says when he leaves. */
const BACK = /\b(?:return\w*|arriv\w* (?:back|home)|com(?:e|es|ing) (?:back|home)|(?:get|gets|getting|be|am|i'?m|we'?re|are|go|going|fly|flying|driv(?:e|ing)|head|heading) (?:back|home)|back|pick(?:ing|ed)?(?: \w+){0,3} up|pickup|ends?|ending)\b(?! to (?:the |that |this |my )?(?:practice|park|site|page|booking|errand)\b)/g, AWAY = /\b(?:leav\w*|depart\w*|go(?:ing|es)?(?! (?:ahead|back|home)\b)|head(?:ing|s)?(?! (?:back|home)\b)|drop\w*|starts?|starting|begins?|beginning|from|fly\w*(?! (?:back|home)\b))\b/g, ARRIVES = /\b(?:arriv\w*|check(?:ing)? in|get(?:ting)? there|land(?:s|ing)?)\b/g;
/** "January 12th is when I leave": said after the day. */
const SAID_AFTER = /^ (?:is|was|'s|would be|will be) (?:when|the day|the date)(?: that)? (?:i|we)((?: \w+){1,3}?)(?= (?:and|but|then|so)\b| ¶|$)/;
const lastOf = (re: RegExp, t: string) => [...t.matchAll(re)].at(-1)?.index ?? -1;
/** The day he comes back, from the words he says it in, after the day he leaves. A day with no month is the first one after leaving; one that would fall before it
 *  is next year's when that is a trip and not a year away. May still be before `leaves`: then he is asked. Pure. */
export function resolveReturn(said: string, o: { leaves?: string | null; today: string }): string | null {
  if (!o.leaves) return resolveDay(said, { today: o.today });
  const whole = new RegExp(`\\b${MONTH}\\b|\\d/\\d|\\d{4}-\\d|\\bto(?:day|night|morrow)\\b|\\bnext\\b|\\bweeks?\\b`).test(plainDays(said));
  if (!whole) return resolveDay(said, { today: o.leaves });
  const d = resolveDay(said, { today: o.today }), l = dayDate(o.leaves), at = d ? dayDate(d) : null;
  if (!d || !l || !at || at >= l || /\b20\d\d\b/.test(plainDays(said))) return d;
  const next = new Date(at.getFullYear() + 1, at.getMonth(), at.getDate(), 12);
  return next.getTime() - l.getTime() <= 60 * 86_400_000 ? dayOf(next) : d;
}
type Way = 'leaves' | 'returns' | 'arrives' | null;
type Found = { said: string; from: number; to: number; way: Way; /** the end of a span: a day said outright to be the way back is that before it */ span?: true; /** up to where the words after it are its own */ till?: number };
/** Which day the words before one say it is: the last such word, in its own sentence ("I am back. Book parking for January 12th"), or right at the end of the one before ("… and coming back. January 14th"). */
function wayOf(before: string): Way {
  const own = before.lastIndexOf('¶'), rest = own < 0 ? '' : before.slice(own + 1).trim().replace(/^(?:on|the|by)$/, '');
  const part = own < 0 ? before : rest ? before.slice(own + 1) : before.replace(/ ¶/g, '');
  const at = ([['returns', lastOf(BACK, part)], ['leaves', lastOf(AWAY, part)], ['arrives', lastOf(ARRIVES, part)]] as const).filter(([, i]) => i >= 0 && (own < 0 || !!rest || /^\w+(?: \w+)? ?(?:on |the |by )*$/.test(part.slice(i)))).sort((a, b) => b[1] - a[1])[0];
  return at?.[0] ?? null;
}
/** His words with each sentence's end kept as ¶ ("Jan. 12" ends none). */
const sentencesOf = (text: string): string => plainDays(String(text ?? '').replace(/([\p{L}\p{N}])[.!?]+\s+(?=\p{Lu})/gu, '$1 ¶ '));
/** Every day his words name, in his order. `all`: also a weekday, "tomorrow" or "the 13th" with no word that says which day it is. */
function findDays(text: string, all: boolean): Found[] {
  const t = sentencesOf(text), found: Found[] = [];
  const add = (f: Found) => { const after = SAID_AFTER.exec(t.slice(f.to)), said = after ? wayOf(` ${after[1]!.trim()} `) : null; found.push(said ? { ...f, way: said, till: f.to + after![0].length } : f); };
  const beforeOf = (from: number) => { const prev = found.filter(f => f.to <= from).at(-1); return { prev, before: t.slice(prev?.till ?? prev?.to ?? 0, from) }; };
  for (const m of t.matchAll(DAY_IN)) {
    const to = m.index + m[0].length, month = new RegExp(MONTH).exec(m[0])?.[0], end = month ? SPAN_END.exec(t.slice(to)) : null, { prev, before } = beforeOf(m.index);
    add({ said: m[0], from: m.index, to, way: prev && / (?:to|through|thru|until|till)(?: the)? $/.test(before) ? 'returns' : wayOf(before) });
    const n = Number(end?.[1] ?? end?.[2]);
    if (end && n >= 1 && n <= 31) { const from = Number(/\d{1,2}/.exec(m[0])![0]), mi = monthIn(month!); found.push({ said: n >= from ? `${month} ${n}` : `${MONTHS[(mi + 1) % 12]} ${n}`, from: to, to: to + end[0].length, way: found.at(-1)!.way === 'returns' ? null : 'returns', span: true }); }
  }
  // Weekdays, "tomorrow" and "the 12th" alone count only beside a word that says which day it is: in a sentence they are often about something else.
  for (const m of t.matchAll(LOOSE_IN)) if (!found.some(f => m.index < f.to && m.index + m[0].length > f.from)) {
    // "Tuesday, January 12th" and "Tuesday the 12th" are one day, and its number says which.
    if (A_WEEKDAY.test(m[0]) && (/^ (?:the |on )?\d{1,2}(?:st|nd|rd|th)\b/.test(t.slice(m.index + m[0].length)) || found.some(f => /^ (?:the |on )?$/.test(t.slice(m.index + m[0].length, f.from)) || (f.to <= m.index && /^ (?:on )?(?:a )?$/.test(t.slice(f.to, m.index)))))) continue;
    const { prev, before } = beforeOf(m.index), way = prev && / (?:to|through|thru|until|till)(?: the)? $/.test(before) ? 'returns' as const : wayOf(before.slice(-40)) ?? (A_SPAN.test(t.slice(m.index + m[0].length)) ? 'leaves' as const : null);
    const was = found.length;
    if (way || (all && !/^to(?:day|night)$/.test(m[0])) || SAID_AFTER.test(t.slice(m.index + m[0].length))) { add({ said: m[0], from: m.index, to: m.index + m[0].length, way }); if (found.length > was) found.sort((a, b) => a.from - b.from); }
  }
  return found;
}
/** Does he name a day at all? */
export const namesDay = (text: string): boolean => findDays(text, true).length > 0;
/** What the days he names are to the days there are (a yes to them): `own`, these and each as the one it is; `part`, one of them that he does not say which ("just the 12th"); `other`, any
 *  other day; `none`. Each is read near the day it would be, so "coming back the 26th" of a trip into February is that one. Pure. */
export function daysAgainst(text: string, its: { leaves?: string | null; returns?: string | null }, today: string): 'none' | 'own' | 'part' | 'other' {
  const found = findDays(text, true), is = (f: Found, k: 'leaves' | 'returns') => !!its[k] && resolveDay(f.said, { near: its[k], today }) === its[k];
  if (!found.length) return 'none';
  if (found.length === 2 && is(found[0]!, 'leaves') && is(found[1]!, 'returns') && found[0]!.way !== 'returns' && found[1]!.way !== 'leaves') return 'own';
  if (found.some(f => (f.way === 'leaves' || f.way === 'returns' ? !is(f, f.way) : !is(f, 'leaves') && !is(f, 'returns')))) return 'other';
  return found.every(f => f.way === 'leaves' || f.way === 'returns') ? 'own' : 'part';
}
/** "Change January 14th to January 15th", "the 15th instead of the 14th": the day he moves, and to what. */
const MOVES = /\b(?:change|move|switch|swap|push|bump|make)\b/, MOVED_TO = /^ (?:to|into)(?: the)? $/, INSTEAD_OF = /^ (?:instead of|not|rather than)(?: the)? $/;
/** The days this message gives. `had`: the days there are already: a day without its month is near the one it changes ("coming back the 15th instead", of a trip in February). Pure. */
export function daysSaid(text: string, today: string, had: { leaves?: string | null; returns?: string | null } = {}): SaidDays {
  const found = findDays(text, false), bare = (f: Found) => !new RegExp(`\\b${MONTH}\\b|\\d/\\d|\\d{4}-\\d|\\bto(?:day|night|morrow)\\b|\\bnext\\b|\\bweeks?\\b`).test(f.said);
  const near = (f: Found, k: 'leaves' | 'returns') => resolveDay(f.said, { near: bare(f) ? had[k] : null, today });
  // He moves one of the days there are.
  if (had.leaves || had.returns) {
    const t = sentencesOf(text), every = findDays(text, true), a = every[0], b = every[1];
    if (a && b && every.length === 2) {
      const between = t.slice(a.to, b.from), swap = INSTEAD_OF.test(between), moved = swap || (MOVED_TO.test(between) && MOVES.test(t.slice(0, a.from))), from = swap ? b : a, to = swap ? a : b;
      const k = moved ? (['leaves', 'returns'] as const).find(x => !!had[x] && resolveDay(from.said, { near: had[x], today }) === had[x]) : undefined, day = k ? resolveDay(to.said, { near: had[k], today }) : null;
      if (k && day) return { [k]: day, all: [day] };
    }
  }
  // "Arriving the 12th and leaving the 14th" is a stay; "leaving the 12th and arriving the 14th" a way home.
  const there = found.find(f => f.way === 'arrives'), out = found.find(f => f.way === 'leaves');
  if (there) {
    const a = near(there, 'leaves'), o = out ? near(out, 'leaves') : null;
    if (a && o && a > o) there.way = 'returns';
    else if (out) { there.way = 'leaves'; out.way = 'returns'; }
    else there.way = found.some(f => f.way === 'returns') ? 'leaves' : null;
  }
  let l = found.find(f => f.way === 'leaves'), r = found.find(f => f.way === 'returns' && !f.span && f !== l) ?? found.find(f => f.way === 'returns' && f !== l);
  const free = found.filter(f => f !== l && f !== r && !f.way);
  if (!l && (r || free.length > 1)) l = free.shift();
  if (l && !r) r = free.find(f => f.from > l!.from);
  const leaves = l ? near(l, 'leaves') : null, returns = r ? (leaves || !had.returns || !bare(r) ? resolveReturn(r.said, { leaves: leaves ?? had.leaves, today }) : near(r, 'returns')) : null;
  // A day alone, asked for after the other: it is the way back from the one there is.
  const other = (f: Found) => (had.leaves && !had.returns ? resolveReturn(f.said, { leaves: had.leaves, today }) : near(f, 'leaves'));
  const all = [...new Set(found.map(f => (f === r ? returns : f === l ? leaves : other(f))).filter((d): d is string => !!d))];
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

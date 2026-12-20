// ── senses/draftFields.ts (v6.8.8.9 session 6, Gate E) — an event's or a reminder's title, day and time as the brain's fields ──
//
// Cause (h-c44: `add` came back as `{"what": "event"}`; c58 and h-c50, a reminder with a day and a time): the brain handed no
// title, day or time, and LocAI's drafts read them back out of his sentence with patterns of words (calendarDraft.ts titleOf
// and timesOf), so "at ten" and "tomorrow morning" were never read and "at 10" with no a.m. or p.m. was a question.
// Now the brain that read his words hands each as a field (the deep brain's add_event and add_reminder, the on-device read's
// `add`). LocAI checks each before its draft uses it:
//   title  every word of it is a word of his sentence (or the title he quoted);
//   day    it reads as a day (calendarDraft.ts dayOf), and its words are his, or his sentence's own day is the same day;
//   time   a real clock time (hour, minute, a.m. or p.m.), whose hour is a number he said, in digits or as a word (the one
//          table, reminderDraft.ts COUNT_WORDS), or his sentence's own time is the same; an hour of 1 to 12 with no a.m. or
//          p.m. is a question, never a guess.
// A field that fails is refused with its reason (`refused`), and that part is read from his sentence as before. A field left
// empty is read from his sentence as before. "Morning", "evening" or "tonight" with no hour is no time: a question on the card.
import { COUNT_WORDS } from './reminderDraft';

export type DraftFields = { title?: string | null; day?: string | null; time?: string | null };
export type FieldRefusal = { field: 'title' | 'day' | 'time'; why: string };
export type Clock = { h: number; m: number };

/** His words, as compared: lower case, accents and a closing 's dropped, letters and digits (router/commandRead.ts wordsOf's rule). Pure. */
export const fieldWords = (s: string): string[] => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const same = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;
/** The first word of `value` that is not a word of his sentence, or null. Pure. */
export function notSaid(value: string, said: string): string | null {
  const his = fieldWords(said);
  for (const w of fieldWords(value)) if (!his.some(x => same(x, w))) return w;
  return null;
}
/** The numbers his sentence says, digits or count words (COUNT_WORDS; "a" and "an" left out). Pure. */
export function numbersOf(said: string): Set<number> {
  const out = new Set<number>(), words = fieldWords(said).filter(w => w !== 'a' && w !== 'an');
  words.forEach((w, i) => {
    if (/^\d{1,4}$/.test(w)) { out.add(Number(w)); if (w.length >= 3) out.add(Number(w.slice(0, -2))); }   // "1230" says 12 too
    const n = COUNT_WORDS[w];
    if (n != null) { out.add(n); const u = COUNT_WORDS[words[i + 1] ?? '']; if (n >= 20 && n % 10 === 0 && u != null && u < 10) out.add(n + u); }
  });
  return out;
}
/** A clock time as a field gives it ("10:00 AM", "3 pm", "15:30"): its hour and minute, 'ambiguous' for 1 to 12 with no a.m.
 *  or p.m., or null when it is no clock time. Pure. */
export function clockOfField(v: string): Clock | 'ambiguous' | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?\s*$/i.exec(String(v ?? ''));
  if (!m) return null;
  let h = Number(m[1]); const min = m[2] ? Number(m[2]) : 0, mer = m[3] ? m[3].toLowerCase()[0] : null;
  if (min > 59) return null;
  if (mer) { if (h < 1 || h > 12) return null; if (mer === 'p' && h !== 12) h += 12; if (mer === 'a' && h === 12) h = 0; return { h, m: min }; }
  if (h > 23) return null;
  return h >= 13 || h === 0 ? { h, m: min } : 'ambiguous';
}
/** The hour as he would say it (1 to 12), for checking it is a number he said. Pure. */
const spokenHour = (c: Clock) => (c.h % 12 === 0 ? 12 : c.h % 12);

/** E1, E2: the fields that pass, each refusal with its reason. `dayOf` and `timesOf` are the drafts' own readers (calendarDraft.ts),
 *  passed in so this file holds no second copy of them. Pure. */
export function checkFields(f: DraftFields | null | undefined, said: string, now: Date, readers: {
  dayOf: (t: string, now: Date) => { day: Date; said: string } | null;
  timesOf: (t: string) => { start: Clock | 'ambiguous'; said: string } | null;
  norm: (t: string) => string;
}): { title: string | null; day: { day: Date; said: string } | null; time: { start: Clock; said: string } | null; refused: FieldRefusal[] } {
  const refused: FieldRefusal[] = [], text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 200) : '');
  let title: string | null = null, day: { day: Date; said: string } | null = null, time: { start: Clock; said: string } | null = null;
  const t = text(f?.title), d = text(f?.day), c = text(f?.time);
  if (t) { const w = notSaid(t, said); if (w) refused.push({ field: 'title', why: `"${w}" is not a word he said` }); else title = t[0]!.toUpperCase() + t.slice(1); }
  if (d) {
    const read = readers.dayOf(readers.norm(d), now), his = readers.dayOf(readers.norm(said), now);
    if (!read) refused.push({ field: 'day', why: `"${d}" is not a day LocAI can read` });
    else if (notSaid(d, said) && !(his && his.day.getTime() === read.day.getTime())) refused.push({ field: 'day', why: `"${d}" is not the day he said` });
    else day = { day: read.day, said: notSaid(d, said) ? his!.said : d };
  }
  if (c) {
    const k = clockOfField(c), his = readers.timesOf(readers.norm(said));
    if (!k) refused.push({ field: 'time', why: `"${c}" is not a clock time` });
    else if (k === 'ambiguous') refused.push({ field: 'time', why: `"${c}" does not say a.m. or p.m.` });
    else if (!numbersOf(said).has(spokenHour(k)) && !(his && his.start !== 'ambiguous' && his.start.h === k.h && his.start.m === k.m)) refused.push({ field: 'time', why: `the hour of "${c}" is not a number he said` });
    else time = { start: k, said: c };
  }
  return { title, day, time, refused };
}

// ── senses/calendarDraft.ts (v6.8.6.3 Stage 3 F0.1) — a spoken or typed "add an event" becomes an EXACT draft, or an honest
// "I couldn't prepare that" ─────────────────────────────────────────────────────────────────────────────────────────────
// Deterministic, local, model-free. The owner reviews every field before anything is written (the existing preview /
// per-use grant: senses/calendar.ts + the launcher's binding). Nothing here writes. What the parser had to assume (only
// the length, when none was said) is returned, shown on the review and said in the reply. Ambiguous times ("at 2") and a
// missing day or title are never guessed: the reply says what is missing.
// D.5 (owner, Nov 4): "add a five-minute test event on November 5, 2026 at 2 PM" was answered by the model's text with no
// draft, no approval and no write: no conversational path to the preview existed.
import { sayDate } from '../dateWords';
import { checkFields, type DraftFields, type FieldRefusal } from './draftFields';   // v6.8.8.9 s6 (Gate E)
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fortyfive: 45, sixty: 60, ninety: 90 };
const DAY = 86400000;
const tidy = (t: string) => t.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const norm = (t: string) => tidy(t).toLowerCase();

/* v6.8.8.8 s7B (Gate L, L1c): `calendarCreateRequest`, the word rule for adding an event, is gone: an event is read on this
   Mac (router/commandRead.ts, kind calendar_event, live) or by the deep brain's add_event tool; the draft below stays. */
/** A request to move, change or delete an event (LocAI cannot do that from a conversation; said honestly). */
export function calendarModifyRequest(text: string): boolean {
  return /\b(move|reschedule|delete|remove|cancel|change|edit|update)\b[^.?!]{0,60}\b(event|meeting|appointment|calendar)\b/.test(norm(text));
}

export type CalendarDraft =
  | { kind: 'draft'; title: string; start: Date; end: Date; assumed: Array<'length'>; said: { day: string; time: string }; /** s6 (E1) */ refused?: FieldRefusal[]; fromFields?: Array<'title' | 'day' | 'time'> }
  | { kind: 'unclear'; missing: string[]; sentence: string; /** s10Z (F5a): what it did read (readOf: its title, day, time) */ read: string[]; /** s6 (E1) */ refused?: FieldRefusal[];
      /** v6.8.8.10 s1 (0.1): whether a day or a time was read from his words (an AM/PM question counts: he said a time); absent: yes */ when?: boolean };

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monthIndex = (w: string) => MONTHS.findIndex(m => m.startsWith(w.slice(0, 3)));

export function dayOf(t: string, now: Date): { day: Date; said: string } | null {
  const today = midnight(now);
  let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? { day: d, said: m[0] } : null; }
  const monthRe = `(${MONTHS.map(x => `${x}|${x.slice(0, 3)}`).join('|')})\\.?`;
  m = new RegExp(`\\b${monthRe}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`).exec(t)
    ?? null;
  let mi = -1, dd = 0, yy: number | null = null, said = '';
  if (m) { mi = monthIndex(m[1]); dd = +m[2]; yy = m[3] ? +m[3] : null; said = m[0]; }
  else {
    const r = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${monthRe}(?:,?\\s+(\\d{4}))?\\b`).exec(t);
    if (r) { mi = monthIndex(r[2]); dd = +r[1]; yy = r[3] ? +r[3] : null; said = r[0]; }
  }
  if (mi >= 0) {
    let d = new Date(yy ?? today.getFullYear(), mi, dd);
    if (d.getMonth() !== mi) return null;
    if (yy == null && d < today) d = new Date(today.getFullYear() + 1, mi, dd);
    return { day: d, said };
  }
  m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
    let d = new Date(y, +m[1] - 1, +m[2]);
    if (d.getMonth() !== +m[1] - 1) return null;
    if (!m[3] && d < today) d = new Date(y + 1, +m[1] - 1, +m[2]);
    return { day: d, said: m[0] };
  }
  if (/\bday after tomorrow\b/.test(t)) return { day: addDays(today, 2), said: 'the day after tomorrow' };
  if (/\btomorrow\b/.test(t)) return { day: addDays(today, 1), said: 'tomorrow' };
  if (/\b(today|tonight|this (?:morning|afternoon|evening))\b/.test(t)) return { day: today, said: 'today' };
  m = /\bin (\d{1,3}|a|one|two|three|four|five|six|seven|ten) (day|week)s?\b/.exec(t);
  if (m) { const n = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1]]; return { day: addDays(today, n * (m[2] === 'week' ? 7 : 1)), said: m[0] }; }
  const wd = WEEKDAYS.findIndex(w => new RegExp(`\\b${w}\\b`).test(t));
  if (wd >= 0) {
    let n = (wd - today.getDay() + 7) % 7;
    if (new RegExp(`\\bnext ${WEEKDAYS[wd]}\\b`).test(t) && n === 0) n = 7;
    return { day: addDays(today, n), said: WEEKDAYS[wd][0].toUpperCase() + WEEKDAYS[wd].slice(1) };
  }
  m = /\b(?:on )?the (\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
  if (m) { let d = new Date(today.getFullYear(), today.getMonth(), +m[1]); if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, +m[1]); return d.getDate() === +m[1] ? { day: d, said: m[0] } : null; }
  return null;
}

export type Clock = { h: number; m: number } | 'ambiguous';
/* v6.8.8.8 s8 (Gate X2). Cause (Ty's first spoken run, 12-12: "Add CTA luncheon to my calendar on Tuesday at 1230 p.m." gave
   "I need a start time" twice): the recognizer writes a clock time as three or four digits ("930 am", "1230 p.m."), and a
   time was read only as one or two digits with an optional ":mm". Three or four digits before a meridiem are now a clock
   time: the last two digits are the minutes. Without a meridiem they stay unread (a year or a count is not a time). The
   reminder's draft reads its times here too (senses/reminderCreate.ts timesOf); a timer is a length, not a clock time. */
const CLOCK_NUM = '(\\d{1,2}(?::\\d{2})?|\\d{3,4})';
function clock(raw: string, mer?: string | null): Clock | null {
  if (/^\d{3,4}$/.test(raw) && !mer) return null;
  const [hs, ms = '0'] = /^\d{3,4}$/.test(raw) ? [raw.slice(0, -2), raw.slice(-2)] : raw.split(':'); let h = +hs!; const m = +ms;
  if (!Number.isFinite(h) || !Number.isFinite(m) || m > 59) return null;
  const pm = mer ? /^p/.test(mer) : null;
  if (pm === null) { if (h >= 13 && h <= 23) return { h, m }; if (h === 0) return { h: 0, m }; return raw.includes(':') && h <= 12 ? 'ambiguous' : 'ambiguous'; }
  if (h < 1 || h > 12) return null;
  if (pm && h !== 12) h += 12; if (!pm && h === 12) h = 0;
  return { h, m };
}
const MER = '(a\\.?m\\.?|p\\.?m\\.?)';
export function timesOf(t: string): { start: Clock; end?: Clock; said: string } | null {
  if (/\bat noon\b|\bnoon\b/.test(t)) return { start: { h: 12, m: 0 }, said: 'noon' };
  if (/\bat midnight\b/.test(t)) return { start: { h: 0, m: 0 }, said: 'midnight' };
  // "from 2 to 3 pm", "2-3pm", "2pm to 3:30pm", "between 2 and 3 pm"
  let m = new RegExp(`\\b(?:from |between )?${CLOCK_NUM}\\s*${MER}?\\s*(?:-|–|to|until|and)\\s*${CLOCK_NUM}\\s*${MER}`).exec(t);
  if (m && /\b(from|between)\b|-|–/.test(m[0])) {
    const endC = clock(m[3], m[4]), startC = clock(m[1], m[2] ?? m[4]);
    if (startC && endC) return { start: startC, end: endC, said: m[0].trim() };
  }
  m = new RegExp(`\\b(?:at |@ ?)?${CLOCK_NUM}\\s*${MER}(?=\\W|$)`).exec(t);
  if (m) { const c = clock(m[1], m[2]); if (c) { const u = new RegExp(`\\buntil ${CLOCK_NUM}\\s*${MER}?`).exec(t); return { start: c, ...(u ? { end: clock(u[1], u[2] ?? m[2]) ?? undefined } : {}), said: m[0].trim() }; } }
  m = /\bat (\d{1,2}(?::\d{2})?)\b(?!\s*(?:minutes?|mins?|hours?|days?|%))/.exec(t);
  if (m) { const c = clock(m[1]); if (c) return { start: c, said: m[0] }; }
  m = /\b(\d{1,2}:\d{2})\b/.exec(t);
  if (m) { const c = clock(m[1]); if (c) return { start: c, said: m[0] }; }
  return null;
}

function lengthOf(t: string): number | null {
  if (/\bhalf an hour\b|\bhalf-hour\b/.test(t)) return 30;
  if (/\ban hour and a half\b/.test(t)) return 90;
  if (/\bquarter of an hour\b/.test(t)) return 15;
  const m = /\b(\d{1,3}(?:\.\d)?|a|an|one|two|three|four|five|ten|fifteen|twenty|thirty|forty-five|fortyfive|sixty|ninety)[\s-]?(minute|min|hour|hr)s?\b/.exec(t);
  if (!m) return null;
  const n = /^[\d.]+$/.test(m[1]) ? Number(m[1]) : NUM[m[1]];
  if (!n) return null;
  return Math.round(/^h/.test(m[2]) ? n * 60 : n);
}

const GENERIC = new Set(['event', 'meeting', 'appointment', 'call', 'an event', 'a meeting', 'an appointment', 'a call', 'something', 'it', 'this', 'that']);
function titleOf(original: string): string | null {
  const q = /["“]([^"”]{2,120})["”]/.exec(original) ?? /(?:^|\s)'([^']{2,120})'(?:\s|$|[.,!?])/.exec(original);
  if (q) return q[1].trim();
  const t = tidy(original).replace(/^(?:hey |ok(?:ay)? )?(?:tai[\s,.:!-]+)?(?:please |can you |could you |would you |i'd like you to |i want you to )*/i, '');
  const stop = /\s(?:on|at|for|from|between|this|next|tomorrow|today|tonight|in \d|in (?:a|one|two|three) (?:day|week)|to (?:my|the) calendar|on (?:my|the) calendar|in (?:my|the) calendar|lasting|that lasts|starting|until|,|\.|$)/i;
  const named = /\b(?:called|titled|named|labell?ed)\s+(.+)/i.exec(t);
  let phrase: string | null = null;
  if (named) phrase = named[1].split(stop)[0];
  else {
    const v = /\b(?:add|create|schedule|book|put|make|set up)\s+(.+)/i.exec(t);
    if (v) {
      let rest = v[1];
      // "… meeting with Sam on Friday" keeps "with Sam"
      const noun = /^(.*?\b(?:event|meeting|appointment|call)\b(?:\s+with\s+[^,.!?]+?)?)(?=\s+(?:on|at|for|from|this|next|tomorrow|today|tonight|in|to (?:my|the)|until)\b|[,.!?]|$)/i.exec(rest);
      rest = noun ? noun[1] : rest.split(stop)[0];
      phrase = rest;
    }
  }
  if (!phrase) return null;
  phrase = phrase.replace(/\b(?:\d{1,3}|a|an|one|two|three|four|five|ten|fifteen|twenty|thirty|forty-five|sixty|ninety)[\s-]?(?:minute|min|hour|hr)s?(?:-long| long)?\b/gi, ' ')
    .replace(/(?:^|\s)(?:an?|the|my|new)\s+/gi, ' ')
    .replace(/\b(?:quick|short|calendar)\b/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^[-–,.\s]+|[-–,.\s]+$/g, '');
  if (!phrase || GENERIC.has(phrase.toLowerCase())) return null;
  return (phrase[0].toUpperCase() + phrase.slice(1)).slice(0, 200);
}

/** v6.8.8.8 s8 (X2): what a draft did read of his words (its name, the day, the time, as he said them), for the line that
 *  says what is still missing. Pure. */
export function readOf(title: string | null, day: string | null | undefined, time: string | null | undefined): string[] {
  return [title ? `“${title}”` : null, day ? day.replace(/[.,!?]+$/, '') : null, time ? time.replace(/[.,!?]+$/, '') : null].filter((x): x is string => !!x);
}
/** v6.8.8.8 s10Z (F6): a title said inside one pair of quote marks, whether or not it already carries its own (the duplicate
 *  guard's title arrives quoted, capabilities/phase2.ts; Ty heard ““Pack”” on 12-13). Pure. */
export const quotedTitle = (title: string): string => `“${String(title ?? '').trim().replace(/^["“”'‘’]+|["“”'‘’]+$/g, '').trim()}”`;
/** X2: the line for a draft that lacks a part: what she read, then what she needs; the example only when she read nothing. */
export function unclearLine(lead: string, read: readonly string[], missing: readonly string[], example: string): string {
  return read.length ? `${lead}: I heard ${read.join(', ')}, and I need ${missing.join(' and ')}.` : `${lead}: I need ${missing.join(' and ')}. For example: ${example}`;
}

/** The exact event the owner asked for, or what is missing. Never writes; never guesses AM/PM, the day or the title. */
export function draftCalendarEvent(text: string, now = new Date(), fields?: DraftFields | null): CalendarDraft {
  const t = norm(text);
  /* v6.8.8.9 s6 (E1, E2, E2b): the brain's fields first, each checked (draftFields.ts); a field left empty or refused is read
     from his sentence as before (titleOf's patterns are used only then). */
  const f = checkFields(fields, text, now, { dayOf, timesOf, norm });
  const day = f.day ?? dayOf(t, now), times: { start: Clock; end?: Clock; said: string } | null = f.time ?? timesOf(t), title = f.title ?? titleOf(text);
  const fromFields = ([f.title ? 'title' : null, f.day ? 'day' : null, f.time ? 'time' : null] as const).filter((x): x is 'title' | 'day' | 'time' => !!x);
  const extra = { ...(f.refused.length ? { refused: f.refused } : {}) };
  const missing: string[] = [];
  if (!title) missing.push('what to call it');
  if (!day) missing.push('which day');
  if (!times) missing.push('a start time');
  else if (times.start === 'ambiguous') missing.push('whether the time is AM or PM');
  const read = readOf(title, day?.said, times && times.start !== 'ambiguous' ? times.said : null);
  if (missing.length) return { kind: 'unclear', missing, read, sentence: unclearLine('I didn’t add anything', read, missing, '“Add Dentist on Friday, November 7 at 3 PM for 30 minutes.”'), when: !!(day || times), ...extra };
  const s = times!.start as { h: number; m: number };
  const start = new Date(day!.day.getFullYear(), day!.day.getMonth(), day!.day.getDate(), s.h, s.m);
  const assumed: Array<'length'> = [];
  let end: Date;
  const endC = times!.end && times!.end !== 'ambiguous' ? times!.end : null;
  if (endC) { end = new Date(start.getFullYear(), start.getMonth(), start.getDate(), endC.h, endC.m); if (end <= start) end = new Date(end.getTime() + DAY); }
  else { const len = lengthOf(t); if (len == null) assumed.push('length'); end = new Date(start.getTime() + (len ?? 30) * 60000); }
  if (start.getTime() < now.getTime() - 60000) return { kind: 'unclear', missing: ['a time that hasn’t passed'], read, sentence: `I didn’t add anything: ${sayDate(start, { time: true, now })} has already passed.` };
  if (start.getTime() - now.getTime() > 2 * 366 * DAY) return { kind: 'unclear', missing: ['a day within two years'], read, sentence: 'I didn’t add anything: that day is more than two years away. Please check the year.' };
  if (end.getTime() - start.getTime() > DAY) return { kind: 'unclear', missing: ['a length under a day'], read, sentence: 'I didn’t add anything: an event from a conversation can last at most a day.' };
  return { kind: 'draft', title: title!, start, end, assumed, said: { day: day!.said, time: times!.said.replace(/[.,!?]+$/, '') }, ...extra, ...(fromFields.length ? { fromFields } : {}) };
}

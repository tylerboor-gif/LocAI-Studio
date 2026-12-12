// ── senses/calendarRange.ts (v6.8.6.2 Gate B) — which days a calendar question is about ──────────────────────────────
// Deterministic, local and model-free: "today", "tomorrow", "Thursday", "next week", "the 14th", "November 14",
// "in 10 days", "this weekend". Anything else is the v6.8.5 default (today and the next 6 days). A range never exceeds
// 90 days and never starts before today's midnight minus nothing (past days are allowed only when named: "yesterday").
import { CALENDAR_RANGE_MAX_DAYS } from '../capabilities/declared';
import { sayDate } from '../dateWords';

export interface CalendarRange { start: Date; end: Date; label: string; isDefault: boolean }
const DAY = 86400000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// v6.8.8.8 s7 Gate S: a named day's label is the one way she says a date (dateWords.ts), measured from the turn's now.
const oneDay = (now: Date) => (d: Date, label?: string): CalendarRange => ({ start: d, end: addDays(d, 1), label: label ?? sayDate(d, { now }), isDefault: false });

export const DEFAULT_CALENDAR_DAYS = 7;
export const defaultCalendarRange = (now: Date): CalendarRange => ({ start: midnight(now), end: addDays(midnight(now), DEFAULT_CALENDAR_DAYS), label: `the next ${DEFAULT_CALENDAR_DAYS} days`, isDefault: true });

/** The day range a calendar question asks about (local time). */
export function calendarRange(text: string, now = new Date()): CalendarRange {
  const t = text.toLowerCase().replace(/[’']/g, "'");
  const today = midnight(now), one = oneDay(now);
  if (/\btoday\b|\btonight\b|\bthis (?:morning|afternoon|evening)\b/.test(t)) return one(today, 'today');
  if (/\bday after tomorrow\b/.test(t)) return one(addDays(today, 2));
  if (/\btomorrow\b/.test(t)) return one(addDays(today, 1), 'tomorrow');
  if (/\byesterday\b/.test(t)) return one(addDays(today, -1), 'yesterday');
  if (/\bthis weekend\b|\bthe weekend\b/.test(t)) { const sat = addDays(today, (6 - today.getDay() + 7) % 7); return { start: sat, end: addDays(sat, 2), label: 'this weekend', isDefault: false }; }
  if (/\bnext week\b/.test(t)) { const mon = addDays(today, ((8 - today.getDay()) % 7) || 7); return { start: mon, end: addDays(mon, 7), label: 'next week', isDefault: false }; }
  if (/\bthis week\b/.test(t)) return { start: today, end: addDays(today, 7 - today.getDay() || 7), label: 'this week', isDefault: false };
  if (/\bnext month\b/.test(t)) { const s = new Date(today.getFullYear(), today.getMonth() + 1, 1); return { start: s, end: new Date(s.getFullYear(), s.getMonth() + 1, 1), label: 'next month', isDefault: false }; }
  // Gate S R1 (CAL-02): "2026-11-20" (a local day) and "11/20" fell through to the 7-day default, so a far day was
  // answered from the wrong week.
  const isoDay = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
  if (isoDay) {
    const d = new Date(Number(isoDay[1]), Number(isoDay[2]) - 1, Number(isoDay[3]));
    if (d.getMonth() === Number(isoDay[2]) - 1 && Math.abs(d.getTime() - today.getTime()) / DAY < CALENDAR_RANGE_MAX_DAYS) return one(d);
  }
  const slash = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t);
  if (slash) {
    const month = Number(slash[1]) - 1, day = Number(slash[2]), year = slash[3] ? (slash[3].length === 2 ? 2000 + Number(slash[3]) : Number(slash[3])) : today.getFullYear();
    let d = new Date(year, month, day);
    if (!slash[3] && d < today) d = new Date(year + 1, month, day);
    if (d.getMonth() === month && d.getDate() === day && Math.abs(d.getTime() - today.getTime()) / DAY < CALENDAR_RANGE_MAX_DAYS) return one(d);
  }
  const inDays = /\bin (\d{1,2}) days?\b/.exec(t);
  if (inDays) return one(addDays(today, Math.min(Number(inDays[1]), CALENDAR_RANGE_MAX_DAYS - 1)));
  const next = /\bnext (\w+day)\b/.exec(t);
  const wd = WEEKDAYS.findIndex(w => new RegExp(`\\b${w}\\b`).test(t));
  // "Thursday" is the next Thursday (today counts); "next Thursday" never means today.
  if (wd >= 0) { let d = (wd - today.getDay() + 7) % 7; if (next && next[1] === WEEKDAYS[wd] && d === 0) d = 7; return one(addDays(today, d)); }
  const md = new RegExp(`\\b(${MONTHS.map(m => `${m}|${m.slice(0, 3)}`).join('|')})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(t);
  if (md) {
    const month = MONTHS.findIndex(m => m.startsWith(md[1].slice(0, 3))), day = Number(md[2]);
    let d = new Date(today.getFullYear(), month, day);
    if (d < today) d = new Date(today.getFullYear() + 1, month, day);
    if (d.getMonth() === month && (d.getTime() - today.getTime()) / DAY < CALENDAR_RANGE_MAX_DAYS) return one(d);
  }
  const nth = /\b(?:the|on)\s+(\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
  if (nth) {
    const day = Number(nth[1]);
    let d = new Date(today.getFullYear(), today.getMonth(), day);
    if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, day);
    if (d.getDate() === day) return one(d);
  }
  return defaultCalendarRange(now);
}

/** Clamp a requested range to at most 90 days and to valid dates. */
export function clampCalendarRange(start: Date, end: Date): { start: Date; end: Date } {
  const s = Number.isFinite(start.getTime()) ? start : new Date();
  let e = Number.isFinite(end.getTime()) && end > s ? end : addDays(midnight(s), DEFAULT_CALENDAR_DAYS);
  if (e.getTime() - s.getTime() > CALENDAR_RANGE_MAX_DAYS * DAY) e = new Date(s.getTime() + CALENDAR_RANGE_MAX_DAYS * DAY);
  return { start: s, end: e };
}

/** Gate S R1 (CAL-02): a question that asks to READ the owner's calendar ("what's on my calendar tomorrow?", "am I free
 *  on Friday?", "any meetings next week?"). Deterministic and local. A request to add, move or delete an event is not a
 *  read (it goes through the confirmed preview card, never a model tool). */
/** Gate S R2: a request to add, move or delete an event (never a model tool; the confirmed preview card only). */
export function calendarChangeRequest(text: string): boolean {
  return /\b(add|create|schedule|book|put|move|reschedule|delete|remove|cancel)\b[^.?!]{0,60}\b(event|meeting|appointment|calendar)\b/.test(text.toLowerCase().replace(/[’']/g, "'"))
    || /\bcalendar_(create|delete|add|write)\b/i.test(text);
}
export function calendarReadRequest(text: string): boolean {
  const t = text.toLowerCase().replace(/[’']/g, "'");
  if (calendarChangeRequest(text)) return false;
  return /\b(calendar|schedule|agenda)\b/.test(t) && /\b(what|what's|whats|anything|any|show|read|check|look|tell|do i have|have i got|is there|on)\b/.test(t)
    || /\b(am i (free|busy)|do i have (any )?(meetings?|events?|appointments?)|any (meetings?|events?|appointments?))\b/.test(t);
}

/** v6.8.6.3 Gate S round 2 (CORR-05): a calendar question LocAI does NOT read host-first, but which is still clearly about
 *  the owner's calendar ("What appointments are coming up tomorrow?", "Anything on my plate for Friday?", "Am I booked this
 *  afternoon?"). It is routed as `calendar` by LocAI's rule, so it reaches Apple's calendar tool (model-tool path, held and
 *  checked as before) instead of depending on the router model's guess (round 1 B.5: the router said `unknown`, Qwen
 *  answered with no read). Never a change request, never a host-first question. */
export function calendarToolRequest(text: string): boolean {
  const t = text.toLowerCase().replace(/[’']/g, "'");
  if (calendarChangeRequest(text) || calendarReadRequest(text)) return false;
  const when = /\b(today|tonight|tomorrow|this (morning|afternoon|evening|week|weekend)|next (week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|coming up|later|upcoming)\b/;
  const what = /\b(appointments?|meetings?|events?|plans?|on my plate|booked|commitments?|engagements?)\b|\bam i (booked|free|busy)\b/;
  return what.test(t) && when.test(t) && /\?\s*$|^(what|whats|what's|any|anything|do|am|is|are|when|tell|show)\b/.test(t.trim());
}

/** Gate S R2: does a calendar reply name a year or month that none of the calendar reads covered (nor today)? Round 2:
 *  Apple read November 2026 and answered "February 2025". Deterministic; used on Apple's held calendar reply. */
const MONTH_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s+\d{1,2}(?:st|nd|rd|th)?\b/g;
export function calendarReplyContradicts(reply: string, ranges: ReadonlyArray<{ start: string; end: string }>, now = new Date()): string | null {
  const years = new Set<number>([now.getFullYear()]), months = new Set<number>([now.getMonth()]);
  for (const r of ranges) {
    const s = new Date(r.start), e = new Date(Date.parse(r.end) - 1);
    if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime())) continue;
    for (let d = new Date(s.getFullYear(), s.getMonth(), 1); d <= e; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) { years.add(d.getFullYear()); months.add(d.getMonth()); }
  }
  for (const m of reply.matchAll(/\b(19|20)\d{2}\b/g)) if (!years.has(Number(m[0]))) return `the year ${m[0]}`;
  for (const m of reply.matchAll(MONTH_RE)) {
    const i = MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3)));
    if (i >= 0 && !months.has(i)) return `${m[0].trim()}`;
  }
  return null;
}

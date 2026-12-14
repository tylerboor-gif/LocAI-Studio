// ── dateWords.ts (v6.8.8.8 s7 Gate S) — one way of saying a date, wherever TIA says or shows one ─────────────────────
// Ty, 12-09: full day and month names. The weekday and the month in full, the day, the year only when it is not this
// year, and the time when there is one: "Saturday, December 12", "Saturday, December 12, 2027", "Saturday, December 12 at
// 3:30 PM". The caller says whether there is a time (an all-day event or a due day has none). English words, en-US
// order, in this Mac's time zone. A date kept as a file name, a stored key or a machine-read value keeps its own form and
// does not come here. The guard test (tests/live-session/v6888-s7-date-words.ts) fails when a date is worded by hand
// anywhere else in src/utils/tai.

const LOCALE = 'en-US';
type At = Date | number | string;

export interface DateWordsOptions {
  /** The moment "this year" is measured from. Default: the Mac's clock now. Tests always pass one. */
  now?: Date | number;
  /** Say the time of day too ("at 3:30 PM"). Default false. */
  time?: boolean;
  /** "always": say the year even in this year. Only for the clock line that tells a model which year it is, and for a
   *  kept text (minutes, a transcript, a saved conversation, a memory), which is read in years to come. */
  year?: 'always';
}

const toDate = (at: At): Date => (at instanceof Date ? at : new Date(at));
const valid = (d: Date) => Number.isFinite(d.getTime());
// Some engines put a narrow or no-break space before AM/PM; she says one plain space.
const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

/** The time of day as she says it: "3:30 PM". */
export function sayTime(at: At): string {
  const d = toDate(at);
  return valid(d) ? plain(d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })) : '';
}

/** The weekday alone, for a day within the week ahead ("until Monday"): "Monday". */
export function sayWeekday(at: At): string {
  const d = toDate(at);
  return valid(d) ? d.toLocaleDateString(LOCALE, { weekday: 'long' }) : '';
}

/** A day of the year with no year and no weekday (a birthday): "March 4". `month` is 1 to 12. */
export function sayDayOfYear(month: number, day: number): string {
  const d = new Date(2000, month - 1, day);
  return d.getMonth() === month - 1 ? d.toLocaleDateString(LOCALE, { month: 'long', day: 'numeric' }) : '';
}

const dayWords = (d: Date, o: DateWordsOptions) => {
  const year = o.year === 'always' || d.getFullYear() !== toDate(o.now ?? new Date()).getFullYear();
  return plain(d.toLocaleDateString(LOCALE, { weekday: 'long', month: 'long', day: 'numeric', ...(year ? { year: 'numeric' } : {}) }));
};

/** A date as she says it: "Saturday, December 12", with ", 2027" in another year and " at 3:30 PM" when `time`.
 *  An unreadable date gives "". */
export function sayDate(at: At, o: DateWordsOptions = {}): string {
  const d = toDate(at);
  if (!valid(d)) return '';
  return o.time ? `${dayWords(d, o)} at ${sayTime(d)}` : dayWords(d, o);
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** A span as she says it. One day: "Saturday, December 12" or "Saturday, December 12 from 3:30 PM to 4:30 PM".
 *  Two days: "Saturday, December 12 to Monday, December 14" (each with its time when `time`). The end is the last moment
 *  said, inclusive: a caller holding an exclusive end (the midnight after) passes the day before. */
export function sayDateRange(start: At, end: At, o: DateWordsOptions = {}): string {
  const a = toDate(start), b = toDate(end);
  if (!valid(a)) return '';
  if (!valid(b) || sameDay(a, b)) return o.time && valid(b) ? `${dayWords(a, o)} from ${sayTime(a)} to ${sayTime(b)}` : sayDate(a, o);
  return `${sayDate(a, o)} to ${sayDate(b, o)}`;
}

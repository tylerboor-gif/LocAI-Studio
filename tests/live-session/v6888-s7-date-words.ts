// v6.8.8.8 session 7, Gate S (S1 to S3): one way of saying a date [Ty 12-09: full day and month names].
// S1 dateWords.ts words every date she says or shows: the full weekday and month, the day, the year only when it is not this
// year, the time when there is one; and a span. S2 every place in src/utils/tai that worded a date itself uses it, and a scan
// fails when a date is worded by hand anywhere else there (the places that keep a machine form are listed below, each with why).
// S3 what a model is sent changes with it (the calendar read's lines, the handover note's day, the clock line, memories); the
// replay's judge and cases carry no date wording, so no case turns on the old short form.
// Every "now" here is fixed (house rule 20: no test depends on today's date). Made-up events and notes. No Mac, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { sayDate, sayDateRange, sayTime, sayWeekday, sayDayOfYear } from '../../src/utils/tai/dateWords';
import { calendarRangeText, previewEvent, type CalendarEvent } from '../../src/utils/tai/senses/calendar';
import { calendarRange } from '../../src/utils/tai/senses/calendarRange';
import { rangeOfDays } from '../../src/utils/tai/senses/hostFirst';
import { readAnswerText } from '../../src/utils/tai/senses/calendarReplyGuard';
import { renderNote, renderCompactNote, templateSections, type HandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { nowLine, shortNowLine } from '../../src/utils/tai/now';
import { defaultMeetingTitle } from '../../src/utils/tai/scribe/scribeIntent';
import { sayDay, sayDays } from '../../src/utils/tai/errands/days';
import { resetDay } from '../../src/utils/tai/brains/pccQuota';
import { draftCalendarEvent } from '../../src/utils/tai/senses/calendarDraft';
import { defaultObjectName } from '../../src/utils/tai/objects/objectDesk';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 11, 12, 9, 0);   // Saturday, December 12, 2026, 9:00 AM local (fixed)
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);

/* ── S1: the one function ── */
proves({ ...C, id: 'v6888.s7.s1.a_date_is_full_weekday_and_month_the_year_only_in_another_year_the_time_when_there_is_one', sourceRef: 'dateWords.ts sayDate, sayTime, sayWeekday, sayDayOfYear' }, () => {
  assert.equal(sayDate(at(2026, 12, 12), { now: NOW }), 'Saturday, December 12', 'this year: no year');
  assert.equal(sayDate(at(2027, 12, 12), { now: NOW }), 'Sunday, December 12, 2027', 'another year: its year');
  assert.equal(sayDate(at(2025, 1, 3), { now: NOW }), 'Friday, January 3, 2025', 'a past year: its year');
  assert.equal(sayDate(at(2026, 12, 12, 15, 30), { now: NOW, time: true }), 'Saturday, December 12 at 3:30 PM', 'with a time');
  assert.equal(sayDate(at(2027, 1, 2, 0, 5), { now: NOW, time: true }), 'Saturday, January 2, 2027 at 12:05 AM', 'another year with a time');
  assert.equal(sayDate(at(2026, 12, 12, 15, 30), { now: NOW }), 'Saturday, December 12', 'no time unless the caller says there is one (an all-day event has none)');
  assert.equal(sayDate(at(2026, 12, 12), { now: NOW, year: 'always' }), 'Saturday, December 12, 2026', 'the clock line and kept text: always the year');
  assert.equal(sayDate(at(2026, 12, 12, 15, 30).getTime(), { now: NOW.getTime(), time: true }), 'Saturday, December 12 at 3:30 PM', 'a number in, a number for now');
  assert.equal(sayDate(at(2026, 12, 12, 15, 30).toISOString(), { now: NOW, time: true }), 'Saturday, December 12 at 3:30 PM', 'an ISO string in (local time out)');
  assert.equal(sayDate('not a date', { now: NOW }), '', 'an unreadable date is said as nothing'); assert.equal(sayDate(Number.NaN), '');
  assert.equal(sayTime(at(2026, 12, 12, 9, 0)), '9:00 AM'); assert.equal(sayTime(at(2026, 12, 12, 12, 0)), '12:00 PM'); assert.doesNotMatch(sayTime(at(2026, 12, 12, 21, 7)), /[  ]/, 'one plain space before PM');
  assert.equal(sayWeekday(at(2026, 12, 14)), 'Monday');
  assert.equal(sayDayOfYear(3, 4), 'March 4', 'a birthday: no weekday, no year'); assert.equal(sayDayOfYear(2, 29), 'February 29'); assert.equal(sayDayOfYear(2, 30), '', 'no such day');
});

proves({ ...C, id: 'v6888.s7.s1.a_span_is_one_day_said_once_or_both_days_named', sourceRef: 'dateWords.ts sayDateRange' }, () => {
  assert.equal(sayDateRange(at(2026, 12, 12, 15, 30), at(2026, 12, 12, 16, 30), { now: NOW, time: true }), 'Saturday, December 12 from 3:30 PM to 4:30 PM', 'one day with times: the day once');
  assert.equal(sayDateRange(at(2026, 12, 12), at(2026, 12, 12, 23, 59), { now: NOW }), 'Saturday, December 12', 'one day without times: one date');
  assert.equal(sayDateRange(at(2026, 12, 12), at(2026, 12, 14), { now: NOW }), 'Saturday, December 12 to Monday, December 14', 'two days: both named');
  assert.equal(sayDateRange(at(2026, 12, 12, 21, 0), at(2026, 12, 13, 1, 0), { now: NOW, time: true }), 'Saturday, December 12 at 9:00 PM to Sunday, December 13 at 1:00 AM', 'across midnight with times');
  assert.equal(sayDateRange(at(2026, 12, 31), at(2027, 1, 2), { now: NOW }), 'Thursday, December 31 to Saturday, January 2, 2027', 'across the new year: the year only on the day in another year');
  assert.equal(sayDateRange('junk', at(2026, 12, 14), { now: NOW }), '', 'an unreadable start says nothing');
  assert.equal(sayDateRange(at(2026, 12, 12, 15, 30), 'junk', { now: NOW, time: true }), 'Saturday, December 12 at 3:30 PM', 'an unreadable end: the start alone');
});

/* ── S2 and S3: the places use it, and what a model is sent follows ── */
const ev = (title: string, s: Date, e: Date, allDay = false): CalendarEvent => ({ title, start: s.toISOString(), end: e.toISOString(), allDay, calendar: 'Home', location: '' });
proves({ ...C, id: 'v6888.s7.s3.the_calendar_read_a_model_is_sent_says_each_day_the_one_way', sourceRef: 'senses/calendar.ts calendarRangeText, calendarContextText, previewEvent; senses/calendarRange.ts calendarRange; senses/hostFirst.ts rangeOfDays; senses/calendarReplyGuard.ts readAnswerText' }, () => {
  const events = [ev('Mix review', at(2026, 12, 14, 9), at(2026, 12, 14, 10)), ev('Studio day', at(2026, 12, 15), at(2026, 12, 16), true)];
  const read = calendarRangeText(events, at(2026, 12, 14), at(2026, 12, 16), false, 1500, NOW);
  assert.equal(read, "Ty's calendar, read on this Mac just now (Monday, December 14 to Tuesday, December 15, 2 events):\n- Monday, December 14 from 9:00 AM to 10:00 AM: Mix review\n- Tuesday, December 15 (all day): Studio day");
  assert.doesNotMatch(read, /\b(?:Mon|Tue|Dec),/, 'OLD: "Mon, Dec 14, 2026, 9:00 AM – 10:00 AM"');
  assert.match(calendarRangeText(events, at(2026, 12, 14), at(2026, 12, 16), true, 1500, NOW), /- Monday, December 14 from 9:00 AM to 10:00 AM: Mix review/, 'the default week reads the same lines');
  assert.match(calendarRangeText([], at(2027, 1, 4), at(2027, 1, 5), false, 1500, NOW), /no events on Monday, January 4, 2027\.$/, 'another year: with its year');
  assert.equal(calendarRange('what do I have on the 14th', NOW).label, 'Monday, December 14', "a named day's label");
  assert.equal(rangeOfDays('2026-12-14', '2026-12-16', NOW).label, 'Monday, December 14 to Wednesday, December 16', "the model's read_calendar span");
  assert.equal(rangeOfDays('2026-12-14', '2026-12-14', NOW).label, 'Monday, December 14');
  assert.equal(readAnswerText({ start: at(2026, 12, 14), end: at(2026, 12, 15), events: [events[0]!], label: '' } as never, NOW), 'Here is what your calendar actually shows for Monday, December 14: Mix review on Monday, December 14 at 9:00 AM.');
  const p = previewEvent({ title: 'Lunch', start: at(2026, 12, 14, 12), end: at(2026, 12, 14, 13) });
  assert.match(p.summary, /^Lunch · Monday, December 14(?:, 2026)? from 12:00 PM to 1:00 PM$/, 'the preview says the day once, with both times');
  const past = draftCalendarEvent('add lunch with Sam today at 8am', NOW);
  assert.equal(past.kind === 'unclear' && past.sentence, 'I didn’t add anything: Saturday, December 12 at 8:00 AM has already passed.');
});

const NOTE: HandoverNote = { schema: 'locai-tai-handover/1', writtenAt: at(2026, 12, 11, 20, 15).getTime(), by: 'template',
  sections: templateSections({ about: ['Ty plays bass in a trio.'], inProgress: [], lately: [{ at: at(2026, 12, 10, 18).getTime(), text: 'Ty chose new strings for the bass.' }] }, NOW.getTime()) };
proves({ ...C, id: 'v6888.s7.s3.the_handover_note_and_the_clock_line_say_the_day_the_one_way', sourceRef: 'memory/handoverNote.ts renderNote, renderCompactNote, latelyLine; now.ts nowLine, shortNowLine' }, () => {
  const qwen = renderNote(NOTE, undefined, NOW.getTime()), apple = renderCompactNote(NOTE, undefined, NOW.getTime());
  assert.match(qwen, /^\(Written Friday, December 11 at 8:15 PM by /, 'the header: the day and time (OLD: "Written Fri, Dec 11 at 8:15 pm")');
  assert.match(qwen, /\n- Thursday, December 10: Ty chose new strings for the bass\./, 'a Lately line: its day');
  assert.match(apple, /^\(Friday, December 11, by a template;/);
  assert.match(renderNote(NOTE, undefined, at(2027, 1, 3).getTime()), /^\(Written Friday, December 11, 2026 at 8:15 PM by /, 'read in the next year: the year is said');
  assert.match(nowLine(NOW), /^Right now it is Saturday, December 12, 2026, 9:00 AM, /, 'the clock line always carries the year: it is what tells every brain which year it is');
  assert.equal(shortNowLine(NOW), "It is Saturday, December 12, 2026, 9:00 AM, by Ty's Mac clock.");
});

proves({ ...C, id: 'v6888.s7.s2.her_lines_say_dates_the_one_way', sourceRef: 'scribe/scribeIntent.ts defaultMeetingTitle; errands/days.ts sayDay, sayDays; brains/pccQuota.ts resetDay; objects/objectDesk.ts defaultObjectName' }, () => {
  assert.equal(defaultMeetingTitle(at(2026, 10, 28, 14).getTime(), NOW.getTime()), 'Meeting · Wednesday, October 28 at 2:00 PM');
  assert.equal(sayDay('2026-12-11', NOW.getTime()), 'Friday, December 11'); assert.equal(sayDays('2026-12-11', '2026-12-13', NOW.getTime()), 'Friday, December 11 to Sunday, December 13');
  assert.equal(resetDay(at(2026, 12, 12, 17).getTime(), NOW.getTime()), '5:00 PM today', 'today and tomorrow stay the relative words they are');
  assert.equal(resetDay(at(2026, 12, 13, 17).getTime(), NOW.getTime()), 'tomorrow'); assert.equal(resetDay(at(2026, 12, 15).getTime(), NOW.getTime()), 'Tuesday', 'within the week: the weekday');
  assert.equal(resetDay(at(2026, 12, 21).getTime(), NOW.getTime()), 'Monday, December 21', 'beyond the week: the date (OLD: "Dec 21")');
  assert.equal(defaultObjectName(at(2026, 12, 12, 10), NOW), 'Object kept Saturday, December 12', 'OLD: "Object kept 12 December" (en-GB)');
});

/* ── S2: the scan. A date worded by hand anywhere in src/utils/tai outside dateWords.ts fails. ── */
const ONE = 'src/utils/tai/dateWords.ts';
const RULES: ReadonlyArray<[string, RegExp]> = [
  ['toLocaleDateString', /\.toLocaleDateString\(/],
  ['toLocaleString on a date (no arguments, or date or time parts)', /\.toLocaleString\(\s*\)|\.toLocaleString\([^)]*\{[^}]*\b(?:weekday|month|day|year|hour)\s*:/],
  ['Intl.DateTimeFormat with date parts', /Intl\.DateTimeFormat\([^)]*\{[^}]*\b(?:weekday|month|day|year)\s*:/],
  ['a weekday or month option', /\b(?:weekday|month)\s*:\s*['"](?:short|long|narrow)['"]/],
  ['a Date read out by toDateString, toUTCString or toGMTString', /\$\{[^}]*\.toDateString\(\)[^}]*\}|\.to(?:UTC|GMT)String\(/],
  ['an ISO day cut from toISOString', /\.toISOString\(\)\.(?:slice|substring|substr)\(\s*0\s*,\s*10\s*\)|\.toISOString\(\)\.split\(\s*['"]T['"]/],
  ['a day built from its parts', /\$\{[^}]*\.getFullYear\(\)[^}]*\}\s*-/],
  ['month or weekday names written out by hand', /['"](?:Jan|January)['"]\s*,\s*['"](?:Feb|February)['"]|['"](?:Sun|Sunday)['"]\s*,\s*['"](?:Mon|Monday)['"]/],
];
/** The places that keep a machine form. Each is a file name, a stored key or a value a program reads, never words she says. */
const KEEP: ReadonlyArray<{ file: string; line: string; why: string }> = [
  { file: 'src/utils/tai/acceptance.ts', line: 'acceptanceFileName', why: 'a file name (the acceptance report download)' },
  { file: 'src/utils/tai/bench/runner.ts', line: 'benchExportName', why: 'a file name (the bench export download)' },
  { file: 'src/utils/tai/scribe/minutesDelivery.ts', line: 'date = `${d.getFullYear()}-', why: 'a file name (minutesFileName: "Minutes – <title> – 2026-12-12.md")' },
  { file: 'src/utils/tai/errands/days.ts', line: 'return `${d.getFullYear()}-${String(d.getMonth() + 1)', why: "a stored key: an errand's day as YYYY-MM-DD (dayOf), read back by dayDate" },
  { file: 'src/utils/tai/brains/pccQuota.ts', line: 'const dayOf = (t: number)', why: "a stored key: the day Apple's gauge count belongs to" },
  { file: 'src/utils/tai/brains/paidSpend.ts', line: 'export const paidDayOf', why: "a stored key: the day a paid model's spend belongs to" },
  { file: 'src/utils/tai/standing/live.ts', line: 'const isoDay =', why: "a machine-read value: the calendar read's start and end days sent to LocAI Senses" },
  { file: 'src/utils/tai/senses/calendarReplyGuard.ts', line: 'const key = (d: Date)', why: 'a comparison key for two days, never shown or said' },
];
const files = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p.replace(/\\/g, '/')] : []; });
const OLD_LINES = [   // lines as they stood at d896dcc0, so the scan is shown to bite on each form it replaced
  "const fmt = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });",
  "const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });",
  "return `${r.title} was already done (${new Date(r.outcomeAt ?? r.attemptedAt).toLocaleString()}). I didn't do it again.`;",
  "const day = (d: string | number) => { const t = ts(d); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : 'an unknown date'; };",
  "for (const x of dates) if (x.date && key(x.date) !== key(own)) return `it puts “${e.title}” on ${x.text}, but it is on ${own.toDateString()}`;",
  "const opts = { weekday: 'short' as const };", "const MONTHS = ['Jan', 'Feb', 'Mar'];", "new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' }).format(d)",
];
provesStatic({ claim: undefined as never, id: 'v6888.s7.s2.no_date_is_worded_by_hand_in_src_utils_tai_outside_dateWords', sourceRef: 'src/utils/tai/**/*.ts(x) scanned against dateWords.ts and the KEEP list' }, () => {
  for (const l of OLD_LINES) assert.ok(RULES.some(([, re]) => re.test(l)), `the scan must catch: ${l}`);
  for (const ok of ["const n = count.toLocaleString('en-US');", "if (new Date(a).toDateString() === new Date(b).toDateString()) return time(t);", "const WEEKDAYS = ['sunday', 'monday'];", "sayDate(t, { time: true, now })"])
    assert.ok(!RULES.some(([, re]) => re.test(ok)), `the scan must let pass: ${ok}`);
  const hits: string[] = [], used = new Set<number>();
  for (const f of files('src/utils/tai')) {
    if (f === ONE) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      const rule = RULES.find(([, re]) => re.test(line)); if (!rule) return;
      const k = KEEP.findIndex(x => x.file === f && line.includes(x.line));
      if (k >= 0) { used.add(k); return; }
      hits.push(`${f}:${i + 1} (${rule[0]}): ${line.trim().slice(0, 140)}`);
    });
  }
  assert.deepEqual(hits, [], `a date is worded by hand outside ${ONE}: say it with sayDate or sayDateRange (or, for a file name, stored key or machine-read value, add it to KEEP with why)`);
  assert.deepEqual(KEEP.filter((_, k) => !used.has(k)).map(x => `${x.file}: ${x.line}`), [], 'every KEEP entry still names a line (the list only shrinks)');
  const one = readFileSync(ONE, 'utf8');
  assert.match(one, /const LOCALE = 'en-US';/); assert.match(one, /weekday: 'long', month: 'long', day: 'numeric'/, 'the one wording: full weekday and month');
});

/* ── S3: the replay's judge and its cases carry no date wording, so none turns on the old short form ── */
provesStatic({ claim: undefined as never, id: 'v6888.s7.s3.no_replay_case_or_judge_rule_turns_on_a_date_form', sourceRef: 'scripts/probe/replay-script.json expect.has/hasNot; scripts/probe/probes/replay-lib.mjs judge' }, () => {
  const DATEISH = /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)\b|\b20\d\d\b/;
  const script = JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')) as { turns: Array<{ id: string; expect?: { has?: string[]; hasNot?: string[] } }> };
  assert.ok(script.turns.length >= 20, 'the replay script is read');
  const dated = script.turns.flatMap(t => [...(t.expect?.has ?? []), ...(t.expect?.hasNot ?? [])].filter(s => DATEISH.test(s)).map(s => `${t.id}: ${s}`));
  assert.deepEqual(dated, [], 'no case expects or forbids a date in her words');
  const judge = readFileSync('scripts/probe/probes/replay-lib.mjs', 'utf8');
  assert.ok(!/toLocale(?:Date)?String|weekday|getDay\(|getMonth\(/.test(judge), 'the judge reads no date and words none');
});

finishEvidenceSuite('v6.8.8.8 session 7 Gate S — one way of saying a date');

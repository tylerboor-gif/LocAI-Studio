// ── errands/errand.ts (v6.8.8.6 session 5A, Gate F) — one task she can carry ──
//
// F2. Ty asks her to do something for him ("find my Chicago trip"; the turn facts' act_for_me, router/intents.ts). Apple on
// device reads his request once (ERRAND_SCHEMA: a short goal, whether it needs a trip's dates, the place in his words).
// When it needs a trip, she finds it herself: a read plan over the sources Ty has approved, without him naming where
// things live. Calendar (calendar-read on): the next 90 days, events whose title or place names the place he said, the
// earliest giving the days. Mail (mail-read on): messages whose subject names it (sender, subject and date only; no model
// is given a message body, readers.ts). The Shelf (its active folders): its own search, verified against the files, no
// word "shelf" needed. Spotlight (on, in the folders Ty chose): files whose name has it, changed in the last 120 days (F3's
// date filter). Each source answers with what it found, nothing, or why it was not read, and that goes on the record's
// `tried`. What she found is said with its source before anything is used, and a missing field is asked for, never
// guessed. The record is the launcher's (standing/client.ts errands), so it survives a restart and shows on Today.
// F1. His next turn after her question is read against the errand (REVISE_SCHEMA): yes, a change ("actually Saturday",
// turned into a day by the host, errands/days.ts), drop it, or something else. A change revises the same errand.
// F5. In session 5A an errand ends at "ready to act": the terms she gathered, shown on Today. She presses nothing.
// No phrase list: Apple reads his words; the host only matches the place he named against what the sources say.
// v6.9 session 6 (Spine pattern 1): one errand, one tool, and the host decides what his words do to it. `errandTurn` is the one way in: what waits for his
// answer is looked at first (`revise`), and only a message that is not about it starts something new. The days and the site he names are read by LocAI's own
// calendar words as well as by Apple. What she asked is kept with the errand at the launcher, so his answer finds it after a reload, a restart or from a
// new conversation; a yes from another conversation than the one a booking's step was read in reads the step again and presses nothing.
import { nativeInvoke, nativeConsent } from '../nativeClient';
import { dispatchCapability } from '../capabilities/dispatch';
import { asksHowThingsAre } from '../capabilities/actionState';
import { whileTurnDoing, type TurnDoing } from '../floor/turnFloor';   // v6.9 s7 (B2)
import type { CalendarEvent } from '../senses/calendar';
import { replayCalendarNow } from '../telemetry/replayCalendar';
import { replayRunning } from '../telemetry/replayGate';
import type { MailList } from '../senses/readers';
import type { SpotlightResult } from '../senses/spotlight';
import { shelfStatus, searchShelfDetailed, verifyPassages } from '../../knowing/shelf';
import { errandsList, errandSave, errandClose, errandAsk, type ErrandQuestion, type Errand, type ErrandEvidence, type ErrandTried, type ErrandFieldValue, type ErrandField } from '../standing/client';
import type { TaiResponderContext } from '../responder';
import { PERSONA_RECORD } from '../personaRecord';
import { dayOf, sayDay, sayDays, resolveDay, resolveReturn, daysSaid, daysAgainst, namesDay, clockOf } from './days';
import { siteAnswered, siteNamed } from './sites';
import { ofTheTrip, speaksOfIt, takesBack } from './underWay';
import { plateOf } from '../../../../scripts/tai-standing/plate.mjs';
import { plainYes } from './yes';
export { siteNamed, plainYes };
import { newTripErrand, withFindings, withAnswer, withDays, termsLine, fieldSaid, missingOf, gaveDays, FIELD_WORD, TRIP_FIELDS } from './record';
import { bookingsList, bookingStart, bookingStopFor, bookingYes, bookingStop, bookingGet, bookingProvide, bookingGoOn, bookingPaid, bookingEmail, bookingOnPhone, type Booking, type BookingNeed, type BookingSite } from '../standing/client';
import { alreadyLine, outcomeLine, termsSentence, NEED_WORD } from './booking';
import { browserUseAllowed } from '../browser/browserUsePrefs';   // v6.8.8.10 s4 (A1, B4)
import { resolveOrigin } from '../origin/turnOrigin';   // v6.9 s5 (A2)
import { runWebErrand, type WebErrandRun } from '../browser/computerUse';

const TIA = PERSONA_RECORD.spokenName;
export const ERRAND_DECIDE_MS = 8000;
/** How far ahead the calendar is read for a trip (the calendar's own limit). */
export const TRIP_AHEAD_DAYS = 90;
/** How far back Mail and Spotlight look for a trip's messages and files. */
export const TRIP_BACK_DAYS = 120;
/** Her question stays open for his answer this long. */
export const ERRAND_FOLLOW_MS = 10 * 60_000;

export const ERRAND_INSTRUCTIONS = `Read one request Ty made to ${TIA}. Fill in each field from his words only. Do not answer him.`;
export const ERRAND_SCHEMA = Object.freeze({ name: 'TaiErrand', fields: Object.freeze([
  { name: 'goal', kind: 'string', description: `What Ty asks ${TIA} to do, as a short title of a few words.` },
  { name: 'needs_trip', kind: 'boolean', description: 'True if doing it needs the days of a trip of his: finding the trip, or arranging something for it.' },
  // v6.9 session 6 (A2): the days he gives with the request, before the place, so that they are not put into it.
  { name: 'leaves', kind: 'string', description: 'The day he says he leaves or drops off the car, as he says it; empty if he gives no date.' },
  { name: 'returns', kind: 'string', description: 'The day he says he comes back or picks up the car, as he says it; empty if he gives no date.' },
  { name: 'place', kind: 'string', description: 'The city, airport or place that trip is to, in his words, such as Chicago or RDU. Empty when he names only a site to book on, a parking lot or dates.' },
  // v6.8.8.6 session 5B (G1): an errand that asks for a booking goes on to the practice site once it is ready.
  { name: 'wants_booking', kind: 'boolean', description: `True if he asks ${TIA} to book or reserve something for the trip (parking, a car, a room), not only to find it.` },
  { name: 'plate', kind: 'string', description: 'A licence plate he gives for the car, as he says it; empty if he gives none.' },
  // v6.8.8.6 session 6: where to book (the sites she knows), the lot and the times he names (H8: the lot is his to confirm).
  // v6.9 session 7 (0.1): `none` first, and it only says that a site may be meant: which one is never Apple's to say (errands/sites.ts).
  { name: 'site', kind: 'enum', choices: ['none', 'parkrdu', 'practice'], description: 'Where he asks her to book. Only when he explicitly names it in this message; otherwise none. parkrdu: parking at RDU, the Raleigh-Durham airport, on ParkRDU. practice: the practice site on this Mac.' },
  { name: 'lot', kind: 'string', description: 'The parking lot he names, in his words; empty if he names none.' },
  { name: 'in_time', kind: 'string', description: 'The time he says the car goes in or is dropped off, as he says it; empty if he gives none.' },
  { name: 'out_time', kind: 'string', description: 'The time he says the car comes out or is picked up, as he says it; empty if he gives none.' },
]) });
export const REVISE_INSTRUCTIONS = `${TIA} asked Ty about an errand she is doing for him. Read his reply and fill in each field from his words only. Do not answer him.`;
export const REVISE_SCHEMA = Object.freeze({ name: 'TaiErrandReply', fields: Object.freeze([
  { name: 'about_errand', kind: 'boolean', description: 'True if his reply answers her question about the errand or changes it; false if he talks about something else.' },
  { name: 'answer', kind: 'enum', choices: ['confirm', 'change', 'cancel', 'none'], description: 'confirm: he says the details are right. change: he gives a different value for one or more details. cancel: he asks her to drop the errand. none: anything else.' },
  { name: 'destination', kind: 'string', description: 'A place he now gives for the trip, in his words; empty if he gives none.' },
  { name: 'leaves', kind: 'string', description: 'A day he now gives for leaving, in his words; empty if he gives none.' },
  { name: 'returns', kind: 'string', description: 'A day he now gives for coming back, in his words; empty if he gives none.' },
  { name: 'plate', kind: 'string', description: 'A licence plate he now gives for the car, as he says it; empty if he gives none.' },
  { name: 'site', kind: 'enum', choices: ['none', 'parkrdu', 'practice'], description: 'Where he now says to book. Only when he explicitly names it in this message; otherwise none. parkrdu: parking at RDU on ParkRDU. practice: the practice site on this Mac.' },
  { name: 'lot', kind: 'string', description: 'A parking lot he now names, in his words; empty if he names none.' },
]) });
/* v6.8.8.6 session 5B (G2): his reply to the exact terms she read aloud. A yes counts only for the terms she just read (the
   digest she read is sent with it); anything else is not a yes. */
export const BOOKING_REPLY_INSTRUCTIONS = `${TIA} read Ty the exact terms of a booking and asked whether to press its button. Read his reply and fill in each field from his words only. Do not answer him.`;
export const BOOKING_REPLY_SCHEMA = Object.freeze({ name: 'TaiBookingReply', fields: Object.freeze([
  { name: 'about_booking', kind: 'boolean', description: 'True if his reply answers her question about the booking; false if he talks about something else.' },
  { name: 'answer', kind: 'enum', choices: ['yes', 'no', 'change', 'none'], description: 'yes: he tells her to go ahead (press it, go on, or he has done his part). no: he tells her not to, or to stop. change: he wants something about it different. none: anything else.' },
]) });
/* v6.8.8.6 session 6 (H4, H5): values he gives when she asks for them (times, the lot, his details), each checked by the
   launcher by its kind before it is kept; nothing else of his words is used. */
export const BOOKING_VALUES_INSTRUCTIONS = `${TIA} asked Ty for details to go on with a booking. Read his reply and fill in each field from his words only, exactly as he says it. Leave a field empty when he does not give it. Do not answer him.`;
const NEED_DESCRIPTION: Record<BookingNeed, string> = { inTime: 'The time the car goes in, as he says it.', outTime: 'The time the car comes out, as he says it.', lot: 'The parking lot he names.',
  plate: 'The licence plate, as he says it.', name: 'His name, as he gives it for the booking.', email: 'His email address, as he spells it.', phone: 'His phone number, as he says it.' };
export const bookingValuesSchema = (needs: readonly BookingNeed[]) => ({ name: 'TaiBookingValues', fields: [
  { name: 'about_booking', kind: 'boolean', description: 'True if his reply gives her what she asked for or talks about the booking.' },
  { name: 'stop', kind: 'boolean', description: 'True if he tells her to stop or drop the booking.' },
  ...needs.map(k => ({ name: k, kind: 'string', description: NEED_DESCRIPTION[k] })),
] });

type Decide = (prompt: string, instructions: string, schema: { name: string; fields: readonly unknown[] }, signal?: AbortSignal) => Promise<Record<string, unknown> | null>;
const appleDecide: Decide = async (prompt, instructions, schema, signal) => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', {
    prompt: prompt.slice(0, 1200), instructions, temperature: 0, schema: { name: schema.name, fields: schema.fields.map(f => ({ ...(f as object) })) },
  }, { signal, deadlineMs: ERRAND_DECIDE_MS, trace: false });
  return result?.values ?? null;
};

/** The sources Ty has approved, as the launcher's ledger and the Shelf say now. */
export interface ApprovedSources { calendar: boolean; mail: boolean; spotlight: boolean; shelf: string[] }
export async function approvedSources(): Promise<ApprovedSources> {
  const [c, s] = await Promise.all([nativeConsent().catch(() => null), shelfStatus().catch(() => null)]);
  const on = (id: string) => !!c?.capabilities.some(x => x.id === id && x.armed === true);
  return { calendar: on('calendar-read'), mail: on('mail-read'), spotlight: on('spotlight'), shelf: (s?.folders ?? []).filter(f => f.state === 'active').map(f => f.id) };
}

export interface Findings { evidence: ErrandEvidence[]; tried: ErrandTried[]; leaves?: ErrandFieldValue; returns?: ErrandFieldValue }
export interface ReadDeps {
  sources?: () => Promise<ApprovedSources>;
  calendar?: (start: Date, end: Date, ctx: TaiResponderContext) => Promise<CalendarEvent[]>;
  mail?: (subject: string, since: Date, ctx: TaiResponderContext) => Promise<MailList['messages']>;
  shelf?: (query: string, folders: string[], signal?: AbortSignal) => Promise<Array<{ id: string; rel: string; lines: string; text: string }>>;
  spotlight?: (name: string, modifiedAfter: Date, ctx: TaiResponderContext) => Promise<SpotlightResult[]>;
  now?: () => number;
}
const ids = (ctx: TaiResponderContext) => ({ ...(ctx.currentTurnId ? { turnId: ctx.currentTurnId } : {}), ...(ctx.sessionId ? { sessionId: ctx.sessionId } : {}), ...(ctx.signal ? { signal: ctx.signal } : {}) });
async function ran<T>(id: string, args: Record<string, unknown>, why: string, ctx: TaiResponderContext): Promise<T> {
  const r = await dispatchCapability<T>({ id, args, requestedBy: 'owner-intent', why, ...ids(ctx) });
  if (r.status !== 'ran' || !r.result) throw Object.assign(new Error(r.reason), { status: r.status });
  return r.result.value;
}
const defaults: Required<Omit<ReadDeps, 'now'>> = {
  sources: approvedSources,
  calendar: async (start, end, ctx) => (await ran<{ events: CalendarEvent[] }>('sense.calendar.read', { start: start.toISOString(), end: end.toISOString() }, 'Find a trip for an errand Ty asked for', ctx)).events,
  mail: async (subject, since, ctx) => (await ran<MailList>('sense.mail.read', { mode: 'search', subject, since: since.toISOString() }, 'Find a trip for an errand Ty asked for', ctx)).messages,
  shelf: async (query, folders, signal) => {
    const { passages } = await searchShelfDetailed(query, { folders, limit: 3, ...(signal ? { signal } : {}) });
    const { kept } = await verifyPassages(passages);
    return kept.map(p => ({ id: `${p.sourceId}:${p.range.start}-${p.range.end}`, rel: p.rel, lines: `lines ${p.range.start}–${p.range.end}`, text: p.text }));
  },
  spotlight: async (name, modifiedAfter, ctx) => (await ran<{ results: SpotlightResult[] }>('sense.spotlight.search', { query: name, modifiedAfter: modifiedAfter.toISOString() }, 'Find a trip for an errand Ty asked for', ctx)).results,
};

/** Does this text name the place (whole words, case ignored)? */
export function namesPlace(text: string, place: string): boolean {
  const p = place.trim().toLowerCase();
  if (p.length < 2) return false;
  return new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(text);
}
/** The days a calendar event covers: an all-day event's end is the day after its last day. Pure. */
export function eventDays(e: Pick<CalendarEvent, 'start' | 'end' | 'allDay'>): { leaves: string; returns: string } | null {
  const s = new Date(e.start), t = new Date(e.end);
  if (!Number.isFinite(s.getTime()) || !Number.isFinite(t.getTime())) return null;
  const last = e.allDay ? new Date(t.getTime() - 1) : t;
  return { leaves: dayOf(s), returns: dayOf(last < s ? s : last) };
}

/** The read plan for a trip to `place`, over the approved sources. Never throws: each source says what came of it. */
export async function findTrip(place: string, ctx: TaiResponderContext, deps: ReadDeps = {}): Promise<Findings> {
  const d = { ...defaults, ...deps }, now = (deps.now ?? Date.now)(), at = now;
  /* v6.8.8.8 s3 (A3): while a replay runs, the trip is read from the replay's made-up calendar only (senses/calendar.ts
     answers it there); Mail, the Shelf and his files are not read, and each says so, so nothing of his is found or said. */
  const sealed = replayCalendarNow();
  const src = sealed ? { ...(await d.sources().catch((): ApprovedSources => ({ calendar: false, mail: false, spotlight: false, shelf: [] }))), mail: false, spotlight: false, shelf: [] }
    : await d.sources().catch((): ApprovedSources => ({ calendar: false, mail: false, spotlight: false, shelf: [] }));
  const evidence: ErrandEvidence[] = [], tried: ErrandTried[] = [];
  if (sealed) for (const [source, what] of [['mail', 'Mail'], ['shelf', 'Shelf'], ['spotlight', 'Files']] as const) tried.push({ at, what, source, outcome: 'nothing', detail: 'Not read during a conversation replay: it reads only its made-up calendar.' });
  const failed = (e: unknown) => ((e as { status?: string })?.status === 'refused' ? 'not-approved' : 'failed') as ErrandTried['outcome'];
  const out: Findings = { evidence, tried };
  const reads: Array<Promise<void>> = [];
  // Calendar: the next 90 days (from yesterday, so a trip under way still counts).
  if (!src.calendar) tried.push({ at, what: 'Calendar', source: 'calendar', outcome: 'not-approved', detail: 'Reading the calendar is off.' });
  else reads.push(d.calendar(new Date(now - 86_400_000), new Date(now + TRIP_AHEAD_DAYS * 86_400_000), ctx).then(events => {
    const hits = events.filter(e => namesPlace(`${e.title} ${e.location ?? ''}`, place)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    for (const e of hits.slice(0, 5)) { const days = eventDays(e); evidence.push({ id: `calendar:${e.eventId ?? e.start}`, source: 'calendar', title: e.title, when: days ? sayDays(days.leaves, days.returns, now) : '', detail: e.location ?? '', at }); }
    const first = hits[0], days = first ? eventDays(first) : null;
    if (first && days) {
      const ref = `calendar:${first.eventId ?? first.start}`;
      out.leaves = { value: days.leaves, day: days.leaves, from: 'calendar', evidenceId: ref, confirmed: false, at };
      out.returns = { value: days.returns, day: days.returns, from: 'calendar', evidenceId: ref, confirmed: false, at };
    }
    tried.push({ at, what: 'Calendar, next 90 days', source: 'calendar', outcome: hits.length ? 'found' : 'nothing', detail: `${hits.length} event${hits.length === 1 ? '' : 's'} naming ${place}` });
  }, e => { tried.push({ at, what: 'Calendar', source: 'calendar', outcome: failed(e), detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  // Mail: subjects naming the place, the last 120 days (sender, subject and date only).
  if (sealed) { /* A3: not read (said above) */ } else if (!src.mail) tried.push({ at, what: 'Mail', source: 'mail', outcome: 'not-approved', detail: 'Reading Mail is off.' });
  else reads.push(d.mail(place, new Date(now - TRIP_BACK_DAYS * 86_400_000), ctx).then(msgs => {
    for (const m of msgs.slice(0, 5)) evidence.push({ id: `mail:${m.ref}`, source: 'mail', title: m.subject, when: m.date ? sayDay(dayOf(new Date(m.date)), now) : '', detail: m.from ? `from ${m.from}` : '', at });
    tried.push({ at, what: 'Mail subjects, last 120 days', source: 'mail', outcome: msgs.length ? 'found' : 'nothing', detail: `${msgs.length} message${msgs.length === 1 ? '' : 's'}` });
  }, e => { tried.push({ at, what: 'Mail', source: 'mail', outcome: failed(e), detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  // The Shelf: its own search over the folders Ty put on it (no word "shelf" needed), checked against the files.
  if (sealed) { /* A3 */ } else if (!src.shelf.length) tried.push({ at, what: 'Shelf', source: 'shelf', outcome: 'not-approved', detail: 'No folders are on the Shelf.' });
  else reads.push(d.shelf(`${place} trip`, src.shelf, ctx.signal).then(found => {
    const hits = found.filter(p => namesPlace(`${p.rel} ${p.text}`, place));
    for (const p of hits.slice(0, 3)) evidence.push({ id: `shelf:${p.id}`, source: 'shelf', title: p.rel, when: p.lines, detail: p.text.replace(/\s+/g, ' ').slice(0, 200), at });
    tried.push({ at, what: 'Shelf', source: 'shelf', outcome: hits.length ? 'found' : 'nothing', detail: `${hits.length} passage${hits.length === 1 ? '' : 's'}` });
  }, e => { tried.push({ at, what: 'Shelf', source: 'shelf', outcome: 'failed', detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  // Spotlight: file names with the place, changed in the last 120 days, in the folders Ty chose.
  if (sealed) { /* A3 */ } else if (!src.spotlight) tried.push({ at, what: 'Files', source: 'spotlight', outcome: 'not-approved', detail: 'Finding files is off.' });
  else reads.push(d.spotlight(place, new Date(now - TRIP_BACK_DAYS * 86_400_000), ctx).then(files => {
    for (const f of files.slice(0, 3)) evidence.push({ id: `spotlight:${f.path}`, source: 'spotlight', title: f.name, when: f.modified ? sayDay(dayOf(new Date(f.modified)), now) : '', detail: f.path, at });
    tried.push({ at, what: 'Files, last 120 days', source: 'spotlight', outcome: files.length ? 'found' : 'nothing', detail: `${files.length} file${files.length === 1 ? '' : 's'}` });
  }, e => { tried.push({ at, what: 'Files', source: 'spotlight', outcome: failed(e), detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  await Promise.all(reads);
  return out;
}

const SOURCE_WORD: Record<string, string> = { calendar: 'your calendar', mail: 'Mail', shelf: 'the Shelf', spotlight: 'your files' };
/** Her line after a read: what she found, each with its source, then the question. Host-written from the record. Pure. */
export function foundLine(e: Errand, now?: number): string {
  const where = e.fields.destination?.value || e.place, days = ['leaves', 'returns'] as const;
  if (!where) {
    if (!e.booking?.wanted) return 'Which trip do you mean? Tell me where you are going.';
    // v6.9 s6 (A2): a booking needs its days, and he can give them; where the trip is to is only one way to find them.
    const has = days.filter(k => e.fields[k]?.day);
    if (!has.length) return 'Which days is it for? Tell me the day you leave and the day you come back, or where the trip is to, and I’ll look for it.';
    if (has.length === 1) return `Got it, ${has[0] === 'leaves' ? 'leaving' : 'back'} ${fieldSaid(e.fields[has[0]!], now)}. Tell me ${FIELD_WORD[has[0] === 'leaves' ? 'returns' : 'leaves']}.`;
    return `Leaving ${fieldSaid(e.fields.leaves, now)} and back ${fieldSaid(e.fields.returns, now)}: is that right?`;
  }
  // v6.8.8.7 s5 (F4): each source and each finding once (a re-read of an open errand adds its rows again).
  const seen = e.evidence.filter((x, i, all) => all.findIndex(y => y.id === x.id) === i).slice(0, 2).map(x => `${x.source === 'calendar' ? 'In your calendar' : x.source === 'mail' ? 'In Mail' : x.source === 'shelf' ? 'On the Shelf' : 'In your files'}: “${x.title}”${x.when ? `, ${x.when}` : ''}.`);
  const off = [...new Set(e.tried.filter(t => t.outcome === 'not-approved').map(t => SOURCE_WORD[t.source ?? ''] ?? t.what))];
  const offLine = off.length ? ` I didn't look in ${off.join(' or ')}, because ${off.length === 1 ? 'that is' : 'those are'} off.` : '';
  const missing = missingOf(e);
  if (!seen.length) return `I didn't find your ${where} trip.${offLine} ${missing.length ? `Tell me ${missing.map(k => FIELD_WORD[k]).join(' and ')}.` : ''}`.replace(/\s+/g, ' ').trim();
  const ask = missing.length ? `Tell me ${missing.map(k => FIELD_WORD[k]).join(' and ')}.` : `Leaving ${fieldSaid(e.fields.leaves, now)} and back ${fieldSaid(e.fields.returns, now)}: is that right?`;
  return `I found your ${where} trip. ${seen.join(' ')}${offLine} ${ask}`.replace(/\s+/g, ' ').trim();
}
export function readyLine(e: Errand, now?: number): string { return `Got it: ${termsLine(e, now)}. That's ready to act and it's on Today. I won't book or press anything.`; }

/** v6.8.8.6 session 6: the booking wish on an errand, with what he said this time (site, lot, times, plate) over what it had. */
const SITES: readonly BookingSite[] = ['parkrdu', 'practice'];
const lotOf = (said: unknown): string | null => { const l = String(said ?? '').replace(/\s+/g, ' ').trim().replace(/\s+(lot|parking)$/i, '').slice(0, 40); return /^[\p{L}\p{N}][\p{L}\p{N} '&-]{0,39}$/u.test(l) ? l : null; };
function bookingOf(had: Errand['booking'] | undefined, o: { wanted?: boolean; plate?: string | null; /** the site he named himself, never Apple's read of it (v6.9 s7, 0.1) */ site: BookingSite | null; v: Record<string, unknown> }): NonNullable<Errand['booking']> {
  const site = o.site ?? had?.site, lot = lotOf(o.v.lot) ?? had?.lot;
  const inTime = clockOf(o.v.in_time) ?? had?.inTime, outTime = clockOf(o.v.out_time) ?? had?.outTime, vehicle = o.plate ?? had?.vehicle;
  return { wanted: o.wanted === true || had?.wanted === true, ...(vehicle ? { vehicle } : {}), ...(site ? { site } : {}), ...(lot ? { lot } : {}), ...(inTime ? { inTime } : {}), ...(outTime ? { outTime } : {}) };
}

/* ── the conversation's side ── */
export interface ErrandDeps extends ReadDeps { decide?: Decide; /** v6.9 s6 (A3): keeps what she asked with the errand */ ask?: typeof errandAsk; /** s4 (A1, B4) */ webErrand?: (req: { goal: string; url?: string }, ctx: { signal?: AbortSignal; sessionId?: string; conversation?: string }) => Promise<WebErrandRun>; browserOn?: () => boolean; list?: typeof errandsList; save?: typeof errandSave; close?: typeof errandClose;
  /** v6.8.8.6 session 5B (G1): the launcher's booking routes (tests stub them). */
  booking?: { start: typeof bookingStart; yes: typeof bookingYes; stop: typeof bookingStop; get: typeof bookingGet; provide?: typeof bookingProvide; goOn?: typeof bookingGoOn; paid?: typeof bookingPaid; /** v6.9 s5 */ onPhone?: typeof bookingOnPhone; /** v6.9 s6 */ list?: typeof bookingsList; /** v6.9 s7 (0.3) */ stopFor?: typeof bookingStopFor } }
/* v6.8.8.7 s5 (F4): the question an errand waits on belongs to the conversation she asked it in, and waits there (up to
   ERRAND_FOLLOW_MS) until a turn's own reading says it answers it: the deep brain's one errand tool (turn/tools.ts errandTool)
   or the turn facts' `answers_errand` field (router/router.ts errandAnswerField). Any other turn goes on as usual and the
   errand keeps waiting.
   v6.9 session 6 (A3). Cause: it was held in this page's memory and for one conversation alone, so a reload, a restart, TIA Home handing over to a window, or
   the new conversation his iPhone begins after a minute of quiet lost it, and his answer began the errand anew. It is kept with the errand at the launcher
   now (standing/client.ts errandAsk) and read back at a turn's start (`syncErrandQuestion`). In another conversation it is told to the errand tool as one that waits,
   and takes no turn by itself (memory/thread.ts: "Who is my brother?" is never an errand's). */
/** The question she last asked about an errand. */
type Asked = { errandId: string; turnId: string; at: number; line: string; sessionId: string | null; kept?: boolean; /** he stopped her before she had said it */ unheard?: true };
let asked: Asked | null = null;
/** G2: the terms she last read aloud: his spoken yes is for these (this digest) only. */
type Read = { bookingId: string; /** where */ site?: BookingSite; errandId: string; digest: string; turnId: string; at: number; kind: ReadKind; needs: BookingNeed[]; line: string; sessionId: string | null; kept?: boolean; /** the days and the site it is for */ trip?: Trip | null; /** it has moved on since she read it to him: not read yet as it stands */ moved?: true; /** he stopped her before she had said it */ unheard?: true };
let read: Read | null = null;
/** What is asked goes to the launcher in the order it was asked, beside the turn: a launcher that is not there keeps nothing and breaks nothing. */
let keeping: Promise<unknown> = Promise.resolve();
function keep(errandId: string | undefined, q: Asked | Read | null, d: Pick<ErrandDeps, 'ask'> = {}): void {
  if (!errandId || (q && !q.sessionId)) return;
  const body: ErrandQuestion | null = q && { kind: 'kind' in q ? q.kind : 'errand', line: q.line, at: q.at, turnId: q.turnId, sessionId: q.sessionId!, needs: 'needs' in q ? [...q.needs] : [], ...('bookingId' in q ? { bookingId: q.bookingId, digest: q.digest } : {}) };
  keeping = keeping.then(() => (d.ask ?? errandAsk)(errandId, body)).then(() => { if (q) q.kept = true; }, () => undefined);
}
/* v6.9 s6: one question waits, the newest. Cause: both were kept, and the terms she had read went before anything she asked later: his yes to "Leaving February 1 and back February 3: is that
   right?" pressed the button of the booking before it. */
function wait(a: Asked | null, r: Read | null, d?: ErrandDeps): void {
  const were = [asked, read], q = r ?? a;
  asked = a; read = r;
  for (const id of new Set(were.flatMap(x => (x && x.errandId !== q?.errandId ? [x.errandId] : [])))) keep(id, null, d);
  if (q) keep(q.errandId, q, d); else for (const x of were) if (x) { keep(x.errandId, null, d); break; }
}
const setAsked = (q: Asked | null, d?: ErrandDeps) => { if (q) wait(q, null, d); else if (asked) wait(null, read, d); };
const setRead = (q: Read | null, d?: ErrandDeps) => { if (q) wait(null, q, d); else if (read) wait(asked, null, d); };
const askAgain = (ctx: TaiResponderContext, errandId: string, line: string, at: number, d?: ErrandDeps) => setAsked(ctx.currentTurnId ? { errandId, turnId: ctx.currentTurnId, at, line, sessionId: ctx.sessionId ?? null, ...(ctx.signal?.aborted ? { unheard: true as const } : {}) } : null, d);
/** v6.9 s6: what a yes of his did, by its turn: the same turn answered again (he went on speaking) hears it, and nothing is done twice. */
let did: { turnId: string; sessionId: string | null; at: number; line: string } | null = null;
/** Turn ids begin again when LocAI Voice restarts, so one is his turn only with its conversation, and a moment ago. */
const didNow = (ctx: TaiResponderContext, now: number): boolean => !!did && did.turnId === ctx.currentTurnId && did.sessionId === (ctx.sessionId ?? null) && now - did.at <= 60_000;
/* ── v6.9 session 7 (0.3): what is being done with an errand or its booking at this moment ──
   Cause (Ty's iPhone, 1 January): "Leaving January 19th and returning January 21st." made the errand ready, what she had asked was forgotten, and her browser was opening, which takes seconds.
   "Please proceed with booking." then joined the same message (sessionController.ts sendLonger). The answer began again from the whole of it and found neither a question nor a step that waited,
   so a brain took it, booked nothing and promised it, while the window stood open for nobody. What is under way is known from before it begins until it has been told: his message grown longer
   joins it and hears how it went, a change or a stop in it ends it first, and the question she asked stays with the errand until then. One at a time, as her browser is. */
type Outcome = { booking?: Booking; already?: boolean; /** another errand holds these days on this site */ held?: Booking; /** the step was no longer the one she had read */ moved?: true; err?: unknown };
type Trip = { leaves: string; returns: string; site: BookingSite };
const tripOf = (b: Booking): Trip | null => (b.values?.in && b.values.out ? { leaves: b.values.in, returns: b.values.out, site: b.site ?? 'practice' } : null);
interface Going {
  errandId: string; bookingId: string | null; turnId: string | null; sessionId: string | null;
  /** the days and the site it is for; null when the record of a step does not say */ trip: Trip | null;
  /** his yes is being carried out: what she had read to him, and he may take it back until the button is pressed */ press?: string;
  /** the details of his she is typing */ gave?: Partial<Record<BookingNeed, string>>;
  /** the words of his it began with */ words: string; /** what it is, where he cannot see it (his iPhone) */ doing: TurnDoing; step: string; over: boolean; endedAt: number; /** whose turn says how it went: the last that joined it */ told: TaiResponderContext;
  answer: Promise<Outcome>; tell: (a: Outcome, ctx: TaiResponderContext) => string;
}
let going: Going | null = null;
/** His words of each answer she is working on. */
const WORDS = new WeakMap<object, string>();
/** What he has added to the words that were read already; all of them when they are not the same ones grown. Pure. */
export function addedTo(was: string, text: string): string {
  const a = wordsOf(was), b = [...text.matchAll(/[\p{L}\p{N}]+/gu)];
  return a.length && a.length <= b.length && a.every((w, i) => w === b[i]![0].toLowerCase()) ? (a.length === b.length ? '' : text.slice(b[a.length]!.index)) : text;
}
/** Done once, and told to one turn. The run he spoke on from says nothing: his longer message does. */
async function carry(ctx: TaiResponderContext, of: Pick<Going, 'errandId' | 'bookingId' | 'trip' | 'press' | 'gave' | 'tell' | 'doing' | 'step'>, now: () => number, work: () => Promise<Outcome>): Promise<string> {
  const g: Going = { ...of, turnId: ctx.currentTurnId ?? null, sessionId: ctx.sessionId ?? null, words: WORDS.get(ctx) ?? '', over: false, endedAt: 0, told: ctx, answer: work().catch((err: unknown) => ({ err })) };
  going = g;
  const a = await waiting(g, ctx);
  g.over = true; g.endedAt = now();
  return g.told === ctx ? g.tell(a, ctx) : '';
}
/** Until it is over, this turn of his says what she is doing. */
const waiting = (g: Going, ctx: TaiResponderContext): Promise<Outcome> => (g.over ? g.answer : whileTurnDoing(ctx.currentTurnId, g.doing, () => g.answer, g.step));
/** What is under way in this conversation, or was a moment ago for this very turn of his. */
const underWay = (ctx: TaiResponderContext, now: number): Going | null => (going && going.sessionId === (ctx.sessionId ?? null) && (!going.over || (!!going.turnId && going.turnId === ctx.currentTurnId && now - going.endedAt <= 60_000)) ? going : null);
const sameTurn = (q: { turnId: string; sessionId: string | null } | null, ctx: TaiResponderContext): boolean => !!q && q.sessionId === (ctx.sessionId ?? null) && q.turnId.replace(/#before$/, '') === ctx.currentTurnId;
/* v6.8.8.8 s1 (D1): a question waits only in the conversation it was asked in: a turn with no conversation, or a question
   asked with none, never matches (before, null matched null, so a sessionless turn was offered any sessionless question). */
const unanswered = (q: { turnId: string; at: number; sessionId: string | null } | null, ctx: TaiResponderContext, now: number) =>
  !!q && !!q.sessionId && !!ctx.sessionId && now - q.at <= ERRAND_FOLLOW_MS && !(q.turnId === ctx.currentTurnId && q.sessionId === ctx.sessionId);
const waitsHere = (q: { turnId: string; at: number; sessionId: string | null } | null, ctx: TaiResponderContext, now: number) => unanswered(q, ctx, now) && q!.sessionId === ctx.sessionId;
/** v6.9 s6 (A3): asked in another conversation, a moment ago. Never while a replay runs: its conversations are its own, and so are his. */
const waitsElsewhere = (q: { turnId: string; at: number; sessionId: string | null } | null, ctx: TaiResponderContext, now: number) => unanswered(q, ctx, now) && q!.sessionId !== ctx.sessionId && !replayRunning();
/** F4: the question an errand waits on in this conversation (the terms she read, else her errand question), or null. */
export function errandQuestion(ctx: TaiResponderContext, now = Date.now()): string | null {
  if (going && !going.over && (read ?? asked)?.errandId === going.errandId) return null;   // v6.9 s7: he has answered it, and it is being done
  return waitsHere(read, ctx, now) ? read!.line : waitsHere(asked, ctx, now) ? asked!.line : null;
}
/** v6.9 s6 (A3): one that waits from another conversation, for the errand tool to know of; null when one waits here, or none does. */
export function errandElsewhere(ctx: TaiResponderContext, now = Date.now()): string | null {
  return errandQuestion(ctx, now) ? null : waitsElsewhere(read, ctx, now) ? read!.line : waitsElsewhere(asked, ctx, now) ? asked!.line : null;
}
/** v6.9 s6 (A3): what this page remembers is made what the launcher keeps, before a turn is read. One short read on this Mac; with no answer the page goes by
 *  what it remembers. A booking that has moved on since its step was read is taken as it stands, and as not read to him yet. */
export async function syncErrandQuestion(ctx: TaiResponderContext, deps: ErrandDeps = {}, waitMs = 500): Promise<void> {
  if (replayRunning() || !ctx.sessionId) return;
  const now = (deps.now ?? Date.now)();
  /* He went on speaking, so his turn is answered again, longer (sessionController.ts sendLonger): a detail she asked for the first time round waits for these words. Terms she read then do
     not: a yes that grew is no yes to the step after it. */
  if (asked && sameTurn(asked, ctx) && asked.turnId === ctx.currentTurnId) asked = { ...asked, turnId: `${asked.turnId}#before` };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>(r => { timer = setTimeout(() => r(null), waitMs); });
  try {
    await Promise.race([keeping, late]);
    const list = await Promise.race([(deps.list ?? errandsList)().then(r => r.errands, () => null), late]);
    if (!list) return;
    const kept = list.filter(e => e.state !== 'closed' && e.question && now - e.question.at <= ERRAND_FOLLOW_MS).sort((a, b) => b.question!.at - a.question!.at)[0], q = kept?.question;
    const still = (x: Asked | Read | null) => !!x && (!x.kept || list.some(e => e.id === x.errandId && e.question?.at === x.at));
    if (!still(asked)) asked = null;
    if (!still(read)) read = null;
    if (!kept || !q || (asked && asked.at >= q.at) || (read && read.at >= q.at)) { if (!asked && !read && !(going && !going.over)) await recover(list, ctx, deps, now, late); return; }
    const mine = { errandId: kept.id, turnId: q.turnId, at: q.at, line: q.line, sessionId: q.sessionId, kept: true };
    if (q.kind === 'errand') { asked = mine; read = null; return; }
    const b = await Promise.race([bookingRoutes(deps).get(q.bookingId!).then(r => r.booking, () => null), late]), kind = b ? readKindOf(b) : null;
    if (!b || !kind) return;
    const same = kind === q.kind && (kind !== 'yes' || b.digest === q.digest);
    asked = null; read = { ...mine, bookingId: b.id, ...(b.site ? { site: b.site } : {}), digest: b.digest, kind, needs: b.needs ?? [], trip: tripOf(b), ...(same ? {} : { line: outcomeLine(b), moved: true as const }) };
  } finally { clearTimeout(timer); }
}
/** A question she did not ask in so many words: no turn of this conversation is the one it was asked on. */
const RECOVERED = '#recovered';
/** v6.9 session 7 (0.3): nothing is remembered as waiting, and yet the launcher holds an errand of this conversation (or of the last ten minutes) that stands still: ready, with its booking at a
 *  stop of his or never begun (a turn that was cut off, a page that closed). It waits for him again. It was not read to him as it stands, so a yes reads it first and presses nothing. */
async function recover(list: readonly Errand[], ctx: TaiResponderContext, deps: ErrandDeps, now: number, late: Promise<null>): Promise<void> {
  const open = list.filter(e => e.state === 'ready' && e.booking?.wanted && now - e.updatedAt <= ERRAND_FOLLOW_MS).sort((a, b) => b.updatedAt - a.updatedAt);
  if (!open.length) return;
  const l = deps.booking ? deps.booking.list : bookingsList, all = l ? (await Promise.race([l().then(r => r.bookings, () => null), late])) : null;
  if (!all) return;
  for (const e of open) {
    const its = all.filter(b => b.errandId === e.id).sort((a, b) => b.updatedAt - a.updatedAt), b = its.find(x => readKindOf(x) && now - x.updatedAt <= ERRAND_FOLLOW_MS), at = { errandId: e.id, turnId: RECOVERED, sessionId: e.sessionId || ctx.sessionId!, kept: false };
    if (b) { read = { ...at, bookingId: b.id, ...(b.site ? { site: b.site } : {}), digest: b.digest, kind: readKindOf(b)!, needs: b.needs ?? [], trip: tripOf(b), line: outcomeLine(b), at: b.updatedAt, moved: true }; return; }
    if (!its.length) { asked = { ...at, line: e.booking!.site ? `Shall I go on to ${SITE_SAID[e.booking!.site]} with it (${termsLine(e, now)})?` : whichSite(e, now), at: e.updatedAt }; return; }
  }
}
/** F4: nothing waits any more (a replay's own errands are withdrawn; telemetry/replay.ts). */
export function clearErrandQuestions(): void { setAsked(null); setRead(null); }
export function resetErrandsForTests(): void { asked = null; read = null; did = null; going = null; }
/** v6.9 s6: what she asked is kept (tests and a page that closes wait for it). */
export const errandQuestionKept = (): Promise<unknown> => keeping;
export { plateOf };

/* v6.9 session 7 (0.2): a detail she asked for, when his message is that detail and nothing more ("123 DMO.", "It's 123 DMO"), read without a model. Cause (Ty's iPhone, 1 January): Apple's read
   of his plate was never asked for, and one that stalls would have lost it the same way. What the launcher checks by its kind it checks again (booking.mjs checkValue).
   An independent review: "Volume 50.", "Play U2." and "June 14." went in as his plate the same way. So with no model a plate is taken by its shape alone: letters all in capitals, as LocAI
   Voice and his keyboard give a plate, with a digit, four signs or more, and no day; or what he calls his plate. Anything looser is Apple's to read; `next` (he says it right after she asked,
   and Apple did not answer) takes a small-lettered one too, when no word in it could be a word. Pure. */
const FILLS = /^(?:(?:ok(?:ay)?|so|um+|uh+|yes|yeah|sure|well|tia|boss|and|sorry)\b[\s,.!-]*)+/i;
const LEADS = /^(?:it(?:'|’)?s|it is|that(?:'|’)?s|that is|(?:my|the)\s+(?:licen[cs]e\s+|number\s+|car(?:'|’)?s\s+)?(?:plate|tag|email|e-mail|phone)(?:\s+(?:number|address))?(?:\s+is|(?:'|’)s|:)?|(?:licen[cs]e\s+)?plate(?:\s+number)?(?:\s+is|:)?)\s+/i;
const PLAIN_WORD = /\b(?:a|an|the|in|at|on|to|for|of|is|are|was|and|or|no|not|yes|my|me|i|you|we|it|min|mins|minutes?|hours?|am|pm|days?|next|last|this|that|here|there|what|call|give|need|get|go|stop|cancel|done|correct|right|book|reserve|wait|boss|tia|please|thanks|later|now)\b/i;
export function valueInWords(need: BookingNeed, text: string, next = false): string | null {
  const begun = text.trim().replace(FILLS, ''), led = LEADS.test(begun);
  const said = begun.replace(LEADS, '').replace(/[\s,]*\b(?:boss|tia|please|thanks|thank you)\b[\s.!]*$/i, '').replace(/[\s.!,]+$/, '').trim();
  if (!said || said.length > 120 || /\?\s*$/.test(text)) return null;
  if (need === 'plate') {
    const p = said.length <= 60 && !/[^\p{L}\p{N}\s.,·'’-]/u.test(said) ? plateOf(said) : null, bare = (p ?? '').replace(/[^A-Z0-9]/g, '');
    if (!p || bare.length < (led || next ? 3 : 4) || (/[^\s]{2}/.test(p) && PLAIN_WORD.test(p)) || clockOf(said) || namesDay(said)) return null;   // letter by letter, every one of them is the plate's
    const small = said.split(/[\s.,·-]+/).filter(w => w.length > 1 && /^\p{L}+$/u.test(w) && w !== w.toUpperCase() && p.split(/[ -]/).includes(w.toUpperCase()));   // a word, and not a plate's letters as they are written
    if (small.length && !led && !(next && small.every(w => w.length <= 3))) return null;
    return /\d/.test(bare) ? (led || next || /\p{L}/u.test(bare) ? p : null) : (led || next) && !small.length && !/\s/.test(p) ? p : null;
  }
  if (need === 'inTime' || need === 'outTime') return clockOf(said.replace(/^(?:at|around|about|by)\s+/i, ''));
  if (need === 'email') return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(said) ? said : null;
  if (need === 'phone') return /^\+?[\d\s().-]{7,24}$/.test(said) && said.replace(/\D/g, '').length >= 7 && said.replace(/\D/g, '').length <= 15 ? said : null;
  return null;   // a lot or a name could be any word: Apple's to read
}
/** The same for each detail she waits for. Two times are never told apart without a model. */
const valuesInWords = (needs: readonly BookingNeed[], text: string, next = false): Partial<Record<BookingNeed, string>> => {
  const one = needs.includes('inTime') && needs.includes('outTime') ? needs.filter(k => k !== 'inTime' && k !== 'outTime') : needs;
  if (one.filter(k => valueInWords(k, text, true)).length > 1) return {};   // "555 1234" could be the plate or the phone: Apple's to read
  return Object.fromEntries(one.map(k => [k, valueInWords(k, text, next)]).filter(([, v]) => v)) as Partial<Record<BookingNeed, string>>;
};
/** A plate he names as one inside a longer message ("…, my plate is 123 DMO, by the way"): to the first word that cannot be part of it. */
const ENDS_IT = /^(?:by|way|ok|okay|if|so|but|and|from|with|for|its?|has|thanks?|just|when|because|too|also)$/i;
const plateNamed = (text: string): string | null => {
  const m = /\bplate(?: number)?(?:(?:'|’)s| is|:)?\s+(?=[\p{L}\p{N}])/iu.exec(text), its: string[] = [];
  let written = false;   // letters in capitals were seen: a small word after them is no plate's
  for (const w of m ? text.slice(m.index + m[0].length).replace(/\b(?:uh+|um+|er+)\b[\s,]*/gi, '').split(/\s+/) : []) {
    const t = w.replace(/[.,;:!?]+$/, ''), word = /^\p{L}{2,}$/u.test(t) && t !== t.toUpperCase();
    if (!/^[A-Z0-9-]{1,8}$/i.test(t) || PLAIN_WORD.test(t) || ENDS_IT.test(t) || (word && written) || !plateOf([...its, t].join(' '))) break;
    its.push(t); written ||= /[A-Z]/.test(t) && !word; if (/[.;!?]$/.test(w)) break;
  }
  return its.length ? valueInWords('plate', `plate is ${its.join(' ')}`) : null;
};
/** …or one that stands as a sentence of its own ("… January 21st. 123 DMO."). */
const plateIn = (text: string): string | null => plateNamed(text) ?? (text.match(/[^.!?]+[.!?]*/g) ?? []).map(s => valueInWords('plate', s)).find(Boolean) ?? null;
/** The plate he gave grew ("7 ABC", "1 2 3"), or he put it right ("Sorry, 124 DMO"): the one it is now, or null when it is the same. */
const plateAgain = (was: string, text: string, more: string, mine: boolean): string | null => {
  const now = (mine ? valueInWords('plate', text, true) : null) ?? plateIn(more.replace(/^\W*(?:(?:no|nope|wait|actually|sorry|i mean|i meant|make that|correction|it(?:'|’)?s)\b[\s,.]*)+/i, '')), bare = (p: string) => p.replace(/[^A-Z0-9]/g, '');
  return now && bare(now) !== bare(was) ? now : null;
};

/** v6.8.8.8 s1 (B2): `turn` says whether this turn started the errand or answered the question it waited on. */
const routeOf = (ctx: TaiResponderContext, e: Errand, reason: string, turn?: 'started' | 'answered') =>
  ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason, host: { kind: 'status', whole: true }, errand: { id: e.id, state: e.state }, ...(turn ? { errandTurn: turn } : {}) });

/** Saves the record; a stale write reads the stored one and applies `again` to it once. */
async function store(e: Errand, base: number | undefined, d: ErrandDeps, again: (stored: Errand) => Errand): Promise<Errand> {
  const save = d.save ?? errandSave;
  try { return (await save(e, base)).errand; }
  catch (err) {
    if ((err as { code?: string })?.code !== 'http-409') throw err;
    const stored = (await (d.list ?? errandsList)()).errands.find(x => x.id === e.id);
    if (!stored || stored.state === 'closed') throw err;
    return (await save(again(stored), stored.rev)).errand;
  }
}

/** v6.8.8.10 s4 (A1): the site he names in his words: an https address, or a bare web address (example.com/path), as an
 *  https address; null when he names none. Never a guess from a name. Pure. */
export function siteInWords(text: string): string | null {
  const s = String(text ?? '');
  const full = /\bhttps:\/\/[^\s"'<>]+/i.exec(s)?.[0];
  if (full) return full.replace(/[.,;:!?)]+$/, '');
  const bare = /\b((?:[a-z0-9-]+\.)+(?:com|org|net|gov|edu|io|co|us|uk|ca|info|app|dev)(?:\/[^\s"'<>]*)?)\b/i.exec(s)?.[1];
  return bare ? `https://${bare.replace(/[.,;:!?)]+$/, '')}` : null;
}
/** v6.8.8.10 s4 (A1, B4): an errand that needs no trip (a price, hours or availability on a site) goes to the paid brain
 *  in LocAI Browser, only with his Browser computer use switch on. Its words are the reply; where it stopped is recorded. */
async function webErrand(goal: string, text: string, ctx: TaiResponderContext, deps: ErrandDeps): Promise<string> {
  const r = await (deps.webErrand ?? runWebErrand)({ goal: goal || text.slice(0, 300), ...(siteInWords(text) ? { url: siteInWords(text)! } : {}) }, { ...(ctx.signal ? { signal: ctx.signal } : {}), ...(ctx.sessionId ? { sessionId: ctx.sessionId, conversation: ctx.sessionId } : {}) });
  ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Ty asked her to do something on a site: the paid brain worked it in LocAI Browser (${r.state}${r.pause ? `, stopped at ${r.pause.state}` : ''}, ${r.steps} steps).`, host: { kind: 'status', whole: true },
    webErrand: { state: r.state, steps: r.steps, ...(r.pause ? { stoppedAt: r.pause.state } : {}), ...(r.provider ? { provider: r.provider, model: r.model } : {}) } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
  return r.said;
}

/* ── v6.9 session 6 (A2): what his words give an errand, checked against them ── */
const squash = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const wordsOf = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Does this phrase of Apple's come from his message (every word of it is there)? */
const inHisWords = (phrase: string, text: string) => { const has = new Set(wordsOf(text)), p = wordsOf(phrase); return p.length > 0 && p.every(w => has.has(w)); };
/** Words of a booking, not of a place he travels to. */
const NOT_A_PLACE = /\b(?:practice|park\s?rdu|parking|sites?|book(?:ing)?|reserv\w*|trips?|errands?|lot|dates?|days?)\b/i;
/** Where the trip is to, from Apple's read: a place out of his own words. Cause (Ty, 12-31): "theoretical trip from January 12th to January 14th, testing capabilities"
 *  was kept as the place, and his calendar, Mail and files were searched for it. A day, a site to book on or words he did not say are no place. Pure. */
export function placeOf(said: unknown, text: string): string {
  const p = squash(said, 200).replace(/^(?:(?:my|the|a|an)\s+)?(?:trip\s+)?(?:to|in|at)\s+/i, '').replace(/^(?:my|the)\s+/i, '').replace(/\s+trip$/i, '').replace(/[.,;!?]+$/, '').trim();
  return !p || p.length > 60 || wordsOf(p).length > 6 || NOT_A_PLACE.test(p) || daysSaid(p, '2026-01-01').all.length || !wordsOf(p).some(w => wordsOf(text).includes(w)) ? '' : p;
}
/** The days he gives in this message: Apple's reading of which is which where it is his words, and LocAI's own calendar words for the rest. `missing`: the one
 *  day still asked for, which a day alone then is. `near`: the days the errand has, which a correction is near to. Pure. */
export function daysGiven(v: Record<string, unknown> | null, text: string, today: string, had: Errand['fields'] = {}): { leaves?: string; returns?: string; /** he gave words for a day and no day could be read */ unclear: ErrandField[] } {
  const scan = daysSaid(text, today, { leaves: had.leaves?.day, returns: had.returns?.day }), unclear: ErrandField[] = [];
  const read = (k: 'leaves' | 'returns', leaves?: string): string | null => {
    const said = squash(v?.[k], 80);
    if (!said) return null;
    const near = had[k]?.day ?? null, day = k === 'returns' && leaves && (!near || leaves !== had.leaves?.day) ? resolveReturn(said, { leaves, today }) : resolveDay(said, { near, today });
    if (day && (scan.all.includes(day) || inHisWords(said, text))) return day;
    if (!day && inHisWords(said, text)) unclear.push(k);
    return null;
  };
  let leaves = read('leaves') ?? undefined, returns = read('returns', leaves ?? had.leaves?.day) ?? undefined;
  if (leaves && leaves === returns && scan.all.length > 1) leaves = returns = undefined;   // one of his two days, read twice
  // His own words beside a day say which it is better than a guess does; Apple's reading fills what they leave open.
  leaves = scan.leaves ?? leaves; returns = scan.returns ?? returns;
  // Of an errand that has one of its days, a day alone is the other: "The 14th.", "Tonight".
  const open = (['leaves', 'returns'] as const).filter(k => !had[k]?.day);
  if (!leaves && !returns && open.length === 1) {
    const day = scan.all.length === 1 ? scan.all[0]! : scan.all.length || text.length > 40 ? null : open[0] === 'returns' ? resolveReturn(text, { leaves: had.leaves?.day, today }) : resolveDay(text, { today });
    if (day) { if (open[0] === 'returns') returns = day; else leaves = day; }
  }
  return { ...(leaves ? { leaves } : {}), ...(returns ? { returns } : {}), unclear: unclear.filter(k => (k === 'leaves' ? !leaves : !returns)) };
}
/** The days as they would stand, when they cannot: back before leaving, or a day that has passed. Her question then; nothing is saved. Pure. */
function wrongDays(leaves: string | undefined, returns: string | undefined, today: string, now: number, booking: boolean): string | null {
  if (leaves && returns && returns < leaves) return `That would put coming back, ${sayDay(returns, now)}, before leaving, ${sayDay(leaves, now)}. Which day did you mean, leaving or coming back?`;
  if (booking && leaves && leaves < today) return `${sayDay(leaves, now)} has passed already. Which day do you leave?`;
  return null;
}
/** Does she carry this: it needs a trip's days, or it asks to book on a site she knows (which needs them too)? */
/* v6.9 session 7 (0.1): Apple's `site` may say that one of her sites is meant, beside his own word for parking; which one is never taken from it: with none named she asks. */
const siteMeant = (v: Record<string, unknown> | null, said: string): boolean => !!siteNamed(said) || (SITES.includes(v?.site as BookingSite) && /\b(?:parking|to park|park (?:my|the|our) car|airport|rdu|practice)\b/i.test(said));
const wantsBooking = (v: Record<string, unknown> | null, said: string) => v?.wants_booking === true || (!!siteNamed(said) && /\b(?:book|reserve)\b/i.test(said));
const carries = (v: Record<string, unknown> | null, said: string): boolean => !!v && (v.needs_trip === true || (wantsBooking(v, said) && siteMeant(v, said)));

/** Ty asked her to act for him (the errand tool, the turn facts' act_for_me, the pill). Returns her line, or null when this is not an errand she can
 *  carry (it needs no trip, and Browser computer use is off), so the turn is answered as before. `text` is his message, whole; `hint` the brain's
 *  own sentence for it, looked at only when his words alone name no errand ("Yes, do that"), and never believed about a day without asking him. */
export async function startErrand(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}, o: { hint?: string; /** something waited for his answer, and this was not it */ waited?: boolean } = {}): Promise<string | null> {
  WORDS.set(ctx, text);
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)(), today = dayOf(new Date(now));
  const ask = (t: string) => decide(t, ERRAND_INSTRUCTIONS, ERRAND_SCHEMA, ctx.signal).catch(() => null);
  const hint = squash(o.hint, 300);
  let said = text, v = await ask(text);
  if (!carries(v, said) && hint && wordsOf(hint).join(' ') !== wordsOf(text).join(' ')) { const h = await ask(hint); if (carries(h, hint)) { v = h; said = hint; } }
  if (ctx.signal?.aborted) return null;   // v6.9 s7 (0.3)
  if (!carries(v, said)) {
    if (!v || !(deps.browserOn ?? browserUseAllowed)() || (o.waited && !siteInWords(text))) return null;
    return webErrand(squash(v.goal, 300), text, ctx, deps);   // s4: the general web errand
  }
  const his = said === text, wants = wantsBooking(v, said), plate = plateOf(v!.plate), place = placeOf(v!.place, said);
  const given = daysGiven(v, said, today), wrong = wrongDays(given.leaves, given.returns, today, now, wants);
  const list = (await (deps.list ?? errandsList)().catch(() => ({ errands: [] as Errand[] }))).errands.filter(e => e.state !== 'closed' && e.kind === 'trip');
  /* An open trip errand for the same place is this one again (never a second errand), and so is one that this very turn began before he went on speaking. v6.9 s6: before, any open errand was
     when he named no place, so the days of one trip went onto another, and an errand whose booking is made was begun again. One with other days than he gives now is another trip; one whose
     booking is made is only itself when he names its place or its very days; a place joins an errand only while that has neither place nor days. */
  const begun = [asked, read].find(q => sameTurn(q, ctx))?.errandId, recent = (e: Errand) => (!!ctx.sessionId && e.sessionId === ctx.sessionId) || now - e.updatedAt <= ERRAND_FOLLOW_MS;
  const bare = (e: Errand) => !e.place && !e.fields.leaves?.day && !e.fields.returns?.day && recent(e), fits = (e: Errand) => (!given.leaves || !e.fields.leaves?.day || e.fields.leaves.day === given.leaves) && (!given.returns || !e.fields.returns?.day || e.fields.returns.day === given.returns);
  const same = list.filter(e => place && e.place.toLowerCase() === place.toLowerCase() && fits(e));
  let had: Errand | undefined = list.find(e => e.id === begun) ?? same[0] ?? (place ? list.find(bare)
    : given.leaves || given.returns ? list.find(e => !!e.fields.leaves?.day && !!e.fields.returns?.day && e.fields.leaves.day === given.leaves && e.fields.returns.day === given.returns) ?? list.find(e => !e.place && recent(e) && fits(e) && !(e.fields.leaves?.day && e.fields.returns?.day)) : undefined);
  if (!had && !place && !given.leaves && !given.returns) { const over = await madeFor(deps); had = list.find(e => recent(e) && !over.some(b => b.errandId === e.id)); }
  const goal = squash(v!.goal, 120) || (place ? `${place} trip` : wants ? 'Book parking' : 'Find a trip');
  let base = had ?? newTripErrand({ goal, place, now, sessionId: ctx.sessionId });
  if (had && place && !had.place) base = { ...base, place, fields: { ...base.fields, destination: { value: place, from: 'ty', confirmed: true, at: now } } };
  if (wants || plate || base.booking) base = { ...base, booking: bookingOf(base.booking, { wanted: wants, plate, site: siteNamed(text) ?? (base.booking?.site ? null : siteNamed(hint)), v: v! }) };   // the brain's own sentence never moves a site he chose
  base = withDays(base, wrong ? {} : given, now, his);
  // His own days are the days: nothing of his is searched for them. A trip he names by its place is looked up, as before.
  const found = base.place && !(base.booking?.wanted && gaveDays(base)) ? await findTrip(base.place, ctx, deps) : null;
  const apply = (e: Errand): Errand => { const x = withDays({ ...e, place: e.place || base.place, ...(base.booking ? { booking: base.booking } : {}) }, wrong ? {} : given, now, his); return found ? withFindings(x, found) : x; };
  const saved = await store(found ? withFindings(base, found) : base, had?.rev, deps, apply);
  routeOf(ctx, saved, `Ty asked her to do an errand: ${found ? `she read the sources he approved (${found.tried.map(t => `${t.what}: ${t.outcome}`).join('; ')})` : saved.state === 'ready' ? 'he gave its days himself, so nothing was looked up' : 'she asked what is missing'}.`, 'started');
  if (saved.state === 'ready' && !wrong) return afterReady(saved, ctx, deps, now);
  const line = wrong ?? foundLine(saved, now);
  askAgain(ctx, saved.id, line, now, deps);
  return line;
}

/** v6.9 session 6 (A1): the one way in for his words about an errand, from whichever brain read the turn. Cause (Ty, 12-31, on the private cloud): two tools were offered while
 *  an errand waited, one to start and one to answer; "Leaving January 12th and returning January 14th. Please proceed with booking" called the first, which found
 *  the errand that waited and asked its question again, word for word, for as long as he answered it. What waits is the host's to know: it is asked
 *  first whether these words are about it, and only when they are not does something new begin. */
export async function errandTurn(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}, o: { hint?: string } = {}): Promise<string | null> {
  const waited = !!(errandQuestion(ctx, (deps.now ?? Date.now)()) ?? errandElsewhere(ctx, (deps.now ?? Date.now)()));
  return await revise(text, ctx, deps) ?? startErrand(text, ctx, deps, { ...o, waited });
}
/** His words read against what waits for his answer; null when nothing does, or they are about something else. */
export async function revise(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  WORDS.set(ctx, text);
  const grew = going?.over && going.turnId === ctx.currentTurnId ? addedTo(going.words, text) : '';   // what he added to a yes that was carried out already can still be news
  if (didNow(ctx, (deps.now ?? Date.now)()) && !(grew && (takesBack(grew, false) || siteNamed(grew) || namesDay(ofTheTrip(grew))))) { ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'He went on speaking after his answer to the booking; it was done already, and she says again how it stands.', host: { kind: 'status', whole: true } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]); return did!.line; }
  const now = (deps.now ?? Date.now)();
  const done = await joined(text, ctx, deps, now);   // v6.9 s7 (0.3): what is being done already is never begun a second time
  if (done != null) return done;
  const here = waitsHere(read, ctx, now) || waitsHere(asked, ctx, now);
  // From another conversation, a request that stands by itself ("Book parking on the practice site …") is a new one, and leaves what waits there as it is.
  if (!here && asksPlainly(text)) return null;
  if (here ? waitsHere(read, ctx, now) : waitsElsewhere(read, ctx, now)) return reviseBooking(text, ctx, deps);
  return (here ? waitsHere(asked, ctx, now) : waitsElsewhere(asked, ctx, now)) ? reviseErrand(text, ctx, deps) : null;
}
/** v6.9 session 7 (0.3): his words while something is being done with an errand here. The same message grown longer, or another that speaks of it, hears how it went: nothing is begun twice
 *  and nothing of his is dropped. Other days or another site in it end what was begun, and she goes with those. Null: nothing is under way, or this is about something else.
 *  While his yes is carried out the button is not pressed yet (the page is read once more first), and he can take it back: a no, a wait, a day or a site in what he adds stops it, and so
 *  does anything that makes the whole of it more than a plain yes (yes.ts: no list of "buts" is long enough). Found by a review: "Yes. No, wait." reserved it. */
async function joined(text: string, ctx: TaiResponderContext, deps: ErrandDeps, now: number): Promise<string | null> {
  const g = underWay(ctx, now), today = dayOf(new Date(now)), routes = bookingRoutes(deps), mine = !!g?.turnId && g.turnId === ctx.currentTurnId;
  if (!g) return null;
  const more = mine ? addedTo(g.words, text) : text, pressing = !!g.press && !g.over, trip = ofTheTrip(more);   // what was read already stands as it was read
  const replated = g.gave?.plate ? plateAgain(g.gave.plate, text, more, mine) : null;
  let back = !replated && takesBack(more, pressing), change = false;
  if (!mine && !back && !replated && !speaksOfIt(text, PLAIN.test(text.trim()))) {
    if (!pressing) return null;
    // While his yes is carried out, anything else he says is read for whether it takes the yes back ("Make it a day longer"): Apple's read, as for any answer to a step of hers.
    const v = await (deps.decide ?? appleDecide)(`${TIA} asked: ${QUESTION.yes}\n\nTy said yes. While she was doing it, Ty said: ${text}`, BOOKING_REPLY_INSTRUCTIONS, BOOKING_REPLY_SCHEMA, ctx.signal).catch(() => null), answer = v?.about_booking === true ? v.answer : null;
    if (answer === 'no') back = true; else if (answer === 'change') change = true; else return null;
  }
  const its = g.trip && ({ leaves: { value: g.trip.leaves, day: g.trip.leaves }, returns: { value: g.trip.returns, day: g.trip.returns } } as unknown as Errand['fields']);
  const site = siteNamed(more), given = its ? daysGiven(null, trip, today, its) : null, other = !!its && namesDay(trip) && daysAgainst(trip, { leaves: g.trip!.leaves, returns: g.trip!.returns }, today) === 'other';
  const moves = !!g.trip && ((!!given!.leaves && given!.leaves !== g.trip.leaves) || (!!given!.returns && given!.returns !== g.trip.returns) || (!!site && site !== g.trip.site));
  const off = back && !moves && !other, strange = !g.trip && (namesDay(trip) || !!site);   // a step whose record names no days: any he names may be others
  const ownDays = !!its && daysAgainst(text, { leaves: g.trip!.leaves, returns: g.trip!.returns }, today) === 'own';
  const beyond = change || (pressing && mine && !!more.trim() && plainYes(text, g.press!, { days: ownDays, site: !!site && site === g.trip?.site }) !== 'yes');
  const also = mine && !beyond ? /[^.!?]*\?\s*$/.exec(more)?.[0].trim() ?? '' : '', rest = also && !NAMES_IT.test(also) && !/\b(?:proceed|go ahead|go on|do it)\b/i.test(also) ? ` You also asked “${also}” Ask me that again and I’ll take it next.` : '';
  g.told = ctx;
  if (!moves && !off && !other && !strange && !beyond && !replated) {
    const was = g.over, a = await waiting(g, ctx), b = a.booking;
    if (g.told !== ctx) return '';   // he has gone on once more
    if (ctx.signal?.aborted) return '';
    const plate = b?.state === 'needs' && b.needs?.includes('plate') ? plateIn(more) : null;   // said after the rest, in the same message
    if (b && plate) return carry(ctx, { errandId: g.errandId, bookingId: b.id, trip: tripOf(b), gave: { plate }, doing: 'working', step: onSite(b), tell: (x, c) => stepTold(x, 'Ty gave the plate with the rest of his message', c, deps, (deps.now ?? Date.now)()) }, deps.now ?? Date.now, async () => ({ booking: (await routes.provide!(b.id, { plate })).booking }));
    const fresh = was && b ? (await routes.get(b.id).catch(() => null))?.booking : null;   // it may have moved on since
    return `${g.tell(fresh ? { ...a, booking: fresh } : a, ctx)}${rest}`;
  }
  /** It was done before his words could stop it: that is said first, with the days it is for, or he would take it that they had. */
  const late = (x: Booking): string => `${x.state === 'reserved' ? 'That had gone through' : 'The button was pressed'} before I could stop it${g.trip ? `, for ${sayDay(g.trip.leaves, now)} to ${sayDay(g.trip.returns, now)}` : ''}. `;
  const MADE = ['reserved', 'uncertain'];
  // It ends first: at once where the launcher knows it, and in any case before anything else is opened.
  if (!g.over) { if (g.bookingId) await routes.stop(g.bookingId).catch(() => null); else if (g.trip) await routes.stopFor?.(g.errandId, g.trip.site).catch(() => null); }
  const a = await g.answer;
  if (g.told !== ctx) return '';
  if (a.already || a.held) return g.tell(a, ctx);
  if (a.booking && MADE.includes(a.booking.state)) return late(a.booking) + g.tell(a, ctx);
  const stopped = a.booking ? (await routes.stop(a.booking.id).catch(() => null))?.booking ?? a.booking : null;
  if (going === g) going = null;
  did = null;
  if (stopped && MADE.includes(stopped.state)) return late(stopped) + g.tell({ booking: stopped }, ctx);
  wait(null, null, deps);
  const e = (await (deps.list ?? errandsList)().catch(() => null))?.errands.find(x => x.id === g.errandId && x.state !== 'closed') ?? null;
  const pressedBefore = !!stopped?.presses?.length || !!stopped?.pressedAt || !!(stopped as { trail?: Array<{ action?: string }> } | null)?.trail?.some(t => t.action === 'press');   // the steps before the last are in its trail alone
  const nothing = pressedBefore || (g.bookingId && !stopped) ? 'Nothing more was pressed.' : 'Nothing was pressed.', plate = replated ?? plateIn(more);
  const why = (reason: string): void => { ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason, host: { kind: 'status', whole: true }, errandTurn: 'answered', ...(stopped ? { booking: { id: stopped.id, state: stopped.state } } : {}) } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]); };
  if (off || !e) { why('Ty called it off while she was on her way: she stopped.'); return `Okay, I stopped there. ${nothing}`; }
  if (moves || (replated && !other && !strange)) return withChange(e, given ?? {}, site, ctx, deps, now, 'Ty changed the booking while she was on her way: she stopped that one and goes to the site again with it.', plate);
  if (plate) { const its2 = (x: Errand): Errand => ({ ...x, booking: { ...x.booking!, vehicle: plate } }); if (e.booking) await store(its2(e), e.rev, deps, its2).catch(() => null); }   // what he gave on the way is kept
  if (!other && !strange) {
    const line = change ? `Okay, I stopped there. ${nothing} Tell me what to change.` : `I stopped there, because I heard more than a yes. ${nothing} Shall I go to ${SITE_SAID[g.trip?.site ?? e.booking?.site ?? 'practice']} with it again?`;
    askAgain(ctx, e.id, line, now, deps); why('His yes grew into more than a yes while she was on it; she stopped and asked.'); return line;
  }
  const line = `I stopped there. ${nothing} Which days is it for now? Tell me the day you leave and the day you come back.`;
  askAgain(ctx, e.id, line, now, deps); why('He named another day while she was on her way; she stopped and asked which days it is for.'); return line;
}
/** v6.9 session 6 (not in the kickoff). Does he ask, in so many words, to book on a site she knows by name ("Book parking on the practice site …")? Then the errand's own read takes the message
 *  before any brain does, as the calendar rule does with his calendar. Cause (Ty, 12-30 and 12-31, on Qwen): the errand tool was not called, and she said that the booking was started. LocAI now
 *  corrects that sentence, but a correction books nothing. Apple's read still decides: with no errand in the message the turn goes on as any turn. Pure. */
export function asksPlainly(text: string): boolean {
  const lead = '(?:(?:hey|ok(?:ay)?|so|and|please|tia|tai|boss)\\b[\\s,]*|(?:can|could|would|will) you\\s+(?:please\\s+)?|(?:i need|i want|i(?:\'|’)?d like) you to\\s+|go ahead and\\s+|let(?:\'|’)?s\\s+|help me\\s+)*';
  return !!siteNamed(text) && new RegExp(`^\\s*${lead}(?:book|reserve)\\b`, 'i').test(text);
}
const PLAIN = /^(?:(?:yes|yeah|yep|yup|sure|ok(?:ay)?|correct|right|that['’]?s right|exactly|go ahead|do it|go on|book it|sounds good|please|no|nope|stop|don['’]?t|cancel(?: it| that)?|boss|tia|thanks|thank you|and|it|with|the|booking|proceed)[\s,.!]*)+$/i;
/** v6.9 session 6 (A1): do his words plainly answer what she asked, so that no brain need be asked whose they are? The days she asked for; or a bare yes or no
 *  as his very next words, with nothing between. Apple's read of the errand still decides what they say, and whether they are about it at all. For another
 *  conversation's question: the days it asks for, or a bare yes or no before anything else was said in this one. */
const saidNext = (q: { turnId: string; sessionId: string | null }, ctx: TaiResponderContext): boolean => q.sessionId === ctx.sessionId && (sameTurn(q, ctx) || (ctx.history ?? []).filter(t => t.id !== ctx.currentTurnId && !t.id.startsWith('carried') && t.role === 'user').at(-1)?.id === q.turnId);
export function answersPlainly(text: string, ctx: TaiResponderContext, now = Date.now()): boolean {
  if (didNow(ctx, now)) return true;
  const g = underWay(ctx, now);   // v6.9 s7 (0.3)
  if (g && ((!!g.turnId && g.turnId === ctx.currentTurnId) || (!!g.press && !g.over) || speaksOfIt(text, PLAIN.test(text.trim())) || (!!g.gave?.plate && !!plateAgain(g.gave.plate, text, text, false)))) return true;
  const q = [read, asked].find(x => waitsHere(x, ctx, now)) ?? [read, asked].find(x => waitsElsewhere(x, ctx, now));
  if (!q || /\?\s*$/.test(text)) return false;
  const own = (ctx.history ?? []).filter(t => t.id !== ctx.currentTurnId && !t.id.startsWith('carried')), here = q.sessionId === ctx.sessionId, next = saidNext(q, ctx);
  if (text.length <= 80 && PLAIN.test(text.trim())) return here ? next || NAMES_IT.test(text) : own.length === 0;
  /* v6.9 session 7 (0.2). Cause (Ty's iPhone, 1 January): "To go on with the practice site I need the licence plate. What is it?" was answered "123 DMO.", and a booking's own questions were
     left to the brain, which called nothing and promised the booking. What he says next to a detail she asked for is read for that detail first; later, and in another conversation (his iPhone
     begins one after a minute), a message that is such a detail and nothing else. */
  if ('kind' in q && q.kind === 'values') return (next && !asksHowThingsAre(text) && !asksPlainly(text)) || Object.keys(valuesInWords((q as Read).needs.filter(k => k !== 'inTime' && k !== 'outTime'), text)).length > 0;   // an hour said later is an hour of anything
  if ('kind' in q) return false;
  const days = daysSaid(text, dayOf(new Date(now)));
  return next ? days.all.length > 0 || !!(q.line.includes(WHICH_SITE) ? siteAnswered(text) : siteNamed(text)) || (text.length <= 40 && !!resolveDay(text, { today: dayOf(new Date(now)) })) : !!days.leaves && !!days.returns && /\bday\b/i.test(q.line);
}

/** Does her errand question wait in this conversation (F4: the turn's reading decides whether this turn answers it)? */
export function followsErrand(ctx: TaiResponderContext, now = Date.now()): boolean { return waitsHere(asked, ctx, now); }

/** His answer to her question, read against the errand. Null: it is about something else (the turn goes on as before). */
export async function reviseErrand(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const q = asked;
  if (!q) return null;
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)(), today = dayOf(new Date(now));
  const e = (await (deps.list ?? errandsList)().catch(() => ({ errands: [] as Errand[] }))).errands.find(x => x.id === q.errandId);
  if (!e || e.state === 'closed') { asked = null; return null; }
  const facts = TRIP_FIELDS.map(k => `${k}: ${fieldSaid(e.fields[k], now) || 'unknown'}`).join('; ');
  const v = await decide(`The errand: ${e.goal} (${facts}).\n${TIA} asked: ${q.line}\n\nTy said: ${text}`, REVISE_INSTRUCTIONS, REVISE_SCHEMA, ctx.signal).catch(() => null);
  if (ctx.signal?.aborted) return null;   // v6.9 s7 (0.3): he stopped it, or went on speaking: nothing is done for these words, and what she asked still waits
  /* v6.9 session 6 (A1). Cause: a day he gave counted only when Apple called the answer a change; "… Please proceed with booking" was a yes, so his days were dropped and
     he was asked for them again. A day he names is taken whatever the answer is called, and when Apple did not answer at all his calendar words still do. */
  const given = daysGiven(v, text, today, e.fields), gave = !!(given.leaves || given.returns), about = v ? v.about_errand === true : gave;
  // G1: the plate she asked for (or one he gives with any answer) goes on the errand; a ready errand then goes on.
  const plate = plateOf(v?.plate), which = q.line.includes(WHICH_SITE), site = which ? siteAnswered(text) : siteNamed(text), answer = String(v?.answer ?? 'none');
  // Session 6: a site, a lot or a plate he gives with any answer goes on the errand's booking; a ready errand then goes on.
  if ((about || (which && site)) && e.booking?.wanted && answer !== 'cancel' && (plate || site || lotOf(v?.lot))) {
    const its = (x: Errand): Errand => ({ ...x, booking: bookingOf(x.booking, { plate, site, v: v ?? {} }) });
    const withIt = await store(its(e), e.rev, deps, its);
    if (withIt.state === 'ready' && !gave && answer !== 'change') return afterReady(withIt, ctx, deps, now);
    Object.assign(e, withIt);
    if (withIt.state === 'ready' && !gave && !squash(v?.destination, 80) && !given.unclear.length) return afterReady(withIt, ctx, deps, now);
  }
  // F4: the turn's reading said this answers her question, but its details could not be read: the errand keeps waiting.
  if (!about || (!gave && (answer === 'none' || !['confirm', 'change', 'cancel'].includes(answer)))) return null;
  if (answer === 'cancel') {
    setAsked(null, deps);
    const closed = (await (deps.close ?? errandClose)(e.id, 'cancelled', 'ty')).errand;
    routeOf(ctx, closed, 'Ty dropped the errand; it is closed.', 'answered');
    return `Okay, I've dropped ${e.goal}.`;
  }
  const changes: Partial<Record<ErrandField, { value: string; day?: string }>> = {};
  for (const k of ['leaves', 'returns'] as const) if (given[k]) changes[k] = { value: given[k]!, day: given[k]! };
  const said = answer === 'change' ? placeOf(v?.destination, text) || (squash(v?.destination, 80) && !NOT_A_PLACE.test(squash(v?.destination, 80)) && !daysSaid(squash(v?.destination, 80), today).all.length ? squash(v?.destination, 80) : '') : '';
  if (said) changes.destination = { value: said };
  if (answer === 'change' && !Object.keys(changes).length) {
    const line = `Which day is that? Say the date, like ${sayDay(e.fields.leaves?.day ?? today, now)}.`;
    askAgain(ctx, e.id, line, now, deps);
    routeOf(ctx, e, 'Ty changed the errand, but the day he gave could not be read as a date; she asked again.', 'answered');
    return line;
  }
  const how = Object.keys(changes).length ? 'change' as const : 'confirm' as const;
  if (how === 'confirm' && askedNow(q, ctx).state === 'cut') { askAgain(ctx, e.id, q.line, now, deps); routeOf(ctx, e, 'His yes came before he had heard what she asked; she asked again.', 'answered'); return q.line; }
  let next = withAnswer(e, { answer: how, changes, now });
  // A return before the departure is not saved: she asks which day he meant (the model may have put it on the wrong field).
  const wrong = wrongDays(next.fields.leaves?.day, next.fields.returns?.day, today, now, gave && e.booking?.wanted === true);
  if (wrong) {
    askAgain(ctx, e.id, wrong, now, deps);
    routeOf(ctx, e, 'Ty changed a day of the errand, but it cannot stand (back before leaving, or a day that has passed); nothing was changed and she asked.', 'answered');
    return wrong;
  }
  // A destination given after "Which trip?": the read plan runs for it now.
  const found = changes.destination && !next.fields.leaves && !next.fields.returns ? await findTrip(changes.destination.value, ctx, deps) : null;
  if (found) next = withFindings({ ...next, place: changes.destination!.value }, found);
  const apply = (st: Errand) => { const a = withAnswer(st, { answer: how, changes, now }); return found ? withFindings({ ...a, place: changes.destination!.value }, found) : a; };
  const saved = await store(next, e.rev, deps, apply);
  if (saved.state === 'ready' && !given.unclear.length) { routeOf(ctx, saved, `Ty ${how === 'confirm' ? 'confirmed' : 'gave or corrected the days of'} the errand: it is ready to act.`, 'answered'); return afterReady(saved, ctx, deps, now); }
  const line = foundLine(saved, now);
  askAgain(ctx, saved.id, line, now, deps);
  routeOf(ctx, saved, `Ty ${how === 'confirm' ? 'confirmed' : 'corrected'} the errand; something is still missing.`, 'answered');
  return line;
}

/* ── v6.8.8.6 session 5B (G1, G2), session 6 (H1–H8): a ready errand that asked for a booking goes on to the site ── */
const bookingRoutes = (d: ErrandDeps) => d.booking ?? { start: bookingStart, yes: bookingYes, stop: bookingStop, stopFor: bookingStopFor, get: bookingGet, provide: bookingProvide, goOn: bookingGoOn, paid: bookingPaid, onPhone: bookingOnPhone };
const SITE_SAID: Record<BookingSite, string> = { parkrdu: 'ParkRDU', practice: 'the practice site' };
/** The same on a small screen. */
const SITE_SHOWN: Record<BookingSite, string> = { parkrdu: 'ParkRDU', practice: 'practice site' };
const onSite = (b: { site?: BookingSite }): string => `Working on ${b.site ? SITE_SHOWN[b.site] : 'the booking'}…`;
/** The bookings whose button was pressed for good: made, or not yet known to be. */
async function madeFor(d: ErrandDeps): Promise<Booking[]> { const l = d.booking ? d.booking.list : bookingsList; return ((await l?.().catch(() => null))?.bookings ?? []).filter(b => b.state === 'reserved' || b.state === 'uncertain' || !!b.finalPressAt); }
const WHICH_SITE = 'Where should I book it: ParkRDU, or the practice site on this Mac?';
const whichSite = (e: Errand, now?: number): string => `Got it: ${termsLine(e, now)}. ${WHICH_SITE}`;
/** v6.9 s7 (0.3): what she asked about this errand is over when he has been told how it went, and not before. */
const told = (errandId: string, deps: ErrandDeps): void => { if (asked?.errandId === errandId) setAsked(null, deps); };
/** Ready: the ready line, or (he asked for a booking) where to book, or the site's first stop read aloud. Values the site
 *  asks for later (the plate, times, his details) she asks for when a page needs them. */
export async function afterReady(e: Errand, ctx: TaiResponderContext, deps: ErrandDeps = {}, now = Date.now()): Promise<string> {
  if (!e.booking?.wanted) { told(e.id, deps); return readyLine(e, now); }
  if (!e.booking.site) {
    const line = whichSite(e, now);
    askAgain(ctx, e.id, line, now, deps);
    routeOf(ctx, e, 'The errand is ready and asks for a booking; she asked which site.');
    return line;
  }
  return goOn(e, ctx, deps, now);
}
/** The booking on its site, up to its first stop (nothing committed). Her line says what the stop is. */
export async function goOn(e: Errand, ctx: TaiResponderContext, deps: ErrandDeps = {}, now = Date.now()): Promise<string> {
  const leaves = e.fields.leaves?.day, returns = e.fields.returns?.day, k = e.booking, clock = deps.now ?? Date.now;
  if (!leaves || !returns || !k?.site) { told(e.id, deps); return readyLine(e, now); }
  const site = k.site;
  if (going && !going.over && going.errandId === e.id && going.trip?.site === site && going.trip.leaves === leaves && going.trip.returns === returns) {   // v6.9 s7: she is on her way there already
    const g = going; g.told = ctx;
    const a = await waiting(g, ctx);
    return g.told === ctx ? g.tell(a, ctx) : '';
  }
  if (ctx.signal?.aborted) return '';   // he stopped it, or went on speaking, before anything was opened
  const tell = (a: Outcome, c: TaiResponderContext): string => {
    const at = clock();
    if (a.held) { setRead(null, deps); told(e.id, deps); routeOf(c, e, `Another errand already holds a booking on ${SITE_SAID[site]} for these days (${a.held.state}); nothing was pressed.`); return alreadyLine(a.held); }
    if (!a.booking) { told(e.id, deps); routeOf(c, e, `The booking could not start on ${SITE_SAID[site]} (${String((a.err as { code?: string } | undefined)?.code ?? 'error')}).`); return `${readyLine(e, at)} I couldn't open ${SITE_SAID[site]}, so nothing was booked.`; }
    // E2: this site already holds a booking for the trip (reserved, or pressed and not yet known): she says so for that
    // booking and opens nothing for his next turn; nothing was pressed.
    if (a.already) { setRead(null, deps); told(e.id, deps); routeOf(c, e, `He asked again for a booking ${SITE_SAID[site]} already holds (${a.booking.state}); nothing was pressed.`); return alreadyLine(a.booking); }
    const line = bookingLine(a.booking, c, `She went on to ${SITE_SAID[site]} with the errand: ${a.booking.state}.`, e, at, deps);
    told(e.id, deps);
    return line;
  };
  return carry(ctx, { errandId: e.id, bookingId: null, trip: { leaves, returns, site }, doing: 'opening', step: `Opening ${SITE_SHOWN[site]}…`, tell }, clock, async () => {
    // v6.9 s6: another errand of his holds a booking on this site for these very days: said as that, never made a second time.
    const held = (await madeFor(deps)).find(x => x.errandId !== e.id && (x.site ?? 'practice') === site && x.values?.in === leaves && x.values?.out === returns), live = held ? (await (deps.list ?? errandsList)().catch(() => null))?.errands?.some(x => x.id === held.errandId && x.state !== 'closed') : false;
    if (held && live) return { held };
    const { booking, already = false } = await bookingRoutes(deps).start({ errandId: e.id, site, in: leaves, out: returns, goal: e.goal, ...(k.vehicle ? { plate: k.vehicle } : {}), ...(k.lot ? { lot: k.lot } : {}), ...(k.inTime ? { inTime: k.inTime } : {}), ...(k.outTime ? { outTime: k.outTime } : {}) });
    return { booking, already };
  });
}
/** What he gives about an errand now, put on it, and she goes on with that. */
async function withChange(e: Errand, given: { leaves?: string; returns?: string }, site: BookingSite | null, ctx: TaiResponderContext, deps: ErrandDeps, now: number, why: string, plate: string | null = null): Promise<string> {
  const wrong = wrongDays(given.leaves ?? e.fields.leaves?.day, given.returns ?? e.fields.returns?.day, dayOf(new Date(now)), now, true);
  if (wrong) { askAgain(ctx, e.id, wrong, now, deps); routeOf(ctx, e, 'Ty changed a day of the booking, but it cannot stand; she stopped before pressing anything and asked.', 'answered'); return wrong; }
  const change = (x: Errand): Errand => ({ ...withDays(x, given, now), ...(x.booking && (site || plate) ? { booking: { ...x.booking, ...(site ? { site } : {}), ...(plate ? { vehicle: plate } : {}) } } : {}) });
  const saved = await store(change(e), e.rev, deps, change);
  routeOf(ctx, saved, why, 'answered');
  return afterReady(saved, ctx, deps, now);
}
/** What his next turn answers: a step or the terms (yes presses that one step), values she asked for, his sign-in, his payment. */
type ReadKind = 'yes' | 'values' | 'signed-in' | 'paid';
const readKindOf = (b: Booking): ReadKind | null => (['asking', 'changed', 'step'].includes(b.state) ? 'yes' : b.state === 'needs' ? 'values' : b.state === 'sign-in' ? 'signed-in' : b.state === 'payment' ? 'paid' : null);
function bookingLine(b: Booking, ctx: TaiResponderContext, reason: string, e: Errand | null, now: number, deps: ErrandDeps = {}, lead = ''): string {
  const line = `${lead}${outcomeLine(b)}`, kind = readKindOf(b);
  setRead(kind && ctx.currentTurnId ? { bookingId: b.id, ...(b.site ? { site: b.site } : {}), errandId: b.errandId, digest: b.digest, turnId: ctx.currentTurnId, at: now, kind, needs: b.needs ?? [], trip: tripOf(b), line, sessionId: ctx.sessionId ?? null, ...(ctx.signal?.aborted ? { unheard: true as const } : {}) } : null, deps);
  ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason, host: { kind: 'status', whole: true }, ...(e ? { errand: { id: e.id, state: e.state } } : {}), booking: { id: b.id, state: b.state } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
  return line;
}
/** Do the terms she read wait in this conversation (F4: the turn's reading decides whether this turn answers them)? */
export function followsBooking(ctx: TaiResponderContext, now = Date.now()): boolean { return waitsHere(read, ctx, now); }
/** His answer to the stop she read. A yes presses only the step with the digest she read; values are checked by kind;
 *  "go on" after his sign-in; "done" after his payment (she reads the confirmation); a no stops. Null: not about it. */
/** B2: this turn answered the booking's question (the terms she read, or the details she asked for). */
const answered = (ctx: TaiResponderContext) => ctx.onRoute?.({ errandTurn: 'answered' } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
/** How a step of a booking went, for the turn that hears it. */
const stepTold = (a: Outcome, why: string, ctx: TaiResponderContext, deps: ErrandDeps, now: number): string => (!a.booking ? `I couldn't go on (${String((a.err as { code?: string } | undefined)?.code ?? 'error')}). Nothing more was pressed.`
  : bookingLine(a.booking, ctx, a.moved ? 'His answer was for a stop that is no longer the one shown; she read the current one.' : `${why}: ${a.booking.state}.`, null, now, deps));
const QUESTION: Record<ReadKind, string> = { yes: 'Shall I go ahead with this exact step?', values: 'What are the details I asked for?', 'signed-in': 'Tell me when you have signed in, and I will go on.', paid: 'Tell me when you have paid, and I will read the confirmation.' };
/** v6.9 session 5 (A2). Cause: his yes was taken from any turn in this conversation, and a message from his iPhone is a turn in it
 *  too, so a yes sent from the phone pressed the booking's button on this Mac. Where a turn came from is asked the one way LocAI
 *  asks it (origin/turnOrigin.ts, as remote/phoneSettle.ts does), never read from his words. A press is his at the Mac: a yes in
 *  her conversation there, or the step's own card; or his Face ID on his iPhone, over exactly the step the launcher shows there
 *  (scripts/remote/link-bookings.mjs), which is where his words from the phone lead. Words alone from anywhere but the Mac stop a booking or
 *  change it, never press it. */
export const PRESS_AT_THE_MAC = 'Pressing a booking button stays on your Mac. Confirm it there.';
export const PRESS_WITH_FACE_ID = 'The exact step is on your iPhone now. Hold the button there and confirm with Face ID (or your passcode), and I’ll do it. Until then nothing is pressed.';
export const FACE_ID_OFF = `${PRESS_AT_THE_MAC} To do it from your iPhone, turn on “Approve bookings with Face ID” there, in Brains, This iPhone.`;
export const STEP_CLOSED = 'My window with that booking has closed, so there is nothing to press. Ask me to book it again and I’ll open it.';
export const STEP_UNDER_WAY = 'You already said yes to that step and I’m on it. Ask me in a moment how it went.';
const NOT_UP: Readonly<Record<string, string>> = Object.freeze({ 'not-here': FACE_ID_OFF, closed: STEP_CLOSED, 'under-way': STEP_UNDER_WAY });
const originOf = (ctx: TaiResponderContext) => resolveOrigin({ ...(ctx.currentTurnId ? { turnId: ctx.currentTurnId } : {}), ...(ctx.signal ? { signal: ctx.signal } : {}) }).origin;
/** v6.9 s5: a step was done from his iPhone (or stopped there): what waits for his next words here is the booking as it stands now. */
export function bookingMoved(b: Booking | null | undefined): void {
  if (!b || read?.bookingId !== b.id || (read.digest === b.digest && readKindOf(b) === read.kind)) return;
  const kind = readKindOf(b);
  setRead(kind ? { ...read, digest: b.digest, kind, needs: b.needs ?? [], trip: tripOf(b) ?? read.trip, line: outcomeLine(b), at: Date.now(), kept: false, moved: true } : null);   // not read to him in this conversation yet
}
/** v6.9 session 6 (A3; Ty's rule of 12-31): a yes counts only in the conversation the exact step was read in. */
export const READ_AGAIN = 'We were on this in another conversation, so I’ll read it to you again before I press anything. ';
export const READ_MOVED = 'That step has moved on since I read it to you, so here it is as it stands now. ';
export const READ_CUT = 'You had not heard it all when I stopped, so here it is again before I press anything. ';
export const READ_ONCE_MORE = 'We have spoken of something else since, so here it is again before I press anything. ';
/** v6.9 s6: what he had of the question he answers. `whole`: it was her last reply, said to the question at its end, or on the screen beside the words he typed. `cut`: it was cut short before
 *  that (a reply that was holds what was heard of it: sessionProtocol.ts `heardText`). `passed`: she has said something else since; `asks` when that ended in a question of its own. Known by
 *  the turn she asked it on, never by its words. Pure. */
function askedNow(q: { turnId: string; line: string; unheard?: true }, ctx: TaiResponderContext): { state: 'whole' | 'cut' | 'passed'; asks: boolean } {
  type Hers = { id: string; role: string; generatedText?: string; heardText?: string; delivery?: string };
  const turns = ((ctx.history ?? []) as readonly unknown[] as readonly Hers[]).filter(t => t.id !== ctx.currentTurnId && t.id !== ctx.replyTurnId), hers = (t: Hers) => t.role === 'assistant' && !!(t.generatedText ?? '').trim();
  const last = turns.filter(hers).at(-1), at = turns.map(t => t.role === 'user' && t.id === q.turnId.replace(/#before$/, '')).lastIndexOf(true), next = turns.findIndex((t, i) => i > at && t.role === 'user');
  const reply = at < 0 ? undefined : turns.slice(at, next < 0 ? undefined : next).filter(hers).at(-1), asks = /\?["'”’)\]\s]*$/.test(last?.generatedText ?? '');
  if (q.unheard) return { state: 'cut', asks };
  if (!last) return { state: 'whole', asks };
  if (reply && ctx.origin !== 'typed' && (reply.delivery === 'interrupted' || reply.delivery === 'cancelled')) {
    const whole = reply.generatedText ?? '', from = whole.indexOf(q.line), end = from < 0 ? whole.length : from + q.line.length, question = /[^.!?]*[.!?]?\s*$/.exec(whole.slice(0, end))?.[0].length ?? 0;
    if ((reply.heardText ?? '').trimEnd().length < end - question - 15) return { state: 'cut', asks };   // what was heard is an estimate, a word or two short
  }
  return { state: reply && reply === last ? 'whole' : 'passed', asks };
}
/** He names the booking in his yes ("Okay, go ahead with the booking"), so it is a yes to it whatever was said in between. */
const NAMES_IT = /\b(?:book(?:ing)?|reserv(?:e|ation)|parking|press)\b/i;
const CALLS_OFF = /\b(?:cancel|stop|forget|never ?mind|drop|don(?:'|’)?t (?:book|reserve|press|do))\b/i;
/** Not "drop-off", and not "don't forget my plate". Pure. */
const callsOff = (text: string): boolean => CALLS_OFF.test(text.replace(/\bdrop(?:s|ping)?[\s-]?(?:it\s+)?off\b|\b(?:don(?:'|’)?t|do not|never) (?:you )?forget\b/gi, ' '));
export const MORE_THAN_YES = 'I pressed nothing, because I heard more than a yes. Say just “yes” and I go ahead, or tell me what to change.';
export async function reviseBooking(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const r = read;
  if (!r) return null;
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)(), routes = bookingRoutes(deps);
  const stopped = async (why: string, line: string) => {
    const s2 = (await routes.stop(r.bookingId).catch(() => null))?.booking;
    ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: why, host: { kind: 'status', whole: true }, ...(s2 ? { booking: { id: s2.id, state: s2.state } } : {}) } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
    return line;
  };
  const clock = deps.now ?? Date.now;
  /** The step is not the one she read (the page or the card moved on; he gave the detail on a card at the same moment): she reads what is there now. */
  const orNow = async (err: unknown): Promise<Outcome> => { const b = (await routes.get(r.bookingId).catch(() => null))?.booking; return b && readKindOf(b) ? { booking: b, moved: true } : { err }; };
  /** One step of this booking, done for this turn and told when it is over (0.3). Until then nothing of it waits for him. */
  const step = (why: string, work: () => Promise<Outcome>, note?: (line: string, c: TaiResponderContext) => void, gave?: Partial<Record<BookingNeed, string>>): Promise<string> => {
    setRead(null, deps);
    return carry(ctx, { errandId: r.errandId, bookingId: r.bookingId, trip: r.trip ?? null, ...(r.kind === 'yes' ? { press: r.line } : {}), ...(gave ? { gave } : {}), doing: 'working', step: r.kind === 'paid' ? 'Reading the confirmation…' : onSite(r), tell: (a, c) => { const line = stepTold(a, why, c, deps, clock()); if (a.booking && !a.moved) note?.(line, c); return line; } }, clock, work);
  };
  if (r.kind === 'values') {
    const needs = r.needs, sure = valuesInWords(needs, text), whole = needs.length === 1 && Object.keys(sure).length === 1;   // v6.9 s7 (0.2): his message is the detail: no model is asked
    const v = whole ? null : await decide(`${TIA} asked: ${QUESTION.values} (${needs.map(k => NEED_WORD[k] ?? k).join(', ')})\n\nTy said: ${text}`, BOOKING_VALUES_INSTRUCTIONS, bookingValuesSchema(needs), ctx.signal).catch(() => null);
    if (ctx.signal?.aborted) return null;
    const own = v ? sure : { ...valuesInWords(needs, text, saidNext(r, ctx)), ...sure };   // Apple did not answer: what stands right after her question is read by its shape
    const values = { ...own, ...(v?.about_booking === true && v.stop !== true ? Object.fromEntries(needs.map(k => [k, String(v[k] ?? '').trim()]).filter(([, x]) => x)) : {}) } as Partial<Record<BookingNeed, string>>;
    if (!Object.keys(values).length) {
      const bare = text.length <= 80 && PLAIN.test(text.trim());   // a yes, a no or a go-ahead, and nothing else
      if ((v?.about_booking === true && v.stop === true) || (bare && callsOff(text))) { setRead(null, deps); answered(ctx); return stopped('Ty asked her to stop the booking; nothing more was pressed.', 'Okay, I stopped there. Nothing more was pressed.'); }
      if (!bare) return null;   // F4: details not read: the terms keep waiting
      setRead({ ...r, turnId: ctx.currentTurnId ?? r.turnId, sessionId: ctx.sessionId ?? r.sessionId, at: now, kept: false }, deps); answered(ctx);   // v6.9 s7 (0.2): "Go ahead" gives no plate: she asks for it again, and no brain says that she goes on
      ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'He told her to go on, and the detail she needs is still missing; she asked for it again.', host: { kind: 'status', whole: true }, booking: { id: r.bookingId, state: 'needs' } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
      return r.line;
    }
    answered(ctx);
    return step(`Ty gave ${Object.keys(values).join(', ')} for the booking`, async () => {
      try { return { booking: (await routes.provide!(r.bookingId, values)).booking }; } catch (err) { return orNow(err); }
    }, undefined, values);
  }
  const v = await decide(`${TIA} asked: ${QUESTION[r.kind]}\n\nTy said: ${text}`, BOOKING_REPLY_INSTRUCTIONS, BOOKING_REPLY_SCHEMA, ctx.signal).catch(() => null);
  if (!v || v.about_booking !== true || !['yes', 'no', 'change'].includes(String(v.answer))) return null;
  /* v6.9 session 6 (A1): a day or a site in his answer that is not this booking's is a change, whatever the answer was called: "Yes, but make it the 13th" is no yes to what she
     read. The errand takes it and she goes to the site again with it. Cause: a change was only ever stopped at, "Tell me what to change." waited for nothing, and
     what he said next was a turn like any other. */
  const today = dayOf(new Date(now)), site = siteNamed(text), days = namesDay(text), names = !!site || days;
  const e = v.answer === 'change' || names ? (await (deps.list ?? errandsList)().catch(() => null))?.errands?.find(x => x.id === r.errandId && x.state !== 'closed') ?? null : null;
  const given = daysGiven(null, text, today, e?.fields), its = [e?.fields.leaves?.day, e?.fields.returns?.day];
  const against = days && e ? daysAgainst(text, { leaves: its[0], returns: its[1] }, today) : days ? 'other' as const : 'none' as const;
  const moves = !!e && !(v.answer === 'yes' && against === 'own' && (!site || site === e.booking?.site)) && ((!!given.leaves && given.leaves !== its[0]) || (!!given.returns && given.returns !== its[1]) || (!!site && site !== e.booking?.site));
  // A "no" with the change in it ("No, coming back January 15th") is that change; one that calls it off is not.
  if (e && moves && (v.answer !== 'no' || !callsOff(text))) {
    setRead(null, deps); answered(ctx);
    await routes.stop(r.bookingId).catch(() => null);
    return withChange(e, given, site, ctx, deps, now, 'Ty changed the booking: she stopped before pressing anything and goes to the site again with it.');
  }
  /* A yes with another day in it than this booking's ("Yes, but make it the 13th"), when it does not say which of the two he means, or the errand could not be read to compare: she asks. */
  if (v.answer === 'yes' && names && (against === 'other' || !e)) {
    setRead(null, deps); answered(ctx);
    const line = 'I pressed nothing. Which days is it for now? Tell me the day you leave and the day you come back.';
    askAgain(ctx, r.errandId, line, now, deps);
    return stopped('His yes named another day: nothing was pressed, and she asked which days it is for.', line);
  }
  const plain = r.kind === 'yes' && v.answer === 'yes' ? plainYes(text, r.line, { days: against === 'own', site: !!site }) : 'yes';
  if (plain === 'none') return null;   // no word of yes in it: it is about something else, and the terms keep waiting
  /* v6.9 session 6 (A3): the step was read in another conversation. What he gives still counts there (a day, a detail, a no); a yes does not: she reads the
     step as it stands now, and only a yes to that, here, goes on. */
  const had = askedNow(r, ctx), cut = r.kind === 'yes' && had.state === 'cut', passed = r.kind === 'yes' && had.state === 'passed' && !NAMES_IT.test(text);
  if (v.answer === 'yes' && r.sessionId === ctx.sessionId && passed && had.asks) return null;   // a bare yes to what she asked last, which was something else
  if (v.answer === 'yes' && (r.sessionId !== ctx.sessionId || r.moved || cut || passed)) {
    const far = r.sessionId !== ctx.sessionId;
    const b = (await routes.get(r.bookingId).catch(() => null))?.booking;
    answered(ctx);
    if (b) return bookingLine(b, ctx, `His yes ${far ? 'came in another conversation than the one the step was read in' : r.moved ? 'was for a step that has moved on since it was read' : had.state === 'cut' ? 'came before he had heard the step whole' : 'came after they had spoken of something else'}: nothing was pressed; she read it again and asked.`, null, now, deps, !readKindOf(b) ? '' : far ? READ_AGAIN : r.moved ? READ_MOVED : had.state === 'cut' ? READ_CUT : READ_ONCE_MORE);
    setRead(null, deps);
    return STEP_CLOSED;
  }
  if (plain === 'more') {   // the step keeps waiting, for a plain yes or what he wants changed
    setRead({ ...r, turnId: ctx.currentTurnId ?? r.turnId, at: now, kept: false }, deps);
    ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'His yes said more than yes: nothing was pressed, and she asked.', host: { kind: 'status', whole: true }, booking: { id: r.bookingId, state: 'asking' } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
    return MORE_THAN_YES;
  }
  const from = originOf(ctx);
  if (r.kind === 'yes' && v.answer === 'yes' && from.kind !== 'local') {   // A2: the step keeps waiting, on its card and for his yes at the Mac
    const up = from.kind === 'remote' && from.via === 'link' && routes.onPhone ? await routes.onPhone(r.bookingId, from.deviceId).catch(() => null) : null;
    if (up?.why === 'not-waiting' && up.booking && readKindOf(up.booking) !== 'yes') { answered(ctx); return bookingLine(up.booking, ctx, 'His yes from his iPhone was for a step that is over; she read how the booking stands. Nothing was pressed.', null, now, deps); }
    if (up?.ok) setRead({ ...r, at: now, kept: false }, deps);   // it waits there for ten minutes from now, and so does his next word about it
    ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `A yes to a booking step came from away from this Mac: nothing was pressed${up?.ok ? '; the exact step came up on his iPhone, for Face ID' : ', and the step waits for his yes at the Mac'}.`, host: { kind: 'status', whole: true } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
    return up?.ok ? PRESS_WITH_FACE_ID : NOT_UP[up?.why ?? ''] ?? PRESS_AT_THE_MAC;
  }
  if (v.answer !== 'yes') {
    setRead(null, deps); answered(ctx);
    const line = v.answer === 'change' ? `Okay, I stopped before pressing anything. ${days ? 'Which days is it for now? Tell me the day you leave and the day you come back.' : 'Tell me what to change.'}` : 'Okay, I stopped there. Nothing more was pressed.';
    if (v.answer === 'change' && e) askAgain(ctx, e.id, line, now, deps);   // A1: what he says next is that change
    return stopped(`Ty said ${v.answer} at the booking's stop; nothing more was pressed.`, line);
  }
  answered(ctx);
  const why = r.kind === 'signed-in' ? 'Ty signed in himself; she went on' : r.kind === 'paid' ? 'Ty paid himself; she read the page' : `Ty said yes to the step she read (digest ${r.digest.slice(0, 8)})`;
  return step(why, async () => {
    try { return { booking: (r.kind === 'signed-in' ? await routes.goOn!(r.bookingId) : r.kind === 'paid' ? await routes.paid!(r.bookingId) : await routes.yes(r.bookingId, r.digest)).booking }; }
    catch (err) { return orNow(err); }
  }, (line, c) => { did = c.currentTurnId ? { turnId: c.currentTurnId, sessionId: c.sessionId ?? null, at: clock(), line } : null; });
}
/* ── v6.8.8.6 session 6 (H6): after his payment, the confirmation email, matched by sender, subject and date ── */
const MATCHED_TRIED = new Set<string>();
export function resetEmailMatchForTests(): void { MATCHED_TRIED.clear(); }
const senderDomain = (from: string) => (/@([^\s>]+)/.exec(from)?.[1] ?? '').toLowerCase();
/** A reserved booking on a real site: Mail (if he approved reading it) is searched by the confirmation as the page wrote
 *  it, then by the site's name from the site's own domain, since an hour before the booking; a message's sender, subject
 *  and date are compared, never its body. Kept on the booking (booking/email). Once per booking per page load. */
export async function matchBookingEmail(b: Booking, deps: Pick<ReadDeps, 'sources'> & { search?: (subject: string, since: Date) => Promise<MailList['messages']>; email?: typeof bookingEmail } = {}): Promise<Booking | null> {
  // E3 (session 6B): only a site with a real address sends a confirmation email: an https origin. The practice site (a
  // loopback page with no email) and a booking from before session 6 (no site, no origin: Ty's 12-06 practice booking,
  // which `b.site === 'practice'` did not catch) never start a Mail search.
  if (b.state !== 'reserved' || b.email || !b.confirmation || !/^https:\/\/[^/]+/.test(b.origin ?? '') || b.site === 'practice' || MATCHED_TRIED.has(b.id)) return null;
  MATCHED_TRIED.add(b.id);
  const src = await (deps.sources ?? approvedSources)().catch(() => null);
  if (!src?.mail) return null;
  const sinceMs = (b.paidAt ?? b.finalPressAt ?? b.updatedAt) - 3_600_000, since = new Date(sinceMs);
  const search = deps.search ?? (async (subject: string, after: Date) => (await ran<MailList>('sense.mail.read', { mode: 'search', subject, since: after.toISOString() }, 'Match the confirmation email of a booking Ty made', {} as TaiResponderContext)).messages);
  const dated = (m: MailList['messages'][number]) => !m.date || Date.parse(m.date) >= sinceMs;
  let domain = ''; try { domain = new URL(b.origin ?? '').hostname.replace(/^www\./, '').toLowerCase(); } catch { domain = ''; }
  let hit = (await search(b.confirmation, since).catch(() => [])).find(m => m.subject.includes(b.confirmation!) && dated(m));
  if (!hit && domain && b.siteName) hit = (await search(b.siteName, since).catch(() => [])).find(m => (senderDomain(m.from) === domain || senderDomain(m.from).endsWith(`.${domain}`)) && dated(m));
  if (!hit) return null;
  return (await (deps.email ?? bookingEmail)(b.id, { from: hit.from, subject: hit.subject, date: hit.date ?? '' })).booking;
}

/** Her line for a booking moment when it is read aloud from the card (e.g. after "Check the page again"). */
export { termsSentence };

/** The hybrid brain's hooks (brains/hybridBrain.ts `errand`). */
export interface ErrandHooks { follows: (ctx: TaiResponderContext) => boolean; revise: (text: string, ctx: TaiResponderContext) => Promise<string | null>; start: (text: string, ctx: TaiResponderContext) => Promise<string | null>;
  /** v6.8.8.7 s5 (F4): the question an errand waits on in this conversation (null: none). */ question?: (ctx: TaiResponderContext) => string | null;
  /** v6.9 s6 (A3): what the launcher keeps, read before the turn is; and a question that waits from another conversation. */ sync?: (ctx: TaiResponderContext) => Promise<void>; elsewhere?: (ctx: TaiResponderContext) => string | null;
  /** v6.9 s6 (A1): his words plainly answer it; and the one way in, for a turn read as an errand's. */ plain?: (text: string, ctx: TaiResponderContext) => boolean; asks?: (text: string) => boolean; turn?: (text: string, ctx: TaiResponderContext) => Promise<string | null> }
export const errandHooks: ErrandHooks = {
  follows: ctx => followsBooking(ctx) || followsErrand(ctx),
  question: ctx => errandQuestion(ctx),
  sync: ctx => syncErrandQuestion(ctx),
  elsewhere: ctx => errandElsewhere(ctx),
  plain: (t, c) => answersPlainly(t, c),
  asks: t => asksPlainly(t),
  revise: (t, c) => revise(t, c),
  turn: (t, c) => errandTurn(t, c),
  start: (t, c) => startErrand(t, c),
};

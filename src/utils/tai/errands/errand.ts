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
import { nativeInvoke, nativeConsent } from '../nativeClient';
import { dispatchCapability } from '../capabilities/dispatch';
import type { CalendarEvent } from '../senses/calendar';
import { replayCalendarNow } from '../telemetry/replayCalendar';
import type { MailList } from '../senses/readers';
import type { SpotlightResult } from '../senses/spotlight';
import { shelfStatus, searchShelfDetailed, verifyPassages } from '../../knowing/shelf';
import { errandsList, errandSave, errandClose, type Errand, type ErrandEvidence, type ErrandTried, type ErrandFieldValue, type ErrandField } from '../standing/client';
import type { TaiResponderContext } from '../responder';
import { PERSONA_RECORD } from '../personaRecord';
import { dayOf, sayDay, sayDays, resolveDay, clockOf } from './days';
import { newTripErrand, withFindings, withAnswer, termsLine, fieldSaid, missingOf, FIELD_WORD, TRIP_FIELDS } from './record';
import { bookingStart, bookingYes, bookingStop, bookingGet, bookingProvide, bookingGoOn, bookingPaid, bookingEmail, bookingOnPhone, type Booking, type BookingNeed, type BookingSite } from '../standing/client';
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
  { name: 'place', kind: 'string', description: 'Where that trip is to, in his words; empty if he does not say.' },
  // v6.8.8.6 session 5B (G1): an errand that asks for a booking goes on to the practice site once it is ready.
  { name: 'wants_booking', kind: 'boolean', description: `True if he asks ${TIA} to book or reserve something for the trip (parking, a car, a room), not only to find it.` },
  { name: 'plate', kind: 'string', description: 'A licence plate he gives for the car, as he says it; empty if he gives none.' },
  // v6.8.8.6 session 6: where to book (the sites she knows), the lot and the times he names (H8: the lot is his to confirm).
  { name: 'site', kind: 'enum', choices: ['parkrdu', 'practice', 'none'], description: 'Where he asks her to book: parkrdu (parking at RDU, the Raleigh-Durham airport, on ParkRDU); practice (the practice site on this Mac); none if he does not say.' },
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
  { name: 'site', kind: 'enum', choices: ['parkrdu', 'practice', 'none'], description: 'Where he now says to book: parkrdu (parking at RDU on ParkRDU); practice (the practice site on this Mac); none if he does not say.' },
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
  const where = e.fields.destination?.value || e.place;
  if (!where) return 'Which trip do you mean? Tell me where you are going.';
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
function bookingOf(had: Errand['booking'] | undefined, o: { wanted?: boolean; plate?: string | null; v: Record<string, unknown> }): NonNullable<Errand['booking']> {
  const site = SITES.includes(o.v.site as BookingSite) ? o.v.site as BookingSite : had?.site, lot = lotOf(o.v.lot) ?? had?.lot;
  const inTime = clockOf(o.v.in_time) ?? had?.inTime, outTime = clockOf(o.v.out_time) ?? had?.outTime, vehicle = o.plate ?? had?.vehicle;
  return { wanted: o.wanted === true || had?.wanted === true, ...(vehicle ? { vehicle } : {}), ...(site ? { site } : {}), ...(lot ? { lot } : {}), ...(inTime ? { inTime } : {}), ...(outTime ? { outTime } : {}) };
}

/* ── the conversation's side ── */
export interface ErrandDeps extends ReadDeps { decide?: Decide; /** s4 (A1, B4) */ webErrand?: (req: { goal: string; url?: string }, ctx: { signal?: AbortSignal; sessionId?: string; conversation?: string }) => Promise<WebErrandRun>; browserOn?: () => boolean; list?: typeof errandsList; save?: typeof errandSave; close?: typeof errandClose;
  /** v6.8.8.6 session 5B (G1): the launcher's booking routes (tests stub them). */
  booking?: { start: typeof bookingStart; yes: typeof bookingYes; stop: typeof bookingStop; get: typeof bookingGet; provide?: typeof bookingProvide; goOn?: typeof bookingGoOn; paid?: typeof bookingPaid; /** v6.9 s5 */ onPhone?: typeof bookingOnPhone } }
/* v6.8.8.7 s5 (F4): the question an errand waits on belongs to the conversation she asked it in, and waits there (up to
   ERRAND_FOLLOW_MS) until a turn's own reading says it answers it: the deep brain's `answer_errand` call (turn/tools.ts)
   or the turn facts' `answers_errand` field (router/router.ts errandAnswerField). Any other turn goes on as usual and the
   errand keeps waiting; a turn in another conversation never answers it. Never read from his words. In this page only. */
/** The question she last asked about an errand. */
let asked: { errandId: string; turnId: string; at: number; line: string; sessionId: string | null } | null = null;
/** G2: the terms she last read aloud: his spoken yes is for these (this digest) only. */
let read: { bookingId: string; digest: string; turnId: string; at: number; kind: 'yes' | 'values' | 'signed-in' | 'paid'; needs: BookingNeed[]; line: string; sessionId: string | null } | null = null;
const askAgain = (ctx: TaiResponderContext, errandId: string, line: string, at: number) => { asked = ctx.currentTurnId ? { errandId, turnId: ctx.currentTurnId, at, line, sessionId: ctx.sessionId ?? null } : null; };
/* v6.8.8.8 s1 (D1): a question waits only in the conversation it was asked in: a turn with no conversation, or a question
   asked with none, never matches (before, null matched null, so a sessionless turn was offered any sessionless question). */
const waitsHere = (q: { turnId: string; at: number; sessionId: string | null } | null, ctx: TaiResponderContext, now: number) =>
  !!q && !!q.sessionId && now - q.at <= ERRAND_FOLLOW_MS && q.sessionId === ctx.sessionId && q.turnId !== ctx.currentTurnId;
/** F4: the question an errand waits on in this conversation (the terms she read, else her errand question), or null. */
export function errandQuestion(ctx: TaiResponderContext, now = Date.now()): string | null {
  return waitsHere(read, ctx, now) ? read!.line : waitsHere(asked, ctx, now) ? asked!.line : null;
}
/** F4: nothing waits any more (a replay's own errands are withdrawn; telemetry/replay.ts). */
export function clearErrandQuestions(): void { asked = null; read = null; }
export function resetErrandsForTests(): void { clearErrandQuestions(); }
const PLATE_CHARS = /[^A-Z0-9 -]/g;
/** A plate as he gave it: upper case, letters, digits, spaces and dashes, at most 16. Null when nothing is left. Pure. */
export const plateOf = (said: unknown): string | null => { const p = String(said ?? '').toUpperCase().replace(PLATE_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, 16); return /^[A-Z0-9]/.test(p) ? p : null; };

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

/** Ty asked her to act for him (the turn facts' act_for_me). Returns her line, or null when this is not an errand she can
 *  carry (it needs no trip, and Browser computer use is off), so the turn is answered as before. */
export async function startErrand(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)();
  const v = await decide(text, ERRAND_INSTRUCTIONS, ERRAND_SCHEMA, ctx.signal).catch(() => null);
  if (v && v.needs_trip !== true && (deps.browserOn ?? browserUseAllowed)()) return webErrand(String(v.goal ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), text, ctx, deps);   // s4: the general web errand
  if (!v || v.needs_trip !== true) return null;
  const place = String(v.place ?? '').replace(/\s+/g, ' ').trim().slice(0, 80), goal = String(v.goal ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  // An open trip errand for the same place is this one again (never a second errand).
  const open = (await (deps.list ?? errandsList)().catch(() => ({ errands: [] as Errand[] }))).errands
    .find(e => e.state !== 'closed' && e.kind === 'trip' && (place ? e.place.toLowerCase() === place.toLowerCase() : true));
  const fresh = newTripErrand({ goal: goal || `${place} trip`, place, now, sessionId: ctx.sessionId });
  const plate = plateOf(v.plate), wants = v.wants_booking === true;
  const base0 = open ?? fresh;
  const base = wants || plate || base0.booking ? { ...base0, booking: bookingOf(base0.booking, { wanted: wants, plate, v }) } : base0;
  if (!place && !open) {
    const saved = await store({ ...base, state: 'asking', missing: missingOf(base) }, undefined, deps, s => s);
    const line = foundLine(saved, now);
    askAgain(ctx, saved.id, line, now);
    routeOf(ctx, saved, 'Ty asked her to do an errand; she asked where the trip is to.', 'started');
    return line;
  }
  const found = await findTrip(base.place, ctx, deps);
  const saved = await store(withFindings(base, found), open?.rev, deps, s => withFindings(s, found));
  routeOf(ctx, saved, `Ty asked her to do an errand: she read the sources he approved (${found.tried.map(t => `${t.what}: ${t.outcome}`).join('; ')}).`, 'started');
  if (saved.state === 'ready') return afterReady(saved, ctx, deps, now);
  const line = foundLine(saved, now);
  askAgain(ctx, saved.id, line, now);
  return line;
}

/** Does her errand question wait in this conversation (F4: the turn's reading decides whether this turn answers it)? */
export function followsErrand(ctx: TaiResponderContext, now = Date.now()): boolean { return waitsHere(asked, ctx, now); }

/** His answer to her question, read against the errand. Null: it is about something else (the turn goes on as before). */
export async function reviseErrand(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const q = asked;
  if (!q) return null;
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)();
  const e = (await (deps.list ?? errandsList)().catch(() => ({ errands: [] as Errand[] }))).errands.find(x => x.id === q.errandId);
  if (!e || e.state === 'closed') { asked = null; return null; }
  const facts = TRIP_FIELDS.map(k => `${k}: ${fieldSaid(e.fields[k], now) || 'unknown'}`).join('; ');
  const v = await decide(`The errand: ${e.goal} (${facts}).\n${TIA} asked: ${q.line}\n\nTy said: ${text}`, REVISE_INSTRUCTIONS, REVISE_SCHEMA, ctx.signal).catch(() => null);
  // G1: the plate she asked for (or one he gives with any answer) goes on the errand; a ready errand then goes on.
  const plate = plateOf(v?.plate);
  // Session 6: a site, a lot or a plate he gives with any answer goes on the errand's booking; a ready errand then goes on.
  if (v && v.about_errand === true && e.booking?.wanted && (plate || SITES.includes(v.site as BookingSite) || lotOf(v.lot))) {
    asked = null;
    const next = bookingOf(e.booking, { plate, v });
    const withIt = await store({ ...e, booking: next }, e.rev, deps, st => ({ ...st, booking: bookingOf(st.booking, { plate, v }) }));
    if (withIt.state === 'ready' && (v.answer === 'none' || v.answer === 'confirm')) return afterReady(withIt, ctx, deps, now);
    Object.assign(e, withIt);
  }
  // F4: the turn's reading said this answers her question, but its details could not be read: the errand keeps waiting.
  if (!v || v.about_errand !== true || v.answer === 'none' || !['confirm', 'change', 'cancel'].includes(String(v.answer))) return null;
  asked = null;
  if (v.answer === 'cancel') {
    const closed = (await (deps.close ?? errandClose)(e.id, 'cancelled', 'ty')).errand;
    routeOf(ctx, closed, 'Ty dropped the errand; it is closed.', 'answered');
    return `Okay, I've dropped ${e.goal}.`;
  }
  const changes: Partial<Record<ErrandField, { value: string; day?: string }>> = {}, unclear: ErrandField[] = [];
  const today = dayOf(new Date(now));
  for (const k of TRIP_FIELDS) {
    const said = String(v[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!said || v.answer !== 'change') continue;
    if (k === 'destination') { changes.destination = { value: said }; continue; }
    const day = resolveDay(said, { near: e.fields[k]?.day ?? null, today });
    if (day) changes[k] = { value: day, day }; else unclear.push(k);
  }
  if (v.answer === 'change' && !Object.keys(changes).length) {
    const line = `Which day is that? Say the date, like ${sayDay(e.fields.leaves?.day ?? today, now)}.`;
    askAgain(ctx, e.id, line, now);
    routeOf(ctx, e, 'Ty changed the errand, but the day he gave could not be read as a date; she asked again.', 'answered');
    return line;
  }
  const answer = v.answer === 'confirm' ? 'confirm' : 'change';
  let next = withAnswer(e, { answer, changes, now });
  // A return before the departure is not saved: she asks which day he meant (the model may have put it on the wrong field).
  const lv = next.fields.leaves?.day, rt = next.fields.returns?.day;
  if (lv && rt && rt < lv) {
    const line = `That would put coming back, ${sayDay(rt, now)}, before leaving, ${sayDay(lv, now)}. Which day did you mean, leaving or coming back?`;
    askAgain(ctx, e.id, line, now);
    routeOf(ctx, e, 'Ty changed a day of the errand, but it would put the return before the departure; nothing was changed and she asked.', 'answered');
    return line;
  }
  // A destination given after "Which trip?": the read plan runs for it now.
  const found = changes.destination && !next.fields.leaves && !next.fields.returns ? await findTrip(changes.destination.value, ctx, deps) : null;
  if (found) next = withFindings({ ...next, place: changes.destination!.value }, found);
  const apply = (st: Errand) => { const a = withAnswer(st, { answer, changes, now }); return found ? withFindings({ ...a, place: changes.destination!.value }, found) : a; };
  const saved = await store(next, e.rev, deps, apply);
  if (saved.state === 'ready' && !unclear.length) { routeOf(ctx, saved, `Ty ${answer === 'confirm' ? 'confirmed' : 'corrected'} the errand: it is ready to act.`, 'answered'); return afterReady(saved, ctx, deps, now); }
  const line = foundLine(saved, now);
  askAgain(ctx, saved.id, line, now);
  routeOf(ctx, saved, `Ty ${answer === 'confirm' ? 'confirmed' : 'corrected'} the errand; something is still missing.`, 'answered');
  return line;
}

/* ── v6.8.8.6 session 5B (G1, G2), session 6 (H1–H8): a ready errand that asked for a booking goes on to the site ── */
const bookingRoutes = (d: ErrandDeps) => d.booking ?? { start: bookingStart, yes: bookingYes, stop: bookingStop, get: bookingGet, provide: bookingProvide, goOn: bookingGoOn, paid: bookingPaid, onPhone: bookingOnPhone };
const SITE_SAID: Record<BookingSite, string> = { parkrdu: 'ParkRDU', practice: 'the practice site' };
/** Ready: the ready line, or (he asked for a booking) where to book, or the site's first stop read aloud. Values the site
 *  asks for later (the plate, times, his details) she asks for when a page needs them. */
export async function afterReady(e: Errand, ctx: TaiResponderContext, deps: ErrandDeps = {}, now = Date.now()): Promise<string> {
  if (!e.booking?.wanted) return readyLine(e, now);
  if (!e.booking.site) {
    const line = `Got it: ${termsLine(e, now)}. Where should I book it: ParkRDU, or the practice site on this Mac?`;
    askAgain(ctx, e.id, line, now);
    routeOf(ctx, e, 'The errand is ready and asks for a booking; she asked which site.');
    return line;
  }
  return goOn(e, ctx, deps, now);
}
/** The booking on its site, up to its first stop (nothing committed). Her line says what the stop is. */
export async function goOn(e: Errand, ctx: TaiResponderContext, deps: ErrandDeps = {}, now = Date.now()): Promise<string> {
  const leaves = e.fields.leaves?.day, returns = e.fields.returns?.day, k = e.booking;
  if (!leaves || !returns || !k?.site) return readyLine(e, now);
  let b: Booking, already = false;
  try { ({ booking: b, already = false } = await bookingRoutes(deps).start({ errandId: e.id, site: k.site, in: leaves, out: returns, goal: e.goal, ...(k.vehicle ? { plate: k.vehicle } : {}), ...(k.lot ? { lot: k.lot } : {}), ...(k.inTime ? { inTime: k.inTime } : {}), ...(k.outTime ? { outTime: k.outTime } : {}) })); }
  catch (err) { routeOf(ctx, e, `The booking could not start on ${SITE_SAID[k.site]} (${String((err as { code?: string })?.code ?? 'error')}).`); return `${readyLine(e, now)} I couldn't open ${SITE_SAID[k.site]}, so nothing was booked.`; }
  // E2: this site already holds a booking for the trip (reserved, or pressed and not yet known): she says so for that
  // booking and opens nothing for his next turn; nothing was pressed.
  if (already) { read = null; routeOf(ctx, e, `He asked again for a booking ${SITE_SAID[k.site]} already holds (${b.state}); nothing was pressed.`); return alreadyLine(b); }
  return bookingLine(b, ctx, `She went on to ${SITE_SAID[k.site]} with the errand: ${b.state}.`, e, now);
}
/** What his next turn answers: a step or the terms (yes presses that one step), values she asked for, his sign-in, his payment. */
type ReadKind = 'yes' | 'values' | 'signed-in' | 'paid';
const readKindOf = (b: Booking): ReadKind | null => (['asking', 'changed', 'step'].includes(b.state) ? 'yes' : b.state === 'needs' ? 'values' : b.state === 'sign-in' ? 'signed-in' : b.state === 'payment' ? 'paid' : null);
function bookingLine(b: Booking, ctx: TaiResponderContext, reason: string, e: Errand | null, now: number): string {
  const line = outcomeLine(b), kind = readKindOf(b);
  read = kind && ctx.currentTurnId ? { bookingId: b.id, digest: b.digest, turnId: ctx.currentTurnId, at: now, kind, needs: b.needs ?? [], line, sessionId: ctx.sessionId ?? null } : null;
  ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason, host: { kind: 'status', whole: true }, ...(e ? { errand: { id: e.id, state: e.state } } : {}), booking: { id: b.id, state: b.state } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
  return line;
}
/** Do the terms she read wait in this conversation (F4: the turn's reading decides whether this turn answers them)? */
export function followsBooking(ctx: TaiResponderContext, now = Date.now()): boolean { return waitsHere(read, ctx, now); }
/** His answer to the stop she read. A yes presses only the step with the digest she read; values are checked by kind;
 *  "go on" after his sign-in; "done" after his payment (she reads the confirmation); a no stops. Null: not about it. */
/** B2: this turn answered the booking's question (the terms she read, or the details she asked for). */
const answered = (ctx: TaiResponderContext) => ctx.onRoute?.({ errandTurn: 'answered' } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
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
  read = kind ? { ...read, digest: b.digest, kind, needs: b.needs ?? [], line: outcomeLine(b), at: Date.now() } : null;
}
export async function reviseBooking(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const r = read;
  if (!r) return null;
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)(), routes = bookingRoutes(deps);
  const stopped = async (why: string, line: string) => {
    const s2 = (await routes.stop(r.bookingId).catch(() => null))?.booking;
    ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: why, host: { kind: 'status', whole: true }, ...(s2 ? { booking: { id: s2.id, state: s2.state } } : {}) } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
    return line;
  };
  const failed = (err: unknown) => `I couldn't go on (${String((err as { code?: string })?.code ?? 'error')}). Nothing more was pressed.`;
  if (r.kind === 'values') {
    const needs = r.needs.length ? r.needs : [];
    const v = await decide(`${TIA} asked: ${QUESTION.values} (${needs.map(k => NEED_WORD[k] ?? k).join(', ')})\n\nTy said: ${text}`, BOOKING_VALUES_INSTRUCTIONS, bookingValuesSchema(needs), ctx.signal).catch(() => null);
    if (!v || v.about_booking !== true) return null;   // F4: details not read: the terms keep waiting
    read = null; answered(ctx);
    if (v.stop === true) return stopped('Ty asked her to stop the booking; nothing more was pressed.', 'Okay, I stopped there. Nothing more was pressed.');
    const values = Object.fromEntries(needs.map(k => [k, String(v[k] ?? '').trim()]).filter(([, x]) => x)) as Partial<Record<BookingNeed, string>>;
    if (!Object.keys(values).length) { read = r; return null; }
    try { const b = (await routes.provide!(r.bookingId, values)).booking; return bookingLine(b, ctx, `Ty gave ${Object.keys(values).join(', ')} for the booking: ${b.state}.`, null, now); }
    catch (err) { return failed(err); }
  }
  const v = await decide(`${TIA} asked: ${QUESTION[r.kind]}\n\nTy said: ${text}`, BOOKING_REPLY_INSTRUCTIONS, BOOKING_REPLY_SCHEMA, ctx.signal).catch(() => null);
  if (!v || v.about_booking !== true || !['yes', 'no', 'change'].includes(String(v.answer))) return null;
  const from = originOf(ctx);
  if (r.kind === 'yes' && v.answer === 'yes' && from.kind !== 'local') {   // A2: the step keeps waiting, on its card and for his yes at the Mac
    const up = from.kind === 'remote' && from.via === 'link' && routes.onPhone ? await routes.onPhone(r.bookingId, from.deviceId).catch(() => null) : null;
    if (up?.why === 'not-waiting' && up.booking && readKindOf(up.booking) !== 'yes') { answered(ctx); return bookingLine(up.booking, ctx, 'His yes from his iPhone was for a step that is over; she read how the booking stands. Nothing was pressed.', null, now); }
    if (up?.ok) read = { ...r, at: now };   // it waits there for ten minutes from now, and so does his next word about it
    ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `A yes to a booking step came from away from this Mac: nothing was pressed${up?.ok ? '; the exact step came up on his iPhone, for Face ID' : ', and the step waits for his yes at the Mac'}.`, host: { kind: 'status', whole: true } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
    return up?.ok ? PRESS_WITH_FACE_ID : NOT_UP[up?.why ?? ''] ?? PRESS_AT_THE_MAC;
  }
  read = null; answered(ctx);
  if (v.answer !== 'yes') return stopped(`Ty said ${v.answer} at the booking's stop; nothing more was pressed.`, v.answer === 'change' ? 'Okay, I stopped before pressing anything. Tell me what to change.' : 'Okay, I stopped there. Nothing more was pressed.');
  try {
    if (r.kind === 'signed-in') { const b = (await routes.goOn!(r.bookingId)).booking; return bookingLine(b, ctx, `Ty signed in himself; she went on: ${b.state}.`, null, now); }
    if (r.kind === 'paid') { const b = (await routes.paid!(r.bookingId)).booking; return bookingLine(b, ctx, `Ty paid himself; she read the page: ${b.state}.`, null, now); }
    const b = (await routes.yes(r.bookingId, r.digest)).booking;
    return bookingLine(b, ctx, `Ty said yes to the step she read (digest ${r.digest.slice(0, 8)}): ${b.state}.`, null, now);
  } catch (err) {
    // The step on the card is not the one she read (the page or the card moved on): she reads what is there now.
    const now2 = (await routes.get(r.bookingId).catch(() => null))?.booking;
    if (now2 && readKindOf(now2)) return bookingLine(now2, ctx, 'His answer was for a stop that is no longer the one shown; she read the current one.', null, now);
    return failed(err);
  }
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
  /** v6.8.8.7 s5 (F4): the question an errand waits on in this conversation (null: none). */ question?: (ctx: TaiResponderContext) => string | null }
export const errandHooks: ErrandHooks = {
  follows: ctx => followsBooking(ctx) || followsErrand(ctx),
  question: ctx => errandQuestion(ctx),
  revise: async (t, c) => (followsBooking(c) ? reviseBooking(t, c) : reviseErrand(t, c)),
  start: (t, c) => startErrand(t, c),
};

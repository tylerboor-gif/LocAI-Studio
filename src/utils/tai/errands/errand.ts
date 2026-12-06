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
import type { MailList } from '../senses/readers';
import type { SpotlightResult } from '../senses/spotlight';
import { shelfStatus, searchShelfDetailed, verifyPassages } from '../../knowing/shelf';
import { errandsList, errandSave, errandClose, type Errand, type ErrandEvidence, type ErrandTried, type ErrandFieldValue, type ErrandField } from '../standing/client';
import type { TaiResponderContext } from '../responder';
import { PERSONA_RECORD } from '../personaRecord';
import { dayOf, sayDay, resolveDay } from './days';
import { newTripErrand, withFindings, withAnswer, termsLine, fieldSaid, missingOf, FIELD_WORD, TRIP_FIELDS } from './record';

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
]) });
export const REVISE_INSTRUCTIONS = `${TIA} asked Ty about an errand she is doing for him. Read his reply and fill in each field from his words only. Do not answer him.`;
export const REVISE_SCHEMA = Object.freeze({ name: 'TaiErrandReply', fields: Object.freeze([
  { name: 'about_errand', kind: 'boolean', description: 'True if his reply answers her question about the errand or changes it; false if he talks about something else.' },
  { name: 'answer', kind: 'enum', choices: ['confirm', 'change', 'cancel', 'none'], description: 'confirm: he says the details are right. change: he gives a different value for one or more details. cancel: he asks her to drop the errand. none: anything else.' },
  { name: 'destination', kind: 'string', description: 'A place he now gives for the trip, in his words; empty if he gives none.' },
  { name: 'leaves', kind: 'string', description: 'A day he now gives for leaving, in his words; empty if he gives none.' },
  { name: 'returns', kind: 'string', description: 'A day he now gives for coming back, in his words; empty if he gives none.' },
]) });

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
  const src = await d.sources().catch((): ApprovedSources => ({ calendar: false, mail: false, spotlight: false, shelf: [] }));
  const evidence: ErrandEvidence[] = [], tried: ErrandTried[] = [];
  const failed = (e: unknown) => ((e as { status?: string })?.status === 'refused' ? 'not-approved' : 'failed') as ErrandTried['outcome'];
  const out: Findings = { evidence, tried };
  const reads: Array<Promise<void>> = [];
  // Calendar: the next 90 days (from yesterday, so a trip under way still counts).
  if (!src.calendar) tried.push({ at, what: 'Calendar', source: 'calendar', outcome: 'not-approved', detail: 'Reading the calendar is off.' });
  else reads.push(d.calendar(new Date(now - 86_400_000), new Date(now + TRIP_AHEAD_DAYS * 86_400_000), ctx).then(events => {
    const hits = events.filter(e => namesPlace(`${e.title} ${e.location ?? ''}`, place)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    for (const e of hits.slice(0, 5)) { const days = eventDays(e); evidence.push({ id: `calendar:${e.eventId ?? e.start}`, source: 'calendar', title: e.title, when: days ? `${sayDay(days.leaves)} to ${sayDay(days.returns)}` : '', detail: e.location ?? '', at }); }
    const first = hits[0], days = first ? eventDays(first) : null;
    if (first && days) {
      const ref = `calendar:${first.eventId ?? first.start}`;
      out.leaves = { value: days.leaves, day: days.leaves, from: 'calendar', evidenceId: ref, confirmed: false, at };
      out.returns = { value: days.returns, day: days.returns, from: 'calendar', evidenceId: ref, confirmed: false, at };
    }
    tried.push({ at, what: 'Calendar, next 90 days', source: 'calendar', outcome: hits.length ? 'found' : 'nothing', detail: `${hits.length} event${hits.length === 1 ? '' : 's'} naming ${place}` });
  }, e => { tried.push({ at, what: 'Calendar', source: 'calendar', outcome: failed(e), detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  // Mail: subjects naming the place, the last 120 days (sender, subject and date only).
  if (!src.mail) tried.push({ at, what: 'Mail', source: 'mail', outcome: 'not-approved', detail: 'Reading Mail is off.' });
  else reads.push(d.mail(place, new Date(now - TRIP_BACK_DAYS * 86_400_000), ctx).then(msgs => {
    for (const m of msgs.slice(0, 5)) evidence.push({ id: `mail:${m.ref}`, source: 'mail', title: m.subject, when: m.date ? sayDay(dayOf(new Date(m.date))) : '', detail: m.from ? `from ${m.from}` : '', at });
    tried.push({ at, what: 'Mail subjects, last 120 days', source: 'mail', outcome: msgs.length ? 'found' : 'nothing', detail: `${msgs.length} message${msgs.length === 1 ? '' : 's'}` });
  }, e => { tried.push({ at, what: 'Mail', source: 'mail', outcome: failed(e), detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  // The Shelf: its own search over the folders Ty put on it (no word "shelf" needed), checked against the files.
  if (!src.shelf.length) tried.push({ at, what: 'Shelf', source: 'shelf', outcome: 'not-approved', detail: 'No folders are on the Shelf.' });
  else reads.push(d.shelf(`${place} trip`, src.shelf, ctx.signal).then(found => {
    const hits = found.filter(p => namesPlace(`${p.rel} ${p.text}`, place));
    for (const p of hits.slice(0, 3)) evidence.push({ id: `shelf:${p.id}`, source: 'shelf', title: p.rel, when: p.lines, detail: p.text.replace(/\s+/g, ' ').slice(0, 200), at });
    tried.push({ at, what: 'Shelf', source: 'shelf', outcome: hits.length ? 'found' : 'nothing', detail: `${hits.length} passage${hits.length === 1 ? '' : 's'}` });
  }, e => { tried.push({ at, what: 'Shelf', source: 'shelf', outcome: 'failed', detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  // Spotlight: file names with the place, changed in the last 120 days, in the folders Ty chose.
  if (!src.spotlight) tried.push({ at, what: 'Files', source: 'spotlight', outcome: 'not-approved', detail: 'Finding files is off.' });
  else reads.push(d.spotlight(place, new Date(now - TRIP_BACK_DAYS * 86_400_000), ctx).then(files => {
    for (const f of files.slice(0, 3)) evidence.push({ id: `spotlight:${f.path}`, source: 'spotlight', title: f.name, when: f.modified ? sayDay(dayOf(new Date(f.modified))) : '', detail: f.path, at });
    tried.push({ at, what: 'Files, last 120 days', source: 'spotlight', outcome: files.length ? 'found' : 'nothing', detail: `${files.length} file${files.length === 1 ? '' : 's'}` });
  }, e => { tried.push({ at, what: 'Files', source: 'spotlight', outcome: failed(e), detail: String((e as Error)?.message ?? e).slice(0, 160) }); }));
  await Promise.all(reads);
  return out;
}

const SOURCE_WORD: Record<string, string> = { calendar: 'your calendar', mail: 'Mail', shelf: 'the Shelf', spotlight: 'your files' };
/** Her line after a read: what she found, each with its source, then the question. Host-written from the record. Pure. */
export function foundLine(e: Errand): string {
  const where = e.fields.destination?.value || e.place;
  if (!where) return 'Which trip do you mean? Tell me where you are going.';
  const seen = e.evidence.slice(0, 2).map(x => `${x.source === 'calendar' ? 'In your calendar' : x.source === 'mail' ? 'In Mail' : x.source === 'shelf' ? 'On the Shelf' : 'In your files'}: “${x.title}”${x.when ? `, ${x.when}` : ''}.`);
  const off = e.tried.filter(t => t.outcome === 'not-approved').map(t => SOURCE_WORD[t.source ?? ''] ?? t.what);
  const offLine = off.length ? ` I didn't look in ${off.join(' or ')}, because ${off.length === 1 ? 'that is' : 'those are'} off.` : '';
  const missing = missingOf(e);
  if (!seen.length) return `I didn't find your ${where} trip.${offLine} ${missing.length ? `Tell me ${missing.map(k => FIELD_WORD[k]).join(' and ')}.` : ''}`.replace(/\s+/g, ' ').trim();
  const ask = missing.length ? `Tell me ${missing.map(k => FIELD_WORD[k]).join(' and ')}.` : `Leaving ${fieldSaid(e.fields.leaves)} and back ${fieldSaid(e.fields.returns)}: is that right?`;
  return `I found your ${where} trip. ${seen.join(' ')}${offLine} ${ask}`.replace(/\s+/g, ' ').trim();
}
export function readyLine(e: Errand): string { return `Got it: ${termsLine(e)}. That's ready to act and it's on Today. I won't book or press anything.`; }

/* ── the conversation's side ── */
export interface ErrandDeps extends ReadDeps { decide?: Decide; list?: typeof errandsList; save?: typeof errandSave; close?: typeof errandClose }
/** The question she last asked about an errand, open for his very next turn. In this page only. */
let asked: { errandId: string; turnId: string; at: number; line: string } | null = null;
export function resetErrandsForTests(): void { asked = null; }

const routeOf = (ctx: TaiResponderContext, e: Errand, reason: string) =>
  ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', reason, host: { kind: 'status', whole: true }, errand: { id: e.id, state: e.state } });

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

/** Ty asked her to act for him (the turn facts' act_for_me). Returns her line, or null when this is not an errand she can
 *  carry yet (it does not need a trip), so the turn is answered as before. */
export async function startErrand(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)();
  const v = await decide(text, ERRAND_INSTRUCTIONS, ERRAND_SCHEMA, ctx.signal).catch(() => null);
  if (!v || v.needs_trip !== true) return null;
  const place = String(v.place ?? '').replace(/\s+/g, ' ').trim().slice(0, 80), goal = String(v.goal ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  // An open trip errand for the same place is this one again (never a second errand).
  const open = (await (deps.list ?? errandsList)().catch(() => ({ errands: [] as Errand[] }))).errands
    .find(e => e.state !== 'closed' && e.kind === 'trip' && (place ? e.place.toLowerCase() === place.toLowerCase() : true));
  const base = open ?? newTripErrand({ goal: goal || `${place} trip`, place, now, sessionId: ctx.sessionId });
  if (!place && !open) {
    const saved = await store({ ...base, state: 'asking', missing: missingOf(base) }, undefined, deps, s => s);
    const line = foundLine(saved);
    asked = ctx.currentTurnId ? { errandId: saved.id, turnId: ctx.currentTurnId, at: now, line } : null;
    routeOf(ctx, saved, 'Ty asked her to do an errand; she asked where the trip is to.');
    return line;
  }
  const found = await findTrip(base.place, ctx, deps);
  const saved = await store(withFindings(base, found), open?.rev, deps, s => withFindings(s, found));
  const line = saved.state === 'ready' ? readyLine(saved) : foundLine(saved);
  asked = saved.state !== 'ready' && ctx.currentTurnId ? { errandId: saved.id, turnId: ctx.currentTurnId, at: now, line } : null;
  routeOf(ctx, saved, `Ty asked her to do an errand: she read the sources he approved (${found.tried.map(t => `${t.what}: ${t.outcome}`).join('; ')}).`);
  return line;
}

/** Is this turn his answer to her errand question (his turn just before it is the one she asked on, and it is recent)? */
export function followsErrand(ctx: TaiResponderContext, now = Date.now()): boolean {
  if (!asked || now - asked.at > ERRAND_FOLLOW_MS) return false;
  const before = [...(ctx.history ?? [])].reverse().find(t => t.role === 'user' && t.id !== ctx.currentTurnId);
  return before?.id === asked.turnId;
}

/** His answer to her question, read against the errand. Null: it is about something else (the turn goes on as before). */
export async function reviseErrand(text: string, ctx: TaiResponderContext, deps: ErrandDeps = {}): Promise<string | null> {
  const q = asked;
  if (!q) return null;
  const decide = deps.decide ?? appleDecide, now = (deps.now ?? Date.now)();
  const e = (await (deps.list ?? errandsList)().catch(() => ({ errands: [] as Errand[] }))).errands.find(x => x.id === q.errandId);
  if (!e || e.state === 'closed') { asked = null; return null; }
  const facts = TRIP_FIELDS.map(k => `${k}: ${fieldSaid(e.fields[k]) || 'unknown'}`).join('; ');
  const v = await decide(`The errand: ${e.goal} (${facts}).\n${TIA} asked: ${q.line}\n\nTy said: ${text}`, REVISE_INSTRUCTIONS, REVISE_SCHEMA, ctx.signal).catch(() => null);
  if (!v || v.about_errand !== true || v.answer === 'none' || !['confirm', 'change', 'cancel'].includes(String(v.answer))) { asked = null; return null; }
  asked = null;
  if (v.answer === 'cancel') {
    const closed = (await (deps.close ?? errandClose)(e.id, 'cancelled', 'ty')).errand;
    routeOf(ctx, closed, 'Ty dropped the errand; it is closed.');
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
    const line = `Which day is that? Say the date, like ${sayDay(e.fields.leaves?.day ?? today)}.`;
    asked = ctx.currentTurnId ? { errandId: e.id, turnId: ctx.currentTurnId, at: now, line } : null;
    routeOf(ctx, e, 'Ty changed the errand, but the day he gave could not be read as a date; she asked again.');
    return line;
  }
  const answer = v.answer === 'confirm' ? 'confirm' : 'change';
  let next = withAnswer(e, { answer, changes, now });
  // A return before the departure is not saved: she asks which day he meant (the model may have put it on the wrong field).
  const lv = next.fields.leaves?.day, rt = next.fields.returns?.day;
  if (lv && rt && rt < lv) {
    const line = `That would put coming back, ${sayDay(rt)}, before leaving, ${sayDay(lv)}. Which day did you mean, leaving or coming back?`;
    asked = ctx.currentTurnId ? { errandId: e.id, turnId: ctx.currentTurnId, at: now, line } : null;
    routeOf(ctx, e, 'Ty changed a day of the errand, but it would put the return before the departure; nothing was changed and she asked.');
    return line;
  }
  // A destination given after "Which trip?": the read plan runs for it now.
  const found = changes.destination && !next.fields.leaves && !next.fields.returns ? await findTrip(changes.destination.value, ctx, deps) : null;
  if (found) next = withFindings({ ...next, place: changes.destination!.value }, found);
  const apply = (st: Errand) => { const a = withAnswer(st, { answer, changes, now }); return found ? withFindings({ ...a, place: changes.destination!.value }, found) : a; };
  const saved = await store(next, e.rev, deps, apply);
  if (saved.state === 'ready' && !unclear.length) { routeOf(ctx, saved, `Ty ${answer === 'confirm' ? 'confirmed' : 'corrected'} the errand: it is ready to act.`); return readyLine(saved); }
  const line = foundLine(saved);
  asked = ctx.currentTurnId ? { errandId: saved.id, turnId: ctx.currentTurnId, at: now, line } : null;
  routeOf(ctx, saved, `Ty ${answer === 'confirm' ? 'confirmed' : 'corrected'} the errand; something is still missing.`);
  return line;
}

/** The hybrid brain's hooks (brains/hybridBrain.ts `errand`). */
export interface ErrandHooks { follows: (ctx: TaiResponderContext) => boolean; revise: (text: string, ctx: TaiResponderContext) => Promise<string | null>; start: (text: string, ctx: TaiResponderContext) => Promise<string | null> }
export const errandHooks: ErrandHooks = { follows: ctx => followsErrand(ctx), revise: (t, c) => reviseErrand(t, c), start: (t, c) => startErrand(t, c) };

// ── errands/record.ts (v6.8.8.6 session 5A, Gate F) — an errand's own rules, pure ──
// What an errand needs before it is ready to act, the steps Today shows for it, the terms line, and how a correction
// revises it (the same record, with the change kept as a revision). Session 5A's only errand with a read plan is one that
// needs a trip's dates; it ends at "ready to act" (the terms she gathered). Nothing here reads a source or acts.
import type { Errand, ErrandField, ErrandFieldValue, ErrandEvidence, ErrandTried } from '../standing/client';
import { sayDay } from './days';

/** The fields a trip errand needs, in the order she asks for them. */
export const TRIP_FIELDS: readonly ErrandField[] = Object.freeze(['destination', 'leaves', 'returns']);
export const FIELD_WORD: Record<ErrandField, string> = { destination: 'where to', leaves: 'the day you leave', returns: 'the day you come back' };

export function newErrandId(now = Date.now(), rnd = Math.random): string {
  return `errand-${now.toString(36)}${Math.floor(rnd() * 36 ** 4).toString(36).padStart(4, '0')}`;
}
/** A field's value as she says it: a day with its year, else the words. */
export const fieldSaid = (f: ErrandFieldValue | undefined, now?: number): string => (f ? (f.day ? sayDay(f.day, now) : f.value) : '');
/** v6.9 session 6 (A2): what this errand needs. A booking whose two days he gave himself needs no trip to find them by, so where he is going is not asked.
 *  Cause: a place was needed for everything, so "Book parking … January 12th to January 14th" was answered with "Which trip do you mean?". */
export const neededOf = (e: Pick<Errand, 'fields'> & Partial<Pick<Errand, 'booking'>>): readonly ErrandField[] => (e.booking?.wanted && !e.fields.destination?.value && gaveDays(e) ? DAY_FIELDS : TRIP_FIELDS);
const DAY_FIELDS: readonly ErrandField[] = Object.freeze(['leaves', 'returns']);
/** Did he give both days himself? */
export const gaveDays = (e: Pick<Errand, 'fields'>): boolean => DAY_FIELDS.every(k => !!e.fields[k]?.day && e.fields[k]!.from === 'ty');
/** The fields still without a value. */
export function missingOf(e: Pick<Errand, 'fields'> & Partial<Pick<Errand, 'booking'>>): ErrandField[] { return neededOf(e).filter(k => !e.fields[k]?.value); }
/** Every field has a value and Ty confirmed it (or said it himself). */
export function readyOf(e: Pick<Errand, 'fields'> & Partial<Pick<Errand, 'booking'>>): boolean { return neededOf(e).every(k => !!e.fields[k]?.value && e.fields[k]!.confirmed); }
/** The state a record is in from its fields (a closed one stays closed). */
export function stateOf(e: Errand): Errand['state'] { return e.state === 'closed' ? 'closed' : readyOf(e) ? 'ready' : 'asking'; }

/** "Chicago · Saturday, December 12 to Monday, December 14": the terms she gathered, for Today and her lines. */
export function termsLine(e: Pick<Errand, 'fields' | 'place'>, now?: number): string {
  const where = e.fields.destination?.value || e.place;
  const leaves = fieldSaid(e.fields.leaves, now), back = fieldSaid(e.fields.returns, now);
  const days = leaves && back ? `${leaves} to ${back}` : leaves ? `leaving ${leaves}` : back ? `back ${back}` : '';
  return [where, days].filter(Boolean).join(' · ');
}

export interface ErrandStep { label: string; state: 'done' | 'now' | 'ahead' }
/** Today's steps for an errand (WorkSteps): find the trip, confirm the details, ready to act. */
export function errandSteps(e: Errand): ErrandStep[] {
  const found = TRIP_FIELDS.some(k => k !== 'destination' && e.fields[k]?.from && e.fields[k]!.from !== 'ty') || e.evidence.length > 0;
  const haveAll = missingOf(e).length === 0, ready = readyOf(e);
  return [
    { label: gaveDays(e) ? 'You gave the dates' : found ? 'Found the trip' : e.state === 'finding' ? 'Finding the trip' : 'Trip not found', state: e.state === 'finding' ? 'now' : 'done' },
    { label: haveAll ? 'Confirm the dates' : 'Needs the dates', state: ready ? 'done' : e.state === 'finding' ? 'ahead' : 'now' },
    { label: 'Ready to act', state: ready ? 'done' : 'ahead' },
  ];
}
/** The word on Today's status pill. */
export function errandStatus(e: Errand): { word: string; tone: 'neutral' | 'warn' | 'good' } {
  return e.state === 'finding' ? { word: 'Running', tone: 'neutral' } : e.state === 'ready' ? { word: 'Ready to act', tone: 'good' } : e.state === 'closed' ? { word: 'Closed', tone: 'neutral' } : { word: 'Waiting on you', tone: 'warn' };
}

/** A new trip errand, before any read. */
export function newTripErrand(o: { goal: string; place: string; now: number; sessionId?: string; id?: string }): Errand {
  const fields: Errand['fields'] = o.place ? { destination: { value: o.place, from: 'ty', confirmed: true, at: o.now } } : {};
  return { id: o.id ?? newErrandId(o.now), goal: o.goal.slice(0, 120) || `${o.place} trip`.trim(), kind: 'trip', place: o.place, state: 'finding', fields, missing: [], evidence: [], tried: [], revisions: [],
    createdAt: o.now, updatedAt: o.now, rev: 0, sessionId: o.sessionId ?? '' };
}

/** What a read plan found, merged into the record. Fields Ty said or confirmed are kept; found ones fill the rest. */
export function withFindings(e: Errand, f: { evidence: ErrandEvidence[]; tried: ErrandTried[]; leaves?: ErrandFieldValue; returns?: ErrandFieldValue }): Errand {
  const fields = { ...e.fields };
  for (const k of ['leaves', 'returns'] as const) { const found = f[k]; if (found && !(fields[k]?.confirmed)) fields[k] = found; }
  // v6.9 s6: a found day that would turn the trip round against the day he gave is of another trip.
  if (fields.leaves?.day && fields.returns?.day && fields.returns.day < fields.leaves.day) { if (!fields.returns.confirmed) delete fields.returns; else if (!fields.leaves.confirmed) delete fields.leaves; }
  const ids = new Set(f.evidence.map(x => x.id));
  const next: Errand = { ...e, fields, evidence: [...e.evidence.filter(x => !ids.has(x.id)), ...f.evidence].slice(-20), tried: [...e.tried, ...f.tried].slice(-30) };
  return { ...next, missing: missingOf(next), state: stateOf(next) };
}

/** v6.9 session 6 (A2): days he gave, put on the errand as his own; `sure` false: days taken from another's words for what he asked, which he is then asked
 *  about. What else she had found stays as it was, confirmed or not. Pure. */
export function withDays(e: Errand, days: { leaves?: string; returns?: string }, now: number, sure = true): Errand {
  const fields = { ...e.fields }, revisions = [...e.revisions];
  for (const k of ['leaves', 'returns'] as const) {
    const day = days[k], before = fields[k];
    if (!day || (before?.day === day && before.confirmed)) continue;
    fields[k] = { value: day, day, from: 'ty', confirmed: sure, at: now };
    if (before) revisions.push({ at: now, field: k, from: fieldSaid(before, now), to: sayDay(day, now) });
  }
  const next: Errand = { ...e, fields, revisions: revisions.slice(-30) };
  return { ...next, missing: missingOf(next), state: stateOf(next) };
}

/** His answer to her question, applied: `confirm` confirms every field she showed; `change` sets the fields he named (as
 *  his own words, confirmed) and confirms the others she showed (he corrected one thing and let the rest stand); each
 *  change is kept as a revision. The same record; never a second errand. */
export function withAnswer(e: Errand, a: { answer: 'confirm' | 'change'; changes: Partial<Record<ErrandField, { value: string; day?: string }>>; now: number }): Errand {
  const fields = { ...e.fields }, revisions = [...e.revisions];
  for (const k of TRIP_FIELDS) {
    const c = a.changes[k];
    if (c && c.value) {
      const before = fields[k];
      fields[k] = { value: c.value, ...(c.day ? { day: c.day } : {}), from: 'ty', confirmed: true, at: a.now };
      revisions.push({ at: a.now, field: k, from: fieldSaid(before, a.now), to: c.day ? sayDay(c.day, a.now) : c.value });
    } else if (fields[k]?.value) fields[k] = { ...fields[k]!, confirmed: true };
  }
  const next: Errand = { ...e, fields, revisions: revisions.slice(-30) };
  return { ...next, missing: missingOf(next), state: stateOf(next) };
}

// v6.8.8.6 session 5A, Gate F (errands), the parts that run in this process.
// F2 days: errands/days.ts resolveDay, dayOf, dayDate, sayDay (every date passed in, nothing reads today).
// F2 record: errands/record.ts (missing, ready, state, terms line, steps, status, new trip, findings, answers).
// F2 errand: errands/errand.ts on stubbed sources and a stubbed Apple decision, over the REAL launcher store
//   (scripts/tai-standing/errands.mjs on a temp dir) so a "restart" is a new store on the same dir. The read plan, a missing
//   field asked and never guessed, a correction revising the same errand, 409 retry, return before departure, cancel.
// F4: router/intents.ts act for me (5B R5: arrangements, actForMeOf) and router.ts (actForMe from the request-choice arrangement, in the decision
//   record's `typed`); hybridBrain.ts hooks (revise before routing, start after the decision) with stubbed errand hooks.
// Made-up data only; no test reads today's date (every `now` and `today` is passed in). $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveDay, dayOf, dayDate, sayDay, sayDays } from '../../src/utils/tai/errands/days';
import { TRIP_FIELDS, missingOf, readyOf, stateOf, termsLine, errandSteps, errandStatus, newTripErrand, newErrandId, withFindings, withAnswer, fieldSaid } from '../../src/utils/tai/errands/record';
import { findTrip, startErrand, followsErrand, errandQuestion, clearErrandQuestions, reviseErrand, namesPlace, eventDays, foundLine, readyLine, resetErrandsForTests, errandHooks, ERRAND_SCHEMA, REVISE_SCHEMA, ERRAND_FOLLOW_MS, type ErrandDeps, type ApprovedSources } from '../../src/utils/tai/errands/errand';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import '../../src/utils/tai/senses/calendar';
import type { Errand } from '../../src/utils/tai/standing/client';
import { ACT_ARRANGEMENTS, ACT_FIELD_AS_MEASURED, ACT_FIELD_NAME, ACT_REQUEST_CHOICE, LIVE_ACT_ARRANGEMENT, actForMeOf, turnFactsSchema } from '../../src/utils/tai/router/intents';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
// A fixed "now" (local noon on Sunday 2026-12-06) and the days around it, built from local parts so no time zone moves a day.
const NOW = new Date(2026, 11, 6, 12).getTime(), TODAY = '2026-12-06';
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).toISOString();

/* ── days.ts ── */
proves({ ...C, id: 'v6886.s5a.f2_resolveDay_reads_days_the_way_he_says_them', sourceRef: 'errands/days.ts resolveDay' }, () => {
  const r = (said: string, near: string | null = null, today = TODAY) => resolveDay(said, { near, today });
  assert.equal(r('2026-12-12'), '2026-12-12', 'an ISO day');
  assert.equal(r('Dec 12'), '2026-12-12', 'month then day'); assert.equal(r('12 December'), '2026-12-12', 'day then month'); assert.equal(r('december 12th'), '2026-12-12', 'an ordinal');
  assert.equal(r('jan 3', null, '2026-12-20'), '2027-01-03', 'a month already past this year is next year');
  // v6.9 s6 (A2): the nearest such day still to come from today (12-06-2026), so a correction across the new year is this December.
  assert.equal(r('Dec 12', '2027-01-04'), '2026-12-12', 'near a day in January, the December that is nearest it');
  assert.equal(r('feb 30'), null, 'a day the month does not have is no day');
  assert.equal(r('today'), TODAY); assert.equal(r('tomorrow'), '2026-12-07'); assert.equal(r('tomorrow', null, '2026-12-31'), '2027-01-01', 'tomorrow rolls the year');
  // a weekday is the one nearest the day it corrects (±3), else the next from today. 2026-12-11 is a Friday.
  assert.equal(dayDate('2026-12-11')!.getDay(), 5, 'the premise: Dec 11 2026 is a Friday');
  assert.equal(r('actually Saturday', '2026-12-11'), '2026-12-12', '"actually Saturday" after Friday is the next day, Dec 12');
  assert.equal(r('Sunday', '2026-12-11'), '2026-12-13'); assert.equal(r('Monday', '2026-12-11'), '2026-12-14', 'three days on');
  assert.equal(r('Thursday', '2026-12-11'), '2026-12-10', 'the nearer one is the day before, not the next week');
  assert.equal(r('Friday', '2026-12-11'), '2026-12-11', 'the same day is nearest');
  assert.equal(r('Wednesday'), '2026-12-09', 'with nothing to correct: the next Wednesday from today (Sunday Dec 6)'); assert.equal(r('Sunday'), TODAY, 'today itself counts');
  assert.equal(r('sat', '2026-12-11'), '2026-12-12', 'a short form in a short answer'); assert.equal(r('thurs'), '2026-12-10');
  assert.equal(r('I sat on the old sofa for a while'), null, '"sat" in a sentence is not a day'); assert.equal(r('the sun was out all weekend'), null, '"sun" in a sentence is not a day');
  assert.equal(r('saturdays'), '2026-12-12', 'a plural is the weekday');
  assert.equal(r('the 12th', '2026-12-11'), '2026-12-12', 'the 12th of the month of the day it corrects'); assert.equal(r('the 12th'), '2026-12-12', 'else this month');
  assert.equal(r('the 3rd'), '2027-01-03', 'a day already past this month is next month');
  for (const said of ['', '   ', 'whenever works', 'later', '??']) assert.equal(r(said), null, `"${said}" is no day`);
  assert.equal(resolveDay('tomorrow', { today: 'not-a-day' }), null, 'a bad today answers nothing');
});
proves({ ...C, id: 'v6886.s5a.f2_day_helpers_round_trip_and_say_the_year', sourceRef: 'errands/days.ts dayDate, dayOf, sayDay' }, () => {
  assert.equal(dayOf(dayDate('2026-12-12')!), '2026-12-12'); assert.equal(dayDate('2026-02-30'), null, 'no such day'); assert.equal(dayDate('12/12/2026'), null);
  assert.equal(dayOf(new Date(2026, 11, 31, 23, 59)), '2026-12-31', 'the local day, not UTC');
  // v6.8.8.8 s7 Gate S (rule 19): the one way she says a date (dateWords.ts): full names, the year only when it is not this year.
  assert.equal(sayDay('2026-12-12', NOW), 'Saturday, December 12', 'this year: no year'); assert.equal(sayDay('2026-12-12', new Date(2027, 0, 4).getTime()), 'Saturday, December 12, 2026', 'another year: its year'); assert.equal(sayDay('junk'), 'junk');
  assert.equal(sayDays('2026-12-11', '2026-12-13', NOW), 'Friday, December 11 to Sunday, December 13'); assert.equal(sayDays('2026-12-11', '2026-12-11', NOW), 'Friday, December 11', 'one day is said once');
});

/* ── record.ts ── */
const field = (value: string, from: 'ty' | 'calendar' | 'mail' = 'ty', confirmed = true, day?: string) => ({ value, ...(day ? { day } : {}), from, confirmed, at: NOW });
proves({ ...C, id: 'v6886.s5a.f2_a_new_trip_errand_missing_ready_state_terms', sourceRef: 'errands/record.ts newTripErrand, missingOf, readyOf, stateOf, termsLine, fieldSaid' }, () => {
  assert.deepEqual([...TRIP_FIELDS], ['destination', 'leaves', 'returns']);
  const e = newTripErrand({ goal: 'Find my Chicago trip', place: 'Chicago', now: NOW, sessionId: 's1', id: 'errand-test0001' });
  assert.equal(e.state, 'finding'); assert.equal(e.rev, 0); assert.equal(e.kind, 'trip'); assert.equal(e.fields.destination?.confirmed, true, 'the place is his own word');
  assert.deepEqual(missingOf(e), ['leaves', 'returns'], 'both days are missing until found');
  assert.equal(readyOf(e), false);
  assert.match(newErrandId(NOW, () => 0.5), /^errand-[a-z0-9]{6,32}$/, 'an id the launcher keeps');
  assert.notEqual(newErrandId(NOW, () => 0.1), newErrandId(NOW, () => 0.2));
  assert.equal(newTripErrand({ goal: '', place: 'Oslo', now: NOW }).goal, 'Oslo trip', 'a goal falls back to the place');
  assert.deepEqual(missingOf(newTripErrand({ goal: 'x', place: '', now: NOW })), ['destination', 'leaves', 'returns'], 'no place: the place is missing too');
  const full: Errand = { ...e, fields: { destination: field('Chicago'), leaves: field('2026-12-11', 'calendar', false, '2026-12-11'), returns: field('2026-12-13', 'calendar', false, '2026-12-13') } };
  assert.equal(readyOf(full), false, 'found days Ty has not confirmed are not ready'); assert.equal(stateOf(full), 'asking');
  const ok = { ...full, fields: { ...full.fields, leaves: { ...full.fields.leaves!, confirmed: true }, returns: { ...full.fields.returns!, confirmed: true } } };
  assert.equal(readyOf(ok), true); assert.equal(stateOf(ok), 'ready'); assert.equal(stateOf({ ...ok, state: 'closed' }), 'closed', 'a closed one stays closed');
  assert.equal(termsLine(ok, NOW), 'Chicago · Friday, December 11 to Sunday, December 13'); assert.equal(termsLine({ place: 'Oslo', fields: {} }), 'Oslo');   // v6.8.8.8 s7 Gate S (rule 19)
  assert.equal(termsLine({ place: 'Oslo', fields: { leaves: field('2026-12-11', 'ty', true, '2026-12-11') } }, NOW), 'Oslo · leaving Friday, December 11');
  assert.equal(fieldSaid(undefined), ''); assert.equal(fieldSaid(field('Oslo')), 'Oslo');
});
proves({ ...C, id: 'v6886.s5a.f2_steps_and_status_words_for_today', sourceRef: 'errands/record.ts errandSteps, errandStatus' }, () => {
  const base = newTripErrand({ goal: 'Find my Chicago trip', place: 'Chicago', now: NOW, id: 'errand-test0002' });
  assert.deepEqual(errandSteps(base).map(s => [s.label, s.state]), [['Finding the trip', 'now'], ['Needs the dates', 'ahead'], ['Ready to act', 'ahead']]);
  assert.deepEqual(errandStatus(base), { word: 'Running', tone: 'neutral' });
  const asking: Errand = { ...base, state: 'asking', evidence: [{ id: 'calendar:1', source: 'calendar', title: 't', when: '', detail: '', at: NOW }], fields: { ...base.fields, leaves: field('2026-12-11', 'calendar', false, '2026-12-11'), returns: field('2026-12-13', 'calendar', false, '2026-12-13') } };
  assert.deepEqual(errandSteps(asking).map(s => [s.label, s.state]), [['Found the trip', 'done'], ['Confirm the dates', 'now'], ['Ready to act', 'ahead']]);
  assert.deepEqual(errandStatus(asking), { word: 'Waiting on you', tone: 'warn' });
  const nothing: Errand = { ...base, state: 'asking' };
  assert.deepEqual(errandSteps(nothing).map(s => s.label), ['Trip not found', 'Needs the dates', 'Ready to act'], 'nothing found reads as not found, not as found');
  const ready: Errand = { ...asking, state: 'ready', fields: { ...asking.fields, leaves: { ...asking.fields.leaves!, confirmed: true }, returns: { ...asking.fields.returns!, confirmed: true } } };
  assert.deepEqual(errandSteps(ready).map(s => s.state), ['done', 'done', 'done']); assert.deepEqual(errandStatus(ready), { word: 'Ready to act', tone: 'good' });
  assert.equal(errandStatus({ ...ready, state: 'closed' }).word, 'Closed');
});
proves({ ...C, id: 'v6886.s5a.f2_findings_never_overwrite_what_ty_said_and_a_missing_field_stays_missing', sourceRef: 'errands/record.ts withFindings' }, () => {
  const base = newTripErrand({ goal: 'g', place: 'Chicago', now: NOW, id: 'errand-test0003' });
  const nothing = withFindings(base, { evidence: [], tried: [{ at: NOW, what: 'Calendar', source: 'calendar', outcome: 'nothing', detail: '0 events' }] });
  assert.equal(nothing.fields.leaves, undefined, 'nothing found: no leaves is invented'); assert.equal(nothing.fields.returns, undefined, 'no returns is invented');
  assert.deepEqual(nothing.missing, ['leaves', 'returns']); assert.equal(nothing.state, 'asking'); assert.equal(nothing.tried.length, 1);
  const found = withFindings(base, { evidence: [{ id: 'calendar:1', source: 'calendar', title: 'Chicago', when: '', detail: '', at: NOW }], tried: [], leaves: field('2026-12-11', 'calendar', false, '2026-12-11'), returns: field('2026-12-13', 'calendar', false, '2026-12-13') });
  assert.equal(found.state, 'asking', 'found, not yet confirmed: she asks'); assert.deepEqual(found.missing, []);
  const told = { ...base, fields: { ...base.fields, leaves: field('2026-12-12', 'ty', true, '2026-12-12') } };
  const again = withFindings(told, { evidence: [], tried: [], leaves: field('2026-12-11', 'calendar', false, '2026-12-11'), returns: field('2026-12-13', 'calendar', false, '2026-12-13') });
  assert.equal(again.fields.leaves!.day, '2026-12-12', 'what Ty confirmed is kept over a later find'); assert.equal(again.fields.leaves!.from, 'ty'); assert.equal(again.fields.returns!.from, 'calendar');
  const ev = (id: string) => ({ id, source: 'mail' as const, title: id, when: '', detail: '', at: NOW });
  assert.deepEqual(withFindings({ ...base, evidence: [ev('a'), ev('b')] }, { evidence: [ev('b')], tried: [] }).evidence.map(x => x.id), ['a', 'b'], 'evidence with the same id is replaced, not doubled');
  assert.equal(withFindings({ ...base, evidence: Array.from({ length: 20 }, (_, i) => ev(`e${i}`)) }, { evidence: [ev('new')], tried: [] }).evidence.length, 20, 'bounded at 20');
});
proves({ ...C, id: 'v6886.s5a.f2_an_answer_confirms_or_changes_and_keeps_the_revision', sourceRef: 'errands/record.ts withAnswer' }, () => {
  const asking: Errand = { ...newTripErrand({ goal: 'g', place: 'Chicago', now: NOW, id: 'errand-test0004' }), state: 'asking', fields: { destination: field('Chicago'), leaves: field('2026-12-11', 'calendar', false, '2026-12-11'), returns: field('2026-12-13', 'calendar', false, '2026-12-13') } };
  const yes = withAnswer(asking, { answer: 'confirm', changes: {}, now: NOW + 1 });
  assert.equal(yes.state, 'ready'); assert.deepEqual(yes.revisions, [], 'a yes revises nothing'); assert.ok(yes.fields.leaves!.confirmed && yes.fields.returns!.confirmed);
  assert.equal(yes.fields.leaves!.from, 'calendar', 'a confirmed field keeps its source');
  const changed = withAnswer(asking, { answer: 'change', changes: { leaves: { value: '2026-12-12', day: '2026-12-12' } }, now: NOW + 2 });
  assert.equal(changed.fields.leaves!.day, '2026-12-12'); assert.equal(changed.fields.leaves!.from, 'ty', 'a day he gave is his own'); assert.ok(changed.fields.leaves!.confirmed);
  assert.ok(changed.fields.returns!.confirmed, 'he corrected one thing and let the other stand'); assert.equal(changed.state, 'ready');
  assert.equal(changed.revisions.length, 1); assert.deepEqual({ field: changed.revisions[0]!.field, from: changed.revisions[0]!.from, to: changed.revisions[0]!.to }, { field: 'leaves', from: sayDay('2026-12-11', NOW), to: sayDay('2026-12-12', NOW) });
  assert.equal(asking.fields.leaves!.day, '2026-12-11', 'the input record is not mutated');
  const both = withAnswer(asking, { answer: 'change', changes: { leaves: { value: '2026-12-12', day: '2026-12-12' }, returns: { value: '2026-12-14', day: '2026-12-14' } }, now: NOW });
  assert.deepEqual(both.revisions.map(r => r.field), ['leaves', 'returns']);
  const dest = withAnswer({ ...asking, fields: {} }, { answer: 'change', changes: { destination: { value: 'Oslo' } }, now: NOW });
  assert.equal(dest.fields.destination!.value, 'Oslo'); assert.deepEqual(dest.missing, ['leaves', 'returns']); assert.equal(dest.state, 'asking', 'a place alone is not ready');
});

/* ── errand.ts: a launcher store behind the page's functions, stubbed sources ── */
const ev = (title: string, start: string, end: string, o: Record<string, unknown> = {}) => ({ eventId: `ev-${title.replace(/\W+/g, '').toLowerCase()}`, title, start, end, allDay: false, calendar: 'Home', location: '', ...o });
const TRIP_EVENT = ev('Flight to Chicago', at(2026, 12, 11), at(2026, 12, 13, 18), { location: 'O Hare' });
const OTHER_EVENT = ev('Dentist', at(2026, 12, 8), at(2026, 12, 8, 10));
const ALL: ApprovedSources = { calendar: true, mail: true, spotlight: true, shelf: ['folder-1'] };
const T0 = 1_700_000_000_000;
function world(o: { dir?: string; sources?: ApprovedSources; events?: unknown[]; decide?: (prompt: string, schema: string) => Record<string, unknown> | null; mail?: unknown[]; shelf?: unknown[]; files?: unknown[]; failCalendar?: Error } = {}) {
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'locai-errand-world-'));
  const store = createErrandStore({ dir, now: () => T0 });
  const calls = { calendar: 0, mail: 0, shelf: 0, spotlight: 0, decide: [] as string[], saves: 0, closes: 0 }; const asks: Record<string, unknown[][]> = { calendar: [], mail: [], shelf: [], spotlight: [] };
  const sources = o.sources ?? ALL;
  const deps: ErrandDeps = {
    now: () => NOW, sources: async () => sources,
    calendar: async (s, e) => { calls.calendar++; asks.calendar!.push([s, e]); if (o.failCalendar) throw o.failCalendar; return (o.events ?? [TRIP_EVENT, OTHER_EVENT]) as never; },
    mail: async (subject, since) => { calls.mail++; asks.mail!.push([subject, since]); return (o.mail ?? []) as never; },
    shelf: async (q, folders) => { calls.shelf++; asks.shelf!.push([q, folders]); return (o.shelf ?? []) as never; },
    spotlight: async (name, after) => { calls.spotlight++; asks.spotlight!.push([name, after]); return (o.files ?? []) as never; },
    decide: async (prompt, _i, schema) => { calls.decide.push(prompt); return (o.decide ?? (() => ({ goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago' })))(prompt, schema.name); },
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: Errand, base?: number) => { calls.saves++; const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
    close: (async (id: string, outcome: string, by: string) => { calls.closes++; const r = store.close(id, outcome, by); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
  };
  return { dir, store, deps, calls, asks };
}
const turnCtx = (id: string, history: TaiTurnV1[] = [], routes: Array<Record<string, any>> = []) => ({ turnIndex: history.length + 1, sessionId: 'f-session', currentTurnId: id, history, onRoute: (r: never) => { routes.push(r); } }) as unknown as TaiResponderContext;
const user = (id: string, text = 'x') => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;

proves({ ...C, id: 'v6886.s5a.f2_names_a_place_by_whole_words_and_an_all_day_event_ends_the_day_before_its_end', sourceRef: 'errands/errand.ts namesPlace, eventDays' }, () => {
  assert.equal(namesPlace('Flight to Chicago', 'Chicago'), true); assert.equal(namesPlace('chicago, IL', 'CHICAGO'), true, 'case ignored');
  assert.equal(namesPlace('Chicagoland run', 'Chicago'), false, 'whole words only'); assert.equal(namesPlace('Dentist', 'Chicago'), false);
  assert.equal(namesPlace('Anything', 'x'), false, 'a one-letter place names nothing'); assert.equal(namesPlace('St. Paul (MN)', 'St. Paul'), true, 'a place with a dot is matched literally');
  assert.deepEqual(eventDays({ start: at(2026, 12, 11), end: at(2026, 12, 13, 18), allDay: false }), { leaves: '2026-12-11', returns: '2026-12-13' });
  assert.deepEqual(eventDays({ start: at(2026, 12, 11, 0), end: at(2026, 12, 14, 0), allDay: true }), { leaves: '2026-12-11', returns: '2026-12-13' }, 'an all-day event\'s end is exclusive: the 14th at midnight is the 13th');
  assert.deepEqual(eventDays({ start: at(2026, 12, 11, 0), end: at(2026, 12, 12, 0), allDay: true }), { leaves: '2026-12-11', returns: '2026-12-11' }, 'a one-day all-day event leaves and returns the same day');
  assert.equal(eventDays({ start: 'junk', end: 'junk', allDay: false }), null);
});

await provesAsync({ ...C, id: 'v6886.s5a.f2_the_read_plan_never_reads_a_source_ty_has_not_approved', sourceRef: 'errands/errand.ts findTrip (approved sources, tried not-approved)' }, async () => {
  const none: ApprovedSources = { calendar: false, mail: false, spotlight: false, shelf: [] };
  const w = world({ sources: none });
  const out = await findTrip('Chicago', turnCtx('t1'), w.deps);
  assert.deepEqual([w.calls.calendar, w.calls.mail, w.calls.shelf, w.calls.spotlight], [0, 0, 0, 0], 'OLD risk: a plan that read first and checked later. Not one source was asked');
  assert.deepEqual(out.tried.map(t => [t.source, t.outcome]).sort(), [['calendar', 'not-approved'], ['mail', 'not-approved'], ['shelf', 'not-approved'], ['spotlight', 'not-approved']], 'each is on the record as not approved');
  assert.equal(out.evidence.length, 0); assert.equal(out.leaves, undefined);
  // each source on its own: only the approved one is read
  for (const only of ['calendar', 'mail', 'spotlight', 'shelf'] as const) {
    const s: ApprovedSources = { ...none, ...(only === 'shelf' ? { shelf: ['f1'] } : { [only]: true }) };
    const x = world({ sources: s }); await findTrip('Chicago', turnCtx('t2'), x.deps);
    const got = Object.fromEntries((['calendar', 'mail', 'shelf', 'spotlight'] as const).map(k => [k, x.calls[k]]));
    assert.deepEqual(got, { calendar: 0, mail: 0, shelf: 0, spotlight: 0, [only]: 1 }, `with only ${only} approved, only ${only} is read`);
  }
  const shelfOff = world({ sources: { ...ALL, shelf: [] } }); await findTrip('Chicago', turnCtx('t3'), shelfOff.deps); assert.equal(shelfOff.calls.shelf, 0, 'a Shelf with no folders is not searched');
  // the page's own dispatcher is the second wall: if the ledger says calendar-read is off, the executor never runs even when asked
  let ran = 0;
  resetDispatcherForTests(); resetShortcutPrefsForTests();
  const inputs = (): ResolverInputs => ({ asOf: NOW, native: { apps: { senses: { state: 'ready', modules: [{ id: 'calendar', version: '1', operations: ['upcoming'], readiness: 'ready', readinessReason: '', permission: { calendar: 'granted' } }] } } } as never,
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: false }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
  setDispatchInputsForTests(inputs);
  registerCapabilityExecutor('sense.calendar.read', async () => { ran++; return { value: { events: [TRIP_EVENT], ms: 1 } }; });
  try {
    const { calendar: _c, ...rest } = world({ sources: { ...none, calendar: true } }).deps;   // the plan believes calendar is on; the real calendar dep is used
    const out2 = await findTrip('Chicago', turnCtx('t4'), { ...rest, sources: async () => ({ ...none, calendar: true }) });
    assert.equal(ran, 0, 'the calendar executor was never run: the dispatcher refused it'); assert.equal(out2.tried.find(t => t.source === 'calendar')?.outcome, 'not-approved', 'and it reads as not approved'); assert.equal(out2.leaves, undefined);
  } finally { setDispatchInputsForTests(null); resetDispatcherForTests(); }
});

await provesAsync({ ...C, id: 'v6886.s5a.f2_findTrip_over_every_approved_source_with_each_ones_outcome', sourceRef: 'errands/errand.ts findTrip' }, async () => {
  const w = world({
    events: [OTHER_EVENT, ev('Chicago work week', at(2026, 12, 20), at(2026, 12, 22)), TRIP_EVENT, ev('Lunch', at(2026, 12, 9), at(2026, 12, 9, 11), { location: 'Chicagoland Diner' })],
    mail: [{ ref: 'acct1/m1', account: 'a', subject: 'Your Chicago itinerary', from: 'Air Line', date: at(2026, 11, 20), unread: false }],
    shelf: [{ id: 'notes:1-4', rel: 'travel/chicago.md', lines: 'lines 1–4', text: 'Chicago hotel booked' }, { id: 'notes:9-12', rel: 'other.md', lines: 'lines 9–12', text: 'Nothing about it' }],
    files: [{ path: '/Users/ty/Docs/Chicago plan.pdf', name: 'Chicago plan.pdf', modified: at(2026, 11, 1) }],
  });
  const out = await findTrip('Chicago', turnCtx('t1'), w.deps);
  assert.deepEqual(out.evidence.map(e => e.source).sort(), ['calendar', 'calendar', 'mail', 'shelf', 'spotlight']);
  assert.ok(!out.evidence.some(e => /Dentist|Diner|Nothing about it/.test(`${e.title} ${e.detail}`)), 'an event or passage that does not name the place by whole words is not evidence');
  assert.equal(out.leaves!.day, '2026-12-11', 'the earliest event gives the days'); assert.equal(out.returns!.day, '2026-12-13');
  assert.equal(out.leaves!.from, 'calendar'); assert.equal(out.leaves!.confirmed, false, 'found, not confirmed'); assert.equal(out.leaves!.evidenceId, `calendar:${TRIP_EVENT.eventId}`);
  assert.ok(out.evidence.some(e => e.id === out.leaves!.evidenceId), 'the field points at evidence on the record');
  assert.deepEqual(out.tried.map(t => [t.source, t.outcome]).sort(), [['calendar', 'found'], ['mail', 'found'], ['shelf', 'found'], ['spotlight', 'found']]);
  const [from, to] = w.asks.calendar![0] as Date[]; assert.equal(to!.getTime() - from!.getTime(), 91 * 86_400_000, 'the calendar is read from yesterday for 90 days ahead (the calendar\'s own limit)');
  assert.equal((w.asks.mail![0]![1] as Date).getTime(), NOW - 120 * 86_400_000, 'Mail looks back 120 days'); assert.equal(w.asks.mail![0]![0], 'Chicago', 'by subject');
  assert.deepEqual(w.asks.shelf![0], ['Chicago trip', ['folder-1']], 'the Shelf is asked in its own folders without the word "shelf"');
  // a source that fails is on the record as failed; the others still answer
  const f = world({ failCalendar: new Error('calendar is busy') }); const o2 = await findTrip('Chicago', turnCtx('t2'), f.deps);
  assert.equal(o2.tried.find(t => t.source === 'calendar')?.outcome, 'failed'); assert.match(o2.tried.find(t => t.source === 'calendar')!.detail, /busy/); assert.equal(f.calls.mail, 1, 'the others were still read');
  const refused = world({ failCalendar: Object.assign(new Error('not allowed'), { status: 'refused' }) }); assert.equal((await findTrip('Chicago', turnCtx('t3'), refused.deps)).tried.find(t => t.source === 'calendar')?.outcome, 'not-approved', 'a refusal from the dispatcher is not approved');
  const broken = world(); broken.deps.sources = async () => { throw new Error('ledger down'); };
  const o3 = await findTrip('Chicago', turnCtx('t4'), broken.deps); assert.equal(broken.calls.calendar, 0, 'an unreadable ledger approves nothing'); assert.ok(o3.tried.every(t => t.outcome === 'not-approved'));
});

await provesAsync({ ...C, id: 'v6886.s5a.f2_a_missing_field_is_asked_never_guessed', sourceRef: 'errands/errand.ts startErrand, foundLine; record.ts withFindings' }, async () => {
  resetErrandsForTests();
  const w = world({ events: [OTHER_EVENT] });
  const routes: Array<Record<string, any>> = [];
  const line = await startErrand('Find my Chicago trip', turnCtx('t1', [], routes), w.deps);
  const e = w.store.list()[0] as Errand;
  assert.equal(w.store.list().length, 1);
  assert.equal(e.fields.leaves, undefined, 'the calendar had nothing: no leaving day is invented'); assert.equal(e.fields.returns, undefined, 'and no coming-back day');
  assert.deepEqual(e.missing, ['leaves', 'returns']); assert.equal(e.state, 'asking'); assert.notEqual(e.state, 'ready');
  assert.match(line!, /I didn't find your Chicago trip/); assert.match(line!, /Tell me the day you leave and the day you come back\./, 'she asks for both');
  assert.doesNotMatch(line!, /Dec(ember)? \d|2026/, 'her line names no date');
  assert.deepEqual(e.evidence, []); assert.ok(e.tried.some(t => t.source === 'calendar' && t.outcome === 'nothing'), 'what she tried is on the record');
  assert.equal(routes.find(r => r.errand)?.errand.id, e.id); assert.equal(routes.find(r => r.errand)?.errand.state, 'asking', 'the turn record names the errand and its state');
  // a destination alone is not a guess either: "Which trip" when he names none
  resetErrandsForTests(); const w2 = world({ decide: () => ({ goal: 'Do something with my trip', needs_trip: true, place: '' }) });
  const ask = await startErrand('Sort out my trip', turnCtx('t2'), w2.deps);
  assert.equal(ask, 'Which trip do you mean? Tell me where you are going.'); assert.deepEqual([w2.calls.calendar, w2.calls.mail, w2.calls.shelf, w2.calls.spotlight], [0, 0, 0, 0], 'with no place she reads nothing');
  const e2 = w2.store.list()[0] as Errand; assert.equal(e2.state, 'asking'); assert.equal(e2.fields.destination, undefined, 'no destination is invented'); assert.deepEqual(e2.missing, ['destination', 'leaves', 'returns']);
  assert.equal(foundLine({ ...e2, place: '' } as Errand), 'Which trip do you mean? Tell me where you are going.');
});

await provesAsync({ ...C, id: 'v6886.s5a.f2_startErrand_finds_the_trip_says_each_source_and_keeps_one_record', sourceRef: 'errands/errand.ts startErrand, foundLine, readyLine' }, async () => {
  resetErrandsForTests();
  const w = world({ sources: { calendar: true, mail: false, spotlight: false, shelf: [] } });
  const routes: Array<Record<string, any>> = [];
  const line = await startErrand('Find my Chicago trip', turnCtx('t1', [], routes), w.deps);
  assert.match(line!, /^I found your Chicago trip\. In your calendar: “Flight to Chicago”, Friday, December 11 to Sunday, December 13\./, 'what she found, with its source, each day the one way she says a date (v6.8.8.8 s7 Gate S)');
  assert.match(line!, /I didn't look in Mail or the Shelf or your files, because those are off\./, 'and what she did not read, said');
  assert.match(line!, /Leaving Friday, December 11 and back Sunday, December 13: is that right\?$/, 'then the question');
  const e = w.store.list()[0] as Errand;
  assert.equal(e.state, 'asking'); assert.equal(e.rev, 1); assert.equal(e.fields.leaves!.confirmed, false, 'a found day is not confirmed until he says so'); assert.equal(e.fields.destination!.from, 'ty');
  assert.equal(e.sessionId, 'f-session'); assert.equal(e.kind, 'trip'); assert.match(e.id, /^errand-/);
  assert.deepEqual(w.calls.decide.length, 1, 'one Apple read of his request');
  // the same place again while it is open is the same errand
  resetErrandsForTests();
  await startErrand('Find my chicago trip please', turnCtx('t2'), { ...w.deps, decide: async () => ({ goal: 'Find my Chicago trip', needs_trip: true, place: 'chicago' }) });
  assert.equal(w.store.list().length, 1, 'never a second errand for the same open trip'); assert.equal((w.store.list()[0] as Errand).id, e.id); assert.equal((w.store.list()[0] as Errand).rev, 2);
  // after it is closed, the same words start a new one
  w.store.close(e.id, 'cancelled', 'ty'); resetErrandsForTests();
  await startErrand('Find my Chicago trip', turnCtx('t3'), w.deps);
  assert.equal(w.store.list().length, 2, 'a closed errand is not reused'); assert.equal((w.store.list() as Errand[]).filter(x => x.state !== 'closed').length, 1);
  // not an errand she can carry: the turn is answered as before
  resetErrandsForTests(); const n = world({ decide: () => ({ goal: 'Buy milk', needs_trip: false, place: '' }) });
  assert.equal(await startErrand('Buy me milk', turnCtx('t4'), n.deps), null, 'it does not need a trip: null'); assert.deepEqual(n.store.list(), [], 'nothing is kept'); assert.equal(n.calls.calendar, 0);
  const d = world({ decide: () => null }); assert.equal(await startErrand('x', turnCtx('t5'), d.deps), null, 'Apple unavailable: null');
  const t = world(); t.deps.decide = async () => { throw new Error('model down'); }; assert.equal(await startErrand('x', turnCtx('t6'), t.deps), null, 'a throwing decision is null, never an error');
  // the schemas and the readyLine
  assert.deepEqual(ERRAND_SCHEMA.fields.map(f => f.name), ['goal', 'needs_trip', 'leaves', 'returns', 'place', 'wants_booking', 'plate', 'site', 'lot', 'in_time', 'out_time'], 'v6.9 s6 A2 added leaves and returns; 5B G1 added the booking wish and the plate to the request read; session 6 Gate H the site, lot and times'); assert.deepEqual(REVISE_SCHEMA.fields.map(f => f.name), ['about_errand', 'answer', 'destination', 'leaves', 'returns', 'plate', 'site', 'lot'], '5B G1 added the plate to the reply read; session 6 Gate H the site and lot');
  assert.match(readyLine({ ...e, fields: { ...e.fields, leaves: { ...e.fields.leaves!, confirmed: true } } }), /^Got it: Chicago · .* I won't book or press anything\.$/);
});

await provesAsync({ ...C, id: 'v6886.s5a.f1_a_correction_revises_the_same_errand_and_it_survives_a_restart', sourceRef: 'errands/errand.ts reviseErrand (resolveDay near the day it corrects), followsErrand; scripts/tai-standing/errands.mjs' }, async () => {
  resetErrandsForTests();
  const w = world(); const routes: Array<Record<string, any>> = [];
  await startErrand('Find my Chicago trip', turnCtx('t1'), w.deps);
  const before = w.store.list()[0] as Errand; assert.equal(before.fields.leaves!.day, '2026-12-11'); assert.equal(before.state, 'asking');
  // his next turn: "actually Saturday"
  const hist = [user('t1', 'Find my Chicago trip')];
  const next = turnCtx('t2', hist, routes);
  assert.equal(followsErrand(next, NOW), true, 'his turn right after the one she asked on follows the errand');
  const line = await reviseErrand('Actually Saturday.', next, { ...w.deps, decide: async () => ({ about_errand: true, answer: 'change', destination: '', leaves: 'Saturday', returns: '' }) });
  const list = w.store.list() as Errand[];
  assert.equal(list.length, 1, 'one record, not two'); const e = list[0]!;
  assert.equal(e.id, before.id, 'the same errand'); assert.equal(e.rev, before.rev + 1);
  assert.equal(e.fields.leaves!.day, '2026-12-12', 'Saturday after leaving Friday Dec 11 is Sat Dec 12'); assert.equal(e.fields.leaves!.from, 'ty'); assert.equal(e.fields.leaves!.confirmed, true);
  assert.equal(e.fields.returns!.day, '2026-12-13', 'the return he did not touch stands'); assert.equal(e.fields.returns!.confirmed, true);
  assert.equal(e.revisions.length, 1, 'the change is kept as a revision'); assert.deepEqual({ f: e.revisions[0]!.field, from: e.revisions[0]!.from, to: e.revisions[0]!.to }, { f: 'leaves', from: 'Friday, December 11', to: 'Saturday, December 12' });
  assert.equal(e.state, 'ready'); assert.match(line!, /^Got it: Chicago · Saturday, December 12 to Sunday, December 13\./);
  assert.equal(routes.find(r => r.errand)?.errand.state, 'ready'); assert.equal(followsErrand(turnCtx('t3', [...hist, user('t2')]), NOW), false, 'once answered it no longer follows');
  // a restart: a new store on the same directory reads the errand with its revision
  const restarted = createErrandStore({ dir: w.dir, now: () => T0 + 1 });
  const back = restarted.get(e.id)!; assert.equal(restarted.list().length, 1);
  assert.deepEqual([back.state, back.rev, back.fields.leaves!.day, back.revisions.length, back.evidence.length > 0, back.tried.length > 0], ['ready', e.rev, '2026-12-12', 1, true, true], 'the errand, its revision, its evidence and what she tried all came back from disk');
});

await provesAsync({ ...C, id: 'v6886.s5a.f1_followsErrand_her_question_waits_in_its_conversation_for_a_while', sourceRef: 'errands/errand.ts followsErrand, errandQuestion, clearErrandQuestions, ERRAND_FOLLOW_MS' }, async () => {
  // Rewritten in v6.8.8.7 s5 (F4, rule 19): it was "only his very next turn"; the question now waits in the conversation it was asked in (up to ERRAND_FOLLOW_MS, never on the turn it was asked on) and the turn's own reading says whether a turn answers it.
  resetErrandsForTests(); assert.equal(followsErrand(turnCtx('t2', [user('t1')]), NOW), false, 'no question asked: nothing waits'); assert.equal(errandQuestion(turnCtx('t2', [user('t1')]), NOW), null);
  const w = world(); await startErrand('Find my Chicago trip', turnCtx('t1'), w.deps);
  const h1 = [user('t1')];
  assert.equal(followsErrand(turnCtx('t2', h1), NOW), true); assert.match(errandQuestion(turnCtx('t2', h1), NOW)!, /Chicago/, 'the question is her own line');
  assert.equal(followsErrand(turnCtx('t2', h1), NOW + ERRAND_FOLLOW_MS), true, 'at the limit');
  assert.equal(followsErrand(turnCtx('t2', h1), NOW + ERRAND_FOLLOW_MS + 1), false, 'a question left unanswered goes stale'); assert.equal(errandQuestion(turnCtx('t2', h1), NOW + ERRAND_FOLLOW_MS + 1), null);
  assert.equal(followsErrand(turnCtx('t3', [user('t1'), user('t2')]), NOW), true, 'a turn after another of his still finds it waiting: the question is not his very next turn\'s alone');
  assert.equal(followsErrand(turnCtx('t2', [user('other')]), NOW), true, 'what his last turn was does not matter');
  assert.equal(followsErrand(turnCtx('t1', []), NOW), false, 'not on the very turn she asked it on'); assert.equal(errandQuestion(turnCtx('t1', []), NOW), null);
  const elsewhere = { ...turnCtx('t2', h1), sessionId: 'another-conversation' } as TaiResponderContext, nowhere = { ...turnCtx('t2', h1), sessionId: undefined } as TaiResponderContext;
  assert.equal(followsErrand(elsewhere, NOW), false, 'another conversation does not see it'); assert.equal(errandQuestion(elsewhere, NOW), null); assert.equal(followsErrand(nowhere, NOW), false, 'nor does a turn with no conversation');
  clearErrandQuestions(); assert.equal(followsErrand(turnCtx('t2', h1), NOW), false, 'cleared: nothing waits'); assert.equal(errandQuestion(turnCtx('t2', h1), NOW), null);
});

await provesAsync({ ...C, id: 'v6886.s5a.f1_reviseErrand_confirm_cancel_other_unclear_day_and_return_before_leaving', sourceRef: 'errands/errand.ts reviseErrand' }, async () => {
  // v6.9 s6 (A2): a day Apple's read gives counts only when it is in his words, so each case's message holds its days.
  const run = async (answer: Record<string, unknown> | null | Error, o: Parameters<typeof world>[0] = {}, said = 'his words') => {
    resetErrandsForTests(); const w = world(o); await startErrand('Find my Chicago trip', turnCtx('t1'), w.deps);
    const routes: Array<Record<string, any>> = []; const rev0 = (w.store.list()[0] as Errand).rev;
    const decide: ErrandDeps['decide'] = async () => { if (answer instanceof Error) throw answer; return answer; };
    const line = await reviseErrand(said, turnCtx('t2', [user('t1')], routes), { ...w.deps, decide });
    return { w, line, routes, rev0, e: w.store.list()[0] as Errand };
  };
  // yes
  const yes = await run({ about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '' });
  assert.equal(yes.e.state, 'ready'); assert.equal(yes.e.revisions.length, 0); assert.ok(yes.e.fields.leaves!.confirmed); assert.equal(yes.e.fields.leaves!.from, 'calendar', 'confirming keeps the source'); assert.match(yes.line!, /^Got it:/);
  // cancel
  const cancel = await run({ about_errand: true, answer: 'cancel', destination: '', leaves: '', returns: '' });
  assert.equal(cancel.e.state, 'closed'); assert.equal(cancel.e.outcome, 'cancelled'); assert.equal(cancel.e.closedBy, 'ty'); assert.equal(cancel.w.calls.closes, 1); assert.match(cancel.line!, /^Okay, I've dropped Find my Chicago trip\.$/);
  // something else: null, nothing changed, and (F4) her question keeps waiting
  for (const other of [{ about_errand: false, answer: 'confirm' }, { about_errand: true, answer: 'none' }, { about_errand: true, answer: 'bogus' }, null] as const) {
    const r = await run(other as never); assert.equal(r.line, null, `${JSON.stringify(other)}: the turn goes on as any turn`); assert.equal(r.e.rev, r.rev0, 'nothing was saved'); assert.equal(r.e.state, 'asking');
    assert.equal(followsErrand(turnCtx('t3', [user('t2')]), NOW), true, 'and her question keeps waiting: this turn\'s reading said it answered it, but its details could not be read (F4)');
  }
  assert.equal((await run(new Error('model down'))).line, null, 'a throwing decision is null');
  // a day that cannot be read: she asks again, nothing is saved, and his next answer is still read against it
  const unclear = await run({ about_errand: true, answer: 'change', destination: '', leaves: 'whenever works for me', returns: '' }, {}, 'Whenever works for me.');
  assert.match(unclear.line!, /^Which day is that\? Say the date, like Friday, December 11\.$/); assert.equal(unclear.e.rev, unclear.rev0, 'nothing changed'); assert.equal(unclear.e.fields.leaves!.day, '2026-12-11', 'the day she found stays as it was');
  assert.equal(unclear.e.revisions.length, 0); assert.equal(followsErrand(turnCtx('t3', [user('t2')]), NOW), true, 'her new question is open for his next turn');
  // a return before the departure is refused, unsaved
  const bad = await run({ about_errand: true, answer: 'change', destination: '', leaves: '', returns: 'Dec 10' }, {}, 'Coming back Dec 10.');
  assert.match(bad.line!, /^That would put coming back, Thursday, December 10, before leaving, Friday, December 11\./); assert.equal(bad.e.rev, bad.rev0, 'not saved'); assert.equal(bad.e.fields.returns!.day, '2026-12-13'); assert.equal(bad.e.revisions.length, 0);
  assert.equal(followsErrand(turnCtx('t3', [user('t2')]), NOW), true, 'she asked which he meant');
  // a leaving day after the return is refused the same way
  const late = await run({ about_errand: true, answer: 'change', destination: '', leaves: 'Dec 20', returns: '' }, {}, 'Leaving Dec 20.'); assert.match(late.line!, /before leaving/); assert.equal(late.e.rev, late.rev0);
  // a change he made to both days at once is one correction with two revisions
  const both = await run({ about_errand: true, answer: 'change', destination: '', leaves: 'Dec 12', returns: 'Dec 14' }, {}, 'Leaving Dec 12, back Dec 14.'); assert.equal(both.e.revisions.length, 2); assert.equal(both.e.state, 'ready'); assert.equal(both.w.store.list().length, 1);
  // an expired question is not asked of the model at all
  resetErrandsForTests(); const w = world(); await startErrand('Find my Chicago trip', turnCtx('t1'), w.deps); let asked = 0;
  assert.equal(await reviseErrand('yes', turnCtx('t2', [user('t1')]), { ...w.deps, decide: async () => { asked++; return null; } }), null); assert.equal(asked, 1, 'a live question asks the model once');
  resetErrandsForTests(); assert.equal(await reviseErrand('yes', turnCtx('t2', [user('t1')]), { ...w.deps, decide: async () => { asked++; return null; } }), null); assert.equal(asked, 1, 'with no question open the model is not asked');
});

await provesAsync({ ...C, id: 'v6886.s5a.f1_a_destination_given_after_which_trip_runs_the_read_plan', sourceRef: 'errands/errand.ts reviseErrand → findTrip' }, async () => {
  resetErrandsForTests(); const w = world({ decide: () => ({ goal: 'Sort out my trip', needs_trip: true, place: '' }) });
  await startErrand('Sort out my trip', turnCtx('t1'), w.deps); assert.equal(w.calls.calendar, 0);
  const before = w.store.list()[0] as Errand;
  const line = await reviseErrand('Chicago', turnCtx('t2', [user('t1')]), { ...w.deps, decide: async () => ({ about_errand: true, answer: 'change', destination: 'Chicago', leaves: '', returns: '' }) });
  assert.equal(w.calls.calendar, 1, 'the plan ran for the place he gave'); assert.equal(w.store.list().length, 1, 'the same errand'); const e = w.store.list()[0] as Errand;
  assert.equal(e.id, before.id); assert.equal(e.place, 'Chicago'); assert.equal(e.fields.destination!.value, 'Chicago'); assert.equal(e.fields.leaves!.day, '2026-12-11'); assert.equal(e.fields.leaves!.confirmed, false, 'found, so asked, not assumed');
  assert.match(line!, /I found your Chicago trip/); assert.equal(e.state, 'asking');
});

await provesAsync({ ...C, id: 'v6886.s5a.f1_a_stale_write_reads_the_stored_record_and_applies_the_answer_to_it_once', sourceRef: 'errands/errand.ts store (409 retry); scripts/tai-standing/errands.mjs baseRev' }, async () => {
  resetErrandsForTests(); const w = world(); await startErrand('Find my Chicago trip', turnCtx('t1'), w.deps);
  // another window changes the record after this page read it and before it saves
  const realList = w.deps.list!; let raced = false;
  w.deps.list = async () => { const snapshot = await realList(); if (!raced) { raced = true; const cur = w.store.list()[0] as Errand; w.store.save({ errand: { ...cur, goal: 'Find my Chicago trip (renamed elsewhere)' } }); } return snapshot; };
  const line = await reviseErrand('Saturday', turnCtx('t2', [user('t1')]), { ...w.deps, decide: async () => ({ about_errand: true, answer: 'change', destination: '', leaves: 'Saturday', returns: '' }) });
  const list = w.store.list() as Errand[]; assert.equal(list.length, 1); const e = list[0]!;
  assert.equal(e.goal, 'Find my Chicago trip (renamed elsewhere)', 'the other window\'s change is kept, not overwritten'); assert.equal(e.fields.leaves!.day, '2026-12-12', 'and the correction landed on top of it');
  assert.equal(e.revisions.length, 1); assert.equal(e.rev, 3, 'start, the other window, then this correction'); assert.match(line!, /^Got it:/);
  // and a record Ty closed in the meantime is never reopened by the late answer
  resetErrandsForTests(); const w2 = world(); await startErrand('Find my Chicago trip', turnCtx('t1'), w2.deps); const real2 = w2.deps.list!; let closed = false;
  w2.deps.list = async () => { const s = await real2(); if (!closed) { closed = true; w2.store.close((w2.store.list()[0] as Errand).id, 'cancelled', 'ty'); } return s; };
  await assert.rejects(reviseErrand('yes', turnCtx('t2', [user('t1')]), { ...w2.deps, decide: async () => ({ about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '' }) }), 'the save is refused');
  assert.equal((w2.store.list()[0] as Errand).state, 'closed', 'Ty\'s close stands');
});

proves({ ...C, id: 'v6886.s5a.f2_errandHooks_are_the_pages_own_functions', sourceRef: 'errands/errand.ts errandHooks' }, () => {
  resetErrandsForTests(); assert.equal(typeof errandHooks.follows, 'function'); assert.equal(typeof errandHooks.revise, 'function'); assert.equal(typeof errandHooks.start, 'function');
  assert.equal(errandHooks.follows(turnCtx('t2', [user('t1')])), false, 'nothing asked, nothing followed'); assert.equal(typeof errandHooks.question, 'function'); assert.equal(errandHooks.question!(turnCtx('t2', [user('t1')])), null, 'nothing asked, nothing waits');
});

/* ── F4: act for me in the turn facts, and the router (rewritten in 5B Gate R, R5: a1 and a2 retired; three arrangements, none live) ── */
proves({ ...C, id: 'v6886.s5a.f4_the_turn_facts_carry_no_act_field_and_act_for_me_is_read_from_the_arrangement', sourceRef: 'router/intents.ts turnFactsSchema, ACT_ARRANGEMENTS, LIVE_ACT_ARRANGEMENT, ACT_FIELD_AS_MEASURED, actForMeOf' }, () => {
  assert.equal(ACT_FIELD_NAME, 'act_for_me'); assert.deepEqual([...ACT_ARRANGEMENTS], ['request-choice', 'own-call', 'intent']); assert.equal(LIVE_ACT_ARRANGEMENT, null, '6C K1: none is live (own-call was live in 6B C4)');
  assert.deepEqual(turnFactsSchema(false).fields.map(f => (f as { name: string }).name), ['request'], 'the turn facts have no act_for_me field');
  assert.deepEqual(turnFactsSchema(true).fields.map(f => (f as { name: string }).name), ['request', 'continues_topic']);
  assert.equal(ACT_FIELD_AS_MEASURED.name, 'act_for_me'); assert.match(ACT_FIELD_AS_MEASURED.description, /False when/, 'the measured field (for the raw answers only) says what is false');
  assert.equal(actForMeOf({ request: ACT_REQUEST_CHOICE }, { arrangement: 'request-choice' }), true); assert.equal(actForMeOf({ request: 'none' }, { arrangement: 'request-choice' }), false);
  assert.equal(actForMeOf({ act_for_me: true }, { arrangement: null }), false, 'with no arrangement a boolean in the facts is never an act');
  for (const v of [null, undefined, {}, 'true', { request: 'act ' }, { act_for_me: 1 }]) assert.equal(actForMeOf(v, { arrangement: 'request-choice' }), false, `${JSON.stringify(v)} is not an act`);
});

const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
await provesAsync({ ...C, id: 'v6886.s5a.f4_the_router_reads_actForMe_from_the_arrangement_and_records_it', sourceRef: 'router/router.ts createTypedRouter (turnActs, finish typed; request-choice arrangement)' }, async () => {
  const records: Array<Record<string, any>> = [];
  const mk = (facts: Facts, actArrangement: 'request-choice' | null = 'request-choice') => createTypedRouter({ actArrangement, decide: (async () => ({ values: BASE, ms: 3 })) as Decide, facts, rules: async () => ({ rules: [] }) as never, record: d => { records.push(d); } });
  const ctx = { turnIndex: 1, currentTurnId: 'r1' } as unknown as TaiResponderContext;
  const yes = await mk((async () => ({ values: { request: 'act' }, ms: 2 })) as Facts)('Find my Chicago trip', ctx, { appleReady: true });
  assert.equal(yes.actForMe, true); assert.equal(yes.tier, 'apple-model'); assert.equal(yes.request, 'none', 'the act choice is no request'); assert.equal(records.at(-1)!.typed.actForMe, true, 'the decision record carries it');
  const no = await mk((async () => ({ values: { request: 'none' }, ms: 2 })) as Facts)('How do I book a flight?', ctx, { appleReady: true });
  assert.equal(no.actForMe, undefined, 'false is not carried'); assert.equal('actForMe' in records.at(-1)!.typed, false);
  const absent = await mk((async () => ({ values: {}, ms: 2 })) as Facts)('Hello', ctx, { appleReady: true }); assert.equal(absent.actForMe, undefined);
  const failed = await mk((async () => { throw new Error('facts failed'); }) as Facts)('Find my Chicago trip', ctx, { appleReady: true });
  assert.equal(failed.actForMe, undefined, 'a failed facts call is never an act'); assert.equal(failed.tier, 'apple-model', 'the decision itself still stands');
  const off = await mk((async () => ({ values: { request: 'act', act_for_me: true }, ms: 2 })) as Facts, null)('Find my Chicago trip', ctx, { appleReady: true }); assert.equal(off.actForMe, undefined, 'with no arrangement nothing the facts say is an act');
});

/* ── F4: the hybrid brain's hooks ── */
function brainRig(o: { facts: Record<string, unknown>; decide?: Decide; errand?: Parameters<typeof createHybridBrain>[0]['errand']; apple?: string }) {
  const seen = { apple: 0, qwen: 0, decide: 0, extras: [] as Array<readonly unknown[]> };
  const decide: Decide = async (...a) => { seen.decide++; return o.decide ? o.decide(...a) : ({ values: BASE, ms: 2 } as never); };
  const facts: Facts = async (_p: string, _s?: AbortSignal, _e?: unknown, extra: readonly unknown[] = []) => { seen.extras.push(extra); return { values: { request: 'none', ...o.facts }, ms: 2 }; };
  const appleSeat = { respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; const a = o.apple ?? 'Apple answers.'; c.onText?.(a); return a; } };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {}, ...appleSeat };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { seen.qwen++; return 'Qwen answers.'; } };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ actArrangement: 'request-choice', decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never,
    qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, ...(o.errand !== undefined ? { errand: o.errand } : {}) });
  return { seen, ready: () => hybrid.prepare!(new AbortController().signal), ask: async (text: string, history: TaiTurnV1[] = []) => { const routes: Array<Record<string, any>> = [], texts: string[] = []; const out = await (hybrid as unknown as TaiResponder).respond(text, { turnIndex: history.length + 1, history, currentTurnId: 'u2', sessionId: 'f-brain', origin: 'typed', onRoute: (r: never) => { routes.push(r); }, onText: (t: string) => { texts.push(t); } } as never); return { out, routes, texts }; } };
}
type Hooks = NonNullable<Parameters<typeof createHybridBrain>[0]['errand']>;
const hooks = (o: Partial<{ follows: boolean; question: string | null; revise: string | null | Error; start: string | null | Error }> = {}) => {
  const log = { follows: 0, question: 0, revise: [] as string[], start: [] as string[] };
  const h: Hooks = { follows: () => { log.follows++; return o.follows === true; }, question: () => { log.question++; return o.question ?? null; },
    revise: async t => { log.revise.push(t); if (o.revise instanceof Error) throw o.revise; return o.revise ?? null; },
    start: async t => { log.start.push(t); if (o.start instanceof Error) throw o.start; return o.start ?? null; } };
  return { h, log };
};
await provesAsync({ ...C, id: 'v6886.s5a.f4_a_turn_the_facts_mark_act_for_me_starts_an_errand_and_her_line_answers_it', sourceRef: 'brains/hybridBrain.ts errand start (decision.actForMe from the request-choice arrangement, tier apple-model)' }, async () => {
  const { h, log } = hooks({ start: 'I found your Chicago trip.' });
  const r = brainRig({ facts: { request: 'act' }, errand: h }); await r.ready();
  const t = await r.ask('Find my Chicago trip');
  assert.deepEqual(log.start, ['Find my Chicago trip'], 'the errand hook got his words'); assert.equal(t.out, 'I found your Chicago trip.', 'her line answers the turn'); assert.deepEqual(t.texts, ['I found your Chicago trip.']);
  assert.equal(r.seen.qwen, 0, 'the deep seat was not asked');   // Apple may have started speculatively; its text is dropped (t.texts is only her line)
  // the hook says it is not an errand she can carry: the turn goes on as before
  const n = hooks({ start: null }); const r2 = brainRig({ facts: { request: 'act' }, errand: n.h }); await r2.ready();
  const t2 = await r2.ask('Buy me some milk'); assert.equal(n.log.start.length, 1); assert.equal(t2.out, 'Apple answers.', 'null: answered as before'); assert.equal(r2.seen.apple, 1);
  // a throwing hook is null, never a failed turn
  const x = hooks({ start: new Error('store down') }); const r3 = brainRig({ facts: { request: 'act' }, errand: x.h }); await r3.ready();
  assert.equal((await r3.ask('Find my Chicago trip')).out, 'Apple answers.', 'an error in the errand is not an error in the turn');
  // act false: the hook is not asked
  const f = hooks({ start: 'never' }); const r4 = brainRig({ facts: { request: 'none' }, errand: f.h }); await r4.ready();
  assert.equal((await r4.ask('How do I book a flight?')).out, 'Apple answers.'); assert.deepEqual(f.log.start, [], 'a turn that is not an act never starts an errand');
  // errand: null is off even for an act
  const r5 = brainRig({ facts: { request: 'act' }, errand: null }); await r5.ready(); assert.equal((await r5.ask('Find my Chicago trip')).out, 'Apple answers.', 'null hooks: off');
  // a turn the typed decision did not make (it failed): no errand, whatever the facts say
  const d = hooks({ start: 'never' }); const r6 = brainRig({ facts: { request: 'act' }, errand: d.h, decide: (async () => { throw new Error('decision failed'); }) as Decide }); await r6.ready();
  await r6.ask('Find my Chicago trip'); assert.deepEqual(d.log.start, [], 'without a typed decision (tier is not apple-model) no errand starts');
});
await provesAsync({ ...C, id: 'v6886.s5a.f4_the_turn_facts_say_whether_a_turn_answers_the_waiting_question_and_any_other_turn_goes_on', sourceRef: 'brains/hybridBrain.ts errandQ → router errandQuestion (answers_errand) → decision.answersErrand → errands.revise' }, async () => {
  // Rewritten in v6.8.8.7 s5 (F4, rule 19): it was "his next turn is read against the errand before routing" (the early follows → revise branch). The turn is now routed and its facts say whether it answers the question.
  const Q = 'Which day do you leave?';
  const a = hooks({ question: Q, revise: 'Got it: Chicago.' }); const r = brainRig({ facts: { request: 'none', answers_errand: true }, errand: a.h }); await r.ready();
  const t = await r.ask('Actually Saturday', [user('u1')]);
  assert.deepEqual(a.log.revise, ['Actually Saturday']); assert.equal(t.out, 'Got it: Chicago.'); assert.equal(r.seen.decide, 1, 'the turn is routed first (the facts decide)'); assert.deepEqual(a.log.start, [], 'and no second errand is started on it');
  const field = r.seen.extras[0]!.find((f: any) => f.name === 'answers_errand') as { kind: string; description: string }; assert.ok(field, 'the facts call carried the answers_errand field'); assert.equal(field.kind, 'boolean'); assert.ok(field.description.includes(Q), 'with the question she asked as data');
  // the facts say it does not answer: the turn goes on, revise is never called, the question still waits
  const b = hooks({ question: Q, revise: 'never' }); const r2 = brainRig({ facts: { request: 'none', answers_errand: false }, errand: b.h }); await r2.ready();
  const t2 = await r2.ask('What is the weather like?', [user('u1')]); assert.deepEqual(b.log.revise, []); assert.equal(t2.out, 'Apple answers.'); assert.equal(r2.seen.decide, 1, 'routed as usual');
  assert.equal(b.h.question!({} as never), Q, 'the question still waits for a later turn');
  // the facts say it does, but the errand cannot use it (null): the turn goes on and the question waits; a throw is the same
  const c = hooks({ question: Q, revise: null }); const r3 = brainRig({ facts: { request: 'none', answers_errand: true }, errand: c.h }); await r3.ready();
  assert.equal((await r3.ask('Maybe Saturday?', [user('u1')])).out, 'Apple answers.'); assert.equal(c.log.revise.length, 1);
  const d = hooks({ question: Q, revise: new Error('x') }); const r4 = brainRig({ facts: { request: 'none', answers_errand: true }, errand: d.h }); await r4.ready();
  assert.equal((await r4.ask('Hello there', [user('u1')])).out, 'Apple answers.');
  // nothing waits: the facts carry no such field, and a facts value of true is not read
  const e = hooks({ question: null, revise: 'never' }); const r5 = brainRig({ facts: { request: 'none', answers_errand: true }, errand: e.h }); await r5.ready();
  assert.equal((await r5.ask('What is the weather like?')).out, 'Apple answers.'); assert.deepEqual(e.log.revise, []); assert.equal(r5.seen.extras[0]!.some((f: any) => f.name === 'answers_errand'), false, 'no waiting question: no field');
  // no hooks: no field, no read
  const r6 = brainRig({ facts: { answers_errand: true }, errand: null }); await r6.ready(); assert.equal((await r6.ask('What is the weather like?')).out, 'Apple answers.'); assert.equal(r6.seen.extras[0]!.length, 0);
});

finishEvidenceSuite('v6.8.8.6 session 5A Gate F: days, record, errand read plan on approved sources only, a missing field asked and never guessed, a correction revises the same errand and survives a restart, act for me by arrangement in the router, the hybrid brain hooks: all production assertions passed');

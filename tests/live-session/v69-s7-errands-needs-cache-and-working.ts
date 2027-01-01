// v6.9 session 7: errands, the details she asks for, the warm start and her promises. Protects (Ty, 1 January, from his iPhone):
// a site is only ever his own word for it (Apple's read once turned the practice site into ParkRDU); a detail she asked for
// ("123 DMO.") goes to the booking with no brain and no model; a message he goes on with while her browser opens joins what is
// being done, and one cut off is taken up again; a booking she only promised is not left standing; what an errand waits on
// rides in the turn's own note, so what the local model read ahead is what is sent; and the on-device command read does not
// run while an errand waits; and (B2) what she is doing is said to a screen that cannot see it, until her words begin. Real errands/errand.ts over the real launcher store (scripts/tai-standing/errands.mjs on a temp
// dir), capabilities/actionTruth.ts, brains/hybridBrain.ts, brains/deepSeat.ts and qwenResponder.ts over a stand-in launcher;
// Apple's read and the booking routes are stubs, so nothing is pressed anywhere. Made-up data, the clock fixed at
// 2026-12-31 14:00 local. $0, no model, no Mac, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { startErrand, revise, errandTurn, errandQuestion, errandElsewhere, followsBooking, followsErrand, answersPlainly, syncErrandQuestion, errandQuestionKept, resetErrandsForTests, valueInWords, plateOf, ERRAND_SCHEMA, REVISE_SCHEMA, ERRAND_FOLLOW_MS, READ_MOVED, type ErrandDeps } from '../../src/utils/tai/errands/errand';
import { siteNamed, siteAnswered } from '../../src/utils/tai/errands/sites';
import { takesBack, ofTheTrip, speaksOfIt } from '../../src/utils/tai/errands/underWay';
import { plainYes } from '../../src/utils/tai/errands/yes';
import { promisesErrandOrBooking } from '../../src/utils/tai/capabilities/actionState';
import { outcomeLine } from '../../src/utils/tai/errands/booking';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createTurnSpeaker } from '../../src/utils/tai/link/mindEvents';
import { subscribeTurnFloor, turnFloor, resetTurnFloorForTests, DOING_WORDS } from '../../src/utils/tai/floor/turnFloor';
import { setQwenTools, QWEN_TOOLS_KEY } from '../../src/utils/tai/brains/localSeat';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, toolRuleFor, wordedTools, errandWaitsNote, TURN_TOOLS } from '../../src/utils/tai/turn/tools';
import { createTypedRouter } from '../../src/utils/tai/router/router';
import { setArrangementForRun, toolWordingNow } from '../../src/utils/tai/router/intents';
import { withActionTruth, ERRAND_NOT_STARTED } from '../../src/utils/tai/capabilities/actionTruth';
import { noteBookings } from '../../src/utils/tai/standing/needs';
import { resetTurnOriginsForTests } from '../../src/utils/tai/origin/turnOrigin';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { withWebLookup, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
setWebEmbedderForTests(null);
const NOW = new Date(2026, 11, 31, 14).getTime(), realNow = Date.now;
Date.now = () => NOW;

type Reply = Record<string, unknown> | 'throws' | 'hang' | null;
type Site = 'practice' | 'parkrdu';
const read = (o: Record<string, unknown> = {}) => ({ goal: 'Book parking', needs_trip: true, leaves: '', returns: '', place: '', wants_booking: true, plate: '', site: 'practice', lot: '', in_time: '', out_time: '', ...o });
const CONFIRM = { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '', plate: '', site: 'none', lot: '' };
const NOT_ABOUT = { ...CONFIRM, about_errand: false, answer: 'none' };
const YES = { about_booking: true, answer: 'yes' };
const DAYS = 'Leaving January 19th and returning January 21st.';
const LONGER = `${DAYS} Please proceed with booking.`;
const FULL = 'Book parking on the practice site leaving January 19th and coming back January 21st';

const user = (id: string, text = 'x') => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;
const ctx = (conv: string, turn: string, before: string[] = [], routes: any[] = [], signal?: AbortSignal) =>
  ({ turnIndex: before.length + 1, sessionId: conv, currentTurnId: turn, history: before.map(id => user(id)), origin: 'typed', ...(signal ? { signal } : {}), onRoute: (r: unknown) => routes.push(r), onText: () => {} }) as unknown as TaiResponderContext;
const fresh = () => { resetErrandsForTests(); resetTurnOriginsForTests(); };
const tick = () => new Promise<void>(r => setTimeout(r, 0));
const until = async (f: () => boolean) => { for (let i = 0; i < 300 && !f(); i++) await tick(); assert.ok(f(), 'the awaited step never came'); };
const needsPlate = (b: any) => ({ ...b, state: 'needs', needs: ['plate'], digest: `${b.digest}-needs`, control: null });

/** A launcher folder, its real errand store, a stand-in booking service and a stand-in Apple. `first` is the state a start stops in; `hold` keeps the next start open until `release`. */
function launcher() {
  const store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-s7-errand-')), now: () => NOW });
  const apple: Record<'TaiErrand' | 'TaiErrandReply' | 'TaiBookingReply' | 'TaiBookingValues', Reply | ((p: string) => Reply)> = { TaiErrand: read(), TaiErrandReply: CONFIRM, TaiBookingReply: YES, TaiBookingValues: null };
  const all = new Map<string, any>();
  const o = { first: 'asking' as 'asking' | 'needs' | 'throws', hold: false };
  const calls = { start: [] as any[], yes: [] as Array<[string, string]>, stop: [] as string[], stopFor: [] as string[], provide: [] as Array<[string, any]>, get: 0, decide: [] as string[], events: [] as string[] };
  let n = 0, release: ((state?: string) => void) | null = null;
  const put = (b: any) => { all.set(b.id, b); return b; };
  const make = (a: any) => ({ id: `booking-${++n}`, errandId: a.errandId, site: a.site, state: 'asking', siteName: a.site === 'parkrdu' ? 'ParkRDU' : 'the practice site', values: { in: a.in, out: a.out },
    terms: { lot: 'Central', in: a.in, out: a.out, total: '$40.50' }, digest: `digest-${n}-${a.in}-${a.out}`, control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/r', fills: [], needs: [], attempts: 1, createdAt: NOW, updatedAt: NOW });
  const shaped = (b: any) => (o.first === 'needs' ? needsPlate(b) : b);
  const deps: ErrandDeps = {
    now: () => Date.now(), sources: async () => ({ calendar: false, mail: false, spotlight: false, shelf: [] }), calendar: async () => [] as never, mail: async () => [] as never, shelf: async () => [] as never, spotlight: async () => [] as never,
    decide: (async (prompt: string, _i: string, schema: { name: keyof typeof apple }) => { calls.decide.push(schema.name); const r0 = apple[schema.name], r = typeof r0 === 'function' ? r0(prompt) : r0; if (r === 'throws') throw new Error('made-up: Apple is not there'); if (r === 'hang') return new Promise(() => {}); return r; }) as never,
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: never, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
    close: (async (id: string, outcome: string, by: string) => ({ ok: true, errand: store.close(id, outcome, by).errand })) as never,
    ask: (async (id: string, q: never) => { const r = store.ask(id, q); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
    browserOn: () => false,
    booking: {
      start: (async (a: any) => {
        calls.start.push(a); calls.events.push(`start ${a.site} ${a.in} ${a.out}`);
        if (o.first === 'throws') throw Object.assign(new Error('no window'), { code: 'http-503' });
        const b = make(a);
        if (!o.hold) return { ok: true, booking: put(shaped(b)) };
        o.hold = false;
        return new Promise(done => { release = (state?: string) => { release = null; done({ ok: true, booking: put(state === 'stopped' ? { ...b, state: 'stopped' } : shaped(b)) }); }; });
      }) as never,
      yes: (async (id: string, digest: string) => { calls.yes.push([id, digest]); const b = all.get(id); if (digest !== b.digest) throw Object.assign(new Error('other terms'), { code: 'http-409' }); return { ok: true, booking: put({ ...b, state: 'reserved', confirmation: 'PR-0001' }) }; }) as never,
      stop: (async (id: string) => { calls.stop.push(id); calls.events.push(`stop ${id}`); return { ok: true, booking: put({ ...all.get(id), state: 'stopped' }) }; }) as never,
      stopFor: (async (errandId: string, site: Site) => { calls.stopFor.push(`${errandId} ${site}`); calls.events.push(`stopFor ${site}`); release?.('stopped'); return { ok: true }; }) as never,
      get: (async (id: string) => { calls.get++; return { booking: all.get(id) ?? null }; }) as never,
      list: (async () => ({ bookings: [...all.values()] })) as never,
      provide: (async (id: string, values: any) => { calls.provide.push([id, values]); const b = all.get(id); return { ok: true, booking: put({ ...b, state: 'asking', needs: [], digest: `${b.digest}-plate`, terms: { ...b.terms, vehicle: values.plate }, control: { role: 'button', name: 'Reserve' } }) }; }) as never,
      onPhone: (async () => ({ ok: true })) as never,
    },
  };
  return { store, apple, calls, deps, o, all, release: (s?: string) => release?.(s), pending: () => !!release, errand: () => store.list()[0] as any, booking: () => [...all.values()].at(-1) as any };
}
type L = ReturnType<typeof launcher>;

/** The real hybrid brain with the errand hooks as the page wires them, a fake Apple, a fake deep seat and a counted command read. */
function hybrid(w: L) {
  const got = { apple: 0, deep: 0, command: 0, routes: [] as any[], deepCtx: [] as TaiResponderContext[] };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { got.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deep = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { got.deep++; got.deepCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const errand = { follows: (c: TaiResponderContext) => followsBooking(c) || followsErrand(c), question: (c: TaiResponderContext) => errandQuestion(c), elsewhere: (c: TaiResponderContext) => errandElsewhere(c),
    sync: (c: TaiResponderContext) => syncErrandQuestion(c, w.deps), plain: (t: string, c: TaiResponderContext) => answersPlainly(t, c), revise: (t: string, c: TaiResponderContext) => revise(t, c, w.deps),
    turn: (t: string, c: TaiResponderContext) => errandTurn(t, c, w.deps), start: (t: string, c: TaiResponderContext) => startErrand(t, c, w.deps) };
  const route = createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as never,
    facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as never, rules: (async () => ({ rules: [] })) as never, record: () => {} });
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, errand, deepFirstReady: async () => true,
    commandFirst: (async () => { got.command++; return null; }) as never } as never);
  return { got, ready: () => brain.prepare!(new AbortController().signal), ask: (text: string, c: TaiResponderContext) => (brain as unknown as TaiResponder).respond(text, { ...c, onRoute: (r: unknown) => { got.routes.push(r); c.onRoute?.(r as never); } } as TaiResponderContext) };
}

/** Conversation A: she asked him for the days of a booking on `text`'s site. */
async function askedDays(w: L, text = 'Book parking on the practice site', o: Record<string, unknown> = {}) {
  fresh(); w.apple.TaiErrand = read(o);
  const line = await startErrand(text, ctx('A', 'a1'), w.deps); await errandQuestionKept();
  assert.match(line!, /^Which days is it for\?/); assert.equal(w.calls.start.length, 0);
  return line!;
}
/** Conversation A: she stopped at the booking's first moment (`needs`: the plate; else the terms). */
async function stoppedAt(w: L, first: 'asking' | 'needs') {
  fresh(); w.o.first = first; w.apple.TaiErrand = read({ leaves: 'January 19th', returns: 'January 21st' });
  const line = await startErrand(FULL, ctx('A', 'a1'), w.deps); await errandQuestionKept();
  assert.equal(line, outcomeLine(w.booking()));
  return line!;
}

try {
  /* ───────────────────────── 0.1: the site is his word only ───────────────────────── */
  await provesAsync({ ...C, id: 'v69.s7.a01.apples_read_of_the_site_never_replaces_the_one_he_named', sourceRef: 'errands/errand.ts reviseErrand, bookingOf; errands/sites.ts siteNamed' }, async () => {
    for (const first of ['practice', 'parkrdu'] as const) {   // Apple reads either on turn 0: his words name the practice site
      const w = launcher(); await askedDays(w, 'Book parking on the practice site', { site: first });
      assert.equal(w.errand().booking.site, 'practice', `turn 0, Apple said ${first}`);
      w.apple.TaiErrandReply = { ...CONFIRM, site: 'parkrdu' };
      const line = await revise(DAYS, ctx('A', 'a2', ['a1']), w.deps);
      assert.equal(line, outcomeLine(w.booking()));
      assert.equal(w.errand().booking.site, 'practice');
      assert.deepEqual(w.calls.start.map(a => [a.site, a.in, a.out]), [['practice', '2027-01-19', '2027-01-21']], 'opened once, on the site he named');
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.a01.with_no_site_named_she_asks_which_and_takes_none_from_apple', sourceRef: 'errands/errand.ts siteMeant, afterReady, reviseErrand (siteAnswered)' }, async () => {
    for (const [answer, site] of [['The practice one', 'practice'], ['RDU', 'parkrdu']] as const) {
      const w = launcher(); await askedDays(w, 'Book parking for my trip', { site: 'parkrdu' });
      assert.equal(w.errand().booking.site, undefined, 'Apple named ParkRDU; he named none');
      w.apple.TaiErrandReply = { ...CONFIRM, site: 'parkrdu', leaves: 'January 19th', returns: 'January 21st' };
      const which = await revise(DAYS, ctx('A', 'a2', ['a1']), w.deps);
      assert.match(which!, /Where should I book it: ParkRDU, or the practice site on this Mac\?/);
      assert.equal(w.calls.start.length, 0);
      w.apple.TaiErrandReply = NOT_ABOUT;
      assert.equal(answersPlainly(answer, ctx('A', 'a3', ['a1', 'a2'])), true, `${answer}: a plain answer to which site`);
      setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
      try {
        const h = hybrid(w); await h.ready();
        const line = await h.ask(answer, ctx('A', 'a3', ['a1', 'a2']));
        assert.equal(line, outcomeLine(w.booking()), answer);
        assert.deepEqual([h.got.deep, h.got.apple, h.got.command], [0, 0, 0], 'no brain is asked');
      } finally { setArrangementForRun(null); }
      assert.deepEqual(w.calls.start.map(a => a.site), [site], `${answer}: ${site}`);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.a01.first_in_a_date_never_sets_a_site_while_she_asks_for_days', sourceRef: 'errands/errand.ts reviseErrand (`which` only after her which-site question)' }, async () => {
    const w = launcher(); await askedDays(w, 'Book parking for my trip', { site: 'none' });
    w.apple.TaiErrandReply = { ...CONFIRM, site: 'parkrdu', leaves: 'February 1st', returns: 'February 3rd' };
    await revise('Leaving the first of February and returning February 3rd.', ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(w.errand().booking.site, undefined);
    assert.equal(w.calls.start.length, 0, 'no site, so nothing is opened');
  });

  await provesAsync({ ...C, id: 'v69.s7.a01.he_still_switches_the_site_by_naming_it', sourceRef: 'errands/errand.ts reviseErrand, reviseBooking' }, async () => {
    const w = launcher(); await askedDays(w);
    const line = await revise(`Actually use ParkRDU. ${DAYS}`, ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(w.errand().booking.site, 'parkrdu'); assert.deepEqual(w.calls.start.map(a => a.site), ['parkrdu']); assert.equal(line, outcomeLine(w.booking()));
    // At the terms: the practice booking is stopped and ParkRDU is opened; nothing is pressed.
    const t = launcher(); await stoppedAt(t, 'asking');
    t.apple.TaiBookingReply = { about_booking: true, answer: 'change' };
    await revise('Actually use ParkRDU', ctx('A', 'a2', ['a1']), t.deps);
    assert.deepEqual(t.calls.start.map(a => a.site), ['practice', 'parkrdu']); assert.equal(t.calls.stop.length, 1); assert.equal(t.calls.yes.length, 0);
    assert.equal(t.errand().booking.site, 'parkrdu');
  });

  await provesAsync({ ...C, id: 'v69.s7.a01.the_brains_hint_names_a_site_only_when_he_named_none_and_none_is_set', sourceRef: 'errands/errand.ts startErrand (hint)' }, async () => {
    const HINT = 'Book parking on ParkRDU leaving January 19th and coming back January 21st';
    const byPrompt = (own: Reply) => (p: string) => (p === HINT ? read({ site: 'parkrdu', leaves: 'January 19th', returns: 'January 21st' }) : own);
    const nothing = read({ needs_trip: false, wants_booking: false, site: 'none', goal: '' });
    const a = launcher(); fresh(); a.apple.TaiErrand = byPrompt(nothing);
    await startErrand('Yes, do that', ctx('A', 'a1'), a.deps, { hint: HINT });
    assert.equal(a.errand().booking.site, 'parkrdu', 'he named none and none was set: the sentence may');
    const b = launcher(); await askedDays(b);
    b.apple.TaiErrand = byPrompt(nothing);
    await startErrand('Yes, do that', ctx('A', 'a2', ['a1']), b.deps, { hint: HINT });
    assert.equal(b.store.list().length, 1, 'the same errand'); assert.equal(b.errand().booking.site, 'practice', 'a site he chose stays');
    assert.ok(b.calls.start.every(x => x.site === 'practice'));
    const c = launcher(); fresh(); c.apple.TaiErrand = byPrompt(nothing);
    await startErrand('Yes, on the practice site, do that', ctx('A', 'a1'), c.deps, { hint: HINT });
    assert.equal(c.errand().booking.site, 'practice', 'his own word beats the sentence');
  });

  proves({ ...C, id: 'v69.s7.a01.a_site_turned_down_is_not_the_one_named_and_both_schemas_put_none_first', sourceRef: 'errands/sites.ts siteNamed, siteAnswered; errand.ts ERRAND_SCHEMA, REVISE_SCHEMA' }, () => {
    for (const [said, want] of [['the practice site, not ParkRDU', 'practice'], ['ParkRDU instead of the practice site', 'parkrdu'], ['Use ParkRDU rather than the practice page', 'parkrdu'], ['ParkRDU or the practice site', null], ['not ParkRDU', null], ['the practice one', null], ['RDU', null], ['the first of February', null]] as const)
      assert.equal(siteNamed(said), want, said);
    for (const [said, want] of [['the practice one', 'practice'], ['RDU', 'parkrdu'], ['the first one', 'parkrdu'], ['the second one', 'practice'], ['the practice site, not ParkRDU', 'practice']] as const)
      assert.equal(siteAnswered(said), want, said);
    for (const s of [ERRAND_SCHEMA, REVISE_SCHEMA]) assert.deepEqual((s.fields.find(f => f.name === 'site') as { choices: string[] }).choices, ['none', 'parkrdu', 'practice'], s.name);
  });

  /* ───────────────────────── 0.2: a detail she asked for ───────────────────────── */
  proves({ ...C, id: 'v69.s7.a02.value_in_words_takes_a_detail_said_alone_and_nothing_else', sourceRef: 'errands/errand.ts valueInWords' }, () => {
    for (const [said, want] of [['123 DMO.', '123 DMO'], ["It's 123 DMO", '123 DMO'], ['it is 123 dmo', '123 DMO'], ['My plate is DEMO-123.', 'DEMO-123'], ['Plate: XYZ 99, please', 'XYZ 99'], ['ok, 123 DMO boss', '123 DMO'], ['A B C 1 2 3', 'A B C 1 2 3']] as const)
      assert.equal(valueInWords('plate', said), want, said);
    for (const said of ['January 12th', '6 pm', 'no', 'stop', 'hello', 'in 5 min', 'Go ahead', 'Cancel it', "What's that for?", '123 DMO?', 'Tell me a joke', 'thanks'])
      assert.equal(valueInWords('plate', said), null, said);
    assert.equal(valueInWords('inTime', 'at 6 pm'), '18:00'); assert.equal(valueInWords('outTime', '9:30 pm'), '21:30');
    assert.equal(valueInWords('inTime', 'tomorrow sometime'), null);
    assert.equal(valueInWords('email', "It's pixel@example.com"), 'pixel@example.com'); assert.equal(valueInWords('email', 'pixel at example'), null);
    assert.equal(valueInWords('phone', 'my phone number is 919 555 0100'), '919 555 0100'); assert.equal(valueInWords('phone', '12345'), null);
    assert.equal(valueInWords('lot', 'Central'), null, 'a lot could be any word'); assert.equal(valueInWords('name', 'Pixel Person'), null);
    assert.equal(plateOf('123 dmo'), '123 DMO');
    // Letters alone could be any word: a plate only when he says it right after she asked for it.
    assert.equal(valueInWords('plate', 'ABC'), null); assert.equal(valueInWords('plate', 'ABC', true), 'ABC');
  });

  await provesAsync({ ...C, id: 'v69.s7.a02.his_plate_goes_to_the_booking_through_the_hybrid_brain_with_no_brain_and_no_model', sourceRef: 'brains/hybridBrain.ts errands.plain → revise; errands/errand.ts answersPlainly, reviseBooking (valuesInWords)' }, async () => {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    try {
      for (const reply of [null, 'hang', { about_booking: false }] as const) {
        const w = launcher(), line = await stoppedAt(w, 'needs');
        assert.equal(line, 'To go on with the practice site I need the licence plate. What is it?');
        const h = hybrid(w); await h.ready(); w.apple.TaiBookingValues = reply as Reply;
        assert.equal(answersPlainly('123 DMO.', ctx('A', 'a2', ['a1'])), true);
        const out = await h.ask('123 DMO.', ctx('A', 'a2', ['a1']));
        assert.equal(out, outcomeLine(w.booking()), 'the exact terms of the next state'); assert.match(out, /Shall I press Reserve\?$/);
        assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }]);
        assert.deepEqual([h.got.deep, h.got.apple, h.got.command, w.calls.yes.length], [0, 0, 0, 0]);
        assert.ok(!w.calls.decide.includes('TaiBookingValues'), 'no model was asked for a detail said alone');
      }
    } finally { setArrangementForRun(null); }
  });

  await provesAsync({ ...C, id: 'v69.s7.a02.a_question_or_other_talk_gives_no_detail', sourceRef: 'errands/errand.ts answersPlainly, reviseBooking (values, not about it)' }, async () => {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    try {
      for (const said of ["What's that for?", 'Tell me a joke']) {
        const w = launcher(); await stoppedAt(w, 'needs');
        const h = hybrid(w); await h.ready(); w.apple.TaiBookingValues = { about_booking: false, stop: false, plate: '' };
        const out = await h.ask(said, ctx('A', 'a2', ['a1']));
        assert.equal(out, 'Deep answers.', said); assert.equal(w.calls.provide.length, 0); assert.equal(w.calls.stop.length, 0);
        assert.equal(h.got.deepCtx[0]!.errandQuestion, outcomeLine(w.booking()), 'and her question still waits');
      }
    } finally { setArrangementForRun(null); }
  });

  await provesAsync({ ...C, id: 'v69.s7.a02.in_a_new_conversation_within_ten_minutes_the_plate_alone_is_still_taken', sourceRef: 'errands/errand.ts answersPlainly, revise (waitsElsewhere)' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs'); fresh();
    await syncErrandQuestion(ctx('B', 'b1'), w.deps);
    assert.equal(answersPlainly('123 DMO', ctx('B', 'b1')), true);
    const line = await revise('123 DMO', ctx('B', 'b1'), w.deps);
    assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }]); assert.equal(line, outcomeLine(w.booking())); assert.equal(w.calls.yes.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.a02.go_ahead_asks_for_the_plate_again_and_cancel_stops', sourceRef: 'errands/errand.ts reviseBooking (values: bare yes, call off)' }, async () => {
    const w = launcher(), line = await stoppedAt(w, 'needs');
    assert.equal(await revise('Go ahead', ctx('A', 'a2', ['a1']), w.deps), line, 'the same question, by LocAI');
    assert.equal(w.calls.provide.length, 0); assert.equal(w.calls.stop.length, 0);
    assert.equal(errandQuestion(ctx('A', 'a3', ['a1', 'a2'])), line, 'and it still waits');
    assert.equal(await revise('Cancel it', ctx('A', 'a3', ['a1', 'a2']), w.deps), 'Okay, I stopped there. Nothing more was pressed.');
    assert.equal(w.calls.stop.length, 1); assert.equal(w.calls.provide.length, 0); assert.equal(w.booking().state, 'stopped');
  });

  /* ───────────────────────── 0.3: a message that grows while the browser opens ───────────────────────── */
  await provesAsync({ ...C, id: 'v69.s7.a03.the_longer_message_joins_the_browser_already_opening_and_the_terms_count_as_read', sourceRef: 'errands/errand.ts carry, joined, underWay, addedTo' }, async () => {
    const w2 = launcher(); await askedDays(w2);
    const ac = new AbortController(); w2.o.hold = true;
    const one = errandTurn(DAYS, ctx('A', 'a2', ['a1'], [], ac.signal), w2.deps);
    await until(() => w2.pending()); ac.abort();
    assert.equal(errandQuestion(ctx('A', 'a2', ['a1'])), null, 'what she asked is answered and being done');
    await syncErrandQuestion(ctx('A', 'a2', ['a1']), w2.deps);
    const two = errandTurn(LONGER, ctx('A', 'a2', ['a1']), w2.deps);
    await tick(); w2.release();
    assert.equal(await one, '', 'the run he spoke on from says nothing');
    assert.equal(await two, outcomeLine(w2.booking()));
    assert.equal(w2.calls.start.length, 1); assert.equal(w2.calls.stop.length + w2.calls.stopFor.length, 0);
    await errandQuestionKept();
    await revise('Yes', ctx('A', 'a3', ['a1', 'a2']), w2.deps);
    assert.deepEqual(w2.calls.yes, [[w2.booking().id, w2.booking().digest]], 'his yes presses the digest she read');
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.the_same_through_the_hybrid_brain_asks_no_brain', sourceRef: 'brains/hybridBrain.ts errands.plain; errands/errand.ts answersPlainly (underWay)' }, async () => {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    try {
      const w = launcher(); await askedDays(w); const h = hybrid(w); await h.ready();
      const ac = new AbortController(); w.o.hold = true;
      const one = h.ask(DAYS, ctx('A', 'a2', ['a1'], [], ac.signal)).catch(() => '');
      await until(() => w.pending()); ac.abort();
      const two = h.ask(LONGER, ctx('A', 'a2', ['a1']));
      await tick(); w.release();
      await one;
      assert.equal(await two, outcomeLine(w.booking()));
      assert.deepEqual([w.calls.start.length, w.calls.stop.length + w.calls.stopFor.length, h.got.deep, h.got.apple, h.got.command], [1, 0, 0, 0, 0]);
    } finally { setArrangementForRun(null); }
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.it_joins_also_when_the_start_had_already_finished', sourceRef: 'errands/errand.ts underWay (60 s for his own turn), joined (booking/get)' }, async () => {
    const w = launcher(); await askedDays(w);
    const ac = new AbortController();
    await errandTurn(DAYS, ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
    ac.abort(); await errandQuestionKept();
    const two = await errandTurn(LONGER, ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(two, outcomeLine(w.booking()));
    assert.equal(w.calls.start.length, 1); assert.equal(w.calls.stop.length + w.calls.stopFor.length, 0); assert.equal(w.calls.yes.length, 0);
    await revise('Yes', ctx('A', 'a3', ['a1', 'a2']), w.deps);
    assert.deepEqual(w.calls.yes, [[w.booking().id, w.booking().digest]]);
  });

  /** The first run is held at its start; `longer` arrives on the same turn. */
  async function grown(longer: string, o: { first?: 'needs' } = {}) {
    const w = launcher(); await askedDays(w); if (o.first) w.o.first = o.first;
    const ac = new AbortController(); w.o.hold = true;
    const one = errandTurn(DAYS, ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
    await until(() => w.pending()); ac.abort();
    const routes: any[] = [];
    const two = errandTurn(longer, ctx('A', 'a2', ['a1'], routes), w.deps);
    await tick();
    return { w, one, two, routes };
  }

  await provesAsync({ ...C, id: 'v69.s7.a03.another_day_in_the_rest_stops_the_first_and_opens_again_with_the_new_days', sourceRef: 'errands/errand.ts joined (moves), withChange; standing/client.ts bookingStopFor' }, async () => {
    const { w, one, two } = await grown(`${DAYS} No, coming back January 23rd.`);
    const line = await two; assert.equal(await one, '');
    assert.equal(line, outcomeLine(w.booking()));
    assert.deepEqual(w.calls.events.filter(e => !e.startsWith('stop booking')), ['start practice 2027-01-19 2027-01-21', 'stopFor practice', 'start practice 2027-01-19 2027-01-23'], 'stopped first, then the new days on the same site');
    assert.equal(w.calls.yes.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.calling_it_off_in_the_rest_stops_and_presses_and_starts_nothing', sourceRef: 'errands/errand.ts joined (off)' }, async () => {
    const { w, one, two } = await grown(`${DAYS} Actually cancel that.`);
    assert.equal(await two, 'Okay, I stopped there. Nothing was pressed.'); assert.equal(await one, '');
    assert.equal(w.calls.start.length, 1); assert.equal(w.calls.stopFor.length, 1); assert.equal(w.calls.yes.length, 0); assert.equal(w.calls.provide.length, 0);
    assert.equal(w.booking().state, 'stopped');
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.a_plate_said_in_the_rest_is_given_when_the_booking_then_needs_one', sourceRef: 'errands/errand.ts joined (plateNamed)' }, async () => {
    const { w, one, two } = await grown(`${DAYS} My plate is 123 DMO.`, { first: 'needs' });
    w.release();
    assert.equal(await two, outcomeLine(w.booking())); assert.equal(await one, '');
    assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }]);
    assert.equal(w.calls.start.length, 1); assert.equal(w.calls.stopFor.length, 0); assert.equal(w.calls.yes.length, 0);
  });

  /** A page reload: nothing remembered, and the launcher keeps no question. */
  async function reloaded(w: L) { await errandQuestionKept(); w.store.ask(w.errand().id, null); fresh(); assert.equal(w.errand().question, undefined); }

  await provesAsync({ ...C, id: 'v69.s7.a03.a_ready_errand_left_at_the_terms_waits_again_and_a_yes_reads_before_it_presses', sourceRef: 'errands/errand.ts syncErrandQuestion, recover' }, async () => {
    const w = launcher(); await stoppedAt(w, 'asking'); await reloaded(w);
    await syncErrandQuestion(ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(errandQuestion(ctx('A', 'a2', ['a1'])), outcomeLine(w.booking()));
    const gets = w.calls.get, line = await revise('Yes', ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(line, `${READ_MOVED}${outcomeLine(w.booking())}`); assert.ok(w.calls.get > gets, 'read again first'); assert.equal(w.calls.yes.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.a_ready_errand_left_at_the_plate_waits_again_and_takes_it', sourceRef: 'errands/errand.ts recover' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs'); await reloaded(w);
    await syncErrandQuestion(ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(answersPlainly('123 DMO', ctx('A', 'a2', ['a1'])), true);
    await revise('123 DMO', ctx('A', 'a2', ['a1']), w.deps);
    assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }]); assert.equal(w.calls.yes.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.a_ready_errand_with_a_site_and_no_booking_waits_again', sourceRef: 'errands/errand.ts recover (no booking)' }, async () => {
    const w = launcher(); fresh(); w.o.first = 'throws'; w.apple.TaiErrand = read({ leaves: 'January 19th', returns: 'January 21st' });
    await startErrand(FULL, ctx('A', 'a1'), w.deps);
    assert.equal(w.errand().state, 'ready'); assert.equal(w.all.size, 0); await reloaded(w);
    w.o.first = 'asking';
    await syncErrandQuestion(ctx('A', 'a2', ['a1']), w.deps);
    assert.match(errandQuestion(ctx('A', 'a2', ['a1']))!, /^Shall I go on to the practice site with it/);
    const line = await revise('Yes', ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(w.calls.start.length, 2); assert.equal(line, outcomeLine(w.booking())); assert.equal(w.calls.yes.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.a03.an_errand_older_than_ten_minutes_does_not_wait_again', sourceRef: 'errands/errand.ts recover (ERRAND_FOLLOW_MS)' }, async () => {
    for (const first of ['asking', 'needs'] as const) {
      const w = launcher(); await stoppedAt(w, first); await reloaded(w);
      Date.now = () => NOW + ERRAND_FOLLOW_MS + 1;
      try {
        await syncErrandQuestion(ctx('A', 'a2', ['a1']), w.deps);
        assert.equal(errandQuestion(ctx('A', 'a2', ['a1'])), null); assert.equal(errandElsewhere(ctx('B', 'b1')), null);
      } finally { Date.now = () => NOW; }
    }
  });

  /* ───────────────────────── 0.4: a booking she only promised ───────────────────────── */
  type Patch = Record<string, unknown>;
  const past = (words: string, route: Patch) => [user('h-u'), { id: 'h-a', role: 'assistant', generatedText: words, heardText: words, status: 'final', startedAt: 1, updatedAt: 1, route } as unknown as TaiTurnV1];
  let gn = 0;
  async function said(o: { words: string; text: string; history?: TaiTurnV1[]; routes?: Patch[]; stream: boolean }) {
    const shown: string[] = [], routes: Patch[] = [];
    const inner = { source: 'qwen-local', label: 'stub', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => {
      if (o.stream) for (const p of o.words.match(/[\s\S]{1,7}/g) ?? []) c.onText?.(p);
      await tick(); for (const r of o.routes ?? []) c.onRoute?.(r as never);
      return o.words;
    } } as unknown as TaiResponder;
    const out = await withActionTruth(inner).respond(o.text, { turnIndex: 1, sessionId: 'gc', currentTurnId: `s7-${++gn}`, history: o.history ?? [], onText: (t: string) => { shown.push(t); }, onRoute: (r: unknown) => routes.push(r as Patch) } as unknown as TaiResponderContext);
    return { out, shown: o.stream || shown.length ? shown.join('') : out, routes };
  }
  const NEEDS_HISTORY = past('To go on with the practice site I need the licence plate. What is it?', { errand: { id: 'e1', state: 'ready' }, booking: { id: 'b1', state: 'needs' } });
  const PROMISES = [
    { words: "Got it, 123 DMO. I'll book the parking for you from January 12th to 14th.", text: '123 DMO.', history: NEEDS_HISTORY, want: `Got it, 123 DMO. ${ERRAND_NOT_STARTED}` },
    { words: "Got it, boss. I'll book parking at the practice site for your trip from January 19th to January 21st.", text: 'Please proceed with booking.', history: [], want: `Got it, boss. ${ERRAND_NOT_STARTED}` },
  ];

  await provesAsync({ ...C, id: 'v69.s7.a04.a_promised_booking_with_no_errand_is_replaced_once_streamed_and_whole', sourceRef: 'capabilities/actionTruth.ts guard (promised); actionState.ts promisesErrandOrBooking' }, async () => {
    noteBookings([]);
    for (const p of PROMISES) for (const stream of [true, false]) {
      const r = await said({ ...p, stream });
      assert.equal(r.out, p.want, `streamed=${stream}: ${r.out}`); assert.equal(r.shown, r.out);
      const claims = r.routes.filter(x => x.errandClaim === 'replaced');
      assert.equal(claims.length, 1); assert.equal(claims[0]!.actRan, false);
      const twice = await said({ ...p, words: `${p.words} I'll get that booked.`, stream });
      assert.equal(twice.out.split(ERRAND_NOT_STARTED).length - 1, 1, `once: ${twice.out}`);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.a04.a_promise_stands_with_an_errand_or_where_he_asked_for_no_booking', sourceRef: 'capabilities/actionTruth.ts (errand, books.now)' }, async () => {
    for (const stream of [true, false]) {
      for (const p of PROMISES) { const r = await said({ ...p, routes: [{ errand: { id: 'e1', state: 'asking' } }], stream }); assert.equal(r.out, p.words, `with an errand: ${r.out}`); }
      for (const words of ["I'll book a quiet hour for mixing when you like.", PROMISES[1]!.words]) {
        const r = await said({ words, text: 'Tell me something nice.', stream });
        assert.equal(r.out, words, `he asked for none: ${r.out}`); assert.ok(!r.routes.some(x => x.errandClaim));
      }
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.a04.a_look_at_the_status_stands_only_when_a_look_ran', sourceRef: 'capabilities/actionTruth.ts (promised looks, didSomething)' }, async () => {
    const words = 'Let me check the status of the parking booking.';
    for (const stream of [true, false]) {
      const no = await said({ words, text: 'Please proceed with booking.', stream });
      assert.equal(no.out, ERRAND_NOT_STARTED, no.out);
      const yes = await said({ words, text: 'Please proceed with booking.', routes: [{ deepTool: { called: ['look_up'], ran: 'look_up' } }], stream });
      assert.equal(yes.out, words, yes.out);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.a04.questions_offers_conditions_and_denials_stand', sourceRef: 'capabilities/actionState.ts promisesErrandOrBooking' }, async () => {
    for (const words of ["Shall I book the parking for you?", "Once you tell me the days, I'll book the parking.", "If you like, I'll book the parking.", "I won't book the parking without your plate.", "I can book the parking for you."]) {
      for (const stream of [true, false]) { const r = await said({ words, text: 'Please proceed with booking.', stream }); assert.equal(r.out, words, `streamed=${stream}: ${r.out}`); }
    }
  });

  /* ───────────────────────── review fixes: his words while a step is being carried out ───────────────────────── */
  /** A booking stand-in whose `yes` and `provide` stay pending until the test lets them go (`start` does with `o.hold`), with every call in order. A stop answers a waiting one as stopped, unless the press had gone through. */
  function pendingBooking(w: L) {
    const p = { finish: null as null | ((state?: string) => void), waiting: () => !!p.finish };
    const b0 = w.deps.booking!;
    const put = (b: any) => { w.all.set(b.id, b); return b; };
    const hold = (id: string, then: (b: any) => any) => new Promise(done => { p.finish = (state?: string) => { p.finish = null; const b = w.all.get(id); done({ ok: true, booking: put(state ? { ...b, state } : b.state === 'stopped' ? b : then(b)) }); }; });
    b0.yes = (async (id: string, digest: string) => { w.calls.yes.push([id, digest]); w.calls.events.push(`yes ${id}`); return hold(id, b => ({ ...b, state: 'reserved', confirmation: 'PR-0001' })); }) as never;
    b0.provide = (async (id: string, values: any) => { w.calls.provide.push([id, values]); w.calls.events.push(`provide ${id}`); return hold(id, b => ({ ...b, state: 'asking', needs: [], digest: `${b.digest}-plate`, control: { role: 'button', name: 'Reserve' } })); }) as never;
    b0.stop = (async (id: string) => { w.calls.stop.push(id); w.calls.events.push(`stop ${id}`); const b = w.all.get(id); return { ok: true, booking: b.state === 'reserved' ? b : put({ ...b, state: 'stopped' }) }; }) as never;
    return p;
  }
  /** His yes is being carried out on turn a2. */
  async function pressing() {
    const w = launcher(); await stoppedAt(w, 'asking'); const p = pendingBooking(w), ac = new AbortController();
    const one = revise('Yes.', ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
    await until(() => p.waiting()); w.calls.events.length = 0;
    return { w, p, ac, one };
  }
  /** What he says next, on the same turn grown longer (`grownTurn`) or as a new message; the held step is let go once she has acted on it. */
  async function thenSays(x: Awaited<ReturnType<typeof pressing>>, said: string, grownTurn: boolean, state?: string) {
    if (grownTurn) x.ac.abort();
    const two = revise(said, grownTurn ? ctx('A', 'a2', ['a1']) : ctx('A', 'a3', ['a1', 'a2']), x.w.deps);
    for (let i = 0; i < 20; i++) await tick();
    x.p.finish?.(state);
    const line = await two, first = await x.one;
    assert.equal(first, '', 'the run he spoke on from says nothing');
    return line!;
  }

  await provesAsync({ ...C, id: 'v69.s7.r.his_yes_grown_into_more_than_a_yes_stops_before_anything_else', sourceRef: 'errands/errand.ts joined (beyond, moves, holdsOn)' }, async () => {
    for (const said of ['Yes. No, wait.', 'Yes. Hold on, not yet.', 'Yes. Actually make it January 23rd.', 'Yes. But on ParkRDU.', 'Yes. Make sure it is covered.']) {
      const x = await pressing(), line = await thenSays(x, said, true);
      assert.match(x.w.calls.events[0] ?? '', /^stop /, `${said}: ${x.w.calls.events.join(' | ')}`);
      assert.ok(!/reserved/i.test(line), `${said}: ${line}`);
      assert.equal(x.w.calls.yes.length, 1, `${said}: nothing is pressed again`);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_new_no_wait_or_other_day_stops_the_press_too', sourceRef: 'errands/errand.ts joined, speaksOfIt' }, async () => {
    for (const said of ['No.', 'Wait.', 'Actually make it January 23rd.']) {
      const x = await pressing(), line = await thenSays(x, said, false);
      assert.match(x.w.calls.events[0] ?? '', /^stop /, `${said}: ${x.w.calls.events.join(' | ')}`);
      assert.ok(!/reserved/i.test(line), `${said}: ${line}`);
      assert.equal(x.w.calls.yes.length, 1, said);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_plain_rest_stops_nothing_and_hears_how_it_went', sourceRef: 'errands/errand.ts joined (beyond, yes.ts plainYes)' }, async () => {
    for (const said of ['Yes. Please go ahead.', 'Yes. Thank you.']) {
      const x = await pressing(), line = await thenSays(x, said, true);
      assert.equal(x.w.calls.stop.length + x.w.calls.stopFor.length, 0, said);
      assert.equal(x.w.booking().state, 'reserved'); assert.equal(line, outcomeLine(x.w.booking()), said); assert.equal(x.w.calls.yes.length, 1);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_press_that_had_gone_through_is_told_as_reserved', sourceRef: 'errands/errand.ts joined (made)' }, async () => {
    for (const said of ['Yes. No, wait.', 'Yes. Make sure it is covered.']) {
      const x = await pressing(); x.w.all.set(x.w.booking().id, { ...x.w.booking(), state: 'reserved', confirmation: 'PR-0001' });   // the button was pressed; only the answer is still on its way
      const line = await thenSays(x, said, true);
      assert.equal(x.w.booking().state, 'reserved');
      assert.equal(line, `That had gone through before I could stop it, for Tuesday, January 19, 2027 to Thursday, January 21, 2027. ${outcomeLine(x.w.booking())}`, said); assert.match(line, /Reserved for/);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.after_more_than_a_yes_she_asks_to_go_again_and_a_yes_to_that_never_presses', sourceRef: 'errands/errand.ts joined (beyond), reviseErrand' }, async () => {
    const x = await pressing(), line = await thenSays(x, 'Yes. Make sure it is covered.', true);
    assert.match(line, /Shall I go to the practice site with it again\?$/);
    await errandQuestionKept();
    const again = await revise('Yes', ctx('A', 'a3', ['a1', 'a2']), x.w.deps);
    assert.equal(x.w.calls.start.length, 2, 'the site is opened again'); assert.equal(x.w.calls.yes.length, 1, 'and nothing is pressed by that yes');
    assert.equal(again, outcomeLine(x.w.booking()));
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_new_return_day_with_the_plate_stops_and_starts_with_that_day', sourceRef: 'errands/errand.ts joined (moves), reviseBooking (step)' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs'); const p = pendingBooking(w), ac = new AbortController();
    const one = revise('123 DMO.', ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
    await until(() => p.waiting()); ac.abort(); w.calls.events.length = 0;
    const two = revise('123 DMO. Actually, returning January 23rd.', ctx('A', 'a2', ['a1']), w.deps);
    for (let i = 0; i < 20; i++) await tick(); p.finish?.();
    await two; assert.equal(await one, '');
    assert.match(w.calls.events[0] ?? '', /^stop /, w.calls.events.join(' | '));
    assert.deepEqual(w.calls.start.map(a => [a.in, a.out]).at(-1), ['2027-01-19', '2027-01-23']); assert.equal(w.calls.yes.length, 0);
  });

  /* ───────────────────────── review fixes: which site, and what a plate is ───────────────────────── */
  async function askedWhich() {
    const w = launcher(); await askedDays(w, 'Book parking for my trip', { site: 'none' });
    w.apple.TaiErrandReply = { ...CONFIRM, leaves: 'January 19th', returns: 'January 21st' };
    assert.match((await revise(DAYS, ctx('A', 'a2', ['a1']), w.deps))!, /ParkRDU, or the practice site on this Mac\?/);
    await errandQuestionKept(); return w;
  }

  await provesAsync({ ...C, id: 'v69.s7.r.talk_that_only_sounds_like_a_site_names_none', sourceRef: 'errands/sites.ts siteAnswered (CHOSEN); errand.ts reviseErrand' }, async () => {
    for (const said of ['Give me a second.', 'Actually, leaving on February first and returning February third.', "I'm at the airport, hang on.", 'Let me test the microphone.']) {
      assert.equal(siteAnswered(said), null, said);
      const w = await askedWhich();
      w.apple.TaiErrandReply = { ...CONFIRM, site: 'parkrdu', ...(/February/.test(said) ? { answer: 'change', leaves: 'February 1st', returns: 'February 3rd' } : {}) };
      await revise(said, ctx('A', 'a3', ['a1', 'a2']), w.deps);
      assert.equal(w.errand().booking.site, undefined, said); assert.equal(w.calls.start.length, 0, said);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_short_name_said_as_the_whole_answer_names_the_site', sourceRef: 'errands/sites.ts siteAnswered (CHOSEN)' }, async () => {
    for (const [said, site] of [['The second one.', 'practice'], ['practice', 'practice'], ['First.', 'parkrdu'], ['the airport one', 'parkrdu'], ["I'll take the first one", 'parkrdu']] as const) {
      assert.equal(siteAnswered(said), site, said);
      const w = await askedWhich(); w.apple.TaiErrandReply = NOT_ABOUT;
      await revise(said, ctx('A', 'a3', ['a1', 'a2']), w.deps);
      assert.deepEqual(w.calls.start.map(a => a.site), [site], said);
    }
  });

  /** She waits for a plate; he says `said` on the next turn, a later one, or in another conversation. */
  async function plateWait(said: string, where: 'next' | 'later' | 'elsewhere', reply: Reply) {
    const w = launcher(); await stoppedAt(w, 'needs'); w.apple.TaiBookingValues = reply;
    let c = ctx('A', 'a2', ['a1']);
    if (where === 'later') c = ctx('A', 'a4', ['a1', 'a2', 'a3']);
    if (where === 'elsewhere') { await errandQuestionKept(); fresh(); await syncErrandQuestion(ctx('B', 'b1'), w.deps); c = ctx('B', 'b1'); }
    await revise(said, c, w.deps);
    return w;
  }

  await provesAsync({ ...C, id: 'v69.s7.r.other_talk_with_a_number_is_never_the_plate_by_itself', sourceRef: 'errands/errand.ts valueInWords, answersPlainly, reviseBooking (valuesInWords, saidNext)' }, async () => {
    const given: string[] = [];
    for (const said of ['Volume 50.', 'June 14.', 'Play U2.', 'Timer 10.', 'Room 12.', 'NBA.', '2 people']) for (const where of ['next', 'later', 'elsewhere'] as const) for (const reply of [null, { about_booking: false, stop: false, plate: '' }]) {
      if (said === 'NBA.' && where === 'next' && !reply) continue;   // the one reading it has: letters alone, all capitals, his very next words to "What is it?", and no answer from Apple: a plate of his own (below)
      const w = await plateWait(said, where, reply);
      if (w.calls.provide.length) given.push(`${said} (${where}, Apple ${reply ? 'says not about it' : 'silent'}): ${JSON.stringify(w.calls.provide[0]![1])}`);
    }
    assert.deepEqual(given, []);
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_plate_by_its_shape_is_still_taken', sourceRef: 'errands/errand.ts valueInWords (next)' }, async () => {
    for (const where of ['next', 'later', 'elsewhere'] as const) {
      const w = await plateWait('123 DMO.', where, null);
      assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }], where); assert.ok(!w.calls.decide.includes('TaiBookingValues'), where);
    }
    assert.deepEqual((await plateWait('LOCAI.', 'next', null)).calls.provide.map(x => x[1]), [{ plate: 'LOCAI' }], 'a plate of letters alone, right after her question');
    for (const reply of [null, 'throws'] as const) {
      const w = await plateWait('123 dmo', 'next', reply);
      assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }], String(reply));
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.with_a_plate_and_a_phone_needed_a_bare_number_is_apples_to_read', sourceRef: 'errands/errand.ts valuesInWords, reviseBooking (values)' }, async () => {
    const two = async (reply: Reply) => {
      const w = launcher(); fresh(); w.apple.TaiErrand = read({ leaves: 'January 19th', returns: 'January 21st' }); w.o.first = 'needs';
      const start = w.deps.booking!.start;
      w.deps.booking!.start = (async (a: any) => { const r: any = await start(a); const b = { ...r.booking, needs: ['plate', 'phone'] }; w.all.set(b.id, b); return { ok: true, booking: b }; }) as never;
      await startErrand(FULL, ctx('A', 'a1'), w.deps); await errandQuestionKept(); w.apple.TaiBookingValues = reply;
      await revise('555 1234', ctx('A', 'a2', ['a1']), w.deps); return w;
    };
    const silent = await two(null), read_ = await two({ about_booking: true, stop: false, plate: '555 1234', phone: '' });
    assert.deepEqual({ byItself: silent.calls.provide.map(x => x[1]), asAppleReadIt: read_.calls.provide.map(x => x[1]) }, { byItself: [], asAppleReadIt: [{ plate: '555 1234' }] }, 'given as neither by the words alone, and Apple\u2019s read is used as it is');
  });

  /* ───────────────────────── review fixes: while her browser opens ───────────────────────── */
  await provesAsync({ ...C, id: 'v69.s7.r.a_message_about_something_else_is_not_the_errands', sourceRef: 'errands/errand.ts speaksOfIt, joined' }, async () => {
    for (const said of ['Remind me to call mom tomorrow.', 'What do I have on my calendar on Friday']) {
      const w = launcher(); await askedDays(w); w.o.hold = true;
      const one = errandTurn(DAYS, ctx('A', 'a2', ['a1']), w.deps);
      await until(() => w.pending()); w.apple.TaiErrandReply = NOT_ABOUT;
      assert.equal(answersPlainly(said, ctx('A', 'a3', ['a1', 'a2'])), false, said);
      assert.equal(await revise(said, ctx('A', 'a3', ['a1', 'a2']), w.deps), null, said);
      assert.equal(w.calls.stop.length + w.calls.stopFor.length, 0, said);
      w.release(); assert.equal(await one, outcomeLine(w.booking()), 'and the first is still told');
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.dont_forget_my_plate_stops_nothing_and_gives_it', sourceRef: 'errands/errand.ts callsOff, joined (plateNamed)' }, async () => {
    const { w, one, two } = await grown(`${DAYS} And don't forget my plate is 123 DMO.`, { first: 'needs' });
    w.release();
    assert.equal(await two, outcomeLine(w.booking())); assert.equal(await one, '');
    assert.equal(w.calls.stop.length + w.calls.stopFor.length, 0); assert.deepEqual(w.calls.provide.map(x => x[1]), [{ plate: '123 DMO' }]);
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_question_after_the_plate_gives_the_terms_and_says_he_asked_it', sourceRef: 'errands/errand.ts joined (also)' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs'); const p = pendingBooking(w), ac = new AbortController();
    const one = revise('123 DMO.', ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
    await until(() => p.waiting()); ac.abort();
    const two = revise('123 DMO. Oh, and what is the weather there?', ctx('A', 'a2', ['a1']), w.deps);
    for (let i = 0; i < 20; i++) await tick(); p.finish?.();
    const line = (await two)!; assert.equal(await one, '');
    assert.ok(line.startsWith(outcomeLine(w.booking())), line); assert.match(line, /You also asked “Oh, and what is the weather there\?”/);
    assert.equal(w.calls.stop.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.r.with_the_default_routes_a_stop_is_posted_while_the_start_is_still_pending', sourceRef: 'errands/errand.ts bookingRoutes (stopFor); standing/client.ts bookingStopFor' }, async () => {
    const w = launcher(); await askedDays(w);
    const posted: Array<[string, any]> = [];
    let answer: (() => void) | null = null, startAnswered = false;
    const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
    const booking = (o: any) => ({ id: 'booking-1', errandId: w.errand().id, site: 'practice', siteName: 'the practice site', state: 'stopped', values: {}, terms: {}, digest: 'd', needs: [], fills: [], control: null, createdAt: NOW, updatedAt: NOW, ...o });
    setStandingTransportForTests((async (path: string, init?: RequestInit) => {
      const at = String(path).replace('/launcher/tai/standing/', ''), body = init?.body ? JSON.parse(String(init.body)) : undefined;
      posted.push([at, body]);
      if (at === 'booking/start') return new Promise<Response>(done => { answer = () => { startAnswered = true; done(json({ ok: true, booking: booking({}) })); }; });
      if (at === 'booking/stop') return json({ ok: true, booking: booking({}) });
      return json(at === 'bookings' ? { bookings: [] } : { booking: null });
    }) as never);
    try {
      const deps: ErrandDeps = { ...w.deps, booking: undefined };
      const one = errandTurn(DAYS, ctx('A', 'a2', ['a1']), deps);
      await until(() => !!answer);
      const two = revise('Stop.', ctx('A', 'a3', ['a1', 'a2']), deps);
      await until(() => posted.some(x => x[0] === 'booking/stop'));
      assert.equal(startAnswered, false, 'posted before the start had answered');
      assert.deepEqual(posted.find(x => x[0] === 'booking/stop')![1], { errandId: w.errand().id, site: 'practice' });
      (answer as unknown as () => void)();
      assert.match((await two)!, /^Okay, I stopped there\./); await one;
    } finally { setStandingTransportForTests(null); }
  });

  /* ───────────────────────── review fixes: what she promises ───────────────────────── */
  await provesAsync({ ...C, id: 'v69.s7.r.ill_take_care_of_that_stands_for_the_timer_she_set', sourceRef: 'capabilities/actionState.ts promisesErrandOrBooking (that); actionTruth.ts' }, async () => {
    noteBookings([]);
    const made = { macCommand: { outcome: 'done', steps: [{ cmd: { kind: 'set_timer' }, outcome: 'done' }] } };
    for (const stream of [true, false]) {
      const r = await said({ words: "I'll take care of that.", text: 'Set a timer for ten minutes.', history: NEEDS_HISTORY, routes: [made], stream });
      assert.equal(r.out, "I'll take care of that.", `streamed=${stream}: ${r.out}`);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r.each_way_of_promising_the_booking_is_replaced_when_nothing_ran', sourceRef: 'capabilities/actionState.ts SHE_PROMISES' }, async () => {
    noteBookings([]);
    const stood: string[] = [];
    for (const words of ['Booking it now.', 'Booking your parking now.', "I'll use 123 DMO for the booking.", "I'll submit it with that plate.", "I'll add the plate to your booking and finish it.", 'Your parking will be booked shortly.', 'Consider it booked.']) for (const stream of [true, false]) {
      const r = await said({ words, text: '123 DMO.', history: NEEDS_HISTORY, stream });
      if (r.out !== ERRAND_NOT_STARTED || r.shown !== r.out) stood.push(`${words} (streamed=${stream}): ${r.out}`);
    }
    assert.deepEqual(stood, []);
    for (const words of ['Booking parking there takes a plate.', "I'll add the parking to your calendar."]) for (const stream of [true, false]) {
      const r = await said({ words, text: '123 DMO.', history: NEEDS_HISTORY, stream });
      assert.equal(r.out, words, `streamed=${stream}: ${r.out}`);
    }
  });

  /* ───────────────────────── review fixes: a later step ───────────────────────── */
  await provesAsync({ ...C, id: 'v69.s7.r.stop_after_an_earlier_press_says_nothing_more_was_pressed', sourceRef: 'errands/errand.ts joined (nothing)' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs'); const p = pendingBooking(w);
    w.all.set(w.booking().id, { ...w.booking(), presses: [{ at: NOW, control: 'Continue' }] });
    const one = revise('123 DMO.', ctx('A', 'a2', ['a1']), w.deps);
    await until(() => p.waiting());
    const two = revise('Stop.', ctx('A', 'a3', ['a1', 'a2']), w.deps);
    for (let i = 0; i < 20; i++) await tick(); p.finish?.();
    assert.equal(await two, 'Okay, I stopped there. Nothing more was pressed.'); await one;
    assert.equal(w.booking().state, 'stopped'); assert.equal(w.calls.yes.length, 0);
  });

  await provesAsync({ ...C, id: 'v69.s7.r.a_refused_detail_reads_the_terms_as_they_stand_and_a_yes_waits', sourceRef: 'errands/errand.ts reviseBooking (orNow)' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs');
    w.deps.booking!.provide = (async (id: string) => { const b = w.all.get(id); w.all.set(id, { ...b, state: 'asking', needs: [], digest: 'digest-card', control: { role: 'button', name: 'Reserve' } }); throw Object.assign(new Error('given on the card'), { code: 'http-409' }); }) as never;
    const line = await revise('123 DMO.', ctx('A', 'a2', ['a1']), w.deps);
    assert.equal(line, outcomeLine(w.booking())); assert.match(line!, /Shall I press Reserve\?$/);
    assert.ok(followsBooking(ctx('A', 'a3', ['a1', 'a2'])), 'a yes still waits');
    await revise('Yes', ctx('A', 'a3', ['a1', 'a2']), w.deps);
    assert.deepEqual(w.calls.yes, [[w.booking().id, 'digest-card']]);
  });

  /* ───────────────────────── second review: pure tables ───────────────────────── */
  const READ_TERMS = 'Exact Park Two, covered, from Tuesday, January 19 to Thursday, January 21, comes to $40.50. Shall I press Reserve?';
  const table = (id: string, sourceRef: string, want: unknown, f: (x: string) => unknown, xs: readonly string[]) =>
    proves({ ...C, id: `v69.s7.r2.${id}`, sourceRef }, () => { assert.deepEqual(xs.filter(x => f(x) !== want).map(x => `${x} -> ${JSON.stringify(f(x))}`), []); });
  table('a_yes_with_kindness_beside_it_is_still_a_plain_yes', 'errands/yes.ts plainYes (KIND, price)', 'yes', x => plainYes(x, READ_TERMS),
    ['Yes.', 'Yes. Please go ahead.', 'Yes. Thank you.', "Yes. You're the best.", 'Yes. Just do it.', 'Yes. No rush.', 'Yes. 40.50 is fine.', "Yes. Let me know when it's done.", 'Yes, do it', 'Yes, go ahead and press it', 'Sure, sounds good']);
  table('a_question_or_a_change_beside_a_yes_is_no_plain_yes', 'errands/yes.ts plainYes (NO_ANSWER)', true, x => plainYes(x, READ_TERMS) !== 'yes',
    ['yes is that the total price', 'yes should i', 'sure is that the price', 'Yes. Is that right', 'Yes. No, wait.', 'Yes. Make sure it is covered.', 'Yes. My plate is 123 DMO.', 'yes but 39.50', "Yes. What's the weather"]);
  table('while_a_press_is_pending_any_no_or_wait_takes_it_back', 'errands/underWay.ts takesBack (pressing)', true, x => takesBack(x, true),
    ['Never mind.', 'Forget it.', "Don't press it.", 'Stop, I changed my mind.', "No, that's the wrong day.", 'Wait, is it refundable?', 'hold on how much is it', 'Okay wait', 'Cancel the reservation', 'ok no', "Don't", 'Do not do that']);
  table('while_a_press_is_pending_harmless_talk_takes_nothing_back', 'errands/underWay.ts takesBack (HARMLESS)', false, x => takesBack(x, true),
    ['Make it a day longer.', 'No rush.', "I'll wait.", "Don't worry.", "It's Friday!", 'Thanks', "I can't wait"]);
  table('with_nothing_pending_a_clause_that_only_says_stop_takes_it_back', 'errands/underWay.ts takesBack (clauses)', true, x => takesBack(x, false),
    ['Stop, cancel that.', 'No, wait.', 'Cancel the booking please.', 'never mind', 'Okay stop', 'No.', 'hold on', 'Actually, cancel it.', 'No, I changed my mind', 'and stop']);
  table('with_nothing_pending_other_talk_with_such_a_word_takes_nothing_back', 'errands/underWay.ts takesBack (clauses)', false, x => takesBack(x, false),
    ["I'll drop the car off at 6 am.", 'Can I cancel it later?', 'No preference on the lot.', 'Just one car, no trailer.', "I'll just wait.", "And don't forget my plate is 123 DMO.", 'Please proceed with booking.', 'Stop by the store']);
  table('a_day_of_something_else_is_no_day_of_the_trip', 'errands/underWay.ts ofTheTrip', '', x => ofTheTrip(x),
    ['Remind me tomorrow to pack.', 'My wife gets back Friday.', "It's Friday!", 'See you Monday.', 'What do I have on my calendar on Friday']);
  table('a_day_of_the_trip_speaks_of_it', 'errands/underWay.ts speaksOfIt, ofTheTrip', true, x => speaksOfIt(x, false),
    ['Actually make it January 23rd.', 'January 23rd.', 'returning January 23rd', 'And coming back the 23rd', 'the 23rd instead']);
  proves({ ...C, id: 'v69.s7.r2.a_plate_is_read_whole_or_not_at_all', sourceRef: 'errands/errand.ts valueInWords; scripts/tai-standing/plate.mjs plateOf' }, () => {
    const rows: Array<[string, string | null, string | null]> = [   // said, at any time, right after her question
      ['123 DMO.', '123 DMO', '123 DMO'], ['one two three D M O', '1 2 3 D M O', '1 2 3 D M O'], ['1 2 3 DMO', '1 2 3 DMO', '1 2 3 DMO'], ['123-DMO', '123-DMO', '123-DMO'], ["My plate's 123 DMO", '123 DMO', '123 DMO'],
      ["it's 7 ABC 1 2 3", '7 ABC 1 2 3', '7 ABC 1 2 3'], ['123 DMO North Carolina', '123 DMO', '123 DMO'], ['7 ABC 1 2 3', '7 ABC 1 2 3', '7 ABC 1 2 3'], ['1, 2, 3, D, M, O', '1 2 3 D M O', '1 2 3 D M O'], ['is uh 123 DMO', null, null],
      ['My plate is 123 DMO North Carolina', '123 DMO', '123 DMO'], ['123 dmo', null, '123 DMO'], ['seven two', null, null], ['Volume 50.', null, null], ['June 14.', null, null], ['Play U2.', null, null], ['Timer 10.', null, null],
      ['Room 12.', null, null], ['NBA.', null, 'NBA'], ['2 people', null, null], ['one second', null, null],
    ];
    assert.deepEqual(rows.map(([x]) => [x, valueInWords('plate', x), valueInWords('plate', x, true)]), rows);
  });
  proves({ ...C, id: 'v69.s7.r2.which_site_a_short_answer_names', sourceRef: 'errands/sites.ts siteAnswered (inShort, CHOSEN)' }, () => {
    const rows: Array<[string, Site | null]> = [
      ['Just the practice one.', 'practice'], ['The one on this Mac.', 'practice'], ['At RDU.', 'parkrdu'], ['Airport parking.', 'parkrdu'], ['No, the practice one.', 'practice'], ['The practice website.', 'practice'], ['The practice one, not RDU.', 'practice'],
      ['The second one.', 'practice'], ['practice', 'practice'], ['First.', 'parkrdu'], ['Give me a second.', null], ['Actually, leaving on February first and returning February third.', null], ["I'm at the airport, hang on.", null],
      ['Let me test the microphone.', null], ['I have practice tonight', null], ['I need to practice first', null], ['Not RDU.', null],
    ];
    assert.deepEqual(rows.map(([x]) => [x, siteAnswered(x)]), rows);
  });
  table('a_promise_of_the_booking_is_read_as_one', 'capabilities/actionState.ts promisesErrandOrBooking (A_MOMENT)', 'does', x => promisesErrandOrBooking(x),
    ['Booking your parking for January 12th now.', "Let me get that booked and I'll tell you.", "I'll book the parking for you.", "Give me a moment and I'll book it."]);
  table('what_she_needs_first_and_how_it_is_are_no_promise', 'capabilities/actionState.ts promisesErrandOrBooking (WHEN_HE_HAS)', null, x => promisesErrandOrBooking(x),
    ["Tell me the days and I'll book the parking.", "I need your plate first, then I'll book it.", 'Booking parking at RDU costs about $15 a day.']);

  /* ───────────────────────── second review: through the talk ───────────────────────── */
  /** A new message while his yes is carried out. */
  async function meanwhile(said: string, reply?: Reply) {
    const x = await pressing(); if (reply !== undefined) x.w.apple.TaiBookingReply = reply;
    const asked = x.w.calls.decide.length, plain = answersPlainly(said, ctx('A', 'a3', ['a1', 'a2']));
    const two = revise(said, ctx('A', 'a3', ['a1', 'a2']), x.w.deps);
    for (let i = 0; i < 20; i++) await tick();
    const before = [...x.w.calls.events]; x.p.finish?.();
    return { x, plain, before, asked: x.w.calls.decide.length - asked, line: await two, first: await x.one };
  }

  await provesAsync({ ...C, id: 'v69.s7.r2.a_new_no_while_the_press_is_pending_stops_without_asking_apple', sourceRef: 'errands/errand.ts joined (back); underWay.ts takesBack' }, async () => {
    for (const said of ['Never mind.', "Don't press it.", "No, that's the wrong day.", 'Wait, is it refundable?', 'hold on how much is it', 'Okay wait', 'Cancel the reservation']) {
      const r = await meanwhile(said);
      assert.equal(r.plain, true, said); assert.match(r.before[0] ?? '', /^stop /, `${said}: stopped while still pending`); assert.equal(r.asked, 0, `${said}: Apple not asked`);
      assert.ok(!/reserved/i.test(r.line ?? ''), `${said}: ${r.line}`); assert.equal(r.first, ''); assert.equal(r.x.w.calls.yes.length, 1);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.other_talk_while_the_press_is_pending_is_apples_to_read', sourceRef: 'errands/errand.ts joined (change), answersPlainly (pressing)' }, async () => {
    const longer = await meanwhile('Make it a day longer.', { about_booking: true, answer: 'change' });
    assert.equal(longer.plain, true); assert.match(longer.before[0] ?? '', /^stop /); assert.equal(longer.asked, 1); assert.ok(!/reserved/i.test(longer.line!), longer.line!);
    const other = await meanwhile('Make it a day longer.', { about_booking: false });
    assert.equal(other.line, null); assert.equal(other.x.w.calls.stop.length, 0); assert.equal(other.first, outcomeLine(other.x.w.booking()), 'and the press is still told');
    for (const said of ["It's Friday!", 'Thanks']) { const r = await meanwhile(said); assert.equal(r.x.w.calls.stop.length, 0, said); assert.equal(r.x.w.booking().state, 'reserved', said); }
    for (const said of ['Tell me a joke', "What's the weather?"]) { const x = await pressing(); assert.equal(answersPlainly(said, ctx('A', 'a3', ['a1', 'a2'])), true, said); x.p.finish?.(); await x.one; }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.a_yes_that_asks_about_the_price_presses_nothing', sourceRef: 'errands/errand.ts reviseBooking; yes.ts plainYes' }, async () => {
    for (const said of ['yes is that the total price', 'sure is that the price']) {
      const w = launcher(); await stoppedAt(w, 'asking');
      await revise(said, ctx('A', 'a2', ['a1']), w.deps);
      assert.equal(w.calls.yes.length, 0, said);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.no_cancel_added_after_an_earlier_step_finished_stops_and_repeats_no_old_terms', sourceRef: 'errands/errand.ts revise (grew), joined' }, async () => {
    const w = launcher(); await stoppedAt(w, 'asking');
    w.deps.booking!.yes = (async (id: string, digest: string) => { w.calls.yes.push([id, digest]); const b = { ...w.all.get(id), state: 'step', digest: 'digest-next', presses: [{ at: NOW, control: 'Continue' }] }; w.all.set(id, b); return { ok: true, booking: b }; }) as never;
    const ac = new AbortController(), first = await revise('Yes.', ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
    assert.equal(first, outcomeLine(w.booking())); ac.abort();
    const line = await revise('Yes. No, cancel it.', ctx('A', 'a2', ['a1']), w.deps);
    assert.deepEqual(w.calls.stop, [w.booking().id]); assert.equal(w.booking().state, 'stopped');
    assert.equal(line, 'Okay, I stopped there. Nothing more was pressed.'); assert.equal(w.calls.yes.length, 1);
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.a_press_in_the_trail_alone_means_nothing_more_was_pressed', sourceRef: 'errands/errand.ts joined (pressedBefore)' }, async () => {
    const w = launcher(); await stoppedAt(w, 'needs'); const p = pendingBooking(w);
    w.all.set(w.booking().id, { ...w.booking(), trail: [{ action: 'press' }] });
    const one = revise('123 DMO.', ctx('A', 'a2', ['a1']), w.deps);
    await until(() => p.waiting());
    const two = revise('Stop.', ctx('A', 'a3', ['a1', 'a2']), w.deps);
    for (let i = 0; i < 20; i++) await tick(); p.finish?.();
    assert.equal(await two, 'Okay, I stopped there. Nothing more was pressed.'); await one;
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.harmless_words_added_while_her_browser_opens_stop_nothing', sourceRef: 'errands/errand.ts joined; underWay.ts takesBack, ofTheTrip' }, async () => {
    for (const rest of ["I'll drop the car off at 6 am.", 'Can I cancel it later?', 'No preference on the lot.', 'Just one car, no trailer.', "I'll just wait.", 'Remind me tomorrow to pack.', 'My wife gets back Friday.']) {
      const { w, one, two } = await grown(`${DAYS} ${rest}`);
      w.release();
      const line = (await two)!; assert.equal(await one, '');
      assert.ok(line.startsWith(outcomeLine(w.booking())), `${rest}: ${line}`); assert.equal(w.calls.stop.length + w.calls.stopFor.length, 0, rest); assert.equal(w.calls.start.length, 1, rest);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.a_new_message_of_another_day_is_not_the_errands', sourceRef: 'errands/underWay.ts speaksOfIt' }, async () => {
    for (const said of ["It's Friday!", 'See you Monday.']) {
      const w = launcher(); await askedDays(w); w.o.hold = true;
      const one = errandTurn(DAYS, ctx('A', 'a2', ['a1']), w.deps);
      await until(() => w.pending()); w.apple.TaiErrandReply = NOT_ABOUT;
      assert.equal(answersPlainly(said, ctx('A', 'a3', ['a1', 'a2'])), false, said);
      assert.equal(await revise(said, ctx('A', 'a3', ['a1', 'a2']), w.deps), null, said);
      assert.equal(w.calls.stop.length + w.calls.stopFor.length, 0, said);
      w.release(); await one;
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.kind_words_grown_onto_his_yes_let_it_go_on', sourceRef: 'errands/errand.ts joined (beyond); yes.ts KIND' }, async () => {
    for (const said of ["Yes. You're the best.", 'Yes. Just do it.', 'Yes. No rush.', 'Yes. 40.50 is fine.', "Yes. Let me know when it's done."]) {
      const x = await pressing(), line = await thenSays(x, said, true);
      assert.equal(x.w.calls.stop.length, 0, said); assert.equal(line, outcomeLine(x.w.booking()), said); assert.equal(x.w.booking().state, 'reserved', said);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.a_plate_grown_onto_his_yes_stops_asks_and_is_carried_to_the_next_start', sourceRef: 'errands/errand.ts joined (beyond, plateIn), withChange' }, async () => {
    const x = await pressing(), line = await thenSays(x, 'Yes. My plate is 123 DMO.', true);
    assert.match(x.w.calls.events[0] ?? '', /^stop /); assert.match(line, /Shall I go to the practice site with it again\?$/);
    await errandQuestionKept();
    await revise('Yes', ctx('A', 'a3', ['a1', 'a2']), x.w.deps);
    assert.equal(x.w.calls.start.length, 2); assert.equal(x.w.calls.start[1].plate, '123 DMO'); assert.equal(x.w.calls.yes.length, 1);
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.a_plate_grown_or_put_right_while_it_is_typed_begins_again_with_the_right_one', sourceRef: 'errands/errand.ts joined (replated), plateAgain' }, async () => {
    for (const [first, next, same, plate] of [['7 ABC', '7 ABC 1 2 3', true, '7 ABC 1 2 3'], ['123 DMO.', '123 DMO. Sorry, 124 DMO.', true, '124 DMO'], ['123 DMO.', 'No, 124 DMO.', false, '124 DMO']] as const) {
      const w = launcher(); await stoppedAt(w, 'needs'); const p = pendingBooking(w), ac = new AbortController();
      const one = revise(first, ctx('A', 'a2', ['a1'], [], ac.signal), w.deps);
      await until(() => p.waiting()); if (same) ac.abort(); w.calls.events.length = 0;
      const c = same ? ctx('A', 'a2', ['a1']) : ctx('A', 'a3', ['a1', 'a2']);
      assert.equal(answersPlainly(next, c), true, next);
      const two = revise(next, c, w.deps);
      for (let i = 0; i < 20; i++) await tick(); p.finish?.();
      await two; assert.equal(await one, '', next);
      assert.match(w.calls.events[0] ?? '', /^stop /, `${next}: ${w.calls.events.join(' | ')}`);
      assert.equal(w.calls.start.length, 2, next); assert.equal(w.calls.start[1].plate, plate, next); assert.equal(w.calls.yes.length, 0);
    }
  });

  await provesAsync({ ...C, id: 'v69.s7.r2.a_promise_about_the_lights_stands_for_what_she_did_and_one_of_parking_does_not', sourceRef: 'capabilities/actionTruth.ts (OF_A_BOOKING)' }, async () => {
    noteBookings([]);
    const made = { macCommand: { outcome: 'done', steps: [] } };
    for (const stream of [true, false]) {
      const lights = await said({ words: "I'll get the lights on in the living room.", text: 'Turn on the lights in the living room.', history: NEEDS_HISTORY, routes: [made], stream });
      assert.equal(lights.out, "I'll get the lights on in the living room.", `streamed=${stream}: ${lights.out}`);
      const parking = await said({ words: "I'll book the parking for you.", text: '123 DMO.', history: NEEDS_HISTORY, routes: [made], stream });
      assert.equal(parking.out, ERRAND_NOT_STARTED, `streamed=${stream}: ${parking.out}`);
    }
  });

  /* ───────────────────────── A1: what waits rides in the turn's note, and what was read ahead is what is sent ───────────────────────── */
  type Body = Record<string, any>;
  const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
  const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
  function standIn() {
    const gens: Body[] = [], primes: Body[] = [];
    const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
      if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
      if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
      if (path.endsWith('/prime')) { primes.push(body); return json({ remembered: true, ms: 1 }); }
      if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
      gens.push(body);
      const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: `Answer number ${gens.length}.` }, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
      return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }) as typeof fetch;
    return { fetchImpl, gens, primes };
  }
  const QUESTION = 'Which days is it for? Tell me the day you leave and the day you come back.';
  const clockless = (x: unknown) => JSON.stringify(x).replace(/Right now it is .*?by Ty's Mac clock\./g, 'NOW');
  /** Six turns through the real deep seat and Qwen's responder, wired as host.ts localSeatResponder does: its list and rule are the seat's. */
  async function talk(waits: Record<number, Record<string, unknown>>) {
    const L = standIn(), seatList = () => turnToolsFor('short', { screen: true }), list = () => wordedTools(seatList(), toolWordingNow('local'));
    const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: list, seatRule: () => toolRuleFor(toolWordingNow('local'), list()), transport: 'qwen-local' } as never);
    const never = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true }), respond: async () => { throw new Error('the private cloud is never asked'); } } as unknown as TaiResponder;
    const seat = createDeepSeat({ pcc: never, qwen: q, setting: () => 'qwen', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList: seatList, runTool: (async () => 'x') as never, idleStopMs: 1_000_000 } as never);
    await seat.prepare!(new AbortController().signal);
    const history: TaiTurnV1[] = [], receipts: Body[] = [];
    for (let n = 1; n <= 6; n++) {
      await until(() => L.primes.length >= n);
      const say = `Made-up sentence number ${n}.`;
      let receipt: Body = {};
      const out = await seat.respond(say, { turnIndex: n, origin: 'typed', currentTurnId: `c-${n}`, sessionId: 's-a1', history: [...history], behaviorText: loadTaiBehavior().text, signal: new AbortController().signal,
        onText: () => {}, onRoute: () => {}, onReceipt: (r: Body) => { receipt = r; }, ...waits[n] } as unknown as TaiResponderContext);
      receipts.push(receipt);
      history.push({ ...user(`c-${n}`, say) }, { id: `a-${n}`, role: 'assistant', responseId: `r-${n}`, source: 'qwen-local', generatedText: out, heardText: '', status: 'final', delivery: 'heard', route: {}, startedAt: 1, updatedAt: 1 } as unknown as TaiTurnV1);
    }
    await seat.close!();
    return { L, receipts };
  }

  await provesAsync({ ...C, id: 'v69.s7.a1.a_waiting_errand_changes_only_the_turns_note_and_the_warm_read_still_holds', sourceRef: 'qwenResponder.ts qwenTurnNote errandWaits; turn/tools.ts errandWaitsNote; warmRead.differs' }, async () => {
    globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); setQwenTools(true);
    try {
      const waiting = { errandQuestion: QUESTION };
      const with_ = await talk({ 2: waiting, 4: { ...waiting, errandEarlier: true }, 6: waiting }), without = await talk({});
      assert.equal(with_.L.gens.length, 6); assert.equal(without.L.gens.length, 6);
      const primeTools = JSON.stringify(with_.L.primes[0]!.tools);
      for (let i = 0; i < 6; i++) {
        const g = with_.L.gens[i]!, h = without.L.gens[i]!, waitsNow = [1, 3, 5].includes(i), lastText = String(g.messages.at(-1).content);
        assert.equal(JSON.stringify(g.tools), primeTools, `turn ${i + 1}: the tools of the first warm read`);
        assert.equal(JSON.stringify(g.tools), JSON.stringify(h.tools));
        const d = with_.receipts[i]!.warmRead.differs;
        assert.ok(d, `turn ${i + 1}: a warm read to compare with`); assert.equal(d.toolsSame, true, `turn ${i + 1}`); assert.ok(['none', 'this-turn'].includes(d.kind), `turn ${i + 1}: ${d.kind}`);
        assert.equal(clockless(g.messages.slice(0, -1)), clockless(h.messages.slice(0, -1)), `turn ${i + 1}: all before this turn's message is the same`);
        assert.equal(clockless(g.messages).split(QUESTION).length - 1, waitsNow ? 1 : 0, `turn ${i + 1}: the question appears ${waitsNow ? 'once' : 'nowhere'}`);
        assert.equal(lastText.includes(errandWaitsNote({ question: QUESTION, earlier: i === 3 })), waitsNow, `turn ${i + 1}: in the note of the last message`);
        assert.equal(g.messages.at(-1).role, 'user');
        assert.ok(!JSON.stringify(g.tools).includes(QUESTION));
      }
    } finally { setQwenTools(false); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); }
  });

  proves({ ...C, id: 'v69.s7.a1.the_note_is_empty_when_nothing_waits_and_the_rule_and_list_know_nothing_of_errands', sourceRef: 'turn/tools.ts errandWaitsNote, turnToolsFor, toolRuleFor' }, () => {
    assert.equal(errandWaitsNote(), ''); assert.equal(errandWaitsNote({ question: '   ' }), '');
    assert.ok(errandWaitsNote({ question: QUESTION }).includes(QUESTION)); assert.match(errandWaitsNote({ question: QUESTION, earlier: true }), /earlier conversation/);
    const tools = turnToolsFor('short');
    assert.equal(tools.find(t => t.function.name === 'start_errand'), TURN_TOOLS.find(t => t.function.name === 'start_errand'));
    assert.equal(toolRuleFor('W0', tools), toolRuleFor('W0', turnToolsFor('short', { errandQuestion: QUESTION } as never)));
    assert.equal(JSON.stringify(tools), JSON.stringify(turnToolsFor('short', { errandQuestion: QUESTION } as never)));
  });

  /* ───────────────────────── A2: no command read while an errand waits ───────────────────────── */
  await provesAsync({ ...C, id: 'v69.s7.a2.with_an_errand_waiting_here_the_command_read_is_skipped_and_otherwise_runs', sourceRef: 'brains/hybridBrain.ts deep-first commandFirst (errand-waiting)' }, async () => {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    try {
      const w = launcher(); await askedDays(w); const h = hybrid(w); await h.ready();
      w.apple.TaiErrandReply = NOT_ABOUT;
      assert.equal(await h.ask("What's the weather like?", ctx('A', 'a2', ['a1'])), 'Deep answers.');
      assert.equal(h.got.command, 0); assert.ok(h.got.routes.some(r => r.commandFirstSkipped === 'errand-waiting'));
      assert.ok(h.got.deepCtx[0]!.errandQuestion, 'the deep brain is told of it');
      // another conversation: the read runs as before
      h.got.routes.length = 0;
      await h.ask('Open the calculator', ctx('B', 'b1'));
      assert.equal(h.got.command, 1, 'another conversation'); assert.ok(!h.got.routes.some(r => r.commandFirstSkipped === 'errand-waiting'));
      // closed: the read runs again
      w.store.close(w.errand().id, 'cancelled', 'ty');
      await h.ask('Open the calculator', ctx('A', 'a3', ['a1', 'a2']));
      assert.equal(h.got.command, 2, 'after it is closed');
      // a Mac command with nothing waiting is read first
      const m = launcher(); fresh(); const n = hybrid(m); await n.ready();
      await n.ask('Open the calculator', ctx('A', 'a1'));
      assert.equal(n.got.command, 1); assert.equal(n.got.deep, 1);
    } finally { setArrangementForRun(null); }
  });

  // ── Gate B2: what she is doing, said to whoever cannot see it ──
  /** A conversation with her reply begun and no word in it, as the controller holds it, and what was published of it. */
  function conversation(o: { phone?: boolean; label?: () => string; voice?: string | null } = {}) {
    const said: Array<[string, Record<string, unknown>]> = [];
    const speaker = createTurnSpeaker(((type: string, body: Record<string, unknown>) => { said.push([type, body]); }) as never, 'window', {
      askedOf: () => (o.phone ? 'rt-1' : undefined), voice: () => (o.voice === undefined ? 'pocket:paul' : o.voice), working: () => ({ doing: 'opening', label: o.label?.() ?? 'Opening practice site…', cue: () => 'On it, boss.' }) });
    const reply: Record<string, any> = { id: 'a1', role: 'assistant', responseId: 'r1', source: 'qwen-local', generatedText: '', heardText: '', status: 'streaming', delivery: 'pending', startedAt: 1, updatedAt: 1 };
    const session: Record<string, any> = { sessionId: 's', mode: 'qwen-apple', state: 'thinking', activeResponseId: 'r1', turns: [user('u1', 'Book it'), reply] };
    const look = () => speaker.look(session as never), working = () => said.filter(x => x[0] === 'mind.working').map(x => x[1]);
    return { said, speaker, session, reply, look, working };
  }

  proves({ ...C, id: 'v69.s7.b2.what_she_is_doing_is_said_while_her_reply_has_no_words_and_is_over_the_moment_it_has', sourceRef: 'link/mindEvents.ts createTurnSpeaker working' }, () => {
    let label = 'Opening practice site…';
    const c = conversation({ label: () => label });
    c.look(); c.look();
    assert.deepEqual(c.working(), [{ label, doing: 'opening', turnId: 'u1', responseId: 'r1' }], 'once, with no line or voice for a turn that is not his phone\'s');
    label = 'Working on practice site…'; c.look();
    assert.equal(c.working().at(-1)!.label, label);
    c.reply.generatedText = 'Here are the terms.'; c.look(); c.look();
    assert.deepEqual(c.working().slice(2), [{ label: null }]);
    for (const end of [{ delivery: 'cancelled' }, { delivery: 'text-only', textCompletedAt: 2 }]) {
      const d = conversation(); d.look(); Object.assign(d.reply, end); d.look();
      assert.deepEqual(d.working().map(b => b.label), ['Opening practice site…', null], JSON.stringify(end));
    }
    const a = conversation(); a.look(); a.speaker.again(a.session as never); a.look();
    assert.deepEqual(a.working().map(b => b.label), ['Opening practice site…', 'Opening practice site…'], 'said again after a broken line');
    const q = conversation(); q.reply.generatedText = 'Done.'; q.speaker.again(q.session as never); q.look();
    assert.deepEqual(q.working(), [{ label: null }], 'and that nothing is under way is said again too');
  });

  proves({ ...C, id: 'v69.s7.b2.her_line_and_voice_go_only_with_a_phones_message_and_are_in_no_turn', sourceRef: 'link/mindEvents.ts createTurnSpeaker working (cue, voice)' }, () => {
    const c = conversation({ phone: true }); c.look();
    assert.deepEqual(c.working(), [{ label: 'Opening practice site…', doing: 'opening', turnId: 'u1', responseId: 'r1', asked: 'rt-1', voice: 'pocket:paul', cue: 'On it, boss.' }]);
    c.reply.generatedText = 'Here.'; c.reply.textCompletedAt = 2; c.look();
    assert.deepEqual(c.working().at(-1), { label: null, asked: 'rt-1' });
    assert.ok(!JSON.stringify(c.session).includes('On it, boss.'), 'the conversation holds no cue');
    assert.ok(!JSON.stringify(c.said.filter(x => x[0] !== 'mind.working')).includes('On it, boss.'), 'nor any other event');
    const mute = conversation({ phone: true, voice: null }); mute.look();
    assert.ok(!('cue' in mute.working()[0]!) && !('voice' in mute.working()[0]!), 'with no voice of hers, no line');
  });

  await provesAsync({ ...C, id: 'v69.s7.b2.a_real_errand_marks_the_turn_opening_the_site_while_her_browser_opens_and_puts_it_back', sourceRef: 'errands/errand.ts carry (whileTurnDoing), goOn; floor/turnFloor.ts' }, async () => {
    for (const [words, step] of [[FULL, 'Opening practice site…'], ['Book parking on ParkRDU leaving January 19th and coming back January 21st', 'Opening ParkRDU…']] as const) {
      resetTurnFloorForTests(); const w = launcher(); fresh();
      w.apple.TaiErrand = read({ leaves: 'January 19th', returns: 'January 21st' }); w.o.hold = true;
      const seen: Array<[string, string | null]> = [], off = subscribeTurnFloor(s => { seen.push([s.doing, s.step]); });
      const line = errandTurn(words, ctx('A', 'a1'), w.deps);
      await until(() => w.pending());
      assert.deepEqual([turnFloor('a1')!.doing, turnFloor('a1')!.step], ['opening', step]);
      w.release(); await line; off();
      assert.deepEqual([turnFloor('a1')!.doing, turnFloor('a1')!.step], ['thinking', null], 'put back');
      assert.deepEqual(seen.at(-1), ['thinking', null]);
    }
    resetTurnFloorForTests();
  });
} finally { Date.now = realNow; fresh(); noteBookings([]); }

/* The real clock again: a search is the dispatcher's, the launcher's and the LocAI Browser twin's, as v6871-web-lookup.ts runs it. */
await provesAsync({ ...C, id: 'v69.s7.b2.a_web_lookup_says_searching_and_then_reading_the_pages', sourceRef: 'browser/webLookup.ts noteTurnDoing; floor/turnFloor.ts DOING_WORDS' }, async () => {
  resetTurnFloorForTests();
  const fixtures = await startFixtureServer(), L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  const writer = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body && /\/tai\/native\/invoke$/.test(String(input)) ? JSON.parse(String(init.body)) : null;
    if (body?.op === 'decide' && body.args?.schema?.name === 'TaiSearchQuery') return new Response(`${JSON.stringify({ t: 'result', result: { values: { search: true, query: 'lumen bridge' }, ms: 5 } })}\n`);
    return L.fetcher(input, init);
  }) as typeof fetch;
  setNativeTransportForTests(writer);
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const seen: string[] = [], off = subscribeTurnFloor(s => { const words = s.step ?? DOING_WORDS[s.doing]; if (words !== seen.at(-1)) seen.push(words); });
    let last: TaiResponderContext | null = null;
    const web = withWebLookup({ source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { last = c; return 'Answer [W1].'; } } as unknown as TaiResponder);
    await web.respond('lumen bridge', { turnIndex: 1, sessionId: 'w', currentTurnId: 'w1', onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext);
    await last!.freshLookup!({ needsFreshInformation: true } as never); off();
    const words = seen.filter(x => x !== DOING_WORDS.thinking);
    assert.equal(words[0], 'Searching the web…'); assert.match(words[1] ?? '', /^Reading the pages…$/, JSON.stringify(seen));
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); resetTurnFloorForTests(); }
});

finishEvidenceSuite('v6.9 s7: the site is his word, a detail asked for, a message grown while the browser opens, a promise, the note, the command read and what she is doing');

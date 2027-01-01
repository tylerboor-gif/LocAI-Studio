// v6.9 session 5. Protects: the First Light stop is named Roundtable; a press that spends or moves money is his; a booking
// yes from his iPhone presses nothing (over TIA Link it brings the step up there); a repeating reminder is refused with the one timer offered; a mail summary says how
// much of the inbox it was; "Good morning, TIA" brings the brief; a waiting card gives one Mac notice; a reminder she did
// not set is never claimed. Real modules; brains, dispatcher, booking routes, browser and Mac are stand-ins; clocks driven. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mock } from 'node:test';
import { COMMIT_WORDS, classifyStep, takesPayment, nativeRefusal } from '../../scripts/tai-native/commit-rules.mjs';
import { createComputerUseDriver, stepWall, type BrowserOps, type ObservedElement } from '../../src/utils/tai/browser/computerUseDriver';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { startErrand, reviseErrand, reviseBooking, followsBooking, errandHooks, errandQuestionKept, resetErrandsForTests, bookingMoved, PRESS_AT_THE_MAC, PRESS_WITH_FACE_ID, FACE_ID_OFF, READ_MOVED, type ErrandDeps } from '../../src/utils/tai/errands/errand';
import { outcomeLine } from '../../src/utils/tai/errands/booking';
import type { Booking } from '../../src/utils/tai/standing/client';
import { bindTurnOrigin, bindSignalToTurn, resetTurnOriginsForTests, type TurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
import { draftReminder, repeatsEvery } from '../../src/utils/tai/senses/reminderDraft';
import { addReminderFromWords } from '../../src/utils/tai/senses/reminderCreate';
import { commandOutcome } from '../../src/utils/tai/router/commandRead';
import { macCommandOf } from '../../src/utils/tai/turn/deepTools';
import { withReaders, mailRequest, mailRangeBounds, nextMailAsk } from '../../src/utils/tai/senses/readers';
import { routingRuleInWords } from '../../src/utils/tai/localBrain';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { claimsReminder, setActionState, resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { withActionTruth, REMINDER_NOT_SET } from '../../src/utils/tai/capabilities/actionTruth';
import { resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { requestToolApproval, settleApproval, getPendingApprovals } from '../../src/utils/toolApproval';
import { activeNeeds, noticeIdOf, targetOfNotice, resetNeedsForTests } from '../../src/utils/needsTy';
import * as standing from '../../src/utils/tai/standing/client';
import { watchApprovalsForNotices, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setNotifyActivityForTests } from '../../src/utils/tai/standing/notifyActivity';
import { operationsOf } from '../../scripts/tai-native/native-operations.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const S = { claim: undefined as never };
type Ctx = TaiResponderContext;
const ctxOf = (o: Record<string, unknown>) => o as unknown as Ctx;

/* ── Gate 0 ── */
provesStatic({ ...S, id: 'v69.s5.g0.the_film_names_the_colliding_pair_roundtable_once', sourceRef: 'components/firstLight/film.ts' }, () => {
  const film = readFileSync('src/components/firstLight/film.ts', 'utf8');
  assert.ok(!film.includes('Compare'), 'no "Compare" anywhere');
  assert.match(film, /title: 'Roundtable', roles: 'PANELIST/);
  assert.equal((film.match(/\{ name: 'Roundtable', cl: 3, [^}]*bin: -?1 \}/g) ?? []).length, 2, 'both twin bodies are Roundtable');
  assert.match(film, /if \(film && !inSilence && u\.bin !== 1\)/, 'the bin 1 twin draws no label');
});

/* ── A1: a press that spends or moves money is his ── */
const PAY = ['Transfer', 'Sell', 'Trade', 'Withdraw', 'Place bid', 'Place-bid', 'place  bid', 'Complete payment'];
const el = (name: string): ObservedElement => ({ ref: 'e1', tag: 'button', role: 'button', name, enabled: true, submit: false, form: null, inViewport: true, bounds: { x: 10, y: 10, w: 100, h: 30 } } as unknown as ObservedElement);
proves({ ...C, id: 'v69.s5.a1.money_words_are_commit_and_payment_whatever_the_host_said', sourceRef: 'commit-rules.mjs classifyStep, takesPayment, nativeRefusal; computerUseDriver.ts stepWall' }, () => {
  for (const n of PAY) {
    assert.equal(classifyStep(el(n) as never, 'press').tier, 'commit', n); assert.equal(takesPayment(el(n) as never), true, n);
    for (const t of ['interact', 'commit']) assert.equal(nativeRefusal(el(n) as never, 'press', t)?.error, 'payment-is-his', `${n} ${t}`);
    assert.equal(stepWall(el(n), 'press', 'https://x.test/')?.state, 'payment', n);
  }
  const b = el('Complete booking') as never;
  assert.equal(classifyStep(b, 'press').tier, 'commit'); assert.equal(takesPayment(b), false);
  assert.equal(nativeRefusal(b, 'press', 'interact')?.error, 'commit-tier'); assert.equal(nativeRefusal(b, 'press', 'commit'), null);
  assert.equal(stepWall(el('Complete booking'), 'press', 'https://x.test/')?.state, 'commit');
  for (const n of ['Transferable', 'Seller profile', 'Trademarks', 'Bookings help']) assert.equal(classifyStep(el(n) as never, 'press').tier, 'interact', n);
  assert.ok(COMMIT_WORDS.includes('place bid'));
});
proves({ ...C, id: 'v69.s5.a1.a_field_named_for_a_booking_or_transfer_is_typed_into', sourceRef: 'commit-rules.mjs classifyStep (FIELD_RE), nativeRefusal' }, () => {
  for (const n of ['Booking start date', 'Transfer date']) {
    const field = { ...el(n), tag: 'input', role: 'textbox', inputType: 'text' } as never;
    assert.equal(classifyStep(field, 'type').tier, 'interact', n); assert.equal(nativeRefusal(field, 'type', 'interact'), null, n);
    assert.equal(classifyStep(el(n) as never, 'press').tier, 'commit', `a press on "${n}"`);
  }
  const cardField = { ...el('Card number'), tag: 'input', role: 'textbox', inputType: 'text', excluded: true } as never;
  assert.equal(classifyStep(cardField, 'type').tier, 'commit'); assert.ok(nativeRefusal(cardField, 'type', 'commit'), 'a card field is refused');
});
await provesAsync({ ...C, id: 'v69.s5.a1.the_driver_pauses_and_never_acts', sourceRef: 'computerUseDriver.ts createComputerUseDriver run click' }, async () => {
  for (const [name, state] of [...['Transfer', 'Sell', 'Trade', 'Withdraw', 'Place bid', 'Complete payment'].map(n => [n, 'payment']), ['Complete booking', 'commit']]) {
    let acts = 0;
    const at = async () => ({ url: 'https://x.test/', title: 'T' });
    const ops: BrowserOps = { open: at, navigate: at, back: at, observe: async () => ({ observationId: 'o', url: 'https://x.test/', title: 'T', elements: [el(name)] }), extract: async () => ({ text: '' }),
      act: async () => { acts++; }, snapshot: async () => ({ mimeType: 'image/png', data: 'AA', width: 640, height: 445 }), show: async () => {}, wait: async () => {} };
    const d = createComputerUseDriver(ops);
    const x = await d.run({ kind: 'click', target: { ref: 'ref_1' } }) as { pause?: { state: string } };
    assert.equal(x.pause?.state, state, name);
    const y = await d.run({ kind: 'click', target: { ref: 'ref_1' } }) as { ok: boolean };
    assert.equal(y.ok, false, `${name}: later action refused`); assert.equal(acts, 0, `${name}: nothing pressed`);
  }
});
provesStatic({ ...S, id: 'v69.s5.a1.the_rules_file_still_injects_as_a_plain_script', sourceRef: 'scripts/tai-native/commit-rules.mjs' }, () => {
  const src = readFileSync('scripts/tai-native/commit-rules.mjs', 'utf8');
  assert.doesNotMatch(src, /^\s*import\b/m);
  assert.doesNotMatch(src, /^(?:[ \t]+|[^\n/*]*[;})] *)export (?:const|function|let|class|\{)/m, 'every export starts its line');
  const plain = `\n${src}`.replace(/\nexport /g, '\n');
  assert.equal(typeof new Function(`${plain}\nreturn nativeRefusal;`)(), 'function');
});

/* ── A2: a booking button is pressed only at the Mac ── */
const NOW = new Date(2026, 11, 6, 12).getTime();
const TERMS = { lot: 'Central', in: 'Fri', out: 'Sun', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free' };
const book = (over: Partial<Booking> = {}): Booking => ({ id: 'booking-demo01', errandId: 'errand-demo01', scenario: 'normal', state: 'asking', terms: TERMS, digest: 'digest-aaaa1111', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/practice/review', attempts: 1, createdAt: 1, updatedAt: 1, ...over });
const user = (id: string) => ({ id, role: 'user', text: 'x' });
const turn = (id: string, extra: Record<string, unknown> = {}, routes: any[] = []) => ctxOf({ turnIndex: 3, sessionId: 'g', currentTurnId: id, history: [user('t2')], onRoute: (r: unknown) => routes.push(r), ...extra });
/** Terms read aloud on turn t2; `say` answers his next reply. */
async function reading() {
  resetErrandsForTests(); resetTurnOriginsForTests();
  const store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-v69-')), now: () => 1_700_000_000_000 });
  const calls = { yes: [] as unknown[], stop: [] as string[] };
  let answer = 'confirm';
  const deps: ErrandDeps = {
    now: () => NOW, sources: async () => ({ calendar: true, mail: false, spotlight: false, shelf: [] }), mail: async () => [], shelf: async () => [], spotlight: async () => [],
    calendar: async () => [{ eventId: 'ev', title: 'Flight to Chicago', start: new Date(2026, 11, 11, 9).toISOString(), end: new Date(2026, 11, 13, 18).toISOString(), allDay: false, calendar: 'Home', location: '' }] as never,
    decide: async (_p, _i, schema) => (schema.name === 'TaiErrand' ? { goal: 'g', needs_trip: true, place: 'Chicago', wants_booking: true, plate: 'DEMO-123', site: 'practice' }
      : schema.name === 'TaiBookingReply' ? { about_booking: true, answer } : { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '', plate: '' }),
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: never, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }) as any; return { ok: true, errand: r.errand }; }) as never,
    close: (async (id: string, o: string, by: string) => ({ ok: true, errand: (store.close(id, o, by) as any).errand })) as never,
    booking: {
      start: (async () => ({ ok: true, booking: book() })) as never,
      yes: (async (id: string, digest: string) => { calls.yes.push([id, digest]); return { ok: true, booking: book({ state: 'reserved', confirmation: 'PR-1', confirmedBy: 'page' }) }; }) as never,
      stop: (async (id: string) => { calls.stop.push(id); return { ok: true, booking: book({ state: 'stopped' }) }; }) as never,
      get: (async () => ({ booking: null })) as never,
    },
  };
  await startErrand('Find my Chicago trip and park there on the practice site', ctxOf({ turnIndex: 1, sessionId: 'g', currentTurnId: 't1', history: [] }), deps);
  const line = await reviseErrand('Yes', ctxOf({ turnIndex: 2, sessionId: 'g', currentTurnId: 't2', history: [user('t1')] }), deps);
  assert.ok(line?.endsWith('Shall I press Reserve?'), `premise: terms read (${line})`);
  return { deps, calls, say: (a: string) => { answer = a; return deps; } };
}
const phone = (via: 'link' | 'page'): TurnOrigin => ({ kind: 'remote', deviceId: 'd1', deviceName: 'iPhone', via, lookSenses: false });
const realNow = Date.now;
Date.now = () => NOW;   // followsBooking and errandHooks read the page's clock
await provesAsync({ ...C, id: 'v69.s5.a2.a_yes_from_the_phone_presses_nothing_and_the_question_still_waits', sourceRef: 'errands/errand.ts reviseBooking, PRESS_AT_THE_MAC' }, async () => {
  assert.equal(PRESS_AT_THE_MAC, 'Pressing a booking button stays on your Mac. Confirm it there.');
  for (const via of ['link', 'page'] as const) {
    const w = await reading(), routes: any[] = [];
    bindTurnOrigin('r1', phone(via));
    assert.equal(await reviseBooking('yes', turn('r1', {}, routes), w.say('yes')), PRESS_AT_THE_MAC, via);
    assert.deepEqual([w.calls.yes, w.calls.stop], [[], []], via);
    const why = routes.find(r => r.reason); assert.ok(why?.reason, 'a route reason'); assert.equal(why.host?.kind, 'status'); assert.equal(why.host?.whole, true);
    assert.equal(followsBooking(turn('t4'), NOW), true, 'still waiting');
    const out = await reviseBooking('yes', turn('t4'), w.say('yes'));
    assert.deepEqual(w.calls.yes, [['booking-demo01', 'digest-aaaa1111']], `the Mac's yes presses once: ${out}`);
  }
});
await provesAsync({ ...C, id: 'v69.s5.a2.the_abort_signal_alone_and_the_hook_are_refused_too', sourceRef: 'errands/errand.ts atTheMac, errandHooks.revise' }, async () => {
  const w = await reading(), ac = new AbortController();
  bindTurnOrigin('r2', phone('link')); bindSignalToTurn(ac.signal, 'r2');
  assert.equal(await reviseBooking('yes', turn('r2', { currentTurnId: undefined, signal: ac.signal }), w.say('yes')), PRESS_AT_THE_MAC);
  assert.deepEqual([w.calls.yes, w.calls.stop], [[], []]);
  // errandHooks.revise takes no stubs: its reading and its routes are the real ones, over stand-in transports.
  const posts: Array<[string, unknown]> = [];
  setNativeTransportForTests((async () => new Response(`${JSON.stringify({ t: 'result', result: { values: { about_booking: true, answer: 'yes' } }, receipt: { callId: 'c' } })}\n`, { status: 200 })) as typeof fetch);
  standing.setStandingTransportForTests((async (url: string, init?: RequestInit) => { posts.push([String(url), init?.body ? JSON.parse(String(init.body)) : null]); return { ok: true, status: 200, json: async () => ({ ok: true, booking: book({ state: 'reserved' }) }) } as Response; }) as typeof fetch);
  bindTurnOrigin('r3', phone('link'));
  assert.equal(await errandHooks.revise('yes', turn('r3')), PRESS_WITH_FACE_ID);
  // v6.9 s6 (A3): what she asked is also kept with the errand (errand/question). No other booking route is posted.
  await errandQuestionKept();
  const routes = posts.filter(p => !p[0].endsWith('/errand/question'));
  assert.equal(routes.length, 1, 'one route: the step is brought up on his iPhone');
  assert.ok(routes[0][0].endsWith('/booking/phone'), routes[0][0]);
  assert.deepEqual(routes[0][1], { id: 'booking-demo01', device: 'd1' });
  setNativeTransportForTests(null); standing.setStandingTransportForTests(null);
});
await provesAsync({ ...C, id: 'v69.s5.a2.a_no_or_change_from_the_phone_still_stops', sourceRef: 'errands/errand.ts reviseBooking (stop)' }, async () => {
  for (const a of ['no', 'change']) {
    const w = await reading(); bindTurnOrigin('r4', phone('link'));
    await reviseBooking(a, turn('r4'), w.say(a));
    assert.deepEqual([w.calls.stop, w.calls.yes], [['booking-demo01'], []], a);
  }
});
/** The same reading, with a stand-in for the launcher's `booking/phone`. */
const withPhone = async (onPhone: (id: string, device: string) => Promise<unknown>) => {
  const w = await reading(), asked: unknown[] = [];
  w.deps.booking!.onPhone = (async (id: string, device: string) => { asked.push([id, device]); return onPhone(id, device); }) as never;
  return { ...w, asked };
};
const macYes = async (w: Awaited<ReturnType<typeof reading>>, digest = 'digest-aaaa1111') => {
  assert.equal(followsBooking(turn('t4'), NOW), true, 'still waiting');
  await reviseBooking('yes', turn('t4'), w.say('yes'));
  assert.deepEqual(w.calls.yes, [['booking-demo01', digest]], 'the Mac\'s yes presses once');
};
await provesAsync({ ...C, id: 'v69.s5.a2.a_yes_over_tia_link_brings_the_step_to_the_phone_and_presses_nothing', sourceRef: 'errands/errand.ts reviseBooking, PRESS_WITH_FACE_ID, FACE_ID_OFF' }, async () => {
  const cases: Array<[string, () => Promise<unknown>, string]> = [
    ['it came up', async () => ({ ok: true }), PRESS_WITH_FACE_ID],
    ['this phone has no passkey', async () => ({ ok: false, why: 'not-here' }), FACE_ID_OFF],
    ['the route failed', async () => { throw new Error('made-up'); }, PRESS_AT_THE_MAC],
  ];
  for (const [what, answer, line] of cases) {
    const w = await withPhone(answer); bindTurnOrigin('r5', phone('link'));
    assert.equal(await reviseBooking('yes', turn('r5'), w.say('yes')), line, what);
    assert.deepEqual(w.asked, [['booking-demo01', 'd1']], what);
    assert.deepEqual([w.calls.yes, w.calls.stop], [[], []], what);
    await macYes(w);
  }
});
await provesAsync({ ...C, id: 'v69.s5.a2.only_tia_link_can_bring_a_step_to_the_phone', sourceRef: 'errands/errand.ts reviseBooking (origin via)' }, async () => {
  for (const via of ['page', 'ask'] as const) {
    const w = await withPhone(async () => ({ ok: true })); bindTurnOrigin('r6', { ...(phone('link') as Extract<TurnOrigin, { kind: 'remote' }>), via });
    assert.equal(await reviseBooking('yes', turn('r6'), w.say('yes')), PRESS_AT_THE_MAC, via);
    assert.deepEqual([w.asked, w.calls.yes, w.calls.stop], [[], [], []], via);
    await macYes(w);
  }
});
await provesAsync({ ...C, id: 'v69.s5.a2.a_yes_for_a_step_that_has_reached_payment_is_told_the_bookings_own_line', sourceRef: 'errands/errand.ts reviseBooking (not-waiting)' }, async () => {
  const paying = book({ state: 'payment', digest: '', control: null }), line = outcomeLine(paying);
  const w = await withPhone(async () => ({ ok: false, why: 'not-waiting', booking: paying })); bindTurnOrigin('r7', phone('link'));
  assert.equal(await reviseBooking('yes', turn('r7'), w.say('yes')), line);
  assert.deepEqual([w.calls.yes, w.calls.stop], [[], []]);
});
// v6.9 s6 review item 4: a step that moved on the phone is read at the Mac before a yes there presses it.
await provesAsync({ ...C, id: 'v69.s5.a2.after_a_step_done_on_the_phone_the_mac_answers_the_booking_as_it_stands', sourceRef: 'errands/errand.ts bookingMoved' }, async () => {
  const moved = await reading(), next = book({ digest: 'digest-bbbb2222' });
  moved.deps.booking!.get = (async () => ({ booking: next })) as never;
  bookingMoved(book({ id: 'booking-other', digest: 'digest-cccc3333' }));
  bookingMoved(next);
  const first = await reviseBooking('yes', turn('t4'), moved.say('yes'));
  assert.ok(first?.startsWith(READ_MOVED), String(first));
  assert.deepEqual(moved.calls.yes, [], 'not read to him yet: nothing is pressed');
  await reviseBooking('yes', turn('t5'), moved.say('yes'));
  assert.deepEqual(moved.calls.yes, [['booking-demo01', 'digest-bbbb2222']], 'the yes after it presses once');
  const done = await reading();
  bookingMoved(book({ state: 'reserved', confirmation: 'PR-1' }));
  assert.equal(followsBooking(turn('t4'), NOW), false, 'nothing waits');
  assert.equal(await reviseBooking('yes', turn('t4'), done.say('yes')), null);
  assert.deepEqual(done.calls.yes, []);
});
Date.now = realNow; resetTurnOriginsForTests(); resetErrandsForTests();

/* ── B1: a repeating reminder ── */
const AT = new Date(2026, 2, 11, 10);
const refusal = (every: string, once: string) => `I can't set repeating reminders ${every} yet, boss — want a single ${once} instead?`;
const STRETCH = 'TIA remind me every 30 minutes to stretch';
proves({ ...C, id: 'v69.s5.b1.a_repeat_is_said_to_be_one_she_cannot_set', sourceRef: 'senses/reminderDraft.ts repeatsEvery, repeatLine, draftReminder' }, () => {
  for (const [said, every, once] of [
    [STRETCH, 'every 30 minutes', '30-minute timer to stretch'], ['Remind me to stretch every 30 minutes', 'every 30 minutes', '30-minute timer to stretch'],
    ['Remind me to stretch every half hour', 'every half hour', '30-minute timer to stretch'], ['Remind me to stretch every 2 hours', 'every 2 hours', '2-hour timer to stretch'],
    ['Remind me to stretch every other hour', 'every other hour', '2-hour timer to stretch'], ['Remind me to stretch every hour and a half', 'every hour and a half', '90-minute timer to stretch'],
    ['Remind me to stretch every few hours', 'every few hours', 'reminder to stretch'], ['Remind me to stretch hourly', 'hourly', '1-hour timer to stretch'],
  ] as const) {
    const d = draftReminder(said, AT) as { kind: string; repeats?: string; sentence?: string };
    assert.equal(d.kind, 'unclear', said); assert.equal(d.repeats, every, said); assert.equal(d.sentence, refusal(every, once), said);
  }
});
proves({ ...C, id: 'v69.s5.b1.one_time_reminders_and_timers_are_as_before', sourceRef: 'reminderDraft.ts repeatsEvery; deepTools.ts macCommandOf' }, () => {
  const d = (s: string) => draftReminder(s, AT) as { kind: string; due?: Date | null; repeats?: string };
  const soon = d('Remind me to stretch in 30 minutes'); assert.equal(soon.kind, 'draft'); assert.ok(soon.due);
  assert.equal(d('Remind me to finish every report by Friday').repeats, undefined);
  assert.equal(macCommandOf('set_timer', { amount: 10, unit: 'minutes' }, 'Set a 10 minute timer, I do this every hour')?.kind, 'set_timer');
});
proves({ ...C, id: 'v69.s5.b1.a_dated_reminder_keeps_its_day_when_the_every_is_what_it_says', sourceRef: 'senses/reminderDraft.ts draftReminder' }, () => {
  const vet = draftReminder('Remind me to ask the vet about pills every 8 hours tomorrow at 3 PM', AT) as { kind: string; due?: Date; repeats?: string };
  assert.equal(vet.repeats, undefined); assert.equal(vet.kind, 'draft'); assert.deepEqual([vet.due?.getDate(), vet.due?.getHours()], [12, 15]);
});
await provesAsync({ ...C, id: 'v69.s5.b1.no_card_no_timer_and_nothing_dispatched', sourceRef: 'reminderCreate.ts addReminderFromWords; commandRead.ts commandOutcome; deepTools.ts macCommandOf' }, async () => {
  let dispatched = 0;
  const line = await addReminderFromWords(STRETCH, ctxOf({ turnIndex: 1, sessionId: 's' }), { now: () => AT, dispatch: (async () => { dispatched++; return { status: 'refused', reason: 'x' }; }) as never, review: (async () => { dispatched++; return { approved: false, args: {} }; }) as never });
  assert.equal(line.text, refusal('every 30 minutes', '30-minute timer to stretch')); assert.equal(line.made, false); assert.equal(dispatched, 0);
  const read = commandOutcome({ kind: 'timer', action: 'set', amount: 30, unit: 'minutes', label: 'stretch' } as never, STRETCH, AT);
  assert.equal(read.command?.kind, 'add_reminder');
  assert.equal(macCommandOf('set_timer', { amount: 30, unit: 'minutes', label: 'stretch' }, STRETCH)?.kind, 'add_reminder');
  const add = macCommandOf('add_reminder', { title: 'Stretch', time: 'every 30 minutes' }, STRETCH) as { kind: string; fields?: unknown };
  assert.equal(add.kind, 'add_reminder'); assert.equal(add.fields, undefined);
});

proves({ ...C, id: 'v69.s5.b1.an_hourly_thing_beside_a_timer_is_no_repeat', sourceRef: 'reminderDraft.ts timerRepeats; commandRead.ts commandOutcome; deepTools.ts macCommandOf' }, () => {
  for (const [said, amount, unit] of [['Set a one hour timer. What is a fair hourly rate for a plumber?', 1, 'hours'], ['Set a 60 minute timer for my hourly check-in', 60, 'minutes'], ['Set a one hour timer, I do this every hour', 1, 'hours']] as const) {
    const read = commandOutcome({ kind: 'timer', action: 'set', amount, unit, label: '' } as never, said, AT).command as { kind?: string; ms?: number } | null;
    assert.deepEqual([read?.kind, read?.ms], ['set_timer', 3_600_000], said);
    assert.equal(macCommandOf('set_timer', { amount, unit }, said)?.kind, 'set_timer', said);
  }
  for (const said of ['Remind me to send Sam the hourly rate', 'Remind me to make every minute count']) assert.equal(draftReminder(said, AT).kind, 'draft', said);
  assert.equal(repeatsEvery('Remind me every second Tuesday to put the bins out'), null);
});
proves({ ...C, id: 'v69.s5.b1.other_ways_of_saying_a_repeat_are_refused', sourceRef: 'reminderDraft.ts repeatsEvery, repeatLine' }, () => {
  for (const [said, once] of [
    ['Remind me to stretch every 30 minutes this afternoon', '30-minute timer'], ['Remind me to take my antibiotics every 2 hours today', '2-hour timer'],
    ['Remind me every 1.5 hours to walk', '90-minute timer'], ['Remind me every 20-30 minutes to blink', 'reminder'], ['Remind me every quarter hour to sip', '15-minute timer'],
    ['Remind me at 30 minute intervals to stretch', '30-minute timer'], ['remind me hourly to drink', '1-hour timer'], ['Remind me every 30 minutes to stretch for 5 minutes', '30-minute timer'],
  ] as const) {
    const d = draftReminder(said, AT) as { kind: string; repeats?: string; sentence?: string };
    assert.equal(d.kind, 'unclear', said); assert.ok(d.repeats, said); assert.match(d.sentence!, new RegExp(`want a single ${once}\\b`), `${said} -> ${d.sentence}`);
  }
  const said = 'Remind me every 30 minutes to stretch for 5 minutes';
  assert.equal(commandOutcome({ kind: 'timer', action: 'set', amount: 30, unit: 'minutes', label: 'stretch' } as never, said, AT).command?.kind, 'add_reminder');
  assert.equal(macCommandOf('set_timer', { amount: 30, unit: 'minutes' }, said)?.kind, 'add_reminder');
});

/* ── B2: a mail summary says how much of the inbox it was ── */
const WED = new Date(2026, 2, 11, 15);   // a Wednesday
const msg = (i: number, unread: boolean) => ({ ref: `acct/${i}`, account: 'gmail', subject: `Subject ${i}`, from: `Sender ${i} <s${i}@example.com>`, unread, date: new Date(2026, 2, 11, 14, 60 - i).toISOString() });
const mails = (n: number, unreadAt: number[] = []) => Array.from({ length: n }, (_, i) => msg(i + 1, unreadAt.includes(i + 1)));
const SUMMARY = 'They are about work.';
function mailRig(value: Record<string, unknown>) {
  const reads: any[] = [], bodies: string[] = [], brained: string[] = [], shown: string[] = [];
  let now = WED.getTime();
  const dispatch = (async (req: { id: string; args: any }) => {
    if (req.id === 'sense.mail.read') { reads.push(req.args); return { status: 'ran', result: { value: { mode: req.args.mode, unread: 0, matched: 0, accounts: ['gmail'], messages: [], ...value } } }; }
    bodies.push(req.args.ref);
    return { status: 'ran', result: { value: { ref: req.args.ref, account: 'gmail', subject: 's', from: 'f', body: 'hello', truncated: false } } };
  }) as never;
  const brain = { source: 'qwen-local', label: 'q', respond: async (t: string) => { brained.push(t); return SUMMARY; } } as unknown as TaiResponder;
  const r = withReaders(brain, { dispatch, now: () => new Date(now) });
  const say = (text: string, o: Record<string, unknown> = {}) => r.respond(text, ctxOf({ turnIndex: 1, sessionId: 's', history: [], onText: (t: string) => shown.push(t), ...o }));
  return { say, reads, bodies, brained, shown, later: (ms: number) => { now += ms; } };
}
const inbox = () => mailRig({ messages: mails(10, [1, 5, 7]), unread: 5, matched: 40 });
proves({ ...C, id: 'v69.s5.b2.unread_and_this_week_are_read_from_his_words', sourceRef: 'senses/readers.ts mailRequest, mailRangeBounds, nextMailAsk' }, () => {
  assert.equal((mailRequest('Summarize my unread emails') as { unread?: boolean }).unread, true);
  assert.equal(mailRequest('Summarize all my emails from this week')?.range, 'week');
  assert.equal(Date.parse(mailRangeBounds('week', WED).since), new Date(2026, 2, 8).getTime(), 'the Sunday before, local midnight');
  assert.equal(nextMailAsk('what are the next three events on my calendar'), null);
  assert.deepEqual(nextMailAsk('next two please'), { kind: 'next', n: 2, named: false });
});
await provesAsync({ ...C, id: 'v69.s5.b2.summarize_my_inbox_says_three_of_forty_and_what_is_still_unread', sourceRef: 'readers.ts withReaders summarize, mailCountLine' }, async () => {
  const w = inbox(), out = await w.say('Summarize my inbox');
  assert.deepEqual(w.bodies, ['acct/1', 'acct/2', 'acct/3']);
  for (const s of ['That\'s your 3 newest of 40.', 'Still unread: Sender 5, “Subject 5”; Sender 7, “Subject 7”; and 2 more.', 'I can read you the next three if you ask.']) {
    assert.ok(out.includes(s), `${s} in ${out}`); assert.ok(w.shown.join('').includes(s), `shown: ${s}`);
  }
});
await provesAsync({ ...C, id: 'v69.s5.b2.unread_week_floor_and_small_inboxes', sourceRef: 'readers.ts mailPart, mailCountLine' }, async () => {
  const u = mailRig({ messages: mails(10, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), unread: 12, matched: 12 });
  assert.match(await u.say('Summarize my unread emails'), /That's your 3 newest unread of 12\./); assert.equal(u.reads[0].mode, 'unread');
  const wk = mailRig({ messages: mails(5), matched: 5 }), said = await wk.say('Summarize all my emails from this week');
  assert.equal(wk.reads[0].since, mailRangeBounds('week', WED).since); assert.equal(wk.reads[0].until, mailRangeBounds('week', WED).until);
  assert.match(said, /from this week\./);
  assert.match(await mailRig({ messages: mails(5), matched: 5, windowExhausted: true }).say('Summarize my inbox'), /at least 5/);
  assert.match(await mailRig({ messages: mails(3), matched: 3 }).say('Summarize my inbox'), /That's all 3 of your emails\./);
  assert.match(await mailRig({ messages: mails(1), matched: 1 }).say('Summarize my inbox'), /That's your only email\./);
  const part = mailRig({ messages: mails(3), matched: 3, coverage: 'partial', accountResults: [{ accountId: 'a', kind: 'icloud', name: 'iCloud', status: 'timeout' }] });
  const note = await part.say('Summarize my inbox');
  assert.ok(note.indexOf('I couldn\'t read iCloud') >= 0 && note.indexOf('I couldn\'t read iCloud') < note.indexOf('That\'s all 3'), note);
});
await provesAsync({ ...C, id: 'v69.s5.b2.none_unread_or_none_this_week_opens_nothing', sourceRef: 'readers.ts summarize (no picks)' }, async () => {
  for (const q of ['Summarize my unread emails', 'Summarize all my emails from this week']) {
    const w = mailRig({}), out = await w.say(q);
    assert.match(out, /\bno\b|nothing|none/i, out); assert.deepEqual([w.bodies, w.brained], [[], []], q);
  }
});
await provesAsync({ ...C, id: 'v69.s5.b2.the_next_three_come_from_the_same_read', sourceRef: 'readers.ts nextAsked' }, async () => {
  const w = inbox(), first = await w.say('Summarize my inbox');
  await w.say('Read me the next three');
  assert.equal(w.reads.length, 1, 'no new list read'); assert.deepEqual(w.bodies.slice(3), ['acct/4', 'acct/5', 'acct/6']);
  const history = [{ id: 'a', role: 'assistant', generatedText: first }];
  const y = inbox(); await y.say('Summarize my inbox'); await y.say('Yes please', { history });
  assert.deepEqual(y.bodies.slice(3), ['acct/4', 'acct/5', 'acct/6'], 'a bare yes to her offer'); assert.equal(y.reads.length, 1);
  for (const [why, o, wait] of [['no offer last', { history: [{ id: 'a', role: 'assistant', generatedText: 'Shall I dim the lights?' }] }, 0], ['another conversation', { history, sessionId: 'z' }, 0], ['after ten minutes', { history }, 10 * 60_000 + 1]] as const) {
    const n = inbox(); await n.say('Summarize my inbox'); n.later(wait);
    await n.say('Yes please', o);
    assert.equal(n.bodies.length, 3, why); assert.equal(n.brained.at(-1), 'Yes please', why);
  }
  const all = mailRig({ messages: mails(4), matched: 4 }); await all.say('Summarize my inbox'); await all.say('Read me the next three');
  const done = await all.say('Read me the next three');
  assert.equal(all.bodies.length, 4); assert.match(done, /all/i);
});
await provesAsync({ ...C, id: 'v69.s5.b2.next_one_is_about_mail_only_right_after_the_summary_unless_he_says_emails', sourceRef: 'readers.ts nextAsked, nextMailAsk' }, async () => {
  const elsewhere = { history: [{ id: 'b', role: 'assistant', generatedText: 'Here is a song you might like.' }] };
  for (const q of ['Next one', 'Give me the next one']) {
    const w = inbox(); await w.say('Summarize my inbox'); await w.say(q, elsewhere);
    assert.equal(w.bodies.length, 3, q); assert.equal(w.brained.at(-1), q, q);
  }
  const named = inbox(); await named.say('Summarize my inbox'); await named.say('Read me the next three emails', elsewhere);
  assert.deepEqual(named.bodies.slice(3), ['acct/4', 'acct/5', 'acct/6']);
  const two = inbox(), first = await two.say('Summarize my inbox'); await two.say('next two please', { history: [{ id: 'a', role: 'assistant', generatedText: first }] });
  assert.deepEqual(two.bodies.slice(3), ['acct/4', 'acct/5']);
});
await provesAsync({ ...C, id: 'v69.s5.b2.a_failed_account_narrows_the_count_to_the_one_read', sourceRef: 'readers.ts mailPart (within), mailCountLine' }, async () => {
  const w = mailRig({ messages: mails(1), matched: 1, coverage: 'partial', accountResults: [{ accountId: 'i', kind: 'icloud', name: 'iCloud', status: 'ok' }, { accountId: 'g', kind: 'gmail', name: 'Gmail', status: 'timeout' }] });
  const out = await w.say('Summarize my inbox'), note = out.indexOf('I couldn\'t read Gmail'), count = out.indexOf('That\'s your only email in iCloud.');
  assert.ok(note >= 0 && count > note, out);
});
proves({ ...C, id: 'v69.s5.b2.the_routing_line_says_apples_cloud_may_read_mail', sourceRef: 'localBrain.ts routingRuleInWords' }, () => {
  const on = routingRuleInWords('automatic', { appleCloud: true, autoEscalate: true });
  assert.doesNotMatch(on, /never go/); assert.match(on, /Mail/); assert.match(on, /MacGPT never sees them/);
  assert.match(routingRuleInWords('automatic', { appleCloud: false, autoEscalate: true }), /private cloud is off/);
});

/* ── B3: the morning brief ── */
await provesAsync({ ...C, id: 'v69.s5.b3.good_morning_tia_brings_the_brief', sourceRef: 'triggers/nextConversation.ts GREETING, withTriggerNotices' }, async () => {
  const notice = { id: 'n', triggerId: 'trg-morning-brief', name: 'Brief', at: 1, kind: 'brief', headline: 'Good morning. Two things today.', text: 'Good morning. Two things today. One, two.' };
  const brain = { source: 'qwen-local', label: 'q', respond: async () => 'It is sunny.' } as unknown as TaiResponder;
  const ask = (t: string) => withTriggerNotices(brain, { notices: async () => [notice], consume: async () => undefined, present: async () => undefined, waitMs: 500 }).respond(t, ctxOf({ turnIndex: 1, onRoute: () => {}, onText: () => {} }));
  for (const g of ['Good morning, TIA', 'Good morning, Tia.', 'Hey TIA', 'TIA', 'Good morning, Tai', 'Good morning']) assert.equal(await ask(g), 'Two things today. Want the rest?', g);
  for (const g of ['Good morning, Tiana', 'TIA what is the weather']) assert.equal(await ask(g), 'It is sunny.', g);
});

/* ── B5: a reminder she did not set is never claimed ── */
proves({ ...C, id: 'v69.s5.b5.what_counts_as_a_claim_of_a_reminder', sourceRef: 'capabilities/actionState.ts claimsReminder' }, () => {
  for (const s of ['I\'ll remind you to stretch.', 'I’ll remind you.', 'Got it, a 30-minute reminder to stretch.', 'I\'ve set a reminder for 3 PM.', 'I set a timer for 30 minutes.', 'Your reminder is set.', 'I\'ll set a 30-minute timer.']) assert.equal(claimsReminder(s), true, s);
  for (const s of ['Want me to set a reminder?', 'I\'ll remind you if you like.', 'No reminder is set.', 'I haven\'t set a reminder.', 'I\'ll remind you that we said Tuesday.', refusal('every 30 minutes', '30-minute timer to stretch'), 'Remember to stretch.']) assert.equal(claimsReminder(s), false, s);
});
let tn = 0;
async function truth(pieces: string[], o: { first?: unknown[]; routes?: unknown[]; stream?: boolean; turnId?: string; text?: string; history?: unknown[] } = {}) {
  const shown: string[] = [], patches: any[] = [], stream = o.stream ?? true;
  const inner = { source: 'qwen-local', label: 's', streaming: true, respond: async (_t: string, c: Ctx) => {
    for (const r of o.first ?? []) c.onRoute?.(r as never);
    if (stream) for (const p of pieces) c.onText?.(p);
    for (const r of o.routes ?? []) c.onRoute?.(r as never);
    return pieces.join('');
  } } as unknown as TaiResponder;
  const out = await withActionTruth(inner).respond(o.text ?? 'Remind me to stretch.', ctxOf({ turnIndex: 1, sessionId: 's', currentTurnId: o.turnId ?? `v69-${++tn}`, history: o.history ?? [], onText: (t: string) => shown.push(t), onRoute: (r: unknown) => patches.push(r) }));
  return { out, shown: shown.join(''), patches };
}
const done = (kind: string) => ({ macCommand: { kind, outcome: 'done', steps: [{ cmd: { kind }, line: 'ok', outcome: 'done' }] } });
const PIECES = ['Sure thing. ', 'I\'ll remind you to stretch. ', 'Stand up tall. ', 'Your reminder is set. ', 'Bye.'];
for (const stream of [true, false]) await provesAsync({ ...C, id: `v69.s5.b5.an_unmade_reminder_is_replaced_once_and_the_rest_stands_${stream ? 'streamed' : 'unstreamed'}`, sourceRef: 'capabilities/actionTruth.ts withActionTruth, REMINDER_NOT_SET' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  const r = await truth(PIECES, { stream });
  assert.ok(!/remind you to|reminder is set/.test(r.out) && !/remind you to|reminder is set/.test(r.shown), r.shown);
  assert.equal(r.out.split(REMINDER_NOT_SET).length, 2, 'said once');
  assert.ok(r.patches.some(p => p.reminderClaim === 'replaced'));
  assert.equal(r.out.replace(/\s+/g, ' ').trim(), `Sure thing. ${REMINDER_NOT_SET} Stand up tall. Bye.`);
  if (stream) assert.equal(r.shown, r.out);
});
await provesAsync({ ...C, id: 'v69.s5.b5.an_unstreamed_claim_beside_a_question_or_a_no_is_still_replaced', sourceRef: 'actionTruth.ts withActionTruth (unstreamed reply), actionState.ts claimsReminder' }, async () => {
  for (const reply of ['I\'ll remind you to stretch. Anything else?', 'No problem. I\'ll remind you to stretch.', 'No problem, I\'ll remind you to stretch.', 'Not to worry, your reminder is set.']) {
    const r = await truth([reply], { stream: false });
    assert.ok(!r.out.includes('remind you to') && r.out.includes(REMINDER_NOT_SET), `${reply} -> ${r.out}`);
  }
});
await provesAsync({ ...C, id: 'v69.s5.b5.a_done_step_or_an_earlier_one_lets_her_words_stand', sourceRef: 'actionTruth.ts ringsOn, asksOfEarlier' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  const claim = 'I\'ve set a reminder for 3 PM.';
  for (const kind of ['set_timer', 'add_reminder']) for (const stream of [true, false]) assert.equal((await truth([claim], { routes: [done(kind)], stream })).out, claim, `${kind} ${stream} (patch after her words)`);
  const history = [{ id: 'a', role: 'assistant', generatedText: 'Done.', route: done('add_reminder') }];
  assert.equal((await truth(['Yes, your reminder is set for 3 PM.'], { text: 'Did you set it?', history })).out, 'Yes, your reminder is set for 3 PM.');
  assert.equal((await truth([claim], { text: 'Can you remind me to buy milk?', history })).out, REMINDER_NOT_SET);
});
await provesAsync({ ...C, id: 'v69.s5.b5.a_declined_card_is_said_to_be_declined', sourceRef: 'actionTruth.ts withActionTruth (actionStatesFor)' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  setActionState({ turnId: 'v69-declined', capabilityId: 'sense.reminders.create', title: 'Create reminder', state: 'refused', by: 'owner' });
  const r = await truth(['Your reminder is set.'], { turnId: 'v69-declined' });
  assert.equal(r.out.trim(), 'Correction: Create reminder: not done; you declined.');
  resetActionStatesForTests();
});

const before_ = (generatedText: string, route?: unknown) => [{ id: 'a', role: 'assistant', generatedText, ...(route ? { route } : {}) }];
await provesAsync({ ...C, id: 'v69.s5.b5.true_talk_of_a_reminder_or_timer_stands_word_for_word', sourceRef: 'actionTruth.ts saysItself, reminderTalk; actionState.ts claimsReminder, asksForReminder' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  const history = before_('Done.', done('set_timer'));
  const cases: Array<[string, string[], Parameters<typeof truth>[1]]> = [
    ['Check my mail', ['Your newest email is from Sam, “Reminder about your appointment scheduled for Jan 5”.'], { first: [{ answeredBy: 'none', tier: 'rules', intent: 'mail', read: 'host-first' }] }],
    ['Summarize my inbox', ['Sam wrote about the flat. ', 'Still unread: Sam, “I\'ll remind you about rent”.'], {}],
    ['What do I have this afternoon?', ['You have a reminder set for 4 PM to pick up the dry cleaning.'], {}],
    ['How does a smoke alarm work?', ['Then the alarm is set off.'], {}],
    ['Write me a countdown page', ['I added a timer to the page.'], {}],
    ['Thanks', ['Your timer\'s set for ten minutes.'], { history }],
    ['Will it ring if I close LocAI?', ['Yes, and I\'ll remind you when it ends.'], { history }],
  ];
  for (const [text, pieces, o] of cases) for (const stream of [true, false]) {
    const r = await truth(pieces, { ...o, text, stream }), want = pieces.join('');
    assert.equal(r.out, want, `${text} (stream=${stream})`); if (stream) assert.equal(r.shown, want, text);
  }
});
await provesAsync({ ...C, id: 'v69.s5.b5.a_claim_he_asked_for_or_of_her_own_is_replaced', sourceRef: 'actionState.ts asksForReminder, claimsReminder' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  for (const [text, reply, history] of [
    ['remind me in half an hour to stretch', 'Got it, a 30-minute reminder to stretch.', []],
    ['Yes please', 'Your reminder is set.', before_('Want me to set a reminder for that?')],
    ['Hello', 'I\'ll remind you to stretch.', []],
  ] as const) for (const stream of [true, false]) {
    const r = await truth([reply], { text, history: [...history], stream });
    assert.equal(r.out, REMINDER_NOT_SET, `${text} (stream=${stream})`); if (stream) assert.equal(r.shown, REMINDER_NOT_SET, text);
  }
});

/* ── B4: a waiting card gives one Mac notice. The clock is driven from here. ── */
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(2026, 2, 11, 12).getTime() });
const turns = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };
const tick = async (ms: number) => { await turns(); mock.timers.tick(ms); await turns(); };
const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
const native: Array<{ op: string; id: string }> = [];
const of = (op: string) => native.filter(n => n.op === op).map(n => n.id);
function rig(prefs: Record<string, unknown> = {}) {
  native.length = 0;
  standing.setStandingTransportForTests((async (url: string) => (String(url).endsWith('/prefs') ? json({ seeApps: true, speakUp: 'important', quietHours: null, ...prefs }) : json({}))) as typeof fetch);
  setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)) as { module: string; op: string; args: { id: string } };
    const ok = operationsOf(b.module).includes(b.op);
    if (ok) native.push({ op: b.op, id: b.args.id });
    return new Response(`${JSON.stringify(ok ? { t: 'result', result: { shown: true }, receipt: { callId: 'c' } } : { t: 'error', code: 'failed', message: 'no' })}\n`, { status: 200 });
  }) as typeof fetch);
  setNotifyActivityForTests({ append: async () => {}, note: async () => {}, verify: async () => {} });
  forgetStandingPrefs(); resetNeedsForTests();
}
const host = { openToday: () => {}, openNeed: () => {} } as unknown as StandingHost;
let away = true;
const watch = () => watchApprovalsForNotices(host, { afterMs: 100, everyMs: 50, looking: () => !away });
const card = () => { void requestToolApproval({ name: 'tai_reminder', args: {}, providerLabel: 'TIA', provider: 'tai' }); return getPendingApprovals().at(-1)!.id; };
const answer = (approved: boolean) => { for (const a of [...getPendingApprovals()]) settleApproval(a.id, { approved, args: {} }); };

await provesAsync({ ...C, id: 'v69.s5.b4.one_notice_a_card_taken_back_when_answered', sourceRef: 'standing/live.ts watchApprovalsForNotices' }, async () => {
  for (const approved of [true, false]) {
    away = true; rig(); const off = watch(); card();
    await tick(100); await tick(5_000); await tick(60_000);
    assert.equal(of('show').length, 1, 'one notice however long it waits'); assert.match(of('show')[0]!, /approval/);
    const need = activeNeeds()[0]!;
    assert.deepEqual(targetOfNotice(noticeIdOf(need)), need.target, 'the click opens the card');
    assert.equal(of('show')[0], noticeIdOf(need).replace(/[^A-Za-z0-9.:_-]+/g, '-'));
    card(); await tick(100); await tick(5_000);
    assert.equal(of('show').length, 2, 'a second card gets its own'); assert.notEqual(of('show')[0], of('show')[1]);
    answer(approved); await tick(10);
    assert.deepEqual(of('cancel').sort(), of('show').sort(), `taken back (approved=${approved})`);
    off();
  }
});
await provesAsync({ ...C, id: 'v69.s5.b4.none_when_settled_early_looking_quiet_off_or_stopped', sourceRef: 'standing/live.ts watchApprovalsForNotices, notify' }, async () => {
  away = true; rig(); let off = watch(); card(); await tick(50); answer(true); await tick(5_000);
  assert.deepEqual(of('show'), [], 'settled before its moment');
  off(); rig(); away = false; off = watch(); card(); await tick(100); await tick(50); await tick(50);
  assert.deepEqual(of('show'), [], 'he is looking');
  away = true; await tick(50); await tick(50); await tick(5_000);
  assert.equal(of('show').length, 1, 'once he looks away'); answer(true); await tick(10); off();
  for (const p of [{ quietHours: { start: '09:00', end: '17:00' } }, { speakUp: 'off' }]) {
    rig(p); off = watch(); card(); await tick(100); await tick(5_000);
    assert.deepEqual(of('show'), [], JSON.stringify(p)); answer(true); await tick(10); off();
  }
  rig(); watch()(); card(); await tick(100); await tick(5_000);
  assert.deepEqual(of('show'), [], 'watcher stopped'); answer(true);
});
await provesAsync({ ...C, id: 'v69.s5.b4.a_shown_notice_is_taken_back_when_the_watcher_stops_or_the_page_goes', sourceRef: 'standing/live.ts watchApprovalsForNotices takeBack, pagehide' }, async () => {
  for (const how of ['stop', 'pagehide'] as const) {
    away = true; rig(); const off = watch(); card(); await tick(100); await tick(5_000);
    assert.equal(of('show').length, 1, how);
    if (how === 'stop') off(); else window.dispatchEvent(new Event('pagehide'));
    await tick(10);
    assert.deepEqual(of('cancel'), of('show'), how);
    off(); answer(false); await tick(10);
  }
});
mock.timers.reset();
standing.setStandingTransportForTests(null); setNativeTransportForTests(null); setNotifyActivityForTests(null);

provesStatic({ ...S, id: 'v69.s5.b4.startStanding_starts_it_with_a_window_only', sourceRef: 'standing/live.ts startStanding' }, () => {
  assert.match(readFileSync('src/utils/tai/standing/live.ts', 'utf8'), /const offCards = o\.windowless \? \(\) => \{\} : watchApprovalsForNotices\(host\);/);
});

finishEvidenceSuite('v69-s5-safety-and-daily-use');

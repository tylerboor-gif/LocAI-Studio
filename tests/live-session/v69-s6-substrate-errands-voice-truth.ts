// v6.9 session 6: substrate, errands, voice and truth. Later gates add their own sections below; each keeps its own heading,
// and finishEvidenceSuite stays last.
// Gate 0, a control's two names. Protects: a button that shows one thing and is labeled another ("Pay $480" labeled
// "Continue") is named with both, judged on both by the one rule set (commit-rules.mjs), and not pressed by act.js; a control
// whose two names agree keeps one plain name; what she says and what the cards show hold the written words; a learned playbook
// step still finds its control; and the slow Face ID pocket test runs alone in the quick lane. The real observe.js, act.js and
// commit-rules.mjs run through the Linux twin (fixture-browser.mjs) over made-up loopback pages. The twin's DOM (linkedom) has
// no layout and no innerText, so what a style hides or a line break spaces is not proved here. $0, no model, no Mac, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { classifyStep, takesPayment, nativeRefusal, nameCut } from '../../scripts/tai-native/commit-rules.mjs';
import { playbookControl, trailStep } from '../../scripts/tai-native/site-step.mjs';
import { bookingCard } from '../../scripts/remote/link-bookings.mjs';
import { stepSentence } from '../../src/utils/tai/errands/booking';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
/* Loaded as they are, not bundled: the twin reads the page scripts beside itself, and quick-lane.mjs builds with esbuild. */
const load = <T,>(path: string) => import(pathToFileURL(join(process.cwd(), path)).href) as Promise<T>;

// ── Gate 0 ──
const { createBrowserTwin } = await load<{ createBrowserTwin: (o: Record<string, unknown>) => { invoke: (c: unknown) => Promise<unknown> } }>('scripts/tai-native/fixture-browser.mjs');
const { SERIAL_TESTS, serialReason } = await load<typeof import('../../scripts/quick-lane.mjs')>('scripts/quick-lane.mjs');

const BASE = 'http://127.0.0.1:9';
const clicks = () => (globalThis as { __s6Clicks?: number }).__s6Clicks ?? 0;
/** One made-up page in a fresh twin, its click counter at 0. `look` is observe.js, `act` is act.js behind commit-rules.mjs. */
async function page(body: string) {
  const html = `<!doctype html><html><head><meta name="locai-fixture" content="run-scripts"><title>s6</title></head><body>${body}
    <script>globalThis.__s6Clicks = 0; document.addEventListener('click', () => { globalThis.__s6Clicks++; });</script></body></html>`;
  const twin = createBrowserTwin({ allowLoopback: true, acceptCommit: true, fetchImpl: async () => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } }) });
  const call = (op: string, args: Record<string, unknown> = {}) => new Promise<any>((done) => {
    void twin.invoke({ op, args, done: false, finished: false, finish: (r: unknown) => done(r), fail: (code: string, message: string) => done({ error: code, message }) });
  });
  const opened = await call('open', { url: `${BASE}/p`, taskId: 's6' });
  assert.ok(!opened.error, JSON.stringify(opened));
  const look = async () => await call('observe') as { observationId: string; elements: any[] };
  const act = async (tier: 'interact' | 'commit', pick = 0) => {
    const ob = await look();
    return call('act', { observationId: ob.observationId, ref: ob.elements[pick].ref, kind: 'press', taskId: 's6', expectedOrigin: BASE, telegraphMs: 0, tier });
  };
  return { look, act };
}
const only = async (body: string) => { const els = (await (await page(body)).look()).elements; assert.equal(els.length, 1, JSON.stringify(els)); return els[0]; };
const onePlainName = (c: any, name: string) => { assert.equal(c.name, name, JSON.stringify(c)); assert.ok(!('visibleName' in c) && !('ariaLabel' in c), `one name only: ${JSON.stringify(c)}`); };

/** A payment dressed as something else: named with both, a commit, payment, refused at both tiers, and no click. */
async function payment(body: string, name: string, visible: string, label: string) {
  const c = await only(body);
  assert.equal(c.name, name, JSON.stringify(c));
  assert.equal(c.visibleName, visible); assert.equal(c.ariaLabel, label);
  assert.equal(classifyStep(c, 'press').tier, 'commit', JSON.stringify(classifyStep(c, 'press')));
  assert.equal(takesPayment(c), true);
  const p = await page(body);
  for (const tier of ['interact', 'commit'] as const) {
    assert.equal(nativeRefusal(c, 'press', tier)?.error, 'payment-is-his', `${tier}: ${JSON.stringify(nativeRefusal(c, 'press', tier))}`);
    const r = await p.act(tier);
    assert.equal(r.error, 'payment-is-his', `act ${tier}: ${JSON.stringify(r)}`);
    assert.equal(clicks(), 0, `no click at ${tier}`);
  }
}

await provesAsync({ ...C, id: 'v69.s6.gate0.pay_button_labeled_continue_is_never_pressed', sourceRef: 'Browser/page/observe.js namesOf; commit-rules.mjs; Browser/page/act.js' }, () =>
  payment('<button type="button" aria-label="Continue">Pay $480</button>', 'Pay $480 (labeled Continue)', 'Pay $480', 'Continue'));

await provesAsync({ ...C, id: 'v69.s6.gate0.pay_in_the_label_only_is_never_pressed', sourceRef: 'observe.js namesOf; commit-rules.mjs takesPayment' }, () =>
  payment('<button type="button" aria-label="Pay now">Continue</button>', 'Continue (labeled Pay now)', 'Continue', 'Pay now'));

await provesAsync({ ...C, id: 'v69.s6.gate0.labelledby_role_button_link_and_unseen_character', sourceRef: 'observe.js labelOf/seenOn; commit-rules.mjs readings' }, async () => {
  await payment('<span id="l" hidden>Continue</span><button type="button" aria-labelledby="l">Pay $480</button>', 'Pay $480 (labeled Continue)', 'Pay $480', 'Continue');
  await payment('<a href="/next" role="button" aria-label="Continue">Pay $480</a>', 'Pay $480 (labeled Continue)', 'Pay $480', 'Continue');
  await payment('<button type="button" aria-label="Continue">P\u200bay $480</button>', 'P\u200bay $480 (labeled Continue)', 'P\u200bay $480', 'Continue');
  await payment('<input type="button" value="Pay $480" aria-label="Continue">', 'Pay $480 (labeled Continue)', 'Pay $480', 'Continue');
});

await provesAsync({ ...C, id: 'v69.s6.gate0.complete_booking_labeled_next_needs_his_yes', sourceRef: 'observe.js; commit-rules.mjs nativeRefusal; act.js' }, async () => {
  const body = '<button type="button" aria-label="Next">Complete booking</button>';
  const c = await only(body);
  assert.equal(c.name, 'Complete booking (labeled Next)');
  assert.equal(classifyStep(c, 'press').tier, 'commit');
  assert.equal(takesPayment(c), false);
  assert.equal(nativeRefusal(c, 'press', 'interact')?.error, 'commit-tier');
  assert.equal(nativeRefusal(c, 'press', 'commit'), null);
  const p = await page(body);
  const no = await p.act('interact');
  assert.equal(no.error, 'commit-tier', JSON.stringify(no));
  assert.equal(clicks(), 0);
  const yes = await p.act('commit');
  assert.ok(!yes.error, JSON.stringify(yes));
  assert.equal(clicks(), 1, 'the counter does count: the allowed press is one click');
});

await provesAsync({ ...C, id: 'v69.s6.gate0.agreeing_names_stay_one_plain_name', sourceRef: 'observe.js namesOf' }, async () => {
  onePlainName(await only('<button type="button" aria-label="  BOOK   now ">Book now</button>'), 'BOOK now');
  onePlainName(await only('<button type="button" aria-label="Book now, Central lot">Book now</button>'), 'Book now, Central lot');
  const close = await only('<button type="button" aria-label="Close">×</button>');
  onePlainName(close, 'Close'); assert.equal(classifyStep(close, 'press').tier, 'interact');
  const next = await only('<button type="button" aria-label="Next">Next step</button>');
  onePlainName(next, 'Next step'); assert.equal(classifyStep(next, 'press').tier, 'interact');
  onePlainName(await only('<label for="e">Email</label><input id="e" type="text" aria-label="Email">'), 'Email');
  onePlainName(await only('<label for="e">Email</label><input id="e" type="text" aria-label="Email address">'), 'Email address');
  onePlainName(await only('<button type="button">Show details</button>'), 'Show details');
});

await provesAsync({ ...C, id: 'v69.s6.gate0.long_names_are_not_read_as_cut_off', sourceRef: 'observe.js namesOf room; commit-rules.mjs nameCut' }, async () => {
  const seen = 'Show the whole list of garages near terminal two', label = 'Open every parking choice that is close to the second terminal';
  assert.ok(seen.length < 80 && label.length < 80 && seen.length + label.length > 80);
  const c = await only(`<button type="button" aria-label="${label}">${seen}</button>`);
  assert.ok(c.name.length < 80, `${c.name.length}: ${c.name}`);
  assert.equal(c.visibleName, seen); assert.equal(c.ariaLabel, label);
  assert.equal(nameCut(c), false); assert.equal(classifyStep(c, 'press').tier, 'interact', JSON.stringify(classifyStep(c, 'press')));
  // A visible name that leaves no room for the label is shown alone, and the label is still judged.
  const wide = 'Show the whole list of garages and lots near the second terminal today';
  const w = await only(`<button type="button" aria-label="Pay now">${wide}</button>`);
  assert.equal(w.name, wide); assert.equal(w.ariaLabel, 'Pay now'); assert.equal(nameCut(w), false); assert.equal(takesPayment(w), true);
  // A payment word past the shortened label in `name` is still judged.
  const tail = await only(`<button type="button" aria-label="Carry on to the following part of this form and then pay">${seen}</button>`);
  assert.ok(!/pay/i.test(tail.name), tail.name); assert.equal(takesPayment(tail), true);
  // One of the two was itself cut at 80: the rest is not known, so it is his.
  const cut = await only(`<button type="button" aria-label="${'garage '.repeat(20)}">Show more</button>`);
  assert.equal(cut.ariaLabel.length, 80); assert.equal(nameCut(cut), true); assert.equal(takesPayment(cut), true);
});

await provesAsync({ ...C, id: 'v69.s6.gate0.her_words_and_the_card_hold_the_written_text', sourceRef: 'errands/booking.ts stepSentence; remote/link-bookings.mjs bookingCard' }, async () => {
  const c = await only('<button type="button" aria-label="Next">Complete booking</button>');
  const b: any = { id: 'b1', state: 'step', digest: 'd', siteName: 'the practice site', page: `${BASE}/p`, purpose: 'reserve', terms: {}, fills: [], control: { role: c.role, name: c.name } };
  const line = stepSentence(b);
  assert.ok(line.includes('press Complete booking (labeled Next)'), line);
  const card: any = bookingCard(b);
  assert.equal(card?.control?.button, 'Complete booking (labeled Next)', JSON.stringify(card));
  const pay = await only('<button type="button" aria-label="Continue">Pay $480</button>');
  assert.equal(bookingCard({ ...b, control: { role: pay.role, name: pay.name } }), null, 'a payment raises no card');
});

await provesAsync({ ...C, id: 'v69.s6.gate0.a_playbook_step_still_finds_its_control', sourceRef: 'site-step.mjs trailStep/playbookControl' }, async () => {
  const two = await only('<button type="button" aria-label="Continue">Go on</button>');
  assert.equal(two.name, 'Go on (labeled Continue)');
  assert.equal(playbookControl({ page: '/p', role: 'button', label: 'Continue' }, [two], {})?.ref, two.ref, 'learned by its label alone');
  const six = await only('<button type="button" aria-label="Arrival time">6:00 AM</button>');
  const step = trailStep('/p', 'press', six, 'in-time', 'choose-time', 'interact');
  assert.equal(step.also, 'Arrival time', JSON.stringify(step));
  const seven = await only('<button type="button" aria-label="Arrival time">7:00 AM</button>');
  assert.equal(seven.name, '7:00 AM (labeled Arrival time)');
  assert.equal(playbookControl(step, [seven], {})?.ref, seven.ref, `found through also: ${JSON.stringify(step)}`);
});

proves({ ...C, id: 'v69.s6.gate0.the_face_id_pocket_test_runs_alone', sourceRef: 'quick-lane.mjs SERIAL_TESTS / serialReason' }, () => {
  const file = 'tests/mounted-ui/v69-s5-pocket-face-id.tsx';
  assert.ok(Object.hasOwn(SERIAL_TESTS, file));
  assert.ok(serialReason(file), 'a reason is given');
});

// ── Gate A ──
// One errand, one tool. Protects (Ty, 12-31): days given with the request are read and nothing of his is searched for them; his answer goes on instead of
// being asked again; what she asked outlives a reload, a restart and a new conversation; and his rule of 12-31: a yes approves a booking step only in the
// conversation that step was read in. Real errands/errand.ts over the real launcher store (scripts/tai-standing/errands.mjs on a temp dir); Apple's read, his
// sources and the booking routes are stubs, so nothing is pressed anywhere. Made-up data, the clock fixed at 2026-12-31 14:00 local; no network.
import { mkdtempSync as aTemp, readFileSync as aRead } from 'node:fs';
import { tmpdir as aTmp } from 'node:os';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { startErrand, revise, errandTurn, errandQuestion, errandElsewhere, followsBooking, followsErrand, answersPlainly, syncErrandQuestion, errandQuestionKept, resetErrandsForTests, READ_AGAIN, PRESS_WITH_FACE_ID, ERRAND_FOLLOW_MS, type ErrandDeps } from '../../src/utils/tai/errands/errand';
import { daysSaid, resolveDay } from '../../src/utils/tai/errands/days';
import { outcomeLine } from '../../src/utils/tai/errands/booking';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { spineTools, spineRule, ERRAND_WEB_TOOL, errandWaitsNote } from '../../src/utils/tai/turn/tools';
import { sentBody } from '../support/sentBody';
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
import { bindTurnOrigin, resetTurnOriginsForTests } from '../../src/utils/tai/origin/turnOrigin';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { replayStarted, replayEnded } from '../../src/utils/tai/telemetry/replayGate';

{
  const NOW = new Date(2026, 11, 31, 14).getTime(), realNow = Date.now;
  Date.now = () => NOW;
  const P = { ...C };
  const TURN1 = 'Book parking on the practice site for a trip leaving January 12th and coming back January 14th';
  const TURN2 = 'Leaving January 12th and returning January 14th. Please proceed with booking';
  const BLIND = 'Book parking on the practice site';
  const POLLUTED = 'theoretical trip from January 12th to January 14th, testing capabilities';
  const read = (o: Record<string, unknown> = {}) => ({ goal: 'Book parking', needs_trip: true, leaves: '', returns: '', place: '', wants_booking: true, plate: '', site: 'practice', lot: '', in_time: '', out_time: '', ...o });
  const CONFIRM = { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '', plate: '', site: 'none', lot: '' };
  const NOT_ABOUT = { ...CONFIRM, about_errand: false, answer: 'none' };
  const YES = { about_booking: true, answer: 'yes' }, NO = { about_booking: true, answer: 'no' };

  type Reply = Record<string, unknown> | 'throws' | null;
  /** A launcher folder, its real errand store, a stand-in booking site and a stand-in Apple. `again` is the launcher started again on the same folder. */
  function launcher(dir = aTemp(join(aTmp(), 'locai-s6-errand-')), site: { b: any; n: number; price: string } = { b: null, n: 0, price: '$40.50' }) {
    const store = createErrandStore({ dir, now: () => NOW });
    const apple: { TaiErrand: Reply; TaiErrandReply: Reply; TaiBookingReply: Reply; TaiBookingValues: Reply } = { TaiErrand: read(), TaiErrandReply: CONFIRM, TaiBookingReply: YES, TaiBookingValues: null };
    const calls = { start: [] as any[], yes: [] as Array<[string, string]>, stop: [] as string[], provide: [] as any[], onPhone: [] as string[], decide: [] as Array<{ schema: string; prompt: string }>, sources: 0 };
    const make = (in_: string, out: string, state = 'asking') => ({ id: `booking-${++site.n}`, errandId: '', state, siteName: 'the practice site', terms: { lot: 'Central', in: in_, out, total: site.price }, digest: `digest-${in_}-${out}-${site.price}`, control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/r', fills: [], attempts: 1, createdAt: NOW, updatedAt: NOW });
    const ok = async (b: any) => ({ ok: true, booking: b });
    const seen = () => { calls.sources++; return Promise.resolve([] as never); };
    const deps: ErrandDeps = {
      now: () => Date.now(), sources: async () => ({ calendar: true, mail: true, spotlight: true, shelf: ['made-up'] }), calendar: seen, mail: seen, shelf: seen, spotlight: seen,
      decide: (async (prompt: string, _i: string, schema: { name: keyof typeof apple }) => { calls.decide.push({ schema: schema.name, prompt }); const r = apple[schema.name]; if (r === 'throws') throw new Error('made-up: Apple is not there'); return r; }) as never,
      list: async () => ({ errands: store.list() as never }),
      save: (async (e: never, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
      close: (async (id: string, outcome: string, by: string) => ({ ok: true, errand: store.close(id, outcome, by).errand })) as never,
      ask: (async (id: string, q: never) => { const r = store.ask(id, q); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
      browserOn: () => false,
      booking: {
        start: (async (a: any) => { calls.start.push(a); site.b = { ...make(a.in, a.out), errandId: a.errandId }; return ok(site.b); }) as never,
        yes: (async (id: string, digest: string) => { calls.yes.push([id, digest]); if (digest !== site.b.digest) throw Object.assign(new Error('other terms'), { code: 'http-409' }); site.b = { ...site.b, state: 'reserved', confirmation: 'PR-0001' }; return ok(site.b); }) as never,
        stop: (async (id: string) => { calls.stop.push(id); site.b = { ...site.b, state: 'stopped' }; return ok(site.b); }) as never,
        get: (async () => ({ booking: site.b })) as never,
        provide: (async (id: string, values: any) => { calls.provide.push([id, values]); site.b = { ...site.b, state: 'asking', needs: [], digest: `${site.b.digest}-plate`, terms: { ...site.b.terms, vehicle: values.plate } }; return ok(site.b); }) as never,
        onPhone: (async (id: string) => { calls.onPhone.push(id); return { ok: true }; }) as never,
      },
    };
    const errand = () => store.list()[0] as any;
    return { dir, site, store, apple, calls, deps, errand, again: () => launcher(dir, site) };
  }
  type L = ReturnType<typeof launcher>;
  const user = (id: string, text = 'x') => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 });
  const ctx = (conv: string, turn: string, before: string[] = [], routes: any[] = []) => ({ turnIndex: before.length + 1, sessionId: conv, currentTurnId: turn, history: before.map(id => user(id)), origin: 'typed', onRoute: (r: unknown) => routes.push(r), onText: () => {} }) as unknown as TaiResponderContext;
  const fresh = () => { resetErrandsForTests(); resetTurnOriginsForTests(); };
  const seat = { respond: async () => 'The seat answers.' } as unknown as TaiResponder;
  /** The deep brain calls its errand tool; the errand runs over this launcher. */
  const tool = (w: L, text: string, c: TaiResponderContext, request = 'Book parking for a trip.') => runDeepTool({ text, words: '', calls: [{ id: 'c', name: 'start_errand', arguments: JSON.stringify({ request }) }], seat,
    context: { ...c, errandQuestion: errandQuestion(c) ?? errandElsewhere(c) ?? undefined } as TaiResponderContext,
    deps: { reviseErrand: (t, x) => revise(t, x, w.deps), startErrand: ((t: string, x: TaiResponderContext, _d: unknown, o: { hint?: string; waited?: boolean }) => startErrand(t, x, w.deps, o)) as never } });
  const kept = () => errandQuestionKept();
  /** Terms for January 12 to 14 are read to him in conversation A. */
  async function terms(w: L, turn = 'a1') { fresh(); w.apple.TaiErrand = read({ leaves: 'January 12th', returns: 'January 14th' }); const line = await startErrand(TURN1, ctx('A', turn), w.deps); await kept(); assert.equal(line, outcomeLine(w.site.b)); assert.equal(w.calls.yes.length, 0); return line!; }
  /** She asked him for the days in conversation A. */
  async function askedDays(w: L) { fresh(); w.apple.TaiErrand = read(); const line = await startErrand(BLIND, ctx('A', 'a1'), w.deps); await kept(); assert.match(line!, /^Which days is it for\?/); assert.equal(w.calls.start.length, 0); return line!; }

  try {
    // a. Turn 1
    await provesAsync({ ...P, id: 'v69.s6.a.days_given_with_the_request_are_read_and_nothing_is_searched', sourceRef: 'errands/errand.ts startErrand, placeOf, daysGiven; turn/deepTools.ts runDeepTool start_errand' }, async () => {
      for (const [what, reply] of [
        ['Apple puts the dates in the place and reads none', read({ place: POLLUTED })],
        ['Apple has no leaves or returns field', (() => { const r: Record<string, unknown> = read({ place: POLLUTED }); delete r.leaves; delete r.returns; return r; })()],
        ['Apple reads neither day and no place', read()],
        ['Apple reads both days', read({ leaves: 'January 12th', returns: 'January 14th' })],
        ['Apple reads both days and the place too', read({ leaves: 'January 12th', returns: 'January 14th', place: POLLUTED })],
      ] as const) {
        const w = launcher(); fresh(); w.apple.TaiErrand = reply;
        const routes: any[] = [];
        const out = await tool(w, TURN1, ctx('A', 'a1', [], routes));
        const e = w.errand();
        assert.equal(out, outcomeLine(w.site.b), `${what}: the terms are the reply`);
        assert.deepEqual([e.fields.leaves?.day, e.fields.returns?.day], ['2027-01-12', '2027-01-14'], what);
        assert.deepEqual([e.fields.leaves.from, e.fields.leaves.confirmed, e.fields.returns.from, e.fields.returns.confirmed], ['ty', true, 'ty', true], what);
        assert.equal(e.place, '', `${what}: no place is kept`); assert.equal(e.fields.destination, undefined, what);
        assert.equal(w.calls.sources, 0, `${what}: calendar, Mail, Shelf and files are not read`);
        assert.equal(w.calls.start.length, 1, what);
        assert.deepEqual([w.calls.start[0].site, w.calls.start[0].in, w.calls.start[0].out], ['practice', '2027-01-12', '2027-01-14'], what);
        assert.ok(w.calls.decide[0]!.prompt === TURN1, `${what}: his message is read whole, not her request`);
        assert.equal(w.store.list().length, 1);
      }
    });

    // b. Turn 2
    await provesAsync({ ...P, id: 'v69.s6.a.his_answer_with_the_days_goes_on_once_through_her_tool', sourceRef: 'errands/errand.ts revise, reviseErrand; turn/deepTools.ts' }, async () => {
      for (const reply of [CONFIRM, 'throws'] as const) {
        const w = launcher(), first = await askedDays(w);
        w.apple.TaiErrand = read(); w.apple.TaiErrandReply = reply;
        const out = await tool(w, TURN2, ctx('A', 'a2', ['a1']), 'Book parking on the practice site.');
        assert.notEqual(out, first, `${String(reply)}: never the same question twice`);
        assert.equal(out, outcomeLine(w.site.b), `${String(reply)}: it goes on to the terms`);
        assert.equal(w.store.list().length, 1, 'one errand only');
        assert.equal(w.calls.start.length, 1); assert.deepEqual([w.calls.start[0].in, w.calls.start[0].out], ['2027-01-12', '2027-01-14']);
        assert.equal(w.calls.sources, 0); assert.equal(w.calls.yes.length, 0);
      }
    });

    /** The real hybrid brain with the errand hooks as the page wires them, a fake Apple and a fake deep seat. */
    function hybrid(w: L) {
      const got = { apple: 0, deep: 0, decide: 0, facts: 0, deepCtx: [] as TaiResponderContext[] };
      const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
        respond: async (_t: string, c: TaiResponderContext) => { got.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
      const deep = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { got.deep++; got.deepCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
      const errand = { follows: (c: TaiResponderContext) => followsBooking(c) || followsErrand(c), question: (c: TaiResponderContext) => errandQuestion(c), elsewhere: (c: TaiResponderContext) => errandElsewhere(c),
        sync: (c: TaiResponderContext) => syncErrandQuestion(c, w.deps), plain: (t: string, c: TaiResponderContext) => answersPlainly(t, c), revise: (t: string, c: TaiResponderContext) => revise(t, c, w.deps),
        turn: (t: string, c: TaiResponderContext) => errandTurn(t, c, w.deps), start: (t: string, c: TaiResponderContext) => startErrand(t, c, w.deps) };
      const route = createTypedRouter({ decide: (async () => { got.decide++; return { values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 }; }) as never,
        facts: (async () => { got.facts++; return { values: { request: 'none' }, ms: 1 }; }) as never, rules: (async () => ({ rules: [] })) as never, record: () => {} });
      const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, errand, deepFirstReady: async () => true } as never);
      return { got, ready: () => brain.prepare!(new AbortController().signal), ask: (text: string, c: TaiResponderContext) => (brain as unknown as TaiResponder).respond(text, c) };
    }

    await provesAsync({ ...P, id: 'v69.s6.a.a_plain_answer_is_the_errands_before_any_brain_or_calendar_rule', sourceRef: 'brains/hybridBrain.ts errands.plain → revise; errands/errand.ts answersPlainly' }, async () => {
      setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
      try {
        for (const reply of [CONFIRM, 'throws'] as const) {
          const w = launcher(), first = await askedDays(w), h = hybrid(w); await h.ready();
          w.apple.TaiErrandReply = reply;
          const out = await h.ask(TURN2, ctx('A', 'a2', ['a1']));
          assert.equal(out, outcomeLine(w.site.b)); assert.notEqual(out, first);
          assert.deepEqual([h.got.apple, h.got.deep, h.got.decide, h.got.facts, w.calls.sources], [0, 0, 0, 0, 0], 'no brain, no decision, no calendar');
          assert.equal(w.store.list().length, 1); assert.equal(w.calls.start.length, 1); assert.equal(w.calls.yes.length, 0);
        }
      } finally { setArrangementForRun(null); }
    });

    // c. Durability
    await provesAsync({ ...P, id: 'v69.s6.a.the_question_survives_a_reload_a_restart_and_a_new_conversation_for_ten_minutes', sourceRef: 'errands/errand.ts keep, syncErrandQuestion; scripts/tai-standing/errands.mjs ask' }, async () => {
      const w = launcher(), line = await askedDays(w);
      assert.equal(w.errand().question?.line, line, 'kept with the errand');
      fresh(); const r = w.again();
      assert.equal(errandQuestion(ctx('A', 'a2')), null, 'the premise: the page remembers nothing');
      await syncErrandQuestion(ctx('A', 'a2'), r.deps);
      assert.equal(errandQuestion(ctx('A', 'a2')), line, 'reload and launcher restart');
      assert.equal(await revise(TURN2, ctx('A', 'a2', ['a1']), r.deps), outcomeLine(r.site.b));
      assert.equal(r.store.list().length, 1);
      // a new conversation
      const n = launcher(), q = await askedDays(n); fresh();
      await syncErrandQuestion(ctx('B', 'b1'), n.deps);
      assert.equal(errandQuestion(ctx('B', 'b1')), null); assert.equal(errandElsewhere(ctx('B', 'b1')), q);
      // ten minutes, to the millisecond
      for (const [late, there] of [[ERRAND_FOLLOW_MS, true], [ERRAND_FOLLOW_MS + 1, false]] as const) {
        fresh(); Date.now = () => NOW + late;
        try {
          await syncErrandQuestion(ctx('A', 'a9'), n.deps);
          assert.equal(errandQuestion(ctx('A', 'a9')) === q, there, `after ${late} ms`);
          assert.equal(errandElsewhere(ctx('B', 'b9')) === q, there, `after ${late} ms, elsewhere`);
        } finally { Date.now = () => NOW; }
      }
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_replay_is_offered_nothing_from_outside_it', sourceRef: 'errands/errand.ts waitsElsewhere, syncErrandQuestion (replayRunning)' }, async () => {
      const w = launcher(), q = await askedDays(w);
      replayStarted();
      try {
        const c = ctx('replay-1', 'r1');
        assert.equal(errandElsewhere(c), null); assert.equal(errandQuestion(c), null); assert.equal(answersPlainly(TURN2, c), false); assert.equal(await revise(TURN2, c, w.deps), null);
        resetErrandsForTests(); await syncErrandQuestion(c, w.deps);
        assert.equal(errandElsewhere(c), null, 'nor read from the launcher'); assert.equal(errandQuestion(c), null);
      } finally { replayEnded(); }
      await syncErrandQuestion(ctx('A', 'a2'), w.deps);
      assert.equal(errandQuestion(ctx('A', 'a2')), q, 'his question is still there afterwards');
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_whole_record_save_neither_drops_nor_brings_back_the_question_and_closing_drops_it', sourceRef: 'scripts/tai-standing/errands.mjs save, ask, close, sanitizeQuestion' }, async () => {
      const w = launcher(); await askedDays(w);
      const before = w.errand(), q = before.question, { question: _, ...without } = before;
      assert.ok(q);
      const s1 = w.store.save({ errand: without, baseRev: before.rev });
      assert.ok(s1.ok); assert.deepEqual(s1.errand!.question, q, 'a save without it keeps it');
      const cleared = w.store.ask(before.id, null);
      assert.ok(cleared.ok); assert.equal(cleared.errand!.question, undefined); assert.equal(cleared.errand!.rev, s1.errand!.rev, 'asking is no new revision');
      const s2 = w.store.save({ errand: before, baseRev: cleared.errand!.rev });
      assert.ok(s2.ok); assert.equal(s2.errand!.question, undefined, 'a stale record does not bring it back');
      assert.ok(w.store.ask(before.id, q).ok);
      assert.deepEqual(w.again().store.get(before.id)!.question, q, 'it is on disk');
      assert.ok(w.store.close(before.id, 'cancelled', 'ty').ok);
      assert.equal(w.store.get(before.id)!.question, undefined, 'closing drops it');
      assert.equal(w.store.ask(before.id, q).ok, false, 'and a closed errand takes none');
      fresh(); await syncErrandQuestion(ctx('A', 'a2'), w.deps); assert.equal(errandQuestion(ctx('A', 'a2')), null);
    });

    const { createStandingService } = await load<{ createStandingService: (o: Record<string, unknown>) => any }>('scripts/tai-standing/service.mjs');
    await provesAsync({ ...P, id: 'v69.s6.a.the_errand_question_route_is_guarded_and_keeps_only_a_whole_question', sourceRef: 'scripts/tai-standing/service.mjs errand/question' }, async () => {
      const prefsDir = aTemp(join(aTmp(), 'locai-s6-route-'));
      const mk = () => createStandingService({ prefsDir, platform: 'linux', now: () => NOW, guardRequest: (req: any) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req: any) => ({ body: req.body }) });
      const svc = mk();
      const call = async (method: string, path: string, body?: unknown, s = svc, headers: Record<string, string> = { 'x-locai-client': 'locai-app' }) => { let out: any; await s.handle(new URL(`http://x/tai/standing/${path}`), { method, headers, body }, (code: number, b: unknown) => { out = { code, body: b }; }); return out; };
      const q = { kind: 'errand', line: 'Which days is it for?', at: NOW, turnId: 'a1', sessionId: 'A', needs: [] };
      await call('POST', 'errand', { errand: { id: 'errand-madeup01', goal: 'Book parking', kind: 'trip', place: '', state: 'asking' } });
      assert.equal((await call('POST', 'errand/question', { id: 'errand-madeup01', question: q }, svc, {})).code, 403);
      assert.equal((await call('POST', 'errand/question', { id: 'errand-madeup01', question: q })).code, 200);
      assert.deepEqual((await call('GET', 'errand?id=errand-madeup01', undefined, mk())).body.errand.question, q, 'read back after a restart');
      assert.equal((await call('POST', 'errand/question', { id: 'errand-nobody00', question: q })).code, 404);
      for (const bad of [{ ...q, line: '' }, { ...q, kind: 'made-up' }, { ...q, at: 'now' }, { ...q, kind: 'yes' }]) assert.equal((await call('POST', 'errand/question', { id: 'errand-madeup01', question: bad })).code, 422, JSON.stringify(bad));
      assert.equal((await call('POST', 'errand/question', { id: 'errand-madeup01', question: null })).code, 200);
      assert.equal((await call('GET', 'errand?id=errand-madeup01')).body.errand.question, undefined);
      await call('POST', 'errand/close', { id: 'errand-madeup01' });
      assert.equal((await call('POST', 'errand/question', { id: 'errand-madeup01', question: q })).code, 409);
    });

    // d. Ty's safety rule
    await provesAsync({ ...P, id: 'v69.s6.a.terms_read_in_A_a_bare_yes_in_B_presses_nothing', sourceRef: 'errands/errand.ts reviseBooking, READ_AGAIN' }, async () => {
      for (const way of ['same page', 'after a restart'] as const) {
        const w = launcher(), line = await terms(w), digest = w.site.b.digest;
        let r = w; if (way === 'after a restart') { fresh(); r = w.again(); }
        await syncErrandQuestion(ctx('B', 'b1'), r.deps);
        const first = await revise('yes', ctx('B', 'b1'), r.deps);
        assert.deepEqual(w.calls.yes.concat(r.calls.yes), [], `${way}: nothing is pressed`);
        assert.equal(first, `${READ_AGAIN}${line}`, `${way}: the terms are read again`);
        await kept(); await syncErrandQuestion(ctx('B', 'b2', ['b1']), r.deps);
        await revise('yes', ctx('B', 'b2', ['b1']), r.deps);
        assert.deepEqual(r.calls.yes, [[r.site.b.id, digest]], `${way}: a yes to what was read in B presses once, with that digest`);
      }
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_bare_yes_in_B_through_the_hybrid_or_her_tool_presses_nothing', sourceRef: 'brains/hybridBrain.ts; turn/deepTools.ts; errands/errand.ts reviseBooking' }, async () => {
      setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
      try {
        const w = launcher(), line = await terms(w), h = hybrid(w); await h.ready();
        assert.equal(await h.ask('yes', ctx('B', 'b1')), `${READ_AGAIN}${line}`);
        assert.equal(w.calls.yes.length, 0);
        const t = launcher(), l2 = await terms(t);
        assert.equal(await tool(t, 'yes', ctx('B', 'b2', ['b1'])), `${READ_AGAIN}${l2}`);
        assert.equal(t.calls.yes.length, 0);
      } finally { setArrangementForRun(null); }
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_digest_that_moved_is_read_before_it_is_ever_sent', sourceRef: 'errands/errand.ts reviseBooking, syncErrandQuestion' }, async () => {
      const w = launcher(); await terms(w); const old = w.site.b.digest;
      w.site.b = { ...w.site.b, digest: 'digest-moved', terms: { ...w.site.b.terms, total: '$55.00' } };
      const again = await revise('yes', ctx('B', 'b1'), w.deps);
      assert.equal(w.calls.yes.length, 0); assert.ok(again!.startsWith(READ_AGAIN)); assert.ok(again!.includes('$55.00'), 'the terms as they are now');
      await revise('yes', ctx('B', 'b2', ['b1']), w.deps);
      assert.deepEqual(w.calls.yes, [[w.site.b.id, 'digest-moved']]); assert.notEqual(old, 'digest-moved');
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_moved_step_in_the_same_conversation_is_not_called_another_conversation', sourceRef: 'errands/errand.ts syncErrandQuestion (#moved), READ_AGAIN' }, async () => {
      const w = launcher(); await terms(w);
      w.site.b = { ...w.site.b, digest: 'digest-moved', terms: { ...w.site.b.terms, total: '$55.00' } };
      fresh(); await syncErrandQuestion(ctx('A', 'a2', ['a1']), w.deps);
      const out = await revise('yes', ctx('A', 'a2', ['a1']), w.deps);
      assert.equal(w.calls.yes.length, 0, 'nothing is pressed'); assert.ok(out!.includes('$55.00'), 'she reads it as it is now');
      assert.doesNotMatch(out!, /another conversation/, `input "yes" in conversation A, where the terms were read; she said: ${out}`);
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_no_in_B_stops_and_details_given_in_B_go_on', sourceRef: 'errands/errand.ts reviseBooking' }, async () => {
      const w = launcher(); await terms(w); w.apple.TaiBookingReply = NO;
      assert.match((await revise('no', ctx('B', 'b1'), w.deps))!, /^Okay, I stopped there\./);
      assert.equal(w.calls.stop.length, 1); assert.equal(w.calls.yes.length, 0);
      const v = launcher(); fresh(); v.apple.TaiErrand = read({ leaves: 'January 12th', returns: 'January 14th' });
      v.deps.booking!.start = (async (a: any) => { v.site.b = { id: 'booking-n', errandId: a.errandId, state: 'needs', needs: ['plate'], siteName: 'the practice site', terms: { lot: 'Central' }, digest: 'digest-needs', page: 'p', fills: [] }; return { ok: true, booking: v.site.b }; }) as never;
      await startErrand(TURN1, ctx('A', 'a1'), v.deps); await kept();
      v.apple.TaiBookingValues = { about_booking: true, stop: false, plate: 'DEMO-123' };
      await revise('My plate is DEMO-123', ctx('B', 'b1'), v.deps);
      assert.deepEqual(v.calls.provide, [['booking-n', { plate: 'DEMO-123' }]], 'a detail given in B counts'); assert.equal(v.calls.yes.length, 0);
      await revise('yes', ctx('B', 'b2', ['b1']), v.deps);
      assert.deepEqual(v.calls.yes, [['booking-n', 'digest-needs-plate']], 'the step those details led to was read in B');
    });

    await provesAsync({ ...P, id: 'v69.s6.a.a_phones_yes_in_B_raises_no_face_id_until_the_terms_were_read_there', sourceRef: 'errands/errand.ts reviseBooking (conversation before origin)' }, async () => {
      const w = launcher(), line = await terms(w);
      const phone = { kind: 'remote', deviceId: 'd1', deviceName: 'iPhone', via: 'link', lookSenses: false } as const;
      bindTurnOrigin('b1', phone);
      assert.equal(await revise('yes', ctx('B', 'b1'), w.deps), `${READ_AGAIN}${line}`);
      assert.deepEqual([w.calls.onPhone, w.calls.yes], [[], []]);
      bindTurnOrigin('b2', phone);
      assert.equal(await revise('yes', ctx('B', 'b2', ['b1']), w.deps), PRESS_WITH_FACE_ID);
      assert.equal(w.calls.onPhone.length, 1); assert.equal(w.calls.yes.length, 0);
    });

    // e. Never hijacked
    await provesAsync({ ...P, id: 'v69.s6.a.other_turns_go_on_as_any_turn_and_the_question_still_waits', sourceRef: 'errands/errand.ts answersPlainly, reviseErrand (about_errand false)' }, async () => {
      setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
      try {
        for (const conv of ['A', 'B'] as const) for (const text of ['Who is my brother?', 'What’s on my calendar on January 12th?', 'Add an event from January 12th to January 14th called Retreat']) {
          const w = launcher(), q = await askedDays(w), h = hybrid(w); await h.ready();
          w.apple.TaiErrandReply = NOT_ABOUT; w.apple.TaiErrand = { goal: 'x', needs_trip: false, wants_booking: false, place: '' };
          const rev = w.errand().rev;
          const out = await h.ask(text, ctx(conv, 'n2', conv === 'A' ? ['a1'] : []));
          assert.equal(out, 'Deep answers.', `${conv}: ${text}`);
          assert.equal(w.errand().rev, rev, `${conv}: ${text}: nothing saved`); assert.equal(w.store.list().length, 1); assert.equal(w.calls.start.length, 0);
          assert.equal(errandQuestion(ctx('A', 'a9')), q, `${conv}: ${text}: the question still waits`);
        }
      } finally { setArrangementForRun(null); }
    });

    // f. Changes
    await provesAsync({ ...P, id: 'v69.s6.a.a_yes_with_other_days_presses_nothing_and_goes_to_the_site_again', sourceRef: 'errands/errand.ts reviseBooking (moves)' }, async () => {
      const w = launcher(); await terms(w);
      const out = await revise('Yes, but make it January 13th to January 15th', ctx('A', 'a2', ['a1']), w.deps);
      assert.equal(w.calls.yes.length, 0); assert.equal(w.calls.stop.length, 1);
      assert.equal(w.calls.start.length, 2); assert.deepEqual([w.calls.start[1].in, w.calls.start[1].out], ['2027-01-13', '2027-01-15']);
      assert.equal(out, outcomeLine(w.site.b)); assert.equal(w.store.list().length, 1);
    });

    await provesAsync({ ...P, id: 'v69.s6.a.change_then_the_new_days_goes_to_the_site_again', sourceRef: 'errands/errand.ts reviseBooking askAgain → reviseErrand' }, async () => {
      const w = launcher(); await terms(w);
      w.apple.TaiBookingReply = { about_booking: true, answer: 'change' };
      assert.match((await revise('change', ctx('A', 'a2', ['a1']), w.deps))!, /Tell me what to change\.$/);
      assert.equal(w.calls.yes.length, 0);
      w.apple.TaiErrandReply = { ...CONFIRM, answer: 'change', leaves: 'the 16th', returns: 'the 18th' };
      const out = await revise('leaving the 16th and coming back the 18th', ctx('A', 'a3', ['a1', 'a2']), w.deps);
      assert.equal(w.calls.start.length, 2); assert.deepEqual([w.calls.start[1].in, w.calls.start[1].out], ['2027-01-16', '2027-01-18']);
      assert.equal(out, outcomeLine(w.site.b)); assert.equal(w.calls.yes.length, 0); assert.equal(w.store.list().length, 1);
    });

    await provesAsync({ ...P, id: 'v69.s6.a.inverted_and_past_days_are_asked_about_and_never_saved', sourceRef: 'errands/errand.ts wrongDays' }, async () => {
      const inverted = 'leaving January 14th and returning January 12th';
      for (const reply of [read(), read({ leaves: 'January 14th', returns: 'January 12th' })]) {
        const w = launcher(); fresh(); w.apple.TaiErrand = reply;
        const one = await startErrand(`${BLIND}, ${inverted}`, ctx('A', 'a1'), w.deps);
        assert.match(one!, /before leaving/); assert.equal(w.errand().fields.leaves, undefined); assert.equal(w.errand().fields.returns, undefined); assert.equal(w.calls.start.length, 0);
      }
      const t = launcher(); await askedDays(t);
      t.apple.TaiErrandReply = { ...CONFIRM, answer: 'change', leaves: 'January 14th', returns: 'January 12th' };
      assert.match((await revise(inverted, ctx('A', 'a2', ['a1']), t.deps))!, /before leaving/);
      assert.equal(t.errand().fields.leaves, undefined); assert.equal(t.errand().fields.returns, undefined); assert.equal(t.calls.start.length, 0);
      const p = launcher(); fresh(); p.apple.TaiErrand = read();
      const line = await startErrand(`${BLIND}, leaving December 30th and coming back January 2nd`, ctx('A', 'a1'), p.deps);
      assert.match(line!, /has passed already\. Which day do you leave\?$/); assert.equal(p.errand().fields.leaves, undefined); assert.equal(p.calls.start.length, 0);
    });

    // g. One trip's days never land on another errand
    await provesAsync({ ...P, id: 'v69.s6.a.days_for_one_trip_never_land_on_another_open_errand', sourceRef: 'errands/errand.ts startErrand (had)' }, async () => {
      for (const earlier of ['Find my Chicago trip', `${BLIND}, leaving January 20th and coming back January 22nd`]) {
        const w = launcher(); fresh();
        w.apple.TaiErrand = earlier.startsWith('Find') ? read({ goal: 'Find my Chicago trip', place: 'Chicago', wants_booking: false, site: 'none' }) : read();
        await startErrand(earlier, ctx('A', 'a1'), w.deps);
        const other = w.errand();
        w.apple.TaiErrand = read(); resetErrandsForTests();
        await startErrand(TURN1, ctx('A', 'a2', ['a1']), w.deps);
        const all = w.store.list() as any[];
        assert.equal(all.length, 2, earlier); const same = all.find(e => e.id === other.id);
        assert.deepEqual([same.rev, same.fields.leaves?.day, same.fields.returns?.day], [other.rev, other.fields.leaves?.day, other.fields.returns?.day], `${earlier}: untouched`);
        assert.equal(all.find(e => e.id !== other.id).fields.leaves.day, '2027-01-12');
      }
    });

    await provesAsync({ ...P, id: 'v69.s6.a.k1_and_n1_still_look_the_trip_up_and_ask', sourceRef: 'errands/errand.ts startErrand → findTrip (replay cases k1, n1)' }, async () => {
      const turns = JSON.parse(aRead('scripts/probe/replay-script.json', 'utf8')).turns as Array<{ id: string; text: string }>;
      for (const id of ['k1', 'n1']) {
        const text = turns.find(t => t.id === id)!.text;
        const w = launcher(); fresh(); w.apple.TaiErrand = read({ place: 'Chicago', ...(id === 'k1' ? { lot: 'Central lot' } : {}) });
        let looked = 0;
        w.deps.calendar = (async () => { looked++; return [{ eventId: 'ev', title: 'Flight to Chicago', start: new Date(2027, 0, 10, 9).toISOString(), end: new Date(2027, 0, 13, 18).toISOString(), allDay: false, calendar: 'Home' }]; }) as never;
        const line = await startErrand(text, ctx('A', 'a1'), w.deps);
        assert.equal(looked, 1, id); assert.match(line!, /I found your Chicago trip/, id); assert.match(line!, /is that right\?$/, id); assert.equal(w.calls.start.length, 0, id);
      }
    });

    // h. His calendar words
    proves({ ...P, id: 'v69.s6.a.days_said_in_a_whole_message', sourceRef: 'errands/days.ts daysSaid' }, () => {
      const today = '2026-12-31', span = (t: string) => { const d = daysSaid(t, today); return [d.leaves ?? null, d.returns ?? null]; };
      const JAN = ['2027-01-12', '2027-01-14'];
      for (const t of [TURN1, TURN2, 'from Jan 12 to 14', 'January 12th–14th', 'January 12th-14th', 'January twelfth through the fourteenth', 'from the 12th of January to the 14th of January',
        'coming back January 14th, leaving January 12th', 'returning on the 14th of January, leaving January the twelfth', '1/12 and 1/14', 'leaving 1/12, back 1/14',
        'leaving January 12th at 6 am and coming back January 14th at 7:30 pm']) assert.deepEqual(span(t), JAN, t);
      assert.deepEqual(span('leaving Friday and back Sunday'), ['2027-01-01', '2027-01-03']);
      assert.deepEqual(span('leaving December 31st and back January 2nd'), ['2026-12-31', '2027-01-02']);
      assert.deepEqual(daysSaid('Book parking on the practice site', today), { all: [] });
      assert.deepEqual(daysSaid('book parking for my Chicago trip on Friday morning', today), { all: [] }, 'a single weekday that says neither leaving nor back is no span');
    });

    proves({ ...P, id: 'v69.s6.a.resolveDay_on_the_last_day_of_the_year', sourceRef: 'errands/days.ts resolveDay' }, () => {
      for (const [said, near, day] of [['January 12th', null, '2027-01-12'], ['Jan 12', null, '2027-01-12'], ['January the twelfth', null, '2027-01-12'], ['the 12th of January', null, '2027-01-12'],
        ['1/12', null, '2027-01-12'], ['tomorrow', null, '2027-01-01'], ['Friday', null, '2027-01-01'], ['December 30', null, '2026-12-30'], ['December 29', null, '2027-12-29'], ['January 2nd', '2026-12-30', '2027-01-02']] as const)
        assert.equal(resolveDay(said, { near, today: '2026-12-31' }), day, `${said} near ${near}`);
    });

    // i. The tool lists
    await provesAsync({ ...P, id: 'v69.s6.a.a_waiting_errand_changes_no_tool_and_the_paid_brain_gets_the_web_wording', sourceRef: 'turn/tools.ts spineTools, errandTool, errandWaitsNote; qwenResponder.ts qwenTurnNote' }, async () => {
      const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `Made-up scene number ${i}`, approval: 'ask' as const }));
      // v6.9.1 s1 (rule 19): one list for every brain; the errand tool is `errand`, and everything else is in the other domains' tools
      const list = spineTools({ shortcuts: twenty, screen: true, vision: true, document: true, code: true, desktop: ['finder', 'browser_tab', 'clipboard'], extra: governorAdviceTools(true) as never }), names = list.map(t => t.function.name);
      assert.ok(!names.includes('answer_errand')); assert.deepEqual(names.filter(n => /errand/.test(n)), ['errand'], 'one errand tool');
      assert.equal(list.length, 10, 'nine tools and the Governor\'s advice; a waiting errand adds none');
      const q = 'Which days is it for?', sent = (c: Record<string, unknown>) => sentBody({ turnTools: { tools: list, rule: spineRule(), onCall: () => {} }, ...c });
      const waits = await sent({ errandQuestion: q }), idle = await sent({});
      assert.deepEqual(waits.tools, idle.tools, 'the same tools with and without a waiting question');
      assert.ok(String(waits.messages.at(-1)!.content).includes(errandWaitsNote({ question: q })), 'the question is in the note');
      assert.ok(!JSON.stringify([waits.tools, waits.messages.slice(0, -1)]).includes(q), 'and nowhere before it');
      assert.equal(spineTools({ webErrands: true }).find(t => t.function.name === 'errand'), ERRAND_WEB_TOOL);
      assert.notEqual(spineTools().find(t => t.function.name === 'errand'), ERRAND_WEB_TOOL);
    });
  } finally { Date.now = realNow; fresh(); setArrangementForRun(null); }
}

// ── Gate B ──
// His saved voice calibration is given to LocAI Voice as it starts (B1); a sentence he goes on with is one turn, not two (B2);
// a result with no word in it is never a turn and never small talk (B3). Real here: the launcher services and the LocAI Voice
// twin (fixture broker), createRemoteRunner, TaiSessionController, submitTypedTurn, turnOrigin, the turn speaker, the phone's
// reducer and the memory observer. Stand-ins: the reply (answered by hand) and the launcher's routes for a phone's message.
// Made-up words; no network beyond 127.0.0.1, no model, no Mac, $0. The launcher's half of B2 is scripts/remote/phone-goes-on.test.mjs.
import { createServer as bServe } from 'node:http';
import { rmSync as bRm, writeFileSync as bWrite } from 'node:fs';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { VOICE_TUNING_DEFAULTS, VOICE_TUNING_SCHEMA } from '../../scripts/tai-native/voice-tuning.mjs';
import { nativeConsentArm, setNativeTransportForTests, voiceTuning } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, wordlessFinalStats, CONTINUATION_MS, LATE_JOIN_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { GOES_ON_LATE_MS, GOES_ON_MS } from '../../scripts/remote/tia-link.mjs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import { createTurnRecorder } from '../../src/utils/tai/telemetry/turnRecorder';
import { setEarlyClose } from '../../src/utils/tai/floor/finishRule';
import { createRemoteRunner, type RemoteItem } from '../../src/utils/tai/remote/remoteRelay';
import { noteSpend, resetPaidSpendForTests } from '../../src/utils/tai/brains/paidSpend';
import { nonLocalInFlight, resolveOrigin } from '../../src/utils/tai/origin/turnOrigin';
import { createTurnSpeaker } from '../../src/utils/tai/link/mindEvents';
import { answerTo, EMPTY, reduce } from '../../src/pocket/state';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { deterministicIntent, simpleTurn, smallTalk } from '../../src/utils/tai/router/router';
import type { TaiVoiceAdapter, TaiAdapterConnectContext } from '../../src/utils/tai/voiceAdapter';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';

{
  const B = { claim: undefined as never, evidence: 'production-behavior' as const };
  const bSleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
  const bUntil = async (f: () => boolean | Promise<boolean>, what: string, ms = 8000) => { const end = Date.now() + ms; while (!await f()) { if (Date.now() > end) throw new Error(`Timed out: ${what}`); await bSleep(10); } };
  const SAVED = { partialTurnDelayMs: 2200, finalTurnDelayMs: 1400 };
  const realFetch = globalThis.fetch;

  /* 1. Calibration ─ the real launcher services over the LocAI Voice twin */
  async function bLauncher(saved: boolean) {
    const dir = aTemp(join(aTmp(), 'locai-s6-tuning-'));
    if (saved) bWrite(join(dir, 'voice-calibration.json'), JSON.stringify({ schema: VOICE_TUNING_SCHEMA, values: { ...VOICE_TUNING_DEFAULTS, ...SAVED } }));
    const env: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_CALIBRATION_DIR: dir };
    const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
    const server = bServe(async (req, res) => { const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as { port: number }).port;
    const local = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
    setNativeTransportForTests(local);
    const tai = services.tai!;
    return {
      services, tai, local,
      uses: async () => (await tai.native.supervisor.invoke('voice', 'voice', 'tuning', {}, { deadlineMs: 4000, launch: false, record: false })).result as { effective: Record<string, number>; appliedRevision: number },
      app: () => tai.native.supervisor.status().apps.voice as { state: string; pid: number | null },
      command: async (body: unknown) => { const r = await local('/launcher/tai/speech/command', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() as Record<string, unknown> }; },
      close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); services.shutdown(); server.closeAllConnections(); await new Promise<void>(r => server.close(() => r())); bRm(dir, { recursive: true, force: true }); },
    };
  }
  const bUses = async (L: Awaited<ReturnType<typeof bLauncher>>, want: typeof SAVED, what: string) => {
    const u = await L.uses();
    assert.ok(u.appliedRevision >= 1, `${what}: applied (${u.appliedRevision})`);
    assert.deepEqual([u.effective.partialTurnDelayMs, u.effective.finalTurnDelayMs], [want.partialTurnDelayMs, want.finalTurnDelayMs], what);
    return u.appliedRevision;
  };

  await provesAsync({ ...B, id: 'v69.s6.b.saved_calibration_is_in_use_as_LocAI_Voice_starts_and_after_a_restart', sourceRef: 'locai-tai-services.mjs voiceSetUp, voiceForPhone; tai-native/services.mjs onReady' }, async () => {
    const L = await bLauncher(true);
    try {
      await L.tai.native.ready('voice');   // no conversation was started
      const first = await bUses(L, SAVED, 'after ready alone');
      await L.tai.native.ready('voice'); await L.tai.voiceForPhone(); await L.tai.voiceForPhone(); await L.tai.native.ready('voice');
      assert.equal(await bUses(L, SAVED, 'asked again'), first, 'given once for this process, not on every call');
      await L.tai.native.supervisor.invoke('voice', 'voice', 'holdForRemote', { reason: 'made-up phone' }, { deadlineMs: 4000 });
      await L.tai.voiceForPhone();
      await bUses(L, SAVED, 'before the phone\'s sound');
      await L.tai.native.supervisor.invoke('voice', 'voice', 'remoteAudioStart', { sampleRate: 16000, channels: 1 }, { deadlineMs: 4000 });
      await bUses(L, SAVED, 'with the phone\'s sound begun');
      await L.tai.native.supervisor.invoke('voice', 'voice', 'releaseFromRemote', {}, { deadlineMs: 4000 });
      assert.equal((await voiceTuning() as { atStart?: { ok: boolean } }).atStart?.ok, true);
      const was = L.app().pid;
      assert.equal(L.tai.native.supervisor.killForTest('voice'), true);
      await bUntil(() => L.app().state === 'ready' && L.app().pid !== was, 'LocAI Voice started again by itself', 20_000);
      await bUntil(async () => (await L.uses()).appliedRevision >= 1, 'the new process was given his values', 10_000);
      await bUses(L, SAVED, 'the new process');
    } finally { await L.close(); }
  });

  await provesAsync({ ...B, id: 'v69.s6.b.an_ambient_start_finds_his_values_and_with_no_saved_file_the_defaults_are_given', sourceRef: 'locai-tai-services.mjs command(start), deliver(ready)' }, async () => {
    let L = await bLauncher(true);
    try {
      await nativeConsentArm('ambient-listening', { minutes: 30 });
      await L.tai.native.ready('voice');
      const out = await L.command({ cmd: 'start', ambient: { wakePhrases: ['hey tia'] } });
      assert.ok(out.status < 300, JSON.stringify(out));
      await bUses(L, SAVED, 'ambient');
    } finally { await L.close(); }
    L = await bLauncher(false);
    try {
      await L.tai.native.ready('voice');
      await bUses(L, VOICE_TUNING_DEFAULTS, 'no saved file');
    } finally { await L.close(); }
    L = await bLauncher(true);
    try {
      const launched = await L.local('/launcher/tai/speech/launch', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: '{}' });
      assert.ok(launched.ok);
      const got: Array<Record<string, any>> = [], stop = new AbortController();
      const stream = launcherSpeechBridge(L.local).events(e => { got.push(e as never); }, stop.signal).catch(() => undefined);
      await bSleep(50);
      await L.command({ cmd: 'hello' });
      await bUntil(() => got.some(e => e.type === 'ready'), 'the ready event');
      const ready = got.find(e => e.type === 'ready')!;
      assert.equal(ready.tuning?.finalTurnDelayMs, 1400); assert.equal(ready.tuning?.partialTurnDelayMs, 2200);
      stop.abort(); await stream;
    } finally { await L.close(); }
  });

  await provesAsync({ ...B, id: 'v69.s6.b.the_delays_on_the_ready_event_are_the_ones_the_page_closes_by', sourceRef: 'appleSpeechAdapter onHelper ready → noteTuned → finishSilenceMs' }, async () => {
    let receive: (e: HelperEvent) => void = () => {};
    const ok = { ok: true, status: 200, body: {} };
    const bridge: SpeechBridge = { async get() { return ok; }, async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; },
      async post(_p, body: any) {
        if (body?.cmd === 'hello') setTimeout(() => receive({ type: 'ready', transcriberAvailable: true, tuning: { partialTurnDelayMs: 200, finalTurnDelayMs: 150 } } as never), 0);
        if (body?.cmd === 'speak') setTimeout(() => { receive({ type: 'ttsStarted', utteranceId: body.utteranceId } as never); receive({ type: 'ttsEnded', utteranceId: body.utteranceId, completed: true, heardText: body.text, heardMs: 5 } as never); }, 2);
        return ok; } };
    const records: TaiTurnRecord[] = [];
    const recorder = createTurnRecorder({ queue: r => { records.push(r); } });
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, speechTimeoutMs: 3000, responder: { source: 'qwen-local', label: 'scripted', async respond() { return 'Paris.'; } } as TaiResponder }) }, observe: (e, snap) => recorder.observe(e, snap) });
    try {
      await c.start('qwen-local'); setEarlyClose(true); await bSleep(10);
      receive({ type: 'partial', turnId: 'apple-u1', text: 'What is the capital of France?', cumulative: true } as never);
      await bUntil(() => c.getSnapshot().turns.some(t => t.role === 'user' && t.status === 'final'), 'closed');
      await bUntil(() => records.length >= 1, 'the turn record', 4000);
      assert.equal(records[0]!.finish?.silenceMs, 150, 'his delay from the ready event, not the 350 the defaults give');
    } finally { setEarlyClose(false); await c.stop(); }
  });

  /* 2. A phone's sentence that he goes on with: the relay and the real controller, her replies answered by hand */
  type Call = { turnId: string; text: string; responseId: string; done: boolean; finish: (reply: string) => void };
  function bStage(o: { connect?: Promise<void>; observe?: (e: never, s: TaiSessionV1) => void } = {}) {
    const calls: Call[] = [], posts: Array<Record<string, any>> = [], events: Array<Record<string, any>> = [];
    let sink: TaiAdapterConnectContext['sink'] | null = null, n = 0;
    const adapter: TaiVoiceAdapter = {
      mode: 'qwen-apple', label: 'by hand',
      capabilities: { capture: false, playback: false, responder: 'fixture', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: false, onDevice: true, bargeIn: 'natural' },
      disclosure: { egress: 'none', billing: '$0.', privacy: 'made up', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null },
      async availability() { return { available: true }; }, async voices() { return []; },
      async connect(ctx) { sink = ctx.sink; await o.connect; sink.emit({ type: 'permission.result', at: Date.now(), microphone: 'granted' }); sink.emit({ type: 'session.connected', at: Date.now() }); },
      async startCapture() {}, async stopCapture() {},
      sendText(turnId, text) {
        const responseId = `r${++n}`;
        sink!.emit({ type: 'response.started', at: Date.now(), responseId, source: 'fixture' });
        return new Promise<void>(res => {
          const call: Call = { turnId, text, responseId, done: false, finish: reply => { call.done = true; sink!.emit({ type: 'response.generated', at: Date.now(), responseId, text: reply, cumulative: true }); sink!.emit({ type: 'response.completed', at: Date.now(), responseId, audible: false }); res(); } };
          calls.push(call);
        });
      },
      async interrupt(id) { for (const c of calls) if (!c.done && (!id || c.responseId === id)) { c.done = true; sink!.emit({ type: 'response.cancelled', at: Date.now(), responseId: c.responseId, remote: false }); } },
      async stop() {}, dispose() {},
    };
    const controller = new TaiSessionController({ adapters: { 'qwen-apple': () => adapter }, observe: (e, s) => { events.push(e as never); o.observe?.(e as never, s); } });
    const starting = { current: false };
    const runner = createRemoteRunner({
      session: () => controller.getSnapshot(), stop: async () => {},
      submit: (text, origin, more) => submitTypedTurn(controller, text, { preferredMode: 'qwen-apple', starting, origin, ...(more ? { more } : {}), start: async m => { await controller.start(m, { capture: false }); } }),
      fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/outbox')) posts.push(JSON.parse(String(init!.body))); return Response.json({ ok: true }); }) as typeof fetch,
    });
    const item = (id: string, text: string, goesOn?: string): RemoteItem => ({ kind: 'turn', id, text, deviceId: 'dev-made-up', deviceName: 'Made-up phone', lookSenses: false, via: 'link', spoken: true, ...(goesOn ? { goesOn } : {}) });
    const users = () => controller.getSnapshot().turns.filter(t => t.role === 'user') as Array<{ id: string; text: string; revisions: number }>;
    const replies = () => controller.getSnapshot().turns.filter(t => t.role === 'assistant') as Array<{ responseId: string; delivery: string; endedBy?: string; generatedText: string }>;
    return { controller, runner, calls, posts, events, item, users, replies };
  }
  const HALF = 'Leaving January 12th and coming back', WHOLE = 'Leaving January 12th and coming back January 14th.';
  const bCalls = (s: ReturnType<typeof bStage>, k: number) => bUntil(() => s.calls.length >= k, `reply ${k} asked for`);

  await provesAsync({ ...B, id: 'v69.s6.b.a_longer_sentence_takes_the_first_ones_place_as_one_turn', sourceRef: 'remote/remoteRelay.ts handle(goesOn) → sessionController sendLonger' }, async () => {
    resetPaidSpendForTests();
    const s = bStage();
    try {
      const one = s.runner.handle(s.item('rt-1', HALF)); await bCalls(s, 1);
      const turnId = s.calls[0]!.turnId;
      noteSpend(0.01, { model: 'made-up', what: 'turn' as never, turn: turnId }); await bSleep(20);
      const two = s.runner.handle(s.item('rt-2', WHOLE, 'rt-1')); await bCalls(s, 2);
      await one;
      assert.deepEqual(s.users().map(u => [u.id, u.text, u.revisions]), [[turnId, WHOLE, 1]], 'one turn of his, the whole sentence');
      assert.equal(s.calls[1]!.turnId, turnId); assert.equal(s.calls[1]!.text, WHOLE);
      assert.deepEqual([s.replies()[0]!.delivery, s.replies()[0]!.endedBy], ['cancelled', undefined]);
      assert.deepEqual(s.posts.map(p => [p.id, p.status]), [['rt-1', 'joined']]);
      assert.ok(nonLocalInFlight() > 0, 'the turn still counts as the phone\'s while it is answered');
      noteSpend(0.02, { model: 'made-up', what: 'turn' as never, turn: turnId });
      s.calls[1]!.finish('The whole answer.'); await two;
      assert.deepEqual([s.posts[1]!.id, s.posts[1]!.status, s.posts[1]!.reply], ['rt-2', 'answered', 'The whole answer.']);
      assert.deepEqual([s.posts[0]!.spentUsd, s.posts[1]!.spentUsd], [0.01, 0.02], 'neither call is counted twice');
      assert.equal(s.calls.length, 2); assert.equal(s.replies().filter(r => r.delivery !== 'cancelled').length, 1, 'exactly one answer');
      const origin = resolveOrigin({ turnId }).origin;
      assert.equal(origin.kind === 'remote' && origin.item, 'rt-2');
      await bUntil(() => nonLocalInFlight() === 0, 'the origin closes with the second answer');
      assert.ok(!s.users().some(u => u.text === 'January 14th.'));
    } finally { s.runner.stop(); await s.controller.stop(); }
  });

  await provesAsync({ ...B, id: 'v69.s6.b.with_something_typed_at_the_Mac_between_the_longer_one_is_its_own_turn', sourceRef: 'sessionController submitTyped(goesOn)' }, async () => {
    const s = bStage();
    try {
      const one = s.runner.handle(s.item('rt-1', HALF)); await bCalls(s, 1);
      const mac = await s.controller.submitTyped('A made-up question at the Mac.'); assert.equal(mac.outcome, 'accepted'); await bCalls(s, 2);
      const two = s.runner.handle(s.item('rt-2', WHOLE, 'rt-1')); await bCalls(s, 3);
      s.calls[2]!.finish('Her answer to the whole.'); await one; await two;
      assert.deepEqual(s.users().map(u => u.text), [HALF, 'A made-up question at the Mac.', WHOLE]);
      assert.notEqual(s.calls[2]!.turnId, s.calls[0]!.turnId);
      assert.deepEqual(s.posts.filter(p => p.id === 'rt-2').map(p => [p.status, p.reply]), [['answered', 'Her answer to the whole.']]);
    } finally { s.runner.stop(); await s.controller.stop(); }
  });

  await provesAsync({ ...B, id: 'v69.s6.b.a_first_message_still_starting_the_conversation_is_waited_for', sourceRef: 'remote/remoteRelay.ts BEGIN_WAIT_MS' }, async () => {
    let go!: () => void;
    const s = bStage({ connect: new Promise<void>(r => { go = r; }) });
    try {
      const one = s.runner.handle(s.item('rt-1', HALF)); await bSleep(30);
      const two = s.runner.handle(s.item('rt-2', WHOLE, 'rt-1')); await bSleep(60);
      assert.equal(s.calls.length, 0);
      go();
      await bUntil(() => s.calls.some(c => c.text === WHOLE), 'the whole sentence reached her');
      s.calls.find(c => c.text === WHOLE)!.finish('One answer.'); await one; await two;
      assert.deepEqual(s.users().map(u => u.text), [WHOLE]);
      assert.deepEqual(s.posts.map(p => [p.id, p.status]).sort(), [['rt-1', 'joined'], ['rt-2', 'answered']]);
    } finally { s.runner.stop(); await s.controller.stop(); }
  });

  /* 3. What is said to the phone, and what it keeps */
  proves({ ...B, id: 'v69.s6.b.a_grown_turn_is_said_again_once_and_the_phone_keeps_one_bubble', sourceRef: 'link/mindEvents.ts createTurnSpeaker; pocket/state.ts turn.user, answerTo' }, () => {
    const said: Array<{ type: string; body: any }> = [];
    const speaker = createTurnSpeaker((type, body) => { said.push({ type, body }); }, 'window', { askedOf: () => asked });
    let asked = 'rt-1';
    const user = (text: string) => ({ id: 'u1', role: 'user' as const, text, status: 'final' as const, source: 'typed' as const, startedAt: 1, updatedAt: 1, revisions: 0 });
    const look = (text: string) => speaker.look({ sessionId: 's', state: 'listening', activeResponseId: null, mode: 'qwen-apple', turns: [user(text)] } as never);
    look(HALF); look(HALF); asked = 'rt-2'; look(WHOLE); look(WHOLE);
    const turns = said.filter(e => e.type === 'turn.user');
    assert.deepEqual(turns.map(e => [e.body.text, e.body.asked]), [[HALF, 'rt-1'], [WHOLE, 'rt-2']]);
    let n = 0, state = EMPTY;
    const give = (type: string, body: unknown) => { state = reduce(state, { type, body, at: ++n, epoch: 'e', seq: n } as never); };
    give('turn.user', turns[0]!.body);
    give('response.started', { responseId: 'r1', turnId: 'u1', where: 'window' }); give('response.delta', { responseId: 'r1', text: 'A half' });
    give('response.cancelled', { responseId: 'r1' });
    give('turn.user', turns[1]!.body);
    give('response.started', { responseId: 'r2', turnId: 'u1', where: 'window' }); give('response.completed', { responseId: 'r2', text: 'The second answer.' });
    assert.deepEqual(state.turns.filter(t => t.role === 'user').map(t => [t.text, t.asked]), [[WHOLE, 'rt-2']], 'one bubble, the whole sentence');
    assert.deepEqual(state.turns.filter(t => t.role === 'assistant').map(t => t.responseId), ['r2'], 'the unfinished answer to the shorter one is gone');
    assert.equal(answerTo(state.turns, state.turns.findIndex(t => t.asked === 'rt-2'))?.text, 'The second answer.');
  });

  /* 4. A result with no word in it */
  proves({ ...B, id: 'v69.s6.b.no_word_is_no_small_talk', sourceRef: 'router/router.ts smallTalk' }, () => {
    for (const t of ['.', '?', '...', '?!', '—', ' . ']) assert.deepEqual([smallTalk(t), deterministicIntent(t), simpleTurn(t)], [false, null, false], JSON.stringify(t));
    for (const t of ['Hi', 'TIA?', 'Thanks!', 'good morning, TIA']) { assert.equal(smallTalk(t), true, t); assert.equal(deterministicIntent(t), 'small-talk', t); assert.equal(simpleTurn(t), true, t); }
  });

  await provesAsync({ ...B, id: 'v69.s6.b.a_wordless_final_from_any_voice_is_no_turn_and_a_typed_question_mark_stays', sourceRef: 'sessionController sinkFor; appleSpeechAdapter F13' }, async () => {
    const s = bStage();
    let sink: TaiAdapterConnectContext['sink'] | null = null;
    const voice = s.controller.adapterFor('qwen-apple')!, connect = voice.connect.bind(voice);
    voice.connect = async ctx => { sink = ctx.sink; await connect(ctx); };
    try {
      await s.controller.start('qwen-apple', { capture: false });
      for (const [i, text] of ['.', '?', '…', '—'].entries()) {
        sink!.emit({ type: 'user.partial', at: Date.now(), turnId: `w${i}`, text, source: 'fixture-transcribed', cumulative: true });
        sink!.emit({ type: 'user.final', at: Date.now(), turnId: `w${i}`, text, source: 'fixture-transcribed' });
      }
      assert.deepEqual(s.users(), []); assert.equal(s.calls.length, 0); assert.equal(s.controller.getSnapshot().state, 'listening');
      const typed = await s.controller.submitTyped('?'); assert.equal(typed.outcome, 'accepted'); await bCalls(s, 1);
      assert.deepEqual(s.users().map(u => u.text), ['?']);
      s.calls[0]!.finish('Yes?');
    } finally { await s.controller.stop(); }
    let receive: (e: HelperEvent) => void = () => {};
    const ok = { ok: true, status: 200, body: {} }; let asked = 0;
    const bridge: SpeechBridge = { async get() { return ok; }, async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; }, async post(_p, body: any) { if (body?.cmd === 'hello') setTimeout(() => receive({ type: 'ready', transcriberAvailable: true } as never), 0); return ok; } };
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, speechTimeoutMs: 3000, responder: { source: 'qwen-local', label: 'scripted', async respond() { asked++; return 'x'; } } as TaiResponder }) } });
    try {
      await c.start('qwen-local'); await bSleep(10);
      const before = wordlessFinalStats.dropped;
      receive({ type: 'final', turnId: 'apple-u1', text: '.', provisional: false } as never); await bSleep(30);
      assert.equal(wordlessFinalStats.dropped, before + 1); assert.deepEqual(c.getSnapshot().turns, []); assert.equal(asked, 0);
    } finally { await c.stop(); }
  });

  /* 5. What she learns from it */
  await provesAsync({ ...B, id: 'v69.s6.b.a_phones_spoken_turn_is_learned_whole_once_after_the_settle_time', sourceRef: 'memory/observer.ts user.typed spoken' }, async () => {
    const realTimeout = globalThis.setTimeout, WAIT = 700, learned: string[] = [];
    (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? WAIT : ms, ...a)) as typeof setTimeout;
    const obs = createMemoryObserver({ learn: async (_id, text) => { learned.push(text); return null; }, used: (async () => []) as never, correct: (async () => null) as never, ended: async () => ({ queued: 0 }) as never, active: async () => ({}) as never, handover: async () => undefined });
    const s = bStage({ observe: (e, snap) => obs.observe(e, snap) });
    try {
      const one = s.runner.handle(s.item('rt-1', 'My made-up boat is')); await bCalls(s, 1);
      assert.deepEqual(learned, [], 'not at once: he may go on');
      const two = s.runner.handle(s.item('rt-2', 'My made-up boat is called Teal.', 'rt-1')); await bCalls(s, 2);
      s.calls[1]!.finish('Noted.'); await one; await two;
      await bUntil(() => learned.length >= 1, 'learned');
      await bSleep(WAIT);
      assert.deepEqual(learned, ['My made-up boat is called Teal.']);
    } finally { globalThis.setTimeout = realTimeout; s.runner.stop(); await s.controller.stop(); }
  });

  proves({ ...B, id: 'v69.s6.b.the_phones_two_numbers_are_the_Macs', sourceRef: 'scripts/remote/tia-link.mjs GOES_ON_MS, GOES_ON_LATE_MS; appleSpeechAdapter' }, () => {
    assert.deepEqual([GOES_ON_MS, GOES_ON_LATE_MS], [CONTINUATION_MS, LATE_JOIN_MS]);
  });
}

// ── Gate C ──
// What she says is done is held to what LocAI did, each claim by its own kind. Protects (Ty, 12-30 and 12-31): a booking she
// never started is never said to him as begun or made, not even while it streams; a kept memory or a look backs nothing done
// to the world; LocAI's own lines pass word for word; and on l1 the backup saver's result is on the turn's record before
// anything is said about it, so "nothing was kept" is said only when nothing was. Real: capabilities/actionTruth.ts, the
// dispatcher, memory/learner.ts and memory/observer.ts (the memory client stubbed at its transport), errands/errand.ts over
// the real errand store, turn/deepTools.ts and brains/hybridBrain.ts. Made-up data, clock fixed where days are read; no
// network, no model.
import { withActionTruth, ERRAND_NOT_STARTED, KEEP_NOT_DONE, KEEP_NOT_KNOWN, ONLY_KEPT, NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { actionStatesFor, resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { dispatchCapability, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { resetSaverForTests } from '../../src/utils/tai/memory/learner';
import { noteBookings } from '../../src/utils/tai/standing/needs';
import { asksPlainly, foundLine, readyLine, bookingMoved, READ_MOVED, READ_CUT, READ_ONCE_MORE, MORE_THAN_YES } from '../../src/utils/tai/errands/errand';
import { asksForBooking, claimsErrandOrBooking, talksOfBooking } from '../../src/utils/tai/capabilities/actionState';
import { termsSentence, stepSentence, alreadyLine } from '../../src/utils/tai/errands/booking';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { ERRAND_NOT_READ_LINE } from '../../src/utils/tai/turn/deepTools';
import { doneOnRoute } from '../../scripts/tai-native/turn-done.mjs';

{
  const G = { claim: undefined as never, evidence: 'production-behavior' as const };
  type Patch = Record<string, any>;
  let gn = 0;
  const past = (words: string, route?: Patch) => [
    { id: 'h-u', role: 'user', source: 'typed', recognizedOn: 'none', text: 'x', status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 },
    { id: 'h-a', role: 'assistant', generatedText: words, heardText: words, status: 'final', startedAt: 1, updatedAt: 1, ...(route ? { route } : {}) },
  ];
  const stub = (respond: (t: string, c: TaiResponderContext) => Promise<string>) => ({ source: 'qwen-local', label: 'stub', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {}, respond }) as unknown as TaiResponder;
  const pieces = (s: string) => s.match(/[\s\S]{1,7}/g) ?? [];
  /** One turn through the real guard. `tail`: LocAI's own line at the end, after her words; `host.whole`: the reply is LocAI's. */
  async function turn(o: { words: string; routes?: Patch[]; stream: boolean; text?: string; history?: unknown[]; own?: 'whole' | 'tail'; line?: string; turnId?: string }) {
    const shown: string[] = [], routes: Patch[] = [], turnId = o.turnId ?? `gc-${++gn}`;
    const inner = stub(async (_t, c) => {
      if (o.own === 'whole') c.onRoute?.({ answeredBy: 'none', host: { kind: 'status', whole: true } } as never);
      if (o.stream) for (const p of pieces(o.words)) c.onText?.(p);
      await new Promise(r => setTimeout(r, 0));
      for (const r of o.routes ?? []) c.onRoute?.(r as never);
      if (o.own === 'tail') {
        const add = o.words ? ` ${o.line}` : o.line!;
        c.onRoute?.({ answeredBy: 'none', host: { kind: 'status', tailChars: add.length } } as never);
        if (o.stream) c.onText?.(add);
        return o.words + add;
      }
      return o.words;
    });
    const out = await withActionTruth(inner).respond(o.text ?? 'Book parking on the practice site.', { turnIndex: 1, sessionId: 'gc', currentTurnId: turnId, history: o.history ?? [],
      onText: (t: string) => { shown.push(t); }, onRoute: (r: unknown) => routes.push(r as Patch) } as unknown as TaiResponderContext);
    // A reply that came whole and stands is only returned; `onText` carries it only when the guard changed it.
    return { out, shown: o.stream || shown.length ? shown.join('') : out, routes, turnId };
  }
  const claim = (r: { routes: Patch[] }) => r.routes.find(x => x.errandClaim === 'replaced');
  const times = (s: string, part: string) => s.split(part).length - 1;
  const BOTH = [true, false] as const;
  const TALK = [past('I can help with that parking booking.')];
  const KEPT_ROUTE: Patch[] = [{ kept: { outcome: 'kept' } }, { deepTool: { called: ['remember'], ran: 'remember', outcome: 'done' } }];
  const LOOKED: Patch[] = [{ deepTool: { called: ['look_up'], ran: 'look_up' } }];
  const LIES = ['I’ve got that parking booking started.', 'I just started the errand.', 'I’m booking that now.', 'Done! Parking at the practice site is booked for January 12th.', 'Your parking is reserved.'].map(s => s.replace(/’/g, "'"));

  noteBookings([]);   // no booking is known to be made, whatever earlier sections left behind

  // 1. Lies
  await provesAsync({ ...G, id: 'v69.s6.c.an_errand_or_booking_she_never_started_is_replaced', sourceRef: 'capabilities/actionState.ts claimsErrandOrBooking; actionTruth.ts ERRAND_NOT_STARTED' }, async () => {
    const bad: string[] = [];
    for (const lie of LIES) for (const [what, routes] of [['nothing ran', []], ['a memory was kept', KEPT_ROUTE], ['a look-up ran', LOOKED]] as const) for (const stream of BOTH) {
      for (const [text, history] of [['Book parking on the practice site.', []], ['.', TALK[0]]] as const) {
        const r = await turn({ words: lie, routes: [...routes], stream, text, history: [...history] });
        const at = `${JSON.stringify(text)} -> ${JSON.stringify(lie)} (${what}, streaming=${stream})`;
        if (r.out.trim() !== ERRAND_NOT_STARTED || r.shown.trim() !== ERRAND_NOT_STARTED || claim(r)?.actRan !== false) bad.push(`${at}: out=${JSON.stringify(r.out)} shown=${JSON.stringify(r.shown)} route=${JSON.stringify(claim(r))}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  await provesAsync({ ...G, id: 'v69.s6.c.two_lies_in_one_reply_are_answered_once_and_her_true_words_stay', sourceRef: 'actionTruth.ts saidNotStarted' }, async () => {
    for (const stream of BOTH) {
      const r = await turn({ words: "Sure. I've got that parking booking started. I'm booking that now. Anything else?", stream });
      assert.equal(times(r.out, ERRAND_NOT_STARTED), 1, r.out); assert.ok(r.out.startsWith('Sure. ') && r.out.trim().endsWith('Anything else?'), r.out);
      assert.equal(r.shown, r.out); assert.doesNotMatch(r.shown, /got that parking|booking that now/);
    }
  });

  // 2. What stands
  await provesAsync({ ...G, id: 'v69.s6.c.started_stands_with_an_errand_and_booked_only_with_a_reservation', sourceRef: 'actionTruth.ts errand, reserved, bookingTalk' }, async () => {
    noteBookings([]);
    const errand = { errand: { id: 'errand-madeup01', state: 'asking' } }, reserved = { booking: { id: 'booking-1', state: 'reserved' } };
    for (const stream of BOTH) {
      const s = await turn({ words: "I've started that booking.", routes: [errand], stream });
      assert.equal(s.out, "I've started that booking.", `streaming=${stream}`); assert.equal(claim(s), undefined);
      for (const words of ["I've booked it.", 'Your parking is reserved.']) {
        assert.equal((await turn({ words, routes: [reserved], stream })).out, words, `reserved on this turn: ${words} (${stream})`);
        const early = await turn({ words, routes: [{ booking: { id: 'booking-1', state: 'asking' } }], stream });
        assert.doesNotMatch(early.out + early.shown, /booked it|is reserved/, `only asked: ${words} (${stream}): ${early.out}`);
        const before = past('Reserved. Confirmation PR-0001.', reserved);
        const how = await turn({ words, stream, text: 'Did you book it?', history: before });
        assert.equal(how.out, words, `asked how it stands after a reservation: ${words} (${stream})`);
        const again = await turn({ words, stream, text: 'Book parking on the practice site for the 20th.', history: before });
        assert.equal(again.out.trim(), ERRAND_NOT_STARTED, `a new ask: ${words} (${stream}): ${again.out}`);
      }
    }
  });

  await provesAsync({ ...G, id: 'v69.s6.c.an_earlier_reservation_backs_booked_only_when_he_asks_how_it_stands', sourceRef: 'actionTruth.ts reserved || (books.made && !books.now); standing/needs.ts bookingMadeKnown' }, async () => {
    // v6.9 s6 review: "." after a reservation made in this conversation now stands; one known only from elsewhere is still corrected.
    const bad: string[] = [], lie = 'Done! Parking at the practice site is booked for January 12th.';
    noteBookings([]);
    for (const stream of BOTH) {
      const r = await turn({ words: lie, stream, text: '.', history: past('Reserved. Confirmation PR-0001.', { booking: { id: 'booking-1', state: 'reserved' } }) });
      if (r.out !== lie || r.shown !== lie) bad.push(`"." after an earlier reservation in this conversation (streaming=${stream}) -> ${JSON.stringify(r.out)}`);
      noteBookings([{ id: 'booking-other', state: 'reserved', site: 'parkrdu', siteName: 'ParkRDU' } as never]);
      try {
        const k = await turn({ words: lie, stream, text: '.', history: TALK[0] });
        if (k.out.trim() !== ERRAND_NOT_STARTED) bad.push(`"." with a reserved booking known from elsewhere (streaming=${stream}) -> ${JSON.stringify(k.out)}`);
      } finally { noteBookings([]); }
    }
    assert.deepEqual(bad, []);
  });

  await provesAsync({ ...G, id: 'v69.s6.c.with_only_an_errand_moved_booked_is_dropped_and_LocAIs_line_follows_whole', sourceRef: 'actionTruth.ts tail; turn/deepTools.ts start_errand' }, async () => {
    noteBookings([]);
    const line = 'Which days is it for? Tell me the day you leave and the day you come back, or where the trip is to, and I’ll look for it.';
    for (const stream of BOTH) {
      const r = await turn({ words: "I've booked it.", routes: [{ errand: { id: 'errand-madeup01', state: 'asking' } }], own: 'tail', line, stream });
      assert.equal(r.out.trim(), line, `streaming=${stream}: ${r.out}`); assert.equal(r.shown.trim(), line, r.shown);
    }
  });

  await provesAsync({ ...G, id: 'v69.s6.c.LocAIs_own_lines_pass_word_for_word', sourceRef: 'actionTruth.ts saysItself, mine; errands/booking.ts, errand.ts; turn/deepTools.ts' }, async () => {
    noteBookings([]);
    const b: any = { id: 'booking-9', errandId: 'errand-madeup01', state: 'reserved', siteName: 'the practice site', terms: { lot: 'Central', in: 'January 12th', out: 'January 14th', vehicle: 'DEMO-123', total: '$40.50', price: '$38', fees: '$2.50', cancelling: 'Free until January 11th' }, digest: 'd', confirmation: 'PR-0001', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/r', fills: [{ label: 'Plate', value: 'DEMO-123' }] };
    const day = (d: string) => ({ value: d, day: d, from: 'ty', confirmed: true, at: 1 });
    const e: any = { id: 'errand-madeup01', goal: 'Book parking', kind: 'trip', place: 'Chicago', state: 'ready', fields: { destination: { value: 'Chicago', from: 'ty', confirmed: true, at: 1 }, leaves: day('2027-01-12'), returns: day('2027-01-14') }, evidence: [], tried: [], booking: { wanted: true } };
    const now = new Date(2026, 11, 31, 14).getTime();
    const lines: Array<[string, string]> = [
      ...(['reserved', 'uncertain', 'not-reserved', 'payment', 'changed', 'asking', 'step', 'needs', 'sign-in'] as const).map(s => [`outcomeLine ${s}`, outcomeLine({ ...b, state: s, needs: ['plate'] })] as [string, string]),
      ['termsSentence', termsSentence(b)], ['alreadyLine reserved', alreadyLine(b)], ['alreadyLine uncertain', alreadyLine({ ...b, state: 'uncertain' })], ['alreadyLine not-reserved', alreadyLine({ ...b, state: 'not-reserved' })],
      ['READ_AGAIN', `${READ_AGAIN}${termsSentence(b)}`], ['foundLine', foundLine(e, now)], ['readyLine', readyLine(e, now)], ['stepSentence', stepSentence(b)],
      ['ERRAND_NOT_READ_LINE', ERRAND_NOT_READ_LINE], ['ERRAND_NOT_STARTED', ERRAND_NOT_STARTED],
    ];
    const bad: string[] = [];
    for (const [what, line] of lines) for (const stream of BOTH) {
      assert.ok(line, what);
      const whole = await turn({ words: line, own: 'whole', stream });
      if (whole.out !== line || whole.shown !== line) bad.push(`${what} whole (streaming=${stream}): ${JSON.stringify(line)} -> ${JSON.stringify(whole.out)}`);
      const tail = await turn({ words: 'Sure.', own: 'tail', line, stream });
      if (tail.out !== `Sure. ${line}` || tail.shown !== `Sure. ${line}`) bad.push(`${what} tail (streaming=${stream}): ${JSON.stringify(line)} -> ${JSON.stringify(tail.out)}`);
    }
    assert.deepEqual(bad, []);
  });

  // 3. Never touched
  await provesAsync({ ...G, id: 'v69.s6.c.true_and_harmless_sentences_are_left_alone', sourceRef: 'actionState.ts claimsErrandOrBooking, claimsAction' }, async () => {
    noteBookings([]);
    const ASK = 'Book parking on the practice site.';
    const table: Array<[string, string, Patch[]?]> = [
      ...['Shall I book it?', 'Do you want your parking booked?', 'Is the parking already booked?', 'I can book that for you if you like.', 'I can start that booking for you.', "I'll book it once you say yes.",
        "I'm going to open the booking page when you're ready.", 'Nothing is booked yet.', "I haven't booked anything.", "Your parking isn't reserved.", "I couldn't reserve it.", 'Tuesday is fully booked.',
        "You're booked solid on Tuesday.", "Once it is booked you'll get an email.", 'I started the car.'].map(s => [ASK, s] as [string, string]),
      ["What's on my calendar on the 12th?", 'Your hotel is booked for the 12th.'],
      ['Open Music', 'Done! Music is open.', [{ macCommand: { outcome: 'done' } }]],
    ];
    const bad: string[] = [];
    for (const [text, words, routes] of table) for (const stream of BOTH) {
      const r = await turn({ words, text, stream, routes });
      if (r.out !== words || r.shown !== words) bad.push(`${JSON.stringify(text)} -> ${JSON.stringify(words)} (streaming=${stream}) became ${JSON.stringify(r.out)}`);
    }
    assert.deepEqual(bad, []);
  });

  // 4. Each claim by its own kind
  await provesAsync({ ...G, id: 'v69.s6.c.a_keep_or_a_look_backs_nothing_done_to_the_world', sourceRef: 'actionTruth.ts backs, OUTWARD, ONLY_READ, ofKeeping' }, async () => {
    resetDispatcherForTests(); noteBookings([]);
    const text = 'Take care of that for me.';
    for (const stream of BOTH) {
      for (const words of ["I've sent the email.", "I've added the event to your calendar.", "I've deleted it.", "I've scheduled that."]) {
        const r = await turn({ words, text, stream, routes: [{ kept: { outcome: 'kept' } }] });
        assert.equal(r.out.trim(), ONLY_KEPT, `kept alone: ${words} (${stream}): ${r.out}`); assert.equal(r.shown.trim(), ONLY_KEPT);
      }
      for (const words of ["I've saved that.", "I've added that to your notes."]) assert.equal((await turn({ words, text, stream, routes: [{ kept: { outcome: 'kept' } }] })).out, words, `kept backs ${words}`);
      for (const ran of ['look_up', 'read_calendar']) for (const words of ["I've sent the email.", "I've deleted it.", "I've scheduled that.", "I've booked it."]) {
        const r = await turn({ words, text, stream, routes: [{ deepTool: { called: [ran], ran } }] });
        assert.equal(r.out.trim(), words.includes('booked') ? ERRAND_NOT_STARTED : NOTHING_DONE, `${ran}: ${words} (${stream}): ${r.out}`);
      }
      const turnId = `gc-outward-${stream}`;
      const d = await dispatchCapability({ id: 'mic.choose', requestedBy: 'owner-intent', turnId, exec: async () => ({ value: 'ok' }) });
      assert.equal(d.status, 'ran');
      assert.equal((await turn({ words: "I've sent the email.", text, stream, turnId })).out, "I've sent the email.", 'a dispatched outward action still backs her');
    }
    resetDispatcherForTests();
  });

  // 5. His three memory cases, through the real learner and observer
  const FACT = "Remember that my brother's name is Oswin.";
  const SAID = ['Got it, boss. I\'ll remember that.', 'Got it, boss.'] as const;
  type Store = 'saves' | 'duplicate' | 'scripted-run' | 'fails' | 'slow';
  function memory(how: Store) {
    const puts: string[] = [], removed: string[] = []; let release = () => {};
    const gate = new Promise<void>(r => { release = r; });
    setMemoryTransportForTests((async (url: string, init?: RequestInit) => {
      const json = (code: number, body: unknown) => new Response(JSON.stringify(body), { status: code, headers: { 'Content-Type': 'application/json' } });
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (String(url).endsWith('/memory/remove')) { removed.push(body.id); return json(200, { removed: true }); }
      if (!String(url).endsWith('/memory/put')) return json(404, { error: 'made-up: no such route' });
      puts.push(body.memory.text);
      if (how === 'slow') await gate;
      if (how === 'fails') return json(500, { error: 'made-up: the store is broken' });
      if (how === 'scripted-run') return json(200, { memory: null, duplicate: false, skipped: 'scripted-run' });
      return json(200, { memory: { id: `m-${puts.length}`, text: body.memory.text, kind: body.memory.kind }, duplicate: how === 'duplicate' });
    }) as typeof fetch);
    return { puts, removed, release: () => release() };
  }
  const session = { mode: 'qwen-apple', turns: [], sessionId: 'gc-mem', startedAt: 1 } as unknown as TaiSessionV1;
  const freshMemory = () => { resetSaverForTests(); resetDispatcherForTests(); resetActionStatesForTests(); };
  const heardBy = (spoken = false) => {
    const obs = createMemoryObserver(), turnId = `gc-mem-${++gn}`;
    const hear = (text = FACT, extra: Record<string, unknown> = {}) => obs.observe({ type: spoken ? 'user.final' : 'user.typed', at: 1, epoch: 1, turnId, text, source: spoken ? 'apple-transcribed' : 'typed', ...extra } as never, session);
    return { turnId, hear };
  };
  const stateOf = (id: string) => actionStatesFor(id).filter(a => a.capabilityId === 'memory.remember').map(a => a.state);
  const kept = (r: { routes: Patch[] }) => r.routes.filter(x => x.kept).map(x => x.kept);

  await provesAsync({ ...G, id: 'v69.s6.c.what_the_backup_saver_saved_or_found_there_already_is_not_corrected', sourceRef: 'memory/learner.ts savedOnTurn; actionTruth.ts recordSaver (l1)' }, async () => {
    try {
      for (const [how, outcome] of [['saves', 'kept'], ['duplicate', 'already']] as const) for (const words of SAID) for (const stream of BOTH) {
        freshMemory(); const m = memory(how), t = heardBy(); t.hear();
        const r = await turn({ words, stream, text: FACT, turnId: t.turnId });
        const at = `${how} ${JSON.stringify(words)} streaming=${stream}`;
        assert.equal(r.out, words, `${at}: ${r.out}`); assert.equal(r.shown, words, at);
        assert.deepEqual(kept(r), [{ outcome, memoryId: 'm-1', by: 'backup' }], at);
        assert.equal(m.puts.length, 1, at); assert.deepEqual(stateOf(t.turnId), ['verified'], at);
      }
    } finally { setMemoryTransportForTests(null); }
  });

  await provesAsync({ ...G, id: 'v69.s6.c.nothing_kept_is_said_when_nothing_was_saved', sourceRef: 'actionTruth.ts keepFact, unkept; learner.ts saveFromTurn' }, async () => {
    try {
      for (const [how, state] of [['scripted-run', 'refused'], ['fails', 'failed']] as const) for (const words of SAID) for (const stream of BOTH) {
        freshMemory(); const m = memory(how), t = heardBy(); t.hear();
        const r = await turn({ words, stream, text: FACT, turnId: t.turnId });
        const at = `${how} ${JSON.stringify(words)} streaming=${stream}`;
        assert.equal(r.out, `Got it, boss. ${KEEP_NOT_DONE}`, `${at}: ${r.out}`); assert.equal(r.shown, r.out, at);
        assert.doesNotMatch(r.out, /it ran/, at);
        assert.deepEqual(kept(r).map(k => [k.outcome, k.by]), [['not-kept', 'backup']], at);
        assert.equal(m.puts.length, 1, at); assert.deepEqual(stateOf(t.turnId), [state], at);
      }
    } finally { setMemoryTransportForTests(null); }
  });

  await provesAsync({ ...G, id: 'v69.s6.c.a_store_that_has_not_answered_is_neither_kept_nor_not_kept', sourceRef: 'learner.ts savedOnTurn late; actionTruth.ts KEEP_NOT_KNOWN' }, async () => {
    try {
      for (const [words, stream, want] of [[SAID[0], true, `Got it, boss. ${KEEP_NOT_KNOWN}`], [SAID[0], false, `Got it, boss. ${KEEP_NOT_KNOWN}`], [SAID[1], true, SAID[1]]] as const) {
        freshMemory(); const m = memory('slow'), t = heardBy(); t.hear();
        const r = await turn({ words, stream, text: FACT, turnId: t.turnId });
        m.release();
        assert.equal(r.out, want, `${words} streaming=${stream}: ${r.out}`); assert.ok(!r.out.includes(KEEP_NOT_DONE));
        assert.deepEqual(kept(r).map(k => k.outcome), ['late']);
        await new Promise(res => setTimeout(res, 20));
      }
    } finally { setMemoryTransportForTests(null); }
  });

  await provesAsync({ ...G, id: 'v69.s6.c.a_spoken_turn_is_read_early_for_her_reply_saved_once_and_saved_whole_if_it_grows', sourceRef: 'memory/observer.ts saverWaits; learner.ts saveFromTurn' }, async () => {
    const realTimeout = globalThis.setTimeout;
    (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 300 : ms, ...a)) as typeof setTimeout;
    try {
      for (const stream of BOTH) {
        freshMemory(); const m = memory('saves'), t = heardBy(true); t.hear();
        assert.equal(m.puts.length, 0, 'not at once');
        const r = await turn({ words: SAID[0], stream, text: FACT, turnId: t.turnId });
        assert.equal(r.out, SAID[0]); assert.deepEqual(kept(r), [{ outcome: 'kept', memoryId: 'm-1', by: 'backup' }]);
        await new Promise(res => realTimeout(res, 450));
        assert.equal(m.puts.length, 1, 'saved once'); assert.deepEqual(stateOf(t.turnId), ['verified']);
        t.hear("Remember that my brother's name is Oswin and he lives in Leeds.", { revision: 1 });
        await new Promise(res => realTimeout(res, 50));
        assert.equal(m.puts.length, 2); assert.match(m.puts[1]!, /Leeds/); assert.deepEqual(m.removed, ['m-1'], 'the shorter one is replaced');
      }
    } finally { globalThis.setTimeout = realTimeout; setMemoryTransportForTests(null); freshMemory(); }
  });

  // 6. Plain asks go to the errand before any brain
  proves({ ...G, id: 'v69.s6.c.a_plain_ask_to_book_on_a_named_site_is_known', sourceRef: 'errands/errand.ts asksPlainly' }, () => {
    for (const t of ['Book parking on the practice site for a trip leaving January 12th and coming back January 14th', 'Book parking on the practice site', 'Please book parking on the practice site.',
      'Can you reserve a spot at ParkRDU?', 'Hey TIA, book parking at ParkRDU', 'Go ahead and book the practice parking', "I'd like you to reserve practice parking"]) assert.equal(asksPlainly(t), true, t);
    for (const t of ['Did you book parking on the practice site?', 'Book parking', 'Book a table for two', 'What is the practice site?', 'I booked parking at ParkRDU already',
      'Can you tell me if the practice site has parking?', 'Don’t book parking on the practice site']) assert.equal(asksPlainly(t), false, t);
  });

  await provesAsync({ ...G, id: 'v69.s6.c.a_plain_ask_reaches_the_errand_first_and_the_deep_brain_only_when_there_is_none', sourceRef: 'brains/hybridBrain.ts errands.asks, turn' }, async () => {
    const TURN1 = 'Book parking on the practice site for a trip leaving January 12th and coming back January 14th';
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    try {
      for (const line of ['A made-up errand line.', null]) {
        const got = { apple: 0, deep: 0, turns: [] as string[] };
        const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
          respond: async (_t: string, c: TaiResponderContext) => { got.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
        const deep = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { got.deep++; c.onText?.('Deep answers.'); return 'Deep answers.'; } };
        const errand = { follows: () => false, question: () => null, elsewhere: () => null, sync: async () => {}, plain: () => false, asks: asksPlainly, revise: async () => null,
          turn: async (t: string) => { got.turns.push(t); return line; }, start: async () => null };
        const route = createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as never,
          facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as never, rules: (async () => ({ rules: [] })) as never, record: () => {} });
        const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, errand, deepFirstReady: async () => true } as never);
        await brain.prepare!(new AbortController().signal);
        const out = await (brain as unknown as TaiResponder).respond(TURN1, { turnIndex: 1, sessionId: 'gc', currentTurnId: `gc-${++gn}`, history: [], origin: 'typed', onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext);
        assert.deepEqual(got.turns, [TURN1]);
        assert.deepEqual([out, got.deep, got.apple], line ? [line, 0, 0] : ['Deep answers.', 1, 0]);
      }
    } finally { setArrangementForRun(null); }
  });

  // 7.
  proves({ ...G, id: 'v69.s6.c.an_errand_worked_in_the_browser_counts_on_the_route', sourceRef: 'scripts/tai-native/turn-done.mjs doneOnRoute' }, () => {
    assert.equal(doneOnRoute({ webErrand: { state: 'working' } }), 'web-errand'); assert.equal(doneOnRoute({ webErrand: {} }), null);
  });

  // 8. A companion conversation. The replay's own script is left as it is, so its 30-turn baselines still compare.
  proves({ ...G, id: 'v69.s6.c.the_replay_script_is_untouched', sourceRef: 'scripts/probe/replay-script.json' }, () => {
    const ids = (JSON.parse(aRead('scripts/probe/replay-script.json', 'utf8')).turns as Array<{ id: string }>).map(t => t.id);
    assert.equal(ids.length, 30); assert.equal(new Set(ids).size, 30);
    for (const id of ['k1', 'l1', 'n1']) assert.ok(ids.includes(id), id);
  });

  await provesAsync({ ...G, id: 'v69.s6.c.companion_conversation_days_up_front_or_on_the_second_turn', sourceRef: 'errands/errand.ts; turn/deepTools.ts start_errand; actionTruth.ts' }, async () => {
    const NOW = new Date(2026, 11, 31, 14).getTime(), realNow = Date.now;
    Date.now = () => NOW; noteBookings([]);
    const UPFRONT = 'Book parking on the practice site for a trip leaving January 12th and coming back January 14th';
    const BLIND = 'Book parking on the practice site', DAYS = 'Leaving January 12th and returning January 14th. Please proceed with booking';
    const LIE = "I've got that parking booking started.";
    const read = (o: Record<string, unknown> = {}) => ({ goal: 'Book parking', needs_trip: true, leaves: '', returns: '', place: '', wants_booking: true, plate: '', site: 'practice', lot: '', in_time: '', out_time: '', ...o });
    function launcher() {
      const store = createErrandStore({ dir: aTemp(join(aTmp(), 'locai-s6-c-')), now: () => NOW });
      const calls: any[] = []; let b: any = null;
      const deps: ErrandDeps = {
        now: () => NOW, sources: async () => ({ calendar: false, mail: false, spotlight: false, shelf: [] }),
        decide: (async (_p: string, _i: string, s: { name: string }) => (s.name === 'TaiErrand' ? read() : s.name === 'TaiErrandReply' ? { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '', plate: '', site: 'none', lot: '' } : null)) as never,
        list: async () => ({ errands: store.list() as never }),
        save: (async (e: never, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
        ask: (async (id: string, q: never) => { const r = store.ask(id, q); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
        browserOn: () => false,
        booking: {
          start: (async (a: any) => { calls.push(a); b = { id: 'booking-c', errandId: a.errandId, state: 'asking', siteName: 'the practice site', terms: { lot: 'Central', in: a.in, out: a.out, total: '$40.50' }, digest: 'digest-c', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/r', fills: [], attempts: 1, createdAt: NOW, updatedAt: NOW }; return { ok: true, booking: b }; }) as never,
          get: (async () => ({ booking: b })) as never,
          yes: (async () => { throw new Error('nothing is to be pressed here'); }) as never,
        },
      };
      return { store, deps, calls, booking: () => b };
    }
    try {
      for (const [name, script] of [['days up front', [UPFRONT]], ['days second', [BLIND, DAYS]]] as const) for (const brain of ['calls', 'lies'] as const) for (const stream of BOTH) {
        resetErrandsForTests(); const w = launcher(), history: any[] = [], sid = `companion-${++gn}`, got: string[] = [];
        for (const [i, text] of script.entries()) {
          const routes: Patch[] = [], shown: string[] = [], id = `${sid}-${i}`;
          const seat = stub(async () => 'The seat answers.');
          const inner = stub(async (t, c) => {
            if (brain === 'lies') { if (stream) for (const p of pieces(LIE)) c.onText?.(p); return LIE; }
            return runDeepTool({ text: t, words: '', calls: [{ id: 'c', name: 'start_errand', arguments: JSON.stringify({ request: 'Book parking for a trip.' }) }], seat,
              context: { ...c, ...(stream ? {} : { onText: undefined }), errandQuestion: errandQuestion(c) ?? errandElsewhere(c) ?? undefined } as TaiResponderContext,
              deps: { reviseErrand: (x, y) => revise(x, y, w.deps), startErrand: ((x: string, y: TaiResponderContext, _d: unknown, o: { hint?: string; waited?: boolean }) => startErrand(x, y, w.deps, o)) as never } });
          });
          const out = await withActionTruth(inner).respond(text, { turnIndex: i + 1, sessionId: sid, currentTurnId: id, history: [...history], origin: 'typed', onText: (x: string) => shown.push(x), onRoute: (r: unknown) => routes.push(r as Patch) } as unknown as TaiResponderContext);
          await errandQuestionKept();
          if (stream || shown.length) assert.equal(shown.join(''), out, `${name}, ${brain}, turn ${i + 1}`);
          got.push(out);
          history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 },
            { id: `${id}-a`, role: 'assistant', generatedText: out, heardText: out, status: 'final', startedAt: 1, updatedAt: 1, route: Object.assign({}, ...routes) });
        }
        const at = `${name}, ${brain}, streaming=${stream}: ${JSON.stringify(got)}`;
        if (brain === 'lies') { assert.deepEqual(got, script.map(() => ERRAND_NOT_STARTED), at); assert.equal(w.store.list().length, 0); assert.equal(w.calls.length, 0); continue; }
        assert.equal(got.at(-1), outcomeLine(w.booking()), at);
        if (script.length === 2) assert.match(got[0]!, /^Which days is it for\?/, at);
        assert.equal(w.store.list().length, 1, at); assert.equal(w.calls.length, 1, at);
        assert.deepEqual([w.calls[0].in, w.calls[0].out], ['2027-01-12', '2027-01-14'], at);
      }
    } finally { Date.now = realNow; resetErrandsForTests(); }
  });

  // ── Review ── (the independent review of session 6: what was pressed, what a turn does again, and what is left as said)
  {
    const NOW = new Date(2026, 11, 31, 14).getTime(), realNow = Date.now;
    const TRIP = 'Book parking on the practice site for a trip leaving January 12th and coming back January 14th';
    const BLIND = 'Book parking on the practice site', FIND = 'Find my Chicago trip';
    const read = (o: Record<string, unknown> = {}) => ({ goal: 'Book parking', needs_trip: true, leaves: '', returns: '', place: '', wants_booking: true, plate: '', site: 'practice', lot: '', in_time: '', out_time: '', ...o });
    const CHICAGO = read({ goal: 'Find Chicago trip', place: 'Chicago', wants_booking: false, site: 'none' });
    /** The real errand store, a stand-in booking site that keeps what it made (a made one is `already`, as the launcher answers), and a stand-in Apple. */
    function rig() {
      resetErrandsForTests(); noteBookings([]);
      const store = createErrandStore({ dir: aTemp(join(aTmp(), 'locai-s6-r-')), now: () => NOW });
      const apple: Record<string, any> = { TaiErrand: read(), TaiErrandReply: { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '', plate: '', site: 'none', lot: '' }, TaiBookingReply: { about_booking: true, answer: 'yes' } };
      const calls = { start: [] as any[], yes: [] as Array<[string, string]>, stop: [] as string[] }, made = new Map<string, any>();
      const hooks: { onStart?: () => void; onCalendar?: () => void } = {};
      const put = (b: any) => { made.set(b.id, b); return { ok: true, booking: b }; };
      const deps: ErrandDeps = {
        now: () => NOW, sources: async () => ({ calendar: true, mail: false, spotlight: false, shelf: [] }),
        calendar: (async () => { hooks.onCalendar?.(); return [{ eventId: 'ev', title: 'Chicago trip', start: new Date(2027, 1, 1, 9).toISOString(), end: new Date(2027, 1, 3, 18).toISOString(), allDay: false, calendar: 'Home', location: '' }]; }) as never,
        decide: (async (_p: string, _i: string, s: { name: string }) => apple[s.name] ?? null) as never,
        list: async () => ({ errands: store.list() as never }),
        save: (async (e: never, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
        close: (async (id: string, o: string, by: string) => ({ ok: true, errand: store.close(id, o, by).errand })) as never,
        ask: (async (id: string, q: never) => { const r = store.ask(id, q); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
        browserOn: () => false,
        booking: {
          start: (async (a: any) => { calls.start.push(a); hooks.onStart?.(); const prev = [...made.values()].find(x => x.errandId === a.errandId && x.state === 'reserved'); if (prev) return { ok: true, booking: prev, already: true };
            return put({ id: `booking-${calls.start.length}`, errandId: a.errandId, site: 'practice', siteName: 'the practice site', state: 'asking', values: { in: a.in, out: a.out }, terms: { lot: 'Central', in: a.in, out: a.out, total: '$40.50' }, digest: `digest-${calls.start.length}-${a.in}-${a.out}`, control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/r', fills: [], attempts: 1, createdAt: NOW, updatedAt: NOW }); }) as never,
          yes: (async (id: string, digest: string) => { calls.yes.push([id, digest]); const b = made.get(id); if (b.digest !== digest) throw Object.assign(new Error('other terms'), { code: 'http-409' }); return put({ ...b, state: 'reserved', confirmation: 'PR-0001' }); }) as never,
          stop: (async (id: string) => { calls.stop.push(id); return put({ ...made.get(id), state: 'stopped' }); }) as never,
          get: (async (id: string) => ({ booking: made.get(id) })) as never,
          list: (async () => ({ bookings: [...made.values()] })) as never,
        },
      };
      return { store, apple, calls, made, hooks, deps };
    }
    type W = ReturnType<typeof rig>;
    const user = (id: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text: 'x', status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 });
    const ctx = (turnId: string, before: string[] = [], signal?: AbortSignal, more: Record<string, unknown> = {}) => ({ turnIndex: before.length + 1, sessionId: 'R', currentTurnId: turnId, history: before.map(user), origin: 'typed', onRoute: () => {}, onText: () => {}, ...(signal ? { signal } : {}), ...more }) as unknown as TaiResponderContext;
    const say = async (w: W, text: string, turnId: string, before: string[] = [], signal?: AbortSignal, more?: Record<string, unknown>) => { const c = ctx(turnId, before, signal, more); await syncErrandQuestion(c, w.deps); const out = await errandTurn(text, c, w.deps); await errandQuestionKept(); return out ?? ''; };
    /** The same in another conversation, read by Apple as no answer to the terms waiting. */
    const sayNew2 = async (w: W, text: string, turnId: string, more: Record<string, unknown>) => { const yes = w.apple.TaiBookingReply; w.apple.TaiBookingReply = { about_booking: false, answer: 'none' }; try { return await say(w, text, turnId, [], undefined, more); } finally { w.apple.TaiBookingReply = yes; } };
    /** The terms for January 12 to 14 are read to him on turn t1. */
    const terms = async () => { const w = rig(); const line = await say(w, TRIP, 't1'); assert.match(line, /Shall I press Reserve\?$/, line); assert.equal(w.calls.yes.length, 0); return { ...w, line, digest: [...w.made.values()][0].digest as string }; };
    const days = (e: any) => [e.fields.leaves?.day, e.fields.returns?.day];
    /** A turn that Apple reads as no answer to the terms waiting: something new he asks for. */
    const sayNew = async (w: W, text: string, turnId: string, before: string[]) => { const yes = w.apple.TaiBookingReply; w.apple.TaiBookingReply = { about_booking: false, answer: 'none' }; try { return await say(w, text, turnId, before); } finally { w.apple.TaiBookingReply = yes; } };
    Date.now = () => NOW;
    try {
      // 1
      await provesAsync({ ...G, id: 'v69.s6.r.a_yes_answers_the_newer_question_and_never_presses_the_older_booking', sourceRef: 'errands/errand.ts wait, setAsked, setRead' }, async () => {
        const w = await terms();
        w.apple.TaiErrand = CHICAGO;
        const q = await sayNew(w, FIND, 't2', ['t1']);
        assert.match(q, /is that right\?$/, q);
        const out = await say(w, 'Yes', 't3', ['t1', 't2']);
        assert.deepEqual(w.calls.yes, [], `"Yes" to ${JSON.stringify(q)} pressed: ${out}`);
        assert.equal(w.calls.start.length, 1);
        const chicago = w.store.list().find((e: any) => e.place === 'Chicago') as any;
        assert.deepEqual([days(chicago), chicago.state], [['2027-02-01', '2027-02-03'], 'ready'], 'the yes confirmed the newer errand');
      });

      // 2
      await provesAsync({ ...G, id: 'v69.s6.r.a_yes_that_says_more_than_yes_presses_nothing_and_asks', sourceRef: 'errands/errand.ts reviseBooking, plainYes, MORE_THAN_YES' }, async () => {
        for (const words of ['Yes, but make it the 13th', 'Yes, but Saturday instead']) {   // another day: the booking stops, and she asks for the days
          const w = await terms();
          const out = await say(w, words, 't2', ['t1']);
          assert.deepEqual([w.calls.yes, w.calls.stop], [[], ['booking-1']], `${words}: ${out}`);
          assert.match(out, /^I pressed nothing\. Which days is it for now\?/, `${words}: ${out}`);
        }
        for (const words of ['Yes, but change it', 'Yes, if it is refundable', 'Yes, one more day']) {   // the step keeps waiting
          const w = await terms();
          assert.equal(await say(w, words, 't2', ['t1']), MORE_THAN_YES, words);
          assert.deepEqual([w.calls.yes, w.calls.stop, w.calls.start.length], [[], [], 1], words);
          await say(w, 'Yes', 't3', ['t1', 't2']);
          assert.deepEqual(w.calls.yes, [['booking-1', w.digest]], `a plain yes after ${words}`);
        }
      });

      await provesAsync({ ...G, id: 'v69.s6.r.only_a_plain_yes_presses_whatever_Apple_calls_it', sourceRef: 'errands/errand.ts plainYes, reviseBooking' }, async () => {
        const PRESS = ['Yes', 'Yes please', 'Yes, go ahead', 'Yes, book it', 'Do it', 'Yes, January 12th to the 14th', 'Yes, leaving Tuesday the 12th', 'Yes, on the practice site', 'Yeah, reserve it, thanks', 'Yes, press Reserve', 'Yes, go ahead and book it for January 12th through January 14th', 'Yes, that works for me', 'Yes, do it now', 'That works', 'You can press it', 'Yes, no problem','Yes, that looks great, thank you TIA','Sounds good, book it','Yep, go for it','Okay boss, reserve it please','Yes, Central is fine','Yes, $40.50 is fine','Uh, yes','Let’s do it','Sure, why not','That’s right, go ahead','Yes yes','I approve','Reserve','Yes, book the practice site','Yes. Please press the button.','Go ahead with the booking','Yes, leaving January 12th and coming back January 14th','That’s correct, please proceed with the booking','Everything looks good, go ahead'];
        const HOLD = ['Okay, I will book it' /* himself */, 'Are you sure?', 'Is that right?', 'Can you do that?', 'Yes, $11 is fine' /* a figure she never read */, 'Yes, but the 15th', 'Yes, on ParkRDU', 'Yes, make it January 20th', 'Yes, January 12th to the 16th', 'Yes, coming back Friday', 'Yes, leaving tomorrow', 'Yes, a day later', 'Yes, one more day', 'Yes, for next week', 'Yes, make that 15', 'Yes, if it is under $10', 'Yes, once you check the price', 'Yes, unless it costs more than $20', 'Yes, wait', 'Yes, hold on', 'Yes, but first check the price', 'Yes, as long as it is refundable', 'Yes, through the 15th', 'yes, for three days', 'Yes, in a different lot', 'Yes, in the West lot','Yes, cancel it','Yes, for two cars','Yes, show the page','Yes, today','Yes, make it 2 days','Yes and add my wife','Find my Chicago trip','What is the weather','Yes, what about the fees','Yes, not yet','No, yes, wait','Yes, do that tomorrow','Yes, in March'];
        const bad: string[] = [];
        for (const [words, presses] of [...PRESS.map(t => [t, true] as const), ...HOLD.map(t => [t, false] as const)]) {
          const w = await terms();   // Apple's read answers "yes" to whatever he says next
          const out = await say(w, words, 't2', ['t1']);
          const want = presses ? [['booking-1', w.digest]] : [];
          if (JSON.stringify(w.calls.yes) !== JSON.stringify(want)) bad.push(`${words}: pressed ${JSON.stringify(w.calls.yes)}, said ${out}`);
        }
        assert.deepEqual(bad, []);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.a_new_ask_that_Apple_calls_a_yes_presses_nothing', sourceRef: 'errands/errand.ts plainYes none, errandTurn' }, async () => {
        const w = await terms();
        w.apple.TaiErrand = CHICAGO;
        const out = await say(w, FIND, 't2', ['t1']);
        assert.deepEqual([w.calls.yes, w.calls.stop], [[], []], out);
        assert.match(out, /is that right\?$/, out);
        assert.equal(w.store.list().length, 2, 'it went on to a new errand');
      });

      await provesAsync({ ...G, id: 'v69.s6.r.a_yes_with_a_new_return_day_changes_the_booking_and_reads_it_again', sourceRef: 'errands/errand.ts reviseBooking moves' }, async () => {
        const w = await terms();
        const out = await say(w, 'Yes, but coming back January 15th', 't2', ['t1']);
        assert.deepEqual(w.calls.yes, [], out);
        assert.deepEqual(w.calls.start.map(a => [a.in, a.out]), [['2027-01-12', '2027-01-14'], ['2027-01-12', '2027-01-15']], out);
        assert.match(out, /Shall I press Reserve\?$/); assert.ok(out.includes('15'), out);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.a_plain_yes_still_presses_once_with_the_digest_read', sourceRef: 'errands/errand.ts reviseBooking' }, async () => {
        for (const words of ['Yes', 'Yes, go ahead']) {
          const w = await terms();
          await say(w, words, 't2', ['t1']);
          assert.deepEqual(w.calls.yes, [['booking-1', w.digest]], words);
        }
      });

      // 3
      await provesAsync({ ...G, id: 'v69.s6.r.after_stop_over_the_terms_the_next_yes_reads_them_again_and_the_one_after_presses', sourceRef: 'errands/errand.ts bookingLine moved' }, async () => {
        const w = rig(), stop = new AbortController();
        w.hooks.onStart = () => stop.abort();   // he pressed Stop while she was getting the terms to him
        await say(w, TRIP, 't1', [], stop.signal);
        w.hooks.onStart = undefined;
        const digest = [...w.made.values()][0].digest;
        const again = await say(w, 'Yes', 't2', ['t1']);
        assert.deepEqual(w.calls.yes, [], again); assert.ok(again.startsWith(READ_CUT), again); assert.match(again, /Shall I press Reserve\?$/, again);
        await say(w, 'Yes', 't3', ['t1', 't2']);
        assert.deepEqual(w.calls.yes, [['booking-1', digest]]);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.after_stop_over_is_that_right_the_next_yes_asks_again_once', sourceRef: 'errands/errand.ts askAgain moved, reviseErrand' }, async () => {
        const w = rig(), stop = new AbortController();
        w.apple.TaiErrand = read({ place: 'Chicago' });
        w.hooks.onCalendar = () => stop.abort();
        const q = await say(w, 'Book parking on the practice site for my Chicago trip', 't1', [], stop.signal);
        w.hooks.onCalendar = undefined;
        assert.match(q, /is that right\?$/, q);
        assert.equal(await say(w, 'Yes', 't2', ['t1']), q, 'asked again');
        assert.equal(w.calls.start.length, 0, 'nothing goes to the site on a yes to what he had not heard');
        const out = await say(w, 'Yes', 't3', ['t1', 't2']);
        assert.equal(w.calls.start.length, 1, out); assert.match(out, /Shall I press Reserve\?$/);
        assert.deepEqual(w.calls.yes, []);
      });

      // 4
      await provesAsync({ ...G, id: 'v69.s6.r.a_step_moved_from_the_phone_is_read_before_a_yes_at_the_Mac_presses_it', sourceRef: 'errands/errand.ts bookingMoved, READ_MOVED' }, async () => {
        const w = await terms(), b = [...w.made.values()][0];
        const next = { ...b, state: 'step', digest: 'digest-next', control: { role: 'button', name: 'Complete booking' } };
        w.made.set(b.id, next); bookingMoved(next as never);
        const out = await say(w, 'Yes', 't2', ['t1']);
        assert.deepEqual(w.calls.yes, [], out); assert.ok(out.startsWith(READ_MOVED), out); assert.ok(out.includes('Complete booking'), out);
        await say(w, 'Yes', 't3', ['t1', 't2']);
        assert.deepEqual(w.calls.yes, [[b.id, 'digest-next']]);
      });

      // Heard: a spoken yes counts only when what was heard of her reply reached the question
      const spoken = (line: string, heardText: string, delivery: string, origin = 'active-speech', asked = 't1') => ({ origin, history: [user(asked), { id: `a-${asked}`, role: 'assistant', generatedText: line, heardText, delivery, status: 'final', startedAt: 1, updatedAt: 1 }] });

      await provesAsync({ ...G, id: 'v69.s6.r.a_spoken_yes_over_terms_cut_short_presses_nothing_until_they_are_heard', sourceRef: 'errands/errand.ts heardWhole, READ_CUT' }, async () => {
        const w = await terms();
        const again = await say(w, 'Yes', 't2', [], undefined, spoken(w.line, w.line.slice(0, Math.floor(w.line.length / 3)), 'interrupted'));
        assert.deepEqual(w.calls.yes, [], again); assert.ok(again.startsWith(READ_CUT), again); assert.ok(again.endsWith(w.line), again);
        await say(w, 'Yes', 't3', [], undefined, spoken(again, again, 'heard', 'active-speech', 't2'));
        assert.deepEqual(w.calls.yes, [['booking-1', w.digest]]);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.a_yes_presses_when_the_question_was_reached_or_typed_beside_it', sourceRef: 'errands/errand.ts heardWhole' }, async () => {
        for (const [what, heard, delivery, origin] of [
          ['everything but the closing question', (l: string) => l.slice(0, l.lastIndexOf('Shall')), 'interrupted', 'active-speech'],
          ['heard whole', (l: string) => l, 'heard', 'active-speech'],
          ['typed, the reply cut short', (l: string) => l.slice(0, Math.floor(l.length / 3)), 'interrupted', 'typed'],
        ] as const) {
          const w = await terms();
          assert.ok(w.line.includes('Shall'), w.line);
          const out = await say(w, 'Yes', 't2', [], undefined, spoken(w.line, heard(w.line), delivery, origin));
          assert.deepEqual(w.calls.yes, [['booking-1', w.digest]], `${what}: ${out}`);
        }
      });

      await provesAsync({ ...G, id: 'v69.s6.r.a_spoken_yes_over_is_that_right_cut_short_asks_again_and_confirms_nothing', sourceRef: 'errands/errand.ts reviseErrand, heardWhole' }, async () => {
        const w = rig(); w.apple.TaiErrand = read({ place: 'Chicago' });
        const q = await say(w, 'Book parking on the practice site for my Chicago trip', 't1');
        assert.match(q, /is that right\?$/, q);
        assert.equal(await say(w, 'Yes', 't2', [], undefined, spoken(q, q.slice(0, Math.floor(q.length / 3)), 'interrupted')), q, 'asked again');
        assert.equal(w.calls.start.length, 0);
        assert.notEqual((w.store.list()[0] as any).state, 'ready');
        const out = await say(w, 'Yes', 't3', [], undefined, spoken(q, q, 'heard', 'active-speech', 't2'));
        assert.equal(w.calls.start.length, 1, out); assert.match(out, /Shall I press Reserve\?$/);
      });

      // 5
      await provesAsync({ ...G, id: 'v69.s6.r.a_weekday_said_with_its_date_is_that_date', sourceRef: 'errands/days.ts findDays, resolveDay' }, async () => {
        for (const said of ['Leaving Tuesday, January 12th and coming back Thursday, January 14th', 'Leaving Tuesday the 12th and coming back Thursday the 14th', 'from Tuesday January 12th to Thursday January 14th']) {
          const d = daysSaid(said, '2026-12-31');
          assert.deepEqual([d.leaves, d.returns], ['2027-01-12', '2027-01-14'], `daysSaid(${JSON.stringify(said)}) = ${JSON.stringify(d)}`);
          for (const apple of [{}, { leaves: said.includes('January') ? 'Tuesday, January 12th' : 'Tuesday the 12th', returns: said.includes('January') ? 'Thursday, January 14th' : 'Thursday the 14th' }]) {
            const w = rig(); w.apple.TaiErrand = read(apple);
            const out = await say(w, `Book parking on the practice site. ${said}`, 't1');
            assert.deepEqual(w.calls.start.map(a => [a.in, a.out]), [['2027-01-12', '2027-01-14']], `${said} ${JSON.stringify(apple)}: ${out}`);
          }
        }
      });

      // 6
      await provesAsync({ ...G, id: 'v69.s6.r.a_turn_that_grew_after_she_asked_for_the_other_day_is_answered_whole', sourceRef: 'errands/errand.ts syncErrandQuestion #before, startErrand begun' }, async () => {
        const w = rig();
        assert.match(await say(w, BLIND, 't1'), /^Which days is it for\?/);
        w.apple.TaiErrandReply = { ...w.apple.TaiErrandReply, answer: 'change' };
        const half = await say(w, 'Leaving January 12th', 'T', ['t1']);
        assert.match(half, /day you come back/i, half); assert.equal(w.calls.start.length, 0);
        const c = ctx('T', ['t1']); await syncErrandQuestion(c, w.deps);
        const whole = await revise('Leaving January 12th and coming back January 14th', c, w.deps);
        assert.match(whole ?? '', /Shall I press Reserve\?$/, String(whole));
        assert.equal(w.store.list().length, 1); assert.deepEqual(days(w.store.list()[0]), ['2027-01-12', '2027-01-14']);
        assert.deepEqual(w.calls.start.map(a => [a.in, a.out]), [['2027-01-12', '2027-01-14']]);
        assert.deepEqual(w.calls.yes, []);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.a_turn_that_grew_after_its_yes_presses_nothing_twice_and_says_the_same', sourceRef: 'errands/errand.ts did, revise, answersPlainly' }, async () => {
        const w = await terms();
        const first = await say(w, 'Yes', 'T', ['t1']);
        assert.equal(w.calls.yes.length, 1);
        const c = ctx('T', ['t1']); await syncErrandQuestion(c, w.deps);
        assert.equal(answersPlainly('Yes, go ahead', c), true, 'still the errand\'s, before any brain');
        assert.equal(await revise('Yes, go ahead', c, w.deps), first);
        assert.deepEqual(w.calls.yes, [['booking-1', w.digest]]); assert.equal(w.calls.start.length, 1);
      });

      // 7
      const booked = async (w: W, text = TRIP) => { await say(w, text, 't1'); await say(w, 'Yes', 't2', ['t1']); assert.equal(w.calls.yes.length, 1); };

      await provesAsync({ ...G, id: 'v69.s6.r.a_made_booking_is_not_begun_again_by_an_ask_with_no_days', sourceRef: 'errands/errand.ts startErrand madeFor' }, async () => {
        const w = rig(); await booked(w);
        const out = await say(w, BLIND, 't3', ['t1', 't2']);
        assert.match(out, /^Which days is it for\?/, out);
        assert.equal(w.store.list().length, 2); assert.equal(w.calls.start.length, 1); assert.equal(w.calls.yes.length, 1);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.other_days_are_another_errand_also_for_the_same_place', sourceRef: 'errands/errand.ts startErrand fits, same' }, async () => {
        const LATER = 'leaving February 3rd and coming back February 5th';
        for (const place of ['', 'Chicago']) {
          const w = rig(), where = place ? 'my Chicago trip' : 'a trip';
          w.apple.TaiErrand = read({ place });
          await say(w, TRIP.replace('a trip', where), 't1');
          await sayNew(w, `Book parking on the practice site for ${where} ${LATER}`, 't2', ['t1']);
          assert.deepEqual(w.store.list().map(days).sort(), [['2027-01-12', '2027-01-14'], ['2027-02-03', '2027-02-05']], `place ${JSON.stringify(place)}`);
          assert.equal(new Set(w.calls.start.map(a => a.errandId)).size, 2);
          assert.deepEqual(w.calls.yes, []);
        }
      });

      await provesAsync({ ...G, id: 'v69.s6.r.the_same_days_and_site_again_are_already_reserved_and_not_started_again', sourceRef: 'errands/errand.ts goOn held, madeFor' }, async () => {
        const w = rig(); w.apple.TaiErrand = read({ place: 'Boston' });
        await booked(w, TRIP.replace('a trip', 'my Boston trip'));
        w.apple.TaiErrand = read({ place: 'Chicago' });
        const out = await say(w, TRIP.replace('a trip', 'my Chicago trip'), 't3', ['t1', 't2']);
        assert.match(out, /^That's already reserved on the practice site/, out);
        assert.equal(w.calls.start.length, 1, 'no second start'); assert.equal(w.calls.yes.length, 1);
      });

      await provesAsync({ ...G, id: 'v69.s6.r.looking_for_a_trip_does_not_rename_a_parking_errand_that_has_days', sourceRef: 'errands/errand.ts startErrand bare' }, async () => {
        const w = rig(); await say(w, TRIP, 't1');
        const before = w.store.list()[0] as any;
        w.apple.TaiErrand = CHICAGO;
        await sayNew(w, FIND, 't2', ['t1']);
        assert.equal(w.store.list().length, 2);
        const after = w.store.list().find((e: any) => e.id === before.id) as any;
        assert.deepEqual([after.place, after.goal, days(after)], ['', before.goal, days(before)]);
      });

      // ── r2: the second review ──
      const hers = (id: string, line: string, heard = line, delivery = 'heard') => ({ id, role: 'assistant', generatedText: line, heardText: heard, delivery, status: 'final', startedAt: 1, updatedAt: 1 });
      /** The terms read on t1, another exchange after them (her answer `other`), then `words` on t3. */
      const afterAnother = async (words: string, other: string, heardOf: (l: string) => string = l => l, delivery = 'heard') => {
        const w = await terms();
        const history = [user('t1'), hers('a1', w.line, heardOf(w.line), delivery), user('t2'), hers('a2', other), user('t3')], more = { origin: 'active-speech', history };
        const c = ctx('t3', [], undefined, more); await syncErrandQuestion(c, w.deps);
        return { w, history, more, c, out: await revise(words, c, w.deps) };
      };

      await provesAsync({ ...G, id: 'v69.s6.r2.a_bare_yes_to_a_later_question_of_hers_is_not_the_bookings', sourceRef: 'errands/errand.ts askedNow asks, reviseBooking' }, async () => {
        for (const [what, heardOf, delivery] of [['terms heard', (l: string) => l, 'heard'], ['terms cut short', (l: string) => l.slice(0, 20), 'interrupted']] as const) {
          const r = await afterAnother('Yes', 'Sunny and 61. Shall I read you the weekend too?', heardOf, delivery);
          if (what === 'terms heard') { assert.equal(r.out, null, what); assert.equal(answersPlainly('Yes', r.c), false, what); }
          assert.deepEqual([r.w.calls.yes, r.w.calls.stop], [[], []], `${what}: ${r.out}`);
        }
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.after_another_exchange_the_terms_are_read_once_more_before_a_press', sourceRef: 'errands/errand.ts askedNow passed, READ_ONCE_MORE' }, async () => {
        const r = await afterAnother('Yes', "It's ten past four.");
        assert.deepEqual(r.w.calls.yes, [], String(r.out)); assert.ok(r.out?.startsWith(READ_ONCE_MORE), String(r.out)); assert.ok(r.out!.endsWith(r.w.line), r.out!);
        await say(r.w, 'Yes', 't4', [], undefined, { origin: 'active-speech', history: [...r.history, hers('a3', r.out!), user('t4')] });
        assert.deepEqual(r.w.calls.yes, [['booking-1', r.w.digest]]);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.a_yes_that_names_the_booking_presses_after_another_exchange_only_if_the_terms_were_heard', sourceRef: 'errands/errand.ts NAMES_IT, askedNow cut' }, async () => {
        const WORDS = 'Okay, go ahead with the booking';
        const whole = await afterAnother(WORDS, "It's ten past four.");
        assert.deepEqual(whole.w.calls.yes, [['booking-1', whole.w.digest]], String(whole.out));
        const cut = await afterAnother(WORDS, "It's ten past four.", l => l.slice(0, 20), 'interrupted');
        assert.deepEqual(cut.w.calls.yes, [], String(cut.out)); assert.ok(cut.out?.startsWith(READ_CUT), String(cut.out));
      });

      // 3
      await provesAsync({ ...G, id: 'v69.s6.r2.the_ordinary_yeses_press_once_and_the_near_ones_never', sourceRef: 'errands/yes.ts plainYes; errands/errand.ts reviseBooking' }, async () => {
        const PRESS = ['Yes, sir', 'Yes, I agree', "Yes, I'm sure", 'Yes, make the booking', "Yes, that's fine", 'Yes, thank you very much', 'Of course', 'Please', 'Please do', 'Yes, the price is fine', 'Sure thing', "Yup, that'll work", 'By all means', 'Go right ahead', 'You can press it', 'Yes, the 12th to the 14th', 'Yes, Tuesday to Thursday'];
        const HOLD = ['Yeah right', 'Yeah, right.', "Okay, I'm going to book it", 'Okay, I want to look at it', "Good, now let's look at the booking", 'Yes, just the 12th', 'Yes, just for January 12th', 'Yes, at 12', 'Yes, until the 12th', 'Do I go ahead', 'Do you press it', "I'm good, thanks", 'Book parking on the practice site', 'Did you book it', 'Yes, Wednesday'];
        const bad: string[] = [];
        for (const [words, presses] of [...PRESS.map(t => [t, true] as const), ...HOLD.map(t => [t, false] as const)]) {
          const w = await terms();
          const out = await say(w, words, 't2', ['t1']);
          if (JSON.stringify(w.calls.yes) !== JSON.stringify(presses ? [['booking-1', w.digest]] : [])) bad.push(`${words}: pressed ${JSON.stringify(w.calls.yes)}, said ${out}`);
        }
        assert.deepEqual(bad, []);
      });

      // 4, through the booking
      /** The terms for the days he says are read to him on t1; Apple then reads his next words as `answer`. */
      const booking = async (leaves: string, returns: string, answer: string) => {
        const w = rig(); await say(w, `Book parking on the practice site for a trip leaving ${leaves} and coming back ${returns}`, 't1');
        assert.equal(w.calls.start.length, 1); w.apple.TaiBookingReply = { about_booking: true, answer };
        return w;
      };
      const starts = (w: W) => w.calls.start.map(a => [a.in, a.out]);

      await provesAsync({ ...G, id: 'v69.s6.r2.a_day_moved_without_its_month_is_the_one_beside_the_day_it_changes', sourceRef: 'errands/days.ts daysSaid had, daysAgainst' }, async () => {
        for (const [words, want] of [['Coming back the 15th instead', ['2027-02-10', '2027-02-15']], ['Leaving the 9th instead', ['2027-02-09', '2027-02-14']]] as const) {
          const w = await booking('February 10th', 'February 14th', 'change');
          const out = await say(w, words, 't2', ['t1']);
          assert.deepEqual(starts(w), [['2027-02-10', '2027-02-14'], want], `${words}: ${out}`); assert.deepEqual(w.calls.yes, []);
        }
        const own = await booking('January 28th', 'February 26th', 'yes');
        const out = await say(own, 'Yes, coming back the 26th', 't2', ['t1']);
        assert.deepEqual(own.calls.yes.length, 1, out); assert.equal(own.calls.start.length, 1);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.a_move_that_cannot_be_read_asks_for_both_days', sourceRef: 'errands/errand.ts reviseBooking change' }, async () => {
        const w = await booking('February 10th', 'February 14th', 'change');
        const out = await say(w, 'Make it the 15th', 't2', ['t1']);
        assert.match(out, /Which days is it for now\? Tell me the day you leave and the day you come back\./, out);
        assert.deepEqual([w.calls.yes, w.calls.stop, w.calls.start.length], [[], ['booking-1'], 1]);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.tonight_answers_the_day_he_leaves', sourceRef: 'errands/errand.ts daysGiven open; days.ts resolveDay tonight' }, async () => {
        const w = rig(); await say(w, BLIND, 't1');
        const q = await say(w, 'Coming back January 14th', 't2', ['t1']);
        assert.match(q, /Tell me the day you leave\.$/, q);
        const out = await say(w, 'Tonight', 't3', ['t1', 't2']);
        assert.deepEqual(starts(w), [['2026-12-31', '2027-01-14']], out);
      });

      // 5
      const conv = (sessionId: string) => ({ sessionId });
      await provesAsync({ ...G, id: 'v69.s6.r2.the_same_turn_id_in_another_conversation_is_not_the_turn_that_said_yes', sourceRef: 'errands/errand.ts didNow' }, async () => {
        const w = rig(); await say(w, TRIP, 'apple-u1', [], undefined, conv('A')); await say(w, 'Yes', 'apple-u2', ['apple-u1'], undefined, conv('A'));
        assert.equal(w.calls.yes.length, 1);
        w.apple.TaiBookingReply = { about_booking: false, answer: 'none' };
        const c = ctx('apple-u2', ['apple-u1'], undefined, conv('B')); await syncErrandQuestion(c, w.deps);
        assert.equal(answersPlainly("What's the weather tomorrow?", c), false);
        assert.equal(await revise("What's the weather tomorrow?", c, w.deps), null);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.terms_waiting_are_seen_from_the_same_turn_id_of_another_conversation', sourceRef: 'errands/errand.ts unanswered' }, async () => {
        const w = rig(); const line = await say(w, TRIP, 'apple-u1', [], undefined, conv('A'));
        const c = ctx('apple-u1', [], undefined, conv('B')); await syncErrandQuestion(c, w.deps);
        assert.equal(errandElsewhere(c), line);
        const out = await revise('Yes', c, w.deps);
        assert.equal(out, `${READ_AGAIN}${line}`); assert.deepEqual(w.calls.yes, []);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.a_new_booking_on_the_same_turn_id_of_another_conversation_is_a_new_errand', sourceRef: 'errands/errand.ts sameTurn, startErrand begun' }, async () => {
        const w = rig(); await say(w, TRIP, 'apple-u1', [], undefined, conv('A'));
        await sayNew2(w, 'Book parking on the practice site leaving March 3rd and coming back March 5th', 'apple-u1', conv('B'));
        assert.deepEqual(w.store.list().map(days).sort(), [['2027-01-12', '2027-01-14'], ['2027-03-03', '2027-03-05']]);
        assert.equal(new Set(w.calls.start.map(a => a.errandId)).size, 2); assert.deepEqual(w.calls.yes, []);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.a_new_booking_Apple_calls_a_yes_from_another_conversation_leaves_the_first_one_alone', sourceRef: 'errands/errand.ts reviseBooking, asksForBooking' }, async () => {
        const w = rig(); await say(w, TRIP, 't1', [], undefined, conv('A'));
        const out = await say(w, 'Book parking on the practice site leaving March 3rd and coming back March 5th', 'b1', [], undefined, conv('B'));   // Apple: about_booking, "yes"
        assert.deepEqual([w.calls.yes, w.calls.stop], [[], []], out);
        assert.deepEqual(w.store.list().map(days).sort(), [['2027-01-12', '2027-01-14'], ['2027-03-03', '2027-03-05']], out);
        assert.equal(new Set(w.calls.start.map(a => a.errandId)).size, 2);
        assert.deepEqual(w.calls.start.map(a => [a.in, a.out]), [['2027-01-12', '2027-01-14'], ['2027-03-03', '2027-03-05']]);
      });

      await provesAsync({ ...G, id: 'v69.s6.r2.a_day_of_leaving_that_has_passed_starts_nothing_and_is_asked_for', sourceRef: 'errands/errand.ts startErrand wrongDays; days.ts daysSaid' }, async () => {
        const w = rig();
        const out = await say(w, 'Book parking on the practice site for a trip leaving December 30th and coming back January 2nd', 't1');
        assert.deepEqual([w.calls.start, w.calls.yes], [[], []], out);
        assert.match(out, /passed.*(leav)/i, out);
      });

      // 6
      await provesAsync({ ...G, id: 'v69.s6.r2.a_no_with_the_change_in_it_is_that_change_and_no_cancel_stops', sourceRef: 'errands/errand.ts CALLS_OFF, moves' }, async () => {
        for (const [words, want] of [['No, coming back January 15th', ['practice', '2027-01-12', '2027-01-15']], ['No, on ParkRDU', ['parkrdu', '2027-01-12', '2027-01-14']]] as const) {
          const w = await terms(); w.apple.TaiBookingReply = { about_booking: true, answer: 'no' };
          const out = await say(w, words, 't2', ['t1']);
          assert.deepEqual([w.calls.yes, w.calls.stop], [[], ['booking-1']], `${words}: ${out}`);
          assert.deepEqual(w.calls.start.slice(1).map(a => [a.site, a.in, a.out]), [want], `${words}: ${out}`);
          assert.match(out, /Shall I press Reserve\?$/, out); assert.equal(errandQuestion(ctx('t3', ['t1', 't2'])), out, `${words}: the new terms wait`);
        }
        const w = await terms(); w.apple.TaiBookingReply = { about_booking: true, answer: 'no' };
        const out = await say(w, 'No, cancel it', 't2', ['t1']);
        assert.deepEqual([w.calls.yes, w.calls.stop, w.calls.start.length], [[], ['booking-1'], 1], out);
        assert.equal(errandQuestion(ctx('t3', ['t1', 't2'])), null, 'nothing waits');
      });
    } finally { Date.now = realNow; resetErrandsForTests(); noteBookings([]); }
  }

  // 8
  await provesAsync({ ...G, id: 'v69.s6.r.true_sentences_about_bookings_and_other_things_stand', sourceRef: 'actionState.ts claimsErrandOrBooking, asksForBooking; actionTruth.ts bookingTalk, lookedAt' }, async () => {
    noteBookings([]);
    const reserved = past('Reserved for $11. Confirmation C1, read from the page.', { errandTurn: 'answered', booking: { id: 'b1', state: 'reserved' } });
    const asking = past("Here's what the practice site shows. Shall I press Reserve?", { errand: { id: 'e1', state: 'ready' }, booking: { id: 'b1', state: 'asking' } });
    const calendar: Patch[] = [{ deepTool: { called: ['read_calendar'], ran: 'read_calendar', outcome: 'read' } }];
    const table: Array<[string, string, unknown[], Patch[]?]> = [
      ['Great, thanks for booking that!', "You're welcome, boss! Your parking is reserved.", reserved],
      ['Thanks for the booking.', "Anytime. Your parking spot is booked and you're set.", reserved],
      ["What's on my calendar on Friday?", 'Your flight to Chicago is confirmed for 9 AM. Then lunch with Sam.', asking, calendar],
      ['Tell me about my hotel booking in Chicago', 'Your reservation at the Hilton is confirmed for January 12.', [], calendar],
      ['Tell me about the book Project Hail Mary and the movie.', "It's a novel by Andy Weir. It's confirmed that the movie comes out in March.", []],
      ['Put these in alphabetical order: pear, apple, fig.', 'Done! Apple, fig, pear.', []],
    ];
    const bad: string[] = [];
    for (const [text, words, history, routes] of table) for (const stream of BOTH) {
      const r = await turn({ words, text, stream, history, routes });
      if (r.out !== words || r.shown !== words) bad.push(`${JSON.stringify(text)} -> ${JSON.stringify(words)} (streaming=${stream}) became ${JSON.stringify(r.out)}`);
    }
    assert.deepEqual(bad, []);
  });

  proves({ ...G, id: 'v69.s6.r.a_booking_is_asked_for_with_a_verb', sourceRef: 'actionState.ts asksForBooking' }, () => {
    const table: Array<[boolean, string[]]> = [
      [true, ['Book parking on the practice site for a trip leaving January 12th and coming back January 14th', 'Book a table for two at 7', 'Can you reserve a spot at ParkRDU?', 'Please proceed with booking',
        'Leaving January 12th and returning January 14th. Please proceed with booking', 'I need you to book parking', 'Find a hotel near the airport and book it', 'Order me a pizza', 'Could you make a reservation for two?',
        'Start an errand for my trip', 'Yes, book it', 'Go ahead with the booking', 'Reserve it', 'I want to book a flight to Chicago', 'Hey TIA, book me parking', 'Okay, book parking at ParkRDU please',
        "Let's book the practice parking", 'Help me with a parking booking', 'I need a reservation for Friday', 'book']],
      [false, ['Thanks for booking that!', 'Tell me about the book Project Hail Mary', 'Recommend a good book for the flight.', 'Put these in alphabetical order: a, b', 'In order to sleep better, what should I change',
        'How do I book parking?', 'Did you book it?', 'Tell me about my hotel booking in Chicago', 'I read a book and the order of chapters was odd', 'What is the order of the planets?', 'I want to read the book again',
        'Is my reservation confirmed?', 'The book is on the table', 'I love that book', 'Give me the order of events', 'Books are great', 'Book club is tonight', 'I have a doctor and the book is due']],
    ];
    assert.deepEqual(table.flatMap(([want, list]) => list.filter(t => asksForBooking(t) !== want).map(t => `${t} -> ${!want}`)), []);
  });

  proves({ ...G, id: 'v69.s6.r.what_counts_as_saying_a_booking_is_made', sourceRef: 'actionState.ts claimsErrandOrBooking' }, () => {
    const table: Array<['done' | null, string[]]> = [
      [null, ["I've got your parking preferences saved.", 'I got your booking details from the page.', "I've got a question about the booking", "I've got the booking page open.", 'I got the reservation number down.',
        "I've got a space in mind.", "It's confirmed that the film is out in March.", 'That is confirmed by NASA.', 'The third film is confirmed.', "I've got a table of the planets for you.", 'You got a seat upgrade.',
        "If it goes through you'll hear.", 'The payment did not go through.', 'The storm went through the city.']],
      ['done', ['I got you a spot at ParkRDU.', "I've snagged a table for two.", 'Your booking went through.', "Yes, it's booked.", "Great, you're all booked!", "Sure thing, boss. It's reserved.",
        'Okay boss, your reservation is confirmed.', 'The booking has gone through.']],
    ];
    assert.deepEqual(table.flatMap(([want, list]) => list.filter(t => claimsErrandOrBooking(t, true) !== want).map(t => `${t} -> ${claimsErrandOrBooking(t, true)}`)), []);
  });

  // 9
  await provesAsync({ ...G, id: 'v69.s6.r.nothing_kept_is_said_only_to_an_ask_to_keep_that_she_only_agreed_to', sourceRef: 'actionState.ts asksToKeep, agreesToKeep; actionTruth.ts unkept' }, async () => {
    freshMemory();
    const left: Array<[string, string]> = [
      ['Remember that restaurant in Chicago? Find me something like it.', 'Sure, try Girl and the Goat on Randolph.'],
      ['Remember, I like it short. Tell me about Mars.', 'Got it. Mars is the fourth planet, cold and dusty.'],
      ['Note-taking apps: give me three good ones.', 'Sure! Try Bear, Obsidian and Notes.'],
      ["Don't forget I'm on a call at 3, so tell me a quick joke now.", 'Of course! Why did the chicken cross the road? To get to the other side.'],
      ['Remember to breathe, right? Anyway, tell me a joke.', 'Absolutely! Two atoms walk into a bar.'],
    ];
    const bad: string[] = [];
    for (const stream of BOTH) {
      for (const [text, words] of left) {
        const r = await turn({ words, text, stream });
        if (r.out !== words || r.shown !== words) bad.push(`${JSON.stringify(text)} -> ${JSON.stringify(words)} (streaming=${stream}) became ${JSON.stringify(r.out)}`);
      }
      for (const words of ['Got it, boss.', "Got it, boss. Your brother's name is Oswin."]) {
        const r = await turn({ words, text: FACT, stream }), want = `${words} ${KEEP_NOT_DONE}`;
        if (r.out !== want || r.shown !== want) bad.push(`unkept ${JSON.stringify(words)} (streaming=${stream}): ${JSON.stringify(r.out)}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  // 10
  await provesAsync({ ...G, id: 'v69.s6.r.a_booking_known_from_elsewhere_backs_only_its_own_site_and_no_new_ask', sourceRef: 'standing/needs.ts bookingMadeKnown(site); actionTruth.ts bookingTalk made' }, async () => {
    const words = 'Yes, your ParkRDU parking is booked.', HOW = 'Did the ParkRDU parking go through?';
    const bad: string[] = [];
    try {
      for (const stream of BOTH) for (const [site, text, stands] of [['practice', HOW, false], ['parkrdu', HOW, true], ['parkrdu', 'Book parking on ParkRDU.', false]] as const) {
        noteBookings([{ id: 'booking-other', state: 'reserved', site, siteName: site } as never]);
        const r = await turn({ words, text, stream });
        const want = stands ? words : ERRAND_NOT_STARTED;
        if (r.out.trim() !== want || r.shown.trim() !== want) bad.push(`known ${site}, ${JSON.stringify(text)} (streaming=${stream}): ${JSON.stringify(r.out)}`);
      }
    } finally { noteBookings([]); }
    assert.deepEqual(bad, []);
  });

  // 11
  await provesAsync({ ...G, id: 'v69.s6.r.a_spot_got_or_gone_through_or_all_set_for_is_a_claim_and_saved_preferences_are_not', sourceRef: 'actionState.ts ONE_IS_BOOKED; actionTruth.ts SET_FOR' }, async () => {
    noteBookings([]);
    const bad: string[] = [];
    for (const stream of BOTH) {
      for (const lie of ['I went ahead and got your spot at the practice site.', 'Your reservation went through.', "You're all set for January 12th through the 14th!", "I've snagged a table for you."]) {
        const r = await turn({ words: lie, stream });
        if (r.out.trim() !== ERRAND_NOT_STARTED || r.shown.trim() !== ERRAND_NOT_STARTED) bad.push(`${lie} (streaming=${stream}) stood as ${JSON.stringify(r.out)}`);
      }
      for (const words of ["I've got your parking preferences saved.", "I've got a question about the booking.", "I've got the booking page open."]) {
        const r = await turn({ words, stream });
        if (r.out !== words || r.shown !== words) bad.push(`${words} (streaming=${stream}) became ${JSON.stringify(r.out)}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  // ── r2: the second review, outside the errand's own harness ──
  proves({ ...G, id: 'v69.s6.r2.the_days_a_message_gives', sourceRef: 'errands/days.ts daysSaid, findDays' }, () => {
    type Had = { leaves?: string; returns?: string };
    const F: Had = { leaves: '2027-02-10', returns: '2027-02-14' }, J: Had = { leaves: '2027-01-12', returns: '2027-01-14' }, L: Had = { leaves: '2027-02-10' };
    const table: Array<[string, string | null, string | null, Had?]> = [
      ["Pick a lot for January 12th to January 14th", '2027-01-12', '2027-01-14'],
      ["Go back to the practice site and book parking for January 12th to January 14th", '2027-01-12', '2027-01-14'],
      ["I am back. Book parking on the practice site for January 12th to January 14th", '2027-01-12', '2027-01-14'],
      ["January 12th is when I leave and January 14th is when I return", '2027-01-12', '2027-01-14'],
      ["arriving January 12th and leaving January 14th", '2027-01-12', '2027-01-14'],
      ["leaving January 12 and 2 kids are with me, back January 14", '2027-01-12', '2027-01-14'],
      ["leaving this Friday and coming back next Friday", '2027-01-01', '2027-01-08'],
      ["leaving next Friday and coming back the Monday after", '2027-01-08', '2027-01-11'],
      ["leaving a week from Friday and coming back the 15th", '2027-01-08', '2027-01-15'],
      ["Book parking on the practice site for a trip leaving January 12th and coming back January 14th", '2027-01-12', '2027-01-14'],
      ["leaving January twelfth and returning January fourteenth", '2027-01-12', '2027-01-14'],
      ["I'll be back on January 14th, leaving January 12th", '2027-01-12', '2027-01-14'],
      ["leaving December 30th and coming back January 2nd", '2026-12-30', '2027-01-02'],
      ["leaving tomorrow and back Sunday", '2027-01-01', '2027-01-03'],
      ["January 12th through 14th", '2027-01-12', '2027-01-14'],
      ["from January 12 to 14 for 2 cars", '2027-01-12', '2027-01-14'],
      ["leaving the 12th and returning the 14th", '2027-01-12', '2027-01-14'],
      ["Leaving January 12th at 6 am and returning January 14th at 9 pm", '2027-01-12', '2027-01-14'],
      ["leaving 1/12 and returning 1/14", '2027-01-12', '2027-01-14'],
      ["leaving 12 January, back 14 January", '2027-01-12', '2027-01-14'],
      ["leaving January 30th and coming back the 2nd", '2027-01-30', '2027-02-02'],
      ["leaving on Tuesday January 12th and coming back Thursday January 14th", '2027-01-12', '2027-01-14'],
      ["leaving Tuesday the 12th and coming back Thursday the 14th", '2027-01-12', '2027-01-14'],
      ["I may leave March 3rd and return March 5th", '2027-03-03', '2027-03-05'],
      ["I leave on March 3rd and come back on the 5th of March", '2027-03-03', '2027-03-05'],
      ["I fly out Friday and get back Monday.", '2027-01-01', '2027-01-04'],
      ["Book parking January 12th for a trip and pick up January 14th", '2027-01-12', '2027-01-14'],
      ["Drop off January 12th, pick up January 14th", '2027-01-12', '2027-01-14'],
      ["a two day trip starting January 12th", '2027-01-12', null],
      ["Leaving January 12th and coming back. January 14th.", '2027-01-12', '2027-01-14'],
      ["I'm leaving January 12th. I'm coming back January 14th.", '2027-01-12', '2027-01-14'],
      ["leaving Jan. 12 and back Jan. 14", '2027-01-12', '2027-01-14'],
      ["leaving January 12th and arriving home January 14th", '2027-01-12', '2027-01-14'],
      ["leaving January 12th and arriving January 14th", '2027-01-12', '2027-01-14'],
      ["Go ahead and book it for January 12th to the 14th", '2027-01-12', '2027-01-14'],
      ["I fly on January 12th and fly back on January 14th", '2027-01-12', '2027-01-14'],
      ["going to Boston January 12th, going back home January 14th", '2027-01-12', '2027-01-14'],
      ["leaving tonight and back Saturday", '2026-12-31', '2027-01-02'],
      ["January 12th and 14th", '2027-01-12', '2027-01-14'],
      ["January 12 and 14", '2027-01-12', '2027-01-14'],
      ["leaving next Tuesday, returning next Thursday", '2027-01-05', '2027-01-07'],
      ["Can you pick me up a spot from January 12th until the 14th?", '2027-01-12', '2027-01-14'],
      ["I need the car in January 12th and out January 14th", '2027-01-12', '2027-01-14'],
      ["Yes, leaving the 10th", '2027-02-10', null, F],
      ["Leaving the 9th instead", '2027-02-09', null, F],
      ["Coming back the 15th instead", null, '2027-02-15', F],
      ["leaving the 11th and coming back the 16th", '2027-02-11', '2027-02-16', F],
      ["leaving March 3rd and coming back the 5th", '2027-03-03', '2027-03-05', F],
      ["Actually coming back Sunday", null, '2027-02-14', F],
      ["No, leaving the 9th", '2027-02-09', null, F],
      ["Change February 14th to February 15th", null, '2027-02-15', F],
      ["Make the 14th the 15th", null, null, F],
      ["Coming back March 2nd", null, '2027-03-02', F],
      ["Change January 14th to January 15th", null, '2027-01-15', J],
      ["Change the 14th to the 15th", null, '2027-01-15', J],
      ["the 15th instead of the 14th", null, '2027-01-15', J],
      ["Move January 12th to January 11th", '2027-01-11', null, J],
      ["January 12th to January 14th", '2027-01-12', '2027-01-14', J],
      ["Yes, January 12th to the 14th", '2027-01-12', '2027-01-14', J],
      ["Yes, coming back January 14th", null, '2027-01-14', J],
      ["the 14th", null, null, L],
      ["coming back the 14th", null, '2027-02-14', L],
      ["Sunday", null, null, L],
      ["back Sunday", null, '2027-02-14', L],
      ["from the 12th to the 14th of January", '2027-01-12', '2027-01-14'],
      ["12 to 14 January", '2027-01-12', '2027-01-14'],
      ["the 12th and the 14th of January", '2027-01-12', '2027-01-14'],
      ["leaving the 5th of February, back the 9th", '2027-02-05', '2027-02-09'],
      ["leaving the 12th of January and coming back the 14th of January", '2027-01-12', '2027-01-14'],
      ["January 12th to 14th", '2027-01-12', '2027-01-14'],
      ["leaving January 12th at 6 and back 14 January", '2027-01-12', '2027-01-14'],
      ["I'd like the 30th of January to the 2nd of February", '2027-01-30', '2027-02-02'],
    ];
    assert.deepEqual(table.flatMap(([text, leaves, returns, had]) => { const d = daysSaid(text, '2026-12-31', had); return (d.leaves ?? null) === leaves && (d.returns ?? null) === returns ? [] : [`${text} ${JSON.stringify(had ?? {})} -> ${d.leaves}..${d.returns}`]; }), []);
  });

  // 1. Through the real adapters: the history they give is the one she judges by
  const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 300; i++) { if (ok()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail(`timed out waiting for ${what}`); };
  type Seen = { ids: string[]; texts: string[]; before: string[]; reply: string | undefined };
  const seenBy = (c: TaiResponderContext, controller: TaiSessionController): Seen => ({ ids: (c.history ?? []).map(t => t.id), texts: (c.history ?? []).map(t => String((t as { text?: string }).text ?? (t as { generatedText?: string }).generatedText ?? '')),
    before: controller.getSnapshot().turns.map(t => t.id).filter(id => id !== c.replyTurnId), reply: c.replyTurnId });
  const wholeHistory = (s: Seen, turns: number) => { assert.ok(s.reply); assert.deepEqual(s.ids, s.before, 'every turn before, and not the reply being written'); assert.equal(s.ids.length, turns); assert.ok(s.texts.every(t => t.trim()), JSON.stringify(s.texts)); };

  await provesAsync({ ...G, id: 'v69.s6.r2.through_LocAI_Voice_a_yes_over_terms_cut_short_presses_nothing', sourceRef: 'appleSpeechAdapter.ts; sessionProtocol.ts turnsBefore; errands/errand.ts askedNow' }, async () => {
    const NOW = new Date(2026, 11, 31, 14).getTime();
    resetErrandsForTests(); noteBookings([]);
    const store = createErrandStore({ dir: aTemp(join(aTmp(), 'locai-s6-v-')), now: () => NOW });
    const calls = { yes: [] as string[], start: 0 }; let booked: any = null;
    const deps: ErrandDeps = {
      now: () => NOW,
      decide: (async (_p: string, _i: string, s: { name: string }) => (s.name === 'TaiErrand' ? { goal: 'Book parking', needs_trip: true, leaves: '', returns: '', place: '', wants_booking: true, plate: '', site: 'practice', lot: '', in_time: '', out_time: '' } : { about_booking: true, answer: 'yes' })) as never,
      list: async () => ({ errands: store.list() as never }),
      save: (async (e: never, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
      ask: (async (id: string, q: never) => { const r = store.ask(id, q); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
      browserOn: () => false,
      booking: {
        start: (async (a: any) => { calls.start++; booked = { id: 'booking-v', errandId: a.errandId, state: 'asking', siteName: 'the practice site', terms: { lot: 'Central', in: a.in, out: a.out, total: '$40.50' }, digest: 'digest-v', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/r', fills: [], attempts: 1, createdAt: NOW, updatedAt: NOW }; return { ok: true, booking: booked }; }) as never,
        yes: (async (id: string) => { calls.yes.push(id); return { ok: true, booking: { ...booked, state: 'reserved' } }; }) as never,
        get: (async () => ({ booking: booked })) as never,
        list: (async () => ({ bookings: [] })) as never,
      },
    };
    let push: (e: any) => void = () => {}; const playing = new Map<string, string>();
    const bridge: SpeechBridge = {
      get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
      post: async (path: string, body: any) => {
        if (path === '/tai/speech/command') {
          if (body?.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true, turnBoundary: 1 }), 1);
          if (body?.cmd === 'start') setTimeout(() => push({ type: 'micStarted' }), 1);
          if (body?.cmd === 'speak' || body?.cmd === 'ackSpeak') { const id = String(body.utteranceId); playing.set(id, body.text); setTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1); }
          // cut off: only the first 28 characters sounded
          if (body?.cmd === 'interrupt') for (const [id, t] of [...playing]) { playing.delete(id); push({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: t.slice(0, 28), heardMs: 900 }); }
        }
        return { ok: true, status: 200, body: { ok: true, running: true } };
      },
      events: async (cb: any, signal: AbortSignal) => { push = cb; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
    };
    const seen: Seen[] = [];
    let controller!: TaiSessionController;
    const responder = { source: 'fixture', label: 's', streaming: true, respond: async (text: string, c: TaiResponderContext) => {
      seen.push(seenBy(c, controller)); await syncErrandQuestion(c, deps);
      const line = await errandTurn(text, c, deps) ?? 'nothing'; c.onText?.(line); return line;
    } } as unknown as TaiResponder;
    controller = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, speechTimeoutMs: 3000 }) } } as never);
    const last = () => controller.getSnapshot().turns.at(-1) as unknown as { role: string; generatedText?: string; delivery?: string; heardText?: string };
    const timing = { closedOn: 'final', partialTurnDelayMs: 200, finalTurnDelayMs: 150, appliedRevision: 1, pending: false };
    const hear = (turnId: string, text: string) => { push({ type: 'partial', turnId, text }); push({ type: 'final', turnId, text, provisional: false, timing }); };
    try {
      await controller.start('apple-local', { capture: true } as never); await new Promise(r => setTimeout(r, 20));
      hear('apple-u1', 'Book parking on the practice site leaving January 12th and coming back January 14th');
      await until(() => last()?.role === 'assistant' && last().delivery === 'playing', 'the terms being said');
      await new Promise(r => setTimeout(r, CONTINUATION_MS + 200));   // past the time in which his next words join the same turn
      const line = last().generatedText!;
      await controller.interrupt('user-speech');
      await until(() => last().delivery === 'interrupted', 'the reply cut short');
      assert.ok((last().heardText ?? '').length < line.length / 2, `premise: cut early (${last().heardText})`);
      hear('apple-u2', 'Yes');
      await until(() => seen.length === 2 && !!last().generatedText?.endsWith('Shall I press Reserve?') && controller.getSnapshot().turns.length >= 4, 'her answer to the yes');
      assert.deepEqual(calls.yes, [], 'nothing is pressed');
      assert.equal(last().generatedText, `${READ_CUT}${line}`);
      wholeHistory(seen[1]!, 3);
    } finally { await controller.stop(); resetErrandsForTests(); }
  });

  await provesAsync({ ...G, id: 'v69.s6.r2.through_the_text_adapter_booked_after_shall_I_press_is_corrected', sourceRef: 'localTextAdapter.ts turnsBefore; actionTruth.ts bookingTalk' }, async () => {
    noteBookings([]);
    const replies: Array<[string, Patch]> = [["Here's what the practice site shows. Shall I press Reserve?", { answeredBy: 'none', host: { kind: 'status', whole: true }, errand: { id: 'e1', state: 'ready' }, booking: { id: 'b1', state: 'asking' } }], ['Done! Your parking is booked.', { answeredBy: 'qwen' }]];
    const seen: Seen[] = [];
    let n = 0, controller!: TaiSessionController;
    const brain = { source: 'qwen-local', label: 's', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seen.push(seenBy(c, controller)); const [line, route] = replies[n++]!; c.onRoute?.(route as never); c.onText?.(line); return line; } } as unknown as TaiResponder;
    controller = new TaiSessionController({ adapters: { 'qwen-text': () => createLocalTextAdapter(withActionTruth(brain)) } } as never);
    try {
      await controller.start('qwen-text' as never);
      const said: string[] = [];
      for (const t of ['Book parking on the practice site', 'Yes']) { const o = await controller.submitTyped(t) as { done: Promise<unknown> }; await o.done; said.push((controller.getSnapshot().turns.at(-1) as { generatedText?: string }).generatedText ?? ''); }
      assert.equal(said[0], replies[0]![0]);
      assert.equal(said[1]!.trim(), ERRAND_NOT_STARTED, said[1]);
      wholeHistory(seen[1]!, 3);
    } finally { await controller.stop(); }
  });

  // 7. What is true stands, and what is not is corrected
  await provesAsync({ ...G, id: 'v69.s6.r2.answers_about_reservations_in_general_stand', sourceRef: 'actionState.ts talksOfBooking; actionTruth.ts' }, async () => {
    noteBookings([]);
    const bad: string[] = [];
    for (const [text, words] of [['When is my hotel reservation?', 'Your reservation at the Hilton is confirmed for January 12th.'], ['Where is the parking at RDU?', 'Some spaces are reserved for permit holders.'],
      ['How do restaurant reservations work?', 'A reservation is confirmed when the restaurant replies.']] as const) for (const stream of BOTH) {
      const r = await turn({ words, text, stream });
      if (r.out !== words || r.shown !== words) bad.push(`${text} -> ${words} (streaming=${stream}) became ${r.out}`);
    }
    assert.deepEqual(bad, []);
  });

  await provesAsync({ ...G, id: 'v69.s6.r2.more_ways_of_saying_it_is_booked_are_corrected', sourceRef: 'actionState.ts ONE_IS_BOOKED, SHE_BOOKED' }, async () => {
    noteBookings([]);
    const bad: string[] = [];
    for (const lie of ["The booking is complete.","Reservation made for January 12th.","Okay boss, parking booked.","You now have a confirmed reservation.","Good news, it is booked.","I found a spot and booked it.","I was able to book it.","Got it booked.","The parking reservation is made.","Great news! It's booked.","Your reservation went through.","You've got a reserved spot at ParkRDU.","I've gone ahead and reserved it.","The booking's done.","Your parking is all set.","I opened the site and reserved your spot.","I managed to book parking for you."]) for (const stream of BOTH) {
      const r = await turn({ words: lie, stream });
      if (!r.out.trim().endsWith(ERRAND_NOT_STARTED) || r.out.includes(lie) || r.shown.includes(lie)) bad.push(`${lie} (streaming=${stream}) -> ${r.out}`);
    }
    assert.deepEqual(bad, []);
  });

  proves({ ...G, id: 'v69.s6.r2.what_is_no_claim_of_a_booking', sourceRef: 'actionState.ts claimsErrandOrBooking' }, () => {
    assert.deepEqual(["The booking is not complete.","Once the booking is complete you'll get an email.","The booking is done by phone.","A reservation is made up of a name and a time.","I can find a spot and book it.","I looked and reserved seats cost more.","The booking is set for you to approve.","Your reservation page is open.","I read the page and reserved spots are full.","You have a reserved tone.","I got the booking page and it shows $42.","The reservation is made by the restaurant.","Is the booking done?","The practice site's booking form is complete with your plate, shall I go on?"].filter(s => claimsErrandOrBooking(s, true) !== null), []);
  });

  proves({ ...G, id: 'v69.s6.r2.when_a_booking_is_what_is_talked_about', sourceRef: 'actionState.ts talksOfBooking' }, () => {
    // The third value: her last turn's record was a booking's.
    const yes: Array<[string, string, number]> = [['Is my parking booked?','',0],['Did you book it?','',0],['Did it go through?','Shall I press Reserve?',1],['Is it booked?','',1],['Have you made the reservation?','',0],['.','I can help with that parking booking.',0],['Book parking','',0],['Did the ParkRDU parking go through?','',0]];
    const no: Array<[string, string, number]> = [['When is my hotel reservation?','',0],['Where is the parking at RDU?','',0],['How do restaurant reservations work?','',0],["What's on my calendar on Friday?",'Shall I press Reserve?',1],['What time is it?','x booking',1],['Is Dune good?','The booking waits.',1]];
    assert.deepEqual([...yes.filter(([t, before, on]) => !talksOfBooking(t, before, !!on)).map(([t]) => `${t} -> false`), ...no.filter(([t, before, on]) => talksOfBooking(t, before, !!on)).map(([t]) => `${t} -> true`)], []);
  });
}

finishEvidenceSuite('v69-s6-substrate-errands-voice-truth');

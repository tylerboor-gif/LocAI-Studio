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
import { turnToolsFor, START_ERRAND_WEB, DOCUMENT_TOOL, desktopContextTool, LOOK_TOOLS, RECALL_PAST_TOOL, LOCAI_CODE_TOOL } from '../../src/utils/tai/turn/tools';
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
    proves({ ...P, id: 'v69.s6.a.a_waiting_errand_adds_no_tool_and_the_paid_brain_gets_the_web_wording', sourceRef: 'turn/tools.ts turnToolsFor, errandTool' }, () => {
      const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `Made-up scene number ${i}`, approval: 'ask' as const }));
      const extra = [DOCUMENT_TOOL, desktopContextTool(['finder', 'browser_tab', 'clipboard'])!, ...LOOK_TOOLS, RECALL_PAST_TOOL, LOCAI_CODE_TOOL, ...governorAdviceTools(true)];
      const list = (q?: string) => turnToolsFor('full', { shortcuts: twenty, screen: true, extra, errandQuestion: q });
      const names = (l: ReturnType<typeof list>) => l.map(t => t.function.name);
      assert.deepEqual(names(list('Which days is it for?')), names(list()), 'the same tools with and without a waiting question');
      assert.ok(!names(list('q')).includes('answer_errand'));
      assert.equal(list('Which days is it for?').length, 25, 'it was 26 while an errand waited, with answer_errand');
      const web = (q?: string) => turnToolsFor('full', { webErrands: true, errandQuestion: q }).find(t => t.function.name === 'start_errand')!;
      assert.equal(web(), START_ERRAND_WEB);
      assert.ok(web('Which days is it for?').function.description.startsWith(START_ERRAND_WEB.function.description)); assert.ok(web('Which days is it for?').function.description.includes('Which days is it for?'));
      assert.notEqual(turnToolsFor('full').find(t => t.function.name === 'start_errand'), START_ERRAND_WEB);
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

finishEvidenceSuite('v69-s6-substrate-errands-voice-truth');

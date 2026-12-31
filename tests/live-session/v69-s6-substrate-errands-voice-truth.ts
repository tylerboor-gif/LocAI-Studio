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

finishEvidenceSuite('v69-s6-substrate-errands-voice-truth');

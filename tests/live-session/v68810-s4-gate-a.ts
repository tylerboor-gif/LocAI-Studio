// v6.8.8.10 session 4, Gate A1: why she stopped is said in plain words, and where each term came from is said once. Real: errands/booking.ts
// whyWords, outcomeLine, alreadyLine, termSource. Made-up bookings. No network, no model. $0.
// Proves: whyWords says every host code in plain words (never "commit" as a word, never a raw dashed code), strips the press-/fill-/open-/browser-
// prefix, gives an unknown prefixed code a generic phrase for that prefix and anything else "it could not go on"; outcomeLine and alreadyLine say
// the plain words, not the code; termSource says every term is read from the page and what it was matched to.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { whyWords, outcomeLine, alreadyLine, termSource } from '../../src/utils/tai/errands/booking';
import type { Booking } from '../../src/utils/tai/standing/client';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const CODES = ['commit-tier', 'commit-refused', 'payment-is-his', 'payment', 'excluded-field', 'sign-in', 'site-changed', 'stale-observation', 'page-closed', 'too-many-steps', 'stuck-on-page', 'no-such-site', 'control-gone', 'control-ambiguous', 'field-gone', 'navigate-failed', 'extract-failed', 'observe-failed', 'check-failed', 'no-answer', 'no-confirmation-on-page'];
const book = (over: Partial<Booking> = {}): Booking => ({ id: 'booking-a', errandId: 'errand-a', scenario: 'normal', site: 'practice', siteName: 'the practice site', state: 'failed', terms: { lot: 'Central', in: 'x', out: 'y', vehicle: 'DEMO-1', price: '$1', fees: '$1', total: '$2', cancelling: 'Free' }, digest: 'd', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/p', attempts: 1, createdAt: 1, updatedAt: 1, ...over } as unknown as Booking);

proves({ ...C, id: 'v68810.s4.a_whyWords_says_every_host_code_in_plain_words', sourceRef: 'errands/booking.ts whyWords' }, () => {
  const seen = new Set<string>();
  for (const c of CODES) {
    const w = whyWords(c);
    assert.ok(w.length > 8 && w !== 'it could not go on', `${c} has its own words: ${w}`);
    assert.ok(!/\bcommit\b/i.test(w), `${c}: no "commit" in ${w}`); assert.ok(!/[a-z]-[a-z]/.test(w), `${c}: no dashed code in ${w}`); if (c.includes('-')) assert.ok(!w.includes(c), `${c} must not appear in ${w}`);
    seen.add(w);
  }
  assert.ok(seen.size >= CODES.length - 3, 'distinct words (payment and payment-is-his may share)');
  assert.equal(whyWords('commit-tier'), 'the next button is a final action, so it needs your yes');
  assert.equal(whyWords('COMMIT-TIER '), whyWords('commit-tier'), 'case and spaces do not matter');
});
proves({ ...C, id: 'v68810.s4.a_whyWords_strips_the_step_prefix_and_names_unknown_ones_plainly', sourceRef: 'errands/booking.ts whyWords (press-, fill-, open-, browser-)' }, () => {
  for (const p of ['press', 'fill', 'open', 'browser']) { assert.equal(whyWords(`${p}-commit-tier`), whyWords('commit-tier'), p); assert.equal(whyWords(`${p}-stuck-on-page`), whyWords('stuck-on-page'), p); }
  assert.equal(whyWords('press-label-not-found'), 'the button would not press');
  assert.equal(whyWords('fill-label-not-found'), 'a value would not go into its field');
  assert.equal(whyWords('open-stop-here'), 'my browser could not open the page');
  assert.equal(whyWords('browser-weird'), 'my browser could not open the page');
  for (const c of ['label-not-found', 'http-409', 'no-confirmation-yet', 'zzz', 'unreadable:lot']) assert.equal(whyWords(c), 'it could not go on', c);
  for (const c of [undefined, null, '', '   ']) assert.equal(whyWords(c as string), 'it could not go on');
  for (const c of ['press-weird', 'zzz']) assert.ok(!whyWords(c).includes(c));
});
proves({ ...C, id: 'v68810.s4.a_outcomeLine_and_alreadyLine_say_the_plain_words_not_the_code', sourceRef: 'errands/booking.ts outcomeLine (default), alreadyLine' }, () => {
  for (const code of ['commit-tier', 'press-commit-tier']) {
    const o = outcomeLine(book({ state: 'failed', code }));
    assert.equal(o, "I stopped on the practice site: the next button is a final action, so it needs your yes. I didn't press anything there; my window is open on the page.");
    assert.ok(!o.includes('commit-tier') && !/\bcommit\b/.test(o));
    const a = alreadyLine(book({ state: 'failed', code }));
    assert.ok(a.includes('(the next button is a final action, so it needs your yes)') && !a.includes('commit'), a);
  }
  assert.equal(outcomeLine(book({ state: 'failed' })), "I stopped on the practice site. I didn't press anything there; my window is open on the page.", 'no code: no colon');
  assert.ok(outcomeLine(book({ state: 'failed', code: 'label-not-found' })).includes(': it could not go on.'));
});
proves({ ...C, id: 'v68810.s4.a_termSource_says_read_from_the_page_and_what_it_was_matched_to', sourceRef: 'errands/booking.ts termSource' }, () => {
  assert.equal(termSource('vehicle', true), 'from you'); assert.equal(termSource('vehicle', false, 'mail'), 'from you');
  assert.equal(termSource('lot', true), 'from the page'); assert.equal(termSource('lot', true, 'calendar', null), 'from the page');
  assert.equal(termSource('lot', true, 'calendar', { lotPicked: true, values: { lot: 'Central' } } as Booking), 'from the page, matched to your lot');
  assert.equal(termSource('lot', true, 'calendar', { lotPicked: true, values: {} } as Booking), 'from the page', 'no lot value, nothing matched');
  assert.equal(termSource('lot', true, 'calendar', { lotPicked: false, values: { lot: 'Central' } } as unknown as Booking), 'from the page', 'not picked by the page\'s own name');
  for (const k of ['in', 'out'] as const) {
    assert.equal(termSource(k, true), `from the page, for the days from Calendar, confirmed by you`);
    assert.equal(termSource(k, false), 'from the page, for the days from Calendar');
    assert.equal(termSource(k, false, 'mail'), 'from the page, for the days from Mail');
    assert.equal(termSource(k, true, 'shelf'), 'from the page, for the days from the Shelf, confirmed by you');
    assert.equal(termSource(k, false, 'spotlight'), 'from the page, for the days from your files');
    assert.equal(termSource(k, true, 'ty'), 'from the page, for the days you gave');
    assert.equal(termSource(k, false, 'unknown'), 'from the page, for the days from Calendar');
  }
  for (const k of ['price', 'fees', 'total', 'cancelling'] as const) assert.equal(termSource(k, true), 'from the page', k);
});
finishEvidenceSuite('v6.8.8.10 session 4 Gate A1: why she stopped in plain words, and where each term came from');

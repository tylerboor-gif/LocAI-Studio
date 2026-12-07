// v6.8.8.6 session 6 (Gate H3): the one reader of a booking page, for any site. A value is kept only when it is on the page as
// written (whitespace aside); anything else is "not shown", never guessed. A made-up `decide` stands in for Apple on device;
// made-up pages only. No Mac, no model, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOT_SHOWN, READER_MAX_CHARS, TERMS_SCHEMA, TERM_KEYS, TERM_LABELS, TERM_MAX_CHARS, asWritten, readPage, showsTerms } from './terms-reader.mjs';

const PAGE = ['Review your booking', 'Lot: Central', 'In: Sat, Dec 12, 2026  6:00 am', 'Out: Mon, Dec 14, 2026 9:30 pm', 'Vehicle: DEMO-123', 'Price: $36.00', 'Fees: $4.50', 'Total: $40.50', 'Cancelling: Free until Dec 11'].join('\n');
const said = (values) => async () => ({ values });
const ALL = { lot: 'Central', in: 'Sat, Dec 12, 2026 6:00 am', out: 'Mon, Dec 14, 2026 9:30 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Dec 11', confirmation: '', asks_for_payment: false };

test('the schema asks for the eight terms, the confirmation and whether the page asks for payment, as a typed answer; the labels name the terms in order', () => {
  assert.deepEqual(TERMS_SCHEMA.fields.map((f) => f.name), [...TERM_KEYS, 'confirmation', 'asks_for_payment']);
  assert.deepEqual(TERMS_SCHEMA.fields.map((f) => f.kind), [...TERM_KEYS.map(() => 'string'), 'string', 'boolean']);
  assert.deepEqual(Object.keys(TERM_LABELS), [...TERM_KEYS]); assert.ok(Object.isFrozen(TERMS_SCHEMA) && Object.isFrozen(TERM_KEYS));
});

test('asWritten: kept only when non-empty, short, and on the page as written; whitespace is collapsed on both sides', () => {
  assert.equal(asWritten('$40.50', PAGE), '$40.50');
  assert.equal(asWritten('Sat, Dec 12, 2026 6:00 am', PAGE), 'Sat, Dec 12, 2026 6:00 am', 'a double space on the page matches the single space written');
  assert.equal(asWritten('  Sat,   Dec 12, 2026 \n 6:00 am ', PAGE), 'Sat, Dec 12, 2026 6:00 am');
  assert.equal(asWritten('$41.00', PAGE), null, 'a value not on the page'); assert.equal(asWritten('', PAGE), null); assert.equal(asWritten(undefined, PAGE), null); assert.equal(asWritten(null, PAGE), null);
  assert.equal(asWritten('central', PAGE), null, 'case is part of what the page writes');
  const long = 'x'.repeat(TERM_MAX_CHARS + 1); assert.equal(asWritten(long, long), null, 'longer than a term can be');
  assert.equal(asWritten('$40.50', 'Total: $40,50'), null);
});

test('readPage: a value on the page is kept as written; a value the model wrote that is not on the page becomes "not shown" and is named in dropped', async () => {
  const r = await readPage({ text: PAGE, decide: said({ ...ALL, total: '$40.00', fees: 'about $5', cancelling: '' }) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.shown, ['lot', 'in', 'out', 'vehicle', 'price']); assert.deepEqual(r.notShown, ['fees', 'total', 'cancelling']);
  assert.deepEqual([r.terms.fees, r.terms.total, r.terms.cancelling], [NOT_SHOWN, NOT_SHOWN, NOT_SHOWN]);
  assert.deepEqual(r.dropped, ['fees', 'total'], 'a term the model wrote that the page does not show; an empty one was never claimed');
  assert.equal(r.terms.lot, 'Central'); assert.deepEqual(Object.keys(r.terms), [...TERM_KEYS], 'the terms come back in the card\'s order, every one');
  assert.equal(showsTerms(r), false, 'no total shown: no exact-terms card');
});

test('readPage: a whitespace-collapsed match is accepted and the value is returned as the page writes it, squashed', async () => {
  const r = await readPage({ text: 'Lot:   Central\n\nIn:  Sat,  Dec 12,\n2026', decide: said({ ...ALL, lot: 'Central', in: 'Sat, Dec 12, 2026', out: '', vehicle: '', price: '', fees: '', total: '', cancelling: '' }) });
  assert.equal(r.terms.in, 'Sat, Dec 12, 2026'); assert.equal(r.terms.lot, 'Central'); assert.deepEqual(r.dropped, []);
});

test('readPage: the confirmation and asks_for_payment are carried; a confirmation not on the page is null', async () => {
  const page = `${PAGE}\nConfirmation PRACTICE-4471\nCard number`;
  const r = await readPage({ text: page, decide: said({ ...ALL, confirmation: 'PRACTICE-4471', asks_for_payment: true }) });
  assert.equal(r.confirmation, 'PRACTICE-4471'); assert.equal(r.asksForPayment, true);
  const no = await readPage({ text: PAGE, decide: said({ ...ALL, confirmation: 'PRACTICE-9999' }) });
  assert.equal(no.confirmation, null, 'a confirmation the page does not show is never kept'); assert.equal(no.asksForPayment, false);
  assert.equal((await readPage({ text: PAGE, decide: said({ ...ALL, asks_for_payment: 'true' }) })).asksForPayment, false, 'only a real true counts');
});

test('showsTerms needs the total as the page writes it', async () => {
  assert.equal(showsTerms(await readPage({ text: PAGE, decide: said(ALL) })), true);
  assert.equal(showsTerms(await readPage({ text: PAGE, decide: said({ ...ALL, total: '' }) })), false);
  assert.equal(showsTerms({ ok: false, code: 'page-empty' }), false); assert.equal(showsTerms(null), false); assert.equal(showsTerms(undefined), false);
});

test('readPage: an empty page, no reader, a reader that throws or answers nothing, and one that answers a non-object are refused with a code, never a guess', async () => {
  assert.deepEqual(await readPage({ text: '   ', decide: said(ALL) }), { ok: false, code: 'page-empty' });
  assert.deepEqual(await readPage({ text: null, decide: said(ALL) }), { ok: false, code: 'page-empty' });
  assert.deepEqual(await readPage({ text: PAGE }), { ok: false, code: 'reader-unavailable' });
  assert.deepEqual(await readPage({ text: PAGE, decide: async () => { throw new Error('boom'); } }), { ok: false, code: 'reader-unavailable' });
  assert.deepEqual(await readPage({ text: PAGE, decide: async () => null }), { ok: false, code: 'reader-unavailable' });
  assert.deepEqual(await readPage({ text: PAGE, decide: async () => ({ values: 'text' }) }), { ok: false, code: 'reader-unavailable' });
});

test('readPage: the reader is given the page text up to READER_MAX_CHARS, its instructions and the schema; a value past that cut is not on the page it was given', async () => {
  let seen = null;
  const text = `${PAGE}\n${'.'.repeat(READER_MAX_CHARS)}\nConfirmation LATE-1`;
  const r = await readPage({ text, decide: async (prompt, instructions, schema, signal) => { seen = { prompt, instructions, schema, signal }; return { values: { ...ALL, confirmation: 'LATE-1' } }; }, signal: 'sig' });
  assert.ok(seen.prompt.length <= READER_MAX_CHARS + 40, `the prompt is bounded (${seen.prompt.length})`); assert.equal(seen.schema, TERMS_SCHEMA); assert.equal(seen.signal, 'sig');
  assert.match(seen.instructions, /word for word/); assert.match(seen.instructions, /Never work out/);
  assert.equal(r.confirmation, null, 'a value after the cut is not on the text the reader saw');
});

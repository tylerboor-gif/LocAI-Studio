// v6.8.8.6 session 6 (Gate H3): the one reader of a booking page, for any site. A value is kept only when it is on the page as
// written (whitespace aside); anything else is "not shown", never guessed. A made-up `decide` stands in for Apple on device;
// made-up pages only. No Mac, no model, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOT_SHOWN, READER_MAX_CHARS, READER_MAX_PARTS, READER_OVERLAP_CHARS, pageParts, TERMS_SCHEMA, TERM_KEYS, TERM_LABELS, TERM_MAX_CHARS, asWritten, readPage, showsTerms } from './terms-reader.mjs';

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

/* ── session 6B (E6): a page longer than the reader's window is read in parts ─────────────────────────────────────── */
const LABELS6 = { lot: 'Lot', in: 'In', out: 'Out', vehicle: 'Vehicle', price: 'Price', fees: 'Fees', total: 'Total', cancelling: 'Cancelling' };
/** A made-up page: `n` filler lines of made-up text (one line is 60 characters), the first terms at the top and Total and Cancelling in the last 500 characters. */
const filler = (n, tag = 'L') => Array.from({ length: n }, (_, i) => `${tag}${String(i).padStart(4, '0')} Parking notes for the lot, nothing to book here, line ${String(i).padStart(4, '0')}.`.padEnd(59, '.').slice(0, 59)).join('\n');
const LONG = [ 'Review your booking', 'Lot: Central', 'In: Sat, Dec 12, 2026 6:00 am', 'Out: Mon, Dec 14, 2026 9:30 pm', 'Vehicle: DEMO-123', 'Price: $36.00', 'Fees: $4.50', filler(230), 'Total: $40.50', 'Cancelling: Free until Dec 11' ].join('\n');
/** The stub reader: it answers only from the text it is given (a value is returned only when its "Label: value" line is in the prompt), and records every prompt. */
function readerOf({ invent = {}, script = null } = {}) {
  const prompts = [];
  const decide = async (prompt) => {
    prompts.push(prompt); const n = prompts.length - 1;
    if (script) return { values: { ...Object.fromEntries(TERM_KEYS.map((k) => [k, ''])), ...(script[n] ?? {}) } };
    const values = Object.fromEntries(Object.entries(LABELS6).map(([k, l]) => [k, (new RegExp(`^${l}: (.+)$`, 'm').exec(prompt) ?? [])[1] ?? '']));
    return { values: { ...values, ...invent, confirmation: '', asks_for_payment: false } };
  };
  return { decide, prompts };
}

test('E6 pageParts: a short page is one part; a long one is cut in whitespace, each part within the limit and starting inside the one before, and the parts together hold the whole page', () => {
  assert.deepEqual(pageParts('short', 6000), ['short']); assert.deepEqual(pageParts('', 6000), ['']); assert.equal(pageParts('x'.repeat(6000)).length, 1, 'exactly the limit is one part');
  assert.ok(LONG.length > 13000 && LONG.length < 15000, `the made-up long page is about 14,000 characters: ${LONG.length}`);
  const parts = pageParts(LONG); assert.equal(parts.length, 3, 'about 14,000 characters in parts of at most 6,000 with 300 overlap: three');
  for (const p of parts) assert.ok(p.length <= READER_MAX_CHARS, `a part is ${p.length}`);
  for (const p of parts.slice(0, -1)) assert.match(p.slice(-1), /\s/, 'a part ends at whitespace, not inside a word');
  for (let i = 1; i < parts.length; i++) { const tail = parts[i - 1].slice(-READER_OVERLAP_CHARS + 60); assert.ok(parts[i].includes(tail), `part ${i + 1} starts before part ${i} ended (overlap)`); }
  assert.ok(parts.at(-1).endsWith('Cancelling: Free until Dec 11'), 'the last part is the end of the page'); assert.ok(parts[0].startsWith('Review your booking'));
  // no text is lost: every line of the page is whole in some part
  for (const line of LONG.split('\n')) assert.ok(parts.some((p) => p.includes(line)), `a line is lost: ${line.slice(0, 30)}`);
  assert.equal(READER_MAX_PARTS, 4); assert.equal(READER_OVERLAP_CHARS, 300);
});

test('E6 readPage: a 14,000-character page with Total and Cancelling in its last 500 characters reads in 3 parts and finds them, with the first terms from the first part', async () => {
  assert.ok(LONG.indexOf('Total: $40.50') > LONG.length - 500, 'the made-up page has the total at its end');
  const { decide, prompts } = readerOf();
  const r = await readPage({ text: LONG, decide });
  assert.equal(r.ok, true); assert.equal(r.parts, 3); assert.equal(r.partsRead, 3); assert.equal(prompts.length, 3, 'one call per part');
  assert.equal(r.terms.total, '$40.50', 'the total at the end of the page'); assert.equal(r.terms.cancelling, 'Free until Dec 11'); assert.equal(r.terms.lot, 'Central'); assert.equal(r.terms.fees, '$4.50');
  assert.deepEqual(r.notShown, []); assert.deepEqual(r.dropped, []); assert.equal(showsTerms(r), true);
  assert.ok(prompts[0].includes('(part 1 of 3)') && prompts[2].includes('(part 3 of 3)'), 'each call says which part it is');
  assert.ok(prompts[2].includes('Total: $40.50') && !prompts[0].includes('Total: $40.50'), 'the total was only in the last part');
});

test('E6 readPage: a value the reader invents that is in none of the parts is dropped and named; the others are kept', async () => {
  const { decide } = readerOf({ invent: { total: '$38.00' } });
  const r = await readPage({ text: LONG, decide });
  assert.equal(r.terms.total, NOT_SHOWN, 'an invented total is never kept'); assert.deepEqual(r.dropped, ['total']); assert.deepEqual(r.notShown, ['total']); assert.equal(showsTerms(r), false);
  assert.equal(r.terms.cancelling, 'Free until Dec 11', 'the real ones from the same call are kept'); assert.equal(r.partsRead, 3);
});

test('E6 readPage: a value is kept only from the part it was read from: one that sits only in part 1 but is claimed while reading part 3 is not kept; claimed in part 1 it is', async () => {
  assert.ok(pageParts(LONG)[0].includes('Lot: Central') && !pageParts(LONG)[2].includes('Lot: Central'), 'the premise: the lot is only in part 1');
  const late = readerOf({ script: { 2: { lot: 'Central', total: '$40.50', cancelling: 'Free until Dec 11' } } });
  const a = await readPage({ text: LONG, decide: late.decide });
  assert.equal(a.terms.lot, NOT_SHOWN, 'claimed on part 3, written in part 1: not kept'); assert.ok(a.dropped.includes('lot'), 'and named as dropped'); assert.equal(a.terms.total, '$40.50', 'what part 3 does show is kept');
  const early = readerOf({ script: { 0: { lot: 'Central' }, 2: { total: '$40.50' } } });
  const b = await readPage({ text: LONG, decide: early.decide });
  assert.equal(b.terms.lot, 'Central', 'claimed on part 1, where it is written: kept'); assert.deepEqual(b.dropped, []); assert.equal(b.terms.total, '$40.50');
  // the first part that shows a term gives it: a later part's different claim does not replace it
  const twice = readerOf({ script: { 0: { lot: 'Central' }, 1: { lot: 'Economy' } } });
  assert.equal((await readPage({ text: LONG.replace('L0150', 'Lot: Economy'), decide: twice.decide })).terms.lot, 'Central');
});

test('E6 readPage: a short page makes exactly one call; reading stops once every term is found (a page whose terms are all in part 1 reads one part)', async () => {
  const one = readerOf(); const r = await readPage({ text: PAGE, decide: one.decide });
  assert.equal(one.prompts.length, 1, 'one call'); assert.equal(r.parts, 1); assert.equal(r.partsRead, 1); assert.ok(!one.prompts[0].includes('(part'), 'a one-part page is not labelled as a part');
  const early = [PAGE, filler(230)].join('\n'), e = readerOf(); const re = await readPage({ text: early, decide: e.decide });
  assert.ok(re.parts > 1); assert.equal(e.prompts.length, 1, 'every term found in part 1: the rest of the page is never sent'); assert.equal(re.partsRead, 1); assert.deepEqual(re.notShown, []);
});

test('E6 readPage: a 40,000-character page is read in 4 parts: the first three and always the last', async () => {
  const long = [PAGE.split('\n').slice(0, 3).join('\n'), 'MARK-A', filler(340, 'A'), 'MARK-B', filler(150, 'B'), 'MARK-C', filler(150, 'C'), 'MARK-MID', filler(30, 'M'), 'MARK-END', 'Total: $40.50'].join('\n');
  assert.ok(long.length > 38000 && long.length < 42000, `about 40,000: ${long.length}`);
  const { decide, prompts } = readerOf(); const r = await readPage({ text: long, decide });
  assert.ok(r.parts > READER_MAX_PARTS, `the page is ${r.parts} parts`); assert.equal(r.partsRead, 4); assert.equal(prompts.length, 4, 'four calls, no more');
  assert.ok(prompts.every((p, i) => p.includes(`(part ${i + 1} of 4)`)), 'labelled one to four');
  const all = pageParts(long); assert.equal(all.length, r.parts);
  assert.ok(prompts[0].includes(all[0].slice(0, 200)) && prompts[1].includes(all[1].slice(0, 200)) && prompts[2].includes(all[2].slice(0, 200)), 'the first three parts, in order');
  assert.ok(prompts[3].includes(all.at(-1).slice(-200)) && prompts[3].includes('Total: $40.50'), 'the fourth call is the last part of the page');
  assert.ok(!prompts.some((p) => p.includes(all[3].slice(300, 500)) && !all.at(-1).includes(all[3].slice(300, 500))), 'a part in between is never sent');
  assert.equal(r.terms.total, '$40.50', 'the total at the very end was read');
  // maxParts is honoured when given
  const two = readerOf(); const r2 = await readPage({ text: long, decide: two.decide, maxParts: 2 }); assert.equal(two.prompts.length, 2); assert.ok(two.prompts[1].includes('Total: $40.50'), 'first part and the last');
});

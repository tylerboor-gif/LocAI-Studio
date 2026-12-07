// v6.8.8.6 session 6 (Gate H1, H4, H7, H8): her next step on a booking page. Pure helpers and `nextStep` with a made-up `decide`
// standing in for Apple on device; made-up controls only (DEMO-123, test@example.com, Central/Economy). No Mac, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_SITES, MAX_CHOICES, PARKRDU_URL, PERSONAL_KEYS, PURPOSES, VALUE_KEYS, checked, choicesOf, dateFor, daySaid, missingFor, namesLot, namesTime, nextStep, pageGate, pathOf, pickPrompt, pickSchema,
  playbookControl, playbookFrom, timeOf, timeSaid, trailStep, valueFor } from './site-step.mjs';

const el = (o) => ({ ref: o.ref ?? `e${Math.random().toString(36).slice(2, 7)}`, role: 'button', enabled: true, tag: 'button', ...o });
const ORIGIN = 'https://example.com';
const VALUES = { in: '2026-12-15', out: '2026-12-17', inTime: '06:00', outTime: '21:30', lot: 'Central', personal: { plate: 'DEMO-123', email: 'test@example.com' } };
const ob = (elements, url = `${ORIGIN}/book/`) => ({ ok: true, result: { url, title: 'Reservations', elements } });

test('PARKRDU_URL is the booking page; the sites she knows are the practice site and ParkRDU, whose address is that page', () => {
  assert.equal(PARKRDU_URL, 'https://parkrdu.com/RaleighDurhamBooking/');
  assert.deepEqual(Object.keys(BOOKING_SITES), ['practice', 'parkrdu']); assert.equal(BOOKING_SITES.parkrdu.url, PARKRDU_URL); assert.equal(BOOKING_SITES.practice.url, undefined);
  assert.deepEqual([...PERSONAL_KEYS], ['plate', 'name', 'email', 'phone']); assert.ok(!VALUE_KEYS.some((k) => /pass|card|code/.test(k)), 'no value she could type is a password, card or code');
});

test('timeOf reads a time he says; timeSaid and namesTime say and match it', () => {
  assert.equal(timeOf('6:30 pm'), '18:30'); assert.equal(timeOf('6pm'), '18:00'); assert.equal(timeOf('12 am'), '00:00'); assert.equal(timeOf('12:15 PM'), '12:15'); assert.equal(timeOf('18:30'), '18:30'); assert.equal(timeOf('9:05'), '09:05');
  for (const bad of ['noon', '25:00', '13 pm', '6:75 pm', 'late', '', null, undefined, '0 am']) assert.equal(timeOf(bad), null, String(bad));
  assert.equal(timeSaid('18:30'), '6:30 pm'); assert.equal(timeSaid('00:05'), '12:05 am'); assert.equal(timeSaid('nope'), '');
  assert.equal(namesTime('6:30 PM', '18:30'), true); assert.equal(namesTime('06:30 pm', '18:30'), true); assert.equal(namesTime('7:00 PM', '18:30'), false); assert.equal(namesTime('Central', '18:30'), false);
});

test('dateFor writes a date as the field takes it: its placeholder, a date input\'s own form, else month/day/year; a bad day is empty', () => {
  assert.equal(dateFor('2026-12-15', { placeholder: 'YYYY-MM-DD' }), '2026-12-15', 'the practice site\'s placeholder');
  assert.equal(dateFor('2026-12-15', { placeholder: 'yyyy/mm/dd' }), '2026-12-15');
  assert.equal(dateFor('2026-12-15', { placeholder: 'DD/MM/YYYY' }), '15/12/2026');
  assert.equal(dateFor('2026-12-15', { placeholder: 'MM/DD/YYYY' }), '12/15/2026');
  assert.equal(dateFor('2026-12-15', { inputType: 'date' }), '2026-12-15');
  assert.equal(dateFor('2026-12-15', {}), '12/15/2026', 'with nothing said: month/day/year'); assert.equal(dateFor('2026-12-15'), '12/15/2026');
  assert.equal(dateFor('12/15/2026', {}), ''); assert.equal(dateFor(undefined, {}), '');
  assert.equal(daySaid('2026-12-15'), 'Tue, Dec 15, 2026'); assert.equal(daySaid('bad'), '');
});

test('namesLot: the lot is found by its name as a whole word, in the control\'s name or the row it sits in; another lot, or part of a word, is not it', () => {
  assert.equal(namesLot({ name: 'Book Now', context: 'Central Parking' }, 'Central'), true);
  assert.equal(namesLot({ name: 'Book Now', context: 'Economy' }, 'Central'), false);
  assert.equal(namesLot({ name: 'Choose this lot: central' }, 'CENTRAL'), true, 'any case');
  assert.equal(namesLot({ name: 'Book Now', context: 'Centralia' }, 'Central'), false, 'not a part of a word');
  assert.equal(namesLot({ name: 'Book Now', context: 'Central' }, ''), false, 'no lot confirmed, no lot found'); assert.equal(namesLot(null, 'Central'), false);
  assert.equal(namesLot({ name: 'Lot (A+B)' }, 'A+B'), true, 'a lot name is never read as a pattern');
});

test('valueFor renders what he confirmed as the page\'s control takes it; null when he has not given it; missingFor names what is lacking', () => {
  assert.equal(valueFor('in-date', VALUES, { placeholder: 'YYYY-MM-DD' }), '2026-12-15'); assert.equal(valueFor('out-date', VALUES, {}), '12/17/2026');
  assert.equal(valueFor('in-time', VALUES), '6:00 AM'); assert.equal(valueFor('out-time', VALUES), '9:30 PM'); assert.equal(valueFor('lot', VALUES), 'Central');
  assert.equal(valueFor('plate', VALUES), 'DEMO-123'); assert.equal(valueFor('email', VALUES), 'test@example.com'); assert.equal(valueFor('phone', VALUES), null); assert.equal(valueFor('name', VALUES), null);
  assert.equal(valueFor('password', VALUES), null, 'never a value she types'); assert.equal(valueFor('card', { personal: { card: '4111' } }), null);
  assert.equal(valueFor('in-time', { in: '2026-12-15' }), null); assert.equal(valueFor('plate', {}), null); assert.equal(valueFor('plate', undefined), null);
  assert.deepEqual(missingFor('in-time', { in: '2026-12-15' }), ['inTime']); assert.deepEqual(missingFor('out-time', {}), ['outTime']); assert.deepEqual(missingFor('plate', {}), ['plate']); assert.deepEqual(missingFor('plate', VALUES), []);
});

test('pageGate: a card field means payment, a password or a one-time code means sign-in, otherwise none; payment wins', () => {
  assert.equal(pageGate([el({ role: 'textbox', autocomplete: 'cc-number' })]), 'payment');
  assert.equal(pageGate([el({ role: 'textbox', autocomplete: 'section-pay cc-exp' })]), 'payment');
  assert.equal(pageGate([el({ role: 'textbox', inputType: 'password' })]), 'sign-in');
  assert.equal(pageGate([el({ role: 'textbox', autocomplete: 'one-time-code' })]), 'sign-in');
  assert.equal(pageGate([el({ role: 'textbox', inputType: 'password' }), el({ role: 'textbox', autocomplete: 'cc-number' })]), 'payment');
  assert.equal(pageGate([el({ role: 'textbox', autocomplete: 'email' }), el({ name: 'Search' })]), null); assert.equal(pageGate([]), null); assert.equal(pageGate(undefined), null);
});

test('choicesOf: drops checkboxes, links off the site, excluded fields, disabled and nameless controls and the ones already handled; repeated names carry their row', () => {
  const els = [
    el({ ref: 'a', role: 'textbox', name: 'Entry Date' }), el({ ref: 'b', role: 'button', name: 'Search' }),
    el({ ref: 'c', role: 'checkbox', name: 'I agree to the terms' }), el({ ref: 'd', role: 'link', name: 'Our other site', targetOrigin: 'https://other.example.org' }),
    el({ ref: 'e', role: 'link', name: 'Promo code', targetOrigin: ORIGIN }), el({ ref: 'f', role: 'textbox', name: 'Card number', excluded: true }),
    el({ ref: 'g', role: 'button', name: 'Hidden', enabled: false }), el({ ref: 'h', role: 'button', name: '  ' }), el({ ref: 'i', role: 'button', name: 'Skipped' }),
    el({ ref: 'j', role: 'button', name: 'Book Now', context: 'Central' }), el({ ref: 'k', role: 'button', name: 'Book Now', context: 'Economy' }),
    el({ ref: 'l', role: 'option', name: '6:00 AM' }), el({ ref: 'm', role: 'heading', name: 'A heading' }),
  ];
  const out = choicesOf(els, ORIGIN, new Set(['i']));
  assert.deepEqual(out.map((c) => c.control.ref), ['a', 'b', 'e', 'j', 'k', 'l']);
  assert.deepEqual(out.map((c) => c.label), ['Entry Date', 'Search', 'Promo code', 'Book Now · Central', 'Book Now · Economy', '6:00 AM'], 'the same name is told apart by its row');
  assert.equal(new Set(out.map((c) => c.label)).size, out.length, 'every label is unique');
  const same = choicesOf([el({ ref: 'x', name: 'Next' }), el({ ref: 'y', name: 'Next' })], ORIGIN);
  assert.deepEqual(same.map((c) => c.label), ['Next', 'Next (2)'], 'with no row to say which, the second is numbered');
  assert.equal(choicesOf(Array.from({ length: 60 }, (_, i) => el({ ref: `r${i}`, name: `Control ${i}` })), ORIGIN).length, MAX_CHOICES);
  assert.deepEqual(choicesOf(undefined, ORIGIN), []);
});

test('playbookControl finds a step\'s control by role and label; a lot step by the lot\'s name in the control\'s row; an ambiguous or missing one is null', () => {
  const els = [el({ ref: 'a', role: 'textbox', name: 'Entry Date' }), el({ ref: 'b', role: 'button', name: 'Search' }), el({ ref: 'c', role: 'link', name: 'Search' }),
    el({ ref: 'd', role: 'button', name: 'Book Now', context: 'Economy' }), el({ ref: 'e', role: 'button', name: 'Book Now', context: 'Central' })];
  assert.equal(playbookControl({ role: 'textbox', label: 'entry date' }, els, VALUES).ref, 'a', 'role and label, any case');
  assert.equal(playbookControl({ role: 'button', label: 'Search' }, els, VALUES).ref, 'b', 'the role tells the button from the link');
  assert.equal(playbookControl({ role: 'button', label: 'Book Now', key: 'lot' }, els, VALUES).ref, 'e', 'the lot by its name in its row');
  assert.equal(playbookControl({ role: 'button', label: 'Book Now', key: 'lot' }, els, { ...VALUES, lot: 'Garage' }), null, 'no row names his lot: none (never the first)');
  assert.equal(playbookControl({ role: 'button', label: 'Book Now', key: 'lot' }, els, { personal: {} }), null);
  assert.equal(playbookControl({ role: 'button', label: 'Book Now' }, els, VALUES), null, 'two of the same name and no row to tell them: none');
  assert.equal(playbookControl({ role: 'button', label: 'Book Now', context: 'Economy' }, els, VALUES).ref, 'd', 'a step that learned its row');
  assert.equal(playbookControl({ role: 'button', label: 'Nowhere' }, els, VALUES), null);
  assert.equal(playbookControl({ role: 'button', label: 'Book Now', key: 'lot' }, [el({ ref: 'z', name: 'Book Now ($36.00)', context: 'Central' })], VALUES).ref, 'z', 'a lot button whose name carries a price still begins with the label');
});

test('pickSchema lists the page\'s labels and none; the prompt names what Ty confirmed by name only, never a value', () => {
  const choices = choicesOf([el({ ref: 'a', role: 'textbox', name: 'Entry Date', value: '' }), el({ ref: 'b', name: 'Search' })], ORIGIN);
  const schema = pickSchema(choices.map((c) => c.label));
  assert.deepEqual(schema.fields.map((f) => f.name), ['action', 'control', 'value', 'purpose']);
  assert.deepEqual(schema.fields[1].choices, ['Entry Date', 'Search', 'none']); assert.deepEqual(schema.fields[2].choices, [...VALUE_KEYS, 'none']); assert.deepEqual(schema.fields[3].choices, [...PURPOSES, 'none']);
  const prompt = pickPrompt({ goal: 'Book parking', values: VALUES, done: ['pressed "Search"'], title: 'Reservations', choices });
  for (const secret of ['DEMO-123', 'test@example.com', 'Central', '2026-12-15']) assert.ok(!prompt.includes(secret), `the prompt carries no value (${secret})`);
  assert.match(prompt, /plate \(the licence plate\): known/); assert.match(prompt, /phone \(your phone number\): not given yet/); assert.match(prompt, /"Entry Date" \(textbox\)/);
});

/* ── nextStep ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const PLAYBOOK = { origin: ORIGIN, steps: [
  { page: '/book/', action: 'fill', role: 'textbox', label: 'Entry Date', key: 'in-date', tier: 'interact' },
  { page: '/book/', action: 'press', role: 'button', label: 'Search', purpose: 'search', tier: 'commit' },
  { page: '/book/products', action: 'press', role: 'button', label: 'Book Now', key: 'lot', purpose: 'choose-lot', tier: 'commit' },
] };
const bare = ({ from, ...rest }) => rest;
const picker = (answer) => { const calls = []; const f = async (prompt, instructions, schema) => { calls.push({ prompt, schema }); return answer === null ? null : { values: typeof answer === 'function' ? answer(schema) : answer }; }; f.calls = calls; return f; };

test('nextStep: the playbook goes first, with no model call; a step already handled is skipped; a fill takes the value he confirmed, in the field\'s own form', async () => {
  const decide = picker({ action: 'none', control: 'none' });
  const els = [el({ ref: 'a', role: 'textbox', name: 'Entry Date', placeholder: 'DD/MM/YYYY' }), el({ ref: 'b', role: 'button', name: 'Search' })];
  const s1 = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, playbook: PLAYBOOK, decide });
  assert.deepEqual([s1.kind, s1.from, s1.key, s1.value, s1.control.ref], ['fill', 'playbook', 'in-date', '15/12/2026', 'a']);
  const s2 = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, playbook: PLAYBOOK, decide, skip: new Set(['a']) });
  assert.deepEqual([s2.kind, s2.from, s2.purpose, s2.control.ref], ['press', 'playbook', 'search', 'b']);
  assert.equal(decide.calls.length, 0, 'no model call while the playbook has the step');
});

test('nextStep: with no playbook step on this page the model picks among the page\'s own controls, and the host checks the pick', async () => {
  const els = [el({ ref: 'a', role: 'textbox', name: 'Entry Date' }), el({ ref: 'b', name: 'Search' })];
  const press = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: picker({ action: 'press', control: 'Search', value: 'none', purpose: 'search' }) });
  assert.deepEqual([press.kind, press.from, press.purpose, press.control.ref], ['press', 'picked', 'search', 'b']);
  const fill = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: picker({ action: 'fill', control: 'Entry Date', value: 'in-date', purpose: 'details' }) });
  assert.deepEqual([fill.kind, fill.value, fill.key], ['fill', '12/15/2026', 'in-date']);
  const decide = picker({ action: 'press', control: 'Search', purpose: 'search' });
  // a page the playbook has no step on: the model picks
  const other = await nextStep({ ob: ob(els, `${ORIGIN}/elsewhere`), origin: ORIGIN, values: VALUES, decide, playbook: PLAYBOOK });
  assert.equal(other.from, 'picked'); assert.equal(decide.calls.at(-1).schema.fields[1].choices.includes('Search'), true);
});

test('nextStep rejects a pick that is not safe: a fill with no value, a value he has not given, a control not listed, none, no model, a model that fails', async () => {
  const els = [el({ ref: 'a', role: 'textbox', name: 'Phone' }), el({ ref: 'b', name: 'Search' }), el({ ref: 'c', role: 'link', name: 'Terms', href: '#' })];
  const run = async (answer, extra = {}) => bare(await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: picker(answer), ...extra }));
  assert.deepEqual(await run({ action: 'fill', control: 'Phone', value: 'none' }), { kind: 'none', why: 'fill-without-value' }, 'a fill with no value name');
  assert.deepEqual(await run({ action: 'fill', control: 'Phone', value: 'phone' }), { kind: 'needs', keys: ['phone'] }, 'a value he has not given is a question, never a guess');
  assert.deepEqual(await run({ action: 'fill', control: 'Phone', value: 'card' }), { kind: 'none', why: 'fill-without-value' }, 'a value name she does not have (a card) is no value');
  assert.deepEqual(await run({ action: 'fill', control: 'Search', value: 'plate' }), { kind: 'none', why: 'fill-not-a-field' }, 'a button is not a field');
  assert.deepEqual(await run({ action: 'press', control: 'Made up', value: 'none' }), { kind: 'none', why: 'pick-not-listed' });
  assert.deepEqual(await run({ action: 'none', control: 'none' }), { kind: 'none', why: 'picked-none' });
  assert.deepEqual(await run(null), { kind: 'none', why: 'picker-unavailable' });
  assert.deepEqual(await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES }), { kind: 'none', why: 'no-picker' });
  assert.deepEqual(await nextStep({ ob: ob([]), origin: ORIGIN, values: VALUES, decide: picker({}) }), { kind: 'none', why: 'no-controls' });
  assert.deepEqual(await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: async () => { throw new Error('x'); } }), { kind: 'none', why: 'picker-unavailable' });
});

test('nextStep: a lot is pressed only on the control the page names with the lot he confirmed; another lot\'s button, or no lot given, is not pressed', async () => {
  const els = [el({ ref: 'e', name: 'Book Now', context: 'Economy' }), el({ ref: 'c', name: 'Book Now', context: 'Central' })];
  const pick = (label) => picker({ action: 'press', control: label, value: 'lot', purpose: 'choose-lot' });
  const ok = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: pick('Book Now · Central') });
  assert.deepEqual([ok.kind, ok.control.ref, ok.key, ok.purpose], ['press', 'c', 'lot', 'choose-lot']);
  const wrong = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: pick('Book Now · Economy') });
  assert.deepEqual(bare(wrong), { kind: 'none', why: 'not-the-lot' }, 'a press that does not name his lot is refused');
  const unsaid = await nextStep({ ob: ob(els), origin: ORIGIN, values: { ...VALUES, lot: undefined }, decide: pick('Book Now · Central') });
  assert.deepEqual([unsaid.kind, unsaid.keys], ['needs', ['lot']], 'with no lot confirmed she asks');
  const byPurpose = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: picker({ action: 'press', control: 'Book Now · Economy', value: 'none', purpose: 'choose-lot' }) });
  assert.equal(byPurpose.why, 'not-the-lot', 'a purpose of choosing a lot is held to the same rule without a value name');
});

test('nextStep: a time is pressed only on an entry that is that time; a control that opens a list may be pressed; a time he has not given is a question', async () => {
  const els = [el({ ref: 'o1', role: 'option', name: '6:00 AM' }), el({ ref: 'o2', role: 'option', name: '6:30 AM' }), el({ ref: 'open', name: 'Entry time 12:00 AM' })];
  const pick = (label, value = 'in-time') => picker({ action: 'press', control: label, value, purpose: 'choose-time' });
  const hit = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: pick('6:00 AM') });
  assert.deepEqual([hit.kind, hit.control.ref, hit.purpose], ['press', 'o1', 'choose-time']);
  assert.equal((await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: pick('6:30 AM') })).why, 'not-the-time', 'another time\'s entry is never pressed');
  const open = await nextStep({ ob: ob(els), origin: ORIGIN, values: VALUES, decide: pick('Entry time 12:00 AM') });
  assert.deepEqual([open.kind, open.purpose], ['press', 'open-list'], 'a button that opens the list');
  const unsaid = await nextStep({ ob: ob(els), origin: ORIGIN, values: { in: '2026-12-15' }, decide: pick('6:00 AM') });
  assert.deepEqual([unsaid.kind, unsaid.keys], ['needs', ['inTime']]);
});

test('checked: a select takes the option that is his time or lot; no such option is none', () => {
  const sel = el({ role: 'combobox', name: 'Entry time', options: ['5:30 AM', '6:00 AM', '6:30 AM'] });
  assert.deepEqual(checked({ action: 'fill', control: sel, key: 'in-time', purpose: 'choose-time' }, VALUES), { kind: 'fill', control: sel, key: 'in-time', value: '6:00 AM', select: true });
  assert.equal(checked({ action: 'fill', control: sel, key: 'out-time', purpose: 'choose-time' }, VALUES).why, 'no-such-option');
  assert.equal(checked({ action: 'press', control: el({ role: 'heading', name: 'x' }), purpose: 'continue' }, VALUES).why, 'not-pressable');
});

test('playbookFrom keeps each step once, in order, holding no value; trailStep names role and label; pathOf reads a path', () => {
  const t = (page, label, o = {}) => trailStep(page, 'press', { role: 'button', name: label, context: o.context }, o.key ?? null, o.purpose ?? 'continue', 'interact');
  const pb = playbookFrom(ORIGIN, [t('/a', 'Next'), t('/a', 'Next'), t('/b', 'Book Now', { key: 'lot', context: 'Central' }), t('/b', 'Next')], 77);
  assert.deepEqual(pb.steps.map((s) => `${s.page}:${s.label}`), ['/a:Next', '/b:Book Now', '/b:Next']); assert.equal(pb.origin, ORIGIN); assert.equal(pb.learnedAt, 77);
  assert.equal(pb.steps[1].context, undefined, 'a lot step holds no row (the row names his lot, never kept)');
  assert.ok(!JSON.stringify(pb).includes('Central'), 'the playbook holds no value of his');
  assert.equal(playbookFrom(ORIGIN, Array.from({ length: 90 }, (_, i) => t(`/p${i}`, 'x')), 1).steps.length, 60); assert.deepEqual(playbookFrom(ORIGIN, null, 1).steps, []);
  assert.equal(pathOf('https://parkrdu.com/RaleighDurhamBooking/Details?x=1'), '/RaleighDurhamBooking/Details'); assert.equal(pathOf('nope'), '');
});

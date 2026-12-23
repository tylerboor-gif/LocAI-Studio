// v6.8.8.5 session 5, X6: price modes on the New models card. OpenAI's pages for GPT-6.2 Sol and Astra state a cache-write price, a long-context tier,
// Batch and Fast; the card had four price fields, so the modes were left out of the record. The card now has a "Price modes" group (cache write,
// long-context tier, Batch, Fast mode). They are optional: a provider that states none leaves them empty, they never hold back Mark ready, they are not
// part of the qualification packet's required fields, and a mode that was entered shows on the card and in the brief with its source, with an
// instruction to write each into the record's pricing. For an exact record the modes are read back from the record. Proves: the group and its fields,
// readiness and PACKET_FIELDS unaffected, a mode entered by hand (a made-up OpenAI id) in parameterRows and integrationBrief, "not entered on the card
// (optional)" for one nobody entered, the exact records' modes (Grok 4.7 Batch and long context, Claude Opus 5.5 cache write and Fast mode), and the
// mounted card's field list. Fixed dates; $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createElement as h, act } from 'react';
import TestRenderer from 'react-test-renderer';
import { PACKET_FIELDS, PRICE_MODE_FIELDS, learnAndIntegrate, updatePacketFact, packetFor, recordRawCatalog, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { FIELD_LABEL, FIELD_GROUPS, fieldGroupsFor, parameterRows, parameterLines, readinessMissing, essentialsMissing, intakeStage, markReady, integrationBrief, __resetIntakeForTests, type IntakeField } from '../../src/utils/modelIntake';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.s5.x6.${s}`;
console.warn = () => {};
const MODES: IntakeField[] = ['pricing.cacheWrite', 'pricing.longContext', 'pricing.batch', 'pricing.fast'];
const MADE_UP = { provider: 'openai', model: 'gpt-6.9-fixture-modes' } as const;
const SRC = 'OpenAI pricing page, 4 Dec 2026';
const row = (m: { provider: 'openai' | 'anthropic' | 'xai'; model: string }, f: IntakeField) => parameterRows(m as never).find(r => r.field === f)!;
const reset = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); };

proves({ claim, id: ID('the_price_modes_group_has_the_four_fields_and_every_field_a_label'), evidence: 'production-behavior', sourceRef: 'modelIntake.FIELD_GROUPS / fieldGroupsFor / FIELD_LABEL' }, () => {
  assert.deepEqual([...PRICE_MODE_FIELDS], MODES);
  for (const groups of [FIELD_GROUPS, fieldGroupsFor(MADE_UP)]) {
    const g = groups.find(x => x.label === 'Price modes');
    assert.ok(g, `a "Price modes" group is on the card: ${groups.map(x => x.label).join(', ')}`);
    assert.deepEqual([...g.fields], MODES);
    assert.equal(groups.findIndex(x => x.label === 'Price modes'), groups.findIndex(x => x.label === 'Price') + 1, 'it sits right after Price');
  }
  for (const f of MODES) assert.ok(FIELD_LABEL[f], `${f} has a label`);
  assert.deepEqual(MODES.map(f => FIELD_LABEL[f]), ['Cache write price', 'Long-context tier', 'Batch', 'Fast mode']);
  /* every field of the packet is still in a group exactly once; the groups hold the packet's fields plus the four modes and nothing else */
  const all = FIELD_GROUPS.flatMap(g => [...g.fields]);
  assert.deepEqual([...all].sort(), [...PACKET_FIELDS, ...MODES].sort(), 'the packet fields and the four modes, each once');
  assert.equal(new Set(all).size, all.length);
});

proves({ claim, id: ID('modes_are_optional_never_in_the_packet_and_never_block_ready'), evidence: 'production-behavior', sourceRef: 'modelDiscovery.PACKET_FIELDS / updatePacketFact; modelIntake.readinessMissing / intakeStage' }, () => {
  reset();
  assert.equal(PACKET_FIELDS.length, 18, 'the packet still has 18 required fields');
  for (const f of MODES) assert.ok(!(PACKET_FIELDS as readonly string[]).includes(f), `${f} is not a packet field`);
  /* a made-up Gemini model whose packet knows every required field: the modes are empty and it is still ready */
  const m = { provider: 'gemini', model: 'gemini-4-modes-ready-fixture' } as const;
  const NUMBERS: Partial<Record<string, number>> = { 'pricing.input': 1, 'pricing.output': 5, 'pricing.cachedInput': 0.1, 'limits.context': 1_000_000, 'limits.maxOutput': 64_000 };
  const packet = learnAndIntegrate({ provider: 'gemini', model: m.model, firstSeenAt: 1 } as never, 1796328000000);
  assert.deepEqual(Object.keys(packet.facts).sort(), [...PACKET_FIELDS].sort(), 'a new packet carries the 18 fields and no mode');
  for (const f of PACKET_FIELDS) updatePacketFact(packet.id, f, { value: NUMBERS[f] ?? true, status: 'known', by: 'ty', source: 'ai.google.dev, 3 Dec' } as never);
  assert.equal(packetFor('gemini', m.model)!.state, 'researched', 'every required field known: researched, with no mode entered');
  assert.deepEqual(essentialsMissing(m), []); assert.deepEqual(readinessMissing(m), [], 'no mode is missing from readiness');
  for (const f of MODES) { const r = row(m as never, f); assert.equal(r.state, 'not-yet', f); assert.deepEqual(r.sent, [], `${f} is never sent on the wire`); }
  markReady(m); assert.equal(intakeStage(m), 3, 'marked ready, and ready to wire in, with every mode empty');
  /* a mode entered as "looked, not published" or as a value changes neither */
  updatePacketFact(packet.id, 'pricing.batch', { value: null, status: 'unknown', source: 'looked, none stated, 4 Dec' } as never);
  updatePacketFact(packet.id, 'pricing.fast', { value: 'twice standard', status: 'known', by: 'ty', source: SRC } as never);
  assert.deepEqual(readinessMissing(m), []); assert.equal(intakeStage(m), 3); assert.equal(packetFor('gemini', m.model)!.state, 'researched');
  assert.deepEqual(Object.keys(packetFor('gemini', m.model)!.facts).filter(f => !(PACKET_FIELDS as readonly string[]).includes(f)).sort(), ['pricing.batch', 'pricing.fast']);
});

proves({ claim, id: ID('an_optional_mode_entered_as_unknown_never_holds_a_packet_back_from_researched'), evidence: 'production-behavior', sourceRef: 'modelDiscovery.updatePacketFact (state over PACKET_FIELDS only)' }, () => {
  reset();
  const packet = learnAndIntegrate({ provider: 'openai', model: 'gpt-6.9-fixture-researched', firstSeenAt: 1 } as never, 1796328000000);
  /* the mode is entered first, as "looked, none stated", before any required field is known */
  updatePacketFact(packet.id, 'pricing.batch', { value: null, status: 'unknown', source: 'looked, none stated, 4 Dec' } as never);
  updatePacketFact(packet.id, 'pricing.cacheWrite', { value: null, status: 'unknown', source: 'looked, none stated, 4 Dec' } as never);
  assert.notEqual(packetFor('openai', 'gpt-6.9-fixture-researched')!.state, 'researched', 'nothing required is known yet');
  const fields = [...PACKET_FIELDS];
  for (const f of fields.slice(0, -1)) updatePacketFact(packet.id, f, { value: 1, status: 'known', by: 'ty', source: 's' } as never);
  assert.notEqual(packetFor('openai', 'gpt-6.9-fixture-researched')!.state, 'researched', 'one required field is still missing');
  updatePacketFact(packet.id, fields[fields.length - 1], { value: 1, status: 'known', by: 'ty', source: 's' } as never);
  assert.equal(packetFor('openai', 'gpt-6.9-fixture-researched')!.state, 'researched', 'all 18 packet fields known: researched, with optional modes still unknown');
});

proves({ claim, id: ID('a_mode_entered_by_hand_shows_with_its_source_and_goes_into_the_brief'), evidence: 'production-behavior', sourceRef: 'modelIntake.parameterRows / parameterLines / integrationBrief ← updatePacketFact' }, () => {
  reset();
  const packet = learnAndIntegrate({ provider: 'openai', model: MADE_UP.model, firstSeenAt: 1 } as never, 1796328000000);
  /* before anything is entered: every mode reads as not entered, and that is not a gap */
  const before = integrationBrief(MADE_UP);
  for (const f of MODES) { assert.equal(row(MADE_UP, f).state, 'not-yet', f); }
  for (const label of ['Cache write price', 'Long-context tier', 'Batch', 'Fast mode']) assert.ok(before.includes(`- ${label}: not entered on the card (optional)`), `"${label}" reads as optional, not as a gap:\n${before.split('\n').filter(l => l.includes(label)).join('\n')}`);
  for (const label of ['Cache write price', 'Long-context tier', 'Batch', 'Fast mode']) assert.ok(!before.includes(`- ${label}: NOT KNOWN YET`), `"${label}" is never NOT KNOWN YET`);
  assert.ok(before.includes('- Input price: NOT KNOWN YET'), 'a required field nobody entered still reads NOT KNOWN YET');
  /* Ty enters three of them, each with a source */
  const entered: Record<string, string> = { 'pricing.cacheWrite': '$0.5 per 1M', 'pricing.longContext': 'above 272K input tokens: input and cache x2, output x1.5', 'pricing.batch': '50% of standard on input and output' };
  for (const [f, value] of Object.entries(entered)) updatePacketFact(packet.id, f as never, { value, status: 'known', by: 'ty', source: SRC } as never);
  for (const [f, value] of Object.entries(entered)) {
    const r = row(MADE_UP, f as IntakeField);
    assert.equal(r.state, 'known', f); assert.equal(r.value, value); assert.match(r.source ?? '', /OpenAI pricing page/, `${f} shows its source: ${r.source}`);
    assert.deepEqual(r.sent, [], `${f} is not sent on the wire`);
  }
  assert.equal(row(MADE_UP, 'pricing.fast').state, 'not-yet', 'the one nobody entered is still empty');
  const lines = parameterLines(MADE_UP);
  assert.ok(lines.includes('### Price modes'), 'the group has its heading in the brief');
  assert.ok(lines.some(l => /^- Batch: 50% of standard on input and output · .*OpenAI pricing page/.test(l)), lines.filter(l => /Batch/.test(l)).join('\n'));
  assert.ok(lines.some(l => /^- Long-context tier: above 272K input tokens/.test(l)));
  assert.ok(lines.includes('- Fast mode: not entered on the card (optional)'));
  const brief = integrationBrief(MADE_UP);
  assert.ok(brief.includes('- Cache write price: $0.5 per 1M · '), 'a mode that was entered is in the brief with its source');
  /* the instruction names the record's four pricing keys */
  const instruction = brief.split('\n').find(l => l.startsWith('Price modes:'));
  assert.ok(instruction, 'the brief tells the writer what to do with the modes');
  for (const key of ['`cacheWrite`', '`longContext`', '`batch`', '`fastMode`']) assert.ok(instruction.includes(key), `it names ${key}: ${instruction}`);
  assert.ok(brief.indexOf('### Price modes') < brief.indexOf('Price modes: write'), 'the instruction follows the facts it is about');
  /* entering modes does not make the model ready, or change what its required fields need */
  assert.ok(readinessMissing(MADE_UP).includes('Price'), 'the standard price is still missing');
  assert.ok(!readinessMissing(MADE_UP).some(l => MODES.map(f => FIELD_LABEL[f]).includes(l)), 'and no mode is named as missing');
});

proves({ claim, id: ID('a_mode_tia_wrote_is_not_discarded_by_the_card_and_a_mode_nobody_entered_is_not_a_gap_in_the_stage'), evidence: 'production-behavior', sourceRef: 'modelIntake.packetKnown / intakeStage' }, () => {
  reset();
  const packet = learnAndIntegrate({ provider: 'openai', model: MADE_UP.model, firstSeenAt: 1 } as never, 1796328000000);
  /* a value that would not "fit" a price field (it is words, not a number) is still a valid mode: modes are free text with a source */
  updatePacketFact(packet.id, 'pricing.longContext', { value: 'above 272K input tokens: input and cache x2', status: 'known', by: 'tia', source: SRC } as never);
  assert.equal(row(MADE_UP, 'pricing.longContext').state, 'known', 'a mode read by TIA shows too');
  /* a mode with no source is not accepted as known */
  updatePacketFact(packet.id, 'pricing.fast', { value: 'twice standard', status: 'known', by: 'ty', source: '' } as never);
  assert.equal(row(MADE_UP, 'pricing.fast').state, 'not-yet', 'no source, no known mode');
});

proves({ claim, id: ID('an_exact_records_modes_are_read_back_from_the_record'), evidence: 'production-behavior', sourceRef: 'modelIntake.recordModes via parameterRows (exactContractFor grok-4.7, claude-opus-5-5)' }, () => {
  reset();
  const grok = { provider: 'xai', model: 'grok-4.7' } as const, opus = { provider: 'anthropic', model: 'claude-opus-5-5' } as const;
  /* Grok 4.7: Batch at 80% of standard, cached input included; a long-context tier above 200K input tokens; no cache-write price; s2B: xAI's Priority is its fast price */
  assert.equal(row(grok, 'pricing.batch').state, 'known');
  assert.equal(row(grok, 'pricing.batch').value, '80% of standard on input, output, cachedInput');
  assert.match(row(grok, 'pricing.batch').source ?? '', /\S/, 'with a source');
  assert.equal(row(grok, 'pricing.longContext').value, 'above 200,000 input tokens: $4 in, $12 out, $1 cached');
  assert.equal(row(grok, 'pricing.fast').value, '2 times standard', 'xAI Priority is read back as the record prices it');
  /* No record says Fast is unsupported today, so one is made to for this line and put back. */
  const pricing = exactContractFor('xai', 'grok-4.7')!.pricing as { fastMode: unknown }, priced = pricing.fastMode;
  pricing.fastMode = { status: 'unsupported', reason: 'test' };
  try { assert.equal(row(grok, 'pricing.fast').value, 'not offered', 'a record that says Fast is unsupported says so'); } finally { pricing.fastMode = priced; }
  assert.equal(row(grok, 'pricing.cacheWrite').state, 'not-yet', 'a mode the record does not have is not invented');
  /* Claude Opus 5.5: a cache-write price with its 1-hour rate, Batch at 50%, and Fast mode at its own rates; no long-context tier */
  assert.equal(row(opus, 'pricing.cacheWrite').value, '$5 per 1M (1-hour $8)');
  assert.equal(row(opus, 'pricing.batch').value, '50% of standard on input, output');
  assert.equal(row(opus, 'pricing.fast').value, '$8 in, $40 out', 'Fast mode is read back with its own rates, not the standard $4 / $20');
  assert.equal(row(opus, 'pricing.longContext').state, 'not-yet');
  /* the record's standard price is untouched by the modes */
  assert.equal(row(opus, 'pricing.input').value, '$4'); assert.equal(row(grok, 'pricing.input').value, '$2');
  /* nothing about modes holds an exact record back from ready */
  assert.deepEqual(readinessMissing(opus).filter(l => MODES.map(f => FIELD_LABEL[f]).includes(l)), []);
  const brief = integrationBrief(grok);
  assert.ok(brief.includes('- Batch: 80% of standard on input, output, cachedInput · '), 'the brief carries the record\'s mode with its source');
  assert.ok(brief.split('\n').some(l => l.startsWith('Price modes:')));
});

type N = TestRenderer.ReactTestInstance;
const attr = (r: TestRenderer.ReactTestRenderer | N, a: string, v?: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
await provesAsync({ claim, id: ID('the_new_models_card_has_a_price_modes_group_and_shows_a_mode_that_was_entered'), evidence: ['production-mount', 'production-behavior'], sourceRef: 'NewModelsSpace ModelEntry (data-param-group price-modes, data-param, data-state)' }, async () => {
  reset();
  recordRawCatalog('openai', [MADE_UP.model]);
  const mount = async () => { let r!: TestRenderer.ReactTestRenderer; await act(async () => { r = TestRenderer.create(h(NewModelsSpace, { connections: [], catalogs: {} } as never)); }); await settle(); return r; };
  let r = await mount();
  try {
    const card = () => attr(r, 'data-discovery').find(n => n.type === 'article' && n.props['data-discovery'] === `openai:${MADE_UP.model}`) ?? assert.fail('the made-up model\'s card is mounted');
    const group = () => attr(attr(card(), 'data-param-group', 'price-modes')[0] ?? assert.fail('the card has a price-modes group'), 'data-param');
    /* v6.8.8.12 s2B (0.3): an untouched model's parameters are one line until opened. */
    const openParams = async () => { await act(async () => { attr(card(), 'data-nm-params-fold')[0]!.find(n => n.type === 'button' && n.props.className === 'ui-disclosure-button').props.onClick(); }); await settle(); };
    if (!attr(card(), 'data-param-group').length) await openParams();
    assert.deepEqual(group().map(n => n.props['data-param']), MODES, 'the four modes, in order, in their group');
    assert.ok(group().every(n => n.props['data-state'] === 'not-yet' && n.props['data-sent'] !== 'yes'), 'none entered, none sent');
    const ready = attr(card(), 'data-primary').find(n => n.props['data-primary'] === 'ready');
    const readyBefore = ready?.props.disabled;
    /* Ty enters Batch with its source: the row shows it, and Mark ready is no more or less available for it */
    await act(async () => { r.unmount(); });
    const packet = learnAndIntegrate({ provider: 'openai', model: MADE_UP.model, firstSeenAt: 1 } as never, 1796328000000);
    updatePacketFact(packet.id, 'pricing.batch', { value: '50% of standard on input and output', status: 'known', by: 'ty', source: SRC } as never);
    r = await mount();
    if (!attr(card(), 'data-param-group').length) await openParams();
    const batch = group().find(n => n.props['data-param'] === 'pricing.batch')!;
    assert.equal(batch.props['data-state'], 'known'); assert.match(textOf(batch), /Batch: 50% of standard on input and output · .*OpenAI pricing page/);
    assert.equal(group().filter(n => n.props['data-state'] === 'known').length, 1, 'only the one entered');
    const readyAfter = attr(card(), 'data-primary').find(n => n.props['data-primary'] === 'ready');
    assert.equal(readyAfter?.props.disabled, readyBefore, 'entering a mode does not change whether Mark ready is available');
  } finally { await act(async () => { r.unmount(); }); }
});

finishEvidenceSuite('v6885-s5-price-modes');

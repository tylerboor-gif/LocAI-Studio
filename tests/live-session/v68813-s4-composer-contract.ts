// v6.8.8.13 session 4, Gate B1: the composer contract a phone is handed (link/composerContract.ts). It holds no list of its own,
// so every expectation here is read from the registries the app's screens read (house rule 22), never typed in again. Every
// build names its date. No network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { composerContract, composerHash, composerPayload, COMPOSER_SCHEMA, type ComposerModel, type ComposerPayload } from '../../src/utils/tai/link/composerContract';
import { canonicalJson, readBody } from '../../src/utils/tai/link/protocol';
import { modelRoster, modelSelectable, type ModelSurface } from '../../src/utils/hubRoster';
import { effortFor, type Provider } from '../../src/utils/modelCapabilities';
import { toolsFor, type ProviderKey } from '../../src/utils/toolCapabilities';
import { fastModeOf } from '../../src/utils/fastMode';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { registryKeyFor } from '../../src/utils/providerNames';
import { EXACT_MODEL_CONTRACTS, type ExactModelContract } from '../../src/data/exactModelContracts';
import { GEMINI_EXACT_CONTRACTS } from '../../src/data/geminiArgonContract';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { DEFAULT_SPEND_CEILING, DEFAULT_STANCE_ID, MAX_ROUNDS, SPEAKER_META, STANCE_PRESETS, type Speaker } from '../../src/utils/roundtable';
import { MODEL_CARDS, controlsFor, localControls } from '../../src/utils/tai/modelConfig';
import { LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { paidModels, paidToolOffers, spokenLevel } from '../../src/utils/tai/brains/paidChoice';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DATE = '2026-12-24';
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v ?? null)) as T;
const keyOf = (m: { provider: string; model: string }) => `${m.provider}:${m.model}`;
const keys = (l: ReadonlyArray<{ provider: string; model: string }>) => l.map(keyOf).sort();
/** What the roster itself would let him pick on one surface. */
const selectable = (surface: ModelSurface) => modelRoster().filter(e => e.status === 'selectable' && e.surfaces.includes(surface) && modelSelectable(e.provider, e.model, surface));
const seatsOf = (p: ComposerPayload) => p.roundtable.seats;
const everyModel = (p: ComposerPayload): Array<{ provider: string; model: string; where: string }> => [
  ...p.interact.models.map(m => ({ ...m, where: 'interact' })), ...p.generate.models.map(m => ({ ...m, where: 'generate' })),
  ...seatsOf(p).flatMap(s => s.models.map(m => ({ ...m, where: `the ${s.seat} seat` }))),
  ...p.brains.paid.map(m => ({ provider: m.provider, model: m.model, where: 'the paid brains' }))];

const sameAsRegistries = (m: ComposerModel) => {
  const p = m.provider as Provider, at = `${m.provider}:${m.model}`;
  assert.deepEqual(m.effort.levels, effortFor(p, m.model).levels.map(String), `${at}: the levels are not the ones effortFor gives`);
  const price = exactTextPrice(p, m.model, { date: DATE });
  assert.deepEqual(m.price, price ? json({ input: price.input, output: price.output, cachedInput: price.cachedInput, cacheWrite: price.cacheWrite }) : null, `${at}: the price is not the one exactTextPrice gives for ${DATE}`);
  const fast = fastModeOf(p, m.model);
  assert.deepEqual(m.fast, fast.offered ? { name: fast.offer.name, multiplier: fast.offer.multiplier, input: fast.offer.input, output: fast.offer.output, preview: fast.offer.preview } : null, `${at}: the fast answer is not the one fastModeOf gives`);
  assert.deepEqual(m.tools.map(t => t.id), toolsFor(p as ProviderKey, m.model).filter(t => t.lifecycle !== 'retired').map(t => t.id), `${at}: the tools are not the ones toolsFor gives`);
};

const first = composerPayload({ date: DATE });

await provesAsync({ ...C, id: 'v68813.s4.composer_named_models', sourceRef: 'link/composerContract.composerPayload → interact.models, roundtable.seats' }, async () => {
  const gemini4 = GEMINI_EXACT_CONTRACTS.map(c => c.id).filter(id => id.startsWith('gemini-4-'));
  assert.equal(gemini4.length, 4, `LocAI should hold four Gemini 4 records, it holds ${gemini4.join(', ')}`);
  const wanted: Array<[string, string, Speaker]> = [
    ['anthropic', 'claude-opus-5-6', 'anthropic' as Speaker], ['anthropic', 'claude-sonnet-5-6', 'anthropic' as Speaker], ['xai', 'grok-4.7', 'xai'],
    ...gemini4.map((id): [string, string, Speaker] => ['gemini', id, 'gemini']), ['openai', 'gpt-6.2-sol', 'gpt'], ['openai', 'gpt-6.2-astra', 'gpt']];
  for (const [provider, id, seat] of wanted) {
    const chat = first.interact.models.find(m => m.provider === provider && m.model === id);
    assert.ok(chat, `${id} is missing from what Interact offers the phone`);
    sameAsRegistries(chat);
    const chair = seatsOf(first).find(s => s.seat === seat);
    assert.ok(chair, `there is no ${seat} seat in the Roundtable record`);
    const seated = chair.models.find(m => m.model === id);
    assert.ok(seated, `${id} is missing from the ${seat} seat`);
    assert.deepEqual(seated, chat, `${id} is described one way in Interact and another at the table`);
  }
  for (const m of [...first.interact.models, ...seatsOf(first).flatMap(s => s.models)]) sameAsRegistries(m);
});

await provesAsync({ ...C, id: 'v68813.s4.composer_no_stale_list', sourceRef: 'link/composerContract.offered → hubRoster.modelRoster + modelSelectable' }, async () => {
  assert.deepEqual(keys(first.interact.models), keys(selectable('interact')), 'interact.models is not exactly the roster\'s selectable set');
  assert.deepEqual(keys(first.generate.models), keys(selectable('generate')), 'generate.models is not exactly the roster\'s selectable set');
  const table = selectable('roundtable');
  for (const s of seatsOf(first)) assert.deepEqual(keys(s.models), keys(table.filter(e => e.provider === registryKeyFor(s.seat))), `the ${s.seat} seat is not exactly the roster's selectable set for its provider`);
  for (const c of EXACT_MODEL_CONTRACTS.filter(c => c.lifecycle === 'retired')) {
    const found = everyModel(first).find(m => m.provider === c.provider && m.model === c.model);
    assert.ok(!found, `${c.model} is retired but is still offered in ${found?.where}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s4.composer_new_model_appears', sourceRef: 'link/composerContract.composerContract ← data/exactModelContracts + anthropic roster' }, async () => {
  const before = await composerContract({ date: DATE });
  const id = 'claude-sonnet-test-9-9';
  const source = EXACT_MODEL_CONTRACTS.find(c => c.provider === 'anthropic' && c.model === 'claude-sonnet-5-6');
  assert.ok(source, 'the Sonnet 5.6 record is gone, so there is nothing to copy a test model from');
  const added: ExactModelContract = { ...source, model: id, label: 'Claude Test 9.9' };
  const contracts = EXACT_MODEL_CONTRACTS as ExactModelContract[];
  contracts.push(added); FALLBACK_CLAUDE_CHAT.push({ id, label: added.label, context: added.contextWindow, thinking: true, blurb: 'test only' } as never);
  try {
    const after = await composerContract({ date: DATE });
    assert.ok(after.interact.models.some(m => m.model === id), 'a model added to the records did not appear in Interact by itself');
    assert.ok(seatsOf(after).find(s => s.provider === 'anthropic')?.models.some(m => m.model === id), 'a model added to the records did not appear in the Claude seat');
    assert.ok(after.brains.paid.some(m => m.model === id), 'a model added to the records did not appear among the paid brains');
    assert.notEqual(after.contract, before.contract, 'the hash did not change when a model was added');
    added.lifecycle = 'retired';
    const retired = composerPayload({ date: DATE });
    const found = everyModel(retired).find(m => m.model === id);
    assert.ok(!found, `a model marked retired is still offered in ${found?.where}`);
  } finally {
    contracts.splice(contracts.indexOf(added), 1);
    FALLBACK_CLAUDE_CHAT.splice(FALLBACK_CLAUDE_CHAT.findIndex(m => m.id === id), 1);
  }
  assert.equal((await composerContract({ date: DATE })).contract, before.contract, 'after taking the test model away the hash did not go back');
});

await provesAsync({ ...C, id: 'v68813.s4.composer_roundtable_presets', sourceRef: 'link/composerContract → roundtable.presets, room, seats' }, async () => {
  const t = first.roundtable;
  assert.deepEqual(t.presets.map(p => p.id), STANCE_PRESETS.map(s => s.id), 'the presets are not the Roundtable\'s own, in its order');
  for (const [i, s] of STANCE_PRESETS.entries()) {
    const p = t.presets[i];
    assert.deepEqual(p.verdict, json(s.verdict ?? { policy: 'none' }), `preset ${s.id}: wrong verdict policy`);
    assert.deepEqual(json(p.needs), json({ webSearchFor: s.setup?.needsWebSearchFor, producer: !!s.setup?.needsBuilder, makes: s.setup?.builderArtifact, files: !!s.setup?.needsFiles }), `preset ${s.id}: wrong needs`);
    assert.ok(!('prompt' in p), `preset ${s.id} carries its prompt`);
  }
  const all = canonicalJson(first);
  for (const s of STANCE_PRESETS) if (s.prompt.length > 20) assert.ok(!all.includes(JSON.stringify(s.prompt).slice(1, -1)), `the prompt text of preset ${s.id} is in the record`);
  assert.equal(t.startPreset, DEFAULT_STANCE_ID, 'the starting preset is not the Roundtable\'s default');
  assert.equal(t.room.rounds.max, MAX_ROUNDS, 'the most rounds is not MAX_ROUNDS');
  assert.equal(t.room.spendCeilingUsd, DEFAULT_SPEND_CEILING, 'the spend ceiling is not the Roundtable\'s');
  assert.deepEqual(t.seats.map(s => s.seat), Object.keys(SPEAKER_META), 'the seats are not every speaker LocAI seats');
});

await provesAsync({ ...C, id: 'v68813.s4.composer_brains', sourceRef: 'link/composerContract → brains.cards, local, paid' }, async () => {
  const b = first.brains;
  const shape = (c: ReturnType<typeof controlsFor>[number]) => json({ key: c.key, label: c.label, kind: c.kind, start: c.defaultValue });
  const got = (l: Array<{ key: string; label: string; kind: string; start?: unknown }>) => l.map(x => json({ key: x.key, label: x.label, kind: x.kind, start: x.start }));
  assert.deepEqual(b.cards.map(c => c.id), MODEL_CARDS.map(c => c.id), 'the brain cards are not TIA\'s own');
  for (const [i, card] of MODEL_CARDS.entries()) {
    const sections = card.sections.filter(x => x !== 'qwen');
    assert.deepEqual(Object.keys(b.cards[i].settings), sections, `card ${card.id}: wrong settings sections`);
    for (const s of sections) assert.deepEqual(got((b.cards[i].settings as Record<string, never[]>)[s]), controlsFor(s).map(shape), `card ${card.id}, ${s}: not its real controls`);
  }
  assert.deepEqual(b.local.map(l => l.id), LOCAL_MODEL_PROFILES.map(p => `local:${p.key}`), 'not every local model (Qwen and Gemma) is listed');
  for (const family of ['qwen', 'gemma']) assert.ok(b.local.some(l => l.id.toLowerCase().includes(family)), `no ${family} model among the local brains`);
  for (const [i, p] of LOCAL_MODEL_PROFILES.entries()) assert.deepEqual(got(b.local[i].settings), localControls(p).map(shape), `local ${p.key}: not its real controls`);
  assert.deepEqual(b.paid.map(m => m.id), paidModels().map(m => `paid:${m.id}`), 'the paid brains are not paidModels()');
  for (const [i, m] of paidModels().entries()) {
    const p = b.paid[i];
    assert.deepEqual(p.levels, json(m.levels), `${m.id}: wrong levels`);
    assert.equal(p.start.level, spokenLevel(m), `${m.id}: does not start at the level her voice starts at`);
    assert.deepEqual(p.tools, paidToolOffers(m), `${m.id}: wrong tools`);
  }
  const wanted = ['claude-opus-5-6', 'claude-sonnet-5-6', ...GEMINI_EXACT_CONTRACTS.map(c => c.id).filter(x => x.startsWith('gemini-4-'))];
  for (const id of wanted) assert.ok(b.paid.some(m => m.model === id), `${id} is not among the paid brains`);
});

await provesAsync({ ...C, id: 'v68813.s4.composer_hash', sourceRef: 'link/composerContract.composerHash / composerContract' }, async () => {
  const c = await composerContract({ date: DATE }), { contract, ...payload } = c;
  assert.match(contract, /^[0-9a-f]{64}$/, 'the hash is not 64 hex characters');
  assert.equal(contract, createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex'), 'the hash is not SHA-256 of the canonical JSON of the record');
  assert.equal((await composerContract({ date: DATE })).contract, contract, 'two builds of the same registries gave two names');
  const reversed = (v: unknown): unknown => Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).reverse().map(k => [k, reversed((v as Record<string, unknown>)[k])])) : v;
  assert.equal(await composerHash(reversed(json(payload)) as ComposerPayload), contract, 'a trip through JSON with its keys reordered changed the hash');
  /* Gemini 4 Argon's rate has a dated change, so an earlier day's record is another record. */
  const earlier = await composerContract({ date: '2026-11-15' });
  const changed = c.interact.models.filter(m => canonicalJson(m.price) !== canonicalJson(earlier.interact.models.find(x => keyOf(x) === keyOf(m))?.price));
  assert.ok(changed.length, 'no offered model has a different price on 2026-11-15, though a dated rate changes on 2026-12-01');
  assert.notEqual(earlier.contract, contract, 'a price changed with the date and the hash did not');
});

await provesAsync({ ...C, id: 'v68813.s4.composer_fits_protocol', sourceRef: 'link/protocol.readBody("composer") ← composerContract' }, async () => {
  const c = await composerContract({ date: DATE });
  assert.equal(c.schema, COMPOSER_SCHEMA);
  const read = readBody('composer', json(c));
  assert.ok(read.ok, `the protocol refuses the record: ${read.ok ? '' : read.error}`);
  const walk = (v: unknown, path: string) => {
    assert.notEqual(v, undefined, `${path} is undefined`);
    assert.notEqual(typeof v, 'function', `${path} is a function`);
    if (typeof v === 'string') assert.doesNotMatch(v, /(?<![A-Za-z])(sk-[A-Za-z0-9_-]{8,}|xai-[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_-]{20,})/, `${path} looks like a key`);
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  walk(c, 'contract');
});

finishEvidenceSuite('v68813-s4-composer-contract');

// v6.8.7.2 Gate 6 (D12) — New models is a sub-space of Hub › Squad: a five-step path per model, read from the registries.
// Fixtures only: no provider, no network. Production components and the production registries are mounted as they ship.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { HubAccountPage } from '../../src/components/HubAccount';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { Segmented, Select } from '../../src/components/ui';
import {
  recordRawCatalog, discoveries, pendingDiscoveries, packetFor, updatePacketFact, learnAndIntegrate, acknowledgeDiscoveries, __resetDiscoveriesForTests,
  PACKET_FIELD_KIND, type QualificationPacket, type PacketSurface, type PacketField,
} from '../../src/utils/modelDiscovery';
import { registerLiveModels } from '../../src/utils/hubRoster';
import { setPacketRunner } from '../../src/utils/tai/analyst/runs';
import {
  intakeStage, wiring, factsChecklistLines, primaryAction, integrationBrief, integrationJob, registriesToTouch, recordProvenMessage, markReady, parameterRows, readinessMissing, __resetIntakeForTests, RECENTLY_ADDED, STAGE_NAMES,
} from '../../src/utils/modelIntake';
import type { BriefJobRequest } from '../../src/utils/hubBrief';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('no network'); };
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const host = (r: R | N, pred: (n: N) => boolean) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && pred(n));
const attr = (r: R | N, a: string, v?: string) => host(r, n => n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const reset = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); };
async function mount(el: JSX.Element): Promise<R> { let r!: R; await act(async () => { r = TestRenderer.create(el); }); await settle(); return r; }
const entries = (r: R) => attr(r, 'data-discovery').filter(n => n.type === 'article');
const click = async (n: N) => { await act(async () => { n.props.onClick(); }); await settle(); };
/** v6.8.8.12 s2B (0.3, rule 19): the folded group of other kinds mounts its cards when first opened. */
const foldButton = (r: R) => { const f = attr(r, 'data-nm-nonchat')[0]; return f ? host(f, n => n.type === 'button' && n.props['aria-expanded'] !== undefined)[0] : undefined; };
const openOthers = async (r: R) => { const b = foldButton(r); if (b && b.props['aria-expanded'] === false) await click(b); };
/** v6.8.8.5 Gate B (B5): ready needs the essentials AND every field the transport sends. Fill what is not yet known, from the model's own
 *  parameter rows, with a value of the right kind, then mark it ready. */
const makeReady = (m: { provider: 'openai' | 'anthropic' | 'gemini'; model: string }) => {
  const p = packetFor(m.provider, m.model) ?? learnAndIntegrate({ ...m, firstSeenAt: 1 });
  const value = (f: PacketField) => ({ 'yes-no': 'yes', count: 1000, price: 1, names: 'none', text: 'x' } as const)[PACKET_FIELD_KIND[f]];
  for (const row of parameterRows(m)) if (row.state !== 'known') updatePacketFact(p.id, row.field, { value: value(row.field), status: 'known', source: 'fixture page, 12 Nov' });
  markReady(m);
};
const FOUR = [['anthropic', 'claude-fable-5-2'], ['openai', 'gpt-6.1-terra'], ['gemini', 'gemini-4-carbon'], ['gemini', 'gemini-4-hydrogen']] as const;

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.squad_pill_renders_space', evidence: 'production-mount', sourceRef: 'HubAccountPage header nav (role=tab) → NewModelsSpace' }, async () => {
  reset(); recordRawCatalog('openai', ['gpt-9-listed-only']);
  const r = await mount(<><StudioPageHeader space="Hub" page="Squad" /><HubAccountPage active connections={[]} catalogs={{}} /></>);
  const nav = attr(r, 'data-page-header-nav', 'squad')[0];
  const tabs = host(nav, n => n.type === 'button').map(textOf);
  assert.deepEqual(tabs, ['Squad', 'Capabilities', 'New models'], 'its own pill, after Capabilities');
  assert.equal(attr(r, 'data-new-models-space').length, 0, 'not shown until chosen');
  await click(host(nav, n => n.type === 'button' && textOf(n) === 'New models')[0]);
  assert.equal(attr(r, 'data-new-models-space').length, 1, 'the pill renders the space');
  assert.deepEqual(host(r, n => n.props['aria-selected'] === true).map(textOf), ['New models'], 'selected state follows');
  assert.deepEqual(attr(r, 'data-squad-tab').map(n => n.props['data-squad-tab']), ['models', 'capabilities', 'new-models']);
  assert.equal(host(r, n => n.props.className === 'hub-cards').length, 0, 'the space is one column of its own: the other Squad pages\' rows are not mixed in');
  await act(async () => { r.unmount(); });
  const direct = await mount(<><StudioPageHeader space="Hub" page="Squad" /><HubAccountPage active initialView="new-models" connections={[]} catalogs={{}} /></>);
  assert.equal(attr(direct, 'data-new-models-space').length, 1, 'an initial view lets the top bar open it');
  await act(async () => { direct.unmount(); });
  /* an already-mounted Squad page switches when asked (the kept-alive page the top bar opens) */
  const live = await mount(<><StudioPageHeader space="Hub" page="Squad" /><HubAccountPage active connections={[]} catalogs={{}} /></>);
  await act(async () => { live.update(<><StudioPageHeader space="Hub" page="Squad" /><HubAccountPage active viewRequest={{ view: 'new-models', nonce: 1 }} connections={[]} catalogs={{}} /></>); }); await settle();
  assert.equal(attr(live, 'data-new-models-space').length, 1);
  await act(async () => { live.unmount(); });
});

proves({ claim: 'models.new_models_space', id: 'v6872.g6.stage_detection_never_from_listing', evidence: 'production-behavior', sourceRef: 'modelIntake.intakeStage ← reconcileRawId / pricingAuthorityFor / exact contracts / modelSelectable' }, () => {
  reset();
  /* A provider listing an id never confers support. */
  recordRawCatalog('openai', ['gpt-9-listed-only']);
  registerLiveModels('openai-chat', [{ id: 'gpt-9-listed-only', label: 'offered by the provider' }]);
  const listed = { provider: 'openai' as const, model: 'gpt-9-listed-only' };
  assert.equal(intakeStage(listed), 1, 'listed only: Spotted');
  assert.equal(wiring(listed).wired, false, 'listing alone is never Wired in');
  assert.ok(wiring(listed).missing.length > 0, 'and it says what is missing');
  registerLiveModels('openai-chat', []);
  /* The four D11 models resolve through the registries on every surface, Squad included. */
  /* v6.8.8.4 Gate D1: "Wired in" is zero integration gaps. v6.8.8.5 session 4 (Gate M): Carbon's and Hydrogen's profile is built from their record
     (functions and Google tools), so the contract-profile-disagree gap they carried is closed: all four are Wired in. */
  for (const [provider, model] of FOUR) {
    const w = wiring({ provider, model });
    assert.deepEqual(w.surfaces.map(s => s.surface), ['interact', 'projects', 'roundtable', 'hub', 'squad'], 'Squad is part of the check');
    assert.equal(w.wired, true, `${model} is wired in`);
    assert.deepEqual(w.gaps, [], `${model} has zero gaps (no profile disagreement either)`);
    assert.equal(intakeStage({ provider, model }), 4, `${model}: Wired in (no proof of a real message yet)`);
  }
  /* Proven needs the tests (a static set) AND Ty's one real message. */
  recordProvenMessage('openai', 'gpt-6.1-terra');
  assert.equal(intakeStage({ provider: 'gpt', model: 'gpt-6.1-terra' }), 5, 'Proven after the real message');
  assert.equal(intakeStage({ provider: 'anthropic', model: 'claude-fable-5-2' }), 4, 'one model\'s message proves only that model');
  recordProvenMessage('openai', 'gpt-6.1-sol');
  assert.ok(wiring({ provider: 'openai', model: 'gpt-6.1-sol' }).gaps!.includes('no-request-shape-test'), 'Sol has no request-shape test');
  assert.ok(intakeStage({ provider: 'openai', model: 'gpt-6.1-sol' }) < 4, 'a message for a model with a gap (no request tests for the id) is neither Wired in nor Proven');
  /* A real message alone never wires anything in. */
  recordProvenMessage('openai', 'gpt-9-listed-only');
  assert.equal(intakeStage(listed), 1);
  assert.deepEqual(RECENTLY_ADDED.map(m => m.model), FOUR.map(f => f[1]));
  assert.deepEqual(Object.values(STAGE_NAMES), ['Spotted', 'Facts gathered', 'Ready to wire in', 'Wired in', 'Proven']);
});

proves({ claim: 'models.new_models_space', id: 'v6872.g6.facts_then_ready_steps', evidence: 'production-behavior', sourceRef: 'modelIntake.intakeStage ← updatePacketFact / markReady' }, () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-listed-only']);
  const m = { provider: 'openai' as const, model: 'gpt-9-listed-only' };
  const p = learnAndIntegrate({ ...m, firstSeenAt: 1 });
  assert.equal(intakeStage(m), 1, 'a packet with every fact blank is still only Spotted');
  const fill = (f: Parameters<typeof updatePacketFact>[1], v: string | number) => updatePacketFact(p.id, f, { value: v, status: 'known', source: 'OpenAI model page, 12 Nov' });
  fill('pricing.input', 1); fill('pricing.output', 5); fill('limits.context', 1_050_000); fill('limits.maxOutput', 128_000);
  assert.equal(intakeStage(m), 1, 'thinking controls are still not known');
  assert.deepEqual(factsChecklistLines(m).filter(l => /not known/.test(l)), ['Thinking controls: not known yet', 'Tools: not known yet']);
  /* v6.8.8.12 s3 (A2, rule 19): tools are shown and briefed but no longer essential, and a sent field nobody published holds nothing back. */
  assert.equal(intakeStage(m), 1, 'thinking controls are still not known');
  fill('reasoning.effortLevels', 'low, medium, high');
  assert.deepEqual(readinessMissing(m), [], 'what it cannot be wired without is known: price, both limits and how it thinks');
  assert.equal(intakeStage(m), 2, 'every essential is known with its source: Facts gathered');
  assert.ok(parameterRows(m).some(r => r.sent.length && r.state !== 'known'), 'some sent fields are still not known, and stay rows');
  markReady(m);
  assert.equal(intakeStage(m), 3, 'marked ready: Ready to wire in');
  assert.equal(wiring(m).wired, false, 'and still not Wired in until a build ships the contract and price');
  /* "marked unknown after looking" also counts as gathered; blank does not. */
  const q = { provider: 'openai' as const, model: 'gpt-9-other' };
  recordRawCatalog('openai', ['gpt-9-other']);
  const pq = learnAndIntegrate({ ...q, firstSeenAt: 1 });
  const fields = Object.keys(pq.facts) as Array<keyof QualificationPacket['facts']>;
  for (const f of fields) updatePacketFact(pq.id, f, { value: null, status: 'unknown', source: 'looked, not published, 12 Nov' });
  assert.equal(intakeStage(q), 2, 'every fact marked unknown after looking: Facts gathered, but not ready (price is not known)');
});

proves({ claim: 'models.new_models_space', id: 'v6872.g6.facts_checklist_wording', evidence: 'production-behavior', sourceRef: 'modelIntake.factsChecklistLines ← exact contract / provider-reported facts' }, () => {
  reset();
  const terra = factsChecklistLines({ provider: 'openai', model: 'gpt-6.1-terra' });
  assert.match(terra.find(l => l.startsWith('Price'))!, /^Price: known \(\$1 in, \$5 out · OpenAI, 12 Nov\)$/, 'plain words, source and date');
  assert.match(terra.find(l => l.startsWith('Context window'))!, /^Context window: known \(1,050,000 tokens · OpenAI, 12 Nov\)$/);
  assert.match(terra.find(l => l.startsWith('Thinking controls'))!, /^Thinking controls: known \(.*none.*high.* · starts at medium · OpenAI, 12 Nov\)$/);
  const carbon = factsChecklistLines({ provider: 'gemini', model: 'gemini-4-carbon' });
  assert.match(carbon.find(l => l.startsWith('Thinking controls'))!, /^Thinking controls: known \(low, medium, high · starts at medium · Google, 12 Nov\)$/);
  const unknown = factsChecklistLines({ provider: 'openai', model: 'gpt-9-never-seen' });
  assert.ok(unknown.includes('Price: not known yet'));
  assert.ok(unknown.every(l => !/packet|Unknown|routed/i.test(l)), 'no builder jargon');
  /* Provider-reported facts fill themselves in; nothing else is inferred from them. */
  recordRawCatalog('openai', [{ id: 'gpt-9-reported', maxInputTokens: 400_000, maxOutputTokens: 64_000 }], { now: Date.UTC(2026, 10, 13) });
  const d = discoveries().find(x => x.model === 'gpt-9-reported')!;
  const lines = factsChecklistLines(d);
  assert.ok(lines.includes('Context window: known (400,000 tokens in · reported by OpenAI, 13 Nov)'));
  assert.ok(lines.includes('Longest reply: known (64,000 tokens · reported by OpenAI, 13 Nov)'));
  assert.ok(lines.includes('Price: not known yet'), 'a provider that reports limits has not told us a price');
  assert.deepEqual([1, 2, 3, 4].map(s => primaryAction(s as 1 | 2 | 3 | 4)!.label), ['Gather facts', 'Mark ready', 'Integrate with the Hub', 'Send a test message']);
  assert.equal(primaryAction(3)!.id, 'integrate', 'the id the card dispatches on (was builder)');
  assert.equal(primaryAction(5), null);
});

proves({ claim: 'models.new_models_space', id: 'v6872.g6.brief_names_squad_and_registries', evidence: 'production-behavior', sourceRef: 'modelIntake.integrationBrief' }, () => {
  reset();
  const brief = integrationBrief({ provider: 'openai', model: 'gpt-9-listed-only' });
  assert.match(brief, /^# Wire in gpt-9-listed-only/);
  assert.match(brief, /Squad roster entry wired through the same contracts, capabilities, pricing and fallback-parity checks/);
  /* v6.8.8.4 Gate D1: the registries are derived from this id's own gaps (REGISTRIES_TO_TOUCH is retired), not a hand-kept list. */
  /* v6.8.8.5 session 4 (Gate M): an OpenAI id's fact gaps are all closed in its one record (exactModelContracts.ts); the places that read it are not listed to edit. */
  for (const reg of ['exactModelContracts', 'tests/provider-wire/']) assert.ok(brief.includes(reg), `names ${reg}`);
  assert.match(brief, /Write the model ONCE, as one record in `src\/data\/exactModelContracts\.ts`/);
  const toTouch = brief.split('## Registries to touch')[1].split('## Squad')[0];
  for (const reg of ['pricingRegistry.ts', 'priceChangeLog.ts', 'modelCapabilities.ts', 'hubRoster.ts', 'modelLifecycleRegistry.ts']) assert.ok(!toTouch.includes(reg), `${reg} is read from the record, not listed to edit`);
  assert.ok(!brief.includes('geminiPricing') && !brief.includes('geminiArgonContract'), 'an OpenAI id is never pointed at Gemini\'s files');
  assert.match(brief, /## What is missing right now/);
  assert.match(brief, /Interact, Projects, Roundtable, the Hub and Squad/, 'the live surfaces are named');
  assert.doesNotMatch(brief, /Compare/, 'the retired space is not asked for');
  const gemFiles = registriesToTouch({ provider: 'gemini', model: 'gemini-4-unwired-fixture' }).join('\n');
  assert.match(gemFiles, /geminiArgonContract/, 'a Gemini id is pointed at Gemini\'s record file'); assert.ok(!/geminiPricing|geminiProfiles|modelCapabilities/.test(gemFiles), 'and not at the files that read it');
  assert.deepEqual(registriesToTouch({ provider: 'openai', model: 'gpt-6.1-terra' }), [], 'a model with zero gaps has nothing to touch');
  assert.match(integrationBrief({ provider: 'openai', model: 'gpt-6.1-terra' }), /None: it has no integration gaps/);
  assert.match(brief, /## Tests to add/); assert.match(brief, /fallback rosters stay in parity/i);
  assert.match(brief, /Price: NOT KNOWN YET/);
  assert.match(brief, /changes LocAI's source/);
  assert.match(integrationBrief({ provider: 'gemini', model: 'gemini-4-hydrogen' }), /Price: \$1\.5 in, \$7\.5 out/);
  /* v6.8.8.5 session 4 (Gate G, rule 19): an image model's brief says it is an image model, that Squad and the chat surfaces do not apply, and
     that it is offered in Generate; it points at the generative record, never at a chat record. */
  const imageBrief = integrationBrief({ provider: 'openai', model: 'gpt-image-9' });
  assert.match(imageBrief, /This is an image model, so Squad and the chat surfaces do not apply\. It must be offered in Generate/);
  assert.ok(imageBrief.includes('src/data/generativeModelContracts.ts') && !imageBrief.includes('exactModelContracts'), 'the generative record, not a chat record');
});

proves({ claim: 'models.new_models_space', id: 'v6884.d2.integration_job_is_a_review_request_on_locai', evidence: 'production-behavior', sourceRef: 'modelIntake.integrationJob → BriefJobRequest { target: locai, review: true }' }, () => {
  reset();
  const job = integrationJob({ provider: 'openai', model: 'gpt-9-listed-only', label: 'GPT 9 Listed' });
  assert.equal(job.name, 'Integrate GPT 9 Listed');
  assert.match(job.ask, /GPT 9 Listed.*gpt-9-listed-only.*OpenAI.*zero integration gaps/);
  assert.match(job.ask, /wire-in-gpt-9-listed-only\.md/, 'the ask names the file that carries the facts');
  assert.deepEqual(job.open, []);
  assert.equal(job.target, 'locai'); assert.equal(job.review, true);
  assert.deepEqual(job.integrates, [{ provider: 'openai', model: 'gpt-9-listed-only' }], 'v6.8.8.4 Gate E (E3), v6.8.8.5 Gate B (B1): the job carries the models it wires in (a list), for its evidence');
  assert.equal(job.files.length, 1);
  assert.equal(job.files[0].name, 'wire-in-gpt-9-listed-only.md');
  assert.equal(job.files[0].text, integrationBrief({ provider: 'openai', model: 'gpt-9-listed-only', label: 'GPT 9 Listed' }));
  assert.equal(job.files[0].bytes, new TextEncoder().encode(job.files[0].text).length);
  assert.ok(job.acceptance.length >= 2 && job.acceptance.length <= 12, `${job.acceptance.length} acceptance lines`);
  assert.match(job.acceptance.at(-1)!, /completeness test.*v6884-integration-gaps\.ts.*gpt-9-listed-only/);
  assert.equal(job.acceptance.filter(l => /can be chosen in/.test(l)).length, 1, 'the surfaces are one line');
  assert.match(job.name, /^Integrate /);
  /* a model that is already whole: only the completeness line */
  assert.equal(integrationJob({ provider: 'openai', model: 'gpt-6.1-terra' }).acceptance.length, 1);
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.stepper_one_primary_more_ways', evidence: 'production-mount', sourceRef: 'NewModelsSpace ModelEntry (stepper, one primary Button, "More ways to do this")' }, async () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-listed-only']);
  const routed: string[] = [], asked: string[] = [];
  const offRunner = setPacketRunner(async t => { asked.push(t.model); });
  const r = await mount(<NewModelsSpace onRoute={(s: PacketSurface, p: QualificationPacket) => routed.push(`${s}:${p.model}`)} />);
  const card = entries(r).find(n => n.props['data-discovery'] === 'openai:gpt-9-listed-only')!;
  assert.ok(card, 'the listed model has a card');
  const steps = host(card, n => n.props['data-step'] !== undefined);
  assert.equal(steps.length, 5, 'five steps on every card');
  assert.deepEqual(steps.map(s => textOf(s.findAll(x => x.type === 'span')[0])), ['1. Spotted', '2. Facts gathered', '3. Ready to wire in', '4. Wired in', '5. Proven']);
  assert.equal(host(card, n => n.props['aria-current'] === 'step').length, 1, 'one current step, for screen readers too');
  assert.equal(host(card, n => n.type === 'button' && /ui-button--primary/.test(String(n.props.className))).length, 1, 'one primary button');
  assert.equal(textOf(host(card, n => n.props['data-primary'] !== undefined)[0]), 'Gather facts');
  /* v6.8.8.12 s3 (A3, rule 19): the two folds at the foot mount their insides when opened. */
  const moreButton = () => host(attr(card, 'data-nm-more')[0], n => n.type === 'button' && n.props['aria-expanded'] !== undefined)[0]!;
  assert.equal(moreButton().props['aria-expanded'], false, 'collapsed by default');
  assert.equal(attr(card, 'data-route').length, 0);
  await click(moreButton());
  const more = attr(card, 'data-nm-more')[0];
  assert.deepEqual(host(more, n => n.props['data-route'] !== undefined).map(n => n.props['data-route']), ['interact', 'projects', 'roundtable'], 'the other routes sit under More ways to do this');
  for (const f of ['pricing.input', 'pricing.output']) assert.match(textOf(attr(card, 'data-fact', f)[0]), /price.*not known.*Missing/i, 'v6.8.8.12 s3 (A3): one table of facts');
  assert.ok(!/packet|routed|facts Unknown/i.test(textOf(card)), 'no builder jargon on the card');
  await click(host(card, n => n.props['data-primary'] === 'gather')[0]);
  /* v6.8.8.12 session 2A (B3): the primary asks TIA; the research draft is reached from "More ways to do this" alone. */
  assert.deepEqual([asked, routed], [['gpt-9-listed-only'], []], 'the first step asks TIA and opens no draft');
  await click(host(card, n => n.props['data-route'] === 'interact')[0]);
  assert.deepEqual(routed, ['interact:gpt-9-listed-only'], 'the draft hands the model to research');
  offRunner();
  assert.ok(packetFor('openai', 'gpt-9-listed-only'));
  assert.equal(host(card, n => n.props['data-route'] === 'hub' || n.props['data-route'] === 'hub-alt').length, 0, 'v6.8.8.5 Gate B (B4): the Hub preset route is gone, the Hub job is the one way');
  /* Mark ready is not offered until the essentials are in; the reason is on the card. */
  assert.match(textOf(attr(card, 'data-nm-sentence')[0]), /A provider lists it/);
  await act(async () => { r.unmount(); });
  /* stage 2 with a missing essential: Mark ready is disabled and the card says what is missing */
  recordRawCatalog('openai', [{ id: 'gpt-9-reported', maxInputTokens: 400_000, maxOutputTokens: 64_000 }]);
  const p = learnAndIntegrate({ provider: 'openai', model: 'gpt-9-reported', firstSeenAt: 1 });
  updatePacketFact(p.id, 'pricing.input', { value: 1, status: 'known', source: 'OpenAI, 12 Nov' });
  const r2 = await mount(<NewModelsSpace />);
  const c2 = entries(r2).find(n => n.props['data-discovery'] === 'openai:gpt-9-reported')!;
  assert.equal(c2.props['data-stage'], 1, 'one reported limit and half a price is not Facts gathered');
  await act(async () => { r2.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6884.d2.integrate_with_the_hub_is_the_primary_brief_is_secondary', evidence: 'production-mount', sourceRef: 'NewModelsSpace primary action at "Ready to wire in" → props.onIntegrate(integrationJob); "Download the brief" (data-nm-brief) → integrationBrief download/copy' }, async () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-listed-only']);
  const p = learnAndIntegrate({ provider: 'openai', model: 'gpt-9-listed-only', firstSeenAt: 1 });
  for (const [f, v] of [['pricing.input', 1], ['pricing.output', 5], ['limits.context', 500_000], ['limits.maxOutput', 64_000], ['reasoning.effortLevels', 'low, high'], ['tools.functionCalling', 'yes']] as const) updatePacketFact(p.id, f, { value: v, status: 'known', source: 'OpenAI model page, 12 Nov' });
  makeReady({ provider: 'openai', model: 'gpt-9-listed-only' });
  const downloads = (globalThis as unknown as { __v64downloads: string[] }).__v64downloads; downloads.length = 0;
  const jobs: BriefJobRequest[] = [];
  const r = await mount(<NewModelsSpace onIntegrate={req => { jobs.push(req); }} />);
  const card = entries(r).find(n => n.props['data-discovery'] === 'openai:gpt-9-listed-only')!;
  assert.equal(card.props['data-stage'], 3);
  const primary = host(card, n => n.props['data-primary'] !== undefined);
  assert.equal(primary.length, 1, 'one primary button');
  assert.equal(textOf(primary[0]), 'Integrate with the Hub');
  assert.equal(primary[0].props['data-primary'], 'integrate');
  /* v6.8.8.5 Gate A (A6): the "cannot finish until v6.8.8.5" sentence is gone; the card says the box shows the crew, the estimate and whether that crew can finish before anything is spent. */
  const sentence = textOf(attr(card, 'data-nm-sentence')[0]);
  assert.match(sentence, /crew/i); assert.match(sentence, /estimate/i); assert.match(sentence, /can finish/i); assert.match(sentence, /before anything is spent/i);
  assert.doesNotMatch(sentence, /v6\.8\.8\.5|cannot finish yet|stopped at the writer/, 'the old caveat is gone');
  assert.match(String(primary[0].props.title), /Start is offered only when the crew can finish/i, 'the button says when Start is offered, before the click');
  assert.doesNotMatch(String(primary[0].props.title), /v6\.8\.8\.5/, 'the old caveat is gone from the button too');
  assert.equal(host(card, n => n.props['data-primary'] === 'builder').length, 0, 'no builder button any more');
  assert.ok(!/Hand to a builder/.test(textOf(card)));
  /* the brief is the secondary action, and the first press never downloads */
  const brief = attr(card, 'data-nm-brief');
  assert.equal(brief.length, 1); assert.equal(textOf(brief[0]), 'Download the brief');
  assert.doesNotMatch(String(brief[0].props.className), /ui-button--primary/);
  await click(primary[0]);
  assert.equal(jobs.length, 1, 'Integrate with the Hub hands one job to the Hub');
  assert.match(jobs[0].name, /^Integrate /);
  assert.equal(jobs[0].target, 'locai'); assert.equal(jobs[0].review, true);
  assert.deepEqual(jobs[0].files.map(f => f.name), ['wire-in-gpt-9-listed-only.md']);
  assert.match(jobs[0].acceptance.at(-1)!, /completeness test/);
  assert.deepEqual(downloads, [], 'nothing was downloaded');
  assert.equal(attr(card, 'data-nm-handed').length, 0);
  const origCreate = URL.createObjectURL; (URL as unknown as { createObjectURL: unknown }).createObjectURL = () => 'blob:fixture';
  try { await click(brief[0]); } finally { (URL as unknown as { createObjectURL: unknown }).createObjectURL = origCreate; }
  assert.deepEqual(downloads, ['wire-in-gpt-9-listed-only.md'], 'the brief is saved as a file');
  assert.equal(jobs.length, 1, 'and does not start a job');
  assert.match(textOf(attr(card, 'data-nm-handed')[0]), /Saved as wire-in-gpt-9-listed-only\.md/);
  const shown = host(card, n => n.type === 'textarea')[0];
  assert.match(String(shown.props.value), /Squad roster entry wired through the same contracts, capabilities, pricing and fallback-parity checks/);
  await act(async () => { r.unmount(); });
  /* with no Hub to hand it to, the primary button is disabled rather than doing nothing */
  const r2 = await mount(<NewModelsSpace />);
  const card2 = entries(r2).find(n => n.props['data-discovery'] === 'openai:gpt-9-listed-only')!;
  assert.equal(host(card2, n => n.props['data-primary'] === 'integrate')[0].props.disabled, true);
  await act(async () => { r2.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.not_for_locai_and_undo', evidence: 'production-mount', sourceRef: 'NewModelsSpace multi-select (Select for batch) → setDiscoveryState dismissed, Undo' }, async () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-a', 'gpt-9-b', 'gpt-9-c']);
  const r = await mount(<NewModelsSpace />);
  assert.equal(host(r, n => n.type === 'input').filter(n => n.props.type === 'checkbox').length, 0, 'no raw checkboxes');
  /* v6.8.8.5 Gate B (B1): the not-yet-wired "Recently added" models can be picked too; this proof is about the three discoveries */
  const toggles = () => attr(r, 'data-nm-select').filter(t => /^openai:gpt-9-/.test(t.props['data-nm-select']));
  assert.equal(toggles().length, 3);
  assert.ok(toggles().every(t => t.type === 'button' && t.props['aria-pressed'] === false), 'accessible toggle buttons');
  assert.equal(attr(r, 'data-nm-selectbar').length, 0, 'no action bar until something is picked');
  await click(toggles().find(t => t.props['data-nm-select'] === 'openai:gpt-9-a')!);
  await click(toggles().find(t => t.props['data-nm-select'] === 'openai:gpt-9-b')!);
  assert.match(textOf(attr(r, 'data-nm-selectbar')[0]), /2 picked/);
  await click(attr(r, 'data-not-for-locai')[0]);
  assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-9-c'], 'two are out of the way');
  assert.deepEqual(discoveries({ includeDismissed: true }).filter(d => d.dismissed).map(d => d.model).sort(), ['gpt-9-a', 'gpt-9-b'], 'the existing ignored state, kept');
  assert.equal(attr(r, 'data-nm-selectbar').length, 0);
  assert.match(textOf(attr(r, 'data-nm-undo')[0]), /Marked 2 models as not for LocAI/);
  assert.equal(attr(r, 'data-nm-dismissed').length, 1, 'they stay reachable');
  await click(host(attr(r, 'data-nm-undo')[0], n => n.type === 'button')[0]);
  assert.deepEqual(pendingDiscoveries().map(d => d.model).sort(), ['gpt-9-a', 'gpt-9-b', 'gpt-9-c'], 'Undo brings them back');
  assert.equal(attr(r, 'data-nm-undo').length, 0);
  /* v6.8.8.5 Gate B (B1): "Integrate N with the Hub" takes the picked chat models that are ready (step 3) into ONE job; the rest are named */
  await act(async () => { r.unmount(); });
  recordRawCatalog('openai', ['gpt-image-zz']);
  makeReady({ provider: 'openai', model: 'gpt-9-a' }); makeReady({ provider: 'openai', model: 'gpt-9-b' });
  const jobs: BriefJobRequest[] = [];
  const r2 = await mount(<NewModelsSpace onIntegrate={q => jobs.push(q)} />);
  assert.equal(attr(r2, 'data-learn-selected').length, 0, 'the old "Send N to Model Integration" button is gone');
  await openOthers(r2);
  for (const t of attr(r2, 'data-nm-select').filter(x => /^openai:gpt-/.test(x.props['data-nm-select']))) await click(t);
  const integrate = () => attr(r2, 'data-integrate-picked')[0];
  assert.match(textOf(integrate()), /Integrate 2 with the Hub/, 'only the picked models that are ready count; the unready chat model and the unready image model do not');
  /* Gate G (rule 19): an image model is wired in through the same intake, so a picked one that is not ready is named with the unready chat model. */
  const notReadyText = textOf(attr(r2, 'data-integrate-not-ready')[0]);
  assert.match(notReadyText, /^Not ready to wire in yet: [^.]+\.$/, 'one sentence naming them');
  assert.deepEqual(notReadyText.replace(/^Not ready to wire in yet: /, '').replace(/\.$/, '').split(', ').sort(), ['gpt-9-c', 'gpt-image-zz'], 'the ones that are not ready are named, the image model included (list order follows the page, not this test)');
  await click(integrate());
  assert.equal(jobs.length, 1, 'one job for all of them');
  assert.deepEqual(jobs[0].integrates!.map(m => m.model).sort(), ['gpt-9-a', 'gpt-9-b']);
  assert.match(jobs[0].name ?? '', /^Integrate 2 models: /);
  await act(async () => { r2.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.filters_and_nonchat_collapsed', evidence: 'production-mount', sourceRef: 'NewModelsSpace Select (provider) / Segmented (kind) / Disclosure (non-chat)' }, async () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-a', 'gpt-image-zz']);
  recordRawCatalog('gemini', ['gemini-9-pro', 'veo-9.0-generate']);
  const r = await mount(<NewModelsSpace />);
  const keys = () => entries(r).map(n => n.props['data-discovery']).filter(k => !/fable|terra|carbon|hydrogen/.test(k)).sort();
  assert.deepEqual(keys(), ['gemini:gemini-9-pro', 'openai:gpt-9-a'], 'the folded kinds are not mounted until he opens them');
  const nonchat = attr(r, 'data-nm-nonchat')[0];
  assert.ok(nonchat, 'non-chat kinds sit in their own group');
  assert.equal(host(nonchat, n => n.type === 'button' && n.props['aria-expanded'] !== undefined)[0].props['aria-expanded'], false, 'collapsed by default');
  assert.equal(entries(nonchat).length, 0, 'closed: no card mounted');
  await openOthers(r);
  assert.deepEqual(entries(nonchat).map(n => n.props['data-discovery']).sort(), ['gemini:veo-9.0-generate', 'openai:gpt-image-zz'], 'only non-chat models in the folded group');
  assert.ok(!entries(r).filter(n => !entries(nonchat).includes(n)).some(n => /veo|image/.test(n.props['data-discovery'])), 'chat models are outside it');
  const provider = r.root.findAllByType(Select).find(s => s.props.label === 'Provider')!;
  await act(async () => { provider.props.onChange('gemini'); }); await settle();
  assert.deepEqual(keys(), ['gemini:gemini-9-pro', 'gemini:veo-9.0-generate'], 'provider filter');
  assert.match(textOf(attr(r, 'data-nm-shown')[0]), /^2 of 4 · all kinds · .+\(1 chat, 1 other kinds in the folded group below\)$/);
  const kind = r.root.findAllByType(Segmented).find(s => s.props.label === 'Kind of model')!;
  assert.deepEqual(kind.props.tabs.map((t: { id: string }) => t.id), ['all', 'chat', 'image', 'video', 'audio', 'other']);
  await act(async () => { kind.props.onChange('video'); }); await settle();
  assert.deepEqual(keys(), ['gemini:veo-9.0-generate'], 'kind filter');
  assert.equal(host(attr(r, 'data-nm-nonchat')[0], n => n.type === 'button' && n.props['aria-expanded'] !== undefined)[0].props['aria-expanded'], true, 'asking for a non-chat kind opens its group');
  await act(async () => { kind.props.onChange('chat'); provider.props.onChange('all'); }); await settle();
  assert.deepEqual(keys(), ['gemini:gemini-9-pro', 'openai:gpt-9-a']);
  assert.equal(attr(r, 'data-nm-nonchat').length, 0);
  await act(async () => { r.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.count_matches_cards_for_each_filter', evidence: 'production-mount', sourceRef: 'NewModelsSpace count label ← the lists it renders' }, async () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-a', 'gpt-9-b', 'gpt-image-zz']);
  recordRawCatalog('gemini', ['gemini-9-pro', 'veo-9.0-generate']);
  const r = await mount(<NewModelsSpace />);
  const kind = r.root.findAllByType(Segmented).find(s => s.props.label === 'Kind of model')!;
  const provider = r.root.findAllByType(Select).find(s => s.props.label === 'Provider')!;
  const recent = attr(r, 'data-nm-recent')[0];
  const isHidden = (n: N): boolean => { for (let p: N | null = n; p; p = p.parent) if (p.props?.hidden) return true; return false; };
  // The cards Ty can actually see in the list: not the Recently added examples, not inside a folded group.
  const visibleCards = () => entries(r).filter(n => !entries(recent).includes(n) && !isHidden(n)).length;
  const listedCards = () => entries(r).filter(n => !entries(recent).includes(n)).length;
  const counts = () => { const t = textOf(attr(r, 'data-nm-shown')[0]); const m = /^(\d+) of (\d+) · (.+?)(?: \((\d+) chat, (\d+) other kinds in the folded group below\))?$/.exec(t); assert.ok(m, `count label shape: ${t}`); return { n: +m![1], of: +m![2], scope: m![3], chat: m![4] === undefined ? null : +m![4], other: m![5] === undefined ? null : +m![5] }; };
  for (const k of ['all', 'chat', 'image', 'video', 'audio', 'other'] as const) {
    for (const prov of ['all', 'openai', 'gemini']) {
      await act(async () => { kind.props.onChange(k); provider.props.onChange(prov); }); await settle();
      const c = counts();
      /* Closed, the folded kinds are out of sight; opened, every counted model has its card. */
      const b = foldButton(r);
      if (k === 'all' && b?.props['aria-expanded'] === false) assert.equal(visibleCards(), c.chat, `${k}/${prov}: closed, only the chat cards show`);
      await openOthers(r);
      assert.equal(c.n, listedCards(), `${k}/${prov}: the number says how many models are listed`);
      if (k === 'all' && foldButton(r)) await click(foldButton(r)!);
      assert.equal(c.of, 5);
      assert.match(c.scope, k === 'all' ? /^all kinds/ : new RegExp(`^${k} only`), 'the label names the kind in view');
      if (k === 'all') {
        assert.equal(c.chat! + c.other!, c.n, 'all kinds: the two parts add up to the whole');
        assert.equal(visibleCards(), c.chat, `${k}/${prov}: the open cards are exactly the chat count; the rest are folded and the label says so`);
        const title = attr(r, 'data-nm-nonchat')[0];
        if (c.other) assert.match(textOf(title), new RegExp(`models · ${c.other}`));
      } else if (k !== 'chat' && c.n) assert.equal(visibleCards(), c.n, `${k}/${prov}: that kind's group opens, so every counted card is visible`);
      else assert.equal(visibleCards(), c.n, `${k}/${prov}: every counted card is visible`);
      const head = host(r, n => n.type === 'h3' && /^Chat models/.test(textOf(n)))[0];
      if (head) assert.equal(textOf(head), `Chat models · ${entries(r).filter(n => !entries(recent).includes(n) && !isHidden(n)).length}`, 'the Chat models heading counts the chat cards under it');
    }
  }
  await act(async () => { r.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.facts_how_and_pick_toggle_explained', evidence: 'production-mount', sourceRef: 'NewModelsSpace [data-nm-pick-help]; per-card Select for batch button' }, async () => {
  reset(); recordRawCatalog('openai', ['gpt-9-a']);
  const r = await mount(<NewModelsSpace />);
  const card = entries(r).find(n => n.props['data-discovery'] === 'openai:gpt-9-a')!;
  /* v6.8.8.12 session 2A (B3, rule 19): the per-card "facts are read from…" sentence went with the draft-opening "Gather facts" it
     described. What the page says about gathering is now one line above the cards. */
  const pick = attr(card, 'data-nm-select')[0];
  assert.match(textOf(pick), /Select for batch/, 'the button carries visible words');
  /* v6.8.8.12 s3 (A1, rule 19): who reads the pages is his choice; the line says which cost money and which is free. */
  assert.match(textOf(attr(r, 'data-nm-pick-help')[0]), /Claude or Gemini on your key, or Local for free/);
  assert.match(textOf(attr(r, 'data-nm-pick-help')[0]), /go to the Hub together/); assert.match(textOf(attr(r, 'data-nm-pick-help')[0]), /not for LocAI/);
  await act(async () => { r.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.recently_added_four_computed', evidence: 'production-mount', sourceRef: 'NewModelsSpace "Recently added" ← intakeStage (computed; only the real-message flag is stored)' }, async () => {
  reset();
  const r = await mount(<NewModelsSpace />);
  const recent = attr(r, 'data-nm-recent')[0];
  const cards = entries(recent);
  assert.deepEqual(cards.map(c => c.props['data-discovery']), ['anthropic:claude-fable-5-2', 'openai:gpt-6.1-terra', 'gemini:gemini-4-carbon', 'gemini:gemini-4-hydrogen']);
  assert.deepEqual(cards.map(c => textOf(host(c, n => n.type === 'h4')[0])), ['Claude Fable 5.2', 'GPT-6.1 Terra', 'Gemini 4 Carbon', 'Gemini 4 Hydrogen']);
  assert.deepEqual(cards.map(c => c.props['data-stage'] >= 4), [true, true, true, true], 'computed: all four are wired in (zero gaps; Carbon and Hydrogen\'s profile now comes from their record)');
  assert.deepEqual(cards.slice(0, 2).map(c => c.props['data-stage']), [4, 4], 'wired in, waiting for Ty\'s real message');
  for (const c of cards.slice(0, 2)) {
    for (const f of ['pricing.input', 'pricing.output', 'limits.context', 'limits.maxOutput']) assert.equal(attr(c, 'data-fact', f)[0]?.props['data-state'], 'confirmed', `${c.props['data-discovery']} ${f}: the path is filled in`);
    assert.equal(attr(c, 'data-fact').some(n => n.props['data-state'] === 'missing'), false, 'nothing it waits for');
    assert.equal(textOf(host(c, n => n.props['data-primary'] !== undefined)[0]), 'Send a test message');
  }
  for (const c of cards.slice(2)) assert.equal(textOf(host(c, n => n.props['data-primary'] !== undefined)[0]), 'Send a test message', 'Carbon and Hydrogen have no gap, so they are offered the test message');
  assert.ok(entries(r).indexOf(cards[0]) > entries(r).length - 5, 'at the bottom');
  await act(async () => { r.unmount(); });
  recordProvenMessage('openai', 'gpt-6.1-terra');
  recordProvenMessage('gemini', 'gemini-4-hydrogen');
  const r2 = await mount(<NewModelsSpace />);
  assert.deepEqual(entries(attr(r2, 'data-nm-recent')[0]).map(c => c.props['data-stage'] >= 4 ? c.props['data-stage'] : 0), [4, 5, 4, 5], 'only a wired model Ty messaged is Proven (one model\'s message proves only that model)');
  assert.equal(host(entries(attr(r2, 'data-nm-recent')[0])[1], n => n.props['data-primary'] !== undefined).length, 0, 'nothing more to do once proven');
  /* the rules, in plain words, in a Disclosure */
  const rules = attr(r2, 'data-nm-rules')[0];
  assert.match(textOf(rules), /No price, no support/);
  assert.match(textOf(rules), /Squad/);
  assert.ok(!/packet|registry|authorit/i.test(textOf(rules)), 'no builder jargon');
  await act(async () => { r2.unmount(); });
});

await provesAsync({ claim: 'models.new_models_space', id: 'v6872.g6.popover_five_and_open', evidence: 'production-mount', sourceRef: 'NewModelsIndicator (fresh only; newest five; Open New models)' }, async () => {
  reset();
  recordRawCatalog('openai', ['gpt-6-sol'], { now: 1 });   // v6.8.8.5 Gate D: OpenAI's first read is a baseline (a known id, so not a model); the seven below are seen in a later read
  recordRawCatalog('openai', ['gpt-9-a', 'gpt-9-b', 'gpt-9-c', 'gpt-9-d', 'gpt-9-e', 'gpt-9-f', 'gpt-9-g']);
  let opened = 0;
  const r = await mount(<NewModelsIndicator onOpen={() => { opened++; }} />);
  const pill = host(r, n => n.props['aria-haspopup'] === 'dialog')[0];
  assert.match(String(pill.props.title), /^7 new models since you last looked/);
  await click(pill);
  assert.equal(attr(r, 'data-nm-newest')[0].findAll(n => n.type === 'li').length, 5, 'at most five rows');
  assert.match(textOf(attr(r, 'data-nm-more')[0]), /and 2 more in New models/);
  assert.equal(host(r, n => n.type === 'input').length, 0, 'no checkboxes in the popover');
  const open = attr(r, 'data-open-new-models')[0];
  assert.equal(textOf(open), 'Open New models');
  await click(open);
  assert.equal(opened, 1, 'the open button navigates');
  assert.equal(pendingDiscoveries().length, 7, 'opening does not change support or dismiss anything');
  await settle();
  /* v6.8.7.5 Gate 10 item 2 — the pill stays; looked at, it is quiet: no count. */
  assert.equal(host(r, n => n.props['aria-haspopup'] === 'dialog').length, 1, 'looked at: the pill stays in the top bar');
  assert.equal(attr(r, 'data-nm-quiet').length, 1, 'and is quiet: nothing is brand new');
  assert.equal(host(r, n => n.props.className === 'nm-count').length, 0, 'no count');
  await act(async () => { r.unmount(); });
  /* the backlog does not count: only models first seen after the last look */
  acknowledgeDiscoveries(Date.now() + 1000);
  const r2 = await mount(<NewModelsIndicator onOpen={() => {}} />);
  assert.equal(attr(r2, 'data-nm-quiet').length, 1, 'an old backlog is not "new": the pill is quiet');
  assert.equal(host(r2, n => n.props.className === 'nm-count').length, 0);
  await act(async () => { r2.unmount(); });
});

finishEvidenceSuite('v6.8.7.2 Gate 6 — New models in Squad');

import '../support/setup';
import { strict as assert } from 'node:assert';
import { workerAcceptsAudio, HUB_AUDIO_WORKERS } from '../../src/utils/audioWorker';
import { profileFor } from '../../src/utils/modelProfile';
import { seedIncumbentProfiles } from '../../src/utils/incumbentProfiles';
import { GEMINI_CURATED_PROFILES } from '../../src/data/geminiProfiles';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { hubModelContract } from '../../src/utils/hubModelContract';
import { proves, finishEvidenceSuite } from '../support/evidence';

const SRC = 'data/geminiProfiles → audioWorker / modelProfile / hubModelContract';

proves({ claim: ['gemini.model.3_8_profile', 'gemini.authority.every_surface'], id: 'v67.profile.audio_worker_reads_profile_authority', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, () => {
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'gemini-3.8-flash' } as never), true, 'Google lists Audio among 3.8 Flash input modalities');
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'gemini-flash-latest' } as never), false, 'a dynamic alias has no recorded audio contract');
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'gemini-3.1-flash-lite' } as never), false, 'unrecorded stays unaccepted, never guessed');
  // the Gemini entries of the worker set ARE the curated audio-true profiles — not a second list
  const fromSet = [...HUB_AUDIO_WORKERS].filter(k => k.startsWith('gemini:')).sort();
  const fromProfiles = GEMINI_CURATED_PROFILES.filter(p => p.modalities.audio === true).map(p => `gemini:${p.id}`).sort();
  assert.deepEqual(fromSet, fromProfiles);
  assert.ok(fromSet.includes('gemini:gemini-3.8-flash'));
});

proves({ claim: 'gemini.model.3_8_profile', id: 'v67.profile.curated_facts_survive_catalog_seeding', evidence: 'production-behavior', sourceRef: SRC + ' → incumbentProfiles.seedIncumbentProfiles' }, () => {
  const before = profileFor('gemini', 'gemini-3.8-flash')!;
  assert.equal(before.curated, true);
  assert.equal(before.modalities.image, true);
  // the catalog-derived profile has image/audio 'unknown' — seeding must not replace verified facts with it
  seedIncumbentProfiles([{ provider: 'gemini', priceKey: 'gemini', toolKey: 'gemini', models: [{ id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' }, { id: 'gemini-3.1-flash-lite', label: 'x' }] } as never]);
  const after = profileFor('gemini', 'gemini-3.8-flash')!;
  assert.equal(after.curated, true);
  assert.equal(after.modalities.audio, true);
  assert.equal(after.modalities.image, true);
  assert.equal(profileFor('gemini', 'gemini-3.1-flash-lite')!.modalities.image, 'unknown', 'uncurated models still get catalog profiles');
  assert.equal(after.limits.maxOutput, 65_536);
  assert.equal(after.limits.contextWindow, 1_048_576);
});

proves({ claim: ['gemini.pricing.current_authority', 'pricing.every_consumer_shared_authority'], id: 'v67.profile.pricing_is_the_exact_resolver', evidence: 'production-callsite', sourceRef: SRC + ' → exactPricing.bindGeminiProfilePricing' }, () => {
  const tier = profileFor('gemini', 'gemini-3.8-flash')!.pricing!;
  const exact = exactTextPrice('gemini', 'gemini-3.8-flash')!;
  assert.equal(tier.basis, 'tokens');
  assert.equal(tier.inputPerMTok, exact.input);
  assert.equal(tier.outputPerMTok, exact.output);
  assert.equal(tier.cachedInputPerMTok, exact.cachedInput);
});

proves({ claim: ['gemini.model.3_8_profile', 'gemini.authority.every_surface'], id: 'v67.profile.census_reads_same_authority', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, () => {
  const c = hubModelContract('gemini' as never, 'gemini-3.8-flash');
  assert.equal(c.input.audio.value, 'supported');
  assert.equal(c.input.image.value, 'supported');
  assert.equal(hubModelContract('gemini' as never, 'gemini-flash-latest').input.audio.value !== 'supported', true);
});

finishEvidenceSuite('v6.7 Phase E — Gemini profile authority (audio, modalities, pricing)');

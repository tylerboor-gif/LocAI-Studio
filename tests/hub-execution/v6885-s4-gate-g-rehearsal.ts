// v6.8.8.5 session 4, Gate G rehearsal (SESSION_4: "one job that integrates one chat model and one generative model").
// $0: the real intake functions, no network, no provider, no paid call, fixed dates. Nothing is dispatched: the rehearsal stops at the job request
// (what "Integrate 2 with the Hub" hands the Hub's one start) and the checks CI would require of it.
// Path: a provider's raw model list (recordRawCatalog, as Google returns it: one chat id with generateContent, one video id with predictLongRunning)
//       → discoveries (the New models rows) → intake kind and stage → integrationJob([chat, video]) (the two-model path NewModelsSpace's
//       "Integrate N" button calls) → the one brief file → requiredChecksFor the job's integrates.
// Proves: each model gets its own instruction in the one brief (the chat model: one record in its provider's chat record file; the video model: one
// record in src/data/generativeModelContracts.ts); the acceptance lines are each model's own; the required CI checks name both models.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { recordRawCatalog, discoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { integrationJob, integrationBrief, intakeKind, intakeStage, readinessMissing, __resetIntakeForTests, type IntakeModel } from '../../src/utils/modelIntake';
import { integrationReport, COMPLETENESS_TEST } from '../../src/utils/modelIntegration';
import { requiredChecksFor, integrationTargets, MODEL_INTEGRATION_CHECK, requiredPassed, type CiCheckRow } from '../../src/utils/hubCiLane';
import { proves, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.s4.gate_g.rehearsal.${s}`;
console.warn = () => {};
const NOW = Date.parse('2026-12-02T12:00:00Z');
const CHAT = 'gemini-9-rehearsal-chat', VIDEO = 'veo-9.9-rehearsal-clip';

__resetDiscoveriesForTests(); __resetIntakeForTests();
/* discovery: the provider's raw list, with Google's facts */
recordRawCatalog('gemini', [{ id: CHAT, displayName: 'Gemini 9 Rehearsal Chat', capabilities: ['generateContent', 'countTokens'] }, { id: VIDEO, displayName: 'Veo 9.9 Rehearsal Clip', capabilities: ['predictLongRunning'] }], { now: NOW });
const rows = discoveries().filter(d => d.provider === 'gemini' && (d.model === CHAT || d.model === VIDEO));
const row = (id: string): IntakeModel & { label: string } => ({ ...rows.find(d => d.model === id)!, label: id === CHAT ? 'Gemini 9 Rehearsal Chat' : 'Veo 9.9 Rehearsal Clip' });

proves({ claim, id: ID('discovery_and_intake_rows_classify_each_by_its_provider_facts'), evidence: 'production-behavior', sourceRef: 'modelDiscovery.recordRawCatalog → modelIntake.intakeKind, intakeStage, readinessMissing' }, () => {
  assert.equal(rows.length, 2, 'both were discovered');
  assert.deepEqual(rows.map(r => [r.model, r.modelClass, r.lifecycle]).sort(), [[CHAT, 'chat', 'new'], [VIDEO, 'video', 'new']].sort());
  assert.equal(intakeKind(row(CHAT)), 'chat'); assert.equal(intakeKind(row(VIDEO)), 'video');
  assert.equal(intakeStage(row(CHAT)), 1); assert.equal(intakeStage(row(VIDEO)), 1);
  assert.ok(readinessMissing(row(CHAT)).includes('Context window'), 'the chat model is asked for chat facts');
  assert.ok(!readinessMissing(row(VIDEO)).includes('Context window') && readinessMissing(row(VIDEO)).includes('Resolution'), 'the video model is asked for the fields Veo\'s request sends');
});

/* a two-model job exists: NewModelsSpace's "Integrate N with the Hub" calls integrationJob([...]) (components/NewModelsSpace.tsx) */
const job = integrationJob([row(CHAT), row(VIDEO)]);
const text = job.files![0].text;
const section = (title: string) => { const parts = text.split(/^## Wire in /m).slice(1); return parts.find(p => p.startsWith(title)) ?? ''; };

proves({ claim, id: ID('one_job_one_brief_carries_each_models_own_instruction'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationJob([chat, video])' }, () => {
  assert.deepEqual(job.integrates, [{ provider: 'gemini', model: CHAT }, { provider: 'gemini', model: VIDEO }]);
  assert.equal(job.files!.length, 1, 'one file for both'); assert.equal(job.files![0].name, 'wire-in-2-models.md');
  assert.equal(job.target, 'locai'); assert.equal(job.review, true);
  assert.equal(job.name, 'Integrate 2 models: Gemini 9 Rehearsal Chat and Veo 9.9 Rehearsal Clip');
  const chat = section('Gemini 9 Rehearsal Chat'), video = section('Veo 9.9 Rehearsal Clip');
  assert.ok(chat && video, 'a section each');
  /* the chat model: ONE record, in its provider's chat record file, and the chat surfaces */
  assert.match(chat, /Write the model ONCE, as one record in `src\/data\/geminiArgonContract\.ts`/);
  assert.ok(!chat.includes('generativeModelContracts'), 'the chat model is never told to write a generative record');
  assert.match(chat, /Squad roster entry wired through the same contracts/); assert.match(chat, /Interact, Projects, Roundtable, the Hub, Squad and Compare/);
  assert.match(chat, /Context window: NOT KNOWN YET/);
  /* the video model: ONE record, in the generative record file, and Generate */
  assert.match(video, /Write the model ONCE, as one record in `src\/data\/generativeModelContracts\.ts`/);
  assert.ok(!/geminiArgonContract|exactModelContracts/.test(video), 'the video model is never told to write a chat record');
  assert.match(video, /This is a video model, so Squad and the chat surfaces do not apply\. It must be offered in Generate/);
  assert.match(video, /Kind: video · Google's model list says how it is called \(predictLongRunning\)/);
  assert.match(video, /Resolution: NOT KNOWN YET/); assert.ok(!/Context window|Function calling/.test(video), 'no chat fact asked of the video model');
  assert.match(video, /A deterministic request-shape test that sends the model through its real request builder/);
  assert.ok(!/A deterministic request-shape fixture per transport the model is used on/.test(video) && /A deterministic request-shape fixture per transport/.test(chat), 'each has its own tests-to-add list');
  /* the file's one heading, then each model's section in order, headings demoted */
  assert.equal(text.split('\n').filter(l => /^# /.test(l)).length, 1);
  assert.ok(text.indexOf(`Gemini 9 Rehearsal Chat`) < text.indexOf('Veo 9.9 Rehearsal Clip'), 'in order');
  /* the two single-model briefs say the same instructions */
  assert.match(integrationBrief(row(CHAT)), /one record in `src\/data\/geminiArgonContract\.ts`/);
  assert.match(integrationBrief(row(VIDEO)), /one record in `src\/data\/generativeModelContracts\.ts`/);
  assert.match(job.ask, /Plan one writing task per model/);
});

proves({ claim, id: ID('acceptance_lines_are_each_models_own_and_name_it'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationJob acceptance ← integrationReport gaps' }, () => {
  const gapsChat = integrationReport('gemini', CHAT, NOW).gaps, gapsVideo = integrationReport('gemini', VIDEO, NOW).gaps;
  assert.ok(gapsChat.includes('no-exact-contract') && gapsChat.includes('not-selectable:squad'), 'the chat model\'s gaps are chat gaps');
  assert.deepEqual(gapsVideo, ['no-generative-record', 'price-unresolved', 'not-selectable:generate', 'no-request-shape-test'], 'the video model\'s gaps are generative gaps');
  const forChat = job.acceptance.filter(l => l.includes(CHAT) || l.includes('Gemini 9 Rehearsal Chat')), forVideo = job.acceptance.filter(l => l.includes(VIDEO) || l.includes('Veo 9.9 Rehearsal Clip'));
  assert.equal(forChat.length + forVideo.length, job.acceptance.length, 'every line names one model');
  assert.ok(forChat.length >= 3 && forVideo.length >= 3, `${forChat.length} and ${forVideo.length}`);
  assert.ok(forChat.length <= 6 && forVideo.length <= 6, 'at most six each');
  assert.match(forChat.at(-1)!, new RegExp(`${COMPLETENESS_TEST.replace(/\./g, '\\.')}.*${CHAT}.*zero integration gaps`));
  assert.match(forVideo.at(-1)!, new RegExp(`${COMPLETENESS_TEST.replace(/\./g, '\\.')}.*${VIDEO}.*zero integration gaps`));
  assert.ok(forVideo.some(l => /can be chosen in Generate\./.test(l)) && forVideo.some(l => /one record in src\/data\/generativeModelContracts\.ts/.test(l)), 'the video model\'s lines: Generate and its one record');
  assert.ok(forChat.some(l => /Squad|Interact/.test(l)), 'the chat surfaces are the chat model\'s lines');
  assert.ok(!forVideo.some(l => /Squad|Interact|Roundtable/.test(l)), 'and not the video model\'s');
});

proves({ claim, id: ID('required_ci_checks_name_both_models'), evidence: 'production-behavior', sourceRef: 'hubCiLane.requiredChecksFor({ build: { integrates: job.integrates } })' }, () => {
  const required = requiredChecksFor({ build: { integrates: job.integrates } });
  assert.deepEqual(required, ['ci-typecheck', 'ci-build', 'ci-preflight', MODEL_INTEGRATION_CHECK, `${MODEL_INTEGRATION_CHECK}:${CHAT}`, `${MODEL_INTEGRATION_CHECK}:${VIDEO}`], 'the check, then one per model, the chat model and the video model alike');
  assert.deepEqual(integrationTargets({ integrates: job.integrates }).map(t => t.model), [CHAT, VIDEO]);
  /* each is its own outcome: the video model's test passing does not pass the chat model's */
  const base: CiCheckRow[] = ['ci-typecheck', 'ci-build', 'ci-preflight'].map(id => ({ id, result: 'passed', code: 'OK' }));
  const rowOf = (chat: string, video: string): CiCheckRow => ({ id: MODEL_INTEGRATION_CHECK, result: chat === 'passed' && video === 'passed' ? 'passed' : 'failed', code: 'X', detail: { model1: CHAT, model1Result: chat, model2: VIDEO, model2Result: video } });
  const checks = [...base, rowOf('failed', 'passed')];
  assert.equal(requiredPassed(checks, `${MODEL_INTEGRATION_CHECK}:${VIDEO}`), true);
  assert.equal(requiredPassed(checks, `${MODEL_INTEGRATION_CHECK}:${CHAT}`), false, 'the chat model is still open');
  assert.equal(requiredPassed([...base, rowOf('passed', 'passed')], `${MODEL_INTEGRATION_CHECK}:${CHAT}`), true);
  assert.deepEqual(requiredChecksFor({ build: { integrates: [] } }), ['ci-typecheck', 'ci-build', 'ci-preflight'], 'no model, no model check');
});

finishEvidenceSuite();

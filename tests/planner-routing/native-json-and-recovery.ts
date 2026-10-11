import '../support/setup';
import { strict as assert } from 'node:assert';
import { planStructuredOutputFor, recoverPlanJson } from '../../src/utils/hubPlanContract';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { recommendModels } from '../../src/utils/recommendations';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'planning.native_json', id: 'v6667.plan.native_gate', evidence: 'production-behavior', sourceRef: 'hubPlanContract.planStructuredOutputFor → runHubWorkerTurn → senders.makeRunRoundtableSpeaker' }, () => {
  assert.equal(planStructuredOutputFor('gemini', 'gemini-3.5-flash').native, true);
  assert.equal(planStructuredOutputFor('gemini', 'gemini-3.8-flash').native, false, 'unverified new pinned models stay on prompt fallback');
  assert.equal(planStructuredOutputFor('gemini', 'gemini-flash-latest').native, false);
  assert.equal(planStructuredOutputFor('xai', 'grok-4.7').native, true);
  assert.equal(planStructuredOutputFor('xai', 'grok-unqualified').native, false);
});

proves({ claim: 'planning.zero_cost_recovery', id: 'v6667.plan.near_json', evidence: 'production-behavior', sourceRef: 'hubPlanContract.recoverPlanJson used by hub.planJob' }, () => {
  const task = '{"tasks":[{"title":"A","detail":"literal ,] in value","role":"lead","dependsOn":[],},],}';
  for (const [raw, method] of [[task.replace(',},],}', '}]}'), 'direct'], [`\`\`\`json\n${task.replace(',},],}', '}]}')}\n\`\`\``, 'fenced'], [`Here is the plan: ${task.replace(',},],}', '}]}')}`, 'embedded'], [task, 'near-json']] as const) {
    const r = recoverPlanJson(raw);
    assert.equal(r.ok, true, `${method} plan must be recovered`);
    if (r.ok) { assert.equal(r.method, method); assert.equal((r.value.tasks as Array<{ detail: string }>)[0].detail, 'literal ,] in value'); }
  }
  assert.equal(recoverPlanJson('I recommend writing it later.').ok, false);
});

proves({ claim: 'decisioning.explicit_default', id: 'v6667.decisioning.catalog_order', evidence: 'production-behavior', sourceRef: 'modelDefaults.defaultTextModel' }, () => {
  const a = [{ id: 'gpt-6-luna' }, { id: 'gpt-6-sol' }];
  assert.equal(defaultTextModel('openai', a), defaultTextModel('openai', [...a].reverse()));
  assert.equal(defaultTextModel('openai', [{ id: 'unqualified-first' }]), '');
});

proves({ claim: 'decisioning.cost_provenance', id: 'v6667.decisioning.frontier_price', evidence: 'production-behavior', sourceRef: 'recommendations.recommendModels → pricing.priceFor published prior' }, () => {
  const ranked = recommendModels({ openai: [{ id: 'gpt-6-sol' }, { id: 'gpt-6-luna' }] }, [{ id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }] as never, { taskClass: 'general' });
  const sol = ranked.find(c => c.model === 'gpt-6-sol')!;
  const luna = ranked.find(c => c.model === 'gpt-6-luna')!;
  assert.ok(luna.score > sol.score, 'equally unevidenced, eligible models have differentiated published-price prior');
  assert.ok(luna.reasons.some(s => /not local evidence/.test(s)));
  assert.equal(luna.evidenceTasks, 0);
});

finishEvidenceSuite('v6.6.6.7 planning and crew defaults');

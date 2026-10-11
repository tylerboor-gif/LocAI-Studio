// v6.6.6.2 Gate C — modality-aware reservation, settlement and spend policy.
// $0: mocked fetch only; no provider, browser or owner's files.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import { estimateNormalizedUsage, normalizedReportedUsage, requestPricingSnapshot, semanticTextCharacters } from '../src/utils/requestUsage';
import { estimateTask } from '../src/utils/hubCost';
import { sendChatMessage } from '../src/utils/api';
import { getRequestTrace } from '../src/utils/requestTrace';
import { BudgetExceededError } from '../src/utils/inferenceBroker';
import { audioCapabilityOf } from '../src/utils/audioWorker';
import {
  ensureJobsLoaded, getJobs, newJobForProject, runJob, setJobs,
  type HubEngineDeps, type HubRole, type HubTask,
} from '../src/utils/hub';

(globalThis as { window?: unknown }).window ??= globalThis;
await ensureJobsLoaded();

proves({
  claim: 'audio.modality_estimate',
  id: 'audio.estimate.duration_and_text_are_separate_semantic_units',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/requestUsage.ts estimateNormalizedUsage + src/utils/hubCost.ts estimateTask',
}, () => {
  const pricing = requestPricingSnapshot({ provider: 'openai', model: 'gpt-audio-1.5', textRate: [2.5, 10] });
  const priced = estimateNormalizedUsage({ textInputTokens: 1000, audioInputSeconds: 60, textOutputTokens: 200 }, pricing);
  assert.equal(priced.audioInputTokens, 1875);
  assert.ok(Math.abs(priced.usd! - 0.0645) < 1e-9, `semantic estimate was ${priced.usd}`);
  assert.equal(priced.audioOutputTokens, 0, 'text-only response must not invent audio output');

  const base = { provider: 'gpt' as const, model: 'gpt-audio-1.5', promptChars: 4000, fileChars: 0, rounds: 1, thinkFactor: 1 };
  const textOnly = estimateTask(base);
  const listens = estimateTask({ ...base, audioInputSeconds: 60 });
  assert.ok(Math.abs((listens - textOnly) - 0.06) < 1e-9, 'Hub task estimate uses the conservative preflight assumption');
  assert.match(pricing.source, /conservative/i);
  assert.doesNotMatch(pricing.source, /published/i);
});

proves({
  claim: 'audio.modality_estimate',
  id: 'audio.estimate.api_and_hub_call_the_normalized_usage_contract',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/api.ts requestEstimate + src/utils/hubCost.ts estimateUsageTurn',
}, () => {
  const api = readFileSync('src/utils/api.ts', 'utf8');
  const hubCost = readFileSync('src/utils/hubCost.ts', 'utf8');
  assert.match(api, /estimateNormalizedUsage\(\{/);
  assert.match(api, /audioInputSeconds: opts\.usageEstimate\?\.audioInputSeconds/);
  assert.match(hubCost, /estimateNormalizedUsage\(usage, requestPricingSnapshot/);
  assert.match(hubCost, /audioInputSeconds: t\.audioInputSeconds/);
});

proves({
  claim: 'audio.base64_estimate_guard',
  id: 'audio.estimate.base64_transport_bytes_are_zero_text_tokens',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/requestUsage.ts semanticTextCharacters',
}, () => {
  const tiny = { messages: [{ content: [{ type: 'text', text: 'listen' }, { type: 'input_audio', input_audio: { data: 'AAAA', format: 'wav' } }] }] };
  const huge = { messages: [{ content: [{ type: 'text', text: 'listen' }, { type: 'input_audio', input_audio: { data: 'A'.repeat(1_000_000), format: 'wav' } }] }] };
  assert.equal(semanticTextCharacters(tiny), semanticTextCharacters(huge));
});

await provesAsync({
  claim: 'audio.base64_estimate_guard',
  id: 'audio.reservation.production_sender_does_not_block_on_encoded_wav_size',
  evidence: 'wire-request',
  sourceRef: 'src/utils/api.ts requestEstimate → inferenceFetch reserve',
}, async () => {
  const realFetch = globalThis.fetch;
  let fetches = 0;
  let doneCost = -1;
  globalThis.fetch = (async () => {
    fetches++;
    const usage = {
      prompt_tokens: 2500,
      completion_tokens: 100,
      prompt_tokens_details: { cached_tokens: 0, audio_tokens: 1875 },
      completion_tokens_details: { reasoning_tokens: 0, audio_tokens: 0 },
    };
    const sse = `data: ${JSON.stringify({ choices: [{ delta: { content: 'tab' }, finish_reason: 'stop' }] })}\n\ndata: ${JSON.stringify({ choices: [], usage })}\n\ndata: [DONE]\n\n`;
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try {
    await sendChatMessage('test-key', [{ role: 'user', content: [
      { type: 'text', text: 'transcribe this clip' },
      { type: 'input_audio', input_audio: { data: 'A'.repeat(1_000_000), format: 'wav' } },
    ] as never }], {
      model: 'gpt-audio-1.5', systemPrompt: 'Return text only.', temperature: 0,
      maxTokens: 200, webSearch: false, apiBase: '/openai', costPer1M: [2.5, 10],
      usageEstimate: { audioInputSeconds: 60 },
      trace: { actionId: 'gate-c-base64', surface: 'hub', kind: 'worker', budget: { id: 'gate-c:job', ceilingUsd: 0.2 } },
    }, () => {}, () => {}, u => { doneCost = u.cost; });
    assert.equal(fetches, 1, 'semantic estimate fits the ceiling; one mocked request is sent');
    assert.ok(Math.abs(doneCost - 0.0625625) < 1e-9, `settled cost was ${doneCost}`);
  } finally { globalThis.fetch = realFetch; }
});

proves({
  claim: 'audio.usage_settlement',
  id: 'audio.settlement.modality_detail_is_preserved_and_not_double_counted',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/api.ts OpenAI Chat Completions usage settlement + requestUsage.ts normalizedReportedUsage',
}, () => {
  const units = normalizedReportedUsage({ inputTokens: 2500, cachedInputTokens: 0, audioInputTokens: 1875, outputTokens: 100, audioOutputTokens: 0 });
  assert.deepEqual(units, { textInputTokens: 625, cachedTextInputTokens: 0, audioInputTokens: 1875, textOutputTokens: 100, audioOutputTokens: 0, knownServiceFeesUsd: 0 });
  const priced = estimateNormalizedUsage(units, requestPricingSnapshot({ provider: 'openai', model: 'gpt-audio-1.5', textRate: [2.5, 10] }), 'derived');
  assert.ok(Math.abs(priced.usd! - 0.0625625) < 1e-9);
  const receipt = getRequestTrace().find(r => r.actionId === 'gate-c-base64')?.usage;
  assert.equal(receipt?.textInputTokens, 625);
  assert.equal(receipt?.audioInputTokens, 1875);
  assert.equal(receipt?.textOutputTokens, 100);
  assert.equal(receipt?.audioOutputTokens, 0);
  assert.match(receipt?.source ?? '', /without double-counting/);
});

proves({
  claim: 'audio.usage_settlement',
  id: 'audio.settlement.production_sender_splits_provider_modality_totals',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/api.ts sendChatMessage usage settlement',
}, () => {
  const api = readFileSync('src/utils/api.ts', 'utf8');
  assert.match(api, /prompt_tokens_details\?: \{ cached_tokens\?: number; audio_tokens\?: number \}/);
  assert.match(api, /normalizedReportedUsage\(\{/);
  assert.match(api, /audioInputTokens: breakdown\.audioInputTokens/);
  assert.match(api, /audioOutputTokens: breakdown\.audioOutputTokens/);
});

proves({
  claim: 'audio.estimate_single_authority',
  id: 'audio.authority.api_and_hub_import_the_same_semantic_estimator',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/api.ts requestEstimate + src/utils/hubCost.ts estimateUsageTurn',
}, () => {
  const api = readFileSync('src/utils/api.ts', 'utf8');
  const hubCost = readFileSync('src/utils/hubCost.ts', 'utf8');
  assert.match(api, /estimateNormalizedUsage/);
  assert.match(hubCost, /estimateNormalizedUsage/);
  assert.doesNotMatch(api.slice(api.indexOf('function requestEstimate'), api.indexOf('function traceMeta')), /JSON\.stringify\(body\)\.length\s*\/\s*4/);
});

proves({
  claim: 'audio.estimate_single_authority',
  id: 'audio.authority.normalized_contract_prices_identical_semantic_units_once',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/requestUsage.ts estimateNormalizedUsage',
}, () => {
  const usage = { textInputTokens: 1000, audioInputSeconds: 60, textOutputTokens: 200 };
  const pricing = requestPricingSnapshot({ provider: 'gpt', model: 'gpt-audio-1.5', textRate: [2.5, 10] });
  const first = estimateNormalizedUsage(usage, pricing);
  const second = estimateNormalizedUsage(usage, pricing);
  assert.deepEqual(first, second);
  assert.equal(first.usd, 0.0645);
});

await provesAsync({
  claim: 'audio.spend_policy_block',
  id: 'audio.spend_policy.typed_reservation_refusal_blocks_with_exact_evidence',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts runJob task catch BudgetExceededError',
}, async () => {
  const role: HubRole = { id: 'r', name: 'Worker', icon: 'W', kind: 'worker', provider: 'xai', model: 'grok-4.3', ceilingUsd: 2, canWrite: false, tools: {}, brief: '' };
  const task: HubTask = { id: 't', title: 'Work', detail: 'bounded', roleId: 'r', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 };
  const job = newJobForProject('Spend policy', null, 'Do bounded work.', { output: 'job', jobCeilingUsd: 2, reviewPolicy: 'off' });
  Object.assign(job, { roles: [role], tasks: [task], status: 'planned', consentAt: Date.now(), planRevision: 1, approvedRevision: 1 });
  job.estimate = { plan: 0.01, job: 0.01 };
  setJobs(() => [job]);
  let calls = 0;
  const deps = {
    onSpend: () => {},
    getConnections: () => [{ id: 'xai', connected: true, locked: false, credentialPresent: true, configComplete: true, configValues: {}, configSummary: '', name: 'xAI', accent: '#fff', placeholder: '', models: '', capabilities: [] }],
    runTurn: async () => { calls++; throw new BudgetExceededError(0.4, 0.7, 2, `hub:${job.id}:job`); },
  } as unknown as HubEngineDeps;
  await runJob(deps, job.id);
  const after = getJobs().find(j => j.id === job.id)!;
  assert.equal(calls, 1);
  assert.equal(after.tasks[0].status, 'blocked');
  assert.equal(after.tasks[0].blockerClass, 'spend-policy');
  assert.deepEqual(after.tasks[0].spendPolicy, {
    kind: 'ceiling-exceeded', budgetId: `hub:${job.id}:job`, estimatedUsd: 0.7,
    remainingUsd: 0.4, ceilingUsd: 2, requestSent: false, at: after.tasks[0].spendPolicy!.at,
  });
  assert.match(after.tasks[0].blockedReason ?? '', /before the provider request was sent/);
});

proves({
  claim: 'audio.spend_policy_block',
  id: 'audio.spend_policy.hub_catches_typed_reservation_refusal_before_recovery',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts runJob task catch',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const typed = hub.indexOf('const spendPolicy = e instanceof BudgetExceededError');
  const generic = hub.indexOf('const msg = e instanceof Error', typed);
  assert.ok(typed >= 0 && generic > typed, 'typed spend policy boundary must precede generic failure handling');
  const boundary = hub.slice(typed, generic);
  assert.match(boundary, /blockTask\(jobId, task\.id,[\s\S]*?'spend-policy'\)/);
  assert.match(boundary, /requestSent: false/);
});

proves({
  claim: 'audio.spend_policy_no_recovery',
  id: 'audio.spend_policy.never_enters_recovery_or_failover',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts spendPolicy early return before classifyHubFailure/applyRecoveryPolicy',
}, () => {
  const after = getJobs()[0];
  assert.equal((after.recoveryLog ?? []).filter(x => x.kind === 'recovery').length, 0);
  assert.doesNotMatch(after.log.map(x => x.text).join('\n'), /will retry|failover|lease interrupted/i);
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const start = hub.indexOf('const spendPolicy = e instanceof BudgetExceededError');
  const catchBlock = hub.slice(start, hub.indexOf('const msg = e instanceof Error', start));
  assert.match(catchBlock, /return;/);
  assert.doesNotMatch(catchBlock, /applyRecoveryPolicy|interruptLease|tryAutoFailover/);
});

proves({
  claim: 'hub.audio_capability_badge',
  id: 'audio.capability.team_chip_uses_the_planner_preflight_authority',
  evidence: 'production-callsite',
  sourceRef: 'src/components/HubWorkspace.tsx Team → audioCapabilityOf',
}, () => {
  assert.equal(audioCapabilityOf({ provider: 'gpt', model: 'gpt-audio-1.5' }), 'audio-input');
  assert.equal(audioCapabilityOf({ provider: 'gpt', model: 'unverified-future-model' }), 'unknown');
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /audioCapabilityOf\(\{ provider: r\.provider, model: r\.model \}\)/);
  assert.match(ui, /Audio input Unknown/);
  assert.match(ui, /data-audio-capability/);
});

proves({
  claim: 'hub.audio_capability_badge',
  id: 'audio.capability.team_mounts_truthful_three_state_chip',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx Team capability chips',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /<span className=\{`hub-chip \$\{audioCapability === 'audio-input' \? 'on' : ''\}`\} data-audio-capability=\{audioCapability\}>\{audioCapabilityLabel\}<\/span>/);
  assert.match(ui, /Audio input ✓/);
  assert.match(ui, /Audio input unavailable/);
  assert.match(ui, /Audio input Unknown/);
});

finishEvidenceSuite('v6662-audio-cost');

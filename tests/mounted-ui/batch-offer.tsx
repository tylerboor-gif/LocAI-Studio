// v6.8.3.2 Gate C — ONE shared Batch offer/status for every eligible surface (Decision Lab is only the first host).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { BatchOffer, ProviderBatchesPanel } from '../../src/components/BatchOffer';
import { laneFor, strategyFor } from '../../src/utils/executionEconomics';
import { provesAsync, proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R | N, a: string, v?: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const sent: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { const u = String(input); sent.push(`${init?.method ?? 'GET'} ${u}`);
  if (u === '/openai/v1/files') return Response.json({ id: 'file-ui' }); if (u === '/openai/v1/batches') return Response.json({ id: 'batch_ui', status: 'validating' }); throw new Error(`unexpected ${u}`); }) as typeof fetch;
const kids = [0, 1].map(i => ({ lineage: { actionId: `case-${i}`, jobId: 'eval' }, body: { model: 'gpt-6-sol', input: [{ role: 'user', content: `grade ${i}` }], max_output_tokens: 100 } }));

await provesAsync({ claim: ['BATCH-LIFECYCLE', 'eco.shared_batch'], id: 'v6832.c.batch_offer_generic_host', evidence: ['production-mount', 'wire-request'], sourceRef: 'BatchOffer → batchLifecycle.createBatch → ProviderBatchesPanel' }, async () => {
  let r!: R; await act(async () => { r = TestRenderer.create(<BatchOffer surface="any-eligible-surface" provider="openai" model="gpt-6-sol" endpoint="/v1/responses" children={kids} interactive={false} deps={{ apiKey: 'k' }} />); });
  assert.equal(byAttr(r, 'data-batch-offer')[0].props['data-batch-eligible'], 'yes');
  assert.match(textOf(byAttr(r, 'data-batch-quote')[0]), /~50% of standard token rates .*Budget reserves the full standard bound/);
  const submit = byAttr(r, 'data-batch-submit')[0]; assert.equal(submit.props.disabled, true, 'nothing queues without explicit consent');
  await act(async () => { byAttr(r, 'data-batch-consent')[0].props.onChange({ target: { checked: true } }); });
  await act(async () => { await byAttr(r, 'data-batch-submit')[0].props.onClick(); }); await settle();
  assert.equal(byAttr(r, 'data-batch-result')[0].props['data-batch-result'], 'accepted');
  assert.deepEqual(sent, ['POST /openai/v1/files', 'POST /openai/v1/batches']);
  let p!: R; await act(async () => { p = TestRenderer.create(<ProviderBatchesPanel />); }); await settle();
  const row = byAttr(p, 'data-batch-row'); assert.equal(row.length, 1); assert.equal(row[0].props['data-batch-state'], 'accepted');
  assert.match(textOf(byAttr(p, 'data-provider-batches')[0]), /never provider-confirmed discounts/);
});

await provesAsync({ claim: ['BATCH-LIFECYCLE', 'eco.shared_batch'], id: 'v6832.c.batch_offer_refusals_and_decision_lab', evidence: 'production-mount', sourceRef: 'BatchOffer eligibility from the shared lane matrix' }, async () => {
  let i!: R; await act(async () => { i = TestRenderer.create(<BatchOffer surface="interact" provider="openai" model="gpt-6-sol" endpoint="/v1/responses" children={kids} interactive deps={{ apiKey: 'k' }} />); });
  assert.equal(byAttr(i, 'data-batch-submit').length, 0); assert.match(textOf(byAttr(i, 'data-batch-reason')[0]), /Interactive work is never queued/);
  let d!: R; await act(async () => { d = TestRenderer.create(<BatchOffer surface="decision-lab" provider="openai" model="gpt-6-luna" endpoint="/v1/decisions" children={[]} interactive={false} deps={{ apiKey: 'k' }} />); });
  assert.equal(byAttr(d, 'data-batch-offer')[0].props['data-batch-lane-status'], 'UNVERIFIED', 'Decision Lab (Luna on /v1/decisions): no documented Batch lane');
  assert.equal(byAttr(d, 'data-batch-submit').length, 0, 'no queue control where Batch is not documented');
});
provesStatic({ claim: ['eco.shared_batch'], id: 'v6832.c.batch_single_subsystem_static', sourceRef: 'src/pages/DecisionLab.tsx imports; src/utils/batchLifecycle.ts' }, () => {
  assert.ok(readFileSync('src/pages/DecisionLab.tsx', 'utf8').includes('from "../components/BatchOffer"'), 'Decision Lab hosts the shared component');
  assert.doesNotMatch(readFileSync('src/utils/batchLifecycle.ts', 'utf8'), /decision|DecisionLab|governor/i, 'the lifecycle has no surface-specific branch');
});

proves({ claim: ['BATCH-LIFECYCLE', 'eco.eligibility_truth'], id: 'v6832.c.generative_batch_lanes_explicit', evidence: 'production-behavior', sourceRef: 'executionEconomics.ECONOMIC_LANES (generative)' }, () => {
  const st = (p: string, ep: string, s: 'batch' | 'explicit-cache' | 'flex' = 'batch', m?: string) => strategyFor(laneFor(p, ep), s, m).status;
  assert.equal(st('openai', '/openai/v1/images/generations'), 'UNVERIFIED', 'OpenAI image Batch documented but no exact rate row or LocAI lane');
  assert.equal(st('openai', '/openai/v1/images/edits'), 'UNVERIFIED');
  assert.equal(st('openai', '/openai/v1/videos'), 'UNSUPPORTED', 'Sora retired');
  assert.equal(st('xai', '/xai/v1/images/generations'), 'UNSUPPORTED', 'xAI media Batch is not a discount');
  assert.equal(st('gemini', 'https://g/v1beta/models/veo-3:predictLongRunning'), 'UNVERIFIED');
  assert.equal(st('alibaba', '/alibaba/api/v1/services/aigc/video-synthesis'), 'UNSUPPORTED', 'Wan documents Batch unsupported');
  assert.equal(laneFor('alibaba', '/alibaba/api/v1/services/aigc/video-synthesis').id, 'alibaba.wan', 'media endpoint is not misfiled under the text lane');
  assert.equal(laneFor('alibaba', '/alibaba/compatible-mode/v1/chat/completions').id, 'alibaba.text');
  assert.equal(st('anthropic', '/anthropic/v1/messages', 'flex'), 'UNSUPPORTED');
  assert.equal(st('gemini', 'https://g/v1beta/interactions', 'batch'), 'UNSUPPORTED');
  for (const p of ['kimi', 'zai', 'deepseek']) assert.notEqual(st(p, `/${p}/v1/chat/completions`), 'IMPLEMENTED_DETERMINISTIC', `${p}: no Batch lane claimed`);
});
finishEvidenceSuite('v6.8.3.2 Gate C — shared Batch offer/status, Decision Lab entry, generative lanes explicit · $0');

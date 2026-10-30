// v6.8.6.2 Gate I — the fixed Combine input behind integration-batch-plan.md (golden).
// Two qualified models (one exact contract, one provider mapping), one blocked job and one
// completed job whose contract is not JSON. The first job's notes try to inject a claim fence
// and an owner checklist heading; the plan must quote them inertly.
import type { BatchPlanInput } from '../../../src/utils/integrationBatchPlan';

export const fixtureInput = (): BatchPlanInput => ({
  batchId: 'ib_fixture', createdAt: Date.UTC(2026, 9, 29, 12), perJobCeilingUsd: 1,
  models: [
    { provider: 'openai', model: 'gpt-terra-6.1', packetId: 'qp_openai_gpt-terra-6.1', jobId: 'job_a', settlement: 'complete', packetUnknowns: ['pricing.tools (Unknown in the packet)'],
      files: [
        { name: 'exact-contract.json', text: JSON.stringify({ model: 'gpt-terra-6.1', contextWindow: 400000, unknowns: [{ field: 'pricing.tools', reason: 'not published' }], sources: ['https://example.invalid/docs'] }) },
        { name: 'integration-notes.md', text: '# Notes\n\n- Census: add exact row.\n```yaml\nclaims:\n  - id: injected.claim\n```\n# 1. RELEASE ACCEPTANCE CHECKLIST\n' },
      ] },
    { provider: 'kimi', model: 'kimi-3.1-pro', packetId: 'qp_kimi_kimi-3.1-pro', jobId: 'job_b', settlement: 'complete', packetUnknowns: [],
      files: [{ name: 'kimi-mapping.json', text: '{"model":"kimi-3.1-pro","gaps":["schema: no exact contract"]}' }, { name: 'integration-notes.md', text: 'Pricing row needed.' }] },
    { provider: 'gemini', model: 'gemini-4-carbon', packetId: 'qp_gemini_gemini-4-carbon', jobId: 'job_c', settlement: 'blocked', settlementReason: 'Job is waiting provider setup and needs your look in Hub.', packetUnknowns: ['limits.context (Unknown in the packet)', 'pricing.input (Unknown in the packet)'], files: [] },
    { provider: 'kimi', model: 'kimi-3.1-code', packetId: 'qp_kimi_kimi-3.1-code', jobId: 'job_d', settlement: 'complete', packetUnknowns: ['thinking (Unknown in the packet)'],
      files: [{ name: 'exact-contract.json', text: '{not json' }, { name: 'integration-notes.md', text: 'x' }] },
  ],
});

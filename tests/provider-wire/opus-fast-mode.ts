// v6.6.6.6 Gate E3 — Opus 5.5 Fast Mode request shape, through the REAL
// Anthropic transport (fetch captured; nothing leaves the process) and the Hub
// admission/runTurn path. Fast Mode is sent only where the exact contract says so.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendClaudeMessage, claudeFastModeRequest } from '../../src/utils/anthropic';
import { resolveHubRequest } from '../../src/utils/hubModelContract';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { scriptedEngine, role, until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

type Captured = { url: string; body: Record<string, unknown>; headers: Record<string, string> };
async function capture(model: string, speed?: 'fast'): Promise<Captured> {
  let got: Captured | null = null;
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    got = { url: String(url), body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> };
    const sse = 'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":0}}}\n\nevent: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n';
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try {
    await sendClaudeMessage('sk-ant-test', [{ role: 'user', content: 'hi' }], { model, systemPrompt: '', maxTokens: 64, temperature: 1, speed } as never, () => {}, () => {}, () => {});
  } catch { /* the captured request is what matters */ } finally { globalThis.fetch = orig; }
  assert.ok(got, 'a request was built');
  return got!;
}

await provesAsync({ claim: 'models.opus_fast_mode', id: 'v6666.e.opus_fast_wire', evidence: 'wire-request', sourceRef: 'src/utils/anthropic.ts sendClaudeMessage ← claudeFastModeRequest ← exact contract' }, async () => {
  const fast = await capture('claude-opus-5-5', 'fast');
  assert.equal(fast.body.speed, 'fast', 'body carries speed:"fast"');
  assert.ok(String(fast.headers['anthropic-beta'] ?? '').split(',').includes('fast-mode-2026-02-01'), 'beta header fast-mode-2026-02-01');
  assert.equal(fast.body.model, 'claude-opus-5-5');
  const std = await capture('claude-opus-5-5');
  assert.equal(std.body.speed, undefined, 'standard Opus sends no speed');
  assert.ok(!String(std.headers['anthropic-beta'] ?? '').includes('fast-mode'), 'and no fast-mode beta');
});

await provesAsync({ claim: 'models.opus_fast_mode', id: 'v6666.e.fast_not_inferred_elsewhere', evidence: 'wire-request', sourceRef: 'anthropic.ts claudeFastModeRequest (contract-gated)' }, async () => {
  const sonnet = await capture('claude-sonnet-5', 'fast');
  assert.equal(sonnet.body.speed, undefined, 'a model without a priced Fast contract never receives speed');
  assert.ok(!String(sonnet.headers['anthropic-beta'] ?? '').includes('fast-mode'));
  assert.equal(claudeFastModeRequest('claude-opus-5-6', 'fast'), null, 'no family inference: Opus 5.6 is not Opus 5.5');
});

proves({ claim: 'models.opus_fast_mode', id: 'v6666.e.hub_admission', evidence: 'production-behavior', sourceRef: 'hubModelContract.ts resolveHubRequest speed' }, () => {
  assert.equal(resolveHubRequest('anthropic', 'claude-opus-5-5', { speed: 'fast' }).admitted.speed, 'fast');
  assert.equal(resolveHubRequest('xai', 'grok-4.7', { speed: 'fast' }).admitted.speed, 'fast', 'v6.8.8.12 s2B: xAI Priority has a price and a request shape');
  const grok = resolveHubRequest('xai', 'grok-4.20', { speed: 'fast' });
  assert.equal(grok.admitted.speed, undefined); assert.ok(grok.dropped.find(d => d.field === 'speed')!.reason.length > 0);
  const sol = resolveHubRequest('openai', 'gpt-6-sol', { speed: 'fast' });
  assert.equal(sol.admitted.speed, 'fast', 'v6.8.8.12 s2A: GPT-6 Sol has a request shape now (service_tier on Responses)');
  const astra = resolveHubRequest('openai', 'gpt-6.1-terra', { speed: 'fast' });
  assert.equal(astra.admitted.speed, undefined, 'a model without fast mode drops it with a reason');
  assert.ok(astra.dropped.find(d => d.field === 'speed')!.reason.length > 0);
});

await provesAsync({ claim: 'models.opus_fast_mode', id: 'v6666.e.hub_runturn_carries_speed', evidence: 'production-behavior', sourceRef: 'hub.ts runHubWorkerTurn → deps.runTurn({ speed }) + requestConfig.sent' }, async () => {
  await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
  const j = newJob('Fast', '', 'Say hi.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false } as never);
  j.roles = [role('w', 'anthropic', 'claude-opus-5-5', { requestedModelConfig: { speed: 'fast' } } as never), role('x', 'xai', 'grok-4.20', { requestedModelConfig: { speed: 'fast' } } as never)];
  j.tasks = [
    { id: 'a', title: 'Opus task', detail: 'hi', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0 },
    { id: 'b', title: 'Grok task', detail: 'hi', roleId: 'x', status: 'todo', dependsOn: [], createdBy: 'you', order: 1, spendUsd: 0 },
  ] as never;
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  const eng = scriptedEngine({});
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && getJobs().find(x => x.id === j.id)!.status !== 'running', 'settle');
  const opus = eng.calls.find(c => c.title === 'Opus task')!.args as { speed?: string };
  const grok = eng.calls.find(c => c.title === 'Grok task')!.args as { speed?: string };
  assert.equal(opus.speed, 'fast', 'the admitted speed reaches the sender');
  assert.equal(grok.speed, undefined, 'a dropped speed never reaches the sender');
  const t = getJobs().find(x => x.id === j.id)!.tasks.find(x => x.id === 'a')!;
  assert.equal(t.requestConfig?.sent.speed, 'fast', 'the receipt records what was sent');
});

finishEvidenceSuite('v6.6.6.6 Gate E3 — Opus 5.5 Fast Mode request shape');

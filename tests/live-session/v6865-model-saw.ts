// v6.8.6.5 Gate 4b — "what the model saw": one record per model call, captured at the final packing step, metadata only.
// TAI (local Qwen and a cloud lane), Chat and Projects itemize; the broker records every text-model call. Fake transports,
// fake providers, synthetic data. $0, no network, no paid call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { runCloudLane, resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { inferenceFetch } from '../../src/utils/inferenceBroker';
import { buildProjectSystemPrompt, buildSourceManifest } from '../../src/utils/projectModel';
import { PER_FILE_CHAR_BUDGET, newProject } from '../../src/utils/projectChat';
import { listModelSaw, noteSupplied, useMemoryModelSawForTests, setFullPayloads, requestDigest, surfaceOf } from '../../src/utils/knowing/modelSaw';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6865.model_saw' };
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 }) as unknown as TaiTurnV1;
const reply = (id: string, text: string) => ({ id, role: 'assistant', responseId: id, source: 'qwen-local', generatedText: text, delivery: 'heard' }) as unknown as TaiTurnV1;
const settle = () => new Promise(r => setTimeout(r, 20));
useMemoryModelSawForTests(true);

await provesAsync({ ...C, id: 'v6865.g4b.tai_local_records_sent_kept_and_lineage', evidence: 'production-behavior', sourceRef: 'qwenResponder finally → recordModelSaw (sent history, worker-kept, summary lineage, digest)' }, async () => {
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'b'.repeat(64), fixture: false, contextTokens: 16384 };
  let body = '';
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/local/', '');
    if (path === 'status') return Response.json({ state: 'ready', health: { identity }, configured: { pythonExists: true, modelExists: true } });
    if (path === 'generate') {
      body = String(init!.body); const id = JSON.parse(body).requestId;
      return new Response([{ type: 'started', requestId: id, identity }, { type: 'context', requestId: id, promptTokens: 777, retainedIndexes: [0, 1, 4, 5, 6] }, { type: 'text', requestId: id, text: 'ok' }, { type: 'completed', requestId: id, metrics: { promptTokens: 777 } }].map(l => JSON.stringify(l)).join('\n') + '\n');
    }
    return Response.json({ ok: true }, { status: 202 });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl, systemPrompt: 'You are TAI.' });
  await q.prepare!(new AbortController().signal);
  const summary = user('assist-summary', 'Earlier summary');
  await q.respond('now', { currentTurnId: 'cur', summaryCovers: ['old1', 'old2'], history: [summary, user('u1', 'one'), reply('a1', 'uno'), user('u2', 'two'), reply('a2', 'dos')] } as never);
  await settle();
  const [r] = await listModelSaw({ surface: 'tai' });
  assert.equal(r.provider, 'qwen-local'); assert.equal(r.model, identity.id, 'the model actually used');
  assert.deepEqual(r.supplied.filter(s => s.kind !== 'current-turn').map(s => s.id), ['assist-summary', 'u2', 'a2'], 'what the worker kept, not what the browser sent');
  assert.deepEqual(r.omitted.map(o => [o.id, o.reason]), [['u1', 'worker token budget'], ['a1', 'worker token budget']]);
  assert.deepEqual(r.summaries, [{ id: 'assist-summary', parents: ['old1', 'old2'], covered: ['old1', 'old2'] }]);
  assert.deepEqual(r.budget, { basis: 'measured', inputTokens: 777, chars: r.budget.chars });
  assert.equal(r.destination.offDevice, false);
  assert.equal(r.requestDigest, await requestDigest(body));
  assert.equal(r.payload, undefined, 'metadata only by default');
  assert.equal(r.coverage, 'itemized');
});

await provesAsync({ ...C, id: 'v6865.g4b.tai_cloud_lane_records_off_device', evidence: 'production-behavior', sourceRef: 'cloudLane.runCloudLaneNow → recordModelSaw before the Shortcut runs' }, async () => {
  resetCloudLaneReadinessForTests();
  const run = (async (name: string) => ({ name, outcome: 'ok', text: 'Cloud answer.', exitCode: 0, ms: 5, outputBytes: 13, outputKind: 'text' }) as ShortcutRunResult) as never;
  const list = (async () => ({ names: [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt], folderMissing: false, ms: 1 })) as never;
  const before = (await listModelSaw({ surface: 'tai' })).length;
  await runCloudLane('apple-cloud', 'Plan my week', { turnIndex: 2, currentTurnId: 'c1', history: [user('u1', 'hello'), reply('a1', 'hi')] } as never, { trigger: 'explicit', deps: { run, list, prefs: () => ({ ...CLOUD_PREF_DEFAULTS }), readinessTtlMs: 0, bridgeDelayMs: 10_000 } as never });
  await settle();
  const rows = await listModelSaw({ surface: 'tai' });
  assert.equal(rows.length, before + 1, 'exactly one record for one call');
  const r = rows[0];
  assert.equal(r.destination.offDevice, true, 'Private Cloud Compute counts as off-device');
  assert.deepEqual(r.supplied.map(s => s.id), ['u1', 'a1', 'c1']);
  assert.ok(r.requestDigest.length === 64);
});

proves({ ...C, id: 'v6865.g4b.j08_pinned_label_follows_packing', evidence: 'production-behavior', sourceRef: 'projectModel.pinnedCoverage → buildSourceManifest label + BuiltProjectPrompt.coverage' }, () => {
  const big = { id: 'f1', name: 'big.md', text: 'x'.repeat(PER_FILE_CHAR_BUDGET + 5000), addedAt: 0 };
  const small = { id: 'f2', name: 'small.md', text: 'tiny', addedAt: 0 };
  const other = { id: 'f3', name: 'other.md', text: 'not pinned', addedAt: 0 };
  const project = { ...newProject('P'), files: [big, small, other], pinnedFileIds: ['f1', 'f2'] } as never;
  const m = buildSourceManifest(project).text;
  assert.match(m, /big\.md.*PINNED — first 20,000 characters included above \(cut at the packing limit/);
  assert.match(m, /small\.md.*PINNED — full body included above/);
  const cov = buildProjectSystemPrompt(project).coverage;
  assert.deepEqual(cov.map(c => [c.name, c.extent, c.suppliedChars]), [['big.md', 'partial', PER_FILE_CHAR_BUDGET], ['small.md', 'full', 4], ['other.md', 'listed', 0]]);
});

await provesAsync({ ...C, id: 'v6865.g4b.broker_records_projects_itemized_and_chat_by_kind', evidence: 'production-behavior', sourceRef: 'inferenceBroker.inferenceFetch → recordBrokerSaw (+ noteSupplied detail by action id)' }, async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}')) as typeof fetch;
  try {
    noteSupplied('proj-turn-1', { turnId: 'proj-turn-1', conversationId: 'chat-1', supplied: [{ id: 'big.md', kind: 'project-file', revision: 'h1', chars: 20000, extent: 'partial', span: { unit: 'chars', start: 1, end: 20000 } }], omitted: [{ id: 'big.md', kind: 'project-file', reason: 'rest of the body not supplied' }] });
    const body = JSON.stringify({ model: 'claude-x', messages: [{ role: 'user', content: 'hi' }] });
    await inferenceFetch({ actionId: 'proj-turn-1', surface: 'projects', provider: 'anthropic', model: 'claude-x', endpoint: '/anthropic/v1/messages' } as never, '/anthropic/v1/messages', { method: 'POST', body });
    await inferenceFetch({ actionId: 'chat-turn-1', surface: 'anthropic', provider: 'anthropic', model: 'claude-x', endpoint: '/anthropic/v1/messages', finalMessageCount: 6, context: [{ source: 'Attachments', chars: 120, items: 1 }] } as never, '/anthropic/v1/messages', { method: 'POST', body });
    await inferenceFetch({ actionId: 'emb', surface: 'Semantic Search', provider: 'openai', model: 'text-embedding-3-small', endpoint: '/openai/v1/embeddings', kind: 'embedding' } as never, '/openai/v1/embeddings', { method: 'POST', body: '{}' });
    await settle();
    const [p] = await listModelSaw({ surface: 'projects' });
    assert.equal(p.coverage, 'itemized'); assert.equal(p.turnId, 'proj-turn-1'); assert.equal(p.supplied[0].extent, 'partial');
    assert.equal(p.requestDigest, await requestDigest(body)); assert.equal(p.destination.offDevice, true);
    const [c] = await listModelSaw({ surface: 'chat' });
    assert.equal(c.coverage, 'kinds');
    assert.deepEqual(c.supplied.map(s => s.id), ['Attachments', 'conversation']);
    assert.deepEqual(c.supplied[1].span, { unit: 'messages', start: 1, end: 6 });
    assert.equal((await listModelSaw()).filter(r => /embedding/.test(r.model)).length, 0, 'embedding calls are not model turns');
    setFullPayloads(true);
    await inferenceFetch({ actionId: 'chat-turn-2', surface: 'anthropic', provider: 'anthropic', model: 'claude-x', endpoint: '/anthropic/v1/messages' } as never, '/anthropic/v1/messages', { method: 'POST', body });
    await settle();
    assert.equal((await listModelSaw({ surface: 'chat' }))[0].payload, body, 'full payload only when the owner turned it on');
    setFullPayloads(false);
  } finally { globalThis.fetch = realFetch; }
  assert.deepEqual(['Projects', 'roundtable seat', 'Hub step', 'TAI · Apple Cloud', 'TIA · Apple Cloud', 'openai'].map(surfaceOf), ['projects', 'roundtable', 'hub', 'tai', 'tai', 'chat']);
});

finishEvidenceSuite('v6.8.6.5 Gate 4b — what the model saw (fixtures)');

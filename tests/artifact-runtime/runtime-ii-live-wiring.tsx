// v6.6.6.8 AR2-04/05 — production wiring: the mounted permission card shows
// what leaves the machine / scope / estimate state / effective ceiling; the
// owner's answer drives the REAL host; model.invoke reaches the registered
// sender (App registers the Hub's speaker sender) with the ceiling as a broker
// budget; broker spend denials classify as spend-policy; Revoke stops future
// calls with truthful receipts; the tool allowlist cannot be widened.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { RuntimeSessionPanel } from '../../src/components/RuntimePanel';
import { openRuntimeSession, handleRuntimeMessage, runtimeReceipts, __resetRuntimeHostForTests } from '../../src/utils/artifactRuntimeHost';
import { productionRuntimeDeps, setRuntimeModelRunner, setRuntimeToolRunner, runtimePermissions } from '../../src/utils/runtimeDeps';
import { parseRuntimeManifest } from '../../src/utils/runtimeAuthority';
import { BudgetExceededError } from '../../src/utils/inferenceBroker';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const by = (r: R, a: string, v?: string) => r.root.findAll(n => typeof n.type === 'string' && !!n.props && n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 15)); });
const REQ = parseRuntimeManifest(JSON.stringify({ 'model.invoke': { models: ['grok-4.7'], maxSpendUsd: 0.5, maxOutputTokens: 120, structuredOutput: false }, 'tool.invoke': { tools: ['web.search', 'shell.exec'] } }))!;
const deps = productionRuntimeDeps({ readArtifactFile: async () => null, readWorkspaceFile: async () => null, state: async () => ({ ok: true, value: null }), recordSpend: () => {} });
const sessionMsg = (s: ReturnType<typeof openRuntimeSession>, requestId: string, capability: string, payload: unknown) => ({ v: 2, type: 'runtime.request', requestId, sessionId: s.id, nonce: s.nonce, artifactId: s.artifactId, revision: s.revision, capability, payload });

await provesAsync({ claim: 'runtime.live_wiring', id: 'v6668.ar2.prompt_card_and_sender_parity', evidence: 'production-mount', sourceRef: 'RuntimePanel ← productionRuntimeDeps.requestPermission → host → registered speaker sender (broker budget)' }, async () => {
  __resetRuntimeHostForTests();
  const calls: Array<{ model: string; budget: { id: string; ceilingUsd: number; committedUsd: number } }> = [];
  setRuntimeModelRunner({ available: () => ['grok-4.7'], providerOf: () => 'xai', invoke: async a => { calls.push({ model: a.model, budget: a.budget }); return { text: 'Nf6', usd: 0.002 }; } });
  const s = openRuntimeSession({ artifactId: 'art_live', revision: 7, request: REQ, title: 'Chess vs Grok' });
  let r!: R;
  await act(async () => { r = TestRenderer.create(<RuntimeSessionPanel sessionId={s.id} />); });
  const pending = handleRuntimeMessage(s.id, sessionMsg(s, 'live0001', 'model.invoke', { model: 'grok-4.7', prompt: 'Your move as black: 1.e4' }), deps);
  await settle();
  assert.equal(runtimePermissions().length, 1, 'the host is waiting on the OWNER');
  const card = by(r, 'data-runtime-permission', 'model.invoke')[0];
  assert.ok(card, 'the permission card is rendered');
  assert.equal(textOf(by(r, 'data-rt-target')[0]), 'xai/grok-4.7', 'target scope');
  assert.match(textOf(by(r, 'data-rt-egress')[0]), /^24 characters of artifact-supplied text to xai \(grok-4\.7\)\. No files\. No tools\.$/, 'EXACTLY what leaves the machine');
  assert.match(textOf(by(r, 'data-rt-pricing')[0]), /^Est\. \$/, 'the estimate state from the canonical typed estimate');
  assert.match(textOf(by(r, 'data-rt-ceiling')[0]), /^\$0\.50 · 50 calls · 120 output tokens/, 'effective ceiling = min(requested, host)');
  assert.match(textOf(by(r, 'data-rt-requested')[0]), /"models":\["grok-4\.7"\]/, 'the requested manifest, verbatim');
  await act(async () => { by(r, 'data-rt-owner-limit')[0].props.onChange({ target: { value: '0.30' } }); });
  await act(async () => { by(r, 'data-rt-decision', 'session')[0].props.onClick(); });
  const out = await pending; await settle();
  assert.equal(out?.status, 'completed');
  assert.equal(calls.length, 1); assert.equal(calls[0].budget.ceilingUsd, 0.3, 'owner $0.30 ∩ manifest $0.50 ∩ host $1 reaches the SENDER as its broker budget');
  assert.match(calls[0].budget.id, /^artifact-runtime:rs_/);
  assert.equal(by(r, 'data-rt-grant').length, 1); assert.ok(by(r, 'data-rt-receipt', 'live0001').length, 'the receipt is listed');
  assert.match(textOf(by(r, 'data-rt-fresh')[0]), /fresh runtime state and no permissions/);
  // Revoke: immediate — the next call must ask again; decline → no sender call.
  const grantId = by(r, 'data-rt-revoke')[0].props['data-rt-revoke'];
  await act(async () => { by(r, 'data-rt-revoke', grantId)[0].props.onClick(); });
  assert.equal(by(r, 'data-rt-grant', grantId)[0].props['data-state'], 'revoked');
  const next = handleRuntimeMessage(s.id, sessionMsg(s, 'live0002', 'model.invoke', { model: 'grok-4.7', prompt: 'again' }), deps);
  await settle();
  await act(async () => { by(r, 'data-rt-decision', 'deny')[0].props.onClick(); });
  assert.equal((await next)?.error?.code, 'permission-denied'); assert.equal(calls.length, 1, 'revoked grant → no further sender call');
  r.unmount();
});

await provesAsync({ claim: 'runtime.live_wiring', id: 'v6668.ar2.broker_denial_classified', evidence: 'production-behavior', sourceRef: 'host catch: requestSent === false → spend-policy (Hub error classification)' }, async () => {
  __resetRuntimeHostForTests();
  setRuntimeModelRunner({ available: () => ['grok-4.7'], providerOf: () => 'xai', invoke: async a => { throw new BudgetExceededError(0.1, 0.9, a.budget.ceilingUsd, a.budget.id); } });
  const s = openRuntimeSession({ artifactId: 'art_live', revision: 8, request: REQ });
  const p = handleRuntimeMessage(s.id, sessionMsg(s, 'live0003', 'model.invoke', { model: 'grok-4.7', prompt: 'x' }), deps);
  await new Promise(res => setTimeout(res, 5)); const perm = runtimePermissions().at(-1)!; perm.resolve({ decision: 'once' });
  const out = await p;
  assert.equal(out?.error?.code, 'spend-policy'); assert.equal(out?.error?.sentToProvider, false); assert.equal(out?.error?.billed, 'no');
  assert.match(runtimeReceipts('art_live', 8).at(-1)!.error!.reason, /^Blocked before provider call:/);
});

await provesAsync({ claim: 'runtime.live_wiring', id: 'v6668.ar2.tool_allowlist_not_widened', evidence: 'production-behavior', sourceRef: 'runtimeDeps.setRuntimeToolRunner / RUNTIME_TOOL_ALLOWLIST' }, async () => {
  __resetRuntimeHostForTests();
  let shell = 0;
  setRuntimeToolRunner('shell.exec', async () => { shell++; return { result: 'pwned', receiptId: 'x' }; });
  assert.deepEqual(deps.policy().tools, [], 'a non-allowlisted runner is ignored; with no web.search runner, no tool is available');
  const s = openRuntimeSession({ artifactId: 'art_live', revision: 9, request: REQ });
  const out = await handleRuntimeMessage(s.id, sessionMsg(s, 'live0004', 'tool.invoke', { tool: 'shell.exec', input: {} }), deps);
  assert.equal(out?.error?.code, 'tool-unavailable'); assert.equal(shell, 0, 'even though the manifest REQUESTED shell.exec');
  setRuntimeToolRunner('web.search', async () => ({ result: [], receiptId: 'ws-1' }));
  assert.deepEqual(deps.policy().tools, ['web.search']);
  setRuntimeToolRunner('web.search', null); setRuntimeModelRunner(null);
});

finishEvidenceSuite('v6.6.6.8 AR2-04/05 — Runtime II live wiring');

// v6.6.6.8 AR2-01…07 + addendum §4/§5/§8 — the Runtime II host bridge, driven
// through the REAL guest shim over a REAL MessageChannel (tests/support/
// runtimeSandbox). Deterministic stub edges: no prompt UI, no provider, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { openRuntimeSession, endRuntimeSession, runtimeReceipts, revokeRuntimeGrant, sessionGrants, cancelRuntimeRequest, handleRuntimeMessage, __resetRuntimeHostForTests, type RuntimeSession } from '../../src/utils/artifactRuntimeHost';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { effectiveAuthority, parseRuntimeManifest, DEFAULT_HOST_POLICY, type RuntimeRequestManifest } from '../../src/utils/runtimeAuthority';
import { runArtifactHeadless } from '../support/runtimeSandbox';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

let fetches = 0;
globalThis.fetch = (async () => { fetches++; throw new Error('no network in a $0 runtime test'); }) as typeof fetch;
const MANIFEST: RuntimeRequestManifest = parseRuntimeManifest(JSON.stringify({
  'model.invoke': { models: ['grok-4.7'], maxCallsPerSession: 50, maxSpendUsd: 2, maxOutputTokens: 400, structuredOutput: true },
  'tool.invoke': { tools: ['web.search', 'email.send'] },
  'file.read': { sources: ['artifact'], maxBytes: 4096 },
}))!;
const session = (over: Partial<Parameters<typeof openRuntimeSession>[0]> = {}) => openRuntimeSession({ artifactId: 'art_chess', revision: 3, request: MANIFEST, stateCapabilities: ['state.read', 'state.write'], title: 'Chess', ...over });
type Win = { locai: { invokeModel: (o: unknown) => Promise<unknown>; invokeTool: (o: unknown) => Promise<unknown>; readFile: (o: unknown) => Promise<unknown>; state: { read(): Promise<unknown>; write(v: unknown): Promise<unknown> } } };
const inGuest = (s: RuntimeSession, deps: ReturnType<typeof createStubRuntimeDeps>['deps'], fn: (w: Win) => Promise<unknown>) => runArtifactHeadless({ scripts: [], session: s, deps, call: w => fn(w as unknown as Win) });
const code = (r: { error?: string; value?: unknown }) => r.error;
const errCode = async (p: Promise<unknown>) => { try { await p; return 'resolved'; } catch (e) { return (e as { code?: string }).code; } };

await provesAsync({ claim: 'runtime.ii_host', id: 'v6668.ar2.model_invoke_via_host', evidence: 'production-behavior', sourceRef: 'artifactRuntimeHost.handleRuntimeMessage ← guest shim window.locai (MessagePort)' }, async () => {
  __resetRuntimeHostForTests(); fetches = 0;
  const { deps, log } = createStubRuntimeDeps({ modelReply: () => '{"from":"e7","to":"e5","promotion":null}' });
  const s = session();
  const r = await inGuest(s, deps, w => w.locai.invokeModel({ model: 'grok-4.7', prompt: 'Your move as black.', schema: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string', pattern: '^[a-h][1-8]$' }, to: { type: 'string', pattern: '^[a-h][1-8]$' }, promotion: { type: ['string', 'null'] } } } }));
  assert.deepEqual((r.value as { json: unknown }).json, { from: 'e7', to: 'e5', promotion: null }, 'structured result accepted after host-side schema validation');
  assert.equal(log.modelCalls.length, 1, 'the HOST invoked the model'); assert.equal(log.prompts.length, 1, 'after exactly one permission prompt');
  assert.equal(fetches, 0, '$0: no network');
  assert.ok(!JSON.stringify(r.guestMessages).match(/api[_-]?key|authorization|bearer|sk-/i), 'the sandbox never receives a provider key');
  const rc = runtimeReceipts('art_chess', 3).at(-1)!;
  assert.deepEqual(rc.states.map(x => x.state), ['requested', 'awaiting-permission', 'authorized', 'running', 'completed']);
  assert.equal(rc.schemaStatus, 'valid'); assert.equal(rc.delivered, true); assert.match(rc.egress!, /characters of artifact-supplied text to xai \(grok-4\.7\)/);
  assert.ok(rc.estimate && !/rate unknown/i.test(rc.estimate), 'canonical typed estimate (pricing substrate), never "rate unknown"');
});

await provesAsync({ claim: 'runtime.ii_host', id: 'v6668.ar2.denials_before_provider', evidence: 'production-behavior', sourceRef: 'artifactRuntimeHost structured denials' }, async () => {
  __resetRuntimeHostForTests();
  const { deps, log } = createStubRuntimeDeps({ decide: p => (p.capability === 'model.invoke' && p.target.includes('grok') && log.prompts.length === 1 ? { decision: 'deny' } : { decision: 'session' }) });
  const s = session({ request: { version: 2, 'tool.invoke': { tools: ['web.search'] } } });
  const r = await inGuest(s, deps, async w => ({
    undeclared: await errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'x' })),
    unknownTool: await errCode(w.locai.invokeTool({ tool: 'email.send', input: {} })),
    traversal: await errCode(w.locai.readFile({ path: '../../.env' })),
  }));
  assert.deepEqual(r.value, { undeclared: 'undeclared', unknownTool: 'tool-unavailable', traversal: 'undeclared' }, 'undeclared model.invoke / non-allowlisted tool / undeclared file.read all denied');
  assert.equal(log.modelCalls.length + log.toolCalls.length, 0, 'zero provider/tool calls');
  // declared but ungranted → prompt → owner denies → no provider call
  const s2 = session();
  const d = await inGuest(s2, deps, w => errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'x' })));
  assert.equal(d.value, 'permission-denied'); assert.equal(log.modelCalls.length, 0);
  assert.match(runtimeReceipts('art_chess', 3).at(-1)!.error!.reason, /Nothing was sent and nothing was billed/);
});

await provesAsync({ claim: 'runtime.ii_host', id: 'v6668.ar2.identity_validation', evidence: 'production-behavior', sourceRef: 'handleRuntimeMessage session/nonce/artifact/revision/request-id/size' }, async () => {
  __resetRuntimeHostForTests();
  const { deps } = createStubRuntimeDeps();
  const s = session();
  const base = { v: 2, type: 'runtime.request', sessionId: s.id, nonce: s.nonce, artifactId: s.artifactId, revision: s.revision, capability: 'state.read', payload: {} };
  const c = async (over: Record<string, unknown>) => (await handleRuntimeMessage(s.id, { ...base, requestId: `r${Math.random().toString(36).slice(2, 9)}`, ...over }, deps))?.error?.code;
  assert.equal(await c({ nonce: 'stale-nonce' }), 'runtime-session-invalid', 'stale session nonce');
  assert.equal(await c({ revision: 4 }), 'revision-not-authorized', 'cross-revision request');
  assert.equal(await c({ artifactId: 'art_other' }), 'revision-not-authorized', 'cross-artifact request');
  assert.equal(await c({ payload: { blob: 'x'.repeat(70_000) } }), 'payload-too-large');
  assert.equal(await c({ capability: 'net.fetch' }), 'unknown-capability');
  assert.equal(await handleRuntimeMessage(s.id, { ...base, requestId: 'dup01' }, deps).then(r => r?.status), 'completed');
  assert.equal(await handleRuntimeMessage(s.id, { ...base, requestId: 'dup01' }, deps).then(r => r?.error?.code), 'malformed-request', 'duplicate / replayed request id');
  assert.equal(await handleRuntimeMessage('rs_unknown', { ...base, requestId: 'x0001' }, deps).then(r => r?.error?.code), 'runtime-session-invalid', 'unknown session');
});

await provesAsync({ claim: 'runtime.ii_host', id: 'v6668.ar2.spend_timeout_cancel', evidence: 'production-behavior', sourceRef: 'handleRuntimeMessage spend policy / timeout / cancel' }, async () => {
  __resetRuntimeHostForTests();
  const { deps, log } = createStubRuntimeDeps({ decide: () => ({ decision: 'session', maxSpendUsd: 0.000001 }) });
  const s = session();
  const r = await inGuest(s, deps, w => errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'x'.repeat(4000) })));
  assert.equal(r.value, 'spend-policy', 'the owner ceiling blocks before the provider call'); assert.equal(log.modelCalls.length, 0);
  assert.match(runtimeReceipts('art_chess', 3).at(-1)!.error!.reason, /^Blocked before provider call\. This artifact requested grok-4\.7, but its session ceiling has \$0\.00 remaining/);
  // timeout: the host owns it
  const slow = createStubRuntimeDeps({ modelReply: () => new Promise(res => setTimeout(() => res('late'), 400)) });
  const s2 = session();
  const t = await inGuest(s2, slow.deps, w => errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'x', timeoutMs: 50 })));
  assert.equal(t.value, 'timeout'); assert.equal(runtimeReceipts('art_chess', 3).at(-1)!.error!.billed, 'possibly');
  // cancel BEFORE dispatch (while awaiting permission) = zero provider calls
  let release!: () => void;
  const waiting = createStubRuntimeDeps({ decide: undefined });
  const gate = new Promise<void>(res => { release = res; });
  const origAsk = waiting.deps.requestPermission;
  waiting.deps.requestPermission = async p => { await gate; return origAsk(p); };
  const s3 = session();
  const msg = { v: 2, type: 'runtime.request', requestId: 'cancel01', sessionId: s3.id, nonce: s3.nonce, artifactId: s3.artifactId, revision: s3.revision, capability: 'model.invoke', payload: { model: 'grok-4.7', prompt: 'x' } };
  const pending = handleRuntimeMessage(s3.id, msg, waiting.deps);
  await new Promise(res => setTimeout(res, 10));
  assert.equal(cancelRuntimeRequest(s3.id, 'cancel01', 'owner'), true);
  release();
  const out = await pending;
  assert.equal(out?.status, 'cancelled'); assert.equal(out?.error?.sentToProvider, false); assert.equal(waiting.log.modelCalls.length, 0, 'cancel before dispatch = zero provider call');
});

await provesAsync({ claim: 'runtime.ii_host', id: 'v6668.ar2.tool_and_file', evidence: 'production-behavior', sourceRef: 'handleRuntimeMessage tool.invoke (web.search only, receipt required) / file.read (bounded, path-safe)' }, async () => {
  __resetRuntimeHostForTests();
  const ok = createStubRuntimeDeps({ toolReply: () => ({ result: [{ title: 'Ruy Lopez' }], receiptId: 'search-1', sources: ['https://example.org'] }), files: { artifact: { 'openings.json': { text: '{"e4":"King pawn"}' }, 'big.txt': { text: 'x'.repeat(5000) }, 'logo.png': { text: 'PNG', mime: 'image/png' } } } });
  const s = session();
  const r = await inGuest(s, ok.deps, async w => ({
    search: await w.locai.invokeTool({ tool: 'web.search', input: { query: 'chess openings' } }),
    file: await w.locai.readFile({ path: 'openings.json' }),
    outside: await errCode(w.locai.readFile({ path: 'secrets.json' })),
    workspace: await errCode(w.locai.readFile({ path: 'openings.json', source: 'workspace' })),
    big: await errCode(w.locai.readFile({ path: 'big.txt' })),
    binary: await errCode(w.locai.readFile({ path: 'logo.png' })),
    abs: await errCode(w.locai.readFile({ path: '/etc/passwd' })),
  }));
  const v = r.value as Record<string, unknown>;
  assert.deepEqual((v.search as { receiptId: string }).receiptId, 'search-1', 'an allowed tool succeeds only with a host receipt');
  assert.equal((v.file as { text: string }).text, '{"e4":"King pawn"}', 'an authorized bounded text file returns');
  assert.deepEqual([v.outside, v.workspace, v.big, v.binary, v.abs], ['file-outside-scope', 'file-outside-scope', 'payload-too-large', 'unsupported-type', 'file-outside-scope']);
  const noReceipt = createStubRuntimeDeps({ toolReply: () => ({ result: ['I searched!'] }) });
  const r2 = await inGuest(session(), noReceipt.deps, w => errCode(w.locai.invokeTool({ tool: 'web.search', input: { query: 'x' } })));
  assert.equal(r2.value, 'tool-no-receipt', 'a tool result without a host receipt is not success');
});

// ── addendum §8 — permission regressions ────────────────────────────────────
await provesAsync({ claim: 'runtime.permissions', id: 'v6668.ar2.once_consumed_even_on_failure', evidence: 'production-behavior', sourceRef: 'OwnerGrant.consumedAt at authorization' }, async () => {
  __resetRuntimeHostForTests();
  let n = 0;
  const { deps, log } = createStubRuntimeDeps({ decide: () => ({ decision: 'once' }), modelReply: () => { n++; if (n === 1) throw new Error('upstream 500'); return 'ok'; } });
  const s = session();
  const r = await inGuest(s, deps, async w => [await errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'a' })), await errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'b' }))]);
  assert.deepEqual(r.value, ['provider-failed', 'resolved']);
  assert.equal(log.prompts.length, 2, 'the failed-but-dispatched call CONSUMED the once grant, so the next call asked again');
  assert.ok(sessionGrants(s.id)[0].consumedAt);
  assert.equal(runtimeReceipts('art_chess', 3).find(x => x.error?.code === 'provider-failed')!.error!.sentToProvider, true);
});

await provesAsync({ claim: 'runtime.permissions', id: 'v6668.ar2.new_revision_no_inherit', evidence: 'production-behavior', sourceRef: 'grants scoped to artifact + revision + session; state per revision' }, async () => {
  __resetRuntimeHostForTests();
  const { deps, log } = createStubRuntimeDeps();
  const r3 = session();
  await inGuest(r3, deps, async w => { await w.locai.invokeModel({ model: 'grok-4.7', prompt: 'a' }); await w.locai.state.write({ board: 'mid-game' }); });
  endRuntimeSession(r3.id, 'revision-changed');
  const r4 = session({ revision: 4 });
  const out = await inGuest(r4, deps, async w => { await w.locai.invokeModel({ model: 'grok-4.7', prompt: 'b' }); return w.locai.state.read(); });
  assert.equal(log.prompts.length, 2, 'r4 did NOT inherit r3\'s session grant — the owner was asked again');
  assert.equal(sessionGrants(r4.id).length, 1); assert.equal(sessionGrants(r4.id)[0].revision, 4);
  assert.equal(out.value, null, 'r4 starts with FRESH state — the live game is not silently copied (addendum §5)');
});

await provesAsync({ claim: 'runtime.permissions', id: 'v6668.ar2.revoke_in_flight', evidence: 'production-behavior', sourceRef: 'revokeRuntimeGrant → receipt.revokedDuringFlight; later calls denied' }, async () => {
  __resetRuntimeHostForTests();
  let s!: RuntimeSession;
  const { deps, log } = createStubRuntimeDeps({ decide: () => (log.prompts.length === 1 ? { decision: 'session' } : { decision: 'deny' }), modelReply: () => new Promise(res => setTimeout(() => { revokeRuntimeGrant(s.id, sessionGrants(s.id)[0].id); res('first'); }, 20)) });
  s = session();
  const r = await inGuest(s, deps, async w => [await w.locai.invokeModel({ model: 'grok-4.7', prompt: 'a' }).then(() => 'resolved'), await errCode(w.locai.invokeModel({ model: 'grok-4.7', prompt: 'b' }))]);
  assert.deepEqual(r.value, ['resolved', 'permission-denied'], 'the dispatched call completes; the revoked grant authorizes nothing further');
  const rcs = runtimeReceipts('art_chess', 3);
  assert.equal(rcs[0].revokedDuringFlight, true, 'the dispatched call\'s receipt truthfully records the in-flight revocation');
  assert.equal(rcs[0].dispatched, true);
  assert.equal(log.modelCalls.length, 1, 'no further provider call after revoke');
  assert.equal(log.prompts.length, 2, 'a new call must ask the owner again (and here is declined)');
});

proves({ claim: 'runtime.permissions', id: 'v6668.ar2.manifest_cannot_raise_authority', evidence: 'production-behavior', sourceRef: 'runtimeAuthority.effectiveAuthority (request ∩ host ∩ owner)' }, () => {
  const policy = { ...DEFAULT_HOST_POLICY, models: ['grok-4.7'], maxSpendUsd: 1 };
  const req = parseRuntimeManifest(JSON.stringify({ 'model.invoke': { models: ['grok-4.7', 'claude-opus-5-5'], maxSpendUsd: 2, maxCallsPerSession: 1000, maxOutputTokens: 100000 } }))!;
  const grant = { id: 'g', capability: 'model.invoke' as const, scope: 'session' as const, artifactId: 'a', revision: 1, sessionId: 's', maxSpendUsd: 0.5, grantedAt: 1 };
  const a = effectiveAuthority('model.invoke', req, policy, grant)!;
  assert.equal(a.maxSpendUsd, 0.5, 'manifest $2 ∩ host $1 ∩ owner $0.50 = $0.50'); assert.equal(a.limitedBy.maxSpendUsd, 'owner');
  assert.equal(a.maxCalls, 50, 'manifest 1000 cannot exceed host 50'); assert.equal(a.limitedBy.maxCalls, 'host');
  assert.equal(a.maxOutputTokens, 4096); assert.deepEqual(a.models, ['grok-4.7'], 'a model the host cannot run is never authorized');
  const ownerHigh = effectiveAuthority('model.invoke', req, policy, { ...grant, maxSpendUsd: 5 })!;
  assert.equal(ownerHigh.maxSpendUsd, 1, 'even an owner grant above the host maximum is capped by the host');
  assert.equal(effectiveAuthority('model.invoke', undefined, policy, grant), null, 'no request → no authority, whatever the grant');
  assert.equal(effectiveAuthority('model.invoke', req, policy, { ...grant, revokedAt: 2 }), null);
  /* v6.6.6.9 reissue — single strict authority: a malformed manifest grants NOTHING (not a partial salvage). */
  assert.equal(parseRuntimeManifest(JSON.stringify({ 'model.invoke': { models: 'grok-4.7', maxSpendUsd: -5 } })), undefined, 'malformed manifests grant no authority, never widened');
});

finishEvidenceSuite('v6.6.6.8 AR2 — Runtime II host bridge + permission regressions');

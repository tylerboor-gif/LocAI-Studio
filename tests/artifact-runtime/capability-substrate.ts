// v6.6.6.6 Gate M — Artifact Runtime II substrate: an explicit capability space
// (enabled / host-mediated (v6.6.6.8) / reserved / unknown), structured denials, a neutral
// request/receipt envelope, and benchmark capability hooks. No model/tool
// invocation exists: declaring a reserved capability never activates it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { capabilityClass, authorizeCapability, manifestCapabilityReport, artifactReceipts } from '../../src/utils/artifactCapabilities';
import { handleArtifactBridgeRequest, ARTIFACT_BRIDGE_PROTOCOL } from '../../src/utils/artifactRuntimeState';
import { benchmarkById, benchmarkCapabilityProblems, isRunnableBenchmark, BENCHMARKS } from '../../src/data/benchmarks';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'runtime.capability_classes', id: 'v6666.m.three_classes', evidence: 'production-behavior', sourceRef: 'artifactCapabilities.capabilityClass / manifestCapabilityReport' }, () => {
  assert.deepEqual(['state.read', 'state.write'].map(capabilityClass), ['enabled', 'enabled']);
  /* v6.6.6.8 — activated under host authority: host-mediated, no longer reserved. */
  assert.deepEqual(['model.invoke', 'tool.invoke', 'file.read'].map(capabilityClass), ['host-mediated', 'host-mediated', 'host-mediated']);
  for (const u of ['net.fetch', 'state.delete', 'model', '', 'MODEL.INVOKE', '__proto__', 'toString']) assert.equal(capabilityClass(u), 'unknown', JSON.stringify(u));
  assert.deepEqual(manifestCapabilityReport(['state.read', 'model.invoke', 'net.fetch']), { enabled: ['state.read'], 'host-mediated': ['model.invoke'], 'reserved-unimplemented': [], unknown: ['net.fetch'] });
});

proves({ claim: 'runtime.capability_classes', id: 'v6666.m.structured_denials', evidence: 'production-behavior', sourceRef: 'artifactCapabilities.authorizeCapability' }, () => {
  const deny = (c: string, d: string[]) => { const r = authorizeCapability(c, d); assert.equal(r.ok, false); return (r as { denial: { code: string; class: string; reason: string } }).denial; };
  const declaredReserved = deny('model.invoke', ['state.read', 'model.invoke']);
  /* v6.6.6.8 — declaring a host-mediated capability on the LEGACY state bridge never activates it: wrong channel. */
  assert.equal(declaredReserved.code, 'wrong-channel', 'declaration alone never activates a host-mediated capability');
  assert.match(declaredReserved.reason, /window\.locai \(Runtime II\)[\s\S]*owner permission/);
  assert.equal(deny('tool.invoke', []).code, 'wrong-channel');
  assert.equal(deny('net.fetch', ['net.fetch']).code, 'unknown-capability', 'unknown is denied even if a manifest names it');
  assert.equal(deny('state.write', ['state.read']).code, 'undeclared', 'enabled but not declared');
  assert.deepEqual(authorizeCapability('state.read', ['state.read']), { ok: true, capability: 'state.read' });
});

await provesAsync({ claim: 'runtime.envelope', id: 'v6666.m.envelope_and_receipts', evidence: 'production-behavior', sourceRef: 'artifactRuntimeState.handleArtifactBridgeRequest (the ArtifactViewer entry)' }, async () => {
  const manifest = { type: 'interactive-web', title: 't', entry: 'index.html', files: ['index.html'], revision: 3, capabilities: ['state.read', 'state.write', 'model.invoke'] } as never;
  let t = 1000; const now = () => (t += 5);
  const call = (capability: unknown, payload?: unknown, requestId = `r-${String(capability)}`) =>
    handleArtifactBridgeRequest({ data: { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId, capability, payload }, manifest, artifactId: 'art_m', revision: 3, now });
  const w = (await call('state.write', { value: { n: 1 } }))!;
  assert.equal(w.response.ok, true, 'enabled + declared state plumbing still works');
  assert.deepEqual([w.envelope.status, w.envelope.capability, w.envelope.artifactId, w.envelope.revision], ['ok', 'state.write', 'art_m', 3]);
  assert.ok(w.envelope.settledAt > w.envelope.requestedAt, 'timestamps');
  assert.deepEqual((await call('state.read'))!.response.value, { n: 1 });
  const m = (await call('model.invoke', { prompt: 'hi' }))!;
  assert.equal(m.response.ok, false); assert.deepEqual(m.response.denial, { code: 'wrong-channel', capability: 'model.invoke', class: 'host-mediated' }, 'the GUEST receives a structured denial');
  assert.equal(m.envelope.status, 'denied'); assert.equal(m.envelope.denial!.code, 'wrong-channel');
  assert.equal((await call('net.fetch'))!.response.denial!.code, 'unknown-capability', 'unknown ids now get an answer instead of silence');
  assert.equal(await handleArtifactBridgeRequest({ data: { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', capability: 'state.read' }, manifest, artifactId: 'art_m', revision: 3 }), null, 'unaddressable (no requestId) → no response');
  assert.equal(await handleArtifactBridgeRequest({ data: { protocol: 'other', type: 'request', requestId: 'x', capability: 'state.read' }, manifest, artifactId: 'art_m', revision: 3 }), null);
  const stale = (await handleArtifactBridgeRequest({ data: { protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: 'old', capability: 'state.read' }, manifest, artifactId: 'art_m', revision: 2 }))!;
  assert.equal(stale.response.ok, false, 'stale revision is denied');
  assert.equal(stale.response.denial?.code, 'revision-not-authorized');
  assert.equal(stale.envelope.status, 'denied');
  assert.equal(stale.envelope.denial?.code, 'revision-not-authorized');
  assert.deepEqual(artifactReceipts('art_m', 3).map(e => `${e.capability}:${e.status}`), ['state.write:ok', 'state.read:ok', 'model.invoke:denied', 'net.fetch:denied'], 'receipts recorded per revision');
});

proves({ claim: 'runtime.benchmark_hooks', id: 'v6666.m.benchmark_capabilities', evidence: 'production-behavior', sourceRef: 'data/benchmarks.ts benchmarkCapabilityProblems / isRunnableBenchmark' }, () => {
  for (const b of BENCHMARKS) assert.deepEqual(benchmarkCapabilityProblems(b), [], `${b.id}: declared capabilities are valid for its status`);
  const site = benchmarkById('tiny-stateful-website')!;
  assert.deepEqual(site.runtime!.capabilities, ['state.read', 'state.write']); assert.equal(isRunnableBenchmark(site), true, 'Tiny Stateful Website stays the $0 runtime benchmark');
  const chess = benchmarkById('chess-vs-grok')!;
  /* v6.6.6.8 — Chess vs Grok's model.invoke is host-mediated (real), not reserved. */
  assert.deepEqual(manifestCapabilityReport(chess.runtime!.capabilities)['host-mediated'], ['model.invoke'], 'Chess requests the Runtime II bridge');
  assert.deepEqual(benchmarkCapabilityProblems({ ...chess, status: 'active' as const }), [], 'a host-mediated requirement no longer blocks an active benchmark');
  const reservedFuture = { ...chess, status: 'active' as const, runtime: { ...chess.runtime!, capabilities: ['state.read', 'net.fetch'] as never } };
  assert.equal(isRunnableBenchmark(reservedFuture), false, 'an unknown capability still keeps a benchmark non-runnable');
  assert.match(benchmarkCapabilityProblems({ ...site, runtime: { ...site.runtime!, capabilities: ['net.fetch'] as never } }).join(), /not a LocAI artifact capability/);
});

finishEvidenceSuite('v6.6.6.6 Gate M — Artifact Runtime II substrate');

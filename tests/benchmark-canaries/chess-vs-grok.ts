// v6.6.6.8 AR2-08 + addendum §6/§7/§8 — Chess vs Grok.
//   Proof #1: the REFERENCE Runtime II artifact through the real bridge on the
//             $0 stub host; success is judged by the INDEPENDENT oracle.
//   §8:       a HUB-BUILT Runtime II artifact (files written by a Hub worker
//             through the real pipeline) passes the real-bridge verifier; its
//             locai.runtime.json is saved with the exact revision and re-evaluated
//             for a new revision. (Proof #2 — a live Grok move — is the owner smoke.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { CHESS_ARTIFACT_FILES } from '../../src/data/chessArtifact';
import { initialState, applyMove, isLegalMove, sq, type ChessState, type ChessMove } from '../../src/utils/chessValidator';
import { openRuntimeSession, runtimeReceipts, endRuntimeSession, __resetRuntimeHostForTests } from '../../src/utils/artifactRuntimeHost';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { parseRuntimeManifest, RUNTIME_MANIFEST_FILE } from '../../src/utils/runtimeAuthority';
import { setRuntimeSandboxRunner, verifyRuntimeBridge } from '../../src/utils/runtimeContract';
import { exportHubDiagnostics } from '../../src/utils/hubDiagnostics';
import { ownerRevise, ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords, BUILT_IN_JOB_PRESETS, BUILT_IN_ROLE_PRESETS, roleFromPreset, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { manifestFromNote } from '../../src/utils/interactiveArtifact';
import { sha256Hex } from '../../src/utils/sourceCapture';
import { runArtifactHeadless, vmRuntimeRunner } from '../support/runtimeSandbox';
import { fixtureSeat, assertFixtureProvenance } from '../support/canary';
import { until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const CHESS_JS = CHESS_ARTIFACT_FILES.find(f => f.name === 'chess.js')!.text;
const REQUEST = parseRuntimeManifest(CHESS_ARTIFACT_FILES.find(f => f.name === RUNTIME_MANIFEST_FILE)!.text)!;
type Game = { load(): Promise<unknown>; ownerMove(f: string, t: string): Promise<{ ok: boolean }>; askGrok(): Promise<{ ok: boolean; move?: ChessMove; illegal?: ChessMove; code?: string }>; snapshot(): { board: string[]; turn: 'w' | 'b'; history: string[] } };

/** THE benchmark verdict: the independent oracle decides, and the artifact board must equal the oracle's. */
function judge(before: { board: string[] }, move: ChessMove | undefined, after: { board: string[] }): { legal: boolean; boardMatches: boolean; pass: boolean } {
  const s: ChessState = { ...initialState(), board: before.board.slice(), turn: 'b', castling: 'KQkq', ep: sq('e3') };
  const legal = !!move && isLegalMove(s, move);
  const boardMatches = legal && JSON.stringify(applyMove(s, move!).board) === JSON.stringify(after.board);
  return { legal, boardMatches, pass: legal && boardMatches };
}
async function play(reply: string, chessJs = CHESS_JS, revision = 1) {
  const { deps, log } = createStubRuntimeDeps({ modelReply: () => reply });
  const session = openRuntimeSession({ artifactId: 'art_chess_ref', revision, request: REQUEST, stateCapabilities: ['state.read', 'state.write'], title: 'Chess vs Grok', benchmarkId: 'chess-vs-grok' });
  const r = await runArtifactHeadless({ scripts: [chessJs], session, deps, call: async w => {
    const g = (w as unknown as { chessGame: Game }).chessGame;
    await g.load(); await g.ownerMove('e2', 'e4');
    const before = g.snapshot(); const res = await g.askGrok(); const after = g.snapshot();
    return { before, res, after };
  } });
  return { ...(r.value as { before: ReturnType<Game['snapshot']>; res: Awaited<ReturnType<Game['askGrok']>>; after: ReturnType<Game['snapshot']> }), log, session, guestMessages: r.guestMessages, error: r.error };
}

let fetches = 0;
globalThis.fetch = (async () => { fetches++; throw new Error('no network'); }) as typeof fetch;

await provesAsync({ claim: 'benchmark.chess_runtime_ii', id: 'v6668.chess.reference_legal_move', evidence: 'production-behavior', sourceRef: 'data/chessArtifact → window.locai → host bridge → schema → utils/chessValidator (oracle)' }, async () => {
  __resetRuntimeHostForTests(); fetches = 0;
  const g = await play('{"from":"e7","to":"e5","promotion":null}');
  assert.equal(g.error, undefined);
  assert.equal(g.res.ok, true, 'the artifact accepted the host-validated structured move');
  const v = judge(g.before, g.res.move, g.after);
  assert.deepEqual(v, { legal: true, boardMatches: true, pass: true }, 'the INDEPENDENT oracle confirms legality and the resulting board');
  assert.deepEqual(g.after.history, ['e2e4', 'e7e5']);
  const rc = runtimeReceipts('art_chess_ref', 1).filter(x => x.capability === 'model.invoke');
  assert.equal(rc.length, 1); assert.equal(rc[0].schemaStatus, 'valid'); assert.equal(rc[0].benchmarkId, 'chess-vs-grok');
  assert.equal(g.log.modelCalls.length, 1); assert.match(g.log.modelCalls[0].messages[0].content, /You play Black[\s\S]*e2e4/);
  assert.equal(fetches, 0, '$0 — no provider, no network');
  assert.ok(!JSON.stringify(g.guestMessages).match(/authorization|bearer|api[_-]?key/i), 'no secret crosses into the artifact');
});

await provesAsync({ claim: 'benchmark.chess_runtime_ii', id: 'v6668.chess.illegal_leaves_board', evidence: 'production-behavior', sourceRef: 'reference artifact UX + oracle verdict' }, async () => {
  __resetRuntimeHostForTests();
  const g = await play('{"from":"e7","to":"e3","promotion":null}');
  assert.equal(g.res.ok, false); assert.deepEqual(g.res.illegal, { from: 'e7', to: 'e3', promotion: null });
  assert.deepEqual(g.after.board, g.before.board, 'an illegal move leaves the board unchanged');
  assert.equal(judge(g.before, g.res.illegal, g.after).pass, false, 'and the benchmark does not pass');
  const bad = await play('{"move":"e5"}');
  assert.equal(bad.res.code, 'malformed-result', 'a reply that fails the host schema is rejected before the artifact sees a move');
});

await provesAsync({ claim: 'benchmark.chess_runtime_ii', id: 'v6668.chess.oracle_not_artifact', evidence: 'production-behavior', sourceRef: 'utils/chessValidator is the only oracle (addendum §7)' }, async () => {
  __resetRuntimeHostForTests();
  // A sabotaged artifact whose own legality check accepts ANYTHING.
  const sabotaged = CHESS_JS.replace('function legal(st, from, to){', 'function legal(st, from, to){ return /^[a-h][1-8]$/.test(from) && /^[a-h][1-8]$/.test(to); ');
  const g = await play('{"from":"d8","to":"d1","promotion":null}', sabotaged);
  assert.equal(g.res.ok, true, 'the sabotaged artifact happily applies Qd8-d1 through its own pieces');
  assert.equal(judge(g.before, g.res.move, g.after).pass, false, 'the LocAI-owned oracle still fails the benchmark');
});

await provesAsync({ claim: 'benchmark.chess_runtime_ii', id: 'v6668.chess.new_revision_fresh', evidence: 'production-behavior', sourceRef: 'state per revision + grants per session' }, async () => {
  __resetRuntimeHostForTests();
  const { deps, log } = createStubRuntimeDeps({ modelReply: () => '{"from":"e7","to":"e5","promotion":null}' });
  const r1 = openRuntimeSession({ artifactId: 'art_chess_ref', revision: 1, request: REQUEST, stateCapabilities: ['state.read', 'state.write'] });
  await runArtifactHeadless({ scripts: [CHESS_JS], session: r1, deps, call: async w => { const g = (w as unknown as { chessGame: Game }).chessGame; await g.load(); await g.ownerMove('e2', 'e4'); await g.askGrok(); } });
  endRuntimeSession(r1.id, 'revision-changed');
  const r2 = openRuntimeSession({ artifactId: 'art_chess_ref', revision: 2, request: REQUEST, stateCapabilities: ['state.read', 'state.write'] });
  const out = await runArtifactHeadless({ scripts: [CHESS_JS], session: r2, deps, call: async w => { const g = (w as unknown as { chessGame: Game }).chessGame; await g.load(); const s = g.snapshot(); await g.ownerMove('d2', 'd4'); await g.askGrok(); return s; } });
  assert.deepEqual((out.value as { history: string[] }).history, [], 'r2 starts a fresh game — the live r1 game is not copied');
  assert.equal(log.prompts.length, 2, 'r2 asked the owner again — no inherited grant');
});

// ── §8 — a HUB-BUILT Runtime II artifact through the deterministic stub bridge ──
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
setRuntimeSandboxRunner(vmRuntimeRunner);
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === 'chess-vs-grok')!;
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const TIGHTER = JSON.stringify({ capabilities: ['state.read', 'state.write', 'model.invoke'], 'model.invoke': { models: ['grok-4.7'], maxCallsPerSession: 5, maxSpendUsd: 0.1, maxOutputTokens: 80, structuredOutput: true } });
let hubJobId = '';

await provesAsync({ claim: ['benchmark.chess_runtime_ii', 'runtime.verify.receipt_diagnostics', 'hub.diagnostics.runtime_receipt_summary'], id: 'v6668.chess.hub_built_through_stub_bridge', evidence: ['production-behavior', 'artifact'], sourceRef: 'benchmark preset → planJob → runJob → interactive-web + runtime-bridge verifier (real port) → finalize (runtimeRequest retained)' }, async () => {
  assert.ok(preset, 'Chess vs Grok is a launchable Benchmark preset');
  const j = newJob(preset.name, '', preset.goal, { ...preset.settings, jobCeilingUsd: 0, reviewGate: false, compactAtEnd: false } as never);
  j.presetName = preset.name; j.benchmarkId = preset.benchmark; hubJobId = j.id;
  j.roles = preset.crew.map(n => { const rp = BUILT_IN_ROLE_PRESETS.find(r => r.name === n)!; return roleFromPreset(rp, rp.provider === 'anthropic' ? 'claude-sonnet-5' : 'kimi-k3'); });
  setJobs([j]);
  const impl = j.roles.find(r => r.name === 'Implementer')!;
  let workerBrief = '';
  const seat = fixtureSeat({
    plan: { tasks: [{ title: 'Build Chess vs Grok', detail: 'index.html, chess.js, styles.css, locai.runtime.json via write_file.', role: impl.id, dependsOn: [], verify: { kind: 'interactive-web' } }] },
    tasks: {
      'Build Chess vs Grok': async (tool, user) => { workerBrief = user; for (const f of CHESS_ARTIFACT_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'chess' }); return 'built'; },
      /* The closing review demands a tighter spend request; the repair rewrites locai.runtime.json. */
      'Revise artifact': async tool => { await tool('write_file', { name: RUNTIME_MANIFEST_FILE, content: TIGHTER, why: 'tighten' }); await tool('write_file', { name: 'chess.js', content: CHESS_JS + '\n// repaired', why: 'repair' }); return 'repaired'; },
    },
  });
  await planJob(seat.deps, j.id); approvePlanRevision(j.id); await runJob(seat.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 20000);
  /* v6.6.6.9 final recovery A — verified artifact waits for the OWNER; no Lead review was bought. */
  assert.equal(seat.provenance().turns.filter(t => t.kind === 'review').length, 0, 'no automatic Lead closing review');
  assert.ok(J(j.id).finalReview?.artifactIds.length, 'the verified Standalone artifact is awaiting the owner');
  assert.match(workerBrief, /window\.locai\.invokeModel\(\{ model, prompt, schema/, 'the Runtime II authoring contract is IN the brief the Hub producer actually saw');
  assert.match(workerBrief, /locai\.runtime\.json/);
  const task = J(j.id).tasks.find(t => t.title === 'Build Chess vs Grok')!;
  const bridge = task.checkResults?.find(c => c.target === 'runtime bridge');
  assert.ok(bridge, 'Hub verification ran the runtime-bridge check'); assert.equal(bridge!.passed, true, bridge!.detail);
  assert.match(bridge!.detail, /model\.invoke exercised through the real host bridge on the deterministic stub/);
  assert.equal(task.verification, 'passed');
  /* v6.7 §15.5 — the Hub STORED the structured, scrubbed verification evidence on the task, and the safe diagnostics export CARRIES it.
     Here the runner is the injected Node vm sandbox, so the evidence must say exactly that — never "production hidden-browser verification". */
  const ev = task.runtimeEvidence;
  assert.ok(ev, 'the production Hub verification path recorded runtimeEvidence on the task');
  assert.equal(ev!.runner, 'injected-substitute'); assert.match(ev!.boundary, /adjacent deterministic substitute .* not production hidden-browser verification/);
  assert.equal(ev!.selfTest, 'ran'); assert.equal(ev!.deterministicStub, true); assert.equal(ev!.providerCalls, 0); assert.equal(ev!.passed, true);
  assert.deepEqual(ev!.capabilities.map(c => [c.capability, c.outcome, c.receiptState]), [['state.read', 'completed', 'completed'], ['state.write', 'completed', 'completed'], ['model.invoke', 'completed', 'completed']]);
  assert.ok(ev!.capabilities.find(c => c.capability === 'model.invoke')?.target, 'the requested model target is retained');
  const exported = JSON.parse(exportHubDiagnostics(j.id));                       // the ARTIFACT the owner can save and send
  assert.deepEqual(exported.tasks.find((x: { id: string }) => x.id === task.id).runtimeEvidence, JSON.parse(JSON.stringify(ev)), 'the exported diagnostics carry exactly the stored evidence');
  assert.doesNotMatch(JSON.stringify(exported.tasks.find((x: { id: string }) => x.id === task.id).runtimeEvidence), /prompt|api[_-]?key|sk-/i, 'and nothing secret or prompt-shaped');
  const rec = jobArtifactRecords(J(j.id))[0];
  const r1 = (await loadArtifactSnapshot(rec.id, 1))!.find(f => f.name === RUNTIME_MANIFEST_FILE)!;
  assert.equal(r1.text, CHESS_ARTIFACT_FILES.find(f => f.name === RUNTIME_MANIFEST_FILE)!.text, 'r1\'s exact requested manifest is pinned WITH r1');
  assertFixtureProvenance(seat.provenance(), J(j.id), { plan: true, minTasks: 1 });
  /* The owner revises with the reviewer's former concern → r2 of the SAME artifact. */
  assert.ok(ownerRevise(j.id, 'The spend request is too loose for a demo; request at most $0.10.'));
  await runJob(seat.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running' && !!J(j.id).finalReview, 'revision settles back to owner review', 20000);
});

await provesAsync({ claim: 'benchmark.chess_runtime_ii', id: 'v6668.chess.new_revision_new_manifest', evidence: 'production-behavior', sourceRef: 'closing-review repair → finalizeStandaloneInteractiveArtifact re-parses locai.runtime.json for the NEW revision' }, async () => {
  const rec = jobArtifactRecords(J(hubJobId))[0];
  assert.equal(rec.revision, 2, 'the repair produced r2 of the same artifact');
  const m = manifestFromNote(J(hubJobId).artifacts!.find(a => a.id === rec.id)!.note)!;
  assert.equal(m.runtimeRequest?.['model.invoke']?.maxSpendUsd, 0.1, 'r2 carries its OWN manifest evaluation');
  assert.equal(m.runtimeManifestSha256, await sha256Hex(TIGHTER));
  assert.deepEqual(m.capabilities, ['state.read', 'state.write'], 'window.locai.state usage is detected as declared state capabilities');
  assert.equal((await loadArtifactSnapshot(rec.id, 2))!.find(f => f.name === RUNTIME_MANIFEST_FILE)!.text, TIGHTER, 'r2 pins its own manifest');
  assert.notEqual((await loadArtifactSnapshot(rec.id, 1))!.find(f => f.name === RUNTIME_MANIFEST_FILE)!.text, TIGHTER, 'r1 keeps its own');
});

await provesAsync({ claim: 'benchmark.chess_runtime_ii', id: 'v6668.chess.invented_bridge_rejected', evidence: 'production-behavior', sourceRef: 'runtimeContract.verifyRuntimeBridge' }, async () => {
  const own = CHESS_ARTIFACT_FILES.map(f => f.name === 'chess.js' ? { ...f, text: 'window.locaiSelfTest = async function(){ parent.postMessage({ type: "my-bridge", ask: "grok" }, "*"); return { exercised: ["model.invoke"] }; };' } : f);
  const v = await verifyRuntimeBridge([...own], 'index.html');
  assert.equal(v.passed, false, 'claiming to have exercised model.invoke without going through the host does not pass');
  assert.match(v.detail, /model\.invoke was never attempted \(no host receipt was produced\)/);
  setRuntimeSandboxRunner(null);
});

finishEvidenceSuite('v6.6.6.8 AR2-08 — Chess vs Grok (reference canary + Hub-built through the stub bridge)');

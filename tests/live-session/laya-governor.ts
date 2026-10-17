// v6.8.3 Gate A — local Laya Governor audition. $0: no provider; the worker runs its disclosed fixture runtime.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:net';
import { spawnSync } from 'node:child_process';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { governorContext } from '../support/governorFixtures';
import { materializeEvidence, seedCases } from '../../src/utils/governor/evidence';
import { projectEvidenceForCandidate } from '../../src/utils/governor/projection';
import { APPLE, LAYA, LUNA, QWEN, questionsFor, candidateRetirement, activeCandidates, type QuestionSet } from '../../src/utils/governor/protocol';
import { adapterFor } from '../../src/utils/governor/adapter';
import { layaPlan, parseLayaAnswers, sendLaya, LAYA_TOKEN_WINDOW, LAYA_MAX_CHOICES } from '../../src/utils/governor/laya';
import { previewAudition, runAudition } from '../../src/utils/governor/audition';
import { loadLab, updateLab, getLabState, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { getTelemetrySnapshot } from '../../src/utils/telemetry';
import { guardRequest, createGovernorService } from '../../scripts/locai-local-services.mjs';

proves({ claim: 'v683.governor.real_schema_contract', id: 'v683.a.v030_schema', evidence: 'production-behavior', sourceRef: 'scripts/locai-governor-worker.py → published laya_mlx 0.3.0 schema' }, () => {
  const result = spawnSync('python3', ['-c', `
import importlib.util
spec = importlib.util.spec_from_file_location('worker', 'scripts/locai-governor-worker.py')
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
schema = w.SCHEMAS[0]
for kind in ('choice', 'score', 'noul'):
    q = w.build_question(schema, kind, 'Decide this question.', ['low', 'high'])
    assert q == ({'type': kind, 'instructions': 'Decide this question.', 'criteria': ['low', 'high']} if kind != 'noul' else {'type': 'noul', 'instructions': 'Decide this question.'})
    try: w.build_question(schema, kind, ' ', [])
    except ValueError: pass
    else: raise AssertionError('blank instructions accepted')
a = w.normalize('score', {'score': 0.7, 'legend': {'0': 'low', '1': 'high'}, 'probabilities': {'0': 0.3, '1': 0.7}}, ['low', 'high'])
assert a['expected'] == 0.7 and a['distribution'] == [{'label': 'low', 'p': 0.3}, {'label': 'high', 'p': 0.7}]
assert w.normalize('noul', {'noul': 0.71}, [])['pTrue'] == 0.71
for bad in ({'probability': 0.71}, {'noul': True}, {'noul': 2}):
    try: w.normalize('noul', bad, [])
    except ValueError: pass
    else: raise AssertionError('invalid answer accepted')
w.RUNTIME = w.FixtureRuntime()
assert w.self_check()['name'] == 'instructions-v030'
try: w.RUNTIME.predict('state', {'q': {'type': 'choice', 'criteria': ['a', 'b']}})
except ValueError: pass
else: raise AssertionError('fixture hides missing instructions')
`], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

let network = 0;
const realFetch = globalThis.fetch;
const snapshot = materializeEvidence(seedCases()[0], governorContext);
const evidence = projectEvidenceForCandidate(snapshot, LAYA, { scope: 'compact', includeOutcomes: true, includeCostLatency: true });
const set = questionsFor(snapshot);

/** A worker-shaped reply computed from the request: the fixture's documented shapes. */
function fixtureReply(body: { questions: Array<{ name: string; kind: string; options: string[] }> }) {
  const answers: Record<string, unknown> = {};
  for (const q of body.questions) {
    if (q.kind === 'choice') { const w = q.options.map((_, i) => 1 / (i + 1)); const t = w.reduce((a, b) => a + b, 0); answers[q.name] = { kind: 'choice', choice: q.options[0], distribution: q.options.map((label, i) => ({ label, p: w[i] / t })) }; }
    else if (q.kind === 'score') { const p = q.options.map((_, i) => (i === 1 ? 0.7 : 0.3 / (q.options.length - 1))); answers[q.name] = { kind: 'score', expected: 0.9, distribution: q.options.map((label, i) => ({ label, p: p[i] })) }; }
    else answers[q.name] = { kind: 'noul', pTrue: 0.71 };
  }
  return { protocol: 'locai-laya-worker/1', runtime: 'fixture', model: { id: LAYA.model, revision: 'abc123', path: null }, schema: 'instructions-v030', inferenceMs: 12.5, warm: true, answers, rssPeakMb: 210, mlx: null, roundTripMs: 15 };
}

proves({ claim: ['v683.governor.adapter_version_matched', 'v683.governor.no_key_for_local'], id: 'v683.a.adapter_resolution', evidence: 'production-behavior', sourceRef: 'governor/adapter.adapterFor' }, () => {
  const laya = adapterFor(LAYA), luna = adapterFor(LUNA);
  assert.equal(laya.requiresApiKey, false); assert.equal(luna.requiresApiKey, true);
  assert.deepEqual(laya.forecast(evidence, set).usd, 0);
  assert.match(laya.forecast(evidence, set).basis, /no provider request/);
  for (const bad of [{ ...LAYA, adapterVersion: '2' }, { ...LAYA, location: 'cloud' as const }, { ...LAYA, model: 'other/checkpoint' }])
    assert.throws(() => adapterFor(bad), /no installed, version-matched/, 'version or identity mismatch fails closed');
});

proves({ claim: ['v683.governor.typed_mapping', 'v683.governor.window_refusal', 'v683.governor.no_silent_shortlist'], id: 'v683.a.plan_mapping', evidence: 'production-behavior', sourceRef: 'governor/laya.layaPlan' }, () => {
  const plan = layaPlan(evidence, set);
  const kinds = Object.fromEntries(plan.questions.map(q => [q.name, q.kind]));
  assert.equal(kinds.collaboration, 'noul'); assert.equal(kinds.task_type, 'choice'); assert.equal(kinds.reasoning, 'score'); assert.equal(kinds.owner_review, 'score');
  assert.ok(plan.questions.every(q => q.prompt.length > 3 && q.prompt !== q.name), 'questions are keyed by a natural-language prompt');
  for (const q of set.questions.filter(q => q.kind === 'unsupported')) assert.ok(plan.unsupported[q.id], 'unsupported stays unsupported');
  const single: QuestionSet = { ...set, questions: [{ id: 'model', kind: 'categorical', instructions: 'pick', choices: ['only-one'] }] };
  assert.match(layaPlan(evidence, single).unsupported.model, /nothing to decide/, 'a single eligible option is not sent as a decision');
  const many: QuestionSet = { ...set, questions: [{ id: 'model', kind: 'categorical', instructions: 'pick', choices: Array.from({ length: LAYA_MAX_CHOICES + 1 }, (_, i) => `m${i}`) }] };
  assert.match(layaPlan(evidence, many).unsupported.model, /does not shortlist silently/);
  const huge = { ...evidence, payload: { ...evidence.payload, padding: 'x'.repeat(LAYA_TOKEN_WINDOW * 4) } };
  const over = layaPlan(huge, set);
  assert.equal(over.questions.length, 0); assert.ok(Object.values(over.unsupported).some(r => /nothing was truncated/.test(r)));
});

proves({ claim: ['v683.governor.result_semantics', 'v683.governor.no_invented_refusal'], id: 'v683.a.parse_answers', evidence: 'production-behavior', sourceRef: 'governor/laya.parseLayaAnswers' }, () => {
  const plan = layaPlan(evidence, set);
  const reply = fixtureReply({ questions: plan.questions });
  const answers = parseLayaAnswers(reply, set, plan);
  const by = Object.fromEntries(answers.map(a => [a.questionId, a]));
  assert.equal(by.collaboration.value, true); assert.match(by.collaboration.basis!, /0\.710 ≥ 0\.5 threshold/);
  assert.equal(by.reasoning.value, 1, 'score uses argmax of level probabilities when returned');
  assert.match(by.reasoning.basis!, /argmax/);
  assert.ok(answers.every(a => a.refused === undefined), 'Laya has no refusal head; refusals are never invented');
  const noProbs = structuredClone(reply); (noProbs.answers.reasoning as { distribution?: unknown }).distribution = undefined;
  assert.equal(Object.fromEntries(parseLayaAnswers(noProbs, set, plan).map(a => [a.questionId, a])).reasoning.value, 1, 'round(expected 0.9) = 1');
  const bad = structuredClone(reply); (bad.answers.task_type as { choice: string }).choice = 'not-offered';
  assert.throws(() => parseLayaAnswers(bad, set, plan), /ineligible/);
  const extra = structuredClone(reply); (extra.answers as Record<string, unknown>).smuggled = { kind: 'noul', pTrue: 1 };
  assert.throws(() => parseLayaAnswers(extra, set, plan), /not asked/);
  const skew = structuredClone(reply); (skew.answers.task_type as { distribution: Array<{ p: number }> }).distribution[0].p = 0.99;
  assert.throws(() => parseLayaAnswers(skew, set, plan), /sum to 1/);
});

await provesAsync({ claim: ['v683.governor.local_receipt_zero_provider', 'v683.governor.no_network_beyond_loopback'], id: 'v683.a.send_local_receipt', evidence: ['production-behavior', 'provider-request-shape'], sourceRef: 'governor/laya.sendLaya → /launcher/governor/decide' }, async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const r = await sendLaya({ snapshot, evidence, questions: set, runId: 'run-local-1', fetchImpl: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(fixtureReply(JSON.parse(String(init.body)))), { status: 200 }); }) as typeof fetch });
  assert.equal(calls.length, 1); assert.equal(calls[0].url, '/launcher/governor/decide');
  assert.equal((calls[0].init.headers as Record<string, string>)['X-LocAI-Client'], 'locai-app');
  assert.doesNotMatch(String(calls[0].init.body), /Bearer|apiKey|sk-/, 'no credential travels to the local worker');
  assert.equal(r.status, 'completed'); assert.equal(r.usage.usd, 0); assert.equal(r.usage.confidence, 'local-zero');
  assert.equal(r.local?.warm, true); assert.equal(r.local?.inferenceMs, 12.5); assert.equal(r.local?.model.revision, 'abc123');
  const execution = getTelemetrySnapshot().executions.find(e => e.id === r.executionId);
  assert.ok(execution && execution.provider === LAYA.provider, 'a $0 local decision is recorded as a real execution (telemetry), with no money row');
  assert.ok(execution.usd === 0 || execution.usd === null || execution.usd === undefined);
  assert.equal(network, 0);
});

/* v6.8.3.3 GOV-03 (#14) — RETROSPECTIVE. v6.8.3 proved a Laya audition end-to-end here (history: qualification logs of
   v6.8.3 – v6.8.3.2). Laya is now RETIRED (NOT QUALIFIED). This block replaces the "runnable by default" premise with
   explicit coverage of the retired state AND of historical compatibility; the adapter/wire/worker blocks above and
   below still exercise the retained code paths. */
await provesAsync({ claim: ['v6833.governor.laya_retired_not_runnable', 'v6833.governor.history_preserved', 'v6833.governor.no_resurrection', 'v683.governor.local_only_policy_permits_local'], id: 'v6833.a.retired_candidate_and_history', evidence: ['production-behavior'], sourceRef: 'protocol.RETIRED_CANDIDATES + store.decode/initial + audition.previewAudition/runAudition + adapter.decide' }, async () => {
  resetLabProjectionForTests();
  await loadLab(true);
  assert.deepEqual(getLabState().candidates.map(c => c.id), [LUNA.id, QWEN.id, APPLE.id], 'a new lab offers the active candidates (Apple joined in v6.8.5 M8), never retired Laya');
  assert.ok(candidateRetirement(LAYA) && candidateRetirement(LAYA)!.qualification === 'NOT QUALIFIED');
  // A v6.8.3.2 lab that STORED Laya plus a historical Laya run and grade loads unchanged — nothing dropped or rewritten.
  const historicalRun = { id: 'audition-laya-hist', createdAt: 1, candidate: structuredClone(LAYA), protocolVersion: 1, ceilingUsd: 0, allowUnknownExposure: false, status: 'completed', results: [] };
  await updateLab(s => { s.candidates = [structuredClone(LUNA), structuredClone(LAYA)]; s.runs = [historicalRun as never]; s.evaluations = [{ runId: historicalRun.id, snapshotId: 'x', questionId: 'route', grade: 'Wrong', at: 1 } as never]; s.preferences.policy = { ...s.preferences.policy, localOnly: true }; });
  resetLabProjectionForTests(); await loadLab(true);
  assert.ok(getLabState().candidates.some(c => c.id === LAYA.id), 'stored Laya identity is retained as history');
  assert.equal(getLabState().runs[0].candidate.model, LAYA.model, 'historical run keeps its candidate snapshot');
  assert.equal(getLabState().evaluations[0].grade, 'Wrong', 'historical grade unchanged (no invented grade either way)');
  assert.deepEqual(activeCandidates(getLabState().candidates).map(c => c.id), [LUNA.id, QWEN.id, APPLE.id], 'Laya is not selectable; Qwen is the independently installed local replacement (Apple on-device joined in v6.8.5 M8)');
  // A lab WITHOUT Laya is never given it back (the v6.8.3 read-time migration is gone).
  await updateLab(s => { s.candidates = s.candidates.filter(c => c.id !== LAYA.id); });
  resetLabProjectionForTests(); await loadLab(true);
  assert.ok(!getLabState().candidates.some(c => c.id === LAYA.id), 'no resurrection on decode');
  // New auditions are refused before any loopback request; saved previews are never dispatched.
  await updateLab(s => { s.candidates = [structuredClone(LUNA), structuredClone(LAYA)]; });
  const launcherCalls: string[] = [];
  globalThis.fetch = (async (url: string) => { launcherCalls.push(String(url)); network++; throw new Error(`unexpected network ${url}`); }) as typeof fetch;
  try {
    assert.throws(() => previewAudition([seedCases()[0]], governorContext, LAYA.id), /retired/);
    const saved = { ...previewAudition([seedCases()[0]], governorContext, LUNA.id), candidate: structuredClone(LAYA) };
    await assert.rejects(() => runAudition(saved, {}), /retired/);
    await assert.rejects(() => adapterFor(LAYA).decide({ snapshot, evidence, questions: set, runId: 'r', budget: {} as never }), /retired/);
    // Read-only historical views still resolve for the retired adapter.
    assert.equal(adapterFor(LAYA).forecast(evidence, set).usd, 0);
    // The active cloud candidate is unaffected: still needs its key, still blocked by local-only privacy.
    const lunaPreview = previewAudition([seedCases()[0]], governorContext, LUNA.id);
    await assert.rejects(() => runAudition(lunaPreview, {}), /Connect this candidate's provider/);
    const blocked = await runAudition(lunaPreview, { apiKey: 'sk-test' });
    assert.equal(blocked.results[0].status, 'blocked', 'local-only still blocks the cloud candidate');
  } finally { globalThis.fetch = realFetch; }
  assert.equal(launcherCalls.length, 0, 'nothing reached the local worker'); network = 0;
});

proves({ claim: 'v683.governor.launcher_guard', id: 'v683.a.request_guard', evidence: 'production-behavior', sourceRef: 'scripts/locai-local-services.guardRequest' }, () => {
  const req = (headers: Record<string, string>, method = 'POST') => ({ headers, method }) as never;
  assert.equal(guardRequest(req({ host: '127.0.0.1:8890', origin: 'http://localhost:5173', 'x-locai-client': 'locai-app' }), { mutating: true }).ok, true);
  assert.equal(guardRequest(req({ host: 'evil.example:8890', 'x-locai-client': 'locai-app' })).ok, false, 'DNS-rebinding host refused');
  assert.equal(guardRequest(req({ host: '127.0.0.1:8890', origin: 'https://evil.example', 'x-locai-client': 'locai-app' })).ok, false, 'cross-site origin refused');
  assert.equal(guardRequest(req({ host: '127.0.0.1:8890', origin: 'http://localhost:5173' })).ok, false, 'missing client header refused');
  assert.equal(guardRequest(req({ host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' }, 'GET'), { mutating: true }).ok, false, 'mutations are POST only');
});

await provesAsync({ claim: ['v683.governor.worker_supervised_ready', 'v683.governor.owned_child_only', 'v683.governor.no_implicit_download'], id: 'v683.a.launcher_worker_integration', evidence: ['production-behavior'], sourceRef: 'locai-local-services.createGovernorService ↔ scripts/locai-governor-worker.py (fixture runtime)' }, async () => {
  const port = 18000 + Math.floor(Math.random() * 2000);
  const env = (k: string) => ({ LOCAI_GOVERNOR_PORT: String(port), LOCAI_WORKER_FAKE: '1' } as Record<string, string>)[k];
  const svc = createGovernorService({ selfRoot: process.cwd(), envValue: env, fetchImpl: realFetch });
  try {
    assert.equal((await svc.status()).state, 'stopped', 'nothing runs until the owner starts it');
    const launched = await svc.launch(); assert.equal(launched.code, 202);
    await svc.starting;
    const ready = await svc.status();
    assert.equal(ready.state, 'ready', JSON.stringify(ready));
    assert.equal(ready.owned, true); assert.equal(ready.health.runtime, 'fixture', 'the fixture runtime is disclosed, never presented as Laya');
    assert.equal(ready.health.schema, 'instructions-v030');
    const plan = layaPlan(evidence, set);
    const d1 = await svc.decide({ state: plan.state, questions: plan.questions });
    assert.equal(d1.code, 200, JSON.stringify(d1.body)); assert.equal(d1.body.warm, false, 'first decision after load is cold');
    const d2 = await svc.decide({ state: plan.state, questions: plan.questions });
    assert.equal(d2.body.warm, true);
    const parsed = parseLayaAnswers(d2.body, set, plan);
    assert.ok(parsed.length === set.questions.length);
    const rejected = await svc.decide({ state: '', questions: [] });
    assert.equal(rejected.code, 422, 'invalid input is refused by the worker validator');
    const stopped = await svc.stop(); assert.equal(stopped.body.stopped, true);
    assert.equal((await svc.status()).state, 'stopped');
    /* A process LocAI did not start is never stopped. */
    const squatter = createServer(() => {}); await new Promise<void>(r => squatter.listen(port, '127.0.0.1', () => r()));
    try {
      assert.equal((await svc.status()).state, 'port-in-use');
      assert.equal((await svc.launch()).code, 409);
      assert.equal((await svc.stop()).body.stopped, false);
      assert.equal(squatter.listening, true, 'the external listener is still alive');
    } finally { await new Promise(r => squatter.close(r)); }
  } finally { svc.shutdown(); }
  /* Without the fixture flag and with no interpreter, launch reports Missing config instead of installing. */
  const svc2 = createGovernorService({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_GOVERNOR_PORT: String(port + 1), LOCAI_GOVERNOR_PYTHON: '/nonexistent/python' } as Record<string, string>)[k] });
  const r2 = await svc2.launch(); assert.equal(r2.code, 424); assert.match(r2.body.error, /nothing was installed/);
  /* v6.8.3.3 GOV-03 — a real interpreter but no configured candidate: the supervisor stays, nothing starts, and status says so. */
  const svc3 = createGovernorService({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_GOVERNOR_PORT: String(port + 2), LOCAI_GOVERNOR_PYTHON: process.execPath } as Record<string, string>)[k] });
  const r3 = await svc3.launch(); assert.equal(r3.code, 424); assert.match(r3.body.error, /No local Governor candidate is configured/);
  const st3 = await svc3.status(); assert.equal(st3.configured.candidate, 'none'); assert.equal(st3.configured.model, null); assert.equal(st3.state, 'stopped');
});

finishEvidenceSuite('v6.8.3 Gate A — local Laya Governor (fixture worker runtime)');

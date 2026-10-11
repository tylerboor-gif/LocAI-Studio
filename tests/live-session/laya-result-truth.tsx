// v6.8.3.1 DL-01/02/03a/03b — Laya result truth: what was answered, what never ran, and whose grade is whose.
// $0: the Laya worker is reached only through stubbed loopback calls; no provider request.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { governorContext } from '../support/governorFixtures';
import { materializeEvidence, seedCases } from '../../src/utils/governor/evidence';
import { projectEvidenceForCandidate } from '../../src/utils/governor/projection';
import { LAYA, LUNA, questionsFor, auditionCaseLabel, type QuestionSet, type AuditionRun } from '../../src/utils/governor/protocol';
import { layaPlan, layaReadiness, sendLaya, LAYA_TOKEN_WINDOW } from '../../src/utils/governor/laya';
import { adapterFor } from '../../src/utils/governor/adapter';
import { previewAudition, runAudition } from '../../src/utils/governor/audition';
import { loadLab, saveRun, updateLab, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { DecisionLab } from '../../src/pages/DecisionLab';
import { BannerSlot } from '../../src/components/TipsSlot';

const realFetch = globalThis.fetch;
let foreign = 0;
globalThis.fetch = (async (u: string) => { foreign++; throw new Error(`unexpected network ${u}`); }) as typeof fetch;
const snapshot = materializeEvidence(seedCases()[0], governorContext);
const evidence = projectEvidenceForCandidate(snapshot, LAYA, { scope: 'compact', includeOutcomes: true, includeCostLatency: true });
const set = questionsFor(snapshot);
const choices = (n: number): QuestionSet => ({ ...set, questions: [{ id: 'model', kind: 'categorical', instructions: 'pick the worker', choices: Array.from({ length: n }, (_, i) => `m${i}`) }] });
/** Worker-shaped answers computed from the request (fixture shapes). */
const reply = (body: { questions: Array<{ name: string; kind: string; options: string[] }> }) => ({ protocol: 'locai-laya-worker/1', runtime: 'fixture', model: { id: LAYA.model, revision: 'r', path: null }, schema: 'criteria-for-all', inferenceMs: 5, warm: true,
  answers: Object.fromEntries(body.questions.map((q) => [q.name, q.kind === 'choice' ? { kind: 'choice', choice: q.options[0], distribution: q.options.map((label, i) => ({ label, p: i === 0 ? 1 : 0 })) } : q.kind === 'score' ? { kind: 'score', expected: 0, distribution: q.options.map((label, i) => ({ label, p: i === 0 ? 1 : 0 })) } : { kind: 'noul', pTrue: 0.8 }])) });

proves({ claim: ['v6831.laya.choice_bounds', 'v6831.laya.no_silent_shortlist'], id: 'v6831.dl.choice_counts', evidence: 'production-behavior', sourceRef: 'laya.layaPlan option bounds (1/2/20/21/22/39)' }, () => {
  const kind = (n: number) => { const p = layaPlan(evidence, choices(n)); return p.questions.length ? 'sent' : p.unsupported.model; };
  assert.match(String(kind(1)), /nothing to decide/);
  assert.equal(kind(2), 'sent'); assert.equal(kind(20), 'sent');
  for (const n of [21, 22, 39]) assert.match(String(kind(n)), new RegExp(`${n} options exceed .*does not shortlist silently`));
});

await provesAsync({ claim: ['v6831.laya.over_window_unsupported', 'v6831.laya.compact_guidance_truthful', 'v6831.laya.no_request_when_incompatible', 'v6831.laya.preview_dispatch_same_plan'], id: 'v6831.dl.over_window', evidence: 'production-behavior', sourceRef: 'laya.layaReadiness + sendLaya + adapter.answerable' }, async () => {
  const big = { ...evidence, payload: { ...evidence.payload, eligibleModels: Array.from({ length: 39 }, (_, i) => ({ id: `provider/model-${i}`, label: `Model ${i}`, location: 'cloud', surfaces: ['interact', 'projects'], capabilities: { text: true, images: true, tools: true } })) } };
  const ready = layaReadiness(big, set);
  assert.equal(ready.verdict, 'unsupported'); assert.ok(ready.stateTokens > LAYA_TOKEN_WINDOW);
  assert.match(ready.note!, /Compact scope is already in use/); assert.match(ready.note!, /39-model eligible list/); assert.match(ready.note!, /UNSUPPORTED for Laya/);
  assert.doesNotMatch(ready.note!, /Try the compact scope/, 'no generic advice when compact is already selected');
  let sent = 0;
  const r = await sendLaya({ snapshot, evidence: big, questions: set, runId: 'run-x', fetchImpl: (async () => { sent++; return new Response('{}'); }) as typeof fetch });
  assert.equal(r.status, 'blocked'); assert.equal(sent, 0, 'nothing is sent to the worker'); assert.equal(r.error, ready.note);
  const a = adapterFor(LAYA).answerable(big, set);
  assert.deepEqual(a.answerable, ready.answerable, 'preview and dispatch read the same frozen plan');
  assert.equal(adapterFor(LUNA).answerable(evidence, set).answerable.length, set.questions.filter((q) => q.kind !== 'unsupported').length);
});

await provesAsync({ claim: 'v6831.laya.worker_rejects_invalid_schema', id: 'v6831.dl.worker_schema', evidence: 'production-behavior', sourceRef: 'locai-governor-worker.py validate (fixture runtime) via createGovernorService' }, async () => {
  const { createGovernorService } = await import('../../scripts/locai-local-services.mjs');
  const port = 19500 + Math.floor(Math.random() * 400);
  const svc = createGovernorService({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_GOVERNOR_PORT: String(port), LOCAI_WORKER_FAKE: '1' } as Record<string, string>)[k], fetchImpl: realFetch });
  try {
    await svc.launch(); await svc.starting;
    const q = (n: number) => ({ state: '{"x":1}', questions: [{ name: 'model', prompt: 'best worker', kind: 'choice', instructions: 'pick', options: Array.from({ length: n }, (_, i) => `m${i}`) }] });
    assert.equal((await svc.decide(q(21))).code, 422, 'the fixture runtime refuses 21 options instead of accepting everything');
    assert.equal((await svc.decide(q(1))).code, 422);
    assert.equal((await svc.decide(q(20))).code, 200);
    assert.equal((await svc.decide({ state: 'x', questions: [{ name: 'a', kind: 'noul' }, { name: 'b', kind: 'noul' }].map((x) => ({ ...x, prompt: 'same prompt', instructions: '' })) })).code, 422, 'duplicate natural-language keys are refused');
  } finally { await svc.stop(); svc.shutdown(); }
});

await provesAsync({ claim: ['v6831.laya.not_attempted_is_not_interrupted', 'v6831.laya.dispatch_facts', 'v6831.laya.mid_flight_abort', 'v6831.laya.legacy_uncertainty'], id: 'v6831.dl.dispatch_status', evidence: 'production-behavior', sourceRef: 'audition.runAudition dispatch facts + auditionCaseLabel' }, async () => {
  resetLabProjectionForTests(); await loadLab(true);
  const cases = seedCases().slice(0, 3);
  const stub = (handler: (body: { questions: Array<{ name: string; kind: string; options: string[] }> }) => Response | Promise<Response>) => { globalThis.fetch = (async (u: string, init: RequestInit) => { if (String(u) === '/launcher/governor/decide') return handler(JSON.parse(String(init.body))); foreign++; throw new Error(`unexpected ${u}`); }) as typeof fetch; };
  // Case 1 fails at the worker; cases 2–3 never run.
  stub(() => new Response(JSON.stringify({ error: 'worker not ready' }), { status: 503 }));
  const failed = await runAudition(previewAudition(cases, governorContext, LAYA.id), {});
  assert.deepEqual(failed.results.map((r) => r.status), ['failed', 'skipped', 'skipped']);
  assert.equal(failed.results[0].dispatch?.attempted, true); assert.equal(failed.results[0].dispatch?.requestSent, true);
  assert.equal(failed.results[1].dispatch?.attempted, false); assert.match(failed.results[1].dispatch!.skippedBecause!, /was failed; later cases are not dispatched automatically/);
  assert.match(auditionCaseLabel(failed.results[2]), /^Not run — /); assert.equal(failed.status, 'partial');
  // Owner cancels while case 1 is in flight.
  const ctl = new AbortController();
  stub(() => { ctl.abort(); throw new DOMException('aborted', 'AbortError'); });
  const aborted = await runAudition(previewAudition(cases, governorContext, LAYA.id), { signal: ctl.signal });
  assert.deepEqual(aborted.results.map((r) => r.status), ['interrupted', 'skipped', 'skipped']);
  assert.equal(aborted.results[0].dispatch?.attempted, true); assert.match(aborted.results[1].dispatch!.skippedBecause!, /owner cancelled/); assert.equal(aborted.status, 'interrupted');
  assert.equal(auditionCaseLabel(aborted.results[0]), 'Interrupted while running');
  // A real completed run has no skipped or interrupted cases.
  stub((b) => new Response(JSON.stringify(reply(b)), { status: 200 }));
  const done = await runAudition(previewAudition(cases.slice(0, 1), governorContext, LAYA.id), {});
  assert.ok(done.results.every((r) => r.status === 'completed' || r.status === 'blocked'), JSON.stringify(done.results.map((r) => [r.status, r.error])));
  // Legacy records keep their raw status but never claim execution.
  assert.match(auditionCaseLabel({ status: 'interrupted' }), /legacy record: dispatch not recorded/);
  globalThis.fetch = (async (u: string) => { foreign++; throw new Error(`unexpected ${u}`); }) as typeof fetch;
});

await provesAsync({ claim: ['v6831.dl.candidate_attribution', 'v6831.dl.no_borrowed_grade'], id: 'v6831.dl.attribution_mounted', evidence: ['production-mount'], sourceRef: 'DecisionLab Overview latest (selected candidate) vs latestOverall' }, async () => {
  resetLabProjectionForTests(); await loadLab(true);
  /* A graded 100% Luna run, then a Laya run with no answers. */
  const luna = previewAudition([seedCases()[0]], governorContext, LUNA.id) as unknown as AuditionRun;
  const lunaRun: AuditionRun = { ...luna, id: 'run-luna-0001', status: 'completed', completedAt: Date.now(), results: luna.results.map((r) => ({ ...r, status: 'completed' as const, answers: r.questions.questions.filter((q) => q.kind !== 'unsupported').map((q) => ({ questionId: q.id, kind: q.kind, value: q.kind === 'boolean' ? true : q.kind === 'ordinal' ? 0 : (q as { choices: string[] }).choices?.[0] })) as never })) };
  await saveRun(lunaRun, true);
  await updateLab((s) => { for (const r of lunaRun.results) for (const a of r.answers) s.evaluations.push({ runId: lunaRun.id, snapshotId: r.snapshot.id, questionId: a.questionId, grade: 'Good', note: '', at: Date.now() }); });
  const laya = previewAudition([seedCases()[0]], governorContext, LAYA.id) as unknown as AuditionRun;
  await saveRun({ ...laya, id: 'run-laya-0002', status: 'partial', completedAt: Date.now(), results: laya.results.map((r) => ({ ...r, status: 'blocked' as const, answers: [], dispatch: { attempted: true, requestSent: false } })) }, true);
  /* Selecting Laya mounts its readiness card, which asks the LOCAL launcher (loopback) for worker status — allowed; anything else counts. */
  let loopback = 0;
  globalThis.fetch = (async (u: string) => { if (String(u).startsWith('/launcher/')) { loopback++; return new Response(JSON.stringify({ state: 'stopped', owned: false }), { status: 200 }); } foreign++; throw new Error(`unexpected ${u}`); }) as typeof fetch;
  let r!: TestRenderer.ReactTestRenderer;
  const txt = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(txt).join(''));
  const settle = async () => { await act(async () => { await new Promise((x) => setTimeout(x, 40)); }); };
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="fixture" context={governorContext} /></>); }); await settle();
  const latestCard = () => txt(r.root.find((n) => typeof n.props?.className === 'string' && n.props.className.includes('dl-latest')));
  const pick = async (id: string) => { await act(async () => r.root.findByProps({ 'aria-label': 'Candidate' }).props.onChange({ target: { value: id } })); await settle(); };
  assert.match(latestCard(), /Latest audition · .*Luna|Latest audition · /); assert.match(latestCard(), /100%/, 'Luna shows its own grade');
  await pick(LAYA.id);
  assert.match(latestCard(), new RegExp(`Latest audition · ${LAYA.label.replace(/[()]/g, '.')}`));
  assert.doesNotMatch(latestCard(), /100%/, "Luna's grade is never shown as Laya's");
  assert.match(latestCard(), /0\/1 cases completed · 1 blocked/);
  await pick(LUNA.id);
  assert.match(latestCard(), /100%/); assert.match(latestCard(), /Most recent run overall was .*Laya/, 'the other candidate is named, not merged');
  await act(async () => r.unmount());
  assert.equal(foreign, 0, 'no provider or remote request');
  assert.ok(loopback >= 1, 'only the local worker status was asked');
});

finishEvidenceSuite('v6.8.3.1 Gate A — Laya result truth (O-03 owner-live decision pending)');

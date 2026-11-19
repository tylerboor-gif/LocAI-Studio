import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { CHESS_ARTIFACT_FILES } from '../../src/data/chessArtifact';
import { RUNTIME_MANIFEST_FILE } from '../../src/utils/runtimeAuthority';
import {
  verifyRuntimeBridge, runtimeEvidenceSummary, setRuntimeSandboxRunner, currentRunnerKind, evidenceBoundaryLabel, satisfiesProductionBrowserClaim, safeDiagnostic,
} from '../../src/utils/runtimeContract';
import { __resetRuntimeHostForTests } from '../../src/utils/artifactRuntimeHost';
import { BUILT_IN_JOB_PRESETS, BUILT_IN_ROLE_PRESETS, roleFromPreset, ensureJobsLoaded, setJobs, newJob, approvePlanRevision, type HubTask } from '../../src/utils/hub';
import { requestScopedRepair } from '../../src/utils/hubRepair';
import { exportHubDiagnostics, diagnoseHubState } from '../../src/utils/hubDiagnostics';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { role } from '../support/fixtures';
import { OwnerReviewLockedPanel, ownerReviewControlsAvailable, WorkerReportBody, WORKER_REPORT_INLINE_CHARS } from '../../src/components/HubWorkspace';
import { installEmulatedBrowser, EMULATED_EVIDENCE_LABEL } from '../support/emulatedBrowser';
import { vmRuntimeRunner } from '../support/runtimeSandbox';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const flat = (n: unknown): string => typeof n === 'string' ? n : Array.isArray(n) ? n.map(flat).join('') : n && typeof n === 'object' ? flat((n as { children?: unknown }).children) : '';
const MANIFEST = CHESS_ARTIFACT_FILES.find(f => f.name === RUNTIME_MANIFEST_FILE)!.text;
const NEED = { capabilities: ['model.invoke' as const] };
const artifact = (script: string) => [
  { name: 'index.html', text: `<!doctype html><html><head><title>t</title></head><body><div id="board"></div><script>${script}</script></body></html>` },
  { name: RUNTIME_MANIFEST_FILE, /* v6.8.7.5 Gate 5 — a manifest must carry its "capabilities" list; this fixture lists only what it declares. */ text: JSON.stringify({capabilities:['model.invoke'],'model.invoke': JSON.parse(MANIFEST)['model.invoke']}) },
];
const SRC = 'runtimeContract.verifyRuntimeBridge ← iframeRuntimeRunner (real) in an emulated browser/DOM';
let fetches = 0; globalThis.fetch = (async () => { fetches++; throw new Error('no network'); }) as typeof fetch;

await provesAsync({ claim: 'runtime.verify.selftest_truth', id: 'v671.runtime.used_capability_closure', evidence: 'production-behavior', sourceRef: 'runtimeContract.verifyRuntimeBridge' }, async () => {
  const onlyModel = CHESS_ARTIFACT_FILES.map(f => f.name === RUNTIME_MANIFEST_FILE ? {...f, text: JSON.stringify({capabilities:['model.invoke'],'model.invoke': JSON.parse(f.text)['model.invoke']})} : f);
  const chessMismatch = await verifyRuntimeBridge(onlyModel);
  assert.equal(chessMismatch.passed, false);
  assert.match(chessMismatch.detail, /state.read.*not declared/);
  assert.match(chessMismatch.detail, /state.write.*not declared/);
  const bad = artifact('window.locaiSelfTest = async () => { await window.locai.invokeTool({ tool:"web.search", input:{query:"x"} }); };');
  const rt = await verifyRuntimeBridge(bad);
  assert.equal(rt.passed, false); assert.match(rt.detail, /tool.invoke/); assert.equal(rt.providerCalls, 0);
  const missingState = await verifyRuntimeBridge(artifact('window.locaiSelfTest=async()=>({exercised:["state.read"]});'), 'index.html', 100, {capabilities:['state.read','state.write','model.invoke']});
  assert.equal(missingState.passed, false); assert.match(missingState.detail, /state.read.*not declared/);
});

/* Everything below runs the REAL iframeRuntimeRunner. */
setRuntimeSandboxRunner(null);
const browser = installEmulatedBrowser();
const verify = async (files: Array<{ name: string; text: string }>, ms = 8000) => { __resetRuntimeHostForTests(); return verifyRuntimeBridge(files, 'index.html', ms, NEED); };

await provesAsync({ claim: ['runtime.verify.production_browser_path', 'selfbuild.runtime_verifier_truth'], id: 'v67.h.production_runner_success_path', evidence: ['production-behavior', 'production-callsite'], sourceRef: `${SRC} — evidence: ${EMULATED_EVIDENCE_LABEL}` }, async () => {
  const rt = await verify(CHESS_ARTIFACT_FILES);
  assert.equal(rt.passed, true, rt.detail);
  assert.equal(rt.runner, 'iframe-browser', 'the PRODUCTION runner executed this');
  assert.equal(rt.selfTest, 'ran');
  assert.deepEqual(rt.evidence!.map(e => [e.capability, e.outcome]), [['model.invoke', 'completed'], ['state.read', 'completed'], ['state.write', 'completed']]);
  assert.equal(rt.deterministicStub, true); assert.equal(rt.providerCalls, 0); assert.equal(fetches, 0, '$0 — no provider, no network');
  assert.ok(browser.frames >= 1, 'a hidden iframe was actually created and booted by the runner');
  assert.equal(evidenceBoundaryLabel(currentRunnerKind()), EMULATED_EVIDENCE_LABEL, 'and the evidence says exactly what it is');
});

await provesAsync({ claim: ['runtime.verify.selftest_truth', 'selfbuild.runtime_verifier_truth'], id: 'v67.h.self_test_truth_never_collapses', evidence: 'production-behavior', sourceRef: SRC }, async () => {
  const missing = await verify(artifact('/* no self-test */'));
  assert.equal(missing.selfTest, 'not-registered'); assert.equal(missing.passed, false);
  assert.match(missing.detail, /self-test not registered: the artifact defines no window\.locaiSelfTest/);
  assert.match(missing.detail, /model\.invoke was never attempted/);
  assert.doesNotMatch(missing.detail, /^Runtime II bridge: not exercised through the host bridge/, 'no longer the generic sentence');

  const skipped = await verify(artifact("window.locaiSelfTest = async () => ({ skipped: true, reason: 'board not ready' });"));
  assert.equal(skipped.selfTest, 'skipped'); assert.match(skipped.detail, /self-test skipped: board not ready — nothing was exercised/);

  const threw = await verify(artifact("window.locaiSelfTest = async () => { throw new TypeError('boom at e4'); };"));
  assert.equal(threw.selfTest, 'threw'); assert.match(threw.detail, /window\.locaiSelfTest threw: TypeError: boom at e4/, 'the exact safe exception class + message is retained');

  const hung = await verify(artifact('window.locaiSelfTest = () => new Promise(() => {});'), 250);
  assert.equal(hung.selfTest, 'timed-out'); assert.match(hung.detail, /self-test timed out \(self-test did not finish within 250 ms\)/);

  const outcomes = new Set([missing, skipped, threw, hung].map(r => r.selfTest));
  assert.equal(outcomes.size, 4, 'four different truths, four different outcomes');
});

await provesAsync({ claim: ['runtime.verify.receipt_diagnostics', 'selfbuild.runtime_verifier_truth'], id: 'v67.h.receipt_failure_truth_and_no_secrets', evidence: 'production-behavior', sourceRef: SRC }, async () => {
  const PROMPT = 'SECRET-PROMPT-BODY-please-do-not-export sk-abcdefghijklmnop1234';
  const denied = await verify(artifact(`window.locaiSelfTest = async () => { try { await window.locai.invokeModel({ model: 'not-in-the-manifest', prompt: ${JSON.stringify(PROMPT)}, schema: { type: 'object', properties: { ok: { type: 'boolean' } } }, maxOutputTokens: 50 }); } catch (e) {} return { ok: true }; };`));
  assert.equal(denied.selfTest, 'ran', 'the self-test ran; the capability did not succeed');
  const e = denied.evidence!.find(x => x.capability === 'model.invoke')!;
  assert.ok(['denied', 'failed'].includes(e.outcome), `an ATTEMPTED capability that the host refused is reported as such (${e.outcome})`);
  assert.ok(e.code, 'a safe error code is retained'); assert.equal(e.sentToProvider, false);
  assert.match(denied.detail, /model\.invoke was attempted and (DENIED|FAILED) by the host \(receipt .*code .*not sent to provider\)/);
  assert.doesNotMatch(denied.detail, /never attempted/, 'attempted ≠ never attempted');
  const exported = JSON.stringify(denied);
  assert.doesNotMatch(exported, /SECRET-PROMPT-BODY|sk-abcdefghijklmnop/, 'no prompt body or credential is exported');
  assert.equal(safeDiagnostic('key sk-abcdefghijklmnop1234 x'), 'key [redacted] x');
});

await provesAsync({ claim: ['runtime.verify.selftest_truth', 'selfbuild.runtime_verifier_truth'], id: 'v67.h.runner_unavailable_is_an_environment_fault', evidence: 'production-behavior', sourceRef: SRC }, async () => {
  browser.restore();
  const G = globalThis as unknown as Record<string, unknown>; const hadDocument = G.document; delete G.document;   // setup.ts installs a plain linkedom document; remove it so the runner sees NO browser
  __resetRuntimeHostForTests();
  let rt;
  try { rt = await verifyRuntimeBridge(CHESS_ARTIFACT_FILES, 'index.html', 2000, NEED); } finally { G.document = hadDocument; }
  assert.equal(rt.passed, false, 'fails closed');
  assert.equal(rt.selfTest, 'runner-unavailable');
  assert.match(rt.detail, /no browser sandbox was available .* a verifier environment fault, not evidence about the artifact/);
  assert.equal(evidenceBoundaryLabel('iframe-browser'), 'production hidden-browser verification', 'outside an emulated DOM the label is the strong one');
});

await provesAsync({ claim: ['runtime.verify.emulated_dom_label', 'selfbuild.runtime_verifier_truth'], id: 'v67.h.production_claim_needs_production_runner', evidence: 'production-behavior', sourceRef: 'runtimeContract.evidenceBoundaryLabel / setRuntimeSandboxRunner' }, async () => {
  assert.equal(currentRunnerKind(), 'iframe-browser');
  setRuntimeSandboxRunner(vmRuntimeRunner as never);
  try {
    assert.equal(currentRunnerKind(), 'injected-substitute');
    __resetRuntimeHostForTests();
    const rt = await verifyRuntimeBridge(CHESS_ARTIFACT_FILES, 'index.html', 8000, NEED);
    assert.equal(rt.passed, true, 'the substitute passes — as an ADJACENT deterministic check');
    assert.equal(rt.runner, 'injected-substitute');
    assert.match(evidenceBoundaryLabel(rt.runner!), /adjacent deterministic substitute .* not production hidden-browser verification/);
    assert.equal(satisfiesProductionBrowserClaim(rt.runner!), false, 'a substituted runner can NEVER satisfy a production hidden-browser claim');
    const missing = await verifyRuntimeBridge(artifact('/* none */'), 'index.html', 4000, NEED);
    assert.equal(missing.selfTest, 'not-registered', 'the vm substitute reports a missing self-test the same way the browser guest does');
  } finally { setRuntimeSandboxRunner(null); }
  assert.equal(satisfiesProductionBrowserClaim('iframe-browser'), true);
});

proves({ claim: ['hub.selfbuild.uiux_crew', 'selfbuild.crew_composition'], id: 'v67.h.selfbuild_crew_includes_uiux', evidence: 'production-behavior', sourceRef: 'hub.BUILT_IN_JOB_PRESETS selfbuild-locai' }, () => {
  const crew = BUILT_IN_JOB_PRESETS.find(p => p.id === 'selfbuild-locai')!.crew;
  assert.deepEqual(crew, ['Lead', 'Engineer / Architect', 'Implementer', 'UI / UX Design', 'V&V / QA', 'Scribe']);
  const ui = BUILT_IN_ROLE_PRESETS.find(r => r.name === 'UI / UX Design')!;
  assert.equal(ui.canWrite, true, 'a write-capable specialist');
  for (const name of crew) assert.ok(BUILT_IN_ROLE_PRESETS.some(r => r.name === name), `${name} resolves to a real role preset`);
  const qa = BUILT_IN_ROLE_PRESETS.find(r => r.name === 'V&V / QA')!; const lead = BUILT_IN_ROLE_PRESETS.find(r => r.name === 'Lead')!;
  assert.notEqual(qa.id, lead.id, 'QA and Lead stay separate roles'); assert.notEqual(qa.id, ui.id);
});

await provesAsync({ claim: 'selfbuild.owner_action_truth', id: 'v67.h.owner_review_only_after_verification_and_says_why', evidence: 'production-mount', sourceRef: 'components/HubWorkspace ownerReviewControlsAvailable / OwnerReviewLockedPanel' }, async () => {
  const phases = ['draft', 'team', 'planning', 'awaiting-approval', 'running', 'needs-review', 'review-required', 'blocked', 'complete', 'stopped'] as const;
  assert.deepEqual(phases.filter(ownerReviewControlsAvailable), ['needs-review'], 'Accept / Accept + Final Review / Reject / Revise are reachable in exactly one lifecycle state');
  const job = { tasks: [{ id: 't1', title: 'Build Chess vs Grok', status: 'blocked', checkResults: [{ passed: false, detail: 'Runtime II bridge: model.invoke was never attempted (no host receipt was produced)' }, { passed: true, detail: 'ok' }] }, { id: 't2', title: 'Notes', status: 'done', checkResults: [] }] };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<OwnerReviewLockedPanel job={job as never} />); });
  const text = flat(r.toJSON());
  assert.match(text, /Standard acceptance requires verification/);assert.match(text,/After automatic work stops/);assert.match(text,/safety and required code gates still need resolution/);
  assert.match(text, /Accept \/ Accept \+ Final Review \/ Reject \/ Revise/);
  assert.match(text, /Build Chess vs Grok/); assert.match(text, /model\.invoke was never attempted/, 'and the SPECIFIC reason is shown, not a generic sentence');
  assert.doesNotMatch(text, /Notes/, 'only failing tasks are listed');
  await act(async () => r.unmount());
});

await provesAsync({ claim: 'selfbuild.owner_action_truth', id: 'v67.h.worker_report_is_never_silently_truncated', evidence: 'production-mount', sourceRef: 'components/HubWorkspace WorkerReportBody' }, async () => {
  let opened = 0;
  const long = 'x'.repeat(WORKER_REPORT_INLINE_CHARS * 5);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<WorkerReportBody text={long} onOpenLarge={() => { opened++; }} />); });
  assert.ok(r.root.findByProps({ 'data-report-clamp': true }), 'a long report says its field scrolls and how big it is');
  assert.match(flat(r.toJSON()), /4,500 characters/);
  await act(async () => { r.root.findByProps({ 'data-open-large': true }).props.onClick(); });
  assert.equal(opened, 1, 'the Open large affordance is wired to the production handler');
  await act(async () => r.unmount());
  await act(async () => { r = TestRenderer.create(<WorkerReportBody text="short report" onOpenLarge={() => {}} />); });
  assert.equal(r.root.findAllByProps({ 'data-report-clamp': true }).length, 0, 'a short report gets no clamp notice');
  await act(async () => r.unmount());
});

await provesAsync({ claim: ['runtime.repair.exact_failure_evidence', 'selfbuild.repair_evidence'], id: 'v67.h.repair_brief_carries_the_specific_reason', evidence: ['production-behavior', 'production-callsite'], sourceRef: `${SRC} → hubRepair.requestScopedRepair` }, async () => {
  await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
  // 1) the REAL verifier (production runner, emulated DOM) fails a self-test that throws
  const again = installEmulatedBrowser();   // an earlier test tore its emulated browser down
  let verdict: Awaited<ReturnType<typeof verify>>;
  try { verdict = await verify(artifact("window.locaiSelfTest = async () => { throw new TypeError('boom at e4'); };")); } finally { again.restore(); }
  assert.equal(verdict.passed, false);
  assert.equal(verdict.selfTest, 'threw', 'the runner really booted the artifact this time');
  // 2) that exact verification result is what the failed task holds …
  const j = newJob('repair evidence', '', 'x', { output: 'job', maxRepairs: 2 } as never);
  j.roles = [role('impl', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'T', title: 'Build Chess vs Grok', detail: 'x', roleId: 'impl', status: 'review', verification: 'failed', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0,
    checkResults: [{ kind: 'interactive-web', passed: false, target: 'runtime bridge', detail: verdict.detail }],
    producedFiles: ['index.html'] } as HubTask];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  // 3) … and the production repair queue puts it in front of the repair worker
  const repair = requestScopedRepair(j.id, 'T')!;
  assert.ok(repair, 'a repair was queued');
  assert.match(repair.detail, /window\.locaiSelfTest threw: TypeError: boom at e4/, 'the repair brief contains the SPECIFIC self-test reason, not only a generic failure sentence');
  assert.match(repair.detail, /model\.invoke was never attempted/);
  assert.doesNotMatch(repair.detail, /^Fix the failed verification[\s\S]*not exercised through the host bridge: model\.invoke\.$/);
  assert.equal(repair.repairGeneration, 1); assert.equal(repair.maxRepairs, 2, 'bounded repair accounting is unchanged');
  assert.doesNotMatch(repair.detail, /sk-[A-Za-z0-9]{8,}/, 'and nothing secret is in it');
});

await provesAsync({ claim: 'hub.selfbuild.uiux_crew', id: 'v67.h.uiux_role_is_present_and_assignable', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'hub.BUILT_IN_JOB_PRESETS / BUILT_IN_ROLE_PRESETS → roleFromPreset → diagnoseHubState' }, async () => {
  await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
  const crew = BUILT_IN_JOB_PRESETS.find(p => p.id === 'selfbuild-locai')!.crew;
  // the crew as the app instantiates it: each name → its role preset → a real HubRole
  const roles = crew.map(name => roleFromPreset(BUILT_IN_ROLE_PRESETS.find(r => r.name === name)!, 'kimi-k3'));
  const ui = roles.find(r => r.name === 'UI / UX Design')!;
  assert.ok(ui, 'the crew instantiates a UI / UX Design role'); assert.equal(ui.canWrite, true); assert.ok(ui.ceilingUsd > 0);
  assert.equal(new Set(roles.map(r => r.id)).size, roles.length, 'every crew member is a distinct role');
  assert.equal(roles.find(r => r.name === 'V&V / QA')!.canWrite, false, 'V&V stays read-only: the crew’s separation of duties is intact');
  // assignable: a task can be given to it, and the Hub's own state diagnostics accept the assignment
  const j = newJob('uiux assignment', '', 'Design the settings screen.', { output: 'job' } as never);
  j.roles = roles;
  j.tasks = [{ id: 'T1', title: 'Design the settings screen', detail: 'x', roleId: ui.id, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 } as HubTask];
  const findings = diagnoseHubState(j);
  assert.deepEqual(findings.filter(f => /role/i.test(JSON.stringify(f)) && /(missing|unknown|no such|not found|unassign)/i.test(JSON.stringify(f))), [], 'no diagnostic objects to the assignment');
  assert.equal(j.tasks[0].roleId, ui.id);
});

await provesAsync({ claim: ['runtime.verify.receipt_diagnostics', 'runtime.verify.emulated_dom_label'], id: 'v67.h.denied_receipt_and_emulated_boundary_are_exported', evidence: ['production-behavior', 'artifact'], sourceRef: 'runtimeContract.runtimeEvidenceSummary (emulated real runner) → hubDiagnostics.exportHubDiagnostics' }, async () => {
  await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
  const PROMPT = 'SECRET-PROMPT-BODY sk-abcdefghijklmnop1234';
  const emu = installEmulatedBrowser();
  let summary: ReturnType<typeof runtimeEvidenceSummary>;
  try {
    const rt = await verify(artifact(`window.locaiSelfTest = async () => { try { await window.locai.invokeModel({ model: 'not-in-the-manifest', prompt: ${JSON.stringify(PROMPT)}, schema: { type: 'object', properties: { ok: { type: 'boolean' } } }, maxOutputTokens: 50 }); } catch (e) {} return { ok: true }; };`));
    summary = runtimeEvidenceSummary(rt);      // the boundary is stamped WHILE the emulated browser is what executed it
  } finally { emu.restore(); }
  assert.ok(summary);
  const j = newJob('diagnostics artifact', '', 'x', { output: 'job' } as never);
  j.tasks = [{ id: 'T', title: 'Build', detail: 'x', roleId: 'r', status: 'blocked', verification: 'failed', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, runtimeEvidence: summary } as HubTask];
  setJobs(prev => [...prev, j]);
  const exported = exportHubDiagnostics(j.id);                      // the ARTIFACT
  const ev = JSON.parse(exported).tasks[0].runtimeEvidence;
  assert.equal(ev.boundary, 'production runner code · emulated browser/DOM', 'the exported evidence says what actually executed it — and that the DOM was emulated');
  assert.equal(ev.runner, 'iframe-browser'); assert.equal(ev.selfTest, 'ran'); assert.equal(ev.deterministicStub, true); assert.equal(ev.passed, false);
  const cap = ev.capabilities.find((c: { capability: string }) => c.capability === 'model.invoke');
  assert.ok(['denied', 'failed'].includes(cap.outcome), `an attempted-but-refused capability is exported as such (${cap.outcome})`);
  assert.ok(cap.code && cap.receiptState, 'safe error code and receipt state are exported'); assert.equal(cap.sentToProvider, false);
  assert.doesNotMatch(exported, /SECRET-PROMPT-BODY|sk-abcdefghijklmnop/, 'no prompt body and no credential in the exported file');
});

browser.restore();
finishEvidenceSuite('v6.7 Phase H — Runtime-II verifier truth, evidence boundary, crew, owner-action truth');

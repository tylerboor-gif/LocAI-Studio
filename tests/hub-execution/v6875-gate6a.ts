// v6.8.7.5 Gate 6a — Checkpoint 2 fixes, logic. One proof per item:
//   1. two checks where the first leaves a host call in flight: both are judged, each with its own receipts; and an
//      Advisory wallet's refusal no longer names a "$0.00 ceiling";
//   2. every reviewer criterion for a revision in ONE turn, verdicts first, a cap the verdicts fit, and a reply cut off
//      after its verdicts still counts (through the real Hub turn and runTaskChecks);
//   3. one time limit for host and driver, and the owner's permission wait never counts against it;
//   4. an owner-play charge is a ledger row on its job, and an amount under one cent shows its digits;
//   5. the Lead is told the selectable model ids; a named model that is not selectable fails the plan check and blocks Go;
//   7. a model the plan names that no check called is said in one line;
//  12. "Run the checks again" is offered only for results that were not the artifact's fault, with its estimate, and runs
//      through hubCommands.
// $0 — no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { verifyArtifactAcceptance, ACCEPTANCE_LIMITS, type AcceptanceContract, type AcceptanceCriterion, type AcceptanceStep, type AcceptanceResult } from '../../src/utils/artifactAcceptance';
import { openRuntimeSession, handleRuntimeMessage, RUNTIME_DEFAULT_TIMEOUT_MS, type RuntimeRequestManifest } from '../../src/utils/artifactRuntimeHost';
import { parseRuntimeManifest } from '../../src/utils/runtimeAuthority';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { contentHashOf } from '../../src/utils/interactiveArtifact';
import { manifestTextForAbilities, leadSheet } from '../../src/utils/hubCapabilitySheet';
import { UnknownPricingBudgetError } from '../../src/utils/budgetErrors';
import { reviewCriteria, reviewerPrompt, reviewerMaxOutputTokens, parseReviewerReply, REVIEW_CUT_OFF_REASON } from '../../src/utils/hubReviewer';
import { selectableModelIds } from '../../src/utils/hubSelectable';
import { planCheck, planCheckBlockers, fixRequest } from '../../src/utils/hubPlanCheck';
import { uncalledModels, uncalledModelsLine } from '../../src/utils/hubProof';
import { recheckOffer, rerunnable } from '../../src/utils/hubRecheck';
import { verificationDecision } from '../../src/utils/hubNextStep';
import { ownerPlayLedgerRow } from '../../src/utils/runtimeSpendRow';
import { formatUsd } from '../../src/utils/hubCost';
import { hubCommands } from '../../src/utils/hubCommands';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubEngineDeps, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { installEmulatedBrowser } from '../support/emulatedBrowser';
import { role, until, connections } from '../support/fixtures';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => { throw new Error('no network in a $0 test'); }) as typeof fetch;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const by = { provider: 'fixture', model: 'independent-verifier', at: 1, artifactSeen: false as const };
const contract = (criteria: Array<Partial<AcceptanceCriterion> & { id: string }>): AcceptanceContract => ({
  schema: 1, goal: 'A small page', generatedBy: by, scriptProvenance: by,
  criteria: criteria.map(c => ({ statement: `Criterion ${c.id}`, verification: 'Drive the page', evidenceKind: 'behavioral', required: true, mechanism: 'host-script', ...c })),
});
const file = (name: string, text: string) => ({ name, text });
/* One button that asks a model through the host; "asked" flips at once, the reply lands later. */
const askPage = (model: string) => [
  file('index.html', '<!doctype html><html><head><title>Ask</title></head><body><button id="ask">Ask</button><p id="asked">no</p><p id="reply"></p><script src="app.js"></script></body></html>'),
  file('app.js', `(function(){document.getElementById('ask').addEventListener('click',function(){document.getElementById('asked').textContent='yes';
 window.locai.invokeModel({model:${JSON.stringify(model)},prompt:'Your move.',maxOutputTokens:20}).then(function(r){document.getElementById('reply').textContent='Reply: '+(r.text||'ok');},function(e){document.getElementById('reply').textContent='Refused: '+e.code;});});})();`),
  file('locai.runtime.json', manifestTextForAbilities({ saveState: false, models: [model], webSearch: false, readFiles: false })),
];
type Receipt = NonNullable<AcceptanceResult['runtimeReceipts']>[number];
const modelCalls = (r: AcceptanceResult) => (r.runtimeReceipts ?? []).filter((x: Receipt) => x.capability === 'model.invoke');

// ── 1 ────────────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.checks_do_not_bleed', id: 'v6875.gate6a.first_check_leaves_a_call_in_flight_both_judged_with_own_receipts', evidence: 'production-behavior', sourceRef: 'artifactAcceptance.verifyArtifactAcceptance (one host session per check) → acceptanceSettle.settleCheckCalls ← emulated DOM, stand-in host' }, async () => {
  const browser = installEmulatedBrowser();
  try {
    const files = askPage('grok-4.7');
    let calls = 0;
    const slow = () => { calls++; return new Promise<string>(res => setTimeout(() => res('Nf6'), 900)); };
    /* c1's last step is the click: it passes while its model call is still running. c2 then sends the very same request. */
    const c = contract([
      { id: 'c1', script: [{ op: 'click', selector: '#ask' }, { op: 'assert', selector: '#asked', property: 'text', expected: 'yes' }] as AcceptanceStep[] },
      { id: 'c2', evidenceKind: 'runtime', script: [{ op: 'click', selector: '#ask' }, { op: 'assert', selector: '#reply', property: 'text', expected: 'Reply: Nf6' }] as AcceptanceStep[] },
    ]);
    const t0 = Date.now();
    const [c1, c2] = await verifyArtifactAcceptance({ contract: c, files, entry: 'index.html', artifactFingerprint: `${contentHashOf(files)}:${Math.random()}`, contractFingerprint: `c:${Math.random()}`, deps: createStubRuntimeDeps({ models: ['grok-4.7'], modelReply: slow }).deps });
    assert.equal(calls, 2, 'each check made its own call');
    assert.equal(c1.status, 'PASS', `c1 judged (${c1.detail})`);
    assert.equal(c2.status, 'PASS', `c2 judged (${c2.detail})`);
    assert.equal(modelCalls(c1).length, 1, 'c1 owns the call its last click started (it used to be empty)');
    assert.ok(modelCalls(c1)[0].states.some(s => s.state === 'completed'), 'c1 waited for its call to land before it ended');
    assert.equal(c1.proof, 'proven-live', 'so its pass rode a completed live call');
    assert.equal(modelCalls(c2).length, 1, 'c2 has exactly its own call, not c1\'s');
    assert.notEqual(modelCalls(c1)[0].requestId, modelCalls(c2)[0].requestId);
    assert.notEqual(modelCalls(c1)[0].sessionId, modelCalls(c2)[0].sessionId, 'each check has its own host session: the next starts clean');
    assert.ok(Date.now() - t0 >= 1700, 'the first check did not end while its call was in flight');
  } finally { browser.restore(); }
  /* The refusal c3 got was the broker's no-silent-re-send guard raised on the job's Advisory wallet, whose enforced ceiling
     is 0. It named "the $0.00 ceiling", a ceiling that does not exist. */
  const advisory = new UnknownPricingBudgetError(0, 'hub:j:job', 0, ['an earlier request to this same model has unreported billing'], { scope: 'request', resolution: 'LocAI does not silently re-send after an ambiguous provider response.' });
  assert.doesNotMatch(advisory.message, /\$0\.00 ceiling/);
  assert.match(advisory.message, /^LocAI did not send this request because an earlier request to this same model has unreported billing\. Request not sent\./);
  const hard = new UnknownPricingBudgetError(3, 'hub:j:job', 3, ['an earlier request to this same model has unreported billing'], { scope: 'request' });
  assert.match(hard.message, /^LocAI cannot guarantee the \$3\.00 ceiling because/, 'a real ceiling is still named');
});

// ── 2 ────────────────────────────────────────────────────────────────────────
const settings = { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
const reviewerCriteria = [
  { id: 'c5', statement: 'The board uses Unicode pieces.', evidenceKind: 'content' as const, verification: 'Read the source.', required: true, mechanism: 'reviewer' as const },
  { id: 'c6', statement: 'No external resources are loaded.', evidenceKind: 'content' as const, verification: 'Read the source.', required: true, mechanism: 'reviewer' as const },
];
const pausedJob = (over: Partial<HubJob> = {}): HubJob => {
  const j = newJob('Chess', '', 'Build me a chess game.', settings);
  const t: HubTask = { id: 'A', title: 'Build the board', detail: 'Write the page.', roleId: 'w', status: 'review', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, checks: [{ kind: 'acceptance' }], result: 'A chess page with Unicode pieces and nothing external.', producedFiles: ['index.html'], verification: 'skipped', checkResults: [{ kind: 'acceptance', target: 'c5', passed: false, detail: 'c5 BLOCKED: cut off', inconclusive: 'unavailable' }] as never };
  return { ...j, status: 'stopped', consentAt: 1, startedAt: 1, roles: [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })], tasks: [t],
    acceptanceContract: { schema: 1, goal: 'Build me a chess game.', criteria: reviewerCriteria, generatedBy: by, approvedAt: 1 }, ...over };
};
await provesAsync({ claim: 'v6875.gate6a.reviewer_verdict_first', id: 'v6875.gate6a.one_reviewer_turn_verdicts_first_cut_off_after_verdicts_counts', evidence: 'production-behavior', sourceRef: 'hubReviewer.reviewCriteria ← hub.ts runTaskChecks reviewBatch → runHubWorkerTurn (truncated reply carries partialText)' }, async () => {
  /* The prompt: one turn for both, every verdict before any reason, a cap sized for that shape. */
  const p = reviewerPrompt('goal', reviewerCriteria, '{}');
  assert.match(p.user, /verdicts first: \{"verdicts":\{"c5":"PASS\|FAIL\|BLOCKED","c6":"PASS\|FAIL\|BLOCKED"\},"details":/);
  assert.ok(reviewerMaxOutputTokens(2) > reviewerMaxOutputTokens(1) && reviewerMaxOutputTokens(1) > 800, 'the cap grows with the criteria and starts above the 800 that cut c5 off');
  assert.deepEqual([...parseReviewerReply('{"verdicts":{"c5":"PASS","c6":"FAIL"},"details":{"c5":"Unicode pieces in the', ['c5', 'c6'])], [['c5', { status: 'PASS', detail: REVIEW_CUT_OFF_REASON }], ['c6', { status: 'FAIL', detail: REVIEW_CUT_OFF_REASON }]], 'a reply cut off after its verdicts still counts');
  const none = await reviewCriteria({ goal: 'g', criteria: reviewerCriteria, content: '{}', run: async () => { throw Object.assign(new Error('truncated: max_tokens'), { partialText: '{"verdi' }); } });
  assert.equal(none.get('c5')!.status, 'BLOCKED'); assert.match(none.get('c5')!.detail, /cut off \(max_tokens\) before judging c5/);

  /* Through the real Hub turn: the reviewer is cut off on max_tokens after writing both verdicts. */
  const turns: Array<{ user: string; maxTokens?: number }> = [];
  const engine = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: Record<string, unknown>) => {
      const first = (a.messages as Array<{ content: unknown }> | undefined)?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done', finish = 'stop';
      if (/EACH CRITERION:/.test(user) && /ARTIFACT:/.test(user)) { turns.push({ user, maxTokens: a.maxTokens as number | undefined }); reply = '{"verdicts":{"c5":"PASS","c6":"PASS"},"details":{"c5":"Pieces are \\u265a and frie'; finish = 'max_tokens'; }
      (a.onCost as (n: number) => void)?.(0.001); (a.onChunk as (s: string) => void)?.(reply); (a.onFinishReason as (s: string) => void)?.(finish);
    },
  } as unknown as HubEngineDeps;
  const j = pausedJob();
  setJobs([j]);
  const cmd = hubCommands(engine);
  const d = verificationDecision(getJobs()[0])!;
  assert.equal(d.recheck, undefined, 'no evidence yet, so nothing to run again');
  const { recheckSavedOutput } = await import('../../src/utils/hub');
  await recheckSavedOutput(engine, j.id, 'A');
  assert.equal(turns.length, 1, 'c5 and c6 went in ONE reviewer turn (they were two turns of ~14,000 input tokens each)');
  assert.ok(turns[0].user.includes('"id":"c5"') && turns[0].user.includes('"id":"c6"'));
  const ev = (id: string) => [...getJobs()[0].acceptanceEvidence!].reverse().find(r => r.criterionId === id)!;
  assert.equal(ev('c5').status, 'PASS', `c5 has its verdict although the reply was cut off (${ev('c5').detail})`);
  assert.equal(ev('c6').status, 'PASS');
  assert.equal(ev('c6').detail, REVIEW_CUT_OFF_REASON);
  void cmd;
});

// ── 3 ────────────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.one_time_limit', id: 'v6875.gate6a.host_and_driver_share_one_limit_and_owner_wait_never_counts', evidence: 'production-behavior', sourceRef: 'artifactRuntimeHost.handleRuntimeMessage (timer starts after the permission answer) · ACCEPTANCE_LIMITS.hostWaitMs = RUNTIME_DEFAULT_TIMEOUT_MS' }, async () => {
  assert.equal(ACCEPTANCE_LIMITS.hostWaitMs, RUNTIME_DEFAULT_TIMEOUT_MS, 'the driver waits exactly as long as the host lets a call run');
  assert.equal(RUNTIME_DEFAULT_TIMEOUT_MS, 45_000, 'the 30 s host limit and the 45 s driver wait no longer disagree');
  const MANIFEST: RuntimeRequestManifest = parseRuntimeManifest(JSON.stringify({ 'model.invoke': { models: ['grok-4.7'], maxCallsPerSession: 5, maxSpendUsd: 1, maxOutputTokens: 100 } }))!;
  const send = async (permissionMs: number, replyMs: number, timeoutMs: number) => {
    const stub = createStubRuntimeDeps({ models: ['grok-4.7'], modelReply: () => new Promise(res => setTimeout(() => res('Nf6'), replyMs)) });
    stub.deps.requestPermission = () => new Promise(res => setTimeout(() => res({ decision: 'session' }), permissionMs));   // the owner reads the prompt
    const s = openRuntimeSession({ artifactId: `art_${Math.random()}`, revision: 1, request: MANIFEST, title: 'Chess' });
    return handleRuntimeMessage(s.id, { v: 2, type: 'runtime.request', requestId: `req${Math.random().toString(36).slice(2, 10)}`, sessionId: s.id, nonce: s.nonce, artifactId: s.artifactId, revision: s.revision, capability: 'model.invoke', payload: { model: 'grok-4.7', prompt: 'Your move.', timeoutMs } }, stub.deps);
  };
  const owner = await send(400, 50, 200);
  assert.equal(owner?.status, 'completed', 'the owner took twice the limit to answer the prompt, and the call still had its full limit');
  const slow = await send(0, 400, 200);
  assert.equal(slow?.status, 'timed-out', 'the limit does run once the call is sent');
});

// ── 4 ────────────────────────────────────────────────────────────────────────
proves({ claim: 'v6875.gate6a.owner_play_cost', id: 'v6875.gate6a.owner_play_charge_lands_on_its_job_and_shows_under_a_cent', evidence: 'production-behavior', sourceRef: 'runtimeSpendRow.ownerPlayLedgerRow ← ArtifactViewer recordSpend (host passes the session jobId); RuntimePanel spent() = hubCost.formatUsd' }, () => {
  const row = ownerPlayLedgerRow({ provider: 'xai', model: 'grok-4.7', usd: 0.0028, artifactId: 'art_1', revision: 2, jobId: 'job_chess' });
  assert.equal(row.jobId, 'job_chess', 'filed under the job, so it appears on that job\'s spend list');
  assert.equal(row.usd, 0.0028); assert.equal(row.spendClassification, 'measured');
  assert.equal(ownerPlayLedgerRow({ provider: 'xai', model: 'grok-4.7', usd: null, artifactId: 'art_1', revision: 2 }).spendClassification, 'unknown', 'an unpriced call stays unknown, never $0');
  assert.equal(formatUsd(0.0028), '$0.003', 'the panel\'s format: under one cent shows its digits (it read "$0.00")');
});

// ── 5 ────────────────────────────────────────────────────────────────────────
proves({ claim: 'v6875.gate6a.lead_told_model_ids', id: 'v6875.gate6a.lead_sheet_lists_selectable_ids_and_unknown_model_blocks_go', evidence: 'production-behavior', sourceRef: 'hubCapabilitySheet.leadSheet ← hubSelectable.selectableModelIds; hubPlanCheck.planCheck / planCheckBlockers / fixRequest' }, () => {
  const ids = selectableModelIds();
  assert.ok(ids.length > 0, 'the roster has selectable models here');
  const sheet = leadSheet({ roles: [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead' })], settings, codeJob: undefined } as never);
  assert.doesNotMatch(sheet, /<exact model id the owner named>/, 'the placeholder is gone');
  const line = sheet.split('\n').find(l => l.startsWith('SELECTABLE MODELS'))!;
  assert.ok(line, 'the sheet has the list');
  for (const id of ids) assert.ok(line.includes(id), `${id} is listed`);
  const t: HubTask = { id: 'A', title: 'A', detail: 'Write the page.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 };
  const base = { ...pausedJob(), status: 'planned', consentAt: undefined, tasks: [t] } as HubJob;
  const ok = planCheck({ ...base, hostAbilities: { saveState: true, models: [ids[0]], webSearch: false, readFiles: false } })!;
  assert.equal(ok.lines.find(l => l.id === 'models'), undefined, 'a selectable id passes');
  const bad = planCheck({ ...base, hostAbilities: { saveState: true, models: ['grok-4.7-turbo-nobody-sells'], webSearch: false, readFiles: false } })!;
  const failed = bad.lines.find(l => l.id === 'models')!;
  assert.equal(failed.ok, false, 'a named model that is not selectable is a failed line, not a passing note');
  assert.match(failed.text, /grok-4\.7-turbo-nobody-sells, which is not a model your accounts can select/);
  assert.equal(bad.ok, false);
  assert.equal(bad.lines.find(l => l.id === 'live'), undefined, 'it is not offered for live proof either');
  const blocker = planCheckBlockers({ ...base, hostAbilities: { saveState: true, models: ['grok-4.7-turbo-nobody-sells'], webSearch: false, readFiles: false } }).find(b => b.id === 'plan-check:models')!;
  assert.equal(blocker.resolverLabel, 'Ask the Lead to fix it', 'it blocks Go and offers the fix');
  assert.match(fixRequest(bad), /grok-4\.7-turbo-nobody-sells: use an exact id from the selectable list/);
});

// ── 7 ────────────────────────────────────────────────────────────────────────
proves({ claim: 'v6875.gate6a.declared_model_not_called', id: 'v6875.gate6a.declared_model_no_check_called_is_one_line', evidence: 'production-behavior', sourceRef: 'hubProof.uncalledModels / uncalledModelsLine ← HubWorkspace result card and Ledger' }, () => {
  const result = (over: Partial<AcceptanceResult>): AcceptanceResult => ({ criterionId: 'c1', status: 'PASS', detail: 'ok', at: 1, artifactFingerprint: 'f', boundary: 'b', ...over });
  const abilities = { saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false };
  assert.equal(uncalledModelsLine({ hostAbilities: abilities, acceptanceEvidence: [] }), '', 'nothing before any check ran');
  const silent = { hostAbilities: abilities, acceptanceEvidence: [result({ runtimeReceipts: [{ requestId: 'r1', sessionId: 's', capability: 'state.read', dispatched: false, states: [] }] as never })] };
  assert.deepEqual(uncalledModels(silent), ['grok-4.7']);
  assert.equal(uncalledModelsLine(silent), 'No check called grok-4.7, which the plan says the result calls.');
  const called = { hostAbilities: abilities, acceptanceEvidence: [result({ runtimeReceipts: [{ requestId: 'r2', sessionId: 's', capability: 'model.invoke', target: 'xai/grok-4.7', dispatched: true, states: [{ state: 'completed', at: 2 }] }] as never })] };
  assert.equal(uncalledModelsLine(called), '', 'a recorded call to it clears the line');
});

// ── 12 ───────────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.run_checks_again', id: 'v6875.gate6a.run_the_checks_again_offered_for_not_the_artifacts_fault_and_runs', evidence: 'production-behavior', sourceRef: 'hubRecheck.recheckOffer / rerunnable ← hubNextStep.verificationDecision → hubCommands.recheck → hub.recheckSavedOutput' }, async () => {
  const ev = (criterionId: string, over: Partial<AcceptanceResult>): AcceptanceResult => ({ criterionId, status: 'BLOCKED', detail: 'x', at: 2, artifactFingerprint: 'f', boundary: 'b', ...over });
  const refused = { requestId: 'r', sessionId: 's', capability: 'model.invoke', target: 'xai/grok-4.7', dispatched: false, states: [{ state: 'denied', at: 1 }], error: { code: 'spend-policy', reason: 'not sent', sentToProvider: false, billed: 'no' } };
  const evidence = [
    ev('c3', { proof: 'not-proven', runtimeReceipts: [refused] as never }),   // a refused call: not the page's fault
    ev('c5', {}),                                                             // a reviewer cut off
    ev('c1', { status: 'FAIL' }),                                             // the page's fault: repair, not re-run
    ev('c7', { proof: 'not-proven' }),                                        // went without live proof: re-running changes nothing
  ];
  const contractWith = { schema: 1 as const, goal: 'g', generatedBy: by, approvedAt: 1, criteria: [
    { id: 'c1', statement: 's', evidenceKind: 'behavioral' as const, verification: 'v', required: true, mechanism: 'host-script' as const },
    { id: 'c3', statement: 's', evidenceKind: 'runtime' as const, verification: 'v', required: true, mechanism: 'host-script' as const },
    ...reviewerCriteria, { id: 'c7', statement: 's', evidenceKind: 'runtime' as const, verification: 'v', required: true, mechanism: 'host-script' as const }] };
  const j = pausedJob({ acceptanceEvidence: evidence, acceptanceContract: contractWith, hostAbilities: { saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false } });
  assert.deepEqual(rerunnable(j).map(r => r.criterionId).sort(), ['c3', 'c5']);
  const offer = recheckOffer(j, 'A')!;
  assert.deepEqual(offer.criteria.sort(), ['c3', 'c5']);
  assert.match(offer.estimate, /^at most \$\d/, 'its estimate is shown with it');
  assert.equal(offer.enabled, true);
  assert.equal(recheckOffer({ ...j, acceptanceEvidence: [ev('c1', { status: 'FAIL' })] }, 'A'), null, 'a real failure offers repair, not a re-run');

  let reviews = 0;
  const engine = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: Record<string, unknown>) => {
      const first = (a.messages as Array<{ content: unknown }> | undefined)?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done';
      if (/EACH CRITERION:/.test(user)) { reviews++; reply = '{"verdicts":{"c5":"PASS","c6":"PASS"},"details":{"c5":"ok","c6":"ok"}}'; }
      (a.onCost as (n: number) => void)?.(0.001); (a.onChunk as (s: string) => void)?.(reply); (a.onFinishReason as (s: string) => void)?.('stop');
    },
  } as unknown as HubEngineDeps;
  const reviewOnly = pausedJob({ acceptanceEvidence: [ev('c5', {}), ev('c6', {})] });
  setJobs([reviewOnly]);
  const d = verificationDecision(getJobs()[0])!;
  assert.ok(d.recheck, 'the decision carries the offer (the sticky row\'s Decide and the thread\'s card both read it)');
  const cmd = hubCommands(engine);
  assert.deepEqual(cmd.recheck(reviewOnly.id, 'A'), { ok: true });
  await until(() => reviews === 1 && [...getJobs()[0].acceptanceEvidence!].reverse().find(r => r.criterionId === 'c5')!.status === 'PASS', 'the checks ran again and c5 has a verdict');
  assert.equal(cmd.recheck(reviewOnly.id, 'nope').ok, false, 'refused for a task that is not waiting');
});

finishEvidenceSuite('v6.8.7.5 Gate 6a · Checkpoint 2 fixes: checks own their calls, verdict-first reviewer, one time limit, owner-play cost, model ids, uncalled model, run the checks again · $0');

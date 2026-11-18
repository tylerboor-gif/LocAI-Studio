// v6.8.7.5 Gate 5 — "Prove it", through the production acceptance observer and runtime bridge on an emulated DOM, and the
// real Hub approval and worker turn behind a scripted provider boundary. A rehearsed-only pass is labelled as such; a
// live-dependent line refuses to pass without consent or when the model is not available; a manifest without saving rights
// fails with the reason; a helper-style call, locai().state.write(…), is caught from the host's own records; a page that
// enables its controls 300 ms after load passes and one that never does fails with "control stayed disabled"; a producer
// can check its own work, free, three times a turn. $0 — no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { verifyArtifactAcceptance, type AcceptanceContract, type AcceptanceCriterion, type AcceptanceStep } from '../../src/utils/artifactAcceptance';
import { verifyRuntimeBridge } from '../../src/utils/runtimeContract';
import { validateRuntimeManifest, parseRuntimeManifest, MISSING_CAPABILITIES_LIST } from '../../src/utils/runtimeAuthority';
import { usedRuntimeCapabilities } from '../../src/utils/runtimeCapabilityUsage';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { contentHashOf } from '../../src/utils/interactiveArtifact';
import { judgeCriterion, liveProofOffer, liveAllowance, proofSummary, evidenceLines, PROOF_WORD, PROOF_MEANING, LIVE_PROOF_MAX_USD } from '../../src/utils/hubProof';
import { manifestTextForAbilities } from '../../src/utils/hubCapabilitySheet';
import { CHECK_MY_WORK_TOOL, MAX_SELF_CHECKS_PER_TURN, offersSelfCheck, selfCheckReport } from '../../src/utils/hubSelfCheck';
import { jobThread } from '../../src/utils/hubThread';
import { requestReplay, continueReplay, stopReplay, currentReplay, subscribeReplay, replayProgram, replayStepText, REPLAY_STEP_MS } from '../../src/utils/artifactReplay';
import { modelRoster } from '../../src/utils/hubRoster';
import { hubCommands } from '../../src/utils/hubCommands';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planFingerprint, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { BENCHMARKS } from '../../src/data/benchmarks';
import { installEmulatedBrowser } from '../support/emulatedBrowser';
import { scriptedEngine, role, until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const by = { provider: 'fixture', model: 'independent-verifier', at: 1, artifactSeen: false as const };
const contract = (criteria: Array<Partial<AcceptanceCriterion> & { id: string; script: AcceptanceStep[] }>): AcceptanceContract => ({
  schema: 1, goal: 'A small page', generatedBy: by, scriptProvenance: by,
  criteria: criteria.map(c => ({ statement: `Criterion ${c.id}`, verification: 'Drive the page', evidenceKind: 'behavioral', required: true, mechanism: 'host-script', ...c })),
});
const file = (name: string, text: string) => ({ name, text });

/* A counter that reads its saved state on start-up and enables its button `enableAfterMs` later (never, when null). It calls
   the host through a helper, locai().state.write(…), exactly as the page that passed 11 of 11 and failed live did. */
const counterPage = (enableAfterMs: number | null) => [
  file('index.html', '<!doctype html><html><head><title>Counter</title></head><body><button id="plus" disabled>+</button><span id="n">0</span><p id="status">Reading saved state…</p><script src="app.js"></script></body></html>'),
  file('app.js', `(function(){var n=0;function locai(){return window.locai;}
function show(){document.getElementById('n').textContent=String(n);}
function ready(words){document.getElementById('status').textContent=words;${enableAfterMs === null ? '' : `setTimeout(function(){document.getElementById('plus').disabled=false;},${enableAfterMs});`}}
locai().ready.then(function(){return locai().state.read();}).then(function(v){n=(v&&v.n)||0;show();ready('Ready');},function(e){ready('Could not read: '+e.code);});
document.getElementById('plus').addEventListener('click',function(){n++;show();locai().state.write({n:n}).then(function(){document.getElementById('status').textContent='Saved';},function(e){document.getElementById('status').textContent='Not saved: '+e.code;});});
})();`),
];
const STATE_MANIFEST = manifestTextForAbilities({ saveState: true, models: [], webSearch: false, readFiles: false });
const CLICK_AND_COUNT: AcceptanceStep[] = [{ op: 'click', selector: '#plus' }, { op: 'assert', selector: '#n', property: 'text', expected: '1' }];

/* A page with one button that asks a model through the host. */
const askPage = (model: string) => [
  file('index.html', '<!doctype html><html><head><title>Ask</title></head><body><button id="ask">Ask</button><p id="asked">no</p><p id="reply"></p><script src="app.js"></script></body></html>'),
  file('app.js', `(function(){function locai(){return window.locai;}
document.getElementById('ask').addEventListener('click',function(){document.getElementById('asked').textContent='yes';
 locai().invokeModel({model:${JSON.stringify(model)},prompt:'Your move.',maxOutputTokens:20}).then(function(r){document.getElementById('reply').textContent='Reply: '+(r.text||'ok');},function(e){document.getElementById('reply').textContent='Refused: '+e.code;});});
})();`),
  file('locai.runtime.json', manifestTextForAbilities({ saveState: false, models: [model], webSearch: false, readFiles: false })),
];
const ASK_SCRIPT: AcceptanceStep[] = [{ op: 'click', selector: '#ask' }, { op: 'assert', selector: '#asked', property: 'text', expected: 'yes' }];

const acceptance = (files: Array<{ name: string; text: string }>, c: AcceptanceContract, opts: { models?: string[]; live?: { unavailable: string[]; declined: string[] }; modelReply?: () => Promise<string> } = {}) =>
  verifyArtifactAcceptance({ contract: c, files, entry: 'index.html', artifactFingerprint: `${contentHashOf(files)}:${Math.random()}`, contractFingerprint: `c:${Math.random()}`, deps: createStubRuntimeDeps({ models: opts.models ?? [], ...(opts.modelReply ? { modelReply: opts.modelReply } : {}) }).deps, live: opts.live });

await provesAsync({ claim: 'v6875.prove_it.driver_waits_like_a_person', id: 'v6875.gate5.slow_start_page_passes_and_never_enabled_fails', evidence: 'production-behavior', sourceRef: 'artifactAcceptance.observerProgram (settled / control / assertion retry) ← verifyArtifactAcceptance, emulated DOM' }, async () => {
  const browser = installEmulatedBrowser();
  try {
    const slow = [...counterPage(300), file('locai.runtime.json', STATE_MANIFEST)];
    const [passed] = await acceptance(slow, contract([{ id: 'counts', script: CLICK_AND_COUNT }]));
    assert.equal(passed.status, 'PASS', `a page that enables its controls 300 ms after load passes (${passed.detail})`);
    const [late] = await acceptance(slow, contract([{ id: 'saved', script: [{ op: 'click', selector: '#plus' }, { op: 'assert', selector: '#status', property: 'text', expected: 'Saved' }] }]));
    assert.equal(late.status, 'PASS', `an assertion is retried until it holds: the save is asynchronous (${late.detail})`);
    const [first] = await acceptance(slow, contract([{ id: 'start', script: [{ op: 'assert', selector: '#status', property: 'text', expected: 'Ready' }] }]));
    assert.equal(first.status, 'PASS', 'the first assertion no longer sees “Reading saved state…”');
    const [immediate] = await acceptance(slow, contract([{ id: 'own-wait', script: [{ op: 'click', selector: '#plus' }, { op: 'assert', selector: '#status', property: 'text', expected: 'Never shown', withinMs: 0 }] }]));
    assert.equal(immediate.status, 'FAIL', 'the script’s own withinMs still wins, and a real mismatch still fails');
    const never = [...counterPage(null), file('locai.runtime.json', STATE_MANIFEST)];
    const t0 = Date.now();
    const [stuck] = await acceptance(never, contract([{ id: 'counts', script: CLICK_AND_COUNT }]));
    assert.equal(stuck.status, 'FAIL');
    assert.match(stuck.detail, /control stayed disabled/, 'a page that never enables its control fails in those words');
    assert.ok(Date.now() - t0 < 8000, 'the wait is finite');
    /* A model that takes 2.5 s to answer: the driver keeps waiting while the host call is in flight, as a person would. */
    const slowModel = () => new Promise<string>(res => setTimeout(() => res('Nf6'), 2500));
    const [answered] = await acceptance(askPage('grok-4.7'), contract([{ id: 'reply', evidenceKind: 'runtime', script: [{ op: 'click', selector: '#ask' }, { op: 'assert', selector: '#reply', property: 'text', expected: 'Reply: Nf6' }] }]), { models: ['grok-4.7'], modelReply: slowModel });
    assert.equal(answered.status, 'PASS', `an assertion waits for a model call in flight (${answered.detail})`);
    assert.equal(answered.proof, 'proven-live', 'and a pass that rode a completed model call says so');
    const [gone] = await acceptance(slow, contract([{ id: 'missing', script: [{ op: 'click', selector: '#nope' }, { op: 'assert', selector: '#n', property: 'text', expected: '1' }] }]));
    assert.match(gone.detail, /expected element #nope is missing/);
  } finally { browser.restore(); }
});

await provesAsync({ claim: 'v6875.prove_it.two_words', id: 'v6875.gate5.rehearsed_pass_is_labelled_and_live_line_refuses_without_consent', evidence: 'production-behavior', sourceRef: 'hubProof.judgeCriterion ← artifactAcceptance.verifyArtifactAcceptance (host receipts), emulated DOM, stand-in host' }, async () => {
  const browser = installEmulatedBrowser();
  try {
    const slow = [...counterPage(50), file('locai.runtime.json', STATE_MANIFEST)];
    const [rehearsed] = await acceptance(slow, contract([{ id: 'counts', script: CLICK_AND_COUNT }]));
    assert.deepEqual([rehearsed.status, rehearsed.proof], ['PASS', 'rehearsed'], 'a pass with no live call is rehearsed');
    assert.match(rehearsed.detail, /^Rehearsed: /, 'and says so');
    assert.equal(PROOF_WORD.rehearsed, 'Rehearsed'); assert.equal(PROOF_MEANING.rehearsed, 'Passed on the stand-in host, $0.');
    assert.equal(PROOF_WORD['proven-live'], 'Proven live'); assert.equal(PROOF_MEANING['proven-live'], 'Passed against your real accounts.');

    /* A criterion that depends on a live model, on a host that may not call it. Its script's own assertion holds. */
    const ask = askPage('grok-4.7');
    const liveLine = contract([{ id: 'model-replies', evidenceKind: 'runtime', script: ASK_SCRIPT }]);
    const [declined] = await acceptance(ask, liveLine, { models: [], live: { unavailable: [], declined: ['grok-4.7'] } });
    assert.notEqual(declined.status, 'PASS', 'a live-dependent line does not pass without consent');
    assert.deepEqual([declined.status, declined.proof], ['BLOCKED', 'not-proven']);
    assert.match(declined.detail, /^Not proven: you chose to go without live proof, so grok-4\.7 was not called\./);
    const [unavailable] = await acceptance(ask, liveLine, { models: [], live: { unavailable: ['grok-4.7'], declined: [] } });
    assert.deepEqual([unavailable.status, unavailable.proof], ['BLOCKED', 'not-proven']);
    assert.match(unavailable.detail, /^Not proven: grok-4\.7 isn’t available on your accounts\./, 'not selectable is "not proven", never a pass');
    /* The same refusal on a criterion the Lead did NOT mark live-dependent: the host recorded a refused model call, so it is still not a pass. */
    const [unmarked] = await acceptance(ask, contract([{ id: 'unmarked', script: ASK_SCRIPT }]), { models: [], live: { unavailable: [], declined: ['grok-4.7'] } });
    assert.equal(unmarked.status, 'BLOCKED');

    /* The judge on host records: a completed live call is "Proven live"; a live-dependent pass with no call at all is not a pass. */
    const done = { requestId: 'q1', sessionId: 's', capability: 'model.invoke' as const, target: 'xai/grok-4.7', dispatched: true, states: [{ state: 'requested' as const, at: 1 }, { state: 'completed' as const, at: 2 }] };
    const live = judgeCriterion({ evidenceKind: 'runtime', mechanism: 'host-script' }, { status: 'PASS', detail: 'ok' }, [done as never]);
    assert.deepEqual([live.status, live.proof], ['PASS', 'proven-live']); assert.match(live.detail, /^Proven live: /);
    const silent = judgeCriterion({ evidenceKind: 'runtime', mechanism: 'host-script' }, { status: 'PASS', detail: 'ok' }, []);
    assert.deepEqual([silent.status, silent.proof], ['BLOCKED', 'not-proven']);
    assert.match(silent.detail, /It passed on rehearsal only, which is not a pass\./);
    assert.deepEqual(judgeCriterion({ evidenceKind: 'content', mechanism: 'reviewer' }, { status: 'PASS', detail: 'read' }, []), { status: 'PASS', detail: 'read' }, 'a reviewer’s pass is neither word');
    assert.equal(judgeCriterion({ evidenceKind: 'behavioral', mechanism: 'host-script' }, { status: 'FAIL', detail: 'step 1: differs' }, []).status, 'FAIL', 'a failure stays a failure');

    /* The words reach the conversation and the Ledger's summary. */
    const j: HubJob = { ...newJob('Words', '', 'x', {}), acceptanceContract: contract([{ id: 'counts', script: CLICK_AND_COUNT }, { id: 'model-replies', evidenceKind: 'runtime', script: ASK_SCRIPT }]), acceptanceEvidence: [{ ...rehearsed, criterionId: 'counts' }, { ...declined, criterionId: 'model-replies' }] };
    assert.equal(proofSummary(j), '1 rehearsed · 1 not proven');
    const lines = jobThread(j).filter(e => e.kind === 'acceptance');
    assert.deepEqual(lines.map(e => [e.status, e.evidence?.proof]), [['pass', 'rehearsed'], ['not-run', 'not-proven']]);
    assert.deepEqual(lines[0].evidence!.lines.map(l => [l.text, l.state, l.observed]), [['Click #plus', 'done', undefined], ['Check the text of #n is “1”', 'held', 'saw “1”']], 'each line shows its steps and what the host observed');
    assert.equal(lines[0].evidence!.canWatch, true);
    assert.deepEqual(evidenceLines(CLICK_AND_COUNT, { status: 'FAIL', detail: 'step 0: control stayed disabled (#plus)', observations: [] }).map(l => l.state), ['stopped', 'not-reached']);
  } finally { browser.restore(); }
});

await provesAsync({ claim: 'v6875.prove_it.manifest_and_host_records', id: 'v6875.gate5.manifest_without_saving_rights_fails_and_helper_call_is_caught', evidence: 'production-behavior', sourceRef: 'runtimeAuthority.validateRuntimeManifest; runtimeContract.verifyRuntimeBridge (host receipts); hubProof.hostRefusals ← verifyArtifactAcceptance' }, async () => {
  const noList = JSON.stringify({ 'model.invoke': { models: ['grok-4.7'], maxCallsPerSession: 20 } });
  const v = validateRuntimeManifest(noList);
  assert.equal(v.ok, false, 'a locai.runtime.json without a "capabilities" list is invalid');
  assert.ok(v.errors.includes(MISSING_CAPABILITIES_LIST));
  assert.match(MISSING_CAPABILITIES_LIST, /no saving rights/);
  assert.equal(validateRuntimeManifest(manifestTextForAbilities({ saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false })).ok, true);
  assert.deepEqual(parseRuntimeManifest(noList)?.['model.invoke']?.models, ['grok-4.7'], 'a revision saved before this build keeps the model access it had');

  const page = counterPage(50);
  assert.deepEqual(usedRuntimeCapabilities(page), [], 'the source-text scan finds nothing in a helper-style call: it is only a hint now');
  const browser = installEmulatedBrowser();
  try {
    /* The rehearsal: a manifest with no saving rights. */
    const withoutRights = await verifyRuntimeBridge([...page, file('locai.runtime.json', noList)]);
    assert.equal(withoutRights.passed, false, 'a manifest without saving rights fails verification');
    assert.ok(withoutRights.detail.includes(MISSING_CAPABILITIES_LIST), 'with the reason');
    /* A valid manifest that lists a model but not saving: the helper-style save is refused by the host, and that is the finding. */
    const modelOnly = manifestTextForAbilities({ saveState: false, models: ['grok-4.7'], webSearch: false, readFiles: false });
    const helper = await verifyRuntimeBridge([...page, file('locai.runtime.json', modelOnly)]);
    assert.equal(helper.passed, false, 'locai().state.read() is caught from the host’s record');
    assert.match(helper.detail, /the page tried to read its state, but its locai\.runtime\.json does not list "state\.read" under "capabilities", so the host refused/);
    /* No manifest at all: the page is still run, and what it asked for is the finding. */
    const bare = await verifyRuntimeBridge(page);
    assert.equal(bare.applies, true); assert.equal(bare.passed, false);
    assert.match(bare.detail, /the page asked the host for state\.read but has no locai\.runtime\.json/);
    /* A page that asks the host for nothing is still not a Runtime II artifact. */
    const plain = await verifyRuntimeBridge([file('index.html', '<!doctype html><html><head></head><body><p id="x">hi</p></body></html>')]);
    assert.deepEqual([plain.applies, plain.passed], [false, true]);
    /* With saving rights, the same page rehearses clean. */
    const good = await verifyRuntimeBridge([...page, file('locai.runtime.json', STATE_MANIFEST)]);
    assert.doesNotMatch(good.detail, /so the host refused/);

    /* The acceptance check: every assertion holds on screen, and the host still refused the save. That fails, in plain words. */
    const [caught] = await acceptance([...page, file('locai.runtime.json', modelOnly)], contract([{ id: 'counts', script: CLICK_AND_COUNT }]));
    assert.equal(caught.status, 'FAIL', 'a pass on screen with a refused save is not a pass');
    assert.match(caught.detail, /The page tried to (save|read) its state, but its locai\.runtime\.json does not list "state\.(write|read)" under "capabilities", so the host refused\./);
    const [caughtNoList] = await acceptance([...page, file('locai.runtime.json', noList)], contract([{ id: 'counts', script: CLICK_AND_COUNT }]));
    assert.equal(caughtNoList.status, 'FAIL');
  } finally { browser.restore(); }
});

await provesAsync({ claim: 'v6875.prove_it.live_proof_consent', id: 'v6875.gate5.go_shows_the_live_model_and_records_the_answer', evidence: 'production-behavior', sourceRef: 'hubProof.liveProofOffer / liveAllowance ← hubCommands.go (bound to the plan fingerprint)' }, async () => {
  const outside = modelRoster().find(e => e.status === 'selectable' && e.surfaces.includes('squad') && e.kinds.includes('text') && e.model !== 'kimi-k3' && e.model !== 'kimi-k2.6')!;
  assert.ok(outside, 'the roster has a selectable model outside this crew');
  const task = (id: string): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'writer', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 });
  const make = (name: string, models: string[]) => {
    const j = newJob(name, '', 'A page that calls a model.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never);
    j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
    j.tasks = [task('Write the note')]; j.status = 'planned';
    j.hostAbilities = { saveState: false, models, webSearch: false, readFiles: false };
    setJobs(prev => [...prev, j]);
    return j.id;
  };
  const J = (id: string) => getJobs().find(x => x.id === id)!;
  const eng = scriptedEngine({ tasks: { 'Write the note': () => 'done' } });
  const cmd = hubCommands(eng.deps);

  /* Gate 6a (item 5): a plan that names a model no account can select is blocked by the plan check before Go, so the
     consent path is shown with selectable models only; the unselectable case is checked below. */
  const id = make('Live', [outside.model, 'kimi-k3']);
  const offer = liveProofOffer(J(id))!;
  assert.equal(offer.sentence, `Proving this live will call ${outside.model}, at most $${LIVE_PROOF_MAX_USD.toFixed(2)}.`);
  assert.deepEqual([offer.callable, offer.unavailable], [[outside.model], []], 'the crew’s own model is not listed');
  const first = cmd.go(id);
  assert.equal(first.ok, false, 'Go does not start until you have answered');
  assert.equal(first.needsLiveProofAnswer, offer.sentence, 'Go shows it');
  assert.equal(J(id).consentAt, undefined); assert.equal(J(id).liveProof, undefined);
  const fingerprint = planFingerprint(J(id));
  assert.deepEqual(cmd.go(id, { liveProof: true }), { ok: true });
  assert.deepEqual([J(id).liveProof!.decision, J(id).liveProof!.models, J(id).liveProof!.maxUsd, J(id).liveProof!.planFingerprint === fingerprint], ['approved', [outside.model], LIVE_PROOF_MAX_USD, true], 'the answer is bound to the plan it was shown with');
  const allowed = liveAllowance(J(id));
  assert.deepEqual(allowed.allowed.map(a => a.model), [outside.model], 'approved and selectable in Squad: it joins the acceptance host’s allowed list');
  assert.deepEqual([allowed.unavailable, allowed.declined, allowed.maxUsd], [[], [], LIVE_PROOF_MAX_USD]);
  assert.deepEqual(liveAllowance({ ...J(id), approvedPlanFingerprint: 'another plan' }).allowed, [], 'a consent given for another plan does not stand');
  await until(() => J(id).tasks[0].status === 'done', 'ran');

  const no = make('Declined', [outside.model]);
  assert.deepEqual(cmd.go(no, { liveProof: false }), { ok: true }, 'you can go without live proof');
  assert.equal(J(no).liveProof!.decision, 'declined');
  assert.deepEqual([liveAllowance(J(no)).allowed, liveAllowance(J(no)).declined], [[], [outside.model]]);
  const none = make('Crew only', ['kimi-k3']);
  assert.equal(liveProofOffer(J(none)), null);
  assert.deepEqual(cmd.go(none), { ok: true }, 'a result that calls only the crew’s models needs no extra answer');
  const gone = make('Unavailable only', ['model-nobody-sells-9']);
  assert.match(liveProofOffer(J(gone))!.sentence, /which isn’t available on your accounts\. It can be built, but it cannot be proven live\./);
  const blocked = cmd.go(gone, { liveProof: true });
  assert.equal(blocked.ok, false, 'Gate 6a: a model no account can select blocks Go (the plan check asks the Lead to fix it)');
  assert.equal(J(gone).consentAt, undefined, 'nothing was approved');
  await until(() => [no, none].every(x => J(x).tasks[0].status === 'done'), 'the others ran');
});

await provesAsync({ claim: 'v6875.prove_it.check_my_work', id: 'v6875.gate5.producer_checks_its_own_work_three_times_free', evidence: 'production-behavior', sourceRef: 'hubSelfCheck.selfChecker ← hub.ts runHubWorkerTurn (tool offer and dispatch) → selfCheckTask → runTaskChecks' }, async () => {
  const j = newJob('Self-check', '', 'Write note.txt saying hello.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  j.tasks = [{ id: 'Write the note', title: 'Write the note', detail: 'Write note.txt.', roleId: 'writer', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, checks: [{ kind: 'artifact', path: 'note.txt', contains: 'hello' }] }];
  j.status = 'planned';
  setJobs(prev => [...prev, j]);
  const J = () => getJobs().find(x => x.id === j.id)!;
  const replies: string[] = [];
  const eng = scriptedEngine({ tasks: { 'Write the note': async tool => {
    replies.push(await tool(CHECK_MY_WORK_TOOL, {}));
    await tool('write_file', { name: 'note.txt', content: 'hello there' });
    replies.push(await tool(CHECK_MY_WORK_TOOL, {}));
    replies.push(await tool(CHECK_MY_WORK_TOOL, {}));
    replies.push(await tool(CHECK_MY_WORK_TOOL, {}));
    return 'done';
  } } });
  const cmd = hubCommands(eng.deps);
  assert.deepEqual(cmd.go(j.id), { ok: true });
  await until(() => J().tasks[0].status === 'done' || J().tasks[0].status === 'blocked', 'the turn ended');
  const offered = eng.calls.find(c => c.kind === 'task')!.args.fileTools as Array<{ name: string }>;
  assert.ok(offered.some(t => t.name === CHECK_MY_WORK_TOOL), 'the producer is offered check_my_work');
  assert.match(replies[0], /^1 of 1 check fail\. Fix these, then check again:\n- artifact note\.txt/, 'it returns the failures');
  assert.match(replies[0], /You may check 2 more times this turn\./);
  assert.match(replies[1], /^All 1 free check pass\./, 'after the fix it passes');
  assert.match(replies[2], /You may check 0 more times this turn\./);
  assert.match(replies[3], new RegExp(`^Refused: check_my_work has been used ${MAX_SELF_CHECKS_PER_TURN} times this turn`), 'at most three times per turn');
  assert.equal(J().tasks[0].status, 'done');
  assert.equal(offersSelfCheck({ codeJob: { mode: 'fix' } as never }, { canWrite: true }, { checks: [{ kind: 'acceptance' }] }, 'worker'), false, 'code jobs already have workspace_run_check');
  assert.equal(offersSelfCheck({ codeJob: undefined }, { canWrite: false }, { checks: [{ kind: 'acceptance' }] }, 'worker'), false, 'a read-only member has nothing to fix');
  assert.equal(offersSelfCheck({ codeJob: undefined }, { canWrite: true }, { checks: [] }, 'worker'), false);
  assert.match(selfCheckReport([{ kind: 'acceptance', passed: false, target: 'c1', detail: 'needs a reviewer', inconclusive: 'unavailable' } as never], 2), /^All 0 free checks pass\. 1 could not run here/);
});

proves({ claim: 'v6875.prove_it.watch_this_check', id: 'v6875.gate5.watch_replays_the_check_steps_at_human_speed', evidence: 'production-behavior', sourceRef: 'artifactReplay.requestReplay / continueReplay / replayProgram' }, () => {
  const seen: number[] = [];
  const off = subscribeReplay(() => seen.push(currentReplay()?.offset ?? -1));
  const steps: AcceptanceStep[] = [{ op: 'click', selector: '#plus' }, { op: 'reload' }, { op: 'assert', selector: '#n', property: 'text', expected: '1' }];
  const req = requestReplay('art-1', 'The count survives a reload', steps);
  assert.deepEqual([currentReplay()?.artifactId, currentReplay()?.offset, currentReplay()?.steps.length], ['art-1', 0, 3]);
  const program = replayProgram(req);
  assert.match(program, /data-locai-injected="replay"/);
  assert.ok(program.includes(JSON.stringify(req.token)) && program.includes('"#plus"'), 'the page-side program carries the check’s own steps');
  assert.ok(REPLAY_STEP_MS >= 600, 'a speed a person can follow');
  assert.equal(replayStepText(req, 0), 'Click #plus'); assert.equal(replayStepText(req, 2), 'Check the text of #n is “1”');
  continueReplay('someone-else', 2); assert.equal(currentReplay()!.offset, 0, 'only the current replay can continue');
  continueReplay(req.token, 2); assert.equal(currentReplay()!.offset, 2, 'a reload step continues after itself');
  assert.match(replayProgram(currentReplay()!), /start=2/);
  stopReplay(); assert.equal(currentReplay(), null);
  off();
  assert.deepEqual(seen, [0, 2, -1], 'the viewer hears each change');
});

proves({ claim: 'v6875.prove_it.one_page_api', id: 'v6875.gate5.benchmark_goals_name_the_current_page_api', evidence: 'production-behavior', sourceRef: 'data/benchmarks.ts launch.goal (tiny-stateful-website)' }, () => {
  for (const b of BENCHMARKS) assert.doesNotMatch(b.launch?.goal ?? '', /locaiArtifact/, `${b.id}: the goal names the one current page API`);
  const site = BENCHMARKS.find(b => b.id === 'tiny-stateful-website')!;
  assert.match(site.launch!.goal, /window\.locai\.state\.read\(\)/); assert.match(site.launch!.goal, /window\.locai\.state\.write\(state\)/);
  assert.deepEqual(site.runtime!.manifest, { capabilities: ['state.read', 'state.write'] }, 'and its producer is handed the manifest with saving rights');
});

finishEvidenceSuite('v6.8.7.5 Gate 5 · prove it: rehearsed or proven live, live proof with consent, the manifest, host records, the patient driver, check_my_work · $0');

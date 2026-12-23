// v6.8.8.4 Gate C (rule 19): the planning-limit proof was rewritten around today's behaviour (the limit is twice the shown estimate and never above
// 25% of the job's ceiling, checked once before the call; the Hub's own sentence is the wording). It had pinned the $0.25 wallet removed in v6.8.7.5.
// v6.8.7.5 Gate 8 — TAI at the controls, through the REAL hubCommands, planner, approval gate, scheduler and governed
// dispatcher behind a scripted provider boundary. The switch (off by default, and off refuses everything with one
// sentence); the two limits (unset refuses, naming the missing one); start, report, relay, carry an answer, answer from
// what Ty already said, stop; each "never" action refused with whose it is and where; Go only inside both limits with a
// passing plan check and nothing waiting on Ty; one job, two views; "started" and "waiting on you", never "done" before
// the Hub says accepted. $0 — no network, no model.
import { role, until, connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, subscribeJobs, deriveJobPhase, isJobRunning, isJobPlanning, hubThreadStore, type HubEngineDeps, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { needsYou } from '../../src/utils/hubShell';
import { planCheck } from '../../src/utils/hubPlanCheck';
import { addThreadMessage } from '../../src/utils/hubThread';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, currentCapabilitySnapshot } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { deriveApproval, SPEND_REFUSAL } from '../../src/utils/tai/capabilities/policy';
import { HUB_CAPABILITY_ID, DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { CLOUD_PREF_DEFAULTS, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { loadHubLimits, saveHubLimits, missingLimit, limitRefusal, taiSpendToday, jobCommittedUsd, parseUsd } from '../../src/utils/tai/controls/limits';
import { HUB_OFF, FROM_FACT_NOTE, OWNER_ONLY, setTaiHubHost, taiHubHost, startFromWords, goRule, goIfAllowed, reportOn, carryAnswer, stopHubJob, refuseOwnerOnly, ownerOnlyFor, stoodDownLine, STOPPED_TALKING_RUNNING, taiHubView, planCost, hubGuard, standDown, resetTaiHubForTests, type OwnerOnlyAction } from '../../src/utils/tai/controls/taiHub';
import { syncTaiHub, hubRowId, hubJobStats, resetHubBridgeForTests } from '../../src/utils/tai/controls/bridge';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { updateLoops, suggest } from '../../src/utils/tai/standing/board';
import { taiRow } from '../../src/utils/hubProbeRows';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

type Run = Parameters<HubEngineDeps['runTurn']>[0];
const J = (id: string) => getJobs().find(j => j.id === id)!;
const patch = (id: string, fn: (j: HubJob) => Partial<HubJob>) => setJobs(prev => prev.map(j => j.id === id ? { ...j, ...fn(j) } : j));
const userOf = (a: Run) => { const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; return typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : ''; };
/* The Lead is a low-priced model, so its planning call fits the Hub's planning limit for a $1 job (Gate 7 corrective 2: a
   quarter of the job's ceiling). A Lead whose planning call does not fit is its own proof below. */
const crew = (leadModel = 'kimi-k2.6') => [role('lead', 'kimi', leadModel, { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
const criterion = (id: string, covers: number[]) => ({ id, statement: `The note says ${id}.`, evidenceKind: 'content', verification: 'Read the note.', required: true, mechanism: 'reviewer', covers });
const PLAN = { tasks: [{ title: 'Write the note', detail: 'Write a short welcome note.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [criterion('c1', [1])] };

/** A Lead whose planning replies are scripted; workers and reviewers answer plainly (as tests/hub-execution/v6875-say-it.ts). */
const turns = { plan: 0, task: 0 };
const engine = {
  onSpend: () => {}, getConnections: () => connections,
  runTurn: async (a: Run) => {
    const user = userOf(a);
    let reply = 'done';
    if (/HOST CRITERIA/.test(user)) reply = JSON.stringify({ scripts: [] });
    else if (/Produce a plan as JSON ONLY|PROTOCOL REPAIR/.test(user)) { turns.plan++; reply = JSON.stringify(PLAN); }
    else if (/CRITERION:/.test(user) && /ARTIFACT:/.test(user)) {
      const ids = (JSON.parse(user.split('\n').find(l => l.startsWith('EACH CRITERION: '))!.slice(16)) as Array<{ id: string }>).map(c => c.id);
      reply = JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'fixture reviewer'])) });
    }
    else if (/The crew finished/.test(user)) reply = '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}';
    else turns.task++;
    (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
  },
} as unknown as HubEngineDeps;

/* The Hub's own commands, with a spy on everything TAI must never call. TAI is handed the whole object, as the app does. */
const full = hubCommands(engine);
const forbidden: string[] = [];
const NEVER = ['accept', 'sendBack', 'acceptOne', 'acceptAnyway', 'approveBuild', 'openDraftPr', 'revise', 'savePlan', 'repairAgain', 'reviseSetup', 'archive'] as const;
const spied = { ...full, ...Object.fromEntries(NEVER.map(k => [k, (...args: unknown[]) => { forbidden.push(k); return (full[k] as (...a: unknown[]) => unknown)(...args); }])) } as typeof full;
const phaseOf = (j: HubJob) => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });
let crewNow: () => { roles: ReturnType<typeof crew>; problem?: string } = () => ({ roles: crew() });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
async function fresh() {
  await until(() => getJobs().every(j => !isJobRunning(j.id) && !isJobPlanning(j.id)), 'the previous test\'s jobs settled', 8000);
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetTaiHubForTests(); resetHubBridgeForTests(); saveHubLimits({ perJobUsd: null, perDayUsd: null });
  setDispatchInputsForTests(inputs); setJobs([]); forbidden.length = 0; crewNow = () => ({ roles: crew() });
  setTaiHubHost({ commands: spied, jobs: getJobs, subscribe: subscribeJobs, crew: () => crewNow(), view: job => ({ phase: phaseOf(job), needs: needsYou([job], phaseOf).map(n => n.kind) }) });
}
const hubCap = () => currentCapabilitySnapshot().entries.find(e => e.id === HUB_CAPABILITY_ID)!;
const on = (perJob: number | null = 1, perDay: number | null = 3) => { setCapabilitySwitch(HUB_CAPABILITY_ID, true); saveHubLimits({ perJobUsd: perJob, perDayUsd: perDay }); };
const planned = (id: string) => until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed');
const WORDS = 'Write me a short welcome note for new members and save it as a file.';
/** A job TAI started, planned, with a known estimate (the Hub's own record, set here so the limits can be tested exactly). */
async function startedAndPlanned(estimateUsd = 0.4): Promise<string> {
  const s = await startFromWords(WORDS, { turnId: 't1', sessionId: 's1' });
  assert.ok(s.jobId, s.text);
  await planned(s.jobId!);
  if (J(s.jobId!).planFailure) throw new Error('PLANFAIL ' + JSON.stringify(J(s.jobId!).planFailure).slice(0, 900));
  patch(s.jobId!, j => ({ estimate: { ...j.estimate, job: estimateUsd, detail: undefined } }));
  return s.jobId!;
}

await fresh();
await provesAsync({ claim: 'v6875.gate8.switch', id: 'v6875.gate8.switch_off_by_default_and_off_refuses_everything', evidence: 'production-behavior', sourceRef: 'capabilities/declared.ts hub.escalate (defaultOff) → resolve.switchOf → dispatch.refusalFor; controls/taiHub.ts hubGuard' }, async () => {
  const d = DECLARED_CAPABILITIES.find(c => c.id === HUB_CAPABILITY_ID)!;
  assert.equal(d.switchFrom, 'capability', 'a real switch'); assert.equal(d.defaultOff, true);
  assert.doesNotMatch(d.description, /later build/i, 'the description no longer says it arrives later');
  assert.match(d.description, /Off until you switch it on; spends only inside your two limits\. Approvals stay yours\./);
  const c = hubCap();
  assert.equal(c.enabled, false, 'off by default'); assert.equal(c.readiness, 'ready', 'the Hub is there; only the switch is off');
  assert.equal(c.sources?.enabled.startsWith('capability switches'), true, 'What TAI can do shows its switch');
  assert.equal(HUB_OFF, 'The Hub is switched off in Abilities.');
  saveHubLimits({ perJobUsd: 1, perDayUsd: 3 });   // even with both limits set, off is off
  assert.equal(hubGuard(), HUB_OFF);
  const start = await startFromWords(WORDS);
  assert.deepEqual([start.text, start.jobId, start.refused], [HUB_OFF, null, true]);
  const direct = await dispatchCapability({ id: HUB_CAPABILITY_ID, args: { op: 'start', text: WORDS }, requestedBy: 'owner-intent' });
  assert.deepEqual([direct.status, direct.reason], ['refused', HUB_OFF], 'the dispatcher refuses with the same sentence');
  assert.equal(getJobs().length, 0, 'nothing was created');
  // A job from before the switch was turned off: every other thing TAI can do refuses with the same sentence.
  setCapabilitySwitch(HUB_CAPABILITY_ID, true);
  const id = await startedAndPlanned();
  setCapabilitySwitch(HUB_CAPABILITY_ID, false);
  assert.equal(hubCap().enabled, false);
  assert.equal(reportOn(J(id)), HUB_OFF);
  assert.equal(carryAnswer(J(id), 'Blue.').text, HUB_OFF);
  assert.equal(stopHubJob(J(id)).text, HUB_OFF);
  assert.equal(refuseOwnerOnly('accept', J(id).name), HUB_OFF); assert.equal(ownerOnlyFor(J(id)), HUB_OFF);
  const go = await goIfAllowed(id);
  assert.equal(go.went, false); assert.ok(go.text.includes(HUB_OFF), go.text);
  assert.equal(J(id).consentAt, undefined, 'Go was not pressed'); assert.equal(J(id).ownerStoppedAt, undefined, 'and nothing was stopped by TAI');
  setCapabilitySwitch(HUB_CAPABILITY_ID, true);
  assert.equal(hubCap().enabled, true, 'the switch turns it on');
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.limits', id: 'v6875.gate8.limit_unset_refuses_and_names_the_missing_one', evidence: 'production-behavior', sourceRef: 'controls/limits.ts missingLimit ← dispatch.refusalFor (the one spend exception); policy.deriveApproval' }, async () => {
  setCapabilitySwitch(HUB_CAPABILITY_ID, true);
  assert.deepEqual(loadHubLimits(), { perJobUsd: null, perDayUsd: null }, 'both unset until Ty sets them');
  assert.equal(hubCap().approval.policy, 'refused', 'with no limits the Hub is refused like every spend');
  const none = await startFromWords(WORDS);
  assert.match(none.text, /per-job and per-day limits are not set/); assert.match(none.text, /Abilities › Automations & Retention/, 'and where to set them');
  saveHubLimits({ perJobUsd: 1 });
  assert.match((await startFromWords(WORDS)).text, /the per-day limit is not set/);
  saveHubLimits({ perJobUsd: null, perDayUsd: 3 });
  assert.match((await startFromWords(WORDS)).text, /the per-job limit is not set/);
  assert.equal(getJobs().length, 0, 'TAI started nothing'); assert.equal(turns.plan, 1, 'and no planning turn was paid for (the one before is the first test\'s)');
  saveHubLimits({ perJobUsd: 1 });
  assert.equal(missingLimit(), null); assert.equal(hubCap().approval.policy, 'auto');
  assert.match(hubCap().approval.source, /only inside the per-job and per-day limits you set/);
  // The blanket spend refusal stays for everything else.
  assert.deepEqual(deriveApproval({ effect: 'spend' }).policy, 'refused'); assert.match(deriveApproval({ effect: 'spend' }).source, new RegExp(SPEND_REFUSAL.replace('.', '\\.')));
  const model = await dispatchCapability({ id: HUB_CAPABILITY_ID, args: { op: 'start', text: WORDS }, requestedBy: 'apple-tool-call' });
  assert.equal(model.status, 'refused', 'a model can never reach it'); assert.match(model.reason, /not something TIA’s model may call/);
  saveCloudPrefs({ zeroEgress: true });
  setDispatchInputsForTests(() => ({ ...inputs(), cloud: { ...CLOUD_PREF_DEFAULTS, zeroEgress: true } }));
  assert.match((await startFromWords(WORDS)).text, /Zero-egress is on/, 'Zero-egress still refuses it');
  saveCloudPrefs({ zeroEgress: false }); setDispatchInputsForTests(inputs);
  assert.equal(getJobs().length, 0);
  // Amounts: dollars and cents only; anything else is no limit.
  assert.deepEqual([parseUsd('1'), parseUsd('$2.50'), parseUsd('0'), parseUsd('abc'), parseUsd('1.999')], [1, 2.5, null, null, null]);
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.start', id: 'v6875.gate8.start_from_words_through_hubcommands_and_a_refusal_is_the_hubs_own', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'controls/taiHub.ts startFromWords → dispatchCapability(hub.escalate) → hubCommands.start' }, async () => {
  on();
  const s = await startFromWords(WORDS, { turnId: 't1', sessionId: 's1' });
  assert.ok(s.jobId && !s.refused, s.text);
  assert.match(s.text, /^I’ve started it: /, '"I\'ve started it"'); assert.doesNotMatch(s.text, /\bdone\b|finished|built it/i, 'never "done"');
  assert.match(s.text, /Nothing is built until the plan is approved/);
  const job = J(s.jobId!);
  assert.equal(job.brief?.ask, WORDS, 'Ty\'s words are the brief, exactly'); assert.ok(job.tai?.startedAt, 'marked as started by TAI');
  assert.equal(job.settings.ownerAway, true, 'nobody is watching: a question gives up after its wait');
  assert.equal(job.settings.jobCeilingUsd, 1, 'the per-job limit is the job\'s own ceiling'); assert.equal(job.settings.spendPosture?.mode, 'hard');
  assert.deepEqual(job.roles.map(r => r.id), ['lead', 'writer'], 'the crew the box would pick');
  await planned(s.jobId!);
  assert.equal(J(s.jobId!).consentAt, undefined, 'a job TAI starts still stops at the plan');
  // The Hub's own reason is repeated, whatever it is.
  const empty = await startFromWords('   ');
  assert.equal(empty.text, 'The Hub didn’t start it: Say what you want made first.'); assert.equal(empty.jobId, null);
  crewNow = () => ({ roles: [], problem: 'No connected crew member can write. Connect a provider in Settings, or set the crew up by hand.' });
  assert.equal((await startFromWords(WORDS)).text, 'The Hub didn’t start it: No connected crew member can write. Connect a provider in Settings, or set the crew up by hand.');
  assert.equal(getJobs().length, 1, 'a refused start creates nothing');
  // The per-day limit also guards a start: today's total already at the limit.
  crewNow = () => ({ roles: crew() });
  patch(s.jobId!, () => ({ totalUsd: 3 }));
  assert.match((await startFromWords(WORDS)).text, /Today’s Hub total is already \$3\.00, at the \$3\.00 per-day limit you set/);
  assert.equal(getJobs().length, 1);
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.go', id: 'v6875.gate8.go_only_inside_both_limits_with_the_plan_check_and_nothing_waiting', evidence: 'production-behavior', sourceRef: 'controls/taiHub.ts goRule / goIfAllowed → dispatchCapability(hub.escalate, go) → hubCommands.go' }, async () => {
  on(1, 3);
  const id = await startedAndPlanned(0.4);
  const base = J(id), restore = () => setJobs(prev => prev.map(j => j.id === id ? base : j));
  assert.equal(planCheck(base)?.ok, true); assert.equal(planCost(base), 0.4);
  assert.deepEqual(goRule(base, { watched: true }), { ok: true, estimateUsd: 0.4, jobUsd: 0.4 + (base.totalUsd || 0) });
  const no = (why: RegExp, o: Parameters<typeof goRule>[1] = { watched: true }) => { const r = goRule(J(id), o); assert.equal(r.ok, false, String(why)); assert.match(r.reason ?? '', why); };
  // over the per-job limit
  patch(id, j => ({ estimate: { ...j.estimate, job: 1.5 } })); no(/About \$1\.5\d is over the \$1\.00 per-job limit/);
  const waits = await goIfAllowed(id);
  assert.equal(waits.went, false); assert.equal(J(id).consentAt, undefined, 'Go was not pressed');
  assert.match(waits.text, /The plan for “.+” is ready\. It costs about \$1\.50\./, 'says the plan is ready and what it costs');
  assert.match(waits.text, /It’s waiting on you: Hub › Mission Control › “.+” › Go\./, 'and waits, saying where');
  restore();
  // over the per-day limit: another job TAI started today has already used most of it
  const other: HubJob = { ...base, id: 'other', name: 'Other', tai: { startedAt: Date.now() }, totalUsd: 2.8, consentAt: undefined };
  setJobs(prev => [...prev, other]); no(/today’s Hub total to about \$3\.2\d, over the \$3\.00 per-day limit/);
  assert.equal(taiSpendToday(getJobs(), Date.now(), id), 2.8);
  setJobs(prev => prev.filter(j => j.id !== 'other'));
  // yesterday's job, and a job Ty started himself, do not count towards today
  assert.equal(taiSpendToday([{ ...other, tai: { startedAt: Date.now() - 2 * 86_400_000 } }, { ...other, tai: undefined }]), 0);
  assert.equal(jobCommittedUsd({ totalUsd: 0.1, consentAt: 1, status: 'running', estimate: { job: 0.4 } }), 0.4, 'an approved plan still running counts at its estimate');
  assert.equal(jobCommittedUsd({ totalUsd: 0.1, consentAt: 1, status: 'done', estimate: { job: 0.4 } }), 0.1, 'an ended one at what it cost');
  // no complete estimate
  patch(id, j => ({ estimate: { ...j.estimate, job: 0 } })); no(/estimate is incomplete/); restore();
  // the plan check fails
  patch(id, j => ({ brief: { ...j.brief!, coverage: [] } }));
  assert.equal(planCheck(J(id))?.ok, false, 'the fixture really fails the Hub\'s plan check'); no(/plan check found something to fix/); restore();
  // something is waiting on Ty
  addThreadMessage(hubThreadStore, id, { kind: 'question', roleId: 'writer', text: 'Which colour?', status: 'open' }); no(/question is waiting for your answer/); restore();
  // LocAI restarted since the plan was made, or Ty pressed Stop: nothing starts by itself
  no(/restarted since this plan was made/, { watched: false }); no(/You pressed Stop/, { watched: true, stoodDown: true });
  // unset limit
  saveHubLimits({ perDayUsd: null }); no(/per-day limit is not set/); saveHubLimits({ perDayUsd: 3 });
  // inside everything: TAI presses Go, through the Hub's own Go
  const went = await goIfAllowed(id);
  assert.equal(went.went, true, went.text); assert.match(went.text, /inside your limits \(about \$0\.40\), so I’ve started the crew on it\./);
  assert.doesNotMatch(went.text, /\bdone\b/);
  assert.ok(J(id).consentAt, 'the plan was approved by the Hub\'s Go');
  assert.equal(goRule(J(id), { watched: true }).ok, false, 'a plan that is not waiting for Go cannot be Go\'d again');
  await until(() => J(id).tasks.every(t => t.status === 'done'), 'the approved plan ran');
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.never', id: 'v6875.gate8.each_never_action_refuses_with_whose_it_is_and_where', evidence: 'production-behavior', sourceRef: 'controls/taiHub.ts narrow / OWNER_ONLY / refuseOwnerOnly / ownerOnlyFor' }, async () => {
  on();
  assert.deepEqual(Object.keys(taiHubHost()!.commands).sort(), ['answer', 'go', 'start', 'state', 'stop'], 'TAI holds five commands, whatever it was handed');
  for (const k of NEVER) assert.equal((taiHubHost()!.commands as Record<string, unknown>)[k], undefined, `${k} is not in TAI's hands`);
  const id = await startedAndPlanned(0.4);
  const actions: OwnerOnlyAction[] = ['accept', 'send-back', 'raise-limit', 'live-proof', 'publishing-grant', 'draft-pr', 'consent-sheet'];
  assert.deepEqual(Object.keys(OWNER_ONLY).sort(), [...actions].sort());
  for (const a of actions) {
    const said = refuseOwnerOnly(a, J(id).name);
    assert.match(said, /is yours to do, not mine: /, a);
    // Ty's 11-22 ruling (v6.8.8 decision 6): the path to her space reads TIA.
    assert.match(said, /Hub › Mission Control › “|TIA › Abilities › Automations & Retention/, `${a}: says where`);
    assert.doesNotMatch(said, /\b(he|him|his)\b/i, 'no pronoun for the assistant');
  }
  assert.match(refuseOwnerOnly('accept', 'X'), /^Accepting the work is yours to do, not mine: Hub › Mission Control › “X” › Job › the decision card › Accept\.$/);
  assert.match(refuseOwnerOnly('raise-limit', 'X'), /TIA › Abilities › Automations & Retention/);
  assert.match(ownerOnlyFor(J(id)), /The plan is ready and costs about \$0\.40\..*Go is yours to press: Hub › Mission Control › “.+” › Go\./, 'asked to approve a waiting plan: Go is Ty\'s, and where');
  // Run it to its result, as Ty pressing Go; then TAI is asked to accept: it is Ty's, and nothing is accepted.
  assert.deepEqual(full.go(id), { ok: true });
  await until(() => taiHubView(J(id)).phase === 'result' && !isJobRunning(id), 'the crew has finished');
  patch(id, () => ({ finalReview: { artifactIds: ['a1'], requestedAt: Date.now() } }));   // a result put up for Ty's decision
  assert.match(ownerOnlyFor(J(id)), /Accepting the work is yours to do, not mine: .*Sending the work back is yours to do, not mine: /);
  assert.equal(J(id).objectiveDisposition, undefined, 'nothing was accepted');
  const limits = loadHubLimits();
  await goIfAllowed(id); stopHubJob(J(id)); reportOn(J(id)); carryAnswer(J(id), 'x'); await syncTaiHub({ queue: createJobQueue() });
  assert.deepEqual(forbidden, [], 'none of the commands TAI must never use was called');
  assert.deepEqual(loadHubLimits(), limits, 'and no limit was changed');
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.questions', id: 'v6875.gate8.relay_a_question_carry_the_answer_once_and_answer_from_what_ty_said', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'controls/bridge.ts syncTaiHub → controls/taiHub.ts answerFromFact / carryAnswer → hubCommands.answer' }, async () => {
  on();
  const id = await startedAndPlanned(0.4);
  const said: string[] = [], queue = createJobQueue();
  const deps = { queue, say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const q1 = addThreadMessage(hubThreadStore, id, { kind: 'question', roleId: 'writer', text: 'Which colour should the heading be?', status: 'open' });
  await syncTaiHub(deps);
  assert.deepEqual(said, [`Writer on the Hub job “${J(id).name}” asks: “Which colour should the heading be?” Tell me your answer and I’ll pass it on.`], 'the question is relayed to Ty, once');
  await syncTaiHub(deps); await syncTaiHub(deps);
  assert.equal(said.length, 1, 'never relayed twice');
  assert.equal(queue.get(hubRowId(id))?.state, 'waiting-on-you');
  assert.match(reportOn(J(id)), /is waiting on you\. Writer asks: “Which colour should the heading be\?”/);
  // Ty's answer goes back through the Hub's own answer, once.
  const carried = carryAnswer(J(id), 'Dark blue.');
  assert.deepEqual([carried.ok, carried.text, carried.questionId], [true, 'I’ve passed your answer to Writer.', q1.id]);
  const answers = () => (J(id).thread ?? []).filter(m => m.kind === 'answer');
  assert.deepEqual(answers().map(a => [a.replyTo, a.text]), [[q1.id, 'Dark blue.']], 'Ty\'s words, unchanged, exactly once');
  assert.match(carryAnswer(J(id), 'Dark blue.').text, /isn’t waiting on a question right now/, 'a second carry has nothing to answer');
  assert.equal(answers().length, 1);
  // The same question again (another member, or after a repair): TAI answers from what Ty already said for THIS job, and says so.
  const q2 = addThreadMessage(hubThreadStore, id, { kind: 'question', roleId: 'lead', text: 'Which colour should the heading be ?', status: 'open' });
  await syncTaiHub(deps);
  const mine = answers().find(a => a.replyTo === q2.id)!;
  assert.ok(mine, 'answered without asking Ty again'); assert.ok(mine.text.startsWith('Dark blue.')); assert.ok(mine.text.includes(FROM_FACT_NOTE), 'the job\'s record says TAI answered');
  assert.match(said.at(-1)!, /Lead on “.+” asked: “Which colour should the heading be \?” I answered from what you said earlier for this job: “Dark blue\.”\. Tell me if that’s wrong\./, 'and Ty is told that it did');
  // A different question is never answered by TAI: it is relayed.
  addThreadMessage(hubThreadStore, id, { kind: 'question', roleId: 'writer', text: 'How long should it be?', status: 'open' });
  await syncTaiHub(deps);
  assert.match(said.at(-1)!, /asks: “How long should it be\?” Tell me your answer/);
  assert.equal(answers().length, 2);
  // With a judge (the model on this Mac), a paraphrase of an answered question may be answered; "none" relays.
  carryAnswer(J(id), 'Two sentences.');
  const q4 = addThreadMessage(hubThreadStore, id, { kind: 'question', roleId: 'writer', text: 'What length do you want?', status: 'open' });
  await syncTaiHub({ ...deps, judge: async (_asked, earlier) => earlier.indexOf('How long should it be?') });
  assert.ok(answers().find(a => a.replyTo === q4.id)?.text.startsWith('Two sentences.'));
  const stats = hubJobStats(id);
  assert.deepEqual([stats.relayed, stats.fromFact], [2, 2]);
  // The probe row: counts and flags only, and each carried answer reached its question once.
  noteCarried(id, q1.id);
  const row = taiRow(J(id), { hubOn: true, perJobUsd: 1, perDayUsd: 3, todayUsd: 0.4, refusedWhileOff: 0, phase: taiHubView(J(id)).phase, estimateUsd: 0.4, stats: hubJobStats(id) }, { total: 4, kinds: { poll: 2, hub: 1 } }, 120);
  assert.ok(Object.values(row).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only');
  assert.deepEqual([row.startedByTai, row.questionsAsked, row.questionsRelayed, row.answeredFromFact, row.answersReachedOnce, row.answersReachedTwice, row.openWorst, row.openPoll, row.openHub, row.launcherWaitWorstMs, row.estimateCents, row.estimateInsidePerJob],
    [true, 4, 2, 2, 1, 0, 4, 2, 1, 120, 40, true]);
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.two_views', id: 'v6875.gate8.one_job_two_views_waiting_on_you_result_card_and_truth', evidence: 'production-behavior', sourceRef: 'controls/bridge.ts syncTaiHub → jobs/queue.ts mirror; controls/taiHub.ts taiHubView / reportOn; standing/board.ts' }, async () => {
  on();
  const said: string[] = [], persisted: string[] = [];
  const queue = createJobQueue({ persist: j => { persisted.push(j.id); } });
  const deps = { queue, say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const s = await startFromWords(WORDS, { turnId: 't1', sessionId: 's1' });
  const id = s.jobId!, row = () => queue.get(hubRowId(id))!;
  await syncTaiHub(deps);
  assert.deepEqual([row().kind, row().hub?.jobId, row().origin, row().heavy], ['hub', id, 'conversation', false], 'the Hub job is also a TAI job, linked to the job in the Hub');
  assert.deepEqual([row().state, row().progress, said.length], ['running', 'The Lead is planning it.', 0], 'straight after the start it reads as being planned, and nothing false is said');
  assert.equal(row().title, `Hub job: ${J(id).name}`);
  await planned(id);
  patch(id, j => ({ estimate: { ...j.estimate, job: 1.5, detail: undefined } }));   // over the $1 per-job limit: the plan waits for Go
  await syncTaiHub(deps);
  assert.equal(row().state, 'waiting-on-you', 'the plan waits for Go'); assert.match(row().progress, /Waiting on you: the plan is ready \(about \$1\.50\)/);
  assert.match(said.at(-1)!, /The plan for “.+” is ready\. It costs about \$1\.50\. About \$1\.5\d is over the \$1\.00 per-job limit you set\. It’s waiting on you/);
  assert.equal(J(id).consentAt, undefined);
  await syncTaiHub(deps);
  assert.equal(said.length, 1, 'said once: ' + JSON.stringify(said));
  // Today's other readers: it is Ty's to act on, and it is not "interrupted by a restart".
  const loops = updateLoops([], Date.now(), { jobs: queue.jobs(), noticed: [] });
  assert.deepEqual(loops.map(l => [l.owner, l.from]), [['ty', 'job']]);
  assert.equal(suggest({ now: Date.now(), mac: null, jobs: queue.jobs(), loops, dismissals: {} }).some(x => x.kind === 'rerun-job'), false, 'never offered as "run it again"');
  // Ty presses Go himself; the row follows the Hub.
  assert.deepEqual(full.go(id), { ok: true });
  await until(() => taiHubView(J(id)).phase === 'result' && !isJobRunning(id), 'the crew has finished');
  await syncTaiHub(deps);
  // This fixture's worker wrote no file, so the Hub put nothing up for a decision and calls the job complete. TAI still
  // does not call it done: nothing was accepted.
  assert.equal(phaseOf(J(id)), 'complete'); assert.equal(row().state, 'waiting-on-you', 'complete in the Hub, not accepted: not done on Today');
  assert.match(said.at(-1)!, /^The crew has gone through its tasks for “.+”, and nothing was put up for you to accept\. It’s waiting on you to look at, in the Hub\.$/);
  assert.match(reportOn(J(id)), /nothing was put up for you to accept, so I won’t call it done\. It’s waiting on you/);
  // A result put up for Ty's decision (the Hub's own record of it): "it's waiting on you", with the result card.
  patch(id, () => ({ finalReview: { artifactIds: ['a1'], requestedAt: Date.now() }, summary: 'A two-line welcome note, saved as welcome.md.' }));
  await syncTaiHub(deps);
  assert.equal(taiHubView(J(id)).toAccept, true); assert.equal(row().state, 'waiting-on-you', 'a result waiting for Ty is not done');
  assert.equal(row().result, 'A two-line welcome note, saved as welcome.md.', 'the result card carries the crew\'s own summary');
  assert.match(said.at(-1)!, /^The crew has a result for “.+”\. It’s waiting on you to accept it or send it back, in the Hub\.$/);
  assert.match(reportOn(J(id)), /It isn’t done until you accept it: it’s waiting on you/);
  for (const line of [...said, reportOn(J(id)), row().progress]) assert.doesNotMatch(line.replace(/isn’t done until you accept it|won’t call it done/g, ''), /\bdone\b|\bcompleted?\b/i, `never "done" before the Hub says accepted: ${line}`);
  // The Hub says the result was accepted (Ty's own Accept writes this). Only now is it done, on both views.
  patch(id, () => ({ finalReview: undefined, objectiveDisposition: 'accepted' }));
  await syncTaiHub(deps);
  assert.equal(taiHubView(J(id)).phase, 'accepted'); assert.equal(row().state, 'done'); assert.equal(row().result, 'A two-line welcome note, saved as welcome.md.');
  assert.match(reportOn(J(id)), /is done: you accepted the result\./);
  assert.deepEqual(persisted, [], 'the row is a view: nothing is copied into TAI\'s jobs store (the Hub keeps the job)');
  assert.equal(queue.mark(hubRowId(id), { state: 'cancelled' }), null, 'the row\'s state is the Hub\'s, never set from TAI\'s side');
  // Stop (house rule 3): TAI stops acting on the job by itself; the voice "stop" really stops the Hub job.
  const id2 = (await startFromWords(WORDS, { turnId: 't2' })).jobId!;   // v6.8.8.5 session 3 (Gate C3, T6): one start per turn, so each start is a turn of its own
  await syncTaiHub({ queue });
  queue.stopAll('owner-stop');                       // Ty presses Stop while the plan is being made
  await planned(id2); patch(id2, j => ({ estimate: { ...j.estimate, job: 0.4, detail: undefined } }));
  await syncTaiHub({ queue });                       // the plan is ready and inside the limits, but Stop was pressed
  assert.match(goRule(J(id2), { watched: true, stoodDown: true }).reason ?? '', /You pressed Stop/);
  await syncTaiHub({ queue });
  // TAI says which kind of stop happened: Stop only stopped TAI; the job is still there.
  assert.match(queue.get(hubRowId(id2))!.progress, /^I’ve stopped talking; the job is still there, waiting on you\. Waiting on you: the plan is ready/);
  assert.match(reportOn(J(id2)), /^I’ve stopped talking; the job is still there, waiting on you\. The plan for “.+” is ready/);
  assert.equal(stoodDownLine({ ...J(id2), id: 'never-stopped' } as HubJob), null, 'only said for a job Stop was pressed on');
  const after = await goIfAllowed(id2);
  assert.equal(after.went, false, 'after Stop, TAI does not press Go by itself'); assert.match(after.text, /You pressed Stop/);
  assert.equal(J(id2).consentAt, undefined);
  const stopped = stopHubJob(J(id2));
  assert.deepEqual([stopped.ok, stopped.text], [true, `I’ve stopped the job. That was “${J(id2).name}”.`], '"stop the job" really stops it, and TAI says so');
  assert.equal(stoodDownLine(J(id2)), null, 'a stopped job is no longer "still running"');
  assert.ok(J(id2).ownerStoppedAt, 'through the Hub\'s own Stop');
  await syncTaiHub({ queue });
  assert.equal(queue.get(hubRowId(id2))?.state, 'cancelled');
  // While the crew is planning or working, Stop says the job is still running.
  const id3 = (await startFromWords(WORDS, { turnId: 't3' })).jobId!;
  await syncTaiHub({ queue }); queue.stopAll('owner-stop'); await syncTaiHub({ queue });
  if (taiHubView(J(id3)).state === 'running') assert.ok(queue.get(hubRowId(id3))!.progress.startsWith(STOPPED_TALKING_RUNNING), queue.get(hubRowId(id3))!.progress);
  assert.equal(STOPPED_TALKING_RUNNING, 'I’ve stopped talking; the job is still running.');
  await planned(id3);
  // A job that no longer exists leaves the board.
  setJobs(prev => prev.filter(j => j.id !== id2)); await syncTaiHub({ queue });
  assert.equal(queue.get(hubRowId(id2)), null);
  void standDown;
});

await fresh();
await provesAsync({ claim: 'v6875.gate8.start', id: 'v6875.gate8.planning_the_hub_refuses_is_said_in_the_hubs_own_words', evidence: 'production-behavior', sourceRef: 'hub.ts planning limit (Gate 7 corrective 2) → controls/taiHub.ts taiHubView (held) → controls/bridge.ts' }, async () => {
  on(0.01, 3);
  crewNow = () => ({ roles: crew('kimi-k3') });   // a job whose ceiling ($0.01) is below what planning is estimated to cost
  const said: string[] = [], queue = createJobQueue();
  const deps = { queue, say: async (t: string) => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) };
  const before = turns.plan;
  const s = await startFromWords(WORDS);
  assert.ok(s.jobId, s.text); assert.match(s.text, /^I’ve started it: /, 'the start command said planning was under way, and TAI said only that');
  await until(() => !!J(s.jobId!).planFailure, 'the Hub stopped planning at its limit');
  assert.equal(turns.plan, before, 'the Hub sent no planning call');
  await syncTaiHub(deps);
  const view = taiHubView(J(s.jobId!));
  assert.deepEqual([view.phase, view.state], ['held', 'waiting-on-you']);
  assert.match(view.line, /^Waiting on you: planning stopped, and nothing was built\. The Hub says: Planning limit: Planning was not sent\. It is estimated at \$[\d.]+, over the planning limit of \$[\d.]+ \(twice the \$[\d.]+ estimate shown on the button, and never above 25% of this job's \$0\.010 ceiling\)/, 'the Hub\'s own reason, as the Hub wrote it');
  assert.equal(queue.get(hubRowId(s.jobId!))?.state, 'waiting-on-you');
  assert.equal(said.length, 1); assert.match(said[0], /^About “.+”: planning stopped, and nothing was built\. The Hub says: Planning limit: Planning was not sent/);
  assert.match(reportOn(J(s.jobId!)), /isn’t moving\. Waiting on you: planning stopped/);
  assert.equal((await goIfAllowed(s.jobId!)).went, false, 'there is no plan, so there is no Go');
  for (const line of [...said, reportOn(J(s.jobId!))]) assert.doesNotMatch(line, /plan is ready|\bdone\b|I’ve started the crew/);
});

function noteCarried(jobId: string, questionId: string) { noteHubFor(jobId, questionId); }
import { noteHub as noteHubRaw } from '../../src/utils/tai/controls/bridge';
function noteHubFor(jobId: string, questionId: string) { noteHubRaw(jobId, s => { s.carried++; s.spoken++; s.carriedIds.push(questionId); }); }

finishEvidenceSuite('v6.8.7.5 Gate 8 · TAI at the controls: the switch, the limits, start, Go, the never list, questions, one job two views · $0');

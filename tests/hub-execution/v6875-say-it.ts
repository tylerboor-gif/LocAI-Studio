// v6.8.7.5 Gate 4 — "Say it", through the REAL planner, approval gate and scheduler behind a scripted provider boundary.
// One sentence becomes a plan that passes the plan check and runs on one Go; the Lead's two questions round-trip through
// the conversation; a plan that leaves out a line of the brief is blocked with the line named, and "Ask the Lead to fix
// it" goes through revise; size comes from facts; the capability sheet says what cost money on 2026-11-18 and the
// hand-written hints it replaces are gone from the prompts. $0 — no network.
import { role, until, connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planApprovalBlockers, type HubEngineDeps, type HubJob, type HubTask, type RolePreset } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { jobThread, waitingOnOwner } from '../../src/utils/hubThread';
import { makeBrief, briefGoal, briefLines, readLeadQuestions, readBriefCoverage, uncoveredLines, pickCrew, crewLine, MAX_BRIEF_QUESTIONS } from '../../src/utils/hubBrief';
import { sizeFromFacts, jobSize, sizeFacts } from '../../src/utils/hubSize';
import { showStageStrip } from '../../src/utils/hubNextStep';
import { planCheck, fixRequest, fileCollisions, liveNeeds } from '../../src/utils/hubPlanCheck';
import { selectableModelIds } from '../../src/utils/hubSelectable';
import { leadSheet, checkWriterSheet, hostSheet, readHostAbilities, manifestForAbilities, manifestTextForAbilities } from '../../src/utils/hubCapabilitySheet';
import { validateRuntimeManifest } from '../../src/utils/runtimeAuthority';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

type Run = Parameters<HubEngineDeps['runTurn']>[0];
const J = (id: string) => getJobs().find(j => j.id === id)!;
const userOf = (a: Run) => { const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; return typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : ''; };
const crew = () => [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
const criterion = (id: string, covers?: number[], over: Record<string, unknown> = {}) => ({ id, statement: `The note says ${id}.`, evidenceKind: 'content', verification: 'Read the note.', required: true, mechanism: 'reviewer', ...(covers ? { covers } : {}), ...over });

/** A Lead whose planning replies are scripted in order; workers and reviewers answer plainly. */
function leadEngine(replies: unknown[]) {
  const queue = [...replies];
  const prompts: { plan: string[]; verifier: string[]; task: string[] } = { plan: [], verifier: [], task: [] };
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: Run) => {
      const user = userOf(a);
      let reply = 'done';
      if (/HOST CRITERIA/.test(user)) { prompts.verifier.push(user); reply = JSON.stringify({ scripts: [{ steps: [{ op: 'click', selector: '#go' }, { op: 'assert', selector: '#out', property: 'text', expected: 'ok' }] }] }); }
      else if (/Produce a plan as JSON ONLY|PROTOCOL REPAIR/.test(user)) { prompts.plan.push(user); const next = queue.shift(); reply = typeof next === 'string' ? next : JSON.stringify(next ?? { tasks: [] }); }
      else if (/CRITERION:/.test(user) && /ARTIFACT:/.test(user)) {
        /* Gate 6a: one reviewer turn judges every reviewer criterion, verdicts first. */
        const ids = (JSON.parse(user.split('\n').find(l => l.startsWith('EACH CRITERION: '))!.slice(16)) as Array<{ id: string }>).map(c => c.id);
        reply = JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'fixture reviewer'])) });
      }
      else if (/The crew finished/.test(user)) reply = '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}';
      else prompts.task.push(user);
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;
  return { deps, prompts };
}
const settings = { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
const planned = (id: string) => until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed');

await provesAsync({ claim: 'v6875.say_it.one_sentence_one_go', id: 'v6875.gate4.one_sentence_plans_checks_and_runs_on_one_go', evidence: 'production-behavior', sourceRef: 'hubCommands.start(brief) → hub.ts planJob → hubPlanCheck.planCheck → hubCommands.go → runJob' }, async () => {
  const eng = leadEngine([{ tasks: [{ title: 'Write the note', detail: 'Write a short welcome note.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [criterion('c1', [1])] }]);
  const cmd = hubCommands(eng.deps);
  const started = cmd.start({ ask: 'Write me a short welcome note.', roles: crew(), settings });
  assert.equal(started.ok, true); assert.equal(started.planning, true);
  const id = started.jobId!;
  assert.deepEqual(J(id).brief, { ask: 'Write me a short welcome note.', acceptance: [], questions: [] }, 'stored as { ask, acceptance[], questions[] }');
  assert.equal(J(id).workspaceKind, 'standalone');
  await planned(id);
  assert.equal(J(id).tasks.length, 1);
  assert.deepEqual(J(id).brief!.coverage, [{ line: 1, criteria: ['c1'] }], 'the Lead said which criterion covers each brief line');
  const check = planCheck(J(id))!;
  assert.equal(check.ok, true, check.failed.map(l => l.text).join('; '));
  assert.deepEqual(check.lines.map(l => l.id), ['brief', 'criteria', 'dependencies', 'seats', 'files']);
  assert.deepEqual(planApprovalBlockers(J(id)).filter(b => b.kind === 'plan-check'), []);
  assert.deepEqual(cmd.go(id), { ok: true }, 'one Go');
  await until(() => J(id).tasks[0].status === 'done', 'the approved plan ran');
  assert.equal(eng.prompts.task.length, 1, 'the one task ran once');
  assert.equal(J(id).goal, 'Write me a short welcome note.', 'the brief is the goal the crew works from');
  assert.ok(J(id).consentAt, 'Go approved the plan it was shown');
});

await provesAsync({ claim: 'v6875.say_it.two_questions', id: 'v6875.gate4.two_questions_round_trip', evidence: 'production-behavior', sourceRef: 'hubBrief.readLeadQuestions / recordLeadQuestions / answerBriefQuestion ← hub.ts planJob, hubCommands.answer' }, async () => {
  const eng = leadEngine([
    { questions: ['Formal or friendly?', 'How long should it be?', 'A third question that must be dropped?'] },
    { tasks: [{ title: 'Write the note', detail: 'Friendly, two sentences.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [criterion('tone', [1]), criterion('length', [2])] },
  ]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Write a welcome note.', acceptance: 'It fits on one line', roles: crew(), settings }).jobId!;
  await until(() => waitingOnOwner(J(id)).questions.length > 0, 'the Lead asked');
  assert.match(eng.prompts.plan[0], /reply with \{"questions":\["…"\]\} INSTEAD of a plan: at most 2 short questions/);
  assert.equal(J(id).tasks.length, 0, 'no plan yet');
  assert.equal(J(id).brief!.questions.length, MAX_BRIEF_QUESTIONS, 'at most two questions');
  const asked = jobThread(J(id)).filter(e => e.kind === 'question');
  assert.deepEqual(asked.map(e => [e.title, e.text, e.status]), [['Lead asks you', 'Formal or friendly?', 'waiting'], ['Lead asks you', 'How long should it be?', 'waiting']], 'they appear in the conversation');
  const [q1, q2] = J(id).brief!.questions;
  assert.deepEqual(cmd.answer(id, q1.id, 'Friendly.'), { ok: true });
  assert.equal(eng.prompts.plan.length, 1, 'planning waits for the second answer');
  assert.equal(cmd.answer(id, q1.id, 'Again').ok, false, 'an answered question cannot be answered twice');
  assert.deepEqual(cmd.answer(id, q2.id, 'Two sentences.'), { ok: true });
  await planned(id);
  assert.equal(eng.prompts.plan.length, 2, 'planning continued on the last answer');
  assert.ok(eng.prompts.plan[1].includes('Asked “Formal or friendly?”: Friendly.') && eng.prompts.plan[1].includes('Asked “How long should it be?”: Two sentences.'), 'the answers are in the goal the Lead plans from');
  assert.match(eng.prompts.plan[1], /Plan now; do not ask again\./);
  assert.doesNotMatch(eng.prompts.plan[1], /INSTEAD of a plan/, 'the Lead gets one round of questions');
  assert.equal(waitingOnOwner(J(id)).any, false);
  assert.deepEqual(jobThread(J(id)).filter(e => e.kind === 'answer').map(e => e.text), ['Friendly.', 'Two sentences.']);
  assert.equal(planCheck(J(id))!.ok, true);
  assert.deepEqual(J(id).brief!.coverage, [{ line: 1, criteria: ['tone'] }, { line: 2, criteria: ['length'] }]);
});

await provesAsync({ claim: 'v6875.say_it.missing_brief_line_blocked', id: 'v6875.gate4.missing_brief_line_blocks_go_and_names_the_line', evidence: 'production-behavior', sourceRef: 'hubPlanCheck.planCheck / planCheckBlockers ← hub.ts planApprovalBlockers; hubCommands.go / fixPlan → revisePlanWithIntent' }, async () => {
  const good = { goal: 'Write a welcome note.\n\nIt is done when:\n- It mentions the opening hours\n- It is signed “The team”', tasks: [{ title: 'Write the note', detail: 'With hours and signature.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [criterion('note', [1]), criterion('hours', [2]), criterion('signed', [3])] };
  const eng = leadEngine([
    { tasks: [{ title: 'Write the note', detail: 'With hours.', role: 'writer', dependsOn: [] }], acceptanceCriteria: [criterion('note', [1]), criterion('hours', [2])] },
    good,
  ]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Write a welcome note.', acceptance: ['It mentions the opening hours', 'It is signed “The team”'], roles: crew(), settings }).jobId!;
  await planned(id);
  const check = planCheck(J(id))!;
  assert.equal(check.ok, false);
  const brief = check.lines.find(l => l.id === 'brief')!;
  assert.equal(brief.text, '1 line of your brief is not covered by any success criterion');
  assert.deepEqual(brief.details, ['Line 3: “It is signed “The team””'], 'the line is named');
  const blocker = planApprovalBlockers(J(id)).find(b => b.kind === 'plan-check')!;
  assert.equal(blocker.resolverLabel, 'Ask the Lead to fix it');
  const refused = cmd.go(id);
  assert.equal(refused.ok, false, 'Go is blocked');
  assert.equal(J(id).consentAt, undefined); assert.equal(eng.prompts.task.length, 0);
  assert.match(fixRequest(check), /Line 3: “It is signed “The team””/);
  assert.deepEqual(await cmd.fixPlan(id), { ok: true }, 'the failed lines go through revise');
  assert.ok(eng.prompts.plan[1].includes('OWNER REVISION REQUEST') && eng.prompts.plan[1].includes('Line 3: “It is signed “The team””'));
  assert.equal(planCheck(J(id))!.ok, true);
  assert.equal((await cmd.fixPlan(id)).ok, false, 'nothing left to fix');
  assert.deepEqual(cmd.go(id), { ok: true });
  await until(() => J(id).tasks[0].status === 'done', 'ran after the fix');
});

proves({ claim: 'v6875.say_it.size_from_facts', id: 'v6875.gate4.size_decides_the_ceremony', evidence: 'production-behavior', sourceRef: 'hubSize.sizeFromFacts / jobSize; hubNextStep.showStageStrip' }, () => {
  const base = { tasks: 1, estimateUsd: 0.2, writesRepository: false, needsQualification: false };
  assert.equal(sizeFromFacts(base), 'small');
  assert.equal(sizeFromFacts({ ...base, tasks: 3, estimateUsd: 1 }), 'small');
  assert.equal(sizeFromFacts({ ...base, tasks: 4 }), 'medium');
  assert.equal(sizeFromFacts({ ...base, estimateUsd: 1.01 }), 'medium');
  assert.equal(sizeFromFacts({ ...base, writesRepository: true }), 'large');
  assert.equal(sizeFromFacts({ ...base, needsQualification: true }), 'large');
  const t = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: '', roleId: 'writer', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
  const small = { ...newJob('Note', '', 'A note.', settings), tasks: [t('a'), t('b'), t('c'), t('a-r1', { repairOfTaskId: 'a' } as never)] };
  assert.deepEqual(sizeFacts(small), { tasks: 3, estimateUsd: 0, writesRepository: false, needsQualification: false }, 'repairs do not count');
  assert.equal(jobSize(small), 'small'); assert.equal(showStageStrip(small), false, 'a small job shows no stage strip');
  const medium = { ...small, tasks: [t('a'), t('b'), t('c'), t('d')] };
  assert.equal(jobSize(medium), 'medium'); assert.equal(showStageStrip(medium), false);
  const code = { ...small, tasks: [t('a')], codeJob: { mode: 'fix' } as never };
  assert.equal(jobSize(code), 'large'); assert.equal(showStageStrip(code), true, 'a code job shows the full stages');
  assert.equal(showStageStrip({ ...small, settings: { ...small.settings, output: 'repo' } as never }), true);
  assert.equal(showStageStrip({ ...small, settings: { ...small.settings, buildPlan: { claims: [] } } as never }), true, 'build-from-plan keeps its stages');
});

await provesAsync({ claim: 'v6875.say_it.capability_sheet', id: 'v6875.gate4.capability_sheet_reaches_both_turns_and_replaces_the_hints', evidence: 'production-behavior', sourceRef: 'hubCapabilitySheet.leadSheet / checkWriterSheet / hostSheet ← hub.ts planJob (planning and check-writing turns)' }, async () => {
  const sheet = leadSheet({ roles: crew(), settings: {} as never });
  assert.match(sheet, /"tasks" and "acceptanceCriteria" are both TOP-LEVEL lists, side by side\. acceptanceCriteria never goes inside a task\./);
  assert.match(sheet, /Any claim about source text \(no localStorage, no modules, tag order, file names\) is a file check: give it "reviewer", never "host-script"\./);
  assert.match(sheet, /- lead: read-only/); assert.match(sheet, /- writer: may write files/);
  const writer = checkWriterSheet();
  assert.match(writer, /Local <link> stylesheets and local <script src> files are inlined into the page before it runs/);
  assert.match(writer, /A script may not select a link or script by its href or src/);
  assert.match(writer, /A claim about source text \(no localStorage, no modules, tag order, a file name\) is a file check, not a page-clicking script\./);
  const host = hostSheet({ saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false });
  assert.match(host, /window\.locai\.state\.read\(\)/); assert.match(host, /window\.locai\.state\.write\(value\)/); assert.match(host, /window\.locai\.invokeModel\(/);
  assert.doesNotMatch(host, /locaiArtifact/, 'one page API');
  assert.match(host, /"capabilities" is required/);
  const manifest = manifestForAbilities({ saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false });
  assert.deepEqual(manifest.capabilities, ['state.read', 'state.write', 'model.invoke'], 'the exact shape includes the capabilities list');
  assert.deepEqual(manifest['model.invoke']!.models, ['grok-4.7']);
  assert.ok(host.includes(manifestTextForAbilities({ saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false })), 'the producer is handed the exact file text');
  assert.equal(validateRuntimeManifest(manifestTextForAbilities({ saveState: true, models: ['grok-4.7'], webSearch: true, readFiles: true })).ok, true, 'the text the sheet hands out is a valid manifest');
  assert.deepEqual(readHostAbilities({ hostAbilities: { saveState: true, models: ['grok-4.7', 7, 'grok-4.7'], webSearch: 'yes' } }), { saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false });
  assert.equal(readHostAbilities({ hostAbilities: { saveState: false, models: [] } }), undefined);

  const eng = leadEngine([{ tasks: [{ title: 'Build the page', detail: 'index.html with a Go button.', role: 'writer', dependsOn: [], verify: { interactiveWeb: true, entry: 'index.html' } }], hostAbilities: { saveState: true, models: ['grok-4.7'] },
    acceptanceCriteria: [criterion('works', [1], { mechanism: 'host-script', evidenceKind: 'behavioral' })] }]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Build a page with a Go button.', roles: crew(), settings }).jobId!;
  await planned(id);
  const plan = eng.prompts.plan[0], verifier = eng.prompts.verifier[0];
  assert.ok(plan.includes(leadSheet(J(id), { scripts: [] }).split('\n')[1]), 'the planning turn is given the sheet');
  assert.ok(verifier.includes(checkWriterSheet()), 'the check-writing turn is given the sheet');
  for (const gone of [/Optionally add "verify" to a task when its result can be checked DETERMINISTICALLY/, /Also include acceptanceCriteria: normally 3–8/, /Do not invent shell commands or other kinds/])
    assert.doesNotMatch(plan, gone, 'the hand-written hint the sheet replaces is gone from the planning prompt');
  for (const gone of [/PREVIEW ASSEMBLY:/, /PROPERTY TYPES:/]) assert.doesNotMatch(verifier, gone, 'and from the check-writing prompt');
  assert.equal((plan.match(/acceptanceCriteria never goes inside a task/g) ?? []).length, 1, 'said once');
  assert.deepEqual(J(id).hostAbilities, { saveState: true, models: ['grok-4.7'], webSearch: false, readFiles: false });
});

proves({ claim: 'v6875.say_it.plan_check_lines', id: 'v6875.gate4.plan_check_lines', evidence: 'production-behavior', sourceRef: 'hubPlanCheck.planCheck / fileCollisions / liveNeeds' }, () => {
  const t = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: '', roleId: 'writer', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
  const page = { checks: [{ kind: 'interactive-web', entry: 'index.html' }] } as never;
  assert.deepEqual(fileCollisions([t('A', page), t('B', page)]), [{ path: 'index.html', a: 'A', b: 'B' }], 'two tasks that can run at once write the same file');
  assert.deepEqual(fileCollisions([t('A', page), t('B', { ...(page as object), dependsOn: ['A'] })]), [], 'one after the other is fine');
  assert.deepEqual(fileCollisions([t('A', page), t('B'), t('C', { ...(page as object), dependsOn: ['B'] }), t('B2', { dependsOn: ['A'] })]).length, 1, 'only a real dependency chain separates them');
  const base: HubJob = { ...newJob('Page', '', 'A page.', settings), roles: crew(), acceptanceContract: { schema: 1, goal: 'A page.', criteria: [{ id: 'c1', statement: 's', evidenceKind: 'behavioral', verification: 'v', required: true, mechanism: 'host-script' }], generatedBy: { provider: 'kimi', model: 'kimi-k3', at: 1, artifactSeen: false } } };
  assert.equal(planCheck(base), null, 'nothing to check before there is a plan');
  const bad = planCheck({ ...base, tasks: [t('A', page), t('B', { ...(page as object), roleId: 'ghost', dependsOn: ['missing'] })] })!;
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.lines.map(l => [l.id, l.ok]), [['criteria', false], ['dependencies', false], ['seats', false], ['files', false]]);
  assert.match(bad.lines[0].text, /1 success criterion has no way to be checked/);
  assert.match(bad.lines[2].details.join(' '), /B: assigned role does not exist/);
  assert.deepEqual(bad.lines[3].details, ['index.html: “A” and “B”']);
  assert.deepEqual(bad.failed.map(l => l.id), ['criteria', 'dependencies', 'seats', 'files']);
  const live = planCheck({ ...base, tasks: [t('A')], acceptanceContract: { ...base.acceptanceContract!, criteria: [{ ...base.acceptanceContract!.criteria[0], mechanism: 'reviewer' }] }, hostAbilities: { saveState: true, models: ['kimi-k2.6', 'model-nobody-sells-9'], webSearch: false, readFiles: false } })!;
  /* Gate 6a: a named model no account can select is a failed line (it blocks Go); only selectable ones are live needs. */
  assert.equal(live.ok, false, 'a model that is not selectable fails the check');
  assert.deepEqual(live.live, [{ model: 'model-nobody-sells-9', selectable: false }], 'only models the crew does not include');
  assert.match(live.lines.find(l => l.id === 'models')!.text, /model-nobody-sells-9, which is not a model your accounts can select/);
  assert.equal(live.lines.find(l => l.id === 'live'), undefined, 'and it is not offered for live proof');
  const selectableOutside = selectableModelIds().find(m => !crew().some(r => r.model === m))!;
  const consent = planCheck({ ...base, tasks: [t('A')], acceptanceContract: { ...base.acceptanceContract!, criteria: [{ ...base.acceptanceContract!.criteria[0], mechanism: 'reviewer' }] }, hostAbilities: { saveState: true, models: [selectableOutside], webSearch: false, readFiles: false } })!;
  assert.equal(consent.ok, true, 'a selectable live need is listed, never a failure');
  assert.match(consent.lines.find(l => l.id === 'live')!.text, new RegExp(`The result calls ${selectableOutside.replace(/[.]/g, '\\.')}, which is not on this crew\\. Go will ask you before proving that live`));
  assert.deepEqual(liveNeeds({ roles: crew(), hostAbilities: undefined }), []);
});

proves({ claim: 'v6875.say_it.brief_and_crew', id: 'v6875.gate4.brief_lines_questions_and_the_crew_that_picks_itself', evidence: 'production-behavior', sourceRef: 'hubBrief.makeBrief / briefGoal / readLeadQuestions / readBriefCoverage / uncoveredLines / pickCrew / crewLine' }, () => {
  const brief = makeBrief('  Build a chess game.  ', '- I can play a full game\n\n2) Grok answers within a few seconds\n- I can play a full game');
  assert.deepEqual(brief, { ask: 'Build a chess game.', acceptance: ['I can play a full game', 'Grok answers within a few seconds'], questions: [] });
  assert.deepEqual(briefLines(brief), ['Build a chess game.', 'I can play a full game', 'Grok answers within a few seconds']);
  assert.equal(briefGoal(brief), 'Build a chess game.\n\nIt is done when:\n- I can play a full game\n- Grok answers within a few seconds');
  assert.deepEqual(readLeadQuestions('```json\n{"questions":["One?","Two?","Three?"]}\n```'), ['One?', 'Two?']);
  assert.equal(readLeadQuestions('{"tasks":[{"title":"x"}],"questions":["One?"]}'), null, 'a reply with tasks is a plan');
  assert.equal(readLeadQuestions('{"questions":[]}'), null); assert.equal(readLeadQuestions('What do you mean?'), null);
  assert.deepEqual(readBriefCoverage({ acceptanceCriteria: [{ id: 'a', covers: [1, 2, 9, 'x'] }, { id: 'b', covers: [2] }, { covers: [3] }] }, 3), [{ line: 1, criteria: ['a'] }, { line: 2, criteria: ['a', 'b'] }]);
  const contract = { schema: 1 as const, goal: '', criteria: [{ id: 'a', statement: 's', evidenceKind: 'content' as const, verification: 'v', required: true, mechanism: 'reviewer' as const }], generatedBy: { provider: 'kimi', model: 'kimi-k3', at: 1, artifactSeen: false } };
  assert.deepEqual(uncoveredLines({ brief: { ...brief, coverage: [{ line: 1, criteria: ['a'] }, { line: 2, criteria: ['gone'] }] }, acceptanceContract: contract }).map(l => l.line), [2, 3], 'coverage by a criterion that no longer exists does not count');
  assert.deepEqual(uncoveredLines({ brief: undefined, acceptanceContract: contract }), [], 'a job set up by hand has no brief lines');

  const preset = (name: string, provider: string, over: Partial<RolePreset> = {}): RolePreset => ({ id: name, name, icon: '•', kind: 'worker', provider: provider as never, ceilingUsd: 0, canWrite: true, tools: {}, brief: '', ...over });
  const presets = [preset('Lead', 'anthropic', { kind: 'lead', canWrite: false }), preset('Implementer', 'gpt'), preset('Second builder', 'gemini'), preset('Same-house checker', 'gpt', { canWrite: false }), preset('Checker', 'gemini', { canWrite: false })];
  const catalogs = { anthropic: [{ id: 'claude-sonnet-5' }], gpt: [{ id: 'gpt-6.1-sol' }], gemini: [{ id: 'gemini-3.8-flash' }] };
  const conns = [{ id: 'anthropic', credentialPresent: true }, { id: 'openai', credentialPresent: true }, { id: 'gemini', credentialPresent: true }];
  const picked = pickCrew({ presets, catalogs, connections: conns });
  assert.equal(picked.problem, undefined);
  assert.deepEqual(picked.seats.map(s => s.seat), ['leads', 'builds', 'checks']);
  assert.deepEqual(picked.roles.map(r => r.name), ['Lead', 'Implementer', 'Checker'], 'Squad order decides; the checker is on a different provider from the builder');
  assert.equal(crewLine({ roles: picked.roles }), 'Claude leads, GPT builds, Gemini checks');
  assert.match(pickCrew({ presets, catalogs, connections: [] }).problem!, /No connected crew member can write/);
  assert.equal(crewLine({ roles: [role('a', 'anthropic', 'm', { kind: 'lead' }), role('b', 'gpt', 'm'), role('c', 'gemini', 'm', { canWrite: false })] }), 'Claude leads, GPT builds, Gemini checks');
  assert.equal(crewLine({ roles: [role('b', 'gpt', 'm')] }), 'GPT plans and builds');
  assert.equal(crewLine({ roles: [] }), 'No crew yet');
});

finishEvidenceSuite('v6.8.7.5 Gate 4 · say it: the brief, two questions, size, the crew, the capability sheet, the plan check · $0');

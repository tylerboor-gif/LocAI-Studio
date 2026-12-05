// v6.8.7.5 Gate 4 — "Say it" in the REAL HubWorkspace (react-dom, the real planner behind a scripted provider boundary,
// the real settings rail): the one sticky row (tabs · ONE state pill · "Needs you" pills · the primary action · More) with
// nothing above it; ＋ New job opens one box and Start plans; a small job shows no stage strip and gets its plan, cost,
// crew line, plan check and one Go as one reply; a code job keeps the full stages; "change" opens the Team editor as a
// sheet and the Team tab is gone; Decide opens its three choices in place and the artifact header no longer carries
// "Accept despite warning". $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobBusy, type HubEngineDeps, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const J = (id: string) => getJobs().find(j => j.id === id)!;
const contract = (goal: string) => ({ schema: 1 as const, goal, criteria: [{ id: 'c1', statement: 'The note reads well.', evidenceKind: 'content' as const, verification: 'Read it.', required: true, mechanism: 'reviewer' as const }], generatedBy: { provider: 'anthropic', model: 'claude-sonnet-5-5', at: 1, artifactSeen: false } });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const plannedJob = (name: string, over: Partial<HubJob> = {}) => job(name, { status: 'planned', tasks: [task('A', { estimateUsd: 0.05, checks: [{ kind: 'acceptance' }] })], estimate: { plan: 0, job: 0.05 }, acceptanceContract: contract('Make a small page.'), ...over });
const checks = (pass: number, fail: number) => [...Array(pass).fill(0).map((_, i) => ({ kind: 'file-exists', target: `p${i}.txt`, passed: true, detail: 'present' })), ...Array(fail).fill(0).map((_, i) => ({ kind: 'interactive-web', target: `f${i}`, passed: false, detail: 'the move did not register' }))] as never;
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); await settle(); };
/* This DOM does not drive React's change tracking, so the field's own onChange is called, as the earlier Hub tests do. */
const type = async (el: Element | null, value: string) => {
  assert.ok(el, 'reachable field');
  const key = Object.keys(el).find(k => k.startsWith('__reactProps$'))!;
  await act(async () => { (el as unknown as Record<string, { onChange: (e: { target: { value: string } }) => void }>)[key].onChange({ target: { value } }); });
};

/* The app's connection ids (GPT's is "openai"). */
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
async function mount(jobs: HubJob[], engine: unknown = heldEngine().deps) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}
const select = async (m: { host: HTMLElement }, name: string) => { const row = [...m.host.querySelectorAll('.hub-job')].find(r => r.textContent!.includes(name)); assert.ok(row, `${name} is in the job list`); await act(async () => (row as HTMLElement).click()); await settle(); };

await provesAsync({ claim: 'v6875.say_it.one_sticky_row', id: 'v6875.gate4.sticky_row_holds_everything_and_nothing_sits_above_it', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace [data-job-sticky-header] ← HubShell JobStatePill / NeedsYouStrip / JobPrimary / MoreButton' }, async () => {
  const mine = job('Blocked site', {
    status: 'stopped', consentAt: 1, startedAt: 1,
    tasks: [task('A', { title: 'Build board', status: 'blocked', blockedReason: 'Verification failed.', startedAt: 1, finishedAt: 2, checkResults: checks(1, 2), verification: 'failed' }), task('B', { title: 'Write notes', status: 'review', startedAt: 3, finishedAt: 4, result: 'notes' })],
    thread: [{ id: 'q1', at: 5, kind: 'question', roleId: 'w', taskId: 'B', text: 'Which colour?', status: 'open' }],
  });
  const other = plannedJob('Other plan');
  const m = await mount([other, mine]);
  try {
    await select(m, 'Blocked site');
    const main = m.host.querySelector('.hub-main')!;
    const sticky = main.querySelector('[data-job-sticky-header]')!;
    assert.equal(main.firstElementChild, sticky, 'nothing sits above the sticky row');
    assert.equal(main.querySelectorAll('.hub-needs-you').length, 1, 'the "Needs you" pills are in one place');
    const head = sticky.querySelector('.hub-head')!;
    const order = [...head.children].map(c => c.matches('[role="tablist"]') ? 'tabs' : c.matches('[data-context-chips]') ? 'state' : c.matches('.hub-needs-you') ? 'needs' : c.matches('[data-primary-row]') ? 'actions' : c.tagName);
    assert.deepEqual(order, ['tabs', 'state', 'needs', 'actions'], 'left to right: tabs · state pill · Needs you · primary and More');
    assert.deepEqual([...head.querySelectorAll('[role="tablist"] [role="tab"]')].map(t => t.firstChild!.textContent!.trim()), ['Job', 'Board', 'Crew', 'Ledger'], 'the trailing Team tab is gone');
    const pills = head.querySelectorAll('details[data-context-chip]');   // each section keeps its own id inside the one pill
    assert.equal(pills.length, 1, 'ONE state pill for this job');
    assert.equal(pills[0].getAttribute('data-context-chip'), 'job-state');
    const sections = [...pills[0].querySelectorAll('[data-state-section]')].map(x => x.getAttribute('data-state-section'));
    assert.ok(sections.includes('blocked') && sections.includes('attention'), `"blocked · review locked" and "Needs your attention" are sections of the one pill (got ${sections.join(', ')})`);
    assert.match(pills[0].querySelector('summary')!.textContent!, /1 blocked · review locked · \d more/);
    assert.ok(pills[0].querySelector('[data-state-section="blocked"] [data-blocked-actions]'), 'the blocked section keeps its actions');
    assert.match(pills[0].querySelector('[data-state-section="attention"]')!.textContent!, /Writer: Write notes · result ready/);
    const needs = [...head.querySelectorAll('[data-need]')];
    assert.ok(needs.length >= 1);
    assert.equal(needs[0].getAttribute('data-need-job'), mine.id, 'this job\'s pill comes first');
    assert.ok(needs[0].hasAttribute('data-need-mine'));
    /* v6.8.8 Gate 0 (issue 31): other jobs' pills are not on this job's row; the job list marks them (issue 32). */
    assert.ok(needs.every(n => n.getAttribute('data-need-job') === mine.id), 'only this job\'s pills are on its row');
    assert.ok([...m.host.querySelectorAll('.hub-jobs [data-job-needs-you]')].some(r => r.querySelector('.hub-job-name')!.textContent === other.name), 'the other plan is marked in the job list');
    const row = head.querySelector('[data-primary-row]')!;
    assert.ok(row.querySelector('[data-primary-action]'), 'the primary action');
    assert.ok(row.querySelector('[data-open-more]'), 'More');
    assert.equal(row.querySelector('[data-open-more]'), row.lastElementChild, 'More is last');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.say_it.decide_in_place', id: 'v6875.gate4.decide_opens_choices_in_place_and_header_lost_accept_despite_warning', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell DecideInPlace ← hubCommands.repairAgain / acceptAnyway; HubThreadView DecisionCard' }, async () => {
  const paused = job('Chess repair', {
    status: 'stopped', consentAt: 1, startedAt: 1,
    tasks: [
      task('A', { title: 'Build board', status: 'done', startedAt: 1, finishedAt: 2, estimateUsd: 0.05, checkResults: checks(2, 6), verification: 'failed', producedFiles: ['index.html'] }),
      task('A-r1', { title: 'Repair board', status: 'review', repairOfTaskId: 'A', repairRootTaskId: 'A', startedAt: 3, finishedAt: 4, checkResults: checks(3, 5), verification: 'failed', producedFiles: ['index.html'] } as never),
    ],
  });
  const m = await mount([paused]);
  try {
    const row = m.host.querySelector('[data-job-sticky-header] [data-primary-row]')!;
    assert.equal(row.querySelector('[data-decide-choices]'), null, 'closed until you press Decide');
    await click(row.querySelector('[data-decide]'));
    const choices = row.querySelector('[data-decide-choices]')!;
    assert.ok(choices, 'the choices open on the sticky row');
    assert.match(choices.querySelector('[data-decision="repair"]')!.textContent!, /^Repair again · est \$\d/);
    assert.equal(choices.querySelector('[data-decision="accept-anyway"]')!.textContent, 'Accept anyway');
    /* v6.8.8.5 session 3 (Gate U): the row is buttons only; the sentence is in the "Needs you" pill's popover. */
    assert.match(m.host.querySelector('[data-job-sticky-header] [data-need-popover] [data-need-sentence]')!.textContent!, /5 of 8 checks failed after 1 repair/);
    const card = m.host.querySelector('[data-decision-card]')!;
    assert.deepEqual([...card.querySelectorAll('[data-decision]')].map(b => b.getAttribute('data-decision')).slice(0, 2), ['repair', 'accept-anyway'], 'the thread\'s card keeps the same choices');
    assert.doesNotMatch(m.host.textContent!, /Accept despite warning/, 'it left the artifact header');
    await click(choices.querySelector('[data-decision="accept-anyway"]'));
    assert.equal(J(paused.id).tasks.find(t => t.id === 'A-r1')!.status, 'done', 'Accept anyway went through hubCommands');
    assert.equal(m.host.querySelector('[data-decide-choices]'), null);
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.say_it.brief_box', id: 'v6875.gate4.new_job_opens_one_box_and_start_plans', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt BriefBox → hubCommands.start(brief) → planJob; HubSayIt PlanReply' }, async () => {
  const prompts: string[] = [];
  const engine = {
    onSpend: () => {}, getConnections: () => CONNECTIONS,
    runTurn: async (a: Parameters<HubEngineDeps['runTurn']>[0]) => {
      const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done';
      if (/Produce a plan as JSON ONLY/.test(user)) { prompts.push(user); reply = JSON.stringify({ tasks: [{ title: 'Write the note', detail: 'A short welcome note.', role: /Role ids on this crew|\[(r_[^\]]+)\] — GPT/.exec(user)?.[1] ?? 'writer', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note welcomes the reader.', evidenceKind: 'content', verification: 'Read it.', required: true, mechanism: 'reviewer', covers: [1, 2] }] }); }
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  };
  const m = await mount([plannedJob('Existing')], engine);
  try {
    await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
    const box = m.host.querySelector('[data-brief-box]')!;
    assert.ok(box, '＋ New job opens one box');
    assert.match(box.textContent!, /What do you want\?/);
    assert.equal(getJobs().length, 1, 'nothing is created until Start');
    assert.equal((box.querySelector('[data-brief-start]') as HTMLButtonElement).disabled, true, 'Start waits for words');
    assert.ok(box.querySelector('[data-brief-by-hand]'), 'the old composer stays reachable as "Set it up by hand"');
    assert.match(box.querySelector('[data-brief-crew]')!.textContent!, /Claude leads, GPT builds/);
    await type(box.querySelector('[data-brief-ask]'), 'Write me a short welcome note.');
    await type(box.querySelector('[data-brief-acceptance]'), 'It fits on one line');
    await click(box.querySelector('[data-brief-start]'));
    await until(() => getJobs().length === 2 && getJobs()[1].status === 'planned', 'the job was created and planned');
    await settle(60);
    const made = getJobs()[1];
    assert.deepEqual([made.brief!.ask, made.brief!.acceptance], ['Write me a short welcome note.', ['It fits on one line']]);
    assert.equal(m.host.querySelector('[data-brief-box]'), null);
    assert.equal(document.querySelector('[data-job-progress]'), null, 'a small job shows no stage strip');
    const reply = m.host.querySelector('[data-plan-reply]')!;
    assert.equal(reply.getAttribute('data-plan-reply'), 'small');
    assert.match(reply.querySelector('[data-plan-tasks]')!.textContent!, /Write the note/);
    assert.match(reply.querySelector('[data-plan-cost]')!.textContent!, /^Cost: est \$/);
    assert.match(reply.querySelector('[data-crew-line]')!.textContent!, /^Claude leads, GPT builds · change$/);
    assert.equal(reply.querySelector('[data-plan-check]')!.getAttribute('data-plan-check'), 'pass');
    assert.match(reply.querySelector('[data-plan-check-line="brief"]')!.textContent!, /Every line of your brief is covered/);
    assert.equal(reply.querySelectorAll('[data-plan-go]').length, 1, 'one Go in the reply');
    await click(reply.querySelector('[data-crew-change]'));
    assert.ok(document.querySelector('[data-team-sheet]'), '"change" opens the Team editor as a sheet');
    await click(document.querySelector('.hub-sheet-x'));
    await click(m.host.querySelector('[data-plan-reply] [data-plan-go]'));
    await until(() => !!J(made.id).consentAt, 'one Go approved the plan');
    await until(() => !isJobBusy(made.id) && J(made.id).tasks[0].status !== 'todo', 'the approved run finished before the next case replaces the jobs'); await settle(60);
    await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
    await click(m.host.querySelector('[data-brief-by-hand]'));
    assert.ok(getJobs().some(j => j.name === 'Untitled job'), '"Set it up by hand" starts the older draft');
    assert.ok(document.querySelector('[data-draft-compose]'), 'and shows the composer');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.say_it.questions_on_screen', id: 'v6875.gate4.lead_questions_appear_in_the_thread_and_answers_continue_planning', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubThreadView Entry (question → Answer) → hubCommands.answer → hubBrief.answerBriefQuestion → planJob' }, async () => {
  let turn = 0;
  const engine = {
    onSpend: () => {}, getConnections: () => CONNECTIONS,
    runTurn: async (a: Parameters<HubEngineDeps['runTurn']>[0]) => {
      const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done';
      if (/Produce a plan as JSON ONLY/.test(user)) reply = turn++ === 0 ? JSON.stringify({ questions: ['Formal or friendly?', 'How long?'] })
        : JSON.stringify({ tasks: [{ title: 'Write the note', detail: 'Friendly, short.', role: /\[(r_[^\]]+)\] — GPT/.exec(user)?.[1] ?? 'writer', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note is friendly and short.', evidenceKind: 'content', verification: 'Read it.', required: true, mechanism: 'reviewer', covers: [1] }] });
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  };
  const m = await mount([plannedJob('Existing')], engine);
  try {
    await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
    await type(m.host.querySelector('[data-brief-ask]'), 'Write me a welcome note.');
    await click(m.host.querySelector('[data-brief-start]'));
    await until(() => (getJobs()[1]?.brief?.questions.length ?? 0) === 2, 'the Lead asked two questions');
    await settle(60);
    const made = () => getJobs()[1];
    assert.equal(document.querySelector('[data-draft-compose]'), null, 'the job stays in its conversation, not the hand set-up');
    const waiting = () => [...m.host.querySelectorAll('[data-thread-entry="question"][data-entry-status="waiting"]')];
    assert.deepEqual(waiting().map(q => q.querySelector('.hub-thread-text')!.textContent), ['Formal or friendly?', 'How long?'], 'the questions appear in the thread');
    assert.ok(waiting()[0].querySelector('.is-next'), 'the first Answer is the one next step');
    assert.match(m.host.querySelector('[data-job-sticky-header] [data-need-mine]')!.textContent!, /2 questions waiting/);
    await type(waiting()[0].querySelector('textarea'), 'Friendly.');
    await click(waiting()[0].querySelector('[data-thread-answer-send]'));
    assert.equal(waiting().length, 1); assert.equal(made().tasks.length, 0, 'planning waits for the second answer');
    await type(waiting()[0].querySelector('textarea'), 'Two sentences.');
    await click(waiting()[0].querySelector('[data-thread-answer-send]'));
    await until(() => made().status === 'planned', 'planning continued with the answers');
    await settle(60);
    assert.ok(made().goal.includes('Asked “Formal or friendly?”: Friendly.'));
    assert.ok(m.host.querySelector('[data-plan-reply] [data-plan-go]'), 'the plan arrives as one reply with one Go');
    assert.equal(m.host.querySelector('[data-plan-check]')!.getAttribute('data-plan-check'), 'pass');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.say_it.size_on_screen', id: 'v6875.gate4.small_no_strip_medium_board_link_code_job_full_stages', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace StageStrip ← hubNextStep.showStageStrip ← hubSize; HubSayIt PlanReply' }, async () => {
  const small = plannedJob('Small job');
  const medium = plannedJob('Medium job', { tasks: ['A', 'B', 'C', 'D'].map((id, i) => task(id, { order: i, estimateUsd: 0.05, ...(i === 3 ? { checks: [{ kind: 'acceptance' as const }] } : {}) })) });
  const code = plannedJob('Code job', { codeJob: { mode: 'fix' } as never });
  const missing = plannedJob('Missing line', { brief: { ask: 'Make a small page.', acceptance: ['It has a blue button'], questions: [], coverage: [{ line: 1, criteria: ['c1'] }] } });
  const m = await mount([small, medium, code, missing]);
  try {
    await select(m, 'Small job');
    assert.equal(document.querySelector('[data-job-progress]'), null, 'small: no stage strip');
    assert.equal(m.host.querySelector('[data-plan-reply]')!.getAttribute('data-plan-reply'), 'small');
    assert.equal(m.host.querySelector('[data-plan-board]'), null);
    await select(m, 'Medium job');
    assert.equal(document.querySelector('[data-job-progress]'), null, 'medium: no stage strip either');
    const reply = m.host.querySelector('[data-plan-reply]')!;
    assert.equal(reply.getAttribute('data-plan-reply'), 'medium');
    assert.ok(reply.querySelector('[data-plan-expand]'), 'the plan card is expandable');
    await click(reply.querySelector('[data-plan-board]'));
    assert.equal(m.host.querySelector('[role="tablist"] [aria-selected="true"]')!.textContent!.trim(), 'Board', 'the Board is one click away');
    await select(m, 'Code job');
    assert.ok(document.querySelector('[data-job-progress]'), 'a code job shows the full stages');
    assert.equal(m.host.querySelector('[data-plan-reply]'), null, 'and keeps its existing plan review');
    await select(m, 'Missing line');
    const blocked = m.host.querySelector('[data-plan-reply]')!;
    assert.equal(blocked.querySelector('[data-plan-check]')!.getAttribute('data-plan-check'), 'fail');
    assert.match(blocked.querySelector('[data-plan-check-line="brief"]')!.textContent!, /1 line of your brief is not covered by any success criterion\.Line 2: “It has a blue button”/, 'the missing line is named');
    assert.equal((blocked.querySelector('[data-plan-go]') as HTMLButtonElement).disabled, true, 'Go is blocked');
    assert.equal((m.host.querySelector('[data-primary-row] [data-primary-action="go"]') as HTMLButtonElement).disabled, true, 'on the sticky row too');
    assert.ok(blocked.querySelector('[data-plan-fix]'), '"Ask the Lead to fix it" is offered');
  } finally { await m.close(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 4 · say it on screen: one sticky row, the brief box, the plan as one reply, sizes, Team as a sheet, Decide in place · $0');

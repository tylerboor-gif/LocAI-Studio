// v6.8.8.5 session 5 (X6, from Ty's GPT-6.2 Sol and Astra job, job_mx9fic89_l0dw): a repository writing task is estimated on the calls writing tasks really make.
// Cause: the Hub showed $0.61 and $0.62 for the job's two Opus 5.5 writing tasks; they cost $2.04 and at least $1.17. The estimate took the calls a task makes
// from the files its text names (at least three: one turn), while a writing task on Ty's Mac makes 30 to 66 calls over three to eight turns, each re-sending the
// turn so far. Now: `observedWriterCalls` (median calls of the finished, non-repair writing tasks of repository jobs), `estimatedTaskCalls` (a writing task in a
// repository job: the larger of the named-file calls and the observed calls, or three full turns with no history; any other task: the named-file calls), and
// jobEstimateDetail uses them. Sizes only from Ty's export (task detail 966 and 1,026 characters, 30 logged calls a task, 8 calls a turn); no prompt or content is
// copied here. The export does not carry the job's goal, so the goal below is an assumed 1,200 characters. $0: no provider, no network, fixed times.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, newJob, jobEstimateDetail, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { observedWriterCalls, estimatedTaskCalls, callsMade, taskToolPlan, jobLimits, WRITER_DEFAULT_TURNS } from '../../src/utils/hubJobLimits';
import { role } from '../support/fixtures';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = 'production-behavior' as const;
const AT = 1796416097571; // the export's first writer turn
const SOL_DETAIL = 966, SOL_GOAL = 1_200, SOL_TITLE = 'a title of about 21 chars'.slice(0, 21);
/** A task text of a given size that names no file, as Ty's Sol task's size and no more (its words are not copied). */
const textOf = (n: number) => 'x'.repeat(n);
const task = (id: string, over: Record<string, unknown> = {}) => ({ id, title: SOL_TITLE, detail: textOf(SOL_DETAIL), roleId: 'writer', status: 'todo', dependsOn: [], order: 0, attempts: [], ...over });
const crew = () => [role('lead', 'gpt', 'gpt-6.1-terra', { kind: 'lead', canWrite: false }), role('writer', 'anthropic', 'claude-opus-5-5'), role('checker', 'gemini', 'gemini-3.8-flash', { canWrite: false })];
function repoJob(id: string, tasks: unknown[], over: Partial<HubJob> = {}): HubJob {
  const j = newJob('Integrate a model', '', textOf(SOL_GOAL), { output: 'job', jobCeilingUsd: 8 } as never);
  j.id = id; j.roles = crew(); j.tasks = tasks as never;
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: AT, baseFingerprint: 'f', files: 3, label: 'self' } } as never;
  return { ...j, ...over };
}
const finished = (id: string, calls: number, over: Record<string, unknown> = {}) => task(id, { status: 'done', startedAt: AT, finishedAt: AT + 1000, toolLog: Array.from({ length: Math.min(calls, 30) }, (_, i) => ({ name: 'workspace_read', i })), writerTurns: [{ at: AT, tools: Array.from({ length: calls }, () => ({ name: 'workspace_read' })) }], ...over });
const usdOf = (j: HubJob, taskId: string) => { const e = jobEstimateDetail(j).byTask[taskId]; assert.equal(e.kind, 'exact-estimate', JSON.stringify(e)); return (e as { estimatedUsd: number }).estimatedUsd; };

proves({ claim: undefined as never, id: 'v6885.s5.est.callsMade_is_the_most_of_the_full_list_the_turn_tools_and_the_kept_log', evidence: E, sourceRef: 'hubJobLimits.callsMade' }, () => {
  assert.equal(callsMade({}), 0);
  assert.equal(callsMade({ toolLog: Array(30).fill(0) }), 30, 'the log, kept to 30');
  assert.equal(callsMade({ toolLog: Array(30).fill(0), writerTurns: [{ tools: Array(40).fill(0) }, { tools: Array(26).fill(0) }] }), 66, 'the per-turn tool lists sum past the kept log: 66, as Neon\'s task made');
  assert.equal(callsMade({ toolLog: Array(30).fill(0), turnCarry: { calls: Array(42).fill(0) } }), 42, 'the carried call list where it is longer');
  assert.equal(callsMade({ writerTurns: [{}] }), 0);
});

proves({ claim: undefined as never, id: 'v6885.s5.est.observedWriterCalls_is_the_median_of_finished_non_repair_writer_tasks_of_repository_jobs', evidence: E, sourceRef: 'hubJobLimits.observedWriterCalls' }, () => {
  assert.equal(observedWriterCalls([]), null, 'no jobs, no history');
  const w = (id: string, tasks: unknown[], codeJob = true) => ({ ...repoJob(id, tasks), ...(codeJob ? {} : { codeJob: undefined }) });
  /* nothing finished, only repairs, only read-only seats, a job with no repository: no history */
  assert.equal(observedWriterCalls([w('a', [task('t1')]), w('b', [finished('t2', 40, { repairOfTaskId: 't1' })]), w('c', [finished('t3', 40, { roleId: 'checker' })]), w('d', [finished('t4', 40)], false)]), null);
  assert.equal(observedWriterCalls([w('e', [finished('t5', 0, { toolLog: [] , writerTurns: [] })])]), null, 'a task with no calls recorded is not a sample');
  /* the median of the samples, across jobs; an even count takes the lower middle */
  assert.deepEqual(observedWriterCalls([w('f', [finished('a1', 66), finished('a2', 30)]), w('g', [finished('a3', 42)])]), { calls: 42, samples: 3 });
  assert.deepEqual(observedWriterCalls([w('h', [finished('b1', 30), finished('b2', 66)])]), { calls: 30, samples: 2 }, 'lower middle of two');
  /* a task that is not done is not a sample, nor is a doing task with calls */
  assert.equal(observedWriterCalls([w('i', [finished('c1', 50, { status: 'doing' })])]), null);
  /* a seat that cannot write in this job is not a writer even if the role id matches */
  const j = w('k', [finished('d1', 50)]); j.roles = j.roles.map(r => r.id === 'writer' ? { ...r, canWrite: false } : r);
  assert.equal(observedWriterCalls([j]), null);
});

proves({ claim: undefined as never, id: 'v6885.s5.est.estimatedTaskCalls_a_repository_writer_is_on_the_observed_basis_anything_else_on_its_named_files', evidence: E, sourceRef: 'hubJobLimits.estimatedTaskCalls / taskToolPlan' }, () => {
  const t = { title: SOL_TITLE, detail: textOf(SOL_DETAIL) };
  const named = taskToolPlan(t, true).calls, perTurn = jobLimits({ settings: {} } as never).toolCallsPerTurn;
  assert.ok(perTurn > 0);
  /* a writer in a repository job with no history: three full turns, never below the named files' calls */
  assert.equal(estimatedTaskCalls(t, true, true, perTurn, null), Math.max(named, WRITER_DEFAULT_TURNS * perTurn));
  assert.ok(estimatedTaskCalls(t, true, true, perTurn, null) > named, 'well above what the text\'s named files need');
  /* with history: the observed calls (66 here), and never below the named files */
  assert.equal(estimatedTaskCalls(t, true, true, perTurn, { calls: 66 }), 66);
  assert.equal(estimatedTaskCalls(t, true, true, perTurn, { calls: 1 }), named, 'a tiny history does not go under the named files');
  /* a read-only seat, or a job with no repository: the named files, history or not */
  assert.equal(estimatedTaskCalls(t, false, true, perTurn, { calls: 66 }), taskToolPlan(t, false).calls);
  assert.equal(estimatedTaskCalls(t, true, false, perTurn, { calls: 66 }), named);
  assert.equal(estimatedTaskCalls(t, false, false, perTurn, null), taskToolPlan(t, false).calls);
});

proves({ claim: undefined as never, id: 'v6885.s5.est.a_repository_writing_task_on_opus_5_5_is_estimated_well_above_the_old_figure_and_history_raises_it', evidence: E, sourceRef: 'hub.jobEstimateDetail ← estimatedTaskCalls / observedWriterCalls (Ty\'s Sol task sizes)' }, () => {
  /* Ty's job: two writing tasks on Opus 5.5 of 966 and 1,026 characters; the task before the first costs nothing here. The old figure was $0.61 for a task that cost $2.04. */
  const mine = () => repoJob('job_sol_like', [task('t_w0'), task('t_w1', { detail: textOf(1_026), dependsOn: ['t_w0'] })]);
  setJobs([]);
  const j = mine();
  const none = usdOf(j, 't_w0'), noneSecond = usdOf(j, 't_w1');
  assert.ok(none >= 1.0, `a repository writing task on Opus 5.5 with no history is estimated at $${none.toFixed(2)}: at least $1.00 (the old figure was $0.61; it cost $2.04)`);
  assert.ok(Number.isFinite(none) && none < 12, `and not absurdly: $${none.toFixed(2)}`);
  /* the same task read-only, or in a job with no repository, stays on the named files and is well below */
  const reader = repoJob('job_reader', [task('t_r', { roleId: 'checker' })]);
  assert.ok(usdOf(reader, 't_r') < none, 'a read-only seat is not put on the writer basis');
  const noRepo = repoJob('job_norepo', [task('t_n')], { codeJob: undefined });
  assert.ok(usdOf(noRepo, 't_n') < none / 2, `a job with no repository is not either: $${usdOf(noRepo, 't_n').toFixed(2)} against $${none.toFixed(2)}`);
  /* a history of finished writing tasks that made 66 calls raises it further */
  setJobs([repoJob('job_history', [finished('h1', 66), finished('h2', 66)])]);
  const withHistory = usdOf(mine(), 't_w0');
  assert.ok(withHistory > none, `history of 66-call writing tasks raises it: $${withHistory.toFixed(2)} against $${none.toFixed(2)}`);
  assert.ok(withHistory >= 1.0);
  /* this job's own finished tasks are not its history (they are the work already done, priced as spent) */
  const self = mine(); self.tasks = [finished('t_w0', 66), ...self.tasks.slice(1)]; setJobs([self]);
  assert.equal(usdOf(self, 't_w1'), noneSecond, 'only other jobs\' tasks make the history');
  /* a history of short tasks (12 calls) does not take the figure under the named files' floor */
  setJobs([repoJob('job_short', [finished('s1', 12)])]);
  assert.ok(usdOf(mine(), 't_w0') <= none, 'a shorter history never raises it');
  setJobs([]);
});

finishEvidenceSuite('v6885-s5-estimate-basis');

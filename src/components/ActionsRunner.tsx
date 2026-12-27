// ── ActionsRunner.tsx (v6.8.8.12 session 2B, Gate B; Ty 12-23) — Test Bench › GitHub Actions ──
// Start a workflow on a branch, and watch a run as jobs and steps in place of a half-hour wall of log. Everything goes through the
// launcher (utils/githubClient.ts → /github/actions/*): it holds the token, reads this Mac's workflow files and allows six things.
// v6.8.8.12 session 3 (B2): while the page is in front it keeps watching: every five seconds while something is queued or running, every
// twenty when nothing is, so a run pushed from anywhere shows by itself; behind another tab or page it asks nothing. The run he
// watches is a stage of its own: what it is, how far, how long, the step going right now, and only the steps that are this
// workflow's own (GitHub's setting up and tidying fold into one line).
// v6.9 session 3 (B3): a going run's bar goes by time: how long runs like it worked before (the launcher measures those), of its size once
// the run has said how many test files it runs. With nothing to go by it counts steps, as before. A wait for a machine is told apart.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GITHUB_REPOSITORY, cancelActionsRun, listActionsRuns, listActionsWorkflows, readActionsBenchmarks, readActionsJobs, readActionsLogTail, readActionsPlan, startActionsWorkflow, type ActionsJob, type ActionsRun, type ActionsStep, type ActionsWorkflow, type RunBenchmark, type RunPlan, type WorkflowInput } from '../utils/githubClient';
import { activeJobMs, agoWord, clockWord, estimateRunDuration, filesWord, isLive, lasted, leftWords, liveBarProgress, lookOf, missingInput, progressOf, queuedWaitMs, runMs, runProgress, shortTitle, spanMs, stageSteps, startingInputs, stepTitle, typicalWords, wordOf, type RunLook } from '../utils/actionsRuns';
import { branchFor, branchOptions, shortSha } from '../utils/repositoryBranches';
import { useRepositoryBranches } from './BranchSelect';
import { Badge, Button, ButtonRow, ChipFilter, Disclosure, Field, Select, Surface, SurfaceHead, Toggle } from './ui';

/** The one workflow that says how large it is (scripts/ci-plan-size.mjs). */
const SIZED_WORKFLOW = 'sandbox-ci.yml';
export const POLL_MS = 5000;
/** And while nothing is going: a run started elsewhere shows within this long. */
export const IDLE_POLL_MS = 20_000;
/** A started run shows on GitHub a few seconds later; until then the list is asked again, at most this long. */
export const STARTED_WAIT_MS = 60_000;
const sayError = (e: unknown) => (e instanceof Error && e.message ? e.message : 'GitHub did not answer.');
const EVENT_WORD: Readonly<Record<string, string>> = { push: 'from a push', workflow_dispatch: 'started by hand', pull_request: 'from a pull request', schedule: 'on its schedule' };
const MARK = { running: '●', queued: '○', passed: '✓', failed: '✕', stopped: '–', 'needs-you': '!' } as const;

/** The time, once a second while `on`: only what counts seconds is drawn again. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [on]);
  return now;
}
/** `worked`: how long its jobs worked, once the launcher has measured it; until then, from its start to its end. */
function RunTime({ run, live, worked }: { run: ActionsRun; live: boolean; worked?: number }) { const now = useNow(live), ms = (!isLive(run) && worked) || runMs(run, now); return <span className="gha-time" data-run-time>{ms === null ? '' : lasted(ms)}</span>; }

function InputField({ input, value, onChange }: { input: WorkflowInput; value: string; onChange: (v: string) => void }) {
  const label = `${input.name}${input.required ? ' (needed)' : ''}`;
  return (
    <div className="gha-input" data-workflow-input={input.name}>
      {input.type === 'boolean' ? <Toggle label={input.name} showLabel checked={value === 'true'} onChange={v => onChange(String(v))} />
        : <><span className="gha-label">{label}</span>{input.type === 'choice' ? <Select label={input.name} portal width="full" value={value} options={(input.options ?? []).map(o => ({ value: o, label: o }))} onChange={onChange} />
          : <Field aria-label={label} width="full" type={input.type === 'number' ? 'number' : 'text'} spellCheck={false} value={value} placeholder={input.required ? '' : 'Optional'} onChange={e => onChange(e.target.value)} />}</>}
      {input.description && <p className="ui-note">{input.description}</p>}
    </div>
  );
}

function LaunchBar({ workflows, onStarted }: { workflows: ActionsWorkflow[]; onStarted: (workflow: string) => void }) {
  const [everything, setEverything] = useState(false), [file, setFile] = useState('sandbox-ci.yml'), [chosenBranch, setChosenBranch] = useState<string | null>(null), [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const branches = useRepositoryBranches('self'), branch = branchFor(branches.list, chosenBranch);
  const shown = workflows.filter(w => everything || (w.dispatch && !w.blocked)), can = shown.filter(w => !w.blocked), workflow = can.find(w => w.file === file) ?? can[0];
  const values = { ...startingInputs(workflow, branch?.sha ?? null), ...typed };
  const missing = missingInput(workflow, values), why = !workflow ? 'No workflow was found in this folder.' : !workflow.dispatch ? 'This one starts by itself; it has no way to be started by hand.' : workflow.off ? 'It is switched off on GitHub.' : !branch ? 'Choose a branch.' : !branch.github ? `${branch.name} is not on GitHub yet. Publish it first.` : missing ? `Fill in “${missing}”.` : '';
  const start = async () => {
    if (!workflow || !branch || why || busy) return;
    setBusy(true); setSaid(null);
    try { const names = new Set(workflow.inputs.map(i => i.name)); await startActionsWorkflow({ workflow: workflow.file, ref: branch.name, inputs: Object.fromEntries(Object.entries(values).filter(([k, v]) => names.has(k) && v.trim())) });
      setSaid({ ok: true, text: `Asked GitHub to run ${shortTitle(workflow.title)} on ${branch.name}. It shows below in a few seconds.` }); onStarted(workflow.file); }
    catch (e) { setSaid({ ok: false, text: sayError(e) }); } finally { setBusy(false); }
  };
  const options = branchOptions(branches.list).map(o => (branches.list.branches.find(b => b.name === o.value)?.github ? o : { ...o, disabled: true }));
  return (
    <Surface className="gha-launch" data-actions-launch>
      <SurfaceHead level={2} title="Run a workflow" help="It runs on GitHub or your CI Mac, on the branch’s last pushed commit." actions={<Toggle label="Show the ones that start by themselves" showLabel checked={everything} onChange={setEverything} data-actions-all />} />
      <div className="gha-launch-row">
        <div className="gha-input"><span className="gha-label">Workflow</span><Select label="Workflow" portal width="full" value={workflow?.file ?? ''} options={shown.map(w => (w.blocked ? { value: w.file, label: shortTitle(w.title), hint: w.blockedReason ?? 'Run it on GitHub only.', disabled: true } : { value: w.file, label: shortTitle(w.title), hint: `${w.file}${w.dispatch ? '' : ' · starts by itself'}${w.off ? ' · off on GitHub' : ''}` }))} onChange={v => { setFile(v); setTyped({}); setSaid(null); }} data-actions-workflow={workflow?.file} /></div>
        <div className="gha-input"><span className="gha-label">Branch</span><Select label="Branch" portal width="full" disabled={branches.loading} value={branch?.name ?? ''} options={options} onChange={v => { setChosenBranch(v); setSaid(null); }} data-actions-branch={branch?.name} /></div>
        <Button variant="primary" data-actions-run disabled={!!why || busy} title={why || 'Asks GitHub to start it now. It uses your CI Mac or your GitHub Actions minutes, not a model.'} onClick={() => void start()}>{busy ? 'Starting…' : 'Run workflow'}</Button>
      </div>
      {workflow && workflow.inputs.length > 0 && <div className="gha-inputs" data-actions-inputs>{workflow.inputs.map(i => <InputField key={`${workflow.file}:${i.name}`} input={i} value={values[i.name] ?? ''} onChange={v => setTyped(t => ({ ...t, [i.name]: v }))} />)}</div>}
      {said ? <p className={said.ok ? 'ui-note' : 'ui-alert'} role={said.ok ? 'status' : 'alert'} data-actions-said={said.ok ? 'started' : 'refused'}>{said.text}</p> : why && workflow?.dispatch !== undefined && <p className="ui-note" data-actions-why>{why}</p>}
    </Surface>
  );
}

/* ── v6.8.8.12 session 3 (B2; Ty 12-23): the run he watches, as a live monitor ── */
const toneOf = (look: RunLook) => (look === 'failed' ? 'bad' : look === 'passed' ? 'good' : look === 'needs-you' ? 'warn' : 'neutral');
function StepClock({ step }: { step: ActionsStep }) { const now = useNow(isLive(step)), ms = spanMs(step, now); return <span className="gha-clock" data-step-clock>{ms === null ? '' : clockWord(ms)}</span>; }
/** The end of a job's log, read when shown. GitHub hands a log out only once its job has ended, so for a job still going it says that. */
function LogTail({ job, live = false }: { job: string; live?: boolean }) {
  const [state, setState] = useState<{ lines?: string[]; error?: string }>({}), [ask, setAsk] = useState(0);
  useEffect(() => { const stop = new AbortController(); readActionsLogTail(job, stop.signal).then(r => { if (!stop.signal.aborted) setState({ lines: r.lines }); }, e => { if (!stop.signal.aborted) setState({ error: sayError(e) }); }); return () => stop.abort(); }, [job, ask]);
  const again = live && <Button size="sm" variant="quiet" data-log-again onClick={() => setAsk(n => n + 1)}>Look again</Button>;
  if (state.error) return live ? <p className="ui-note" role="status" data-log-not-yet>GitHub gives a job’s log out only when the job has ended. The steps here are live. {again}</p> : <p className="ui-alert" role="alert">{state.error}</p>;
  if (!state.lines) return <p className="ui-note" role="status">Reading the log…</p>;
  return state.lines.length ? <><pre className="gha-log" data-log-tail tabIndex={0} aria-label={live ? 'The last lines so far' : 'The last lines before it failed'}>{state.lines.join('\n')}</pre>{again}</> : <p className="ui-note">The log is empty. {again}</p>;
}
/** The step going right now, on its own, with its clock. */
function RunningNow({ job, step }: { job: ActionsJob; step: ActionsStep }) {
  return (
    <div className="gha-now" data-running-now={step.number} title={step.name}>
      <span className="gha-ring" aria-hidden />
      <div className="gha-now-what"><span className="gha-now-kicker">Running now · {job.name}</span><strong>{stepTitle(step.name)}</strong></div>
      <StepClock step={step} />
      <Disclosure lazy className="gha-now-tail" title="Peek live tail" data-live-tail><LogTail job={job.id} live /></Disclosure>
    </div>
  );
}
function StepRow({ step, longest, now }: { step: ActionsStep; longest: number; now: number }) {
  const look = lookOf(step), ms = spanMs(step, now), waits = look === 'queued';
  return (
    <li className={`gha-row is-${look}`} data-step-look={look} title={`${step.name}: ${wordOf(step).toLowerCase()}${ms === null ? '' : `, ${lasted(ms)}`}`}>
      <span className="gha-row-mark" aria-hidden>{MARK[look]}</span>
      <span className="gha-row-name">{stepTitle(step.name)}<span className="nm-sr"> ({wordOf(step)})</span></span>
      <span className="gha-row-bar" aria-hidden><span style={{ width: ms === null || waits ? 0 : `${Math.max(1.5, (ms / Math.max(longest, 1)) * 100)}%` }} /></span>
      <span className="gha-time">{ms === null ? (step.conclusion === 'skipped' ? 'skipped' : '') : clockWord(ms)}</span>
    </li>
  );
}
function JobBoard({ job, openTail }: { job: ActionsJob; /** the first job that failed: its log's end is shown at once */ openTail: boolean }) {
  const look = lookOf(job), now = useNow(isLive(job)), ms = spanMs(job, now), { real, around } = stageSteps(job.steps), { done, total } = progressOf({ ...job, steps: real });
  const longest = Math.max(0, ...real.map(s => spanMs(s, now) ?? 0));
  return (
    <Surface level={2} as="article" className={`gha-job is-${look}`} data-actions-job={job.id} data-look={look}>
      <div className="gha-job-head"><strong>{job.name}</strong><Badge tone={toneOf(look)}>{wordOf(job)}</Badge><span className="gha-time">{total > 0 ? `${done} of ${total} steps` : ''}{ms === null ? '' : `${total > 0 ? ' · ' : ''}${lasted(ms)}`}</span></div>
      {look === 'failed' && <Disclosure lazy defaultOpen={openTail} className="gha-tail" title="Show failed log tail" data-actions-tail><LogTail job={job.id} /></Disclosure>}
      {real.length > 0 ? <ol className="gha-rows">{real.map(s => <StepRow key={s.number} step={s} longest={longest} now={now} />)}</ol> : <p className="ui-note">{isLive(job) ? (job.steps.length ? 'Setting up.' : 'Waiting for a machine to take it.') : 'GitHub lists no steps for it.'}</p>}
      {around.length > 0 && <Disclosure lazy className="gha-around" title={`Setup & cleanup (${around.length})`} data-actions-around={around.length}><ol className="gha-rows">{around.map(s => <StepRow key={s.number} step={s} longest={longest} now={now} />)}</ol></Disclosure>}
    </Surface>
  );
}

function RunBoard({ run, title, jobs, error, benchmarks, plan, onRefresh, onCancelled }: { run: ActionsRun; title: string; jobs: ActionsJob[] | null; error: string; benchmarks: readonly RunBenchmark[]; plan: RunPlan | null; onRefresh: () => void; onCancelled: () => void }) {
  const live = isLive(run), look = lookOf(run), [asked, setAsked] = useState(''), [problem, setProblem] = useState(''), now = useNow(live);
  /* The big clock is the time it worked. What it waited for a machine is said beside it, and only a run whose jobs cannot be read falls back to the whole. */
  const active = jobs ? activeJobMs(jobs, now) : null, waited = jobs ? queuedWaitMs(run, jobs, now) : null, ms = active ?? (error || (jobs && !live) ? runMs(run, now) : null);
  const past = live ? undefined : benchmarks.find(b => b.id === run.id && b.attempt === run.attempt), files = live ? plan?.files ?? null : past?.files ?? null;
  const estimate = useMemo(() => (live ? estimateRunDuration(run, benchmarks, plan?.files ?? null, plan?.focus ?? (run.event === 'push' ? false : null)) : null), [live, run, benchmarks, plan]);
  const cancel = async () => { setAsked(run.id); setProblem(''); try { await cancelActionsRun(run.id); onCancelled(); } catch (e) { setAsked(''); setProblem(sayError(e)); } };
  const { done, total } = runProgress(jobs ?? []), timed = estimate && active !== null ? liveBarProgress(active, estimate) : null, left = timed ? leftWords(active!, estimate!) : '';
  const part = look === 'passed' ? 100 : timed ? timed.percent : total ? Math.round((done / total) * 100) : 0;
  const meter = timed ? { 'aria-label': `${title}: time, against runs like it`, 'aria-valuemax': 100, 'aria-valuenow': part, 'aria-valuetext': left } : { 'aria-label': `${title}: steps done`, 'aria-valuemax': total || 1, 'aria-valuenow': look === 'passed' ? total || 1 : done };
  const going = live ? (jobs ?? []).flatMap(j => (isLive(j) ? j.steps.filter(s => s.status === 'in_progress').map(step => ({ job: j, step })) : [])) : [], firstFailed = jobs?.find(j => lookOf(j) === 'failed')?.id;
  return (
    <Surface className={`gha-board is-${look}`} data-actions-board={run.id} data-look={look}>
      <header className="gha-hero" data-actions-hero>
        <span className={`gha-emblem is-${look}`} aria-hidden>{live && look === 'running' ? <span className="gha-ring" /> : MARK[look]}</span>
        <div className="gha-hero-what">
          <h2>{title}</h2>
          <p className="gha-hero-commit" title={run.title}>{run.title}</p>
          <p className="gha-facts"><Badge tone={toneOf(look)} role="status">{wordOf(run)}</Badge><span className="gha-pill" title={run.branch}>{run.branch}</span><code className="gha-pill" title={run.sha}>{shortSha(run.sha)}</code>{run.event && <span>{EVENT_WORD[run.event] ?? run.event}</span>}{run.attempt > 1 && <span>try {run.attempt}</span>}{files !== null && <span className="gha-pill" data-run-files={files}>{filesWord(files)}</span>}{waited !== null && waited > 15_000 && <span className="gha-pill" data-run-waited title="Waiting for a machine is not counted in its time">{active === null && live ? 'waiting' : 'waited'} {lasted(waited)} in queue</span>}</p>
        </div>
        <span className="gha-elapsed" data-run-time title={ms === null ? undefined : live ? 'Working for' : 'It took'}>{ms === null ? '–' : clockWord(ms)}</span>
        <div className={`gha-bar gha-bar--hero${live ? ' is-sweeping' : ''}`} role="progressbar" data-bar={timed ? 'time' : 'steps'} aria-valuemin={0} {...meter}><span style={{ width: `${part}%` }} /></div>
        <div className="gha-hero-foot"><div className="gha-eta">
          {timed && <strong className={timed.over ? 'is-over' : undefined} data-run-left={timed.over ? 'over' : 'within'}>{left}</strong>}
          <span className="ui-note">{total ? `${look === 'passed' ? total : done} of ${total} steps` : jobs ? '' : 'Reading its jobs…'}{!live && active !== null ? `${total ? ' · ' : ''}It took ${clockWord(active)}` : ''}</span>
          {estimate && <span className="ui-note" data-run-typical={estimate.basis}>{typicalWords(estimate)}</span>}</div>
          <ButtonRow>{live && <Button variant="danger" size="sm" data-actions-cancel disabled={asked === run.id} onClick={() => void cancel()}>{asked === run.id ? 'Cancelling…' : 'Cancel run'}</Button>}<Button size="sm" data-actions-refresh onClick={onRefresh}>Refresh</Button>{run.url && <a className="ui-button ui-button--quiet ui-button--sm" href={run.url} target="_blank" rel="noreferrer">On GitHub</a>}</ButtonRow></div>
      </header>
      {problem && <p className="ui-alert" role="alert">{problem}</p>}
      {error && <p className="ui-alert" role="alert">{error}</p>}
      {going.map(g => <RunningNow key={`${g.job.id}:${g.step.number}`} job={g.job} step={g.step} />)}
      {jobs && !jobs.length && <p className="ui-note">No job has started yet.</p>}
      {jobs?.map(j => <JobBoard key={j.id} job={j} openTail={j.id === firstFailed} />)}
    </Surface>
  );
}

type Scope = 'all' | 'branch' | 'live';
const NONE: readonly RunBenchmark[] = [];
export function ActionsRunner({ active = true, pollMs = POLL_MS, idleMs = IDLE_POLL_MS }: { active?: boolean; pollMs?: number; idleMs?: number }) {
  const [workflows, setWorkflows] = useState<ActionsWorkflow[] | null>(null), [runs, setRuns] = useState<ActionsRun[] | null>(null), [jobs, setJobs] = useState<{ run: string; list: ActionsJob[] | null; error: string }>({ run: '', list: null, error: '' });
  const [problem, setProblem] = useState(''), [picked, setPicked] = useState(''), [scope, setScope] = useState<Scope>('all'), [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  /** A start waiting to show in the list: which workflow, what was there before, and until when it is looked for. */
  const [awaited, setAwaited] = useState<{ workflow: string; known: ReadonlySet<string>; until: number } | null>(null);
  /** What runs of each workflow took before, and what the going run says of its size. Both only add to the page: with neither, it is as it was. */
  const [history, setHistory] = useState<Readonly<Record<string, { runs: RunBenchmark[]; pending: number }>>>({}), [plan, setPlan] = useState<{ run: string; is: RunPlan } | null>(null);
  const checkedOut = useRepositoryBranches('self').list.current;
  const run = runs?.find(r => r.id === picked) ?? runs?.[0], shownRun = run?.id ?? '', wanted = useRef(shownRun);
  useEffect(() => { wanted.current = shownRun; }, [shownRun]);
  useEffect(() => { const seen = () => setHidden(document.hidden); document.addEventListener('visibilitychange', seen); return () => document.removeEventListener('visibilitychange', seen); }, []);

  const readRuns = useCallback(async (signal?: AbortSignal) => { try { const list = await listActionsRuns({ perPage: 25 }, signal); if (!signal?.aborted) { setRuns(list); setProblem(''); } } catch (e) { if (!signal?.aborted) setProblem(sayError(e)); } }, []);
  /* An answer for a run he has since left is dropped. A failed read keeps what is on screen and says so. */
  const readJobs = useCallback(async (id: string, signal?: AbortSignal) => {
    try { const list = await readActionsJobs(id, signal); if (!signal?.aborted && wanted.current === id) setJobs({ run: id, list, error: '' }); }
    catch (e) { if (!signal?.aborted && wanted.current === id) setJobs(was => ({ run: id, list: was.run === id ? was.list : null, error: sayError(e) })); }
  }, []);
  const readPlan = useCallback(async (id: string, signal?: AbortSignal) => { try { const is = await readActionsPlan(id, signal); if (!signal?.aborted && is.files !== null) setPlan({ run: id, is }); } catch { /* it has not said so */ } }, []);
  const seen = active && !hidden;
  useEffect(() => { if (!seen) return; const stop = new AbortController(); void listActionsWorkflows(stop.signal).then(w => { if (!stop.signal.aborted) setWorkflows(w); }, e => { if (!stop.signal.aborted) { setWorkflows(w => w ?? []); setProblem(sayError(e)); } }); void readRuns(stop.signal); return () => stop.abort(); }, [seen, readRuns]);
  /* Read once when a run is picked, and once more when it finishes (its last steps). */
  const runState = `${run?.status}:${run?.conclusion}`;
  useEffect(() => { if (!seen || !shownRun) return; const stop = new AbortController(); void readJobs(shownRun, stop.signal); return () => stop.abort(); }, [seen, shownRun, runState, readJobs]);

  const live = !!runs?.some(isLive) || !!awaited, every = live ? pollMs : idleMs, runLive = !!run && isLive(run);
  /* Asked for the workflow he looks at, again when a run of it has ended, and slowly while the launcher still has some to read. */
  const workflow = run?.workflow ?? '', ended = runs?.find(r => r.workflow === workflow && r.status === 'completed')?.id ?? '', pending = history[workflow]?.pending ?? 0;
  const readHistory = useCallback(async (of: string, signal?: AbortSignal) => { try { const h = await readActionsBenchmarks(of, signal); if (!signal?.aborted) setHistory(was => ({ ...was, [of]: h })); } catch { /* no estimate, then */ } }, []);
  useEffect(() => { if (!seen || !workflow) return; const stop = new AbortController(); void readHistory(workflow, stop.signal); return () => stop.abort(); }, [seen, workflow, ended, readHistory]);
  useEffect(() => { if (!seen || !workflow || !pending) return; const stop = new AbortController(), t = setTimeout(() => void readHistory(workflow, stop.signal), idleMs); return () => { clearTimeout(t); stop.abort(); }; }, [seen, workflow, pending, idleMs, readHistory]);
  const wantsPlan = runLive && workflow === SIZED_WORKFLOW && plan?.run !== shownRun;
  useEffect(() => { if (!seen || !wantsPlan) return; const stop = new AbortController(); void readPlan(shownRun, stop.signal); return () => stop.abort(); }, [seen, wantsPlan, shownRun, readPlan]);
  useEffect(() => {
    if (!seen) return;
    let stop = new AbortController(), t: ReturnType<typeof setTimeout>, on = true;
    const ask = async () => { stop = new AbortController(); await Promise.all([readRuns(stop.signal), ...(runLive && shownRun ? [readJobs(shownRun, stop.signal)] : []), ...(wantsPlan ? [readPlan(shownRun, stop.signal)] : [])]); setAwaited(a => (a && Date.now() > a.until ? null : a)); if (on) t = setTimeout(() => void ask(), every); };
    t = setTimeout(() => void ask(), every);
    return () => { on = false; clearTimeout(t); stop.abort(); };
  }, [seen, runLive, shownRun, every, wantsPlan, readRuns, readJobs, readPlan]);
  /* The run he just started is opened as soon as GitHub lists it. */
  useEffect(() => { const mine = awaited && runs?.find(r => r.workflow === awaited.workflow && r.event === 'workflow_dispatch' && !awaited.known.has(r.id)); if (mine) { setPicked(mine.id); setAwaited(null); } }, [awaited, runs]);

  const titles = useMemo(() => new Map((workflows ?? []).map(w => [w.file, w.title])), [workflows]), titleOf = (r: ActionsRun) => shortTitle(titles.get(r.workflow) ?? (r.name || r.workflow));
  const counts = { all: runs?.length ?? 0, branch: runs?.filter(r => r.branch === checkedOut).length ?? 0, live: runs?.filter(isLive).length ?? 0 };
  const listed = (runs ?? []).filter(r => scope === 'all' || (scope === 'branch' ? r.branch === checkedOut : isLive(r)));
  const now = Date.now();
  return (
    <div className="gha" data-actions-runner data-polling={!seen ? 'no' : live ? 'live' : 'idle'}>
      {workflows ? <LaunchBar workflows={workflows} onStarted={workflow => { setAwaited({ workflow, known: new Set(runs?.map(r => r.id)), until: Date.now() + STARTED_WAIT_MS }); void readRuns(); }} /> : <p className="ui-note" role="status">Reading this folder’s workflows…</p>}
      {problem && <p className="ui-alert" role="alert" data-actions-problem>{problem}</p>}
      <div className="gha-split">
        <Surface className="gha-runs" data-actions-runs>
          <SurfaceHead level={2} title="Recent runs" actions={<><span className={`gha-watch${live ? ' is-live' : ''}`} data-actions-watch={!seen ? 'paused' : live ? 'live' : 'idle'} title={live ? 'Something is queued or running: LocAI asks GitHub again every few seconds.' : 'Nothing is running: LocAI looks for new runs now and then. It stops when you leave this page.'}><span aria-hidden />{!seen ? 'Paused' : `Watching · ${Math.round(every / 1000)} s${live ? ' live' : ''}`}</span><a className="ui-button ui-button--quiet ui-button--sm" href={`https://github.com/${GITHUB_REPOSITORY}/actions`} target="_blank" rel="noreferrer">All on GitHub</a></>} />
          <ChipFilter<Scope> label="Which runs" value={scope} onChange={setScope} chips={[{ id: 'all', label: 'All', count: counts.all }, ...(checkedOut ? [{ id: 'branch' as const, label: 'This branch', count: counts.branch }] : []), { id: 'live', label: 'Going now', count: counts.live }]} />
          {!runs && !problem && <p className="ui-note" role="status">Reading the runs…</p>}
          {runs && !listed.length && <p className="ui-note">{scope === 'live' ? 'Nothing is running now.' : 'No runs here yet.'}</p>}
          <ul className="gha-list">
            {listed.map(r => { const look = lookOf(r); return (
              <li key={r.id} className={`gha-run${r.id === shownRun ? ' is-open' : ''}`} data-actions-run-row={r.id} data-look={look}>
                <button type="button" aria-pressed={r.id === shownRun} title={r.title} onClick={() => setPicked(r.id)}>
                  <span className={`gha-dot is-${look}`} aria-hidden />
                  <span className="gha-run-what"><strong>{titleOf(r)}</strong><span>{r.branch} · <code>{shortSha(r.sha)}</code></span></span>
                  <span className="gha-run-when"><span>{wordOf(r)} <RunTime run={r} live={seen && isLive(r)} worked={history[r.workflow]?.runs.find(b => b.id === r.id && b.attempt === r.attempt)?.jobMs} /></span><span>{agoWord(r.createdAt, now)}</span></span>
                </button>
                {r.url && <a href={r.url} target="_blank" rel="noreferrer" aria-label={`${titleOf(r)} on GitHub`} title="Open on GitHub">↗</a>}
              </li>); })}
          </ul>
        </Surface>
        {run ? <RunBoard key={run.id} run={run} title={titleOf(run)} jobs={jobs.run === run.id ? jobs.list : null} error={jobs.run === run.id ? jobs.error : ''} benchmarks={history[run.workflow]?.runs ?? NONE} plan={plan?.run === run.id ? plan.is : null} onRefresh={() => { void readRuns(); void readJobs(run.id); }} onCancelled={() => { void readRuns(); void readJobs(run.id); }} />
          : <Surface className="gha-board"><p className="ui-note">{runs ? 'Pick a run to see its jobs and steps.' : 'The run you pick shows here, job by job.'}</p></Surface>}
      </div>
    </div>
  );
}

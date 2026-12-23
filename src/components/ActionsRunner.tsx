// ── ActionsRunner.tsx (v6.8.8.12 session 2B, Gate B; Ty 12-23) — Test Bench › GitHub Actions ──
// Start a workflow on a branch, and watch a run as jobs and steps in place of a half-hour wall of log. Everything goes through the
// launcher (utils/githubClient.ts → /github/actions/*): it holds the token, reads this Mac's workflow files and allows six things.
// While something shown is queued or running and the page is in front, it asks every five seconds; else it asks nothing.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GITHUB_REPOSITORY, cancelActionsRun, listActionsRuns, listActionsWorkflows, readActionsJobs, readActionsLogTail, startActionsWorkflow, type ActionsJob, type ActionsRun, type ActionsStep, type ActionsWorkflow, type WorkflowInput } from '../utils/githubClient';
import { agoWord, isLive, lasted, lookOf, missingInput, progressOf, runMs, shortTitle, spanMs, startingInputs, wordOf } from '../utils/actionsRuns';
import { branchFor, branchOptions, shortSha } from '../utils/repositoryBranches';
import { useRepositoryBranches } from './BranchSelect';
import { Badge, Button, ButtonRow, ChipFilter, Disclosure, Field, Select, Surface, SurfaceHead, Toggle } from './ui';

export const POLL_MS = 5000;
/** A started run shows on GitHub a few seconds later; until then the list is asked again, at most this long. */
export const STARTED_WAIT_MS = 60_000;
const sayError = (e: unknown) => (e instanceof Error && e.message ? e.message : 'GitHub did not answer.');
const MARK = { running: '●', queued: '○', passed: '✓', failed: '✕', stopped: '–', 'needs-you': '!' } as const;

/** The time, once a second while `on`: only what counts seconds is drawn again. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [on]);
  return now;
}
function RunTime({ run, live }: { run: ActionsRun; live: boolean }) { const now = useNow(live), ms = runMs(run, now); return <span className="gha-time" data-run-time>{ms === null ? '' : lasted(ms)}</span>; }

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

function StepPill({ step, now }: { step: ActionsStep; now: number }) {
  const look = lookOf(step), ms = spanMs(step, now);
  return <li className={`gha-step is-${look}`} data-step-look={look} title={`${step.name}: ${wordOf(step).toLowerCase()}${ms === null ? '' : `, ${lasted(ms)}`}`}><span aria-hidden>{MARK[look]}</span><span className="gha-step-name">{step.name}</span><span className="nm-sr"> ({wordOf(step)})</span>{ms !== null && ms >= 1000 && <span className="gha-time">{lasted(ms)}</span>}</li>;
}
function LogTail({ job }: { job: string }) {
  const [state, setState] = useState<{ lines?: string[]; error?: string }>({});
  useEffect(() => { const stop = new AbortController(); readActionsLogTail(job, stop.signal).then(r => { if (!stop.signal.aborted) setState({ lines: r.lines }); }, e => { if (!stop.signal.aborted) setState({ error: sayError(e) }); }); return () => stop.abort(); }, [job]);
  if (state.error) return <p className="ui-alert" role="alert">{state.error}</p>;
  if (!state.lines) return <p className="ui-note" role="status">Reading the log…</p>;
  return state.lines.length ? <pre className="gha-log" data-log-tail tabIndex={0} aria-label="The last lines before it failed">{state.lines.join('\n')}</pre> : <p className="ui-note">The log is empty.</p>;
}
function JobBoard({ job }: { job: ActionsJob }) {
  const look = lookOf(job), now = useNow(isLive(job)), { done, total } = progressOf(job), ms = spanMs(job, now);
  return (
    <Surface level={2} as="article" className={`gha-job is-${look}`} data-actions-job={job.id} data-look={look}>
      <div className="gha-job-head"><strong>{job.name}</strong><Badge tone={look === 'failed' ? 'bad' : look === 'passed' ? 'good' : look === 'needs-you' ? 'warn' : 'neutral'}>{wordOf(job)}</Badge><span className="gha-time">{total > 0 ? `${done} of ${total} steps` : ''}{ms === null ? '' : `${total > 0 ? ' · ' : ''}${lasted(ms)}`}</span></div>
      <div className="gha-bar" role="progressbar" aria-label={`${job.name}: steps done`} aria-valuemin={0} aria-valuemax={total || 1} aria-valuenow={done}><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
      {total > 0 ? <ol className="gha-steps">{job.steps.map(s => <StepPill key={s.number} step={s} now={now} />)}</ol> : <p className="ui-note">{isLive(job) ? 'Waiting for a machine to take it.' : 'GitHub lists no steps for it.'}</p>}
      {look === 'failed' && <Disclosure lazy title="Show failed log tail" data-actions-tail><LogTail job={job.id} /></Disclosure>}
    </Surface>
  );
}

function RunBoard({ run, title, jobs, error, onRefresh, onCancelled }: { run: ActionsRun; title: string; jobs: ActionsJob[] | null; error: string; onRefresh: () => void; onCancelled: () => void }) {
  const live = isLive(run), look = lookOf(run), [asked, setAsked] = useState(''), [problem, setProblem] = useState('');
  const cancel = async () => { setAsked(run.id); setProblem(''); try { await cancelActionsRun(run.id); onCancelled(); } catch (e) { setAsked(''); setProblem(sayError(e)); } };
  return (
    <Surface className="gha-board" data-actions-board={run.id}>
      <SurfaceHead level={2} title={<span className="gha-board-title"><span className={`gha-dot is-${look}`} aria-hidden />{title}</span>} help={run.title}
        actions={<ButtonRow>{live && <Button variant="danger" size="sm" data-actions-cancel disabled={asked === run.id} onClick={() => void cancel()}>{asked === run.id ? 'Cancelling…' : 'Cancel run'}</Button>}<Button size="sm" data-actions-refresh onClick={onRefresh}>Refresh</Button>{run.url && <a className="ui-button ui-button--quiet ui-button--sm" href={run.url} target="_blank" rel="noreferrer">On GitHub</a>}</ButtonRow>} />
      <p className="gha-facts"><Badge tone={look === 'failed' ? 'bad' : look === 'passed' ? 'good' : look === 'needs-you' ? 'warn' : 'neutral'} role="status">{wordOf(run)}</Badge><span>{run.branch}</span><code title={run.sha}>{shortSha(run.sha)}</code><RunTime run={run} live={live} />{run.attempt > 1 && <span>try {run.attempt}</span>}</p>
      {problem && <p className="ui-alert" role="alert">{problem}</p>}
      {error && <p className="ui-alert" role="alert">{error}</p>}
      {!jobs && !error && <p className="ui-note" role="status">Reading its jobs…</p>}
      {jobs && !jobs.length && <p className="ui-note">No job has started yet.</p>}
      {jobs?.map(j => <JobBoard key={j.id} job={j} />)}
    </Surface>
  );
}

type Scope = 'all' | 'branch' | 'live';
export function ActionsRunner({ active = true, pollMs = POLL_MS }: { active?: boolean; pollMs?: number }) {
  const [workflows, setWorkflows] = useState<ActionsWorkflow[] | null>(null), [runs, setRuns] = useState<ActionsRun[] | null>(null), [jobs, setJobs] = useState<{ run: string; list: ActionsJob[] | null; error: string }>({ run: '', list: null, error: '' });
  const [problem, setProblem] = useState(''), [picked, setPicked] = useState(''), [scope, setScope] = useState<Scope>('all'), [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  /** A start waiting to show in the list: which workflow, what was there before, and until when it is looked for. */
  const [awaited, setAwaited] = useState<{ workflow: string; known: ReadonlySet<string>; until: number } | null>(null);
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
  const seen = active && !hidden;
  useEffect(() => { if (!seen) return; const stop = new AbortController(); void listActionsWorkflows(stop.signal).then(w => { if (!stop.signal.aborted) setWorkflows(w); }, e => { if (!stop.signal.aborted) { setWorkflows(w => w ?? []); setProblem(sayError(e)); } }); void readRuns(stop.signal); return () => stop.abort(); }, [seen, readRuns]);
  /* Read once when a run is picked, and once more when it finishes (its last steps). */
  const runState = `${run?.status}:${run?.conclusion}`;
  useEffect(() => { if (!seen || !shownRun) return; const stop = new AbortController(); void readJobs(shownRun, stop.signal); return () => stop.abort(); }, [seen, shownRun, runState, readJobs]);

  const live = !!runs?.some(isLive), poll = seen && (live || !!awaited), runLive = !!run && isLive(run);
  useEffect(() => {
    if (!poll) return;
    let stop = new AbortController(), t: ReturnType<typeof setTimeout>, on = true;
    const ask = async () => { stop = new AbortController(); await Promise.all([readRuns(stop.signal), ...(runLive && shownRun ? [readJobs(shownRun, stop.signal)] : [])]); setAwaited(a => (a && Date.now() > a.until ? null : a)); if (on) t = setTimeout(() => void ask(), pollMs); };
    t = setTimeout(() => void ask(), pollMs);
    return () => { on = false; clearTimeout(t); stop.abort(); };
  }, [poll, runLive, shownRun, pollMs, readRuns, readJobs]);
  /* The run he just started is opened as soon as GitHub lists it. */
  useEffect(() => { const mine = awaited && runs?.find(r => r.workflow === awaited.workflow && r.event === 'workflow_dispatch' && !awaited.known.has(r.id)); if (mine) { setPicked(mine.id); setAwaited(null); } }, [awaited, runs]);

  const titles = useMemo(() => new Map((workflows ?? []).map(w => [w.file, w.title])), [workflows]), titleOf = (r: ActionsRun) => shortTitle(titles.get(r.workflow) ?? (r.name || r.workflow));
  const counts = { all: runs?.length ?? 0, branch: runs?.filter(r => r.branch === checkedOut).length ?? 0, live: runs?.filter(isLive).length ?? 0 };
  const listed = (runs ?? []).filter(r => scope === 'all' || (scope === 'branch' ? r.branch === checkedOut : isLive(r)));
  const now = Date.now();
  return (
    <div className="gha" data-actions-runner data-polling={poll ? 'yes' : 'no'}>
      {workflows ? <LaunchBar workflows={workflows} onStarted={workflow => { setAwaited({ workflow, known: new Set(runs?.map(r => r.id)), until: Date.now() + STARTED_WAIT_MS }); void readRuns(); }} /> : <p className="ui-note" role="status">Reading this folder’s workflows…</p>}
      {problem && <p className="ui-alert" role="alert" data-actions-problem>{problem}</p>}
      <div className="gha-split">
        <Surface className="gha-runs" data-actions-runs>
          <SurfaceHead level={2} title="Recent runs" actions={<a className="ui-button ui-button--quiet ui-button--sm" href={`https://github.com/${GITHUB_REPOSITORY}/actions`} target="_blank" rel="noreferrer">All on GitHub</a>} />
          <ChipFilter<Scope> label="Which runs" value={scope} onChange={setScope} chips={[{ id: 'all', label: 'All', count: counts.all }, ...(checkedOut ? [{ id: 'branch' as const, label: 'This branch', count: counts.branch }] : []), { id: 'live', label: 'Going now', count: counts.live }]} />
          {!runs && !problem && <p className="ui-note" role="status">Reading the runs…</p>}
          {runs && !listed.length && <p className="ui-note">{scope === 'live' ? 'Nothing is running now.' : 'No runs here yet.'}</p>}
          <ul className="gha-list">
            {listed.map(r => { const look = lookOf(r); return (
              <li key={r.id} className={`gha-run${r.id === shownRun ? ' is-open' : ''}`} data-actions-run-row={r.id} data-look={look}>
                <button type="button" aria-pressed={r.id === shownRun} title={r.title} onClick={() => setPicked(r.id)}>
                  <span className={`gha-dot is-${look}`} aria-hidden />
                  <span className="gha-run-what"><strong>{titleOf(r)}</strong><span>{r.branch} · <code>{shortSha(r.sha)}</code></span></span>
                  <span className="gha-run-when"><span>{wordOf(r)} <RunTime run={r} live={seen && isLive(r)} /></span><span>{agoWord(r.createdAt, now)}</span></span>
                </button>
                {r.url && <a href={r.url} target="_blank" rel="noreferrer" aria-label={`${titleOf(r)} on GitHub`} title="Open on GitHub">↗</a>}
              </li>); })}
          </ul>
        </Surface>
        {run ? <RunBoard key={run.id} run={run} title={titleOf(run)} jobs={jobs.run === run.id ? jobs.list : null} error={jobs.run === run.id ? jobs.error : ''} onRefresh={() => { void readRuns(); void readJobs(run.id); }} onCancelled={() => { void readRuns(); void readJobs(run.id); }} />
          : <Surface className="gha-board"><p className="ui-note">{runs ? 'Pick a run to see its jobs and steps.' : 'The run you pick shows here, job by job.'}</p></Surface>}
      </div>
    </div>
  );
}

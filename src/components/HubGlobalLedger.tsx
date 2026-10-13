import {LedgerReconciliation} from './ProviderFinance';
import {jobSpendTruth,spendTruthLabel,executorEconomics} from '../utils/hubSpendTruth';
import {loadLedger,peekLedger} from '../utils/buildLedger';
import { RequestTracePanel } from './RequestTracePanel';
/* ── HubGlobalLedger (v6.1) — the Hub space's Global Ledger tab ──────────────
   Across every job: spend over time, estimate vs actual and the overrun
   trend, ceiling hits and idle, and cost per task class per model — so "which
   model is cheapest for docs" is a number, not a guess. Read-only; the ledger
   is append-only. */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useJobs, ensureJobsLoaded, type HubJob } from '../utils/hub';
import { subscribeLedger, getLedger, ensureLedgerLoaded, type LedgerRow } from '../utils/ledger';
import { fmtUsd } from '../utils/hubCost';
import { Tip } from './HubWorkspace';
import { providerName } from '../utils/providerNames';
import { SavingsStrip } from './EconomicsReadouts';
import { LedgerTabs, LedgerHeaderNav, LeaderboardView, PublishedPricingView, type LedgerView } from './HubLedgerEvidence';
import { aggregateLessons, ensureTelemetryLoaded, getTelemetrySnapshot, subscribeTelemetry, type LessonDimension } from '../utils/telemetry';

/** A task's class is inferred from its title/role — good enough to compare models on. */
function taskClass(title: string, roleName: string): string {
  const t = `${title} ${roleName}`.toLowerCase();
  if (/doc|digest|changelog|summar|scribe|note|handoff|write.?up/.test(t)) return 'docs';
  if (/review|check|verify|audit|qa|test/.test(t)) return 'review';
  if (/plan|design|architect/.test(t)) return 'planning';
  if (/fix|patch|implement|refactor|build|code|change/.test(t)) return 'implementation';
  return 'other';
}

export function HubGlobalLedger({ active = true }: { active?: boolean } = {}) {
  const [view, setView] = useState<LedgerView>('spend');
  /* v6.6.6.8 UI-02 — ONE nav, in the page-header row, for every Ledger view. */
  const headerNav = <LedgerHeaderNav view={view} onView={setView} active={active} />;
  const [jobs] = useJobs();
  const ledger = useSyncExternalStore(subscribeLedger, getLedger, getLedger);
  const telemetry = useSyncExternalStore(subscribeTelemetry, getTelemetrySnapshot, getTelemetrySnapshot);
  const executions = telemetry.executions;
  const [,refreshAttempts]=useState(0);
  useEffect(()=>{let active=true;void Promise.all(jobs.map(j=>loadLedger(j.id))).then(()=>{if(active)refreshAttempts(n=>n+1);});return()=>{active=false;};},[jobs]);
  useEffect(() => { void ensureJobsLoaded(); void ensureLedgerLoaded(); void ensureTelemetryLoaded(); }, []);

  const unpriced = executions.filter(e => e.usd == null || e.spendClassification === 'unknown' || e.billing?.pricingConfidence === 'unknown');
  const jobUnpriced = (id: string) => jobs.some(j=>j.id===id&&jobSpendTruth(j).unresolved);
  const hubRows = useMemo(() => ledger.filter(r => r.space === 'hub'), [ledger]);
  const finished = jobs.filter(j => j.status === 'done' || j.status === 'stopped');
  const totalHub = hubRows.reduce((s, r) => s + r.usd, 0);
  const totalAll = ledger.reduce((s, r) => s + r.usd, 0);

  // Estimate vs settled per finished job, newest last.
  const evsa = finished.filter(j => j.estimate.job > 0 && !jobUnpriced(j.id)).map(j => ({ j, ratio: j.totalUsd / j.estimate.job }));
  const overrunTrend = evsa.slice(-8).map(x => x.ratio);
  const avgRatio = evsa.length ? evsa.reduce((s, x) => s + x.ratio, 0) / evsa.length : 0;

  // Ceiling hits, blocked tasks, idle.
  const ceilingHits = jobs.reduce((s, j) => s + j.log.filter(l => l.kind === 'spend').length, 0);
  const blocked = jobs.reduce((s, j) => s + j.tasks.filter(t => t.status === 'blocked').length, 0);

  // Cost per task class per model.
  const cells = new Map<string, { usd: number; n: number }>();
  const attemptLedgers=new Map(jobs.flatMap(j=>{const l=peekLedger(j.id);return l?[[j.id,l] as const]:[];}));
  const economics=executorEconomics(jobs,attemptLedgers,hubRows);
  for(const e of economics) {
    if(e.unresolved || !e.completed || !(e.usd>0))continue;
    const key=`${taskClass(e.title,e.logicalRoleName)}|${providerName(e.provider)} ${e.model}`;
    const c=cells.get(key)??{usd:0,n:0};c.usd+=e.usd;c.n++;cells.set(key,c);
  }
  const classes = ['planning', 'implementation', 'review', 'docs', 'other'];
  const models = [...new Set([...cells.keys()].map(k => k.split('|')[1]))].sort();

  // Spend by day (last 30 days), all spaces + hub.
  const days = useMemo(() => {
    const out: Array<{ day: string; isoDay:string; hub: number; all: number }> = [];
    const now = Date.now();
    for (let i = 29; i >= 0; i--) {
      const d0 = new Date(now - i * 86400000); d0.setHours(0, 0, 0, 0);
      const d1 = d0.getTime() + 86400000;
      const inDay = (r: LedgerRow) => r.at >= d0.getTime() && r.at < d1;
      out.push({ isoDay:`${d0.getFullYear()}-${String(d0.getMonth()+1).padStart(2,'0')}-${String(d0.getDate()).padStart(2,'0')}`, day: d0.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), hub: ledger.filter(r => inDay(r) && r.space === 'hub').reduce((s, r) => s + r.usd, 0), all: ledger.filter(inDay).reduce((s, r) => s + r.usd, 0) });
    }
    return out;
  }, [ledger]);
  const maxDay = Math.max(0.0001, ...days.map(d => d.all));

  // Savings the Leads named (their reviews end with a savings list).
  const savings = jobs.filter(j => j.summary && /sav|cheaper|not needed|skip/i.test(j.summary)).map(j => ({ j, note: (j.summary ?? '').split('\n').filter(l => /sav|cheaper|not needed|skip/i.test(l)).slice(0, 3).join(' · ') }));

  if (view === 'lessons') return <>{headerNav}<LessonsLearned executions={executions} ownerFeedback={jobs.flatMap(j => j.ownerFeedback ?? [])} onView={setView} /></>;
  if (view === 'leaderboard') return <>{headerNav}<LeaderboardView executions={executions} onView={setView} /></>;
  if (view === 'pricing') return <>{headerNav}<PublishedPricingView onView={setView} /></>;

  return (
    <div className="hub-global spend-root">
      {headerNav}
      <div>
        <div className="hub-kicker">Global ledger <Tip text="Every charge across every job and space, from the append-only ledger. Estimates come from the Hub's list-price arithmetic; actuals from provider usage." /></div>
        <div className="hub-cards">
          <div className="hub-cardstat"><div className="v">{unpriced.length?(totalHub>0?'≥ '+fmtUsd(totalHub)+' known':'Unknown'):fmtUsd(totalHub)}</div><div className="l">recorded crew subtotal</div></div>
          <div className="hub-cardstat"><div className="v">{unpriced.length?(totalAll>0?'≥ '+fmtUsd(totalAll)+' known':'Unknown'):fmtUsd(totalAll)}</div><div className="l">recorded subtotal · {unpriced.length} unpriced calls</div></div>
          <div className="hub-cardstat" title="Actual ÷ estimate, averaged over finished jobs. 1.00 = estimates are honest; above = overruns; below = the estimator is conservative."><div className="v">{avgRatio ? `${Math.round(avgRatio * 100)}%` : '—'}</div><div className="l">settled vs estimate</div></div>
          <div className="hub-cardstat" title="Times a role or job stopped at a ceiling, plus tasks currently blocked."><div className="v">{ceilingHits}{blocked ? ` · ${blocked}` : ''}</div><div className="l">ceiling stops · blocked</div></div>
        </div>
      </div>

      <LedgerReconciliation/>
      <SavingsStrip rows={ledger}/>
      <div>
        <div className="hub-kicker">Spend by day, last 30 <Tip text="Bars are all spaces; the darker part is crews." /></div>
        <div className="ledger-panel spend-day-series" role="figure" aria-label="Recorded spend by day: all spaces and crews"><div className="hub-spark spend-day-bars" aria-label="Daily recorded spend">
          {days.map(d => <i key={d.day} tabIndex={0} role="img" aria-label={`${d.day}: all spaces ${fmtUsd(d.all)}; crews ${fmtUsd(d.hub)}`}  style={{ height: `${Math.max(2, (d.all / maxDay) * 100)}%`, background: d.hub > 0 ? `linear-gradient(to top, var(--accent) ${Math.round((d.hub / Math.max(d.all, 0.0001)) * 100)}%, var(--bg3) 0)` : 'var(--bg3)' }} title={`${d.day}: ${fmtUsd(d.all)} (crews ${fmtUsd(d.hub)})`} />)}
        </div><div className="spend-day-labels" aria-label="Date range">{days.filter((_,i)=>i===0||i===Math.floor(days.length/2)||i===days.length-1).map(d=><time key={d.day} dateTime={d.isoDay}>{d.day}</time>)}</div><p className="hub-fine spend-day-legend"><span>All spaces · recorded subtotal</span><span>Crews · darker portion</span></p></div>
      </div>

      <div className="hub-ledger-cols">
        <div>
          <div className="hub-kicker">Overrun trend <Tip text="Actual ÷ estimate per finished job, oldest to newest. A line that settles near 100% means you can trust the Approve button's number." /></div>
          {overrunTrend.length ? (
            <div className="hub-spark" style={{ height: 60 }}>
              {overrunTrend.map((r, i) => <i key={i} style={{ height: `${Math.min(100, r * 50)}%`, background: r > 1.25 ? 'var(--red)' : r < 0.75 ? 'var(--amber)' : 'var(--accent)' }} title={`${evsa[evsa.length - overrunTrend.length + i].j.name}: ${Math.round(r * 100)}%`} />)}
            </div>
          ) : <div className="hub-empty small">Finish a job with an estimate to see this.</div>}
          <div className="hub-kicker" style={{ marginTop: 14 }}>Estimate vs settled, per job</div>
          <div className="spend-table-wrap"><table className="hub-table">
            <thead><tr><th>job</th><th>Delivery</th><th>est.</th><th>recorded</th><th>ratio</th></tr></thead>
            <tbody>
              {finished.slice().reverse().map(j => <tr key={j.id}><td className="hub-ell">{j.name}</td><td>{j.objectiveDisposition === 'accepted-with-exceptions' ? 'Owner accepted · verification exceptions preserved' : j.objectiveDisposition?.startsWith('accepted') ? 'Owner accepted' : j.status === 'done' ? 'Complete' : 'Stopped'}</td><td>{j.estimate.job ? fmtUsd(j.estimate.job) : '—'}</td><td>{spendTruthLabel(jobSpendTruth(j))}</td><td>{j.estimate.job && !jobUnpriced(j.id) ? `${Math.round((j.totalUsd / j.estimate.job) * 100)}%` : '—'}</td></tr>)}
              {!finished.length && <tr><td colSpan={5} className="hub-empty small">No finished jobs yet.</td></tr>}
            </tbody>
          </table></div>
        </div>
        <div>
          <div className="hub-kicker">Cost per task, by class and model <Tip text="Average recorded cost of fully priced tasks of each class on each model, from completed WorkerAttempts. Recovery is attributed to its actual executor; incomplete or legacy identity is excluded." /></div>
          {models.length ? (
            <div className="spend-table-wrap"><table className="hub-table">
              <thead><tr><th>class</th>{models.map(m => <th key={m}>{m}</th>)}</tr></thead>
              <tbody>
                {classes.map(c => {
                  const row = models.map(m => cells.get(`${c}|${m}`));
                  const best = Math.min(...row.filter(Boolean).map(x => x!.usd / x!.n));
                  return <tr key={c}><td>{c}</td>{row.map((x, i) => <td key={i} style={x && x.usd / x.n === best ? { color: 'var(--green)', fontWeight: 700 } : undefined} title={x ? `${x.n} task${x.n === 1 ? '' : 's'}` : ''}>{x ? fmtUsd(x.usd / x.n) : '—'}</td>)}</tr>;
                })}
              </tbody>
            </table></div>
          ) : <div className="hub-empty small">Run a job to populate this.</div>}
          <div className="hub-kicker" style={{ marginTop: 14 }}>Savings the Leads named <Tip text="Lines from closing reviews that mention a saving. Whether they were realised shows up in the next job's ratio." /></div>
          {savings.length ? savings.slice(-6).reverse().map(({ j, note }) => <details key={j.id} className="spend-saving"><summary>{j.name} · Lead’s savings notes</summary><p>{note}</p></details>) : <div className="hub-empty small">None yet.</div>}
        </div>
      </div>
      <section className="ledger-panel spend-evidence" aria-label="Spend diagnostics and evidence"><details><summary>Request trace · usage, cache savings and spend confidence</summary><RequestTracePanel /></details></section>
      <div className="hub-fine">Idle time and $/min are on each job's scoreboard while it runs. Reconcile totals against the vendor consoles; set the all-time chips by hand on an Account tab if they drift.</div>
    </div>
  );
}

function LessonsLearned({ executions, onView, ownerFeedback = [] }: { ownerFeedback?: NonNullable<HubJob['ownerFeedback']>; executions: ReturnType<typeof getTelemetrySnapshot>['executions']; onView: (view: LedgerView) => void }) {
  const [dimension, setDimension] = useState<LessonDimension>('model');
  const [windowDays, setWindowDays] = useState<'30' | '90' | 'all'>('90');
  const since = windowDays === 'all' ? undefined : Date.now() - Number(windowDays) * 86_400_000;
  const rows = useMemo(() => aggregateLessons(dimension, { since }), [dimension, since, executions]);
  const pct = (n: number | null) => n == null ? 'Unknown' : `${Math.round(n * 100)}%`;
  const time = (n: number | null) => n == null ? 'Unknown' : `${Math.round(n / 1000)}s`;
  return <div className="hub-global ll-root">
    <LedgerTabs view="lessons" onView={onView} />
    <div><div className="hub-kicker">Lessons Learned <Tip text="LocAI-observed evidence only. Rates always show their sample count; missing outcomes remain Unknown rather than becoming success or failure." /></div>
      <div className="hub-fine">Measured from local execution and task-outcome telemetry. This is not a provider claim or benchmark grade.</div>
    </div>
    {ownerFeedback.length > 0 && <details data-owner-lessons><summary>Owner feedback ({ownerFeedback.length})</summary>{[...ownerFeedback].sort((a,b)=>b.at-a.at).slice(0,100).map((f,i)=><p className="hub-fine" key={i}><strong>Owner · {f.action}</strong> · {f.jobId}{f.artifacts.length ? ` · ${f.artifacts.map(a=>`${a.id} r${a.revision}`).join(', ')}` : ''}{f.primaryCause ? ` · ${f.primaryCause}` : ''}{f.contributors?.length ? ` · also ${f.contributors.join(', ')}` : ''}{f.note ? `: ${f.note}` : ''}</p>)}</details>}
    <div className="ll-controls">
      <label className="hub-field"><span>Compare by</span><select value={dimension} onChange={e => setDimension(e.target.value as LessonDimension)}><option value="model">Model</option><option value="provider">Provider</option><option value="role">Role</option><option value="taskClass">Task class</option><option value="project">Project</option></select></label>
      <label className="hub-field"><span>Window</span><select value={windowDays} onChange={e => setWindowDays(e.target.value as typeof windowDays)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All observed</option></select></label>
    </div>
    {rows.length ? <div className="ll-table-wrap"><table className="hub-table ll-table"><thead><tr><th>{dimension}</th><th>sample</th><th>completion</th><th>first pass</th><th>cost / success</th><th>time / success</th><th>retries</th><th>fallbacks</th><th>verifier</th><th>repairs</th><th>artifacts</th><th>accepted</th><th>spend</th><th>unpriced</th></tr></thead><tbody>{rows.map(row => <tr key={row.key}><td><b>{row.label}</b></td><td>{row.executions} calls · {row.tasks} tasks</td><td>{pct(row.completionRate)}</td><td>{pct(row.firstPassRate)}</td><td>{row.costPerSuccessUsd == null ? 'Unknown' : fmtUsd(row.costPerSuccessUsd)}</td><td>{time(row.timePerSuccessMs)}</td><td>{row.retries}</td><td>{row.fallbacks}</td><td>{pct(row.verifierPassRate)}</td><td>{row.repairRounds}</td><td>{pct(row.artifactSuccessRate)}</td><td>{pct(row.userAcceptanceRate)}</td><td>{row.unpricedExecutions?(row.totalSpendUsd>0?'≥ '+fmtUsd(row.totalSpendUsd)+' known':'Unknown'):fmtUsd(row.totalSpendUsd)}</td><td>{row.unpricedExecutions}</td></tr>)}</tbody></table></div> : <div className="hub-empty">No matching LocAI-observed executions yet. Run work normally; lessons appear only after real receipts and task outcomes exist.</div>}
  </div>;
}

export function jobsSummary(jobs: HubJob[]): string {
  const known=jobs.reduce((s,j)=>s+j.totalUsd,0),unresolved=jobs.some(j=>jobSpendTruth(j).unresolved);
  return `${jobs.length} job${jobs.length===1?'':'s'}, ${unresolved?(known>0?'≥ '+fmtUsd(known)+' known · total unresolved':'Unknown · total unresolved'):fmtUsd(known)}`;
}

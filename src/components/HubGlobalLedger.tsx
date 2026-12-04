import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import { basisWords } from '../utils/costBasis';
import {useJobs,ensureJobsLoaded,type HubJob} from '../utils/hub';
import {fmtUsd} from '../utils/hubCost';
import {jobSpendTruth} from '../utils/hubSpendTruth';
import {aggregateLessons,ensureTelemetryLoaded,getTelemetrySnapshot,subscribeTelemetry,type LessonDimension} from '../utils/telemetry';
import {LedgerTabs,LedgerHeaderNav,LeaderboardView,PublishedPricingView,type LedgerView} from './HubLedgerEvidence';
import {Tip} from './HubWorkspace';
import {FinancialObservatory} from './FinancialObservatory';
import {HubSpendDiagnostics} from './HubSpendDiagnostics';
import {ensureLedgerLoaded,getLedger,subscribeLedger} from '../utils/ledger';
import {SavingsStrip} from './EconomicsReadouts';
import {Disclosure} from './ui';
import type {JobLesson} from '../utils/hubLessons';

/** Keep hot-tail notifications local to the secondary readout. Historical
 * Observatory queries and filters retain their own independent authority. */
function SpendOptimization({active}:{active:boolean}) {
 const rows=useSyncExternalStore(subscribeLedger,getLedger,getLedger);
 useEffect(()=>{if(active)void ensureLedgerLoaded();},[active]);
 return <SavingsStrip rows={rows}/>;
}

/** Incumbent four-view navigation; the Observatory replaces only the Spend read model. */
export function HubGlobalLedger({active=true}:{active?:boolean}={}) {
 const [view,setView]=useState<LedgerView>('spend'),[diagnostics,setDiagnostics]=useState(false);
 const [jobs]=useJobs();const telemetry=useSyncExternalStore(subscribeTelemetry,getTelemetrySnapshot,getTelemetrySnapshot);
 useEffect(()=>{if(!active)return;void ensureJobsLoaded();if(view!=='spend')void ensureTelemetryLoaded();},[active,view]);
 const headerNav=<LedgerHeaderNav view={view} onView={setView} active={active}/>;
 if(view==='lessons')return <>{headerNav}<LessonsLearned executions={telemetry.executions} jobLessons={telemetry.lessons} ownerFeedback={jobs.flatMap(j=>j.ownerFeedback??[])} onView={setView}/></>;
 if(view==='leaderboard')return <>{headerNav}<LeaderboardView executions={telemetry.executions} onView={setView}/></>;
 if(view==='pricing')return <>{headerNav}<PublishedPricingView onView={setView}/></>;
 return <div className="hub-global spend-root">{headerNav}<FinancialObservatory active={active}/><SpendOptimization active={active}/><details className="ledger-panel fo-job-diagnostics" onToggle={e=>setDiagnostics(e.currentTarget.open)}><summary>Hub estimates, task evidence &amp; Lead notes</summary>{active&&diagnostics&&<HubSpendDiagnostics jobs={jobs}/>}</details></div>;
}

function LessonsLearned({ executions, onView, ownerFeedback = [], jobLessons = [] }: { /** v6.8.8.5 session 5 (X3) */ jobLessons?: readonly JobLesson[]; ownerFeedback?: NonNullable<HubJob['ownerFeedback']>; executions: ReturnType<typeof getTelemetrySnapshot>['executions']; onView: (view: LedgerView) => void }) {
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
    {/* v6.8.8.5 session 5 (X3): one entry per job, written when it ended from its own record (no model call). Not given to any model. */}
    {jobLessons.length > 0 && <Disclosure data-job-lessons defaultOpen title={`From each job (${jobLessons.length})`} hint="When it applies, what happened and what fixed it, where to look">
      {[...jobLessons].sort((a, b) => b.at - a.at).slice(0, 50).map(l => <JobLessonEntry key={l.jobId} lesson={l} />)}
    </Disclosure>}
    {ownerFeedback.length > 0 && <details data-owner-lessons><summary>Owner feedback ({ownerFeedback.length})</summary>{[...ownerFeedback].sort((a,b)=>b.at-a.at).slice(0,100).map((f,i)=><p className="hub-fine" key={i}><strong>Owner · {f.action}</strong> · {f.jobId}{f.artifacts.length ? ` · ${f.artifacts.map(a=>`${a.id} r${a.revision}`).join(', ')}` : ''}{f.primaryCause ? ` · ${f.primaryCause}` : ''}{f.contributors?.length ? ` · also ${f.contributors.join(', ')}` : ''}{f.note ? `: ${f.note}` : ''}</p>)}</details>}
    <div className="ll-controls">
      <label className="hub-field"><span>Compare by</span><select value={dimension} onChange={e => setDimension(e.target.value as LessonDimension)}><option value="model">Model</option><option value="provider">Provider</option><option value="role">Role</option><option value="taskClass">Task class</option><option value="project">Project</option></select></label>
      <label className="hub-field"><span>Window</span><select value={windowDays} onChange={e => setWindowDays(e.target.value as typeof windowDays)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All observed</option></select></label>
    </div>
    {rows.length ? <div className="ll-table-wrap"><table className="hub-table ll-table"><thead><tr><th>{dimension}</th><th>sample</th><th>completion</th><th>first pass</th><th>cost / success</th><th>time / success</th><th>retries</th><th>fallbacks</th><th>verifier</th><th>repairs</th><th>artifacts</th><th>accepted</th><th>spend</th><th>unpriced</th></tr></thead><tbody>{rows.map(row => <tr key={row.key}><td><b>{row.label}</b></td><td>{row.executions} calls · {row.tasks} tasks</td><td>{pct(row.completionRate)}</td><td>{pct(row.firstPassRate)}</td><td>{row.costPerSuccessUsd == null ? 'Unknown' : fmtUsd(row.costPerSuccessUsd)}</td><td>{time(row.timePerSuccessMs)}</td><td>{row.retries}</td><td>{row.fallbacks}</td><td>{pct(row.verifierPassRate)}</td><td>{row.repairRounds}</td><td>{pct(row.artifactSuccessRate)}</td><td>{pct(row.userAcceptanceRate)}</td><td>{row.unpricedExecutions?(row.totalSpendUsd>0?'≥ '+fmtUsd(row.totalSpendUsd)+' known':'Unknown'):fmtUsd(row.totalSpendUsd)}</td><td>{row.unpricedExecutions}</td></tr>)}</tbody></table></div> : <div className="hub-empty">No matching LocAI-observed executions yet. Run work normally; lessons appear only after real receipts and task outcomes exist.</div>}
  </div>;
}

const ENDED: Record<JobLesson['ended'], string> = { done: 'finished', stopped: 'stopped by you', 'draft-opened': 'draft pull request opened' };
/** v6.8.8.5 session 5 (X3): a job's lesson, in plain sentences: when it applies, the lesson, the evidence. */
function JobLessonEntry({ lesson }: { lesson: JobLesson }) {
  return <div className="ledger-panel" data-job-lesson={lesson.jobId}>
    <p><strong>{lesson.jobName}</strong> <span className="hub-fine">· {ENDED[lesson.ended]} · {new Date(lesson.at).toLocaleDateString()}</span></p>
    <p className="hub-fine"><strong>When it applies.</strong> {lesson.applies}</p>
    <p className="hub-fine"><strong>What happened, and what fixed it.</strong></p>
    <ul className="hub-fine">{lesson.lessons.map((t, i) => <li key={i}>{t}</li>)}</ul>
    <p className="hub-fine"><strong>Where to look.</strong> {lesson.evidence.join(' ')}</p>
  </div>;
}

export function jobsSummary(jobs: HubJob[]): string {
  const known=jobs.reduce((s,j)=>s+j.totalUsd,0),unresolved=jobs.some(j=>jobSpendTruth(j).unresolved);
  /* v6.8.8.5 session 4 (Gate P): the total says its basis (costBasis.ts). */
  const basis=basisWords(jobs.map(j=>jobSpendTruth(j).kind).filter(k=>k!=='not-started'));
  return `${jobs.length} job${jobs.length===1?'':'s'}, ${unresolved?(known>0?'≥ '+fmtUsd(known)+' known · total unresolved':'Unknown · total unresolved'):fmtUsd(known)}${known>0?` · ${basis}`:''}`;
}

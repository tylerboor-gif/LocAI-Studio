// ── CheckResults.tsx (v6.8.8.9 s9 K4; one card per run since v6.8.8.11 session 5, Gate C4) — what the last checks found ──
// One card for each brain's last run of each check, a check-up and a conversation replay in the same shape: whose it is, when, its
// score, its state and its own Export CSV. Under them, what the launcher's last check-up says about the private cloud's calls and
// the steps it did not run, and a failed run until he dismisses it.
import { Badge, Button, Card, CardGrid, DetailPill } from '../ui';
import { downloadTelemetryExport } from '../../utils/tai/telemetry/client';
import { callLine } from '../../utils/tai/insights/client';
import { CHECK_LABEL } from '../../utils/tai/insights/checkPlan';
import { checkupRunFileName } from './InsightsSkills';
import { downloadReplayCsv, ReplayResults } from './ConversationReplay';
import { runScoreOf } from './CheckRunCard';
import type { BrainRun, CheckRun } from './useCheckRun';
import { ago } from './parts';

const STATE_WORD: Record<BrainRun['state'], string> = { done: 'Finished', stopped: 'Stopped', failed: 'Had errors' };
function RunCard({ r }: { r: BrainRun }) {
  const score = runScoreOf(r), share = score && score.total ? score.passed / score.total : null;
  const exportIt = r.state === 'failed' ? null : r.checkup?.runId ? () => void downloadTelemetryExport('checkup', 'csv', checkupRunFileName(r), r.checkup!.runId) : r.replay ? () => downloadReplayCsv(r.replay!) : null;
  return <Card title={r.name} status={<Badge tone={r.state === 'failed' ? 'bad' : r.state === 'stopped' ? 'warn' : 'neutral'}>{STATE_WORD[r.state]}</Badge>} data-sk-run-row={r.brainId} data-sk-run-check={r.check}
    control={exportIt && <Button variant="quiet" size="sm" onClick={exportIt} aria-label={`Export CSV, ${r.name}`} data-sk-export-checkup={r.checkup?.runId} data-sk-export-replay={r.replay ? r.brainId : undefined}>Export CSV</Button>}
    description={`${CHECK_LABEL[r.check]} · ${ago(r.at)}${r.state === 'stopped' ? ' · nothing more was run' : r.state === 'failed' ? ` · ${r.checkup?.reason ?? 'no reason was recorded'}` : ''}`}>
    {score && <div className="sk-run-score"><span className="ui-stat-value">{score.passed}<span className="ui-stat-unit">of {score.total} right</span></span>
      <span className="ins-bar" aria-hidden><span className={`ins-bar-fill is-${share! >= 0.9 ? 'good' : share! >= 0.7 ? 'ok' : 'struggling'}`} style={{ width: `${Math.round(share! * 100)}%` }} /></span></div>}
    {r.replay && <DetailPill title={`${r.name}: replay detail`} data-sk-replay-brain={r.brainId}><ReplayResults result={r.replay} brain={r.name} /></DetailPill>}
  </Card>;
}

export function CheckResults({ run }: { run: CheckRun }) {
  const last = run.lastCheckup, list = run.list;
  const subjectName = (s: string) => list?.subjects?.[s] ?? s, skillNameOf = (id: string) => list?.skills.find(k => k.id === id)?.name ?? id;
  return (
    <div className="sk-results" data-sk-results-rows>
      {run.runs.length > 0 && <CardGrid>{run.runs.map(r => <RunCard key={`${r.check}:${r.brainId}`} r={r} />)}</CardGrid>}
      {run.failed && <div className="sk-failed" role="alert" data-sk-failed={run.failed.runId}>
        <p className="ins-line-label">The last check-up had errors</p>
        {(run.failed.failures?.length ?? 0) === 0 && <p className="ins-fine">{run.failed.reason ?? 'No reason was recorded.'}</p>}
        <ul className="ins-fine">{(run.failed.failures ?? []).map(f => <li key={`${f.skillId}:${f.subject}`} data-sk-failure-step={`${f.skillId}:${f.subject}`}>{subjectName(f.subject)} · {skillNameOf(f.skillId)}: {f.reason}</li>)}</ul>
        <Button variant="quiet" size="sm" onClick={() => void run.dismissFailed()} data-sk-failed-dismiss>Dismiss</Button>
      </div>}
      {!run.running && last?.pccCalls && last.results?.some(x => x.subject === 'pcc') && <ul className="ins-fine" data-sk-pcc-results>
        {last.results.filter(x => x.subject === 'pcc').map(x => <li key={x.skillId} data-sk-pcc-result={x.skillId}>{skillNameOf(x.skillId)} · private cloud {x.passed} of {x.samples}{x.notRun ? ` · ${x.notRun} not run (the call failed: ${(x.calls ?? []).map(callLine).join('; ') || 'no receipt'})` : ''}</li>)}
      </ul>}
      {!run.running && (last?.notRun?.length ?? 0) > 0 && <ul className="ins-fine" data-sk-not-run>
        {last!.notRun!.map(n => <li key={`${n.skillId}:${n.subject}`} data-sk-not-run-step={`${n.skillId}:${n.subject}`}>
          {subjectName(n.subject)} · {skillNameOf(n.skillId)}: {n.reason.replace(/\.$/, '')}.{n.calls?.length ? ` ${n.calls.length} ${n.calls.length === 1 ? 'call' : 'calls'}: ${n.calls.map(callLine).join('; ')}.` : ''}
        </li>)}
      </ul>}
    </div>
  );
}

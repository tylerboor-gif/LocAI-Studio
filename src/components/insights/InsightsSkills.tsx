// ── InsightsSkills (v6.8.7.2 D5) — is TAI any good? One card per skill, Apple beside Qwen ──
// The latest results first, then each skill: verdict, pass rate, trend across runs, and the questions it got wrong so Ty can
// see why a skill dropped. "Understands what you're asking" also shows LocAI's keyword rules, scored in this browser, beside
// Apple's decision.
// v6.8.8.9 s9 (Gates K1, K4): the run controls became the page's one run card (CheckRunCard.tsx); this tab keeps every result
// they showed (the private cloud's lines, the steps not run, the failed run, Export all, the replay's result per brain), and
// each skill's score per brain, side by side, filtered by the brain picked.
import { useMemo } from 'react';
import { Button, Surface, SurfaceHead, Trend, Verdict as VerdictBlock } from '../ui';
import { downloadTelemetryExport } from '../../utils/tai/telemetry/client';
import { callLine } from '../../utils/tai/insights/client';
import { overviewView } from '../../utils/tai/insights/view';
import { skillMeaning } from '../../utils/tai/insights/verdicts';
import { agreementLine, engineLabel, judgeAgreementOf, keywordResult, skillRows, ROUTING_SKILL, type SkillColumn } from '../../utils/tai/insights/skillsView';
import { ReplayResults } from './ConversationReplay';
import type { BrainRun, CheckRun } from './useCheckRun';
import { Gap, WhatThisMeans, ago, levelOf } from './parts';
import type { InsightsTabProps } from './types';

const MAX_SHOWN = 8;

function trendSummary(points: number[]) {
  return points.length < 2 ? 'Only one run so far' : `${points[0]}% → ${points[points.length - 1]}% over ${points.length} runs`;
}

function Column({ col, open }: { col: SkillColumn; open: InsightsTabProps['open'] }) {
  const v = col.view, run = v.latest, fails = run?.failures ?? [];
  const engine = engineLabel(run?.engine);
  return (
    <div className="sk-col" data-sk-col={col.id} data-ins-verdict={v.verdict.word}>
      <div className="ins-line-head"><span className="ins-line-label">{col.name}</span><VerdictBlock verdict={levelOf(v.verdict)} /></div>
      <p className="ins-line-meaning">{v.verdict.meaning}</p>
      <WhatThisMeans v={v.verdict} plain />
      {v.speed
        ? <p className="ins-line-value" data-sk-rate data-sk-seconds>{v.speed.seconds == null ? 'Not measured on a real turn yet' : `${v.speed.seconds} s to first words on your real turns`}{v.speed.wholeTurnSeconds != null ? ` · ${v.speed.wholeTurnSeconds} s for a whole turn` : ''}{v.speed.aloneSeconds != null ? ` · the model alone: ${v.speed.aloneSeconds} s` : ''}</p>
        : <p className="ins-line-value" data-sk-rate>{v.passRate == null ? 'Not measured' : `${v.passRate}% right · ${run!.passed} of ${run!.samples} questions`}</p>}
      <Trend label={`${col.name} across runs`} points={v.trend} summary={trendSummary(v.trend)} />
      {run && <p className="ins-fine" data-sk-engine>Scored by {engine} · {ago(run.at)}{run.osBuild ? ` · macOS ${run.osBuild}` : ''}
        {/* v6.8.8.3 corrective G2: each finished run exports where it ran (its questions, scores and times as CSV). */}
        {run.runId && run.runId !== 'locai-checker' && <> · <Button variant="quiet" size="sm" onClick={() => void downloadTelemetryExport('checkup', 'csv', `locai-tai-checkup-${run.runId}.csv`, run.runId)} data-sk-export-run={run.runId}>Export this run</Button></>}</p>}
      {fails.length > 0 && (
        <div className="sk-failures" data-sk-failures={col.id}>
          <h4 className="ins-sub">{`Why it missed (${fails.length})`}</h4>
          <ul className="sk-fails">
            {fails.slice(0, MAX_SHOWN).map(f => (
              <li key={f.id} data-sk-failure={f.id}>
                <dl>
                  <div><dt>The question</dt><dd>{f.input ?? 'Not recorded'}</dd></div>
                  <div><dt>What was expected</dt><dd>{f.expected ?? 'Not recorded'}</dd></div>
                  <div><dt>What came back</dt><dd>{f.actual || 'Nothing came back'}</dd></div>
                </dl>
                {f.input && <Button variant="quiet" size="sm" onClick={() => open('workbench', { prompt: f.input, expected: f.expected })} data-sk-open-workbench>Open in the Workbench</Button>}
              </li>
            ))}
          </ul>
          {fails.length > MAX_SHOWN && <p className="ins-fine">Showing {MAX_SHOWN} of {fails.length}.</p>}
        </div>
      )}
    </div>
  );
}

export function InsightsSkills({ summary, error, model, visible, open, brain, checkRun }: InsightsTabProps) {
  const pick = brain && brain !== 'all' ? (brain === 'apple' ? 'apple' : brain) : model;
  const list = checkRun?.list ?? null;
  const routingShown = !!summary && (list?.skills?.some(s => s.id === ROUTING_SKILL) ?? summary.skills.some(h => h.skillId === ROUTING_SKILL)) && (pick === 'both' || pick === 'apple');
  const routingSize = summary?.skills.find(h => h.skillId === ROUTING_SKILL && h.subject === 'router-apple')?.runs[0]?.size ?? 'quick';
  const keywords = useMemo(() => (visible && routingShown ? keywordResult(routingSize) : null), [visible, routingShown, routingSize]);
  const rows = useMemo(() => (summary ? skillRows(summary, list, pick, keywords) : []), [summary, list, pick, keywords]);
  const due = useMemo(() => (summary ? overviewView(summary, null, { currentOsBuild: summary.hardware[summary.hardware.length - 1]?.osBuild ?? null }).checkupDue : null), [summary]);
  const agreement = agreementLine(judgeAgreementOf(summary));

  if (error) return <Gap>{error}</Gap>;
  if (!summary) return <Gap>Reading how each skill is doing…</Gap>;
  return (
    <div className="sk-page" data-ins-skills>
      <Surface data-sk-results>
        <SurfaceHead title="Latest results" help="What the last checks found, one row per brain. Run a check above; nothing starts until you press Start." actions={
          <Button variant="quiet" disabled={!summary.lastCheckup} onClick={() => void downloadTelemetryExport('checkup', 'csv', `locai-tai-checkups-${new Date().toISOString().slice(0, 10)}.csv`)} data-sk-export-all>Export all</Button>} />
        {due && <p className="sk-due" role="status" data-sk-due>{due} A new check-up would show whether anything changed.</p>}
        {!summary.lastCheckup && <p className="ins-fine">No check-up has run yet.</p>}
        {checkRun && <CheckResults run={checkRun} />}
      </Surface>
      {rows.length === 0 && <Gap>No skills checked yet. Run a check-up to see how TIA does.</Gap>}
      {rows.map(r => (
        <Surface key={r.skillId} data-sk-skill={r.skillId}>
          <SurfaceHead title={r.name} help={skillMeaning(r.skillId) || r.judged ? <>{skillMeaning(r.skillId) && <span data-sk-meaning>{skillMeaning(r.skillId)}</span>}{skillMeaning(r.skillId) && r.judged && ' '}{r.judged && <span data-sk-judged>Judged by Apple's model · <span data-sk-agreement>{agreement}</span></span>}</> : undefined} />
          {r.qwenNote && <Gap>{r.qwenNote}</Gap>}
          <div className={`sk-cols${r.columns.length > 1 ? ' is-pair' : ''}`}>{r.columns.map(c => <Column key={c.id} col={c} open={open} />)}</div>
        </Surface>
      ))}
    </div>
  );
}

/** v6.8.8.10 s2 (0.4): a finished check-up's CSV name: `locai-tia-checkup-<brain>-YYYY-MM-DD-HH-MM.csv`, the brain being the
 *  local profile it ran on (gemma4-e4b) or the brain's own id, in letters, digits, dots and dashes; the time is local. Pure. */
export function checkupRunFileName(r: Pick<BrainRun, 'brainId' | 'at' | 'localModel'>): string {
  const brain = String(r.localModel || r.brainId || 'brain').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'brain';
  const d = new Date(r.at), two = (n: number) => String(n).padStart(2, '0');
  return `locai-tia-checkup-${brain}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}-${two(d.getMinutes())}.csv`;
}

/** K4: what the last runs left, one row per brain: the private cloud's lines, the steps not run (6C K5), a failed run (kept
 *  until he dismisses it), and each brain's replay result with its sentences and Export. */
export function CheckResults({ run }: { run: CheckRun }) {
  const last = run.lastCheckup, list = run.list;
  const subjectName = (s: string) => list?.subjects?.[s] ?? s, skillNameOf = (id: string) => list?.skills.find(k => k.id === id)?.name ?? id;
  const replays = run.runs.filter(r => r.replay);
  return (
    <div className="sk-results" data-sk-results-rows>
      {run.runs.filter(r => r.checkup).map(r => (
        <p key={`${r.check}:${r.brainId}`} className="ins-fine" data-sk-run-row={r.brainId}>{r.name} · {r.check === 'full' ? 'Full check-up' : 'Quick check-up'} · {r.state === 'done' ? 'finished' : r.state === 'stopped' ? 'stopped, nothing more was run' : `finished with errors: ${r.checkup?.reason ?? 'unknown reason'}`}{r.checkup?.results?.length ? ` · ${r.checkup.results.reduce((n, x) => n + x.passed, 0)} of ${r.checkup.results.reduce((n, x) => n + x.samples, 0)} right` : ''}
          {/* v6.8.8.10 s2 (0.4). Cause (Ty 12-20: Latest results had only "Export all", 3,857 rows across 35 runs): each finished
              check-up row exports its own run, named with its brain and when it ran. */}
          {r.state !== 'failed' && r.checkup?.runId && <> · <Button variant="quiet" size="sm" onClick={() => void downloadTelemetryExport('checkup', 'csv', checkupRunFileName(r), r.checkup!.runId)} data-sk-export-checkup={r.checkup.runId}>Export CSV</Button></>}</p>
      ))}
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
      {/* v6.8.8.10 s1 (0.5). Cause (Ty 12-20): each brain's replay result says which brain ran it, with its own Export CSV beside it. */}
      {replays.map(r => <div key={r.brainId} data-sk-replay-brain={r.brainId}><p className="ins-line-label" data-sk-replay-brain-name>{r.name} · Conversation replay · {r.state === 'done' ? 'finished' : r.state === 'stopped' ? 'stopped' : 'finished with errors'}</p><ReplayResults result={r.replay!} brain={r.name} /></div>)}
    </div>
  );
}

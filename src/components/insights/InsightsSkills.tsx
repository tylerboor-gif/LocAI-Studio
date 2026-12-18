// ── InsightsSkills (v6.8.7.2 D5) — is TAI any good? One card per skill, Apple beside Qwen ──
// Run controls first (the time estimate is shown before anything starts; nothing starts without a click), then each skill:
// verdict, pass rate, trend across runs, and the questions it got wrong so Ty can see why a skill dropped. "Understands
// what you're asking" also shows LocAI's keyword rules, scored in this browser, beside Apple's decision.
import { seatedName } from '../../utils/tai/localModels';   // v6.8.8.9 s5 (0.4)
import { useMemo } from 'react';
import { Button, ButtonRow, Surface, SurfaceHead, Toggle, Trend, Verdict as VerdictBlock } from '../ui';
import { downloadTelemetryExport } from '../../utils/tai/telemetry/client';
import { callLine } from '../../utils/tai/insights/client';
import { overviewView } from '../../utils/tai/insights/view';
import { skillMeaning } from '../../utils/tai/insights/verdicts';
import { agreementLine, engineLabel, judgeAgreementOf, keywordResult, skillRows, ROUTING_SKILL, type SkillColumn } from '../../utils/tai/insights/skillsView';
import { useCheckup, minutes } from './useCheckup';
import { TeachHer } from './TeachHer';
import { ReplayArrangementPills, ReplayButton, ReplayOverrideLines, ReplayResults, ReplayRunAnyway, replayStateLine, useConversationReplay } from './ConversationReplay';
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

export function InsightsSkills({ summary, error, reload, model, visible, open }: InsightsTabProps) {
  const checkup = useCheckup(visible, reload);
  // v6.8.8.7 Gate R: the conversation replay, in the check-up row (one runs at a time).
  const replay = useConversationReplay();
  const routingShown = !!summary && (checkup.list?.skills?.some(s => s.id === ROUTING_SKILL) ?? summary.skills.some(h => h.skillId === ROUTING_SKILL)) && model !== 'qwen';
  const routingSize = summary?.skills.find(h => h.skillId === ROUTING_SKILL && h.subject === 'router-apple')?.runs[0]?.size ?? 'quick';
  const keywords = useMemo(() => (visible && routingShown ? keywordResult(routingSize) : null), [visible, routingShown, routingSize]);
  const rows = useMemo(() => (summary ? skillRows(summary, checkup.list, model, keywords) : []), [summary, checkup.list, model, keywords]);
  const due = useMemo(() => (summary ? overviewView(summary, null, { currentOsBuild: summary.hardware[summary.hardware.length - 1]?.osBuild ?? null }).checkupDue : null), [summary]);
  const agreement = agreementLine(judgeAgreementOf(summary));

  if (error) return <Gap>{error}</Gap>;
  if (!summary) return <Gap>Reading how each skill is doing…</Gap>;
  const idle = !checkup.running && !replay.running;
  return (
    <div className="sk-page" data-ins-skills>
      <Surface data-sk-run>
        <SurfaceHead title="Check-up" help="Asks the brains TIA uses (Apple on this Mac, Apple's routing decision and Apple's private cloud) a fixed set of questions and scores the answers. Nothing starts until you click." />
        {due && <p className="sk-due" role="status" data-sk-due>{due} A new check-up would show whether anything changed.</p>}
        {!summary.lastCheckup && <p className="ins-fine">No check-up has run yet.</p>}
        <ButtonRow>
          <Button variant="primary" disabled={!idle || !checkup.status} onClick={() => void checkup.start('quick')} data-sk-start-quick>Quick check-up · {checkup.estimate('quick')}</Button>
          <Button variant="secondary" disabled={!idle || !checkup.status} onClick={() => void checkup.start('full')} data-sk-start-full>Full check-up · {checkup.estimate('full')}</Button>
          {/* v6.8.8.9 s2 (G1): a check-up that costs nothing: on this Mac only; its line says so before he presses it. */}
          {checkup.onThisMac && <Button variant="secondary" disabled={!idle || !checkup.status} onClick={() => void checkup.startOnThisMac()} data-sk-start-mac title={checkup.onThisMac.line}>On this Mac only · {checkup.onThisMac.estimate}</Button>}
          {checkup.otherLocal.map(m => <Button key={m.key} variant="secondary" disabled={!idle || !checkup.status} onClick={() => void checkup.startLocalModel(m.key)} data-sk-start-local={m.key} title={`${m.label} on this Mac: 0 private-cloud calls, $0.`}>{m.label} · {checkup.otherLocalEstimate}</Button>)}
          {checkup.running && <Button variant="quiet" onClick={() => void checkup.cancel()} data-sk-cancel>Stop</Button>}
          <Button variant="quiet" disabled={!summary.lastCheckup} onClick={() => void downloadTelemetryExport('checkup', 'csv', `locai-tai-checkups-${new Date().toISOString().slice(0, 10)}.csv`)} data-sk-export-all>Export all</Button>
        </ButtonRow>
        {idle && checkup.onThisMac && <p className="ins-fine" role="status" data-sk-mac-plan>On this Mac only: {checkup.onThisMac.line}</p>}
        {/* v6.8.8.7 s4 (M1, Ty 12-08: two "Run it anyway" buttons, "neither in spots that really make sense"): each check that
            costs private-cloud calls is its own row: its button, "Run it anyway" beside it when the budget refuses it, and
            the cost line under that row. One per check; nothing floats between rows. */}
        {checkup.privateCloud && checkup.privateCloud.calls > 0 && <div className="sk-check-row" data-sk-check-row="pcc">
          <ButtonRow>
            {/* v6.8.8.2 Gate A: Apple's private cloud alone, never part of the runs above; its cost in calls is on the button. */}
            <Button variant="secondary" disabled={!idle || !checkup.status || checkup.privateCloud.plan?.allowed === false} onClick={() => void checkup.startPrivateCloud()} data-sk-start-pcc
              title={checkup.privateCloud.plan?.line || "Asks Apple's private cloud the quick questions of six skills, through macOS's fm serve. Each answer spends one call of its allowance."}>
              Check-up · Private cloud · about {checkup.privateCloud.calls} calls · {minutes(checkup.privateCloud.estimateMs)}</Button>
            {idle && checkup.privateCloud.plan && !checkup.privateCloud.plan.allowed && checkup.privateCloud.plan.overridable &&
              <Button variant="secondary" size="sm" disabled={!checkup.status} onClick={() => void checkup.startPrivateCloud({ override: true })} data-sk-pcc-run-anyway>Run it anyway</Button>}
          </ButtonRow>
          {/* v6.8.8.7 s2 (A4): what it would spend and what is left, said before it starts; F3: refused by the budget (never
              Apple's limit), what running it anyway would spend and leave. */}
          {idle && checkup.privateCloud.plan && <p className="ins-fine" role="status" data-sk-pcc-plan={checkup.privateCloud.plan.allowed ? 'allowed' : 'not-now'}>{checkup.privateCloud.plan.line}</p>}
          {idle && checkup.privateCloud.plan && !checkup.privateCloud.plan.allowed && checkup.privateCloud.plan.overridable && <p className="ins-fine" role="status" data-sk-pcc-anyway>{checkup.privateCloud.plan.overrideLine}</p>}
        </div>}
        <div className="sk-check-row" data-sk-check-row="replay">
          <ReplayArrangementPills replay={replay} />
          <ButtonRow>
            <ReplayButton replay={replay} disabled={!idle} />
            <ReplayRunAnyway replay={replay} />
          </ButtonRow>
          <ReplayOverrideLines replay={replay} />
        </div>
        {/* v6.8.8.8 s8 (Gate M2, N1): a lesson he starts, beside the check-ups. */}
        <TeachHer disabled={!idle || replay.running} />
        {/* v6.8.8.8 s8 (R5): his switch for reading Mac commands moved to Abilities › This Mac, one pill per kind. */}
        <p className="ins-fine" role="status" data-sk-replay-state>{replayStateLine(replay.progress, replay.running, replay.silent)}</p>
        {!replay.running && replay.result && <ReplayResults result={replay.result} />}
        {idle && checkup.status?.firstRun && <p className="ins-fine" data-sk-first>The first check-up gets ready first (first time only), so it takes longer.</p>}
        <div className="sk-with-qwen"><span className="ui-setting-label">Also check {seatedName()}</span><Toggle label={`Also check ${seatedName()}`} checked={checkup.withQwen} onChange={checkup.setWithQwen} disabled={!idle} data-sk-with-qwen />
          <span className="ins-fine">{checkup.qwenLoaded ? `${seatedName()} is loaded now.` : `${seatedName()} is not loaded; switching this on loads her for the check-up.`}</span></div>
        {(checkup.stateLine || checkup.error) && <p className="ins-run-state" role="status" data-sk-state>{checkup.error ?? checkup.stateLine}</p>}
        {checkup.failed && <div className="sk-failed" role="alert" data-sk-failed={checkup.failed.runId}>
          <p className="ins-line-label">The last check-up had errors</p>
          {(checkup.failed.failures?.length ?? 0) === 0 && <p className="ins-fine">{checkup.failed.reason ?? 'No reason was recorded.'}</p>}
          <ul className="ins-fine">{(checkup.failed.failures ?? []).map(f => <li key={`${f.skillId}:${f.subject}`} data-sk-failure-step={`${f.skillId}:${f.subject}`}>
            {checkup.list?.subjects?.[f.subject] ?? f.subject} · {checkup.list?.skills.find(k => k.id === f.skillId)?.name ?? f.skillId}: {f.reason}
          </li>)}</ul>
          <Button variant="quiet" size="sm" onClick={() => void checkup.dismissFailed()} data-sk-failed-dismiss>Dismiss</Button>
        </div>}
        {!checkup.running && checkup.run?.pccCalls && checkup.run.results?.some(x => x.subject === 'pcc') && <ul className="ins-fine" data-sk-pcc-results>
          {checkup.run.results.filter(x => x.subject === 'pcc').map(x => <li key={x.skillId} data-sk-pcc-result={x.skillId}>{checkup.list?.skills.find(k => k.id === x.skillId)?.name ?? x.skillId} · private cloud {x.passed} of {x.samples}{x.notRun ? ` · ${x.notRun} not run (the call failed: ${(x.calls ?? []).map(callLine).join('; ') || 'no receipt'})` : ''}</li>)}
        </ul>}
        {/* v6.8.8.6 session 6C (K5): a skill that could not run says so in one line, with what its calls got back; it is not scored. */}
        {!checkup.running && (checkup.run?.notRun?.length ?? 0) > 0 && <ul className="ins-fine" data-sk-not-run>
          {checkup.run!.notRun!.map(n => <li key={`${n.skillId}:${n.subject}`} data-sk-not-run-step={`${n.skillId}:${n.subject}`}>
            {checkup.list?.subjects?.[n.subject] ?? n.subject} · {checkup.list?.skills.find(k => k.id === n.skillId)?.name ?? n.skillId}: {n.reason.replace(/\.$/, '')}.{n.calls?.length ? ` ${n.calls.length} ${n.calls.length === 1 ? 'call' : 'calls'}: ${n.calls.map(callLine).join('; ')}.` : ''}
          </li>)}
        </ul>}
        {checkup.running && checkup.run && <progress className="sk-progress" max={checkup.run.total ?? 0} value={checkup.run.done} aria-label="Check-up progress" data-sk-progress />}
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

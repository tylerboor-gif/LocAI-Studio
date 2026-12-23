// ── InsightsSkills (v6.8.7.2 D5; v6.8.8.11 session 5, Gate C4) — is TIA any good? Her skills, on Check-up › Scoreboard ──
// One compact card per skill: each brain's verdict and pass rate side by side. Its detail (what the skill is, the trend across runs,
// the questions she missed, each run's export) opens on demand, and says what the numbers mean once, not once per brain. "Understands
// what you're asking" also shows LocAI's keyword rules, scored in this browser, beside Apple's decision.
import { useMemo } from 'react';
import { Button, Card, CardGrid, DetailPill, Surface, SurfaceHead, Trend, Verdict as VerdictBlock } from '../ui';
import { downloadTelemetryExport } from '../../utils/tai/telemetry/client';
import { skillMeaning } from '../../utils/tai/insights/verdicts';
import { agreementLine, engineLabel, judgeAgreementOf, keywordResult, skillRows, ROUTING_SKILL, type SkillColumn } from '../../utils/tai/insights/skillsView';
import type { BrainRun } from './useCheckRun';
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

/** A brain's line on a skill's card: its name, a bar, its verdict and its rate. */
function SkillBar({ col }: { col: SkillColumn }) {
  const v = col.view;
  return <li data-sk-bar={col.id} data-ins-verdict={v.verdict.word}>
    <span className="ins-bar-label">{col.name}</span>
    <span className="ins-bar" aria-hidden><span className={`ins-bar-fill is-${levelOf(v.verdict)}`} style={{ width: `${v.passRate ?? 0}%` }} /></span>
    <VerdictBlock verdict={levelOf(v.verdict)} />
    <span className="ins-bar-value">{v.speed ? (v.speed.seconds == null ? '—' : `${v.speed.seconds} s`) : v.passRate == null ? '—' : `${v.passRate}%`}</span>
  </li>;
}
/** The explanation worth reading first: the poorest measured brain's, else the first one's. Pure. */
const worst = (cols: readonly SkillColumn[]) => [...cols].sort((a, b) => ({ struggling: 0, ok: 1, good: 2, unknown: 3 })[levelOf(a.view.verdict)] - ({ struggling: 0, ok: 1, good: 2, unknown: 3 })[levelOf(b.view.verdict)])[0];

export function InsightsSkills({ summary, model, visible, open, brain, checkRun }: InsightsTabProps) {
  const pick = brain && brain !== 'all' ? brain : model;
  const list = checkRun?.list ?? null;
  const routingShown = !!summary && (list?.skills?.some(s => s.id === ROUTING_SKILL) ?? summary.skills.some(h => h.skillId === ROUTING_SKILL)) && (pick === 'both' || pick === 'apple');
  const routingSize = summary?.skills.find(h => h.skillId === ROUTING_SKILL && h.subject === 'router-apple')?.runs[0]?.size ?? 'quick';
  const keywords = useMemo(() => (visible && routingShown ? keywordResult(routingSize) : null), [visible, routingShown, routingSize]);
  const rows = useMemo(() => (summary ? skillRows(summary, list, pick, keywords) : []), [summary, list, pick, keywords]);
  const agreement = agreementLine(judgeAgreementOf(summary));
  if (!summary) return null;
  return (
    <Surface className="ins-wide" data-ins-skills>
      <SurfaceHead title="Skills" help="How often each brain gets a kind of question right. Open one for its trend and what she missed." />
      {rows.length === 0 && <Gap>No skills checked yet. Run a check-up to see how TIA does.</Gap>}
      {rows.length > 0 && <CardGrid className="sk-grid">{rows.map(r => {
        const lead = worst(r.columns);
        return <Card key={r.skillId} title={r.name} data-sk-skill={r.skillId} description={skillMeaning(r.skillId) ? <span data-sk-meaning>{skillMeaning(r.skillId)}</span> : undefined}>
          {r.columns.length > 0 && <ul className="ins-bars" aria-label={`${r.name}, by brain`}>{r.columns.map(c => <SkillBar key={c.id} col={c} />)}</ul>}
          {r.qwenNote && <Gap>{r.qwenNote}</Gap>}
          {r.columns.length > 0 && <DetailPill title={`${r.name}: detail`} data-sk-detail={r.skillId}>
            {r.judged && <p className="ins-fine" data-sk-judged>Judged by Apple's model · <span data-sk-agreement>{agreement}</span></p>}
            <div className={`sk-cols${r.columns.length > 1 ? ' is-pair' : ''}`}>{r.columns.map(c => <Column key={c.id} col={c} open={open} />)}</div>
            {lead && <WhatThisMeans v={lead.view.verdict} plain />}
          </DetailPill>}
        </Card>;
      })}</CardGrid>}
    </Surface>
  );
}

/** v6.8.8.10 s2 (0.4): a finished check-up's CSV name: `locai-tia-checkup-<brain>-YYYY-MM-DD-HH-MM.csv`, the brain being the
 *  local profile it ran on (gemma4-e4b) or the brain's own id, in letters, digits, dots and dashes; the time is local. Pure. */
export function checkupRunFileName(r: Pick<BrainRun, 'brainId' | 'at' | 'localModel'>): string {
  const brain = String(r.localModel || r.brainId || 'brain').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'brain';
  const d = new Date(r.at), two = (n: number) => String(n).padStart(2, '0');
  return `locai-tia-checkup-${brain}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}-${two(d.getMinutes())}.csv`;
}

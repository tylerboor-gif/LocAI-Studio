// ── InsightsScoreboard.tsx (v6.8.8.11 session 5, Gate C4; Ty 12-22, locked) — Check-up › Scoreboard: how her brains are doing ──
// The old Overview and Skills as one page, under the run card (TaiModelsLens): the headline; one compact card for each brain that has
// numbers in the period (the ones with none are named in one line, never drawn empty); what the last checks found; her skills; what
// changed; and what her sleep pass learned about reading his commands (it stood on Today). How the Mac copes is System & Spend's.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { seatedName, localModelOf } from '../../utils/tai/localModels';
import { Button, Card, CardGrid, Donut, Surface, SurfaceHead } from '../ui';
import { APPLE_ID, brainList } from '../../utils/tai/brains/brainList';
import { ALL_BRAINS, brainHue, pickHas } from './BrainRows';
import { getStallSnapshot, subscribeStalls } from '../../utils/perf/stallMonitor';
import { downloadTelemetryExport } from '../../utils/tai/telemetry/client';
import { liveHealth, type HardwareSample } from '../../utils/tai/insights/client';
import { overviewView } from '../../utils/tai/insights/view';
import { TaiReadIdeas } from '../MacReadScore';
import { brainRunLine, recentStalls, storedScore } from './brainScores';
import { CheckResults } from './CheckResults';
import { InsightsSkills } from './InsightsSkills';
import { Gap, VerdictLine, ago } from './parts';
import type { InsightsTabProps } from './types';

export function InsightsScoreboard(props: InsightsTabProps) {
  const { summary, error, visible, open, brains: given, brain = ALL_BRAINS, checkRun } = props;
  const brains = useMemo(() => given ?? brainList(), [given]);
  const [live, setLive] = useState<HardwareSample | null>(null);
  useEffect(() => { if (!visible) return; const ac = new AbortController(); liveHealth(ac.signal).then(setLive).catch(() => undefined); return () => ac.abort(); }, [visible]);
  useSyncExternalStore(subscribeStalls, getStallSnapshot);
  const view = useMemo(() => (summary ? overviewView(summary, live, { stalls: recentStalls(), currentOsBuild: live?.osBuild ?? null }) : null), [summary, live]);
  const runs = checkRun?.runs ?? [];

  if (error) return <Gap>{error}</Gap>;
  if (!view || !summary) return <Gap>Reading how TIA is doing…</Gap>;
  if (view.empty) return (
    <div className="ins-grid" data-ins-overview data-ins-empty>
      <Surface className="ins-wide">
        <SurfaceHead title="How is TIA doing?" />
        <p>A check-up asks Apple's on-device model and {seatedName()} a fixed set of questions on this Mac (how well each understands you, follows instructions, uses tools and stays fast) and scores the answers. Run one above: pick a check and a brain, then Start.</p>
      </Surface>
      {checkRun && (runs.length > 0 || checkRun.failed) && <Surface className="ins-wide" data-sk-results><SurfaceHead title="Latest results" /><CheckResults run={checkRun} /></Surface>}
    </div>
  );
  const cards = brains.filter(b => pickHas(brain, b.id)).map(b => {
    const local = b.kind === 'local' && b.key ? summary.localModels?.[b.key] ?? (localModelOf(b.key) && b.key === 'qwen3.5-4b' && !summary.localModels ? summary.models.qwen : null) : null;
    const c = b.id === APPLE_ID ? view.models.apple : local ? overviewView({ ...summary, models: { ...summary.models, qwen: local } }, live, { qwenName: b.name }).models.qwen : null;
    const mine = runs.filter(r => r.brainId === b.id), stored = storedScore(summary, b);
    return { b, c, mine, stored, numbers: b.hasNumbers || !!c?.turns || mine.length > 0 || !!stored };
  });
  const shown = cards.filter(x => x.numbers), quiet = cards.filter(x => !x.numbers);
  return (
    <div className="ins-grid" data-ins-overview data-ins-scoreboard>
      <Surface className="ins-wide ins-headline" data-ins-headline>
        <p className="ins-headline-text">{view.headline}</p>
        <p className="ins-fine">Worked out {ago(view.computedAt)} from this Mac's own records.</p>
        {view.checkupDue && <p className="ins-fine" role="status" data-sk-due>{view.checkupDue} A new check-up would show whether anything changed.</p>}
      </Surface>
      <section className="ins-wide" aria-label="Her brains" data-ins-brain-strip>
        <CardGrid>{shown.map(({ b, c, mine, stored }) => <Card key={b.id} data-ins-model-card={b.id === APPLE_ID ? 'apple' : b.kind === 'local' ? 'qwen' : b.id} data-ins-brain-card={b.id} data-provider={b.tint} data-brain-numbers="yes"
          title={<><span className="ui-dot" data-hue={brainHue(b)} aria-hidden="true" /> {b.name}</>} description={c?.role}
          control={b.id === APPLE_ID || b.kind === 'local' ? <Button variant="quiet" size="sm" onClick={() => open('health', { model: b.id === APPLE_ID ? 'apple' : 'qwen' })}>View details</Button> : undefined}
          foot={`${c ? c.turns : b.turns} turn${(c ? c.turns : b.turns) === 1 ? '' : 's'} in this period${c ? ` · last used ${ago(c.lastUsed)}` : ''}`}>
          {c && <VerdictLine label="Time to first words" v={c.speed.firstWords} plain />}
          {c && <VerdictLine label="Skills" v={c.skills} plain />}
          {stored && !c && <p className="ins-line-value" data-ins-brain-stored>Latest check-up: {stored.passed} of {stored.samples} right · {ago(stored.at)}</p>}
          {mine.map(r => <p key={r.check} className="ins-line-value" data-ins-brain-run={r.check}>{brainRunLine(r)}</p>)}
        </Card>)}</CardGrid>
        {quiet.length > 0 && <p className="ins-fine" data-ins-brains-quiet>Nothing in this period: {quiet.map(x => x.b.name).join(', ')}.</p>}
      </section>
      <Surface className="ins-wide" data-sk-results>
        <SurfaceHead title="Latest results" help={view.lastCheckup ? `The last check-up ran ${ago(view.lastCheckup.at)}${view.lastCheckup.osBuild ? ` · macOS ${view.lastCheckup.osBuild}` : ''} · ${view.lastCheckup.size === 'full' ? 'full' : 'quick'}` : 'No check-up has run yet.'}
          actions={<Button variant="quiet" size="sm" disabled={!summary.lastCheckup} onClick={() => void downloadTelemetryExport('checkup', 'csv', `locai-tai-checkups-${new Date().toISOString().slice(0, 10)}.csv`)} data-sk-export-all>Export all</Button>} />
        {view.lastCheckup && <div data-ins-latest-checkup><Donut label="Answers in the latest check-up" segments={view.donut} centre={<span>{view.donut.reduce((n, s) => n + s.value, 0)}<small> answers</small></span>} /></div>}
        {checkRun && <CheckResults run={checkRun} />}
      </Surface>
      <InsightsSkills {...props} />
      <Surface className="ins-wide" data-ins-what-changed>
        <SurfaceHead title="What changed" />
        {view.changes.length ? <ul className="ins-changes">{view.changes.map(l => <li key={l}>{l}</li>)}</ul> : <Gap>Nothing has changed enough to mention.</Gap>}
      </Surface>
      <div className="ins-wide"><TaiReadIdeas /></div>
    </div>
  );
}

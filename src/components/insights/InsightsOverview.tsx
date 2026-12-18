// ── InsightsOverview (v6.8.7.2 D3) — "How is TAI doing?" ──
// The same grid as the Governor Overview: a headline card, one card per model, the latest check-up, skills by type, the
// Mac right now, and what changed. The Mac strip is read once when the tab opens (no polling here; Health is live).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { seatedName } from '../../utils/tai/localModels';
import { Button, ButtonRow, Donut, Surface, SurfaceHead, Verdict as VerdictBlock } from '../ui';
import { getStallSnapshot, subscribeStalls } from '../../utils/perf/stallMonitor';
import { liveHealth, type HardwareSample } from '../../utils/tai/insights/client';
import { overviewView } from '../../utils/tai/insights/view';
import { useCheckup } from './useCheckup';
import { Gap, VerdictLine, VerdictMeter, ago, levelOf } from './parts';
import type { InsightsTabProps } from './types';

export const STALL_WINDOW_MS = 10 * 60_000;
export const STALL_MIN_MS = 200;
/** Stalls over 200 ms in the last 10 minutes, or null when this browser can't watch for them. */
export function recentStalls(now = Date.now()): number | null {
  const s = getStallSnapshot();
  if (!s.running && !s.stalls.length) return null;
  return s.stalls.filter(x => x.durationMs > STALL_MIN_MS && now - x.at <= STALL_WINDOW_MS && !x.detail?.pageHidden).length;
}

export function InsightsOverview({ summary, error, reload, visible, open }: InsightsTabProps) {
  const [live, setLive] = useState<HardwareSample | null>(null);
  useEffect(() => { if (!visible) return; const ac = new AbortController(); liveHealth(ac.signal).then(setLive).catch(() => undefined); return () => ac.abort(); }, [visible]);
  useSyncExternalStore(subscribeStalls, getStallSnapshot);
  const checkup = useCheckup(visible, reload);
  const view = useMemo(() => (summary ? overviewView(summary, live, { stalls: recentStalls(), currentOsBuild: live?.osBuild ?? null }) : null), [summary, live]);

  if (error) return <Gap>{error}</Gap>;
  if (!view) return <Gap>Reading how TIA is doing…</Gap>;
  const runButton = (
    <ButtonRow>
      <Button variant="primary" onClick={() => void checkup.start('quick')} disabled={checkup.running || !checkup.status} data-ins-run-checkup>
        Run a check-up · {checkup.estimate('quick')}
      </Button>
      {checkup.running && <Button variant="quiet" onClick={() => void checkup.cancel()} data-ins-cancel-checkup>Stop</Button>}
    </ButtonRow>
  );
  const runState = (checkup.stateLine || checkup.error) && <p className="ins-run-state" role="status" data-ins-run-state>{checkup.error ?? checkup.stateLine}</p>;

  if (view.empty) {
    return (
      <div className="ins-grid" data-ins-overview data-ins-empty>
        <Surface className="ins-wide">
          <SurfaceHead title="How is TIA doing?" />
          <p>A check-up asks Apple's on-device model and {seatedName()} a fixed set of questions on this Mac (how well each understands you, follows instructions, uses tools and stays fast) and scores the answers. Nothing leaves the Mac. The quick check-up takes {checkup.estimate('quick')}.</p>
          {runButton}{runState}
        </Surface>
      </div>
    );
  }
  return (
    <div className="ins-grid" data-ins-overview>
      <Surface className="ins-wide ins-headline" data-ins-headline>
        <p className="ins-headline-text">{view.headline}</p>
        <p className="ins-fine">Worked out {ago(view.computedAt)} from this Mac's own records.{view.checkupDue ? ` ${view.checkupDue}` : ''}</p>
        {runButton}{runState}
      </Surface>
      {(['apple', 'qwen'] as const).map(m => {
        const c = view.models[m];
        return (
          <Surface key={m} data-ins-model-card={m}>
            <SurfaceHead title={c.name} help={c.role} actions={<Button variant="quiet" size="sm" onClick={() => open('health', { model: m })}>View details</Button>} />
            <VerdictLine label="Time to first words" v={c.speed.firstWords} />
            <VerdictLine label="Writing speed" v={c.speed.writingSpeed} />
            <VerdictLine label="Skills" v={c.skills} />
            <p className="ins-fine">{c.turns} turn{c.turns === 1 ? '' : 's'} in this period · last used {ago(c.lastUsed)}</p>
          </Surface>
        );
      })}
      <Surface data-ins-latest-checkup>
        <SurfaceHead title="Latest check-up" help={view.lastCheckup ? `${ago(view.lastCheckup.at)}${view.lastCheckup.osBuild ? ` · macOS ${view.lastCheckup.osBuild}` : ''} · ${view.lastCheckup.size === 'full' ? 'full' : 'quick'}` : undefined} />
        {view.lastCheckup
          ? <Donut label="Answers in the latest check-up" segments={view.donut} centre={<span>{view.donut.reduce((n, s) => n + s.value, 0)}<small> answers</small></span>} />
          : <Gap>No check-up yet.</Gap>}
      </Surface>
      <Surface data-ins-skills-card>
        <SurfaceHead title="Skills by type" help="Apple on-device" actions={<Button variant="quiet" size="sm" onClick={() => open('skills')}>All skills</Button>} />
        {view.skills.length ? (
          <ul className="ins-bars" aria-label="Pass rate by skill">
            {view.skills.map(s => (
              <li key={`${s.skillId}:${s.subject}`} data-ins-skill={s.skillId}>
                <span className="ins-bar-label">{s.name}</span>
                <span className="ins-bar" aria-hidden><span className={`ins-bar-fill is-${levelOf(s.verdict)}`} style={{ width: `${s.passRate ?? 0}%` }} /></span>
                <VerdictBlock verdict={levelOf(s.verdict)} />
                <span className="ins-bar-value">{s.passRate == null ? 'Not measured' : `${s.passRate}%`}</span>
              </li>
            ))}
          </ul>
        ) : <Gap>No skills checked yet.</Gap>}
      </Surface>
      <Surface className="ins-wide" data-ins-mac-now>
        <SurfaceHead title="The Mac right now" help={view.mac.sampleAt ? `Read ${ago(view.mac.sampleAt)}${view.mac.lowPower ? ' · Low Power Mode is on' : ''}` : 'Not read yet'} />
        <div className="ins-meters">
          <VerdictMeter label="Memory" v={view.mac.memory} />
          <VerdictMeter label="Heat" v={view.mac.heat} />
          <VerdictMeter label="Speed (Apple's first words)" v={view.models.apple.speed.firstWords} />
          <VerdictMeter label="Responsiveness" v={view.mac.responsiveness} />
        </div>
      </Surface>
      <Surface className="ins-wide" data-ins-what-changed>
        <SurfaceHead title="What changed" />
        {view.changes.length ? <ul className="ins-changes">{view.changes.map(l => <li key={l}>{l}</li>)}</ul> : <Gap>Nothing has changed enough to mention.</Gap>}
      </Surface>
    </div>
  );
}

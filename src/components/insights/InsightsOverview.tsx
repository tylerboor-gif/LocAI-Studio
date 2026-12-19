// ── InsightsOverview (v6.8.7.2 D3) — "How is TAI doing?" ──
// The same grid as the Governor Overview: a headline card, one card per model, the latest check-up, skills by type, the
// Mac right now, and what changed. The Mac strip is read once when the tab opens (no polling here; Health is live).
// v6.8.8.9 s9 (Gates B1, K4): one card per brain from the one list (her last result on each check, and whether it moved),
// the picked brain alone when one is picked; a brain with nothing in the period is its name with no numbers. The run
// button became the page's run card (CheckRunCard.tsx).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { seatedName } from '../../utils/tai/localModels';
import { Button, Donut, Surface, SurfaceHead, Verdict as VerdictBlock } from '../ui';
import { APPLE_ID, PCC_ID, brainList, type BrainEntry } from '../../utils/tai/brains/brainList';
import { localModelOf } from '../../utils/tai/localModels';
import { ALL_BRAINS, brainHue, pickHas } from './BrainRows';
import type { BrainRun } from './useCheckRun';
import { getStallSnapshot, subscribeStalls } from '../../utils/perf/stallMonitor';
import { liveHealth, type HardwareSample, type InsightsSummary } from '../../utils/tai/insights/client';
import { overviewView } from '../../utils/tai/insights/view';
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

const CHECK_WORDS: Record<BrainRun['check'], string> = { quick: 'Quick check-up', full: 'Full check-up', replay: 'Conversation replay' };
/** A brain's last result on a check, in words: "Conversation replay · 27 of 30 right · just now". Pure. */
export function brainRunLine(r: BrainRun, now = Date.now()): string {
  const score = r.replay ? `${r.replay.judged.filter(j => j.right).length} of ${r.replay.judged.length} right`
    : r.checkup?.results?.length ? `${r.checkup.results.reduce((n, x) => n + x.passed, 0)} of ${r.checkup.results.reduce((n, x) => n + x.samples, 0)} right` : r.state === 'done' ? 'finished' : 'no score';
  return `${CHECK_WORDS[r.check]} · ${r.state === 'stopped' ? 'stopped' : r.state === 'failed' ? 'had errors' : score} · ${ago(r.at, now)}`;
}
/** A brain's latest stored check-up pass rate (from the summary's skill history for its subject), or null. Pure. */
export function storedScore(summary: InsightsSummary, b: BrainEntry): { passed: number; samples: number; at: number } | null {
  const subject = b.id === APPLE_ID ? 'apple' : b.id === PCC_ID ? 'pcc' : b.kind === 'local' ? 'qwen' : null;
  if (!subject) return null;
  const runs = summary.skills.filter(h => h.subject === subject).flatMap(h => h.runs.filter(r => b.kind !== 'local' || (r.localModel ?? 'qwen3.5-4b') === b.key).slice(0, 1));
  return runs.length ? { passed: runs.reduce((n, r) => n + r.passed, 0), samples: runs.reduce((n, r) => n + r.samples, 0), at: Math.max(...runs.map(r => r.at)) } : null;
}

export function InsightsOverview({ summary, error, visible, open, brains: given, brain = ALL_BRAINS, checkRun }: InsightsTabProps) {
  const brains = useMemo(() => given ?? brainList(), [given]);
  const [live, setLive] = useState<HardwareSample | null>(null);
  useEffect(() => { if (!visible) return; const ac = new AbortController(); liveHealth(ac.signal).then(setLive).catch(() => undefined); return () => ac.abort(); }, [visible]);
  useSyncExternalStore(subscribeStalls, getStallSnapshot);
  const view = useMemo(() => (summary ? overviewView(summary, live, { stalls: recentStalls(), currentOsBuild: live?.osBuild ?? null }) : null), [summary, live]);

  if (error) return <Gap>{error}</Gap>;
  if (!view || !summary) return <Gap>Reading how TIA is doing…</Gap>;
  const runs = checkRun?.runs ?? [];

  if (view.empty) {
    return (
      <div className="ins-grid" data-ins-overview data-ins-empty>
        <Surface className="ins-wide">
          <SurfaceHead title="How is TIA doing?" />
          <p>A check-up asks Apple's on-device model and {seatedName()} a fixed set of questions on this Mac (how well each understands you, follows instructions, uses tools and stays fast) and scores the answers. Run one above: pick a check and a brain, then Start.</p>
        </Surface>
      </div>
    );
  }
  return (
    <div className="ins-grid" data-ins-overview>
      <Surface className="ins-wide ins-headline" data-ins-headline>
        <p className="ins-headline-text">{view.headline}</p>
        <p className="ins-fine">Worked out {ago(view.computedAt)} from this Mac's own records.{view.checkupDue ? ` ${view.checkupDue}` : ''}</p>
      </Surface>
      {brains.filter(b => pickHas(brain, b.id)).map(b => {
        const local = b.kind === 'local' && b.key ? summary.localModels?.[b.key] ?? (localModelOf(b.key) && b.key === 'qwen3.5-4b' && !summary.localModels ? summary.models.qwen : null) : null;
        const c = b.id === APPLE_ID ? view.models.apple : local ? overviewView({ ...summary, models: { ...summary.models, qwen: local } }, live, { qwenName: b.name }).models.qwen : null;
        const mine = runs.filter(r => r.brainId === b.id), stored = storedScore(summary, b);
        const numbers = b.hasNumbers || !!c?.turns || mine.length > 0 || !!stored;
        return (
          <Surface key={b.id} data-ins-model-card={b.id === APPLE_ID ? 'apple' : b.kind === 'local' ? 'qwen' : b.id} data-ins-brain-card={b.id} data-provider={b.tint} data-brain-numbers={numbers ? 'yes' : 'no'}>
            <SurfaceHead title={<><span className="ui-dot" data-hue={brainHue(b)} aria-hidden="true" /> {b.name}</>} help={c?.role} actions={b.id === APPLE_ID || b.kind === 'local' ? <Button variant="quiet" size="sm" onClick={() => open('health', { model: b.id === APPLE_ID ? 'apple' : 'qwen' })}>View details</Button> : undefined} />
            {!numbers ? <p className="ins-fine" data-brain-row-empty>Nothing in this period.</p> : <>
              {c && <VerdictLine label="Time to first words" v={c.speed.firstWords} />}
              {c && <VerdictLine label="Writing speed" v={c.speed.writingSpeed} />}
              {c && <VerdictLine label="Skills" v={c.skills} />}
              {stored && !c && <p className="ins-line-value" data-ins-brain-stored>Latest check-up: {stored.passed} of {stored.samples} right · {ago(stored.at)}</p>}
              {mine.map(r => <p key={r.check} className="ins-line-value" data-ins-brain-run={r.check}>{brainRunLine(r)}</p>)}
              <p className="ins-fine">{c ? c.turns : b.turns} turn{(c ? c.turns : b.turns) === 1 ? '' : 's'} in this period{c ? ` · last used ${ago(c.lastUsed)}` : ''}</p>
            </>}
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

// ── TaiModelsLens (v6.8.7.2 D1; v6.8.8.3 Gate B: TIA › Check-up) — how TIA's onboard models are doing ──
//
// Same look as the Governor lens: the page header row holds the lens control, then the pill tabs; the toolbar holds the
// brain chips and the time range. The summary is read when the lens opens and when the range changes; nothing polls.
// v6.8.8.9 s9 (Gate B1): the brains are the one list (brains/brainList.ts) from the period's turn records, picked with one
// row of chips; (Gate K1) the run card. v6.8.8.11 s5 (Gate C4; Ty 12-22, locked): three views, Scoreboard, System & Spend and Lab
// (insights/labNav.ts), and the run is LocAI's own (insights/checkRunStore.ts), so nothing he does on a page ends it.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { LocalSurfaceHeader } from '../LocalSurfaceHeader';
import { Select } from '../ui';
import { insightsSummary, type InsightsRange, type InsightsSummary } from '../../utils/tai/insights/client';
import { telemetryTurns } from '../../utils/tai/telemetry/client';
import { subscribePaidChoice, paidChoiceRevision } from '../../utils/tai/brains/paidChoice';
import { APPLE_ID, localBrainId, type BrainEntry } from '../../utils/tai/brains/brainList';
import { seatedLocalModel } from '../../utils/tai/localModels';
import { BrainChips, brainsOfRecords, ALL_BRAINS } from './BrainRows';
import { CheckRunCard, CheckRunStrip } from './CheckRunCard';
import { useCheckRun } from './useCheckRun';
import { TAI_TABS, type LabArea, type LegacyTab, type TaiTab } from '../../utils/tai/insights/labNav';
import type { InsightsTabProps, ModelChoice } from './types';
import { InsightsScoreboard } from './InsightsScoreboard';

const InsightsHealth = lazy(() => import('./InsightsHealth').then(m => ({ default: m.InsightsHealth })));
const InsightsLab = lazy(() => import('./InsightsLab').then(m => ({ default: m.InsightsLab })));

/** The older tabs' model filter for a picked brain: Apple, the local model in the seat, or both (every other pick). Pure. */
export const modelOfBrain = (brain: string): ModelChoice => (brain === APPLE_ID ? 'apple' : brain === localBrainId(seatedLocalModel().key) ? 'qwen' : 'both');
const brainOfModel = (m: ModelChoice): string => (m === 'apple' ? APPLE_ID : m === 'qwen' ? localBrainId(seatedLocalModel().key) : ALL_BRAINS);
type TurnRow = Parameters<typeof brainsOfRecords>[0][number] & NonNullable<InsightsTabProps['records']>[number];
/** The Lab areas the brain chips and the time range say something about. */
const CHIPS_IN: ReadonlySet<LabArea> = new Set(['workbench', 'routing', 'turns']);
const RANGES: ReadonlyArray<{ value: InsightsRange; label: string }> = [{ value: 'today', label: 'Today' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }];

export function TaiModelsLens({ active, tab, area = 'workbench', onTab, context, readTurns = telemetryTurns }: { active: boolean; tab: TaiTab; /** the Lab's area */ area?: LabArea; onTab: (tab: TaiTab | LegacyTab, context?: InsightsTabProps['context'], area?: LabArea) => void; context?: InsightsTabProps['context']; /** tests' stand-in for the turn records */ readTurns?: (limit?: number) => Promise<{ turns: TurnRow[] }> }) {
  const [brain, setBrain] = useState<string>(ALL_BRAINS);
  const model = modelOfBrain(brain);
  const [range, setRange] = useState<InsightsRange>('7d');
  const [summary, setSummary] = useState<InsightsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce(n => n + 1), []);
  useEffect(() => {
    if (!active) return;
    const ac = new AbortController();
    insightsSummary(range, ac.signal).then(s => { if (ac.signal.aborted) return; setSummary(s); setError(null); })
      .catch(e => { if (!ac.signal.aborted) setError(/fetch|network|Failed/i.test(String(e?.message)) ? "LocAI isn't answering, so nothing can be read right now. Start LocAI and open this page again." : String(e?.message ?? e)); });
    return () => ac.abort();
  }, [active, range, nonce]);
  useEffect(() => { if (context?.model) setBrain(brainOfModel(context.model)); }, [context]);
  // B1: the period's turn records, counted by who answered (read with the summary; nothing polls).
  const [records, setRecords] = useState<TurnRow[]>([]);
  useEffect(() => { if (!active) return; let live = true; readTurns(1000).then(r => { if (live) setRecords(r.turns ?? []); }, () => undefined); return () => { live = false; }; }, [active, range, nonce, readTurns]);
  const paidRev = useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  const run = useCheckRun(active, useMemo(() => brainsOfRecords([], {}), [paidRev]), reload);
  const brains: BrainEntry[] = useMemo(() => brainsOfRecords(records, { since: summary?.since, installed: run.list?.localModels?.map(m => m.key) ?? null }), [records, summary?.since, run.list, paidRev]);

  const props: InsightsTabProps = { summary, error, reload, model, range, visible: active, open: (t, c) => onTab(t, c), context, brains, brain, pickBrain: setBrain, checkRun: run, records };
  const body: Record<TaiTab, ReactNode> = {
    scoreboard: <InsightsScoreboard {...props} />,
    health: <InsightsHealth {...props} />,
    lab: <InsightsLab {...props} area={area} onArea={a => onTab('lab', undefined, a)} />,
  };
  return (
    <section className="decision-lab ins-lens" aria-label="Check-up" data-workspace-root="decision-lab" data-workspace-scroll data-ins-lens data-ins-tab={tab}>
      <LocalSurfaceHeader label="Check-up views" surface="tia-checkup" active={active}>
        {TAI_TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} data-ins-tab-button={t.id} onClick={() => onTab(t.id)}>{t.label}</button>
        ))}
      </LocalSurfaceHeader>
      {(tab !== 'lab' || CHIPS_IN.has(area)) && <div className="dl-toolbar ins-toolbar" data-ins-toolbar>
        <BrainChips brains={brains} value={brain} onChange={setBrain} />
        <Select label="Time range" value={range} options={RANGES} onChange={setRange} width="sm" />
      </div>}
      {/* v6.8.8.11 s5 (Gate C4): the run card is the Scoreboard's; elsewhere a run that goes on is one line with its Stop. */}
      {tab === 'scoreboard' ? <CheckRunCard run={run} /> : <CheckRunStrip run={run} onOpen={() => onTab('scoreboard')} />}
      <Suspense fallback={<p role="status">Opening…</p>}>{body[tab]}</Suspense>
    </section>
  );
}

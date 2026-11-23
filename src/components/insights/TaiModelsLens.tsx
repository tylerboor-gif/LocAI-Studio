// ── TaiModelsLens (v6.8.7.2 D1) — the Decision Lab's default lens: how TAI's onboard models are doing ──
//
// Same look as the Governor lens: the page header row holds the lens control, then the pill tabs; the toolbar holds the
// Model and time-range choices. The summary is read when the lens opens and when the range changes; nothing polls.
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { LocalSurfaceHeader } from '../LocalSurfaceHeader';
import { Select } from '../ui';
import { insightsSummary, type InsightsRange, type InsightsSummary } from '../../utils/tai/insights/client';
import { TAI_TABS, type TaiTab } from '../../utils/tai/insights/labNav';
import type { InsightsTabProps, ModelChoice } from './types';
import { InsightsOverview } from './InsightsOverview';

const InsightsHealth = lazy(() => import('./InsightsHealth').then(m => ({ default: m.InsightsHealth })));
const InsightsSkills = lazy(() => import('./InsightsSkills').then(m => ({ default: m.InsightsSkills })));
const InsightsRouting = lazy(() => import('./InsightsRouting').then(m => ({ default: m.InsightsRouting })));
const InsightsTurns = lazy(() => import('./InsightsTurns').then(m => ({ default: m.InsightsTurns })));
const InsightsWorkbench = lazy(() => import('./InsightsWorkbench').then(m => ({ default: m.InsightsWorkbench })));

const MODELS: ReadonlyArray<{ value: ModelChoice; label: string }> = [{ value: 'both', label: 'Both' }, { value: 'apple', label: 'Apple on-device' }, { value: 'qwen', label: 'Qwen' }];
const RANGES: ReadonlyArray<{ value: InsightsRange; label: string }> = [{ value: 'today', label: 'Today' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }];

export function TaiModelsLens({ active, lens, tab, onTab, context }: { active: boolean; lens: ReactNode; tab: TaiTab; onTab: (tab: TaiTab, context?: InsightsTabProps['context']) => void; context?: InsightsTabProps['context'] }) {
  const [model, setModel] = useState<ModelChoice>('both');
  const [range, setRange] = useState<InsightsRange>('7d');
  const [summary, setSummary] = useState<InsightsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce(n => n + 1), []);
  useEffect(() => {
    if (!active) return;
    const ac = new AbortController();
    insightsSummary(range, ac.signal).then(s => { setSummary(s); setError(null); })
      .catch(e => { if (!ac.signal.aborted) setError(/fetch|network|Failed/i.test(String(e?.message)) ? "LocAI isn't answering, so nothing can be read right now. Start LocAI and open this page again." : String(e?.message ?? e)); });
    return () => ac.abort();
  }, [active, range, nonce]);
  useEffect(() => { if (context?.model) setModel(context.model); }, [context]);

  const props: InsightsTabProps = { summary, error, reload, model, range, visible: active, open: (t, c) => onTab(t, c), context };
  const body: Record<TaiTab, ReactNode> = {
    overview: <InsightsOverview {...props} />,
    health: <InsightsHealth {...props} />,
    skills: <InsightsSkills {...props} />,
    routing: <InsightsRouting {...props} />,
    turns: <InsightsTurns {...props} />,
    workbench: <InsightsWorkbench {...props} />,
  };
  return (
    <section className="decision-lab ins-lens" aria-label="TIA's models" data-workspace-root="decision-lab" data-workspace-scroll data-ins-lens data-ins-tab={tab}>
      <LocalSurfaceHeader title="Decision Lab" label="TIA's models views" surface="decision-lab" active={active} lead={lens}>
        {TAI_TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} data-ins-tab-button={t.id} onClick={() => onTab(t.id)}>{t.label}</button>
        ))}
      </LocalSurfaceHeader>
      <div className="dl-toolbar ins-toolbar" data-ins-toolbar>
        <Select label="Model" value={model} options={MODELS} onChange={setModel} width="sm" />
        <Select label="Time range" value={range} options={RANGES} onChange={setRange} width="sm" />
      </div>
      <Suspense fallback={<p role="status">Opening…</p>}>{body[tab]}</Suspense>
    </section>
  );
}

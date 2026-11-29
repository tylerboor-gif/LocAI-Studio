// ── TIA › Check-up (v6.8.8.3 Gate B) — how TIA's models are doing ──
// The Decision Lab's former "TIA's models" lens, on TIA's own tab: Overview, Health, Skills, Routing, Turns, Workbench.
// The tab is remembered per browser in the same key as before (insights/labNav.ts), so an old saved view opens here.
import { useEffect, useState } from 'react';
import { TaiModelsLens } from '../components/insights/TaiModelsLens';
import { SettingLayout } from '../components/ui';
import type { InsightsTabProps, ModelChoice } from '../components/insights/types';
import { loadLabView, peekPendingLabView, saveLabView, subscribeLabView, takePendingLabView, type LabView, type TaiTab } from '../utils/tai/insights/labNav';

const contextOf = (p: LabView | null): InsightsTabProps['context'] => (p && (p.prompt || p.model) ? { prompt: p.prompt, model: p.model as ModelChoice | undefined } : undefined);
/** A waiting request for one of her tabs (a Governor request is the Decision Lab's to take). */
const takeMine = (): LabView | null => (peekPendingLabView() && peekPendingLabView()!.lens !== 'governor' ? takePendingLabView() : null);

export function TiaCheckup({ active }: { active: boolean }) {
  const [first] = useState(takeMine);
  const [tab, setTab] = useState<TaiTab>(() => first?.tab ?? loadLabView().tab);
  const [context, setContext] = useState<InsightsTabProps['context']>(() => contextOf(first));
  useEffect(() => subscribeLabView(() => { const p = takeMine(); if (p) { setTab(p.tab); setContext(contextOf(p)); } }), []);
  // While this page shows, the saved view is hers, so a reload (or an old Decision Lab bookmark) comes back here.
  useEffect(() => { if (active) saveLabView({ ...loadLabView(), lens: 'tai', tab }); }, [active, tab]);
  // v6.8.8.3 corrective G2: on TIA's pages a setting's control sits beside its label.
  return <SettingLayout kind="beside"><TaiModelsLens active={active} tab={tab} context={context} onTab={(next, c) => { setContext(c); setTab(next); }} /></SettingLayout>;
}

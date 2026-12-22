// ── TIA › Check-up (v6.8.8.3 Gate B; three views since v6.8.8.11 session 5) — how TIA's models are doing ──
// Scoreboard, System & Spend and Lab. The view is remembered per browser in the same key as before (insights/labNav.ts), and every
// older name for a tab opens where that work lives now, so an old saved view or a link from anywhere still lands.
import { useEffect, useState } from 'react';
import { TaiModelsLens } from '../components/insights/TaiModelsLens';
import { SettingLayout } from '../components/ui';
import type { InsightsTabProps, ModelChoice } from '../components/insights/types';
import { loadLabView, peekPendingLabView, placeOfTab, saveLabView, subscribeLabView, takePendingLabView, type LabArea, type LabView, type TaiTab } from '../utils/tai/insights/labNav';

const contextOf = (p: LabView | null): InsightsTabProps['context'] => (p && (p.prompt || p.model) ? { prompt: p.prompt, model: p.model as ModelChoice | undefined } : undefined);
/** A waiting request for one of her views (a Governor request is the Decision Lab's to take). */
const takeMine = (): LabView | null => (peekPendingLabView() && peekPendingLabView()!.lens !== 'governor' ? takePendingLabView() : null);

export function TiaCheckup({ active }: { active: boolean }) {
  const [first] = useState(takeMine);
  const [place, setPlace] = useState<{ tab: TaiTab; area?: LabArea }>(() => { const v = first ?? loadLabView(); return { tab: v.tab, area: v.area }; });
  const [context, setContext] = useState<InsightsTabProps['context']>(() => contextOf(first));
  useEffect(() => subscribeLabView(() => { const p = takeMine(); if (p) { setPlace(was => ({ tab: p.tab, area: p.area ?? was.area })); setContext(contextOf(p)); } }), []);
  // While this page shows, the saved view is hers, so a reload (or an old Decision Lab bookmark) comes back here.
  useEffect(() => { if (active) saveLabView({ ...loadLabView(), lens: 'tai', ...place }); }, [active, place]);
  // v6.8.8.3 corrective G2: on TIA's pages a setting's control sits beside its label. The Lab opens on the area he left it on.
  return <SettingLayout kind="beside"><TaiModelsLens active={active} tab={place.tab} area={place.area} context={context}
    onTab={(next, c, area) => { const to = placeOfTab(next, area); setContext(c); setPlace(was => ({ tab: to.tab, area: (next === 'lab' && !area ? was.area : to.area) ?? was.area })); }} /></SettingLayout>;
}

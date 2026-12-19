import { useEffect, useState, type ReactNode } from 'react';
import { subscribePaidSightRequests, takePaidSightRequest, scrollToPaidSightCard } from './TaiPaidSight';
import { ABILITY_GROUPS, TaiCapabilitiesView, type AbilityGroup } from './TaiCapabilitiesView';
import { TaiTriggersPanel } from './TaiTriggersPanel';
import { TaiShelfPanel } from './TaiShelfPanel';
import { Tabs } from './ui';
/* v6.8.8 U1 (item 3) — `vision`: the Vision fold, on the main space only. */
/* v6.8.8 Gate C — `minutes`: Listening & minutes, with its Take minutes card. */
/* v6.8.8.3 Gate B — `allowed`: "On her own", part of Abilities. */
/* v6.8.8.9 s9 (S1): Abilities opens on Controls (the masters, TaiControls.tsx); the Vision fold sits under This Mac. */
/* v6.8.8.3 corrective G2 — Abilities, to the locked reference (docs/reference/tia-design/abilities.dc.html): one row of group
   tabs (the selected one the black pill), the KPI strip under All, and the cards of each group. "On her own" and "Keep"
   (retention, moved here from Activity) are groups of their own; Automations and the files she can read keep their tabs. */
type Area = AbilityGroup | 'automations' | 'shelf';
const AREAS: ReadonlyArray<{ id: Area; label: string }> = [...ABILITY_GROUPS.map(g => ({ id: g.id as Area, label: g.label })), { id: 'automations', label: 'Automations' }, { id: 'shelf', label: 'Files she can read' }];
export function TaiCapabilitiesWorkspace({ vision, minutes, allowed, keep }: { vision?: ReactNode; minutes?: ReactNode; allowed?: ReactNode; keep?: ReactNode } = {}) {
  const [area, setArea] = useState<Area>(() => (takePaidSightRequest() ? (scrollToPaidSightCard(), 'brains') : 'controls'));
  // v6.8.8.7 s4 (P5): a "Paid brain" tag, or "What it may see" under the paid card, opens Brains and the Hub at its card.
  useEffect(() => subscribePaidSightRequests(() => { if (takePaidSightRequest()) { setArea('brains'); scrollToPaidSightCard(); } }), []);
  const below = (g: AbilityGroup) => (g === 'own' ? allowed : g === 'keep' ? keep : null);
  return <div className="tai-capabilities-workspace">
    <Tabs label="Abilities" tabs={AREAS} value={area} onChange={setArea} className="tai-ability-tabs" />
    {area === 'automations' ? <TaiTriggersPanel /> : area === 'shelf' ? <TaiShelfPanel /> : <><TaiCapabilitiesView minutes={minutes} group={area} below={below} />{area === 'mac' ? vision : null}</>}
  </div>;
}

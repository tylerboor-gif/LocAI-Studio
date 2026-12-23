// ── TaiCapabilitiesWorkspace.tsx — TIA › Abilities (v6.8.8.11 session 5, Gate C2; Ty 12-22, locked): four rooms ──
// Overview, Permissions & Sources, Hands & Guardrails, Automations & Retention. There were ten tabs (Controls, Decides, Accounts, This
// Mac, Web, Brains & Hub, On her own, Keep, Automations, Files she can read); a source's switches stood on three of them. The rooms and
// the older names' map are TaiCapabilitiesView.tsx's; the host hands in what is its own to build (minutes, where she looks, what she
// does on her own, what is kept).
import { useEffect, useState, type ReactNode } from 'react';
import { subscribePaidSightRequests, takePaidSightRequest, scrollToPaidSightCard } from './TaiPaidSight';
import { ABILITY_ROOMS, TaiCapabilitiesView, roomOf, type AbilityRoom } from './TaiCapabilitiesView';
import { TaiTriggersPanel } from './TaiTriggersPanel';
import { TaiShelfPanel } from './TaiShelfPanel';
import { Tabs } from './ui';

export function TaiCapabilitiesWorkspace({ minutes, vision, allowed, keep, first }: { minutes?: ReactNode; /** "Where TIA looks" (LookSourcesSettings), in Permissions & Sources */ vision?: ReactNode; allowed?: ReactNode; keep?: ReactNode; /** the room to open on, by any name it ever had */ first?: string } = {}) {
  const [room, setRoom] = useState<AbilityRoom>(() => (takePaidSightRequest() ? (scrollToPaidSightCard(), 'overview') : roomOf(first)));
  // "What it may see" under the paid card opens Overview at that master.
  useEffect(() => subscribePaidSightRequests(() => { if (takePaidSightRequest()) { setRoom('overview'); scrollToPaidSightCard(); } }), []);
  return <div className="tai-capabilities-workspace">
    <Tabs label="Abilities" tabs={ABILITY_ROOMS} value={room} onChange={setRoom} className="tai-ability-tabs" />
    <p className="ui-note tai-ability-help">{ABILITY_ROOMS.find(r => r.id === room)!.help}</p>
    <TaiCapabilitiesView key={room} room={room} minutes={minutes} vision={vision} automations={<TaiTriggersPanel />} own={allowed} keep={keep} shelf={<TaiShelfPanel />} />
  </div>;
}

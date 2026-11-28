import { useState, type ReactNode } from 'react';
import { TaiCapabilitiesView } from './TaiCapabilitiesView';
import { TaiTriggersPanel } from './TaiTriggersPanel';
import { TaiShelfPanel } from './TaiShelfPanel';
/* v6.8.8 U1 (item 3) — `vision`: the Vision fold, on the main space only. The host appended it after this whole workspace,
   so it showed again under Automations and Shelf. */
/* v6.8.8 Gate C — `minutes`: Listening & minutes, moved here from TAI's settings rail. Discover capabilities shows it with
   its Take minutes row (TaiCapabilitiesView), once. */
/* v6.8.8.3 Gate B — `allowed`: "What TIA may do without asking", now part of Abilities (it was its own Test Lab tab). */
export function TaiCapabilitiesWorkspace({ vision, minutes, allowed }: { vision?: ReactNode; minutes?: ReactNode; allowed?: ReactNode } = {}) {
  const [area, setArea] = useState<'discover' | 'allowed' | 'automations' | 'shelf'>('discover');
  return <div className="tai-capabilities-workspace"><nav className="tai-workbench-tabs" aria-label="Capabilities workspace"><button type="button" className="locai-pill" aria-pressed={area === 'discover'} onClick={() => setArea('discover')}>What TIA can do</button>{allowed && <button type="button" className="locai-pill" aria-pressed={area === 'allowed'} onClick={() => setArea('allowed')} data-tai-abilities-tab="allowed">Without asking</button>}<button type="button" className="locai-pill" aria-pressed={area === 'automations'} onClick={() => setArea('automations')}>Automations</button><button type="button" className="locai-pill" aria-pressed={area === 'shelf'} onClick={() => setArea('shelf')}>Shelf</button></nav>{area === 'allowed' ? allowed : area === 'discover' ? <><TaiCapabilitiesView minutes={minutes} />{vision}</> : area === 'automations' ? <TaiTriggersPanel /> : <TaiShelfPanel />}</div>;
}

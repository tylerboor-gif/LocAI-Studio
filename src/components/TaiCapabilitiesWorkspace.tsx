import { useState, type ReactNode } from 'react';
import { TaiCapabilitiesView } from './TaiCapabilitiesView';
import { TaiTriggersPanel } from './TaiTriggersPanel';
import { TaiShelfPanel } from './TaiShelfPanel';
/* v6.8.8 U1 (item 3) — `vision`: the Vision fold, on the main space only. The host appended it after this whole workspace,
   so it showed again under Automations and Shelf. */
export function TaiCapabilitiesWorkspace({ vision }: { vision?: ReactNode } = {}) {
  const [area, setArea] = useState<'discover' | 'automations' | 'shelf'>('discover');
  return <div className="tai-capabilities-workspace"><nav className="tai-workbench-tabs" aria-label="Capabilities workspace"><button type="button" className="locai-pill" aria-pressed={area === 'discover'} onClick={() => setArea('discover')}>Discover capabilities</button><button type="button" className="locai-pill" aria-pressed={area === 'automations'} onClick={() => setArea('automations')}>Automations</button><button type="button" className="locai-pill" aria-pressed={area === 'shelf'} onClick={() => setArea('shelf')}>Shelf</button></nav>{area === 'discover' ? <><TaiCapabilitiesView />{vision}</> : area === 'automations' ? <TaiTriggersPanel /> : <TaiShelfPanel />}</div>;
}

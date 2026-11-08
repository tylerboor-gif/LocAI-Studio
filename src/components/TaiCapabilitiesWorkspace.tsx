import { useState } from 'react';
import { TaiCapabilitiesView } from './TaiCapabilitiesView';
import { TaiTriggersPanel } from './TaiTriggersPanel';
import { TaiShelfPanel } from './TaiShelfPanel';
export function TaiCapabilitiesWorkspace() {
  const [area, setArea] = useState<'discover' | 'automations' | 'shelf'>('discover');
  return <div className="tai-capabilities-workspace"><nav className="tai-workbench-tabs" aria-label="Capabilities workspace"><button type="button" className="locai-pill" aria-pressed={area === 'discover'} onClick={() => setArea('discover')}>Discover capabilities</button><button type="button" className="locai-pill" aria-pressed={area === 'automations'} onClick={() => setArea('automations')}>Automations</button><button type="button" className="locai-pill" aria-pressed={area === 'shelf'} onClick={() => setArea('shelf')}>Shelf</button></nav>{area === 'discover' ? <TaiCapabilitiesView /> : area === 'automations' ? <TaiTriggersPanel /> : <TaiShelfPanel />}</div>;
}

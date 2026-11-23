import { useEffect, useState } from 'react';
import { Button, ButtonRow } from './ui';
import { TaiActivityLedger } from './TaiActivityLedger';
import { TaiJobs } from './TaiJobs';
import { TaiTriggerApprovals } from './TaiTriggersPanel';
import { HandsPilotLab } from './HandsPilotLab';

/** Keeps the existing Activity board geometry; the Actions panel owns work and its receipts. */
export function TaiActionsWorkspace({ focusId, onOpenMemory }: { focusId?: string | null; onOpenMemory?: () => void }) {
  const [view, setView] = useState<'history' | 'simulation'>('history'), [receipt, setReceipt] = useState<string | null>(null);
  useEffect(() => { if (focusId) { setReceipt(null); setView('history'); } }, [focusId]);
  return <div data-tai-actions-workspace>
    <ButtonRow role="tablist" aria-label="Actions workspace" onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const next = view === 'history' ? 'simulation' : 'history'; setView(next); (e.currentTarget.querySelector(`[data-action-tab="${next}"]`) as HTMLElement)?.focus(); } }}>
      <Button role="tab" id="activity-history-tab" data-action-tab="history" tabIndex={view === 'history' ? 0 : -1} aria-selected={view === 'history'} aria-controls="activity-history-panel" variant={view === 'history' ? 'primary' : 'quiet'} onClick={() => setView('history')}>Activity history</Button>
      <Button role="tab" id="parking-simulation-tab" data-action-tab="simulation" tabIndex={view === 'simulation' ? 0 : -1} aria-selected={view === 'simulation'} aria-controls="parking-simulation-panel" variant={view === 'simulation' ? 'primary' : 'quiet'} onClick={() => setView('simulation')}>Parking simulation</Button>
    </ButtonRow>
    <div role="tabpanel" id="activity-history-panel" aria-labelledby="activity-history-tab" hidden={view !== 'history'}>
      {/* v6.8.8 U1: Hub jobs Ty has ended stay listed here (Today drops them at once). "Said by your automations" moved to
          What TIA can do › Automations. */}
      <TaiJobs history /><TaiTriggerApprovals /><TaiActivityLedger focusId={receipt ?? focusId} onOpenMemory={onOpenMemory} />
    </div>
    <div role="tabpanel" id="parking-simulation-panel" aria-labelledby="parking-simulation-tab" hidden={view !== 'simulation'}>
      <HandsPilotLab active={view === 'simulation'} onShowHistory={id => { setReceipt(id); setView('history'); }} />
    </div>
  </div>;
}

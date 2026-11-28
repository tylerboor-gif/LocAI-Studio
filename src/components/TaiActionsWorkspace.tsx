import { TaiActivityLedger } from './TaiActivityLedger';
import { TaiJobs } from './TaiJobs';
import { TaiTriggerApprovals } from './TaiTriggersPanel';

/** The Actions panel of TIA › Activity: ended work and its receipts.
 *  v6.8.8.3 Gate B: the parking simulation is out of the UI (its code stays: components/HandsPilotLab.tsx, utils/tai/hands). */
export function TaiActionsWorkspace({ focusId, onOpenMemory }: { focusId?: string | null; onOpenMemory?: () => void }) {
  return <div data-tai-actions-workspace>
    {/* v6.8.8 U1: Hub jobs Ty has ended stay listed here (Today drops them at once). */}
    <TaiJobs history /><TaiTriggerApprovals /><TaiActivityLedger focusId={focusId} onOpenMemory={onOpenMemory} />
  </div>;
}

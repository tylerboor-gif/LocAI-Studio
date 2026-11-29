import type { ReactNode } from 'react';
import { TaiActivityLedger } from './TaiActivityLedger';
import { TaiJobs } from './TaiJobs';
import { TaiTriggerApprovals } from './TaiTriggersPanel';

/** TIA › Activity: what she did, with Conversations beside it (v6.8.8.3 corrective G2, to the locked reference).
 *  v6.8.8.3 Gate B: the parking simulation is out of the UI (its code stays: components/HandsPilotLab.tsx, utils/tai/hands). */
export function TaiActionsWorkspace({ focusId, onOpenMemory, conversations }: { focusId?: string | null; onOpenMemory?: () => void; conversations?: ReactNode }) {
  return <div data-tai-actions-workspace>
    {/* v6.8.8 U1: Hub jobs Ty has ended stay listed here (Today drops them at once). Trigger approvals wait here. */}
    <TaiActivityLedger focusId={focusId} onOpenMemory={onOpenMemory} conversations={conversations} jobs={<><TaiTriggerApprovals /><TaiJobs history hideEmpty /></>} />
  </div>;
}

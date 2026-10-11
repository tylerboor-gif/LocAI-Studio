import type { ChatToolEvent } from '../types';
import type { UsageReceipt } from '../utils/requestTrace';
import type { MemorySourceRef } from '../utils/memorySourceRefs';
import { ToolDisclosure } from './ToolDisclosure';
import { SourceReceiptChip } from './LocaiSourceControl';
import { UsageReceiptView } from './UsageReceiptView';
import { ConversationFailureView, type StructuredConversationFailure } from './ConversationFailure';

/** Provider-neutral normal form after assistant prose/activity. Surface layout stays with its workspace. */
export function ConversationEvidence({ message, live = false }: { message: {
  toolEvents?: ChatToolEvent[]; sourceReceipt?: string; sourceRefs?: MemorySourceRef[];
  receipt?: UsageReceipt; failure?: StructuredConversationFailure; deliveryWarning?: string;
  workLog?: Array<{ evidenceId?: string }>;
}; live?: boolean }) {
  /* v6.8.2.2 Lane C2 — an event already rendered inside the seat's chronological activity row is not repeated here. */
  const inline = new Set((message.workLog ?? []).map(e => e.evidenceId).filter(Boolean));
  return <div className="conversation-evidence" data-conversation-evidence>
    <ToolDisclosure events={message.toolEvents?.filter(ev => !inline.has(ev.id))}/>
    <SourceReceiptChip receipt={message.sourceReceipt} refs={message.sourceRefs}/>
    {!live && message.receipt && <UsageReceiptView receipt={message.receipt}/>}
    {!live && message.failure && <ConversationFailureView failure={message.failure}/>}
    {message.deliveryWarning && <p className="muted" role="status">{message.deliveryWarning}</p>}
  </div>;
}

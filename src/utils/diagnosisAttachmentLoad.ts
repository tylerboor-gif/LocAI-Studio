import { getTickets } from './tickets';
import { loadAttachment } from './ticketAttachments';
import { conversationById } from './conversationStore';
import {
  planDiagnosisEgress, attachmentsToFileBlock, attachmentImages,
  type DiagnosisEgressPlan,
} from './diagnosisAttachments';

export async function loadConversationDiagnosisAttachments(conversationId: string): Promise<DiagnosisEgressPlan> {
  const h = conversationById(conversationId)?.handoff;
  const ids = h?.ticketIds ?? [];
  const tickets = getTickets().filter(t => ids.includes(t.id));
  const attachments = [];
  for (const t of tickets) {
    for (const id of t.attachmentIds) {
      const att = await loadAttachment(id);
      if (att) attachments.push(att);
    }
  }
  return planDiagnosisEgress(attachments, h?.attachmentEgress);
}

export interface PreparedDiagnosisInputs {
  fileBlock: string;
  images: string[];
  sentNames: string[];
  localOnlyNames: string[];
}

/** Eligible included bytes for THIS diagnosis turn. Images stay local when the model cannot take them. */
export async function prepareDiagnosisInputs(
  conversationId: string,
  opts: { acceptsImage: boolean },
): Promise<PreparedDiagnosisInputs> {
  const plan = await loadConversationDiagnosisAttachments(conversationId);
  const sendable = plan.sent.filter(a => a.kind !== 'image' || opts.acceptsImage);
  const forcedLocal = plan.sent.filter(a => a.kind === 'image' && !opts.acceptsImage);
  return {
    fileBlock: attachmentsToFileBlock(sendable),
    images: attachmentImages(sendable),
    sentNames: sendable.map(a => a.name),
    localOnlyNames: [...plan.localOnly, ...forcedLocal].map(a => a.name),
  };
}

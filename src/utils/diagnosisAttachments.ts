/** Load Ticket attachments that the diagnosis turn is allowed to send. */
import type { TicketAttachment } from './ticketAttachments';

export interface DiagnosisEgressPlan {
  sent: TicketAttachment[];
  localOnly: TicketAttachment[];
}

export function planDiagnosisEgress(
  attachments: TicketAttachment[],
  egress?: Array<{ id?: string; name?: string; include: boolean }>,
): DiagnosisEgressPlan {
  const sent: TicketAttachment[] = [];
  const localOnly: TicketAttachment[] = [];
  for (const att of attachments) {
    const rule = egress?.find(e => e.id === att.id || e.name === att.name);
    if (rule?.include) sent.push(att);
    else localOnly.push(att);
  }
  return { sent, localOnly };
}

export function attachmentsToFileBlock(sent: TicketAttachment[]): string {
  const texts = sent.filter(a => a.kind === 'text');
  if (!texts.length) return '';
  return texts.map(a => `--- ${a.name} ---\n${a.data}`).join('\n\n');
}

export function attachmentImages(sent: TicketAttachment[]): string[] {
  return sent.filter(a => a.kind === 'image').map(a => a.data);
}

export type WireContent = string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
export type WireMessage = { role: string; content: WireContent };

/** Every included image belongs on the diagnosis user turn, not only the first. */
export function appendImagesToUserMessage<T extends WireMessage>(messages: T[], urls: string[]): T[] {
  if (!urls.length || !messages.length) return messages;
  const last = messages[messages.length - 1];
  if (last.role !== 'user') return messages;
  const parts = Array.isArray(last.content)
    ? [...last.content]
    : [{ type: 'text', text: String(last.content || '') }];
  const have = new Set(parts.map(p => p.image_url?.url).filter(Boolean) as string[]);
  for (const url of urls) {
    if (!url || have.has(url)) continue;
    parts.unshift({ type: 'image_url', image_url: { url } });
    have.add(url);
  }
  return [...messages.slice(0, -1), { ...last, content: parts }];
}

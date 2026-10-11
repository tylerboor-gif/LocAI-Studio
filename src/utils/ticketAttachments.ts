// ── ticketAttachments.ts (v6.6.3 §3.5) — evidence stored OUTSIDE the ticket array ──
// Each attachment is its own IDB record under `ticket-att:<id>`; the ticket
// only holds ids. Limits are explicit and surfaced in the intake sheet.
import { idbGet, idbPut } from './idb';

export const ATTACHMENT_LIMITS = { maxCount: 5, maxFileBytes: 5 * 1024 * 1024, maxTotalBytes: 12 * 1024 * 1024 };
export const ATTACHMENT_ACCEPT = 'image/*,.txt,.log,.md,.json,text/plain,application/json';

export interface TicketAttachment {
  id: string;
  name: string;
  mime: string;
  bytes: number;
  kind: 'image' | 'text';
  /** data: URL for images, UTF-8 text otherwise. */
  data: string;
  addedAt: number;
}

const key = (id: string) => `ticket-att:${id}`;

export function attachmentProblem(files: Array<{ name: string; size: number; type: string }>): string | null {
  if (files.length > ATTACHMENT_LIMITS.maxCount) return `At most ${ATTACHMENT_LIMITS.maxCount} attachments per ticket.`;
  let total = 0;
  for (const f of files) {
    if (!/^image\//.test(f.type) && !/\.(txt|log|md|json)$/i.test(f.name) && !/^(text\/|application\/json)/.test(f.type)) return `${f.name}: only screenshots/images and text, log, Markdown or JSON files.`;
    if (f.size > ATTACHMENT_LIMITS.maxFileBytes) return `${f.name} is larger than ${ATTACHMENT_LIMITS.maxFileBytes / 1048576} MB.`;
    total += f.size;
  }
  if (total > ATTACHMENT_LIMITS.maxTotalBytes) return `Attachments total more than ${ATTACHMENT_LIMITS.maxTotalBytes / 1048576} MB.`;
  return null;
}

export async function saveAttachment(file: File): Promise<TicketAttachment> {
  const image = /^image\//.test(file.type);
  const data = image
    ? await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file); })
    : await file.text();
  const att: TicketAttachment = {
    id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name, mime: file.type || (image ? 'image/png' : 'text/plain'), bytes: file.size,
    kind: image ? 'image' : 'text', data, addedAt: Date.now(),
  };
  await idbPut(key(att.id), JSON.stringify(att));
  return att;
}

export async function saveTextAttachment(name: string, text: string, mime = 'text/plain'): Promise<TicketAttachment> {
  const att: TicketAttachment = { id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, name, mime, bytes: text.length, kind: 'text', data: text, addedAt: Date.now() };
  await idbPut(key(att.id), JSON.stringify(att));
  return att;
}

export async function loadAttachment(id: string): Promise<TicketAttachment | null> {
  try { const raw = await idbGet(key(id)); return typeof raw === 'string' && raw ? JSON.parse(raw) as TicketAttachment : null; } catch { return null; }
}

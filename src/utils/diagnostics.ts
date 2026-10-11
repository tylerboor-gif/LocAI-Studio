import { findOpenByFingerprint, newTicket, ticketFingerprint, upsertTicket, type Ticket, type TicketEvidence } from './tickets';

export type DiagnosticSeverity = 'info' | 'warning' | 'error';
export type DiagnosticCategory =
  | 'model-parity'
  | 'lifecycle'
  | 'eligibility'
  | 'preflight'
  | 'verifier'
  | 'workspace'
  | 'artifact'
  | 'build';

export interface DiagnosticEvent {
  id: string;
  at: number;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  authority: string;
  provider?: string;
  model?: string;
  surface?: string;
  evidence: TicketEvidence[];
  confidence: 'high' | 'medium' | 'low';
  source: string;
  resolved: boolean;
  ticketId?: string;
  jobId?: string;
  taskId?: string;
  message: string;
}

const events: DiagnosticEvent[] = [];

export function recordDiagnostic(partial: Omit<DiagnosticEvent, 'id' | 'at' | 'resolved'> & { resolved?: boolean }): DiagnosticEvent {
  const event: DiagnosticEvent = {
    ...partial,
    id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    at: Date.now(),
    resolved: partial.resolved ?? false,
  };
  events.push(event);
  return event;
}

export function getDiagnostics(): DiagnosticEvent[] { return events; }

export function promoteFinding(event: DiagnosticEvent): Ticket {
  const fingerprint = ticketFingerprint({
    title: event.message,
    type: event.category === 'lifecycle' || event.category === 'eligibility' || event.category === 'model-parity' ? 'provider-model' : 'maintenance',
    surfaces: event.surface ? [event.surface] : [],
    provider: event.provider,
    model: event.model,
  });
  const open = findOpenByFingerprint(fingerprint);
  if (open) {
    const next = { ...open, evidence: [...open.evidence, ...event.evidence], updatedAt: Date.now() };
    upsertTicket(next);
    event.ticketId = next.id;
    return next;
  }
  const ticket = newTicket({
    title: event.message,
    description: `${event.category} on ${event.authority}`,
    type: event.category === 'lifecycle' || event.category === 'eligibility' || event.category === 'model-parity' ? 'provider-model' : 'maintenance',
    priority: event.severity === 'error' ? 'p1' : 'p2',
    status: 'draft',
    source: 'health',
    surfaces: event.surface ? [event.surface] : [],
    provider: event.provider,
    model: event.model,
    evidence: event.evidence,
    fingerprint,
  });
  upsertTicket(ticket);
  event.ticketId = ticket.id;
  return ticket;
}

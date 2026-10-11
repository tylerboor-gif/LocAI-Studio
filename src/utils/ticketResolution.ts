import { resolveTicket, type Ticket, type TicketStatus } from './tickets';

/**
 * v6.6.3 §33 — machine checks passing is REVIEW, owner acceptance is RESOLVED.
 * `closed` is never derived: it is an explicit owner-only action
 * (ownerCloseTickets).
 */
export function resolutionForArtifact(opts: { checksPassed: boolean; ownerAccepted?: boolean; partial?: boolean }): TicketStatus {
  if (opts.partial) return 'partial';
  if (opts.ownerAccepted) return 'resolved';
  return 'review';
}

export function applyArtifactResolution(tickets: Ticket[], opts: { checksPassed: boolean; ownerAccepted?: boolean; note: string }): Ticket[] {
  const mode = resolutionForArtifact(opts);
  // 'review' is not a resolution: the ticket stays as it is until the owner decides.
  if (mode !== 'resolved' && mode !== 'partial') return tickets;
  return tickets.map(t => resolveTicket(t.id, opts.note, mode) ?? t);
}

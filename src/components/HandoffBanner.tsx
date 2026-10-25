// ── HandoffBanner.tsx (v6.6.3 §8.1, §17, §43) — one banner for routed tickets ──
// Shows what a routed draft will send (egress), never overwrites an unsent
// draft (Replace / Append / Dismiss), and turns the latest reply into a
// ticket diagnosis without touching the conversation.
import { useState, useSyncExternalStore } from 'react';
import { getTickets, subscribeTickets } from '../utils/tickets';
import type { RepoDossier } from '../utils/workHandoff';

export interface LinkedTickets {
  ticketIds: string[];
  /** v6.6.3.1 — the neutral work context this conversation was opened with. */
  packet?: import('../utils/workHandoff').WorkContextPacket;
  egress?: string;
  /** Replies at or after this index count as responses to the ticket. */
  sinceIndex?: number;
  dossier?: RepoDossier | null;
  independent?: boolean;
}

export function HandoffBanner({ linked, pendingText, onReplace, onAppend, onDismissPending, latestReply, onAttach, onUnlink }: {
  linked: LinkedTickets;
  /** A seed that could not be loaded because the composer had unsent text. */
  pendingText?: string | null;
  onReplace?: () => void;
  onAppend?: () => void;
  onDismissPending?: () => void;
  latestReply?: { raw: string; provider?: string; model?: string } | null;
  onAttach?: () => number | Promise<number>;
  onUnlink?: () => void;
}) {
  const [result, setResult] = useState<{ scope: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const tickets = useSyncExternalStore(subscribeTickets, getTickets, getTickets);
  const rows = linked.ticketIds.map(id => ({ id, ticket: tickets.find(t => t.id === id) }));
  const scope = JSON.stringify([linked.ticketIds, latestReply?.raw]);
  const attach = async () => {
    if (!onAttach || !latestReply || busy) return;
    setBusy(true);
    try {
      const count = await onAttach();
      setResult({ scope, text: count > 0
        ? `Latest reply added locally to ${count} of ${rows.length} linked ticket${rows.length === 1 ? '' : 's'}.${count < rows.length ? ' Some links are unavailable.' : ''}`
        : 'No diagnosis added. Linked tickets may be unavailable.' });
    } catch {
      setResult({ scope, text: 'Could not finish adding the latest reply. Check linked tickets before retrying.' });
    } finally { setBusy(false); }
  };
  if (!rows.length && !pendingText) return null;
  return (
    <section className="handoff-banner" aria-label={rows.length ? "Linked ticket context" : "Unsent ticket draft"}>
      {rows.length > 0 && <details className="handoff-context">
        <summary>
          <span className="handoff-title">Linked · {rows.length === 1
            ? `${rows[0].ticket?.github ? `#${rows[0].ticket.github.number}` : rows[0].id} · ${rows[0].ticket?.title ?? 'Ticket unavailable'}`
            : `${rows.length} tickets`}</span>
        </summary>
        <ul className="handoff-tickets">{rows.map(({ id, ticket }) => <li key={id}>
          {ticket?.github ? <a href={ticket.github.url} target="_blank" rel="noreferrer">#{ticket.github.number} · {ticket.title}</a>
            : <span>{id} · {ticket?.title ?? 'Ticket unavailable'}</span>}
          <span className="hub-fine">{ticket ? ticket.github ? `GitHub ${ticket.github.state} · linked locally` : 'Local ticket · linked' : 'Link retained · unavailable locally'}</span>
        </li>)}</ul>
        <p className="hub-fine">{linked.egress || 'Retained ticket context; this panel sends nothing.'}</p>
        <p className="hub-fine">{linked.packet ? `${linked.packet.attachmentIds.length} attachment${linked.packet.attachmentIds.length === 1 ? '' : 's'} retained locally · inspect in Work Queue.` : 'Attachment context: inspect linked tickets in Work Queue.'}</p>
        <p className="hub-fine">Diagnosis uses only the latest speaker reply, not the whole room’s findings. Adds local ticket evidence; does not publish to GitHub.</p>
      <span className="handoff-actions">
        {rows.length > 0 && onAttach && <button className="btn btn-ghost" disabled={!latestReply || busy}
          title={latestReply ? 'Add only the latest reply as local ticket diagnosis evidence. The conversation is unchanged.' : 'No reply yet.'}
          onClick={() => { void attach(); }}>Add latest reply as diagnosis</button>}
        {rows.length > 0 && onUnlink && <button className="btn btn-ghost hub-link" onClick={onUnlink} title="Stop linking this conversation to the ticket">Unlink</button>}
      </span>
      </details>}
      {pendingText && <div className="handoff-pending">
        <span className="hub-fine">Unsent ticket draft · your composer already has text.</span>
        <details><summary>Preview draft</summary><pre>{pendingText}</pre></details>
        <span className="handoff-actions">
          <button className="btn btn-ghost" onClick={onReplace}>Replace</button>
          <button className="btn btn-ghost" onClick={onAppend}>Append</button>
          <button className="btn btn-ghost" onClick={onDismissPending}>Dismiss</button>
        </span>
      </div>}
      {result?.scope === scope && <p className="hub-fine handoff-result" role="status">{result.text}</p>}
    </section>
  );
}

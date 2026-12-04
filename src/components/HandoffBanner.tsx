// ── HandoffBanner.tsx (v6.6.3 §8.1, §17, §43) — one banner for routed tickets ──
// Shows what a routed draft will send (egress), never overwrites an unsent
// draft (Replace / Append / Dismiss), and turns the latest reply into a
// ticket diagnosis without touching the conversation.
// v6.8.8.5 session 5 (X6, issue #63): one compact pill: the ticket, and two clear actions, "Attach this reply" (the latest
// reply, named by its model) and, in a Roundtable, "Attach the room's findings" (every seat's latest reply, named, with the
// seats not heard from). Each shows exactly what it adds before it adds it; it adds to LocAI's local ticket record and never
// posts to GitHub.
import { useState, useSyncExternalStore } from 'react';
import { getTickets, subscribeTickets } from '../utils/tickets';
import { Button } from './ui';
import type { RoomFindings } from '../utils/roundtableFindings';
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

export function HandoffBanner({ linked, pendingText, onReplace, onAppend, onDismissPending, latestReply, onAttach, roomFindings, onAttachRoom, onUnlink }: {
  linked: LinkedTickets;
  /** A seed that could not be loaded because the composer had unsent text. */
  pendingText?: string | null;
  onReplace?: () => void;
  onAppend?: () => void;
  onDismissPending?: () => void;
  latestReply?: { raw: string; provider?: string; model?: string } | null;
  onAttach?: () => number | Promise<number>;
  /** v6.8.8.5 session 5 (#63): a Roundtable's whole room, every seat's latest reply (roundtableFindings.ts). */
  roomFindings?: RoomFindings | null;
  onAttachRoom?: () => number | Promise<number>;
  onUnlink?: () => void;
}) {
  const [result, setResult] = useState<{ scope: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ kind: 'reply' | 'room'; scope: string } | null>(null);
  const tickets = useSyncExternalStore(subscribeTickets, getTickets, getTickets);
  const rows = linked.ticketIds.map(id => ({ id, ticket: tickets.find(t => t.id === id) }));
  const scope = JSON.stringify([linked.ticketIds, latestReply?.raw, roomFindings?.text]);
  const who = latestReply ? latestReply.model || latestReply.provider || 'the latest speaker' : '';
  const attach = async (kind: 'reply' | 'room') => {
    const run = kind === 'reply' ? onAttach : onAttachRoom;
    if (!run || busy || (kind === 'reply' ? !latestReply : !roomFindings)) return;
    setBusy(true); setPreview(null);
    const what = kind === 'reply' ? `The reply from ${who}` : `The room's findings (${roomFindings!.heard} of ${roomFindings!.seats} seats)`;
    try {
      const count = await run();
      setResult({ scope, text: count > 0
        ? `${what} added locally to ${count} of ${rows.length} linked ticket${rows.length === 1 ? '' : 's'}.${count < rows.length ? ' Some links are unavailable.' : ''} Nothing was posted to GitHub.`
        : 'Nothing added. Linked tickets may be unavailable.' });
    } catch {
      setResult({ scope, text: `Could not finish adding ${kind === 'reply' ? 'the reply' : "the room's findings"}. Check linked tickets before retrying.` });
    } finally { setBusy(false); }
  };
  if (!rows.length && !pendingText) return null;
  const shown = preview?.scope === scope ? preview.kind : null;
  const previewText = shown === 'reply' ? latestReply?.raw ?? '' : shown === 'room' ? roomFindings?.text ?? '' : '';
  return (
    <section className="handoff-banner handoff-pill" aria-label={rows.length ? "Linked ticket context" : "Unsent ticket draft"}>
      {rows.length > 0 && <details className="handoff-context">
        <summary title={linked.egress || 'Retained ticket context; this panel sends nothing.'}>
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
      </details>}
      {rows.length > 0 && <span className="handoff-actions">
        {onAttach && <Button size="sm" variant="secondary" data-attach-reply disabled={!latestReply || busy}
          title={latestReply ? `Shows, then adds, only the latest reply (${who}) to the linked ticket's local record. The conversation is unchanged; nothing is posted to GitHub.` : 'No reply yet.'}
          onClick={() => setPreview({ kind: 'reply', scope })}>Attach this reply</Button>}
        {onAttachRoom && <Button size="sm" variant="secondary" data-attach-room disabled={!roomFindings || busy}
          title={roomFindings ? `Shows, then adds, every seat's latest reply (${roomFindings.heard} of ${roomFindings.seats} seats) to the linked ticket's local record. Not a synthesis; nothing is posted to GitHub.` : 'No seat has replied yet.'}
          onClick={() => setPreview({ kind: 'room', scope })}>Attach the room's findings</Button>}
        {onUnlink && <Button size="sm" variant="quiet" onClick={onUnlink} title="Stop linking this conversation to the ticket">Unlink</Button>}
      </span>}
      {shown && <div className="handoff-pending handoff-preview" data-attach-preview={shown}>
        <span className="hub-fine">{shown === 'reply' ? `This adds the reply from ${who}` : `This adds the room's findings: ${roomFindings?.heard} of ${roomFindings?.seats} seats, each named, not a synthesis`} to {rows.length === 1 ? 'the linked ticket' : `${rows.length} linked tickets`} in LocAI. It does not post to GitHub.</span>
        <pre>{previewText}</pre>
        <span className="handoff-actions">
          <Button size="sm" variant="primary" data-attach-confirm disabled={busy} onClick={() => { void attach(shown); }}>Add to the ticket</Button>
          <Button size="sm" variant="quiet" onClick={() => setPreview(null)}>Cancel</Button>
        </span>
      </div>}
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

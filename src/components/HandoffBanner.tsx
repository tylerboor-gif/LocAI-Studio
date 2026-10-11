// ── HandoffBanner.tsx (v6.6.3 §8.1, §17, §43) — one banner for routed tickets ──
// Shows what a routed draft will send (egress), never overwrites an unsent
// draft (Replace / Append / Dismiss), and turns the latest reply into a
// ticket diagnosis without touching the conversation.
import { useState } from 'react';
import { getTickets } from '../utils/tickets';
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
  onAttach?: () => void;
  onUnlink?: () => void;
}) {
  const [flash, setFlash] = useState('');
  const titles = getTickets().filter(t => linked.ticketIds.includes(t.id)).map(t => t.title);
  return (
    <div className="handoff-banner" role="status">
      <span className="handoff-title">🎫 {titles.length === 1 ? titles[0] : `${titles.length} tickets`}</span>
      {linked.egress && <span className="hub-fine">{linked.egress}</span>}
      {(linked.packet?.attachmentIds.length ?? 0) > 0 && (
        <span className="hub-fine" title="Stored in LocAI's local attachment store">📎 {linked.packet!.attachmentIds.length} attachment{linked.packet!.attachmentIds.length === 1 ? '' : 's'} retained locally (see the ticket in Work Queue)</span>
      )}
      {pendingText && (
        <span className="handoff-actions">
          <span className="hub-fine">Your composer already has text — the ticket draft was not loaded.</span>
          <button className="btn btn-ghost" onClick={onReplace}>Replace</button>
          <button className="btn btn-ghost" onClick={onAppend}>Append</button>
          <button className="btn btn-ghost" onClick={onDismissPending}>Dismiss</button>
        </span>
      )}
      <span className="handoff-actions">
        {onAttach && (
          <button className="btn btn-ghost" disabled={!latestReply} title={latestReply ? 'Record the latest reply as a diagnosis on the ticket. The conversation is unchanged.' : 'No reply yet.'}
            onClick={() => { onAttach(); setFlash('Attached as diagnosis.'); window.setTimeout(() => setFlash(''), 2500); }}>
            Attach latest reply as diagnosis
          </button>
        )}
        {flash && <span className="hub-fine">{flash}</span>}
        {onUnlink && <button className="btn btn-ghost hub-link" onClick={onUnlink} title="Stop linking this conversation to the ticket">Unlink</button>}
      </span>
    </div>
  );
}

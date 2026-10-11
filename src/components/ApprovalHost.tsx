// ── components/ApprovalHost.tsx (v5.3.0) ─────────────────────────────────────
//
// A PLACE TO ANSWER A TOOL REQUEST, FOR ANY SURFACE.
//
// `ToolProposalCard` was already provider-neutral. What was not portable was the
// SUBSCRIBER: the code that watches the approval broker, filters the queue down
// to the requests this surface is responsible for, and settles them. That lived
// inside ChatPage, so ChatPage was the only place in the app where a model could
// be told yes.
//
// The consequences were all the same bug wearing different clothes. Compare's
// Claude and Kimi panes raised cards that rendered on a hidden chat page and
// stalled the turn. Roundtable seats were given no app tools at all. Projects
// had no tool path on any provider. Each was recorded as a known gap, and each
// was really this one missing component.
//
// ── SCOPE IS THE WHOLE IDEA ─────────────────────────────────────────────────
// A host answers one scope and ignores everything else, because the broker is a
// single global queue and five panes rendering the same card is not a decision,
// it is five chances to press the wrong one. The scope string is whatever the
// surface uses to key its streams: a provider for a chat page, a pane id for
// Compare, a seat id for Roundtable. `runClientTool` stamps the same value on
// the request, so the two halves cannot drift.
//
// ChatPage keeps its own rendering for now. It works, it is woven into the
// proposal list and the per-hop batch, and rewriting a working surface to share
// code with three that did not exist yet is the trade that has gone wrong in
// this project before. It folds in once this has been exercised.

import { useEffect, useState } from 'react';
import { ToolProposalCard } from './ToolProposalCard';
import {
  subscribeApprovals, getPendingApprovals, settleApproval, cancelApprovalsFor,
  type ApprovalRequest,
} from '../utils/toolApproval';
import { requestAttention, clearAttention } from '../utils/attention';
import type { SpaceId } from '../spaces';
import { imageRunHint } from '../utils/imageCapabilities';

interface Props {
  /** Which requests this host answers. Must match the `provider` passed to
   *  `runClientTool` by the same surface. */
  scope: string;
  /**
   * `inline` — full cards in a transcript foot, where there is room.
   * `compact` — a narrower stack for a pane header or a seat, where a full card
   * would break the grid the surface is built on.
   * `floating` — v5.4.1. Pinned above the composer INSIDE the page's own scroll
   * column, capped in height with its own scroll and the arguments collapsed.
   * A tool with a long argument rendered as a wall that pushed the transcript
   * off screen; a card is a question, and a question should be one glance.
   * Deliberately NOT `position: fixed` on the window — that is what made cards
   * follow you to other pages in an earlier build.
   */
  layout?: 'inline' | 'compact' | 'floating';
  /** Raise the topbar chip for this space while something is waiting. A stall
   *  the user has scrolled past is invisible otherwise. */
  space?: SpaceId;
  /** Cancel anything still waiting when this host goes away, so a promise is
   *  never left inside a round loop that nothing can answer. Default true. */
  cancelOnUnmount?: boolean;
}

export function ApprovalHost({ scope, layout = 'inline', space, cancelOnUnmount = true }: Props) {
  const [all, setAll] = useState<ApprovalRequest[]>(getPendingApprovals);

  useEffect(() => subscribeApprovals(() => setAll(getPendingApprovals())), []);

  const mine = all.filter(a => a.provider === scope);

  useEffect(() => {
    if (!space) return;
    if (mine.length) {
      requestAttention(space, 'approval',
        mine.length === 1
          ? `${mine[0].providerLabel} is waiting on your approval to run ${mine[0].name}`
          : `${mine.length} actions are waiting on your approval`);
    } else {
      clearAttention(space, 'approval');
    }
  }, [space, mine.length, mine]);

  useEffect(() => {
    if (!cancelOnUnmount) return;
    return () => cancelApprovalsFor(scope);
  }, [scope, cancelOnUnmount]);

  if (!mine.length) return null;

  return (
    <div className={`approval-host approval-host-${layout}`}>
      {mine.map(a => (
        <ToolProposalCard
          key={a.id}
          proposal={{ callId: a.id, name: a.name, args: a.args, status: 'proposed' }}
          providerLabel={a.providerLabel}
          costHint={imageRunHint(a.args) ?? (a.name === 'generate_image'
            ? `${Number(a.args.count ?? 1)} image${Number(a.args.count ?? 1) === 1 ? '' : 's'} · billed to ${a.providerLabel}`
            : 'no cost')}
          onRun={(args) => settleApproval(a.id, { approved: true, args })}
          onCancel={() => settleApproval(a.id, { approved: false, args: a.args })}
        />
      ))}
    </div>
  );
}

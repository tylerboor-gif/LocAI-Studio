// ── components/TurnBody.tsx (v5.2.8.1) ───────────────────────────────────────
//
// ONE interleave renderer for Chat, Projects, Roundtable and Compare.
//
// v5.2.8 built the split (offsets + pieces + TurnActivity slices) inline in
// Chat.tsx. Compare / Projects / Roundtable called <TurnActivity turn={…} />
// with no from/to, so every row dumped in one block, and they never called
// setActiveLen so every row sat at at_len = 0.
//
// Tool rows stay OUT of message.content (C4.4). This only decides where they
// RENDER relative to the text that already exists.

import type { ReactNode } from 'react';
import { TurnActivity } from './WorkLogPanel';
import type { WorkLogEntry } from '../utils/workLog';
import { MessageContent } from './MessageContent';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';

export function InterleavedTurn({
  turn,
  content,
  renderText,
  activity,
  evidence,
}: {
  turn?: string;
  content: string;
  renderText?: (text: string) => ReactNode;
  activity?: WorkLogEntry[];
  /** v6.8.2.2 Lane C2 — the message's tool events, rendered inside their chronological activity rows. */
  evidence?: import('../types').ChatToolEvent[];
}) {
  const text = renderText ?? ((t: string) => <MessageContent text={t} />);
  if (!turn) return <>{content ? text(content) : null}</>;

  /* v6.7.9.2 §6 (CP-01) — one logical assistant Markdown document keeps ONE semantic parse. Activity is
     never used to cut raw Markdown into independently parsed fragments (that broke fences, tables, lists
     and emphasis). Rows that fired before any prose stay above; every later row is shown, in its original
     chronological order, in the shared activity disclosure adjacent to the uninterrupted body. Provider
     identity plays no part. */
  return (
    <>
      <TurnActivity turn={turn} entries={activity} from={0} to={1} evidence={evidence} />
      {content ? text(content) : null}
      <TurnActivity turn={turn} entries={activity} from={1} evidence={evidence} />
    </>
  );
}

/**
 * v5.2.8.2 — the provider mark pulses under THIS bubble until the turn
 * (tools included) is finished. The old "Thinking…" line died the moment
 * the first tool row landed because it was gated on `isStreaming && !content`.
 * This sits below the reply, not over the pane — same idea as the generative
 * tabs' spinner, smaller, on the bubble that is still working.
 */
export function TurnPulse({
  speaker,
  live,
  label,
}: {
  speaker: Speaker;
  live: boolean;
  label: string;
}) {
  if (!live) return null;
  /* ⚠️ v5.3.1 — GUARDED. `meta.tint` was read unguarded two lines down, so any
     caller passing a key this build does not know crashed the whole view. That
     is what a display glyph reaching here as `speaker as Speaker` did to the
     Compare page. The roundtable transcript has carried this exact guard since
     v4.10.1 (see the note in Compare.tsx); this call site never got it.
     A pulse is decoration: if we cannot draw it, we draw nothing. */
  const meta = SPEAKER_META[speaker];
  if (!meta) return null;
  return (
    <div
      className="turn-pulse"
      aria-live="polite"
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        marginTop: 8, color: 'var(--text-dim)', fontSize: 12,
      }}
    >
      <span
        className="turn-pulse-mark"
        style={{
          width: 16, height: 16, borderRadius: 999, fontSize: 9, fontWeight: 700,
          background: meta.tint, color: '#fff',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          animation: 'pulse 1.4s ease-in-out infinite',
        }}
      >{meta.short}</span>
      <span className="think-dots" aria-hidden><i /><i /><i /></span>
      <span>{label}</span>
    </div>
  );
}

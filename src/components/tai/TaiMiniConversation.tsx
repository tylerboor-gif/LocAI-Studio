/* ── TaiMiniConversation (v6.8.8.2 U4) — Mini TIA's conversation, grown out of her composer ───────────────────────────
 * Rendered inside the Mini composer (TaiCompanion), above the input, in the composer's own material: the running turns
 * (scrollable, newest in view), her action line at its edge, and the browser task's live view when there is one. It
 * collapses back into the composer when the conversation ends or has been idle for MINI_CONVO_IDLE_MS. A pure view of the
 * session it is given: it reads nothing, sends nothing and acts on nothing (the TAI module's containment).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { transcriptLines, type TaiSessionV1 } from '../../utils/tai/sessionProtocol';
import { miniConversationOpen, setMiniConversationOpen, subscribeMiniConversation } from './deliveryBus';
import { Button } from '../ui';
import { startBriefShown, subscribeStartBrief, startBriefRevision, closeStartBrief } from '../../utils/tai/standing/startBrief';

export const MINI_CONVO_IDLE_MS = 120_000;
/** v6.8.8.4 Gate B (5): how long the preview stays after the last change while she is not speaking. */
export const PREVIEW_FADE_MS = 8000;
export type MiniPreviewLines = { you: string | null; tia: string | null; action: ReactNode };
/** v6.8.8.4 Gate B (5): Ty's last line, her last line and her action line, while fresh (shown until PREVIEW_FADE_MS after
 *  the last change, and all the while she speaks); null otherwise. Read from the session it is given. */
export function useFreshPreview(session: TaiSessionV1 | null | undefined, action: ReactNode): MiniPreviewLines | null {
  const actionKey = typeof action === 'string' ? action : action ? 'shown' : '';
  const lines = Array.isArray(session?.turns) ? transcriptLines(session!).filter(l => (l.text ?? '').trim()) : [];
  const you = [...lines].reverse().find(l => l.who === 'You')?.text ?? null, tia = [...lines].reverse().find(l => l.who === 'TAI')?.text ?? null;
  const speaking = !!session?.activeResponseId, ended = ['idle', 'stopped', 'error'].includes(session?.state as string);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!you && !tia && !action) return;
    const on = setTimeout(() => setFresh(true), 0);
    const off = speaking ? undefined : setTimeout(() => setFresh(false), PREVIEW_FADE_MS);
    return () => { clearTimeout(on); if (off) clearTimeout(off); };
  }, [you, tia, actionKey, speaking]);
  return fresh && !ended && (you || tia || action) ? { you, tia, action } : null;
}
/** v6.8.8.4 Gate B (5), A5: the glass transcript pill, the top of Mini TIA's composer stack (TaiCompanion places the stack;
 *  it is never placed from the orb). Ty's last line, hers and her action line; pressing it opens the conversation in the
 *  composer. Its look is the bubble's as it was before Gate B (A5 restored it: Gate B had left it bare text). */
export function MiniPreview({ lines, onOpen }: { lines: MiniPreviewLines; onOpen: () => void }) {
  return (
    <button type="button" className="tai-mini-preview" data-tai-mini-preview onClick={onOpen} aria-expanded={false} aria-label="Open this conversation in Mini TIA's composer">
      {lines.you && <span className="tai-mini-preview-you">{lines.you}</span>}
      {lines.tia && <span className={`tai-mini-preview-tia${lines.action ? '' : ' is-two'}`}>{lines.tia}</span>}
      {lines.action && <span className="tai-mini-preview-action" data-tai-mini-preview-action>{lines.action}</span>}
    </button>
  );
}
export function useMiniConversation(): boolean { return useSyncExternalStore(subscribeMiniConversation, miniConversationOpen, miniConversationOpen); }
export function MiniConversation({ session, action = null, liveView = null, now = () => Date.now() }: { session: TaiSessionV1; /** her action line (host-built) */ action?: ReactNode; liveView?: ReactNode; /** tests only */ now?: () => number }) {
  const lines = Array.isArray(session?.turns) ? transcriptLines(session).filter(l => (l.text ?? '').trim()) : [];
  const list = useRef<HTMLOListElement | null>(null);
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [lines.length, lines.at(-1)?.text]);
  const ended = ['idle', 'stopped', 'error'].includes(session?.state as string);
  const lastAt = Math.max(0, ...(session?.turns ?? []).map(t => Number((t as { updatedAt?: number }).updatedAt ?? 0)));
  const busy = !!session?.activeResponseId || !!action;
  useEffect(() => {
    if (ended) { setMiniConversationOpen(false); return; }
    if (busy) return;
    const t = setTimeout(() => setMiniConversationOpen(false), Math.max(0, lastAt + MINI_CONVO_IDLE_MS - now()));
    return () => clearTimeout(t);
  }, [ended, busy, lastAt, now]);
  if (ended) return null;
  return (
    <section className="tai-mini-convo" data-tai-mini-convo aria-label="This conversation">
      {/* v6.8.8.4 A6 (item 9, Ty: "there doesn't seem to be a way to minimize the expanded transcript down to its normal"):
          the pill expands the conversation and this collapses it again, the same toggle (aria-expanded) on both. */}
      <Button variant="quiet" size="sm" className="tai-mini-convo-collapse" data-tai-mini-convo-collapse aria-expanded={true}
        aria-label="Show less: back to the glass pill" onClick={() => setMiniConversationOpen(false)}>Show less</Button>
      {lines.length ? <ol ref={list} className="tai-mini-convo-turns">{lines.map(l => <li key={l.id} data-who={l.who}><span className="tai-drawer-who">{l.label}</span> {l.text}</li>)}</ol>
        : <p className="ui-note">No conversation yet.</p>}
      {liveView && <div className="tai-mini-convo-live" data-tai-mini-convo-live>{liveView}</div>}
      {action && <p className="tai-mini-convo-action" role="status" data-tai-mini-convo-action>{action}</p>}
    </section>
  );
}

/* v6.8.8.7 s4 (D2): during quiet hours (or while a conversation was live) the start brief is not spoken: Mini TIA shows it
   in her dialog until he closes it. Her line, not a conversation turn: nothing of it enters a transcript. */
export function MiniBrief() {
  useSyncExternalStore(subscribeStartBrief, startBriefRevision, startBriefRevision);
  const b = startBriefShown();
  if (!b) return null;
  return <section className="tai-mini-convo tai-mini-brief" data-tai-mini-brief aria-label="Your brief">
    <p className="tai-mini-brief-text"><span className="tai-drawer-who">TIA</span> {b.text}</p>
    <Button variant="quiet" size="sm" onClick={() => closeStartBrief()} data-tai-mini-brief-close>Got it</Button>
  </section>;
}

/** v6.8.8.9 s5 (B2): the start brief that could not be said, at the top of Today and on the Companion page (as in Mini TIA),
 *  until he closes it; closing it in any place closes it everywhere and delivers it. */
export function StartBriefCard({ where }: { where: 'today' | 'companion' }) {
  useSyncExternalStore(subscribeStartBrief, startBriefRevision, startBriefRevision);
  const b = startBriefShown();
  if (!b) return null;
  /* v6.8.8.10 s5 (Z0.5): on the Companion page it floats over the stage's upper left (bounded, its own Got it), so it never
     pushes TIA or the composer down; on Today it stays at the top of the page. */
  return <section className={`tai-mini-convo tai-mini-brief tai-start-brief${where === 'companion' ? ' is-floating' : ''}`} data-tai-start-brief={where} aria-label="Your brief">
    <p><span className="tai-drawer-who">TIA</span> {b.text}</p>
    <Button variant="quiet" size="sm" onClick={() => closeStartBrief()} data-tai-start-brief-close>Got it</Button>
  </section>;
}

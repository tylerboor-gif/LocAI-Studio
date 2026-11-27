/* ── TaiMiniConversation (v6.8.8.2 U4) — Mini TIA's conversation, grown out of her composer ───────────────────────────
 * Rendered inside the Mini composer (TaiCompanion), above the input, in the composer's own material: the running turns
 * (scrollable, newest in view), her action line at its edge, and the browser task's live view when there is one. It
 * collapses back into the composer when the conversation ends or has been idle for MINI_CONVO_IDLE_MS. A pure view of the
 * session it is given: it reads nothing, sends nothing and acts on nothing (the TAI module's containment).
 */
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { transcriptLines, type TaiSessionV1 } from '../../utils/tai/sessionProtocol';
import { miniConversationOpen, setMiniConversationOpen, subscribeMiniConversation } from './deliveryBus';

export const MINI_CONVO_IDLE_MS = 120_000;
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
      {lines.length ? <ol ref={list} className="tai-mini-convo-turns">{lines.map(l => <li key={l.id} data-who={l.who}><span className="tai-drawer-who">{l.label}</span> {l.text}</li>)}</ol>
        : <p className="ui-note">No conversation yet.</p>}
      {liveView && <div className="tai-mini-convo-live" data-tai-mini-convo-live>{liveView}</div>}
      {action && <p className="tai-mini-convo-action" role="status" data-tai-mini-convo-action>{action}</p>}
    </section>
  );
}

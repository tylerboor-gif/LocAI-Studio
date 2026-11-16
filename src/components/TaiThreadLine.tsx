// ── TaiThreadLine.tsx (v6.8.7.4 D3) — "Continuing from 2:14 pm" · Start fresh ──
// Shown while a conversation carries on from Ty's last one (memory/withHandoverNote.ts). "Start fresh" drops the carried
// earlier turns for this conversation from its next turn; the handover note stays. Nothing shows for a fresh conversation.
// Built from the shared blocks. It lives beside TaiAppHost, not in components/tai: it reads the launcher's memory
// client and the native bridge, which stay outside TAI's contained visual components (tai-companion plan.35.18).
import { useEffect, useSyncExternalStore } from 'react';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { continuityVersion, continuityView, prepareConversation, startFresh, subscribeContinuity } from '../utils/tai/memory/withHandoverNote';
import { clockTime } from '../utils/tai/memory/handoverNote';
import { THREAD_INTO_MODES } from '../utils/tai/memory/thread';
import { Button } from './ui';

export function TaiThreadLine({ session }: { session: Pick<TaiSessionV1, 'sessionId' | 'mode' | 'state'> }) {
  useSyncExternalStore(subscribeContinuity, continuityVersion, continuityVersion);
  const local = THREAD_INTO_MODES.has(session.mode), ended = ['idle', 'stopped', 'error'].includes(session.state);
  // A conversation that is starting begins loading its thread now, so it is ready before the first turn.
  useEffect(() => { if (local && !ended) prepareConversation(session.sessionId, session.mode); }, [local, ended, session.sessionId, session.mode]);
  const view = continuityView(session.sessionId);
  if (!local || ended || !view || view.status !== 'continued' || view.continuingFrom == null) return null;
  if (view.dropped) return <p className="tai-fine tai-thread-line" role="status" data-tai-thread="fresh">Started fresh. The earlier conversation is left out.</p>;
  return (
    <p className="tai-fine tai-thread-line" role="status" data-tai-thread="continued">
      Continuing from {clockTime(view.continuingFrom)}{' '}
      <Button variant="quiet" size="sm" onClick={() => { startFresh(session.sessionId); }} data-tai-start-fresh>Start fresh</Button>
    </p>
  );
}

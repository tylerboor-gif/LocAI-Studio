// ── ambient/useAmbientLifecycle.ts (v6.8.5 M9) — Test Lab's ambient listening lifecycle ──
// Ambient listening ends when Test Lab is hidden (left, or the browser tab hidden), when its session ends, or when the
// launcher ends it (timeout, end of day, another tab), and the ambient session is stopped with it. A live session
// started later is never stopped by an earlier ambient ending: only the armed → off transition acts.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { disarmAmbient, getAmbient, subscribeAmbient, type AmbientEndReason } from './ambient';
import { heyTiaKeepsAcrossPages } from './heyTia';   // v6.8.8.7 s4 (D3): it listens while LocAI is open

const ENDED_STATES = ['idle', 'stopped', 'error'];
export function useAmbientLifecycle({ active, sessionState, liveState, stopSession }: {
  /** Test Lab is the visible page. */ active: boolean;
  /** The session's state as rendered. */ sessionState: string;
  /** The session's state now (not as last rendered). */ liveState: () => string;
  stopSession: (reason: string) => Promise<unknown>;
}) {
  const ambient = useSyncExternalStore(subscribeAmbient, getAmbient);
  const endAmbient = useCallback(async (reason: AmbientEndReason) => {
    await disarmAmbient(reason);
    if (!ENDED_STATES.includes(liveState())) await stopSession('ambient listening ended');
  }, [liveState, stopSession]);
  useEffect(() => { if (!active && getAmbient().armed && !heyTiaKeepsAcrossPages()) void endAmbient('test-lab-hidden'); }, [active, endAmbient]);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const h = () => { if (document.hidden && getAmbient().armed && !heyTiaKeepsAcrossPages()) void endAmbient('test-lab-hidden'); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, [endAmbient]);
  // The session ended by itself: disarm only (never stop a session started after it).
  useEffect(() => { if (getAmbient().armed && ['stopped', 'error'].includes(sessionState)) void disarmAmbient('session-ended'); }, [sessionState]);
  const wasArmed = useRef(false);
  useEffect(() => {
    const was = wasArmed.current; wasArmed.current = ambient.armed;
    if (was && !ambient.armed && ambient.endedBy && ambient.endedBy !== 'owner' && ambient.endedBy !== 'session-ended' && !ENDED_STATES.includes(liveState())) void stopSession('ambient listening ended');
  }, [ambient.armed, ambient.endedBy, liveState, stopSession]);
  return { ambient, endAmbient };
}

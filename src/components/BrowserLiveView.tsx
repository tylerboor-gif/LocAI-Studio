// ── components/BrowserLiveView.tsx (v6.8.7.1 D4) — watch TAI work in LocAI Browser ──
// The live thumbnail (frames from the launcher, memory only, at most 2 a second), TAI's one-line summary, and the
// owner's controls: Pause, Stop and Take over. Clicking the thumbnail brings the real LocAI Browser window forward.
// Mounted by the TAI host and handed to MiniTAI (components/tai stays free of native imports).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ButtonRow, IconButton, Surface } from './ui';
import { browserLiveFrame, showBrowserWindow, type BrowserLiveFrame } from '../utils/tai/nativeClient';
import { currentExecution, publishExecution, subscribeExecution, type ExecutionState } from '../utils/tai/hands/events';

export const TAKEOVER_LINE = "You took over. Say 'go ahead' to resume.";
const STATE_WORD: Record<ExecutionState, string> = { working: 'Working', 'waiting-approval': 'Waiting for you', paused: 'Paused', stopped: 'Stopped', done: 'Done', uncertain: 'Not sure it worked' };
const LIVE_STATES: ExecutionState[] = ['working', 'waiting-approval', 'paused', 'done'];

export function BrowserLiveView({ pollMs = 500 }: { pollMs?: number }) {
  const view = useSyncExternalStore(subscribeExecution, currentExecution, currentExecution);
  const [frame, setFrame] = useState<BrowserLiveFrame | null>(null);
  const watching = !!view && view.environment === 'browser' && LIVE_STATES.includes(view.state);
  useEffect(() => {
    if (!watching) return;
    let live = true, last = '';
    const ac = new AbortController();
    const tick = async () => {
      try { const f = await browserLiveFrame(ac.signal); if (live && f && f.frameId !== last) { last = f.frameId; setFrame(f); } } catch { /* the launcher may be busy; the next tick asks again */ }
    };
    void tick();
    const t = setInterval(() => { void tick(); }, pollMs);
    return () => { live = false; ac.abort(); clearInterval(t); };
  }, [watching, view?.taskId, pollMs]);
  if (!view || view.environment !== 'browser') return null;
  const set = (state: ExecutionState, caption?: string) => publishExecution({ taskId: view.taskId, state, ...(caption ? { caption } : {}) });
  return (
    <Surface level={2} className="tai-live-view" data-tai-live-view={view.state} aria-label="What TAI is doing">
      <button type="button" className="tai-live-thumb" onClick={() => { void showBrowserWindow(); }} title="Show the real LocAI Browser window" aria-label="Show the real LocAI Browser window" data-tai-live-thumb>
        {frame ? <img src={`data:image/jpeg;base64,${frame.data}`} alt={`Live view of ${view.title || view.origin}`} /> : <span className="ui-note">{watching ? 'Waiting for the page…' : 'No live view'}</span>}
      </button>
      <p className="tai-live-caption"><span className="tai-summary-label">TAI’s summary:</span> <span data-tai-live-caption>{view.caption || '—'}</span></p>
      <p className="ui-note">{STATE_WORD[view.state]} · step {view.step}{view.origin ? ` · ${view.origin.replace(/^https?:\/\//, '')}` : ''}</p>
      <ButtonRow aria-label="Supervise TAI">
        <IconButton icon="pause" label="Pause TAI" disabled={view.state !== 'working' && view.state !== 'waiting-approval'} onClick={() => set('paused')} data-tai-live-pause />
        <IconButton icon="stop" label="Stop TAI" disabled={view.state === 'stopped'} onClick={() => set('stopped')} data-tai-live-stop />
        <IconButton icon="hand" label="Take over" disabled={view.state === 'stopped'} onClick={() => { set('paused', TAKEOVER_LINE); void showBrowserWindow(); }} data-tai-live-takeover />
      </ButtonRow>
    </Surface>
  );
}

// ── components/BrowserLiveView.tsx (v6.8.7.1 D4) — watch TIA work in LocAI Browser ──
// The live thumbnail (frames from the launcher, memory only, at most 2 a second), TIA's one-line summary, and the
// owner's controls: Pause, Stop and Take over. Clicking the thumbnail brings the real LocAI Browser window forward.
// Mounted by the TAI host and handed to MiniTAI (components/tai stays free of native imports).
//
// v6.8.7.1.1 (Ty, Checkpoint B): a Close button; a finished task keeps its last frame and says "Done" (it never goes back
// to "Waiting for the page…"); a closed preview stays closed for that task when MiniTAI and the full stage switch, since
// each mounts its own copy of this view. Both facts live in this module (memory only), not in one mounted copy.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ButtonRow, IconButton, Surface } from './ui';
import { browserLiveFrame, showBrowserWindow, type BrowserLiveFrame } from '../utils/tai/nativeClient';
import { currentExecution, publishExecution, subscribeExecution, type ExecutionState } from '../utils/tai/hands/events';
import { pauseBrowserTaskForOwner } from '../utils/tai/browser/browserTask';
import { browserInteractResumable } from '../utils/tai/browser/browserInteract';

export const TAKEOVER_LINE = "You took over. Say 'go ahead' to resume.";
export const STATE_WORD: Record<ExecutionState, string> = { working: 'Working', 'waiting-approval': 'Waiting for you', paused: 'Paused', stopped: 'Stopped', done: 'Done', uncertain: 'Not sure it worked' };
/** States in which the page can still change: frames are asked for. A finished task keeps the last frame it had. */
const POLL_STATES: ExecutionState[] = ['working', 'waiting-approval', 'paused'];
const FINISHED: ExecutionState[] = ['done', 'stopped', 'uncertain'];

// ── shared by every mounted copy (MiniTAI and the full stage) ──
let lastFrame: { taskId: string; frame: BrowserLiveFrame } | null = null;
let dismissedTask: string | null = null;
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version++; for (const fn of [...listeners]) { try { fn(); } catch { /* a view */ } } };
const subscribeLive = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const liveVersion = () => version;
function keepFrame(taskId: string, frame: BrowserLiveFrame) { if (lastFrame?.taskId === taskId && lastFrame.frame.frameId === frame.frameId) return; lastFrame = { taskId, frame }; changed(); }
/** Close the preview for this task (a new task shows it again). */
export function dismissBrowserLiveView(taskId: string) { dismissedTask = taskId; changed(); }
export function resetBrowserLiveViewForTests() { lastFrame = null; dismissedTask = null; changed(); }

export const WINDOW_GONE_NOTE = 'LocAI Browser’s window is closed now (it quits after a minute unused). It opens again the next time TIA needs it.';
/** `onResume` (v6.8.7.1.3, Ty): the host sends "go ahead" as the owner's turn, the same words that resume by voice. */
export function BrowserLiveView({ pollMs = 500, onResume }: { pollMs?: number; onResume?: () => void }) {
  const [note, setNote] = useState<{ taskId: string; text: string } | null>(null);
  const view = useSyncExternalStore(subscribeExecution, currentExecution, currentExecution);
  useSyncExternalStore(subscribeLive, liveVersion, liveVersion);
  const taskId = view?.environment === 'browser' ? view.taskId : '';
  const dismissed = !!taskId && dismissedTask === taskId;
  const polling = !!taskId && !dismissed && POLL_STATES.includes(view!.state);
  const finished = !!view && FINISHED.includes(view.state);
  const haveFrame = !!taskId && lastFrame?.taskId === taskId;
  useEffect(() => {
    if (!polling) return;
    let live = true;
    const ac = new AbortController();
    const tick = async () => {
      try { const f = await browserLiveFrame(ac.signal); if (live && f) keepFrame(taskId, f); } catch { /* the launcher may be busy; the next tick asks again */ }
    };
    void tick();
    const t = setInterval(() => { void tick(); }, pollMs);
    return () => { live = false; ac.abort(); clearInterval(t); };
  }, [polling, taskId, pollMs]);
  // A task that finished before any frame arrived asks once for the page as it ended (no polling after that).
  useEffect(() => {
    if (!finished || haveFrame || dismissed || !taskId) return;
    const ac = new AbortController();
    void browserLiveFrame(ac.signal).then(f => { if (f) keepFrame(taskId, f); }).catch(() => undefined);
    return () => ac.abort();
  }, [finished, haveFrame, dismissed, taskId]);
  if (!view || view.environment !== 'browser' || dismissed) return null;
  const frame = haveFrame ? lastFrame!.frame : null;
  const set = (state: ExecutionState, caption?: string) => publishExecution({ taskId: view.taskId, state, ...(caption ? { caption } : {}) });
  // v6.8.7.1.1 (house rule 3): Pause, Stop and Take over go through the same path as voice "hold on" / "stop", which
  // aborts the step in flight (LocAI Browser cancels it in its telegraph delay) and ends the task's approval. Publishing
  // the state alone only repainted this view while the task kept going (Ty, Checkpoint B: "search this site" went on).
  const supervise = (state: 'paused' | 'stopped', caption?: string) => { if (!pauseBrowserTaskForOwner(state)) set(state); if (caption) set(state, caption); };
  const placeholder = finished ? STATE_WORD[view.state] : 'Waiting for the page…';
  // v6.8.7.1.3 (Ty): clicking the picture said nothing when LocAI Browser had already quit. Now it says so.
  const show = async () => { const shown = await showBrowserWindow(); setNote(shown ? null : { taskId: view.taskId, text: WINDOW_GONE_NOTE }); };
  // v6.8.7.1.3 (Ty): after a pause, Pause becomes Play while "go ahead" would resume this task.
  const resumable = view.state === 'paused' && !!onResume && browserInteractResumable(view.taskId);
  return (
    <Surface level={2} className="tai-live-view" data-tai-live-view={view.state} aria-label="What TIA is doing">
      <div className="tai-live-head">
        <p className="ui-note" data-tai-live-state>{STATE_WORD[view.state]} · step {view.step}{view.origin ? ` · ${view.origin.replace(/^https?:\/\//, '')}` : ''}</p>
        <IconButton icon="close" label="Close the preview" onClick={() => dismissBrowserLiveView(view.taskId)} data-tai-live-close />
      </div>
      <button type="button" className="tai-live-thumb" onClick={() => { void show(); }} title="Show the real LocAI Browser window" aria-label="Show the real LocAI Browser window" data-tai-live-thumb>
        {frame ? <img src={`data:image/jpeg;base64,${frame.data}`} alt={`${finished ? 'Last view' : 'Live view'} of ${view.title || view.origin}`} /> : <span className="ui-note" data-tai-live-placeholder>{placeholder}</span>}
      </button>
      <p className="tai-live-caption"><span className="tai-summary-label">TIA’s summary:</span> <span data-tai-live-caption>{view.caption || '—'}</span></p>
      {note?.taskId === view.taskId && <p className="ui-note" role="status" data-tai-live-note>{note.text}</p>}
      {!finished && (
        <ButtonRow aria-label="Supervise TIA">
          {resumable
            ? <IconButton icon="play" label="Resume TIA (go ahead)" onClick={() => onResume!()} data-tai-live-resume />
            : <IconButton icon="pause" label="Pause TIA" disabled={view.state !== 'working' && view.state !== 'waiting-approval'} onClick={() => supervise('paused')} data-tai-live-pause />}
          <IconButton icon="stop" label="Stop TIA" onClick={() => supervise('stopped')} data-tai-live-stop />
          <IconButton icon="hand" label="Take over" onClick={() => { supervise('paused', TAKEOVER_LINE); void showBrowserWindow(); }} data-tai-live-takeover />
        </ButtonRow>
      )}
    </Surface>
  );
}

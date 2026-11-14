// ── DeskLab.tsx (v6.8.6.6 Gate 6; v6.8.7.3 D6) — Test Lab › Desk Lab: Ty's workbench for Apple's hand tracking ─────────
// One layout top to bottom (PageColumns): the main column shows the camera with the hand skeleton over it, the live
// numbers and the gesture cards; the side column holds the camera, Start/Stop, mirror and sensitivity, and the
// two-camera comparison. Shared blocks only (Surface, Select, Toggle, Readout, Button, Disclosure).
// The camera turns on only on Start (with a visible indicator) and off on Stop, on leaving this page, when the tab is
// hidden, when the screen locks (LocAI Senses) or when the camera disconnects — said plainly, never switched to another.
// v6.8.7.3 D6 (smooth first): this page renders only when something a person reads changes. Per frame work lives in
// senses/deskSession.ts (picture, joints, gestures, skeleton); the numbers refresh twice a second (desklab/DeskReadouts);
// the picture is the browser's own live video, or Senses' preview when the two can't share the camera (desklab/DeskStage).
// Seams for the replicator (D7): `session.onGesture` (accepted gestures, after this page's handling), the stage's overlay
// layer (DeskStage children), `session.latestFrame()` (the joints at the moment of a gesture).
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Surface, SurfaceHead, Select, SettingRow, Toggle, Button, ButtonRow, PageColumns, Disclosure } from './ui';
import { cameraKindWords, cameraListState, refreshCameraList, subscribeCameraList } from '../utils/tai/senses/cameraList';
import { compareSources, deskLabCamera, setDeskLabCamera, type CompareRow } from '../utils/tai/senses/deskLab';
import { DeskSession } from '../utils/tai/senses/deskSession';
import { listPageCameras, pageCameraChoice, setPageCameraChoice, PICTURE_WORDS, type PageCamera } from '../utils/tai/senses/deskPicture';
import { emitHandsEvent } from '../utils/tai/hands/events';
import { liveHealth } from '../utils/tai/insights/client';
import { contextFlags } from '../utils/tai/insights/view';
import { DeskStage } from './desklab/DeskStage';
import { DeskReadouts, DeskGestureCards, ACTIONS } from './desklab/DeskReadouts';
import { ReplicaLayer, ReplicaPanel } from './desklab/ReplicaLayer';
import { ReplicaStage, type ReplicaTai } from '../utils/tai/senses/replicaStage';
import { liftCueOn, playLiftCue, setLiftCue } from '../utils/tai/senses/replicaCue';
import { readDroppedImageText } from '../utils/tai/senses/vision';

const SENSITIVITY = [{ value: '0.25', label: 'Strict' }, { value: '0.5', label: 'Normal' }, { value: '0.75', label: 'Loose' }];
const ENDED_WORDS: Record<string, string> = {
  stopped: 'Stopped. The camera is off.', 'middle-finger': 'Stopped by your middle finger. The camera is off.', 'camera-gone': 'The camera disconnected, so tracking stopped. The Desk Lab didn’t switch to another camera.',
  'screen-locked': 'Stopped because the screen locked. The camera is off.', hidden: 'Stopped because this tab was hidden. The camera is off.', error: 'Tracking stopped.',
};
export const GESTURE_HELP = 'Swipe: move one open hand sideways across the view. Expand: frame a shape with both hands, then widen them (around something on the desk, that lifts a copy of it; with a copy on the stage, it enlarges the copy). Collapse: with the view enlarged, bring both hands slowly together. Stop: hold up only your middle finger for under a second. Rest your hands briefly between gestures.';
export const REPLICA_HELP = 'Hold something in one hand and keep it still for a moment: a border appears around what LocAI found. Raise it toward the camera and a copy lifts onto the stage. Or frame something on the desk with both hands (a border appears) and widen them. Pinch the copy and drag to move it. Two pinched hands turning rotates it. Pinch it and hold still to open a magnifier. Drag it to a side edge and let go to put it on the shelf. Push an open palm toward the camera to let it go. To see the other side, turn the object over and lift again, then turn your open hand over to flip the copy. Your other hand can rest in view. With a copy on the stage, Expand enlarges it for you and TAI, and Collapse shrinks it back.';
export const DESK_PRIVACY = 'Frames stay on this Mac and aren’t saved. TAI sees a still only when you enlarge an object you lifted. Nothing is kept unless you say to keep it.';
/* The close-up camera: the Desk Lab's own choice (the desk webcam when unset), and whether the iPhone is held ready. */
const CLOSE_UP_KEY = 'locai.deskLab.closeUp', CLOSE_UP_READY_KEY = 'locai.deskLab.closeUpReady';
export function deskCloseUp(): { id: string; label: string } | null { try { const v = JSON.parse(globalThis.localStorage?.getItem(CLOSE_UP_KEY) ?? 'null'); return v && typeof v.id === 'string' && typeof v.label === 'string' ? { id: v.id, label: v.label } : null; } catch { return null; } }
export function setDeskCloseUp(c: { id: string; label: string } | null): void { try { if (c) localStorage.setItem(CLOSE_UP_KEY, JSON.stringify(c)); else localStorage.removeItem(CLOSE_UP_KEY); } catch { /* a convenience */ } }
const closeUpReady = () => { try { return globalThis.localStorage?.getItem(CLOSE_UP_READY_KEY) !== 'off'; } catch { return true; } };
const setCloseUpReady = (on: boolean) => { try { if (on) localStorage.removeItem(CLOSE_UP_READY_KEY); else localStorage.setItem(CLOSE_UP_READY_KEY, 'off'); } catch { /* a convenience */ } };
const isPhone = (kind: string) => kind === 'continuity';
export const MEMORY_TIGHT_LINE = 'The Mac is short on memory. Shutting the sandbox Mac down helps.';
const MEMORY_POLL_MS = 5000;

/** Is macOS's memory pressure above normal? Read from the launcher's live health sample while this page is open. */
function useMemoryTight(): boolean {
  const [tight, setTight] = useState(false);
  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout> | null = null;
    const read = async () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        try { const live = await liveHealth(); if (alive) setTight(contextFlags(live).memoryTight === true); } catch { /* not measured: say nothing */ }
      }
      if (alive) timer = setTimeout(() => void read(), MEMORY_POLL_MS);
    };
    void read();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, []);
  return tight;
}

function ExpandedCamera({ session, mirror, width, onClose, onStop, children }: { session: DeskSession; mirror: boolean; width: number; onClose: () => void; onStop: () => void; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal?.(); dialog.current?.querySelector('button')?.focus();
    return () => { previous?.focus?.(); };
  }, []);
  return createPortal(<dialog ref={dialog} className="desk-lab-expanded" aria-label="Expanded camera view" data-desk-expanded style={{ width }} onCancel={e => { e.preventDefault(); onClose(); }}>
    <Surface>
      <SurfaceHead title="Camera view · 2×" help="Slowly bring your two framed hands inward to return to the lab. Escape also returns; the camera stays on." />
      <DeskStage session={session} mirror={mirror} label="Expanded camera view with hand joints">{children}</DeskStage>
      <ButtonRow><Button onClick={onClose} data-desk-restore>Return to lab</Button><Button variant="danger" onClick={onStop}>Stop camera</Button></ButtonRow>
    </Surface>
  </dialog>, document.body);
}

/** `tai`: how the Desk Lab asks TAI to look at an enlarged copy (the host passes the conversation's own controls).
 *  `keepSlot`: a control for the enlarged copy's panel (keeping objects mounts its "Keep" button here).
 *  `drawerSlot`: a panel under the gesture tests (keeping objects mounts its "Kept objects" drawer here); `running` is
 *  whether a run is on. */
export function DeskLab({ tai = null, keepSlot, drawerSlot }: { tai?: ReplicaTai | null; keepSlot?: (stage: ReplicaStage) => ReactNode; drawerSlot?: (stage: ReplicaStage, running: boolean) => ReactNode } = {}) {
  const [session] = useState(() => new DeskSession());
  const [replicas] = useState(() => new ReplicaStage({
    cue: () => { playLiftCue(); },
    record: (event, metrics) => { void emitHandsEvent(event, session.currentRunId(), metrics); },
    aspect: () => { const r = session.renderer.stage?.getBoundingClientRect(); return r && r.height > 0 ? r.width / r.height : 16 / 9; },
    readText: async dataUri => (await readDroppedImageText(dataUri)).lines.map(l => l.text),
  }));
  const [closeUp, setCloseUp] = useState(deskCloseUp), [phoneReady, setPhoneReady] = useState(closeUpReady), [liftSound, setLiftSound] = useState(liftCueOn);
  const st = useSyncExternalStore(session.subscribe, session.state, session.state);
  const cams = useSyncExternalStore(subscribeCameraList, cameraListState, cameraListState);
  const [chosen, setChosen] = useState(deskLabCamera);
  const [mirror, setMirror] = useState(true), [sensitivity, setSensitivity] = useState('0.5');
  const [expandedWidth, setExpandedWidth] = useState<number | null>(null);
  const [pageCams, setPageCams] = useState<PageCamera[]>([]), [pageChoice, setPageChoice] = useState<string | null>(null);
  const [compareA, setCompareA] = useState(''), [compareB, setCompareB] = useState(''), [compare, setCompare] = useState<CompareRow[] | null>(null), [comparing, setComparing] = useState<string | null>(null);
  const compareAc = useRef<AbortController | null>(null);
  const memoryTight = useMemoryTight();

  useEffect(() => { void refreshCameraList(); }, []);   // listing captures nothing
  useEffect(() => { void listPageCameras().then(setPageCams); }, [st.picture.pageVideoLive]);   // names appear once the browser may use a camera
  useEffect(() => { setPageChoice(chosen ? pageCameraChoice(chosen.id) : null); }, [chosen]);
  useEffect(() => { session.configure({ mirror, sensitivity: Number(sensitivity) }); }, [session, mirror, sensitivity]);
  const expand = () => { session.configure({ expanded: true }); setExpandedWidth(old => old ?? Math.max(1, (session.renderer.stage?.getBoundingClientRect().width || 640) * 2)); };
  const collapse = () => { session.configure({ expanded: false }); setExpandedWidth(null); };
  const mirrorNow = useRef(mirror); mirrorNow.current = mirror;
  useEffect(() => { replicas.setTai(tai); }, [replicas, tai]);
  // The replica's own gestures read every analysed frame, outside React.
  useEffect(() => session.onFrame((f, c) => replicas.frame(f, c)), [session, replicas]);
  useEffect(() => session.onGesture(action => {
    if (action === 'expand') {
      // Expand enlarges the copy on the stage. With no copy it lifts what the two hands framed, or, when LocAI Senses picks
      // out no single object there, enlarges the view (as before).
      const at = session.latestFrame();
      void replicas.expandGesture({ mirror: mirrorNow.current, hands: at?.hands ?? [], aspect: at && at.sourceHeight > 0 ? at.sourceWidth / at.sourceHeight : undefined }).then(outcome => {
        if (!session.state().running) return;
        if (outcome === 'nothing') setExpandedWidth(old => old ?? Math.max(1, (session.renderer.stage?.getBoundingClientRect().width || 640) * 2));
        else if (outcome !== 'enlarged') session.configure({ expanded: false });   // a lift leaves nothing enlarged, so Expand works again
      });
    } else if (action === 'collapse' || action === 'stop-camera') { replicas.collapse(); setExpandedWidth(null); }
  }), [session, replicas]);
  // An enlarged copy (by gesture or by its button) counts as "expanded" for the Collapse gesture.
  const replicaExpanded = useSyncExternalStore(replicas.subscribe, () => replicas.state().expanded, () => false);
  useEffect(() => { session.configure({ expanded: replicaExpanded || expandedWidth !== null }); }, [session, replicaExpanded, expandedWidth]);
  // A run starts: the close-up camera is held ready. A run ends: it is released and every copy goes.
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    if (st.running && chosen && startedFor.current !== chosen.id) { startedFor.current = chosen.id; replicas.runStarted(chosen.id, closeUp, phoneReady ? 'warm' : 'on-demand'); }
    else if (!st.running && startedFor.current) { startedFor.current = null; replicas.clear(); }
    if (!st.running) setExpandedWidth(null);
  }, [st.running]);   // eslint-disable-line react-hooks/exhaustive-deps -- the choices are fixed while a run is on
  useEffect(() => () => replicas.clear(), [replicas]);
  // Leaving the page, or hiding the tab, turns the camera off.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden' && (session.state().running || compareAc.current)) { session.stop('hidden'); compareAc.current?.abort(); } };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); session.dispose(); compareAc.current?.abort(); };
  }, [session]);

  const connected = !!chosen && !!cams.cameras?.some(c => c.id === chosen.id);
  const start = () => { if (chosen && connected && !compareAc.current) void session.start(chosen, pageChoice); };
  const runCompare = async () => {
    const list = [compareA, compareB].map(id => cams.cameras?.find(c => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
    if (list.length !== 2 || st.running) return;
    const ac = new AbortController(); compareAc.current = ac; setCompare(null);
    try { setCompare(await compareSources(list, { seconds: 5, signal: ac.signal, onProgress: label => setComparing(label) })); }
    finally { compareAc.current = null; setComparing(null); }
  };

  const running = st.running, armed = st.armed;
  const options = [{ value: '', label: 'Choose a camera' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label, hint: cameraKindWords(c.kind) })), ...(chosen && !connected ? [{ value: chosen.id, label: `${chosen.label} (not connected)` }] : [])];
  const pageOptions = [{ value: '', label: 'Match by name' }, ...pageCams.filter(c => c.label).map(c => ({ value: c.deviceId, label: c.label }))];
  const pictureNote = st.picture.reason ? PICTURE_WORDS[st.picture.reason] : running && st.picture.pageVideoLive ? 'Live video from this page. LocAI Senses sends only the hand joints.' : null;
  const allDone = ACTIONS.every(a => st.completed.includes(a.action));
  const phones = (cams.cameras ?? []).filter(c => isPhone(c.kind));
  const closeUpOptions = [{ value: '', label: 'Desk webcam' }, ...phones.map(c => ({ value: c.id, label: 'iPhone', hint: c.label })), ...(closeUp && !phones.some(c => c.id === closeUp.id) ? [{ value: closeUp.id, label: 'iPhone (not connected)' }] : [])];
  const layer = <ReplicaLayer stage={replicas} />;

  const main = <>
    <Surface data-desk-lab-live aria-labelledby="desk-live-h">
      <SurfaceHead id="desk-live-h" level={3} title="Camera and hand tracking" help="The camera's live picture, with the joints and hand outlines Apple Vision finds drawn over it." />
      <p className="ui-note" role="status" data-desk-camera-state={running ? 'on' : 'off'}>{running ? <strong>● Camera on · tracking {chosen?.label}</strong> : st.ended ? ENDED_WORDS[st.ended] ?? ENDED_WORDS.error : 'Camera off. Choose a camera and press Start.'}</p>
      {memoryTight && <p className="ui-note" role="status" data-desk-memory-tight>{MEMORY_TIGHT_LINE}</p>}
      {expandedWidth !== null && running ? <p className="ui-note" data-desk-stage-away>Shown enlarged. Return to the lab to see it here.</p> : <DeskStage session={session} mirror={mirror} label="Camera picture with hand joints">{layer}</DeskStage>}
      {pictureNote && <p className="ui-note" data-desk-picture={st.picture.previewFallback ? 'preview' : 'live'} data-desk-picture-reason={st.picture.reason ?? ''}>{pictureNote}</p>}
      <ButtonRow><Button variant="quiet" disabled={!running} onClick={expand} data-desk-expand>Expand view 2×</Button></ButtonRow>
      <ReplicaPanel stage={replicas} running={running} mirror={mirror} keepSlot={keepSlot} />
      <DeskReadouts session={session} />
    </Surface>
    {drawerSlot?.(replicas, running)}
    <Surface data-desk-gestures aria-labelledby="desk-gestures-h">
      <SurfaceHead id="desk-gestures-h" level={3} title="Gesture tests" help="Each card shows what the detector picks up. Sensitivity is on the right." />
      <DeskGestureCards session={session} />
      <p className="ui-note" data-desk-gesture-feedback data-desk-action-state={running && armed ? 'armed' : 'off'} data-desk-guide-complete={allDone}>{running && armed ? 'Gesture actions on' : 'Gesture actions off'} · <span data-desk-accepted>{st.accepted}</span> accepted{allDone ? ' · all five action gestures accepted' : ''}</p>
      <p className="ui-note" data-desk-last-action>Last gesture: {st.lastAction}</p>
      <Disclosure title="How to do the gestures" data-desk-gesture-help><p className="ui-note">{GESTURE_HELP}</p></Disclosure>
      <Disclosure title="How to lift and handle an object" data-desk-replica-help><p className="ui-note">{REPLICA_HELP}</p></Disclosure>
    </Surface>
  </>;

  const side = <>
    <Surface data-desk-controls aria-labelledby="desk-controls-h">
      <SurfaceHead id="desk-controls-h" level={3} title="Camera" help="Any camera this Mac offers, Desk View included. This is the Desk Lab’s own choice; TAI’s desk look keeps its own." />
      <SettingRow label="Camera" help={chosen && !connected ? `${chosen.label} isn’t connected. The Desk Lab won’t use another camera instead.` : 'Turns on only when you press Start.'}
        control={<Select label="Desk Lab camera" width="md" value={chosen?.id ?? ''} options={options} disabled={running} data-desk-camera-select
          onChange={v => { const c = cams.cameras?.find(x => x.id === v); const next = c ? { id: c.id, label: c.label } : null; setChosen(next); setDeskLabCamera(next); }} />} />
      <SettingRow label="Picture" help="The page shows this camera itself. Found by name; choose it here if the names differ."
        control={<Select label="Picture camera" width="md" value={pageChoice ?? ''} options={pageOptions} disabled={running || !chosen} data-desk-page-camera
          onChange={v => { if (!chosen) return; setPageCameraChoice(chosen.id, v || null); setPageChoice(v || null); }} />} />
      <SettingRow label="Close-ups" help={closeUp && !phones.some(c => c.id === closeUp.id) ? 'Your iPhone isn’t connected, so close-ups come from the desk webcam.' : 'The camera that takes the still when you lift an object. The iPhone is sharper; its picture shows only during a lift and while a copy is enlarged.'}
        control={<Select label="Close-ups" width="md" value={closeUp?.id ?? ''} options={closeUpOptions} disabled={running} data-desk-close-up
          onChange={v => { const c = phones.find(x => x.id === v); const next = c ? { id: c.id, label: c.label } : null; setCloseUp(next); setDeskCloseUp(next); }} />} />
      {closeUp && <SettingRow label="Keep the iPhone ready" help="On: it stays connected during a run, so a lift is quick. Off: it starts when you lift, which takes a moment longer."
        control={<Toggle label="Keep the iPhone ready" checked={phoneReady} disabled={running} onChange={v => { setPhoneReady(v); setCloseUpReady(v); }} data-desk-close-up-ready />} />}
      <SettingRow label="Sound on a lift" help="A quiet sound when a copy lifts off." control={<Toggle label="Sound on a lift" checked={liftSound} onChange={v => { setLiftSound(v); setLiftCue(v); }} data-desk-lift-sound />} />
      <SettingRow label="Mirror" help="Flip the view like a mirror. Vision’s frames are not changed." control={<Toggle label="Mirror" checked={mirror} onChange={setMirror} />} />
      <SettingRow label="Gesture sensitivity" help="Looser accepts rougher shapes." control={<Select label="Gesture sensitivity" width="sm" value={sensitivity} options={SENSITIVITY} onChange={setSensitivity} />} />
      <SettingRow label="Gesture actions" help="Start turns these local controls on. Turn Off for tracking only." control={<Toggle label="Gesture actions" checked={armed} disabled={!running} onChange={value => session.configure({ armed: value })} />} />
      <ButtonRow>
        {running ? <Button variant="danger" onClick={() => session.stop()} data-desk-stop>Stop</Button>
          : <Button variant="primary" disabled={!connected || !!comparing} onClick={start} data-desk-start>Start</Button>}
        <Button variant="quiet" size="sm" disabled={cams.loading || running} onClick={() => void refreshCameraList()}>List cameras again</Button>
      </ButtonRow>
      <p className="ui-note" data-desk-privacy>{DESK_PRIVACY}</p>
    </Surface>
    <Surface data-desk-compare aria-labelledby="desk-compare-h">
      <SurfaceHead id="desk-compare-h" level={3} title="Compare two cameras" help="The same 5-second test on each, one after the other. Numbers only." />
      <SettingRow label="First" control={<Select label="First camera" width="md" value={compareA} options={[{ value: '', label: 'Choose' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label }))]} onChange={setCompareA} disabled={!!comparing || running} />} />
      <SettingRow label="Second" control={<Select label="Second camera" width="md" value={compareB} options={[{ value: '', label: 'Choose' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label }))]} onChange={setCompareB} disabled={!!comparing || running} />} />
      <ButtonRow><Button onClick={() => void runCompare()} disabled={!compareA || !compareB || compareA === compareB || running || !!comparing} data-desk-compare-run>{comparing ? `Testing ${comparing}…` : 'Run comparison'}</Button></ButtonRow>
      {compare && <table className="ui-note" data-desk-compare-results><thead><tr><th>Camera</th><th>fps</th><th>Delay ms</th><th>Hands found</th><th>Confidence</th></tr></thead>
        <tbody>{compare.map(r => <tr key={r.deviceId}><td>{r.label}{r.ended !== 'stopped' ? ` (${r.ended})` : ''}</td><td>{r.fps}</td><td>{r.delayMs ?? '—'}</td><td>{r.detectionRate == null ? '—' : Math.round(r.detectionRate * 100)}%</td><td>{r.meanConfidence == null ? '—' : Math.round(r.meanConfidence * 100)}%</td></tr>)}</tbody></table>}
    </Surface>
  </>;
  return <><PageColumns data-desk-lab main={main} side={side} />{expandedWidth !== null && running && <ExpandedCamera session={session} mirror={mirror} width={expandedWidth} onClose={collapse} onStop={() => session.stop()}>{layer}</ExpandedCamera>}</>;
}

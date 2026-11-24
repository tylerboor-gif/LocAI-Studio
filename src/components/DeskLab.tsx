// ── DeskLab.tsx (v6.8.6.6 Gate 6; v6.8.7.3 D6; Desk Lab rework) — Test Lab › Desk Lab: Ty's workbench for the desk ──────
// One layout top to bottom (PageColumns): the main column shows the camera with the hand skeleton, the marked work area
// and the desk's numbered objects over it, the copy's controls, the live numbers and the gesture cards; the side column
// holds the camera (with the two-camera comparison as a sub-line), the work area, Start/Stop, "Seeing what it saw", and
// the kept objects. Shared blocks only (Surface, Select, Toggle, Readout, Button, Disclosure).
// The camera turns on only on Start (with a visible indicator) and off on Stop, on leaving this page, when the tab is
// hidden, when the screen locks (LocAI Senses) or when the camera disconnects — said plainly, never switched to another.
// This page renders only when something a person reads changes. Per frame work lives outside React:
//   senses/deskSession.ts  picture, joints, the old gesture cards, the skeleton and the hand cursor;
//   senses/deskWatch.ts    what LocAI Senses' desk memory says, the run's objects, selecting, when a copy lifts;
//   senses/replicaStage.ts the copy on the stage and handling it with the hands.
// One state at a time: Mark your desk → Watching → Selected → Copy on stage → Enlarged.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Surface, SurfaceHead, Select, SettingRow, Toggle, Button, ButtonRow, PageColumns, Disclosure, Field } from './ui';
import { cameraKindWords, cameraListState, refreshCameraList, subscribeCameraList } from '../utils/tai/senses/cameraList';
import { compareSources, deskCapture, deskDebugSave, deskDebugState, deskLabCamera, deskRecordClip, deskRelearn, deskSetCorners, deskSnapshot, setDeskLabCamera, type CompareRow, type DeskDebugState } from '../utils/tai/senses/deskLab';
import { DeskSession } from '../utils/tai/senses/deskSession';
import { DeskWatch, type DeskFlow } from '../utils/tai/senses/deskWatch';
import { saveCorners, savedCorners, validCorners } from '../utils/tai/senses/deskGeometry';
import { composeSnapshot, snapshotNumbers } from '../utils/tai/senses/deskDebug';
import type { DeskCorners } from '../utils/tai/senses/deskProtocol';
import { listPageCameras, pageCameraChoice, setPageCameraChoice, PICTURE_WORDS, type PageCamera } from '../utils/tai/senses/deskPicture';
import { emitHandsEvent } from '../utils/tai/hands/events';
import { liveHealth, recordDeskLabHealth } from '../utils/tai/insights/client';
import { contextFlags } from '../utils/tai/insights/view';
import { DeskStage } from './desklab/DeskStage';
import { DeskReadouts, DeskGestureCards, ACTIONS } from './desklab/DeskReadouts';
import { DeskObjectsLayer } from './desklab/DeskObjectsLayer';
import { MODE_WORDS, ReplicaLayer, ReplicaPanel } from './desklab/ReplicaLayer';
import { ReplicaStage, shownSide, captureNewest, type Replica, type ReplicaTai } from '../utils/tai/senses/replicaStage';
import { DESK_SEE_LABEL, deskSeeAllowed, deskSense, setDeskSeeAllowed, subscribeDeskSee } from '../utils/tai/senses/deskSense';
import { DeskLooks } from '../utils/tai/senses/deskLook';
import { liftCueOn, playLiftCue, setLiftCue } from '../utils/tai/senses/replicaCue';
import { readDroppedImageText } from '../utils/tai/senses/vision';
import { deskPresence } from '../utils/tai/senses/deskPresence';
import { deskMeasureOn, setDeskMeasureOn } from '../utils/tai/senses/deskMeasure';
import { liftMeasure } from '../utils/tai/senses/objectLift';
import type { TrackedHand } from '../utils/tai/senses/deskLab';
import { sayHostLine } from '../utils/tai/scribe/scribeSession';
import { replyIsSpeaking } from '../utils/tai/floor/replySpeaking';
import { PointZones, handsOffControls } from '../utils/tai/senses/pointZones';
import { handShape } from '../utils/tai/senses/handShape';
import { POINT_TO_SCAN, SET_IT_DOWN, setScanVision } from '../utils/tai/senses/deskScan';
import { deskPinControls, setDeskPinControls } from '../utils/tai/senses/shapeOrientation';

/** v6.8.8.1 C3: TIA's line when "TIA, scan this" started a scan (no promise: it says what is happening). */
export const SCAN_STARTED_LINE = 'Scanning it now. It takes about 15 seconds.';

const SENSITIVITY = [{ value: '0.25', label: 'Strict' }, { value: '0.5', label: 'Normal' }, { value: '0.75', label: 'Loose' }];
const ENDED_WORDS: Record<string, string> = {
  stopped: 'Stopped. The camera is off.', 'middle-finger': 'Stopped by your middle finger. The camera is off.', 'camera-gone': 'The camera disconnected, so tracking stopped. The Desk Lab didn’t switch to another camera.',
  'screen-locked': 'Stopped because the screen locked. The camera is off.', hidden: 'Stopped because this tab was hidden. The camera is off.', 'replay-ended': 'The clip finished. The camera was never on.', error: 'Tracking stopped.',
};
export const GESTURE_HELP = 'Swipe: move one open hand sideways across the view. Expand: frame a shape with both hands, then widen them to see the camera view twice as large. Collapse: with the view enlarged, bring both hands slowly together. Stop: hold up only your middle finger for under a second. Rest your hands briefly between gestures.';
export const REPLICA_HELP = 'First mark your desk’s four corners. Then set something down in that area and take your hand away: it gets an outline and a number. Select it by pointing at it (index finger out, the others curled) and holding still, or by closing an open hand on it. Pick it up and its copy stays behind where it lay; for something you can’t pick up, keep pointing a second longer or press Lift on its number. Close a hand on the copy (a pinch or a fist) to grab and move it, and open your hand to let it stay. Twist your wrist while holding it to turn it. Close both hands on it to turn and stretch it; stretched far enough it is enlarged, squeezed small it returns. Let go of it at a side edge to put it on the shelf. A fast open-hand shove that starts on it lets it go. Magnifier and Flip are buttons. The ✕ on the picture, or Escape, lets the copy go.';
/** v6.8.8.1 D4: Scan and the tickers (one paragraph). Re-check (Ty, 11-24): the capture sentences are gone from REPLICA_HELP with its button, and the tall-objects line is his own words. */
export const SCAN_HELP = 'To make a 3D copy, select something resting on the desk and press Scan on its number (or point at Scan and hold still until the ring fills), press Scan under a copy, or say “TIA, scan this”. It is made on this Mac from the picture taken while it rested, in about 15 seconds (the first scan after setting up takes up to a minute); the ✕ or Escape cancels it and the copy stays a photo. Scans work best with the object lying down, face up, or held up. A 3D copy has three tickers: left and right under it, up and down beside it, and a wheel for turning it in place. Rest a pointing finger on one until it lights up, then slide along it; the mouse and the arrow keys work too. Left, right, up and down stop where the scan can still show it; the faint marks beyond are for later. Twisting your wrist while you hold the copy turns it left and right, and turning it with both hands turns the wheel. The tickers always show how it is turned now. They follow the copy as you move it; Pin the controls, under Work area, keeps them where they are. Keep keeps the 3D copy with the object.';
export const DESK_PRIVACY = 'While the Desk Lab runs, LocAI remembers what your desk looks like so it can tell what you set down or pick up. That memory stays on this Mac, is never saved, and is forgotten when you press Stop. While “Let TIA see the desk while the Desk Lab is on” is on, TIA may take one picture of the desk or of one object when you ask about it or hand it to her: the picture flashes, is read by the model on this Mac only, and is listed in TIA Activity. Turn that off and she never looks. Nothing is kept unless you say to keep it.';
export const FLOW_WORDS: Record<DeskFlow, string> = { calibrate: 'Mark your desk', watching: 'Watching', selected: 'Selected', copy: 'Copy on stage', enlarged: 'Enlarged' };
/* The close-up camera: the Desk Lab's own choice (the desk webcam when unset), and whether the iPhone is held ready
   (only when Ty turns that on). */
const CLOSE_UP_KEY = 'locai.deskLab.closeUp', CLOSE_UP_READY_KEY = 'locai.deskLab.closeUpReady';
export function deskCloseUp(): { id: string; label: string } | null { try { const v = JSON.parse(globalThis.localStorage?.getItem(CLOSE_UP_KEY) ?? 'null'); return v && typeof v.id === 'string' && typeof v.label === 'string' ? { id: v.id, label: v.label } : null; } catch { return null; } }
export function setDeskCloseUp(c: { id: string; label: string } | null): void { try { if (c) localStorage.setItem(CLOSE_UP_KEY, JSON.stringify(c)); else localStorage.removeItem(CLOSE_UP_KEY); } catch { /* a convenience */ } }
const closeUpReady = () => { try { return globalThis.localStorage?.getItem(CLOSE_UP_READY_KEY) === 'on'; } catch { return false; } };
const setCloseUpReady = (on: boolean) => { try { if (on) localStorage.setItem(CLOSE_UP_READY_KEY, 'on'); else localStorage.removeItem(CLOSE_UP_READY_KEY); } catch { /* a convenience */ } };
const isPhone = (kind: string) => kind === 'continuity';
/* v6.8.8 D2 (house rule 4): the line said "Shutting the sandbox Mac down helps" whether or not the sandbox ran (Ty saw
 * it with the sandbox off). Nothing in LocAI can tell whether the sandbox VM is running (insights/verdicts.ts has a
 * `sandboxMacRunning` fact, but nothing sets it), so the line says only what is known. `memoryTightLine(true)` names the
 * sandbox, for the day something can tell. */
export const MEMORY_TIGHT_LINE = 'The Mac is short on memory. Closing other apps or browser tabs helps.';
export const memoryTightLine = (sandboxRunning?: boolean): string => sandboxRunning === true ? 'The Mac is short on memory. The sandbox Mac is running: shutting it down helps.' : MEMORY_TIGHT_LINE;
const MEMORY_POLL_MS = 5000;
const REPLAY_CAMERA = { id: 'desk-lab-saved-clip', label: 'a saved clip' };

/** Is macOS's memory pressure above normal? Read from the launcher's live health sample while this page is open. */
function useMemoryTight(running?: () => { runId: string; analysisPerSecond?: number; cpuPercent?: number } | null): boolean {
  const [tight, setTight] = useState(false);
  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout> | null = null;
    const read = async () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        // v6.8.7.4 D0: while the Desk Lab runs, the same five-second reading is stored (Health, "Over time").
        try { const run = running?.() ?? null; const live = run ? await recordDeskLabHealth(run) : await liveHealth(); if (alive) setTight(contextFlags(live).memoryTight === true); } catch { /* not measured: say nothing */ }
      }
      if (alive) timer = setTimeout(() => void read(), MEMORY_POLL_MS);
    };
    void read();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, []);
  return tight;
}

/** D10: a hand's palm centre (frame coordinates): the wrist and the knuckles it has. */
function palmOf(h: TrackedHand): [number, number] | null {
  const js = (['wrist', 'indexMCP', 'middleMCP', 'ringMCP', 'littleMCP'] as const).map(n => h.joints[n]).filter((j): j is NonNullable<typeof j> => !!j);
  return js.length ? [js.reduce((n, j) => n + j[0], 0) / js.length, js.reduce((n, j) => n + j[1], 0) / js.length] : null;
}
/** D10: a short flash over the preview each time TAI takes a picture (deskPresence.flash()). */
function DeskFlash() {
  const p = useSyncExternalStore(deskPresence.subscribe, deskPresence.state, deskPresence.state);
  const [since] = useState(() => p.flashAt);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!p.flashAt || p.flashAt === since) return;
    setShown(p.flashAt);
    const t = setTimeout(() => setShown(old => (old === p.flashAt ? null : old)), 350);
    return () => clearTimeout(t);
  }, [p.flashAt, since]);
  return shown ? <div key={shown} className="desk-flash" aria-hidden="true" data-desk-flash /> : null;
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

/** `tai`: how the Desk Lab asks TAI to look at an enlarged copy when Ty presses one of its Ask buttons (the host passes
 *  the conversation's own controls). `keepSlot`: a control beside the copy's buttons (keeping objects mounts its "Keep"
 *  there). `drawerSlot`: a panel in the side column under the camera (the "Kept objects" drawer); `running` is whether a
 *  run is on. */
/** What the Desk Lab needs from TAI's host: the old ask (a typed turn into the conversation), whether a conversation is on, and why its model can't see (or null). */
export type DeskTai = ReplicaTai & { live?: () => boolean; cantSee?: () => string | null };
export function DeskLab({ tai = null, keepSlot, drawerSlot }: { tai?: DeskTai | null; keepSlot?: (stage: ReplicaStage) => ReactNode; drawerSlot?: (stage: ReplicaStage, running: boolean) => ReactNode } = {}) {
  const [session] = useState(() => new DeskSession());
  const [replicas] = useState(() => new ReplicaStage({
    cue: () => { playLiftCue(); },
    record: (event, metrics) => { void emitHandsEvent(event, session.currentRunId(), metrics); },
    aspect: () => { const r = session.renderer.stage?.getBoundingClientRect(); return r && r.height > 0 ? r.width / r.height : 16 / 9; },
    readText: async dataUri => (await readDroppedImageText(dataUri)).lines.map(l => l.text),
    // D11: a copy left on TAI is handed to him: a look at that object.
    onLook: rep => { const side = shownSide(rep); void looksRef.current?.report(rep.objectNumber ?? -1, { sha256: side.sha256, dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.png.length }, 'button'); },
    onDrop: rep => { if (deskPresence.state().on && deskPresence.contains(rep.x, rep.y)) handOver.current?.(rep, 'hand-over'); },
    capture: on => deskCapture(on),
    // With a voice session on, TAI says each capture prompt once as its step begins, through the live
    // session's own voice (sayHostLine says nothing without one, or while minutes are taken); never over his own reply.
    say: text => { if (!replyIsSpeaking()) void sayHostLine(text).catch(() => false); },
  }));
  const looksRef = useRef<DeskLooks | null>(null);
  const handOver = useRef<((rep: Replica, by: 'hand-over' | 'button', text?: string) => void) | null>(null), taiRef = useRef<DeskTai | null>(tai);
  taiRef.current = tai;
  // v6.8.8.1 Gates C and D: controls on the preview a pointing finger works (the Scan chip; the tickers)
  const [zones] = useState(() => new PointZones());
  const mirrorRef = useRef(true);
  const [watch] = useState(() => new DeskWatch({ stage: replicas, sense: deskSense, record: (event, metrics) => { void emitHandsEvent(event, session.currentRunId(), metrics as unknown as Record<string, number | boolean>); } }));
  const [closeUp, setCloseUp] = useState(deskCloseUp), [phoneReady, setPhoneReady] = useState(closeUpReady), [liftSound, setLiftSound] = useState(liftCueOn);
  const [measureSides, setMeasureSides] = useState(deskMeasureOn);   // v6.8.8 D0: off unless turned on
  const [pinControls, setPinControls] = useState(deskPinControls);   // re-check: the 3D copy's tickers stay put; off unless turned on
  const st = useSyncExternalStore(session.subscribe, session.state, session.state);
  const desk = useSyncExternalStore(watch.subscribe, watch.state, watch.state);
  const rs = useSyncExternalStore(replicas.subscribe, replicas.state, replicas.state);
  const cams = useSyncExternalStore(subscribeCameraList, cameraListState, cameraListState);
  const [chosen, setChosen] = useState(deskLabCamera);
  const [mirror, setMirror] = useState(true), [sensitivity, setSensitivity] = useState('0.5');
  const [expandedWidth, setExpandedWidth] = useState<number | null>(null);
  const [pageCams, setPageCams] = useState<PageCamera[]>([]), [pageChoice, setPageChoice] = useState<string | null>(null);
  const [compareA, setCompareA] = useState(''), [compareB, setCompareB] = useState(''), [compare, setCompare] = useState<CompareRow[] | null>(null), [comparing, setComparing] = useState<string | null>(null);
  const [marking, setMarking] = useState<Array<[number, number]> | null>(null), [areaNote, setAreaNote] = useState<string | null>(null);
  const [debug, setDebug] = useState<DeskDebugState | null>(null), [debugNote, setDebugNote] = useState<string | null>(null), [debugBusy, setDebugBusy] = useState<string | null>(null);
  const compareAc = useRef<AbortController | null>(null);
  const memoryTight = useMemoryTight(() => {
    if (!session.state().running || !session.currentRunId()) return null;
    const stats = session.readings().stats;
    return { runId: session.currentRunId(), ...(stats ? { analysisPerSecond: Math.round(stats.fps * 10) / 10, ...(stats.cpuPercent != null ? { cpuPercent: Math.round(stats.cpuPercent) } : {}) } : {}) };
  });

  useEffect(() => { void refreshCameraList(); }, []);   // listing captures nothing
  useEffect(() => { void deskDebugState().then(setDebug).catch(() => undefined); }, []);
  useEffect(() => { void listPageCameras().then(setPageCams); }, [st.picture.pageVideoLive]);   // names appear once the browser may use a camera
  useEffect(() => { setPageChoice(chosen ? pageCameraChoice(chosen.id) : null); }, [chosen]);
  useEffect(() => { session.configure({ mirror, sensitivity: Number(sensitivity) }); mirrorRef.current = mirror; }, [session, mirror, sensitivity]);
  const expand = () => { session.configure({ expanded: true }); setExpandedWidth(old => old ?? Math.max(1, (session.renderer.stage?.getBoundingClientRect().width || 640) * 2)); };
  const collapse = () => { session.configure({ expanded: false }); setExpandedWidth(null); };
  useEffect(() => { replicas.setTai(tai); }, [replicas, tai]);
  // D11, D12: TAI's looks at the desk (senses/deskLook.ts). One answer outside a conversation comes from Apple's
  // on-device model (v6.8.8 D2; it was Qwen, which nothing loads without a conversation), as text beside him; no session starts.
  const [looks] = useState(() => new DeskLooks({
    objects: () => watch.objects(), indicatedHow: () => { const f = deskSense.fact(); return f?.holding ? 'holding' : f?.indicated?.how ?? null; },
    // v6.8.8 U2 (item 3a): what a hand is holding, as TAI may look at it: the newest view the capture that is on has kept.
    heldView: () => { const c = replicas.state().capture, v = c ? captureNewest(c) : null; return v ? { sha256: v.sha256, dataUri: v.dataUri, width: v.width, height: v.height, bytes: v.png.length } : null; },
    showing: n => { const s = replicas.state(), rep = [s.stage, ...s.shelf].find(r => r?.origin === 'lift' && r.objectNumber === n); if (!rep) return null; const v = shownSide(rep); return { sha256: v.sha256, dataUri: v.dataUri, width: v.width, height: v.height, bytes: v.png.length }; },
    suggest: (n, name) => watch.suggest(n, name),
    highlight: (n, label) => { const ok = watch.highlight(n, label); const o = ok ? watch.objects().find(x => x.number === n) : null; if (o) { const [x, y] = session.toStage(o.box.x + o.box.w / 2, o.box.y + o.box.h / 2); deskPresence.turnToward({ x, y }); } return ok; },
    conversation: () => { const t = taiRef.current; return { live: t?.live ? t.live() : !!t && !t.unavailable(), cantSee: t?.cantSee?.() ?? null }; },
    say: async text => { await taiRef.current?.ask(text); },
    bubble: text => deskPresence.say(text), flash: () => deskPresence.flash(),
    record: (event, metrics) => { void emitHandsEvent(event, session.currentRunId(), metrics as unknown as Record<string, number | boolean>); },
  }));
  looksRef.current = looks;
  useEffect(() => { deskSense.setRecorder((kind, failed, ms) => { void emitHandsEvent('desk-decision', session.currentRunId(), { none: kind === 'none', object: kind === 'object', desk: kind === 'desk', scan: kind === 'scan', failed, ms }); }); return () => deskSense.setRecorder(null); }, [session]);
  // v6.8.8.1 C3: "TIA, scan this": the copy on the stage, else the object selected or pointed at; one line back.
  const scanFor = async (): Promise<string> => {
    const s = replicas.state();
    if (replicas.scanRunning) return 'A scan is already running. Press ✕ to cancel it.';
    if (s.stage) { void replicas.scan(); return replicas.scanRunning ? SCAN_STARTED_LINE : replicas.state().line ?? SET_IT_DOWN; }
    const n = watch.state().selected ?? deskSense.fact()?.indicated?.number ?? null;
    if (n == null) return POINT_TO_SCAN;
    const r = await watch.scanObject(mirrorRef.current, n);
    return r === 'started' ? SCAN_STARTED_LINE : replicas.state().line ?? SET_IT_DOWN;
  };
  // v6.8.8.1 C4: the orb sweeps magenta for the life of a scan only
  const scanningNow = !![rs.stage, ...rs.shelf].some(r => r?.shape?.phase === 'scanning');
  useEffect(() => { setScanVision(scanningNow); }, [scanningNow]);
  useEffect(() => () => setScanVision(false), []);
  useEffect(() => () => looks.dispose(), [looks]);
  handOver.current = (rep, by, text) => { const side = shownSide(rep); void looks.handOver({ objectNumber: rep.objectNumber, side: { sha256: side.sha256, dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.png.length } }, by, text); };
  const deskSee = useSyncExternalStore(subscribeDeskSee, deskSeeAllowed, deskSeeAllowed);
  // Every analysed frame, outside React: the desk first (objects, selecting, lifting), then the copy's own handling.
  useEffect(() => session.onFrame((f0, c) => {
    // v6.8.8.1: a pointing finger on a preview control (pointZones) works that control; that hand is left out of selecting
    // and grabbing for the frame, so reaching for Scan or a ticker never selects, lifts or grabs anything.
    const aspect = f0.sourceHeight > 0 ? f0.sourceWidth / f0.sourceHeight : undefined;
    const hands = handsOffControls(zones, f0.hands, h => { if (!c.armed) return null; const sh = handShape(h, c.sensitivity, aspect); if (sh?.kind !== 'point' || !sh.tip) return null; const [x, y] = session.toStage(sh.tip.x, sh.tip.y); return { x, y }; }, Date.now());
    const f = hands.length === f0.hands.length ? f0 : { ...f0, hands };
    watch.frame(f, c);
    replicas.frame(f, { ...c, aspect, away: watch.desk?.away(c.mirror) });
    // D10: Mini TAI on the preview sees where the hands and the work area are, as shown (toStage mirrors with the view).
    if (deskPresence.state().on) {
      const stage = (p: readonly [number, number]) => { const [x, y] = session.toStage(p[0], p[1]); return { x, y }; };
      const corners = watch.state().corners;
      // While a copy is carried (grabbed or turning) he holds still to take it (D11: open the hand over him).
      const carrying = replicas.state().mode === 'grabbed' || replicas.state().mode === 'turning';
      deskPresence.frame({ hands: f.hands.map(palmOf).filter((p): p is [number, number] => !!p).map(stage), corners: corners ? corners.map(stage) : null, carrying });
    }
  }), [session, watch, replicas, zones]);
  useEffect(() => session.onDeskObject(o => watch.deskObject(o)), [session, watch]);
  useEffect(() => session.onDeskSide(o => { void watch.deskSide(o); }), [session, watch]);
  useEffect(() => session.onDeskSideMeasure(m => { void watch.deskSideMeasure(m); }), [session, watch]);
  useEffect(() => { session.setCursor(() => replicas.cursor); return () => session.setCursor(null); }, [session, replicas]);
  // A capture is read on the preview, so when one starts the preview is brought into the window (no scroll by hand).
  const capturing = !!rs.capture;
  useEffect(() => { if (capturing) session.renderer.stage?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, [capturing, session]);
  // The old two-hand gestures only enlarge and shrink the camera view now; framing no longer lifts anything.
  useEffect(() => session.onGesture(action => {
    if (action === 'expand') setExpandedWidth(old => old ?? Math.max(1, (session.renderer.stage?.getBoundingClientRect().width || 640) * 2));
    else if (action === 'collapse' || action === 'stop-camera') setExpandedWidth(null);
  }), [session]);
  useEffect(() => { session.configure({ expanded: expandedWidth !== null }); }, [session, expandedWidth]);
  // A run ends: desk memory's objects, the selection and every copy go (Stop really stops).
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!st.running && startedFor.current) { startedFor.current = null; deskSense.setLive(false); watch.stop(); replicas.clear(); zones.clear(); setMarking(null); }
    if (!st.running) setExpandedWidth(null);
  }, [st.running, watch, replicas]);
  useEffect(() => () => { watch.stop(); replicas.clear(); }, [watch, replicas]);
  // D10: a (non-replay) run flies Mini TAI onto the preview; its end sends him back.
  const presence = useRef(false);
  useEffect(() => {
    if (st.running && startedFor.current && !watch.state().replay && !presence.current) {
      presence.current = true;
      deskPresence.start({ stage: () => session.renderer.stage, record: (event, m) => { void emitHandsEvent(event, session.currentRunId(), m); } });
    } else if (!st.running && presence.current) { presence.current = false; deskPresence.stop(); }
  }, [st.running, session, watch]);
  useEffect(() => () => { if (presence.current) { presence.current = false; deskPresence.stop(); } }, []);
  // D10: he turns toward the selected object (only when that changes, so a highlight's turn is not undone each frame).
  const facing = useRef<string>('');
  useEffect(() => {
    if (!presence.current) { facing.current = ''; return; }
    const o = desk.selected != null ? desk.objects.find(x => x.number === desk.selected) : null;
    const p = o ? session.toStage(o.box.x + o.box.w / 2, o.box.y + o.box.h / 2) : null, key = p ? `${p[0].toFixed(3)},${p[1].toFixed(3)}` : 'none';
    if (key === facing.current) return;
    facing.current = key; deskPresence.turnToward(p ? { x: p[0], y: p[1] } : null);
  }, [desk.selected, desk.objects, session, st.running, mirror]);
  // Leaving the page, or hiding the tab, turns the camera off.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden' && (session.state().running || compareAc.current)) { session.stop('hidden'); compareAc.current?.abort(); } };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); session.dispose(); compareAc.current?.abort(); };
  }, [session]);

  const connected = !!chosen && !!cams.cameras?.some(c => c.id === chosen.id);
  const start = () => {
    if (!chosen || !connected || compareAc.current) return;
    const corners = savedCorners(chosen.id);
    startedFor.current = chosen.id; setAreaNote(null); setDebugNote(null);
    // v6.8.8 D0: with the measuring switch on (and a close-up camera that is not the desk camera), each try also gets a close-up still measured
    const measureCloseUp = measureSides && closeUp && closeUp.id !== chosen.id ? closeUp.id : null;
    watch.start(corners, false, measureCloseUp ? restPalm2 => liftMeasure(measureCloseUp, restPalm2) : null); replicas.runStarted(chosen.id, closeUp, phoneReady ? 'warm' : 'on-demand');
    deskSense.setLive(true, looks.looker, (n, name) => watch.setName(n, name), () => looks.whyNot);   // D11: the desk is one of TAI's senses while this runs
    deskSense.setScanner(scanFor);   // v6.8.8.1 C3
    void session.start(chosen, pageChoice, measureSides ? { corners, measureSides: true } : { corners });
  };
  const runCompare = async () => {
    const list = [compareA, compareB].map(id => cams.cameras?.find(c => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
    if (list.length !== 2 || st.running) return;
    const ac = new AbortController(); compareAc.current = ac; setCompare(null);
    try { setCompare(await compareSources(list, { seconds: 5, signal: ac.signal, onProgress: label => setComparing(label) })); }
    finally { compareAc.current = null; setComparing(null); }
  };

  /* ── the work area (D1): four clicks on the preview ── */
  const mark = (x: number, y: number) => {
    if (!marking || !chosen) return;
    const next: Array<[number, number]> = [...marking, [x, y]];
    if (next.length < 4) { setMarking(next); return; }
    setMarking(null);
    const corners = next.map(p => session.fromStage(p[0], p[1])) as DeskCorners;
    if (!validCorners(corners)) { setAreaNote('Those four points don’t make a work area. Press “Mark the corners” and click them in order: nearest your left hand, nearest your right hand, far right, far left.'); return; }
    const recalibrated = !!desk.corners, saved = saveCorners(chosen.id, corners);
    void deskSetCorners(corners).then(() => { watch.setCorners(corners, saved, recalibrated); setAreaNote(saved ? 'Work area saved for this camera.' : 'Work area marked for this run, but it couldn’t be saved.'); },
      e => setAreaNote(`LocAI Senses couldn’t take the work area: ${String((e as Error)?.message ?? e).slice(0, 120)}`));
  };
  const relearn = () => { void deskRelearn().then(() => watch.relearned(true)).catch(() => undefined); };

  /* ── seeing what it saw (D9) ── */
  const record = (metrics: { snapshot: boolean; clip: boolean; saved: boolean; frames: number; bytes: number }) => { void emitHandsEvent('desk-debug', session.currentRunId(), metrics); };
  const debugDo = async (what: string, fn: () => Promise<string>) => {
    setDebugBusy(what); setDebugNote(null);
    try { setDebugNote(await fn()); } catch (e) { setDebugNote(`That didn’t work: ${String((e as Error)?.message ?? e).slice(0, 140)}`); }
    finally { setDebugBusy(null); void deskDebugState().then(setDebug).catch(() => undefined); }
  };
  const saveSnapshot = () => debugDo('snapshot', async () => {
    const snap = await deskSnapshot(), el = session.renderer.stage, video = el?.querySelector('video') ?? null, canvas = el?.querySelector('canvas') ?? null;
    const picture = video && !video.hidden && video.videoWidth > 0 ? video : canvas, box = el?.getBoundingClientRect();
    const png = composeSnapshot({ picture, pictureAspect: box && box.height > 0 ? box.width / box.height : 16 / 9, snap, watch: watch.state(), toPicture: (x, y) => session.renderer.frameToPicture(x, y) });
    const r = await deskDebugSave({ kind: 'snapshot', data: snapshotNumbers(snap, watch.state(), { flow: watch.flow(), copyMode: replicas.state().mode }), ...(png ? { png } : {}) });
    record({ snapshot: true, clip: false, saved: r.saved === true, frames: 0, bytes: 0 });
    return r.saved ? `Saved (${r.snapshots} of 20).` : 'Not saved.';
  });
  const recordClip = () => debugDo('clip', async () => {
    const c = await deskRecordClip(10);
    if (!c.recorded) { record({ snapshot: false, clip: true, saved: false, frames: 0, bytes: 0 }); return 'No clip was recorded. Mark your desk’s corners first.'; }
    const r = await deskDebugSave({ kind: 'clip' });
    record({ snapshot: false, clip: true, saved: r.saved === true, frames: c.frames ?? 0, bytes: r.bytes ?? 0 });
    return r.saved ? `Clip saved (${c.frames} pictures of the desk at low detail, and your hand joints).` : 'The clip wasn’t saved.';
  });
  const replayClip = () => debugDo('replay', async () => {
    const r = await deskDebugSave({ kind: 'replay' });
    if (!r.ready) return 'There is no saved clip yet.';
    const camera = chosen ?? REPLAY_CAMERA, corners = chosen ? savedCorners(chosen.id) : null;
    startedFor.current = camera.id;
    watch.start(corners, true); replicas.runStarted(camera.id, null, 'on-demand', false);   // a clip: no camera, so nothing to capture
    void session.start(camera, null, { corners, replayFile: 'desk-clip.ldc' });
    return 'Replaying the last clip. The camera stays off.';
  });
  const clearDebug = () => debugDo('clear', async () => { const r = await deskDebugSave({ kind: 'clear' }); return `Cleared ${r.cleared ?? 0} file${r.cleared === 1 ? '' : 's'}.`; });

  const running = st.running, armed = st.armed, flow = watch.flow();
  const options = [{ value: '', label: 'Choose a camera' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label, hint: cameraKindWords(c.kind) })), ...(chosen && !connected ? [{ value: chosen.id, label: `${chosen.label} (not connected)` }] : [])];
  const pageOptions = [{ value: '', label: 'Match by name' }, ...pageCams.filter(c => c.label).map(c => ({ value: c.deviceId, label: c.label }))];
  const pictureNote = st.picture.reason ? PICTURE_WORDS[st.picture.reason] : running && st.picture.pageVideoLive ? 'Live video from this page. LocAI Senses sends only the hand joints and what changed on the desk.' : null;
  const allDone = ACTIONS.every(a => st.completed.includes(a.action));
  const phones = (cams.cameras ?? []).filter(c => isPhone(c.kind));
  const closeUpOptions = [{ value: '', label: 'Desk webcam' }, ...phones.map(c => ({ value: c.id, label: 'iPhone', hint: c.label })), ...(closeUp && !phones.some(c => c.id === closeUp.id) ? [{ value: closeUp.id, label: 'iPhone (not connected)' }] : [])];
  const layer = <><DeskObjectsLayer session={session} watch={watch} stage={replicas} mirror={mirror} marking={marking} onMark={mark} zones={zones} onScan={n => { void watch.scanObject(mirror, n); }} />
    <ReplicaLayer stage={replicas} zones={zones} measure={measureSides} pinControls={pinControls} aspect={() => { const r = session.renderer.stage?.getBoundingClientRect(); return r && r.height > 0 ? r.width / r.height : 16 / 9; }}
      trackerFps={() => session.readings().stats?.fps ?? -1} recordShape={m => { void emitHandsEvent('desk-shape', session.currentRunId(), m); }} /><DeskFlash /></>;
  const resting = desk.objects.filter(o => o.state === 'resting').length;
  const chip = !running ? null : marking ? 'Marking the corners' : flow === 'selected' ? `Selected · ${desk.selected}` : flow === 'copy' ? `Copy on stage · ${MODE_WORDS[rs.mode]}` : flow === 'enlarged' ? `Enlarged · ${MODE_WORDS[rs.mode]}` : flow === 'watching' ? (desk.memory === 'watching' ? `Watching · ${resting} object${resting === 1 ? '' : 's'}` : desk.memory === 'relearning' ? 'Relearning the desk' : 'Learning the desk') : FLOW_WORDS[flow];
  const compareOptions = [{ value: '', label: 'Choose' }, ...(cams.cameras ?? []).map(c => ({ value: c.id, label: c.label }))];

  const main = <>
    <Surface data-desk-lab-live aria-labelledby="desk-live-h">
      <SurfaceHead id="desk-live-h" level={3} title="Camera and hand tracking" />
      <p className="ui-note desk-lab-status" role="status" data-desk-camera-state={running ? 'on' : 'off'}>{running ? <strong>{desk.replay ? '● Replaying a saved clip · camera off' : `● Camera on · tracking ${chosen?.label}`}</strong> : st.ended ? ENDED_WORDS[st.ended] ?? ENDED_WORDS.error : 'Camera off. Choose a camera and press Start.'}
        {chip && <span className="desk-chip" data-desk-flow={flow} data-desk-mode={rs.mode}>{chip}</span>}</p>
      {memoryTight && <p className="ui-note" role="status" data-desk-memory-tight>{memoryTightLine()}</p>}
      {expandedWidth !== null && running ? <p className="ui-note" data-desk-stage-away>Shown enlarged. Return to the lab to see it here.</p> : <DeskStage session={session} mirror={mirror} label="Camera picture with hand joints">{layer}</DeskStage>}
      {running && desk.line && <p className="ui-note" role="status" data-desk-line>{desk.line}</p>}
      {pictureNote && <p className="ui-note" data-desk-picture={st.picture.previewFallback ? 'preview' : 'live'} data-desk-picture-reason={st.picture.reason ?? ''}>{pictureNote}</p>}
      <ButtonRow><Button variant="quiet" disabled={!running} onClick={expand} data-desk-expand>Expand view 2×</Button></ButtonRow>
      <ReplicaPanel stage={replicas} onSelectAnother={() => watch.selectAnother()} keepSlot={keepSlot} onAsk={text => { const rep = replicas.state().stage; if (!rep) return; if (tai && !tai.unavailable() && deskSeeAllowed()) void replicas.ask(text); else handOver.current?.(rep, 'button', text); }} />
      <DeskReadouts session={session} />
    </Surface>
    <Surface data-desk-gestures aria-labelledby="desk-gestures-h">
      <SurfaceHead id="desk-gestures-h" level={3} title="Gesture tests" help="Each card shows what the detector picks up. Sensitivity is on the right." />
      <DeskGestureCards session={session} />
      <p className="ui-note" data-desk-gesture-feedback data-desk-action-state={running && armed ? 'armed' : 'off'} data-desk-guide-complete={allDone}>{running && armed ? 'Gesture actions on' : 'Gesture actions off'} · <span data-desk-accepted>{st.accepted}</span> accepted{allDone ? ' · all five action gestures accepted' : ''}</p>
      <p className="ui-note" data-desk-last-action>Last gesture: {st.lastAction}</p>
      <Disclosure title="How to do the gestures" data-desk-gesture-help><p className="ui-note">{GESTURE_HELP}</p></Disclosure>
      <Disclosure title="How to select, lift and handle an object" data-desk-replica-help><p className="ui-note">{REPLICA_HELP}</p><p className="ui-note" data-desk-scan-help>{SCAN_HELP}</p></Disclosure>
    </Surface>
  </>;

  const side = <>
    <Surface data-desk-controls aria-labelledby="desk-controls-h">
      <SurfaceHead id="desk-controls-h" level={3} title="Camera" help="Any camera this Mac offers. This is the Desk Lab’s own choice; TIA’s desk look keeps its own." />
      <SettingRow label="Camera" help={chosen && !connected ? `${chosen.label} isn’t connected. The Desk Lab won’t use another camera instead.` : 'Turns on only when you press Start.'}
        control={<Select label="Desk Lab camera" width="md" value={chosen?.id ?? ''} options={options} disabled={running} data-desk-camera-select
          onChange={v => { const c = cams.cameras?.find(x => x.id === v); const next = c ? { id: c.id, label: c.label } : null; setChosen(next); setDeskLabCamera(next); }} />} />
      <Disclosure title="Compare two cameras" hint="Available, not needed" data-desk-compare>
        <p className="ui-note">The same 5-second test on each, one after the other. Numbers only.</p>
        <SettingRow label="First" control={<Select label="First camera" width="md" value={compareA} options={compareOptions} onChange={setCompareA} disabled={!!comparing || running} />} />
        <SettingRow label="Second" control={<Select label="Second camera" width="md" value={compareB} options={compareOptions} onChange={setCompareB} disabled={!!comparing || running} />} />
        <ButtonRow><Button onClick={() => void runCompare()} disabled={!compareA || !compareB || compareA === compareB || running || !!comparing} data-desk-compare-run>{comparing ? `Testing ${comparing}…` : 'Run comparison'}</Button></ButtonRow>
        {compare && <table className="ui-note" data-desk-compare-results><thead><tr><th>Camera</th><th>fps</th><th>Delay ms</th><th>Hands found</th><th>Confidence</th></tr></thead>
          <tbody>{compare.map(r => <tr key={r.deviceId}><td>{r.label}{r.ended !== 'stopped' ? ` (${r.ended})` : ''}</td><td>{r.fps}</td><td>{r.delayMs ?? '—'}</td><td>{r.detectionRate == null ? '—' : Math.round(r.detectionRate * 100)}%</td><td>{r.meanConfidence == null ? '—' : Math.round(r.meanConfidence * 100)}%</td></tr>)}</tbody></table>}
      </Disclosure>
      <SettingRow label="Picture" help="The page shows this camera itself. Found by name; choose it here if the names differ."
        control={<Select label="Picture camera" width="md" value={pageChoice ?? ''} options={pageOptions} disabled={running || !chosen} data-desk-page-camera
          onChange={v => { if (!chosen) return; setPageCameraChoice(chosen.id, v || null); setPageChoice(v || null); }} />} />
      <SettingRow label="Work area" help={!running ? (chosen && savedCorners(chosen.id) ? 'Marked for this camera. Press Start to see it, or to mark it again.' : 'Press Start, then mark the four corners of the part of the desk you work on.') : marking ? 'Click the four corners on the picture, in the order it asks.' : desk.corners ? 'Outlined on the picture. Everything outside it is ignored.' : 'Not marked yet. Hands are tracked; objects are not.'}
        control={<ButtonRow>
          <Button size="sm" variant={running && !desk.corners && !marking ? 'primary' : 'secondary'} disabled={!running || desk.replay} onClick={() => { setAreaNote(null); setMarking(marking ? null : []); }} data-desk-mark>{marking ? 'Cancel' : desk.corners ? 'Recalibrate' : 'Mark the corners'}</Button>
          <Button size="sm" variant="quiet" disabled={!running || !desk.corners || desk.replay || !!marking} onClick={relearn} data-desk-relearn>Relearn the desk</Button>
        </ButtonRow>}>
        <SettingRow label="Pin the controls" help="On: a 3D copy’s controls stay where they are on the picture when you grab or move the copy. Off: they follow it."
          control={<Toggle label="Pin the controls" checked={pinControls} onChange={v => { setPinControls(v); setDeskPinControls(v); }} data-desk-pin-controls />} />
      </SettingRow>
      {areaNote && <p className="ui-note" role="status" data-desk-area-note>{areaNote}</p>}
      <SettingRow label="Close-ups" help={closeUp && !phones.some(c => c.id === closeUp.id) ? 'Your iPhone isn’t connected. Copies come from the desk webcam.' : 'A copy is made from the desk webcam’s picture of the object lying at rest. The iPhone is used only if you choose it here.'}
        control={<Select label="Close-ups" width="md" value={closeUp?.id ?? ''} options={closeUpOptions} disabled={running} data-desk-close-up
          onChange={v => { const c = phones.find(x => x.id === v); const next = c ? { id: c.id, label: c.label } : null; setCloseUp(next); setDeskCloseUp(next); }} />} />
      {closeUp && <SettingRow label="Keep the iPhone ready" help="Off unless you turn it on. On: it stays connected during a run."
        control={<Toggle label="Keep the iPhone ready" checked={phoneReady} disabled={running} onChange={v => { setPhoneReady(v); setCloseUpReady(v); }} data-desk-close-up-ready />} />}
      <SettingRow label={DESK_SEE_LABEL} help="On: when you ask about something on the desk, or hand her a copy, TIA takes one picture. It flashes, stays on this Mac, and is listed in TIA Activity. Off: she never looks." control={<Toggle label={DESK_SEE_LABEL} checked={deskSee} onChange={setDeskSeeAllowed} data-desk-see />} />
      {running && desk.selected != null && <SettingRow label={`Name of object ${desk.selected}`} help="Or say “call this the …” while you point at it." htmlFor="desk-object-name"
        control={<Field id="desk-object-name" width="md" maxLength={40} defaultValue={desk.objects.find(o => o.number === desk.selected)?.name ?? ''} key={desk.selected} placeholder="No name yet" onBlur={e => { const v = e.currentTarget.value.trim(), n = desk.selected; if (n != null && v !== (desk.objects.find(o => o.number === n)?.name ?? '')) watch.setName(n, v || null); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} data-desk-name />} />}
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
    {drawerSlot?.(replicas, running)}
    <Surface data-desk-debug aria-labelledby="desk-debug-h">
      <SurfaceHead id="desk-debug-h" level={3} title="Seeing what it saw" help="For working out why something was or wasn’t outlined. Saved on this Mac only, never sent anywhere." />
      <ButtonRow>
        <Button size="sm" disabled={!running || desk.replay || !!debugBusy} onClick={() => void saveSnapshot()} data-desk-save-snapshot>{debugBusy === 'snapshot' ? 'Saving…' : 'Save what the Desk Lab saw'}</Button>
        <Button size="sm" disabled={!running || desk.replay || !desk.corners || !!debugBusy} onClick={() => void recordClip()} data-desk-record-clip>{debugBusy === 'clip' ? 'Recording 10 seconds…' : 'Record a test clip'}</Button>
        <Button size="sm" variant="quiet" disabled={running || !!debugBusy || !debug?.clips} onClick={() => void replayClip()} data-desk-replay-clip>Replay the last clip</Button>
        <Button size="sm" variant="quiet" disabled={!!debugBusy || !debug || debug.snapshots + debug.clips === 0} onClick={() => void clearDebug()} data-desk-debug-clear>Clear</Button>
      </ButtonRow>
      <SettingRow label="Measure held objects" help="For measuring. Off unless you turn it on. On, from the next Start: every 3D copy is drawn as a made-up test shape of 700,000 Gaussians (the 40 MB limit) instead of its scan, so the frame rate under it is the frame rate at the limit. Views tried while capturing something held are measured too, as numbers only, kept on this Mac."
        control={<Toggle label="Measure held objects" checked={measureSides} disabled={running} onChange={v => { setMeasureSides(v); setDeskMeasureOn(v); }} data-desk-measure-sides />} />
      <p className="ui-note" role="status" data-desk-debug-note>{debugNote ?? (debug ? `${debug.snapshots} of 20 snapshots · ${debug.clips} clip${debug.clips === 1 ? '' : 's'} saved` : 'Nothing saved yet.')}</p>
    </Surface>
  </>;
  return <><PageColumns data-desk-lab main={main} side={side} />{expandedWidth !== null && running && <ExpandedCamera session={session} mirror={mirror} width={expandedWidth} onClose={collapse} onStop={() => session.stop()}>{layer}</ExpandedCamera>}</>;
}

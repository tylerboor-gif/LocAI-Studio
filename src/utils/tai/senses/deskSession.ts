// ── senses/deskSession.ts (v6.8.7.3 D6) — one Desk Lab run, outside React ──
//
// Owns everything that happens per analysed frame, so React renders only when something a person can read changes:
//  • the picture (deskPicture.ts: the browser's live video, or Senses' preview when the page can't share the camera);
//  • LocAI Senses' joints stream (deskLab.startDeskRun; `preview: true` only in the fallback, restarting Senses once);
//  • gestures (deskGestures.DeskGestureTracker, unchanged) — accepted gestures update state at once and are recorded;
//  • the skeleton (HandSmoother + DeskRenderer, requestAnimationFrame, never React state);
//  • the readouts: one small snapshot twice a second (READOUT_MS);
//  • telemetry: `gesture-accepted` per accepted gesture and one numbers-only `gesture-sample` summary a second (with
//    pageVideoLive, sensesTracking, previewFallback and the frame rates the pickup-b probes read). Nothing per frame.
// Seams for later work: `onGesture` (extra gesture listeners), `onFrame` (every analysed frame: the replica's gestures), `latestFrame()` (the newest joints, e.g. to find what is
// held at an Expand), `renderer.stage` (the element an overlay layer can sit on) — see DeskLab's components.
import { emitHandsEvent } from '../hands/events';
import { pauseHandsForOwnerAction } from '../hands/pilot';
import { refreshCameraList } from './cameraList';
import { DeskMeter, gestures, startDeskRun, type DeskFrame, type DeskRun, type DeskStats, type Gesture, type TrackedHand } from './deskLab';
import { DeskGestureTracker, type DeskGestureAction, type DeskGestureReading } from './deskGestures';
import { DeskSummary, HandSmoother, type DeskPictureReason, type DeskPictureStatus } from './deskTracker';
import { PagePicture } from './deskPicture';
import { DeskRenderer, type DeskStageElements } from './deskRenderer';
import type { DeskCorners, DeskObjectInfo, DeskSideInfo, DeskSideMeasureInfo } from './deskProtocol';

export const READOUT_MS = 500;
export const FRAME_PAUSE_MS = 650;
export interface DeskConfig { armed: boolean; mirror: boolean; sensitivity: number; expanded: boolean }
export interface DeskState { running: boolean; ended: string | null; armed: boolean; accepted: number; completed: readonly DeskGestureAction[]; lastAction: string; picture: DeskPictureStatus }
export interface DeskReadings { stats: DeskStats | null; videoFps: number | null; analysisRate: number | null; hand: TrackedHand | null; pose: Record<Gesture, boolean> | null; candidate: DeskGestureAction | null; progress: number; at: number }
export type DeskGestureListener = (action: DeskGestureAction, reading: DeskGestureReading, frame: DeskFrame) => void;
export interface DeskSessionDeps { startRun?: typeof startDeskRun; emit?: typeof emitHandsEvent; now?: () => number; picture?: (onFailure: (reason: DeskPictureReason) => void) => PagePicture; readoutMs?: number }

const IDLE: DeskGestureReading = { action: null, hint: '', progress: 0 };
const NO_PICTURE: DeskPictureStatus = { pageVideoLive: false, previewFallback: false, videoFps: null, reason: null };
const EMPTY_READINGS: DeskReadings = { stats: null, videoFps: null, analysisRate: null, hand: null, pose: null, candidate: null, progress: 0, at: 0 };

export class DeskSession {
  private st: DeskState = { running: false, ended: null, armed: false, accepted: 0, completed: [], lastAction: 'None yet', picture: NO_PICTURE };
  private rd: DeskReadings = EMPTY_READINGS;
  private stateFns = new Set<() => void>();
  private readFns = new Set<() => void>();
  private gestureFns = new Set<DeskGestureListener>();
  private frameFns = new Set<(f: DeskFrame, config: Readonly<DeskConfig>) => void>();
  private config: DeskConfig = { armed: false, mirror: true, sensitivity: 0.5, expanded: false };
  private tracker = new DeskGestureTracker();
  private smoother = new HandSmoother(true);
  private deskObjectFns = new Set<(o: DeskObjectInfo) => void>();
  private deskSideFns = new Set<(s: DeskSideInfo) => void>();
  private deskMeasureFns = new Set<(m: DeskSideMeasureInfo) => void>();
  private measureSides = false;
  private corners: DeskCorners | null = null;
  private replayFile: string | null = null;
  private cursorFn: (() => { x: number; y: number; shape: 'open' | 'closed' | 'other' } | null) | null = null;
  private meter = new DeskMeter();
  private summary: DeskSummary;
  private picture: PagePicture | null = null;
  private run: DeskRun | null = null;
  private camera: { id: string; label: string } | null = null;
  private gen = 0;
  private runId = '';
  private firstFrame = false;
  private stopWhy: string | null = null;
  private latest: DeskFrame | null = null;
  private lastFrameAt = 0;
  private reading: DeskGestureReading = IDLE;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private relaunches = 0;
  readonly renderer: DeskRenderer;
  constructor(private deps: DeskSessionDeps = {}) {
    this.summary = new DeskSummary(this.now());
    this.renderer = new DeskRenderer({ smoother: this.smoother, picture: () => this.picture?.source() ?? { video: null, bitmap: null, aspect: null }, now: () => this.now(),
      // the copy's hand cursor is kept "as shown"; the canvas is flipped with the picture, so un-mirror it here
      cursor: () => { const c = this.cursorFn?.(); return c ? { ...c, x: this.config.mirror ? 1 - c.x : c.x } : null; } });
  }
  private now() { return (this.deps.now ?? (() => Date.now()))(); }
  private emit(...a: Parameters<typeof emitHandsEvent>) { void (this.deps.emit ?? emitHandsEvent)(...a); }

  /* ── what React reads ── */
  state = (): DeskState => this.st;
  readings = (): DeskReadings => this.rd;
  subscribe = (fn: () => void) => { this.stateFns.add(fn); return () => { this.stateFns.delete(fn); }; };
  subscribeReadings = (fn: () => void) => { this.readFns.add(fn); return () => { this.readFns.delete(fn); }; };
  /** Seam: every accepted gesture, after the Desk Lab's own handling. Returns an unsubscribe. */
  onGesture(fn: DeskGestureListener) { this.gestureFns.add(fn); return () => { this.gestureFns.delete(fn); }; }
  /** Seam (D7): every analysed frame, after the Desk Lab's own handling, with the settings in force. Outside React. */
  onFrame(fn: (f: DeskFrame, config: Readonly<DeskConfig>) => void) { this.frameFns.add(fn); return () => { this.frameFns.delete(fn); }; }
  /** Seam (Desk Lab rework): Apple's foreground mask has looked at one desk event's part of the picture. */
  onDeskObject(fn: (o: DeskObjectInfo) => void) { this.deskObjectFns.add(fn); return () => { this.deskObjectFns.delete(fn); }; }
  /** Seam (guided capture, v6.8.8 D1): one try at a view of a picked-up object. */
  onDeskSide(fn: (s: DeskSideInfo) => void) { this.deskSideFns.add(fn); return () => { this.deskSideFns.delete(fn); }; }
  /** Seam (v6.8.8 D0): one try measured four ways; only runs started with `desk.measureSides` send these. */
  onDeskSideMeasure(fn: (m: DeskSideMeasureInfo) => void) { this.deskMeasureFns.add(fn); return () => { this.deskMeasureFns.delete(fn); }; }
  /** Seam: where the small hand cursor is, as shown on the stage (0–1), read every drawn frame. */
  setCursor(fn: (() => { x: number; y: number; shape: 'open' | 'closed' | 'other' } | null) | null) { this.cursorFn = fn; }
  /** A point of the analysed frame on the stage as shown (mirrored when the view is), and a stage point in the frame. */
  toStage(x: number, y: number): [number, number] { const [px, py] = this.renderer.frameToPicture(x, y); return [this.config.mirror ? 1 - px : px, py]; }
  fromStage(x: number, y: number): [number, number] { return this.renderer.pictureToFrame(this.config.mirror ? 1 - x : x, y); }
  /** The id this run's records carry (empty before the first Start). */
  currentRunId(): string { return this.runId; }
  /** Seam: the newest analysed frame's joints (null when frames are paused or no run is on). */
  latestFrame(): DeskFrame | null { return this.latest; }
  private set(patch: Partial<DeskState>) { this.st = { ...this.st, ...patch }; for (const f of [...this.stateFns]) f(); }
  private publish() { for (const f of [...this.readFns]) f(); }

  /** The stage (preview + overlay component) mounts or moves. */
  private els: DeskStageElements | null = null;
  attachStage(els: DeskStageElements) { this.els = els; this.picture?.attachVideo(els.video); this.renderer.attach(els); }
  detachStage(stage: HTMLElement | null) { if (this.els?.stage === stage) { this.els = null; this.picture?.attachVideo(null); this.renderer.detach(stage); } }

  configure(patch: Partial<DeskConfig>) {
    this.config = { ...this.config, ...patch };
    if (patch.armed !== undefined && patch.armed !== this.st.armed) { this.tracker.reset(); this.reading = IDLE; this.set({ armed: patch.armed }); }
  }

  /* ── a run ── */
  /** `desk.corners`: the marked work area, so LocAI Senses runs desk memory. `desk.replayFile`: play a saved clip
   *  through desk memory instead of opening the camera (no picture; the skeleton and the outlines are drawn alone).
   *  `desk.measureSides` (v6.8.8 D0): the measuring switch, off unless true. */
  async start(camera: { id: string; label: string }, pageCamera: string | null = null, desk: { corners?: DeskCorners | null; replayFile?: string | null; measureSides?: boolean } = {}) {
    if (this.st.running) return;
    this.corners = desk.corners ?? null; this.replayFile = desk.replayFile ?? null; this.measureSides = desk.measureSides === true;
    this.camera = camera; this.runId = crypto.randomUUID(); this.firstFrame = false; this.stopWhy = null; this.relaunches = 0;
    this.emit('camera-request', this.runId);
    this.meter = new DeskMeter(); this.summary = new DeskSummary(this.now()); this.tracker.reset(); this.smoother.reset(); this.latest = null; this.reading = IDLE;
    this.config = { ...this.config, armed: true, expanded: false };
    const gen = ++this.gen;
    this.picture = (this.deps.picture ?? (f => new PagePicture({ onFailure: f })))(reason => this.fallBack(reason, gen));
    if (this.els) this.picture.attachVideo(this.els.video);
    this.rd = EMPTY_READINGS;
    this.set({ running: true, ended: null, armed: true, accepted: 0, completed: [], lastAction: 'None yet', picture: NO_PICTURE });
    this.renderer.start();
    this.tickTimer = setInterval(() => this.tick(), this.deps.readoutMs ?? READOUT_MS);
    const live = this.replayFile ? true : await this.picture.open(camera, pageCamera);
    if (gen !== this.gen) return;
    if (!live) this.picture.startPreview();
    this.set({ picture: this.picture.status });
    this.launch(!live, gen);
  }
  private launch(preview: boolean, gen: number) {
    if (!this.camera || gen !== this.gen) return;
    const r = (this.deps.startRun ?? startDeskRun)({ deviceId: this.camera.id, fps: 30, preview, corners: this.corners, replayFile: this.replayFile ?? undefined, onFrame: f => this.frame(f, gen),
      onDeskObject: o => { if (gen === this.gen) for (const fn of [...this.deskObjectFns]) { try { fn(o); } catch { /* a listener never breaks tracking */ } } },
      onDeskSide: s => { if (gen === this.gen) for (const fn of [...this.deskSideFns]) { try { fn(s); } catch { /* a listener never breaks tracking */ } } },
      ...(this.measureSides ? { measureSides: true, onDeskSideMeasure: (m: DeskSideMeasureInfo) => { if (gen === this.gen) for (const fn of [...this.deskMeasureFns]) { try { fn(m); } catch { /* a listener never breaks tracking */ } } } } : {}) });
    this.run = r;
    void r.done.then(end => this.runEnded(r, end, preview, gen));
  }
  /** The page's own video failed while running: ask Senses for the preview (one restart of the tracking). */
  private fallBack(_reason: DeskPictureReason, gen: number) {
    if (gen !== this.gen || !this.st.running || this.replayFile) return;
    this.picture?.startPreview();
    this.set({ picture: this.picture?.status ?? NO_PICTURE });
    const old = this.run;
    this.run = null;
    this.tracker.reset();
    void (async () => {
      old?.stop();
      if (old) await old.done;
      await new Promise(r => setTimeout(r, 250));   // LocAI Senses releases the camera before the next run starts
      if (gen === this.gen && this.st.running) this.launch(true, gen);
    })();
  }
  private runEnded(r: DeskRun, end: Awaited<DeskRun['done']>, preview: boolean, gen: number) {
    if (r !== this.run) return;   // replaced by the fallback's run
    if (gen === this.gen && end.ended === 'error' && /already tracking/i.test(end.message ?? '') && this.relaunches < 3) {
      this.relaunches++; this.run = null; setTimeout(() => this.launch(preview, gen), 500); return;
    }
    this.finish(end.ended);
  }
  private finish(ended: string) {
    this.emit('camera-off', this.runId, { middleStop: this.stopWhy === 'middle-finger', error: ended !== 'stopped', framesObserved: this.firstFrame });
    this.run = null; this.clearTracking();
    this.picture?.close(); this.picture = null;
    this.renderer.stop();
    if (this.tickTimer) clearInterval(this.tickTimer); this.tickTimer = null;
    this.rd = EMPTY_READINGS; this.publish();
    this.set({ running: false, armed: false, ended: ended === 'stopped' && this.stopWhy ? this.stopWhy : ended, picture: NO_PICTURE });
    if (ended === 'camera-gone') void refreshCameraList();
  }
  private clearTracking() {
    this.gen++; this.tracker.reset(); this.smoother.clear(this.now()); this.latest = null; this.reading = IDLE;
    if (this.pauseTimer) clearTimeout(this.pauseTimer); this.pauseTimer = null;
    this.config = { ...this.config, armed: false, expanded: false };
  }
  /** Stop: the camera turns off (Senses' run ends; the page's own video is released). */
  stop(why = 'stopped') {
    if (!this.st.running) return;
    this.stopWhy = why;
    const r = this.run;
    this.clearTracking();
    this.picture?.close();
    if (r) r.stop(); else this.finish('stopped');   // between the fallback's two runs there is no run to wait for
  }
  /** Leaving the page: the camera turns off. Listeners unsubscribe themselves. */
  dispose() { this.stop(); }

  /* ── per frame: no React here ── */
  private frame(f: DeskFrame, gen: number) {
    if (gen !== this.gen) return;
    const now = this.now();
    if (!this.firstFrame) { this.firstFrame = true; this.emit('camera-on', this.runId); }
    this.meter.add(f); this.summary.frame(f); this.smoother.push(f.hands, now);
    if (f.sourceWidth > 0 && f.sourceHeight > 0) this.renderer.setSourceAspect(f.sourceWidth / f.sourceHeight);
    const first = !this.latest && !this.rd.stats;
    this.latest = f; this.lastFrameAt = now;
    if (this.pauseTimer) clearTimeout(this.pauseTimer);
    this.pauseTimer = setTimeout(() => { this.tracker.reset(); this.smoother.clear(this.now()); this.latest = null; this.reading = IDLE; }, FRAME_PAUSE_MS);
    const next = this.tracker.update(f, this.config);
    this.reading = next;
    if (next.action) this.accept({ ...next, action: next.action }, f);
    else if (first) this.snapshot();   // the first numbers appear at once, then twice a second
    if (this.frameFns.size) for (const fn of [...this.frameFns]) { try { fn(f, this.config); } catch { /* a listener never breaks tracking */ } }
  }
  private accept(next: DeskGestureReading & { action: DeskGestureAction }, f: DeskFrame) {
    pauseHandsForOwnerAction();
    const s = this.meter.stats();
    this.emit('gesture-accepted', this.runId, { sentAt: f.sentAt, receivedAt: f.receivedAt, captureToSendMs: f.captureToSendMs, sequence: f.seq, fps: s.fps, cpuPercent: s.cpuPercent ?? -1, delayMs: s.delayMs ?? -1, visionMs: s.analyzeMs ?? -1, confidence: s.meanConfidence ?? -1, hands: f.hands.length, accepted: true, rejected: false, tracking: !!next.candidate, progress: next.progress, swipeRight: next.action === 'swipe-right', swipeLeft: next.action === 'swipe-left', expand: next.action === 'expand', collapse: next.action === 'collapse', middleStop: next.action === 'stop-camera', noAction: false });
    if (next.action === 'expand') this.config.expanded = true;
    else if (next.action === 'collapse') this.config.expanded = false;
    const completed = this.st.completed.includes(next.action) ? this.st.completed : [...this.st.completed, next.action];
    this.set({ accepted: this.st.accepted + 1, completed, lastAction: next.hint });
    for (const fn of [...this.gestureFns]) { try { fn(next.action, next, f); } catch { /* a listener never breaks tracking */ } }
    if (next.action === 'stop-camera') this.stop('middle-finger');
  }

  /* ── twice a second ── */
  private snapshot() {
    const hand = this.latest?.hands[0] ?? null;
    this.rd = { stats: this.latest || this.meter.stats().frames ? this.meter.stats() : null, videoFps: this.picture?.status.videoFps ?? null, analysisRate: this.latest?.rateFps ?? null, hand,
      pose: hand ? gestures(hand, this.config.sensitivity) : null, candidate: this.reading.candidate ?? null, progress: this.reading.progress, at: this.now() };
    this.publish();
  }
  private tick() {
    const now = this.now(), tracking = !!this.latest && now - this.lastFrameAt < 1000;
    const before = this.picture?.status;
    this.picture?.sample(tracking);
    const after = this.picture?.status;
    if (after && before && (after.pageVideoLive !== before.pageVideoLive || after.previewFallback !== before.previewFallback || after.reason !== before.reason)) this.set({ picture: after });
    this.snapshot();
    const sum = this.summary.tick(now, this.meter.stats(), after ?? NO_PICTURE);
    if (sum && this.st.running) this.emit('gesture-sample', this.runId, sum);
  }
}

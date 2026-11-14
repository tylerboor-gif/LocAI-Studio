// ── senses/deskWatch.ts (v6.8.7.3 Desk Lab rework, D2–D5, D7) — what the Desk Lab knows about the desk during one run ──
//
// Outside React. It takes what LocAI Senses says about the desk (deskProtocol.ts), keeps the run's objects and the
// selection (deskObjects.ts), and decides when a copy lifts (replicaStage.liftObject):
//   • the selected object leaves its spot (desk memory says "removed") — or any known object does, when a closed hand
//     was over it just before: that is picking it up;
//   • Ty keeps pointing at the selected object for a second more (the ring on its outline fills);
//   • the Lift button on its tag.
// One state at a time (D7): Calibrate → Watching → Selected → Copy on stage → Enlarged. With a copy on the stage nothing
// is selected and nothing lifts until Ty puts it away or presses "Select another".
// React reads `state()`; it changes when something a person can see changes, never per frame.
// Records (numbers and flags only) go to the local telemetry store for the desk-1 probes.
import type { DeskFrame } from './deskLab';
import { deskPointAt } from './deskLab';
import { DeskArea } from './deskGeometry';
import { DeskInventory, DeskSelector, LIFT_HOLD_MS, POINT_MS, type DeskObject } from './deskObjects';
import type { DeskCorners, DeskMemoryState, DeskObjectInfo, DeskRecords } from './deskProtocol';
import type { LiftVia, ReplicaStage } from './replicaStage';

export type DeskFlow = 'calibrate' | 'watching' | 'selected' | 'copy' | 'enlarged';
export const NEEDS_CORNERS = 'Mark your desk’s corners to select objects.';
export const RELEARNING = 'Relearning the desk…';
export const SUGGEST_RECALIBRATE = 'The desk keeps looking different. If the camera moved, mark the corners again.';
export interface DeskWatchState {
  corners: DeskCorners | null;
  /** desk memory in LocAI Senses: off (no work area), learning, watching, relearning */
  memory: DeskMemoryState | 'off'; noise: number; suggestRecalibrate: boolean;
  objects: readonly DeskObject[]; selected: number | null;
  /** a pointing finger rests on this object: a ring fills on its outline (to select, then to lift) */
  ring: { number: number; lift: boolean; since: number; durationMs: number } | null;
  line: string | null; replay: boolean;
}
export interface DeskWatchDeps {
  stage: ReplicaStage;
  record?: <K extends keyof DeskRecords>(event: K, metrics: DeskRecords[K]) => void;
  pointAt?: typeof deskPointAt; now?: () => number;
}
const OFF: DeskWatchState = { corners: null, memory: 'off', noise: 0, suggestRecalibrate: false, objects: [], selected: null, ring: null, line: null, replay: false };

export class DeskWatch {
  private st: DeskWatchState = OFF;
  private fns = new Set<() => void>();
  private inv = new DeskInventory();
  private selector = new DeskSelector();
  private area: DeskArea | null = null;
  private running = false;
  private lastSample = 0;
  private deskMs: number[] = [];
  private asking = false;
  private gen = 0;
  private replayStats = { frames: 0, events: 0, selections: 0, relearns: 0 };
  constructor(private deps: DeskWatchDeps) {}
  private now() { return (this.deps.now ?? (() => Date.now()))(); }
  private record<K extends keyof DeskRecords>(event: K, metrics: DeskRecords[K]) { try { this.deps.record?.(event, metrics); } catch { /* a record never breaks the desk */ } }
  state = (): DeskWatchState => this.st;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private set(patch: Partial<DeskWatchState>) { this.st = { ...this.st, ...patch }; for (const f of [...this.fns]) f(); }
  /** Which of the five states the Desk Lab is in. */
  flow(): DeskFlow {
    const s = this.deps.stage.state();
    return !this.st.corners ? 'calibrate' : s.expanded ? 'enlarged' : s.stage ? 'copy' : this.st.selected != null ? 'selected' : 'watching';
  }
  get desk(): DeskArea | null { return this.area; }

  /* ── the run ── */
  start(corners: DeskCorners | null, replay = false) {
    this.gen++; this.running = true; this.inv.clear(); this.selector.reset(); this.lastSample = 0; this.deskMs = []; this.replayStats = { frames: 0, events: 0, selections: 0, relearns: 0 };
    this.useCorners(corners);
    this.set({ corners, memory: corners ? 'learning' : 'off', noise: 0, suggestRecalibrate: false, objects: [], selected: null, ring: null, line: corners ? null : NEEDS_CORNERS, replay });
  }
  /** Stop ends the run, and with it desk memory's objects and the selection (house rule 3). */
  stop() {
    if (this.running && this.st.replay) this.record('desk-replay', { frames: this.replayStats.frames, events: this.replayStats.events, objects: this.inv.objects().length, selections: this.replayStats.selections, noise: this.st.noise, relearns: this.replayStats.relearns });
    this.gen++; this.running = false; this.inv.clear(); this.selector.reset(); this.area = null; this.st = OFF; for (const f of [...this.fns]) f();
  }
  private useCorners(corners: DeskCorners | null) { try { this.area = corners ? new DeskArea(corners) : null; } catch { this.area = null; } }
  /** The work area was marked (again): everything the desk knew belonged to the old one. */
  setCorners(corners: DeskCorners | null, saved: boolean, recalibrated: boolean) {
    this.useCorners(corners); this.inv.clear(); this.selector.reset();
    this.set({ corners, memory: corners ? 'learning' : 'off', objects: [], selected: null, ring: null, line: corners ? null : NEEDS_CORNERS, suggestRecalibrate: false });
    if (corners) this.record('desk-calibrated', { saved, areaShare: Math.round((this.area?.share ?? 0) * 1000) / 1000, recalibrated });
  }
  relearned(byButton: boolean) { this.record('desk-relearn', { suggestedRecalibrate: this.st.suggestRecalibrate, byButton }); if (this.st.replay) this.replayStats.relearns++; }

  /* ── every analysed frame ── */
  frame(f: DeskFrame, o: { armed: boolean; mirror: boolean; sensitivity: number }, now = this.now()) {
    if (!this.running) return;
    const stage = this.deps.stage;
    if (this.st.replay) this.replayStats.frames++;
    if (f.desk) {
      const d = f.desk;
      if (typeof f.deskMs === 'number') this.deskMs.push(f.deskMs);
      for (const e of d.events) {
        if (this.st.replay) this.replayStats.events++;
        const c = this.inv.event(e, now), obj = c.object;
        if (obj && c.what !== 'ignored') this.recordObject(obj, { appeared: c.what === 'appeared', removed: c.what === 'removed', returned: c.what === 'returned', moved: c.what === 'moved' });
        if (c.what === 'removed' && obj) this.left(obj, o.mirror, now);
      }
      if (d.relearned) this.relearned(false);
      const memory = d.state, line = memory === 'relearning' || (memory === 'learning' && d.relearned) ? RELEARNING : d.recalibrate ? SUGGEST_RECALIBRATE : this.st.line === RELEARNING || this.st.line === SUGGEST_RECALIBRATE ? null : this.st.line;
      if (memory !== this.st.memory || d.recalibrate !== this.st.suggestRecalibrate || line !== this.st.line || this.inv.objects() !== this.st.objects || Math.abs(d.noise - this.st.noise) >= 0.001)
        this.set({ memory, suggestRecalibrate: d.recalibrate, line, objects: this.inv.objects(), noise: d.noise });
      if (now - this.lastSample >= 1000) {
        this.lastSample = now;
        const ms = this.deskMs.sort((a, b) => a - b); this.deskMs = [];
        this.record('desk-sample', { watching: memory === 'watching', learning: memory === 'learning', relearning: memory === 'relearning', noise: d.noise, changed: d.changed, objects: this.inv.objects().filter(x => x.state === 'resting').length,
          deskMs: ms.length ? ms[Math.floor(ms.length / 2)]! : -1, rateFps: f.rateFps ?? -1, hands: f.hands.length, replay: f.replay === true });
      }
    }
    // Selecting: only while watching or selected (D7), with a marked work area, and gestures on.
    const flow = this.flow(), selecting = o.armed && !!this.area && (flow === 'watching' || flow === 'selected') && !stage.state().busy;
    if (!selecting) { if (this.st.ring) this.set({ ring: null }); if (this.st.selected != null && (flow === 'copy' || flow === 'enlarged')) this.set({ selected: null }); return; }
    const aspect = f.sourceHeight > 0 ? f.sourceWidth / f.sourceHeight : undefined, area = this.area;
    const r = this.selector.update(f.hands, this.inv, { selected: this.st.selected, sensitivity: o.sensitivity, aspect, onArea: area ? (x, y) => area.contains(x, y) : null }, now);
    for (const e of r.events) {
      if (e.type === 'select') this.select(e.number, e.by, e.holdMs);
      else if (e.type === 'lift') { const obj = this.inv.get(e.number); if (obj) void this.lift(obj, 'point-hold', o.mirror, now); }
      else if (e.type === 'point-at') void this.pointAt(e.x, e.y, e.avoid, now);
    }
    const ring = r.ring, old = this.st.ring;
    if (!ring) { if (old) this.set({ ring: null }); }
    else if (!old || old.number !== ring.number || old.lift !== ring.lift) { const durationMs = ring.lift ? LIFT_HOLD_MS : POINT_MS; this.set({ ring: { number: ring.number, lift: ring.lift, since: now - ring.progress * durationMs, durationMs } }); }
  }
  /** Apple's foreground mask has looked at an event's part of the picture: the outline may now follow the instance. */
  deskObject(info: DeskObjectInfo) {
    if (!this.running) return;
    const c = this.inv.refine(info);
    if (c.object) { this.recordObject(c.object, { refined: true }); this.set({ objects: this.inv.objects() }); }
  }
  private recordObject(o: DeskObject, what: Partial<Pick<DeskRecords['desk-object'], 'appeared' | 'removed' | 'pointed' | 'returned' | 'moved' | 'refined'>>) {
    this.record('desk-object', { number: o.number, appeared: false, removed: false, pointed: false, returned: false, moved: false, refined: false, ...what, agreement: o.agreement, instanceScore: o.instanceScore, outlineShare: Math.round(o.share * 10000) / 10000, fromInstance: o.signals.instance, dashed: o.dashed, picture: o.picture });
  }
  /** A known object left its spot. In a closed hand (it was selected, or a closed hand was over it just before), that is
   *  picking it up: its copy peels off where it lay. */
  private left(o: DeskObject, mirror: boolean, now: number) {
    const flow = this.flow();
    if (flow !== 'watching' && flow !== 'selected') return;
    const picked = this.st.selected === o.number || this.selector.closedRecently(o.number, now);
    if (!picked) { if (this.st.selected === o.number) this.set({ selected: null }); return; }
    if (this.st.selected !== o.number) this.select(o.number, 'grab', 0);
    void this.lift(o, 'pickup', mirror, now);
  }
  private async lift(o: DeskObject, via: LiftVia, mirror: boolean, since: number) {
    const outcome = await this.deps.stage.liftObject({ number: o.number, pictureId: o.picture ? o.pictureId : null, box: o.box, name: o.name }, via, { mirror, since });
    if (outcome === 'lifted') this.set({ selected: null, ring: null });
  }
  private async pointAt(x: number, y: number, avoid: [number, number] | null, now: number) {
    if (this.asking) return;
    this.asking = true;
    const gen = this.gen;
    try {
      const info = await (this.deps.pointAt ?? deskPointAt)(x, y, avoid);
      if (gen !== this.gen) return;
      const c = this.inv.pointed(info, now);
      if (!c.object) {
        if (info.reason === 'too-big') this.set({ line: 'That is most of the desk, not one object. Point at something smaller.' });
        return;
      }
      this.recordObject(c.object, { pointed: true });
      this.set({ objects: this.inv.objects(), line: null });
      this.select(c.object.number, 'point', 0);
    } finally { this.asking = false; }
  }

  /* ── selection (one at a time) ── */
  private select(number: number, by: 'point' | 'grab' | 'tag', holdMs: number) {
    const o = this.inv.get(number);
    if (!o || this.st.selected === number) return;
    if (this.st.replay) this.replayStats.selections++;
    this.record('desk-select', { number, byPoint: by === 'point', byGrab: by === 'grab', byTag: by === 'tag', holdMs, agreement: o.agreement });
    this.set({ selected: number });
  }
  /** Ty pressed an object's number tag. */
  selectByTag(number: number) { const f = this.flow(); if (f === 'watching' || f === 'selected') this.select(number, 'tag', 0); }
  /** The Lift button on the selected object's tag. */
  liftSelected(mirror: boolean) { const o = this.st.selected != null ? this.inv.get(this.st.selected) : null; if (o) void this.lift(o, 'button', mirror, this.now()); }
  /** "Select another": back to Watching. A copy on the stage goes to the shelf. */
  selectAnother() { this.deps.stage.dock(); this.selector.reset(); this.set({ selected: null, ring: null }); }
  setName(number: number, name: string | null) { this.inv.setName(number, name); this.set({ objects: this.inv.objects() }); }
}

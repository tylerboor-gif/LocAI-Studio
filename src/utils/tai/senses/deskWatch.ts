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
import type { DeskCorners, DeskMeasureWhy, DeskMemoryState, DeskObjectInfo, DeskRecords, DeskSideInfo, DeskSideMeasureInfo } from './deskProtocol';
import { deskMeasureRow } from './deskMeasure';
import type { LiftVia, ReplicaStage } from './replicaStage';
import type { DeskSense } from './deskSense';

export const HIGHLIGHT_MS = 8000;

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
  /** D12: names TIA's look suggested, by object number ("3 · Sharpie?"), until Ty accepts one or names it himself */
  suggestions: Readonly<Record<number, string>>;
  /** D11: the object TIA is outlining (`desk.highlight`), until `until` */
  highlight: { number: number; label: string | null; until: number } | null;
}
export interface DeskWatchDeps {
  stage: ReplicaStage;
  record?: <K extends keyof DeskRecords>(event: K, metrics: DeskRecords[K]) => void;
  pointAt?: typeof deskPointAt; now?: () => number;
  /** D11: the desk as a sense (senses/deskSense.ts): what is on the desk and what Ty is indicating */
  sense?: Pick<DeskSense, 'setObjects' | 'indicate'> & Partial<Pick<DeskSense, 'holding'>>;
}
/** v6.8.8 D0, the measuring switch with a close-up camera chosen: one close-up still measured for a try (objectLift.ts
 *  liftMeasure). Given to `start`; none: no close-up rows. */
export type DeskCloseUpMeasure = (restPalm2: number) => Promise<{ hands: number; reason: string | null; measure: DeskSideMeasureInfo | null } | null>;
const OFF: DeskWatchState = { corners: null, memory: 'off', noise: 0, suggestRecalibrate: false, objects: [], selected: null, ring: null, line: null, replay: false, suggestions: {}, highlight: null };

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
  /** v6.8.8 D0: a close-up still is being measured (one at a time; a try that comes meanwhile gets no close-up row) */
  private closeUpBusy = false;
  private closeUpMeasure: DeskCloseUpMeasure | null = null;
  constructor(private deps: DeskWatchDeps) {}
  private now() { return (this.deps.now ?? (() => Date.now()))(); }
  private record<K extends keyof DeskRecords>(event: K, metrics: DeskRecords[K]) { try { this.deps.record?.(event, metrics); } catch { /* a record never breaks the desk */ } }
  state = (): DeskWatchState => this.st;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private set(patch: Partial<DeskWatchState>) {
    this.st = { ...this.st, ...patch };
    if (patch.objects) this.deps.sense?.setObjects(patch.objects.filter(o => o.state === 'resting' || this.deps.stage.state().stage?.objectNumber === o.number).map(o => ({ number: o.number, name: o.name })));
    for (const f of [...this.fns]) f();
  }
  /** Which of the five states the Desk Lab is in. */
  flow(): DeskFlow {
    const s = this.deps.stage.state();
    return !this.st.corners ? 'calibrate' : s.expanded ? 'enlarged' : s.stage ? 'copy' : this.st.selected != null ? 'selected' : 'watching';
  }
  get desk(): DeskArea | null { return this.area; }

  /* ── the run ── */
  start(corners: DeskCorners | null, replay = false, closeUpMeasure: DeskCloseUpMeasure | null = null) {
    this.gen++; this.running = true; this.closeUpMeasure = closeUpMeasure; this.closeUpBusy = false; this.inv.clear(); this.selector.reset(); this.lastSample = 0; this.deskMs = []; this.replayStats = { frames: 0, events: 0, selections: 0, relearns: 0 };
    this.useCorners(corners);
    this.set({ corners, memory: corners ? 'learning' : 'off', noise: 0, suggestRecalibrate: false, objects: [], selected: null, ring: null, line: corners ? null : NEEDS_CORNERS, replay });
  }
  /** Stop ends the run, and with it desk memory's objects and the selection (house rule 3). */
  stop() {
    if (this.running && this.st.replay) this.record('desk-replay', { frames: this.replayStats.frames, events: this.replayStats.events, objects: this.inv.objects().length, selections: this.replayStats.selections, noise: this.st.noise, relearns: this.replayStats.relearns });
    this.gen++; this.running = false; this.closeUpMeasure = null; this.inv.clear(); this.selector.reset(); this.area = null; this.st = OFF; for (const f of [...this.fns]) f();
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
        // (v6.8.8 D1R: a desk event neither starts nor ends a capture; a capture is from the hand and has its own identity)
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
    // D11: what Ty is indicating, for TAI's turn code: the selected object, or the object whose copy is on the stage.
    const copy = stage.state().stage, mode = stage.state().mode;
    if (copy?.objectNumber != null) this.deps.sense?.indicate(copy.objectNumber, mode === 'grabbed' || mode === 'turning' ? 'grabbed' : 'holding');
    else if (this.st.selected != null) this.deps.sense?.indicate(this.st.selected, this.st.ring ? 'pointing' : 'selected');
    // v6.8.8 U2 (item 3a): a hand holding something counts as indicated. LocAI Senses says so (`held`, following) while a
    // capture from the hand is on; the stage keeps that as the capture's `following`. Read here, nothing is changed there.
    if (stage.state().capture?.following) this.deps.sense?.holding?.();
    if (this.st.highlight && now >= this.st.highlight.until) this.set({ highlight: null });
    // Selecting: only while watching or selected (D7), with a marked work area, and gestures on.
    // (v6.8.8 D1R: not during a capture from the hand: the hands in view then hold the real object, or rest on something else)
    const flow = this.flow(), selecting = o.armed && !!this.area && (flow === 'watching' || flow === 'selected') && !stage.state().busy && !stage.state().capture;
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
  /** Capture from the hand (v6.8.8 D1R): LocAI Senses tried a view of what a hand holds. The try belongs to the capture
   *  that is on (replicaStage decides, by the capture's own id: no desk object's number is compared). A kept one joins
   *  that capture's views; a try that kept nothing adds nothing, and its reason coaches the next try. Either way one
   *  `desk-side` row (`number`: the capture's), with why nothing was kept and the numbers the gates read. */
  async deskSide(info: DeskSideInfo) {
    if (!this.running) return;
    const gen = this.gen, stage = this.deps.stage, why = info.found ? null : info.reason ?? null, number = stage.captureOf(info.object);
    if (number == null) return;   // not a try of the capture that is on (a late one of a capture that ended): nobody's
    const added = info.found ? await stage.addView({ object: info.object, side: info.side, found: true, held: info.held, following: info.following }) : null;
    if (gen !== this.gen) return;
    if (!info.found) stage.viewMissed({ object: info.object, side: info.side, found: false, reason: why, held: info.held, following: info.following });
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 1000) / 1000 : -1;
    const shares = Array.isArray(info.newShares) ? info.newShares.map(num).filter(v => v >= 0) : [];
    this.record('desk-side', { number, added: added != null, sides: added?.views ?? stage.captureViews(), found: info.found === true,
      noForeground: why === 'no-foreground', onlyHand: why === 'only-hand', tooSmall: why === 'too-small' || why === 'crop-too-small', tooBig: why === 'too-big', sliver: why === 'sliver', noMask: why === 'no-mask',
      mostlyHand: why === 'mostly-hand', blurry: why === 'blurry', sameView: why === 'same-view', over: added?.over === true, sharp: num(info.sharp), handShare: num(info.handShare), difference: num(info.difference), palms: num(info.palms), behind: num(info.behind),
      ratio: -1, held: info.held === true, following: info.following === true, hands: typeof info.hands === 'number' ? info.hands : -1,
      // v6.8.8 D2: what was new at the hand (numbers and flags only)
      nothingNew: why === 'nothing-new', newPicture: info.newPicture === true, newTrusted: info.newTrusted === true, newGuard: num(info.newGuard),
      newUsed: shares.length, newShareMin: shares.length ? Math.min(...shares) : -1, newRefused: typeof info.newRefused === 'number' && info.newRefused >= 0 ? info.newRefused : 0, newFallback: info.newFallback === true });
  }
  /** v6.8.8 D0, the measuring switch: one try measured four ways. One `desk-side-measure` row for the desk camera; with
   *  a close-up camera chosen, one more for a close-up still taken now (when none is still being measured). Records
   *  only: nothing Ty sees changes. */
  async deskSideMeasure(info: DeskSideMeasureInfo) {
    if (!this.running) return;
    this.record('desk-side-measure', deskMeasureRow(info, { closeUp: false }));
    const closeUp = this.closeUpMeasure;
    if (!closeUp || this.closeUpBusy) return;
    const gen = this.gen, restPalm2 = typeof info.restPalm2 === 'number' && Number.isFinite(info.restPalm2) ? info.restPalm2 : -1;
    this.closeUpBusy = true;
    try {
      const r = await closeUp(restPalm2);
      if (gen !== this.gen) return;
      const miss: DeskMeasureWhy = !r ? 'no-still' : r.reason === 'no-hand' || r.reason === 'no-size' ? r.reason : 'no-still';
      this.record('desk-side-measure', deskMeasureRow(r?.measure ?? null, { closeUp: true, miss, hands: r?.hands ?? -1 }));
    } catch { /* a record never breaks the desk */ } finally { this.closeUpBusy = false; }
  }
  deskObject(info: DeskObjectInfo) {
    if (!this.running) return;
    const c = this.inv.refine(info);
    if (c.object) { this.recordObject(c.object, { refined: true }); this.set({ objects: this.inv.objects() }); }
  }
  private recordObject(o: DeskObject, what: Partial<Pick<DeskRecords['desk-object'], 'appeared' | 'removed' | 'pointed' | 'returned' | 'moved' | 'refined'>>) {
    this.record('desk-object', { number: o.number, appeared: false, removed: false, pointed: false, returned: false, moved: false, refined: false, ...what, agreement: o.agreement, instanceScore: o.instanceScore, outlineShare: Math.round(o.share * 10000) / 10000, fromInstance: o.signals.instance, dashed: o.dashed, picture: o.picture, edge: o.edge === true });
  }
  /** A known object left its spot. In a closed hand (it was selected, or a closed hand was over it just before), that is
   *  picking it up: its copy peels off where it lay. */
  private left(o: DeskObject, mirror: boolean, now: number) {
    const flow = this.flow();
    // A copy is already on the stage (lifted with the button or by pointing): picking the object up now lifts no other.
    if (flow !== 'watching' && flow !== 'selected') return;
    // v6.8.8 D1R: nor during a capture from the hand (cause B and C at Checkpoint D1: the other hand moved the mouse)
    if (this.deps.stage.state().capture) return;
    const picked = this.st.selected === o.number || this.selector.closedRecently(o.number, now);
    if (!picked) { if (this.st.selected === o.number) this.set({ selected: null }); return; }
    if (this.st.selected !== o.number) this.select(o.number, 'grab', 0);
    void this.lift(o, 'pickup', mirror, now);
  }
  private async lift(o: DeskObject, via: LiftVia, mirror: boolean, since: number) {
    const outcome = await this.deps.stage.liftObject({ number: o.number, pictureId: o.picture ? o.pictureId : null, box: o.box, name: o.name }, via, { mirror, since });
    if (outcome === 'lifted') this.set({ selected: null, ring: null });
    return outcome;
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
    // v6.8.8.1 Gate A: the picture id names the object for a scan (desk-scan-1 reads it); -1 when it has none.
    this.record('desk-select', { number, byPoint: by === 'point', byGrab: by === 'grab', byTag: by === 'tag', holdMs, agreement: o.agreement, pictureId: o.pictureId ?? -1 });
    this.set({ selected: number });
  }
  /** Ty pressed an object's number tag. */
  selectByTag(number: number) { const f = this.flow(); if (f === 'watching' || f === 'selected') this.select(number, 'tag', 0); }
  /** The Lift button on the selected object's tag. */
  liftSelected(mirror: boolean) { const o = this.st.selected != null ? this.inv.get(this.st.selected) : null; if (o) void this.lift(o, 'button', mirror, this.now()); }
  /** v6.8.8.1 C2: Scan on an object (the selected one unless `number` names another resting one): its copy lifts exactly
   *  as Lift lifts it, then that copy is scanned. 'nothing' when there is no such object or no copy could lift. */
  async scanObject(mirror: boolean, number: number | null = this.st.selected): Promise<'started' | 'nothing'> {
    const o = number != null ? this.inv.get(number) : null;
    if (!o || o.state !== 'resting') return 'nothing';
    const f = this.flow();
    if (f !== 'watching' && f !== 'selected') return 'nothing';
    if (await this.lift(o, 'button', mirror, this.now()) !== 'lifted') return 'nothing';
    void this.deps.stage.scan();
    return 'started';
  }
  /** "Select another": back to Watching. A copy on the stage goes to the shelf. */
  selectAnother() { this.deps.stage.dock(); this.selector.reset(); this.set({ selected: null, ring: null }); }
  private without(number: number) { const { [number]: _gone, ...rest } = this.st.suggestions; return rest; }
  /** Ty named it (the name field, or "call this the capo"). */
  setName(number: number, name: string | null) {
    if (!this.inv.get(number)) return;
    this.inv.setName(number, name); this.set({ objects: this.inv.objects(), suggestions: this.without(number) });
    if (name) this.record('desk-name', { number, suggested: false, accepted: false, byOwner: true });
  }
  /** D12: TIA's look named it. A suggestion until Ty taps it (house rule 4); never over a name Ty gave. */
  suggest(number: number, name: string) { const o = this.inv.get(number); if (o && !o.name && name.trim()) this.set({ suggestions: { ...this.st.suggestions, [number]: name.trim().slice(0, 40) } }); }
  acceptSuggestion(number: number) {
    const name = this.st.suggestions[number];
    if (!name || !this.inv.get(number)) return;
    this.inv.setName(number, name); this.set({ objects: this.inv.objects(), suggestions: this.without(number) });
    this.record('desk-name', { number, suggested: true, accepted: true, byOwner: false });
  }
  /** D11 `desk.highlight {number, label?}`: TIA outlines an object by its number. False when that number isn't on the desk. */
  highlight(number: number, label: string | null): boolean {
    const o = this.inv.get(number);
    if (!this.running || !o || o.state !== 'resting') return false;
    this.set({ highlight: { number, label: label ? label.slice(0, 40) : null, until: this.now() + HIGHLIGHT_MS } });
    return true;
  }
  objects(): readonly DeskObject[] { return this.inv.objects(); }
}

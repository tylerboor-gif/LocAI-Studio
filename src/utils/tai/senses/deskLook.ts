// ── senses/deskLook.ts (v6.8.7.3 Desk Lab rework, D11 and D12) — TAI looks at the desk ──
//
// One look is one picture, taken for one question, shown to the on-device model that sees (the existing look path:
// LocAI Senses holds the picture, the launcher puts it in the local model's single-use slot, the page confirms its hash),
// and discarded after the answer. It never goes to a cloud model: the picture exists only in that slot.
//   • an object: the picture desk memory took of it at rest (or the side of its copy that is showing);
//   • the desk: the work area now, with every object's number drawn beside it (LocAI Senses draws them).
// Every look flashes on the preview, is written to TAI Activity and recorded as numbers (`desk-look`).
// Ways a look starts: a demonstrative about what Ty is indicating, the routing decision's `needs_desk_look`
// (both from the turn code through senses/deskSense.ts), dropping a copy on TAI, or the enlarged copy's button.
// With a conversation on, TAI answers aloud in it. With none, he answers once in text beside himself; no session starts.
// v6.8.8 D2 (Ty, 2026-11-20; cause I): with no conversation, a copy handed to TAI (or its ask button) is looked at by
// Apple's on-device model (bench/applePicture.ts askApplePictureAnySize, through LocAI Senses on this Mac): the look was refused
// before (`take` checks the model that sees, Qwen, which nothing loads without a conversation), and the one answer went
// to Qwen. Now no session starts and Qwen is not loaded; Apple's answer is the one text answer beside him, said as
// Apple's; a refusal says Apple's own plain reason (plainPictureError) and never falls back to loading Qwen. It leaves
// the same Activity row and desk-look row as a Qwen look (attached, flashed, activity), plus which model answered and
// how long the answer took. With a conversation open nothing changes: the look goes to Qwen.
// From the answer: a name for the object (a suggestion until Ty accepts it, D12) and, for a desk look, the number TAI
// points to, which LocAI outlines if that number exists (`desk.highlight`).
// v6.8.7.4 D1.1 (nothing slow before TAI's first sound): the model's vision readiness is checked when the Desk Lab
// starts and kept (refreshed in the background), not at look time; the picture can be taken as Ty asks (`prepare`) and
// held a few seconds for the look; every wait in a look is bounded and ends in a true refusal; the Activity write runs
// after the look is armed, never in its way. What a look shows the model and writes to Activity is unchanged.
import { markTurn, timedWait } from '../telemetry/turnTimings';
import { noteReplacingCause } from '../floor/replySpeaking';
import { noteLastLook, noteLastLookAnswer } from './lastLook';
import { activityAppend, type ActivityEntryInput } from '../activity/client';
import { confirmLook, discardCapture, discardLook, ensureVisionReady, lookOperationCurrent, requestLook, showCapture, subscribeLook, type LookCapture } from './look';
import { liftKnownObject, liftLook } from './objectLift';
import { deskLookPicture, deskYield } from './deskLab';
import { DESK_SEE_LABEL, SWITCH_OFF_LINE, deskSeeAllowed, type DeskLookBy, type DeskLooker, type IndicatedHow } from './deskSense';
import type { DeskObject } from './deskObjects';
import type { DeskRecords } from './deskProtocol';
import { askApplePictureAnySize, fittedFromDataUri } from '../bench/applePicture';

export const WHAT_IS_THIS = 'What is this?';
export { SWITCH_OFF_LINE };
export const NO_VISION_LINE = 'I can’t look right now: the model that sees isn’t ready on this Mac.';
export const NO_PICTURE_LINE = 'I don’t have a picture of that yet. Set it down, take your hand away and try again.';
/** v6.8.8 U2 (item 3a): asked about what a hand holds before any view of it was kept. */
export const HELD_NO_VIEW_LINE = 'I don’t have a view of what you’re holding yet. Keep holding it up to the camera until a view is kept, then ask again.';
export const HIGHLIGHT_MS = 8000;
/** v6.8.7.4 D1.1: the longest each step of a look may take before TAI says so instead of waiting on (ms). `prepared`:
 *  how long a picture taken as Ty asked is kept for the look; `visionRecheck`/`visionRetry`: how often the kept vision
 *  answer is refreshed in the background while it says ready / not ready; `visionTrustNo`: how long a fresh "not ready"
 *  is believed at look time without asking again. */
export const LOOK_LIMITS = { picture: 4000, pictureRead: 4000, vision: 3000, hold: 4000, confirm: 3000, prepared: 6000, visionTick: 5000, visionRecheck: 60_000, visionRetry: 15_000, visionTrustNo: 3000 };
export type LookLimits = typeof LOOK_LIMITS;
export const SLOW_PICTURE = 'the desk camera took too long to give me the picture. Ask again.';
export const SLOW_VISION = 'the model that sees is still getting ready. Ask again in a moment.';
export const SLOW_HOLD = 'the picture took too long to reach the model that sees. Ask again.';
export const STOPPED_LINE = 'I stopped looking.';
/** v6.8.8 D2: who looked, said with the one answer beside him outside a conversation. */
export const APPLE_LOOKED = 'Apple’s on-device model looked:';
export const APPLE_PICTURE_TOO_BIG = 'That view is too large for Apple’s model to be handed here.';
/** A step of a look ran past its limit (`stopped`: Pause or Stop ended it). */
export class LookWaitEnded extends Error { constructor(message: string, readonly stopped = false) { super(message); } }
/** `p`, or a LookWaitEnded after `ms` or when `signal` aborts. `p` itself is not cancelled: the caller tidies its late result. */
export function boundedWait<T>(p: Promise<T>, ms: number, why: string, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const onAbort = () => { done(); reject(new LookWaitEnded(STOPPED_LINE, true)); };
    const done = () => { if (t) clearTimeout(t); signal?.removeEventListener('abort', onAbort); };
    if (signal?.aborted) { onAbort(); return; }
    t = setTimeout(() => { done(); reject(new LookWaitEnded(why)); }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
    p.then(v => { done(); resolve(v); }, e => { done(); reject(e); });
  });
}

/** v6.8.7.4 D1.1: the model that sees, ready or not, as last checked. A check runs once at a time and never rejects;
 *  the answer is kept until the next one. `ok` null: never checked (or forgotten). */
export class VisionReadiness {
  private ok: boolean | null = null; private why: string | null = null; private raw: string | null = null; private at = -Infinity;
  private running: Promise<void> | null = null; private gen = 0;
  constructor(private check: () => Promise<unknown>, private now: () => number = () => Date.now()) {}
  get answer(): { ok: boolean | null; why: string | null; raw: string | null; at: number; checking: boolean } { return { ok: this.ok, why: this.why, raw: this.raw, at: this.at, checking: !!this.running }; }
  /** Check now (or join the check already running). Resolves when it has answered; never rejects. */
  refresh(): Promise<void> {
    if (this.running) return this.running;
    const gen = ++this.gen;
    const run = this.running = (async () => {
      await null;   // nothing runs before `running` is set
      try { await this.check(); if (gen === this.gen) { this.ok = true; this.why = null; this.raw = null; } }
      catch (e) { if (gen === this.gen) { this.ok = false; this.why = cleanWhy(e); this.raw = String((e as Error)?.message ?? e).slice(0, 200); } }
      finally { if (gen === this.gen) { this.at = this.now(); this.running = null; } }
    })();
    return run;
  }
  /** What was kept may be wrong now (the launcher refused a look the answer said was fine): forget it. */
  forget() { this.gen++; this.ok = null; this.why = null; this.raw = null; this.at = -Infinity; this.running = null; }
}

export interface PictureSide { sha256: string | null; dataUri: string; width: number; height: number; bytes: number }
export interface DeskLookDeps {
  objects: () => readonly DeskObject[];
  /** frame coordinates (0–1, not mirrored) of an object's tag */
  indicatedHow?: () => IndicatedHow | null;
  /** v6.8.8 D1: the view of this object's copy that is showing on the stage (its turntable), or null with no copy.
   *  A look at the object then sees that view, not always the picture at rest. */
  showing?: (number: number) => PictureSide | null;
  /** v6.8.8 U2 (item 3a): the newest view kept of what a hand is holding (the capture that is on), or null before the first. */
  heldView?: () => PictureSide | null;
  /** TAI's suggestion for an object's name (shown as "3 · Sharpie?") */
  suggest: (number: number, name: string) => void;
  /** outline this object (and turn TAI toward it); false when the number isn't on the desk */
  highlight: (number: number, label: string | null) => boolean;
  /** is a conversation on, and can its model see? `cantSee`: why not, in words */
  conversation: () => { live: boolean; cantSee: string | null };
  /** Ty's words into the live conversation (TAI answers aloud) */
  say: (text: string) => Promise<unknown>;
  /** a line beside TAI on the preview */
  bubble: (text: string | null) => void;
  flash: () => void;
  record: <K extends 'desk-look' | 'desk-highlight' | 'desk-name'>(event: K, metrics: DeskRecords[K]) => void;
  allowed?: () => boolean; now?: () => number;
  lift?: typeof liftKnownObject; hold?: typeof liftLook; deskPicture?: typeof deskLookPicture; activity?: typeof activityAppend;
  /** the on-device model that sees must be started and have passed its vision check (run here the first time) */ ready?: () => Promise<unknown>;
  /** hold the camera analysis back while the model reads the picture, and let it go after */ yieldCamera?: (on: boolean) => unknown;
  request?: typeof requestLook; show?: typeof showCapture; confirm?: typeof confirmLook; discard?: typeof discardCapture;
  /** v6.8.7.4 D1.1: end the look operation a step ran out of time on (look.ts discardLook) */ cancel?: typeof discardLook;
  /** v6.8.7.4 D1.1: the limits a look's steps run under (tests shorten them) */ limits?: Partial<LookLimits>;
  /** v6.8.8 D2: Apple's on-device model, one question about one picture (bench/applePicture.ts), and the picture made fit
   *  for the local bridge; for a copy handed over with no conversation open */
  apple?: typeof askApplePictureAnySize; appleImage?: (dataUri: string) => Promise<{ image: import('../bench/applePicture').PictureImage } | null>;
}

/** The number TAI points to in an answer about the numbered desk: "number 3", "object 3", "#3". */
export function numberInAnswer(text: string): number | null {
  const m = /(?:\b(?:number|object|item|no\.)\s*|#)(\d{1,2})\b/i.exec(text);
  return m ? Number(m[1]) : null;
}
/** A short name from the first sentence of TAI's answer about one object, or null when he wasn't sure. */
export function nameInAnswer(text: string): string | null {
  const clean = text.replace(/\s+/g, ' ').trim();
  const first = (clean.split(/(?<=[.!?])\s/)[0] ?? '')
    .replace(/^(?:(?:object|number)\s*\d+\s*(?:is|looks like|appears to be)\s+)/i, '')
    .replace(/^(?:(?:this|that|it)(?:'s|’s| is| looks like| appears to be| seems to be)|i (?:can )?see|you(?:'re|’re| are) (?:holding|pointing at))\s+/i, '').replace(/^(?:an?|the|your)\s+/i, '');
  const cut = first.split(/[.,;:!?(]| with | that | which | and its | on the /i)[0]!.trim();
  const words = cut.split(' ').filter(Boolean);
  return words.length >= 1 && words.length <= 5 && cut.length <= 40 && !/^(?:not sure|unclear|unsure|something|nothing|i\b|hard to|difficult)\b/i.test(cut) ? cut : null;
}

/** An error's own sentence, without the parts that only make sense on a capture ("nothing was captured"). */
const cleanWhy = (e: unknown) => String((e as Error)?.message ?? e).replace(/\s*Nothing was (?:captured|shown to TAI)[^.]*\.?/gi, '').replace(/;\s*nothing was (?:captured|shown to TAI)[^.]*\.?/gi, '.').trim().slice(0, 200) || 'the model that sees isn’t ready.';
interface Pending { op: number; kind: 'object' | 'desk'; number: number; /** when the picture was armed (C8: Qwen's time on it) */ at: number }
/** v6.8.7.4 D1.1: one picture taken as Ty asked, kept for the look it was taken for (`key`), for `LOOK_LIMITS.prepared`. */
interface Prepared { key: string; at: number; side: Promise<PictureSide | null>; timer: ReturnType<typeof setTimeout> }
/** The vision answer the Desk Lab's looks and the replicator's enlarged copy share (the production check, look.ts). */
export const deskVision = new VisionReadiness(() => ensureVisionReady());
/** v6.8.7.4 D1.1: for a look outside a turn (the enlarged copy's buttons): the kept answer when it says ready, else one
 *  bounded check. Throws the check's own sentence when the model that sees isn't ready. */
export async function deskVisionReady(vision: VisionReadiness = deskVision, ms = LOOK_LIMITS.vision): Promise<void> {
  if (vision.answer.ok === true) return;
  await boundedWait(vision.refresh(), ms, SLOW_VISION);
  const a = vision.answer;
  if (a.ok !== true) throw new Error(a.raw ?? SLOW_VISION);
}
const tagsOf = (resting: readonly DeskObject[]) => resting.map(x => [x.number, x.box.x + x.box.w / 2, x.box.y] as [number, number, number]);
export class DeskLooks {
  private pending: Pending | null = null;
  /** Why the last look wasn't taken, in TAI's words (null after one that was). The turn code says it instead of answering blind. */
  whyNot: string | null = null;
  private unsub: () => void;
  private now: () => number;
  constructor(private deps: DeskLookDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.limits = { ...LOOK_LIMITS, ...deps.limits };
    // Tests that hand in the slot's stand-in and no check have no model to check (as before: no vision check then).
    this.vision = deps.ready ? new VisionReadiness(deps.ready, this.now) : deps.hold ? new VisionReadiness(async () => undefined, this.now) : deskVision;
    this.unsub = subscribeLook(s => {
      const p = this.pending, answer = s.evidence?.answer;
      if (!p || s.operationId !== p.op) return;
      if (s.phase === 'answered' && answer) { this.pending = null; this.ease(false); noteLastLookAnswer(p.at, answer, this.now()); this.read(p, answer); }
      else if (['answered', 'refused', 'failed', 'cancelled', 'discarded', 'idle'].includes(s.phase)) { this.pending = null; this.ease(false); }
    });
  }
  dispose() { this.unsub(); this.pending = null; this.ease(false); this.cool(); }
  /** v6.8.8 D2: Apple's look in progress (ended at Stop: house rule 3). */
  private appleAsk: AbortController | null = null;
  private limits: LookLimits;
  /** v6.8.7.4 D1.1: is the model that sees ready? Checked at warm-up and kept; a look reads it. */
  readonly vision: VisionReadiness;
  private prepared: Prepared | null = null;
  private tick: ReturnType<typeof setInterval> | null = null;
  private lastLive: boolean | null = null;
  private background = new Set<Promise<unknown>>();
  /** The Desk Lab run started: check vision readiness now, once, and keep the answer fresh in the background (on a
   *  timer while the run lasts, and whenever a conversation starts or ends). */
  warm() {
    try { this.lastLive = this.deps.conversation().live; } catch { this.lastLive = null; }
    void this.vision.refresh();
    if (!this.tick) this.tick = setInterval(() => this.freshen(), this.limits.visionTick);
  }
  /** The run ended: stop refreshing, and drop any picture held for a look (house rule 3). */
  cool() { if (this.tick) { clearInterval(this.tick); this.tick = null; } this.drop(); this.appleAsk?.abort(); this.appleAsk = null; }
  private freshen() {
    try {
      const live = this.deps.conversation().live, a = this.vision.answer, age = this.now() - a.at;
      if (a.checking) return;
      if (live !== this.lastLive || a.ok === null || (a.ok === false && age >= this.limits.visionRetry) || (a.ok === true && age >= this.limits.visionRecheck)) { this.lastLive = live; void this.vision.refresh(); }
    } catch { /* the next tick tries again */ }
  }
  /** Every write still running after its look was armed (Activity). Tests and the recorder can wait for them. */
  settled(): Promise<void> { return Promise.all([...this.background]).then(() => undefined); }
  private later(p: Promise<unknown>) { const q = p.catch(() => undefined).finally(() => this.background.delete(q)); this.background.add(q); }
  private drop() { if (this.prepared) { clearTimeout(this.prepared.timer); this.prepared = null; } }
  /** What a look of this kind sees now: the object asked about, and the objects resting on the desk (a desk look numbers them). */
  private scene(kind: 'object' | 'desk', number?: number) {
    const all = this.deps.objects(), objects = all.filter(x => x.state === 'resting' || x.number === number);
    const target = kind === 'object' ? all.find(x => x.number === number) ?? null : null;
    const resting = objects.filter(x => x.state === 'resting');
    return { objects, target, resting, key: kind === 'object' ? `object:${number ?? -1}:${target?.picture ? target.pictureId : 'none'}` : `desk:${resting.map(x => x.number).join(',')}` };
  }
  /** The look's picture: an object's at-rest picture, or the work area with the numbers drawn. Read-only, on this Mac. */
  private async picture(kind: 'object' | 'desk', target: DeskObject | null, resting: readonly DeskObject[], signal?: AbortSignal, timed = true): Promise<PictureSide | null> {
    const L = this.limits, step = <T>(name: string, p: Promise<T>, ms: number) => { const b = boundedWait(p, ms, SLOW_PICTURE, signal); return timed ? timedWait(null, name, b) : b; };
    const id = kind === 'object' ? (target?.picture ? target.pictureId : null) : await step('desk-picture', (this.deps.deskPicture ?? deskLookPicture)(tagsOf(resting)), L.picture);
    const lifted = id == null ? null : await step('desk-picture-read', (this.deps.lift ?? liftKnownObject)(id), L.pictureRead);
    return lifted && lifted.found ? { sha256: lifted.sha256, dataUri: lifted.dataUri, width: lifted.width, height: lifted.height, bytes: lifted.bytes } : null;
  }
  /** v6.8.7.4 D1.1: Ty is asking: take the picture a look of this kind would take, now, and keep it for
   *  `LOOK_LIMITS.prepared`. One at most; a newer one replaces it. Not a look: nothing is flashed, held for the model,
   *  written to Activity or recorded, and an unused picture is simply dropped. Respects Ty's switch. Never throws. */
  prepare(kind: 'object' | 'desk', number?: number) {
    try {
      if (!(this.deps.allowed ?? deskSeeAllowed)()) return;
      const talk = this.deps.conversation();
      if (talk.live && talk.cantSee) return;
      // A turn is starting: if the kept answer says the model can't see, the conversation may have changed that. Ask again alongside.
      const a = this.vision.answer; if (a.ok !== true && !a.checking) void this.vision.refresh();
      const sc = this.scene(kind, number), held = this.prepared;
      if (held && held.key === sc.key && this.now() - held.at <= this.limits.prepared) return;
      this.drop();
      if (kind === 'object' && !sc.target?.picture) return;
      const side = this.picture(kind, sc.target, sc.resting, undefined, false).catch(() => null);
      const p: Prepared = { key: sc.key, at: this.now(), side, timer: setTimeout(() => { if (this.prepared === p) this.prepared = null; }, this.limits.prepared) };
      this.prepared = p;
    } catch { /* getting ready never breaks a turn */ }
  }
  /** The picture `prepare` took for this look, if it is still fresh (taken from the store: single use). */
  private preparedFor(key: string): Promise<PictureSide | null> | null {
    const p = this.prepared;
    if (!p || p.key !== key) return null;
    this.drop();
    return this.now() - p.at <= this.limits.prepared ? p.side : null;
  }
  private easing = false;
  /** The camera analysis eases off while TAI's model reads a picture (they share the chip), and comes back after. */
  private ease(on: boolean) { if (on === this.easing) return; this.easing = on; try { void (this.deps.yieldCamera ?? (this.deps.hold ? () => undefined : deskYield))(on); } catch { /* best effort */ } }
  /** For senses/deskSense.ts: the turn code asks for a look through this. */
  readonly looker: DeskLooker = Object.assign((kind: 'object' | 'desk', text: string, by: DeskLookBy, number?: number, signal?: AbortSignal) => this.take(kind, text, by, { number, signal }),
    { warm: () => this.warm(), cool: () => this.cool(), prepare: (kind: 'object' | 'desk', number?: number) => this.prepare(kind, number), refuse: (number?: number) => this.refuse(number) });
  /** v6.8.8 U3 (3b): a look LocAI's own rule would have taken, refused because Ty's switch is off. One row; nothing else:
   *  no picture is taken or prepared (one being held is dropped), no model is asked, nothing flashes, no Activity entry. */
  private refuse(number?: number) {
    this.drop(); this.whyNot = SWITCH_OFF_LINE;
    this.deps.record('desk-look', { object: true, desk: false, number: number ?? -1, objects: 1, byDemonstrative: true, byRouter: false, byHandOver: false, byButton: false, attached: false, flashed: false, activity: false,
      conversation: this.deps.conversation().live, refused: true, noVision: false, noPicture: false, ms: 0, apple: false, qwen: false, answerMs: -1 });
  }

  /** TAI's answer to a look: a name suggestion for the object, or the number he points to on the desk. */
  private read(p: Pending, answer: string) {
    // A suggestion only for an object Ty has not named himself (D12): none is shown over his name, so none is recorded.
    if (p.kind === 'object') { const name = nameInAnswer(answer); if (name && p.number > 0 && !this.deps.objects().find(o => o.number === p.number)?.name) { this.deps.suggest(p.number, name); this.deps.record('desk-name', { number: p.number, suggested: true, accepted: false, byOwner: false }); } return; }
    const n = numberInAnswer(answer);
    if (n != null) this.highlight(n, null);
  }
  /** `desk.highlight {number, label?}`: harmless, no approval. LocAI checks the number exists. */
  highlight(number: number, label: string | null): boolean {
    const known = this.deps.highlight(number, label);
    this.deps.record('desk-highlight', { number, known, labelled: !!label });
    return known;
  }

  /** Take one look and arm it for the turn `text`. True when the picture is armed for the on-device model.
   *  v6.8.7.4 D1.1: every step is bounded (LOOK_LIMITS) and ends in a true refusal; `signal` (the turn's) stops it. */
  async take(kind: 'object' | 'desk', text: string, by: DeskLookBy, o: { number?: number; side?: PictureSide; signal?: AbortSignal } = {}): Promise<boolean> {
    const t0 = this.now(), sc = this.scene(kind, o.number), { objects, target } = sc, talk = this.deps.conversation(), L = this.limits, signal = o.signal;
    const row = (m: Partial<DeskRecords['desk-look']>) => this.deps.record('desk-look', { object: kind === 'object', desk: kind === 'desk', number: kind === 'object' ? o.number ?? -1 : -1, objects: kind === 'desk' ? objects.length : 1,
      byDemonstrative: by === 'demonstrative', byRouter: by === 'router', byHandOver: by === 'hand-over', byButton: by === 'button', attached: false, flashed: false, activity: false, conversation: talk.live, refused: false, noVision: false, noPicture: false, ms: Math.round(this.now() - t0), apple: false, qwen: true, answerMs: -1, ...m });
    const no = (why: string, m: Partial<DeskRecords['desk-look']> = {}) => { this.whyNot = why; row({ refused: true, ...m }); return false; };
    if (!(this.deps.allowed ?? deskSeeAllowed)()) { this.drop(); return no(SWITCH_OFF_LINE); }
    if (talk.live && talk.cantSee) return no(`I can’t look: ${talk.cantSee}`, { noVision: true });
    if (signal?.aborted) return no(STOPPED_LINE);
    // D1.1: vision readiness was checked at warm-up and kept. Only when there is no answer to trust is it checked now,
    // alongside the picture, and never for longer than LOOK_LIMITS.vision.
    const v0 = this.vision.answer, trustNo = v0.ok === false && !v0.checking && this.now() - v0.at <= L.visionTrustNo;
    if (trustNo) return no(`I couldn’t look: ${v0.why ?? cleanWhy('')}`, { noVision: true });   // known not to see, just now: no picture is taken
    const checking = v0.ok === true ? null : this.vision.refresh();
    let capture: LookCapture | null = null, armedPhase = false;
    try {
      let side: PictureSide | null = o.side ?? null;
      // v6.8.8 D1: he looks at the view that is showing. Cause: an object look always read the picture at rest
      // (`picture` below), so with a copy turned to another view TAI still saw the front.
      if (!side && kind === 'object' && o.number != null) { const shown = this.deps.showing?.(o.number) ?? null; if (shown?.sha256) side = shown; }
      // v6.8.8 U2 (item 3a): an object look with no number is about what a hand is holding: the newest view kept of it.
      if (!side && kind === 'object' && o.number == null && this.deps.heldView) { const held = this.deps.heldView(); if (!held?.sha256) return no(HELD_NO_VIEW_LINE, { noPicture: true }); side = held; }
      if (!side) {
        const early = this.preparedFor(sc.key);   // D1.1: the picture taken as Ty asked, if it is still fresh
        if (early) side = await timedWait(null, 'look-prepared', boundedWait(early, L.picture + L.pictureRead, SLOW_PICTURE, signal));
        if (!side) side = await this.picture(kind, target, sc.resting, signal);
      }
      if (!side || !side.sha256) return no(NO_PICTURE_LINE, { noPicture: true });
      markTurn(null, 'pictureCaptured');   // v6.8.7.4 D0: the picture exists; everything below is getting it to the model
      // Ty's desk-2 receipt (37df728c): both looks were refused. The launcher shows a picture to the local model only after
      // that model's vision check has passed (a spoken "look" runs it, lookDirect.ts); here it runs at warm-up (D1.1).
      if (checking) {
        try { await timedWait(null, 'vision-readiness', boundedWait(checking, L.vision, SLOW_VISION, signal)); }
        catch (e) { if (e instanceof LookWaitEnded && e.stopped) throw e; return no(`I couldn’t look: ${cleanWhy(e)}`, { noVision: true }); }
      }
      const v = this.vision.answer;
      if (v.ok !== true) return no(`I couldn’t look: ${v.why ?? cleanWhy('')}`, { noVision: true });
      armedPhase = true;
      const holding = (this.deps.hold ?? liftLook)({ sha256: side.sha256, dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.bytes });
      try { capture = await timedWait(null, 'look-hold', boundedWait(holding, L.hold, SLOW_HOLD, signal)); }
      catch (e) { if (e instanceof LookWaitEnded) void holding.then(c => (this.deps.discard ?? discardCapture)(c.imageRef)).catch(() => undefined); throw e; }   // held too late: let it go
      const op = (this.deps.request ?? requestLook)('camera', text, { direct: true, ...(kind === 'desk' ? { subject: 'desk' as const } : {}) });
      if (!(this.deps.show ?? showCapture)(capture, { targetLabel: kind === 'desk' ? 'your desk' : target?.name ?? `object ${o.number ?? ''}`.trim(), operationId: op })) return no('I couldn’t look: the picture expired before I could see it. Ask again.');
      const confirming = (this.deps.confirm ?? confirmLook)({ question: text, note: this.note(kind, target, objects) });
      try { await timedWait(null, 'look-confirm', boundedWait(confirming, L.confirm, SLOW_HOLD, signal)); }
      catch (e) { if (e instanceof LookWaitEnded) { void confirming.catch(() => undefined); if (lookOperationCurrent(op)) (this.deps.cancel ?? discardLook)(e.stopped ? 'owner' : 'expired'); } throw e; }   // a late confirmation must not arm a look TAI refused
      const armedAt = this.now();
      this.pending = { op, kind, number: o.number ?? -1, at: armedAt };
      noteLastLook({ dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.bytes, question: text, at: armedAt });   // C8: kept in this page only, for the Workbench trial
      this.deps.flash(); this.whyNot = null; this.ease(true);
      // D1.1: the Activity write is started here and finishes behind the look; it is never lost and its failure never
      // fails the look (the row says `activity: false`, as before). The row is written when it has answered.
      const armedMs = Math.round(this.now() - t0);
      this.later(this.toActivity(kind, o.number ?? -1, objects.length, by, side, talk.live).then(activity => row({ attached: true, flashed: true, activity, ms: armedMs })));
      return true;
    } catch (e) {
      if (capture) void (this.deps.discard ?? discardCapture)(capture.imageRef).catch(() => undefined);
      // The kept vision answer said ready and the launcher still refused: it may be stale. Ask again in the background.
      if (armedPhase && !(e instanceof LookWaitEnded)) { this.vision.forget(); void this.vision.refresh(); }
      return no(e instanceof LookWaitEnded && e.stopped ? STOPPED_LINE : `I couldn’t look: ${cleanWhy(e)}`);
    }
  }
  private note(kind: 'object' | 'desk', target: DeskObject | null, objects: readonly DeskObject[]): string {
    if (kind === 'object') {
      const how = this.deps.indicatedHow?.() ?? null, doing = how === 'pointing' ? 'pointing at' : how === 'holding' ? 'holding' : how === 'grabbed' ? 'handling a copy of' : 'asking about';
      return `This picture is a close view of one object on Ty's desk${target ? `, object number ${target.number}` : ''}${target?.name ? ` (Ty calls it "${target.name}")` : ''}: the thing they are ${doing}. "This", "that" and "it" in their message mean this object. Say what it is first, in a few words, then answer.`;
    }
    const list = objects.filter(x => x.state === 'resting').map(x => x.name ? `${x.number} (${x.name})` : String(x.number)).join(', ') || 'none';
    return `Each object LocAI has outlined on the desk has its number drawn beside it in a small black tag. Numbers on the desk now: ${list}. When you point Ty to one object, call it by its number, like "number 2", so LocAI can outline it for them. Use only a number you can see drawn in the picture; if the thing you mean has no number, describe where it is instead.`;
  }
  private async toActivity(kind: 'object' | 'desk', number: number, objects: number, by: DeskLookBy, side: PictureSide, conversation: boolean, model: 'apple' | 'qwen' = 'qwen'): Promise<boolean> {
    const at = this.now(), why = { demonstrative: 'You asked about what you were pointing at or holding.', router: 'Your question was about the things on your desk.', 'hand-over': 'You handed TIA a copy.', button: 'You pressed “Ask TIA what this is”.' }[by];
    const entry: ActivityEntryInput = {
      id: `act-desk-look-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: at, capabilityId: 'sense.desk.look', title: kind === 'desk' ? 'Looked at your desk' : `Looked at object ${number > 0 ? number : ''}`.trim(), method: 'native-sense', effect: 'read',
      status: 'ran', reason: `${why} One picture, read on this Mac by ${model === 'apple' ? 'Apple’s on-device model' : 'the on-device model'} and discarded after the answer.`,
      why: { turnId: null, sessionId: null, paraphrase: why, requestedBy: 'owner-intent', origin: 'local' }, where: { app: 'senses', shortcut: null, module: 'handPose' },
      approval: { policy: 'auto', by: `standing permission: ${DESK_SEE_LABEL}`, at: null, what: 'Read · on-device model only' },
      inputs: kind === 'desk' ? `the work area, ${objects} numbered` : `object ${number}`, verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
      evidence: { capturedBy: 'locai', sha256: side.sha256, width: side.width, height: side.height, bytes: side.bytes, kind, objects, onDevice: true, conversation, model },
    };
    try { await (this.deps.activity ?? activityAppend)(entry); return true; } catch { return false; }
  }

  /** A look the copy's own panel armed in the live conversation (replicaStage.ask): it flashes and is recorded like any other. */
  async report(number: number, side: PictureSide, by: 'button' | 'hand-over') {
    this.deps.flash();
    const activity = await this.toActivity('object', number, 1, by, side, true);
    this.deps.record('desk-look', { object: true, desk: false, number, objects: 1, byDemonstrative: false, byRouter: false, byHandOver: by === 'hand-over', byButton: by === 'button', attached: true, flashed: true, activity, conversation: true, refused: false, noVision: false, noPicture: false, apple: false, qwen: true, answerMs: -1, ms: 0 });
  }
  /** Ty dropped a copy on TAI, or pressed the enlarged copy's button: a look at that object. */
  async handOver(rep: { objectNumber: number | null; side: PictureSide }, by: 'hand-over' | 'button', text = WHAT_IS_THIS): Promise<void> {
    const talk = this.deps.conversation(), number = rep.objectNumber ?? -1;
    if (!(this.deps.allowed ?? deskSeeAllowed)()) { await this.take('object', text, by, { number, side: rep.side }); this.deps.bubble(SWITCH_OFF_LINE); return; }
    if (!rep.side.sha256) { this.deps.bubble('This copy came back from your kept objects. I have the notes I made then, not a picture.'); return; }
    if (talk.live && talk.cantSee) { await this.take('object', text, by, { number, side: rep.side }); this.deps.bubble(talk.cantSee); return; }
    if (!talk.live) { await this.appleLook(number, rep.side, by, text); return; }   // v6.8.8 D2: no conversation: Apple's model looks
    const armed = await this.take('object', text, by, { number, side: rep.side });
    if (!armed) { this.deps.bubble(this.whyNot ?? NO_VISION_LINE); return; }
    // a conversation is open (no conversation went to Apple above): TAI answers aloud in it
    noteReplacingCause('desk-event'); await this.deps.say(text);   // v6.8.7.4 D0: a reply this replaces says why (D1.7: none while one is speaking; it waits)
  }
  /** v6.8.8 D2: no conversation is open: Apple's on-device model looks at the view showing and its answer is the one
   *  text answer beside him. No session starts, Qwen is not loaded, the picture goes only to LocAI Senses on this Mac and
   *  is neither stored nor logged (the call runs with trace off). A refusal says Apple's own plain reason. */
  private async appleLook(number: number, side: PictureSide, by: 'hand-over' | 'button', text: string): Promise<void> {
    const t0 = this.now(), objects = this.deps.objects(), target = objects.find(x => x.number === number) ?? null;
    const row = (m: Partial<DeskRecords['desk-look']>) => this.deps.record('desk-look', { object: true, desk: false, number, objects: 1, byDemonstrative: false, byRouter: false, byHandOver: by === 'hand-over', byButton: by === 'button',
      attached: false, flashed: false, activity: false, conversation: false, refused: false, noVision: false, noPicture: false, ms: Math.round(this.now() - t0), apple: true, qwen: false, answerMs: -1, ...m });
    this.appleAsk?.abort();
    const ask = this.appleAsk = new AbortController();
    this.deps.bubble('Looking…');
    // v6.8.8.1 C1: the Workbench's rule (applePicture.ts askApplePictureAnySize): a picture within Apple's bound goes
    // inline up to INLINE_MAX_PICTURE_BYTES and through the exchange directory above it, never shrunk to fit one request.
    // Why 192 to 200 KB failed: the hand-over always went inline, and the launcher takes at most 256 KiB of arguments
    // (supervisor.mjs MAX_ARGS_BYTES). Base64 grows a picture by a third, so with the prompt anything over about 192 KB
    // was args-too-large, while pictureFromDataUri let pictures through up to 200 KB. K2 shrank them instead; now no
    // picture is shrunk for the bridge.
    const fit = await (this.deps.appleImage ?? fittedFromDataUri)(side.dataUri).catch(() => null);
    if (ask.signal.aborted) return;
    if (!fit) { this.whyNot = APPLE_PICTURE_TOO_BIG; this.deps.bubble(APPLE_PICTURE_TOO_BIG); row({ refused: true, noPicture: true }); return; }
    // the picture is handed over now: it flashes, and the Activity row is written as for a Qwen look
    this.deps.flash();
    const activity = this.toActivity('object', number, 1, by, side, false, 'apple');
    const prompt = `${this.note('object', target, objects)}\n\n${text}`;
    const sent = this.now(), r = await (this.deps.apple ?? askApplePictureAnySize)(prompt, fit.image, ask.signal);
    if (this.appleAsk === ask) this.appleAsk = null;
    const answerMs = Math.round(this.now() - sent), wrote = await activity.catch(() => false);
    if (ask.signal.aborted) { row({ attached: true, flashed: true, activity: wrote, refused: true, answerMs }); return; }
    if (!r.ok) { this.whyNot = r.message; this.deps.bubble(r.message); row({ attached: true, flashed: true, activity: wrote, refused: true, answerMs }); return; }
    const answer = r.text.trim();
    if (!answer) { this.whyNot = 'Apple’s model gave no answer.'; this.deps.bubble(this.whyNot); row({ attached: true, flashed: true, activity: wrote, refused: true, answerMs }); return; }
    this.whyNot = null;
    this.deps.bubble(`${APPLE_LOOKED} ${answer}`.slice(0, 400));
    row({ attached: true, flashed: true, activity: wrote, answerMs });
    this.read({ op: -1, kind: 'object', number, at: sent }, answer);
  }
}

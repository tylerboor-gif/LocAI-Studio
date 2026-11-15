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
// From the answer: a name for the object (a suggestion until Ty accepts it, D12) and, for a desk look, the number TAI
// points to, which LocAI outlines if that number exists (`desk.highlight`).
import { markTurn, noteUnheardCause, timedWait } from '../telemetry/turnTimings';
import { activityAppend, type ActivityEntryInput } from '../activity/client';
import { confirmLook, discardCapture, ensureVisionReady, lookState, requestLook, showCapture, subscribeLook, type LookCapture } from './look';
import { liftKnownObject, liftLook } from './objectLift';
import { deskLookPicture, deskYield } from './deskLab';
import { DESK_SEE_LABEL, deskSeeAllowed, type DeskLookBy, type DeskLooker, type IndicatedHow } from './deskSense';
import type { DeskObject } from './deskObjects';
import type { DeskRecords } from './deskProtocol';

export const WHAT_IS_THIS = 'What is this?';
export const SWITCH_OFF_LINE = `I can’t see the desk: “${DESK_SEE_LABEL}” is off.`;
export const NO_VISION_LINE = 'I can’t look right now: the model that sees isn’t ready on this Mac.';
export const NO_PICTURE_LINE = 'I don’t have a picture of that yet. Set it down, take your hand away and try again.';
export const HIGHLIGHT_MS = 8000;

export interface PictureSide { sha256: string | null; dataUri: string; width: number; height: number; bytes: number }
export interface DeskLookDeps {
  objects: () => readonly DeskObject[];
  /** frame coordinates (0–1, not mirrored) of an object's tag */
  indicatedHow?: () => IndicatedHow | null;
  /** TAI's suggestion for an object's name (shown as "3 · Sharpie?") */
  suggest: (number: number, name: string) => void;
  /** outline this object (and turn TAI toward it); false when the number isn't on the desk */
  highlight: (number: number, label: string | null) => boolean;
  /** is a conversation on, and can its model see? `cantSee`: why not, in words */
  conversation: () => { live: boolean; cantSee: string | null };
  /** Ty's words into the live conversation (TAI answers aloud) */
  say: (text: string) => Promise<unknown>;
  /** one answer from the on-device model that sees, outside any conversation */
  oneShot: (text: string) => Promise<string>;
  /** a line beside TAI on the preview */
  bubble: (text: string | null) => void;
  flash: () => void;
  record: <K extends 'desk-look' | 'desk-highlight' | 'desk-name'>(event: K, metrics: DeskRecords[K]) => void;
  allowed?: () => boolean; now?: () => number;
  lift?: typeof liftKnownObject; hold?: typeof liftLook; deskPicture?: typeof deskLookPicture; activity?: typeof activityAppend;
  /** the on-device model that sees must be started and have passed its vision check (run here the first time) */ ready?: () => Promise<unknown>;
  /** hold the camera analysis back while the model reads the picture, and let it go after */ yieldCamera?: (on: boolean) => unknown;
  request?: typeof requestLook; show?: typeof showCapture; confirm?: typeof confirmLook; discard?: typeof discardCapture;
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
interface Pending { op: number; kind: 'object' | 'desk'; number: number }
export class DeskLooks {
  private pending: Pending | null = null;
  /** Why the last look wasn't taken, in TAI's words (null after one that was). The turn code says it instead of answering blind. */
  whyNot: string | null = null;
  private unsub: () => void;
  private now: () => number;
  constructor(private deps: DeskLookDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.unsub = subscribeLook(s => {
      const p = this.pending, answer = s.evidence?.answer;
      if (!p || s.operationId !== p.op) return;
      if (s.phase === 'answered' && answer) { this.pending = null; this.ease(false); this.read(p, answer); }
      else if (['answered', 'refused', 'failed', 'cancelled', 'discarded', 'idle'].includes(s.phase)) { this.pending = null; this.ease(false); }
    });
  }
  dispose() { this.unsub(); this.pending = null; this.ease(false); }
  private easing = false;
  /** The camera analysis eases off while TAI's model reads a picture (they share the chip), and comes back after. */
  private ease(on: boolean) { if (on === this.easing) return; this.easing = on; try { void (this.deps.yieldCamera ?? (this.deps.hold ? () => undefined : deskYield))(on); } catch { /* best effort */ } }
  /** For senses/deskSense.ts: the turn code asks for a look through this. */
  readonly looker: DeskLooker = (kind, text, by, number) => this.take(kind, text, by, { number });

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

  /** Take one look and arm it for the turn `text`. True when the picture is armed for the on-device model. */
  async take(kind: 'object' | 'desk', text: string, by: DeskLookBy, o: { number?: number; side?: PictureSide } = {}): Promise<boolean> {
    const t0 = this.now(), objects = this.deps.objects().filter(x => x.state === 'resting' || x.number === o.number), talk = this.deps.conversation();
    const target = kind === 'object' ? this.deps.objects().find(x => x.number === o.number) ?? null : null;
    const row = (m: Partial<DeskRecords['desk-look']>) => this.deps.record('desk-look', { object: kind === 'object', desk: kind === 'desk', number: kind === 'object' ? o.number ?? -1 : -1, objects: kind === 'desk' ? objects.length : 1,
      byDemonstrative: by === 'demonstrative', byRouter: by === 'router', byHandOver: by === 'hand-over', byButton: by === 'button', attached: false, flashed: false, activity: false, conversation: talk.live, refused: false, noVision: false, noPicture: false, ms: Math.round(this.now() - t0), ...m });
    const no = (why: string, m: Partial<DeskRecords['desk-look']> = {}) => { this.whyNot = why; row({ refused: true, ...m }); return false; };
    if (!(this.deps.allowed ?? deskSeeAllowed)()) return no(SWITCH_OFF_LINE);
    if (talk.live && talk.cantSee) return no(`I can’t look: ${talk.cantSee}`, { noVision: true });
    let capture: LookCapture | null = null;
    try {
      let side: PictureSide | null = o.side ?? null;
      if (!side) {
        const id = kind === 'object' ? (target?.picture ? target.pictureId : null) : await timedWait(null, 'desk-picture', (this.deps.deskPicture ?? deskLookPicture)(objects.filter(x => x.state === 'resting').map(x => [x.number, x.box.x + x.box.w / 2, x.box.y] as [number, number, number])));
        const lifted = id == null ? null : await timedWait(null, 'desk-picture-read', (this.deps.lift ?? liftKnownObject)(id));
        side = lifted && lifted.found ? { sha256: lifted.sha256, dataUri: lifted.dataUri, width: lifted.width, height: lifted.height, bytes: lifted.bytes } : null;
      }
      if (!side || !side.sha256) return no(NO_PICTURE_LINE, { noPicture: true });
      markTurn(null, 'pictureCaptured');   // v6.8.7.4 D0: the picture exists; everything below is getting it to the model
      // Ty's desk-2 receipt (37df728c): both looks were refused. The launcher shows a picture to the local model only after
      // that model's vision check has passed, and nothing here had run it (a spoken "look" does, lookDirect.ts).
      try { await timedWait(null, 'vision-readiness', (this.deps.ready ?? (this.deps.hold ? async () => undefined : ensureVisionReady))()); }
      catch (e) { return no(`I couldn’t look: ${cleanWhy(e)}`, { noVision: true }); }
      capture = await timedWait(null, 'look-hold', (this.deps.hold ?? liftLook)({ sha256: side.sha256, dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.bytes }));
      const op = (this.deps.request ?? requestLook)('camera', text, { direct: true, ...(kind === 'desk' ? { subject: 'desk' as const } : {}) });
      if (!(this.deps.show ?? showCapture)(capture, { targetLabel: kind === 'desk' ? 'your desk' : target?.name ?? `object ${o.number ?? ''}`.trim(), operationId: op })) return no('I couldn’t look: the picture expired before I could see it. Ask again.');
      await timedWait(null, 'look-confirm', (this.deps.confirm ?? confirmLook)({ question: text, note: this.note(kind, target, objects) }));
      this.pending = { op, kind, number: o.number ?? -1 };
      this.deps.flash(); this.whyNot = null; this.ease(true);
      const activity = await timedWait(null, 'look-activity', this.toActivity(kind, o.number ?? -1, objects.length, by, side, talk.live));
      row({ attached: true, flashed: true, activity, ms: Math.round(this.now() - t0) });
      return true;
    } catch (e) {
      if (capture) void (this.deps.discard ?? discardCapture)(capture.imageRef).catch(() => undefined);
      return no(`I couldn’t look: ${cleanWhy(e)}`);
    }
  }
  private note(kind: 'object' | 'desk', target: DeskObject | null, objects: readonly DeskObject[]): string {
    if (kind === 'object') {
      const how = this.deps.indicatedHow?.() ?? null, doing = how === 'pointing' ? 'pointing at' : how === 'holding' ? 'holding' : how === 'grabbed' ? 'handling a copy of' : 'asking about';
      return `This picture is a close view of one object on the owner's desk${target ? `, object number ${target.number}` : ''}${target?.name ? ` (the owner calls it "${target.name}")` : ''}: the thing they are ${doing}. "This", "that" and "it" in their message mean this object. Say what it is first, in a few words, then answer.`;
    }
    const list = objects.filter(x => x.state === 'resting').map(x => x.name ? `${x.number} (${x.name})` : String(x.number)).join(', ') || 'none';
    return `Each object LocAI has outlined on the desk has its number drawn beside it in a small black tag. Numbers on the desk now: ${list}. When you point the owner to one object, call it by its number, like "number 2", so LocAI can outline it for them. Use only a number you can see drawn in the picture; if the thing you mean has no number, describe where it is instead.`;
  }
  private async toActivity(kind: 'object' | 'desk', number: number, objects: number, by: DeskLookBy, side: PictureSide, conversation: boolean): Promise<boolean> {
    const at = this.now(), why = { demonstrative: 'You asked about what you were pointing at or holding.', router: 'Your question was about the things on your desk.', 'hand-over': 'You handed TAI a copy.', button: 'You pressed “Ask TAI what this is”.' }[by];
    const entry: ActivityEntryInput = {
      id: `act-desk-look-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: at, capabilityId: 'sense.desk.look', title: kind === 'desk' ? 'Looked at your desk' : `Looked at object ${number > 0 ? number : ''}`.trim(), method: 'native-sense', effect: 'read',
      status: 'ran', reason: `${why} One picture, read on this Mac by the on-device model and discarded after the answer.`,
      why: { turnId: null, sessionId: null, paraphrase: why, requestedBy: 'owner-intent', origin: 'local' }, where: { app: 'senses', shortcut: null, module: 'handPose' },
      approval: { policy: 'auto', by: `standing permission: ${DESK_SEE_LABEL}`, at: null, what: 'Read · on-device model only' },
      inputs: kind === 'desk' ? `the work area, ${objects} numbered` : `object ${number}`, verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
      evidence: { capturedBy: 'locai', sha256: side.sha256, width: side.width, height: side.height, bytes: side.bytes, kind, objects, onDevice: true, conversation },
    };
    try { await (this.deps.activity ?? activityAppend)(entry); return true; } catch { return false; }
  }

  /** A look the copy's own panel armed in the live conversation (replicaStage.ask): it flashes and is recorded like any other. */
  async report(number: number, side: PictureSide, by: 'button' | 'hand-over') {
    this.deps.flash();
    const activity = await this.toActivity('object', number, 1, by, side, true);
    this.deps.record('desk-look', { object: true, desk: false, number, objects: 1, byDemonstrative: false, byRouter: false, byHandOver: by === 'hand-over', byButton: by === 'button', attached: true, flashed: true, activity, conversation: true, refused: false, noVision: false, noPicture: false, ms: 0 });
  }
  /** Ty dropped a copy on TAI, or pressed the enlarged copy's button: a look at that object. */
  async handOver(rep: { objectNumber: number | null; side: PictureSide }, by: 'hand-over' | 'button', text = WHAT_IS_THIS): Promise<void> {
    const talk = this.deps.conversation(), number = rep.objectNumber ?? -1;
    if (!(this.deps.allowed ?? deskSeeAllowed)()) { await this.take('object', text, by, { number, side: rep.side }); this.deps.bubble(SWITCH_OFF_LINE); return; }
    if (!rep.side.sha256) { this.deps.bubble('This copy came back from your kept objects. I have the notes I made then, not a picture.'); return; }
    if (talk.live && talk.cantSee) { await this.take('object', text, by, { number, side: rep.side }); this.deps.bubble(talk.cantSee); return; }
    const armed = await this.take('object', text, by, { number, side: rep.side });
    if (!armed) { this.deps.bubble(this.whyNot ?? NO_VISION_LINE); return; }
    if (talk.live) { noteUnheardCause('desk-event'); await this.deps.say(text); return; }   // v6.8.7.4 D0: a reply this replaces says why
    // No conversation: one answer in text beside him. No session starts.
    this.deps.bubble('Looking…');
    try {
      const answer = (await this.deps.oneShot(text)).trim();
      this.deps.bubble(answer ? answer.slice(0, 400) : NO_VISION_LINE);
      const p = this.pending;
      if (p && answer) { this.pending = null; this.read(p, answer); }
    } catch { this.deps.bubble(NO_VISION_LINE); if (lookState().operationId === this.pending?.op) this.pending = null; }
  }
}

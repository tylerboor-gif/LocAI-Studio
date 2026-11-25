// ── senses/deskSense.ts (v6.8.7.3 Desk Lab rework, D11) — the desk as one of TAI's senses ──
//
// Not a mode and not a phrase list. While the Desk Lab runs it publishes one small fact here, like the other senses:
// the desk is live, which numbered objects are on it, and what Ty is INDICATING (the object he pointed at, selected,
// picked up or grabbed a copy of within the last INDICATED_MS). TAI's turn code reads that fact:
//   • a demonstrative ("this", "that", "these", "those") while something is indicated → a look at that object
//     (deterministic, deskPreScreen below; no model);
//   • anything else: the routing decision's one extra field, `needs_desk_look` (none | object | desk), which Apple's
//     model fills in with the fact in front of it (router/intents.ts). "it" is left to that decision: "what time is it"
//     must not look at the desk.
// The look itself is taken by whoever registered as the looker (senses/deskLook.ts, from the Desk Lab). With the Desk
// Lab stopped, or Ty's switch off ("Let TAI see the desk while the Desk Lab is on"), there is no fact and no looker
// call: TAI is exactly who he was.
// Desk pictures go only to the on-device model that sees (the existing look path); never to a cloud model.
import { taiPrefGet, taiPrefSet, subscribeTaiPrefs } from '../prefsStore';
import { noteTurnDoing } from '../floor/turnFloor';

export type DeskLookKind = 'none' | 'object' | 'desk';
export type DeskLookBy = 'demonstrative' | 'router' | 'hand-over' | 'button';
export type IndicatedHow = 'pointing' | 'selected' | 'holding' | 'grabbed';
export interface DeskFact {
  live: true;
  /** the numbered objects on the desk now, with the names Ty accepted or gave */
  objects: Array<{ number: number; name: string | null }>;
  indicated: { number: number; how: IndicatedHow; name: string | null } | null;
  /** v6.8.8 U2 (item 3a): a hand in view holds something, now (LocAI Senses' `held` status: it follows a hand that holds
   *  something while a capture from the hand is on). It counts as indicated, with no object number: a demonstrative means
   *  that thing. Absent or false: no hand is known to hold anything. */
  holding?: boolean;
}
export const INDICATED_MS = 5000;
export const DESK_LOOK_KINDS: readonly DeskLookKind[] = Object.freeze(['none', 'object', 'desk']);

/* ── Ty's standing permission (2026-11-14): one switch, on by default ── */
const SEE_KEY = 'locai:tai:desk-see:v1';
export const DESK_SEE_LABEL = 'Let TIA see the desk while the Desk Lab is on';
/** What TAI says when asked to look with the switch off (the look path, the copy's panel and the turn code all say this). */
export const SWITCH_OFF_LINE = `I can’t see the desk: “${DESK_SEE_LABEL}” is off.`;
export function deskSeeAllowed(): boolean { try { return taiPrefGet(SEE_KEY) !== 'off'; } catch { return false; } }   // unreadable: no looks
export function setDeskSeeAllowed(on: boolean): void { taiPrefSet(SEE_KEY, on ? 'on' : 'off'); }
export const subscribeDeskSee = (fn: () => void) => subscribeTaiPrefs(key => { if (key === SEE_KEY) fn(); });

/** Takes one look for the turn `text` and arms it for that turn. True when a picture is armed. `signal`: the turn's own
 *  (Pause and Stop end the look; v6.8.7.4 D1.1). The looker may also say how to get ready ahead of a look (D1.1):
 *  `warm` when the Desk Lab starts (vision readiness is checked then, not at look time), `cool` when it ends, and
 *  `prepare` to take the picture now, when Ty asks, and hold it briefly for the look. */
export type DeskLooker = ((kind: 'object' | 'desk', text: string, by: DeskLookBy, number?: number, signal?: AbortSignal) => Promise<boolean>)
  & { warm?: () => void; cool?: () => void; prepare?: (kind: 'object' | 'desk', number?: number) => void;
      /** v6.8.8 U3 (3b): record one look refused because Ty's switch is off. No picture is taken or prepared. */ refuse?: (number?: number) => void };

export class DeskSense {
  private objects: Array<{ number: number; name: string | null }> = [];
  private ind: { number: number; how: IndicatedHow; at: number } | null = null;
  private heldAt: number | null = null;
  private live = false;
  private looker: DeskLooker | null = null;
  private namer: ((number: number, name: string) => void) | null = null;
  private whyNot: (() => string | null) | null = null;
  private onDecided: ((kind: DeskLookKind | 'scan', failed: boolean, ms: number) => void) | null = null;
  /** v6.8.8.1 C3: what starts a scan for "TIA, scan this" (the Desk Lab's own: the copy on the stage, else the object
   *  indicated); it answers with TIA's one line. Null while the Desk Lab is off. */
  private scanner: (() => Promise<string>) | null = null;
  /** The Desk Lab records what the routing decision said about the desk (numbers and flags only). */
  setRecorder(fn: ((kind: DeskLookKind | 'scan', failed: boolean, ms: number) => void) | null) { this.onDecided = fn; }
  /** v6.8.8.1 C3: the Desk Lab's scanner while it runs (null when it stops). */
  setScanner(fn: (() => Promise<string>) | null) { this.scanner = this.live ? fn : null; }
  /** v6.8.8.1 C3: the routing decision said `scan`: start one, and say TIA's line (what started, or why not). */
  async scan(): Promise<string> {
    if (!this.live || !this.scanner) return 'Scanning works only while the Desk Lab is running.';
    try { return await this.scanner(); } catch { return 'I couldn’t start the scan.'; }
  }
  /** The turn code: the routing decision answered (or failed to) for a turn with the desk's fact in front of it. */
  decided(kind: DeskLookKind | 'scan', failed: boolean, ms: number) { try { if (this.live) this.onDecided?.(kind, failed, ms); } catch { /* a record never breaks a turn */ } }
  constructor(private now: () => number = () => Date.now(), private allowed: () => boolean = deskSeeAllowed) {}
  /** The Desk Lab run started (with a marked work area) or ended. Ending forgets everything (house rule 3). */
  setLive(live: boolean, looker: DeskLooker | null = null, namer: ((number: number, name: string) => void) | null = null, whyNot: (() => string | null) | null = null) {
    const was = this.looker;
    this.live = live; this.looker = live ? looker : null; this.namer = live ? namer : null; this.whyNot = live ? whyNot : null; if (!live) { this.objects = []; this.ind = null; this.heldAt = null; this.scanner = null; }
    // v6.8.7.4 D1.1: the looker gets ready when the run starts (vision readiness, once, kept) and lets go when it ends.
    if (was && was !== this.looker) { try { was.cool?.(); } catch { /* best effort */ } }
    if (this.looker && this.looker !== was) { try { this.looker.warm?.(); } catch { /* a look will still check */ } }
  }
  /** D12: "call this the capo" while something is indicated names that object. Returns TAI's sentence, or null when the
   *  message is not that (LocAI's rule, no model; the name is the owner's own words). */
  nameRequest(text: string): string | null {
    const f = this.fact(), m = NAME_REQUEST.exec(text);
    if (!f?.indicated || !this.namer || !m) return null;
    const name = m[1]!.trim();
    this.namer(f.indicated.number, name);
    return `Okay. Number ${f.indicated.number} is “${name}”.`;
  }
  setObjects(objects: Array<{ number: number; name: string | null }>) { this.objects = objects.map(o => ({ number: o.number, name: o.name })); if (this.ind && !this.objects.some(o => o.number === this.ind!.number)) this.ind = null; }
  /** Ty is pointing at, has selected, is holding or has grabbed the copy of this object, now. */
  indicate(number: number, how: IndicatedHow) { if (this.live) this.ind = { number, how, at: this.now() }; }
  /** v6.8.8 U2 (item 3a): LocAI Senses is following a hand that holds something, now. */
  holding() { if (this.live) this.heldAt = this.now(); }
  /** The fact for this turn, or null: the Desk Lab is off, or Ty's switch is off. */
  fact(): DeskFact | null {
    if (!this.live || !this.allowed()) return null;
    return this.state();
  }
  /** What the Desk Lab knows now, whatever the switch says. Only `fact` (switch on) and `switchOffRefusal` read it. */
  private state(): DeskFact {
    const i = this.ind && this.now() - this.ind.at <= INDICATED_MS ? this.ind : null, o = i ? this.objects.find(x => x.number === i.number) : null;
    return { live: true, objects: this.objects.map(x => ({ ...x })), indicated: i && o ? { number: i.number, how: i.how, name: o.name } : null, ...(this.heldAt != null && this.now() - this.heldAt <= INDICATED_MS ? { holding: true } : {}) };
  }
  /** v6.8.8 U3 (3b). Cause: with the switch off `fact()` is null, so no turn code ever asked for a look and no refusal
   *  was said or recorded: "What is this?" while pointing got the Desk-Lab-off clarifying question, and the probe's
   *  refused look could never happen. While the Desk Lab runs with the switch off, a turn LocAI's own rule would have
   *  looked for (deskPreScreen: a demonstrative while something is indicated or held) gets this sentence from LocAI and
   *  one refused look on record. Null for every other turn. No picture is taken or prepared, and no model is asked. */
  switchOffRefusal(text: string): string | null {
    if (!this.live || this.allowed()) return null;
    const f = this.state();
    if (deskPreScreen(text, f) !== 'object') return null;
    try { this.looker?.refuse?.(f.holding ? undefined : f.indicated?.number); } catch { /* a record never breaks a turn */ }
    return SWITCH_OFF_LINE;
  }
  /** Why the look just asked for wasn't taken, in TAI's words, or null. The turn says this instead of answering without seeing. */
  refusal(): string | null { try { return this.whyNot?.() ?? null; } catch { return null; } }
  /** Is the Desk Lab running at all (whatever the switch says)? For the refusal sentence when it is off. */
  get running(): boolean { return this.live; }
  /** v6.8.7.4 D1.1: Ty is asking (the turn code calls this as the turn starts, before any routing decision): take the
   *  look's picture NOW and hold it briefly, so a look this turn needs does not wait for one. `want`: what the turn is
   *  known to want; without it, the object Ty is indicating, else the whole desk. Nothing happens with the Desk Lab off
   *  or Ty's switch off. The picture is read-only and stays on the Mac; one at most is held, for a few seconds, and an
   *  unused one is dropped without a trace (it is not a look: no flash, no Activity, no record). Never throws. */
  prepare(want?: 'object' | 'desk'): void {
    try {
      const f = this.fact();
      if (!f || !this.looker?.prepare) return;
      const n = f.indicated?.number, kind = want === 'desk' || n == null ? 'desk' : 'object';   // the turn code makes an object look with nothing indicated a desk look
      this.looker.prepare(kind, kind === 'object' ? n : undefined);
    } catch { /* getting ready never breaks a turn */ }
  }
  /** Take the look. False when nothing was armed (no looker, no picture, no model that sees, or the switch is off).
   *  `signal`: the turn's own; Pause and Stop end the look (v6.8.7.4 D1.1). */
  async look(kind: 'object' | 'desk', text: string, by: DeskLookBy, number?: number, signal?: AbortSignal): Promise<boolean> {
    if (!this.live || !this.looker) return false;
    noteTurnDoing(undefined, 'looking');   // v6.8.7.4 D1.1: the acknowledgment says "Looking at it."
    // An object look without a number is about what Ty is indicating now (the turn code passes none).
    // v6.8.8 U2 (item 3a): while a hand holds something, that is the thing (no number: the looker takes the view of it).
    const f = kind === 'object' && number == null ? this.fact() : null;
    const n = number ?? (f && !f.holding ? f.indicated?.number : undefined);
    try { return await (signal ? this.looker(kind, text, by, n, signal) : this.looker(kind, text, by, n)); } catch { return false; }
  }
}
export const deskSense = new DeskSense();

const NAME_REQUEST = /^\s*(?:please\s+)?(?:call|name)\s+(?:this|that|it)(?:\s+one)?\s+(?:the\s+|an?\s+|my\s+)?([a-z0-9][a-z0-9 '’\-]{0,38}?)[\s.!]*$/i;
/** LocAI's own rule, no model: a demonstrative while something is indicated means that object. */
const DEMONSTRATIVE = /\b(this|that|these|those)\b/i;
export function deskPreScreen(text: string, fact: DeskFact | null): DeskLookKind {
  return (fact?.indicated || fact?.holding) && DEMONSTRATIVE.test(text) ? 'object' : 'none';
}
/** v6.8.8 U3 (item 7): said in the fact line when the reply before this turn was answered from a look at the desk. */
export const AFTER_DESK_LOOK_LINE = 'TIA’s reply just before this message was answered from a look at this desk.';
/** The fact in words, for the routing decision and for the model that looks. Numbers and accepted names only.
 *  `afterLook` (v6.8.8 U3, item 7): the reply before this turn, in this conversation, was answered from a desk look.
 *  Cause: the decision saw one message and "The owner is not pointing at or holding any of them", so "Where do I start?"
 *  after a look read as nothing to do with the desk. The state is said; no wording is matched. */
export function deskFactLine(fact: DeskFact, afterLook = false): string {
  const list = fact.objects.length ? fact.objects.map(o => o.name ? `${o.number} (${o.name})` : String(o.number)).join(', ') : 'none yet';
  const how = { pointing: 'is pointing at', selected: 'has selected', holding: 'is holding', grabbed: 'has grabbed a copy of' } as const;
  const ind = fact.holding ? 'Ty is holding something up to the camera.'
    : fact.indicated ? `Ty ${how[fact.indicated.how]} object ${fact.indicated.number}${fact.indicated.name ? ` (${fact.indicated.name})` : ''}.` : 'Ty is not pointing at or holding any of them.';
  return `Ty's desk camera is on (the Desk Lab). Numbered objects on the desk: ${list}. ${ind}${afterLook ? ` ${AFTER_DESK_LOOK_LINE}` : ''}`;
}

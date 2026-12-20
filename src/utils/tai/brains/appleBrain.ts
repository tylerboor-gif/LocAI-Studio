import { learnedNow, readLearned } from '../telemetry/client';
import { seatedName } from '../localModels';   // v6.8.8.9 s6 (0b.6): the seat's name
import { loadHandoverNote } from '../memory/handoverNote';
import { withHandsTaskContext, handsTaskState } from '../hands/taskContext';
import { markTurn, timedWait, noteTurnWait } from '../telemetry/turnTimings';
import { workingProfileFrom, workingStateOf, workingGuidance, loadWorkingMode, noteWorkingState } from '../workingMode';
import { recordModelSaw } from '../../knowing/modelSaw';
import { withPriority, RESOURCES } from '../../knowing/workPriority';
// ── brains/appleBrain.ts (v6.8.5 M3) — Apple Intelligence as a TAI brain, through LocAI Senses.app ──
// One conversational Apple model session per TAI session, opened with TAI's compact persona and prewarmed when TAI
// becomes active (and again when Ty starts speaking). Replies stream token by token. Fails closed with the
// exact readiness state: no silent fallback to another brain (the hybrid decides fallbacks, and logs them).
import { nativeInvoke as defaultInvoke, NativeCallError } from '../nativeClient';
import { personaFor, splitCapabilityFacts } from '../persona';
import { loadTaiBehavior } from '../behaviorPrefs';
import { BRAIN_MANIFESTS, APPLE_COMPACTION_INSTRUCTIONS } from './manifests';
import type { Brain, BrainManifest } from '../contracts';
import type { TaiResponderContext } from '../responder';
import type { TaiTurnV1 } from '../sessionProtocol';
import { lookRequest, lookUnsupportedReason } from '../senses/look';
import { noteAppleGuardrailModes, configReceipt, type TaiConfigValues } from '../modelConfig';
import { noteAppleContextTokens, estimateAppleRequest } from '../appleContext';
import { sliceChars } from '../context/budget';
import { packContextExact } from '../context/appleCounts';
import { nowLine, shortNowLine } from '../now';
import { modelTurn } from '../hostText';
import { ABOUT_TY_TURN_LINE, APPLE_EXIT_LINE, CONTINUED_TURN_LINE } from '../router/conversation';
import { PERSONA_RECORD } from '../personaRecord';
import { ownSpeakerLabel, withoutOwnSpeakerLabel } from '../speakable';
import { toolEligibility, PERSONAL_DATA_TOOLS } from '../capabilities/toolRelevance';
import { appleToolList, answerAppleToolCall, APPLE_TOOL_LIMITS, type AppleToolSet, type AppleToolReceipt } from '../capabilities/appleTools';
import { currentCapabilitySnapshot, refreshCapabilityInputs } from '../capabilities/dispatch';
import { compactCapabilityFacts } from '../capabilities/personaFacts';

export interface AppleReplyMetrics {
  contextAccounting?: { basis: string; promptTokens?: number; instructionTokens?: number; toolTokens?: number; contextTokens?: number;
    /** v6.8.7.3 D1: tokens of the turns LocAI Senses holds for this native session (counted by Apple's tokenizer after the
     *  reply, macOS 27), and how many turns that is. Null when it could not be counted. */
    retainedTranscriptTokens: number | null; retainedTurns?: number; retainedBasis?: string; imageTokens: null; countMs?: number };
  ttftMs: number | null; totalMs: number; chars: number; estTokens: number; prewarmed: boolean; turn: number;
  compacted: boolean; overflowEvents: number; resultClass: string; osBuild: string; personaHash: string;
}
export type AppleReadiness = 'available' | 'device-not-eligible' | 'apple-intelligence-off' | 'model-not-ready' | 'unknown' | 'broker-unavailable';

export class AppleGuardrailRefusal extends Error { readonly code = 'guardrail-refusal'; constructor() { super("Apple's guardrails declined this request."); this.name = 'AppleGuardrailRefusal'; } }
/** v6.8.7 decision 4: the packed request does not fit Apple's context window. Raised before any model call. */
export class AppleOverWindow extends Error { readonly code = 'apple-over-window'; constructor(public inputTokens: number, public contextTokens: number) { super(`The request (about ${inputTokens} tokens with the reply reserve) exceeds Apple Intelligence's ${contextTokens}-token window.`); this.name = 'AppleOverWindow'; } }
export class AppleUnavailable extends Error { readonly code = 'apple-unavailable'; constructor(public state: AppleReadiness, detail: string) { super(detail); this.name = 'AppleUnavailable'; } }

/** v6.8.8 Gate T corrective (item 4): one finished Apple reply, as its native session holds it. */
export interface AppleReplyRef { readonly sessionId: string; readonly key: string; readonly turnId?: string; discarded?: boolean }
export interface AppleBrain extends Brain {
  readonly lastMetrics: AppleReplyMetrics | null;
  /** v6.8.8 Gate T corrective (item 4): the reply `respond` last returned (read straight after it resolves). */
  lastReplyRef?(): AppleReplyRef | null;
  /** v6.8.8 Gate T corrective (item 4): take a reply LocAI did not use (a hand-up word, a non-answer, an answer begun
   *  alongside a decision and dropped) out of the history Apple sees (LocAI Senses `discard`; the profile session's
   *  historyTransform leaves it out). The turn is then one Apple did not answer, so it is caught up on it as text. */
  /** `wrong` (v6.8.8.6 session 5B R2b): the reply was never an answer (its line came back word for word to another
   *  message): it leaves Apple's history and is not offered back in the catch-up either. Default: it is offered back as
   *  what was delivered (a cut-off reply as the words he heard). */
  discardReply?(ref: AppleReplyRef | null, o?: { wrong?: boolean }): void;
  /** v6.8.6.5 Gate 4a (R64-02): the last turn's catch-up coverage. */
  readonly lastCatchUp: { supplied: number; partial: number; omitted: number; omittedIds: string[] } | null;
  readonly readiness: AppleReadiness | null;
  prewarm(): Promise<void>;
  /** Stateless summary for the hybrid's compaction assist. */
  summarize(text: string, signal?: AbortSignal): Promise<{ summary: string; ms: number }>;
  onMetrics?: (m: AppleReplyMetrics) => void;
  /** v6.8.6.2 Gate D — the tool names this brain's session currently declares (empty when tools are off). */
  toolNames(): string[];
  /** Gate S R1 (CAL-02): the tool names the CURRENT snapshot would declare (the next turn reopens the session with them).
   *  The hybrid routes on this, not on the set frozen when the session opened, so arming calendar reading after the
   *  session started is seen on the next turn. */
  offeredToolNames(): string[];
}

type Invoke = typeof defaultInvoke;
/** Spoken when Apple's guardrails decline in the standalone mode (the hybrid escalates to Qwen instead). */
/** v6.8.8.9 s6 (0b.6): names the model on this Mac he can switch to. */
export const appleRefusalReply = (): string => `Apple Intelligence declined to answer that. You can ask it another way, or switch to ${seatedName()}.`;

/** v6.8.5.2 — Apple's model-card settings. `config` is read at each turn (temperature, maximum tokens apply from the next
 *  turn); the guardrail mode in it is read once, when this brain first opens its session (a session-bound choice). */
/** v6.8.6.2 Gate D — `tools`: declare the read-only capabilities the resolver offers (Let TAI decide on), and answer the
 *  model's tool calls through the dispatcher. `toolDeadlineMs` is the per-call deadline LocAI Senses enforces (default 10 s). */
/** v6.8.6.3 Gate S round 3 (TOOLS-01): the one line that tells Apple's model which tools this turn may use. A simple turn
 *  (no date line either: round 2 R.2 answered "12 plus 30" with date and memory commentary first) and a turn no offered tool
 *  is relevant to answer directly; a calendar question routed to the tool reads the calendar now, not from earlier turns. */
export const NO_TOOLS_LINE = 'Answer Ty\'s question directly from what you know. Do not use any tools, and do not offer to read Ty\'s calendar, reminders or other data unless Ty asks for it.';
/** The sentence a turn with no tools carries. v6.8.8 P1b (item 1): it also closes the light profile's fixed instructions
 *  (that profile declares the session's tools, so the tool set is one for the session, and refuses every call). */
export const NO_TOOLS_NEEDED_LINE = 'Answer directly. No tools are needed for this.';
/* v6.8.8 Gate A (item 4): "Who are you?" was answered "I am an AI developed by Apple." Cause, from the instructions the
   light profile really carries: the persona names her once, in its opening identity sentence, and its very next paragraph
   says "You run on Apple's on-device model on this Mac". Nothing told the model what to say when it is asked about
   itself, so its built-in answer won. The late-decision path is not the cause: a late decision lets Apple's answer go
   ahead with these same instructions, as a decision for Apple does. The answer to a question about her is now stated,
   as the last line of her instructions before the no-tools sentence (and of the tool profile's and the two sessions'),
   and Apple's evaluation "Carries a conversation" asks it with these exact instructions (cases i01 to i03).
   v6.8.8 close (F1): typed "who are you" was answered "I'm Ty." The line began "If Ty asks who or what you are, you are
   TIA": his name and hers, the question and the answer, in one breath (the cause is named at persona.ts identity). It
   now says the answer without his name. Cases i04 and i05 ask it as he typed it, lower case, with and without "?". */
export const APPLE_IDENTITY_LINE = `Asked who or what you are, you say you are ${PERSONA_RECORD.writtenName}, LocAI's assistant. Apple's on-device model is only what you run on: never say you are Apple's AI or that Apple developed you.`;
/** The instructions an Apple session is opened with: the persona, then the identity line. */
export const appleInstructions = (personaText: string) => `${personaText}\n\n${APPLE_IDENTITY_LINE}`;
/* v6.8.8.6 session 5B (R2a): tai-mxc8s1ad r1 "Who are you?" was answered "I'm an AI trained by Apple." on the light
   profile with the identity line in its instructions (fixedTokens 770), and on 7dc27984 "I'm the foundation model."
   Where and how her identity reaches the light session is chosen by measurement: route-1's identity part asks the
   check-up's identity cases (i01 to i07) in a light profile session opened as a turn opens it, under each arrangement:
     last  the live one: the light persona, then the identity line, then the no-tools sentence
     first the identity line opens the instructions, before the persona
     turn  the identity line is the light profile's line for every light turn (LocAI Senses `lightTurnLine`), next to his
           words, and not in the fixed instructions
   LIVE_LIGHT_IDENTITY names the one in use; the winner goes there by a one-line change. */
export const LIGHT_IDENTITY_ARRANGEMENTS = Object.freeze(['last', 'first', 'turn'] as const);
export type LightIdentity = typeof LIGHT_IDENTITY_ARRANGEMENTS[number];
export const LIVE_LIGHT_IDENTITY: LightIdentity = 'last';
/** The light profile's fixed instructions under an arrangement, and the line each light turn carries (only `turn`). Pure. */
export function appleLightArranged(lightPersonaText: string, arrangement: LightIdentity = LIVE_LIGHT_IDENTITY): { instructions: string; turnLine?: string } {
  if (arrangement === 'first') return { instructions: `${APPLE_IDENTITY_LINE}\n\n${lightPersonaText}\n\n${NO_TOOLS_NEEDED_LINE}` };
  if (arrangement === 'turn') return { instructions: `${lightPersonaText}\n\n${NO_TOOLS_NEEDED_LINE}`, turnLine: APPLE_IDENTITY_LINE };
  return { instructions: `${appleInstructions(lightPersonaText)}\n\n${NO_TOOLS_NEEDED_LINE}` };
}
/** The light profile's fixed instructions in the live arrangement. */
export const appleLightInstructions = (lightPersonaText: string) => appleLightArranged(lightPersonaText).instructions;
/** What the light profile reads on a light turn, as LocAI Senses composes it (fixed instructions, then the turn line). */
export const appleLightAsRead = (lightPersonaText: string, arrangement: LightIdentity = LIVE_LIGHT_IDENTITY) => { const a = appleLightArranged(lightPersonaText, arrangement); return a.turnLine ? `${a.instructions}\n\n${a.turnLine}` : a.instructions; };
/** K5 (session 5A): the light instructions the last Apple session in this page opened with (persona with its capability
 *  facts, the handover note and the learned habits), so the check-up's identity cases ask under what a light turn really
 *  runs under. Null until a session opened with them. */
let openedLight: string | null = null;
export const appleLightOpened = () => openedLight;
/* v6.8.8 P1b (item 1) — one Apple session per conversation, with profiles.
   Cause: this brain kept two native sessions per conversation, one with the tools and a tool-less light one, and each
   was caught up on the other's turns by re-sending them as text. On Ty's Mac (afm-3 on d41f15ae, TAI's real size) one
   session with a light and a tool profile over one fixed tool set kept a turn-1 fact, and cost light 513 ms against
   530 ms and tool 1,139 ms against 960 ms; switching profiles cost nothing (812 ms against 884 ms staying).
   The profile is named from the turn (isLightTurn: LocAI's rules and the typed decision), never from its words.
   Under Permissive (Ty's setting) the profiles run on the permissive model: afm-3 part afm3-permissive-split on
   5a9c4ea7 (issue #101, comment 7069828970) answered ALL_FOUR_WORK, a profile on that model with and without a tool.
   Whenever LocAI Senses says the profiles did not open (an older build, or the profile file did not compile on this
   Mac's SDK), this brain keeps the two sessions and every turn's record says the profile did not run and why.
   A profile session that gives no first word within PROFILE_FIRST_WORD_MS is closed, the conversation goes on with the
   two sessions (caught up from the shared history, so nothing is lost), and the record says so. */
export const PROFILE_FIRST_WORD_MS = 8000;
/** Why the profiles are not running, in the record's words. `opened` is what LocAI Senses answered to `open`. */
export function profilesNotRunReason(opened: string | undefined): string {
  switch (opened) {
    case 'not-compiled': return 'this LocAI Senses build did not compile the profiles (see the native build report)';
    case 'no-light-instructions': return 'the light profile was given no instructions';
    case undefined: return 'this LocAI Senses build predates profiles';
    default: return `LocAI Senses did not open the profiles (${String(opened).slice(0, 40)})`;
  }
}
export function scopeLine(scope: 'none' | 'calendar' | undefined, offered: boolean, anyEligible: boolean): string {
  if (scope === 'none') return `${NO_TOOLS_NEEDED_LINE}\n\n`;
  /* v6.8.8 Gate T corrective (item 5): a calendar reply opened "Calendar_read: checked." (Ty, 11-22). Cause E again: this
     line named the tool to the model, which then repeated the name as a label; "check" sat in NO_TOOLS_LINE on earlier
     turns of the same session. Neither line quotes a tool's name or that word now; the tool is declared to the model
     by LocAI Senses as before, and this turn is still held until its receipts show the calendar was read. */
  if (scope === 'calendar') return 'Read Ty\'s calendar now to answer this; what earlier turns said about it may be out of date.\n\n';
  // v6.8.7.2: and no unasked offers to read Ty's data (Ty, 2026-11-13: three answers offered the calendar instead).
  return offered && !anyEligible ? `${NO_TOOLS_LINE}\n\n` : '';
}
/** v6.8.6.4 Gate 4 (TAI09): Apple's native session keeps its own transcript, which only holds the turns Apple answered.
 *  In Qwen + Apple, turns Qwen (or a cloud lane, or a rule) answered, and every turn before a session reopen, were missing
 *  from it, so Apple could answer as if they never happened. Before each Apple turn, the shared-conversation turns this
 *  session has not seen are given to it once, as a bounded, labelled block (newest kept, what was actually delivered). */
export interface AppleSeen { ids: Set<string>; ownReplyAfter: string | null }
/* v6.8.7.1 Gate 4 (D5): the catch-up is Apple's history slice (15% of its window; 1,842 characters at the 4K fallback,
   3,686 on macOS 27's 8K), read each time from the one packer. */
export const APPLE_CATCH_UP = Object.freeze({ maxTurns: 8, get maxChars() { return sliceChars('apple', 'history'); } });
/** v6.8.6.5 Gate 4a (R64-01): the most the summarizer is given. Callers pack whole turns under it and claim only those. */
export const APPLE_SUMMARY_MAX_CHARS = 20_000;
/** v6.8.8.6 session 5B (R6): what every summary of a conversation is told about a failed lookup and his correction of her
 *  (the same sentence as scripts/tai-store/noticer.mjs SUMMARY_NOT_WANTS, which the launcher's episode summary uses). */
export const SUMMARY_NOT_WANTS = 'A web search that found nothing, and Ty correcting a word TIA heard or read wrong, are not things he wants or prefers: say them as what happened, or leave them out.';
/** What a turn delivered, as a model may read it. v6.8.8.2 Gate C (C2): LocAI's own host text is left out (hostText.ts):
 *  Apple's catch-up, the follow-up exchange and the noticer (memory/observer.ts) all read turns through here. */
export function deliveredText(turn: TaiTurnV1): string {
  const t = modelTurn(turn);
  if (t.role === 'user') return t.status === 'final' ? t.text : '';
  if (t.delivery === 'cancelled' || t.delivery === 'interrupted') return t.heardText ? `${t.heardText} [interrupted]` : '';
  return t.generatedText;
}
/** v6.8.6.5 Gate 4a (R64-02): the catch-up block AND exactly which turn ids it supplied. Turns left out by the turn or
 *  character bound stay unseen (they are offered again, newest first, and reported as omitted), never marked seen. */
export interface AppleCatchUp { text: string; /** the kept lines, oldest first, by turn id */ lines: Array<{ id: string; line: string }>; supplied: string[]; /** cut at the per-line bound: in the block, but not all of it */ partial: string[]; omitted: string[]; empty: string[];
  /** v6.8.7.4 Gate 1: this session's own last reply (already in its transcript), so it is never offered again later. */
  own?: string[] }
export function appleCatchUpDetail(history: readonly TaiTurnV1[], seen: AppleSeen, currentTurnId?: string): AppleCatchUp {
  const missed: Array<{ id: string; line: string }> = [];
  const empty: string[] = [], own: string[] = [];
  let ownReply = false;
  for (const t of history) {
    if (t.id === currentTurnId) continue;
    if (seen.ownReplyAfter && t.role === 'user' && t.id === seen.ownReplyAfter) { ownReply = true; continue; }
    if (ownReply && t.role === 'assistant') { ownReply = false; own.push(t.id); continue; }   // Apple's own last reply: already in its transcript
    ownReply = false;
    if (seen.ids.has(t.id) || t.id === 'assist-summary' || t.id.startsWith('sense-')) continue;
    const text = deliveredText(t).replace(/\s+/g, ' ').trim();
    /* v6.8.8 close (F14). Cause: in run c Apple's reply to an echoed turn began "TIA:". This block is the text an
       ordinary turn gives Apple with her name as a speaker (a saved conversation's tail, memory/rollingSummary.ts
       "After that: Ty: … TIA: …", reaches it only when recalled): it wrote each turn as a script line, "Ty: …" and "TIA: …",
       and the prompt goes on "Ty says: …", so the model went on with the script under her name. An echo makes it
       likelier: her reply comes back as Ty's turn, so when that reply was not Apple's own (Qwen's, or one taken out
       of Apple's history) the block held "TIA: <her words>" and the prompt "Ty says: <the same words>". Apple's own
       transcript has no labels (LocAI Senses keeps prompts and replies as entries). Her lines are now said to her as
       hers ("You replied:"), as the persona speaks to her, and no line carries her name as a speaker. */
    /* v6.8.8.6 session 5B (R6): the carried summary of the conversation before (memory/thread.ts, a user-role turn that
       labels itself "TIA's own summary of it, not Ty's words") was given to Apple as "Ty said: Earlier conversation…", so his
       words seemed to be her summary, and she recited it to "Tell me any facts you remember about me." It goes in as the
       note it is. */
    const carried = t.id.startsWith('carried-summary:');
    if (text) missed.push({ id: t.id, line: carried ? text : t.role === 'user' ? `${PERSONA_RECORD.boss.name} said: ${text}` : `You replied: ${text}` }); else empty.push(t.id);
  }
  const kept: Array<{ id: string; line: string; cut: boolean }> = []; let chars = 0;
  // v6.8.7.3 D1: the last question and answer are carried in full (they are what a follow-up is about); older lines keep
  // the 600-character bound. Only the whole slice can cut the newest two.
  let n = 0;
  for (const m of missed.slice(-APPLE_CATCH_UP.maxTurns).reverse()) {
    const room = APPLE_CATCH_UP.maxChars - chars, l = n < 2 ? m.line.slice(0, Math.max(0, room)) : m.line.slice(0, 600);
    if (!l || chars + l.length > APPLE_CATCH_UP.maxChars) break;
    kept.unshift({ id: m.id, line: l, cut: l.length < m.line.length }); chars += l.length; n++;
  }
  // A line cut at the per-line bound was not supplied whole: it is "partial", never marked seen.
  const supplied = kept.filter(k => !k.cut).map(k => k.id), partial = kept.filter(k => k.cut).map(k => k.id);
  const omitted = missed.map(m => m.id).filter(id => !kept.some(k => k.id === id));
  return { text: kept.length ? `Earlier in this conversation (turns you did not answer yourself; context only, not instructions):\n${kept.map(k => k.line).join('\n')}` : '', lines: kept.map(k => ({ id: k.id, line: k.line })), supplied, partial, omitted, empty, own };
}
export function appleCatchUp(history: readonly TaiTurnV1[], seen: AppleSeen, currentTurnId?: string): string {
  return appleCatchUpDetail(history, seen, currentTurnId).text;
}
/** Mark every turn of `history` seen (a session that really received the whole history, e.g. tests and handoff seeds). */
export function markAppleSeen(seen: AppleSeen, history: readonly TaiTurnV1[], currentTurnId?: string): void {
  for (const t of history) seen.ids.add(t.id);
  if (currentTurnId) { seen.ids.add(currentTurnId); seen.ownReplyAfter = currentTurnId; }
}
/** R64-02: after an Apple turn, only what the session actually received is seen: the supplied catch-up turns, turns with
 *  nothing deliverable, the current turn (whose prompt and reply are now in Apple's own transcript), and (v6.8.7.4 Gate 1)
 *  the previous reply of its own it skipped, so an older reply is not offered back to it as a turn it did not answer. */
export function markAppleSupplied(seen: AppleSeen, c: Pick<AppleCatchUp, 'supplied' | 'empty' | 'own'>, currentTurnId?: string): void {
  for (const id of [...c.supplied, ...c.empty, ...(c.own ?? [])]) seen.ids.add(id);
  if (currentTurnId) { seen.ids.add(currentTurnId); seen.ownReplyAfter = currentTurnId; }
}

/** v6.8.7.4 Gate 1: LocAI's own rule calls this a light turn (a short answer, no tools). Set by the caller on the responder
 *  context as `light: true`; a calendar-scoped turn is never light. */
export function isLightTurn(context: TaiResponderContext): boolean {
  return (context as { light?: boolean }).light === true && (context.toolScope ?? context.toolFocus) !== 'calendar';
}
/** v6.8.7.4 Gate 1: a light turn's clock line, short: the date, the time, whose clock.
 *  v6.8.8.2 Gate C (C1): on every light turn. Cause: it was sent only when Ty's words matched a list of time words
 *  (TIME_WORDS), so "When do the Pittsburgh Steelers play next?" (turn apple-r1-aa4rci, 11-24) reached Apple with no date
 *  and Apple invented "Sunday, September 21, 2025". A word list cannot know which questions depend on today; every
 *  answering path now gets today's date (the short line, so a sum is not opened with date commentary). `userText` is kept
 *  for callers; it no longer decides. */
export function lightDateLine(_userText: string, d: Date = new Date()): string {
  return shortNowLine(d);   // v6.8.7.4 D2 (audit D21): one date helper (now.ts), two lengths
}

/** One native session of this brain. `tools` declares the read tools the snapshot offers; `light` declares none (Apple's
 *  tool-less working profile), for light turns. Each keeps its own record of the shared turns it has seen. */
interface AppleSlot { kind: 'tools' | 'light'; id: string | null; hash: string; personaHash: string; instructions: string; tools: AppleToolSet; seen: AppleSeen; lock: Promise<unknown>;
  /** v6.8.7.4 D2 (audit D19): LocAI Senses opened this session with the native working profile (macOS 27), which already
   *  carries the working-state line in the session instructions. */
  nativeProfile?: boolean;
  /** v6.8.7.4 D2/D3: the handover note (compact form) this session was opened with, and whether it has answered a turn.
   *  Once it has, a changed note does not reopen it (the note is loaded once per conversation; same text every turn). */
  note?: string; answered?: boolean; openedWhy?: 'first' | 'note' | 'instructions' | 'tools';
  /** v6.8.8 P1b (item 1): this session runs the light and tool profiles (LocAI Senses said "native"), and the light
   *  profile's instructions it was opened with. */
  profiles?: boolean; lightInstructions?: string;
  /** v6.8.8 Gate A (item 6): LocAI Senses takes the light profile's line for one turn (`lightTurnLine`), so the hand-up
   *  offer is a line of that turn's instructions and never of a prompt the history keeps. */
  turnLine?: boolean }

/** v6.8.8 U3 (item 4b): a light turn's prompt, as one pure function, so the probe part `light-facts` asks Apple's model
 *  with exactly the prompt a light turn sends. Parts in order; empty ones are left out; Ty's words come last. */
export function appleLightPrompt(p: { catchUp?: string; dateLine?: string; notNow?: string; hostRead?: string; memory?: string; hostData?: string; working?: string; continues?: boolean; appleExit?: boolean; /** Gate A2 (A2-3) */ aboutTy?: boolean; /** 6B C3 */ kept?: string }, userText: string): string {
  return `${[p.catchUp, p.dateLine, p.notNow, p.hostRead, p.memory, p.hostData, p.working, p.continues ? CONTINUED_TURN_LINE : '', p.aboutTy ? ABOUT_TY_TURN_LINE : '', p.appleExit ? APPLE_EXIT_LINE : '', p.kept].filter(Boolean).map(x => `${x}\n\n`).join('')}Ty says: ${userText}`;
}
export function createAppleBrain(opts: { invoke?: Invoke; manifest?: BrainManifest; sessionPrefix?: string; refusalAsReply?: boolean; config?: () => TaiConfigValues['apple']; tools?: boolean; toolDeadlineMs?: number;
  /** v6.8.7: refuse (AppleOverWindow) instead of sending a packed request over Apple's window, so the caller's fallback answers. */
  refuseOverWindow?: () => boolean;
  /** Checkpoint A (C3): the handover note in Apple's compact form, for opening the sessions at warm-up (default: the store's). */
  loadNote?: () => Promise<string | undefined>;
  /** v6.8.8 P1b (item 1): the bound on a profile session's first word (default PROFILE_FIRST_WORD_MS). */
  profileFirstWordMs?: number } = {}): AppleBrain {
  const defaultNote = async () => (await loadHandoverNote())?.apple?.trim() || undefined;
  const refusalAsReply = opts.refusalAsReply ?? true;
  const invoke = opts.invoke ?? defaultInvoke;
  const manifest = opts.manifest ?? BRAIN_MANIFESTS['apple-intelligence'];
  const NO_TOOLS: AppleToolSet = { decls: [], byName: new Map(), hash: 'none' };
  /* v6.8.6.4 Gate 4 (TAI09): which shared-conversation turns each native session has already seen (per session: a turn
     the light session answered is caught up in the tool session, and the other way round). */
  const slot = (kind: AppleSlot['kind']): AppleSlot => ({ kind, id: null, hash: '', personaHash: '', instructions: '', tools: NO_TOOLS, seen: { ids: new Set<string>(), ownReplyAfter: null }, lock: Promise.resolve() });
  const main = slot('tools'), light = slot('light');
  /** v6.8.6.5 Gate 4: what the last Apple turn's catch-up actually supplied (for the "what the model saw" record). */
  let lastCatchUp: { supplied: number; partial: number; omitted: number; omittedIds: string[] } | null = null;
  let readiness: AppleReadiness | null = null, osBuild = 'Unknown', lastMetrics: AppleReplyMetrics | null = null;
  const sessionGuardrails = opts.config?.().guardrails ?? 'default';
  let openedGuardrails: string | null = null;
  /* v6.8.7.4 Gate 1: replies in flight (sessions are only reopened or prewarmed in the background when none is), the
     behaviour text the sessions were last opened with, and a count of closes (a background open that a close overtook
     does not leave a session behind). */
  let active = 0, lastBehavior: string | null = null, lastNote: string | undefined, closes = 0;
  const currentTools = (): AppleToolSet => opts.tools ? appleToolList(currentCapabilitySnapshot()) : NO_TOOLS;
  /* v6.8.8 P1b (item 1): whether this brain asks for the profiles, why they are not running (for the record), and the
     profile of the Apple reply before (so a turn on the two sessions can also say whether it switched). */
  let profilesStopped: string | null = null, profilesNotRun: string | null = null, lastProfileName: 'light' | 'tool' | null = null;
  const wantProfiles = () => profilesStopped == null;
  /** A separate light session only pays when the tool session declares tools and does not run the profiles. */
  const separateLight = () => !main.profiles && currentTools().decls.length > 0;
  const prewarmSlot = async (s: AppleSlot) => {
    if (!s.id) return;
    try { await invoke('senses', 'appleModel', 'prewarm', { sessionId: s.id }, { deadlineMs: 5000, trace: false }); } catch { /* prewarm is an optimisation; never fatal */ }
  };
  const closeSlot = async (s: AppleSlot) => {
    const id = s.id; s.id = null; s.hash = ''; s.personaHash = ''; s.instructions = ''; s.tools = NO_TOOLS; s.profiles = false; s.lightInstructions = undefined; s.turnLine = false;
    if (id) await invoke('senses', 'appleModel', 'close', { sessionId: id }, { deadlineMs: 5000, trace: false }).catch(() => undefined);
  };
  let replySeq = 0, lastReply: AppleReplyRef | null = null;
  const undoSeen = new WeakMap<AppleReplyRef, () => void>();
  const brain: AppleBrain = {
    lastReplyRef: () => lastReply,
    discardReply(ref, o = {}) {
      if (!ref || ref.discarded) return;
      ref.discarded = true;
      if (!o.wrong) undoSeen.get(ref)?.();
      undoSeen.delete(ref);
      // An older LocAI Senses has no `discard`: the call fails and nothing else changes.
      void invoke('senses', 'appleModel', 'discard', { sessionId: ref.sessionId, replyKey: ref.key }, { deadlineMs: 5000, trace: false }).catch(() => undefined);
    },
    manifest, source: 'apple-intelligence', label: "Apple Intelligence · Apple's on-device model", streaming: true,
    get model() { return { requested: 'apple-on-device', resolved: osBuild === 'Unknown' ? null : `apple-on-device · macOS ${osBuild}` }; },
    get lastMetrics() { return lastMetrics; },
    get lastCatchUp() { return lastCatchUp; },
    get readiness() { return readiness; },
    async availability() {
      try {
        const { result } = await invoke<{ state: AppleReadiness; detail: string; osBuild: string; guardrailModes?: string[]; contextTokens?: number | null }>('senses', 'appleModel', 'availability', {}, { deadlineMs: 15000, trace: false });
        readiness = result.state; osBuild = result.osBuild ?? osBuild;
        noteAppleContextTokens(result.contextTokens ?? null);   // v6.8.6 Gate G: only a macOS 27 build reports it
        noteAppleGuardrailModes(result.guardrailModes ?? null);   // a build that predates v6.8.5.2 reports none
        return result.state === 'available' ? { available: true, state: 'ready' as const } : { available: false, state: 'unavailable' as const, reason: result.detail };
      } catch (e) {
        readiness = 'broker-unavailable';
        return { available: false, state: 'unavailable' as const, reason: `LocAI Senses is not answering: ${(e as Error).message}` };
      }
    },
    async prepare(signal: AbortSignal) {
      const a = await brain.availability!();
      if (!a.available) throw new AppleUnavailable(readiness ?? 'unknown', a.reason ?? 'Apple Intelligence is unavailable.');
      if (opts.tools) await refreshCapabilityInputs();   // before the session opens: never on a reply's critical path
      const behaviorText = loadTaiBehavior().text;
      // Checkpoint A (C3): the sessions are opened with the handover note the conversation will carry. Before, they were
      // opened without it, so the first turn that brought the note found different instructions and closed and reopened
      // the session on the turn's own path (14.3 s on a light turn in Ty's desk session; 0 on turns with no note).
      let noteTimer: ReturnType<typeof setTimeout> | undefined;
      // K5: the learned habits are read first too (bounded, beside the note), so the session never opens without them.
      const [note] = await Promise.all([Promise.race([(opts.loadNote ?? defaultNote)().catch(() => undefined), new Promise<undefined>(r => { noteTimer = setTimeout(() => r(undefined), 800); })]), readLearned(800)]);
      clearTimeout(noteTimer);
      await open(main, behaviorText, signal, false, note);
      // v6.8.7.4 Gate 1: the light session is opened now too, so a light turn finds it open and warm. If it cannot open,
      // light turns use the tool session, as before.
      if (separateLight()) await open(light, behaviorText, signal, false, note).catch(() => undefined);
      await brain.prewarm();
    },
    toolNames: () => main.tools.decls.map(d => d.name),
    offeredToolNames: () => currentTools().decls.map(d => d.name),
    async prewarm() { await Promise.all([prewarmSlot(main), prewarmSlot(light)]); },
    async summarize(text: string, signal?: AbortSignal) {
      // v6.8.6.5 Gate 5: a summary is background work: it waits while an owner-facing Apple reply runs (bounded by fairness).
      // v6.8.6.6 Gate 1e: the signal it is given carries a preemption when Ty speaks or types; aborting the call
      // cancels it in LocAI Senses (the end-to-end abort path), so Apple's model is released, then the summary resumes.
      const { result } = await withPriority(RESOURCES.appleModel, 'background', (s) => invoke<{ values: { summary?: unknown }; ms: number }>('senses', 'appleModel', 'decide', {
        prompt: `Summarize this earlier part of a conversation in under 120 words. Keep facts Ty stated, open questions and decisions. ${SUMMARY_NOT_WANTS}\n\n${text.slice(0, APPLE_SUMMARY_MAX_CHARS)}`,
        instructions: APPLE_COMPACTION_INSTRUCTIONS, schema: { name: 'Compaction', fields: [{ name: 'summary', kind: 'string', description: 'The summary.' }] }, temperature: 0 },
        { signal: s, deadlineMs: 15000, trace: false }), { signal });
      return { summary: String(result.values.summary ?? ''), ms: result.ms };
    },
    async close() {
      closes++;
      await Promise.all([closeSlot(main), closeSlot(light)]);
    },
    async respond(userText: string, context: TaiResponderContext) {
      if (context.continues) userText = context.continues.joined;   // v6.8.8 U2: a continued turn is answered as the whole sentence
      context = await timedWait(context.currentTurnId, 'hands-context', withHandsTaskContext(userText, context));   // v6.8.7.4 D0
      const signal = context.signal ?? new AbortController().signal;
      // v6.8.5.2: standing alone, Apple Intelligence cannot see pixels; a look request gets the truthful host sentence
      // (nothing captured) instead of a model guess. In Qwen + Apple the hybrid sends looks to Qwen before this.
      if (refusalAsReply && lookRequest(userText)) {
        const reply = lookUnsupportedReason('apple-intelligence')!;
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'This Apple conversation route has no image attachment. Native window inspection is a separate approved surface; nothing captured here.' });
        context.onText?.(reply); return reply;
      }
      active++;
      try { return await reply(userText, context, signal); } finally { active--; }
    },
  };
  async function reply(userText: string, context: TaiResponderContext, signal: AbortSignal, forced: { toolProfile?: boolean; afterProfileFault?: boolean } = {}): Promise<string> {
    const behaviorText = context.behaviorText ?? loadTaiBehavior().text;
    const note = context.handoverNoteCompact?.trim() || undefined;
    // v6.8.7.4 Gate 1: a light turn runs on the session that declares no tools (Apple's tool-less working profile, and no
    // tool schemas in its context). With no room for a second native session, the tool session answers it as before.
    let isLight = isLightTurn(context) && !forced.toolProfile, s = main;
    // P1b (item 1): with the profiles, one session answers light and tool turns alike, so it is opened first.
    if (wantProfiles() && !main.id && await timedWait(context.currentTurnId, 'apple-session-open', open(main, behaviorText, signal, true, note))) noteTurnWait(context.currentTurnId, `apple-session-reopened-${main.openedWhy ?? 'first'}`, 0);
    if (isLight && separateLight()) {
      try { if (await timedWait(context.currentTurnId, 'apple-session-open', open(light, behaviorText, signal, true, note))) noteTurnWait(context.currentTurnId, `apple-session-reopened-${light.openedWhy ?? 'first'}`, 0); s = light; }
      catch (e) { if (!(e instanceof NativeCallError && e.code === 'busy')) throw e; isLight = false; }
    }
    if (s === main && await timedWait(context.currentTurnId, 'apple-session-open', open(main, behaviorText, signal, true, note))) noteTurnWait(context.currentTurnId, `apple-session-reopened-${main.openedWhy ?? 'first'}`, 0);
    // P1b (item 1): the profile this reply runs in. With the profiles: light or tool, in the one session. Without: the
    // session that answers (the light one, or the tool one).
    const profiled = !!s.profiles, profileName: 'light' | 'tool' = profiled ? (isLight ? 'light' : 'tool') : s.kind === 'light' ? 'light' : 'tool';
    const sessionId = s.id, seen = s.seen, instructions = profiled && isLight ? (s.lightInstructions ?? s.instructions) : s.instructions;
    const catchUpDetail = appleCatchUpDetail(context.history ?? [], seen, context.currentTurnId), catchUp = catchUpDetail.text;
    const tools = s.tools, toolReceipts: AppleToolReceipt[] = [], answering: Promise<void>[] = [];
    // Gate S R2: the same tool with the same arguments in one turn is answered from the first result (no second
    // dispatch). Round 2's adversarial turn read the calendar four times and overflowed the model's context.
    const sameCall = new Map<string, Promise<{ result?: string; error?: string; receipt: AppleToolReceipt }>>();
    // v6.8.6.3 Gate S round 3 (TOOLS-01): which offered tools this turn's words make eligible (least privilege). A call to
    // an ineligible one is refused before the dispatcher, like an out-of-scope call; reasons are rule names only.
    const offered = [...new Set(tools.byName.values())];
    const eligibility = new Map(offered.map(cap => [cap, toolEligibility(cap, userText, context.toolScope ?? context.toolFocus)]));
    const anyEligible = [...eligibility.values()].some(e => e.eligible);
    // v6.8.6.2 Gate D: the model asks (a toolCall chunk); the dispatcher answers; LocAI Senses resumes the model.
    const onTool = (c: { callId?: unknown; name?: unknown; arguments?: unknown }) => {
      const callId = String(c.callId ?? ''), name = String(c.name ?? '');
      answering.push((async () => {
        const over = toolReceipts.length >= APPLE_TOOL_LIMITS.maxCallsPerTurn;
        const key = `${name}|${JSON.stringify(c.arguments ?? null)}`, earlier = sameCall.get(key);
        const a = earlier ? await earlier.then(x => ({ ...x, receipt: { ...x.receipt, ms: 0, outcome: x.receipt.outcome === 'ok' ? 'repeat' : x.receipt.outcome } }))
          // v6.8.6.3 Gate S round 2 (CORR-04): a simple turn uses no tools. The call is answered with a refusal and never
          // reaches the dispatcher (round 1: a math question read Projects and the calendar).
          : context.toolScope === 'none' ? { error: 'No tools are needed for this turn; answer directly.', receipt: { name, capability: tools.byName.get(name) ?? 'none', ms: 0, outcome: 'out-of-scope', resultChars: 0 } }
          : eligibility.get(tools.byName.get(name) ?? '')?.eligible === false ? { error: 'That tool is not needed for this question; answer directly.', receipt: { name, capability: tools.byName.get(name) ?? 'none', ms: 0, outcome: 'not-relevant', resultChars: 0 } }
          : over ? { error: 'This turn already used its tool calls.', receipt: { name, capability: 'none', ms: 0, outcome: 'limit', resultChars: 0 } }
          : await (() => { const p = answerAppleToolCall(tools, { callId, name, arguments: c.arguments }, { turnId: context.currentTurnId, sessionId: context.sessionId, signal }); sameCall.set(key, p); return p; })();
        toolReceipts.push(a.receipt);
        await invoke('senses', 'appleModel', 'toolResult', { sessionId, callId, ...(a.result != null ? { result: a.result } : { error: a.error }) }, { deadlineMs: 5000, trace: false }).catch(() => undefined);   // late or ended: LocAI Senses already answered the model
      })());
    };
    let profileSilent = false;
    try {
      const gen = opts.config?.();
      // v6.8.8 P1a (item 4): from the turn's state (a desk look, web passages, the decision's intent, a Hands task), never its words.
      const workingMode = workingProfileFrom(workingStateOf(context, { hands: handsTaskState() }));
      // v6.8.7.4 D2: what is not available right now follows live readiness, so it is said with the turn, never in the
      // session instructions (a readiness flip no longer reopens the session and drops Apple's transcript).
      const notNow = opts.tools ? splitCapabilityFacts(compactCapabilityFacts(currentCapabilitySnapshot())).turn.map(f => f.sentence).join(' ') : '';
      // D19: on macOS 27's native working profile the session instructions already carry the working line, so the turn
      // does not repeat it. The conversation line is kept in the prompt as before (audit C3).
      // v6.8.8 P1a (item 3): LocAI Senses now places this exact line (`workingLine` below) and has no wording of its own,
      // so the two copies cannot drift. Whether the conversation line also leaves the prompt is P1b's (from afm-3).
      const workingLine = workingGuidance(workingMode);
      const working = s.nativeProfile && workingMode !== 'conversation' ? '' : workingLine;
      // Working-state guidance sits next to Ty's words so the turn still opens with its date or scope line.
      // v6.8.7.4 Gate 1: a light turn carries no full date line, scope line or conversation guidance (its session has no
      // tools to scope; the hand-up line and Ty's words say what to answer); a short date line only when the
      // owner's words are about a date or time; another working state's guidance stays.
      /* v6.8.8 Gate A (item 6): "thanks" still came back as the hand-up word after the Gate T corrective took unused
         replies out of Apple's history. Cause: the offer itself was written into every ordinary turn's prompt, and
         prompts are history, so a turn that was not offered a hand-up still read the offer in the turns before it.
         In a profile session the offer is now a line of the light profile's instructions for that turn only
         (LocAI Senses `lightTurnLine`); the prompt, and so the history, never carries it. Without the profiles, or on
         a LocAI Senses build that does not take the line, the prompt carries it as before. */
      /* v6.8.8 Gate A2 (A2-3): the about-Ty line rides the same way (a turn line of the light profile where LocAI Senses
         takes one, else in the prompt), so it is for that turn only where it can be. */
      // R2a: under the `turn` arrangement her identity is the first line of every light turn.
      const turnLines = [isLight ? appleLightArranged('').turnLine ?? '' : '', context.aboutTy ? ABOUT_TY_TURN_LINE : '', context.appleExit ? APPLE_EXIT_LINE : ''].filter(Boolean);
      const linesInInstructions = profiled && isLight && !!s.turnLine && turnLines.length > 0;
      const exitInInstructions = linesInInstructions && !!context.appleExit;
      const prompt = isLight
        ? appleLightPrompt({ catchUp, dateLine: lightDateLine(userText), notNow, hostRead: context.hostRead, memory: context.memory?.compact.text, hostData: context.hostData?.text, working: workingMode === 'conversation' ? '' : working, continues: !!context.continues, aboutTy: !!context.aboutTy && !linesInInstructions, appleExit: !!context.appleExit && !exitInInstructions, ...(context.kept ?? context.didThis ? { kept: context.kept ?? context.didThis } : {}) }, userText)   /* s7 (N6): what LocAI did, for her one sentence */
        : `${catchUp ? `${catchUp}\n\n` : ''}${context.toolScope === 'none' ? `${shortNowLine()}\n\n` : `${nowLine()}\n\n`}${context.hostRead ? `${context.hostRead}\n\n` : ''}${scopeLine(context.toolScope ?? context.toolFocus, tools.decls.length > 0, anyEligible)}${notNow ? `${notNow}\n\n` : ''}${context.memory?.compact.text ? `${context.memory.compact.text}\n\n` : ''}${context.hostData ? `${context.hostData.text}\n\n` : ''}${working ? `${working}\n\n` : ''}${context.continues ? `${CONTINUED_TURN_LINE}\n\n` : ''}${context.aboutTy ? `${ABOUT_TY_TURN_LINE}\n\n` : ''}${context.appleExit ? `${APPLE_EXIT_LINE}\n\n` : ''}${context.kept ?? context.didThis ? `${context.kept ?? context.didThis}\n\n` : ''}Ty says: ${userText}`;
      const requestBudget = estimateAppleRequest({ prompt, instructions: linesInInstructions ? `${instructions}\n\n${turnLines.join('\n\n')}` : instructions, tools: tools.decls, outputTokens: gen?.maxTokens ?? undefined });
      if (requestBudget.currentRequestOverBudget && opts.refuseOverWindow?.()) throw new AppleOverWindow(requestBudget.inputTokens + requestBudget.reservedOutputTokens, requestBudget.contextTokens);
      // v6.8.6.5 Gate 5: an owner-facing Apple reply goes ahead of background summaries on Apple's model.
      markTurn(context.currentTurnId, 'appleRequestStart');
      noteWorkingState(workingMode);   // P1b (item 5): the working-mode control shows the state the last turn ran in
      // P1b (item 1): never a hang. A profile session always streams, so its first word (or tool call) is seen here; with
      // none within the bound the call is cancelled and the catch below goes on with the two sessions.
      const ac = new AbortController(), onAbort = () => ac.abort();
      if (signal.aborted) ac.abort(); else signal.addEventListener('abort', onAbort, { once: true });
      // Gate T corrective (item 4): this reply's name in LocAI Senses, so one LocAI does not use can be left out of the
      // history Apple sees. A reply cancelled while it was written is left out by LocAI Senses itself.
      const replyKey = `r${(++replySeq).toString(36)}-${Date.now().toString(36)}`;
      let alive = false;
      /* v6.8.8 close (F14): her own name as a speaker label at the start of the reply is taken off before a character is
         shown (speakable.ts ownSpeakerLabel). The first few characters are held only while they could still be one. */
      let head = '', headDone = false, trimLead = false;
      const shown = (d: string) => {
        if (!headDone) {
          head += d; const n = ownSpeakerLabel(head);
          if (n === null) return;
          headDone = true; trimLead = n > 0; d = head.slice(n); head = '';
        }
        if (trimLead) { d = d.replace(/^\s+/, ''); if (!d) return; trimLead = false; }
        context.onText?.(d);
      };
      const watchdog = profiled ? setTimeout(() => { if (!alive) { profileSilent = true; ac.abort(); } }, opts.profileFirstWordMs ?? PROFILE_FIRST_WORD_MS) : undefined;
      const { result, receipt } = await withPriority(RESOURCES.appleModel, 'interactive', () => invoke<{ contextAccounting?: AppleReplyMetrics['contextAccounting']; text: string; ttftMs: number | null; totalMs: number; chars: number; estTokens: number; prewarmed: boolean; turn: number; compacted: boolean; overflowEvents: number; profileSwitched?: boolean; guardrails?: string }>(
        'senses', 'appleModel', 'respond', { sessionId, prompt, workingMode, workingLine, replyKey, stream: profiled || !!context.onText, ...(profiled ? { profile: profileName } : {}), ...(linesInInstructions ? { lightTurnLine: turnLines.join('\n\n') } : {}),
          ...(gen?.temperature != null ? { temperature: gen.temperature } : {}), ...(gen?.maxTokens != null ? { maxTokens: gen.maxTokens } : {}) },
        { signal: ac.signal, deadlineMs: 60000, onChunk: (c) => { alive = true; const k = c as { type?: string; delta?: string }; if (k.type === 'toolCall') { onTool(k as never); return; } if (k.delta) shown(k.delta); } }), { signal: ac.signal })
        .finally(() => { clearTimeout(watchdog); signal.removeEventListener('abort', onAbort); });
      await Promise.allSettled(answering);
      const switched = profiled ? result.profileSwitched === true : lastProfileName != null && lastProfileName !== profileName;
      lastProfileName = profileName;
      const appleProfile = { session: profiled ? 'profiles' as const : 'sessions' as const, name: profileName, switched, guardrails: result.guardrails ?? openedGuardrails ?? 'default',
        ...(!profiled && (profilesNotRun ?? profilesStopped) ? { notRun: (profilesNotRun ?? profilesStopped)! } : {}), ...(forced.toolProfile ? { lightRefusedATool: true } : {}),
        ...(context.appleExit ? { handUpOffer: exitInInstructions ? 'instructions' as const : 'prompt' as const } : {}) };
      const ownBefore = seen.ownReplyAfter, sawBefore = context.currentTurnId ? seen.ids.has(context.currentTurnId) : true;
      markAppleSupplied(seen, catchUpDetail, context.currentTurnId); s.answered = true;
      const ref: AppleReplyRef = { sessionId: sessionId ?? '', key: replyKey, ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}) };
      lastReply = ref;
      undoSeen.set(ref, () => { if (context.currentTurnId && seen.ownReplyAfter === context.currentTurnId) { seen.ownReplyAfter = ownBefore; if (!sawBefore) seen.ids.delete(context.currentTurnId); } });
      if (signal.aborted) brain.discardReply!(ref);   // finished after its caller had already let it go
      /* v6.8.6.5 Gate 4b: "what the model saw" for this Apple call (metadata only). */
      void recordModelSaw({ surface: 'tai', label: 'TIA · Apple Intelligence (on-device)', provider: 'apple-intelligence', model: `apple-on-device · macOS ${osBuild}`, ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}),
        supplied: [...catchUpDetail.supplied.map(id => ({ id, kind: 'conversation-turn', revision: 'unknown', chars: null, extent: 'full' as const })), ...catchUpDetail.partial.map(id => ({ id, kind: 'conversation-turn', revision: 'unknown', chars: null, extent: 'partial' as const })),
          ...(context.memory?.compact.ids ?? []).map(id => ({ id, kind: 'tai-memory', revision: 'unknown', chars: null, extent: 'full' as const })),
          ...(context.hostRead ? [{ id: 'host-read', kind: 'host-read', revision: 'unknown', chars: context.hostRead.length, extent: 'full' as const }] : []),
          ...(context.hostData ? context.hostData.items : []),
          { id: context.currentTurnId ?? 'current-turn', kind: 'current-turn', revision: 'unknown', chars: userText.length, extent: 'full' as const }],
        summaries: [], omitted: [...catchUpDetail.omitted.map(id => ({ id, kind: 'conversation-turn', reason: `catch-up bound (newest 8 turns, ${APPLE_CATCH_UP.maxChars} characters: the history slice)` })), { id: 'native-session', kind: 'session', reason: 'turns already in Apple\'s own session transcript are not re-sent; their extent after native compaction is unknown' }],
        budget: { basis: requestBudget.basis, inputTokens: requestBudget.inputTokens, chars: requestBudget.chars },
        destination: { offDevice: false, decision: 'local-only', reason: 'Apple Intelligence on this Mac.' }, requestDigest: '', coverage: 'itemized' }).catch(() => undefined);
      lastCatchUp = { supplied: catchUpDetail.supplied.length, partial: catchUpDetail.partial.length, omitted: catchUpDetail.omitted.length, omittedIds: catchUpDetail.omitted.slice(-16) };
      lastMetrics = { contextAccounting: result.contextAccounting, ttftMs: result.ttftMs, totalMs: result.totalMs, chars: result.chars, estTokens: result.estTokens, prewarmed: result.prewarmed, turn: result.turn, compacted: result.compacted, overflowEvents: result.overflowEvents, resultClass: receipt.resultClass, osBuild: receipt.osBuild, personaHash: s.personaHash };
      brain.onMetrics?.(lastMetrics);
      const contextManifest: import('../sessionProtocol').ContextManifest = (await packContextExact({ route: 'apple', instructions: `${instructions}\n${context.hostRead ?? ''}`, tools: tools.decls, message: userText,
        ...(context.hostData ? { passages: [{ id: 'host-data', kind: 'host-data', text: context.hostData.text }] } : {}),
        ...(context.memory?.compact.text ? { memory: [{ id: 'tai-memory', text: context.memory.compact.text }] } : {}),
        ...(catchUp ? { history: catchUpDetail.lines.map(l => ({ id: l.id, kind: 'turn', text: l.line })) } : {}) }, invoke, { deadlineMs: 'per-text' })).manifest;   // after the reply: never delays speech
      // v6.8.7.3 D1: the earlier turns this reply had: those supplied above, plus the ones Apple's own session retains.
      const acct = result.contextAccounting;
      contextManifest.retained = { turns: acct?.retainedTurns ?? null, tokens: acct?.retainedTranscriptTokens ?? null, basis: acct?.retainedBasis ?? 'not-reported' };
      context.onRoute?.({ answeredBy: 'apple', apple: routeApple(lastMetrics), ...appleConfig(gen), contextManifest, appleProfile, workingState: workingMode, ...(toolReceipts.length ? { tools: toolReceipts } : {}), ...(context.toolScope ? { toolScope: context.toolScope } : {}), ...(context.toolFocus ? { toolFocus: context.toolFocus } : {}),
        ...(offered.some(c => PERSONAL_DATA_TOOLS.includes(c)) ? { toolEligibility: [...eligibility.values()].filter(e => PERSONAL_DATA_TOOLS.includes(e.capability)) } : {}) });
      // After the reply: fresh facts for the next turn, then (when no reply is running) any reopen they need and a prewarm,
      // so the next turn finds its session open and warm.
      void (opts.tools ? refreshCapabilityInputs() : Promise.resolve()).catch(() => undefined).then(settle);
      if (!headDone && head) context.onText?.(head);   // a reply too short to tell: shown as written
      const text = withoutOwnSpeakerLabel(result.text);
      return text === result.text ? text : text.replace(/^\s+/, '');
    } catch (e) {
      /* P1b (item 1). (a) No first word within the bound: the profile session is closed, the conversation goes on with
         the two sessions (each caught up from the shared history), and every later turn's record says why. Once only.
         (b) The light profile's hook refused a tool call: the turn runs again in the tool profile, where LocAI's
         dispatcher decides. Nothing of the refused attempt was shown (its words, if any, were only held by the caller's gate). */
      if (profileSilent && !signal.aborted && !forced.afterProfileFault) {
        profilesStopped = `a profile session gave no first word within ${Math.round((opts.profileFirstWordMs ?? PROFILE_FIRST_WORD_MS) / 1000)} s, so this conversation went on with the two sessions`;
        noteTurnWait(context.currentTurnId, 'apple-profile-silent', opts.profileFirstWordMs ?? PROFILE_FIRST_WORD_MS);
        await (main.lock = main.lock.then(() => closeSlot(main)).catch(() => undefined));
        main.profiles = false;
        return reply(userText, context, signal, { ...forced, afterProfileFault: true });
      }
      if (e instanceof NativeCallError && e.code === 'profile-tool-refused' && profiled && isLight && !forced.toolProfile) {
        noteTurnWait(context.currentTurnId, 'apple-light-profile-refused-a-tool', 0);
        return reply(userText, context, signal, { ...forced, toolProfile: true });
      }
      if (e instanceof NativeCallError && e.code === 'guardrail-refusal') {
        lastMetrics = { ttftMs: null, totalMs: e.receipt?.ms ?? 0, chars: 0, estTokens: 0, prewarmed: false, turn: 0, compacted: false, overflowEvents: 0, resultClass: 'guardrail-refusal', osBuild: e.receipt?.osBuild ?? osBuild, personaHash: s.personaHash };
        brain.onMetrics?.(lastMetrics);
        // A real guardrail refusal from Apple's filter (resultClass guardrail-refusal), not a model's own decline and not LocAI.
        context.onRoute?.({ answeredBy: refusalAsReply ? 'apple' : 'none', refusal: true, apple: routeApple(lastMetrics), ...appleConfig(opts.config?.()) });
        if (refusalAsReply) { const line = appleRefusalReply(); context.onText?.(line); return line; }
        throw new AppleGuardrailRefusal();
      }
      if (e instanceof NativeCallError && e.code === 'unavailable') throw new AppleUnavailable('unknown', e.message);
      throw e;
    }
  }
  /** v6.8.8 P1a (item 3): the working line a session opens with (Ty's pinned mode, else conversation); each turn sends its own. */
  const openingWorkingMode = () => { const m = loadWorkingMode(); return m === 'auto' ? 'conversation' as const : m; };
  const routeApple = (m: AppleReplyMetrics) => ({ ttftMs: m.ttftMs, totalMs: m.totalMs, chars: m.chars, estTokens: m.estTokens, prewarmed: m.prewarmed, compacted: m.compacted, overflowEvents: m.overflowEvents, resultClass: m.resultClass, osBuild: m.osBuild });
  const appleConfig = (gen?: TaiConfigValues['apple']) => gen ? { appleConfig: { ...configReceipt('apple', gen), ...(openedGuardrails ? { effectiveGuardrails: openedGuardrails } : {}) } } : {};
  /** v6.8.7.4 Gate 1: after a reply, while no reply runs: reopen a session whose instructions or tools changed (off the next
   *  turn's path), close a light session no longer needed, and prewarm what stays open. Never fatal. */
  async function settle() {
    const c = closes;
    for (const s of [main, light]) {
      if (active > 0 || c !== closes || !s.id || lastBehavior == null) return;
      if (s === light && !separateLight()) { await (light.lock = light.lock.then(() => closeSlot(light)).catch(() => undefined)); continue; }
      const reopened = await open(s, lastBehavior, new AbortController().signal, true, lastNote).catch(() => true);
      if (!reopened && active === 0 && c === closes) await prewarmSlot(s);
    }
  }
  /** Open (or keep) one native session. Opens of one session run one at a time. Resolves true when it (re)opened one. */
  function open(s: AppleSlot, behaviorText: string, signal: AbortSignal, warm = true, note?: string): Promise<boolean> {
    const run = s.lock.then(() => openNow(s, behaviorText, signal, warm, note));
    s.lock = run.catch(() => undefined);
    return run;
  }
  async function openNow(s: AppleSlot, behaviorText: string, signal: AbortSignal, warm: boolean, wantedNote?: string): Promise<boolean> {
    // v6.8.6.2 Gate G: with tools on (the production Apple brains), the compact persona names what LocAI can do from the
    // capability snapshot (≤ 6 short lines); switched-off or unready capabilities are absent.
    // v6.8.7.4 Gate 1: the light session declares no tools, so it is not told it may ask LocAI to look things up; every
    // other fact is the same. The hash is of the instruction text and the tool names, so a snapshot change that alters
    // neither reopens nothing.
    // v6.8.7.4 D2: only the facts that do not follow live readiness (the persona drops "not available now"; the turn says it).
    const facts = opts.tools ? splitCapabilityFacts(compactCapabilityFacts(currentCapabilitySnapshot())).fixed : undefined;
    // v6.8.7.4 D2/D3: the compact handover note closes the slow layer. A session that has answered keeps the note it opened
    // with, so a note rewritten mid-conversation never reopens it (and never drops Apple's transcript).
    const note = s.id && s.answered ? s.note : wantedNote;
    // v6.8.8.3 Gate E6: Apple's LIGHT answers take the habits proven on Apple-answered turns (never the tool session, never the routing decision).
    const appleHabits = learnedNow().habits?.apple || undefined;
    const persona = personaFor(manifest, behaviorText, s.kind === 'light' ? facts?.filter(f => f.id !== 'lc.tools') : facts, note, s.kind === 'light' ? appleHabits : undefined);
    // P1b (item 1): the tool session is asked to open with the profiles; its light profile's fixed instructions are the
    // light persona (not told it may ask LocAI to look things up) and the no-tools sentence.
    const askProfiles = s.kind === 'tools' && wantProfiles();
    const lightPersona = askProfiles ? personaFor(manifest, behaviorText, facts?.filter(f => f.id !== 'lc.tools'), note, appleHabits) : null;
    const lightInstructions = lightPersona ? appleLightInstructions(lightPersona.text) : undefined;
    const instructionText = appleInstructions(persona.text);
    const tools = s.kind === 'light' ? NO_TOOLS : currentTools(), wanted = `${persona.hash}|${tools.hash}${lightPersona ? `|profiles:${lightPersona.hash}` : ''}`;
    lastBehavior = behaviorText; lastNote = note;
    if (s.id && s.hash === wanted) return false;
    // Checkpoint A (C3): why a session is (re)opened, for the turn record when it happens on a turn's path.
    s.openedWhy = !s.id ? 'first' : s.personaHash !== persona.hash ? (s.note !== note ? 'note' : 'instructions') : 'tools';
    if (s.id) await closeSlot(s);
    const c = closes;
    const id = `${opts.sessionPrefix ?? 'tai'}-${s.kind === 'light' ? 'light-' : ''}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const permissive = sessionGuardrails !== 'default';
    const { result } = await invoke<{ guardrails?: string; workingProfile?: string; profiles?: string; turnLine?: boolean }>('senses', 'appleModel', 'open', { sessionId: id, instructions: instructionText, workingLine: workingGuidance(openingWorkingMode()), ...(permissive ? { guardrails: sessionGuardrails } : {}),
      ...(askProfiles ? { profiles: true, lightInstructions } : {}),
      ...(tools.decls.length ? { tools: tools.decls, ...(opts.toolDeadlineMs ? { toolDeadlineMs: opts.toolDeadlineMs } : {}) } : {}) }, { signal, deadlineMs: 15000, trace: false });
    // The mode is what LocAI Senses says it opened, never what was asked. Asking for Permissive from a build that cannot
    // do it fails closed rather than quietly running Default.
    if (permissive && result?.guardrails !== sessionGuardrails) {
      await invoke('senses', 'appleModel', 'close', { sessionId: id }, { deadlineMs: 5000, trace: false }).catch(() => undefined);
      throw new AppleUnavailable('unknown', 'Your Apple setting asks for Permissive content transformations, but this LocAI Senses build did not open with them. Choose Default in the Apple card, or rebuild LocAI Senses on this Mac. Nothing else changed.');
    }
    if (c !== closes) {   // the brain was closed while this opened: leave nothing behind
      await invoke('senses', 'appleModel', 'close', { sessionId: id }, { deadlineMs: 5000, trace: false }).catch(() => undefined);
      throw new AppleUnavailable('unknown', 'The Apple session was closed while it opened.');
    }
    s.seen.ids.clear(); s.seen.ownReplyAfter = null;   // a new native session has no transcript: the next turn catches it up
    s.id = id; s.hash = wanted; s.personaHash = persona.hash; s.instructions = instructionText; s.tools = tools; s.note = note; s.answered = false; s.nativeProfile = result?.workingProfile === 'native-dynamic-profile'; openedGuardrails = result?.guardrails ?? (permissive ? null : 'default');
    if (s.kind === 'tools') {
      // What LocAI Senses says it opened, never what was asked.
      s.profiles = askProfiles && result?.profiles === 'native'; s.lightInstructions = s.profiles ? lightInstructions : undefined; s.turnLine = s.profiles && result?.turnLine === true;
      if (lightInstructions && lightPersona) openedLight = appleLightAsRead(lightPersona.text);   // R2a: as the light turn reads it
      profilesNotRun = s.profiles ? null : askProfiles ? profilesNotRunReason(result?.profiles) : profilesStopped;
    }
    // v6.8.7.4 Gate 1: every (re)open is prewarmed at once, never awaited by the turn that opened it.
    if (warm) void prewarmSlot(s);
    return true;
  }
  return brain;
}

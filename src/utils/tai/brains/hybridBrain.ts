// ── brains/hybridBrain.ts (v6.8.5 M3/M5) — "Qwen + Apple Intelligence", the default local option ──
// Router-driven: the router (M5) decides each turn who answers. Apple's model answers fast-lane turns directly;
// everything else goes to Qwen. If Apple declines (guardrail) or becomes unavailable, the turn escalates to Qwen
// and that escalation is recorded, never silent. Qwen is kept warm while this option is selected.
//
// v6.8.8 P1b (item 3) — every turn's judgement comes from the typed decision, never from word lists. With the
// conversation routing active (Automatic, on a Mac that reports Apple's window):
//   · a turn one of LocAI's own rules owns (a look, a file search, a calendar turn, small talk, a sum, a conversion, a
//     definition) takes no decision, as before;
//   · every other turn takes ONE typed decision, used once by everything that needs it (the desk look, the Hub, fresh
//     information, who answers). While it is taken, the brain most likely to answer starts alongside, unheard, chosen
//     from the conversation's state: Qwen when he (or the cloud) answered the turn before and so holds the thread,
//     otherwise Apple's light answer. The start is kept only if the decision names that brain; otherwise it ends unheard;
//   · Apple's first words are held for the decision at most DECISION_HOLD_MS; Qwen's head start waits for it;
//   · needs_fresh_information sends the turn to LocAI's own web lookup;
//   · after a turn Qwen answered, the thread stays with Qwen when the conversation's state says so (the words continue
//     the turn before, the reply before was cut short, or it asked Ty something); otherwise the decision says who answers.
// Cause: the pre-screen (QUESTION_WORD, SPECIALIST, a 12-word length rule) and the follow-up rule (FRESH_WORDS,
// followUpKind) were trigger-word lists, and in the default arrangement a turn they did not flag went to Apple with no
// decision at all. On Ty's 11-21 transcripts a current follow-up was never looked up, and Apple answers multi-step
// arithmetic wrong every time without handing it up (afm-3 on d41f15ae).
//
// v6.8.8 U2 — a turn that continues the one before it (responder.ts `continues`) is judged, routed and answered as the
// joined sentence.
import { hybridLabel } from './deepBrainNames';   // v6.8.8.9 s5 (0.3)
import { errandHooks, type ErrandHooks } from '../errands/errand';
import { errandMissed, takeErrandArmed } from '../errands/armed';
import { takeDeepPick, askedBrainOf, armCloudPro, askWhatLine, type DeepPick } from './deepChoice';
import { aboutHimRecall } from '../memory/withMemory';
import { markTurn, timedWait } from '../telemetry/turnTimings';
import { noteTurnPath, noteTurnDoing, whileTurnDoing } from '../floor/turnFloor';
import { registerEarlyWork, takeEarly } from '../floor/earlyStart';
import { loadQwenHeadStart } from '../localBrain';
import { deskTurnIsMine } from '../senses/withDesk';
import { noteRollingSummary } from '../memory/rollingSummary';
import { sayHold, type appleHoldWriter } from '../floor/holdLine';
import { asTurnJob, busyLine, JobBusy } from '../jobs/inTurn';
import { deskSense, deskPreScreen, deskFactLine, type DeskSense } from '../senses/deskSense';
import type { Brain } from '../contracts';
import { seatPhraser, type DonePhraser } from '../mac/herWords';   // v6.8.8.9 s7 (Gate N)
import type { FreshLookupOutcome, TaiResponder, TaiResponderContext } from '../responder';
import { noteRecall } from '../memory/usage';
import { keepThisTurn, takeJustKept } from '../memory/keepTold';
import { workingStateOf } from '../workingMode';
import type { TaiTurnV1 } from '../sessionProtocol';
import { unheardRest } from '../resumeReply';
import { BRAIN_MANIFESTS } from './manifests';
import { AppleGuardrailRefusal, AppleOverWindow, AppleUnavailable, APPLE_SUMMARY_MAX_CHARS, deliveredText, type AppleBrain, type AppleReplyRef } from './appleBrain';
import { boundedExchange, keepAsked, turnArrangement, deepToolsOn, deepSeatNow, arrangementHeld, type DecisionExchange } from '../router/intents';
import { COMPACTION_FROM_CHARS, compactsFrom, historyBudgetCharsFor, type BudgetRoute } from '../context/budget';   // v6.8.8.11 s3 (Gate B)
import { writerAsked } from '../browser/queryWriter';
import { runReadCommands } from '../mac/commands';
import { noteLookOnTurn } from '../capabilities/actionState';
import { openWaiting, waitingLine, waitingLabel } from '../delivery/waiting';
import { saveThis, type SaveThis } from '../save/saveThis';
import { localBrainChoice, conversationRoutingActive, type LocalBrainPolicy } from '../localBrain';
import { deterministicIntent, readCommandsFirst, prewarmCommandRead, registerEarlyCommandGate } from '../router/router';
import { commandReadNow, lastMediaAppOf, lastMediaDidOf, answersHerQuestion } from '../router/commandRead';
import { tier0Reflex } from '../router/tier0Reflex';   // v6.9.1 s1 (Gate C)
import { playerInUse } from '../mac/commands';
import { documentHeld } from '../documents/inPlay';   // v6.8.8.10 s1 (0.1)
import { followsQwen, staysWithThread, completeRequest, clarifyingReply, endsAsking, createReplyGate, nonAnswer, sameLine, earlierLinesFor, DECISION_HOLD_MS, LATE_DECISION_CAP_MS, type NonAnswer, type RoutingArrangement } from '../router/conversation';
import type { HybridSenses, SenseTurn } from '../senses/senseContext';
import { lookFor, lookRequest, lookClarifying } from '../senses/look';
import { lookChoiceOwnsTurn } from '../senses/lookDirect';
import { aboutOpenDocument, fileSearchRequest } from '../senses/spotlight';
import { calendarReadRequest, calendarChangeRequest, calendarReplyContradicts, calendarToolRequest } from '../senses/calendarRange';
import { hostReadCalendar, answerFromHostRead, HOST_READ_FAILED } from '../senses/hostFirst';
import { effectiveRestrictions, sourceMarks } from '../sourcePolicy';
import { hubSense, type HubFact, type HubSense } from '../controls/seam';
import { modelTurn } from '../hostText';

export type AnsweredBy = 'apple' | 'qwen' | 'apple-then-qwen' | 'cloud' | 'none';
export type RouteTier = 'rules' | 'apple-model' | 'keyword-fallback';
export interface RouteDecision {
  /** v6.8.8.7 s4 (H5, C5): his Mac command, read on device beside the decision (router/commandRead.ts), and how it was read. */
  command?: import('../mac/macCommand').MacCommand; commandRead?: import('../router/commandRead').CommandReadArrangement;
  /** v6.8.8.7 s5 (F6): a second Mac command in the same message, in his order. */ commandThen?: import('../mac/macCommand').MacCommand;
  /** v6.8.8.8 s4 (R4): what the read named and could not make a command of, for the deep brain the turn goes on to. */ commandTried?: string;
  /** v6.8.8.7 s5 (F4): the turn facts read this turn as his answer to the question an errand is waiting on. */ answersErrand?: true;
  decisionId: string;
  answer: 'apple' | 'qwen';
  tier: RouteTier;
  reason: string;
  intent?: string;
  routeMs?: number;
  /** Corrective round 2 (R6): the model's own time inside the typed decision (the rest of `routeMs` is the call reaching it). */
  decideMs?: number;
  /** v6.8.8.4 B7: the turn facts call beside the decision (request, continues_topic), its own time. */
  factsMs?: number;
  fastLaneOk?: boolean;
  needsFreshInformation?: boolean;
  reasoningDepth?: 'light' | 'moderate' | 'deep';
  needsFrontier?: boolean;
  /** v6.8.8 Gate A2 (A2-3): the decision's about_ty field: the question is about Ty himself or something of his. */
  aboutTy?: boolean;
  /** v6.8.8.2 (router v5): what Ty asked of her besides an answer: a hold (no answer), think harder (the deep seat),
   *  Qwen by name, or what's waiting (the drawer). */
  request?: import('../router/intents').TurnRequest;
  /** v6.8.8.2 Gate F (F1, router v7): the decision's continues_topic, asked only when it was given an exchange. */
  continuesTopic?: boolean;
  /** v6.8.8.6 session 5A (Gate F4): the turn facts' act_for_me: he asks her to do an errand for him (not how to do it). */
  actForMe?: boolean;
  /** v6.8.8.6 session 6B (C2): the decision read a question about her (identity routing `about-her`); the deep seat answers. */
  aboutHer?: boolean;
  /** v6.8.8.3 G4: the intent came from the model, or (it answered unknown) from LocAI's keyword rules. */
  intentFrom?: 'model' | 'fallback';
  schemaValid?: boolean;
  refusal?: boolean;
  /** v6.8.7.3 D1: the arrangement in force on macOS 27, and whether the decision arrived after Apple's words were released.
   *  `preScreen` — v6.8.8 P1b: only 'follow-up' is written now, from the conversation's state (the turn before was
   *  answered by Qwen or the cloud). The other values are from records made before P1b, when a word list flagged turns. */
  preScreen?: 'question-word' | 'long' | 'specialist' | 'follow-up';
  /** v6.8.8 P1b (item 3): what else was using a model on this Mac when the typed decision was asked for (for the turn
   *  record: the in-app decision takes about a second longer than the standalone one, cause not yet named), and the
   *  decision's own time split as LocAI Senses measured it. */
  decisionAlongside?: Array<'apple-answer' | 'qwen-head-start' | 'summary'>;
  decisionParts?: { queuedMs?: number; setupMs?: number; modelMs?: number; fields?: number; instructionChars?: number; guardrails?: string; /** Gate A (item 7): what else Apple's model was doing while it decided */ appleRepliesAtStart?: number; appleRepliesAtEnd?: number; appleRepliesEndedDuring?: number; appleRepliesBegunDuring?: number; otherAppleCallsAtStart?: number };
  /** v6.8.8 P1b (item 4): the question is about Ty's own things and nothing was recalled for it, so a reply that says so,
   *  or asks him, is an answer. */
  ownThings?: boolean;
  arrangement?: RoutingArrangement;
  decisionLate?: boolean;
  /** v6.8.8.2 Gate C (C1): the decision missed the hold and was waited for (nothing of Apple's had been shown or spoken);
   *  how long after the hold it landed. Absent when it came within the hold, or never came within the cap. */
  decisionWaitedMs?: number;
  /** v6.8.7.3 Desk Lab rework (D11): with the Desk Lab live, whether answering needs a picture from the desk. */
  needsDeskLook?: 'none' | 'object' | 'desk' | 'scan';
  /** v6.8.7.4 D1.1: the typed decision was begun on the partial transcript, before the turn closed. */
  earlyRoute?: boolean;
  /** v6.8.7.5 Gate 8: with the Hub registered, the decision's own reading of the amount of work (a reply here, or a job
   *  for the Hub's crew), and whether the message is about one of TAI's Hub jobs (and which, by its number in the fact line). */
  workSize?: 'reply' | 'job';
  hubRequest?: 'none' | 'report' | 'answer' | 'stop' | 'decide';
  hubJob?: number | null;
}
export type TurnRouter = (text: string, context: TaiResponderContext, state: { appleReady: boolean; deskFact?: string; hub?: { fact: string; jobs: boolean }; /** v6.8.8 close (F2) */ exchange?: DecisionExchange | null; /** v6.8.8.7 s5 (F4) */ errandQuestion?: string | null }) => Promise<RouteDecision>;
export type HybridEvent =
  | { type: 'routed'; decision: RouteDecision }
  | { type: 'answered'; decisionId: string; by: AnsweredBy; escalationReason?: string }
  | { type: 'apple-unavailable'; reason: string }
  | { type: 'assisting'; kind: 'compaction' }
  | { type: 'assisted'; kind: 'compaction'; ms: number; charsSaved: number };

/** v6.8.6.3 Gate S round 2 (CORR-04): intents that never need a tool when LocAI's own rule recognized them. */
export const SIMPLE_INTENTS: ReadonlySet<string> = new Set(['small-talk', 'math', 'unit-conversion', 'definition']);
/** Compaction assist: when the history Qwen would read is long, Apple summarizes the older turns.
 *  v6.8.7.1 Gate 4 (D5): the host's rolling summary. The last 2 turns stay verbatim; the summary is rewritten in the
 *  background lane once 4 more turns are not yet in it (it yields to Ty: workPriority.ts), and it carries the
 *  source restrictions of every turn it covers (sourcePolicy.ts lineage). */
/* v6.8.8.11 s3 (Gate B): from `minChars` on the summary is kept ready whoever holds the seat; it stands for the older turns only
   once the conversation is near the window of the brain that answers (context/budget.ts compactsFrom). */
export const ASSIST_COMPACTION = Object.freeze({ minChars: COMPACTION_FROM_CHARS, minTurns: 6, keepRecent: 2, refreshEvery: 4 });
/** v6.8.6.3: a cached summary is reused while at most this many older turns are not yet covered by it. */
export const ASSIST_REUSE_MAX_UNCOVERED = 4;
/** v6.8.8.13 s5 (Gate 0): this turn, for what is chosen by turn (brains/paidChoice.ts paidChoiceFor). */
const turnRef = (c: TaiResponderContext) => ({ turnId: c.currentTurnId, signal: c.signal });
const turnText = (t: TaiTurnV1) => (t.role === 'user' ? t.text : t.generatedText);
/** v6.8.6.4 Gate 4 (TAI06): what the summary is made from is what Ty actually got. An interrupted or cancelled
 *  reply contributes only what was heard, marked as interrupted; text that was generated but never delivered is not
 *  summarised as something TAI said. */
/* v6.8.8.6 B5: read through modelTurn, so text LocAI presented (a reminder, a brief) is never summarised as hers. */
const summaryLine = (t0: TaiTurnV1) => { const t = modelTurn(t0); return t.role === 'user' ? `Ty: ${t.text}`
  : t.delivery === 'cancelled' || t.delivery === 'interrupted' ? (t.heardText ? `TIA (interrupted after): ${t.heardText}` : '') : t.generatedText?.trim() ? `TIA: ${t.generatedText}` : ''; };
/** v6.8.6.4 Gate 4 (TAI08): where a cached summary still applies when the oldest turns have scrolled out of the history
 *  (the conversation window moved). The summary covered `cached` in order; it carries over when the older turns now
 *  start somewhere inside `cached` and follow it from there. Returns how many of `older` it covers, or -1. */
export function summaryCoverage(cached: readonly string[], older: readonly string[]): number {
  if (!older.length) return -1;
  const start = cached.indexOf(older[0]!);
  if (start < 0) return -1;
  const tail = cached.slice(start);
  if (tail.length > older.length || !tail.every((id, i) => older[i] === id)) return -1;
  return tail.length;
}

/** v6.8.8 close (F2): the exchange a follow-up continues, from the conversation as delivered: her last reply before this
 *  turn and Ty's turn before that reply, bounded (router/intents.ts boundedExchange). Null when she has not replied yet. */
export function exchangeBefore(history: readonly TaiTurnV1[], currentTurnId?: string): DecisionExchange | null {
  const turns = history.filter(t => t.id !== currentTurnId && t.id !== 'assist-summary' && !t.id.startsWith('sense-'));
  let i = turns.length - 1;
  while (i >= 0 && turns[i]!.role !== 'assistant') i--;
  if (i < 0) return null;
  let j = i - 1;
  while (j >= 0 && turns[j]!.role !== 'user') j--;
  return boundedExchange(j >= 0 ? deliveredText(turns[j]!) : '', deliveredText(turns[i]!));
}
const sameExchange = (a: DecisionExchange | null | undefined, b: DecisionExchange | null | undefined) => (a ?? null) === (b ?? null) || (!!a && !!b && a.said === b.said && a.reply === b.reply);

/** M3 baseline router: every turn goes to Qwen (the typed router replaces this in M5). */
export const qwenOnlyRouter: TurnRouter = async () => ({ decisionId: `r-${Date.now().toString(36)}`, answer: 'qwen', tier: 'rules', reason: 'Typed routing not enabled; Qwen answers.' });

export interface HybridBrain extends Brain {
  readonly appleReady: boolean;
  prewarm(): Promise<void>;
  onEvent?: (e: HybridEvent) => void;
}

/** v6.8.8.6 session 5B R2: her lines in a conversation, each with the message of his it answered. `unspoken`: the reply
 *  was cut off or never played (its delivery ended cancelled or interrupted), so he did not hear it whole. */
export interface HerExchange { askedId: string; asked: string; line: string; unspoken: boolean }
export function herExchanges(history: readonly TaiTurnV1[], currentTurnId?: string): HerExchange[] {
  const out: HerExchange[] = [];
  let his: TaiTurnV1 | null = null;
  for (const t of history) {
    if (t.id === currentTurnId) continue;
    if (t.role === 'user') { his = t; continue; }
    if (t.role !== 'assistant' || !his) continue;
    out.push({ askedId: his.id, asked: deliveredText(his), line: deliveredText(t), unspoken: t.delivery === 'cancelled' || t.delivery === 'interrupted' });
  }
  return out;
}
/** v6.8.8.9 s7 (N6): who says what LocAI did when the on-device read ran his command and no deep brain was asked: a local
 *  model in the seat; with any other seat, Apple's on-device model, as the light seat does (free, on this Mac). The private
 *  cloud and the paid brain are never called only to phrase a result. */
function phraserFor(qwen: TaiResponder, apple: TaiResponder, text: string, context: TaiResponderContext): DonePhraser {
  const local = (qwen as { localPhraser?: (t: string, c: TaiResponderContext) => DonePhraser | null }).localPhraser?.(text, context) ?? null;
  return local ?? seatPhraser(apple, text, context, { light: true });
}
/* v6.8.8.10 s5 (Gate Z0.1) [Ty, 12-21: tai-mxxuc33f, tai-mxxuib4w and both replays]. Cause: with "Hub jobs, within your
   limits" on, the Hub is in play for every turn (controls/taiHub.ts hubFactLine `inPlay`), and any Hub fact shut the
   deep-first path, so every turn of a deep-first seat (Qwen, Gemma, the private cloud, the paid brain) went back through
   Apple's on-device split decision: a 3-second wait, document and errand turns read as Hub work ("Correction: The Hub…"),
   and no `document` or `desktop_context` tool. Under deep-first the Hub now takes a turn only when its words ask for it:
   they name the Hub, or (with a job of hers alive) they ask about a job. Everything else goes to the deep seat, as with the
   switch off. Pure. */
/** The Hub named as LocAI's: "the Hub", "my hub", "a Hub job", "Hub" written with its capital; never any hub ("a USB hub"). */
export const HUB_ASKED = /\b(?:the|my|your|locai['’]?s?)\s+hub\b|\bhub\s+(?:job|jobs|crew)\b/i;
export const HUB_NAMED = /\bHub\b/;
export const HUB_JOB_ASKED = /\b(?:job|jobs|crew|the\s+plan)\b/i;
export function hubOwnsDeepTurn(text: string, hubFact: Pick<HubFact, 'jobs'> | null): boolean {
  if (!hubFact) return false;
  return HUB_ASKED.test(text) || HUB_NAMED.test(text) || (hubFact.jobs && HUB_JOB_ASKED.test(text));
}

export function createHybridBrain(opts: { qwen: TaiResponder; apple: AppleBrain; route?: TurnRouter; assists?: boolean; senses?: HybridSenses;
  /** v6.8.7 decision 4: TAI's local brain preference and Apple's window basis, read each turn. Absent: the typed route decides. */
  localBrain?: () => LocalBrainPolicy;
  /** v6.8.8.2 Gate C (C1): how long a decision that missed the hold is still waited for, in all (default LATE_DECISION_CAP_MS). */
  lateDecisionCapMs?: number;
  /** v6.8.7.3 D1: the hold for Apple's first words while the typed decision is taken (default DECISION_HOLD_MS). */
  decisionHoldMs?: number;
  /** v6.8.7.3 Desk Lab rework (D11): the desk as a sense (default: the Desk Lab's own, senses/deskSense.ts). */
  desk?: Pick<DeskSense, 'fact' | 'look' | 'nameRequest' | 'refusal'> & Partial<Pick<DeskSense, 'decided' | 'prepare' | 'scan'>>;
  /** v6.8.7.4 D1.1: start Qwen alongside the typed decision after a turn he answered (default: the saved setting). */
  qwenHeadStart?: () => boolean;
  /** v6.8.8.7 s2 (Gate T3): may this turn go deep-first now? The private cloud holds the deep seat, the cloud may be used,
   *  it is not limited and conversation is above its reserve (host.ts, from LocAI's account). Absent: never. */
  deepFirstReady?: (/** v6.8.8.13 s5 (Gate 0): the turn asked for */ turn?: import('./paidChoice').TurnRef) => Promise<boolean>;
  /** v6.8.8.11 s3 (Gate B): whose window the conversation is projected for (default: the deep brain in the seat, router/intents.ts deepSeatNow). */
  historyRoute?: () => BudgetRoute;
  /** v6.8.8.7 s4 (H5), s5 (F6): runs the Mac commands the on-device read named, in his order. v6.8.8.8 s4 (R4): default
   *  mac/commands.ts runReadCommands: what LocAI said, and what it tried and could not do for lack of a match. */
  macCommand?: (cmds: readonly import('../mac/macCommand').MacCommand[], context: TaiResponderContext) => Promise<{ said: string; tried: string | null }>;
  /** v6.9.1 s1 (Gate C): the player in use now, for a word said alone (default mac/commands.ts playerInUse). */
  playerInUse?: typeof playerInUse;
  /** v6.8.8.7 s5 (F7): the on-device command read asked first under deep brain first (default router/router.ts readCommandsFirst). */
  commandFirst?: (text: string, signal?: AbortSignal, /** s8 (0.4) */ o?: { lastDid?: string | null }) => ReturnType<typeof readCommandsFirst>;
  /** v6.8.8.8 s8 (X6): prewarm the command read's yes or no at the conversation's start, while the read is on (default
   *  router/router.ts prewarmCommandRead, afresh). */
  prewarmCommandRead?: () => void;
  /** v6.8.7.5 Gate 8: the Hub as the turn sees it (default: the one the app registered, controls/seam.ts; none: no Hub). */
  hub?: HubSense | null;
  /** v6.8.8.2 E3: the "save this" flow (default save/saveThis.ts; null: off, tests). */
  save?: SaveThis | null;
  /** v6.8.8.6 session 5A (Gate F): errands (default errands/errand.ts; null: off, tests). */
  errand?: ErrandHooks | null;
  /** v6.8.8.6 session 5B (R5): the errand pill's mark, read once per turn (default errands/armed.ts takeErrandArmed). */
  errandArmed?: () => boolean;
  /** v6.8.8.7 s2 (Gate D2): his pick from the pills after she asked who should answer, read once per turn (default deepChoice.ts takeDeepPick). */
  deepPick?: () => DeepPick | null;
  /** v6.8.8.6 session 6B (E4): the marked message held no errand; true when the mark stays for his next message (errands/armed.ts errandMissed). */
  errandMissed?: () => boolean;
  /** v6.8.8.6 session 5B (R6): her memories of him for an open question about him (default memory/withMemory.ts aboutHimRecall). */
  aboutHim?: (signal?: AbortSignal, turnId?: string) => Promise<import('../memory/withMemory').TurnMemory | null>;
  /** v6.8.8.6 session 6B (C3): the in-turn keep (memory/keepTold.ts keepThisTurn); null: never kept in the turn (tests). */
  keep?: typeof keepThisTurn | null;
  /** v6.8.8.6 session 4 (S2): who writes her short line on a hold (default Apple on device, floor/holdLine.ts; null: silent, tests). */
  holdLine?: typeof appleHoldWriter | null;
  /** v6.8.8.2 Gate F (F4): this brain's name as the Deep brain setting reads now (brains/deepBrainNames.ts hybridLabel). */
  label?: () => string }): HybridBrain {
  /* v6.8.8.9 s7 (N6): the read's commands are said in her words (mac/commands.ts runReadCommands, mac/herWords.ts). */
  const withPhraser = (text: string, context: TaiResponderContext): TaiResponderContext => ({ ...context, phraseDone: { phrase: phraserFor(opts.qwen, opts.apple, text, context), asked: text } });
  const { qwen, apple } = opts;
  let appleReady = false;
  let summaryCache: { ids: string[]; summary: string; ms: number } | null = null, summarizing: Promise<void> | null = null;
  /* v6.8.6.5 Gate 5: a background summary belongs to the session that started it. Closing the brain (session replaced or
     ended) cancels it (the signal reaches Apple's model) and it never publishes; nor does one that finishes after Apple
     became unavailable (permission revoked). */
  let generation = 0, summaryAbort = new AbortController();
  const route = opts.route ?? qwenOnlyRouter;
  /** E3: the deep seat writes a document from this conversation (the conversation as context; nothing shown or spoken). */
  const writeWithDeepSeat = async (prompt: string, context: TaiResponderContext, signal?: AbortSignal): Promise<string> =>
    String(await qwen.respond(prompt, { ...context, onText: undefined, onThought: undefined, onRoute: undefined, ...(signal ? { signal } : {}), currentTurnId: `${context.currentTurnId ?? 'save'}-write` } as TaiResponderContext) ?? '');
  /* v6.8.7.3 D1: who answered the previous turn (a follow-up to a turn Qwen answered is flagged for the typed decision),
     and whether TAI's last reply was a clarifying question (never two in a row). Reset when the session closes. */
  let lastAnsweredBy: AnsweredBy | null = null, lastWasClarifying = false;
  /* v6.8.8 close (F2): the last exchange as this brain ended it (the words it was given, the reply it returned), for a
     decision begun on a partial transcript; the turn adopts that decision only when the conversation's own record gives
     the same exchange. */
  let turnSaid = '', lastExchange: DecisionExchange | null = null;
  // v6.8.8 U3 (item 7): the turn whose reply was answered from a desk look, and the last turn that reached this brain.
  let deskLookTurn: string | null = null, lastTurn: string | null = null;
  /* v6.8.8.6 session 5B (R4c): her offer is no longer kept as state. Cause (tai-mxc8s1ad r5): an offer was recorded only
     when a seat's call for the web went unmet on that turn, so the deep seat's own "Want me to look?" was never one, and
     his "Sure, go ahead." searched nothing. His turn after any reply of hers that asked him something, and after a search,
     now goes to the query writer with that exchange (webLookup.ts freshLookup, `fromExchange`), which reads her words. */
  // This turn's state for settle(): the turn's route, her earlier lines.
  let turnRoute: ((r: import('../sessionProtocol').TaiTurnRoute) => void) | undefined, turnEarlier: string[] = [], turnExchanges: HerExchange[] = [];
  /* v6.8.8.6 session 5B R2b: tai-mxc8s1ad. Apple's light session keeps its own transcript; the light profile sees its last
     eight entries. r1's wrong line "I'm an AI trained by Apple." was accepted, so it stayed there, and the model said it
     again to r4, r9 and r11 (r2's repeat was caught and left out, r1 itself never was). A reply cut off or never spoken
     stayed there whole too, as if he had heard it. Each Apple reply this brain accepted is kept here by his turn's id; a
     reply that was not spoken whole, and an earlier reply whose line came back word for word to a different message (so
     the line is the model's own, not an answer), are taken out of the session she answers from (appleBrain discardReply;
     the catch-up then gives her what he really heard). */
  const appleRefs = new Map<string, AppleReplyRef>();
  const keepAppleRef = (turnId: string | undefined, ref: AppleReplyRef | null | undefined) => {
    if (!turnId || !ref) return;
    appleRefs.set(turnId, ref); if (appleRefs.size > 60) appleRefs.delete(appleRefs.keys().next().value!);
  };
  const leaveOut = (turnId: string, o: { wrong?: boolean } = {}) => { const ref = appleRefs.get(turnId); if (ref) { apple.discardReply?.(ref, o); appleRefs.delete(turnId); } };
  const settle = (by: AnsweredBy, reply: string) => {
    lastAnsweredBy = by; lastWasClarifying = clarifyingReply(reply); lastExchange = boundedExchange(turnSaid, reply);
    if (reply && turnEarlier.some(l => sameLine(reply, l))) turnRoute?.({ repeatedOwnLine: true } as import('../sessionProtocol').TaiTurnRoute);   // F6, R2c
    return reply;
  };
  /* v6.8.7.4 D1.4: the typed decision may begin on a partial transcript that has stopped changing (floor/earlyStart.ts).
     Only for a turn that would wait on it (v6.8.8 U2: the same rule as the turn itself, above). It reads; it answers
     nothing. It is asked with the desk's and the Hub's facts as they are at that moment, and the turn adopts it only when
     both are still the same words when the turn closes. Null: this turn would not wait. */
  interface EarlyDecision { decision: RouteDecision; desk?: string; hub?: string; exchange?: DecisionExchange | null }
  const stateOf = (text: string): { desk?: string; hub?: HubFact } | null => {
    try {
      const fact = (opts.desk ?? deskSense).fact();
      // v6.8.8.1 C3: a turn LocAI's rule reads as a look takes the decision too (only the decision can say it is a scan),
      // with the desk's fact only: the Hub's fields never ride a look.
      const looks = !!fact && deskPreScreen(text, fact) !== 'none';
      const h = looks ? null : hubNow()?.fact() ?? null;
      // U3 (item 7): on a partial transcript the turn before is the last one this brain answered.
      return { ...(fact ? { desk: deskFactLine(fact, deskLookTurn != null && deskLookTurn === lastTurn) } : {}), ...(h && h.inPlay !== false ? { hub: h } : {}) };
    } catch { return null; }
  };
  const waitsOnDecision = (text: string): { desk?: string; hub?: HubFact } | null => {
    const policy = opts.localBrain?.() ?? null;
    if (!appleReady || deterministicIntent(text)) return null;
    if (calendarReadRequest(text) || calendarToolRequest(text) || lookFor(text) || lookRequest(text) || lookClarifying() || fileSearchRequest(text)) return null;
    const state = stateOf(text);
    if (!state) return null;
    // Z0.1: under deep-first the Hub's fact makes a turn wait on the decision only when its words ask for the Hub.
    if (state.desk || (state.hub && (turnArrangement() !== 'deep-first' || hubOwnsDeepTurn(text, state.hub)))) return state;
    // P1b (item 3): with the conversation routing active every unrecognised turn takes the decision.
    if (!policy || !conversationRoutingActive(policy)) return null;
    return state;
  };
  /* v6.8.7.5 Gate 8: the Hub, when the app has registered it. Its fact line rides the typed decision (one more field,
     `work_size`; `hub_request` while TAI has Hub jobs), and the decision's answer is acted on below. */
  const hubNow = (): HubSense | null => (opts.hub === undefined ? hubSense() : opts.hub);
  const hubState = (f: HubFact | null | undefined) => (f ? { hub: { fact: f.fact, jobs: f.jobs } } : {});
  /* v6.8.8.8 s9 (Y6). Cause: under deep brain first the on-device decision is never asked (the turn goes to the command
     read, then the deep seat), yet this early work asked Apple's model for it on every stable partial, at the same moment
     as the command read's yes or no (registerEarlyCommandGate below): two decisions on the one on-device model, where the
     probe measures the yes or no alone (0.4 s; 0.5 to 1.1 s live). A turn the early yes or no is begun for begins no early
     routing decision. */
  /* v6.9.1 s1 (Gate C). Cause (found by this rule's own test): with the command read off by default, `earlyGateWhen` is false and the early
     routing decision was asked again on every partial of every spoken turn, and thrown away when the turn went to her. What keeps it
     unasked is where the turn goes, not whether the read is on. */
  /** A turn that goes straight to the deep brain with her tools, as far as the words alone can tell: nothing on this Mac is asked of it early. */
  const goesToHer = (text: string): boolean => turnArrangement() === 'deep-first' && !!opts.deepFirstReady && !deterministicIntent(text)
    && !askedBrainOf(text)   // s10 (P2): a brain he asks for by name is never read on this Mac
    && !(calendarReadRequest(text) || calendarToolRequest(text) || lookFor(text) || lookRequest(text) || lookClarifying() || fileSearchRequest(text));
  /** V2, Y6: a turn the command read's yes or no is begun early for (a kind he lit is read on this Mac before her). */
  const earlyGateWhen = (text: string): boolean => !opts.commandFirst && appleReady && commandReadNow() != null && goesToHer(text)
    && !documentHeld();   // v6.8.8.10 s1 (0.1): a turn with a document in play is not read on this Mac (below), so no yes or no is begun early for it
  /* v6.8.8.8 s9A (C4). Cause (reproduced: the page builds a hybrid for a mode it only shows or checks — TaiAppHost's
     transports list, the readiness check and the probe each call adapterFor(mode) and dispose it unprepared): this brain
     registered its early work when it was built, so each throwaway hybrid took the early work's one slot from the live
     conversation's, and its own early work answered nothing (Apple not ready: earlyGateWhen false). The yes or no begun
     early was then null on every turn (`earlyMiss: "failed"`, 19 of 19 on Ty's Mac). The early work is now registered
     when a conversation prepares this brain (`prepare`, called only at a session's connect) and unregistered at close. */
  const registerEarly = () => registerEarlyWork<EarlyDecision | null>('routing-decision', async (text, signal) => {
    /* s10 (P2): a brain he asks for by name is taken before the command read and the routing decision (respond, below), so
       it begins neither early: the on-device model is asked nothing for it. */
    if (askedBrainOf(text)) return null;
    const state = waitsOnDecision(text);
    // v6.9.1 s1 (Gate C): a turn that goes straight to her uses no decision; one the desk or the Hub has a part in still waits on it
    if (!state || (goesToHer(text) && !state.desk && !(state.hub && hubOwnsDeepTurn(text, state.hub)))) return null;
    // F2: a turn after one Qwen answered is a follow-up, judged with the exchange it continues. R5: so is a turn after
    // any reply of hers that asked him something.
    const exchange = followsQwen(lastAnsweredBy) || endsAsking(lastExchange?.reply) ? lastExchange : null;
    const decision = await route(text, { turnIndex: -1, signal }, { appleReady, ...(state.desk ? { deskFact: state.desk } : {}), ...hubState(state.hub), ...(exchange ? { exchange } : {}) });
    return { decision, ...(state.desk ? { desk: state.desk } : {}), ...(state.hub ? { hub: state.hub.fact } : {}), exchange };
  });
  /* v6.8.8.8 s8 (Gate V2, option b): the command read's yes or no may begin on a partial that has stopped changing
     (router/router.ts registerEarlyCommandGate), for a turn that would be read on this Mac first (deep brain first, the same
     rules as `unrecognised` below that the words alone can tell). Only the yes or no: the reader's tool session runs on the
     final words (readCommandsFirst adopts the early answer only for the same question about the same words). A brain given
     its own command read (opts.commandFirst) begins nothing early. */
  const registerEarlyCommand = () => (opts.commandFirst ? () => undefined : registerEarlyCommandGate(text => earlyGateWhen(text)));
  let unregisterEarly: () => void = () => undefined, unregisterEarlyCommand: () => void = () => undefined;
  const brain: HybridBrain = {
    manifest: BRAIN_MANIFESTS['qwen-apple-hybrid'],
    source: 'qwen-apple', get label() { return opts.label?.() ?? hybridLabel('qwen'); }, streaming: true,   // v6.8.8.2 Gate F (F4): the host names the deep brain
    get model() { return qwen.model; },
    get appleReady() { return appleReady; },
    async availability() { return qwen.availability ? qwen.availability() : { available: true }; },
    async prepare(signal: AbortSignal) {
      await qwen.prepare?.(signal);           // Qwen warm: it answers everything Apple does not.
      try { await apple.prepare!(signal); appleReady = true; }
      catch (e) { appleReady = false; brain.onEvent?.({ type: 'apple-unavailable', reason: String((e as Error).message ?? e) }); }
      // C4: this brain's early work is the conversation's from here (a brain built and never prepared registers none).
      unregisterEarly(); unregisterEarlyCommand(); unregisterEarly = registerEarly(); unregisterEarlyCommand = registerEarlyCommand();
      // X6: the command read's yes or no, prewarmed before his first turn (in the background; nothing waits on it).
      if (appleReady && commandReadNow()) (opts.prewarmCommandRead ?? (() => prewarmCommandRead(undefined, { fresh: true })))();
    },
    async prewarm() { if (appleReady) await apple.prewarm(); },
    async close() { unregisterEarly(); unregisterEarlyCommand(); lastAnsweredBy = null; lastWasClarifying = false; deskLookTurn = null; lastTurn = null; generation++; summaryAbort.abort(); summaryAbort = new AbortController(); summaryCache = null; await Promise.allSettled([qwen.close?.(), apple.close?.()]); appleReady = false; },
    async respond(said: string, context: TaiResponderContext) {
      // v6.8.8 U2 (item 1): words that continue a turn TAI had begun answering are judged, routed and answered as the
      // joined sentence. Cause: the new words alone ("…that came out this week") read as a remark and went to the light lane.
      const text = context.continues?.joined ?? said, continuing = !!context.continues;
      turnSaid = text;
      // v6.8.8.2 Gate F (F1, F6): this turn's state for settle(), and the offer she made on his turn before, if any.
      turnRoute = context.onRoute;
      // R2c: her earlier lines in this conversation, each with the message it answered (a repeat is judged against the ones
      // that answered a different message). R2b: a reply of Apple's that was not spoken whole leaves Apple's session now.
      turnExchanges = herExchanges(context.history ?? [], context.currentTurnId);
      turnEarlier = earlierLinesFor(text, turnExchanges);
      for (const x of turnExchanges) if (x.unspoken) leaveOut(x.askedId);
      // v6.8.5.1: a turn carrying an owner-approved look goes to Qwen. Apple's model cannot see pixels (D25).
      // v6.8.5.1 (D1): finding files runs LocAI's Spotlight route, which only the Qwen conductor offers.
      // v6.8.5.2: so does the answer to "Screen or camera?" (the Qwen responder owns that host question).
      // v6.8.6.2 Gate D: with "Let TAI decide" on, Apple's session declares read tools (calendar, Spotlight, Projects…);
      // a calendar or file-finding turn then goes to Apple, which looks it up itself through LocAI's dispatcher.
      // Gate S R1 (CAL-02): the tools the current snapshot offers (not the set frozen when Apple's session opened), and a
      // deterministic rule for calendar questions (the typed router and the keyword fallback could miss them).
      // v6.8.7 decision 4: with Qwen first selected, Apple answers nothing (its tools are not offered to the rules below).
      const policy = opts.localBrain?.() ?? null, appleMayAnswer = appleReady && policy?.preference !== 'qwen-first';
      const appleTools = appleMayAnswer ? (apple.offeredToolNames?.() ?? apple.toolNames?.() ?? []) : [];
      const calendarAsk = calendarReadRequest(text);
      // Gate S R3 (CORR-03): with calendar reading unavailable, a calendar question is answered by LocAI's own sentence:
      // no model, so no event can be asserted from memory or history (Round 3: Qwen named a deleted event).
      const id = context.currentTurnId;   // v6.8.7.4 D0: every wait below is named in the turn record
      /* v6.8.8.6 session 5A (Gate F1): his very next turn after her question about an errand is read against that errand
         first (Apple on device, once): yes, a change ("actually Saturday"), drop it. The same errand is revised, never a
         second one. Anything else goes on as any turn. */
      const errands = opts.errand === null ? null : opts.errand ?? errandHooks;
      /* v6.8.8.6 session 5B (R5): his message after the errand pill (errands/armed.ts) is an errand, whatever the typed
         decision would say; the mark is taken once. With no measured arrangement live, this is how an errand starts. */
      if (errands && (opts.errandArmed ?? takeErrandArmed)()) {
        const line = await errands.start(text, context).catch(() => null);
        if (line != null) {
          context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'Ty pressed the errand pill: his message started an errand.' } as import('../sessionProtocol').TaiTurnRoute);
          context.onText?.(line);
          brain.onEvent?.({ type: 'answered', decisionId: `errand-${Date.now().toString(36)}`, by: 'none' });
          return settle('none', line);
        }
        /* v6.8.8.6 session 6B (E4): he pressed Start an errand, and the errand read found no errand in this message (or
           could not read it). It is never answered as any turn (12-06, tai-mxcqrhcu: a clipped first turn became a web
           search): she says so and asks, and his next message is read as the errand (the same press, the same ten
           minutes). A second miss ends the mark. */
        const stays = (opts.errandMissed ?? errandMissed)();
        const ask = stays ? 'I couldn\'t tell what errand you want from that. What would you like me to do?'
          : 'I still couldn\'t tell what errand you want, so I\'ve left it. Press Start an errand when you want me to take one on.';
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', host: { kind: 'status', whole: true },
          reason: stays ? 'Ty pressed the errand pill; the errand read found no errand in his message. She asked what he wants done; his next message is read as the errand.'
            : 'Ty pressed the errand pill; the errand read found no errand twice. The mark is gone.' } as import('../sessionProtocol').TaiTurnRoute);
        context.onText?.(ask);
        brain.onEvent?.({ type: 'answered', decisionId: `errand-${Date.now().toString(36)}`, by: 'none' });
        return settle('none', ask);
      }
      /* v6.8.8.7 s2 (Gate D2): the private cloud could not answer, she asked him who should, and he pressed a pill: his
         question came again, marked with his pick (deepChoice.ts). LocAI's own rule: that one message goes straight to the
         deep seat (Qwen, or the private cloud again), as the errand pill's message goes to the errand. No model reads it. */
      /* v6.8.8.8 s10 (P2): "Ask Cloud Pro, …" or "Use Cloud Pro …", said or typed, is his pick for this one turn by LocAI's own
         rule (deepChoice.ts askedBrainOf: LocAI's brain table, the one name rule), taken here before the command read and the
         routing decision, so the on-device reader is never asked and no private-cloud call is made for it. The brain is
         asked his words after its name: the address is LocAI's to act on, not part of the question (Cloud Pro handed "Ask
         Cloud Pro, …" could read it as a request to reach another service and hand the turn over). His message stays whole
         in the conversation. A mark left from before is spent either way. */
      const asked = askedBrainOf(text), marked = (opts.deepPick ?? takeDeepPick)();
      if (asked && !asked.question) {
        armCloudPro(true);
        const line = askWhatLine(asked.name), decisionId = `pick-${Date.now().toString(36)}`;
        context.onRoute?.({ decisionId, answeredBy: 'none', tier: 'rules', host: { kind: 'status', whole: true }, reason: `Ty asked for ${asked.name} by name with nothing after it: his next message goes to ${asked.name} (v6.8.8.8 s10 P2).` } as import('../sessionProtocol').TaiTurnRoute);
        context.onText?.(line);
        brain.onEvent?.({ type: 'answered', decisionId, by: 'none' });
        return settle('none', line);
      }
      const deepPick = asked?.pick ?? marked;
      if (deepPick) {
        const decisionId = `pick-${Date.now().toString(36)}`;
        context.onRoute?.({ decisionId, answeredBy: 'qwen', tier: 'rules', reason: asked ? `Ty asked ${asked.name} by name: it answers this turn, asked his words after its name (v6.8.8.8 s10 P2).` : deepPick === 'cloud-pro' ? 'Ty asked for Cloud Pro before this message: Cloud Pro answers it (v6.8.8.8 s9 P1, s10 P2).' : deepPick === 'qwen' ? 'Ty pressed Ask Qwen after the private cloud could not answer: Qwen answers his question.' : deepPick === 'paid' ? 'Ty pressed Ask with the paid model\'s name after the private cloud could not answer: the paid brain answers his question.' : 'Ty pressed Try again after the private cloud could not answer: it is asked again.' } as import('../sessionProtocol').TaiTurnRoute);
        const out = await qwen.respond(asked ? asked.question : text, await assisted({ ...context, cloudAuto: undefined, deepPick }));
        brain.onEvent?.({ type: 'answered', decisionId, by: 'qwen' });
        return settle('qwen', out);
      }
      /* v6.8.8.7 s5 (F4): the question an errand waits on in this conversation (errands/errand.ts errandQuestion). It no
         longer takes his next turn by itself: the turn's own reading says whether this turn answers it (the deep brain's
         errand tool under deep brain first; the turn facts' `answers_errand` field otherwise). Any other turn goes on
         and the errand keeps waiting. */
      /* v6.9 session 6 (A1, A3). What waits is read from the launcher first, where it is kept. When his words plainly answer it (the days she asked for, or a bare yes or
         no as his very next words), the errand is asked before anything else reads the turn: no calendar rule, no command read and no brain. Cause (Ty, 12-31): "Leaving
         January 12th and returning January 14th" was read as a new errand or as a question about his calendar. Apple's read of the errand still says whether the words are
         about it; when it says they are not, the turn goes on as any turn. One that waits from another conversation is told to the errand tool as that. */
      if (errands?.sync) await errands.sync(context).catch(() => undefined);
      const errandQ = errands?.question?.(context) ?? null, errandFar = errandQ ? null : errands?.elsewhere?.(context) ?? null;
      const answers = !!errands && context.turnSettled !== false && errands.plain?.(text, context) === true;
      if (errands && context.turnSettled !== false && (answers || errands.asks?.(text) === true)) {
        const line = await (answers ? errands.revise : errands.turn ?? errands.start)(text, context).catch(() => null);
        if (line != null) {
          noteTurnPath(id, 'light'); markTurn(id, 'routeDecided');
          context.onRoute?.({ answeredBy: 'none', tier: 'rules', host: { kind: 'status', whole: true } } as import('../sessionProtocol').TaiTurnRoute);
          context.onText?.(line);
          brain.onEvent?.({ type: 'answered', decisionId: `errand-${Date.now().toString(36)}`, by: 'none' });
          return settle('none', line);
        }
        if (context.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');   // v6.9 s7 (0.3): stopped, or he went on speaking: nothing else reads these words
      }
      if (errandQ || errandFar) context = { ...context, errandQuestion: (errandQ ?? errandFar)!, ...(errandQ ? {} : { errandEarlier: true as const }) };   // whichever way the turn goes on, her errand tool knows
      /* v6.9.1 s1 (Gate C): a whole sentence that can mean one thing only ("Pause the music", "Set a 5 minute timer", "How long is left on
         my timer?") is done here, with no model before it and none after it: LocAI runs it as any command, and says its own line. A
         word alone ("Pause.", "Stop.") is the player's only while one is in use, and never while something of hers waits for his
         answer; "stop" right after her reply was cut off was for her. Anything else goes on to the brain with her tools. */
      const reflex = context.turnSettled !== false ? tier0Reflex(text) : null;
      if (reflex?.kind === 'command') {
        const began = Date.now(), before = [...(context.history ?? [])].reverse().find(t => t.role === 'assistant' && t.id !== context.currentTurnId), cutOff = before?.role === 'assistant' && (before.delivery === 'cancelled' || before.delivery === 'interrupted');
        let command: typeof reflex.command | null = reflex.command;
        if (command.kind === 'media' && !reflex.app) {
          const forHer = !!reflex.bare && (!!errandQ || answersHerQuestion(context.history, context.currentTurnId) || (reflex.bare === 'stop' && cutOff));
          // the player itself says whether it is in use; what LocAI last played here stands in only when none could be asked
          const last = forHer ? null : lastMediaAppOf(context.history, context.currentTurnId), now = forHer ? null : await (opts.playerInUse ?? playerInUse)(command.action === 'play' ? 'paused' : 'playing', { last });
          const inUse = now?.read ? now.app : last;
          command = inUse ? { ...command, app: inUse } : reflex.bare ? null : command;
        }
        if (context.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (command) {
          noteTurnPath(id, 'light'); markTurn(id, 'routeDecided');
          const readMs = Date.now() - began, ran = await timedWait(id, 'mac-command', (opts.macCommand ?? runReadCommands)([command], { ...context, phraseDone: undefined }));
          if (!ran.tried) {
            context.onRoute?.({ tier: 'rules', reflex: { command: command.kind, ms: readMs }, reason: 'A whole sentence LocAI does at a word: read with no model, run through the dispatcher, said in LocAI’s own line.' } as import('../sessionProtocol').TaiTurnRoute);
            brain.onEvent?.({ type: 'answered', decisionId: `reflex-${began.toString(36)}`, by: 'none' });
            return settle('none', ran.said);
          }
          context = { ...context, tried: ran.tried };   // no match for it here: the brain is told what was tried
        }
      }
      // v6.8.7.4 D4: a heavy job Ty asked for is running, and only one heavy thing runs at a time. Apple takes this turn
      // as a light one; if he cannot, or hands it up, LocAI says the job is still running. No look, no lookup, no Qwen.
      if (context.heavyBusy) {
        const title = context.heavyBusy.title, decisionId = `busy-${Date.now().toString(36)}`;
        if (appleMayAnswer) {
          noteTurnPath(id, 'light'); markTurn(id, 'routeDecided');
          context.onRoute?.({ decisionId, answeredBy: 'apple', tier: 'rules', path: 'light', reason: `A job you asked for is running (${title}), and one heavy job runs at a time: Apple Intelligence answers this turn.` });
          try {
            const r = await appleAnswer(text, { ...context, light: true });
            if ('out' in r) { brain.onEvent?.({ type: 'answered', decisionId, by: 'apple' }); return settle('apple', r.out); }
          } catch (e) { if (context.signal?.aborted) throw e; if (e instanceof AppleUnavailable) appleReady = false; }
        }
        const line = `I’m still ${title ? title[0]!.toLowerCase() + title.slice(1) : 'working on something'}. Ask me again when that’s done, or say “never mind” to stop it.`;
        context.onRoute?.({ decisionId, answeredBy: 'none', tier: 'rules', intent: 'job', reason: 'A job you asked for is running and this turn needs more than a short answer: LocAI said so; no second heavy model.' });
        context.onText?.(line);
        return line;
      }
      const blocked = calendarAsk && opts.senses?.calendarBlocked ? await timedWait(id, 'calendar-check', opts.senses.calendarBlocked()).catch(() => null) : null;
      if (blocked) {
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'calendar', reason: 'A calendar question while calendar reading is unavailable: LocAI answered; no model, no memory, no history.' });
        context.onText?.(blocked);
        return blocked;
      }
      // v6.8.6.3 Gate B (§4.2): a calendar question LocAI recognizes is read by the HOST first (governed dispatcher, the
      // exact days named), then answered from that read: Apple streams it (no held reply), Qwen if Apple is unavailable or
      // fails. Every sentence passes the date guard (A05). Unrecognized phrasings keep the model-tool path below.
      if (calendarAsk && !calendarChangeRequest(text) && opts.senses) {
        const hr = await whileTurnDoing(id, 'calendar', () => timedWait(id, 'calendar-read', hostReadCalendar(text, { ...opts.senses!, calendarBlocked: undefined }, context.signal)));
        if (hr.kind === 'read') {
          const useApple = appleMayAnswer, decisionId = `cal-${Date.now().toString(36)}`;
          const decision: RouteDecision = { decisionId, answer: useApple ? 'apple' : 'qwen', tier: 'rules', intent: 'calendar',
            reason: useApple ? 'A calendar question: LocAI read the calendar first (host-first); Apple Intelligence answers from that read.' : 'A calendar question: LocAI read the calendar first (host-first); Qwen answers from that read.' };
          brain.onEvent?.({ type: 'routed', decision });
          const { answer: _a, ...facts } = decision;
          if (useApple) {
            try {
              const out = await answerFromHostRead(apple, text, { ...context, cloudAuto: undefined }, hr.read, { ...facts, answeredBy: 'apple' });
              // v6.8.8.7 s2 (Gate D3): LocAI's calendar read never stays in Apple's session; the catch-up gives her what he heard.
              apple.discardReply?.(apple.lastReplyRef?.() ?? null); context.onRoute?.({ appleLeftOut: 'host-read' } as import('../sessionProtocol').TaiTurnRoute);
              brain.onEvent?.({ type: 'answered', decisionId, by: 'apple' });
              return out;
            } catch (e) {
              if (context.signal?.aborted) throw e;
              if (e instanceof AppleUnavailable) appleReady = false;
              const escalationReason = `Apple failed on a calendar question (${String((e as Error).message ?? e).slice(0, 120)}); Qwen answered from LocAI's read.`;
              const out = await answerFromHostRead(qwen, text, await assisted({ ...context, cloudAuto: undefined }), hr.read, { ...facts, answeredBy: 'apple-then-qwen', escalationReason });
              brain.onEvent?.({ type: 'answered', decisionId, by: 'apple-then-qwen', escalationReason });
              return out;
            }
          }
          const out = await answerFromHostRead(qwen, text, await assisted({ ...context, cloudAuto: undefined }), hr.read, { ...facts, answeredBy: 'qwen' });
          brain.onEvent?.({ type: 'answered', decisionId, by: 'qwen' });
          return out;
        }
        if (hr.kind === 'failed') {
          context.onRoute?.({ answeredBy: 'qwen', tier: 'rules', intent: 'calendar', read: 'host-first', reason: `The calendar read failed (${hr.reason.slice(0, 120)}); Qwen says so.` });
          return qwen.respond(text, { ...context, cloudAuto: undefined, hostRead: HOST_READ_FAILED });
        }
      }
      // v6.8.7.3 Desk Lab rework (D11): the desk is a sense. While the Desk Lab runs and Ty lets TAI see the desk,
      // a demonstrative about what he is indicating takes a look at that object (LocAI's rule, no model); otherwise the
      // typed decision says whether the turn needs the object or the whole desk (its one extra field). The look is armed
      // for this turn, and the look rule just below sends the turn to the model that sees, on this Mac. With the desk
      // off (or the switch off) none of this runs.
      // Only a turn Ty made here, typed or spoken in the conversation: never a remote device's turn, a trigger's, or one the
      // wake word started (those keep their own look rules).
      const deskTurn = deskTurnIsMine(context);
      const hub = hubNow();
      const desk = opts.desk ?? deskSense, deskFact = !deskTurn || calendarAsk || lookFor(text) || lookRequest(text) || lookClarifying() ? null : desk.fact();
      // D12: "call this the capo" names what he is indicating. LocAI answers; no model, no look.
      const named = deskFact ? desk.nameRequest(text) : null;
      if (named) {
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'desk-name', reason: 'Naming the object you are indicating on the desk: LocAI did it; no model.' });
        context.onText?.(named);
        return named;
      }
      /* v6.8.8 U2 (items 2 and 3) — which turns wait for the typed decision (the rule in this file's header).
         Causes. (C) Since Gate 8, with the Hub's engine registered, every unrecognised turn awaited the decision whether
         the Hub's switch was on or off: 2.0 to 2.3 s on Ty's Mac for a decision that, with the switch off and no job of
         TAI's alive, could only ever produce a refusal. (D) With the Desk Lab live the desk decision was asked only for a
         turn the conversation pre-screen flagged, so "What is this?" and "Where do I start?" (not flagged: no listed
         question word, under its word count) never took a look. Both were the same question answered two ways, one from
         the engine being loaded and one from the turn's wording. It is now answered once, from the state. */
      let want: 'none' | 'object' | 'desk' | 'scan' = deskFact ? deskPreScreen(text, deskFact) : 'none', lookBy: 'demonstrative' | 'router' = 'demonstrative';
      // v6.8.8.1 C3: what LocAI's own rule read (a look at what Ty indicates), kept: the typed decision may only turn it into
      // a scan (no phrase list); otherwise the look happens as before, and a failed or declined decision never scans.
      const preScreen = want;
      // A turn one of LocAI's own rules owns (a look, a file search, a calendar turn, a light rule) takes no decision.
      // v6.8.8.1 C3: a look by that rule, with the desk live, does take it (its picture is taken meanwhile).
      /* v6.8.8.11 s3 (Gate C). Two traps out of deep brain first. (1) It asked that Apple's on-device model be ready, though a deep
         brain with its tools needs nothing of Apple's: one Apple failure, or Apple Intelligence off, sent every later turn to
         the split path. (2) With a document in play, "find the typo in this document" was taken for a file search. */
      const inOpenDocument = !!context.document && aboutOpenDocument(text);
      const unowned = (want === 'none' || !!deskFact) && !calendarAsk && !context.hostRead && !deterministicIntent(text)
        && !(lookFor(text) || lookRequest(text) || lookClarifying() || lookChoiceOwnsTurn(text, context.sessionId) || (!inOpenDocument && fileSearchRequest(text)) || calendarToolRequest(text));
      const unrecognised = appleReady && unowned;
      // v6.8.8 U3 (item 7): was the reply before this turn, in this conversation, answered from a desk look? From the
      // conversation's own record (Ty's turn before this one is the turn that looked), never from the wording.
      const turnBefore = [...(context.history ?? [])].reverse().find(t => t.role === 'user' && t.id !== context.currentTurnId);
      const afterDeskLook = deskLookTurn != null && turnBefore?.id === deskLookTurn;
      if (context.currentTurnId) lastTurn = context.currentTurnId;
      const deskLine = deskFact && unrecognised ? deskFactLine(deskFact, afterDeskLook) : undefined;
      // The Hub's fact rides the decision only while the Hub is in play, and only for a turn Ty made here.
      const hubLine = hub && unrecognised && preScreen === 'none' && hub.mine(context) ? hub.fact() : null;   // v6.8.8.1 C3: never on a look
      const hubFact: HubFact | null = hubLine && hubLine.inPlay !== false ? hubLine : null;
      /* v6.8.8.7 s2 (Gate T3; live for the paid model since s5 L1 and for the private cloud since v6.8.8.8 session 3, router/intents.ts LIVE_TURN_ARRANGEMENT). Under `deep-first`, a
         turn none of LocAI's own rules owns (the errand pill and its follow-up, a heavy job and calendar host-first are
         above; a picture, a file search, a calendar tool turn and a deterministic rule are not `unrecognised`; the desk
         and the Hub while in play are checked here) goes straight to the deep seat, which may answer with its tools; the
         on-device decision and turn facts are not asked for it. While the private cloud is limited, or under
         conversation's reserve, the turn is `split`. */
      // v6.8.8.7 s4 (M3): a replay's arrangement holds for its whole run, whoever sits in the deep seat (deepFirstReady is
      // not asked then: the deep seat and its chart answer, and each turn records who did).
      const hers = turnArrangement(deepSeatNow(turnRef(context))) === 'deep-first' && unowned && preScreen === 'none' && !deskFact && !hubOwnsDeepTurn(text, hubFact) && !!opts.deepFirstReady;
      const ready = hers && (arrangementHeld() || await opts.deepFirstReady!(turnRef(context)).catch(() => false));
      if (ready) {
        const decisionId = `deep-${Date.now().toString(36)}`;
        /* v6.8.8.7 s5 (F7, Ty 12-08): with the command read on, the turn is read on this Mac first: a command is run by
           LocAI and no deep brain is asked; none, the turn goes on to the deep brain. One after the other, never both.
           v6.8.8.8 s7B (Gate L): the read is live (router/commandRead.ts, form simple) for the kinds Ty ruled, while his switch
           on TIA › Check-up › Skills is on (the default). Off, readCommandsFirst returns null at once and the deep
           brain's tools run his commands. A turn the read ran a command on asks no deep brain (no private-cloud call). */
        // v6.8.8.9 s9 (0.4): a turn that answers her question is not read for a command; it goes to the deep brain that asked.
        /* v6.8.8.10 s1 (0.1). Cause (Ty's 12-20 records: with a Word file in play the read sat 4.9 to 5.2 s and gave `in_app`,
           before Qwen or Gemma began): a turn with a document in play (documents/withDocuments.ts set context.document) is
           about that document, and only the deep seat's `document` tool acts on it. It is not read for a Mac command. */
        /* v6.9 session 7 (A2). Cause (Ty's iPhone, 1 January): with an errand waiting in the conversation, 4.6 to 5.4 s of each turn went to this read, which guessed "open" for what he said
           about the booking, before the deep brain began: 20 to 27 s of silence. While something of hers waits for him here, what he says is most likely about it, and the deep brain has the
           tools of his Mac for the rest. */
        const answering = answersHerQuestion(context.history, context.currentTurnId), docInPlay = !!context.document, waiting = !!errandQ;
        if (answering || docInPlay || waiting) context.onRoute?.({ commandFirstSkipped: docInPlay ? 'document-in-play' : waiting ? 'errand-waiting' : 'answers-her-question' } as import('../sessionProtocol').TaiTurnRoute);
        const first = appleReady /* Gate C: the read is Apple's */ && context.turnSettled !== false && !answering && !docInPlay && !waiting ? await timedWait(id, 'command-first', (opts.commandFirst ?? readCommandsFirst)(text, context.signal, { lastDid: lastMediaDidOf(context.history, context.currentTurnId) }   /* v6.8.8.10 s1 (A2): only after a play or a media command */)).catch(e => { if (context.signal?.aborted) throw e; return null; }) : null;
        // v6.8.8.8 s6 (G6): the record says the read ran, what it named, whether it was held back, and whether a deep brain was asked.
        // One record, written once it is known whether a deep brain is asked.
        const firstRoute = (deepAsked: boolean) => first && context.onRoute?.({ commandFirst: { way: first.way, ms: first.ms, firstMs: first.firstMs, first: first.first, command: first.commands[0]?.kind ?? 'none', named: first.named, ...(first.heldBack ? { heldBack: true } : {}), ...(first.why ? { why: first.why } : {}), ...(first.order ? { order: first.order } : {}), ...(typeof first.firstPrewarmed === 'boolean' ? { firstPrewarmed: first.firstPrewarmed } : {}), ...(first.firstEarly ? { firstEarly: true, earlyInHand: !!first.earlyInHand, earlyWaitMs: first.earlyWaitMs ?? 0 } : {}), ...(first.earlyMiss ? { earlyMiss: first.earlyMiss, ...(first.earlyMissCode ? { earlyMissCode: first.earlyMissCode } : {}) } : {}), ...(first.readBound ? { readBound: true } : {}), deepAsked } } as import('../sessionProtocol').TaiTurnRoute);
        // v6.8.8.8 s4 (R4): what the read named and LocAI could not do (no match), told to the deep brain the turn goes on to.
        let tried = first?.commands.length ? null : first?.tried ?? null, before = '';
        if (first?.commands.length) {
          noteTurnPath(id, 'slow'); markTurn(id, 'routeDecided');
          const ran = await timedWait(id, 'mac-command', (opts.macCommand ?? runReadCommands)(first.commands, withPhraser(text, context)));
          if (!ran.tried) {
            firstRoute(false);
            context.onRoute?.({ decisionId, tier: 'apple-model', turnArrangement: 'deep-first', reason: 'Deep brain first, with the command read on: the turn was read on this Mac first and named a Mac command, so LocAI ran it; no deep brain was asked.' } as import('../sessionProtocol').TaiTurnRoute);
            brain.onEvent?.({ type: 'answered', decisionId, by: 'none' });
            return settle('none', ran.said);
          }
          tried = ran.tried; before = ran.said;
        }
        noteTurnPath(id, 'slow'); markTurn(id, 'routeDecided');
        firstRoute(true);
        context.onRoute?.({ decisionId, answeredBy: 'qwen', tier: 'rules', turnArrangement: 'deep-first', reason: tried ? 'Deep brain first, with the command read on: the read named a Mac command LocAI could not do (no match), so the deep brain answers, told what was tried.' : "Deep brain first: no rule of LocAI's owns this turn, so the deep brain answers it, with its tools; no on-device decision was asked." } as import('../sessionProtocol').TaiTurnRoute);
        const actExpected = first && (first.first === 'in_app' || first.then === 'in_app') ? { actExpected: 'in_app' as const, ...(first.inApp ? { actApp: first.inApp } : {}) } : {};   // s9 (0.3): with the app he named   // v6.8.8.9 s8 (0.1): the read named an act in an app
        const out = await qwen.respond(text, await assisted({ ...context, cloudAuto: undefined, deepFirst: true, ...(tried ? { tried } : {}), ...actExpected }));
        brain.onEvent?.({ type: 'answered', decisionId, by: 'qwen' });
        return settle('qwen', before && out ? `${before} ${out}` : before || out);
      }
      const preferred = localRoute(text, policy), active = !!policy && conversationRoutingActive(policy) && appleReady;
      /* v6.8.8 P1b (item 3): a follow-up is read from the conversation's state: the turn before was answered by Qwen or
         the cloud, who then holds the thread. The typed decision still judges this turn (it runs alongside Qwen's head
         start; measured +39 ms to Qwen's first token on Ty's Mac, afm-3 on d41f15ae), so a current follow-up is looked
         up. The thread stays with Qwen whatever the decision says of the words when the state says so: the words
         continue the turn before, the reply before was cut short, or it asked Ty something (v6.8.8 U2, items 1b/1c). */
      const lastReply = [...(context.history ?? [])].reverse().find(t => t.role === 'assistant' && t.id !== context.currentTurnId);
      const previousCutShort = lastReply?.role === 'assistant' && (lastReply.delivery === 'cancelled' || lastReply.delivery === 'interrupted');
      const followUp = active && !preferred && followsQwen(lastAnsweredBy) && !deterministicIntent(text);
      const threadStays = followUp && staysWithThread({ continues: continuing, previousCutShort, previousAsked: lastWasClarifying });
      /* v6.8.8 close (F2): a follow-up's decision is asked with the exchange it continues (the "follow-up" mark chose only
         who started alongside it before; the decision read the message alone). Every other turn's input is unchanged. */
      /* v6.8.8.2 R5 (Ty's "Sure, why not?" to her "Want me to try the Desk View instead?", read as a hold and left
         unanswered): the decision read the message alone unless Qwen had answered before. A turn after any reply of hers
         that asked him something (a question or an offer, by its form) is judged with that exchange too, so the decision
         can see it is his answer. */
      const before = exchangeBefore(context.history ?? [], context.currentTurnId);
      const answersHer = active && !!before && endsAsking(before.reply);
      // v6.8.8.2 Gate F (F1): a turn right after a web answer is judged with that exchange too (continues_topic decides
      // whether its pages are reused).
      const afterWeb = active && !!before && !!context.webFollowUp;
      const exchange = followUp || answersHer || afterWeb ? before : null;
      // A speculative Apple answer is adopted only when the decision (or the hold running out) says Apple; Qwen's head
      // start (v6.8.7.4 D1.1) only when the decision is plainly Qwen's. Until then nothing of either is shown or spoken.
      let speculative: SpeculativeApple | null = null, head: SpeculativeQwen | null = null;
      // v6.8.8.1 B6 (F4): the decision that missed the hold keeps running; it is consulted (never waited for) where it can
      // still change an answer nobody has seen or heard.
      let lateDecision: Promise<RouteDecision> | null = null;
      const headStartOn = () => !deskLine && !context.hostRead && (opts.qwenHeadStart ?? loadQwenHeadStart)();
      let stateDecision: RouteDecision | null = null;
      let remarkRule = false;   // v6.8.8 P1a (item 5): a remark after a turn Qwen answered, which Apple answers (P1b: by the typed decision)
      // P1b (item 3): what else was using a model on this Mac when the decision was asked for (for the turn record).
      const alongside = (): NonNullable<RouteDecision['decisionAlongside']> => [...(speculative ? ['apple-answer' as const] : []), ...(head ? ['qwen-head-start' as const] : []), ...(summarizing ? ['summary' as const] : [])];
      const withAlongside = (d: RouteDecision, a: NonNullable<RouteDecision['decisionAlongside']>): RouteDecision => (d.tier === 'apple-model' && a.length ? { ...d, decisionAlongside: a } : d);
      // One typed decision per turn, with what the state asks of it. One begun on the partial transcript is adopted only
      // when it was asked with the same desk and Hub facts.
      const typedDecision = async (): Promise<RouteDecision> => {
        if (stateDecision) return stateDecision;
        const early = takeEarly<EarlyDecision | null>('routing-decision', text);
        const e = early ? await early.catch(() => null) : null;
        if (context.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (e && !errandQ && e.desk === deskLine && e.hub === hubFact?.fact && sameExchange(e.exchange, exchange)) return { ...e.decision, earlyRoute: true };
        const a = alongside();
        return withAlongside(await route(text, context, { appleReady, ...(deskLine ? { deskFact: deskLine } : {}), ...hubState(hubFact), ...(exchange ? { exchange } : {}), ...(errandQ ? { errandQuestion: errandQ } : {}) }), a);
      };
      if (deskLine || hubFact) {
        // v6.8.7.4 D1.1: the picture is captured when Ty asks, alongside the decision, not after it. Unused, it is dropped.
        // v6.8.8 U2: only while he is pointing at or holding something (the thing may move before the decision lands). With
        // nothing indicated every turn would photograph the whole desk for a decision that mostly says no look.
        if (deskLine && deskFact?.indicated) desk.prepare?.();
        if (active && !preferred && !deterministicIntent(text) && preScreen === 'none') {
          if (!followUp) speculative = speculateApple(text, context);
          else if (headStartOn()) head = speculateQwen(text, context);
        }
        stateDecision = await timedWait(id, deskLine ? 'desk-decision' : 'routing-decision', typedDecision()).catch(e => {
          if (context.signal?.aborted) { (speculative as SpeculativeApple | null)?.drop(); (head as SpeculativeQwen | null)?.drop(); throw e; }
          return null;   // the decision failed: the turn goes on as an ordinary one (what was started alongside may still be kept)
        });
        if (deskLine && deskFact) {
          const said = stateDecision?.needsDeskLook ?? 'none', byModel = stateDecision?.tier === 'apple-model';
          desk.decided?.(said, !stateDecision || !byModel, Math.round(stateDecision?.routeMs ?? -1));
          // v6.8.8.1 C3: only Apple's own typed decision starts a scan; the keyword fallback never does. A look LocAI's
          // rule already read stays that look unless the decision says scan.
          if (said === 'scan' && byModel) { want = 'scan'; lookBy = 'router'; }
          else if (preScreen !== 'none') want = preScreen;
          else { want = said === 'scan' ? 'none' : said; lookBy = 'router'; }
          if (want === 'object' && !deskFact.indicated && !deskFact.holding) want = 'desk';   // nothing is indicated or held: the whole desk, numbers drawn on
          if (want !== 'none') { (speculative as SpeculativeApple | null)?.drop(); speculative = null; }   // the turn needs the model that sees
        }
      } else if (want === 'object' || want === 'desk') desk.prepare?.(want);
      // v6.8.8.1 C3: "TIA, scan this": LocAI starts the scan (the copy on the stage, else what Ty indicates) and says one
      // line: that it started, or why not. No model answers, and nothing says it is done before the file exists.
      if (want === 'scan') {
        const line = desk.scan ? await desk.scan() : 'Scanning works only while the Desk Lab is running.';
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'desk-scan', reason: 'The routing decision said to scan: LocAI started the scan, or said why it could not; no model answered.' });
        context.onText?.(line);
        return line;
      }
      if (deskFact) {
        let busy = null as JobBusy | null;
        if (want !== 'none') { noteTurnDoing(id, 'looking'); noteLookOnTurn(context.currentTurnId); }   // v6.8.8.2 R4: on the turn's record
        // v6.8.7.4 D4: the look is the turn's job (on top of C1: the picture is already being taken). Its insides are unchanged.
        const lookKind = want === 'none' ? null : want;
        const looked = lookKind == null ? true : await timedWait(id, 'desk-look', asTurnJob(context, { kind: 'desk-look', title: lookKind === 'desk' ? 'Looking at your desk' : 'Looking at what you’re showing me', input: text, turnOnly: true },
          signal => desk.look(lookKind, text, lookBy, undefined, signal), { result: ok => (ok ? 'Looked.' : 'Could not look.') })).catch(e => { if (e instanceof JobBusy) { busy = e; return false; } throw e; });
        if (busy) { const line = busyLine(busy); context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'job', reason: 'A look while a job you asked for is running: LocAI said so; one heavy job at a time.' }); context.onText?.(line); return line; }
        if (want !== 'none' && looked && context.currentTurnId) deskLookTurn = context.currentTurnId;   // U3 (item 7): this reply is answered from a desk look
        if (want !== 'none' && !looked) {   // v6.8.7.4 D1.1: Pause and Stop reach the look
          // Ty's desk-2 run: a refused look left Apple's model to answer "what is this?" with nothing to see (a minute of
          // silence and a reminders read). LocAI says why he couldn't look instead; no model answers blind.
          const why = desk.refusal();
          if (why) {
            context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'look', reason: 'A question about the desk, and the look could not be taken: LocAI said why; no model.' });
            context.onText?.(why);
            return why;
          }
        }
      }
      const routeOnce: TurnRouter = (t, c, st) => stateDecision ? Promise.resolve(stateDecision) : route(t, c, { ...st, ...hubState(hubFact), ...(errandQ ? { errandQuestion: errandQ } : {}) });
      const decision0 = lookFor(text) || lookRequest(text) || lookClarifying() || lookChoiceOwnsTurn(text, context.sessionId)
        ? { decisionId: `look-${Date.now().toString(36)}`, answer: 'qwen' as const, tier: 'rules' as const, intent: 'look', reason: 'A picture: the deep seat looks (Apple’s private cloud when it takes pictures, otherwise Apple on device; Qwen when you chose Qwen).' }
        : !inOpenDocument && fileSearchRequest(text)
          ? appleTools.includes('spotlight_search')
            ? { decisionId: `files-${Date.now().toString(36)}`, answer: 'apple' as const, tier: 'rules' as const, intent: 'file-search', reason: 'Finding files: Apple Intelligence searches your chosen folders itself (Spotlight tool, names only).' }
            : { decisionId: `files-${Date.now().toString(36)}`, answer: 'qwen' as const, tier: 'rules' as const, intent: 'file-search', reason: "Finding files uses LocAI's Spotlight route with your approval, which Qwen runs." }
          : calendarAsk
            ? { decisionId: `cal-${Date.now().toString(36)}`, answer: 'qwen' as const, tier: 'rules' as const, intent: 'calendar', reason: 'A calendar question (LocAI rule).' }
            // v6.8.6.3 Gate S round 2 (CORR-05): a calendar phrasing LocAI does not read host-first goes to Apple's calendar
            // tool by LocAI's rule (below), not by the router model's guess.
            : calendarToolRequest(text)
              ? { decisionId: `cal-${Date.now().toString(36)}`, answer: 'qwen' as const, tier: 'rules' as const, intent: 'calendar', reason: 'A calendar question LocAI does not read itself (LocAI rule): the model reads it with its tool.' }
              : null;
      const decided = decision0 ?? preferred ?? await timedWait(id, 'routing-decision', async (): Promise<RouteDecision> => {
        if (!active) return routeOnce(text, context, { appleReady });
        if (deterministicIntent(text)) return routeOnce(text, context, { appleReady });   // LocAI's own rule: no router model
        /* P1b (item 3): a turn that already carries something LocAI read for it (web pages for a lookup, a page or mail
           to summarize, a shelf, the Mac's own read) takes no second decision: the turn that asked for the read was the
           one judged. Who answers is read from state, not words: web page text (the research state, workingMode.ts) is
           answered by Qwen from the pages, so Apple is not asked and cannot hand a lookup's own answer up again (Ty's P1a
           answer 1); any other read is answered by Apple as a light turn, as such turns were before. */
        if (context.hostRead) {
          const research = workingStateOf(context).webPassages === true;
          return { decisionId: `read-${Date.now().toString(36)}`, answer: research ? 'qwen' : 'apple', tier: 'rules',
            reason: research ? "LocAI read web pages for this turn (LocAI's rule, no router model): Qwen answers from them."
              : "LocAI read something for this turn (LocAI's rule, no router model): Apple Intelligence answers from it, and hands it up to Qwen if it needs more." };
        }
        const arrangement: RoutingArrangement = 'parallel';
        /* P1b (item 3): after a turn Qwen answered. The decision is taken alongside Qwen's head start, and his words wait
           for it as head starts already do. Then: the state keeps the thread with Qwen, or the decision says who answers.
           A turn the decision gives to Apple here is a remark on the answer before it (P1a item 5: it carries the last
           exchange and no recalled memory). */
        if (followUp) {
          if (!stateDecision && !head && headStartOn()) head = speculateQwen(text, context);
          let d: RouteDecision;
          try { d = { ...(await typedDecision()), preScreen: 'follow-up', arrangement }; }
          catch (e) { head?.drop(); head = null; throw e; }
          if (threadStays && d.answer !== 'qwen') return { ...d, answer: 'qwen',
            reason: `${d.reason} ${continuing ? 'These words continue the turn before, which Qwen was answering: judged as the joined sentence, and Qwen keeps the thread.' : previousCutShort ? 'The reply before was cut short, so Qwen keeps the thread.' : 'The reply before asked you something, so Qwen keeps the thread.'}` };
          if (d.answer === 'apple' && d.tier === 'apple-model' && d.needsFreshInformation !== true) remarkRule = true;
          return d;
        }
        // A decision already taken for this turn (the desk, the Hub) is used; Apple's answer began alongside it.
        if (stateDecision) return { ...stateDecision, arrangement };
        const holdMs = opts.decisionHoldMs ?? DECISION_HOLD_MS;
        speculative = (speculative as SpeculativeApple | null) ?? speculateApple(text, context);
        const routed = typedDecision(); routed.catch(() => undefined);
        let timer: ReturnType<typeof setTimeout> | undefined;
        const first = await Promise.race([routed.then(d => ({ d }), e => ({ e })), new Promise<null>(res => { timer = setTimeout(() => res(null), holdMs); })]);
        clearTimeout(timer);
        if (first && 'e' in first) { speculative.drop(); speculative = null; throw first.e; }
        /* v6.8.8.2 Gate C (C1). Cause (turn apple-r1-aa4rci, 11-24, typed "When do the Pittsburgh Steelers play next?"):
           the decision took 2,504 ms, 4 ms past the hold, so Apple's light answer went ahead on a placeholder with no
           needs_fresh_information; the late decision was read only for about-Ty (B6, below), no lookup ran, and Apple
           invented a date. Apple's answer begun alongside is held (speculateApple: nothing is shown or spoken until it
           is adopted), so the decision is waited for a little longer, up to LATE_DECISION_CAP_MS in all, while her
           acknowledgement covers the wait. If it lands, it decides as any decision does (a lookup, Qwen or the deep
           seat drop the held answer); if it never lands, Apple's answer stands as before. */
        if (!first) {
          const capMs = Math.max(holdMs, opts.lateDecisionCapMs ?? LATE_DECISION_CAP_MS), heldAt = Date.now();
          let t2: ReturnType<typeof setTimeout> | undefined;
          const second = capMs > holdMs ? await Promise.race([routed.then(d => ({ d }), e => ({ e })), new Promise<null>(res => { t2 = setTimeout(() => res(null), capMs - holdMs); })]) : null;
          clearTimeout(t2);
          if (second && 'e' in second) { speculative.drop(); speculative = null; throw second.e; }
          if (second) return { ...second.d, arrangement, decisionWaitedMs: Date.now() - heldAt,
            reason: `${second.d.reason} The decision took longer than ${holdMs} ms; nothing had been shown or spoken, so it was waited for (up to ${capMs} ms in all).` };
        }
        if (!first) lateDecision = routed;
        if (!first) return { decisionId: `held-${Date.now().toString(36)}`, answer: 'apple', tier: 'rules', arrangement, decisionLate: true,
          reason: `The routing decision took longer than ${Math.max(holdMs, opts.lateDecisionCapMs ?? LATE_DECISION_CAP_MS)} ms, so Apple Intelligence's answer went ahead; he hands the question up to Qwen if it needs more.` };
        return { ...first.d, arrangement };
      }).catch(e => { (speculative as SpeculativeApple | null)?.drop(); (head as SpeculativeQwen | null)?.drop(); throw e; });
      // Gate S R2: a request to add, move or delete an event never goes to Apple's read tool (Round 2: Apple looped on
      // calendar_read four times and its generation failed); Qwen answers, and only the confirmed preview card writes.
      // v6.8.7.5 Gate 8: the decision says this is work for the Hub's crew, or is about one of TAI's Hub jobs. LocAI acts on
      // it through the Hub's own commands and says what happened; no model writes that reply. Null: not a Hub turn.
      const hubTaken = stateDecision as RouteDecision | null, hubDecided = decided as RouteDecision;
      const hubRead: RouteDecision | null = !hubFact || decision0 ? null : hubTaken?.workSize ? hubTaken : hubDecided.workSize ? hubDecided : null;
      if (hub && hubFact && hubRead && (hubRead.workSize === 'job' || (hubRead.hubRequest ?? 'none') !== 'none')) {
        /* v6.8.8.5 session 3 (Gate C3, T6). Cause (Astra): the settled-turn guard (v6.8.8.4 A3, below) covered only
           "what's waiting" and "save"; this branch never read it, so a fragment LocAI Voice had not settled ("build me a…")
           could start a paid Hub job, answer a crew question or stop a job. A Hub action waits for a settled turn as a host
           action does: she holds, saying nothing, and his next words join the turn. A report changes nothing and is not held. */
        const acts = hubRead.workSize === 'job' && (hubRead.hubRequest ?? 'none') === 'none' || ['start', 'answer', 'stop'].includes(String(hubRead.hubRequest));
        if (context.turnSettled === false && acts) {
          (speculative as SpeculativeApple | null)?.drop(); (head as SpeculativeQwen | null)?.drop();
          context.onRoute?.({ answeredBy: 'none', request: 'hold', hostDeferred: 'hub', reason: 'The routing decision read a Hub action on a turn LocAI Voice had not settled: not acted on; she keeps listening.' } as import('../sessionProtocol').TaiTurnRoute);
          brain.onEvent?.({ type: 'answered', decisionId: hubRead.decisionId, by: 'none' });
          return settle('none', '');
        }
        const said = await timedWait(id, 'hub', hub.run({ workSize: hubRead.workSize, hubRequest: hubRead.hubRequest, hubJob: hubRead.hubJob }, text, context, hubFact));
        if (said != null) {
          (speculative as SpeculativeApple | null)?.drop(); (head as SpeculativeQwen | null)?.drop();
          noteTurnPath(id, 'slow'); markTurn(id, 'routeDecided');
          brain.onEvent?.({ type: 'routed', decision: hubRead });
          context.onRoute?.({ hostAction: 'hub' } as import('../sessionProtocol').TaiTurnRoute);   // v6.8.8.7 s2 (J1): the Hub acted
          context.onRoute?.({ decisionId: hubRead.decisionId, tier: hubRead.tier, intent: 'hub', answeredBy: 'none',
            reason: `The routing decision read this as ${hubRead.workSize === 'job' && (hubRead.hubRequest ?? 'none') === 'none' ? 'work for the Hub’s crew (a job, by the amount of work)' : `about a Hub job (${hubRead.hubRequest})`}: LocAI acted through the Hub’s own commands and said what happened; no model wrote the reply.` });
          context.onText?.(said);
          return settle('none', said);
        }
      }
      const change = decided.intent === 'calendar' && calendarChangeRequest(text);
      const decision: RouteDecision = change ? { ...decided, answer: 'qwen' as const, reason: `${decided.reason} A calendar change request: Apple's calendar tool only reads, so Qwen answers; only the confirmed preview card writes.` }
        : decided.intent === 'calendar' && decided.answer === 'qwen' && appleTools.includes('calendar_read')
        ? { ...decided, answer: 'apple' as const, reason: `${decided.reason} Calendar: Apple Intelligence reads it itself (calendar tool).` }
        // Gate S R1 (CAL-02): Apple without its calendar tool cannot read the calendar, so it never answers a calendar turn.
        : decided.intent === 'calendar' && decided.answer === 'apple' && !appleTools.includes('calendar_read')
          ? { ...decided, answer: 'qwen' as const, reason: `${decided.reason} Calendar: Apple has no calendar tool now, so Qwen answers from LocAI's read.` }
          /* v6.8.8.7 s4 (P10): with the deep brain's turn tools on, its own look_up replaces the query writer: a turn that
             needs fresh facts goes to the deep seat, which searches with its own words (one call, not two). */
          : (decided as RouteDecision).needsFreshInformation === true && deepToolsOn(deepSeatNow(turnRef(context))) && decided.intent !== 'look'
            ? { ...decided, answer: 'qwen' as const, reason: `${decided.reason} Fresh facts with the deep brain's tools on: it looks them up itself.` }
            : decided;
      /* v6.8.8.7 s4 (H5, C5): his Mac command, read on this Mac beside the decision. LocAI runs it through the dispatcher
         (his "Asks first" / "On her own" pill decides) and says what it did in its own marked line; no deep brain is asked
         and nothing leaves the Mac. Not on a turn LocAI Voice did not settle (his next words join it). */
      /* v6.8.8.7 s5 (F4): the turn facts read this turn as his answer to the question an errand waits on: the errand reads
         its details and takes the turn. When it cannot use them, the errand keeps waiting and the turn goes on. */
      if (decision.answersErrand && errands && context.turnSettled !== false) {
        const line = await errands.revise(text, context).catch(() => null);
        if (line != null) {
          (speculative as SpeculativeApple | null)?.drop(); (head as SpeculativeQwen | null)?.drop();
          markTurn(id, 'routeDecided');
          context.onText?.(line);
          brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
          return settle('none', line);
        }
      }
      if (decision.command && context.turnSettled !== false) {
        (speculative as SpeculativeApple | null)?.drop(); (head as SpeculativeQwen | null)?.drop();
        noteTurnPath(id, 'slow'); markTurn(id, 'routeDecided');
        brain.onEvent?.({ type: 'routed', decision });
        const ran = await timedWait(id, 'mac-command', (opts.macCommand ?? runReadCommands)([decision.command, ...(decision.commandThen ? [decision.commandThen] : [])], withPhraser(text, context)));
        if (!ran.tried) {
          brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
          return settle('none', ran.said);
        }
        // s4 (R4): no match: the turn goes on to the deep brain, told what was tried (after anything LocAI did say).
        context.onRoute?.({ decisionId: decision.decisionId, answeredBy: 'qwen', reason: 'The on-device read named a Mac command LocAI could not do (no match), so the deep brain answers, told what was tried.' } as import('../sessionProtocol').TaiTurnRoute);
        const out = await qwen.respond(text, await assisted({ ...context, cloudAuto: undefined, tried: ran.tried }));
        brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'qwen' });
        return settle('qwen', ran.said && out ? `${ran.said} ${out}` : ran.said || out);
      }
      // s4 (R4): the read named a command it could not make: whoever answers is told what was tried (the deep brain reads it).
      if (decision.commandTried) context = { ...context, tried: decision.commandTried };
      // v6.8.8 P1a (item 4): the responders read the decision's intent for the working state (planning), never the words.
      if (decision.intent) context = { ...context, routeIntent: decision.intent };
      /* v6.8.8 P1b (item 4): an honest "I don't know" about Ty is an answer. Cause: on Ty's 11-21 turn "What am I building
         above my desk?" (nothing in memory) Qwen asked what he meant, that was caught as a non-answer to a complete
         question, and Apple's private cloud was asked, which could not know either: 14.5 s to first sound. Read from
         state, not words: the typed decision calls the turn a question about what TAI remembers of him (intent memory),
         and recall brought nothing for it. Then a reply that says so, or asks him, stands: no non-answer escalation and
         no cloud. A hand-up is still a hand-up. */
      /* v6.8.8 Gate T corrective (item 6b): read from the recall's own state, not the decision's intent. Cause: on Ty's
         11-22 turn the decision called the same question planning, so the rule above did not apply. Now: recall ran for
         this turn and brought nothing, and the decision asked for neither fresh information nor a frontier model. Then
         a don't-know or a question back is an answer (it is not judged as a non-answer, for Apple or Qwen). The private
         cloud is still kept from a turn the decision calls a memory question (P1b's rule, unchanged); a turn that
         needs deep thought still goes up by the route as before. */
      /* v6.8.8 Gate A2 (A2-3, GATE_A item 3): from the decision's about_ty field, not from recall's state. Cause: "nothing
         recalled, not fresh, not frontier" was true on every general question (Ty's conversation tai-mws71spg-aqgq49:
         all six turns, octopuses and the sky included), so the cloud and the clarifying escalation were kept from them.
         Now an about-Ty turn that does not need fresh information: both models get the about-Ty line for this turn
         (router/conversation.ts ABOUT_TY_TURN_LINE), a don't-know or a question back is its answer (no non-answer
         escalation, no cloud), and an answer begun before the decision (Apple's speculative answer, Qwen's head start)
         is not kept, because it was begun without the line. Every other turn escalates as before P1b item 4. */
      let ownThings = decision.aboutTy === true && decision.needsFreshInformation !== true;
      if (ownThings) context = { ...context, aboutTy: true };
      // v6.8.8.6 session 5B (R6): a question about him whose recall supplied nothing is answered from her memories of him.
      if (ownThings && !context.memory) {
        const about = await timedWait(id, 'memory-about-him', (opts.aboutHim ?? aboutHimRecall)(context.signal, context.currentTurnId));
        if (about) { context = { ...context, memory: about, recallRan: true }; context.onRoute?.({ memory: { recalled: about.full.ids.length, basis: 'keyword', ms: about.ms, aboutHim: true } } as import('../sessionProtocol').TaiTurnRoute); }
      }
      /* v6.8.8.6 session 6B (C3): he told her something to keep (the turn facts: intents.ts keepAsked; under n1a, live,
         never), or this is his turn right after she kept something. memory/keepTold.ts keeps it, or reads his correction of
         it, before the reply, with the noticer's read and rules, and the reply seat gets one line of what was kept. Not on a
         turn LocAI Voice did not settle. An answer begun before this (Apple's speculative one, Qwen's head start) was begun
         without the line, so it is not kept. Under n1s a save the keep did not take goes on to the save flow below. */
      const keepWay = decision.tier === 'apple-model' && context.turnSettled !== false ? keepAsked(decision.request) : null;
      const keptBefore = takeJustKept(context.sessionId);
      let keptNow = false;
      if ((keepWay || keptBefore) && opts.keep !== null) {
        const k = await (opts.keep ?? keepThisTurn)({ text, asked: !!keepWay, prior: keptBefore, ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.signal ? { signal: context.signal } : {}) });
        if (k.outcome !== 'no-correction') context.onRoute?.({ kept: { outcome: k.outcome, ...(k.memoryId ? { memoryId: k.memoryId } : {}), ...(k.refused ? { refused: k.refused.slice(0, 60) } : {}) } } as import('../sessionProtocol').TaiTurnRoute);
        keptNow = k.outcome === 'kept' || k.outcome === 'already' || k.outcome === 'corrected' || k.outcome === 'removed';
        if (k.line && (keptNow || keepWay === 'keep')) context = { ...context, kept: k.line };
      }
      // A speculative Apple answer is kept only for a plain Apple turn; anything else (Qwen, the cloud, fresh information,
      // a calendar turn) cancels it before a word was shown or spoken.
      const spec = speculative as SpeculativeApple | null;
      const adopt = !!spec && decision.answer === 'apple' && decision.intent !== 'calendar' && decision.needsFreshInformation !== true
        && !(remarkRule && context.memory) && !ownThings && !context.kept;   // P1a (item 5): an answer begun with recalled memory is not a remark's answer
      if (spec && !adopt) spec.drop();
      // v6.8.7.4 D1.1: Qwen's head start is kept only when the decision is plainly Qwen's; otherwise it ends unheard, unshown.
      let headStart = head as SpeculativeQwen | null;
      // After the web or the private cloud answered, the fact carries no `answeredBy` (the reducer keeps the one already
      // reported), so the drop never relabels who answered.
      const dropHead = (answered = false) => { if (headStart) { headStart.drop(); headStart = null; context.onRoute?.((answered ? { headStart: 'dropped' } : { answeredBy: decision.answer, headStart: 'dropped' }) as import('../sessionProtocol').TaiTurnRoute); } };
      if (headStart && !(decision.answer === 'qwen' && decision.intent !== 'calendar' && !ownThings && !context.kept)) dropHead();
      // The floor's reading of the turn: light is LocAI's own rule sending it straight to Apple for a short answer.
      // P1b (item 3): also when the typed decision calls the turn light and Apple's (tier apple-model). Before, only a
      // turn LocAI's own rules sent to Apple was light, and a turn the decision gave him ran with the full tool prompt.
      const path = decision.answer === 'apple' && appleReady && decision.intent !== 'calendar' && decision.intent !== 'file-search' ? 'light' as const : 'slow' as const;
      noteTurnPath(id, path);
      if (decision.intent === 'look') noteTurnDoing(id, 'looking');
      markTurn(id, 'routeDecided');
      brain.onEvent?.({ type: 'routed', decision });
      const { answer: _answer, ...facts } = decision;
      context.onRoute?.({ ...facts, answeredBy: decision.answer, path, ...(continuing ? { joined: true } : {}), ...(ownThings ? { ownThings: true } : {}), ...(context.resumedHold ? { resumedHold: true } : {}) });
      /* v6.8.8.3 Gate 0 (G0.2, item 3). Cause of sleep's `intent: unknown`: a turn answered while the decision was held
         (`decisionLate`, the placeholder above) recorded no intent, and the decision's own intent was never written when
         it landed, so the record read `unknown` everywhere it is counted. Now the landed decision's intent is recorded on
         the turn (the reducer merges it; a reply already finished keeps its record as it was). */
      const heldFor = decision.decisionLate ? lateDecision as Promise<RouteDecision> | null : null;   // set inside the decision's closure above
      if (heldFor) void heldFor.then(late => { if (late?.intent) context.onRoute?.({ intent: late.intent } as import('../sessionProtocol').TaiTurnRoute); }, () => undefined);
      /* v6.8.8.2 F2 (Ty's tai-mwwhxzon-sfv0w7 u9, "Give me a second" heard as "me a second."): a hold was answered. The
         typed decision's `request` reads it (router v5); no phrase list. Only Apple's own typed decision holds a turn:
         nothing is said, nothing begun alongside is kept. */
      /* v6.8.8.2 R5: the guard. A turn that answers her own question or offer is an answer, never a hold, whatever the
         field says; the route says the guard acted. */
      if (decision.request === 'hold' && decision.tier === 'apple-model' && answersHer) {
        context.onRoute?.({ answeredBy: decision.answer, requestGuard: 'answers-her-question', reason: `${decision.reason} The routing decision read a hold, but this turn answers her own question, so it is answered.` } as import('../sessionProtocol').TaiTurnRoute);
      } else if (decision.request === 'hold' && decision.tier === 'apple-model') {
        spec?.drop(); dropHead(true);
        /* v6.8.8.6 session 4 (S2): a hold is never silence. She says once, in a word or two of her own, that she is waiting
           (floor/holdLine.ts), and listens; his next words still join the turn. Silent only when the line could not be
           written, the turn already resumed a hold, or LocAI Voice had not settled it; the route says which. */
        context.onRoute?.({ answeredBy: 'none', reason: 'The routing decision read this as a hold (Ty asked her to wait): she says she is waiting and listens; no answer.' } as import('../sessionProtocol').TaiTurnRoute);
        const held = await (opts.holdLine === null ? Promise.resolve({ line: '', outcome: 'no-voice' as const }) : sayHold(context, text, opts.holdLine ? { write: opts.holdLine } : {}));
        if (!held.line) context.onRoute?.({ holdLine: held.outcome } as import('../sessionProtocol').TaiTurnRoute);
        brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
        return settle('none', held.line);
      }
      /* v6.8.8.2 E2: "what's waiting?" read by the typed decision (request waiting): the popover opens and she says what is
         open, as LocAI's own line (host-marked). E3: "save this" (request save): the save flow (save/saveThis.ts), which
         shows Ty exactly what goes where and saves only on his approval. Only Apple's own typed decision does either. */
      /* v6.8.8.4 A3 (Ty's 11-29 sessions: three fragments of his sentences read as "what's waiting", and she opened the
         drawer each time). A host action waits for a settled turn: on a turn LocAI Voice never settled (the page's
         helper-silent guard answered it, `turnSettled: false`) "what's waiting" and "save" are not acted on; she holds,
         saying nothing, and his next words join the turn. "Think harder" and "ask Qwen" are not taken from it. From the
         turn's own field, never its words. */
      const unsettled = context.turnSettled === false;
      if (unsettled && (decision.request === 'waiting' || decision.request === 'save') && decision.tier === 'apple-model') {
        spec?.drop(); dropHead(true);
        context.onRoute?.({ answeredBy: 'none', request: 'hold', hostDeferred: decision.request, reason: `The routing decision read "${decision.request === 'waiting' ? "what's waiting" : 'save this'}" on a turn LocAI Voice had not settled: not acted on; she keeps listening.` } as import('../sessionProtocol').TaiTurnRoute);
        brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
        return settle('none', '');
      }
      if (decision.request === 'waiting' && decision.tier === 'apple-model') {
        spec?.drop(); dropHead(true);
        const opened = openWaiting(), line = waitingLine(waitingLabel(), opened);
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `The routing decision read "what's waiting": ${opened ? 'the popover opened' : 'said where it is'}.`, host: { kind: 'status', whole: true }, ...(opened ? { hostAction: 'waiting' } : {}) } as import('../sessionProtocol').TaiTurnRoute);   // v6.8.8.7 s2 (J1): what LocAI did
        context.onText?.(line);
        brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
        return settle('none', line);
      }
      if (decision.request === 'save' && decision.tier === 'apple-model' && opts.save !== null && !(keepWay && keptNow)) {
        spec?.drop(); dropHead(true);
        const line = await (opts.save ?? saveThis)(text, context, { write: (prompt, signal) => writeWithDeepSeat(prompt, context, signal) });
        context.onRoute?.({ hostAction: 'save' } as import('../sessionProtocol').TaiTurnRoute);   // v6.8.8.7 s2 (J1): the save flow started
        brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
        return settle('none', line);
      }
      /* v6.8.8.6 session 3 (C4): "continue where you stopped", read by the typed decision (request resume; no phrase list).
         She says the unheard rest of her last interrupted reply as she wrote it (generatedText after heardText, from the
         sentence he was cut off in), with that reply's sources and intent on the route, so its pills show and a follow-up
         about those pages is still a web follow-up. Nothing unheard (no interrupted reply, or he heard it all): answered as
         any turn, and the route says so. Not on a turn LocAI Voice did not settle. */
      /* v6.8.8.6 session 5B (R4, R4c). tai-mxc8s1ad r6: "Sure, go ahead." after her "Want me to look?" was read as resume,
         nothing was searched, and the deep seat said it would search and report back; r7: "That didn't work. Can you try
         again?" was searched as those words. Causes: an offer was state that only a seat's unmet web call could set (the
         deep seat's own offer never was one), and the resume request was read before any offer. His turn after a reply
         of hers that asked him something, or after a search, now goes to the query writer first, with that exchange; it
         returns the search (what she offered, the same subject worded better, the word he spelled out) or that none is
         asked, and only then are resume and the rest read. */
      const prevReply = [...(context.history ?? [])].reverse().find(t => t.role === 'assistant' && t.id !== context.currentTurnId && (t.generatedText.trim() || t.route)) as (TaiTurnV1 & { route?: { lookup?: { followUp?: boolean } } }) | undefined;
      const afterSearch = !!prevReply?.route?.lookup && prevReply.route.lookup.followUp !== true;
      /* v6.8.8.7 s4 (P10): her offer to look, from state, not words: her last reply was made on a turn that wanted the web
         and got none (route.webWanted), so she was told to say so and offer. Any other question of hers is not an offer. */
      const herOffered = answersHer && (prevReply?.route as { webWanted?: boolean } | undefined)?.webWanted === true;
      const toolsLook = deepToolsOn(deepSeatNow(turnRef(context)));
      let exchangeAsked = false, exchangeOutcome: FreshLookupOutcome | 'no-report' | null = null;
      /* v6.8.8.6 session 6B (C1): this path starts a search only for his yes to her offer or a retry (the writer says which,
         queryWriter.ts startsSearch); telling her something, answering a question of hers that offered nothing, or asking
         her to remember something never does. A turn the decision marked fresh is looked up by the fresh path below. */
      if (context.freshLookup && !context.hostRead && !unsettled && !toolsLook && writerAsked({ fresh: false, herOffered, afterSearch }) && decision.needsFreshInformation !== true) {
        exchangeAsked = true;
        let told: FreshLookupOutcome | null = null;
        dropHead();
        const web = await timedWait(id, 'web-lookup', context.freshLookup({ fromExchange: true, herAsked: answersHer }, o => { told = o; }));
        exchangeOutcome = told ?? (web != null ? 'answered' : 'no-report');
        if (web != null) { spec?.drop(); dropHead(true); brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: decision.answer }); return settle(decision.answer, web); }
      }
      if (decision.request === 'resume' && decision.tier === 'apple-model' && !unsettled) {
        const rest = unheardRest(context.history);
        if (rest) {
          spec?.drop(); dropHead(true);
          const was = rest.route;
          context.onRoute?.({ answeredBy: 'none', tier: 'rules', request: 'resume', resumed: { responseId: rest.responseId, fromChar: rest.fromChar },
            ...(was?.intent ? { intent: was.intent } : {}), ...(was?.webLookup ? { webLookup: was.webLookup } : {}),
            reason: `The routing decision read "go on from where you stopped": the rest of her interrupted reply that Ty did not hear (${rest.text.length} characters), as she wrote it.` } as import('../sessionProtocol').TaiTurnRoute);
          context.onText?.(rest.text);
          brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
          return settle('none', rest.text);
        }
        context.onRoute?.({ resumeNothing: true } as unknown as import('../sessionProtocol').TaiTurnRoute);
      }
      /* v6.8.8.6 session 5A (Gate F2, F4): he asks her to do an errand for him (the turn facts' act_for_me, read by Apple's
         typed call, never by words). When it is one she can carry (it needs a trip's days), she finds the trip in the
         sources he approved and says what she found, with each source, and what is missing; the errand is kept by the
         launcher and shows on Today. Otherwise (null) the turn is answered as before. Not on a turn LocAI Voice did not
         settle; nothing is pressed on any page. */
      if (decision.actForMe && decision.tier === 'apple-model' && !unsettled && errands) {
        const line = await (errands.turn ?? errands.start)(text, context).catch(() => null);   // v6.9 s6 (A1): what waits first, then something new
        if (line != null) {
          spec?.drop(); dropHead(true);
          context.onText?.(line);
          brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'none' });
          return settle('none', line);
        }
      }
      // v6.8.8.2 (B7, B9): "think harder" and Qwen by name reach the deep seat as the decision read them.
      if ((decision.request === 'deeper' || decision.request === 'qwen') && !unsettled) context = { ...context, routeRequest: decision.request };
      /* v6.8.8 P1a (item 5): a remark answers the last reply, not long-term memory. Cause: on Ty's 11-21 transcript
         ("Yeah, sure, go ahead." after Qwen offered to search) the remark rule sent the turn to Apple with 7 recalled
         memories (scores 0.30 to 0.55), and Apple answered about one of them. Recall runs before this brain decides
         (memory/withMemory.ts wraps it), so the order does not allow skipping it: the recalled list is discarded here, for
         whichever model answers the turn, and the record says so. The last exchange still reaches the model (Apple's
         catch-up, or its own transcript; Qwen's history). Every other turn's memory is unchanged. */
      if (remarkRule && context.memory) {
        const m = context.memory;
        context.onRoute?.({ answeredBy: decision.answer, memory: { recalled: 0, basis: m.full.basis === 'none' ? 'keyword' : m.full.basis, ms: m.ms, ids: [], scores: [], withheld: { count: m.full.ids.length, reason: 'remark' } } });
        noteRecall(context.currentTurnId, []);   // nothing recalled reached the reply, so none of it is judged as used
        context = { ...context, memory: undefined };
      }
      // v6.8.6 Gate B: a deep or frontier-level turn may go to Apple Cloud first (withCloudLanes decides from the typed
      // route; a failure is recorded there and this turn continues below with the brain the route chose).
      // v6.8.7.1 Gate 3 (D3): a turn that needs fresh information is looked up on the web first, when Ty turned
      // web pages on (browser/webLookup.ts). Null: web pages are off or the turn is not fresh; answer as before.
      /* v6.8.8 U4 (item 1): a current question reaches the web without the typed decision. Cause: the lookup just below
         ran only when the decision set needsFreshInformation; a turn LocAI's own rules sent on without one (the follow-up
         rule, the remark rule, the light pre-screen) had no way to it. Either model may now reply with the typed hand-up
         (conversation.ts CURRENT_FACTS_SENTINEL): nothing of it is shown or spoken, LocAI runs this same lookup, and that
         answer is the turn's. `canLookUp`: this turn has a lookup to run. `webAsked`: it was already run this turn (web
         pages off or nothing to look up), so it is not offered or run a second time. */
      const canLookUp = !!context.freshLookup && !context.hostRead;
      let webAsked = exchangeAsked;   // R4: the query writer already read this turn (it asked for no search, or found nothing)
      /* v6.8.8 P1a (item 2): what the lookup for a hand-up did, from the lookup itself, set after it ran. Cause: the
         current-facts reason was written when Apple handed up, before any lookup, and said "web pages are off or there
         was nothing to look up" whatever then happened. On Ty's "of Australia?" turn the web answered and the record
         still carried it: the pages' answer is written through this brain again (webLookup.ts answerFromDocs, with a
         host read and no lookup of its own), Apple handed that inner turn up too, and its reason stayed on the turn. */
      let lookupOutcome: FreshLookupOutcome | 'not-offered' | 'no-report' | 'hand-up' | null = exchangeOutcome;
      const currentFactsReason = (): string => {
        const head = 'Apple handed this question up (it needs current or online facts)';
        switch (lookupOutcome) {
          case 'answered': return `${head}; LocAI looked it up on the web and answered from the pages.`;
          case 'nothing-found': return `${head}; LocAI looked it up on the web, found nothing it could use, and said so.`;
          case 'refused': return `${head}; LocAI's web search was refused, and it said why.`;
          case 'stopped': return `${head}; Ty stopped the lookup.`;
          case 'asked-first': return `${head}; this conversation holds private-source facts, so LocAI asked before searching.`;
          case 'off': return `${head}; web pages are off, so nothing was searched and Qwen answered.`;
          case 'no-query': return `${head}; its words gave LocAI nothing to search for, so Qwen answered.`;
          case 'hand-up': return `${head}; a hand-up starts no search (session 6B, C1), so the deep seat answered and offers to look it up if he wants.`;
          case 'not-offered': return context.hostRead ? `${head}; this turn answers from what LocAI read for it and has no lookup of its own, so Qwen answered from the same.` : `${head}; this conversation has no web lookup, so Qwen answered.`;
          default: return `${head}; LocAI's lookup gave no answer, so Qwen answered.`;
        }
      };
      const handUpFact = (by: 'apple' | 'qwen', web: 'answered' | 'none' | 'not-offered') => context.onRoute?.({ handUp: { by, why: 'current-facts', web } } as import('../sessionProtocol').TaiTurnRoute);
      /* v6.8.8.6 session 6B (C1): a seat's hand-up never starts a search (whether to look has two sources: the decision's
         needs-fresh field and his yes to her offer or a retry). Apple's hand-up goes to the deep seat; the deep seat is not
         offered the hand-up at all, and is told to say when it lacks current facts and offer to look (NO_LATER_LINE), so
         his yes then searches through the query writer. */
      const lookUpForHandUp = async (by: 'apple' | 'qwen'): Promise<string | null> => {
        lookupOutcome = canLookUp ? 'hand-up' : 'not-offered';
        handUpFact(by, canLookUp ? 'none' : 'not-offered');
        context.onRoute?.({ webWanted: true } as import('../sessionProtocol').TaiTurnRoute);   // P10: she offers to look; his yes goes to the writer
        return null;
      };
      /* v6.8.8.2 Gate F (F1): the pages read for the answer before are reused only when the typed decision says this turn
         continues that topic; otherwise the turn is a fresh one and gets its own lookup when it needs one (below). */
      if (context.webFollowUp && !webAsked && !context.hostRead && decision.tier === 'apple-model' && decision.continuesTopic === true) {
        dropHead();
        const f = await context.webFollowUp();
        if (f != null) { spec?.drop(); dropHead(true); brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: decision.answer }); return settle(decision.answer, f); }
      }
      if (context.freshLookup && decision.needsFreshInformation === true && !context.hostRead && !exchangeAsked && !toolsLook) {
        /* v6.8.8 Gate T corrective (item 8). Ty's 11-22 turn "What can you tell me about the latest ChatGPT models?":
           the decision asked for fresh information, two pages were read, the reply was only "Looking that up." and no
           answer followed. Cause, from the code (his receipt was not read here): the turn followed one Qwen answered, so
           Qwen had a head start, and a head start was kept through the lookup whenever the decision's answer was Qwen.
           A held head start stops reading its stream at the first word (qwenResponder.ts `decided`), so Qwen's one
           request stays in flight; the pages' answer is written by Qwen through this brain again (webLookup.ts
           answerFromDocs), and that request could not start behind the held one. The head start is now ended before
           the lookup begins. If the lookup gives nothing (web pages off), Qwen is asked afresh. */
        dropHead();
        webAsked = true;
        let told: FreshLookupOutcome | null = null;
        const web = await timedWait(id, 'web-lookup', context.freshLookup(decision, o => { told = o; }));
        lookupOutcome = told ?? (web != null ? 'answered' : 'no-report');
        // P10: the turn wanted the web and the web did not answer it: whoever answers says so and may offer to look.
        if (web == null && (told as FreshLookupOutcome | null) !== 'nothing-found') context.onRoute?.({ webWanted: true } as import('../sessionProtocol').TaiTurnRoute);
        if (web != null) { dropHead(true); brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: decision.answer }); return settle(decision.answer, web); }
      }
      if (context.cloudAuto && !adopt && decision.intent !== 'look' && !ownThings) {   // a turn with a picture never goes up; nor one only Ty can answer (Gate A2: about_ty)
        const cloud = await timedWait(id, 'private-cloud', context.cloudAuto(decision, 'route'));
        if (cloud != null) { dropHead(true); brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'cloud' }); return settle('cloud', cloud); }
      }
      let escalationReason: string | undefined, overWindow: AppleOverWindow | null = null, appleWantsWeb = false;
      // v6.8.8.2 F4 (below): Apple's own typed decision said this needs no fresh information.
      const decidedNotFresh = decision.tier === 'apple-model' && decision.needsFreshInformation === false;
      if (decision.answer === 'apple' && appleReady && decision.intent === 'calendar' && appleTools.includes('calendar_read')) {
        // Gate S R1 (CAL-02): a calendar answer must come from a calendar read. Apple's reply is held (not streamed) until
        // its tool receipts show calendar_read answered ok; otherwise Qwen answers from LocAI's own governed read (or
        // says it could not read), so TAI never presents an unread calendar as fact.
        let tools: Array<{ capability: string; outcome: string; range?: { start: string; end: string } }> = [];
        try {
          // Gate S round 3 (TOOLS-01): only the calendar tool may run, and the model is told to read now rather than answer
          // from earlier turns (round 2 B.4: right after a host-first read of the same day, Apple answered without the tool).
          const out = await apple.respond(text, { ...context, cloudAuto: undefined, toolFocus: 'calendar', onText: undefined, onRoute: (r) => { if (r.tools) tools = r.tools; context.onRoute?.(r); } });
          keepAppleRef(context.currentTurnId, apple.lastReplyRef?.() ?? null);   // R2b (a hand-up word below takes it out again)
          const reads = tools.filter(t => t.capability === 'sense.calendar.read' && (t.outcome === 'ok' || t.outcome === 'repeat'));
          if (reads.length) context.onRoute?.({ answeredBy: 'apple', read: 'model-tool' });   // v6.8.6.3: receipts say how the read happened
          // Gate S R2: the held reply must agree with what was read: a year or month outside every read range (and today)
          // is a contradiction, so the reply is not shown.
          const wrong = reads.length ? calendarReplyContradicts(out, reads.flatMap(t => t.range ? [t.range] : [])) : null;
          // Gate T corrective (item 4): every Apple reply is judged for a hand-up word before it is shown or spoken.
          const handWord = nonAnswer(text, out, { sentinel: true, currentFacts: true, only: 'hand-ups' });
          if (handWord) { apple.discardReply?.(apple.lastReplyRef?.() ?? null); context.onRoute?.({ answeredBy: 'apple', nonAnswer: { by: 'apple', kind: handWord.kind } }); escalationReason = "Apple replied to a calendar question with a hand-up word; it was not shown or spoken, and Qwen answered from LocAI's read."; }
          else if (reads.length && wrong) escalationReason = `Apple's calendar answer named ${wrong}, which is not what LocAI read; Qwen answered from LocAI's read.`;
          else if (reads.length) {
            context.onText?.(out);
            brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'apple' });
            return out;
          }
          else escalationReason = tools.length ? `Apple's calendar tool call did not return events (${tools.map(t => t.outcome).join(', ')}); Qwen answered from LocAI's read.` : "Apple answered a calendar question without reading the calendar; Qwen answered from LocAI's read.";
        } catch (e) {
          if (context.signal?.aborted) throw e;
          if (e instanceof AppleUnavailable) appleReady = false;
          escalationReason = `Apple failed on a calendar question (${String((e as Error).message ?? e).slice(0, 120)}); Qwen answered.`;
        }
      } else if (decision.answer === 'apple' && appleReady) {
        try {
          // v6.8.6.3 Gate S round 2 (CORR-04): a simple turn LocAI recognized (LocAI rule, no router model) gets no tools.
          const simple = decision.tier === 'rules' && !!decision.intent && SIMPLE_INTENTS.has(decision.intent);
          // v6.8.7.3 D1: an ordinary Apple turn may hand the question up (the exact sentinel), and a non-answer is caught
          // before it is shown or spoken; either way Qwen answers. Simple turns LocAI recognized are answered as before.
          /* v6.8.8 Gate T corrective (item 4): "thanks" (typed) was answered aloud with Apple's hand-up word. Cause: a
             simple turn was the one Apple path with no reply gate, and its prompt carries no hand-up line; the word came
             from the session's own history, where every earlier Apple reply was kept, the hand-ups and the answers begun
             alongside a decision and then dropped. Both halves are closed: every Apple reply is now judged for a hand-up
             word before a character is shown or spoken (a simple turn for nothing else, and it is still not offered the
             hand-up), and a caught or dropped reply is taken out of the history Apple sees (appleBrain.ts discardReply). */
          const r = adopt && spec ? await spec.adopt()
            : simple ? await appleAnswer(text, { ...context, toolScope: 'none' as const, light: true }, undefined, { exitLine: false, only: 'hand-ups' })
            : await appleAnswer(text, path === 'light' ? { ...context, light: true } : context, undefined, ownThings ? { only: 'hand-ups' } : {});
          if ('out' in r) {
            if (apple.model) context.onRoute?.({ answeredBy: 'apple', answeredModel: apple.model });   // the label names who answered
            brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'apple' });
            return settle('apple', r.out);
          }
          /* v6.8.8.1 B6 (F4). Cause: when the decision misses the hold, the turn runs on a placeholder with no about_ty, so
             Apple's answer is begun and judged without the about-Ty line, a don't-know escalates, and the real decision is
             only recorded. Of GATE_A2's two ways out, this one adds no time to ordinary turns: the late decision is read
             here, where Apple's reply was caught and so was neither shown nor spoken, and only if it has already landed
             (it almost always has: Apple's reply took longer). If it says the turn is about Ty, Apple is asked again with
             the line, and from here the turn follows the about-Ty rules (a don't-know stands; no cloud). Starting the
             decision first would add its time to every turn under contention. */
          const latePending = lateDecision as Promise<RouteDecision> | null;   // set inside the decision's closure above
          if (decision.decisionLate && latePending && !ownThings && !simple) {
            const late = await Promise.race([latePending.catch(() => null), new Promise<null>(res => setTimeout(() => res(null), 0))]);
            if (late?.aboutTy === true && late.needsFreshInformation !== true) {
              ownThings = true; context = { ...context, aboutTy: true };
              context.onRoute?.({ answeredBy: 'apple', reason: 'The routing decision came late and said the question is about Ty; Apple’s first reply had not been shown or spoken, so Apple was asked again with the about-Ty line.' } as import('../sessionProtocol').TaiTurnRoute);
              const again = await appleAnswer(text, path === 'light' ? { ...context, light: true } : context, undefined, { only: 'hand-ups' });
              if ('out' in again) {
                if (apple.model) context.onRoute?.({ answeredBy: 'apple', answeredModel: apple.model });
                brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'apple' });
                return settle('apple', again.out);
              }
            }
          }
          // v6.8.8.2 F4 is the deep seat's (below). Apple's own hand-up stays as v6.8.8 made it: the small model saying it
          // lacks the facts (and the way "go ahead" after her offer reaches the web, P1a and the v6.8.8 close F2).
          appleWantsWeb = !simple && r.caught.kind === 'current-facts';
          // v6.8.8 P1a (item 2): the current-facts reason is set below, once the lookup has run, from what it did.
          escalationReason = simple && r.caught.kind !== 'repeat' ? 'Apple replied to a simple turn with a hand-up word (it was not offered one); it was not shown or spoken, and Qwen answered.'
            : r.caught.kind === 'sentinel' ? 'Apple handed this question up (it needs more than a short answer); Qwen answered.'
            : appleWantsWeb ? undefined
            : `Apple's reply was not an answer (it ${r.caught.reason}); it was not shown or spoken, and Qwen answered.`;
          context.onRoute?.({ answeredBy: 'apple', nonAnswer: { by: 'apple', kind: r.caught.kind } });
        } catch (e) {
          if (context.signal?.aborted) throw e;
          if (e instanceof AppleOverWindow) overWindow = e;   // nothing was sent to Apple's model
          else if (e instanceof AppleGuardrailRefusal) { escalationReason = 'Apple guardrail declined; Qwen answered.'; context.onRoute?.({ guardrail: { by: 'apple' } } as import('../sessionProtocol').TaiTurnRoute); }   // Gate S (S2): on the record
          else if (e instanceof AppleUnavailable) { appleReady = false; escalationReason = `Apple became unavailable (${e.message}); Qwen answered.`; }
          else escalationReason = `Apple failed (${String((e as Error).message ?? e).slice(0, 160)}); Qwen answered.`;
        }
      }
      // v6.8.7.4 D1.5: Apple failed, declined or handed the turn up: from here it is a slow turn (the acknowledgment may
      // speak), and Qwen starts at once.
      if (escalationReason || overWindow || appleWantsWeb) noteTurnPath(id, 'slow');
      // v6.8.8 U4: Apple's typed hand-up. LocAI looks it up; that answer is the turn's. Null (web pages off, nothing to
      // look up, or no lookup on this turn): the turn goes on to Qwen, as a hand-up did before.
      if (appleWantsWeb) {
        const web = await lookUpForHandUp('apple');
        escalationReason = currentFactsReason();
        // The lookup's reply is the turn's: the reason goes on the record last, so it is the one the turn keeps.
        if (web != null) { context.onRoute?.({ escalationReason } as import('../sessionProtocol').TaiTurnRoute); dropHead(true); brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: decision.answer }); return settle(decision.answer, web); }
      }
      /* v6.8.8.2 F4 (Ty's tai-mwwhxzon-sfv0w7: "What do you think about the SM7B for recording vocals?"). The rule that
         sent an opinion question to the web: v6.8.8 U4's typed hand-up. The deep seat was offered the hand-up line on every
         turn LocAI could look up, used it, and LocAI ran the lookup although Apple's typed decision had said
         needs_fresh_information false. The typed decision's fresh-information call now decides: when Apple's own decision
         said not fresh, the deep seat is not offered the hand-up, and a hand-up that still comes (a head start begun with
         the line before the decision) runs no lookup: it is not shown or spoken, and the deep seat is asked again without
         the line. A turn without a typed decision (rules, a late or failed decision) is as before. */
      const taken = headStart; headStart = null;
      if (taken) context.onRoute?.({ answeredBy: 'qwen', headStart: 'adopted' });
      // v6.8.8 U4: Qwen is given the typed hand-up only on a turn LocAI could still look up: never one with a picture, a
      // calendar or host read, or one whose lookup already came back empty. A head start carries what it was started with.
      // v6.8.8.2 Gate F (F1): his reply to her offer keeps the hand-up line however the decision's fresh call read it (Q6).
      const qwenExit = taken ? taken.exit : false;   // C1: the hand-up line is offered to no seat; a hand-up starts no search
      const qwenContext = taken ? null : withSenses(await assisted({ ...context, cloudAuto: undefined }), await timedWait(id, 'senses', senseTurn(calendarAsk ? 'calendar' : decision.intent, context, text)));
      // R4c: a turn not offered the hand-up is told nothing runs after its reply (it cannot search or report back later).
      const askQwen = (onText?: (d: string) => void): Promise<string> => taken ? taken.adopt(onText) : qwen.respond(text, { ...qwenContext!, ...(qwenExit ? { currentFactsExit: true } : { noLaterLine: true }), ...(onText ? { onText } : {}) });
      const by = escalationReason ? 'apple-then-qwen' : 'qwen';
      const answeredByQwen = () => {
        context.onRoute?.({ answeredBy: by, ...(qwen.model ? { answeredModel: qwen.model } : {}), ...(escalationReason ? { escalationReason } : {}), ...(overWindow ? { contextOverflow: true, reason: `${overWindow.message} Qwen answered.` } : {}) });
        brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by, ...(escalationReason ? { escalationReason } : {}) });
      };
      // v6.8.7.3 D1: when Apple's private cloud may be used automatically, Qwen's first words are held until they can be
      // judged. A non-answer to a complete question goes up once (context.cloudAuto decides: Ty's setting, the
      // quota, private sources). If it cannot go, Qwen's answer stands.
      // v6.8.7.3 D11: a turn that carries a picture (a look) is never sent up automatically, not even its words.
      /* v6.8.8 U4: Qwen's typed hand-up. Nothing of it was shown or spoken. LocAI looks it up and that answer is the turn's.
         Null (web pages off, or nothing to look up): Qwen is asked once more without the hand-up line, and answers as he
         did before U4. That second ask happens only after a hand-up LocAI could not serve. */
      const qwenHandedUp = async (): Promise<string> => {
        context.onRoute?.({ answeredBy: by, nonAnswer: { by: 'qwen', kind: 'current-facts' } });
        /* R4: his yes to her offer is read by the query writer before any seat answers (the exchange search, above); a
           hand-up on a turn the decision called not fresh is refused here, as F4 refused it. */
        const refused = decidedNotFresh;
        const web = refused ? null : await lookUpForHandUp('qwen');
        if (refused) {
          context.onRoute?.({ handUp: { by: 'qwen', why: 'current-facts', web: 'none' }, deepDeclined: { why: 'hand-up-refused' }, reason: 'The deep seat handed this up for the web, but the routing decision said it needs no fresh information: nothing was looked up, and it was asked again without the hand-up.' } as import('../sessionProtocol').TaiTurnRoute);
        }
        if (web != null) { brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by, ...(escalationReason ? { escalationReason } : {}) }); return settle(by, web); }
        const again = qwenContext ?? withSenses(await assisted({ ...context, cloudAuto: undefined }), await timedWait(id, 'senses', senseTurn(calendarAsk ? 'calendar' : decision.intent, context, text)));
        const out = await qwen.respond(text, { ...again, noLaterLine: true });   // R4c
        answeredByQwen();
        return settle(by, out);
      };
      if (context.cloudAuto && !calendarAsk && !context.hostRead && decision.intent !== 'look' && decision.needsFreshInformation !== true && completeRequest(text) && !ownThings) {   // the private cloud has no web access; a question about Ty (Gate A2: about_ty) is not judged as a non-answer
        // v6.8.8.2 F4: on a turn the decision called not fresh, a hand-up word is still caught (never spoken), and re-asked.
        const gate = createReplyGate({ question: text, currentFacts: qwenExit || decidedNotFresh, previousWasClarifying: lastWasClarifying, emit: d => context.onText?.(d) });
        const held = await askQwen(context.onText ? (d: string) => gate.push(d) : undefined);
        const caught = gate.end(held);
        if (!caught) { answeredByQwen(); return settle(by, held); }
        if (caught.kind === 'current-facts') return qwenHandedUp();
        context.onRoute?.({ answeredBy: by, nonAnswer: { by: 'qwen', kind: caught.kind } });
        const cloud = await context.cloudAuto(decision, 'qwen-non-answer');
        if (cloud != null) {
          const why = `Qwen's reply was not an answer (it ${caught.reason}); it was not shown or spoken, and Apple's private cloud answered.`;
          context.onRoute?.({ answeredBy: 'cloud', escalationReason: escalationReason ? `${escalationReason} ${why}` : why });
          brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'cloud', escalationReason: why });
          return settle('cloud', cloud);
        }
        context.onText?.(held);   // it could not go up: Qwen's answer stands
        if (!webAsked) context.onRoute?.({ deepDeclined: { why: 'non-answer' } } as import('../sessionProtocol').TaiTurnRoute);   // F6
        answeredByQwen();
        return settle(by, held);
      }
      if (qwenExit || decidedNotFresh) {
        // Held only while the first characters could still become the hand-up word; nothing else about the reply is judged.
        const gate = createReplyGate({ question: text, currentFacts: true, only: 'hand-ups', emit: d => context.onText?.(d) });
        const held = await askQwen(context.onText ? (d: string) => gate.push(d) : undefined);
        if (gate.end(held)) return qwenHandedUp();
        answeredByQwen();
        return settle(by, held);
      }
      const out = await askQwen();
      answeredByQwen();
      return settle(by, out);
    },
  };
  /** v6.8.7.4 D1.1: Qwen starts reading while the typed decision is taken. Nothing he writes is shown, spoken, recorded
   *  or acted on until `adopt()`: his responder waits on `hold` before its first word and before any approval card
   *  (qwenResponder.ts, qwenConductor.ts). `drop()` cancels the request unheard. */
  interface SpeculativeQwen { adopt(onText?: (d: string) => void): Promise<string>; drop(): void; /** v6.8.8 U4: started with the typed hand-up line */ readonly exit: boolean }
  function speculateQwen(text: string, context: TaiResponderContext): SpeculativeQwen {
    const ac = new AbortController(), onAbort = () => ac.abort();
    if (context.signal?.aborted) ac.abort(); else context.signal?.addEventListener('abort', onAbort, { once: true });
    let release: () => void = () => undefined; const hold = new Promise<void>(r => { release = r; });
    let live = false, sink = context.onText; const kept: Array<() => void> = [];
    const later = <A extends unknown[]>(fn: ((...a: A) => void) | undefined) => fn ? (...a: A) => { if (live) fn(...a); else kept.push(() => fn(...a)); } : undefined;
    // v6.8.8 U4: a head start is a turn LocAI could look up (it is never started with a host read), so it carries the hand-up line.
    const exit = false;   // v6.8.8.6 session 6B (C1): a hand-up starts no search, so no head start carries the hand-up line
    const ctx: TaiResponderContext = { ...context, signal: ac.signal, cloudAuto: undefined, hold, ...(exit ? { currentFactsExit: true } : {}),
      ...(context.onText ? { onText: (d: string) => { if (live) sink?.(d); else kept.push(() => sink?.(d)); } } : {}),
      onRoute: later(context.onRoute), onReceipt: later(context.onReceipt), onEvidence: later(context.onEvidence), onDelivery: later(context.onDelivery) };
    const run = (async () => {
      const prepared = withSenses(await assisted(ctx), await timedWait(context.currentTurnId, 'senses', senseTurn(undefined, ctx, text)));
      if (ac.signal.aborted) throw new DOMException('Cancelled', 'AbortError');   // dropped before Qwen was asked: no request
      return qwen.respond(text, prepared);
    })();
    run.catch(() => undefined);
    const unlink = () => context.signal?.removeEventListener('abort', onAbort);
    return {
      exit,
      adopt(onText) { if (onText) sink = onText; live = true; for (const f of kept.splice(0)) f(); release(); return run.finally(unlink); },
      drop() { ac.abort(); release(); unlink(); },
    };
  }
  /** v6.8.7.3 D1: one ordinary Apple answer behind the reply gate. Apple's words reach `emit` only once they are judged
   *  not to be the exit sentinel or a non-answer; a caught reply is cancelled and nothing of it (text or receipt) is kept. */
  async function appleAnswer(text: string, context: TaiResponderContext, sink?: { emit: (d: string) => void; route: (r: import('../sessionProtocol').TaiTurnRoute) => void; signal: AbortSignal },
    /** Gate T corrective (item 4). `exitLine: false`: the turn is not offered the hand-up (a simple turn). `only:
     *  'hand-ups'`: nothing but a hand-up word is caught (a simple turn; a question only Ty can answer). */
    o: { exitLine?: boolean; only?: 'hand-ups' } = {}): Promise<{ out: string; ref?: AppleReplyRef | null } | { caught: NonAnswer }> {
    const ac = new AbortController(), outer = sink?.signal ?? context.signal;
    const onAbort = () => ac.abort();
    if (outer?.aborted) ac.abort(); else outer?.addEventListener('abort', onAbort, { once: true });
    const routes: import('../sessionProtocol').TaiTurnRoute[] = [];
    const emit = sink?.emit ?? ((d: string) => context.onText?.(d));
    // v6.8.8.2 Gate F (F1.5): her previous line word for word is caught (`repeat`), never shown or spoken.
    // 6B C3: on the light seat, his own message said back is caught too (`his-words`), and the deep seat answers.
    const gate = createReplyGate({ question: text, sentinel: true, currentFacts: true, ...(o.only ? { only: o.only } : {}), previousWasClarifying: lastWasClarifying, ...(turnEarlier.length ? { earlierLines: turnEarlier } : {}), ...(context.light ? { hisWords: true } : {}), emit });
    try {
      const out = await apple.respond(text, { ...context, signal: ac.signal, cloudAuto: undefined, ...(o.exitLine === false ? {} : { appleExit: true }), onRoute: r => { routes.push(r); },
        ...(context.onText ? { onText: (d: string) => { gate.push(d); if (gate.caught) ac.abort(); } } : {}) });
      const ref = apple.lastReplyRef?.() ?? null;   // this reply, in Apple's own history
      const caught = gate.end(out);
      if (caught) {
        apple.discardReply?.(ref);   // a hand-up or a non-answer: Apple never sees it again
        // R2b: a line that came back word for word to a different message was never an answer: its earlier copies leave too.
        if (caught.kind === 'repeat') for (const x of turnExchanges) if (sameLine(out, x.line)) leaveOut(x.askedId, { wrong: true });
        return { caught };
      }
      for (const r of routes) (sink?.route ?? context.onRoute)?.(r);
      /* v6.8.8.7 s2 (Gate D3): a light turn that carried what LocAI read (a host read, host data) is taken out of Apple's
         session once delivered (discardReply), so LocAI's reading never stays in Apple's memory of the conversation; the
         catch-up then gives her the reply as he heard it. Before, what LocAI read stayed in her transcript, written into the
         prompt, and could come back as her own words. */
      if (context.hostRead || context.hostData) { apple.discardReply?.(ref); context.onRoute?.({ appleLeftOut: 'host-read' } as import('../sessionProtocol').TaiTurnRoute); }
      else keepAppleRef(context.currentTurnId, ref);
      return { out, ref };
    } catch (e) {
      if (gate.caught && !outer?.aborted) return { caught: gate.caught };
      for (const r of routes) if (r.refusal) (sink?.route ?? context.onRoute)?.(r);   // a guardrail refusal is still recorded
      throw e;
    } finally { outer?.removeEventListener('abort', onAbort); }
  }
  /** v6.8.7.3 D1 (parallel arrangement): Apple starts answering while the typed decision is taken. Nothing it says is
   *  shown, spoken or recorded until `adopt()`; `drop()` cancels it unspoken. */
  interface SpeculativeApple { adopt(): Promise<{ out: string } | { caught: NonAnswer }>; drop(): void }
  function speculateApple(text: string, context: TaiResponderContext): SpeculativeApple {
    const ac = new AbortController(), onAbort = () => ac.abort();
    if (context.signal?.aborted) ac.abort(); else context.signal?.addEventListener('abort', onAbort, { once: true });
    let live = false; const text0: string[] = [], routes0: import('../sessionProtocol').TaiTurnRoute[] = [];
    // P1b (item 3): the answer begun alongside the decision is a light one (the light profile); it is kept only when the
    // decision calls the turn light and Apple's.
    const run = appleAnswer(text, { ...context, light: true }, { signal: ac.signal,
      emit: d => { if (live) context.onText?.(d); else text0.push(d); },
      route: r => { if (live) context.onRoute?.(r); else routes0.push(r); } });
    run.catch(() => undefined);
    return {
      adopt() { live = true; for (const d of text0) context.onText?.(d); for (const r of routes0) context.onRoute?.(r); return run.finally(() => context.signal?.removeEventListener('abort', onAbort)); },
      // Gate T corrective (item 4): an answer that had already finished when it was dropped is taken out of Apple's history
      // (one still being written is cancelled, and LocAI Senses leaves a cancelled reply out by itself).
      drop() { ac.abort(); context.signal?.removeEventListener('abort', onAbort); void run.then(r => { if ('out' in r) apple.discardReply?.(r.ref ?? null); }, () => undefined); },
    };
  }
  /** v6.8.7 decision 4: LocAI's deterministic local-brain rule (no router model). `null` keeps the typed route. */
  function localRoute(text: string, policy: LocalBrainPolicy | null): RouteDecision | null {
    if (!policy) return null;
    const choice = localBrainChoice(policy, { appleReady, ownerAskedQwen: /^\s*(ask|use)\s+qwen\b/i.test(text) });
    if (!choice) return null;
    const intent = deterministicIntent(text);   // keeps the no-tools rule for simple turns
    return { decisionId: `local-${Date.now().toString(36)}`, answer: choice.answer, tier: 'rules', ...(intent ? { intent } : {}), reason: choice.reason };
  }
  /** v6.8.5 M6: native senses for this turn (calendar facts and events, only when armed and granted). Never fails the turn. */
  async function senseTurn(intent: string | undefined, context: TaiResponderContext, text?: string): Promise<SenseTurn> {
    if (!opts.senses) return { facts: [] };
    try {
      const s = await opts.senses.forTurn(intent, context.signal, text);
      if (s.context) context.onRoute?.({ answeredBy: 'qwen', senses: [{ kind: s.context.kind, count: s.context.count, ms: s.context.ms }] });
      return s;
    } catch (e) { if (context.signal?.aborted) throw e; return { facts: [] }; }
  }
  function withSenses(context: TaiResponderContext, s: SenseTurn): TaiResponderContext {
    if (!s.facts.length && !s.context) return context;
    const at = Date.now();
    const turn: TaiTurnV1 | null = s.context ? { id: `sense-${s.context.kind}`, role: 'user', source: 'typed', recognizedOn: 'none', text: s.context.text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 } : null;
    const v = context.historyViews;   // s3 (Gate B): what was sensed is in both views
    return { ...context, capabilities: s.facts, ...(turn ? { history: [...(context.history ?? []), turn], ...(v ? { historyViews: { ...v, full: [...v.full, turn], compact: [...v.compact, turn] } } : {}) } : {}) };
  }
  /** Apple prepares context for Qwen. Each assist is recorded on the turn (kind, ms, characters saved, est. tokens).
   *  v6.8.6.3 Gate A (§3.5): the summary is never awaited on the turn's critical path any more. It is made in the
   *  background and reused on later turns: the turns it covers are replaced by it, and the few older turns it does not yet
   *  cover follow it verbatim. The first long turn reads the full history (as without an assist) while the summary is
   *  made. Each use records whether it was reused and how many turns were uncovered. */
  async function assisted(context: TaiResponderContext): Promise<TaiResponderContext> {
    const history = context.history ?? [];
    if (opts.assists === false || !appleReady || history.length < ASSIST_COMPACTION.minTurns) return context;
    const older = history.slice(0, -ASSIST_COMPACTION.keepRecent), olderChars = older.reduce((n, t) => n + turnText(t).length, 0);
    const total = olderChars + history.slice(-ASSIST_COMPACTION.keepRecent).reduce((n, t) => n + turnText(t).length, 0);
    if (total < ASSIST_COMPACTION.minChars) return context;
    /* v6.8.8.11 s3 (Gate B). Cause: at 6,000 characters the older turns became a summary for whichever brain answered, Claude's
       and the private cloud's windows included. The summary is still made from there on (so it is ready the moment he goes
       back to a model on this Mac); the turns it covers are replaced only when the window of the brain in the seat needs it,
       and both views go with the turn, so another brain that ends up answering is sent its own (qwenResponder.ts). */
    const seat = (opts.historyRoute ?? (() => { const b = deepSeatNow(turnRef(context)); return b === 'local' ? 'qwen' : b; }))(), needed = total >= compactsFrom(seat);
    const ids = older.map(t => t.id);
    const covered = summaryCache ? summaryCoverage(summaryCache.ids, ids) : -1;
    const cached = covered > 0 ? summaryCache : null;
    const uncovered = cached ? older.slice(covered) : older;
    if (!cached || uncovered.length >= ASSIST_COMPACTION.refreshEvery) summarizeInBackground(older);
    // A summary behind by more turns than it may be still beats a history whose oldest turns would only be cut away.
    if (!cached || (uncovered.length > ASSIST_REUSE_MAX_UNCOVERED && total <= historyBudgetCharsFor('qwen'))) {
      if (needed) context.onRoute?.({ answeredBy: 'qwen', assists: [{ kind: 'compaction', ms: 0, charsSaved: 0, estQwenTokensSaved: 0, estimate: true, reused: false, awaited: false, uncoveredTurns: uncovered.length }] });
      return context;   // full history this turn; the summary is ready for the next one
    }
    const coveredChars = older.slice(0, covered).reduce((n, t) => n + turnText(t).length, 0);
    const charsSaved = Math.max(0, coveredChars - cached.summary.length);
    const first = older[0];
    // D5: the summary inherits the restrictions of every turn it stands for (a Mail fact in a summary stays on this Mac).
    const eff = effectiveRestrictions(history), inherited = [...new Set(cached.ids.flatMap(id => eff.get(id) ?? []))];
    // v6.8.8.13 s5: and what a paid brain may not see (LocAI's source, his calendar), as a carried summary does (memory/thread.ts sourceMarks)
    const paidEff = effectiveRestrictions(history, { paid: true }), paidInherited = [...new Set(cached.ids.flatMap(id => paidEff.get(id) ?? []))];
    const summaryTurn: TaiTurnV1 = { id: 'assist-summary', role: 'user', source: 'typed', recognizedOn: 'none', text: `Earlier in this conversation (a summary prepared by Apple Intelligence; details may be missing, and it is not Ty's words): ${cached.summary}`, status: 'final', startedAt: first.startedAt, updatedAt: first.updatedAt, revisions: 0, ...sourceMarks(inherited, paidInherited) };
    const compact = [summaryTurn, ...uncovered, ...history.slice(-ASSIST_COMPACTION.keepRecent)], covers = cached.ids.slice();
    const assist = { kind: 'compaction' as const, ms: 0, charsSaved, estQwenTokensSaved: Math.round(charsSaved / 4), estimate: true as const, reused: true, awaited: false, uncoveredTurns: uncovered.length, ...(cached.ms != null ? { summaryMs: cached.ms } : {}) };
    const historyViews = { full: history, compact, covers, assist };
    if (!needed) return { ...context, historyViews };   // every turn as it was said; the summary waits beside them
    brain.onEvent?.({ type: 'assisted', kind: 'compaction', ms: 0, charsSaved });
    context.onRoute?.({ answeredBy: 'qwen', assists: [assist] });
    return { ...context, summaryCovers: covers, history: compact, historyViews };
  }
  /* v6.8.6.5 Gate 4a (R64-01): a summary claims exactly the turns whose whole text it was given. Whole turns are packed,
     oldest first, under the summarizer's input bound; a turn that does not fit whole is not claimed (it stays verbatim as
     "uncovered"). A later summary continues from the previous one (given as labelled earlier notes, never as Ty's
     words) plus the next whole turns, so coverage grows without re-reading the whole transcript or dropping lineage. */
  function summarizeInBackground(older: TaiTurnV1[]) {
    if (summarizing) return;
    const prior = summaryCache && summaryCoverage(summaryCache.ids, older.map(t => t.id)) > 0 ? summaryCache : null;
    const start = prior ? summaryCoverage(prior.ids, older.map(t => t.id)) : 0;
    const head = prior ? `Earlier summary (TIA's notes on the start of this conversation; not Ty's words): ${prior.summary}\n` : '';
    let budget = APPLE_SUMMARY_MAX_CHARS - head.length;
    const lines: string[] = [], ids: string[] = [];
    for (const t of older.slice(start)) {
      const line = summaryLine(t);
      const cost = line ? line.length + 1 : 0;
      if (cost > budget) break;   // never claim a turn that would be cut
      if (line) lines.push(line);
      ids.push(t.id); budget -= cost;
    }
    if (!ids.length) return;   // nothing new fits whole: keep the full-history fallback
    brain.onEvent?.({ type: 'assisting', kind: 'compaction' });
    const transcript = `${head}${lines.join('\n')}`;
    const coveredIds = [...(prior ? prior.ids : []), ...ids];
    const gen = generation;
    summarizing = apple.summarize(transcript, summaryAbort.signal)
      .then(({ summary, ms }) => { if (summary.trim() && gen === generation && appleReady) { summaryCache = { ids: coveredIds, summary, ms }; noteRollingSummary({ ids: coveredIds, summary }); } }, () => undefined)   // an assist is an optimisation
      .finally(() => { summarizing = null; });
  }
  return brain;
}

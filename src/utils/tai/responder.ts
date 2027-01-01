/**
 * v6.8.3 Gate B — who answers when TIA speaks through a transport-only adapter (Apple local speech).
 *
 * The local Laya Governor is a typed-decision model, NOT a chat model, and is never used to fabricate
 * conversation. Until the owner authorizes a conversational backend, Apple speech is exercised with this
 * disclosed deterministic responder: every reply says it is fixture dialogue. It carries no authority.
 */
import type { TaiResponderSource, TaiTurnV1, TaiReadiness, TaiLocalGenerationReceipt } from './sessionProtocol';

export interface TaiResponderContext {
  turnIndex: number;
  signal?: AbortSignal;
  /** Current-epoch turns only; no external file or dormant session context. */
  history?: readonly TaiTurnV1[];
  currentTurnId?: string;
  /** v6.8.8.9 s2 (A3): the id her reply to this turn is kept under (sessionProtocol.ts replyTurnIdOf), when the adapter knows it. */
  replyTurnId?: string;
  /** v6.8.8.9 s2 (C3): what she already said on this turn before LocAI ran her tool (the answer after a call). */
  saidThisTurn?: string;
  /** v6.8.5.3 Gate E corrective — the session this turn belongs to (a pending look choice is bound to it). */
  sessionId?: string;
  behaviorText?: string;
  /** v6.8.7.4 D2 slot for D3: TIA's own note about the owner (the handover note). Rendered at the end of the persona's
   *  SLOW layer, labelled as TIA's note; absent or empty: nothing is rendered. */
  handoverNote?: string;
  /** v6.8.7.4 D3: the same note in Apple's compact form (about 120 tokens: pinned lines, then About, then the newest Lately line). */
  handoverNoteCompact?: string;
  /** v6.8.8.11 s4 (Gate B2): the Briefing Card's text (memory/briefingCard.ts), the same on every turn of a conversation. The
   *  end of a deep brain's stable start; a paid brain is given it only while it may see her memory of him. */
  briefing?: string;
  onText?: (delta: string) => void;
  /** v6.8.8.10 s1 (A3): a piece of her thinking for this reply (shown folded in the transcript). Never spoken: it is not
   *  onText, so no voice, heardText, summary or history reads it. */
  onThought?: (delta: string) => void;
  /** Observe completion of a leading host notice, using the transport's actual delivery facts. */
  onDelivery?: (text: string, delivered: (basis: 'spoken' | 'text-shown') => void) => void;
  onReceipt?: (receipt: TaiLocalGenerationReceipt) => void;
  onEvidence?: (receipts: string[], recommendation?: import('../governor/protocol').AuditionResult) => void;
  /** v6.8.5 — routing facts for this turn (Apple Intelligence brains). Merged into the turn's record. */
  onRoute?: (route: import('./sessionProtocol').TaiTurnRoute) => void;
  /** v6.8.5 M6 — capability facts for the persona: only capabilities this brain can actually use this turn. */
  capabilities?: readonly import('./contracts').CapabilityFact[];
  /** v6.8.5 M7 — what TIA recalled for this turn from her one memory: Apple reads `compact`, Qwen reads `full`. */
  memory?: import('./memory/withMemory').TurnMemory;
  /** v6.8.8 Gate T corrective (item 6b): recall ran to its end for this turn (with `memory` absent or empty: it found
   *  nothing). Absent when recall was skipped or gave up. Set by memory/withMemory.ts. */
  recallRan?: boolean;
  /** v6.8.5.3 Gate B — where this owner turn came from, set by the transport (never inferred from text). A look request
   *  from `ambient-wake` (or with no origin) needs the owner's visible confirmation; typed and active speech do not. */
  origin?: import('./senses/lookDirect').TaiTurnOrigin;
  /** v6.8.6 — the automatic Apple Cloud escalation (brains/cloudLane.ts withCloudLanes), offered to the hybrid brain with
   *  its typed route. Resolves the answer when Apple Cloud answered, or null to answer as usual (not escalated, or the
   *  lane failed and the failure is already recorded). Absent: no automatic escalation for this turn. */
  cloudAuto?: (decision: { tier?: string; reasoningDepth?: string; needsFrontier?: boolean; needsFreshInformation?: boolean },
    /** v6.8.7.3 D1: `route` (the typed decision says deep or frontier) or `qwen-non-answer` (Qwen's reply was caught). */
    why?: 'route' | 'qwen-non-answer') => Promise<string | null>;
  /** v6.8.8 U2 (item 1): this turn's words continue a turn TIA had begun answering (the owner paused mid-sentence and
   *  went on). `joined` is the whole sentence: what TIA was answering plus the new words. The turn is judged, routed and
   *  answered as that sentence; the turn's own text stays the new words, so the host rules before the brain never act a
   *  second time on words they already acted on. Set by the transport, only when a model's plain answer was under way
   *  (never after LocAI itself acted or looked for the earlier words). */
  continues?: { turnId: string; joined: string };
  /** v6.8.8.4 A3: false when LocAI Voice never settled this turn (the page's helper-silent guard answered it): a host action
   *  (what's waiting, save) is not acted on, and "think harder" or "ask Qwen" is not taken from it. Absent: settled. */
  turnSettled?: boolean;
  /** v6.8.8.4 A3: these words resume a turn the decision read as a hold (he had not finished); the route records it. */
  resumedHold?: boolean;
  /** v6.8.8.6 session 4B (Gate L): Smart Turn scored this turn's close as not finished. No hold line is said on it. */
  closeUnfinished?: boolean;
  /** v6.8.7.4 D1.1: this request was started before LocAI decided who answers. Until `hold` resolves the responder shows,
   *  speaks, records and does nothing: no word is passed on and no approval is asked. Then it checks `signal` (a dropped
   *  head start is aborted). */
  hold?: Promise<void>;
  /** v6.8.7.4 Checkpoint A (C1): this turn is a look at Ty's desk (senses/deskFirst.ts): the steps that only gather words
   *  (prepared notices, memory) do not hold it. */
  lookFirst?: boolean;
  /** v6.8.7.4 D4: a heavy job Ty asked for is running (one heavy job at a time): this turn stays light or is told so. */
  heavyBusy?: { title: string; jobId: string };
  /** v6.8.7.4 D1: LocAI's own rule calls this a light turn (a short answer, no tools). Apple's brain answers it on its
   *  tool-less session with the shorter prompt (brains/appleBrain.ts). */
  light?: boolean;
  /** v6.8.7.3 D1: Apple may hand this turn up with the exact exit sentinel (Qwen + Apple only; router/conversation.ts). */
  appleExit?: boolean;
  /** v6.8.8 U4: Qwen may hand this turn up with the typed hand-up (it needs current or online facts): the line rides
   *  her turn note. Set by the hybrid brain only on a turn LocAI could look up (router/conversation.ts). */
  currentFactsExit?: boolean;
  /** v6.8.8.6 session 5B (R4c): nothing is looked up after this reply (no hand-up is offered): the deep seat is told it
   *  cannot search or report back later (router/conversation.ts NO_LATER_LINE). */
  noLaterLine?: boolean;
  /** v6.8.8 Gate A (item 8): the reply will be spoken aloud whatever the turn's origin (a typed turn in a voice
   *  conversation is spoken too), so the spoken-style line rides with it. */
  spokenReply?: boolean;
  /** v6.8.8 Gate A2 (A2-3): the routing decision calls this turn a question about Ty himself (about_ty, not fresh); the
   *  answering model gets router/conversation.ts ABOUT_TY_TURN_LINE for this turn. Set by the hybrid brain only. */
  aboutTy?: boolean;
  /** v6.8.7.1 Gate 3 (D3): offered by browser/webLookup.ts withWebLookup. The hybrid brain calls it with its typed route
   *  before answering; when the route says the turn needs fresh information and web pages are on, LocAI searches and
   *  answers from the pages (resolves the answer). Null: answer as usual. */
  freshLookup?: (decision: { needsFreshInformation?: boolean; intent?: string; tier?: string;
    /** v6.8.8 P1a (item 6): this lookup serves a model's typed hand-up (not the routing decision). */
    handUp?: 'apple' | 'qwen';
    /** v6.8.8.6 session 5B (R4): his turn answers her question or follows a search: the query writer decides whether a
     *  search is asked at all (the five-word offer rule and the offered subject are retired). */
    fromExchange?: boolean;
    /** v6.8.8.6 session 6B (C1): her reply before this turn asked him something (an offer to look among them). Only then can
     *  his yes start a search outside a fresh-marked turn. */
    herAsked?: boolean },
    /** v6.8.8 P1a (item 2): what the lookup did, so the turn's record says what happened, never a guessed cause. */
    report?: (outcome: FreshLookupOutcome) => void) => Promise<string | null>;
  /** v6.8.8.2 Gate F (F1): offered by browser/webLookup.ts withWebLookup while this conversation has pages read for a web
   *  answer on the turn before. The hybrid brain calls it only when the typed decision says the turn continues that topic
   *  (continues_topic); the pages are re-ranked against the new question. Null: nothing in them answers it. */
  webFollowUp?: () => Promise<string | null>;
  /** v6.8.8 P1a (item 4): the typed routing decision's intent for this turn, set by the hybrid brain once a decision is
   *  taken (the working state reads it). Absent: no decision was taken, or it is not known yet. */
  routeIntent?: string;
  /** v6.8.8.2 (router v5): the typed decision's `request` when Ty asked her to think harder or asked for Qwen. */
  routeRequest?: 'deeper' | 'qwen';
  /** v6.8.8.7 s2 (Gate T2): the tools the private cloud may call this turn (turn/tools.ts), the one rule beside them, and
   *  where each whole call goes. Only the private cloud's responder reads it; Cloud Pro and Qwen take no tools. */
  turnTools?: { tools: readonly unknown[]; rule: string; onCall: (c: { id: string; name: string; arguments: string }) => void };
  /** v6.8.8.9 s3 (D3.2): the document this turn is about and its first numbered parts (documents/inPlay.ts withDocuments); absent on every other turn. */
  document?: import('./documents/inPlay').TurnDocument;
  /** v6.8.8.9 s3 (D3.5): what LocAI did with the document tool on this turn, for her answer after it. */
  documentDone?: string;
  /** v6.8.8.9 s1 Gate C (C5): this request is the brain's answer after a tool LocAI ran (turn/deepTools.ts), not a turn's first ask. */
  afterTool?: boolean;
  /** v6.8.8.11 s3 (Gate B): the conversation both ways, once a rolling summary stands for its older turns (brains/hybridBrain.ts):
   *  `full`, every turn as it was said, and `compact`, the summary with the turns it does not cover. `history` is the one for the
   *  brain in the seat; the responder that answers takes the one its own window holds, so a turn that falls to another brain
   *  (a cloud at its limit, his asking for one by name) is sent that brain's view, never the first one's. */
  historyViews?: { full: readonly TaiTurnV1[]; compact: readonly TaiTurnV1[]; covers: readonly string[]; assist: NonNullable<import('./sessionProtocol').TaiTurnRoute['assists']>[number] };
  /** v6.8.8.11 s3 (A1): the still her look_camera or look_screen call took (turn/deepTools.ts), already confirmed and armed for
   *  this answer alone: the responder shows it to `brain`, the one it was taken for, by the path every look takes. */
  toolLook?: import('./senses/look').ArmedLook;
  /** v6.8.8.8 s8 (Gate M): build this turn's request exactly as it would be sent (every layer of the real path), hand it
   *  here at the engine's seam, and send nothing (teacher/teacher.ts: what the private cloud would have been asked). No
   *  look, no warm-up, no history floor or other state of the responder is touched. */
  requestOnly?: (request: { messages: readonly unknown[]; tools?: readonly unknown[] }) => void;
  /** v6.8.8.8 s8 (Gate M2, N3): a paid call made for a lesson Ty started: its cost is a lesson row in the paid spend, not a
   *  conversation's. */
  spendAs?: 'lesson';
  /** v6.8.8.7 s2 (Gate T3): the turn went straight to the deep seat (`deep-first`): no on-device decision was asked. */
  deepFirst?: true;
  /** v6.8.8.7 s5 (F4): under deep brain first, the question an errand waits on in this conversation: the deep brain is
   *  told of it by the turn's note (turn/tools.ts errandWaitsNote). v6.9 s6 (A3): `errandEarlier`: it was asked in another conversation. */
  errandQuestion?: string; errandEarlier?: true;
  /** v6.8.8.7 s2 (Gate D2): he pressed a pill after she asked who should answer (deepChoice.ts): Ask Qwen, or Try again. */
  deepPick?: 'retry' | 'qwen' | /** v6.8.8.7 s3 (L1.3) */ 'paid' | /** v6.8.8.8 s9 (P1): he pressed Ask Cloud Pro before this message */ 'cloud-pro';
  /** v6.8.8.7 s3 (L2): the sources LocAI read for this turn (set where the host reads them); the paid deep brain answers it
   *  only when Ty lets it see every one of them. */
  readFrom?: readonly import('./sourcePolicy').PaidSeeable[];
  /** v6.8.6.3 Gate B (§4.2): what LocAI read for this turn before the model ran (host-first), as plain lines with the
   *  exact days read. The brain answers from it; its reply is checked against it (A05). */
  hostRead?: string;
  /** v6.8.6.5 Gate 6: source text LocAI read for this turn (Shelf passages). It is DATA: brains place it with the owner's
   *  message, labelled, never in the system/instruction channel. `items` itemize it for "what the model saw". */
  hostData?: { text: string; items: readonly import('../knowing/modelSaw').SuppliedItem[] };
  /** v6.8.6.5 Gate 4b: the shared-conversation turn ids the `assist-summary` turn in `history` stands for (its lineage). */
  summaryCovers?: readonly string[];
  /** v6.8.6.3 Gate S round 2 (CORR-04): 'none' for a turn LocAI recognized as simple (small talk, arithmetic, a unit
   *  conversion, a definition). The model's tool calls are refused for it (recorded `out-of-scope`, nothing dispatched),
   *  so "what is 17 times 23" can no longer read Projects or the calendar. Absent: the offered tools, each gated by its
   *  relevance to this turn (round 3, capabilities/toolRelevance.ts). */
  toolScope?: 'none';
  /** v6.8.6.3 Gate S round 3 (TOOLS-01): 'calendar' for a calendar question LocAI sent to Apple's calendar tool: only that
   *  tool may run, and the model is told to read now rather than answer from earlier turns. */
  toolFocus?: 'calendar';
  /** v6.8.8.6 session 6B (C3): one line of what she just kept in his Memory (or changed) this turn, to say in a few words
   *  (memory/keepTold.ts). Set by the hybrid brain only. */
  kept?: string;
  /** v6.8.8.8 s1 (D3): the sum LocAI worked out for her calculate tool this turn, to give him (turn/calculate.ts). Set by
   *  turn/deepTools.ts only. */
  calculated?: string;
  /** v6.8.8.8 s3 (A1): her look-up ran and no page it found could be read; she answers from what she knows and says the
   *  pages could not be read (turn/deepTools.ts). Set by turn/deepTools.ts only. */
  unread?: string;
  /** v6.8.8.8 s4 (R4): a Mac command the on-device read named that LocAI could not carry out for lack of a match (no such
   *  app, a length it could not read, no browser by that name); the turn went on to the deep brain, which is told what was
   *  tried (mac/commands.ts runReadCommands, router/commandRead.ts triedLine). Set by the hybrid brain only. */
  tried?: string;
  /** v6.8.8.9 s7 (Gate N): the brain that says what LocAI did for this turn's commands (mac/herWords.ts), and his sentence
   *  (her names are checked against it). Set by the hybrid brain (the on-device read's commands) and turn/deepTools.ts (a deep
   *  brain's own calls). */
  phraseDone?: { phrase: import('./mac/herWords').DonePhraser; asked: string };
  /** v6.8.8.9 s7 (N1): the slot of the turn's note: what LocAI is doing, for her one sentence (mac/herWords.ts didThisLine). */
  didThis?: string;
  /** v6.8.8.9 s8 (0.1): the on-device read named acting in an app (router/commandRead.ts `in_app`) and handed this turn to the
   *  deep seat: her words are held, and an answer with nothing run is asked once more (brains/deepSeat.ts actOrSay). Set by
   *  the hybrid brain only. */
  actExpected?: 'in_app';
  /** v6.8.8.9 s9 (0.3): the app the read's in_app named, checked against his words; it rides with `actExpected`. A
   *  type_text or press the deep brain calls with no app takes it (turn/deepTools.ts withReadApp). */
  actApp?: string;
}

export interface TaiResponder {
  readonly source: TaiResponderSource;
  readonly label: string;
  readonly streaming?: boolean;
  readonly model?: { requested: string; resolved: string | null };
  availability?(): Promise<{ available: boolean; reason?: string; state?: TaiReadiness }>;
  prepare?(signal: AbortSignal): Promise<void>;
  /** v6.8.8.9 s6 (0.6): a local model's last launch as this responder saw it (its profile and the launcher's room reading). */
  localStart?(): { profile: string; room: Record<string, unknown> | null; note: string | null } | null;
  /** v6.8.8.9 s5 (0.1e): load a local model and read its stable start before any conversation (the worker stays loaded). */
  warmStart?(signal: AbortSignal): Promise<string>;
  close?(): Promise<void>;
  /** v6.8.5 — warm the model when the owner starts speaking (Apple Intelligence brains). Never required. */
  prewarm?(): Promise<void>;
  /** v6.8.8.11 s3 (A1): the brain that would receive a picture taken for this responder's answer now. */
  pictureBrain?(): import('./senses/look').LookBrain;
  respond(userText: string, context: TaiResponderContext): Promise<string>;
}

export function createFixtureResponder(): TaiResponder {
  return {
    source: 'fixture',
    label: 'Fixture dialogue (no conversation model connected)',
    async respond(userText, { turnIndex }) {
      const heard = userText.length > 160 ? `${userText.slice(0, 157)}…` : userText;
      return `Fixture reply ${turnIndex}: I heard “${heard}”. No conversation model is connected, so this is deterministic test dialogue spoken on this Mac.`;
    },
  };
}

/** v6.8.8 P1a (item 2): what a fresh lookup did. `answered`: it answered from web pages. `nothing-found`: it searched and
 *  found nothing it could use (it said so). `off`: web pages are off, nothing was searched. `no-query`: the words gave
 *  nothing to search for. `asked-first`: a restricted conversation, LocAI asked before searching. `stopped`: Ty stopped it.
 *  `refused`: the search capability was refused for another reason (LocAI said why). */
export type FreshLookupOutcome = 'answered' | 'nothing-found' | 'off' | 'no-query' | 'asked-first' | 'stopped' | 'refused';

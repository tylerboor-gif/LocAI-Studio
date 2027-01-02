import { cloudPictureOf, handPicture } from './senses/cloudPicture';   // v6.8.8.10 s3 (Gate C2)
import { withHandsTaskContext, handsTaskState } from './hands/taskContext';
import { replayRunning } from './telemetry/replayGate';   // v6.8.8.9 s8 (A4)
import { heardDecision, seatHears, localListensOn, dropClip, pushListens, HEARD_CLIP_LINE } from './heard';   // v6.8.8.9 s8 (Gate A)
import { seatedName } from './localModels';   // v6.8.8.9 s5 (0.3)
import { deepReceiptRuntime } from './brains/deepBrainNames';
import { subscribeConversationNote } from './memory/conversationNote';
import { markTurn, timedWait } from './telemetry/turnTimings';
import { workingProfileFrom, workingStateOf, workingGuidance, noteWorkingState } from './workingMode';
import { recordModelSaw, requestDigest } from '../knowing/modelSaw';
import type { TaiResponder, TaiResponderContext } from './responder';
import { beginLocalTurn } from './brains/localTurns';
import { splitCapabilityFacts, QWEN_TURN_NOTE_HEADER, spokenStyleLine, HANDOVER_HEADER, briefingLayer } from './persona';
import { loadBriefing } from './memory/handoverNote';   // v6.8.8.11 s4 (B2)
import { ABOUT_TY_TURN_LINE, CONTINUED_TURN_LINE, NO_LATER_LINE, QWEN_CURRENT_FACTS_LINE } from './router/conversation';
export { qwenCheckupInstructions } from './qwenPrompt';
import { nowLine } from './now';
import { PCC_DEEP_MANIFEST } from './brains/manifests';
import { learnedNow } from './telemetry/client';
import { errandWaitsNote, offersErrand } from './turn/tools';   // v6.9 s7 (A1)
import { subscribeTurnFloorEdges, turnFloorTaken } from './floor/turnFloor';   // v6.9.1 s1 (0.2)
import { CARD_HEADER, CARD_REPLACES_FACT } from './capabilities/capabilityCard';   // v6.9.1 s1 (Gate B)
import { qwenHistory, conversationChars, messageChars, offeredNames, interruptedNote, QWEN_HISTORY_BUDGET_CHARS, QWEN_HISTORY_TRIM_TO, type DeepMessage } from './turn/deepHistory';
import { loadTaiBehavior, subscribeTaiBehavior } from './behaviorPrefs';
import { qwenSystemLayers, qwenSystemPrefix } from './qwenPrompt';
import { styleExamplesNow, startStyleExamples, subscribeStyleExamples, styleExamplesReady } from './teacher/styleExamples';   // v6.8.8.10 s1 (A4)
export { qwenSystemLayers, qwenSystemPrefix, type QwenPromptInputs } from './qwenPrompt';
import { subscribeInstructionOverrides } from '../instructions/store';
import type { CapabilityFact } from './contracts';
import type { WorkingProfile } from './workingMode';
import type { BrainManifest } from './contracts';
import { pccCallFactsOf, THOUGHT_MAX_CHARS, type TaiImageReceipt, type TaiLocalGenerationReceipt, type TaiTurnV1 } from './sessionProtocol';
import { holdOpen, whileOpen } from '../launcherPool';
import { takeLookOrder, discardCapture, previewSha256, type LookBrain, type CaptureSource } from './senses/look';
import { finishLook, lookInstruction, lookProgress, lookRefusalText, takeLook, lookFor, lookRequest, lookOperationSignal, askLookSource, lookClarifying, lookClarificationAnswer, endLookClarification, lookQuestionFor, type ArmedLook, type LookSubject } from './senses/look';
import { noteLookOnTurn } from './capabilities/actionState';
import { directLook, readLookChoice, appleLookChoiceReader, type LookChoiceReader, lookChoiceClarification, lookChoiceLapsedText, LOOK_CHOICE_MAX_UNCLEAR, type DirectLookDeps, type LookTargetOption } from './senses/lookDirect';
import { askApplePictureAnySize, fittedFromDataUri, type ApplePictureOutcome, type PictureImage } from './bench/applePicture';
import { PERSONA_RECORD } from './personaRecord';
import { packContext, compactsFrom, historyBudgetCharsFor, requestLimitsFor, type BudgetRoute } from './context/budget';
import { cloudProGenerate, cloudProReadiness, CLOUD_PRO_IDENTITY } from './brains/cloudPro';   // v6.8.8.7 s2 (Gate D1)
import { searchedNothing, searchedNothingLine } from './browser/searchedNow';   // v6.8.8.7 s3 (F6)
import { paidGenerate, paidReadiness, paidIdentity, type PaidReceipt } from './brains/paidBrain';   // v6.8.8.7 s3 (L1)
import { paidLaneRow, paidMaySee, withheldOf } from './brains/paidSight';   // v6.8.8.7 s3 (L2); v6.8.8.9 s3 (D3.4) paidMaySee
import { claimLocalWorker, keepLocalWorker } from './brains/localSeat';   // v6.8.8.9 s3 (A1)
import { documentBlock, DOCUMENT_WITHHELD_LINE } from './documents/inPlay';   // v6.8.8.9 s3 (D3)
import { cloudSafeHistory, type PaidSeeable } from './sourcePolicy';

import { bindSignalToTurn } from './origin/turnOrigin';   // v6.8.8.13 s5 (Gate 0)
import { seatHeldOf, seatHeldLine, seatHoldHeaders } from './brains/seatHold';   // v6.8.8.9 s10 (Z3)
import { DEFAULT_LOCAL_MODEL, profileOfIdentity, seatedLocalModel, localFailureLine, failedStartOf, noteLocalStart, type LocalFailedStart } from './localModels';   // v6.8.8.9 s1 Gate A; s4 (G2); s5 (0.2)

/** The default local model's id (scripts/local-models.json, through localModels.ts). */
export const QWEN_LOCAL_MODEL = DEFAULT_LOCAL_MODEL.id;
/** v6.8.5.3 Gate E reissue — a new request waits (bounded) for this responder's previous request to end, then retries a
 *  "busy" refusal while the launcher drains a cancelled request. One request at a time stays the worker's rule; this is
 *  not a queue: one waiter, bounded, and it gives up with the launcher's own refusal. */
export const QWEN_SETTLE_WAIT_MS = 4000, QWEN_BUSY_RETRY_MS = 300, QWEN_BUSY_RETRY_TOTAL_MS = 4500;
/** v6.8.8.10 s1 (0.3): how long after a busy refusal a warm read is asked once more (a stopped request ends in under a second). */
export const QWEN_PRIME_RETRY_MS = 1000;
/** v6.8.8.10 s2 (0.3): the longest the first pin waits for the first read of his starred examples (a launcher read on this Mac). */
export const QWEN_EXAMPLES_WAIT_MS = 1500;
/** v6.8.6.3 Gate A (§3.1): how long a turn waits for a worker LocAI is restarting by itself, and the one line TAI says
 *  when a reply was lost to a worker loss (only then; a cancellation the owner caused says nothing). */
export const QWEN_RESTART_WAIT_MS = 30_000;
/** v6.8.6.3 Gate A (§3.5): earlier conversation is capped by size, not by turn count: prompt processing time grows with
 *  every token, and older turns drop first (whole turns, never the current one). In the hybrid mode Apple's summary of
 *  older turns usually keeps the history well under it.
 *  v6.8.7.1 Gate 4 (D5): the cap is the one packer's history slice for Qwen's 16K window (15%: 7,371 characters). */
// v6.8.8.8 s4 (X1): earlier turns are rendered in turn/deepHistory.ts; re-exported here as before.
export { qwenHistory, interruptedNote, QWEN_HISTORY_BUDGET_CHARS, QWEN_HISTORY_TRIM_TO };
export const QWEN_LOST_REPLY_LINE = 'I lost that reply because my local model restarted. Ask me again?';
export const QWEN_LOST_REST_LINE = ' I lost the rest of that reply because my local model restarted. Ask me again?';
const workerLost = (message: string) => /stream interrupted|worker disconnected|ended without a complete safe answer| is restarting; try again| is not ready; (?:explicitly start|start it first)/i.test(message);   // s5 (0.3): the launcher names the profile
type Message = DeepMessage;
/* v6.8.8.10 s2 (0.3). Cause (Ty's 12-20 Gemma conversation tai-mxw7ucne, replies 4 and 5: `warmRead.code` prime-messages):
   a turn whose reply did not do what was asked is left out of the history the next turn sends (memory/rollingSummary.ts
   actionNotDone), so the next turn's start, rendered by qwenHistory, ended on his message, and the worker reads a start only
   when it ends on her reply or a tool's result (locai-qwen-worker.py validate_prime). The start read ahead is the one the
   next turn sends with its trailing messages of his set aside (they are not part of it: the next turn sends its own), or
   her system message alone when what is left does not end on her reply or a tool's result. Pure. */
/** The most messages one warm read may hold (the worker's own bound). */
export const QWEN_PRIME_MAX_MESSAGES = 63;
export function primeMessagesOf(system: string, history: readonly Message[]): Message[] {
  const h = [...history];
  while (h.length && h[h.length - 1]!.role === 'user') h.pop();
  const last = h[h.length - 1];
  if (!last || (last.role !== 'assistant' && last.role !== 'tool') || h.length + 1 > QWEN_PRIME_MAX_MESSAGES) return [{ role: 'system', content: system }];
  return [{ role: 'system', content: system }, ...h];
}
type Identity = { id: string; runtime: string; runtimeVersion: string; configSha256: string; fixture: boolean; contextTokens: number };
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const abortError = () => new DOMException('Local response cancelled', 'AbortError');
/** v6.8.8.2 B6: who is looking, for Apple's on-device picture answer (it takes one prompt, no instructions). */
const PCC_PICTURE_LEAD = `You are ${PERSONA_RECORD.spokenName}, Ty's assistant. Answer him in a short spoken reply.`;
const APPLE_PICTURE_TOO_BIG_LINE = 'That picture is too large for Apple’s on-device model.';
/** v6.8.8.2 Gate B: the deep seat's private cloud speaks this responder's stream through the launcher's `/tai/pcc/`
 *  routes (scripts/locai-pcc-service.mjs `generate`); its identity is fm serve's, never Qwen's. */
export const PCC_IDENTITY: Identity = Object.freeze({ id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 });
export const PCC_MODEL = 'apple-private-cloud-compute';
function pccIdentity(value: unknown): boolean {
  const i = value as Partial<Identity> | null;
  return !!i && i.id === PCC_IDENTITY.id && i.runtime === PCC_IDENTITY.runtime && i.fixture === false;
}
/** v6.8.8.9 s1 Gate A: a worker identity is accepted only when it equals a profile of scripts/local-models.json. */
function verifiedIdentity(value: unknown): value is Identity {
  return profileOfIdentity(value) !== null;
}
/** v6.8.8.9 s4 (G2): a worker running the local model in the seat (another profile's worker is not this seat's). */
function seatIdentity(value: unknown): value is Identity { return profileOfIdentity(value)?.key === seatedLocalModel().key; }

/** Corrective round 3 (K3): what Qwen is told about a reply that was cut short. It used to replace the reply itself
 *  ("[Previous response interrupted. …]"), but the warm read after a reply reads the reply as written, before anyone knows
 *  it will be cut: every later turn then differed from the warm read at that reply's first token. On Ty's speed check
 *  (every reply ended early by the check) that token sat just under 1,024 (the system message is about 980 tokens), so
 *  only the 512-token checkpoint could be reused. Now the reply stays as written and this note opens the next message. */
/** K3: where a request first differs from the warm read before it. `none`: every message the warm read held is the start
 *  of this request (all of it can be reused). Otherwise the layer the first different character is in, the message's
 *  index and the character offset in it. Numbers and a kind only. */
export interface WarmDifference { kind: 'none' | 'system-fixed' | 'system-slow' | 'earlier-owner' | 'earlier-reply' | 'this-turn'; message: number; offset: number; noteInWarm: boolean; noteInRequest: boolean; /** v6.8.8.9 s2 (A2): the warm read carried this request's tools */ toolsSame?: boolean }
/** v6.8.8.1 B1 (F5, the carried check): whether her handover note was in the system text of the warm read and of the request.
 *  A difference at the note's first character then says which side lacked it (true/false only, never text). */
/* v6.8.8.9 s2 (A2): for the local seat with her tools the note rides in the turn's own message (the last), so it is looked for
   there too. */
const hasNote = (m: readonly Message[]) => (m[0]?.role === 'system' && m[0].content.includes(HANDOVER_HEADER)) || (m.length > 1 && m[m.length - 1]!.role === 'user' && m[m.length - 1]!.content.includes(HANDOVER_HEADER));
/** v6.8.8.9 s2 (A2): two messages are the same only when their calls and the call a result answers are too. Pure. */
const sameMessage = (a: Message, b: Message | undefined) => !!b && a.role === b.role && a.content === b.content
  && JSON.stringify(a.tool_calls ?? null) === JSON.stringify(b.tool_calls ?? null) && (a.tool_call_id ?? null) === (b.tool_call_id ?? null);
export function warmDifference(primed: readonly Message[], sent: readonly Message[], fixedChars: number): WarmDifference {
  const notes = { noteInWarm: hasNote(primed), noteInRequest: hasNote(sent) };
  for (let i = 0; i < primed.length; i++) {
    const a = primed[i]!, b = sent[i];
    if (sameMessage(a, b)) continue;
    let k = 0; const x = a.content, y = b?.content ?? ''; while (k < x.length && k < y.length && x[k] === y[k]) k++;
    const last = i === sent.length - 1;
    const kind: WarmDifference['kind'] = !b || last ? 'this-turn' : a.role === 'system' ? (k < fixedChars ? 'system-fixed' : 'system-slow') : a.role === 'assistant' || a.role === 'tool' ? 'earlier-reply' : 'earlier-owner';
    return { kind, message: i, offset: k, ...notes };
  }
  return { kind: 'none', message: primed.length, offset: 0, ...notes };
}
/* ── v6.8.7.4 D2 — one prompt layout, three layers ─────────────────────────────────────────────────────────────────
   Qwen's prefix cache reuses a request only up to the first token that changed (in 512-token checkpoints). So the system
   message holds only the two stable layers: FIXED (identity, rules, where it runs, what LocAI can do for these settings,
   the boundaries) and SLOW (Ty's preferences, then TAI's handover note). Everything that changes on its own (the
   working line, the date and time, what is not available right now, senses, a look instruction, the host read) is
   LocAI's note at the start of the FINAL user message, after the earlier turns, so the system message and the earlier
   history stay byte-identical from turn to turn. Recalled memories and host data follow the note as labelled DATA. */
export { QWEN_TURN_NOTE_HEADER };

/** v6.8.7.4 D2: the label before the owner's words in Qwen's final user message (after the note, memory and host data). */
export const QWEN_OWNER_LABEL = 'Ty asks: ';
/** v6.8.8.2 B10: what the deep seat sends for a spoken turn, for "Check-up · Private cloud": the system text the private
 *  cloud's responder sends (persona with its own brain facts, capability list, behaviour, handover note) and what goes in
 *  front of Ty's words (the turn note: date, spoken style; then the owner label). Before, the check-up sent Qwen's
 *  instructions alone through /tai/pcc/chat, and its identity cases used the dataset's stand-in, so it measured something
 *  the deep seat does not do (it lost her identity where the live path kept it). */
/* v6.8.8.2 Gate F (F1.4): the check-up's web-faithfulness cases (w03 must abstain, w04 must cite) were asked with the
   dataset's one-line instruction, not what a deep web turn sends; with `webInstruction` (webLookup.ts WEB_INSTRUCTION) the
   result also carries the web turn's note (the same note with that instruction as its host read) and the owner label, so
   the private cloud is checked with the live web turn's layout: note, the pages as data, then Ty's question. */
export function deepSeatCheckupTurn(i: { capabilityFacts?: readonly CapabilityFact[]; handoverNote?: string; behaviorText?: string; webInstruction?: string } = {}): { system: string; prefix: string; web?: { note: string; owner: string } } {
  const split = splitCapabilityFacts([...(i.capabilityFacts ?? [])]);
  const system = qwenSystemLayers({ brain: PCC_DEEP_MANIFEST, behaviorText: i.behaviorText, capabilityFacts: split.fixed, handoverNote: i.handoverNote }).text;
  const note = qwenTurnNote({ now: nowLine(), facts: split.turn, spoken: spokenStyleLine() });
  const web = i.webInstruction ? { note: qwenTurnNote({ now: nowLine(), facts: split.turn, hostRead: i.webInstruction, spoken: spokenStyleLine() }), owner: QWEN_OWNER_LABEL } : undefined;
  return { system, prefix: `${note}\n\n${QWEN_OWNER_LABEL}`, ...(web ? { web } : {}) };
}
/** The owner's words in a final user message Qwen was sent (the whole text when it carries no LocAI blocks). For tests and
 *  probes that look for the current turn. */
export function qwenOwnerWords(content: string): string {
  const at = content.lastIndexOf(`\n\n${QWEN_OWNER_LABEL}`);
  return at >= 0 ? content.slice(at + 2 + QWEN_OWNER_LABEL.length) : content;
}
/** v6.8.8.9 s2 (C3): the line that tells the answer after her call what she already said on this turn. */
export const saidBeforeLine = (words: string) => `You already said this on this turn, before LocAI ran your tool: "${words}" Do not say it again; say only what LocAI's result adds.`;
/** This turn's LocAI note: instructions and facts that change on their own. Empty parts are left out. */
export function qwenTurnNote(p: { working?: WorkingProfile; now: string; facts?: readonly CapabilityFact[]; look?: string; hostRead?: string; /** v6.8.8 U2: the turn continues the one before it */ continued?: boolean; /** v6.8.8 U3: the reply will be read aloud: the persona's spoken-style line */ spoken?: string; /** v6.8.8 U4: LocAI can look this turn up: Qwen's typed hand-up line */ currentFacts?: boolean; /** R4c: nothing runs after this reply */ noLater?: boolean; /** v6.8.8 Gate A2 (A2-3): a question about Ty himself */ aboutTy?: boolean; /** 6B C3: what she just kept (memory/keepTold.ts) */ kept?: string; /** v6.8.8.7 s3 (F6): a search that just ran and found nothing she could use (data) */ searched?: string; /** v6.8.8.8 s1 (D3): the sum LocAI worked out for her calculate tool */ calculated?: string; /** v6.8.8.8 s3 (A1): her look-up read no page */ unread?: string; /** v6.8.8.8 s4 (R4): a Mac command LocAI tried and could not do */ tried?: string; /** v6.8.8.9 s2 (C3): what she already said on this turn */ saidBefore?: string; /** v6.8.8.9 s3 (D3.5): what LocAI did with the document tool */ documentDone?: string; /** v6.8.8.9 s7 (N1): what LocAI is doing, for her one sentence */ didThis?: string; /** v6.8.8.9 s8 (A5): his recording is attached */ heardClip?: string; /** v6.9 s7 (A1): an errand waits for his answer (turn/tools.ts errandWaitsNote) */ errandWaits?: string }): string {
  const parts = [p.working && p.working !== 'conversation' ? workingGuidance(p.working) : '', p.now, (p.facts ?? []).map(f => f.sentence).join(' '), p.errandWaits ?? '', p.look ?? '', p.hostRead ?? '', p.continued ? CONTINUED_TURN_LINE : '', p.spoken ?? '', p.aboutTy ? ABOUT_TY_TURN_LINE : '', p.currentFacts ? QWEN_CURRENT_FACTS_LINE : p.noLater ? NO_LATER_LINE : '', p.kept ?? '', p.searched ?? '', p.calculated ?? '', p.unread ?? '', p.tried ?? '', p.saidBefore ? saidBeforeLine(p.saidBefore) : '', p.documentDone ?? '', p.didThis ?? '', p.heardClip ?? ''].filter(Boolean);
  return `${QWEN_TURN_NOTE_HEADER}\n${parts.join('\n\n')}`;
}

/** v6.8.8.9 s2 (A3): a finished turn the next warm read is rendered from: the history the turn was sent, its id, his words,
 *  the whole reply as the session keeps it, and its route (merged as the session merges it). */
export interface PrimeNextInput { history?: readonly TaiTurnV1[]; currentTurnId?: string; /** the id the session keeps the reply under (its call ids are rendered from it) */ replyTurnId?: string; userText: string; reply: string; route: Record<string, unknown> }
/** v6.8.5.2 — the owner's Qwen card values for one turn (read each turn: a change applies at the next owner turn). */
export interface QwenSampling { temperature: number; topP: number; /** v6.8.8.9 s6 (0b.2): null: none sent */ topK?: number | null; maxTokens: number; configId: string }
/** v6.8.8.9 s9 (0.10): a generate body's sampling fields, one place for the live turn and the probe (turn/liveRequest.ts). Pure. */
/* v6.8.8.10 s1 (0.3). Cause (Ty's 12-20 Gemma turns, his card on "none": the worker ran top-k 64): a top-k of none was left
   out of the body, and the worker reads a missing topK as the profile's own (Gemma's 64). His "none" is sent as an explicit
   null, which the worker reads as no top-k (locai-qwen-worker.py validate_sampling); left unset (undefined), the profile's
   default stands as before. */
export function samplingFields(sampling: Pick<QwenSampling, 'temperature' | 'topP' | 'topK' | 'maxTokens'> | undefined, maxTokens?: number): { maxTokens: number; temperature?: number; topP?: number; topK?: number | null } {
  return { maxTokens: sampling?.maxTokens ?? maxTokens ?? 512, ...(sampling ? { temperature: sampling.temperature, topP: sampling.topP, ...(Number.isInteger(sampling.topK) ? { topK: sampling.topK as number } : sampling.topK === null ? { topK: null } : {}) } : {}) };
}
export function createQwenResponder(opts: { fetchImpl?: typeof fetch; pollMs?: number; readyTimeoutMs?: number; now?: () => number; systemPrompt?: string; maxTokens?: number; stopOnClose?: boolean; brain?: BrainManifest; getSampling?: () => QwenSampling;
  /** v6.8.8.9 s3 (A1): true at a conversation's end when the worker is to stay loaded (the local seat with her tools: her
   *  stable start's snapshot lives as long as the worker); its stop is handed to brains/localSeat.ts keepLocalWorker. */
  keepWorker?: () => boolean;
  /** v6.8.8.9 s3 (A2): the tools' rule of the local seat's turns, read with `seatTools`; it is the end of her stable start. */
  seatRule?: () => string | null;
  /** v6.8.5.3 Gate B — the native look seam (tests inject; production uses LocAI Senses). */
  lookDeps?: DirectLookDeps;
  /** v6.8.6.2 Gate G — what LocAI can do, from the capability snapshot (the host passes it; tests may omit it). */
  capabilityFacts?: () => readonly import('./contracts').CapabilityFact[];
  /** v6.8.8.2 Gate B: 'pcc' answers through Apple's private cloud (fm serve, the launcher's `/tai/pcc/` routes) with this
   *  responder's whole prompt; no launch, stop or warm-up. Default: the local Qwen worker. */
  transport?: 'qwen-local' | 'pcc' | 'cloud-pro' | /** v6.8.8.7 s3 (L1): the paid deep brain he chose */ 'paid';
  /** v6.8.8.7 s2 (Gate D1): `cloud-pro` sends this same prompt (the private cloud's) to the "TAI Cloud Pro" shortcut as one
   *  text (brains/cloudPro.ts) and reads its whole reply as the stream's one text. Tests inject `cloudPro`. */
  cloudPro?: { generate: (body: { requestId: string; messages: Message[] }, signal?: AbortSignal) => Promise<Response>; readiness: () => Promise<import('./brains/cloudPro').CloudProReady> };
  /** v6.8.8.7 s3 (L1): `paid` sends this same prompt (the private cloud's) to the model he chose (brains/paidBrain.ts), through
   *  the inference broker on his own key; its stream is the deep seat's. Tests inject `paid`. */
  paid?: { generate: (body: { requestId: string; messages: Message[]; conversation?: string }, signal?: AbortSignal, onReceipt?: (r: PaidReceipt) => void) => Promise<Response>; readiness: (turn?: import('./brains/paidChoice').TurnRef) => import('./brains/paidBrain').PaidReady };
  /** v6.8.8.2 B6 (pcc transport): may this turn's picture go to Apple's private cloud (house rule 1: zero egress keeps it
   *  here)? It goes there only when also fm serve reported that the private cloud takes pictures (pcc-1, pcc1-image);
   *  otherwise Apple's on-device model looks (respondImage through LocAI Senses). */
  pictureToCloud?: () => boolean;
  /** v6.8.8.2 B6: Apple's on-device picture answer (tests inject; production: bench/applePicture.ts). */
  applePicture?: (prompt: string, image: PictureImage, signal?: AbortSignal) => Promise<ApplePictureOutcome>;
  /** v6.8.8.2 B6: a picture made ready for Apple's bound (tests inject; production: fittedFromDataUri). */
  fitPicture?: (dataUri: string) => Promise<{ image: PictureImage } | null>;
  /** v6.8.8.2 R4: reads Ty's reply to "Which camera?" when the rules cannot (tests inject; null: rules only). */
  lookChoiceReader?: LookChoiceReader | null;
  /** v6.8.8.9 s2 (A1): the tools the local seat's next turn will carry: its list while "Qwen uses her tools" is on (or
   *  a replay holds tools for it), null when off. The first warm read sends them, so it reads the start the first turn
   *  sends. With it null every warm read and request is what it was before this build. */
  seatTools?: () => readonly unknown[] | null;
  /** v6.8.8.9 s8 (0.5): told when the seat's tools change before a turn (a file attached with "+" adds the document tool), so
   *  the warm read is made again with the tools that turn will carry. Returns its unsubscribe. */
  subscribeSeatTools?: (f: () => void) => () => void;
  /** v6.8.8.10 s2 (0.3): waits for the first read of his starred examples (tests inject; production: teacher/styleExamples.ts). */
  styleExamplesReady?: (ms: number) => Promise<void>;
  /** v6.8.8.11 s4 (B2): the Briefing Card's text for the start read before any conversation (default memory/handoverNote.ts). */ loadBriefing?: () => Promise<string | undefined> } = {}): TaiResponder & { primeNext(o: PrimeNextInput): void } {
  const fetchImpl = opts.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const pro = opts.transport === 'cloud-pro', paid = opts.transport === 'paid';
  const pcc = opts.transport === 'pcc' || pro || paid;   // Cloud Pro and the paid brain get exactly what the private cloud gets
  /* v6.8.8.11 s3 (Gate B): whose window this responder packs for. Each brain has its own responder (host.ts), and with it its own
     history floor, so what one leaves out is never missing from another's. */
  const budgetRoute: BudgetRoute = paid ? 'paid' : pcc ? 'pcc' : 'qwen';
  const renderHistory = (turns: readonly TaiTurnV1[], current: string | undefined, offered: ReadonlySet<string> | null) => qwenHistory(turns, current, historyFloor, offered, historyBudgetCharsFor(budgetRoute));
  const proDeps = opts.cloudPro ?? { generate: cloudProGenerate, readiness: () => cloudProReadiness() };
  const paidDeps = opts.paid ?? { generate: paidGenerate as NonNullable<typeof opts.paid>['generate'], readiness: paidReadiness };

  /* v6.8.8.2 R1: a look names the brain that will receive its picture (lookBrain), and the capture is gated on that brain
     alone, here and in the launcher: the private cloud when it takes pictures and may be used, otherwise Apple on device;
     Qwen only in Qwen's own transport. The capture, its preview and Ty's confirmation are the same as ever. */
  const lookDeps: DirectLookDeps | undefined = opts.lookDeps;
  let pccTakesPictures = false;
  /* v6.8.8.10 s3 (Gate C2): the paid brain receives the picture itself when his "pictures and looks" switch is on (paidSight.ts);
     with it off, a look under the paid brain is answered by Apple on this Mac, as before (pictures stay off the paid brain). */
  const lookBrain = (): LookBrain => !pcc ? 'qwen' : paid && paidMaySee('look') && !!identity ? 'cloud' : identity && pccTakesPictures && opts.pictureToCloud?.() === true ? 'pcc' : 'apple';
  const now = opts.now ?? (() => Date.now());
  /** v6.8.8.11 s3 (A2): the tools the start last pinned carried. */
  let pinnedTools: string | null = null, /** v6.9.1 s1 (0.2): her start's own read was stopped or refused before it was kept: it is asked again after the next read */ pinMissed = false;
  let identity: Identity | null = null, prepared = false;
  let lastLaunch: { profile: string; room: Record<string, unknown> | null; note: string | null } | null = null;   // s6 (0.6)
  let previousRequest: Promise<void> = Promise.resolve();
  /** v6.8.6.3: the request still in flight (if any). A new turn names it as `supersedes`, so the launcher replaces it cleanly. */
  let inFlight: string | null = null;
  /** v6.8.7.4 D2: where the last history trim left the earlier turns (the first turn kept), and the handover note the last
   *  turn carried (the warm-up rebuilds the slow layer with it). */
  let historyFloor: string | null = null, lastHandover: string | undefined, /** v6.8.8.11 s4 (B2): the Briefing Card this conversation carries */ lastBriefing: string | undefined;
  /* v6.8.7.4 D2 warm-up: after readiness, and again in idle time when the slow layer changes, LocAI asks the worker to read
     the fixed + slow system prefix once (POST prime), so the first turn finds it cached. Never awaited by a turn; any
     failure (or a launcher without prime) is ignored. */
  let primed: string | null = null, priming = false, primeAgain = false, /** 0.3: one more ask after a busy refusal; v6.8.8.10 s2 (0.3): per start asked (its warm key) */ retriedBusy: string | null = null, primeAbort: AbortController | null = null, unsubscribe: Array<() => void> = [];
  let lastWarm: { state: 'read' | 'remembered' | 'yielded' | 'refused' | 'failed' | 'pending'; history: boolean; at: number; ms?: number; boundaryTokens?: number; messages?: Message[]; /** A2 */ tools?: readonly unknown[] | null; /** s7 (G1): why it was not read */ code?: string; /** s9 (0.2): the worker's or launcher's own reason, at most 120 characters */ why?: string } | null = null;
  /* v6.8.8.10 s1 (A4): his starred replies, as examples of tone, for the model on this Mac only (never sent to the private
     cloud or a paid brain: house rule 1). In the slow layer, so they are read once into her kept start. */
  const examples = (): readonly string[] => (pcc || opts.systemPrompt !== undefined ? [] : styleExamplesNow());
  const currentPrefix = () => { const stable = stableLayout(); const text = qwenSystemPrefix({ brain: opts.brain, behaviorText: loadTaiBehavior().text,
    capabilityFacts: besideCard((() => { try { return opts.capabilityFacts?.() ?? []; } catch { return []; } })(), stable ? seatRule() : null), handoverNote: stable ? undefined : lastHandover, briefing: stable ? undefined : lastBriefing, examples: examples(),
    /* v6.8.8.11 s3 (A2): and the habits proven on this seat, as its turns carry them (respond, below): without them the start read
       ahead was not the one a turn sends. */ ...(!pcc && typeof learnedNow().habits?.local === 'string' ? { habits: learnedNow().habits!.local } : {}) });   // A2, A4
    return stable ? stableStart(text, seatRule(), lastBriefing) : text; };   // v6.8.8.9 s3 (A2): and her tools' rule
  /** After a reply: the next turn's system message and earlier turns, exactly as that turn will send them (qwenHistory). */
  let nextPrefix: Message[] | null = null;
  /** v6.8.8.9 s1 Gate C (C5): the tools the local seat's last turn offered, sent with each warm read so it reads the start
   *  the next turn (offering the same tools) will send. Null with her tools off: a warm read is then exactly as before. */
  let primeTools: readonly unknown[] | null = null;
  /* v6.8.8.9 s2 (A1). Cause (Ty's exports of 12-14: `cachedPromptTokens` 0 and about 12.6 s of prompt reading on each first
     turn): `primeTools` was set only by a turn, so the warm read before the first turn carried no tools and read a prompt
     that turn never sends. The seat's tools are known before any turn (`seatTools`); a responder without it keeps the
     tools of the last turn's first ask, as before. */
  const seatTools = (): readonly unknown[] | null => { if (pcc || !opts.seatTools) return null; try { return opts.seatTools() ?? null; } catch { return null; } };
  const warmTools = (): readonly unknown[] | null => (opts.seatTools ? seatTools() : primeTools);
  /* v6.8.8.9 s3 (A2). Cause (Ty's export of 12-14, turn 2: 2,605 of 3,219 tokens cached, 614 read again, `turnChars` 2,489):
     the tools' rule was sent inside every turn's own message, so it was read again on every turn. For the local seat with
     her tools it ends her system message instead, after the slow layer: it is the same on every turn of the seat (its
     tools' rule and the Capability Card, turn/tools.ts spineRule), so it is part of the start that never changes and is read once. The
     private cloud, Cloud Pro and the paid brain keep it in the turn's message, as before. */
  const seatRule = (): string | null => { if (!opts.seatRule) return null; try { return opts.seatRule() || null; } catch { return null; } };
  /* v6.9.1 s1 (Gate B): with the Capability Card in the prompt (the end of the tools' rule), the persona's own list of what LocAI can
     do is not said a second time. The same on every turn of a seat whose tools are on, so the start read ahead stays the start. */
  const besideCard = (facts: readonly CapabilityFact[], rule: string | null | undefined): CapabilityFact[] => (rule?.includes(CARD_HEADER) ? facts.filter(f => f.id !== CARD_REPLACES_FACT) : [...facts]);
  const withRule = (system: string, rule: string | null | undefined) => (rule ? `${system}\n\n${rule}` : system);
  /* v6.8.8.11 s4 (Gate B2): the local seat's system message with her tools: the persona, the tools' rule, then the Briefing Card.
     The card is last because it is the one part a new conversation changes: what is before it stays read (the prefix cache
     reuses a start up to where it first differs). The same text on every turn of a conversation. */
  const stableStart = (system: string, rule: string | null | undefined, card: string | undefined) => withRule(withRule(system, rule), briefingLayer(card));
  /* v6.8.8.9 s2 (A2). Cause (both exports: `warmRead.differs` system-slow at offset 3416, `noteInWarm` false,
     `noteInRequest` true; `slowChars` 806 then 920): her handover note is fitted to each turn (memory/withHandoverNote.ts
     fitNote) and sat in the system message, so every request differed from the warm read inside the system message and the
     whole conversation after it was read again. For the local seat with her tools the system message holds only what is
     stable across a conversation, and the fitted note rides in the turn's own message with its note, rule and memory. The
     private cloud, Cloud Pro, the paid brain, and Qwen with her tools off are sent exactly what they were. */
  const stableLayout = () => !pcc && opts.systemPrompt === undefined && !!seatTools();
  /** What a warm read or a request made warm: its system text and the tools it carried. */
  const warmKey = (system: string, tools: readonly unknown[] | null | undefined) => `${system}\u0000${tools ? JSON.stringify(tools) : ''}`;
  /** A3: the system message of the last request sent (the next turn's, unless a setting changed). */
  let lastSystem: string | null = null;
  let primeRun: Promise<void> | null = null;   // v6.8.8.9 s5 (0.1e): the warm read prepare started
  const prime = async (slowChanged = false): Promise<void> => {
    if (opts.systemPrompt !== undefined || !identity || pcc) return;   // the private cloud keeps no warm prefix
    if (slowChanged) nextPrefix = null;   // the system message the next turn sends changed: prime that instead
    /* v6.9.1 s1 (0.2): a warm read runs only between turns, whoever answers the turn (floor/turnFloor.ts): asked while one holds
       the floor it waits, and is asked when the floor is free (`floorEdges`). */
    if (inFlight || priming || turnFloorTaken()) { primeAgain = true; return; }
    let messages: Message[], fromNext = false;
    const tools = warmTools();   // A1
    if (nextPrefix) { messages = nextPrefix; nextPrefix = null; fromNext = true; }
    else {
      let prefix: string; try { prefix = currentPrefix(); } catch { return; }
      /* v6.8.8.11 s3 (A2): a turn sent without the document tool leaves its own start read (`primed`) while the start kept for
         good is still the one with it; the start is read again until the one kept is the one the next turn sends. */
      const key = warmKey(prefix, tools);
      if (key === primed && (!(stableLayout() && tools) || pinnedTools === JSON.stringify(tools))) return;
      messages = [{ role: 'system', content: prefix }];
    }
    priming = true; primed = warmKey(messages[0].content, tools); const ac = primeAbort = new AbortController();
    /* v6.8.8.9 s3 (A1). Cause (Ty's export of 12-14, turn 1: the warm read "pending", nothing cached, 11,102 ms for 3,166
       tokens): every conversation read the same start (her fixed persona, her tools and their rule) from nothing, and that
       read took as long as the turn it was meant to save. The read of the stable start alone (the system message and the
       seat's tools, no earlier turn) is pinned: the worker keeps its snapshot for as long as it lives, as the last one its
       cache drops (scripts/locai-qwen-worker.py pin), and a later conversation's warm read of it is remembered at once. */
    const pin = messages.length === 1 && stableLayout() && !!tools;
    // Checkpoint A (C5): what became of this warm read is kept for the next turn's record (it used to be thrown away, so
    // a refused or failed read looked the same as one that ran).
    const w: NonNullable<typeof lastWarm> = lastWarm = { state: 'pending', history: messages.length > 1, at: Date.now(), messages, tools };   // K3: kept in memory to compare with the next turn; never recorded
    try {
      const r = await whileOpen('warm', () => call('prime', { messages, ...(tools ? { tools } : {}), ...(pin ? { pin: true } : {}) }, ac.signal)), b = await r.json().catch(() => null) as { remembered?: boolean; ms?: number; boundaryTokens?: number; code?: string; error?: string | { code?: string; message?: string } } | null;
      w.at = Date.now();
      if (r.ok) { w.state = b?.remembered === true ? 'remembered' : 'read'; if (typeof b?.ms === 'number') w.ms = Math.round(b.ms); if (typeof b?.boundaryTokens === 'number') w.boundaryTokens = b.boundaryTokens; if (pin) { pinnedTools = JSON.stringify(tools); pinMissed = false; } }
      else {
        w.state = b?.code === 'prime-yielded' ? 'yielded' : r.status === 409 || r.status === 503 ? 'refused' : 'failed'; primed = null;   // not read: the same text may be asked for again
        /* v6.8.8.9 s7 (G1). Cause (Ty's Gemma turns of 12-18: `warmRead.state` "refused" each time, and the record could not say
           why): the launcher's or the worker's code is kept with it (busy-generating, prime-busy, busy, not-ready,
           prime-interrupted, prime-unsupported, ...). A code only, at most 40 characters. */
        const err = b?.error, code = b?.code ?? (typeof err === 'object' ? err?.code : undefined);
        w.code = typeof code === 'string' && code ? code.slice(0, 40) : `http-${r.status}`;
        /* v6.8.8.9 s9 (0.2): the reason beside the code (`prime-unsupported` said which probe did not pass). The worker's own
           text about its probes, never anything he said; at most 120 characters. */
        const why = typeof err === 'string' ? err : err?.message;
        if (typeof why === 'string' && why.trim()) w.why = why.replace(/\s+/g, ' ').trim().slice(0, 120);
      }
    }
    catch { w.at = Date.now(); w.state = ac.signal.aborted ? 'yielded' : 'failed'; w.code = ac.signal.aborted ? 'page-yielded' : 'no-answer'; primed = null; /* an optimisation; never fatal */ }
    finally {
      priming = false; if (primeAbort === ac) primeAbort = null;
      /* v6.8.8.10 s1 (0.3). Cause (Ty's 12-20 records: after a command turn, the next turn's warm read `refused` busy-generating):
         her own sentence for a done command (mac/herWords.ts) is stopped at its bound, and the launcher holds the stopped
         request until the worker confirms it ended; the warm read asked in that moment was refused and never asked again,
         so the next turn read its whole start. A warm read refused only because something was still running is asked once
         more, the same messages, after the launcher's drain wait (never while a reply runs). */
      const busy = w.state === 'refused' && (w.code === 'busy-generating' || w.code === 'prime-busy' || w.code === 'busy');
      if (pin && (busy || w.state === 'yielded')) pinMissed = true;
      if ((busy || (ac.signal.aborted && turnFloorTaken() && !inFlight)) && fromNext && !nextPrefix) nextPrefix = messages;   // v6.9.1 s1 (0.2): stopped for a turn another brain answers: read after it
      /* v6.8.8.10 s2 (0.3). Cause (Ty's 12-20 Qwen turn 1: `pinnedStart.firstDiffAt` 2628, her pinned start 3,017 tokens without
         her starred examples): the examples arrive just after readiness, while the launcher's own read at readiness runs; the
         start with them was refused busy, and the one retry had already been spent on the start without them, so the pin
         with them was never asked again. The retry is per start asked: a different start (a new slow layer) gets its own. */
      const askedKey = warmKey(messages[0].content, tools) + (messages.length > 1 ? `\u0000${messages.length}` : '');
      if (busy && retriedBusy !== askedKey) { retriedBusy = askedKey; const t = setTimeout(() => { if (!inFlight && !priming && identity) void prime(); }, QWEN_PRIME_RETRY_MS); (t as { unref?: () => void }).unref?.(); }
      else if (!busy) retriedBusy = null;
      if (primeAgain && !inFlight && identity) { primeAgain = false; void prime(); }
      // A2: after a conversation's own read, the kept start is made the next turn's again (a document came into play or left it).
      else if (!pin && (w.state === 'read' || w.state === 'remembered') && !nextPrefix && !inFlight && identity && pinStale()) void prime();
    }
  };
  /* v6.9.1 s1 (0.2): a turn that takes the floor stops the warm read at once. The page's own ask is dropped, and the launcher
     stops the worker's read when it sees that (scripts/locai-qwen-service.mjs /tai/local/prime): before, the drop ended the
     page's request and the worker read on. What it had read to its last checkpoint is kept, so the read goes on from there. */
  const floorEdges = { taken: () => { if (priming) { primeAgain = true; primeAbort?.abort(); } }, free: () => { if (identity && !inFlight && !priming && (primeAgain || nextPrefix)) { primeAgain = false; void prime(); } } };
  /** A2: whether the start kept for good carries other tools than a turn now sends. The tools alone are compared: they are what
   *  a document or a switch changes; a changed system message is told by its own listeners. */
  const pinStale = (): boolean => { const tools = warmTools(); return (pinMissed || pinnedTools !== null) && !!tools && stableLayout() && JSON.stringify(tools) !== pinnedTools; };
  const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
    const done = () => { clearTimeout(t); signal.removeEventListener('abort', stop); };
    const stop = () => { done(); reject(abortError()); };
    const t = setTimeout(() => { done(); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true }); if (signal.aborted) stop();
  });
  const call = (path: string, body?: unknown, signal?: AbortSignal): Promise<Response> => pro || paid
    ? (path === 'generate' ? (pro ? proDeps.generate(body as { requestId: string; messages: Message[] }, signal) : paidDeps.generate(body as { requestId: string; messages: Message[] }, signal))
      : Promise.resolve(new Response(JSON.stringify({ state: 'ready' }), { status: 200 })))   // a shortcut or a provider has no worker to ask or cancel: Stop aborts its run
    : fetchImpl(`/launcher/tai/${pcc ? 'pcc' : 'local'}/${path === 'generate' || !pcc ? path : 'status'}`, {
    headers: pcc ? HEADERS : { ...HEADERS, ...seatHoldHeaders() }, method: body === undefined ? 'GET' : 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal,   // s10 (Z3): the page's own hold (the replay), when it holds the seat
  });
  const status = async (signal?: AbortSignal) => {
    const r = await call('status', undefined, signal);
    if (!r.ok) throw new Error(`Local runtime status unavailable (HTTP ${r.status}).`);
    return r.json();
  };
  const pccPrepare = async (signal: AbortSignal) => {
    if (paid) {
      const r = paidDeps.readiness({ signal });
      if (!r.ready) throw new Error(r.reason);
      identity = paidIdentity(r.model) as unknown as Identity; prepared = true; pccTakesPictures = false;   // pictures stay with the private cloud (L2: looks are a source)
      return;
    }
    if (pro) {
      const r = await proDeps.readiness();
      if (!r.ready) throw new Error(r.reason);
      identity = CLOUD_PRO_IDENTITY as unknown as Identity; prepared = true; pccTakesPictures = false;   // a shortcut takes text only
      return;
    }
    const s = await status(signal).catch(() => null) as { state?: string; reason?: string; pccCheck?: { available?: boolean | null }; image?: string | null } | null;
    if (!s) throw new Error('The LocAI launcher is not reachable for the private cloud.');
    if (s.state !== 'ready') throw new Error(s.reason ?? `fm serve is ${s.state ?? 'not running'}.`);
    if (s.pccCheck?.available === false) throw new Error("Apple's private cloud is not available to fm serve here.");
    identity = PCC_IDENTITY; prepared = true; pccTakesPictures = s.image === 'taken';
  };
  /** v6.8.8.2 B6: Apple's on-device model looks at the confirmed picture and answers once; the look's receipt and Activity
   *  are finished as for any look. Its route says who looked. */
  async function answerPictureOnDevice(look: ArmedLook, said: string, context: TaiResponderContext, signal: AbortSignal): Promise<string> {
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'apple', deepWhy: 'image', pictureBy: 'apple-on-device', reason: "A picture: Apple's private cloud does not take pictures here (or may not be used now), so Apple's on-device model looked." });
    void discardCapture(look.capture.imageRef).catch(() => undefined);
    const image: TaiImageReceipt = { source: look.capture.source, ...(look.subject === 'desk' ? { subject: 'desk' as const } : {}), ...(context.origin ? { origin: context.origin } : {}), consent: look.capture.source === 'camera' ? 'camera-look' : look.capture.source === 'given' ? 'owner-image' : 'screen-look', captureMs: look.capture.captureMs,
      outcome: 'failed', discarded: true, sha256: look.capture.sha256, capturedAt: look.capturedAt, confirmedAt: look.armedAt, retainRequested: look.retain };
    const fit = await (opts.fitPicture ?? fittedFromDataUri)(look.capture.preview).catch(() => null);
    if (signal.aborted) throw abortError();
    const fail = (text: string, outcome: TaiImageReceipt['outcome'] = 'refused') => { finishLook(outcome, { ...image, outcome }, text, { answer: text, operationId: look.operationId }); context.onText?.(text); return text; };
    if (!fit) return fail(APPLE_PICTURE_TOO_BIG_LINE);
    const prompt = `${PCC_PICTURE_LEAD}\n\n${lookInstruction(look)}\n\nTy says: ${said}`;
    const r = await (opts.applePicture ?? askApplePictureAnySize)(prompt, fit.image, signal);
    if (signal.aborted) throw abortError();
    if (!r.ok) return fail(r.message);
    const answer = r.text.trim();
    if (!answer) return fail('Apple’s on-device model gave no answer about the picture.');
    finishLook('answered', { ...image, outcome: 'answered' }, null, { answer, operationId: look.operationId });
    context.onText?.(answer);
    return answer;
  }
  return {
    source: 'qwen-local', get label() { return pcc ? "Apple's Private Cloud Compute · fm serve" : `${seatedLocalModel().label} · ${seatedLocalModel().runtime === 'mlx-vlm' ? 'MLX-VLM' : seatedLocalModel().runtime} on this Mac`; }, streaming: true,
    get model() { return paid ? { requested: String(identity?.id ?? 'paid').replace(/^paid-/, ''), resolved: identity ? String(identity.id).replace(/^paid-/, '') : null } : pcc ? { requested: PCC_MODEL, resolved: identity ? PCC_MODEL : null } : { requested: seatedLocalModel().id, resolved: identity?.id ?? null }; },   // G3: the seated profile's id
    async availability() {
      if (pcc) { try { await pccPrepare(new AbortController().signal); return { available: true, state: 'ready' as const }; } catch (e) { return { available: false, state: 'unavailable' as const, reason: (e as Error).message }; } }
      try {
        const s = await status();
        if (!s.configured?.pythonExists || !s.configured?.modelExists) return { available: false, state: 'unavailable', reason: `${seatedName()} runtime/model is not installed at the configured local paths. Nothing was downloaded.` };
        if (s.state === 'failed') return { available: false, state: 'unavailable', reason: s.lastError?.message ?? 'Local model failed its readiness check.' };
        if (s.state === 'ready' && !verifiedIdentity(s.health?.identity)) return { available: false, state: 'unavailable', reason: `Ready worker identity is incompatible or a fixture; it is not qualified ${seatedName()} readiness.` };
        return { available: true, state: s.state === 'ready' ? 'ready' : 'runtime-stopped', reason: s.state === 'ready' ? undefined : `Start loads and probes ${seatedName()} locally. No provider call.` };
      } catch { return { available: false, state: 'launcher-offline', reason: 'The LocAI launcher is not reachable. Start LocAI; nothing falls back to a provider.' }; }
    },
    async prepare(signal) {
      if (!pcc) void pushListens();   // v6.8.8.9 s8 (A7): LocAI Voice keeps the clip ring only while his switch is on (and the seat hears)
      if (pcc) return pccPrepare(signal);
      claimLocalWorker();   // A1: a conversation holds the worker now (a kept worker is no longer LocAI's to stop on its own)
      const seat = seatedLocalModel();
      const r = await call('launch', { profile: seat.key }, signal);   // v6.8.8.9 s4 (G2): his choice picks the profile
      /* v6.8.8.9 s5 (0.2): a failed start says the model, the step and the reason (the launcher's record of it). The line stays
         under her choice in the selector until she starts. s6 (0.6): a launch is never refused for room; when macOS's pressure
         is warning or critical at the launch, the launcher's note is shown (a note, not a failure). */
      const failWith = (f: LocalFailedStart) => { const line = localFailureLine(f); noteLocalStart(seat.key, { line, failed: true }); return Object.assign(new Error(line), { code: 'LOCAL_START_FAILED', localStart: { profile: f.profile, code: f.code, step: f.step, message: f.message.slice(0, 300), ...(f.secondsIn != null ? { secondsIn: f.secondsIn } : {}), lines: (f.lines ?? []).slice(-20) } }); };
      if (!r.ok) {
        const body = await r.json().catch(() => ({})) as { error?: string; code?: string; room?: Record<string, unknown> };
        /* v6.8.8.9 s10 (Z3): a check holds the seat (the probe kit, the check-up): not a failed start, and nothing is kept
           against her in the selector; the turn says so plainly. */
        const held = seatHeldOf(r.status, body);
        if (held) throw Object.assign(new Error(seatHeldLine(held as never)), { code: 'SEAT_HELD' });
        const known = failedStartOf(await status(signal).catch(() => null), seat.key);
        throw failWith(known ?? { profile: seat.key, label: seat.label, code: String(body.code ?? `http-${r.status}`), step: body.code === 'missing' ? 'check' : 'start', message: body.error ?? `The launch was refused (HTTP ${r.status}).` });
      }
      const launched = await Promise.resolve().then(() => r.json()).catch(() => ({})) as { roomNote?: string; room?: Record<string, unknown> };
      noteLocalStart(seat.key, typeof launched.roomNote === 'string' ? { line: launched.roomNote, failed: false } : null);
      lastLaunch = { profile: seat.key, room: launched.room && typeof launched.room === 'object' ? launched.room : null, note: typeof launched.roomNote === 'string' ? launched.roomNote : null };
      prepared = true;
      const end = now() + (opts.readyTimeoutMs ?? 120_000);
      while (!signal.aborted && now() < end) {
        const s = await status(signal);
        if (s.state === 'failed') throw failWith(failedStartOf(s, seat.key) ?? { profile: seat.key, label: seat.label, code: 'failed', step: 'load', message: s.lastError?.message ?? 'The local runtime could not become ready.' });
        if (s.state === 'ready') {
          const i = s.health?.identity as Identity | undefined;
          if (!seatIdentity(i))
            throw new Error(`The local runtime identity is incompatible or a fixture. It cannot be presented as ${seatedName()} inference.`);
          identity = i;
          if (!pcc && opts.systemPrompt === undefined) startStyleExamples();   // A4: read now, and again when a star is pressed
          if (opts.systemPrompt === undefined && !unsubscribe.length) unsubscribe = [subscribeTaiBehavior(() => { void prime(true); }), subscribeInstructionOverrides(() => { void prime(true); }),
            ...(!pcc ? [subscribeStyleExamples(() => { void prime(true); }), subscribeTurnFloorEdges(floorEdges)] : []),   // A4: a star changes her slow layer once; v6.9.1 s1 (0.2)
            subscribeConversationNote((n, card) => { if (n !== lastHandover || card !== lastBriefing) { lastHandover = n; lastBriefing = card; void prime(true); } }),   // K3: a new conversation's note
            ...(opts.subscribeSeatTools ? [opts.subscribeSeatTools(() => { void prime(); })] : [])];   // s8 (0.5): the tools changed: warm read again with them
          /* v6.8.8.10 s2 (0.3): the first warm read (the pin of her stable start) waits for the first read of his starred
             examples, at most QWEN_EXAMPLES_WAIT_MS, so the start pinned is the one her turns send (a later change re-pins). */
          const examplesFirst = !pcc && opts.systemPrompt === undefined ? (opts.styleExamplesReady ?? styleExamplesReady)(QWEN_EXAMPLES_WAIT_MS) : Promise.resolve();
          /* v6.8.8.11 s4 (B2): and for the Briefing Card, in the same bounded wait: it is the end of that start. */
          let cardTimer: ReturnType<typeof setTimeout> | undefined;
          const cardFirst = !pcc && opts.systemPrompt === undefined && lastBriefing === undefined
            ? Promise.race([(opts.loadBriefing ?? loadBriefing)().then(c => { lastBriefing ??= c; }), new Promise<void>(r => { cardTimer = setTimeout(r, QWEN_EXAMPLES_WAIT_MS); })]).finally(() => clearTimeout(cardTimer)) : Promise.resolve();
          primeRun = Promise.all([examplesFirst.catch(() => undefined), cardFirst.catch(() => undefined)]).then(() => prime());   // never awaited here: readiness does not wait for the warm-up (s5 0.1e: warmStart does)
          return;
        }
        await new Promise<void>((resolve, reject) => {
          const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(abortError()); };
          const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, opts.pollMs ?? 200);
          signal.addEventListener('abort', abort, { once: true }); if (signal.aborted) abort();
        });
      }
      if (signal.aborted) throw abortError();
      throw failWith({ profile: seat.key, label: seat.label, code: 'readiness-timeout', step: 'load', message: `not ready within ${Math.round((opts.readyTimeoutMs ?? 120_000) / 1000)} s; no cloud fallback occurred` });
    },
    /** v6.8.8.9 s5 (0.1e): at LocAI's start, before he speaks: load the seated local model and read its stable start, then
     *  leave the worker loaded for the first conversation (close keeps it while she holds the seat). The warm read's state. */
    localStart: () => lastLaunch,
    pictureBrain: () => lookBrain(),   // v6.8.8.11 s3 (A1)
    async warmStart(signal: AbortSignal): Promise<string> {
      if (pcc) return 'not-local';
      await this.prepare!(signal);
      await primeRun?.catch(() => undefined);
      const state = lastWarm?.state ?? 'none';
      await this.close!();
      return state;
    },
    async close() {
      identity = null; primeAbort?.abort(); for (const u of unsubscribe) u(); unsubscribe = [];
      if (!prepared) return;
      prepared = false;
      // A1: the local seat with her tools keeps her worker (and its stable start) between conversations; LocAI stops it when
      // the Deep brain leaves her or her tools go off (brains/localSeat.ts releaseKeptLocalWorker).
      if (!pcc && opts.keepWorker?.()) { keepLocalWorker(() => call('stop', {})); return; }
      if (opts.stopOnClose !== false && !pcc) await call('stop', {}).catch(() => undefined);
    },
    async respond(userText: string, context: TaiResponderContext) {
      if (context.continues) userText = context.continues.joined;   // v6.8.8 U2: a continued turn is answered as the whole sentence
      /* v6.8.8.11 s3 (Gate B): the conversation as this brain's window holds it: every turn as it was said, or Apple's summary for
         the older ones. The hybrid chose for the brain in the seat; when another answers, its own view is taken here. */
      if (context.historyViews) {
        const v = context.historyViews, compact = conversationChars(v.full) >= compactsFrom(budgetRoute), is = context.summaryCovers != null;
        if (compact && !is) context.onRoute?.({ answeredBy: 'qwen', assists: [v.assist] });
        context = { ...context, history: [...(compact ? v.compact : v.full)], summaryCovers: compact ? v.covers : undefined, historyViews: undefined };
      }
      /* v6.8.8.7 s3 (Gate L2): the paid deep brain sees only what Ty lets it see, enforced here where its request is packed.
         A turn that needs a source he left off is refused before anything is sent (the deep seat goes on in the chart and
         says so once); earlier turns that carried a withheld source are left out; her memory pack and the handover note
         (her memory of him) go only when memory is on. The turn's record says what it was sent and what was withheld. */
      if (paid) {
        const row = paidLaneRow(), now = withheldOf(context.readFrom, row);
        if (now) throw Object.assign(new Error(`The paid brain may not see ${now.words}.`), { code: 'withheld', withheld: now.words, sources: now.sources });
        const safe = cloudSafeHistory(context.history, row, { paid: true }), memoryOn = row.memory === true;
        const sent: PaidSeeable[] = [...new Set([...(context.readFrom ?? []), ...(memoryOn && (context.memory?.full.text || context.briefing) ? ['memory' as const] : [])])];
        const withheld = [...new Set([...safe.withheld.flatMap(w => w.sources), ...(!memoryOn && (context.memory?.full.text || context.handoverNote || context.briefing) ? ['memory' as const] : [])])];
        context.onRoute?.({ answeredBy: 'qwen', paidSent: { sources: sent, withheld, turnsLeftOut: safe.withheld.length } });
        context = { ...context, history: safe.history, ...(memoryOn ? {} : { memory: undefined, handoverNote: undefined, handoverNoteCompact: undefined, briefing: undefined }) };
      }
      const turnId = context.currentTurnId;   // v6.8.7.4 D0: waits and moments named in the turn record
      const dry = context.requestOnly;   // v6.8.8.8 s8 (Gate M): build the request, send nothing, touch no state
      // v6.8.8.9 s8 (Gate T, T1): the local seat builds its request dry too (the teacher's local student), with no worker asked.
      // v6.8.7.4 D2: a new turn cancels any warm-up in flight (the launcher also yields a prime to a reply).
      const warm = dry ? null : lastWarm; if (!dry) lastWarm = null;   // Checkpoint A (C5): the warm read this turn found, for its record
      const warmRead = warm ? { state: warm.state, history: warm.history, ...(warm.code ? { code: warm.code } : {}), ...(warm.why ? { why: warm.why } : {}), ...(warm.ms != null ? { ms: warm.ms } : {}), ...(warm.boundaryTokens != null ? { boundaryTokens: warm.boundaryTokens } : {}), ...(warm.state === 'pending' ? {} : { agoMs: Math.max(0, Date.now() - warm.at) }) } : { state: 'none' as const };
      if (!dry) { primeAbort?.abort(); nextPrefix = null; primeAgain = false; }
      context = dry ? await withHandsTaskContext(userText, context, 'qwen') : await timedWait(turnId, 'hands-context', withHandsTaskContext(userText, context, 'qwen'));
      // v6.8.8.2 B6: with the private cloud a picture can still be answered by Apple on device when fm serve is down.
      if (!identity && !pcc && !dry) throw new Error(`The local model has not passed readiness. Explicitly start ${seatedName()} first.`);
      let signal = context.signal ?? new AbortController().signal;
      if (signal.aborted) throw abortError();
      // v6.8.5.2 — conversational looks. A request naming no source asks "Screen or camera?" and captures nothing; the
      // owner's next turn answers it. A named source opens that source's selection. Host sentences, never model output.
      const hostReply = (reply: string, reason: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason }); context.onText?.(reply); return reply; };
      // v6.8.5.3 Gate B — conversation is the control: a direct owner request runs ONE look end to end on this turn
      // (lookDirect.ts). "Visual analysis" still asks "Screen or camera?"; several cameras/displays → "Which one?".
      /* v6.8.8.11 s3 (A1): a look her own tool call took is this answer's picture: no look request, pending choice or order is
         read again, and it goes only to the brain it was taken for (R1). */
      let look: ArmedLook | null = dry ? null : context.toolLook ?? null, lookText = userText, pictureFor: LookBrain = look?.brain ?? lookBrain();
      const runLook = async (source: CaptureSource, question: string | null, target?: LookTargetOption, subject?: LookSubject) => {
        noteLookOnTurn(turnId);   // R4: the route record shows a look was attempted on this turn (the claim check reads it)
        pictureFor = lookBrain();   // R1: fixed at capture; the brain the capture was gated on is the brain that receives it
        const r = await timedWait(turnId, 'look-capture', directLook({ source, question, origin: context.origin, heard: userText, signal, deps: lookDeps, sessionId: context.sessionId, brain: pictureFor, ...(target ? { target } : {}), ...(subject ? { subject } : {}) }));
        if (r.kind === 'reply') return hostReply(r.text, r.reason);
        markTurn(turnId, 'pictureCaptured');
        look = r.look; lookText = question ?? userText; return null;
      };
      // v6.8.5.3 Gate E corrective — "Which camera?" is answered here, by the host, never by the model. An unclear answer
      // ("60") keeps the original question pending and asks again; a valid one looks once FOR THE ORIGINAL QUESTION. This
      // turn's own origin still decides authorization (an ambient answer gets the 8-second confirmation).
      // v6.8.8.2 R4: the look reader reads his reply to "Which camera?" (rules, then Apple's on-device model), so noise
      // around an answer still picks the device and the look then runs or truthfully fails.
      // Gate M: a dry request takes no look and reads no look choice (it would answer his pending one).
      if (dry && (lookFor(userText) || lookClarifying() || lookRequest(userText))) return '';
      const pending = dry || look ? { kind: 'none' as const } : await timedWait(turnId, 'look-choice-read', readLookChoice(userText, context.sessionId, opts.lookChoiceReader === undefined ? appleLookChoiceReader : opts.lookChoiceReader, signal));
      if (pending.kind !== 'none') noteLookOnTurn(turnId);
      if ('read' in pending && pending.read === 'model') context.onRoute?.({ answeredBy: 'qwen', lookChoiceRead: 'model' } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
      if (pending.kind === 'cancel') return hostReply("Okay, I won't look. Nothing was captured.", 'Look target choice: owner cancelled; nothing captured.');
      if (pending.kind === 'lapsed') return hostReply(lookChoiceLapsedText(pending.why, pending.source), `Look target choice lapsed (${pending.why}) before an answer; nothing captured.`);
      if (pending.kind === 'unclear') return hostReply(lookChoiceClarification(pending), pending.gaveUp
        ? `Look target choice: ${pending.attempt} unclear answers; ended without capture.`
        : `Look target choice: unclear answer (${pending.attempt}/${LOOK_CHOICE_MAX_UNCLEAR}); original question kept, asked again. Nothing captured.`);
      if (pending.kind === 'chosen') { const said = await runLook(pending.source, pending.question, pending.option, pending.subject); if (said !== null) return said; }
      if (pending.kind === 'new-intent') context.onRoute?.({ answeredBy: 'qwen', reason: 'Pending look target choice ended by a new request; nothing captured.' });
      if (!look && !lookFor(userText) && lookClarifying()) {
        const answer = lookClarificationAnswer(userText);
        endLookClarification();
        noteLookOnTurn(turnId);
        if (answer === 'cancel') return hostReply("Okay, I won't look. Nothing was captured.", 'Owner declined the look; nothing selected or captured.');
        if (answer) { const said = await runLook(answer, lookQuestionFor(userText, answer)); if (said !== null) return said; }
      }
      // Corrective round 2 (R2): a look ordered for this sentence (Ty's answer to "What are you asking about?") runs for
      // the question he first asked, on the camera his answer was about.
      const ordered = !dry && !look && !lookFor(userText) ? takeLookOrder(userText) : null;
      if (ordered) { const said = await runLook(ordered.source, ordered.question, undefined, ordered.subject); if (said !== null) return said; }
      const requested = !look && !lookFor(userText) && lookRequest(userText);
      if (requested === 'ask') { noteLookOnTurn(turnId); askLookSource(); return hostReply('Screen or camera?', 'Look requested without a source: asked which one. Nothing selected or captured.'); }
      if (requested) { const said = await runLook(requested, lookQuestionFor(userText, requested)); if (said !== null) return said; }
      // v6.8.8.2 Gate F (F4): a private-cloud turn's receipt names fm serve, never Qwen (brains/deepBrainNames.ts).
      const rt = deepReceiptRuntime(pcc, paid ? ((identity as { runtimeVersion?: unknown } | null)?.runtimeVersion === 'anthropic' ? 'anthropic' : 'gemini') : null);   // v6.8.8.7 s5 (U2): a paid receipt names its provider   // v6.8.8.7 s2 (D1): a Cloud Pro receipt keeps the private cloud's runtime fields; its modelId names Cloud Pro
      const requestId = `${rt.prefix}-${globalThis.crypto.randomUUID()}`;
      // v6.8.5.1 — an armed look (diagnostics pane → Look) is taken by this turn only: one image, by reference, then gone.
      if (!dry) look ??= takeLook(userText);
      if (look) signal = AbortSignal.any([signal, lookOperationSignal()]);
      bindSignalToTurn(signal, turnId);   // v6.8.8.13 s5 (Gate 0): what is sent under it belongs to this turn
      // The local worker accepts exactly one system message, and only first (locai-qwen-worker.py).
      // v6.8.7.4 D2: it holds the fixed and slow layers only; this turn's LocAI note, recalled memory and host data open
      // the final user message (memory and host data stay labelled data, never instructions).
      const snapshotFacts = (() => { try { return opts.capabilityFacts?.() ?? []; } catch { return []; } })();
      const split = splitCapabilityFacts(snapshotFacts);
      const handoverNote = context.handoverNote?.trim() || undefined;
      const briefing = context.briefing?.trim() || undefined;   // v6.8.8.11 s4 (B2)
      if (opts.systemPrompt === undefined && !dry) { lastHandover = handoverNote; lastBriefing = briefing; }
      /* v6.8.8.8 s8 (M5): the private cloud's prompt carries the habits learned from a paid model's answers (`habits.pcc`);
         the paid brain's and Cloud Pro's carry only `habits.deep`, which never holds them (sleep.mjs routerExtras). */
      /* v6.8.8.9 s8 (T2): the local seat's prompt carries the habits proven on it (`habits.local`); the private cloud's never.
         A changed line re-pins her stable start once (the warm read primes the new system message). */
      const pccHabits = pcc && !pro && !paid ? learnedNow().habits?.pcc : !pcc ? learnedNow().habits?.local : undefined;
      const moveNote = stableLayout();   // A2: the local seat with her tools: the fitted note rides with the turn
      const layers = qwenSystemLayers({ brain: opts.brain, behaviorText: context.behaviorText, capabilityFacts: besideCard(split.fixed, moveNote ? seatRule() : !pro && !look ? context.turnTools?.rule : null), handoverNote: moveNote ? undefined : handoverNote, briefing: moveNote ? undefined : briefing, systemPrompt: opts.systemPrompt, ...(typeof pccHabits === 'string' ? { habits: pccHabits } : {}), examples: examples() });   // A4
      let system = layers.text;
      // C1: a fixed system prompt (the Governor's locked JSON contract, the workbench's none) is sent exactly as it is:
      // no working line, no date line, no LocAI note.
      // v6.8.8 P1b (item 5): the working state this reply runs in is noted for the working-mode control and the turn record.
      // Not for a head start: nothing of it counts until it is adopted (its route facts are held by the hybrid until then).
      const working = workingProfileFrom(workingStateOf(context, { look: !!look, hands: handsTaskState() }));
      if (opts.systemPrompt === undefined && !dry) {
        const ran = () => { noteWorkingState(working); context.onRoute?.({ answeredBy: 'qwen', workingState: working }); };
        if (!context.hold) ran(); else void context.hold.then(() => { if (!signal.aborted) ran(); });
      }
      /* v6.8.8.9 s8 (Gate A, A4 to A6): his recording goes with this turn only to the model on this Mac that hears (`audio`), with
         his switch on, never in a replay, on his spoken turn's first ask, and only when the transcriber was unsure (heard.ts).
         It is named by reference; the launcher puts it in the worker's request, after her stable start (the turn's own message). */
      const heard = !pcc && !dry && !context.afterTool && !context.didThis ? heardDecision({ turnId: context.currentTurnId, local: true, hears: seatHears(), on: localListensOn(), replay: replayRunning(), spoken: !!context.origin && context.origin !== 'typed' }) : null;
      const turnTools = !pro && !look && context.turnTools ? context.turnTools : null;
      const note = opts.systemPrompt !== undefined ? '' : qwenTurnNote({ working, now: nowLine(), facts: [...split.turn, ...(context.capabilities ?? [])],
        ...(look ? { look: lookInstruction(look) } : {}), ...(context.hostRead ? { hostRead: context.hostRead } : {}), ...(context.continues ? { continued: true } : {}),
        // v6.8.8 U3 (item 6): a turn Ty spoke is answered aloud, so the spoken-style line rides with it (see persona.ts spokenStyleLine).
        // Gate A (item 8): also a typed turn in a voice conversation, which is spoken too (`spokenReply`). Cause: the line
        // rode only with turns Ty spoke, so a typed question answered aloud had no spoken-style line at all.
        ...(context.spokenReply || (context.origin && context.origin !== 'typed') ? { spoken: spokenStyleLine() } : {}),
        // v6.8.8 U4 (item 1): on a turn LocAI could look up, Qwen is told he may hand it up for the web (never with a picture or a host read).
        ...(context.currentFactsExit && !look && !context.hostRead ? { currentFacts: true } : context.noLaterLine && !look ? { noLater: true } : {}),
        // v6.8.8 Gate A2 (A2-3): a question about Ty himself: answer only from what he told her.
        ...(context.aboutTy && !look ? { aboutTy: true } : {}), ...(context.kept ? { kept: context.kept } : {}),
        // v6.8.8.8 s1 (D3): the sum LocAI worked out for her calculate tool, handed back for her to say.
        ...(context.calculated ? { calculated: context.calculated } : {}),
        // v6.8.8.8 s3 (A1): her look-up read no page: she answers from what she knows (it says so itself, so no `searched` line).
        ...(context.unread ? { unread: context.unread } : {}),
        // v6.8.8.8 s4 (R4): a Mac command the read named and LocAI could not do: what was tried, so she does it or says why.
        ...(context.tried ? { tried: context.tried } : {}),
        // v6.8.8.9 s2 (C3): the local seat's answer after her call is told what she already said (the clouds' requests are unchanged).
        ...(!pcc && context.saidThisTurn ? { saidBefore: context.saidThisTurn } : {}),
        // v6.8.8.9 s3 (D3.5): what the document tool did (a turn with no document in play carries nothing new).
        ...(context.documentDone ? { documentDone: context.documentDone } : {}),
        // v6.8.8.9 s7 (N1): what LocAI is doing, for her one sentence (asked with no tools).
        ...(context.didThis ? { didThis: context.didThis } : {}),
        // v6.8.8.9 s8 (A5): his recording is attached: trust it over the words where they differ.
        ...(heard?.sent ? { heardClip: HEARD_CLIP_LINE } : {}),
        // v6.9 s7 (A1): what waits for his answer, only beside the tool that takes it. Never in the tool or its rule: those are read ahead.
        ...(context.errandQuestion && offersErrand(turnTools?.tools) ? { errandWaits: errandWaitsNote({ question: context.errandQuestion, earlier: context.errandEarlier }) } : {}),
        // v6.8.8.7 s3 (F6): a search that just ran (this turn, or one of her last three replies) and found nothing she could use.
        ...(() => { const f = look || context.unread ? null : searchedNothing(context.currentTurnId, context.history); return f ? { searched: searchedNothingLine(f) } : {}; })() });
      const said = look ? lookText : userText;
      /* v6.8.8.2 B6 (Ty, 11-25): a picture goes to Apple's private cloud when it takes pictures and may be used, otherwise
         to Apple's on-device model, never to Qwen from here. The picture Apple gets is the preview Ty confirmed (its hash
         is the slot's), and the launcher's slot is discarded, so no copy is kept. */
      if (pcc && look && pictureFor !== 'pcc' && pictureFor !== 'cloud') return answerPictureOnDevice(look, said, context, signal);
      if (paid && look && pictureFor === 'cloud') context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'paid', deepWhy: 'image', pictureBy: 'paid' } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
      else if (pcc && look) context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: 'image', pictureBy: 'pcc' });
      if (!identity && !dry) throw new Error("Apple's private cloud has not passed readiness (fm serve).");
      // v6.8.7.4 D2: the same pure function renders and trims earlier turns for this request and for the idle-time prime.
      // v6.8.8.7 s2 (Gate T2): the private cloud (never Cloud Pro, never a look) may be given the deep brain's tools this turn.
      // v6.8.8.7 s4 (P8): the paid brain too, as its engine's client tools (brains/paidBrain.ts paidGenerate).
      /* v6.8.8.9 s1 Gate C (C5): a local model in the deep seat with her tools on is given them too (brains/deepSeat.ts hands
         them only then); with the switch off nothing here differs from before (`turnTools`, above the note, which names what waits beside them). */
      // v6.8.8.9 s3 (A2): the local seat with her tools carries their rule at the end of her system message, not in the turn's.
      const ruleInSystem = moveNote && turnTools ? turnTools.rule : '';
      system = moveNote ? stableStart(system, ruleInSystem, briefing) : system;
      /* v6.8.8.11 s3 (A2). Cause (found with her look tools): an answer that carries no tools (a look's) has no rule in its system
         message, and the next turn's start was read ahead from that message, so the turn after a look read its whole start
         again. What is read ahead is the start the next turn sends: with the seat's own rule. */
      const nextSystem = moveNote ? stableStart(layers.text, seatRule() ?? ruleInSystem, briefing) : system;
      // C5: the warm read after this turn offers the tools the next one will: those of the turn's first ask (an answer after a
      // tool carries none, and must not clear them).
      if (!pcc && !dry && !context.afterTool) primeTools = turnTools?.tools ?? null;
      /* v6.8.8.8 s4 (X1): what LocAI did on earlier turns is written as her earlier calls with their results when this request
         carries tools (by the names it offers), and as one plain past-tense line when it carries none (turn/deepHistory.ts). */
      const prior = renderHistory(context.history ?? [], context.currentTurnId, offeredNames(turnTools?.tools)), historyIds = prior.ids;
      if (!dry) historyFloor = prior.floor;
      // K3: a cut-short last reply is noted here, in this turn's own message, never by rewriting the reply.
      /* v6.8.8.9 s3 (D3.2, D3.4): the document in play, as data after the note: its first numbered parts, or (a paid brain
         without his "your documents" switch) the line that it may not see it. A turn with no document carries nothing. */
      const docBlock = context.document ? (paid && !paidMaySee('documents') ? DOCUMENT_WITHHELD_LINE : documentBlock(context.document)) : '';
      if (docBlock && !dry && !(paid && !paidMaySee('documents'))) context.onRoute?.({ answeredBy: 'qwen', paidSources: ['documents'] } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);   // its later turns are a document's, for the paid lane
      const blocks = [prior.trailingNote ?? '', note, ruleInSystem ? '' : turnTools?.rule ?? '', docBlock, moveNote && handoverNote ? `${HANDOVER_HEADER}\n${handoverNote}` : '', context.memory?.full.text ?? '', !look && context.hostData ? context.hostData.text : ''].filter(Boolean);
      const finalText = blocks.length ? `${blocks.join('\n\n')}\n\n${QWEN_OWNER_LABEL}${said}` : said;
      const messages: Message[] = [...(system ? [{ role: 'system' as const, content: system }] : []), ...prior.messages, { role: 'user', content: finalText }];
      const head = system ? 1 : 0;
      // K3: where this request first differs from the warm read before it (layer, message and offset; never text).
      if (warm?.messages) (warmRead as { differs?: WarmDifference }).differs = { ...warmDifference(warm.messages, messages, layers.fixed.length), toolsSame: JSON.stringify(warm.tools ?? null) === JSON.stringify(turnTools?.tools ?? null) };   // A2: and whether it carried this request's tools
      let clientDroppedMessages = 0;
      const historyBudgetDropped = prior.dropped;
      const historyChars = () => messages.slice(head, -1).reduce((n, m) => n + messageChars(m), 0);
      /* v6.8.6.4 Gate 4 (TAI07): trimming drops the oldest *conversation* turns first. Apple's summary of older turns
       * (id `assist-summary`, always first) is the most compact context there is and stays until it is the only thing
       * left; dropping it first threw away everything it stood for while keeping verbatim turns it had replaced. */
      const keepFirst = () => historyIds[0] === 'assist-summary' && messages.length > head + 2 ? 1 : 0;
      const dropOldest = () => {
        const at = head + keepFirst(); messages.splice(at, 1); historyIds.splice(at - head, 1);
        // X1: a turn goes whole (her reply, and her earlier calls with their results, go with his message).
        let n = 1; while (messages.length > head + 1 + keepFirst() && messages[at] && messages[at]!.role !== 'user') { messages.splice(at, 1); historyIds.splice(at - head, 1); n++; }
        return n;
      };
      const allHistoryIds = [...prior.allIds];
      clientDroppedMessages += historyBudgetDropped;
      const limits = requestLimitsFor(budgetRoute);   // Gate B: this brain's own bounds
      while (messages.length > limits.maxMessages || new TextEncoder().encode(JSON.stringify(messages)).length > limits.maxBytes) {
        if (messages.length <= head + 1) throw new Error('The current turn and mandatory instructions exceed the local request bound. Shorten the request.');
        clientDroppedMessages += dropOldest();
      }
      // v6.8.8.8 s8 (Gate M): the engine's seam for a dry request: what the body would carry (messages, tools), sent nowhere.
      if (dry) { dry({ messages: messages.map(m => ({ ...m })), ...(turnTools ? { tools: turnTools.tools } : {}) }); return ''; }
      const sentHistoryIds = [...historyIds], droppedHistoryIds = allHistoryIds.filter(id => !historyIds.includes(id));
      let requestBody = '', requestSent = false;
      // Structured continuity evidence: how much prior conversation this request carried, by turn id (never its text).
      const sent = messages.slice(head, -1);
      // v6.8.8.8 s5 (H4): counted from the messages this request carries, after every bound: his turns, hers, her earlier calls and their results.
      const history = { messages: sent.length, userTurns: sent.filter(m => m.role === 'user').length, assistantTurns: sent.filter(m => m.role === 'assistant').length,
        calls: sent.reduce((n, m) => n + (m.role === 'assistant' && m.tool_calls ? m.tool_calls.length : 0), 0), results: sent.filter(m => m.role === 'tool').length, turnIds: historyIds.slice(-64) };
      let text = '', finished = false, firstText: number | undefined, toolCalled = false;
      const began = now();
      const promptSections = { personaChars: system.length, contextChars: note.length, memoryChars: context.memory?.full.text?.length ?? 0, historyChars: historyChars(), turnChars: said.length };
      // v6.8.7.4 D2: the three layers' sizes (turn = the whole final user message: note, memory, host data, the owner's words).
      const promptLayers = { fixedChars: layers.fixed.length, slowChars: layers.slow.length, turnChars: finalText.length, ...(ruleInSystem ? { ruleChars: ruleInSystem.length } : {}) };
      // v6.8.7.1 Gate 4 (D5): the packer's record of this request (what the trimming above kept and left out).
      const contextManifest = packContext({ route: budgetRoute, instructions: note ? `${system}\n\n${note}` : system, message: said,
        ...(context.hostData ? { passages: [{ id: 'host-data', kind: 'host-data', text: context.hostData.text }] } : {}),
        ...(context.memory?.full.text ? { memory: [{ id: 'tai-memory', text: context.memory.full.text }] } : {}),
        history: sent.map((m, i) => ({ id: historyIds[i] ?? `m${i}`, kind: historyIds[i] === 'assist-summary' ? 'summary' : 'turn', text: m.content })) }).manifest;
      contextManifest.omitted.push(...droppedHistoryIds.map(id => ({ id, kind: 'turn', reason: 'history-budget' as const })));
      if (!identity) throw new Error('The model has not passed readiness.');   // a dry request returned above
      let receipt: TaiLocalGenerationReceipt = { requestId, modelId: identity.id, runtime: rt.runtime, runtimeVersion: rt.runtimeVersion, configSha256: identity.configSha256, contextTokens: identity.contextTokens, clientDroppedMessages, history,
        promptSections, promptLayers, warmRead, contextManifest, ...(historyBudgetDropped ? { historyBudgetDropped } : {}) };
      let image: TaiImageReceipt | null = look ? { source: look.capture.source, ...(look.subject === 'desk' ? { subject: 'desk' as const } : {}), ...(context.origin ? { origin: context.origin } : {}), consent: look.capture.source === 'camera' ? 'camera-look' : look.capture.source === 'given' ? 'owner-image' : 'screen-look', captureMs: look.capture.captureMs,
        outcome: 'failed', discarded: false, sha256: look.capture.sha256, capturedAt: look.capturedAt, confirmedAt: look.armedAt, retainRequested: look.retain,
        ...(look.capture.geometry ? { captureGeometry: { ...look.capture.geometry } } : {}),
        // A camera's device name is kept; a window title can hold private text, so a screen look keeps only its kind.
        ...(look.capture.source === 'camera' ? (look.targetLabel ? { target: look.targetLabel.slice(0, 80) } : {}) : { target: String(look.capture.target ?? '').startsWith('window-') ? 'window' : 'display' }) } : null;
      const withImage = () => { if (image) receipt = { ...receipt, image: { ...image } }; };
      const cancel = () => { void call('cancel', { requestId, cause: 'browser' }).catch(() => undefined); };
      const supersedes = inFlight; inFlight = requestId;
      const releaseTurn = pcc ? null : beginLocalTurn();   // v6.8.8.12 s2B (0.3): her own work on this model gives way now
      const releaseOpen = holdOpen('reply');   // R4: the reply's stream holds one of the page's connections until it ends
      signal.addEventListener('abort', cancel, { once: true });
      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      const earlier = previousRequest; let ended: () => void = () => {};
      previousRequest = new Promise<void>(r => { ended = r; });
      try {
        const sampling = opts.getSampling?.();
        // A cancelled reply's request may still be closing: let it end first (bounded), never overlap it.
        await timedWait(turnId, 'previous-request-settle', Promise.race([earlier, pause(QWEN_SETTLE_WAIT_MS, signal)]));
        if (signal.aborted) throw abortError();
        // v6.8.6.5 R64-06: the summary (message 1) is pinned through the worker's token trim; it goes last, and is reported.
        const keep = historyIds[0] === 'assist-summary' && messages.length > head + 2 ? [head] : undefined;
        // v6.8.8.7 s3 (F4): the conversation's id goes with a private-cloud call, so the use view can count it per conversation.
        const body = { requestId, messages, ...(pcc && context.sessionId ? { conversation: context.sessionId } : {}), ...(paid && context.spendAs === 'lesson' ? { spendAs: 'lesson' as const } : {}), ...(keep ? { keep } : {}), ...(turnTools ? { tools: turnTools.tools } : {}), ...samplingFields(sampling, opts.maxTokens),
          ...(look ? { image: { ref: look.capture.imageRef, sha256: look.capture.sha256 } } : {}), ...(supersedes ? { supersedes } : {}),
          ...(heard?.sent && turnId ? { audio: { turnId, ms: heard.ms ?? 30000 } } : {}) };   // s8 (A4): by reference only
        requestBody = JSON.stringify(body); requestSent = true;
        /* C2: the confirmed frame goes to the paid engine by hand, for this request only, never in the recorded body: its
           preview, checked against the slot's hash (senses/cloudPicture.ts); the slot is discarded once it is sent. */
        if (paid && look && pictureFor === 'cloud') { const lk = look as ArmedLook; const pic = await cloudPictureOf(lk.capture, previewSha256); handPicture(requestId, pic, () => discardCapture(pic.imageRef)); }
        markTurn(turnId, 'qwenRequestStart');
        let r = await call('generate', body, signal);
        // v6.8.6.3 Gate A (§3.1): the launcher is bringing a lost worker back by itself: wait for it (bounded), once.
        if (r.status === 503 && (await r.clone().json().catch(() => ({}))).code === 'restarting') {
          const until = now() + QWEN_RESTART_WAIT_MS;
          for (;;) {
            if (signal.aborted) throw abortError();
            const st = await status(signal).catch(() => null);
            if (st?.state === 'ready' && seatIdentity(st.health?.identity)) { identity = st.health.identity; break; }
            if (now() > until || st?.state === 'failed') break;
            await pause(500, signal);
          }
          r = await call('generate', body, signal);
        }
        // The launcher still owns a cancelled request until the worker confirms it stopped. Its "busy" refusal comes
        // before any image slot is taken, so retrying the SAME request (same image reference, same grant) is safe.
        for (const end = now() + QWEN_BUSY_RETRY_TOTAL_MS; r.status === 409 && now() < end;) {
          const b = await r.clone().json().catch(() => ({}));
          if (b.code !== 'busy') break;
          await pause(QWEN_BUSY_RETRY_MS, signal);
          r = await call('generate', body, signal);
        }
        // s8 (A4): what was heard, on the turn's route (its clip's length from the launcher; 0 when none was kept).
        if (heard && heard.why !== 'switch-off' && heard.why !== 'no-audio') { const got = Number(r.headers?.get?.('X-LocAI-Clip-Ms') ?? ''); context.onRoute?.({ answeredBy: 'qwen', heard: { sent: heard.sent && got > 0, why: heard.sent && !(got > 0) ? 'no-clip' : heard.why, clipMs: heard.sent && got > 0 ? got : 0, ...(heard.confidence != null ? { confidence: heard.confidence } : {}) } } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]); }
        if (!r.ok || !r.body) {
          const b = await r.json().catch(() => ({}));
          const message = typeof b.error === 'string' ? b.error : b.error?.message ?? `Local generation refused (HTTP ${r.status}).`;
          if (look && image) {
            // The capture was refused before the model saw it (blank, expired, not ready, memory): say so truthfully.
            const code = String(b.code ?? b.error?.code ?? '');
            const refusal = lookRefusalText(code, message);
            image = { ...image, outcome: refusal.outcome, discarded: true }; withImage();
            if (signal.aborted) throw abortError();
            finished = true; context.onReceipt?.(receipt); finishLook(refusal.outcome, image, message, { answer: refusal.text, operationId: look.operationId });
            context.onText?.(refusal.text); return refusal.text;
          }
          // v6.8.8.8 s9 (Gate P): Cloud Pro's refusal keeps its code (`limited`: its limit), so the deep seat says why once.
          throw Object.assign(new Error(message), pro && typeof b.code === 'string' ? { code: b.code } : {});
        }
        reader = r.body.getReader(); let held = false, thoughtChars = 0;
        // v6.8.7.4 D1.1: a head start (context.hold) passes on nothing past `started` (no word, no receipt, no look
        // progress) until the routing decision lands; a dropped one ends here.
        const decided = async (line: string) => {
          if (!context.hold || held) return;
          let type: unknown = null; try { type = JSON.parse(line)?.type; } catch { /* packet() reports it */ }
          if (type === 'started') return;
          held = true; await context.hold; if (signal.aborted) throw abortError();
        };
        const dec = new TextDecoder(); let buffer = '';
        const packet = (line: string) => {
          if (signal.aborted) throw abortError();
          const e = JSON.parse(line);
          if (e.requestId !== requestId) throw new Error('Local stream identity mismatch.');
          if (finished || !['started','context','text','thought','metrics','completed','error','cancelled', ...(turnTools ? ['tool'] : [])].includes(e.type)) throw new Error('Unexpected local stream state.');
          /* v6.8.8.10 s1 (A3): her thinking (the worker's or the paid provider's) goes to onThought only: never onText, so it is
             never spoken, never in the reply's text, its summary or the next turn's history. Bounded per reply. */
          if (e.type === 'thought') { const t = typeof e.text === 'string' ? e.text.slice(0, Math.max(0, THOUGHT_MAX_CHARS - thoughtChars)) : ''; if (t) { thoughtChars += t.length; context.onThought?.(t); } return; }
          // T2: a whole tool call (the launcher sends it once its arguments are complete); LocAI runs it after the stream.
          if (e.type === 'tool') { if (typeof e.name === 'string' && e.name) { toolCalled = true; turnTools?.onCall({ id: String(e.id ?? `call_${requestId}`).slice(0, 64), name: e.name.slice(0, 64), arguments: String(e.arguments ?? '').slice(0, 4000) }); } return; }
          if (e.type === 'started' && (pcc ? !(pro ? e.identity?.id === CLOUD_PRO_IDENTITY.id && e.identity?.fixture === false : paid ? e.identity?.id === identity?.id && e.identity?.fixture === false : pccIdentity(e.identity)) : (e.identity?.id !== identity?.id || e.identity?.configSha256 !== identity?.configSha256 || e.identity?.runtime !== identity?.runtime || e.identity?.runtimeVersion !== identity?.runtimeVersion || e.identity?.fixture !== false)))
            throw new Error('Local generation identity changed after readiness.');
          if (e.type === 'started' && e.sampling && typeof e.sampling === 'object') {
            // What the worker actually runs with (it validates; nothing is assumed from what was asked).
            const t = Number(e.sampling.temperature), p = Number(e.sampling.topP), n = Number(e.sampling.maxTokens);
            if ([t, p, n].every(Number.isFinite)) receipt = { ...receipt, sampling: { temperature: t, topP: p, maxTokens: n, ...(sampling ? { configHash: sampling.configId } : {}) } };
          }
          // 6C (K5): a private-cloud call that did not answer leaves what came back on the turn's receipt (numbers and codes).
          if (e.type === 'error' && pcc && e.call) { const call = pccCallFactsOf(e.call); if (call) { receipt = { ...receipt, pccCall: call }; context.onReceipt?.(receipt); } }
          // v6.8.8.7 s3 (F5): the launcher's code goes with the error, so the deep seat can tell "its Terminal window is not open" from a failed answer.
          /* v6.8.8.9 s10 (Z5): her reply was thinking only (the worker hid all of it and she called nothing). The worker sends it
             the empty-reply way (an `error` frame, `empty-response`, no `completed`): nothing of it is spoken, carried or summarised,
             and the turn's record says why. */
          const thoughtOnly = e.type === 'error' && (e.thoughtOnly === true || (e.metrics as { thoughtOnly?: unknown } | undefined)?.thoughtOnly === true);
          if (thoughtOnly) context.onRoute?.({ answeredBy: 'qwen', thoughtOnly: true });
          if (e.type === 'error') throw Object.assign(new Error(String(e.message ?? 'Local inference failed.')), typeof e.code === 'string' ? { code: e.code } : {}, thoughtOnly ? { thoughtOnly: true } : {});
          if (e.type === 'cancelled') throw abortError();
          if (e.type === 'text') {
            if (typeof e.text !== 'string' || /<\/?(?:think|tool_call|function|parameter)|<\|/.test(e.text)) throw new Error('Local worker returned unsafe control markup instead of conversational text.');
            if (text.length + e.text.length > 16000) throw new Error('Local answer exceeded its output bound.');
            if (image && firstText === undefined) lookProgress('responding', look?.operationId);
            firstText ??= now() - began; text += e.text; context.onText?.(e.text);
          }
          if (image && e.type === 'context' && e.modality === 'image' && e.image && typeof e.image === 'object') {
            // Scalars the worker measured after decoding; nothing here can carry pixels.
            const f = e.image as Record<string, unknown>;
            for (const k of ['format', 'bytes', 'sourceWidth', 'sourceHeight', 'width', 'height', 'tokens', 'meanLuminance', 'luminanceSpread', 'prepMs'] as const)
              if ((k === 'format' ? typeof f[k] === 'string' : typeof f[k] === 'number' && Number.isFinite(f[k]))) (image as unknown as Record<string, unknown>)[k] = k === 'format' ? String(f[k]).slice(0, 8) : f[k];
            const mb = f.memoryBudget as TaiImageReceipt['memoryBudget'];
            if (mb && typeof mb === 'object') image.memoryBudget = { activeGb: Number(mb.activeGb), ceilingGb: Number(mb.ceilingGb), headroomGb: Number(mb.headroomGb), physicalGb: Number(mb.physicalGb) };
            withImage(); lookProgress('examining', look?.operationId);   // the worker decoded the approved frame: Qwen has it now
          }
          if (image && e.type === 'metrics' && e.imageDiscarded === true) { image.discarded = true; withImage(); }
          if (e.type === 'context' || e.type === 'metrics' || e.type === 'completed') {
            const m = e.type === 'completed' ? e.metrics : e;
            for (const k of ['promptTokens','outputTokens','droppedMessages','firstGeneratedTokenMs','firstVisibleTextMs','promptProcessingMs','completionMs','outputTokensPerSecond','mlxPeakMemoryGb','mlxActiveMemoryGb','cancelLatencyMs','cachedPromptTokens'] as const)
              if (typeof m?.[k] === 'number' && Number.isFinite(m[k]) && m[k] >= 0) receipt = { ...receipt, [k]: m[k] };
            if (typeof m?.finishReason === 'string') receipt.finishReason = m.finishReason;
            // L1.4: a paid turn's model, tokens and cost go on its receipt and its route (the turn's own record).
            if (paid && e.type === 'metrics' && e.paid && typeof e.paid === 'object') {
              const p = e.paid as PaidReceipt, rec = { provider: p.provider, model: p.model, inputTokens: p.inputTokens, ...(p.cachedTokens ? { cachedTokens: p.cachedTokens } : {}), outputTokens: p.outputTokens, costUsd: p.costUsd, ...(p.tools ? { tools: p.tools } : {}) };
              receipt = { ...receipt, paid: rec }; context.onRoute?.({ answeredBy: 'qwen', paidSpend: rec });
            }
            /* v6.8.8.9 s10 (Z3): the model that answered, as the worker itself says (its own profile), on the turn's route: a
               record is named by who answered, never by what the page asked for. */
            if (!pcc && !paid && !pro && e.type === 'context' && typeof e.profile === 'string' && /^[a-z0-9][a-z0-9._-]{0,40}$/.test(e.profile)) {
              receipt = { ...receipt, answeredProfile: e.profile };
              context.onRoute?.({ answeredBy: 'qwen', localModel: e.profile, ...(e.profile !== seatedLocalModel().key ? { localModelAsked: seatedLocalModel().key } : {}) });
            }
            /* v6.8.8.9 s7 (G2): the worker's measure of this turn against her pinned stable start. */
            if (e.type === 'context' && e.pinnedStart && typeof e.pinnedStart === 'object') {
              const ps = e.pinnedStart as Record<string, unknown>, n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : undefined);
              if (n(ps.tokens) != null && n(ps.shared) != null) receipt = { ...receipt, pinnedStart: { tokens: n(ps.tokens)!, shared: n(ps.shared)!, ...(n(ps.firstDiffAt) != null ? { firstDiffAt: n(ps.firstDiffAt), pinnedToken: n(ps.pinnedToken), turnToken: n(ps.turnToken) } : {}), ...(typeof ps.pinnedPiece === 'string' ? { pinnedPiece: ps.pinnedPiece.slice(0, 24) } : {}) } };
            }
            if (e.type === 'context' && Array.isArray(e.retainedIndexes)) {
              const kept = (e.retainedIndexes as unknown[]).filter((i): i is number => typeof i === 'number' && i >= head && i < head + sentHistoryIds.length).map(i => sentHistoryIds[i - head]);
              receipt = { ...receipt, workerHistory: { turnIds: kept, summaryRetained: sentHistoryIds[0] === 'assist-summary' ? kept.includes('assist-summary') : null } };
            }
            receipt.firstUserVisibleTextMs = firstText;
            context.onReceipt?.(receipt);
          }
          if (e.type === 'completed') finished = true;
        };
        for (;;) {
          if (signal.aborted) throw abortError();
          const { value, done } = await reader.read();
          if (done) { buffer += dec.decode(); if (buffer.trim()) { await decided(buffer); packet(buffer); } break; }
          buffer += dec.decode(value, { stream: true });
          if (buffer.length > 64000) throw new Error('Oversized local stream frame.');
          let i; while ((i = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
            if (!line.trim()) continue;
            await decided(line);
            packet(line);
          }
        }
        if (signal.aborted) throw abortError();
        if (!finished || (!text.trim() && !toolCalled)) throw new Error('Local response ended without a complete safe answer.');   // T2: a tool call alone is an answer
        if (image) {
          image = { ...image, outcome: 'answered' }; withImage(); context.onReceipt?.(receipt);
          finishLook('answered', image, null, { operationId: look?.operationId, answer: text, generation: { requestId, modelId: receipt.modelId, runtime: receipt.runtime, runtimeVersion: receipt.runtimeVersion, configSha256: receipt.configSha256 } });
        }
        if (context.hostData?.items.some(item=>item.kind==='hands-task')) context.onRoute?.({answeredBy:'qwen',reason:'Answered from a bounded local Hands task projection.'});
        return text;
      } catch (e) {
        // v6.8.6.3 Gate A (§3.1): a reply lost because the worker went away (not because the owner cancelled) gets one
        // plain line; the launcher restarts the worker quietly. Nothing falls back to a provider.
        if (!image && !finished && !signal.aborted && (e as Error)?.name !== 'AbortError' && workerLost(String((e as Error)?.message ?? e))) {
          const st = await status().catch(() => null);
          if (st?.restarting || st?.lastError?.code === 'crash' || st?.lastError?.code === 'cancel-timeout' || st?.state !== 'ready') {
            const line = text.trim() ? QWEN_LOST_REST_LINE : QWEN_LOST_REPLY_LINE;
            context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `The local model stopped mid-reply (${String((e as Error)?.message ?? e).slice(0, 120)}); LocAI is restarting it. Nothing fell back to a provider.` });
            context.onText?.(line);
            return text + line;
          }
        }
        if (image && image.outcome !== 'answered' && !finished) {
          const cancelled = signal.aborted || (e as Error)?.name === 'AbortError';
          // The launcher slot was taken by this request; the worker drops the decoded image when its request ends.
          image = { ...image, outcome: cancelled ? 'cancelled' : 'failed' }; withImage(); context.onReceipt?.(receipt);
          finishLook(image.outcome, image, cancelled ? null : String((e as Error)?.message ?? e).slice(0, 200), { operationId: look?.operationId });
        }
        throw e;
      } finally {
        if (heard && localListensOn()) void dropClip();   // s8 (A3): the turn's clip goes when her reply ends
        /* v6.8.6.5 Gate 4b: "what the model saw" for this call: the history the browser sent and what the worker kept, the
           summary's lineage, recalled memory, host reads; omissions with reasons; a digest of the request. Only a request that
           was actually sent is recorded. */
        if (requestSent) void recordModelSaw({
          surface: 'tai', label: pro ? 'TIA · Cloud Pro (deep seat)' : paid ? `TIA · ${String(identity?.id ?? 'paid').replace(/^paid-/, '')} (paid deep seat)` : pcc ? "TIA · Apple's private cloud (deep seat)" : `TIA · ${seatedName()} (local)`, provider: 'qwen-local', model: identity?.id ?? 'unknown', ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}),
          supplied: [
            ...sentHistoryIds.filter(id => !receipt.workerHistory || receipt.workerHistory.turnIds.includes(id)).map(id => ({ id, kind: id === 'assist-summary' ? 'summary' : 'conversation-turn', revision: 'unknown', chars: null, extent: 'full' as const })),
            ...(context.memory?.full.ids ?? []).map(id => ({ id, kind: 'tai-memory', revision: 'unknown', chars: null, extent: 'full' as const })),
            ...(context.hostRead ? [{ id: 'host-read', kind: 'host-read', revision: 'unknown', chars: context.hostRead.length, extent: 'full' as const }] : []),
            ...(!look && context.hostData ? context.hostData.items : []),
            { id: context.currentTurnId ?? 'current-turn', kind: 'current-turn', revision: 'unknown', chars: (look ? lookText : userText).length, extent: 'full' as const },
          ],
          summaries: sentHistoryIds.includes('assist-summary') && context.summaryCovers ? [{ id: 'assist-summary', parents: [...context.summaryCovers], covered: [...context.summaryCovers] }] : [],
          omitted: [
            ...droppedHistoryIds.map(id => ({ id, kind: 'conversation-turn', reason: 'browser history budget' })),
            ...(receipt.workerHistory ? sentHistoryIds.filter(id => !receipt.workerHistory!.turnIds.includes(id)).map(id => ({ id, kind: id === 'assist-summary' ? 'summary' : 'conversation-turn', reason: 'worker token budget' })) : []),
            ...(!receipt.workerHistory ? [{ id: 'worker-trim', kind: 'unknown', reason: 'the worker did not report what it kept; coverage after its trim is unknown' }] : []),
          ],
          budget: { basis: typeof receipt.promptTokens === 'number' ? 'measured' : 'estimated', inputTokens: typeof receipt.promptTokens === 'number' ? receipt.promptTokens : null, chars: promptSections.personaChars + promptSections.contextChars + promptSections.memoryChars + promptSections.historyChars + promptSections.turnChars },
          destination: { offDevice: false, decision: 'local-only', reason: `${seatedName()} runs on this Mac.` },
          requestDigest: requestBody ? await requestDigest(requestBody) : '', coverage: receipt.workerHistory ? 'itemized' : 'unknown', ...(requestBody ? { body: requestBody } : {}),
        }).catch(() => undefined);
        signal.removeEventListener('abort', cancel);
        await reader?.cancel().catch(() => undefined);
        if (!finished) cancel();
        releaseOpen(); releaseTurn?.();
        if (inFlight === requestId) inFlight = null;
        // v6.8.7.4 D2: this request read its own system prefix, so that is warm now; a slow-layer change that came during
        // the reply is primed now that no reply runs.
        if (requestSent && opts.systemPrompt === undefined) {
          primed = warmKey(system, turnTools?.tools ?? null); lastSystem = nextSystem;
          // v6.8.7.4 D2: the worker never caches reply tokens, so after a finished reply LocAI primes, in idle time, the
          // next turn's prefix: this system message and the earlier turns including this one, rendered by the same
          // qwenHistory the next turn uses (this turn's note is not part of it: it belongs only to a current message).
          if (finished && !signal.aborted && text.trim()) try {
            const turns = (context.history ?? []).filter(t => !String(t.id ?? '').startsWith('sense-'));
            const mine = turns.some(t => t.id === context.currentTurnId) ? [] : [{ id: context.currentTurnId ?? 'current', role: 'user', source: 'typed', recognizedOn: 'none', text: userText, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 } as TaiTurnV1];
            const reply = { id: `${requestId}-reply`, role: 'assistant', generatedText: text, delivery: 'completed' } as unknown as TaiTurnV1;
            const h = renderHistory([...turns, ...mine, reply], undefined, offeredNames(warmTools() ?? undefined));   // C5, A1: rendered as the next turn will render it
            nextPrefix = primeMessagesOf(nextSystem, h.messages);   // v6.8.8.10 s2 (0.3)
            if (!inFlight) void prime();
          } catch { nextPrefix = null; /* the warm-up is an optimisation: never fails a turn */ }
          else if (primeAgain && !inFlight) { primeAgain = false; void prime(); }
        }
        else if (primeAgain && !inFlight) { primeAgain = false; void prime(); }
        ended();
      }
    },
    /* v6.8.8.9 s2 (A3). Cause (both exports: `warmRead.state` "none" on the turn after one that ran a tool): a warm read ran
       only after a reply with words, and a tool turn's first ask often has none, while the call and its result exist only
       once LocAI has run it. The deep seat hands the finished turn here (its whole reply and its route, as the session keeps
       them), and the next turn's start is read as after any reply: rendered by the same qwenHistory, with the call and its
       result where the next request offers tools. */
    primeNext(o: PrimeNextInput) {
      if (opts.systemPrompt !== undefined || pcc || !identity || !lastSystem || !o.reply.trim()) return;
      try {
        const turns = (o.history ?? []).filter(t => !String(t.id ?? '').startsWith('sense-'));
        const id = o.currentTurnId ?? 'current';
        const mine = turns.some(t => t.id === id) ? [] : [{ id, role: 'user', source: 'typed', recognizedOn: 'none', text: o.userText, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 } as TaiTurnV1];
        const reply = { id: o.replyTurnId ?? `${id}-reply`, role: 'assistant', generatedText: o.reply, delivery: 'completed', route: o.route } as unknown as TaiTurnV1;
        const h = renderHistory([...turns, ...mine, reply], undefined, offeredNames(warmTools() ?? undefined));
        nextPrefix = primeMessagesOf(lastSystem, h.messages);   // v6.8.8.10 s2 (0.3): never a start ending on his message
        primeAbort?.abort();   // a warm read of the same turn without its call is no longer the next turn's start
        if (!inFlight && !priming) void prime(); else primeAgain = true;
      } catch { nextPrefix = null; /* an optimisation: never fails a turn */ }
    },
  };
}

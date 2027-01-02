/**
 * v6.8.3 P0 — TAI CONVERSATIONAL SESSION CONTRACT (version 1).
 *
 * Layering (owner-approved 2026-10-10):
 *   TAI Companion        visual presence, conversation UI, reactions   (components/tai — reads THIS module only)
 *   TAI Session Controller  conversation state, audio coordination,
 *                        interruptions, adapter switching             (utils/tai/sessionController.ts)
 *   TAI Adapters         Apple speech, Grok Realtime, fixture, future  (utils/tai/*Adapter.ts)
 *   LocAI Authority      permissions, navigation, provider access, spend, execution
 *   Test Lab             hosts and exercises the system in v6.8.3
 *
 * This module is PURE: types, constants and a deterministic reducer. No IO, no timers,
 * no network, no audio. It is the single shared history of a TAI conversation — typed
 * text, Apple transcripts and Grok transcripts all land in the same `turns` list — so no
 * workstream can invent its own incompatible "session".
 *
 * Truth rules encoded here:
 *   · intent is not receipt: a generated reply is not "heard" until playback reports it;
 *   · cumulative partial transcripts REPLACE the prior partial, never append;
 *   · events from a superseded epoch (old adapter, old connection) are discarded;
 *   · interruption is idempotent; cancelling twice changes nothing the second time;
 *   · speech never carries authority: there is no event here that navigates, sends,
 *     spends or enables a tool.
 */


/** v6.8.7.1 Gate 4 (D5): the context packer's record of one model request (context/budget.ts packs it). Defined here so
 * this module stays a closed pure chain (v6.8.7.1.1); budget.ts imports these types from here. */
import { localLabelOf, localNameOfKey, seatedLocalModel } from './localModels';   // v6.8.8.9 s5 (0.3); v6.8.8.10 s3 (0.3)
import { deepLabelOf, hybridLabel, reasonInBrainTerms, whoReadLabel, type DeepBrainValue } from './brains/deepBrainNames';
/** v6.8.8.2 Gate F (F4): a route's own reason texts read in the brain that sat in the deep seat (LocAI's text, never hers).
 *  v6.8.8.4 A5 (Ty, 11-30: "Needs fresh information: Qwen answers through its approved tools" on a private-cloud session).
 *  Cause: the rewrite ran only when the route recorded its seat, and a turn the deep seat never answered (a web lookup, a
 *  turn cut short, a rules line) records none. On a hybrid session the reasons now read in the seat the Deep brain setting
 *  names when the route records none; a route that records Qwen, or the setting on Qwen, keeps the word. */
const inBrainTerms = <R extends { reason?: string; escalationReason?: string; deepBrain?: unknown }>(r: R, mode?: TaiSessionMode): R => {
  const seat = r.deepBrain === 'pcc' || r.deepBrain === 'apple' || r.deepBrain === 'qwen' || r.deepBrain === 'cloud-pro' || r.deepBrain === 'paid' ? r.deepBrain as DeepBrainValue : mode === 'qwen-apple' ? hybridSeat() : null;
  if (seat !== 'pcc' && seat !== 'apple' && seat !== 'cloud-pro' && seat !== 'paid') return r;
  const as = { deepBrain: seat };
  return { ...r, ...(r.reason ? { reason: reasonInBrainTerms(r.reason, as) } : {}), ...(r.escalationReason ? { escalationReason: reasonInBrainTerms(r.escalationReason, as) } : {}) };
};
/** v6.8.8.2 Gate F (F4): the hybrid mode's name as the Deep brain setting reads now; the host registers it (host.ts), so
 *  components that may read only this module name the brain that answers. v6.8.8.4 A5: and the seat itself. */
let hybridSeatNow: () => 'pcc' | 'qwen' = () => 'qwen';
export const hybridSeat = () => hybridSeatNow();
/** v6.8.8.7 s5 (U2): the paid model selected for this run ("Apple + Paid Cloud"), as the host registers it: its name and
 *  provider, or null. */
let hybridPaidNow: () => { name: string; provider: 'gemini' | 'anthropic' } | null = () => null;
export const hybridPaid = () => { try { return hybridPaidNow(); } catch { return null; } };
/** v6.8.8.9 s2 (A3): the id the session keeps a reply under (response.started), so a responder told it renders that turn
 *  as the next request will. Pure. */
export const replyTurnIdOf = (responseId: string): string => `a-${responseId}`;
/** v6.9 s6: the conversation a reply is made from: every turn but that reply itself. Cause: the session begins a reply's turn before its brain is asked, so the newest reply of hers in the
 *  history was always the empty one being written. A few readers knew it (browser/webLookup.ts); others took it for her last words, and what he answered, whether he had heard it, and
 *  whether a booking was being talked about were never seen in the app. Pure. */
export const turnsBefore = <T extends { id: string }>(turns: readonly T[] | undefined, replyTurnId: string): readonly T[] | undefined => turns?.filter(t => t.id !== replyTurnId);
export function setHybridPaid(f: () => { name: string; provider: 'gemini' | 'anthropic' } | null) { hybridPaidNow = f; }
export const hybridModeName = () => hybridLabel(hybridSeat(), hybridPaid()?.name);
export function setHybridSeat(f: () => 'pcc' | 'qwen') { hybridSeatNow = f; }
/** U2: what a session's privacy says leaves the Mac: audio (Google, xAI) or, with the paid model, its deep turns. Pure. */
export const PAID_EGRESS = Object.freeze({ gemini: 'paid-gemini', anthropic: 'paid-anthropic' } as const);
export const egressWords = (e: TaiPrivacyV1['egress']): string => e === 'paid-gemini' ? 'deep turns go to Google (Gemini)' : e === 'paid-anthropic' ? 'deep turns go to Anthropic (Claude)' : e === 'google-live' ? 'audio goes to Google' : e === 'xai-realtime' ? 'audio goes to xAI' : e === 'openai-live' ? 'audio goes to OpenAI' : 'nothing leaves this Mac';
/** v6.8.8.4 A5: a hybrid session's own name, from the seat its replies recorded (the latest), else the setting now. A
 *  session whose deep seat was Qwen says "Qwen + Apple Intelligence"; one on the private cloud never says Qwen. */
export function sessionModeName(s: Pick<TaiSessionV1, 'mode' | 'turns'>): string | null {
  if (s.mode !== 'qwen-apple') return null;
  let seat: DeepBrainValue | null = null, paid: string | null = null;
  // U2: a reply the paid model wrote names it (its route's `paidModel`), never the private cloud.
  for (const t of s.turns) if (t.role === 'assistant') { const r = t.route as { deepBrain?: unknown; paidModel?: unknown } | undefined, b = r?.deepBrain; if (b === 'pcc' || b === 'qwen' || b === 'apple' || b === 'cloud-pro' || b === 'paid') { seat = b; paid = b === 'paid' && typeof r?.paidModel === 'string' ? r.paidModel : null; } }
  if (seat === 'paid') return hybridLabel('pcc', paid ?? hybridPaid()?.name ?? 'paid model');
  return hybridLabel(seat == null ? hybridSeat() : seat === 'qwen' ? 'qwen' : 'pcc', seat == null ? hybridPaid()?.name : null);
}
/* v6.8.8.10 s3 (0.3). Cause (Ty's 12-20 stage, image_a959bb: after he moved his Deep brain from Qwen to Gemma, the earlier
   Qwen replies read "Gemma + Apple Intelligence · … · Rules → Qwen"): each reply's line named the session (the latest seat,
   and for a local seat the model chosen now, hybridLabel's seatedName), not the brain that reply recorded. A reply names the
   brain its own route records (deepBrain, localModel, paidModel; a local record with no key is Qwen's); a reply that
   recorded none names the session's, as before. Pure but for that fallback. */
export function turnModeName(t: Pick<TaiAssistantTurnV1, 'route'>, s: Pick<TaiSessionV1, 'mode' | 'turns'>): { name: string; onThisMac: boolean } {
  const r = t.route as { deepBrain?: unknown; localModel?: unknown; paidModel?: unknown } | undefined, b = r?.deepBrain;
  if (b === 'qwen') return { name: `${localNameOfKey(typeof r?.localModel === 'string' ? r.localModel : null)} + Apple Intelligence`, onThisMac: true };
  if (b === 'paid') return { name: hybridLabel('pcc', typeof r?.paidModel === 'string' ? r.paidModel : hybridPaid()?.name ?? 'paid model'), onThisMac: false };
  if (b === 'pcc' || b === 'apple' || b === 'cloud-pro') return { name: hybridLabel('pcc', null), onThisMac: false };
  const name = sessionModeName(s) ?? hybridModeName();
  return { name, onThisMac: hybridSeat() === 'qwen' && !hybridPaid() && !name.startsWith('Apple Intelligence') };
}
/** v6.8.8.11 s3 (Gate B): `pcc` (Apple's private cloud, Cloud Pro) and `paid` have windows of their own (context/budget.ts). */
export type BudgetRoute = 'apple' | 'qwen' | 'pcc' | 'paid';
export interface ContextWindow { route: BudgetRoute; tokens: number; basis: 'runtime-reported' | 'configured' | 'fallback' }
export interface SliceUse { tokens: number; budget: number }
export interface ContextManifest {
  route: BudgetRoute; windowTokens: number; windowBasis: ContextWindow['basis']; counting: 'exact' | 'estimate';
  outputReserve: number; fixedTokens: number; totalTokens: number; overBudget: boolean;
  slices: { task: SliceUse; passages: SliceUse; memory: SliceUse; history: SliceUse; message: { tokens: number } };
  supplied: Array<{ id: string; kind: string; tokens: number }>;
  omitted: Array<{ id: string; kind: string; reason: 'passage-budget' | 'memory-budget' | 'history-budget' | 'overflow' }>;
  truncated: Array<{ id: string; kind: string; fromChars: number; toChars: number }>;
  /** v6.8.7.3 D1: earlier turns the model's own retained session covers (Apple's native session), instead of being
   *  supplied again: how many turns LocAI Senses holds for it and their token count. Null: not reported or not counted. */
  retained?: { turns: number | null; tokens: number | null; basis: string };
}

export const TAI_SESSION_VERSION = 1 as const;

/** v6.8.3.1 (A-03/G-04) — transport readiness, checked against the real launcher/helper, never inferred from a mode. */
export type TaiReadiness = 'checking' | 'ready' | 'build-required' | 'runtime-stopped' | 'building' | 'launcher-offline' | 'helper-unavailable' | 'credential-missing' | 'unavailable' | 'not-set-up';
export const READINESS_COPY: Record<TaiReadiness, string> = {
  checking: 'Checking', ready: 'Ready', 'build-required': 'Builds once on start', building: 'Helper building',
  'runtime-stopped': 'Loads locally on Start',
  'launcher-offline': 'Launcher offline', 'helper-unavailable': 'Helper unavailable', 'credential-missing': 'Needs selected credential', unavailable: 'Unavailable',
  'not-set-up': 'Not set up',
};

export type TaiSessionMode = 'text' | 'apple-local' | 'qwen-local' | 'qwen-text' | 'xai-realtime' | 'gemini-live-free' | 'gemini-live-paid' | /** v6.8.8.13 s5 (B2): GPT Live */ 'openai-live' | 'fixture' | 'apple-intelligence' | 'qwen-apple' | 'macgpt';

export type TaiSessionState =
  | 'idle' | 'requesting-permission' | 'connecting' | 'listening' | 'transcribing'
  | 'deciding' | 'responding' | 'speaking' | 'interrupted' | 'recovering' | 'stopped' | 'error';

/** Where a user turn's text came from. Provenance is never inferred after the fact. */
export type TaiUtteranceSource = 'typed' | 'apple-transcribed' | 'xai-transcribed' | 'gemini-transcribed' | 'openai-transcribed' | 'fixture-transcribed';
/** Where an assistant turn came from. `fixture` is disclosed deterministic dialogue, never intelligence. */
export type TaiResponderSource = 'gemini-live' | 'xai-realtime' | 'openai-live' | 'qwen-local' | 'fixture' | 'local-echo' | 'apple-intelligence' | 'qwen-apple' | 'macgpt';

/** Local runtime facts, not an owner-hardware performance acceptance or provider invoice. */
/** v6.8.8.6 session 6C (K5): what came back from a private-cloud call that did not answer, numbers and codes only (the
 *  launcher's receipt: scripts/locai-pcc-service.mjs callFacts): why, the HTTP status, the finish reason, the bytes
 *  received and the time. So a limit can be told from a dropped stream. */
export interface PccCallFacts { code: string; httpStatus: number | null; finishReason: string | null; bytes: number; ms: number | null;
  /** v6.8.8.7 s1 (P1): what Apple said, in its words (at most 200 characters), when it said anything. */
  message?: string }
/** 6C (K5): a call's facts as the page received them, bounded and typed (anything else is dropped). Pure. */
export function pccCallFactsOf(v: unknown): PccCallFacts | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>, int = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : null);
  const message = typeof o.message === 'string' ? o.message.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return { code: typeof o.code === 'string' ? o.code.slice(0, 40) : 'error', httpStatus: int(o.httpStatus), finishReason: typeof o.finishReason === 'string' ? o.finishReason.slice(0, 32) : null, bytes: int(o.bytes) ?? 0, ms: int(o.ms), ...(message ? { message } : {}) };
}
export interface TaiLocalGenerationReceipt {
  /** v6.8.7.1 Gate 4 (D5): the context packer's record for this request (context/budget.ts). */
  contextManifest?: ContextManifest;
  /** v6.8.6.3 Gate A (§3.5): what the prompt was made of (characters per section; tokens are the worker's promptTokens),
   *  how many prompt tokens came from the prefix cache, and history dropped by the token budget. */
  promptSections?: { personaChars: number; contextChars: number; memoryChars: number; historyChars: number; turnChars: number };
  /** v6.8.7.4 D2: characters per prompt layer: the system message's fixed and slow layers, and the final user message. */
  promptLayers?: { fixedChars: number; slowChars: number; turnChars: number; /** v6.8.8.9 s3 (A2): the tools' rule, in the system message for the local seat with her tools */ ruleChars?: number };
  /** v6.8.7.4 Checkpoint A (C5): the warm read that came before this request. `state`: `read` (Qwen read the text),
   *  `remembered` (already held), `yielded` (a turn arrived), `refused` (Qwen was busy or not ready), `failed`, `pending`
   *  (still running when the turn came) or `none` (none was asked for). `history`: it covered the conversation so far,
   *  not only the fixed text. `agoMs`: how long before this request it ended. */
  warmRead?: { state: 'read' | 'remembered' | 'yielded' | 'refused' | 'failed' | 'pending' | 'none'; history?: boolean; /** s7 (G1) */ code?: string; /** s9 (0.2): the worker's reason, at most 120 characters */ why?: string; ms?: number; boundaryTokens?: number; agoMs?: number;
    /** Corrective round 3 (K3): where this request first differed from that warm read (qwenResponder.warmDifference). */
    differs?: { kind: string; message: number; offset: number } };
  cachedPromptTokens?: number;
  historyBudgetDropped?: number;
  /** v6.8.6.5 Gate 4a (R64-06): the history turn ids the WORKER actually kept after its token trim (the final prompt), and
   *  whether the pinned summary survived. `history.turnIds` is what the browser sent; this is what the model received. */
  workerHistory?: { turnIds: string[]; summaryRetained: boolean | null };
  /** v6.8.8.9 s7 (G2): how many leading tokens this turn's prompt shared with the worker's pinned stable start, and where they
   *  first differed (index, both token ids, the pinned side's piece of LocAI's own system text). Numbers only. */
  pinnedStart?: { tokens: number; shared: number; firstDiffAt?: number; pinnedToken?: number; turnToken?: number; pinnedPiece?: string };
  /** v6.8.8.9 s10 (Z3): the local model that answered, as its worker said (its own profile key). */
  answeredProfile?: string;
  requestId: string;
  modelId: string;
  /** v6.8.8.2 Gate F (F4): fm serve on a private-cloud turn (brains/deepBrainNames.ts), mlx-vlm on Qwen's. */
  runtime: 'mlx-vlm' | 'fm-serve' | /** v6.8.8.7 s5 (U2): a paid turn: its provider's API */ 'provider';
  runtimeVersion: '0.7.8' | 'macos-27' | 'gemini' | 'anthropic';
  configSha256: string;
  contextTokens: number;
  /** v6.8.5.2 (Gate C) — the sampling this request actually used, as the worker echoed it, and the TAI model
   *  configuration it came from (`configHash` of the validated owner settings; absent = baseline defaults). */
  sampling?: { temperature: number; topP: number; maxTokens: number; configHash?: string };
  promptTokens?: number;
  outputTokens?: number;
  droppedMessages?: number;
  clientDroppedMessages?: number;
  firstGeneratedTokenMs?: number;
  firstVisibleTextMs?: number;
  firstUserVisibleTextMs?: number;
  promptProcessingMs?: number;
  completionMs?: number;
  outputTokensPerSecond?: number;
  mlxPeakMemoryGb?: number;
  mlxActiveMemoryGb?: number;
  cancelLatencyMs?: number;
  finishReason?: string;
  /** v6.8.8.6 session 6C (K5): a private-cloud deep turn whose call did not answer: what came back. */
  pccCall?: PccCallFacts;
  /** v6.8.8.7 s3 (L1.4): a paid deep turn: its model, tokens and cost (null when the provider gave no price). */
  paid?: { provider: 'gemini' | 'anthropic'; model: string; inputTokens: number | null; cachedTokens?: number; outputTokens: number | null; costUsd: number | null; tools?: { on: string[]; used: Array<{ tool: string; count: number }>; usd: number | null };
    /** v6.8.8.10 s3 (Gate C2): the picture the paid brain was sent (senses/cloudPicture.ts pictureFacts): counts and hash, never pixels */ image?: { mimeType?: string; bytes?: number; width?: number; height?: number; sha256?: string } };
  /** v6.8.5.1 — present only on a look turn: scalar facts about the one image Qwen received, never its pixels. */
  image?: TaiImageReceipt;
  /** v6.8.5.3 Gate E corrective — the prior conversation this request actually carried (after client bounds): counts
   *  and turn ids only, never text. Memory-recall or sense context turns appear by their synthetic ids. v6.8.8.8 s5 (H4):
   *  `calls` are her earlier tool calls the request carried (what LocAI did, as turn/deepHistory.ts writes it) and
   *  `results` their results (each a message of its own); `assistantTurns` counts her messages, a call's message included. */
  history?: { messages: number; userTurns: number; assistantTurns: number; calls?: number; results?: number; turnIds: string[] };
}

/** v6.8.5.1 (#59) — provenance of one owner-approved look. Counts, sizes and outcomes only. */
export interface TaiImageReceipt {
  source: 'camera' | 'screen' | /** v6.8.8.2 R2: a picture Ty gave her ("Ask TIA" on a dropped image) */ 'given';
  /** v6.8.6.6 — a desk look: a camera still of the owner's desk (Desk View or the chosen desk camera). */
  subject?: 'desk';
  /** v6.8.5.3 Gate B — the transport-set origin of the owner turn that authorized this look. */
  origin?: 'typed' | 'active-speech' | 'ambient-wake' | 'ambient-follow-up';
  consent: 'camera-look' | 'screen-look' | /** v6.8.8.2 R2: his click on "Ask TIA" for that picture */ 'owner-image';
  /** The worker's own facts after decoding: original and model-input sizes, image tokens, blankness scalars. */
  format?: string; bytes?: number; sourceWidth?: number; sourceHeight?: number; width?: number; height?: number; tokens?: number;
  meanLuminance?: number; luminanceSpread?: number; prepMs?: number; captureMs?: number | null;
  memoryBudget?: { activeGb: number; ceilingGb: number; headroomGb: number; physicalGb: number } | null;
  /** When this process last passed its vision readiness check (ms since epoch). */
  visionCheckAt?: number | null;
  /** answered · blank-image · refused · expired · failed · cancelled */
  outcome: 'answered' | 'blank-image' | 'refused' | 'expired' | 'failed' | 'cancelled';
  /** True once the worker reports the decoded image released (or the slot was dropped before it was sent). */
  discarded: boolean;
  /** v6.8.5.2 — identity of the exact owner-approved bytes (SHA-256 of the preview the owner confirmed), when the frame
   *  came back and was confirmed, and whether the owner asked to keep it locally with this conversation. The bytes are
   *  never in this receipt; a retained original lives in its own bounded local media store (lookMedia.ts). */
  sha256?: string; capturedAt?: number; confirmedAt?: number; retainRequested?: boolean;
  /** The camera's device name, or for a screen look only "window" or "display" (a window title can hold private text). */
  target?: string;
  /** v6.8.5.3 Gate E corrective — how the native still was framed (scalars only; never titles or pixels). */
  captureGeometry?: TaiCaptureGeometry;
}

/** Selected content size in points, its point-to-pixel scale, the buffer requested and produced, the encoded size, and
 *  the box holding non-black content in per mille of the frame (0…1000). A correctly framed capture spans ~0…1000. */
export interface TaiCaptureGeometry {
  targetKind?: 'display' | 'window'; contentWidthPt?: number; contentHeightPt?: number; pointPixelScale?: number;
  outputWidth?: number; outputHeight?: number; reduced?: boolean; imageWidth?: number; imageHeight?: number;
  encodedWidth?: number; encodedHeight?: number; contentX0?: number; contentY0?: number; contentX1?: number; contentY1?: number;
}

/** Audible delivery of an assistant turn. `heard` is only ever set from a playback receipt. */
export type TaiDelivery = 'generated' | 'queued' | 'playing' | 'heard' | 'interrupted' | 'cancelled' | 'text-only';

export interface TaiAudioFormat { channels: 1 | 2; sampleRateHz: number; encoding: 'pcm16' | 'float32' | 'opus' | 'system'; }

/** v6.8.6.5 Gate 4c: a private source whose content (or anything derived from it) may not leave this Mac without its own
 *  permission. Set by the host when it reads the source, inherited by every local answer made with it in context. */
export type TaiRestrictedSource = 'mail' | 'reminders' | 'contacts' | 'shelf' | 'hands';
/** v6.8.8.7 s3 (Gate L2.1): the other sources a turn may carry, marked so that the paid deep brain (and nothing else) can
 *  leave them out unless Ty lets it see them. They change nothing for the private cloud, Cloud Pro or MacGPT (those read
 *  `restrictedSources` only). */
export type TaiPaidSource = 'calendar' | 'notes' | 'spotlight' | 'desk' | 'look' | 'errand' | 'memory' | /** v6.8.8.9 s3 (D3.4) */ 'documents' | /** v6.8.8.10 s2 (Gate A): the Desktop Bridge */ 'desktop' | /** v6.8.8.13 s5 (Gate A): LocAI's own source */ 'locaiCode';
/** What a turn's route says LocAI read or used for it, as paid-brain sources: the host's calendar read or the deep brain's
 *  calendar tool, a look or a picture, the desk, an errand, a recalled or kept memory, a file search. Pure. */
export function paidSourcesOfRoute(r: Partial<TaiTurnRoute> | undefined): TaiPaidSource[] {
  if (!r) return [];
  const out = new Set<TaiPaidSource>((r as { paidSources?: TaiPaidSource[] }).paidSources ?? []);
  if (r.senses?.some(x => x.kind === 'calendar') || (r.intent === 'calendar' && r.read === 'host-first') || r.deepTool?.ran === 'read_calendar') out.add('calendar');
  if (r.pictureBy || r.intent === 'look') out.add('look');
  if (typeof r.intent === 'string' && r.intent.startsWith('desk')) out.add('desk');
  if (r.errand) out.add('errand');
  if (r.desktopRead?.ok) out.add('desktop');   // v6.8.8.10 s2 (Gate A)
  if (r.deepTool?.ran === 'locai_code' && r.deepTool.outcome === 'read') out.add('locaiCode');   // v6.8.8.13 s5 (Gate A): her answers from it are not sent to a cloud he closed to it since
  if ((r.memory?.recalled ?? 0) > 0 || (r.kept && r.kept.by !== 'backup' && r.kept.outcome !== 'not-kept' && r.kept.outcome !== 'failed' && r.kept.outcome !== 'late')) out.add('memory');
  return [...out];
}
export interface TaiUserTurnV1 {
  id: string;
  role: 'user';
  /** v6.8.6.4 close (R64-04): the host quoted mail in this turn. Kept for compatibility; `restrictedSources` is the policy (Gate 4c). */
  mailDerived?: boolean;
  /** v6.8.6.5 Gate 4c: private sources this turn's content derives from (see `sourcePolicy.ts`). */
  restrictedSources?: TaiRestrictedSource[];
  /** v6.8.8.7 s3 (L2.1): the other sources it carries, for the paid deep brain's packing only. */
  paidSources?: TaiPaidSource[];
  source: TaiUtteranceSource;
  /** Where speech was recognized. `typed` turns are `none`. */
  recognizedOn: 'none' | 'on-device' | 'remote-provider';
  text: string;
  status: 'partial' | 'final';
  startedAt: number;
  updatedAt: number;
  /** Number of partial revisions received; a cumulative replace increments this. */
  revisions: number;
  /** v6.8.6.3 Stage 3 U.5: where a typed turn came from when it was not this Mac ("from iPhone", "from trigger Morning
   *  brief"); the owner's own device label only, never a device id or credential. Absent for the Mac's own turns. */
  from?: string;
  /** Local content-redacted final-event facts (UTF-16 length counts). No partial text is retained or sent to telemetry. */
  transcriptionReceipt?: { origin?: TaiImageReceipt['origin']; nativeAmbientAuthorized?: boolean; source: TaiUtteranceSource; partialChars: number; finalChars: number; partialRevisions: number; finalAt: number; shorterFinal: boolean;
    /** v6.8.5.3 Gate E reissue — how LocAI Voice closed this turn and the calibration it actually used (scalars only). */
    voiceTiming?: TaiVoiceTiming };
}

/** LocAI Voice turn closure facts: provisional (closed on volatile words) or final, the effective partial/final turn
 *  delays and applied tuning revision at that moment, whether a newer calibration was still pending, how a provisional
 *  turn was settled, how many times the same audio revised it, and its audio range (ms, recognizer timeline). */
export interface TaiVoiceTiming {
  closedOn: 'provisional' | 'final' | 'settled'; partialTurnDelayMs?: number; finalTurnDelayMs?: number; appliedRevision?: number; pending?: boolean;
  /** v6.8.8.4 A2: `silence` LocAI Voice settled a provisional close after quiet input; `helper-silent` the page's guard
   *  answered because LocAI Voice stopped answering. `browser-cap` (the page's 1,400 ms bound, before v6.8.8.4) stays readable. */
  settledBy?: 'final' | 'window' | 'next-turn' | 'stopped' | 'silence' | 'helper-silent' | 'browser-cap'; revisions?: number; audioMs?: [number, number]; settleWaitMs?: number;
  /** v6.8.8.4 A2: LocAI Voice's timing the close used (its late window and its quiet settle), reported with the calibration. */
  lateFinalWindowMs?: number; provisionalSettleMs?: number;
  /** v6.8.8.4 B1: the voice layer was unsure of this turn (memory never learns from it). */
  unsure?: TaiVoiceUnsure;
  /** A revision that arrived after TIA's reply had already begun and was applied by restarting it (or not, and why). */
  lateRevision?: 'restarted' | 'kept-reply-audible' | 'kept-look-in-progress' | 'new-turn' | /** v6.8.8.2 F2: its words were already in the answered turn */ 'absorbed'
    | /** v6.8.8.2 R6: a continuation inside LocAI Voice's late-final window joined the turn; the reply to the half was stopped and the whole is answered once */ 'joined';
  /** v6.8.8.2 F2: the final dropped the partial's first words; they were put back in front of it. */
  keptBeginning?: true;
  /** v6.8.8.6 session 5B R3a: LocAI Voice kept this turn as his after her playback ended (K3): how many words heard over
   *  her playback it dropped as hers (0 when they were not her words, R3b) and how long his voice lasted after her end. */
  afterHerPlayback?: { droppedWords: number; voicedAfterMs: number };
  /** v6.8.8.3 G3 (a): the browser's bound closed this turn at a pause, and the rest of his sentence (heard after it, not her
   *  words) was joined to it; the reply to the half was stopped and the whole answered once. */
  joinedAfterCap?: true;
}
/** v6.8.8.4 B1: why the voice layer was unsure of a turn: words held as speech over her playback, words LocAI Voice
 *  suppressed that were joined to it, a result re-reported over audio already answered, or a close while the input was
 *  still voiced. From fields only. */
export type TaiVoiceUnsure = 'held-during-playback' | 'suppressed-words' | 'overlapping-audio' | 'closed-while-voiced';

/** v6.8.6.3 Gate A (§3.2b/§3.5): how a reply's speech actually played. Times are measured in the browser from the
 *  speech helper's own start/end events: time to first audio (from the reply's start), the silence between consecutive
 *  sentences, and whether the reply stayed silent because TIA's chosen voice was not ready (and why). */
export interface TaiSpeechPlayback { firstAudioMs?: number; gapsMs: number[]; maxGapMs?: number; sentences: number; held?: string; /** Gate S round 3: how many of the reply's sentences were held (shown as text). */ heldSentences?: number; warmedWaitMs?: number; speed?: number; engine?: 'qwen' | 'apple' | 'pocket';
  /** v6.8.6.3 Stage 2 checkpoint V: `engine`/`selectedEngine` is the voice TIA was set to; `spokenBy` is what actually spoke this
   *  reply (the chosen Qwen voice, the owner-authorized Apple fallback for the whole reply, or nothing heard). */
  selectedEngine?: 'qwen' | 'apple' | 'pocket';
  /** Stage 3 U.1: `apple-unannounced` (an Apple voice spoke a Qwen reply with no fallback event), `mixed` (both), `unknown`
   *  (audio played, voice not reported). `none` only when nothing was heard. `spokenVoice`: the reported voice label. */
  spokenBy?: 'qwen' | 'pocket' | 'apple' | 'apple-fallback' | 'apple-unannounced' | 'mixed' | 'unknown' | 'none'; spokenVoice?: string; appleFallback?: { reason: string; atMs: number | null } }

export interface TaiAssistantTurnV1 {
  id: string;
  role: 'assistant';
  /** v6.8.6.4 close (R64-04): this reply quotes mail. See `TaiUserTurnV1.mailDerived`. */
  mailDerived?: boolean;
  /** v6.8.6.5 Gate 4c: private sources this reply derives from: what the host read for it, plus (for a local answer) every
   *  restriction in the conversation it was made with. Paraphrase never removes a restriction. */
  restrictedSources?: TaiRestrictedSource[];
  /** v6.8.8.7 s3 (L2.1): the other sources it carries (sessionProtocol `paidSourcesOfRoute`), for the paid deep brain's packing only. */
  paidSources?: TaiPaidSource[];
  responseId: string;
  source: TaiResponderSource;
  model?: { requested: string; resolved: string | null };
  /** v6.8.5.3 Gate C — the communication style (behavior hash) in effect when this reply was asked for. */
  behaviorHash?: string;
  generationReceipt?: TaiLocalGenerationReceipt;
  speechPlayback?: TaiSpeechPlayback;
  /** v6.8.6.3 Gate S round 2 (CORR-01): why a voice reply ended as text only (e.g. TIA's Qwen voice was held: no audio). */
  textOnlyReason?: string;
  evidenceReceipts?: string[];
  governorRecommendation?: import('../governor/protocol').AuditionResult;
  /** Everything the responder produced, whether or not it was played. */
  speechSource?: 'none'|'apple-native'|'google-native'|'xai-native'|'openai-native';
  generatedText: string;
  /** v6.8.8.10 s1 (A3): her thinking for this reply, as the model or the paid provider gave it (at most THOUGHT_MAX_CHARS).
   *  Shown on its own neuron on the stage and with the reply in Activity (v6.8.8.11 s5): never spoken, never in heardText, a
   *  summary, the noticer or the next turn's history. */
  thoughtText?: string;
  /** v6.8.8.11 s5 (Gate A): how much of the reply there was when the newest piece of thinking came: more since, and she is
   *  answering, not thinking (turn/thoughtNow.ts). */
  thoughtAtChars?: number;
  /** Only what a playback receipt says was audibly delivered (or shown, for text-only). */
  heardText: string;
  heardMs: number;
  delivery: TaiDelivery;
  startedAt: number;
  updatedAt: number;
  cancelledRemotely?: boolean;
  heardBasis?: TaiHeardBasis;
  playbackStartedAt?: number;
  /** v6.8.6.4 Gate 4 (TAI05): when the responder finished the text (response.completed), audible or not. A remote phone
   *  gets the final text at this point instead of after the Mac has finished speaking it. */
  textCompletedAt?: number;
  /** Interruption request → audible stop, as measured by the playing adapter. */
  stopLatencyMs?: number;
  /** v6.8.5 — why an unfinished reply ended, so a barge-in, the Stop/interrupt control and ending the session are never presented alike. Absent: unknown. */
  endedBy?: TaiEndedBy;
  /** v6.8.5 — who answered and how the turn was routed (Apple Intelligence modes); recorded, never narrated aloud. */
  route?: TaiTurnRoute;
  /** v6.8.5.2 Gate D — what other speech did to this reply (local voice only), in order: scalars, no words or audio.
   *  Who spoke is never known here (`attribution: unknown`). */
  interruptions?: TaiInterruptionMark[];
}
/** candidate: qualified speech over TIA it could not attribute · soft-pause: TIA finished its sentence and held the next ·
 *  resumed: the speech ended unaddressed and TIA continued at the held sentence (`ms` held) · new-turn: the speech
 *  became addressed and was served as the owner's turn · hard-stop: the yield ran past its bound (`cause`) and the reply
 *  stopped · reply-ended: the reply had no further sentence when the speech ended · stopped: Stop or the session ended. */
export interface TaiInterruptionMark { kind: 'decision' | 'candidate' | 'soft-pause' | 'resumed' | 'new-turn' | 'hard-stop' | 'reply-ended' | 'stopped'; at: number; ms?: number; cause?: string; attribution: 'unknown' }
/** The local interruption policy LocAI Voice confirmed for a session (`unavailable`: that build has no conversational yield). */
export type TaiInterruptionPolicy = 'conversational' | 'immediate' | 'unavailable'

/** v6.8.5.2 — the TAI model-card settings a turn or session actually used (modelConfig.ts `configReceipt`). */
export interface TaiConfigReceiptV1 { schema: 'locai.tai.modelConfig/1'; section: 'apple' | 'qwen' | 'geminiFree' | 'geminiPaid' | 'openaiLive'; configId: string; values: Record<string, string | number | null>; defaults: boolean;
  /** Apple only: the guardrail mode LocAI Senses confirmed it opened the session with (never assumed from the request). */
  effectiveGuardrails?: string }
/** v6.8.7.3 D5 — one page a web answer used (browser/webSources.ts builds it): the site's name for its pill; opened, the
 *  page title, address, when LocAI read it (ms) and the passages the answer was given. `labels`: the [W1]… markers. */
export interface TaiWebSource { labels: string[]; site: string; title: string; url: string; fetchedAt: number; passages: string[] }
/** v6.8.5 M3–M5 — routing facts for one turn. Apple's model reports no confidence; none is invented here. */
export interface TaiTurnRoute {
  /** v6.8.8.10 s2 (Gate A): what the Desktop Bridge read for this turn (its `desktop_context` tool): which, whether it was
   *  read, and counts only (never a path, an address or the clipboard's text). The paid brain counts it as `desktop`; the
   *  noticer never learns from the turn (memory/observer.ts). v6.8.8.13 s3 (Gate 0.4): why it saw what it saw, as codes only
   *  (senses/desktopBridge.ts `desktopWhy`): `reason` ("locai-tab", "private", "no-browser" …), `browser` by its app's name, and
   *  whether the page was in the window behind LocAI. Never a title. */
  desktopRead?: { kind: 'finder' | 'browser_tab' | 'clipboard'; ok: boolean; status?: string; chars?: number; count?: number; reason?: string; browser?: string | null; behindLocAI?: boolean };
  answeredBy: 'apple' | 'qwen' | 'apple-then-qwen' | 'cloud' | 'none';
  /** v6.8.8.2 Gate B: who sat in the deep seat for this turn (the private cloud or Qwen), and why. After Gate B (B7):
   *  'apple' is Apple's on-device model answering as the private cloud's fallback (or looking at a picture, B6). */
  deepBrain?: 'pcc' | 'qwen' | 'apple' | 'cloud-pro' | /** v6.8.8.7 s3 (L1) */ 'paid';
  /** v6.8.8.9 s5 (0.4): with the local seat (deepBrain 'qwen'), the local model's profile key that answered. A record without
   *  one is Qwen's (only Qwen existed). */
  localModel?: string;
  /** v6.8.8.9 s10 (Z3): the local model the page asked for, when the worker that answered was another (a record answered by
   *  another model is not scored by the replay or the check-up). Absent when they are the same. */
  localModelAsked?: string;
  /** v6.8.8.9 s10 (Z5): the local model's reply was her thinking only (hidden), with no visible text and no call. */
  thoughtOnly?: true;
  /** v6.8.8.7 s3 (L1.4): the paid model that answered (its name), and what it used and cost (the turn's own record). */
  paidModel?: string;
  /** v6.8.8.7 s4 (H5, C5): a Mac command LocAI ran (or asked about): which, what came of it, and who read it (the on-device command read or the deep brain's tool). */
  /** v6.8.8.7 s5 (F7): under deep brain first, the on-device command read asked before the deep brain: how, its time, what it named. */
  /** v6.8.8.9 s9 (0.4): the on-device read was skipped because this turn answers her question (her last reply ended on one) */
  /** v6.9.1 s1 (Gate C): a whole sentence done with no model (router/tier0Reflex.ts): what it was, and how long reading it took. */
  reflex?: { command: string; ms: number };
  commandFirstSkipped?: 'answers-her-question' | /** v6.8.8.10 s1 (0.1) */ 'document-in-play' | /** v6.9 s7 (A2) */ 'errand-waiting';
  commandFirst?: { /** v6.8.8.8 s4 (Gate R), s7 (A3), s7B (Gate L): router/commandRead.ts COMMAND_READ_CANDIDATES, the live form only (named here: this module imports nothing) */ way: 'simple'; ms: number; command: string; /** v6.8.8.8 s6 (G6): the kinds it named, held back (a kind it may not act on), and whether a deep brain was asked */ named?: string[]; heldBack?: boolean; deepAsked?: boolean; /** s7 (A1, O1): why there was no command (which word was not his), and how two were put in his order */ why?: string; order?: 'model' | 'words' | 'unknown'; /** v6.8.8.8 s3 (R1): the first question's own time, and the kind it named */ firstMs?: number; first?: string; /** v6.8.8.8 s8 (X6): whether that yes or no ran on a session prewarmed for it (absent: LocAI Senses did not say) */ firstPrewarmed?: boolean; /** v6.8.8.8 s8 (V2): the yes or no was asked on his partial while he finished (floor/earlyStart.ts) */ firstEarly?: boolean; /** s9 (Y6): it had finished before the close; what the turn waited for it after the close; why none was used */ earlyInHand?: boolean; earlyWaitMs?: number; earlyMiss?: 'none-begun' | 'other-words' | 'other-question' | 'failed'; /** s9A (C4): for `failed`, its own code (`not-asked`, or the early question's error code) */ earlyMissCode?: string; /** v6.8.8.9 s1 Gate E (E2): the read reached its bound (router/commandRead.ts COMMAND_READ_BOUND_MS) */ readBound?: boolean };
  macCommand?: { kind: string; outcome: string; by: 'command-read' | 'deep-brain'; /** v6.8.8.9 s5 (H1): a typing refusal's code and counts */ hands?: { ready: string; role: string; places: number; visited: number; walkMs: number; cutShort: boolean; byTime: boolean; waitedMs?: number }; /** v6.8.8.7 s5 (F6): the second command, in his order */ then?: { kind: string; outcome: string }; /** F6: a second command not run (after a question or a failure) */ notRun?: string;
    /** v6.8.8.8 s4 (X1): each command LocAI ran, asked or declined on this turn, with its details and LocAI's own line for it,
     *  so the next deep turn is given it as an earlier tool call of hers with its result (qwenResponder.ts history). */
    steps?: Array<{ /** the command as mac/macCommand.ts MacCommand shapes it (described here, not imported: this module stays
     *  a closed pure chain) */ cmd: { kind: string } & Record<string, unknown>; line: string; outcome: string }>;
    /** v6.8.8.9 s7 (N2): whose sentence was said: hers (checked against the receipt), or LocAI's line with why (`saidWhy`:
     *  not-done, late, failed, empty, a number, day or name not in the receipt, ...); her time and the wait past the receipt. */
    said?: 'hers' | 'locai'; saidWhy?: string; herMs?: number; herWaitMs?: number; /** v6.8.8.9 s8 (0.2): tokens her request shared with her pinned stable start */ herShared?: number };
  /** v6.8.8.8 s6 (T1): a sentence of hers that was one of LocAI's own deed lines from an earlier turn, said on a turn where
   *  nothing ran, and replaced (capabilities/actionTruth.ts). */
  repeatedDeed?: string;
  /** v6.8.8.7 s4 (P10): this turn wanted the web and the web did not answer it, so her reply may offer to look (hybridBrain.ts). */
  webWanted?: boolean;
  paidSpend?: { provider: 'gemini' | 'anthropic'; model: string; inputTokens: number | null; cachedTokens?: number; outputTokens: number | null; costUsd: number | null; tools?: { on: string[]; used: Array<{ tool: string; count: number }>; usd: number | null } };
  /** v6.8.8.2 B7: Qwen was loaded for this turn (she said "Loading Qwen."). */
  qwenLoaded?: true;
  /** v6.8.8.2 B6: who looked at this turn's picture. */
  pictureBy?: 'pcc' | 'apple-on-device' | 'qwen' | /** v6.8.8.10 s3 (Gate C2): the paid brain saw the frame (his "pictures and looks" switch) */ 'paid';
  /** v6.8.8.7 s2 (Gate D): `limited` (LocAI's account) and `chosen-qwen` (his pill); `quota-*` are kept for older records. */
  deepWhy?: 'private-cloud' | 'setting' | 'cloud-off' | 'image' | 'asked-qwen' | 'qwen-first' | 'chosen-qwen' | 'limited' | 'quota-approaching' | 'quota-reached' | 'serve-down' | 'pcc-error' | /** v6.8.8.7 s3 (F5) */ 'window-closed' | /** v6.8.8.7 s3 (L1.3) */ 'paid-chosen' | 'chosen-paid'
    | /** v6.8.8.8 s9 (Gate P, brains/deepSeat.ts): Ask Cloud Pro; his standing choice; a turn under it that needed a tool; Cloud Pro could not */ 'chosen-cloud-pro' | 'cloud-pro-chosen' | 'needs-tool' | 'cloud-pro-cannot';
  /** v6.8.8.8 s9 (Gate P): a turn Cloud Pro was picked for (`picked`, Ask Cloud Pro) or chosen for (`chosen`, the Deep brain
   *  selector): whether the private cloud was asked (with its tools, first), whether a tool was needed (the private cloud's
   *  turn then), and why Cloud Pro did not answer when it did not. */
  cloudProTurn?: { by: 'picked' | 'chosen' | /** v6.8.8.11 s3 (Gate C): the private cloud could not answer, and the model on this Mac was next with her tools */ 'understudy'; pccAsked: boolean; tool: boolean; /** s9A (D2): Cloud Pro replied with LocAI's hand-off token and the private cloud took the turn */ handOff?: boolean; fellBack?: 'limited' | 'not-set-up' | 'unavailable' | 'failed' | 'cloud-off' | 'picture' };
  deepError?: string;
  /** v6.8.8.7 s3 (L1.3): the paid brain he chose did not answer (before any word); the chart went on. */
  paidError?: string;
  /** v6.8.8.7 s3 (L2.4): what the paid brain was sent (the sources this turn carried to it) and what was withheld from it
   *  (sources of earlier turns left out, her memory while memory is off), so the use view and a later lesson can tell. */
  paidSent?: { sources: string[]; withheld: string[]; turnsLeftOut: number };
  /** L2.3: the paid brain he chose may not see what this turn needs (in words); the next brain in the chart answered. */
  paidWithheld?: string;
  /** v6.8.8.7 s2 (Gate T2): the tools the deep brain called this turn, the one LocAI ran, and how it went. */
  /** v6.8.8.9 s3 (A3): tools the local seat called while answering after a call (asked with the same tools); LocAI ran none. */
  afterToolCalls?: string[];
  /** v6.8.8.11 s5 (Gate 0.2): all she gave after a read was another call, so she was asked once more, with no tools. */
  afterToolAgain?: boolean;
  /** v6.8.8.9 s8 (0.1): the read named acting in an app; whether anything ran after her answer and the one more round (brains/deepSeat.ts actOrSay). */
  actExpected?: 'in_app'; actRan?: boolean; rounds?: number;
  /** v6.8.8.9 s8 (A4): whether his recording went with this turn to the model on this Mac, why, its length and the transcriber's least confidence. */
  heard?: { sent: boolean; why: string; clipMs: number; confidence?: number };
  /** v6.8.8.9 s3 (D3.5, D4.2): what the `document` tool did (the conversation's card reads it): a copy written, a new file, a PDF, or the code it failed with. Paths stay on this Mac. */
  document?: { op: 'edit' | 'create' | 'export' | 'read'; ok: boolean; name?: string; path?: string; partsChanged?: number; versions?: number; code?: string; line?: string;
    /** v6.8.8.9 s4 (D2): writing was off; he was asked to approve a folder for documents, and answered */ asked?: 'yes' | 'no' | 'failed';
    /** v6.8.8.10 s1 (0.4): a failure's reason, the worker's own sentence (at most 160 characters, never the document's text) */ why?: string };
  /** v6.8.8.9 s4 (D3): the document worker's start as the document came into play (this turn's wait, the worker's own). */
  documentWorker?: { ok: boolean; already: boolean; ms: number; startMs?: number; code?: string };
  /** v6.8.8.10 s3 (0.2): a document was in play on this turn (documents/withDocuments.ts); her claim to have changed it is
   *  checked against `document` (capabilities/actionTruth.ts), and `documentClaim` says when it was replaced. */
  documentInPlay?: true; documentClaim?: 'replaced';
  /** v6.9 s5 (B5): she spoke of a reminder or a timer as set and the turn made none: LocAI said so (capabilities/actionTruth.ts). */ reminderClaim?: 'replaced';
  /** v6.9 s6 (C1): she spoke of an errand or a booking as begun or made and the turn's record holds none: LocAI said so. */ errandClaim?: 'replaced';
  /** v6.8.8.10 s3 (Gate B): each tool a realtime voice (Gemini Live 1, Grok) called on this reply: its name, whether it ran
   *  and how it ended, and how long it took (brains/realtimeTools.ts). Never what it read. */
  realtimeTools?: Array<{ name: string; ok: boolean; outcome: string; ms: number; /** Gemini: the result came after her interaction was IDLE */ afterIdle?: boolean }>;
  /** v6.8.8.10 s3 (Gate C): a camera snapshot sent to a realtime voice on this reply: counts only, never the image. */
  liveLook?: { ok: boolean; bytes?: number; code?: string };
  deepTool?: { called: string[]; ran: string | null; outcome?: string; /** v6.9.1 s1 (A1): the tool the call came by (`ran` is the operation it is), and whether LocAI read its action from its details */ tool?: string; actionRead?: boolean; /** v6.8.8.11 s4 (Gate C): how many memories and conversations recall_past gave her; v6.8.8.13 s5: how many of LocAI's files locai_code met */ count?: number; /** v6.8.8.13 s5 (Gate A): what locai_code did, in order (search+read_range), never a path or a query */ action?: string; /** v6.8.8.7 s5 (F6): a second Mac command run */ also?: string; /** F6: calls recorded, not run */ notRun?: string[]; /** v6.8.8.8 s6 (T3): a call to open one of his browsers, taken into the browser command */ joined?: string;
    /** v6.8.8.8 s4 (X2): how many of its Mac calls were the same command again (run once) */ repeated?: number;
    /** X2: Mac calls that undo each other on one turn (a set and a cancel of the same timer): none was run */ conflict?: 'set-and-cancel-timer' };
  /** v6.8.8.7 s2 (Gate J1): LocAI opened or started something of its own on this turn (the replay judges it on answers). */
  hostAction?: 'waiting' | 'save' | 'hub';
  /** v6.8.8.7 s2 (Gate T3): the turn arrangement this turn ran under, when it was not `split`. */
  turnArrangement?: 'deep-first';
  /** v6.8.8.7 s2 (Gate D3): this light reply carried what LocAI read, so it was taken out of Apple's session once delivered. */
  appleLeftOut?: 'host-read';
  /** v6.8.8.7 s2 (Gate D2): no brain of the depth chart answered and she asked him who should (the pills). */
  deepAsked?: true;
  /** v6.8.8.7 s2 (Gate D1): what Cloud Pro's call said when it did not answer (the chart went on). */
  cloudProError?: string;
  /** v6.8.8.2 Gate C (C2): text LocAI presented itself on this reply (a reminder, a brief, a status): the whole reply, or
   *  its first `leadChars` characters. Kept with the transcript; no history path gives it to a model (hostText.ts). */
  host?: { kind: 'reminder' | 'brief' | 'status' | 'locai'; whole?: boolean; leadChars?: number; /** v6.8.8.6 B5: where LocAI's text starts (after her own bridge); 0 or absent: at the start. No longer written since 6C (K2); read for turns stored before it */ leadAt?: number;
    /** v6.8.8.7 s5 (F9): LocAI's own line at the end of the reply, after her words: its last `tailChars` characters */ tailChars?: number };
  /** v6.8.8.6 session 3 (C3): the reply made no sound, and why (the adapter's cause: only-an-address, empty-reply, no-audio,
   *  or what the voice layer said when it held it). Absent: it sounded, or it was stopped (its delivery says how). */
  silent?: string;
  /** v6.8.8.2 F5: Apple wrote one line while the lookup ran (said before the answer; LocAI's own text by the host mark). */
  lookupBridge?: true;
  /** v6.8.6.4 close (R64-04): the host quoted mail in this reply. The reducer marks the turn `mailDerived` (Gate 4c: restricted to this Mac). */
  mailDerived?: boolean;
  /** v6.8.6.5 Gate 4c: private sources the host read for this reply. */
  restrictedSources?: TaiRestrictedSource[];
  /** v6.8.8.7 s3 (L2.1): the other sources it carries (sessionProtocol `paidSourcesOfRoute`), for the paid deep brain's packing only. */
  paidSources?: TaiPaidSource[];
  /** v6.8.7.1 Gate 4 (D5): the context packer's record for the model call (context/budget.ts): what was supplied,
   *  omitted and cut, per slice, and whether the token counts were exact or estimated. */
  contextManifest?: ContextManifest;
  /** v6.8.7.3 D5: the pages a web answer used, shown as source pills under the reply (never spoken). */
  webLookup?: { sources: TaiWebSource[] };
  decisionId?: string;
  tier?: 'rules' | 'apple-model' | 'keyword-fallback';
  intent?: string;
  fastLaneOk?: boolean;
  needsFreshInformation?: boolean;
  reasoningDepth?: 'light' | 'moderate' | 'deep';
  needsFrontier?: boolean;
  routeMs?: number;
  /** v6.8.7.4 corrective round 2: the routing model's own time inside `routeMs`. */
  decideMs?: number;
  /** v6.8.8.4 B7: the turn facts call beside the decision, its own time (absent before this build). */
  factsMs?: number;
  schemaValid?: boolean;
  refusal?: boolean;
  /** v6.8.7.3 D1: the pre-screen's flag, the routing arrangement in force, a decision that arrived after Apple's words
   *  were released, a reply caught as a non-answer before it was shown or spoken, and the model that actually answered. */
  preScreen?: 'question-word' | 'long' | 'specialist' | 'follow-up';
  arrangement?: 'parallel' | 'prescreen';
  decisionLate?: boolean;
  /** v6.8.8 P1b (item 3): what else was using a model on this Mac when the typed decision was asked for, and the
   *  decision's own time as LocAI Senses split it (waiting for its turn on LocAI Senses' main thread, building the schema
   *  and session, the model's own time), with the size of what it was asked with and the guardrails it ran under. For
   *  naming where the in-app decision's extra second goes; `preScreen` is only ever 'follow-up' from P1b on (state). */
  decisionAlongside?: Array<'apple-answer' | 'qwen-head-start' | 'summary'>;
  decisionParts?: { queuedMs?: number; setupMs?: number; modelMs?: number; fields?: number; instructionChars?: number; guardrails?: string; /** Gate A (item 7): what else Apple's model was doing while it decided */ appleRepliesAtStart?: number; appleRepliesAtEnd?: number; appleRepliesEndedDuring?: number; appleRepliesBegunDuring?: number; otherAppleCallsAtStart?: number };
  /** v6.8.8 Gate A2 (A2-3): the typed decision calls this a question about Ty himself or something of his (about_ty) and
   *  not one needing fresh information, so both models got the about-Ty line and a reply that says it does not know, or
   *  asks him, stood: no non-answer escalation, no cloud. (P1b to Gate A: intent memory, or nothing recalled.) */
  ownThings?: boolean;
  /** v6.8.8 Gate A2 (A2-3): the decision's about_ty field as it came. */
  aboutTy?: boolean;
  /** v6.8.8.2 (router v5): the decision's request field as it came (none, hold, deeper, qwen, waiting). */
  request?: 'none' | 'hold' | 'deeper' | 'qwen' | 'waiting' | 'save' | 'resume' | /** 6B C3: a candidate's choice (n1k) */ 'keep';
  /** v6.8.8.6 session 3 (C4): this reply is the unheard rest of an interrupted one (resumeReply.ts): which, and from where. */
  resumed?: { responseId: string; fromChar: number };
  /** v6.8.8.2 R5: a guard set the request aside: a hold read on a turn that answers her own question or offer. */
  requestGuard?: 'answers-her-question';
  /** v6.8.8.4 A3: these words resumed a turn the decision had read as a hold. */
  resumedHold?: boolean;
  /** v6.8.8.6 session 4 (S2): on a hold, whether she said her own short "I'm waiting" line (floor/holdLine.ts), or why not. */
  holdLine?: 'said' | 'not-written' | 'third-person' | 'already-said' | 'unsettled' | 'close-unfinished' | 'no-voice';
  /** v6.8.8.4 A3: the host action the decision read on a turn LocAI Voice had not settled, not acted on (held instead). */
  hostDeferred?: 'waiting' | 'save' | 'hub';
  /** v6.8.8.2 Gate F (F1, F6): the decision's continues_topic field as it came (asked only with an exchange). */
  continuesTopic?: boolean;
  /** v6.8.8.2 Gate F (F1, F6): she offered a web lookup on this turn: a seat asked for the web (Apple's hand-up, the deep
   *  seat's sentinel, or the decision's fresh call), no lookup answered, and her reply asked him (by its form). `subject`:
   *  his own question it is about (his words, as kept in the turn's prompt), `seat`: who offered. */
  offer?: { seat: 'apple' | 'deep'; subject: string };
  /** v6.8.8.2 Gate F (F1, F6): this turn read as his yes to the offer on the turn before (the decision's continues_topic, or
   *  a seat's hand-up), and whether the lookup of the offered subject ran. */
  offerAccepted?: { seat: 'apple' | 'deep'; ran: boolean; by: 'decision' | 'hand-up' };
  /** v6.8.8.2 Gate F (F1, F6): the web lookup's query (his words) and where it came from: this turn's words, the offered
   *  subject, or his earlier question (a reply that is not a request by itself); `followUp`: the pages already read. */
  lookup?: { query: string; /** v6.8.8.6 session 5B (R4): `written` by the query writer, `as-heard` his words (the writer was late, failed or unusable); older records: turn, offer, earlier-turn */ source: 'turn' | 'offer' | 'earlier-turn' | 'written' | 'as-heard'; followUp: boolean;
    /** v6.8.8.6 session 4B (Gate W): the query used the fitting word for one he was heard to say (heardWord.ts). */
    heard?: { heard: string; meant: string; asHeard: string } };
  /** v6.8.8.6 session 5A (K4a): the heard-word check on this turn's lookup: what it came to and its ms (`used`: its fitting
   *  word replaced the search; false with outcome `fixed`: it came after the search had returned), or why it was not asked. */
  /** v6.8.8.6 session 5A (Gate F): this turn was an errand's (errands/errand.ts): its id and its state after the turn. */
  errand?: { id: string; state: 'finding' | 'asking' | 'ready' | 'closed' };
  /** v6.8.8.8 s1 (B2): an errand was started on this turn, or this turn answered the question one waited on (any path). */
  errandTurn?: 'started' | 'answered';
  /** v6.8.8.6 session 5B (G2): this turn moved an errand's booking on the practice site: its id and its state after the turn. */
  booking?: { id: string; state: string };
  /** v6.8.8.6 session 5B (R4): how this turn's query was written: which writer, what it came to, its ms, and what was searched
   *  (`written`, his words `as-heard`, or `none`). The heard-word check (`heardCheck`, below) is retired; older records keep it. */
  query?: { by: 'apple' | 'pcc' | /** v6.8.8.7 s3 (F6) */ 'cloud-pro' | 'paid'; /** F6: the writers asked, in order */ tried?: Array<'apple' | 'pcc' | 'cloud-pro' | 'paid'>; outcome: 'search' | 'no-search' | 'late' | 'failed' | 'unusable'; ms: number; used: 'written' | 'as-heard' | 'none'; /** 6C (K5): a failed private-cloud writer's call */ call?: PccCallFacts };
  heardCheck?: { outcome: 'fixed' | 'nothing-misheard' | 'unusable' | 'late' | 'failed' | 'stopped' | 'not-asked'; ms?: number; used?: boolean; why?: 'typed' | 'explicit' | 'earlier-turn' | 'follow-up' };
  /** v6.8.8.2 Gate F (F1, F6): the deep seat declined (a hand-up the decision refused, or a non-answer) and no lookup ran. */
  deepDeclined?: { why: 'hand-up-refused' | 'non-answer' };
  /** v6.8.8.2 Gate F (F1.5, F6): her reply was word for word her previous one. */
  repeatedOwnLine?: true;
  /** v6.8.8.6 session 6B (C3): what the in-turn keep did (memory/keepTold.ts): the memory kept or changed, or why not. */
  kept?: { outcome: 'kept' | 'already' | 'corrected' | 'removed' | 'not-kept' | 'late' | 'failed'; memoryId?: string; refused?: string; /** v6.9 s6 (C1.3): by the saver behind her remember tool (memory/learner.ts), which she did not call */ by?: 'backup' };
  /** v6.8.8.2 Gate S (S2): Apple's guardrails declined to answer this turn (the deep seat answered it). */
  guardrail?: { by: 'apple' };
  /** v6.8.8.2 D4: the handover note's list lines that fit this turn (sent), of how many. */
  noteFit?: { lines: number; kept: number };
  /** v6.8.8.2 R4: a sentence claiming a camera switch or a look's result was replaced: no look ran on the turn. */
  lookClaim?: 'replaced';
  /** v6.8.8.2 R4: Ty's reply to "Which camera?" was read by Apple's on-device model (the rules could not settle it). */
  lookChoiceRead?: 'model';
  /** v6.8.8 P1b (item 1): the Apple profile this turn's reply ran in. `session`: 'profiles' is one native session with a
   *  light and a tool profile; 'sessions' is the earlier pair of sessions (then `notRun` says why the profiles did not
   *  run). `name`: the active profile (light or tool). `switched`: it differs from the profile of the Apple reply before
   *  it in this conversation. `guardrails`: what the session ran under, as LocAI Senses reported it. */
  appleProfile?: { session: 'profiles' | 'sessions'; name: 'light' | 'tool'; switched: boolean; guardrails: string; notRun?: string;
    /** The light profile's hook refused a tool call, so this turn ran again in the tool profile. */
    lightRefusedATool?: boolean;
    /** v6.8.8 Gate A (item 6): where this turn's hand-up offer was placed: a line of the light profile's instructions
     *  for this turn (never kept in Apple's history), or the prompt (kept). Absent on a turn not offered a hand-up. */
    handUpOffer?: 'instructions' | 'prompt' };
  /** v6.8.8 P1b (item 5): the working state this turn's reply ran in (Auto's pick from the turn's state, or Ty's pin). */
  workingState?: string;
  /** v6.8.7.4 D1.1: `path` is the floor's reading of the turn (`light`: LocAI's own rule sent it straight to Apple);
   *  `headStart`: Qwen was started alongside the typed decision and then kept or dropped unheard; `earlyRoute`: the
   *  decision was begun on the partial transcript. */
  path?: 'light' | 'slow';
  headStart?: 'adopted' | 'dropped';
  /** v6.8.8 U2 (item 1): this turn's words continued the turn before it, and it was judged and answered as the joined sentence. */
  joined?: boolean;
  /** v6.8.7.4 D4: the reply promised to do something later and the turn made no job or action: LocAI replaced the promise with a true line.
   *  Turns recorded before v6.8.8.2 only: the promise is no longer replaced. */
  promiseReplaced?: boolean;
  /** v6.8.8.2 Gate C (C7): the reply promised to do something later and the turn made no job or action. A record only; her
   *  words are not changed. */
  promiseUnbacked?: boolean;
  /** v6.8.8.1 B5 (redone): the reply promised an action of hers ("I'll be right back") and nothing started on the turn.
   *  A record only ("Promised '<verb>'; nothing started on this turn."); the reply is never changed for it. */
  promiseNotStarted?: string;
  earlyRoute?: boolean;
  /** v6.8.7.4 (measurement only, `onit-a`): on a follow-up Qwen answered by LocAI's rule, the typed decision run
   *  alongside and never used: Qwen's first words, the decision's time, and whether it landed before those words. */
  shadowDecision?: { firstWordsMs: number; decisionMs: number | null; arrivedBeforeFirstWords: boolean; wouldAnswer?: 'apple' | 'qwen' };
  nonAnswer?: { by: 'apple' | 'qwen'; kind: 'sentinel' | 'current-facts' | 'wording' | 'clarifying' | 'clarifying-twice' | 'aside' | 'repeat' | /** 6B C3 */ 'his-words' };
  /** v6.8.8 U4: a model handed the turn up with the typed hand-up (it needs current or online facts), as codes: who,
   *  why, and what LocAI's lookup came to. `answered`: the lookup's answer is the turn's answer. `none`: web pages are
   *  off or nothing could be looked up, so the turn went on without the web. `not-offered`: this turn had no lookup. */
  handUp?: { by: 'apple' | 'qwen'; why: 'current-facts'; web: 'answered' | 'none' | 'not-offered' };
  answeredModel?: { requested: string; resolved: string | null };
  /** v6.8.7.3 D1: why an automatic step up to Apple's private cloud was not taken (private sources, or the quota). */
  cloudHeld?: string;
  contextOverflow?: boolean;
  escalationReason?: string;
  reason?: string;
  assists?: Array<{ kind: 'compaction' | 'entities' | 'recall'; ms: number; charsSaved: number; estQwenTokensSaved: number; estimate: true;
    /** v6.8.6.3 (§3.5): the summary was reused from an earlier turn, never awaited on this one; turns it did not yet cover. */
    reused?: boolean; awaited?: boolean; uncoveredTurns?: number; summaryMs?: number }>;
  /** v6.8.5 M6 — native senses read for this turn (counts only; the content went to the brain, not this record). */
  senses?: Array<{ kind: 'calendar'; count: number; ms: number }>;
  /** v6.8.6.3 Gate B (§4.2): how a read reached the brain: LocAI read it before the model ran (host-first), or the
   *  model asked for it through its tool (model-tool). */
  read?: 'host-first' | 'model-tool';
  /** v6.8.6.3 Gate S round 2 (CORR-04): this turn was offered no tools (a simple turn LocAI recognized). */
  toolScope?: 'none';
  /** v6.8.6.3 Gate S round 3 (TOOLS-01): a calendar question LocAI routed to Apple's calendar tool: only that tool may run. */
  toolFocus?: 'calendar';
  /** v6.8.6.3 Gate S round 3 (TOOLS-01): for each personal-data tool offered, whether this turn made it eligible and the
   *  bounded reason (rule names only: never the request's words or any data). */
  toolEligibility?: Array<{ capability: string; eligible: boolean; reason: string }>;
  /** v6.8.6.3 Gate B (A05): the reply's dates and weekdays checked against the read; a mismatch and how it was handled. */
  dateGuard?: { sentences: number; interval: { start: string; end: string }; mismatch?: string; sentence?: string; action?: 'corrected' };
  /** v6.8.5 M7 — memories recalled for this turn (count only) and how they were found. */
  memory?: { recalled: number; /** v6.8.8.6 session 5B (R6): her memories of him, for an open question about him that recalled nothing */ aboutHim?: true; /** v6.8.8 Gate M2: 'none' when nothing was recalled (found nothing, or gave up); v6.8.8.11 s4: 'hybrid' meaning and words together, 'fts5' the word index alone */ basis: 'hybrid' | 'fts5' | 'embedding' | 'keyword' | 'none'; ms: number;
    /** v6.8.8.11 s4 (Gate B1): how many topics the question named among what was recalled, and how many came along a link. */
    labels?: number; linked?: number;
    /** v6.8.8 Gate M2 (item 3): recall gave up after this many ms and the turn went on without memory (never left out). */
    gaveUpAfterMs?: number;
    /** v6.8.8.6 session 4 (D7): LocAI's own action records packed with the memories (counted apart; never scored). */
    actionRecords?: number;
    /** v6.8.8.6 session 4B (Gate C4): her reply asked which of this many memories his correction meant (memory/askWhich.ts). */
    askedWhich?: number;
    /** v6.8.8.2 D4: the learned fit applied (memories under `minScore` were not supplied). */
    fit?: { minScore: number; dropped: number };
    /** v6.8.8 M2b: which shared-word check ran: Apple's tagger (content words) or the word rule; why the tagger did not
     *  run (`tagFailed`); `reason` when the turn had no noun, name or adjective, so nothing was recalled by similarity. */
    gate?: 'tagger' | 'words'; tagFailed?: 'timeout' | 'error'; reason?: 'no content words';
    /** v6.8.6.5 / v6.8.8.6 B6: why recall answered by keyword: the query embedding was slow, or the language helper did not answer. */
    fallback?: string;
    /** v6.8.5.3 Gate E reissue (2.4) — WHICH memories were recalled, by their store ids only (never text), so a look
     *  answer can be checked against what memory was in its prompt. */
    ids?: string[];
    /** v6.8.8 Gate M (item 3): each recalled memory's raw similarity, rounded to two decimals, in the same order as `ids`. */
    scores?: number[];
    /** v6.8.8 P1a (item 5): memories recalled for this turn and not given to the model, and why (count only). `remark`:
     *  the remark rule sent the turn to Apple, and a remark answers the last reply, not long-term memory. */
    withheld?: { count: number; reason: 'remark' } };
  apple?: { ttftMs: number | null; totalMs: number; chars: number; estTokens: number; prewarmed: boolean; compacted: boolean; overflowEvents: number; resultClass: string; osBuild: string };
  /** v6.8.5.2 — Apple's generation settings for this turn (Qwen's are on its generation receipt). */
  appleConfig?: TaiConfigReceiptV1;
  /** v6.8.6 — a Shortcuts cloud lane (Apple Cloud or MacGPT) or an owner shortcut ran for this turn. Live while it runs
   *  (heartbeats update `lastHeartbeatAt`/`elapsedMs`), then its receipt. Never prompt text. */
  cloud?: TaiCloudRoute;
  /** v6.8.6 Gate D — this reply is a drafted Shortcuts recipe (shown as a "Draft recipe" card). */
  recipe?: true;
  /** v6.8.6.2 Gate D — the Apple model's tool calls this turn, answered by LocAI's dispatcher (tool, capability, ms,
   *  outcome, result size). Never the result content. */
  tools?: Array<{ name: string; capability: string; ms: number; outcome: string; resultChars: number; range?: { start: string; end: string } }>;
}
/** v6.8.6 — where a cloud turn's text went and what it carried. `state: running` drives TIA's deliberating look. */
export interface TaiCloudRoute {
  lane: 'apple-cloud' | 'macgpt' | 'shortcut';
  /** The shortcut that ran ("TAI Cloud", "TAI ChatGPT" or the owner's approved shortcut). */
  shortcut: string;
  state: 'running' | 'answered' | 'failed' | 'cancelled';
  trigger?: 'auto' | 'explicit' | 'selected' | 'owner-run' | 'recipe';
  startedAt: number;
  lastHeartbeatAt?: number;
  elapsedMs?: number;
  ms?: number;
  /** Typed run outcome (senses/shortcuts.ts ShortcutOutcome) and the plain reason when it failed. */
  outcome?: string;
  reason?: string;
  /** stderr of a failed run, bounded and redacted (the raw error is kept, not interpreted). */
  rawError?: string;
  /** The text left this Mac. Always true for apple-cloud and macgpt; owner shortcuts: unknown (their actions decide). */
  leftThisMac?: boolean | null;
  destination?: 'apple-private-cloud-compute' | 'openai-via-apple' | 'owner-shortcut';
  memoryIncluded?: boolean;
  sensoryIncluded?: boolean;
  memoryForm?: 'full' | 'compact' | 'none';
  promptChars?: number;
  droppedTurns?: number;
  /** Turns left out because they carried look/vision/screen evidence (MacGPT with sharing off). */
  excludedSensoryTurns?: number;
  outputKind?: 'text' | 'non-text' | 'empty';
  outputBytes?: number;
  note?: string;
}

export type TaiEndedBy = 'barge-in' | 'interrupt-control' | 'session-stopped' | 'error';

export type TaiTurnV1 = TaiUserTurnV1 | TaiAssistantTurnV1;
/**
 * How the heard boundary was established. None of these is acoustic proof of what reached the owner's ears:
 *  · synthesizer-reported-range — AVSpeechSynthesizer reported starting each word (Apple); exact to the
 *    synthesizer's report, NOT a validated audible-delivery guarantee;
 *  · played-to-completion — the playback scheduler reported every queued sample played (Grok, uninterrupted);
 *  · proportional-estimate — transcript prefix proportional to audio played, cut to a word (Grok, interrupted);
 *  · text-shown — text-only delivery; what was displayed.
 */
export type TaiHeardBasis = 'synthesizer-reported-range' | 'played-to-completion' | 'proportional-estimate' | 'text-shown';

/** Live spend basis. Local media is `local-zero`; Grok is a DERIVED elapsed-time estimate, never a settled invoice. */
export interface TaiSpendBasisV1 {
  kind: 'none' | 'local-zero' | 'xai-realtime-minute' | 'openai-live-minute' | 'gemini-live-tokens' | /** v6.8.8.7 s4 (P9): a paid deep brain answered in it */ 'paid-turns';
  /** Published base rate (USD / minute) when metered; null when not metered or unknown. */
  ratePerMinuteUsd: number | null;
  elapsedMs: number;
  estimateUsd: number | null;
  confidence: 'local-zero' | 'derived' | 'unknown';
  /** Tools enabled for this session. v6.8.3 default is an empty list. */
  toolsEnabled: string[];
  /** Separately billed tool charges are Unknown unless a canonical price authority supplies them. */
  toolChargesUsd: number | null;
  source: string;
  asOf: string | null;
  /** Owner duration cap; a UI cap is not a vendor-side billing ceiling. */
  capMs: number | null;
}

export interface TaiPrivacyV1 {
  microphone: 'not-requested' | 'requested' | 'granted' | 'denied' | 'revoked' | 'unavailable';
  /** Whether audio leaves this machine, and to whom. Visible before connect. v6.8.8.7 s5 (U2): `paid-…`: the audio stays on
   *  this Mac and her deep turns' text goes to that provider (the "Apple + Paid Cloud" card). */
  egress: 'none' | 'xai-realtime' | 'google-live' | 'openai-live' | 'paid-gemini' | 'paid-anthropic';
  rawAudioPersisted: false;
}

export interface TaiSessionErrorV1 { reason: string; retryable: boolean; at: number; hint?: string; /** v6.8.8.9 s4 (0.2): a code for what failed, where the adapter gave one (e.g. VOICE_SLOW_START) */ code?: string;
  /** v6.8.8.9 s5 (0.1): how LocAI Voice ended, when it ended the start */ exit?: TaiVoiceExit;
  /** v6.8.8.9 s5 (0.2): a local model's failed start (the launcher's record: code, step, seconds in, its last lines) */ localStart?: { profile: string; code: string; step: string; message: string; secondsIn?: number; lines?: string[] } }
/** v6.8.8.9 s5 (0.1), s6 (0.2, 0.6): how LocAI Voice ended, from the launcher (codes and numbers only). `memory`: a
 *  JetsamEvent report names it (macOS ended it for memory); `crash`: a crash report newer than its launch; `heartbeat`: no
 *  answer at all (its process or socket was gone); `stuck`: its main thread had not run for the stuck bound; `locai`: LocAI
 *  stopped it; `unknown` (with `memoryLow` when macOS's pressure was not normal). */
export type TaiVoiceExit = { cause: 'memory' | 'crash' | 'heartbeat' | 'stuck' | 'locai' | 'unknown'; code: number | null; signal: number | null; availableMb: number; pressure: string; memoryLow: boolean; jetsam?: boolean; uptimeMs?: number;
  /** v6.8.8.9 s6 (0.2): `stuck`: LocAI ended it because its main thread had not run for this long (ms) */ mainLagMs?: number };
/** v6.8.8.9 s5 (0.1c): LocAI Voice ended mid-conversation. The conversation stays open; it is started again once. */
export type TaiVoiceLost = { at: number; line: string; exit: TaiVoiceExit | null; restart: 'starting' | 'ready' | 'failed' };

/** v6.8.8.9 s7 (V2): a silence of LocAI Voice over the launcher's 3.5 s that ended without a kill: its length, LocAI Voice's
 *  main-thread lag at the pong that ended it, the launcher's own loop lateness during it, and the Mac's memory then (numbers
 *  and macOS's pressure word only). Which side stalled is read from these. */
export type TaiVoiceSilence = { at: number; ms: number; mainLagMs: number | null; loopLagMs: number; availableMb: number; pressure: string };
/** A launcher event's silence, checked field by field (anything else is null). Pure. */
export function voiceSilenceOf(v: unknown): TaiVoiceSilence | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>, n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : null);
  const at = n(o.at), ms = n(o.ms);
  if (at == null || ms == null || ms < 0) return null;
  return { at, ms, mainLagMs: n(o.mainLagMs), loopLagMs: Math.max(0, n(o.loopLagMs) ?? 0), availableMb: n(o.availableMb) ?? -1, pressure: typeof o.pressure === 'string' ? o.pressure.slice(0, 20) : 'unknown' };
}

/** v6.8.8.9 s4 (0.2): LocAI Voice's helper start for a session (numbers and a code only). */
export type TaiVoiceStart = { ms: number; tries: 1 | 2 } | { skipped: 'replay-silent' | 'home-text-only' };
export interface TaiSessionV1 {
  version: typeof TAI_SESSION_VERSION;
  sessionId: string;
  mode: TaiSessionMode;
  /** Adapter-scoped voice choice; Apple and xAI voices are separate namespaces. */
  voice: { adapter: TaiSessionMode; id: string | null; label: string | null; resolvedId?:string|null;
    /** v6.8.6.3 Gate A (§3.2b): TIA's chosen voice is loading while a reply waits for it ("TIA's voice is warming up"),
     *  or the last reply stayed text-only because it was not ready in time. */
    warming?: { since: number } | null; held?: { at: number; reason: string } | null };
  state: TaiSessionState;
  /** Current adapter facts; permission and response intent are not capture/playback. */
  captureActive?: boolean;
  /** Transport exposure and actual capture are independent receipts. */
  connectedAt?: number;
  /** v6.8.8.9 s4 (0.2): how LocAI Voice's helper started for this session: its ms and tries (a second try when the first
   *  missed "ready"), or skipped because a silent conversation replay needs neither the helper nor the microphone. */
  voiceStart?: TaiVoiceStart;
  /** v6.8.8.9 s5 (0.1c): LocAI Voice ended during this conversation, said why, and was started again once. */
  voiceLost?: TaiVoiceLost;
  /** v6.8.8.9 s7 (V2): LocAI Voice's silences in this conversation that ended without a kill (the last 10). */
  voiceSilences?: TaiVoiceSilence[];
  /** v6.8.8.9 s6 (0.6): the local model's launch for this conversation: its profile and the launcher's room reading
   *  (available MB, macOS's pressure, her need; codes and numbers only), and the note shown when memory was tight. */
  localStart?: { profile: string; room: Record<string, unknown> | null; note: string | null };
  microphoneStartedAt?: number;
  playbackResponseId?: string | null;
  /** Local preference provenance only; raw owner text is never in session/telemetry. */
  behaviorHash?: string;
  /** v6.8.5.3 Gate C — a style chosen during a paid realtime session that cannot update instructions safely: it is
   *  PENDING for the next explicitly approved session (no silent reconnect, no bill, never reported as applied). */
  behaviorPendingHash?: string;
  /** v6.8.5.2 Gate D — the interruption policy LocAI Voice confirmed for this session (local voice options only). */
  interruptionPolicy?: TaiInterruptionPolicy;
  billing?: { provider:string;profileId:string;tier:'free'|'paid'|'unknown';costClass:'local-zero'|'paid'|'conditional-free'|'unknown';modality:'tokens'|'minute'|'none';entitlement:'unverified';pricingAsOf:string|null };
  economicRequestId?:string|null;
  providerUsage?: Array<{ at:number; responseId:string|null; raw:Record<string,unknown>; estimatedUsd:number|null; provenance:string }>;
  recovery?: { canResume:boolean; reason:string };
  /** Monotonic connection epoch. Events carrying an older epoch are stale and discarded. */
  epoch: number;
  inputFormat: TaiAudioFormat | null;
  outputFormat: TaiAudioFormat | null;
  startedAt: number;
  endedAt?: number;
  turns: TaiTurnV1[];
  /** The response currently allowed to produce audio; anything else is stale. */
  activeResponseId: string | null;
  spend: TaiSpendBasisV1;
  privacy: TaiPrivacyV1;
  error?: TaiSessionErrorV1;
  /** v6.8.8.6 session 5B R1: the conversation ended on its own (the quiet stretch), not by Ty and not by an error. */
  ended?: TaiSessionEnded;
  /** v6.8.8.8 s1 (B1): a conversation of the conversation replay (telemetry/replayGate.ts), sealed from Ty's own both ways. */
  replay?: true;
  /** Requested vs resolved provider model (Grok); null for local. v6.8.5.2: Gemini Live also records the session's
   *  model-card settings (`config`), fixed for the whole session. */
  model?: { requested: string; resolved: string | null; config?: TaiConfigReceiptV1 };
}

/** v6.8.8.6 session 5B R1: why a conversation ended on its own, and the line the stage shows. */
export interface TaiSessionEnded { at: number; why: 'quiet'; idleSec: number; line: string }
/** R1: her few words when the quiet stretch ends listening; the stage shows the same line. */
export function quietEndLine(idleSec: number): string {
  const m = Math.max(1, Math.round(idleSec / 60));
  // Session 6B (C5): the length in use for this session (Ty's setting), said in minutes; singular for 1.
  return `It's been quiet for ${m === 1 ? '1 minute' : `${m} minutes`}, so I've stopped listening.`;
}

/* ── Events: facts reported by adapters/controller. Every event carries the epoch it belongs to. ── */
export type TaiSessionEvent =
  | { type: 'session.requested'; epoch: number; mode: TaiSessionMode; at: number; egress: TaiPrivacyV1['egress'] }
  | { type: 'permission.result'; epoch: number; microphone: TaiPrivacyV1['microphone']; at: number }
  | { type: 'interruption.mark'; epoch: number; at: number; responseId: string; mark: TaiInterruptionMark }
  | { type: 'voice.policy'; epoch: number; at: number; policy: TaiInterruptionPolicy }
  | { type: 'session.connected'; epoch: number; at: number; inputFormat?: TaiAudioFormat; outputFormat?: TaiAudioFormat; model?: { requested: string; resolved: string | null; config?: TaiConfigReceiptV1 }; /** v6.8.8.9 s4 (0.2) */ voiceStart?: TaiVoiceStart }
  | { type:'voice.resolved'; epoch:number; at:number; requestedId:string|null; resolvedId:string|null; label:string|null }
  | { type:'voice.warming'; epoch:number; at:number; warming:boolean; held?: string }
  /** v6.8.8.9 s5 (0.1c) */
  | { type: 'voice.lost'; epoch: number; at: number; line: string; exit: TaiVoiceExit | null; restart: 'starting' | 'ready' | 'failed' }
  | { type: 'voice.silence'; epoch: number; at: number; silence: TaiVoiceSilence }
  /** v6.8.8.9 s6 (0.6) */
  | { type: 'local.start'; epoch: number; at: number; profile: string; room: Record<string, unknown> | null; note: string | null }
  | { type: 'response.speech-playback'; epoch: number; at: number; responseId: string; playback: TaiSpeechPlayback }
  | { type: 'mic.started'; epoch: number; at: number }
  /** v6.8.8.6 session 5B R1: `idle` LocAI Voice ended listening after the quiet stretch (`idleSec`), not on a clock from the start. */
  | { type: 'mic.stopped'; epoch: number; at: number; reason: 'stop' | 'timeout' | 'device-lost' | 'permission-revoked' | 'switch' | 'error' | 'idle'; idleSec?: number }
  | { type: 'user.speech-started'; epoch: number; at: number }
  | { type: 'user.partial'; epoch: number; at: number; turnId: string; text: string; source: TaiUtteranceSource; cumulative: true }
  /** v6.8.8.2 Gate F (F2): words shown as a partial turn were her own reply heard back; the partial leaves the screen. */
  | { type: 'user.partial-withdrawn'; epoch: number; at: number; turnId: string }
  /** v6.8.8.4 A3: a turn of Ty's joined to the one before it (the one rule, CONTINUATION_MS): it is no longer a turn of its own. */
  | { type: 'user.joined'; epoch: number; at: number; turnId: string; into: string }
  | { type: 'user.final'; epoch: number; at: number; turnId: string; text: string; source: TaiUtteranceSource; revision?: boolean; voiceTiming?: TaiVoiceTiming; origin?: TaiImageReceipt['origin']; nativeAmbientAuthorized?: boolean }
  | { type: 'user.typed'; epoch: number; at: number; turnId: string; text: string; /** v6.8.6.3 Stage 3 U.5: owner-chosen words, e.g. "from iPhone" (never a device id). */ from?: string; /** v6.9 s6 (B2): said into his iPhone: he may still go on with it */ spoken?: true }
  | { type: 'response.started'; epoch: number; at: number; responseId: string; source: TaiResponderSource; speechSource?: TaiAssistantTurnV1['speechSource']; model?: { requested: string; resolved: string | null } }
  | { type: 'response.local-receipt'; epoch: number; at: number; responseId: string; receipt: TaiLocalGenerationReceipt }
  | { type: 'response.route'; epoch: number; at: number; responseId: string; route: TaiTurnRoute }
  | { type: 'response.evidence'; epoch: number; at: number; responseId: string; receipts: string[]; recommendation?: import('../governor/protocol').AuditionResult }
  | { type: 'response.generated'; epoch: number; at: number; responseId: string; text: string; cumulative: boolean }
  | /** v6.8.8.10 s1 (A3): a piece of her thinking for this reply (shown folded, never spoken) */ { type: 'response.thought'; epoch: number; at: number; responseId: string; text: string }
  | { type: 'response.completed'; epoch: number; at: number; responseId: string; audible: boolean }
  | { type: 'playback.started'; epoch: number; at: number; responseId: string }
  /** v6.8.6.3 Gate S round 2 (CORR-01): a reply that was going to be spoken ended without any audio (every sentence held).
   *  Terminal: the text is what was delivered, nothing is reported heard, and the reply stops being active. */
  | { type: 'response.text-only'; epoch: number; at: number; responseId: string; reason: string }
  | { type: 'playback.progress'; epoch: number; at: number; responseId: string; heardText: string; heardMs: number; basis?: TaiHeardBasis }
  | { type: 'playback.ended'; epoch: number; at: number; responseId: string; heardText: string; heardMs: number; completed: boolean; basis?: TaiHeardBasis; stopLatencyMs?: number }
  | { type: 'interruption.detected'; epoch: number; at: number; cause: 'user-speech' | 'stop-control' | 'keyword' }
  | { type: 'response.cancelled'; epoch: number; at: number; responseId: string; remote: boolean }
  | { type:'session.economic';epoch:number;at:number;economicRequestId:string|null }
  | { type:'provider.usage'; epoch:number; at:number; responseId:string|null; raw:Record<string,unknown>; estimatedUsd:number|null; provenance:string }
  | { type:'session.recovery'; epoch:number; at:number; canResume:boolean; reason:string }
  | { type: 'spend.updated'; epoch: number; at: number; spend: TaiSpendBasisV1 }
  /** v6.8.8.14 s3 (0.2): what an ended conversation's error was about is over (`errorAt`: that one, no later one). */
  | { type: 'error.cleared'; epoch: number; at: number; errorAt: number }
  | { type: 'error'; epoch: number; at: number; reason: string; retryable: boolean; hint?: string; /** v6.8.8.9 s4 (0.2) */ code?: string; /** v6.8.8.9 s5 (0.1) */ exit?: TaiVoiceExit; /** 0.2 */ localStart?: TaiSessionErrorV1['localStart'] }
  | { type: 'recovering'; epoch: number; at: number; attempt: number }
  | { type: 'session.stopped'; epoch: number; at: number; reason: string; /** R1: why it ended, shown on the stage */ ended?: TaiSessionEnded };

export const NO_SPEND: TaiSpendBasisV1 = {
  kind: 'none', ratePerMinuteUsd: null, elapsedMs: 0, estimateUsd: null, confidence: 'local-zero',
  toolsEnabled: [], toolChargesUsd: null, source: 'No metered provider session', asOf: null, capMs: null,
};

export function newTaiSession(opts: { sessionId: string; mode: TaiSessionMode; at: number; epoch?: number; voice?: TaiSessionV1['voice']; /** B1 */ replay?: boolean }): TaiSessionV1 {
  return {
    ...(opts.replay ? { replay: true as const } : {}),
    version: TAI_SESSION_VERSION,
    sessionId: opts.sessionId,
    mode: opts.mode,
    voice: opts.voice ?? { adapter: opts.mode, id: null, label: null },
    state: 'idle',
    epoch: opts.epoch ?? 0,
    inputFormat: null,
    outputFormat: null,
    startedAt: opts.at,
    turns: [],
    activeResponseId: null,
    spend: { ...NO_SPEND, ...(opts.mode.startsWith('gemini-live-') ? {confidence:'unknown' as const,source:'Google Live billing unresolved; no session opened yet'} : {}), kind: opts.mode.startsWith('gemini-live-') ? 'gemini-live-tokens' : opts.mode === 'xai-realtime' ? 'xai-realtime-minute' : opts.mode === 'openai-live' ? 'openai-live-minute' : opts.mode === 'text' ? 'none' : 'local-zero' },
    privacy: { microphone: 'not-requested', egress: opts.mode.startsWith('gemini-live-') ? 'google-live' : opts.mode === 'xai-realtime' ? 'xai-realtime' : opts.mode === 'openai-live' ? 'openai-live' : 'none', rawAudioPersisted: false },
  };
}

const TERMINAL: TaiSessionState[] = ['stopped'];
/** Bound on retained turns; the oldest are dropped first. Raw audio is never retained. */
export const MAX_TURNS = 200;

function upsertAssistant(s: TaiSessionV1, responseId: string, change: (t: TaiAssistantTurnV1) => TaiAssistantTurnV1): TaiTurnV1[] {
  return s.turns.map(t => (t.role === 'assistant' && t.responseId === responseId ? change(t) : t));
}
function assistant(s: TaiSessionV1, responseId: string): TaiAssistantTurnV1 | undefined {
  return s.turns.find((t): t is TaiAssistantTurnV1 => t.role === 'assistant' && t.responseId === responseId);
}
const bounded = (turns: TaiTurnV1[]) => (turns.length > MAX_TURNS ? turns.slice(-MAX_TURNS) : turns);

/** Is this event from the current connection? Stale epochs never mutate a session. */
/** v6.8.8.14 s1: why a reply was not said here: his iPhone asked, and has it (`speechPlayback.held`, `textOnlyReason`). */
export const ON_HIS_PHONE = 'on-his-phone';
/** v6.8.8.14 s3 (0.2): the stream of what LocAI Voice says broke (the launcher started again, the Mac slept): over by itself (speechLost.ts). */
export const SPEECH_EVENTS_LOST = 'speech-events-lost';
/** v6.8.8.10 s1 (A3): the most of her thinking one reply keeps (the worker sends at most this much too). */
export const THOUGHT_MAX_CHARS = 4000;
export const isCurrentEpoch = (s: TaiSessionV1, e: TaiSessionEvent) => e.epoch === s.epoch;

/**
 * Pure reducer. Returns the SAME object when an event is ignored (stale, terminal, duplicate),
 * so callers can detect no-ops by identity.
 */
export function reduceTaiSession(s: TaiSessionV1, e: TaiSessionEvent): TaiSessionV1 {
  if (!isCurrentEpoch(s, e)) return s;
  if (e.type === 'error.cleared') return s.error?.at === e.errorAt && TERMINAL.includes(s.state) ? { ...s, error: undefined } : s;   // an ended conversation stays ended; only its bubble goes
  if (TERMINAL.includes(s.state)) return s;
  if(s.state==='error' && !['error','session.stopped','playback.ended','response.cancelled','response.text-only','spend.updated','session.recovery','session.economic','provider.usage'].includes(e.type))return s;
  switch (e.type) {
    case 'session.requested':
      return { ...s, mode: e.mode, state: e.mode === 'text' ? 'idle' : 'requesting-permission', captureActive: false, playbackResponseId: null, privacy: { ...s.privacy, egress: e.egress }, error: undefined };
    case 'permission.result':
      return {
        ...s,
        privacy: { ...s.privacy, microphone: e.microphone },
        ...(e.microphone !== 'granted' ? {captureActive:false} : {}),
        state: e.microphone === 'requested' && s.mode.startsWith('gemini-live-') ? 'requesting-permission' : e.microphone === 'granted' ? (s.state === 'requesting-permission' ? 'connecting' : s.state) : e.microphone === 'denied' || e.microphone === 'unavailable' || e.microphone === 'revoked' ? 'error' : s.state,
        ...(e.microphone === 'granted' ? {} : e.microphone === 'requested' ? {} : { error: { reason: `Microphone ${e.microphone}`, retryable: e.microphone !== 'unavailable', at: e.at, hint: 'Typed conversation still works without a microphone.' } }),
      };
    case 'session.connected':
      return { ...s, connectedAt: s.connectedAt ?? e.at, state: s.mode.startsWith('gemini-live-') && !s.captureActive ? 'connecting' : 'listening', inputFormat: e.inputFormat ?? s.inputFormat, outputFormat: e.outputFormat ?? s.outputFormat, model: e.model ?? s.model, error: undefined, ...(e.voiceStart ? { voiceStart: e.voiceStart } : {}) };
    case 'voice.resolved':
      if(e.requestedId!==s.voice.id)return s;
      return {...s,voice:{...s.voice,resolvedId:e.resolvedId,label:e.label}};
    case 'local.start':   // s6 (0.6): the room reading, kept for the export
      return { ...s, localStart: { profile: e.profile.slice(0, 60), room: e.room, note: e.note ? e.note.slice(0, 300) : null } };
    case 'voice.lost':   // 0.1c: the microphone is down until LocAI Voice is back; nothing else ends
      return { ...s, voiceLost: { at: e.at, line: e.line.slice(0, 200), exit: e.exit, restart: e.restart }, ...(e.restart === 'ready' ? {} : { captureActive: false, state: s.state === 'listening' || s.state === 'transcribing' ? 'idle' : s.state }) };
    case 'voice.silence':   // s7 (V2): kept for the export, nothing else changes
      return { ...s, voiceSilences: [...(s.voiceSilences ?? []), e.silence].slice(-10) };
    case 'voice.warming':
      return { ...s, voice: { ...s.voice, warming: e.warming ? { since: s.voice.warming?.since ?? e.at } : null, ...(e.held ? { held: { at: e.at, reason: e.held } } : e.warming ? {} : {}) } };
    case 'response.speech-playback':
      if (!assistant(s, e.responseId)) return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, speechPlayback: e.playback, updatedAt: e.at })) };
    case 'mic.started':
      return { ...s, captureActive: true, microphoneStartedAt: s.microphoneStartedAt ?? e.at, state: s.state === 'speaking' || s.state === 'responding' ? s.state : 'listening' };
    case 'mic.stopped':
      return { ...s, captureActive: false, state: e.reason === 'device-lost' || e.reason === 'permission-revoked' || e.reason === 'error' ? 'error' : s.state === 'listening' || s.state === 'transcribing' ? 'idle' : s.state,
        ...(e.reason === 'permission-revoked' ? { privacy: { ...s.privacy, microphone: 'revoked' } } : {}),
        ...(e.reason === 'device-lost' ? { error: { reason: 'Microphone disconnected', retryable: true, at: e.at } } : {}) };
    case 'user.speech-started':
      return { ...s, state: s.state === 'speaking' || s.state === 'responding' ? s.state : 'transcribing' };
    case 'user.partial': {
      const existing = s.turns.find(t => t.role === 'user' && t.id === e.turnId) as TaiUserTurnV1 | undefined;
      if (existing?.status === 'final') return s; // a late partial can never reopen a final transcript
      const turn: TaiUserTurnV1 = existing
        ? { ...existing, text: e.text, updatedAt: e.at, revisions: existing.revisions + 1 } // cumulative REPLACE
        : { id: e.turnId, role: 'user', source: e.source, recognizedOn: recognizedOn(e.source), text: e.text, status: 'partial', startedAt: e.at, updatedAt: e.at, revisions: 1 };
      return { ...s, state: s.state === 'speaking' || s.state === 'responding' ? s.state : 'transcribing', turns: bounded(existing ? s.turns.map(t => (t.id === e.turnId ? turn : t)) : [...s.turns, turn]) };
    }
    case 'user.joined': {   // v6.8.8.4 A3: its words are now part of the turn it continued (that turn's revision says so)
      if (!s.turns.some(t => t.role === 'user' && t.id === e.turnId)) return s;
      return { ...s, turns: s.turns.filter(t => !(t.role === 'user' && t.id === e.turnId)), ...(s.state === 'transcribing' ? { state: 'listening' as const } : {}) };
    }
    case 'user.partial-withdrawn': {   // v6.8.8.2 Gate F (F2): an echo's partial never stays on screen as his words
      const existing = s.turns.find(t => t.role === 'user' && t.id === e.turnId) as TaiUserTurnV1 | undefined;
      if (!existing || existing.status !== 'partial') return s;
      return { ...s, turns: s.turns.filter(t => t.id !== e.turnId), ...(s.state === 'transcribing' ? { state: 'listening' as const } : {}) };
    }
    case 'user.final': {
      const existing = s.turns.find(t => t.role === 'user' && t.id === e.turnId) as TaiUserTurnV1 | undefined;
      if (existing?.status === 'final') {
        // v6.8.5.3 Gate E reissue: LocAI Voice revised this same turn from the same audio (more words). One turn, updated.
        if (!e.revision) return s;
        const r = existing.transcriptionReceipt;
        const revised: TaiUserTurnV1 = { ...existing, text: e.text, updatedAt: e.at, revisions: existing.revisions + 1,
          ...(r ? { transcriptionReceipt: { ...r, finalChars: e.text.length, ...(e.voiceTiming ? { voiceTiming: { ...r.voiceTiming, ...e.voiceTiming } } : {}) } } : {}) };
        return { ...s, turns: s.turns.map(t => (t.id === e.turnId ? revised : t)) };
      }
      const turn: TaiUserTurnV1 = { ...(existing ?? { id: e.turnId, role: 'user', source: e.source, recognizedOn: recognizedOn(e.source), startedAt: e.at, revisions: 0 }), text: e.text, status: 'final', updatedAt: e.at, ...(e.source !== 'typed' ? {transcriptionReceipt:{source:e.source,...(e.origin ? { origin: e.origin } : {}), ...(e.nativeAmbientAuthorized === true ? { nativeAmbientAuthorized: true } : {}),partialChars:existing?.text.length??0,finalChars:e.text.length,partialRevisions:existing?.revisions??0,finalAt:e.at,shorterFinal:!!existing&&e.text.length<existing.text.length,...(e.voiceTiming?{voiceTiming:e.voiceTiming}:{})}} : {}) } as TaiUserTurnV1;
      return { ...s, state: 'deciding', turns: bounded(existing ? s.turns.map(t => (t.id === e.turnId ? turn : t)) : [...s.turns, turn]) };
    }
    case 'user.typed': {
      if (s.turns.some(t => t.id === e.turnId)) return s;
      const text = e.text.trim();
      if (!text) return s;
      const turn: TaiUserTurnV1 = { id: e.turnId, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: e.at, updatedAt: e.at, revisions: 0, ...(e.from ? { from: e.from.slice(0, 60) } : {}) };
      /* Text mode has no responder by construction: never show TIA "thinking" about a reply that cannot come. */
      return { ...s, state: s.mode === 'text' ? 'idle' : 'deciding', turns: bounded([...s.turns, turn]) };
    }
    case 'response.started': {
      if (assistant(s, e.responseId)) return s;
      const turn: TaiAssistantTurnV1 = { id: replyTurnIdOf(e.responseId), role: 'assistant', responseId: e.responseId, source: e.source, model: e.model, speechSource:e.speechSource, generatedText: '', heardText: '', heardMs: 0, delivery: 'generated', startedAt: e.at, updatedAt: e.at,
        ...(s.behaviorHash ? { behaviorHash: s.behaviorHash } : {}) };   // v6.8.5.3 Gate C: the style this reply was asked with
      return { ...s, state: 'responding', activeResponseId: e.responseId, turns: bounded([...s.turns, turn]) };
    }
    case 'response.local-receipt': {
      const a = assistant(s, e.responseId);
      // v6.8.6: MacGPT's local fallback is Qwen, so its receipts (and a look's image marker) are kept too.
      if (!a || (a.source !== 'qwen-local' && a.source !== 'qwen-apple' && a.source !== 'macgpt')) return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, generationReceipt: e.receipt, updatedAt: e.at })) };
    }
    case 'response.route': {
      const a = assistant(s, e.responseId);
      if (!a) return s;
      /* v6.8.6.5 Gate 4c: what the host read for this reply, plus, when a LOCAL model answered (it saw the conversation), every
         restriction earlier in the conversation. A cloud lane only ever receives the cloud-safe history, so it inherits none. */
      const at = s.turns.findIndex(t => t.role === 'assistant' && t.responseId === e.responseId);
      const answeredBy = e.route.answeredBy ?? a.route?.answeredBy;
      const inherited = answeredBy === 'cloud' ? [] : s.turns.slice(0, Math.max(0, at)).flatMap(t => [...(t.restrictedSources ?? []), ...(t.mailDerived ? ['mail' as const] : [])]);
      const restricted = [...new Set([...(a.restrictedSources ?? []), ...(e.route.restrictedSources ?? []), ...(e.route.mailDerived ? ['mail' as const] : []), ...inherited])];
      // v6.8.8.7 s3 (L2.1): the paid brain's sources this reply carries, from its route (lineage is applied when it is packed).
      // U2: a reply the paid model wrote says, in the session's privacy, that deep turns went to its provider.
      const paidEgress = e.route.paidSpend?.provider && (s.privacy.egress === 'none' || s.privacy.egress.startsWith('paid-')) ? PAID_EGRESS[e.route.paidSpend.provider] : null;
      if (paidEgress && paidEgress !== s.privacy.egress) s = { ...s, privacy: { ...s.privacy, egress: paidEgress } };
      return { ...s, turns: upsertAssistant(s, e.responseId, t => { const paid = [...new Set([...(t.paidSources ?? []), ...paidSourcesOfRoute({ ...t.route, ...e.route })])];
        // v6.8.8.7 s5 (F9): LocAI's marks on one turn add up (a lead before her words and a line after them).
        const host = t.route?.host && e.route.host ? { host: { ...t.route.host, ...e.route.host } } : {};
        return { ...t, route: inBrainTerms({ ...t.route, ...e.route, ...host }, s.mode), ...(e.route.answeredModel ? { model: e.route.answeredModel } : {}), ...(e.route.mailDerived || t.mailDerived ? { mailDerived: true } : {}), ...(restricted.length ? { restrictedSources: restricted } : {}), ...(paid.length ? { paidSources: paid } : {}), updatedAt: e.at }; }) };
    }
    case 'response.evidence': {
      const a = assistant(s, e.responseId);
      if (!a || e.responseId !== s.activeResponseId || (a.source !== 'qwen-local' && a.source !== 'qwen-apple' && a.source !== 'macgpt')) return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, evidenceReceipts: e.receipts, governorRecommendation: e.recommendation, updatedAt: e.at })) };
    }
    case 'response.generated': {
      const a = assistant(s, e.responseId);
      if (!a || e.responseId !== s.activeResponseId || a.delivery === 'cancelled' || a.delivery === 'interrupted') return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, generatedText: e.cumulative ? e.text : t.generatedText + e.text, updatedAt: e.at })) };
    }
    case 'response.thought': {
      // A3: kept apart from generatedText and heardText; bounded; a cancelled reply keeps what it had.
      const a = assistant(s, e.responseId);
      if (!a || !e.text) return s;
      const had = a.thoughtText ?? '';
      if (had.length >= THOUGHT_MAX_CHARS) return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, thoughtText: (had + e.text).slice(0, THOUGHT_MAX_CHARS), thoughtAtChars: t.generatedText.length, updatedAt: e.at })) };
    }
    case 'response.completed': {
      const a = assistant(s, e.responseId);
      if (!a || a.delivery === 'cancelled' || a.delivery === 'interrupted') return s;
      if (e.audible) return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, delivery: t.delivery === 'generated' ? 'queued' : t.delivery, textCompletedAt: t.textCompletedAt ?? e.at, updatedAt: e.at })) };
      /* Text-only delivery: what was shown is what was "heard". */
      return { ...s, state: s.activeResponseId === e.responseId || !s.activeResponseId ? 'listening' : s.state, activeResponseId: s.activeResponseId === e.responseId ? null : s.activeResponseId,
        playbackResponseId: s.playbackResponseId === e.responseId ? null : s.playbackResponseId,
        turns: upsertAssistant(s, e.responseId, t => ({ ...t, delivery: 'text-only', heardText: t.generatedText, heardBasis: 'text-shown', textCompletedAt: t.textCompletedAt ?? e.at, updatedAt: e.at })) };
    }
    case 'response.text-only': {
      const a = assistant(s, e.responseId);
      // Only a reply that never started playing: one that played ends through playback.ended; a terminal one stays as it is.
      // v6.8.8.9 s5 (0.1c): a reply whose voice was lost mid-way is shown whole as text (what was heard stays in heardMs).
      if (!a || (a.delivery !== 'generated' && a.delivery !== 'queued' && !(a.delivery === 'playing' && e.reason === 'voice-lost'))) return s;
      const active = s.activeResponseId === e.responseId;
      return { ...s, activeResponseId: active ? null : s.activeResponseId,
        playbackResponseId: s.playbackResponseId === e.responseId ? null : s.playbackResponseId,
        state: (active || s.activeResponseId === null) && (s.state === 'responding' || s.state === 'speaking' || s.state === 'deciding') ? 'listening' : s.state,
        // v6.8.8.6 session 3 (C3): the turn's route records why nothing was heard.
        turns: upsertAssistant(s, e.responseId, t => ({ ...t, delivery: 'text-only', heardText: t.generatedText, heardMs: e.reason === 'voice-lost' ? t.heardMs : 0, heardBasis: 'text-shown', textOnlyReason: e.reason.slice(0, 80), ...(t.route ? { route: { ...t.route, silent: e.reason.slice(0, 80) } } : {}), updatedAt: e.at })) };
    }
    case 'playback.started': {
      const a = assistant(s, e.responseId);
      if (!a || e.responseId !== s.activeResponseId || a.delivery === 'cancelled' || a.delivery === 'interrupted') return s;
      return { ...s, state: 'speaking', playbackResponseId: e.responseId, turns: upsertAssistant(s, e.responseId, t => ({ ...t, delivery: 'playing', playbackStartedAt: t.playbackStartedAt ?? e.at, updatedAt: e.at })) };
    }
    case 'playback.progress': {
      const a = assistant(s, e.responseId);
      if (!a || a.delivery !== 'playing') return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, heardText: e.heardText, heardMs: Math.max(t.heardMs, e.heardMs), heardBasis: e.basis ?? t.heardBasis, updatedAt: e.at })) };
    }
    case 'playback.ended': {
      const a = assistant(s, e.responseId);
      if (!a || a.delivery === 'heard' || a.delivery === 'cancelled') return s;
      const interrupted = a.delivery === 'interrupted' || !e.completed;
      return { ...s,
        playbackResponseId: s.playbackResponseId === e.responseId ? null : s.playbackResponseId,
        state: s.activeResponseId === e.responseId || s.activeResponseId === null ? 'listening' : s.state,
        activeResponseId: s.activeResponseId === e.responseId ? null : s.activeResponseId,
        turns: upsertAssistant(s, e.responseId, t => ({ ...t, delivery: interrupted ? 'interrupted' : 'heard', heardText: e.heardText, heardMs: Math.max(t.heardMs, e.heardMs), heardBasis: e.basis ?? t.heardBasis, ...(e.stopLatencyMs != null ? { stopLatencyMs: e.stopLatencyMs } : {}), updatedAt: e.at })) };
    }
    case 'interruption.mark': {
      const a = assistant(s, e.responseId);
      if (!a) return s;
      return { ...s, turns: upsertAssistant(s, e.responseId, t => ({ ...t, interruptions: [...(t.interruptions ?? []), { ...e.mark }].slice(-32), updatedAt: e.at })) };
    }
    case 'voice.policy': return s.interruptionPolicy === e.policy ? s : { ...s, interruptionPolicy: e.policy };
    case 'interruption.detected': {
      const id = s.activeResponseId;
      if (!id) return s; // nothing playing: idempotent no-op
      return { ...s, state: 'interrupted', activeResponseId: null,
        turns: upsertAssistant(s, id, t => (t.delivery === 'heard' || t.delivery === 'text-only' ? t : { ...t, delivery: 'interrupted', endedBy: t.endedBy ?? (e.cause === 'stop-control' ? 'interrupt-control' : 'barge-in'), updatedAt: e.at })) };
    }
    case 'response.cancelled': {
      const a = assistant(s, e.responseId);
      if (!a || a.cancelledRemotely === true || (!e.remote && (a.delivery === 'interrupted' || a.delivery === 'cancelled'))) return s;
      return { ...s, activeResponseId: s.activeResponseId === e.responseId ? null : s.activeResponseId,
        playbackResponseId: s.playbackResponseId === e.responseId ? null : s.playbackResponseId,
        state: s.activeResponseId === e.responseId && (s.state === 'responding' || s.state === 'speaking') ? 'listening' : s.state,
        turns: upsertAssistant(s, e.responseId, t => ({ ...t, delivery: t.delivery === 'interrupted' ? 'interrupted' : t.delivery === 'heard' ? 'heard' : 'cancelled', cancelledRemotely: e.remote || t.cancelledRemotely, updatedAt: e.at })) };
    }
    case 'session.economic':
      return {...s,economicRequestId:e.economicRequestId};
    case 'provider.usage':
      return { ...s, providerUsage:[...(s.providerUsage??[]),{at:e.at,responseId:e.responseId,raw:e.raw,estimatedUsd:e.estimatedUsd,provenance:e.provenance}].slice(-200) };
    case 'session.recovery':
      return { ...s, recovery:{canResume:e.canResume,reason:e.reason} };
    case 'spend.updated':
      return { ...s, spend: { ...e.spend } };
    case 'error':
      return { ...s, state: 'error', captureActive: false, playbackResponseId: null, activeResponseId:null,
        turns:s.turns.map(t=>t.role==='assistant'&&['generated','queued','playing'].includes(t.delivery)?{...t,delivery:t.delivery==='playing'?'interrupted':'cancelled',endedBy:t.endedBy??'error',updatedAt:e.at}:t), error: { reason: e.reason, retryable: e.retryable, at: e.at, hint: e.hint, ...(e.code ? { code: e.code } : {}), ...(e.exit ? { exit: e.exit } : {}), ...(e.localStart ? { localStart: e.localStart } : {}) } };
    case 'recovering':
      return { ...s, state: 'recovering' };
    case 'session.stopped':
      return { ...s, state: 'stopped', captureActive: false, playbackResponseId: null, endedAt: e.at, activeResponseId: null, ...(e.ended ? { ended: e.ended } : {}),
        turns: s.turns.map(t => (t.role === 'assistant' && (t.delivery === 'playing' || t.delivery === 'queued' || t.delivery === 'generated') ? { ...t, delivery: t.delivery === 'playing' ? 'interrupted' : 'cancelled', endedBy: t.endedBy ?? 'session-stopped', updatedAt: e.at } : t)) };
  }
}

function recognizedOn(source: TaiUtteranceSource): TaiUserTurnV1['recognizedOn'] {
  return source === 'apple-transcribed' || source === 'fixture-transcribed' ? 'on-device' : source === 'xai-transcribed' || source === 'gemini-transcribed' || source === 'openai-transcribed' ? 'remote-provider' : 'none';
}

/** Presentation bridge: map a conversational state to the TAI orb's posture. Pure; no authority. */
export type TaiPosture = 'rest' | 'listening' | 'thinking' | 'speaking' | 'interrupted' | 'error';
export function postureFor(state: TaiSessionState): TaiPosture {
  switch (state) {
    case 'listening': case 'transcribing': case 'requesting-permission': case 'connecting': return 'listening';
    case 'deciding': case 'responding': case 'recovering': return 'thinking';
    case 'speaking': return 'speaking';
    case 'interrupted': return 'interrupted';
    case 'error': return 'error';
    default: return 'rest';
  }
}

export const HEARD_BASIS_LABEL: Record<TaiHeardBasis, string> = {
  'synthesizer-reported-range': 'synthesizer-reported range',
  'played-to-completion': 'scheduler reported played to completion',
  'proportional-estimate': 'heard portion estimated',
  'text-shown': 'text shown',
};
/** v6.8.5 — how an unfinished reply ended, in the owner's words. Ending the session is never called a barge-in. */
export const ENDED_BY_LABEL: Record<TaiEndedBy | 'unknown', string> = {
  'barge-in': 'interrupted when you spoke', 'interrupt-control': 'stopped with the interrupt control',
  'session-stopped': 'cut off when the session was stopped', error: 'cut off by an error', unknown: 'interrupted',
};
/** v6.8.6 — where a cloud lane turn's text went and what it carried. Never "local" or "on-device". */
export const CLOUD_DESTINATION_COPY = { 'apple-private-cloud-compute': 'Apple Private Cloud Compute', 'openai-via-apple': 'OpenAI via Apple’s ChatGPT integration', 'owner-shortcut': 'Your shortcut' } as const;
export function cloudChip(c: TaiCloudRoute): string {
  const where = c.destination ? CLOUD_DESTINATION_COPY[c.destination] : c.shortcut;
  const secs = (ms?: number) => (ms != null ? `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s` : '');
  if (c.lane === 'shortcut') return c.state === 'running' ? `Running ${c.shortcut} · ${secs(c.elapsedMs) || '0 s'}` : c.state === 'answered' ? `Ran ${c.shortcut} · ${secs(c.ms)}` : `${c.shortcut} failed${c.reason ? ` · ${c.reason}` : ''}`;
  const carried = c.lane === 'macgpt'
    ? (c.memoryIncluded || c.sensoryIncluded ? `shared ${[c.memoryIncluded ? 'memory' : '', c.sensoryIncluded ? 'what TIA saw' : ''].filter(Boolean).join(' and ')}` : 'memory and what TIA saw not shared')
    : `${c.memoryIncluded ? 'memory included' : 'no memory'}${c.sensoryIncluded ? ' · what TIA saw included' : ''}`;
  if (c.state === 'running') return `${c.lane === 'macgpt' ? 'Asking MacGPT' : 'Thinking in Apple’s cloud'} · ${secs(c.elapsedMs) || '0 s'} · ${where}`;
  if (c.state === 'answered') return `${where} · ${secs(c.ms)} · ${carried} · $0 to LocAI`;
  return `${c.reason ?? (c.lane === 'macgpt' ? 'MacGPT unavailable' : 'Apple Cloud unavailable')}${c.state === 'cancelled' ? ' (cancelled)' : ''} → answered on this Mac`;
}

/** v6.8.5 — the per-turn chip: "Apple routed in 140 ms → Qwen", "Apple answered · first word 0.6 s". */
export function routeChip(route: TaiTurnRoute | undefined): string {
  if (!route) return '';
  if (route.cloud) return cloudChip(route.cloud);
  /* v6.8.8.8 s8 (Gate X3). Cause (Ty's first spoken run, 12-12): a turn the on-device read took (tier apple-model,
     answeredBy none, macCommand.by 'command-read') was said as "Apple routed in ? → the deep brain", though no deep brain was
     asked. A turn LocAI did says who read it, as the Turns tab does (brains/deepBrainNames.ts whoReadLabel). */
  const who = whoReadLabel({ route: route as Parameters<typeof whoReadLabel>[0]['route'] });
  if (who) return who;
  const s = (ms: number | null | undefined) => (ms == null ? null : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
  const first = s(route.apple?.ttftMs);
  if (route.answeredBy === 'apple') return `${route.tier === 'apple-model' && route.routeMs != null ? `Apple routed in ${s(route.routeMs)} · answered` : 'Apple answered'}${first ? ` · first word ${first}` : ''}`;
  // v6.8.8.2 Gate F (F4): the deep seat by the brain that sat in it (brains/deepBrainNames.ts), never "Qwen" for the private cloud.
  const deep = deepLabelOf(route) ?? 'the deep brain';   // v6.8.8.4 B3: no seat recorded, no brain named
  if (route.answeredBy === 'apple-then-qwen') return `Apple declined → ${deep}`;
  if (route.tier === 'apple-model') return `Apple routed in ${s(route.routeMs) ?? '?'} → ${deep}`;
  if (route.tier === 'keyword-fallback') return `Keyword fallback → ${deep}`;
  if (route.tier === 'rules') return `Rules → ${route.answeredBy === 'qwen' ? deep : route.answeredBy}`;
  return '';
}
/** X3: a turn the on-device read took and LocAI did, which no deep brain saw: its line names no mode (not "private cloud").
 *  Pure. */
export function readOnThisMac(route: TaiTurnRoute | undefined): boolean {
  return route?.answeredBy === 'none' && (route as { macCommand?: { by?: unknown } | null }).macCommand?.by === 'command-read';
}
/** Human-readable conversation transcript; heard vs generated stays distinct. */
/** v6.8.6.6 final corrective: WHO SPOKE a reply, from the playback report LocAI Voice gave for that reply (which engine produced the audio
 *  and, for an Apple fallback, why), never from the transport. `speechSource: 'apple-native'` only names the speech path; the engine
 *  behind it can be Pocket or Qwen, and Apple only when the receipts say so. With no report yet, it says that instead of guessing. */
export function speechLabel(t: Pick<TaiAssistantTurnV1, 'speechPlayback'>): string {
  const p = t.speechPlayback;
  if (!p?.spokenBy) return 'Apple speech path · engine not yet reported';
  switch (p.spokenBy) {
    case 'pocket': return p.spokenVoice ? `spoken by ${p.spokenVoice}` : 'spoken by Kyutai Pocket TTS';
    case 'qwen': return p.spokenVoice ? `spoken by ${p.spokenVoice}` : 'spoken by Qwen3-TTS';
    case 'apple': return 'Apple speech';
    case 'apple-fallback': return `Apple speech (fallback: ${p.appleFallback?.reason ?? 'reason not reported'})`;
    case 'apple-unannounced': return 'Apple speech (no fallback was reported)';
    case 'mixed': return `mixed voices${p.appleFallback ? ` (Apple fallback: ${p.appleFallback.reason})` : ''}`;
    case 'none': return 'no audio heard';
    default: return 'speech engine not reported';
  }
}
/** v6.8.6.3 Stage 3 U.5: `label` is what a reader sees ("You · from iPhone" for a remote turn; the owner's own device
 *  label, never an id). `who` stays the plain speaker for styling and existing consumers. */
/** One transcript row. `folded`: the notes of replies she began and dropped before any sound, shown on demand on the
 *  reply that followed (v6.8.8.6 session 4B). */
export type TranscriptLine = { id: string; who: 'You' | 'TAI'; label: string; text: string; note: string; folded?: string[] };
/* v6.8.8.6 session 4B (Ty's screenshot, 12-06): a reply she began and dropped before any sound of it was heard (interrupted
   or cancelled, nothing reported heard) showed as a row of its own, "TIA …" with its note, between his turn and the reply
   that answered it. Such a row is folded into the reply that follows it (when the next turn is hers): the row goes, and
   its note stays on that reply, shown on demand. A dropped start with no reply after it keeps its row. Pure. */
export function transcriptLines(s: TaiSessionV1): TranscriptLine[] {
  const raw = transcriptRows(s), out: TranscriptLine[] = [];
  let carry: string[] = [];
  s.turns.forEach((t, i) => {
    const line = raw[i], next = s.turns[i + 1];
    const dropped = t.role === 'assistant' && (t.delivery === 'interrupted' || t.delivery === 'cancelled') && !(t.heardText ?? '').trim();
    if (dropped && next?.role === 'assistant') { carry.push(line.note); return; }
    out.push(carry.length && t.role === 'assistant' ? { ...line, folded: carry } : line);
    if (t.role === 'assistant') carry = [];
  });
  return out;
}
function transcriptRows(s: TaiSessionV1): TranscriptLine[] {
  return s.turns.map(t => t.role === 'user'
    ? { id: t.id, who: 'You' as const, label: t.from ? `You · ${t.from}` : 'You', text: t.text, note: `${t.source === 'typed' ? 'typed' : t.recognizedOn === 'on-device' ? 'heard on this Mac' : t.source === 'gemini-transcribed' ? 'transcribed by Google' : t.source === 'openai-transcribed' ? 'transcribed by OpenAI' : 'transcribed by xAI'}${t.status === 'partial' ? s.state === 'stopped' || s.state === 'error' ? ' · partial recognition, not confirmed' : ' · listening…' : ''}` }
    : { id: t.id, who: 'TAI' as const, label: 'TIA', text: t.delivery === 'interrupted' || t.delivery === 'cancelled' ? t.heardText : t.heardText || t.generatedText,
        note: `${t.delivery === 'interrupted' ? `${ENDED_BY_LABEL[t.endedBy ?? 'unknown']} · ${t.heardText ? 'only the reported-heard part is shown' : 'nothing reported heard'}` : t.delivery === 'cancelled' ? 'cancelled before playback' : t.delivery === 'playing' ? 'speaking…' : t.delivery === 'heard' ? 'spoken' : t.delivery === 'text-only' ? (t.textOnlyReason === ON_HIS_PHONE ? 'shown · answered on iPhone' : t.textOnlyReason ? 'shown · text only, voice not ready' : 'shown') : 'generated, not yet played'}${t.source === 'gemini-live' ? ` · ${t.model?.resolved ?? t.model?.requested ?? 'Gemini Live'} · Google native speech` : t.source === 'openai-live' ? ` · ${t.model?.resolved ?? t.model?.requested ?? 'GPT Live'} · OpenAI native speech` : t.source === 'fixture' ? ' · fixture dialogue' : t.source === 'qwen-local' ? ` · ${localLabelOf(t.model?.requested) ?? seatedLocalModel().label} on this Mac · ${t.speechSource==='none'?'text only':speechLabel(t)}` : t.route?.answeredBy === 'cloud' && t.route.cloud?.state === 'answered' ? ` · ${speechLabel(t)}` : t.source === 'apple-intelligence' ? ` · Apple Intelligence on this Mac · ${speechLabel(t)}` : t.source === 'qwen-apple' ? (readOnThisMac(t.route) ? ` · ${speechLabel(t)}` : (m => ` · ${m.name}${m.onThisMac ? ' on this Mac' : ''} · ${speechLabel(t)}`)(turnModeName(t, s))) : t.source === 'macgpt' ? ` · ${speechLabel(t)}` : ''}${t.heardBasis && t.heardBasis !== 'text-shown' ? ` · ${HEARD_BASIS_LABEL[t.heardBasis]}` : ''}${routeChip(t.route) ? ` · ${routeChip(t.route)}` : ''}${interruptionChip(t.interruptions)}` });
}

/** v6.8.5.2 Gate D — one short note for what other speech did to a reply (nothing when none happened). */
function interruptionChip(marks: TaiInterruptionMark[] | undefined): string {
  if (!marks?.length) return '';
  const last = [...marks].reverse().find(m => m.kind !== 'candidate' && m.kind !== 'soft-pause');
  const held = last?.ms != null ? ` ${(last.ms / 1000).toFixed(1)} s` : '';
  return last?.kind === 'resumed' ? ` · paused${held} for other speech, then resumed` : last?.kind === 'new-turn' ? ' · paused for speech that turned out to be for TIA'
    : last?.kind === 'hard-stop' ? ' · paused for other speech; stopped when it went on too long' : last?.kind === 'reply-ended' ? ' · paused for other speech at the end of the reply'
    : last?.kind === 'stopped' ? ' · paused for other speech, then stopped' : ' · pausing for other speech';
}

/** Voice discovery status is presentation evidence, never session/capture authority. */
export type TaiVoiceDiscovery = { state: 'loading' } | { state: 'ready' } | { state: 'error'; reason: string };

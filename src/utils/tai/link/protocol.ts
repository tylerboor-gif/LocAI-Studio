// ── link/protocol.ts (v6.8.8.13 session 4, Gate A1) — TIA Link's messages as TypeScript ──
//
// The contract is contracts/tia-link/schema.json; every message is checked by its one reader (scripts/remote/tia-link-protocol.mjs), here as
// in the launcher. These types say the same thing to the compiler. `EventBodies` and `IntentBodies` name exactly the contract's messages:
// tests/live-session/v68813-s4-desktop-link.ts holds the two lists equal.
import { LINK, readEvent, readIntent, type ClientEnvelope, type HomeEnvelope } from '../../../../scripts/remote/tia-link-protocol.mjs';
import type { Need } from '../../needsTy';
import type { ReviewCard } from '../../hubReviewCard';

export { LINK, EVENTS, INTENTS, PAIR_WORDS, canonicalJson, commonVersion, parseMessage, proofText, requestText, approveText, passkeyText, approvalRecord, pairText, wordsOf, readBody, readEvent, readIntent } from '../../../../scripts/remote/tia-link-protocol.mjs';
export type { ClientEnvelope, HomeEnvelope, ApprovalFields } from '../../../../scripts/remote/tia-link-protocol.mjs';

/** Where her mind was when it happened. */
export type Where = 'window' | 'home';
export type TabCapability = 'generate' | 'interact' | 'roundtable' | 'gallery' | 'hub-review';
export type AckCode = 'mac-only-loosen' | 'unknown-control' | 'mac-only' | 'spend-cap' | 'zero-egress' | 'tab-not-awake' | 'tia-not-available' | 'busy' | 'not-in-this-build' | 'not-that-reply' | 'already-settled' | 'gone' | 'stale' | 'bad-signature' | 'bad-challenge' | 'interrupted' | 'invalid' | 'not-found' | 'rate' | 'refused' | 'failed' | /** v6.8.8.14 s2 */ 'locked' | 'hard-stop' | 'no-price' | 'no-key' | 'retired';
type Fields = Record<string, unknown>;

export interface LinkTurn { id: string; role: 'user' | 'assistant'; text: string; at: number; where: Where; sessionId?: string | null; responseId?: string; from?: string; done?: boolean; cancelled?: boolean; label?: string; spentUsd?: number | null }
export interface LinkApproval { requestId: string; capabilityId: string; arguments: Fields; terms?: Fields | null; page?: Fields | null; control?: Fields | null; shown: string; /** v6.9 s5: the phone it was asked for on */ device?: string; tier: 'ordinary' | 'send' | 'delete' | 'spend' | 'unknown' | /** v6.9 s5: a booking's step, answered with Face ID */ 'booking'; macOnly: boolean; at: number; expiresAt: number; from?: string; needId?: string }
/** v6.9 s7 (0.2): what a booking of hers waits for, from the launcher's own record: which details, by LocAI's words for them, on which site and page. Never a page's or a model's words. */
export type BookingDetailKey = 'inTime' | 'outTime' | 'lot' | 'plate' | 'name' | 'email' | 'phone';
export interface LinkBookingDetail { bookingId: string; site: string; /** what it is for, as the errand is called */ for?: string; /** the page's host */ page?: string; /** when she asked */ at: number; /** what he gave last could not be read */ unread?: boolean; needs: Array<{ key: BookingDetailKey; label: string }> }
export interface ChromeStatus { awake: boolean; capabilities: TabCapability[]; at?: number; why?: string }
export interface Floor { holder: 'mac' | 'phone'; device?: string }
export interface LinkNotice { id: string; text: string; at: number; kind?: string; needId?: string }
export interface LinkBrains { chosen: { id: string; name: string; paid: boolean; settings?: Fields; /** v6.8.8.13 s5: this phone's own choice, for its own messages only */ yours?: boolean }; /** v6.8.8.14 s1: beside a phone's own choice, who answers at the Mac */ mac?: { id: string; name: string; paid: boolean }; /** v6.8.8.13 s5: her card on the Mac has no deep brain to change (Apple alone, a cloud voice), so no phone's choice applies */ fixed?: boolean; /** v6.8.8.14 s2 (B2): where a picture he shows her goes now, in words, and whether it can */ sees?: { to: string; ready: boolean; why?: string; model?: string }; list: Array<{ id: string; name: string; kind?: string; tint?: string; paid?: boolean; /** where a picture would go if this one answered */ sees?: { to: string; ready: boolean; why?: string; model?: string } }> }
export interface LinkControls { zeroEgress: boolean; switches: Array<{ id: string; label: string; on: boolean; group?: string }> }
/** `kind`: `yours` (his list), `hers`, `suggestion`, `idea`, or a board note's own kind. `counts` (v6.9 S1, Gate B): how many there are of each part, all of
 *  them, though only the first of each are listed (standing/todayTruth.ts). */
export interface LinkToday { items: Array<{ id: string; kind: string; line: string; at?: number }>; counts?: import('../standing/todayTruth').TodayCounts }

/** One picture or clip of LocAI's Gallery, small. */
export interface LinkPicture { id: string; thumb?: string; /** width over height */ ratio?: number; seconds?: number }

/** v6.9 S2 (B2): one seat's turn at a Roundtable, over. `turnIndex` counts the turns of one answer from 0; `text` is left out where it was streamed; `line`: why it was
 *  skipped or failed. */
export interface LinkTableTurn { turnIndex?: number; speaker: string; label?: string; model?: string; text?: string; status: 'completed' | 'failed' | 'skipped'; line?: string; spentUsd?: number | null }

export interface EventBodies {
  challenge: { nonce: string; expiresAt: number };
  welcome: { protocol: number; home: { version: string; epoch: string }; features: string[]; resume: 'delta' | 'snapshot'; device?: string; pingEveryMs?: number; pongWithinMs?: number; /** v6.8.8.14 s2: what became of the makes and asks this phone named in its hello */ works?: Array<{ id: string; state: 'running' | 'ended' | 'unknown'; type?: 'make.done' | 'ask.done'; body?: Fields }> };
  upgrade: { who: 'client' | 'home'; losing: string[]; min?: number; max?: number };
  snapshot: { turns: LinkTurn[]; needs: Need[]; approvals: LinkApproval[]; notices?: LinkNotice[]; /** v6.9 s7 (0.2), to a phone */ details?: LinkBookingDetail[]; chrome: ChromeStatus; floor: Floor; composer?: string | null; state: Fields };
  visual: { state: string; activity?: string | null };
  /** v6.9 s7 (B2): what she is doing for the turn she has not begun to answer, in LocAI's words; null: nothing, or her words have begun. `voice` and `cue` are for the launcher alone: a line of hers
   *  for a phone that hears nothing yet (remote/link-speech.mjs). */
  'mind.working': { label: string | null; doing?: string; turnId?: string; responseId?: string; asked?: string; voice?: string; cue?: string };
  'turn.user': { turnId: string; sessionId?: string | null; text: string; source?: string; from?: string; /** v6.8.8.14 s1: the phone's message this turn is (its `say` answer's `turn`, or `voice.heard`'s) */ asked?: string; where: Where; startedAt?: number };
  /** v6.8.8.14 s1, to the phone that asked: its message got no answer, and why. */
  'turn.failed': { asked: string; reason: string; cancelled?: boolean };
  'response.started': { responseId: string; turnId?: string; sessionId?: string | null; where: Where; startedAt?: number };
  'response.delta': { responseId: string; text: string; replace?: boolean };
  'response.thought': { responseId: string; text: string; replace?: boolean };
  'response.route': { responseId: string; label: string; onThisMac?: boolean; brain?: string; model?: string };
  /** v6.8.8.14 s1: only for a phone's own message. `text` is cleaned for speech; `voice`: hers now. */
  'response.sentence': { responseId: string; index: number; text: string; voice?: string; last?: boolean };
  'response.completed': { responseId: string; text: string; spentUsd?: number | null };
  'response.cancelled': { responseId: string; reason?: string; text?: string };
  floor: Floor;
  'approval.asked': LinkApproval;
  'approval.settled': { requestId: string; outcome: 'approved' | 'declined' | 'expired' | 'gone'; by?: string };
  /** v6.9 s5: how a booking's step went after his yes, in her words, from the booking's record. */
  'approval.result': { requestId: string; state: string; line: string };
  /** v6.9 s7 (0.2): every booking that waits for a detail of his now, whole each time. */
  'booking.details': { details: LinkBookingDetail[] };
  today: LinkToday;
  errand: { errands: Array<{ id: string; line: string; state?: string }> };
  memory: { count: number; changedAt?: number | null };
  sleep: { at: number | null; changes?: Fields[] };
  brains: LinkBrains;
  controls: LinkControls;
  notice: LinkNotice;
  needs: { needs: Need[] };
  'needs.cleared': { ids: string[] };
  composer: { contract: string; schema: string } & Fields;
  review: { cards: ReviewCard[] };
  'make.progress': { makeId: string; line?: string; percent?: number };
  /** `pictures`: what was made, as small copies; the originals are in LocAI's Gallery by these ids. */
  'make.done': { makeId: string; ok: boolean; line?: string; spentUsd?: number | null; stopped?: boolean; pictures?: LinkPicture[] };
  /** v6.8.8.14 s2 (B1): an answer of Interact's for a phone's `ask`, as it grows, and its end. */
  'ask.delta': { askId: string; text: string; replace?: boolean; /** something he should know while they answer: they are past his target */ line?: string; /** v6.9 S2 (B2): whose words these are, in an answer of several; none of it: Interact's one answer */ turnIndex?: number; speaker?: string; label?: string; model?: string; /** that seat is done */ ended?: LinkTableTurn };
  'ask.done': { askId: string; ok: boolean; text: string; line?: string; label?: string; stopped?: boolean; spentUsd?: number | null; conversation?: string; /** v6.9 S2 (B2): every seat's turn of a Roundtable's answer, whole */ turns?: LinkTableTurn[] };
  'voice.go': { sampleRate: number; channels: number; maxChunkBytes: number; timeoutMs: number; input?: string };
  'voice.busy': { owner: string; input: string; why?: string; code?: string };
  /** v6.8.8.14 s1: his words as her ears on the Mac have them. `final`: they became the message `turn`, or `why` they did not. */
  'voice.heard': { text: string; final: boolean; turn?: string; /** v6.9 s6 (B2): he went on speaking: this message, whole, takes the place of that one */ instead?: string; code?: string; why?: string };
  /** v6.8.8.14 s1: her own voice for the phone he spoke to, a piece at a time (16-bit, one channel). `over`: nothing more of this reply; `why`: it is not said aloud. */
  'voice.said': { responseId: string; index: number; part?: number; sampleRate?: number; pcm?: string; last?: boolean; over?: boolean; /** v6.9 s7 (B2): a word of hers while she works, no part of a reply */ cue?: boolean; why?: string };
  'voice.ack': { seq: number };
  'chrome.status': ChromeStatus;
  ack: { id: string; ok: boolean; code?: AckCode | string; reason?: string; result?: Fields; again?: boolean };
  ping: Record<never, never>;
  pong: Record<never, never>;
  /** This Mac's own window only. */
  'tab.request': { requestId: string; kind: string; body: Fields; /** not begun after this */ until?: number };
  'tab.pref': { key: string; value: string | null };
  /** v6.8.8.14 s3: how many paired phones are on the line now. */
  'tab.phones': { count: number };
}
export interface IntentBodies {
  hello: { protocol: { min: number; max: number }; app: { name: string; version: string }; device: string; tz: string; lastSeq: number | null; epoch: string | null; composer?: string | null; /** v6.8.8.14 s2: makes and asks of this phone it has not heard the end of */ works?: string[]; window?: { id: string; mind: boolean; visible: boolean; capabilities: TabCapability[] } };
  proof: { signature: string };
  say: { text: string };
  /** v6.8.8.14 s3 (Gate B): TIA is in front of him on this phone, or put away. In front, nothing needs a notice. */
  here: { visible: boolean };
  heard: { responseId: string; ms: number; chars?: number };
  stop: { responseId?: string; say?: string; /** v6.8.8.14 s1: his message, by the name Home gave it */ asked?: string; /** v6.8.8.14 s2: a make or an ask, by the id it was sent with */ make?: string };
  'floor.take': Record<never, never>;
  /** `phone`: a picture he took there (v6.8.8.14 s2, B2). Home answers with an address for exactly these bytes, once; `text` is what he asks about it. */
  look: { source: 'screen' | 'camera' | 'desk' } | { source: 'phone'; for?: 'her' | 'composer' | 'gallery'; sha256: string; bytes: number; type: 'image/jpeg' | 'image/png'; width: number; height: number; text?: string };
  'approval.challenge': { requestId: string };
  approve: { requestId: string; digest: string; signature: string; challenge: string; /** v6.9 s5: Face ID's own answer, for a booking's step */ passkey?: { id: string; authenticatorData: string; clientDataJSON: string; signature: string } };
  decline: { requestId: string };
  /** v6.9 s5: this phone's passkey for bookings: how it stands, a number to make one over, the new one, and away with it. */
  passkey: { op: 'state' | 'begin' | 'off' } | { op: 'register'; id: string; authenticatorData: string; clientDataJSON: string };
  'brain.pick': { brain: string; settings?: Fields };
  'control.set': { control: string; value: boolean | number | string };
  'memory.edit': { memoryId: string; text: string };
  'memory.remove': { memoryId: string };
  'sleep.undo': { changeId: string };
  'errand.close': { errandId: string };
  /** v6.9 s7 (0.2): the details a booking asked for. Nothing is pressed for them: a step that commits still takes Face ID. */
  'booking.provide': { bookingId: string; values: Partial<Record<BookingDetailKey, string>> };
  'booking.stop': { bookingId: string };
  'voice.token': { provider: string };
  'voice.tool': { name: string; arguments: Fields };
  /** `take`: he was told that the Mac is listening, and wants to talk here. `aloud`: say her replies on this phone. `check`: a test, nothing heard becomes a message. */
  'voice.start': { sampleRate: number; channels: number; take?: boolean; aloud?: boolean; check?: boolean };
  'voice.sound': { seq: number; pcm: string };
  'voice.end': Record<never, never>;
  'voice.keepalive': Record<never, never>;
  handover: { to: 'mac' | 'phone' };
  make: { contract: string; request: Fields };
  ask: { surface: 'interact' | 'roundtable'; contract: string; request: Fields };
  /** v6.8.8.14 s2 (B1): LocAI's Gallery, read in its open window. A locked one answers `locked` to each. */
  'gallery.days': Record<never, never>;
  'gallery.thumbs': { ids: string[] };
  'gallery.open': { id: string; full?: boolean };
  'gallery.redo': { id: string };
  'gallery.find': { query: string };
  'gallery.unlock': { pin: string };
  /** v6.9 S2 (A3): one of his own pictures, sent before (`look`, for the Gallery), with what he wrote about it. */
  'gallery.add': { picture: string; prompt?: string };
  /** v6.8.8.14 s3 (A1): an empty query gives the newest. */
  'file.find': { query: string; limit?: number };
  'file.open': { fileId?: string; run?: { jobId: string; artifactId: string; revision: number; contentHash: string; /** v6.8.8.14 s3 (A2): one of that result's own files, by its name on the card */ file?: string }; /** v6.8.8.14 s1: a page made for the phone's own check, no file of his */ check?: 'sealed-preview' };
  /** v6.8.8.14 s1: what this phone's paid messages cost today, and its limit. */
  spend: Record<never, never>;
  verdict: { jobId: string; artifactId: string; revision: number; contentHash: string; action: 'accept' | 'revise' | 'reject'; note?: string };
  ping: Record<never, never>;
  pong: Record<never, never>;
  'tab.publish': { type: string; body: Fields };
  'tab.ack': { requestId: string };
  'tab.result': { requestId: string; ok: boolean; code?: string; reason?: string; result?: Fields };
  'tab.visible': { visible: boolean; mind?: boolean };
}
export type EventType = keyof EventBodies;
export type IntentType = keyof IntentBodies;
export type LinkEvent = { [T in EventType]: { v: 1; seq: number; epoch: string; type: T; at: number; body: EventBodies[T] } }[EventType];
/** What her mind may say (contract `x-link.published`). */
export type Publish = <T extends EventType>(type: T, body: EventBodies[T] & Fields) => void;
/** What came of something Home asked her mind to do. */
export interface MindAnswer { ok: boolean; code?: AckCode; reason?: string; result?: Fields }

export const eventOf = (m: unknown): LinkEvent | null => { const r = readEvent(m); return r.ok ? r.message as unknown as LinkEvent : null; };
export const intentOf = (m: unknown): ClientEnvelope | null => { const r = readIntent(m); return r.ok ? r.message : null; };
export const envelopeOf = <T extends IntentType>(id: string, type: T, body: IntentBodies[T], at: number, tz: string): ClientEnvelope => ({ v: LINK.version, id, type, at, tz, body: body as unknown as Fields });
export type { HomeEnvelope as RawEvent };

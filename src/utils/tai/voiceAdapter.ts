/**
 * v6.8.3 P0 — TAI VOICE ADAPTER CONTRACT.
 *
 * An adapter is a replaceable transport for ONE conversation: it captures and/or plays audio and
 * reports FACTS to the Session Controller through a sink. It never decides authority: it cannot
 * navigate, send a LocAI request, spend outside its disclosed session, or enable a tool.
 * Apple-local, xAI Realtime and the deterministic fixture all implement this one interface.
 */
import type { TaiSessionEvent, TaiSessionMode, TaiResponderSource } from './sessionProtocol';

/** A session event before the controller stamps the current epoch onto it. */
export type TaiAdapterEvent = TaiSessionEvent extends infer E ? E extends { epoch: number } ? Omit<E, 'epoch'> : never : never;

export interface TaiAdapterSink {
  /** Report a fact. The controller stamps the adapter's epoch; facts from a stale adapter are discarded. */
  emit(event: TaiAdapterEvent): void;
}

export interface TaiAdapterCapabilities {
  capture: boolean;
  playback: boolean;
  /** Who produces replies through this adapter. `none` = transport only. */
  responder: TaiResponderSource | 'none';
  /** The provider can cancel an in-flight remote response. */
  remoteCancel: boolean;
  /** Server-side truncation of already-sent audio. Never claimed unless verified. */
  serverTruncate: 'unsupported' | 'unverified' | 'supported';
  voiceSelection: boolean;
  /** Speech recognition and synthesis stay on this machine. */
  onDevice: boolean;
  /** Barge-in while TIA speaks; `stop-control-only` means the owner must use Stop. */
  bargeIn: 'natural' | 'keyword' | 'stop-control-only';
}

export interface TaiAdapterDisclosure {
  egress: 'none' | 'xai-realtime' | 'google-live' | 'openai-live';   // audio; v6.8.8.7 s5 (U2): the paid deep brain's text is the session's (sessionController)
  costClass?: 'local-zero' | 'paid' | 'conditional-free' | 'unknown';
  provider?: string;
  profileId?: string;
  profileRevision?: number;
  tier?: 'free' | 'paid' | 'unknown';
  billingModality?: 'minute' | 'tokens' | 'none';
  tokenRatesLabel?:string;
  /** Plain-language billing statement shown BEFORE connecting. */
  billing: string;
  privacy: string;
  ratePerMinuteUsd: number | null;
  rateSource: string | null;
  rateAsOf: string | null;
  /** v6.8.8.10 s4 (0.2): what this session's model takes, as facts of the adapter (never a switch): her tools (a realtime
   *  voice offered client functions) and pictures. Absent: neither. The side rail says "tools on (N)" from these and his
   *  switches, so it never says "tools off" while tools are offered. */
  takes?: { tools: boolean; pictures: boolean };
}

/** v6.8.6.1 Gate F: `engine` says which engine speaks it (Apple, or a local Qwen3-TTS voice); absent = Apple/provider. */
export interface TaiVoice { id: string; label: string; locale?: string; quality?: string; engine?: 'apple' | 'qwen' | 'pocket'; note?: string; /** Owner Stop B: listed but not selectable (retired Qwen). */ unavailable?: boolean }

export interface TaiAdapterConnectContext {
  sink: TaiAdapterSink;
  voiceId: string | null;
  /** Snapshot for this explicit start; no live update/reconnect on preference edits. */
  behavior?: import('./behaviorPrefs').TaiBehaviorPrefs;
  /** v6.8.5.3 Gate C — the style to use for the NEXT turn (local transports read it per turn; no reconnect, no spend). */
  getBehavior?: () => import('./behaviorPrefs').TaiBehaviorPrefs | undefined;
  /** Aborted when the controller supersedes or stops this adapter. */
  signal: AbortSignal;
  /** Read-only snapshot of this connection's turns; never another session's state. */
  getConversation?: () => readonly import('./sessionProtocol').TaiTurnV1[];
  sessionId?: string;
  consent?: import('./sessionController').TaiPaidConsent;
}

export interface TaiVoiceAdapter {
  readonly mode: TaiSessionMode;
  readonly label: string;
  readonly capabilities: TaiAdapterCapabilities;
  readonly disclosure: TaiAdapterDisclosure;
  /** Cheap readiness probe. Never opens a paid connection. */
  availability(): Promise<{ available: boolean; reason?: string; state?: import('./sessionProtocol').TaiReadiness }>;
  voices(): Promise<TaiVoice[]>;
  /** Non-secret compatible resumption eligibility; opaque handles never reach presentation. */
  resumptionAvailable?(voiceId?:string|null): { expiresAt:number } | null;
  /** Opens the transport. For paid adapters this is the billable boundary and requires prior consent. */
  connect(ctx: TaiAdapterConnectContext): Promise<void>;
  startCapture(): Promise<void>;
  stopCapture(): Promise<void>;
  /** A typed user turn delivered through this transport (the controller already recorded it). */
  sendText(turnId: string, text: string): Promise<void>;
  /** Idempotent. Stops local audio now; cancels the remote response where supported. */
  interrupt(responseId: string | null): Promise<void>;
  /** Ends capture, playback and the transport. Always safe to call twice. */
  stop(reason: string): Promise<void>;
  /** v6.8.8.13 s5 (B2): what the session has cost so far, for a provider whose bill is more than one rate times the time (GPT
   *  Live: a first 15 seconds, standby, its tool model's tokens, which are `toolChargesUsd` and inside the estimate). Absent:
   *  rate × elapsed. */
  meter?(elapsedMs: number): { estimateUsd: number; toolChargesUsd: number | null } | null;
  dispose(): void;
}

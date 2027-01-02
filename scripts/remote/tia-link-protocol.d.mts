export interface LinkConstants {
  version: 1; min: number; max: number; path: { remote: string; local: string }; subprotocol: string; ticketPrefix: string;
  pingEveryMs: number; pongWithinMs: number; handshakeWithinMs: number; tabAckWithinMs: number; voiceTimeoutMs: number; approvalChallengeMs: number; ticketMs: number; intentKeepMs: number; pairingMs: number; passkeyMs: number;
  maxRemoteMessageBytes: number; maxLocalMessageBytes: number; maxText: number;
  signing: { algorithm: string; signature: string; proof: string; approve: string; pair: string; seal: string; request: string; passkey: string };
  close: { protocol: number; auth: number; handshake: number; zeroEgress: number; revoked: number; off: number; silent: number; rate: number; replaced: number; closing: number };
  closeReasons: Readonly<Record<string, string>>; ackCodes: readonly string[]; localOnly: { events: readonly string[]; intents: readonly string[] }; published: readonly string[]; state: readonly string[];
}
export interface HomeEnvelope { v: 1; seq: number; epoch: string; type: string; at: number; body: Record<string, unknown> }
export interface ClientEnvelope { v: 1; id: string; type: string; at: number; tz: string; body: Record<string, unknown> }
export type ReadResult<T> = { ok: true; message: T } | { ok: false; error: string; unknown?: boolean; id?: string };
export interface ApprovalFields { requestId: string; capabilityId: string; arguments?: Record<string, unknown>; terms?: Record<string, unknown> | null; page?: Record<string, unknown> | null; control?: Record<string, unknown> | null }
export declare const LINK: Readonly<LinkConstants>;
export declare const EVENTS: readonly string[];
export declare const INTENTS: readonly string[];
export declare const PAIR_WORDS: readonly string[];
export declare const LINK_SCHEMA: Record<string, unknown>;
export declare function readIntent(m: unknown): ReadResult<ClientEnvelope>;
export declare function readEvent(m: unknown): ReadResult<HomeEnvelope>;
export declare function readBody(type: string, body: unknown): { ok: true; body: Record<string, unknown> } | { ok: false; error: string };
export declare function parseMessage(text: string): Record<string, unknown> | null;
export declare function commonVersion(theirs: { min: number; max: number }, ours?: { min: number; max: number }): number | null;
export declare function canonicalJson(v: unknown): string;
export declare function proofText(nonce: string, device: string, epoch: string): string;
export declare function requestText(device: string, at: number, route: string, bodyHash: string): string;
export declare function approveText(digest: string, device: string): string;
export declare function passkeyText(digest: string, device: string): string;
export declare function approvalRecord(a: ApprovalFields, shown: string, challenge: string): Record<string, unknown>;
export declare function pairText(p: { code: string; homeKey: string; deviceKey: string; homeNonce: string; deviceNonce: string }): string;
export declare function pairSealText(deviceKey: string, deviceNonce: string): string;
export declare function wordsOf(bytes: ArrayLike<number>): [string, string, string];

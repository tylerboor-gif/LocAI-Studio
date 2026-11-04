// ── remoteContext.ts (v6.8.6.3 Stage 2 Gate D; Stage 3 F0.2) — "this turn came from a paired remote device" ─────────────
// Remote TAI is not a new execution path: a remote turn is the SAME typed turn, through the SAME controller, brains and
// governed dispatcher. Its origin is bound to that turn (origin/turnOrigin.ts), not held in a module-global "current"
// value (Stage 2), so a Mac turn, a spoken turn or a trigger that overlaps it never inherits its identity or approvals:
//   · provenance: every dispatch and TAI Activity entry records `origin: remote:<device>`;
//   · senses that look at the Mac (screen, camera) are refused unless the owner allowed them for remote use;
//   · an approval the policy asks for goes to the remote device (exact arguments, read-only, time-bounded), recorded as
//     approved by the owner on that device. Nothing is auto-approved; a missing answer is a decline.
import type { TurnOrigin } from '../origin/turnOrigin';

export type RemoteTurnContext = Extract<TurnOrigin, { kind: 'remote' }>;
export const remoteOriginLabel = (c: { deviceName: string }): string => `remote:${c.deviceName}`.slice(0, 60);
/** Capabilities that look at the Mac (screen or camera). */
export const LOOK_SENSE_IDS: ReadonlySet<string> = new Set(['sense.look']);

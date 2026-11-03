// ── remoteContext.ts (v6.8.6.3 Stage 2 Gate D) — "this turn came from a paired remote device" ────────────────────────
// Remote TAI is not a new execution path: a remote turn is the SAME typed turn, through the SAME controller, brains and
// governed dispatcher. While the Mac's relay (remoteRelay.ts) runs one, this context tells the dispatcher three things:
//   · provenance: every dispatch and TAI Activity entry records `origin: remote:<device>`;
//   · senses that look at the Mac (screen, camera) are refused unless the owner allowed them for remote use;
//   · an approval the policy asks for goes to the remote device (exact arguments, read-only, time-bounded), recorded as
//     approved by the owner on that device. Nothing is auto-approved; a missing answer is a decline.
// One remote turn runs at a time (the relay is serial). Plain module state, no React.
import type { ApprovalAnswer } from '../capabilities/dispatch';
import type { TaiCapability } from '../contracts';

export interface RemoteTurnContext {
  deviceId: string;
  deviceName: string;
  /** Owner switch (Native capabilities → Remote access): screen/camera senses allowed for remote turns. Default off. */
  lookSenses: boolean;
  /** Ask the remote device; resolves when the owner answers there or the request times out (declined). */
  approve?: (capability: TaiCapability, args: Record<string, unknown>) => Promise<ApprovalAnswer>;
}
let current: RemoteTurnContext | null = null;
export const currentRemoteTurn = (): RemoteTurnContext | null => current;
export function setRemoteTurnContext(c: RemoteTurnContext | null): void { current = c; }
export const remoteOriginLabel = (c: RemoteTurnContext): string => `remote:${c.deviceName}`.slice(0, 60);
/** Capabilities that look at the Mac (screen or camera). */
export const LOOK_SENSE_IDS: ReadonlySet<string> = new Set(['sense.look']);

// ── origin/turnOrigin.ts (v6.8.6.3 Stage 3 F0.2) — who asked, bound to the turn itself, never to "whatever runs now" ─────
// Stage 2 kept the remote turn's context in ONE module-global variable while the relay ran it. Anything that dispatched
// during that window (a Mac typed turn, a spoken turn, a scheduled trigger, an overlapping callback) inherited the
// phone's identity and its approval route, and a remote turn's work after the window ended lost it. F0.2 binds origin
// to the turn: the controller binds it when it records the turn (`bindTurnOrigin`), the adapters bind the turn's own
// abort signal to the turn (`bindSignalToTurn`), and the dispatcher resolves origin from the request's `turnId` or
// `signal` only. A dispatch that names neither is "unbound": it is local, except that while any remote or trigger turn
// is in flight an unbound request that needs approval or looks at the Mac is refused (fail closed: LocAI cannot tell
// which conversation asked). Plain module state, bounded, no React.
import type { ApprovalAnswer, TaiCapability } from '../contracts/capability';   // the file itself: ../contracts reaches the responders

export type Approver = (capability: TaiCapability, args: Record<string, unknown>) => Promise<ApprovalAnswer>;
export type TurnOrigin =
  | { kind: 'local' }
  /** A paired remote device (Remote TAI page or the Ask TAI shortcut). `deviceName` is the owner's own label. */
  | { kind: 'remote'; deviceId: string; deviceName: string; via?: 'page' | 'ask' | /** v6.8.8.13 s4: TIA Link */ 'link'; /** v6.8.8.14 s1: the launcher's name of this message (`asked` on TIA Link) */ item?: string; lookSenses: boolean; approve?: Approver; validate?: (capability?: TaiCapability, args?: Record<string, unknown>) => Promise<void>;
    /** v6.8.8.13 s5 (Gate 0): the paid brain this phone chose for its own messages (brains/paidChoice.ts paidChoiceFor). */ paid?: import('../brains/paidChoice').PaidChoice }
  /** An owner-created trigger running unattended. `approve` never approves: it files a pending approval. */
  | { kind: 'trigger'; triggerId: string; name: string; allowCloud: boolean; approve?: Approver; validate?: (capability?: TaiCapability, args?: Record<string, unknown>) => Promise<void> };

const MAX = 400;
const byTurn = new Map<string, { origin: TurnOrigin; at: number; open: boolean }>();
const bySignal = new WeakMap<AbortSignal, string>();

/** Bind a turn's origin (the controller, when it records the turn; a trigger run, when it starts). */
export function bindTurnOrigin(turnId: string, origin: TurnOrigin, now = Date.now()): void {
  byTurn.delete(turnId);
  byTurn.set(turnId, { origin, at: now, open: true });
  while (byTurn.size > MAX) byTurn.delete(byTurn.keys().next().value!);
}
/** The turn finished: its origin stays readable (late phase-2 work, verification) but it no longer counts as in flight. */
export function closeTurnOrigin(turnId: string): void { const e = byTurn.get(turnId); if (e) e.open = false; }
/** The adapter's per-turn abort signal belongs to that turn (most turn-bound dispatches carry the signal). */
export function bindSignalToTurn(signal: AbortSignal | undefined, turnId: string | undefined): void { if (signal && turnId) bySignal.set(signal, turnId); }

/** The turn a request's signal belongs to, whoever began it; undefined when nobody bound it. */
export const turnOfSignal = (signal: AbortSignal | undefined): string | undefined => (signal ? bySignal.get(signal) : undefined);

export interface ResolvedOrigin { origin: TurnOrigin; bound: boolean; turnId?: string }
export function resolveOrigin(req: { turnId?: string; signal?: AbortSignal }): ResolvedOrigin {
  const id = req.turnId ?? (req.signal ? bySignal.get(req.signal) : undefined);
  const e = id ? byTurn.get(id) : undefined;
  if (e) return { origin: e.origin, bound: true, turnId: id };
  // A turn id that was never bound is an ordinary local turn (the Mac's own composer and voice).
  if (req.turnId) return { origin: { kind: 'local' }, bound: true, turnId: req.turnId };
  return { origin: { kind: 'local' }, bound: false };
}
/** v6.8.8.14 s1: his message came over TIA Link, so she answers on that phone: the Mac shows the reply and says none of it aloud. */
export const answeredOnPhone = (turnId: string | undefined): boolean => { const o = turnId ? byTurn.get(turnId)?.origin : undefined; return o?.kind === 'remote' && o.via === 'link'; };
/** Remote or trigger turns still in flight (any of them makes unbound approval/look requests ambiguous). */
export const nonLocalInFlight = (): number => [...byTurn.values()].filter(e => e.open && e.origin.kind !== 'local').length;
export function originLabel(o: TurnOrigin): string {
  if (o.kind === 'remote') return `remote:${o.deviceName}`.slice(0, 60);
  if (o.kind === 'trigger') return `trigger:${o.triggerId}`.slice(0, 60);
  return 'local';
}
/** Short, private-safe words for a transcript ("from iPhone", "from a trigger"), never a device id. */
export function originPhrase(o: TurnOrigin): string | null {
  if (o.kind === 'remote') return `from ${o.deviceName}`.slice(0, 50);
  if (o.kind === 'trigger') return `from trigger ${o.name}`.slice(0, 60);
  return null;
}
export function resetTurnOriginsForTests(): void { byTurn.clear(); }

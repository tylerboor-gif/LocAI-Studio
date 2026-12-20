import type { SeatHoldOwner, SeatHoldView } from './local-seat-hold-words.mjs';
export * from './local-seat-hold-words.mjs';
export function createSeatHold(opts?: { now?: () => number; idleMs?: number; maxMs?: number; newId?: () => string }): {
  open(by: string): { ok: true; hold: { id: string } & SeatHoldView } | { ok: false; code: string; error: string; hold?: SeatHoldView | null };
  close(id: unknown): { ok: true; closed: boolean };
  allows(id: unknown): boolean;
  touch(id: unknown): void;
  view(): SeatHoldView | null;
  held(): boolean;
  lastEnded(): { by: SeatHoldOwner; at: number; how: 'closed' | 'idle' | 'max' | 'replaced' } | null;
};
export function seatHeldBody(view: SeatHoldView | null | undefined): { ok: false; code: 'seat-held'; error: string; hold: SeatHoldView | null };
export function holdIdOf(req: { headers?: Record<string, unknown> } | null | undefined): string | null;

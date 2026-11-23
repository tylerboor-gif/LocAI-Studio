// ── floor/turnFloor.ts (v6.8.7.4 D1) — what TIA is doing for the turn in progress ──
//
// One small shared state, written by the turn pipeline and read by two things that add no work of their own: the
// acknowledgment (which true line to say, and whether a light turn should get one at all) and the composer's line
// ("Looking at the desk", "Looking that up"). It grants nothing and decides nothing about who answers.
//
// Keyed by the owner's turn id (`TaiResponderContext.currentTurnId`), like telemetry/turnTimings.ts. Code with no turn id
// at hand writes to the turn in progress.

/** What the turn is waiting on, in the acknowledgment table's terms. `thinking` is the default. */
export type TurnDoing = 'thinking' | 'looking' | 'calendar' | 'looking-up' | 'private-cloud';
/** `light`: LocAI's own rule sent the turn straight to Apple's on-device model for a short answer (no routing decision,
 *  nothing slow first). `slow`: anything else, including a light turn Apple then handed up. `null`: not known yet. */
export type TurnPath = 'light' | 'slow';
export interface TurnFloorState { turnId: string; path: TurnPath | null; doing: TurnDoing; at: number }

const MAX_TURNS = 20;
const turns = new Map<string, TurnFloorState>();
const listeners = new Set<(s: TurnFloorState) => void>();
let current: string | null = null;

function entry(turnId: string | null | undefined): TurnFloorState | null {
  const id = turnId ?? current;
  if (!id) return null;
  let s = turns.get(id);
  if (!s) {
    s = { turnId: id, path: null, doing: 'thinking', at: Date.now() };
    turns.set(id, s);
    if (turns.size > MAX_TURNS) turns.delete(turns.keys().next().value!);
  }
  return s;
}
const publish = (s: TurnFloorState) => { for (const fn of [...listeners]) { try { fn({ ...s }); } catch { /* a reader never breaks a turn */ } } };

/** A reply to this owner turn is starting (or restarting): nothing is known about it yet. */
export function beginTurnFloor(turnId: string): void {
  try { current = turnId; turns.delete(turnId); publish(entry(turnId)!); } catch { /* never breaks a turn */ }
}
export function noteTurnPath(turnId: string | null | undefined, path: TurnPath): void {
  try { const s = entry(turnId); if (s && s.path !== path) { s.path = path; s.at = Date.now(); publish(s); } } catch { /* never breaks a turn */ }
}
export function noteTurnDoing(turnId: string | null | undefined, doing: TurnDoing): void {
  try { const s = entry(turnId); if (s && s.doing !== doing) { s.doing = doing; s.at = Date.now(); publish(s); } } catch { /* never breaks a turn */ }
}
/** Runs `work` with the turn marked as doing `doing`, then puts back what it was doing before. Same value, same error. */
export async function whileTurnDoing<T>(turnId: string | null | undefined, doing: TurnDoing, work: () => Promise<T>): Promise<T> {
  const before = entry(turnId)?.doing ?? 'thinking';
  noteTurnDoing(turnId, doing);
  try { return await work(); } finally { noteTurnDoing(turnId, before); }
}
export const turnFloor = (turnId?: string | null): TurnFloorState | null => { const s = turns.get(turnId ?? current ?? ''); return s ? { ...s } : null; };
export function endTurnFloor(turnId: string): void { turns.delete(turnId); if (current === turnId) current = null; }
export function subscribeTurnFloor(fn: (s: TurnFloorState) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function resetTurnFloorForTests(): void { turns.clear(); listeners.clear(); current = null; }

// ── floor/turnFloor.ts (v6.8.7.4 D1) — what TIA is doing for the turn in progress ──
//
// One small shared state, written by the turn pipeline and read by two things that add no work of their own: the
// acknowledgment (which true line to say, and whether a light turn should get one at all) and the composer's line
// ("Looking at the desk", "Looking that up"). It grants nothing and decides nothing about who answers.
//
// Keyed by the owner's turn id (`TaiResponderContext.currentTurnId`), like telemetry/turnTimings.ts. Code with no turn id
// at hand writes to the turn in progress.

/** What the turn is waiting on, in the acknowledgment table's terms. `thinking` is the default. */
export type TurnDoing = 'thinking' | 'looking' | 'calendar' | 'looking-up' | 'private-cloud' | /** v6.9 s7 (B2): a page is being opened for him */ 'opening' | /** a step of something is being done */ 'working';
/** v6.9 session 7 (B2): the same, in words he can be told where he cannot see her work (his iPhone: link/mindEvents.ts). `step`, when there is one, says it more exactly. */
export const DOING_WORDS: Readonly<Record<TurnDoing, string>> = Object.freeze({ thinking: 'Thinking…', looking: 'Taking a look…', calendar: 'Checking your calendar…', 'looking-up': 'Searching the web…', 'private-cloud': 'Asking Apple’s private cloud…', opening: 'Opening the page…', working: 'Working on it…' });
/** `light`: LocAI's own rule sent the turn straight to Apple's on-device model for a short answer (no routing decision,
 *  nothing slow first). `slow`: anything else, including a light turn Apple then handed up. `null`: not known yet. */
export type TurnPath = 'light' | 'slow';
export interface TurnFloorState { turnId: string; path: TurnPath | null; doing: TurnDoing; /** LocAI's own words for this very step ("Opening ParkRDU…"), or null */ step: string | null; at: number }

const MAX_TURNS = 20;
const turns = new Map<string, TurnFloorState>();
const listeners = new Set<(s: TurnFloorState) => void>();
let current: string | null = null;

function entry(turnId: string | null | undefined): TurnFloorState | null {
  const id = turnId ?? current;
  if (!id) return null;
  let s = turns.get(id);
  if (!s) {
    s = { turnId: id, path: null, doing: 'thinking', step: null, at: Date.now() };
    turns.set(id, s);
    if (turns.size > MAX_TURNS) turns.delete(turns.keys().next().value!);
  }
  return s;
}
const publish = (s: TurnFloorState) => { for (const fn of [...listeners]) { try { fn({ ...s }); } catch { /* a reader never breaks a turn */ } } };

/* v6.9.1 session 1 (0.2): the floor's two edges, for work that may run only between turns (the local model's warm read,
   qwenResponder.ts prime). Cause (Ty's iPhone, January 2: 32 s on the first turn): that read asked only whether its own
   responder was answering, so a turn answered by LocAI's own rule, an errand, Apple or a cloud never held it back, and 4,586
   tokens were read on the GPU while her browser opened and her voice was being made. Whoever answers, a turn holds the floor. */
export interface TurnFloorEdges { /** a turn took the floor (told at each one, also over an older turn) */ taken?: () => void; /** no turn holds it any more */ free?: () => void }
const edges = new Set<TurnFloorEdges>();
const edge = (k: keyof TurnFloorEdges) => { for (const e of [...edges]) { try { e[k]?.(); } catch { /* a listener never breaks a turn */ } } };
export function subscribeTurnFloorEdges(e: TurnFloorEdges): () => void { edges.add(e); return () => { edges.delete(e); }; }
/** Is a turn in progress, whoever answers it? */
export const turnFloorTaken = (): boolean => current !== null;

/** A reply to this owner turn is starting (or restarting): nothing is known about it yet. */
export function beginTurnFloor(turnId: string): void {
  try { current = turnId; turns.delete(turnId); edge('taken'); publish(entry(turnId)!); } catch { /* never breaks a turn */ }
}
export function noteTurnPath(turnId: string | null | undefined, path: TurnPath): void {
  try { const s = entry(turnId); if (s && s.path !== path) { s.path = path; s.at = Date.now(); publish(s); } } catch { /* never breaks a turn */ }
}
export function noteTurnDoing(turnId: string | null | undefined, doing: TurnDoing, step: string | null = null): void {
  try { const s = entry(turnId); if (s && (s.doing !== doing || s.step !== step)) { s.doing = doing; s.step = step; s.at = Date.now(); publish(s); } } catch { /* never breaks a turn */ }
}
/** Runs `work` with the turn marked as doing `doing`, then puts back what it was doing before. Same value, same error. */
export async function whileTurnDoing<T>(turnId: string | null | undefined, doing: TurnDoing, work: () => Promise<T>, step: string | null = null): Promise<T> {
  const was = entry(turnId), before = was?.doing ?? 'thinking', beforeStep = was?.step ?? null;
  noteTurnDoing(turnId, doing, step);
  try { return await work(); } finally { noteTurnDoing(turnId, before, beforeStep); }
}
export const turnFloor = (turnId?: string | null): TurnFloorState | null => { const s = turns.get(turnId ?? current ?? ''); return s ? { ...s } : null; };
export function endTurnFloor(turnId: string): void { turns.delete(turnId); if (current === turnId) { current = null; edge('free'); } }
export function subscribeTurnFloor(fn: (s: TurnFloorState) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function resetTurnFloorForTests(): void { turns.clear(); listeners.clear(); edges.clear(); current = null; }

/** v6.8.8.9 session 10 (Z3): the seat hold. One local model at a time is a fact nobody can break.
 *
 * Cause (Ty's close-9 run of 12-19, issue #101 comment 7873467927 and his load record): while the probe seated Gemma, the
 * open LocAI page started its own chosen brain again (`src/utils/tai/taiReadiness.ts`, called from `TaiAppHost.tsx`), and
 * the probe's `seat()` took any "ready" for the model it had asked for. Most rows labelled Gemma were Qwen's.
 *
 * The contract. Anything that seats a local model for a check (the probe kit, the check-up's local subject, the replay)
 * opens a hold on the launcher first. While a hold is open, a launch, a stop, a profile switch or an automatic restart
 * from anyone but its owner is refused with one code, `seat-held` (HTTP 423). The owner names its hold on each call with
 * the `x-locai-seat-hold` header (in-process: the hold id passed to the call), and each such call keeps the hold alive.
 *
 * Two calls, `POST /tai/local/hold`:
 *   { action: 'open', by }   → 200 { ok: true, hold: { id, by, openedAt, endsAt } }
 *                              423 { ok: false, code: 'seat-held', hold: <view> } when another owner holds it
 *   { action: 'close', id }  → 200 { ok: true, closed: true|false }
 * Expiry: a hold its owner has not used for SEAT_HOLD_IDLE_MS ends by itself, and none lasts longer than SEAT_HOLD_MAX_MS
 * from its opening, so a probe that dies cannot lock the seat. An open by the same kind of owner replaces its own earlier
 * hold (a probe started again after a crash does not wait out its own dead hold).
 * The status (`GET /tai/local/status`) carries `seatHold`: who holds it and until when, never its id.
 * Pure: no timers, no I/O; `now` is the clock. */
import { randomBytes } from 'node:crypto';

export const SEAT_HELD = 'seat-held';
export const SEAT_HELD_STATUS = 423;
/** The probe's code for a part whose model was not the one it asked for (close-9 `seat()`). */
export const SEAT_LOST = 'SEAT_LOST';
export const SEAT_HOLD_HEADER = 'x-locai-seat-hold';
export const SEAT_HOLD_IDLE_MS = 5 * 60_000;
export const SEAT_HOLD_MAX_MS = 3 * 60 * 60_000;
/** Who may hold the seat: the probe kit, the check-up's local subject, the replay (page). */
export const SEAT_HOLD_OWNERS = Object.freeze(['probe-kit', 'checkup', 'replay']);
const ID = /^hold-[0-9a-f]{16}$/;

/** The words the page and the launcher say for a refused call. */
export const seatHeldLine = (view) => `A check is using the local model${view?.by === 'probe-kit' ? ' (the probe kit)' : view?.by === 'checkup' ? ' (the check-up)' : view?.by === 'replay' ? ' (the conversation replay)' : ''}; nothing was started or stopped. It ends by itself if the check stops.`;

export function createSeatHold({ now = () => Date.now(), idleMs = SEAT_HOLD_IDLE_MS, maxMs = SEAT_HOLD_MAX_MS, newId = () => `hold-${randomBytes(8).toString('hex')}` } = {}) {
  let hold = null;          // { id, by, openedAt, lastAt }
  let lastEnded = null;     // { by, at, how: 'closed' | 'idle' | 'max' | 'replaced' }
  const endsAt = (h) => Math.min(h.lastAt + idleMs, h.openedAt + maxMs);
  function live() {
    if (hold && now() >= endsAt(hold)) { lastEnded = { by: hold.by, at: endsAt(hold), how: now() - hold.openedAt >= maxMs ? 'max' : 'idle' }; hold = null; }
    return hold;
  }
  const view = () => { const h = live(); return h ? { by: h.by, openedAt: h.openedAt, endsAt: endsAt(h) } : null; };
  /** Open a hold for `by`. Refused (code seat-held) while another owner holds it. */
  function open(by) {
    if (!SEAT_HOLD_OWNERS.includes(by)) return { ok: false, code: 'seat-hold-owner', error: `A seat hold is opened by ${SEAT_HOLD_OWNERS.join(', ')}.` };
    const h = live();
    if (h && h.by !== by) return { ok: false, code: SEAT_HELD, error: seatHeldLine(view()), hold: view() };
    if (h) lastEnded = { by: h.by, at: now(), how: 'replaced' };
    const t = now();
    hold = { id: newId(), by, openedAt: t, lastAt: t };
    return { ok: true, hold: { id: hold.id, ...view() } };
  }
  /** Close the hold `id` names. Closing a hold that has ended, or another's, closes nothing. */
  function close(id) {
    const h = live();
    if (!h || typeof id !== 'string' || h.id !== id) return { ok: true, closed: false };
    lastEnded = { by: h.by, at: now(), how: 'closed' };
    hold = null;
    return { ok: true, closed: true };
  }
  /** May a call naming `id` (or none) change the seat? The owner's call keeps its hold alive. */
  function allows(id) {
    const h = live();
    if (!h) return true;
    if (typeof id === 'string' && ID.test(id) && id === h.id) { h.lastAt = now(); return true; }
    return false;
  }
  /** A call naming the hold keeps it alive (status reads, generates) without asking to change the seat. */
  const touch = (id) => { const h = live(); if (h && typeof id === 'string' && id === h.id) h.lastAt = now(); };
  return { open, close, allows, touch, view, held: () => !!live(), lastEnded: () => (lastEnded ? { ...lastEnded } : null) };
}

/** The refusal's body, the same everywhere. */
export const seatHeldBody = (view) => ({ ok: false, code: SEAT_HELD, error: seatHeldLine(view), hold: view ?? null });
/** The hold id a request names (header), or null. */
export const holdIdOf = (req) => { const v = req?.headers?.[SEAT_HOLD_HEADER]; return typeof v === 'string' && ID.test(v) ? v : null; };

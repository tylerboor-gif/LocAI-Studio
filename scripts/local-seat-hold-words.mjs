/** v6.8.8.9 session 10 (Z3): the seat hold's words and codes, with no Node import, so the page can read them (the browser
 *  build has no node:crypto). The hold itself is scripts/local-seat-hold.mjs. */
export const SEAT_HELD = 'seat-held';
export const SEAT_HELD_STATUS = 423;
/** The probe's code for a part whose model was not the one it asked for (close-9 `seat()`). */
export const SEAT_LOST = 'SEAT_LOST';
export const SEAT_HOLD_HEADER = 'x-locai-seat-hold';
export const SEAT_HOLD_IDLE_MS = 5 * 60_000;
export const SEAT_HOLD_MAX_MS = 3 * 60 * 60_000;
/** Who may hold the seat: the probe kit, the check-up's local subject, the replay (page). */
export const SEAT_HOLD_OWNERS = Object.freeze(['probe-kit', 'checkup', 'replay']);
export const SEAT_HOLD_ID = /^hold-[0-9a-f]{16}$/;

/** The words the page and the launcher say for a refused call. */
export const seatHeldLine = (view) => `A check is using the local model${view?.by === 'probe-kit' ? ' (the probe kit)' : view?.by === 'checkup' ? ' (the check-up)' : view?.by === 'replay' ? ' (the conversation replay)' : ''}; nothing was started or stopped. It ends by itself if the check stops.`;


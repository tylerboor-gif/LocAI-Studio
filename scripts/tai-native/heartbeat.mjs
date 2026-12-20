// ── scripts/tai-native/heartbeat.mjs (v6.8.8.9 session 6, Gate 0.1 and 0.2) — the one place the heartbeat's bounds live ──
//
// Cause (Ty's conversation tai-mxt56ag4-re0ofa, 12-18: LocAI Voice ended as `heartbeat` 3.5 s after he began to speak, with
// 3.3 GB free): each app answered the launcher's ping on its main thread, and LocAI Voice's main thread is busy for seconds
// at a time starting audio (4,172 ms and 3,495 ms in its own record). A busy main thread was read as a dead app.
//
// Now the ping is answered on the reader's thread (Shared/BrokerCore.swift), so no pong means the process or its socket is
// gone. The pong carries `mainLagMs`: how long since the app's main thread last ran (a main-queue tick every MAIN_TICK_MS
// writes the time). A main thread that has not run for MAIN_STUCK_MS is stuck, and the app is ended with cause `stuck`.
// The launcher (supervisor.mjs) and the stand-in app (fixture-broker.mjs) read these; BrokerCore.swift holds MAIN_TICK_MS
// equal (a test reads both).

/** The launcher pings each app this often. */
export const HEARTBEAT_MS = 1000;
/** v6.8.8.9 s7 (V1, V2). Cause (tai-mxtevrk6-nh34xu, 12-18: LocAI Voice ended as `heartbeat` with `mainLagMs` 210 as her
 *  first reply was about to be spoken): a silence of 3.5 s by the launcher's own clock was a kill, and the launcher's own
 *  loop can stall that long. A silence this long is now only recorded (its length, the app's last `mainLagMs`, the
 *  launcher's `loopLagMs`, the memory reading); it is never a kill. */
export const HEARTBEAT_TIMEOUT_MS = 3500;
/** The app's main queue writes the time it last ran this often (BrokerCore.swift `BROKER_MAIN_TICK_MS`). */
export const MAIN_TICK_MS = 250;
/** A main thread that has not run for this long is stuck (measured on his Mac: 4.2 s stalls starting audio, and one 15.3 s
 *  start under memory pressure; 30 s is twice the longest seen). */
export const MAIN_STUCK_MS = 30_000;
/** V1: the one bound for silence. An app that has sent no pong for this long is ended (cause `heartbeat`), as a main
 *  thread stuck this long is (cause `stuck`). A process that exits or a socket that closes is ended at once, as before. */
export const SILENCE_KILL_MS = MAIN_STUCK_MS;

/** A pong's main-thread lag, checked (a number of ms, 0 or more), else null (an app built before session 6 sends none). */
export const mainLagOf = (pong) => (Number.isFinite(pong?.mainLagMs) && pong.mainLagMs >= 0 ? Math.round(pong.mainLagMs) : null);
/** V1: a heartbeat tick that fired more than one interval late: the launcher's loop stalled. Its lateness in ms, else 0. */
export const tickLateMs = (sinceLastTickMs, intervalMs = HEARTBEAT_MS) => (Number.isFinite(sinceLastTickMs) && sinceLastTickMs > 2 * intervalMs ? Math.round(sinceLastTickMs - intervalMs) : 0);
/** Is the app stuck, by its last pong's lag. */
export const isStuck = (lagMs, stuckMs = MAIN_STUCK_MS) => Number.isFinite(lagMs) && lagMs > stuckMs;

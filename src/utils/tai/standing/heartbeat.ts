// ── standing/heartbeat.ts (v6.8.7.4 Gate 6, D6) — TAI's heartbeat, while LocAI is open ──
//
// A beat at start-up, on waking from sleep (seen as a jump in the clock: a one-minute tick that arrives much later than a
// minute), and every 15 minutes. It runs only while LocAI is open (this page), and says so on the Today view. Its state
// (when it last beat, why) is kept on this Mac by the launcher, so after a restart or a sleep the first beat catches up
// from the last one. The beat itself (`beat`) reads cheaply first and wakes no model unless something needs words.
//
// The clock is injectable, so sleep, restart and the timer are tested with a fake one.
export const BEAT_EVERY_MS = 15 * 60_000;
/** v6.8.7.4 (C3, the close): the heartbeat looks at the clock every 15 s (it was 60 s). Looking costs nothing: no read, no
 *  launcher call; a beat happens only when one is due. */
export const TICK_MS = 15_000;
/** A gap this long since the page last looked at the clock means the Mac slept (or the page was frozen) in between.
 *  C3: measured from the last look, not from when the next tick was expected. Kept well above a hidden page's slowest
 *  timer (a browser may run a background page's timers about once a minute), so throttling alone is never a wake. */
export const WAKE_GAP_MS = 100_000;
/** @deprecated C3: the old rule (a tick more than two minutes late). Kept only for the record. */
export const WAKE_JUMP_MS = WAKE_GAP_MS;

export type BeatReason = 'start-up' | 'wake' | 'timer';
/** `gapMs`: C3, the gap that made the last wake beat (how long the page saw no clock), for the probe. */
export interface HeartbeatState { lastBeatAt: number | null; lastReason: BeatReason | null; beats: number; gapMs?: number | null }
export interface HeartbeatClock { now(): number; set(fn: () => void, ms: number): unknown; clear(id: unknown): void }
export interface HeartbeatDeps {
  clock?: HeartbeatClock;
  load(): Promise<HeartbeatState | null>;
  save(s: HeartbeatState): Promise<unknown> | unknown;
  /** One beat. `since`: the previous beat (null on the very first), so a beat after sleep catches up from there. */
  beat(reason: BeatReason, since: number | null): Promise<unknown> | unknown;
}
const realClock: HeartbeatClock = { now: () => Date.now(), set: (fn, ms) => { const t = setTimeout(fn, ms); (t as { unref?: () => void }).unref?.(); return t; }, clear: id => clearTimeout(id as ReturnType<typeof setTimeout>) };   // never keeps a process alive

// C3 (the close) — why the wake beat never came. The old test was "this one-minute tick arrived more than two minutes
// late". When the Mac sleeps, a browser fires the overdue tick at wake, so the tick is late by the sleep minus whatever
// was left of the minute: after Ty's three-minute sleep that is between two and three minutes, and often under two. Then
// neither rule fired (no wake; the timer was not due for 15 minutes), and the next ticks were on time: no beat at all in
// the 288 s after waking (onit-b-heartbeat, WAKE_BEAT_NOT_SEEN). Now the gap is measured from the last time the page
// looked at the clock, ticks are 15 s apart, and a page coming back into view (`nudge`) looks at once.
//
// C4 (the close) — the beat's state (when, why) is saved BEFORE the beat's reads run, so anything that sees the beat
// counted (live.ts counts it as its first act) also sees it as the last beat. Before, the state was written only after
// every read had finished, and the probe read the new count beside the previous beat's reason (LAST_BEAT_REASON_NOT_START_UP).
export function createHeartbeat(d: HeartbeatDeps) {
  const clock = d.clock ?? realClock;
  let state: HeartbeatState = { lastBeatAt: null, lastReason: null, beats: 0 };
  let timer: unknown = null, lastLook = 0, running = false, beating: Promise<void> | null = null;

  async function beat(reason: BeatReason, gapMs: number | null = null): Promise<void> {
    if (beating) return beating;   // one beat at a time
    const since = state.lastBeatAt;
    state = { lastBeatAt: clock.now(), lastReason: reason, beats: state.beats + 1, gapMs: reason === 'wake' ? gapMs : null };
    const mine = state;
    beating = (async () => {
      try { await d.save(mine); } catch { /* kept in memory until the next save */ }
      try { await d.beat(reason, since); } catch { /* a failed beat is still a beat: the next one tries again */ }
    })().finally(() => { beating = null; });
    return beating;
  }
  /** Look at the clock: a wake when the page saw no clock for WAKE_GAP_MS, else a timer beat when one is due. */
  function look() {
    if (!running) return;
    const t = clock.now(), gap = t - lastLook;
    lastLook = t;
    if (gap > WAKE_GAP_MS) void beat('wake', gap);
    else if (state.lastBeatAt == null || t - state.lastBeatAt >= BEAT_EVERY_MS) void beat('timer');
  }
  function tick() {
    if (!running) return;
    timer = clock.set(tick, TICK_MS);
    look();
  }
  return {
    async start(): Promise<void> {
      if (running) return;
      running = true;
      try { const s = await d.load(); if (s) state = { lastBeatAt: s.lastBeatAt ?? null, lastReason: s.lastReason ?? null, beats: Number(s.beats) || 0, gapMs: s.gapMs ?? null }; } catch { /* first run */ }
      lastLook = clock.now();
      timer = clock.set(tick, TICK_MS);
      await beat('start-up');
    },
    stop(): void { running = false; if (timer != null) clock.clear(timer); timer = null; },
    /** C3: the page came back into view, or got focus: look at the clock now rather than at the next tick. */
    nudge(): void { look(); },
    state: (): HeartbeatState => ({ ...state }),
    /** For a test or "check now": one beat, as the timer would. */
    beatNow: (reason: BeatReason = 'timer') => beat(reason),
  };
}

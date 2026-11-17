// ── standing/heartbeat.ts (v6.8.7.4 Gate 6, D6) — TAI's heartbeat, while LocAI is open ──
//
// A beat at start-up, on waking from sleep (seen as a jump in the clock: a one-minute tick that arrives much later than a
// minute), and every 15 minutes. It runs only while LocAI is open (this page), and says so on the Today view. Its state
// (when it last beat, why) is kept on this Mac by the launcher, so after a restart or a sleep the first beat catches up
// from the last one. The beat itself (`beat`) reads cheaply first and wakes no model unless something needs words.
//
// The clock is injectable, so sleep, restart and the timer are tested with a fake one.
export const BEAT_EVERY_MS = 15 * 60_000;
export const TICK_MS = 60_000;
/** A tick this much later than expected means the Mac slept (or the page was frozen) in between. */
export const WAKE_JUMP_MS = 2 * 60_000;

export type BeatReason = 'start-up' | 'wake' | 'timer';
export interface HeartbeatState { lastBeatAt: number | null; lastReason: BeatReason | null; beats: number }
export interface HeartbeatClock { now(): number; set(fn: () => void, ms: number): unknown; clear(id: unknown): void }
export interface HeartbeatDeps {
  clock?: HeartbeatClock;
  load(): Promise<HeartbeatState | null>;
  save(s: HeartbeatState): Promise<unknown> | unknown;
  /** One beat. `since`: the previous beat (null on the very first), so a beat after sleep catches up from there. */
  beat(reason: BeatReason, since: number | null): Promise<unknown> | unknown;
}
const realClock: HeartbeatClock = { now: () => Date.now(), set: (fn, ms) => { const t = setTimeout(fn, ms); (t as { unref?: () => void }).unref?.(); return t; }, clear: id => clearTimeout(id as ReturnType<typeof setTimeout>) };   // never keeps a process alive

export function createHeartbeat(d: HeartbeatDeps) {
  const clock = d.clock ?? realClock;
  let state: HeartbeatState = { lastBeatAt: null, lastReason: null, beats: 0 };
  let timer: unknown = null, expected = 0, running = false, beating: Promise<void> | null = null;

  async function beat(reason: BeatReason): Promise<void> {
    if (beating) return beating;   // one beat at a time
    const since = state.lastBeatAt;
    beating = (async () => {
      try { await d.beat(reason, since); } catch { /* a failed beat is still a beat: the next one tries again */ }
      state = { lastBeatAt: clock.now(), lastReason: reason, beats: state.beats + 1 };
      try { await d.save(state); } catch { /* kept in memory until the next save */ }
    })().finally(() => { beating = null; });
    return beating;
  }
  function tick() {
    if (!running) return;
    const t = clock.now(), late = t - expected;
    expected = t + TICK_MS;
    timer = clock.set(tick, TICK_MS);
    if (late > WAKE_JUMP_MS) void beat('wake');
    else if (state.lastBeatAt == null || t - state.lastBeatAt >= BEAT_EVERY_MS) void beat('timer');
  }
  return {
    async start(): Promise<void> {
      if (running) return;
      running = true;
      try { const s = await d.load(); if (s) state = { lastBeatAt: s.lastBeatAt ?? null, lastReason: s.lastReason ?? null, beats: Number(s.beats) || 0 }; } catch { /* first run */ }
      expected = clock.now() + TICK_MS;
      timer = clock.set(tick, TICK_MS);
      await beat('start-up');
    },
    stop(): void { running = false; if (timer != null) clock.clear(timer); timer = null; },
    state: (): HeartbeatState => ({ ...state }),
    /** For a test or "check now": one beat, as the timer would. */
    beatNow: (reason: BeatReason = 'timer') => beat(reason),
  };
}

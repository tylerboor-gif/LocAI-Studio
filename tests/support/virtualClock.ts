// One virtual clock for tests that would otherwise sit out production waits (an 8 s self-test, a 400 ms poll, a 4 s hold).
// setTimeout, setInterval and Date are node:test mock timers, moved 1 ms per event loop turn: every wait keeps its length and
// its order against the others, and takes no real time. "Nothing happens for 2 s" still means 2 s passed on this clock.
//
// The clock stands still while a hash is being made (crypto.subtle.digest works on another thread, in real time), so a slow
// machine cannot make a time limit pass first. Other work outside this thread (a child process, a socket, a file read) is not
// waited for: run a scenario that needs it before starting the clock.
import { mock } from 'node:test';

/** Virtual time stops after this long, so a scenario that never finishes ends on the test's own limits, not never. */
const LIMIT_MS = 600_000;

/** Start the clock at the present time. Returns the function that puts the real one back. */
export function startVirtualClock(): () => void {
  const subtle = globalThis.crypto.subtle, digest = subtle.digest;
  let running = true, elapsed = 0, hashing = 0;
  subtle.digest = async (...args: Parameters<SubtleCrypto['digest']>) => { hashing++; try { return await digest.apply(subtle, args); } finally { hashing--; } };
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.now() });
  const turn = () => {
    if (!running || elapsed >= LIMIT_MS) return;
    if (!hashing) { elapsed++; mock.timers.tick(1); }
    setImmediate(turn);
  };
  setImmediate(turn);
  return () => { running = false; mock.timers.reset(); subtle.digest = digest; };
}

// ── ambient/wakeTest.ts (v6.8.8 Gate T, item 3) — the owner's wake test: wakes and misses, on screen only ─────────────────
// Ty arms Ambient listening as a wake test with one phrase ("Hey TIA"), says it ten times with some ordinary talk in
// between, and sees how many times it woke and how many it did not. While the test runs LocAI Voice answers nothing and
// passes nothing on: each utterance arrives here only as "woke" or "did not wake", and a miss carries the first letters of
// the word where her name was expected (for example "te…", "ti…"), so Ty and the planner can choose her spellings.
//
// The tally lives in this module's memory for the page that ran the test and nowhere else: it is never stored, logged,
// exported, sent or put in a receipt, and it is gone when LocAI restarts or the next test starts. What Ty can paste back
// (wakeTestSummary) is the counts and those letter stubs only.
export interface WakeMiss { stub: string; greeted: boolean }
export interface WakeTestTally { phrase: string; wakes: number; misses: WakeMiss[]; startedAt: number | null }

const MAX_MISSES = 80;
let tally: WakeTestTally | null = null, revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) f(); };
export const wakeTestTally = (): WakeTestTally | null => tally;
export const wakeTestRevision = () => revision;
export const subscribeWakeTest = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** A new run: the last run's tally is dropped. */
export function beginWakeTest(phrase: string, now = Date.now()): void { tally = { phrase: phrase.trim().slice(0, 40), wakes: 0, misses: [], startedAt: now }; changed(); }
export function clearWakeTest(): void { tally = null; changed(); }

/** One utterance's result from LocAI Voice. Only a boolean and at most two letters are kept, whatever arrives. */
export function noteWakeTestEvent(e: Record<string, unknown>): void {
  if (!tally) return;
  if (e.woke === true) tally = { ...tally, wakes: tally.wakes + 1 };
  else {
    const stub = typeof e.stub === 'string' && /^[a-z0-9]{0,2}$/.test(e.stub) ? e.stub : '';
    tally = { ...tally, misses: [...tally.misses, { stub, greeted: e.greeted === true }].slice(-MAX_MISSES) };
  }
  changed();
}
/** How one miss reads on screen: "hey te…" when a greeting led, else "te…". */
export const missLabel = (m: WakeMiss): string => `${m.greeted ? 'hey ' : ''}${m.stub}…`;
/** What Ty pastes back: counts and letter stubs only. */
export function wakeTestSummary(t: WakeTestTally, echoCancellation?: boolean): string {
  const misses = t.misses.length ? ` (${t.misses.map(missLabel).join(', ')})` : '';
  const echo = echoCancellation === undefined ? '' : ` (echo cancellation ${echoCancellation ? 'on' : 'off'})`;
  if (t.wakes + t.misses.length === 0) return `Wake test, “${t.phrase}”${echo}: heard nothing`;
  return `Wake test, “${t.phrase}”${echo}: woke ${t.wakes}, did not wake ${t.misses.length}${misses}`;
}
/** A finished test that counted nothing heard nothing: say so, and name echo cancellation first when it is on (with it on,
 *  LocAI Voice can hear nothing at all on some microphones). */
export const nothingHeardLine = (echoCancellation: boolean): string => echoCancellation
  ? 'It heard nothing. Echo cancellation is on: switch it off in TAI Voice (the microphone’s echo-cancellation test) and run the wake test again.'
  : 'It heard nothing. Check that the right microphone is chosen in TAI Voice and that it is not muted, then run the wake test again.';

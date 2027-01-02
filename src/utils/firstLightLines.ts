// ── firstLightLines.ts (v6.9 session 4, Gate A3) — what she says as First Light ends ──────────────────────────────────
// Her own voice says the next of these, live. When it cannot (not loaded yet, or it fails), the one line recorded in it
// (public/audio/first-light/voice.mp3) plays instead, with its own words shown. No other voice ever stands in.
export const WELCOME_LINES: readonly string[] = Object.freeze([
  'Welcome back, boss. What are we working on today?',
  'Good to see you, boss. Everything’s warmed up and ready.',
  'Systems online, boss. Where are we starting today?',
  'All quiet on the home front, boss. What’s first on the board?',
  'I’m here, boss. Point the way.',
  'Ready when you are, boss. What are we building today?',
  'Good to have you back, boss. What’s on the docket?',
]);
/** The line that is recorded: `voice.mp3` says exactly this. */
export const RECORDED_LINE = 0;
export const LAST_LINE_KEY = 'locai:first-light:line:v1';
const last = (): number => { try { const v = globalThis.localStorage?.getItem(LAST_LINE_KEY); return v != null && /^\d+$/.test(v) && Number(v) < WELCOME_LINES.length ? Number(v) : -1; } catch { return -1; } };
/** Says that everything is warm: only when the warm walk has finished with every part ready (house rule 4). */
export const WARM_LINE = 1;
/** The line whose turn it is: the one after the last she said, so none comes twice in a row. */
export function nextWelcomeLine(o: { allWarm?: boolean } = {}): number {
  const n = WELCOME_LINES.length, next = (last() + 1) % n;
  return next === WARM_LINE && !o.allWarm ? (next + 1) % n : next;
}
/** She said it. */
export function noteWelcomeLine(index: number): void { try { globalThis.localStorage?.setItem(LAST_LINE_KEY, String(index)); } catch { /* the next run starts from the first */ } }

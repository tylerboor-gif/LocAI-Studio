// ── mac/macCommand.ts (v6.8.8.7 session 4, Gate H) — what a Mac command is, in one pure place ──
// Read by the on-device command read (router/commandRead.ts) and the deep brain's tools (turn/deepTools.ts); run by
// mac/commands.ts. No imports, so the router can read it without loading the runner.
export const MEDIA_APPS = Object.freeze(['music', 'tv', 'spotify'] as const);
export const MEDIA_ACTIONS = Object.freeze(['play', 'pause', 'next', 'previous'] as const);
export type MediaApp = typeof MEDIA_APPS[number];
export type MediaAction = typeof MEDIA_ACTIONS[number];
export type MacCommand =
  | { kind: 'open_app'; name: string }
  | { kind: 'media'; app: MediaApp; action: MediaAction }
  | { kind: 'shortcut'; name: string; input?: string | null }
  /* v6.8.8.7 s4 (C1, C5): the timer: set (minutes, and a label when he gave one), cancel (by its label, or the only one),
     how long is left. */
  | { kind: 'set_timer'; minutes: number; label?: string | null }
  | { kind: 'cancel_timer'; label?: string | null }
  | { kind: 'time_left' };
/** Minutes a timer may run: from 5 seconds to 24 hours. */
export const TIMER_MIN_MINUTES = 5 / 60, TIMER_MAX_MINUTES = 24 * 60;
/** A timer's minutes as given (a number, or a numeric string), or null when out of range. Pure. */
export function timerMinutes(v: unknown): number | null {
  // v6.8.8.7 s5 (F2): the on-device read gives minutes as a string; its first decimal number is read ("1.5", "10 minutes").
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(/^\s*(\d+(?:\.\d+)?|\.\d+)/.exec(v)?.[1] ?? NaN) : NaN;
  return Number.isFinite(n) && n >= TIMER_MIN_MINUTES && n <= TIMER_MAX_MINUTES ? n : null;
}
/** A timer's label: at most 40 characters on one line, or null. Pure. */
export const timerLabel = (v: unknown): string | null => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/\btimer$/i, '').trim().slice(0, 40) : ''; return s || null; };
/** An app name as it may be sent to LocAI Senses: trimmed, one line, no path, at most 80 characters, else null. Pure. */
export function cleanAppName(v: unknown): string | null {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/\.app$/i, '') : '';
  return s && s.length <= 80 && !/[/\\\0]/.test(s) ? s : null;
}

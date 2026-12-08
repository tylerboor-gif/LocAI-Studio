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
  | { kind: 'shortcut'; name: string; input?: string | null };
/** An app name as it may be sent to LocAI Senses: trimmed, one line, no path, at most 80 characters, else null. Pure. */
export function cleanAppName(v: unknown): string | null {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/\.app$/i, '') : '';
  return s && s.length <= 80 && !/[/\\\0]/.test(s) ? s : null;
}

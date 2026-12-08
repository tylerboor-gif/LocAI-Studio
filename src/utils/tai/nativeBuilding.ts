// ── nativeBuilding.ts (v6.8.8.6 session 5B, R8) — the stage says when LocAI's Mac apps are building ──
/* At start the launcher builds the native apps whose sources changed (dev-local.mjs nativePreflight; build.mjs is in every
   app's source hash, so a change to it rebuilds all four, as on Ty's pull). Until they were built the stage showed nothing.
   The launcher's own status says whether a build is running and which apps are not fresh; the host reads it at start and
   while a build runs, and the stage shows one line. Nothing is guessed: no status, no line. */
import { nativeStatus, type NativeStatus } from './nativeClient';

const NAMES: Record<string, string> = { voice: 'LocAI Voice', senses: 'LocAI Senses', browser: 'LocAI Browser', shape: 'LocAI Shape' };
/** The stage's line for a status, or null when nothing is building or waiting to be built. Pure. */
export function nativeBuildingLine(s: Pick<NativeStatus, 'building' | 'build' | 'mode' | 'platform'> | null | undefined): string | null {
  if (!s || s.mode !== 'native' || s.platform !== 'darwin') return null;
  const waiting = Object.entries(s.build ?? {}).filter(([, b]) => b?.freshness && b.freshness !== 'fresh').map(([a]) => NAMES[a] ?? a);
  if (!s.building && !waiting.length) return null;
  const which = waiting.length ? ` (${waiting.join(', ')})` : '';
  return s.building ? `Building LocAI's Mac apps${which}. She can listen and look once they are built.` : `LocAI's Mac apps need building${which}; it starts on its own.`;
}
export const NATIVE_BUILD_POLL_MS = 2000;
/** The longest the host keeps asking (a stuck build is the launcher's to report, not the stage's). */
export const NATIVE_BUILD_WATCH_MS = 20 * 60_000;
/** Read the status at start and every NATIVE_BUILD_POLL_MS while a line is shown; `onLine` gets each change. Returns stop. */
export function watchNativeBuilding(onLine: (line: string | null) => void, deps: { status?: () => Promise<NativeStatus>; pollMs?: number; watchMs?: number; now?: () => number } = {}): () => void {
  const read = deps.status ?? nativeStatus, now = deps.now ?? Date.now, until = now() + (deps.watchMs ?? NATIVE_BUILD_WATCH_MS);
  let stopped = false, last: string | null | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  const tick = async () => {
    let line: string | null = null;
    try { line = nativeBuildingLine(await read()); } catch { line = null; }
    if (stopped) return;
    if (line !== last) { last = line; onLine(line); }
    if (line && now() < until) timer = setTimeout(() => void tick(), deps.pollMs ?? NATIVE_BUILD_POLL_MS);
  };
  void tick();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}

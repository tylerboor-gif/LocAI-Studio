// ── mac/browsers.ts (v6.8.8.8 session 3, Gate C, C3) — the browsers on this Mac, for the command read's browser question ──
// The read's browser question chooses "default" or one of the browsers on this Mac (router/commandRead.ts detailQuestion),
// so a browser he names is one that is installed. LocAI Senses lists them (`apps` module, op `browsers`: the apps macOS
// says can open a web address); the list is kept here for ten minutes and read again in the background, so no turn waits.
import { nativeInvoke } from '../nativeClient';

export const BROWSERS_KEEP_MS = 10 * 60_000;
let kept: { names: string[]; at: number } | null = null, reading: Promise<void> | null = null;
/** The browser names macOS reported (at most eight, one line each), or none. Pure. */
export const browserNamesOf = (r: unknown): string[] => ((r as { browsers?: Array<{ name?: unknown }> } | null)?.browsers ?? [])
  .map(b => (typeof b?.name === 'string' ? b.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '')).filter(Boolean).filter((n, i, all) => all.indexOf(n) === i).slice(0, 8);
async function refresh(read: typeof nativeInvoke): Promise<void> {
  reading ??= read<{ browsers: Array<{ name: string }> }>('senses', 'apps', 'browsers', {}, { deadlineMs: 5000 })
    .then(r => { kept = { names: browserNamesOf(r.result), at: Date.now() }; }, () => { kept = { names: kept?.names ?? [], at: Date.now() }; })
    .finally(() => { reading = null; });
  return reading;
}
/** The browsers known now (none until the first list arrives); an old list is read again in the background. */
export function browserNamesNow(now = Date.now(), read: typeof nativeInvoke = nativeInvoke): string[] {
  if (!kept || now - kept.at > BROWSERS_KEEP_MS) void refresh(read);
  return kept?.names ?? [];
}
export function resetBrowsersForTests(): void { kept = null; reading = null; }

import { execFile } from 'node:child_process';
import { invokeNative } from './native-client.mjs';
import { sleep } from './launcher-client.mjs';
// The local native rehearsal page, in its OWN Chrome window: a tab in the LocAI window would change that window's
// title whenever the owner switches tabs, and the host refuses a window whose identity changed.
export const DUMMY_URL = 'http://localhost:5173/hands-native-simulation.html';
export const DUMMY_TITLE = 'LocAI native rehearsal — SIMULATION';
async function dummyWindows(ctx) {
  const r = await invokeNative(ctx, 'imageSource', 'targets');
  if (r.notRunning) return null;
  return (r.body?.result?.targets ?? []).filter(t => t.kind === 'window' && t.applicationBundleId === 'com.google.Chrome' && String(t.title ?? '').startsWith(DUMMY_TITLE));
}
const openInChrome = url => new Promise(resolve => execFile('open', ['-na', 'Google Chrome', '--args', '--new-window', url], { timeout: 15000 }, err => resolve(!err)));
/** `{ target, opened }` for exactly one dummy window, or `{ code }` saying what the owner needs to change. */
export async function ensureDummyWindow(ctx) {
  let found = await dummyWindows(ctx);
  if (found === null) return { code: 'LOCAI_NOT_RUNNING' };
  if (found.length > 1) return { code: 'CLOSE_EXTRA_DUMMY_WINDOWS' };
  if (found.length === 1) return { target: found[0], opened: false };
  if (!await (ctx.openImpl ?? openInChrome)(DUMMY_URL)) return { code: 'CHROME_NOT_OPENED' };
  for (let i = 0; i < 20; i++) {
    await (ctx.delayImpl ?? sleep)(500);
    found = await dummyWindows(ctx);
    if (found?.length === 1) return { target: found[0], opened: true };
    if (found?.length > 1) return { code: 'CLOSE_EXTRA_DUMMY_WINDOWS' };
  }
  return { code: 'DUMMY_WINDOW_NOT_FOUND' };
}

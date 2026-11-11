import { execFile } from 'node:child_process';
import { invokeNative } from './native-client.mjs';
import { sleep } from './launcher-client.mjs';
import { KIT_ROOT } from '../kit.mjs';
import { openPracticeChrome } from '../../tai-native/practice-chrome.mjs';
// The local native rehearsal page, in LocAI's separate practice Chrome (v6.8.7 R3): its own window and its own profile
// folder, started with renderer accessibility on. The owner's own Chrome windows are never used for the rehearsal.
export const DUMMY_URL = 'http://localhost:5173/hands-native-simulation.html';
export const DUMMY_TITLE = 'LocAI native rehearsal — SIMULATION';
export const PRACTICE_PROFILE_SUFFIX = '/.locai/hands/chrome-profile';
const processArgs = pid => new Promise(resolve => execFile('ps', ['-o', 'args=', '-p', String(pid)], { timeout: 5000 }, (err, out) => resolve(err ? '' : String(out))));
/** True when this pid's command line carries LocAI's practice profile folder. */
export const isPracticeArgs = args => /--user-data-dir=\S*\/\.locai\/hands\/chrome-profile\/?(\s|$)/.test(args);
async function dummyWindows(ctx) {
  const r = await invokeNative(ctx, 'imageSource', 'targets');
  if (r.notRunning) return null;
  const all = (r.body?.result?.targets ?? []).filter(t => t.kind === 'window' && t.applicationBundleId === 'com.google.Chrome' && String(t.title ?? '').startsWith(DUMMY_TITLE));
  const practice = [];
  for (const w of all) if (isPracticeArgs(await (ctx.processArgs ?? processArgs)(w.pid))) practice.push(w);
  return { practice, ownChrome: all.length - practice.length };
}
/** `{ target, opened, ownChrome }` for exactly one practice window, or `{ code }` saying what the owner needs to change. */
export async function ensureDummyWindow(ctx) {
  let found = await dummyWindows(ctx);
  if (found === null) return { code: 'LOCAI_NOT_RUNNING' };
  if (found.practice.length > 1) return { code: 'CLOSE_EXTRA_DUMMY_WINDOWS' };
  if (found.practice.length === 1) return { target: found.practice[0], opened: false, ownChrome: found.ownChrome };
  const opened = await (ctx.openPractice ?? (url => openPracticeChrome({ selfRoot: KIT_ROOT, url })))(DUMMY_URL);
  if (!opened?.ok) return { code: 'CHROME_NOT_OPENED' };
  for (let i = 0; i < 20; i++) {
    await (ctx.delayImpl ?? sleep)(500);
    found = await dummyWindows(ctx);
    if (found?.practice.length === 1) return { target: found.practice[0], opened: true, ownChrome: found.ownChrome };
    if (found?.practice.length > 1) return { code: 'CLOSE_EXTRA_DUMMY_WINDOWS' };
  }
  return { code: 'DUMMY_WINDOW_NOT_FOUND' };
}

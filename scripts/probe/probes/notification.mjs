// Probe (#88): Mac notification banners. "Requested" is not "shown" (house rule 4).
//
// Two parts:
//  1. Settings, read-only: does macOS list Google Chrome in Notifications, and with which flags. Numbers only.
//     The flag meanings are best-effort (Apple does not document them); the raw value is kept so it can be re-read.
//  2. Owner check, only when the owner is at the keyboard: the owner presses "Run now" on an automation that
//     notifies, then answers whether a banner appeared. Without an answer the probe says NOT RUN, never PASS.
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const CHROME = 'com.google.Chrome';
export function chromeSettings(json) {
  const app = (Array.isArray(json?.apps) ? json.apps : []).find(a => a?.['bundle-id'] === CHROME);
  if (!app || !Number.isFinite(app.flags)) return { chromeListed: false };
  const flags = app.flags;
  return { chromeListed: true, chromeFlags: flags, chromeAllowed: (flags & (1 << 25)) !== 0, chromeAlertStyle: (flags >> 3) & 7 };
}

export async function run(ctx) {
  const exec = ctx.exec ?? ((cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 10000 }));
  const r = exec('plutil', ['-convert', 'json', '-o', '-', join(homedir(), 'Library', 'Preferences', 'com.apple.ncprefs.plist')]);
  let metrics = { settingsReadable: false };
  if (r.status === 0) { try { metrics = { settingsReadable: true, ...chromeSettings(JSON.parse(r.stdout)) }; } catch { /* unreadable stays false */ } }
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED', metrics };
  const answer = await ctx.ask([
    'Notification check (#88).',
    'In LocAI, open Automations and press "Run now" on an automation that sends a Mac notification.',
    'Did a banner appear on screen within about 10 seconds? Type y (yes), n (no) or s (skip):',
  ].join('\n'));
  const a = String(answer ?? '').trim().toLowerCase();
  if (a === 'y' || a === 'yes') return { status: 'pass', code: 'OWNER_SAW_BANNER', metrics };
  if (a === 'n' || a === 'no') return { status: 'fail', code: 'OWNER_NO_BANNER', metrics };
  return { status: 'not-run', code: 'OWNER_SKIPPED', metrics };
}

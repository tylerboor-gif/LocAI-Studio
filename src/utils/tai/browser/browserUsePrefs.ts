// ── browser/browserUsePrefs.ts (v6.8.8.10 session 4, Gate B1) — his standing switch for computer use inside LocAI Browser ──
// [Ty, 12-20: "Provider Computer Use strictly inside LocAI Browser, off by default".] One switch, "Browser computer use"
// (no brain named on it, as the s4 0.5 switches; Ty 12-21), off until he turns it on, kept locally (a choice, never content), under Abilities › Overview › Spending
// money and Zero-egress (Zero-egress turns it off and restores it). With it on, the paid brain (Claude or Gemini on Apple +
// Paid Cloud) may work through a web errand in LocAI Browser (browser/computerUse.ts), and a realtime voice may ask for one
// (web_errand) when Tools in cloud voice sessions is on too. What it may do there is fixed in code, not by this switch:
// read, open https pages, type and press interact-tier controls; every sign-in, payment and final action stops for him
// (browser/computerUseDriver.ts). His standing switch is the task's approval for those interact-tier steps.
// Unreadable or damaged: off (fail closed).
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { loadCloudPrefs } from '../cloudPrefs';

export const BROWSER_USE_KEY = 'locai:tai:browser-use:v1';
const listeners = new Set<() => void>();
let revision = 0;
/** His saved choice (absent, damaged or unreadable: off). Pure over storage. */
export function browserUseChosen(): boolean {
  try { const raw = taiPrefGet(BROWSER_USE_KEY); if (raw == null) return false; const o = JSON.parse(raw) as { on?: unknown }; return !!o && typeof o === 'object' && o.on === true; } catch { return false; }
}
export function setBrowserUse(on: boolean): void {
  try { taiPrefSet(BROWSER_USE_KEY, JSON.stringify({ on: on === true })); } catch { /* storage refused: the next read says off */ }
  revision++; for (const f of [...listeners]) f();
}
/** As it applies now: chosen, and Zero-egress off. */
export const browserUseAllowed = (): boolean => browserUseChosen() && !loadCloudPrefs().zeroEgress;
export const BROWSER_USE_OFF_LINE = 'Browser computer use is off (Abilities › Overview › Spending money), so LocAI did not open her browser for this. Say so.';
export const subscribeBrowserUse = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const browserUseRevision = () => revision;

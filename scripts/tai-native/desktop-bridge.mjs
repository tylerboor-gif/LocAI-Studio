// ── tai-native/desktop-bridge.mjs (v6.8.8.10 session 2, Gate A) — the Desktop Bridge's one set of rules ──
//
// What "this" is on his Mac, read only and only when a turn asks: the front Finder selection (paths and names, never a
// file's contents), the active tab of the front supported browser (its http(s) address and title, never the page, never
// a private or incognito window, never an app on his never-touch list), and the clipboard's plain text (on demand only,
// never polled, refused when it looks like a card number, a one-time code or a secret). LocAI Senses
// (Senses/DesktopBridgeRules.swift, held equal by a test), the stand-in (fixture-senses.mjs) and the page
// (src/utils/tai/senses/desktopBridge.ts) read these, so none of them holds its own list (house rule 22).
import { handsTypingRefusal } from './hands-acts.mjs';

/** The module's operations (native-operations.mjs reads this list). */
export const DESKTOP_BRIDGE_OPS = Object.freeze(['finderSelection', 'browserTab', 'clipboard']);
/** Each operation's standing consent (consent.mjs; off until he turns it on). */
export const DESKTOP_CONSENT_OF = Object.freeze({ finderSelection: 'desktop-finder', browserTab: 'desktop-browser', clipboard: 'desktop-clipboard' });
/** At most this many selected items are named. */
export const DESKTOP_FINDER_MAX_ITEMS = 20;
/** The clipboard's text is cut to this many characters. */
export const DESKTOP_CLIPBOARD_MAX_CHARS = 4000;
/** One read's script (Finder, the browser) is ended at this wall-clock deadline (Shared/AppleScriptRunner.swift). */
export const DESKTOP_SCRIPT_DEADLINE_MS = 5000;
/** The page waits this long for one read (the script's deadline and the app's own start). */
export const DESKTOP_PAGE_DEADLINE_MS = 8000;
/* v6.8.8.11 s2 (Gate C). Cause: the first time LocAI Senses asks Finder, Chrome or Safari anything, macOS shows its own Automation
   question, and the read's 5 s ended it before he could press Allow. An app that has not yet answered this build of LocAI
   Senses now gets the first-grant budget (an unanswered question is waited for); one that has keeps the live one. */
/** The Apple Event's own limit inside a script, in seconds: a live read's, and one that may be waiting on macOS's question. */
export const DESKTOP_EVENT_TIMEOUT_S = 4;
export const DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S = 28;
/** The script's wall-clock deadline while macOS may be asking him. */
export const DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS = 30000;
/** The page waits this long for any read that sends an Apple Event: it cannot know which app is in front or what this build has
 *  been allowed, and LocAI Senses ends an ordinary read at its own 5 s all the same. */
export const DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS = 35000;
export const DESKTOP_FINDER_ID = 'com.apple.finder';
/** The budget of one script to `app`: `first` when it has not answered this build yet, or he asked to test it. Pure. */
export function desktopReadBudget(app, confirmed, firstGrant = false) {
  const first = firstGrant === true || ![...confirmed].includes(app);
  return first ? { first, eventSeconds: DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S, deadlineMs: DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS } : { first, eventSeconds: DESKTOP_EVENT_TIMEOUT_S, deadlineMs: DESKTOP_SCRIPT_DEADLINE_MS };
}
/** The apps confirmed after one script. Added when the app itself answered, even with an error of its own; taken out when macOS
 *  refused (-1743, -1744); left alone when nothing is known (ended, no answer in time, not running). Pure.
 *  @param {{ answered?: boolean, errorNumber?: number | null }} o `answered`: the script finished and its app was asked. */
export function desktopConfirmedAfter(confirmed, app, { answered = false, errorNumber = null } = {}) {
  const rest = [...confirmed].filter((a) => a !== app).sort();
  if (errorNumber === -1743 || errorNumber === -1744) return rest;
  const told = errorNumber === null ? answered : ![-1712, -600, 0].includes(errorNumber);
  return told ? [...rest, app].sort() : [...confirmed].sort();
}
/** A title or a name is cut to this many characters. */
export const DESKTOP_NAME_MAX_CHARS = 300;
/** The browsers whose active tab may be read, by bundle id. */
export const DESKTOP_BROWSERS = Object.freeze({ 'com.google.Chrome': 'Google Chrome', 'com.apple.Safari': 'Safari' });
/** Marks of a secret in pasted text: an API key's or a token's own prefix, a private key's armour, a labelled password. */
export const DESKTOP_SECRET_PATTERNS = Object.freeze([
  /(?:^|[^A-Za-z0-9_-])sk-(?:live_|test_|proj-|ant-)?[A-Za-z0-9_-]{16,}/,
  /(?:^|[^A-Za-z0-9_])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /xox[abprs]-[A-Za-z0-9-]{10,}/,
  /(?:^|[^A-Za-z0-9])AKIA[0-9A-Z]{16}(?:[^A-Za-z0-9]|$)/,
  /AIza[0-9A-Za-z_-]{35}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:password|passwd|passcode|secret|api[_ -]?key|access[_ -]?token)\s*[:=]\s*\S{4,}/i,
]);
/** Why pasted text never leaves LocAI Senses, or null. A card number, a one-time code (the text alone four to eight
 *  digits, or a short text holding one with a word that names it a code) or a secret's mark. Pure. */
export function desktopClipboardRefusal(text) {
  const t = String(text ?? '');
  const hands = handsTypingRefusal(t);
  if (hands === 'card-number' || hands === 'one-time-code') return hands;
  if (t.trim().length <= 80 && /\b(?:code|otp|passcode|verification|pin)\b/i.test(t) && /(?:^|\D)\d{4,8}(?:\D|$)/.test(t)) return 'one-time-code';
  if (DESKTOP_SECRET_PATTERNS.some((p) => p.test(t))) return 'secret';
  return null;
}
/** The address as she may be told it: http or https only (no file, data, javascript or browser-internal page), at most
 *  2,000 characters, else null. Pure. */
export function desktopWebUrl(url) {
  const u = String(url ?? '').trim();
  if (u.length > 2000 || !/^https?:\/\/[^\s]+$/i.test(u)) return null;
  return u;
}
/* v6.8.8.13 s1 (A2). Cause: he talks to her in LocAI, so Chrome's front tab was often LocAI's own page, and "summarize this page"
   was answered with LocAI. Its own page is never the answer: in Chrome the next window's page is, front to back, incognito
   windows left out; with none, `reason: DESKTOP_OWN_TAB_REASON` and no address. (v6.9 S1: any window's or tab's, desktopFindPage.) */
/** At most this many windows are looked through for the page behind LocAI's own. */
export const DESKTOP_WINDOWS_MAX = 20;
export const DESKTOP_OWN_TAB_REASON = 'locai-tab';
/* v6.9 S1 (A2). Cause: only each window's active tab was looked at, and only when the front one was LocAI's. With LocAI and his pages in
   one window the answer was "locai-tab"; with a minimized or a utility window (developer tools, a settings page) first in Chrome's
   own order it was "not a web page" or an error, though his page stood right behind. Now Chrome's windows are looked through whenever
   the one in front shows no page he could mean, and the answer says where its page was found. */
/** At most this many tabs on each side of a window's active tab are looked at. */
export const DESKTOP_TABS_EACH_SIDE = 10;
/** Where a page that was not in front was found, as the answer's `reason`, the nearest to him first: the active tab of the next
 *  window; a tab that is not the active one (the nearest to the active tab, the one on its right first); a minimized window's. */
export const DESKTOP_FOUND = Object.freeze(['next-window', 'other-tab', 'minimized-window']);
/** Whether an address is LocAI's own page: this Mac by its loopback names, on the port LocAI is open at (`port`, from the page that
 *  asks; '' when nobody says, and then any port). Another page of his own on this Mac is a page like any other. Pure. */
export const desktopIsOwnTab = (url, port = '') => new RegExp(`^https?://(?:localhost|127\\.0\\.0\\.1|\\[::1\\])${/^\d+$/.test(port) ? `:${port}` : '(?::\\d+)?'}(?:[/?#]|$)`, 'i').test(String(url ?? '').trim());
/** The page he most likely means among Chrome's tabs, LocAI's own and every page that is not on the web passed over; null when there is
 *  none. One tab a line, its parts between tab characters: the window's place front to back, 1 when it is minimized, the tab's steps
 *  from the active one (0 is the active tab), its address, its title. `reason`: where it was found (DESKTOP_FOUND); `others`: how many
 *  more pages were found as near as that. Pure. */
export function desktopFindPage(lines, port = '') {
  let best = null, others = 0;
  for (const line of String(lines ?? '').split('\n')) {
    const [window, minimized, steps, address, ...title] = line.split('\t');
    if (![window, minimized, steps].every((n) => /^-?\d{1,6}$/.test(n ?? ''))) continue;
    const url = desktopWebUrl(address), away = Number(steps);
    if (!url || desktopIsOwnTab(url, port)) continue;
    const place = [minimized !== '0' ? 2 : away !== 0 ? 1 : 0, Number(window), Math.abs(away), away < 0 ? 1 : 0];
    if (best && place[0] === best.place[0]) others += 1;
    const nearer = !best || (place.map((n, i) => n - best.place[i]).find((n) => n !== 0) ?? 0) < 0;
    if (!nearer) continue;
    if (best && place[0] !== best.place[0]) others = 0;
    best = { place, url, title: desktopLine(title.join(' ')) };
  }
  return best && { url: best.url, title: best.title, reason: DESKTOP_FOUND[best.place[0]], others };
}
/** One line, at most DESKTOP_NAME_MAX_CHARS characters. Pure. */
export const desktopLine = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DESKTOP_NAME_MAX_CHARS);

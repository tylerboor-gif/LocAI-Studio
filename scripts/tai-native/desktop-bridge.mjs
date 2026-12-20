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
/** One line, at most DESKTOP_NAME_MAX_CHARS characters. Pure. */
export const desktopLine = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DESKTOP_NAME_MAX_CHARS);

// ── scripts/tai-native/hands-acts.mjs (v6.8.8.8 session 9, Gates H1 and H2) — her hands in his apps, the one rule ──
//
// Ty, 12-09: "I don't need an approval simulator for every day work, common sense approval cards and steps for purchases".
// Consent follows what an act does, not which app it is in. This file is the rule the page (src/utils/tai/hands/appHands.ts)
// and the stand-in Senses (fixture-senses.mjs) read; LocAI Senses holds the same values in Senses/HandsRules.swift
// (compiled on Linux by tests/support/hands-rules/main.swift), and scripts/tai-native/hands-acts.test.mjs holds the two
// equal, as apple-tool-limits.mjs is held equal to AppleToolCalls.swift (house rule 22).
//
//   read, open          done when asked
//   type (making text)  his pill "Typing in your apps": "Ask first" (a card with exactly the text and the app) or "On her own"
//   send, delete, buy   not offered in this session at all
//   a secure field, a sensitive field, an app on his never-touch list: refused always

/** What each act needs. Session 9 adds reading and typing; pressing is session 10. */
export const HANDS_ACT_CONSENT = Object.freeze({ read: 'when-asked', open: 'when-asked', type: 'pill', send: 'not-offered', delete: 'not-offered', buy: 'not-offered' });
/** His pill for typing starts on "Ask first" [Ty, 12-12]. */
export const HANDS_TYPING_DEFAULT = 'ask';
/** H2.2: at most this many characters go in at one step (one Accessibility insertion). */
export const HANDS_TYPE_STEP_MAX_CHARS = 2000;
/** H1.2: the window's visible text she is given, at most this many characters (the rest is left out and she says so). */
export const HANDS_READ_MAX_CHARS = 6000;
/** H2.4: the apps on his never-touch list from the start [Ty agreed, 12-12]: Passwords, Keychain Access, System Settings,
 *  Terminal. By bundle id, never by window title. A safety list, not a phrase list. s9A (B7, Ty 12-13: "the never-touch
 *  list is his"): each can be paused or taken off like one he added, and restored; the page sends those as `pausedSeeds`. */
export const HANDS_NEVER_TOUCH_SEEDS = Object.freeze([
  Object.freeze({ bundleId: 'com.apple.Passwords', name: 'Passwords' }),
  Object.freeze({ bundleId: 'com.apple.keychainaccess', name: 'Keychain Access' }),
  Object.freeze({ bundleId: 'com.apple.systempreferences', name: 'System Settings' }),
  Object.freeze({ bundleId: 'com.apple.Terminal', name: 'Terminal' }),
]);
/** The names of a field that make it sensitive (HandsModule.swift's walk leaves its subtree out). A safety list. */
export const HANDS_SENSITIVE_NAMES = Object.freeze(['password', 'passcode', 'credit card', 'card number', 'security code', 'cvv', 'captcha', 'verification code', 'one-time code', 'otp']);

/** What an act needs, given his typing pill ('ask' | 'free'): 'done' (when asked), 'ask', 'free', or 'not-offered'. Pure. */
export function handsActConsent(act, typing = HANDS_TYPING_DEFAULT) {
  const rule = HANDS_ACT_CONSENT[act];
  if (rule === 'when-asked') return 'done';
  if (rule === 'pill') return typing === 'free' ? 'free' : 'ask';
  return 'not-offered';
}
/** Whether an app (by bundle id) is one she never touches: a seed he has not paused or taken off, or one he added. Pure.
 *  (Senses/HandsRules.swift handsNeverTouch, held equal.) The secure-field and sensitive-field rules hold whatever is on it. */
export function handsNeverTouch(bundleId, added = [], pausedSeeds = []) {
  const b = String(bundleId ?? '').toLowerCase();
  if (!b) return false;
  const paused = (Array.isArray(pausedSeeds) ? pausedSeeds : []).some((x) => String(x ?? '').toLowerCase() === b);
  return (HANDS_NEVER_TOUCH_SEEDS.some((s) => s.bundleId.toLowerCase() === b) && !paused) || (Array.isArray(added) ? added : []).some((x) => String(x ?? '').toLowerCase() === b);
}
/** s9A (B5): text as it is compared when typing is read back (HandsRules.swift handsReadBackFold, held equal): "--" one
 *  dash, every dash a hyphen, curly or angled double quotes straight, curly single quotes an apostrophe, "…" three dots. Pure. */
export function handsReadBackFold(text) {
  return String(text ?? '').replace(/--/g, '\u2014').replace(/\u2026/g, '...')
    .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033]/g, '"').replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/[\u2010-\u2015\u2212]/g, '-');
}
/** s9A (B5): typing is done only when the field holds the text, both folded alike, and grew by at least its length. Pure. */
export function handsReadBackHolds(before, after, text) {
  const b = handsReadBackFold(before), a = handsReadBackFold(after), t = handsReadBackFold(text);
  return !!t && a.includes(t) && a.length >= b.length + t.length;
}
/** Whether a field's names (label, description, placeholder, subrole) make it sensitive. Pure. */
export function handsSensitiveIdentity(identity) {
  const s = String(identity ?? '').toLowerCase();
  return s.includes('axsecuretextfield') || HANDS_SENSITIVE_NAMES.some((n) => s.includes(n));
}
/** A card number: 13 to 19 digits in a row (one space or dash allowed between digits) of which some 13 to 19 pass the
 *  Luhn check (as HandsRules.swift handsTypingRefusal walks them). Pure. */
const luhn = (d) => { let sum = 0; for (let i = 0; i < d.length; i++) { let n = d[d.length - 1 - i]; if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; } sum += n; } return sum % 10 === 0; };
function anyCard(d) {
  for (let len = 13; len <= Math.min(19, d.length); len++) for (let start = 0; start + len <= d.length; start++) if (luhn(d.slice(start, start + len))) return true;
  return false;
}
function cardNumberIn(text) {
  let run = [], seps = 0;
  for (const ch of String(text ?? '')) {
    if (ch >= '0' && ch <= '9') { run.push(Number(ch)); seps = 0; }
    else if ((ch === ' ' || ch === '-') && run.length && seps === 0) seps++;
    else { if (anyCard(run)) return true; run = []; seps = 0; }
  }
  return anyCard(run);
}
/** H2 (she never types a password, a card number or a one-time code, whatever she is told): why this text is refused, or
 *  null. A card number anywhere in it; or the whole text a code of 4 to 8 digits. Pure. */
export function handsTypingRefusal(text) {
  const t = String(text ?? '');
  if (!t.trim()) return 'empty';
  if (cardNumberIn(t)) return 'card-number';
  if (/^\d{4,8}$/.test(t.trim())) return 'one-time-code';
  return null;
}
/** H2.2: the text in steps of at most `max` characters, broken after a space where it can be. Pure. */
export function handsTypeSteps(text, max = HANDS_TYPE_STEP_MAX_CHARS) {
  const out = [];
  let rest = String(text ?? '');
  while (rest.length > max) {
    const cut = rest.lastIndexOf(' ', max - 1);   // a break after this space leaves the step within `max`
    const at = cut > max / 2 ? cut + 1 : max;
    out.push(rest.slice(0, at)); rest = rest.slice(at);
  }
  if (rest) out.push(rest);
  return out;
}

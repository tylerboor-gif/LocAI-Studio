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
//   press (a button or a menu item)   his pill "Pressing in your apps" (session 10), within H4's rule below
//   send, delete        in this build, always their own card (whatever the pill says)
//   pay, buy            not offered in this build
//   a secure field, a sensitive field, an app on his never-touch list: refused always
//
// v6.8.8.8 session 10 (H4) [Ty, 12-09 and 12-13]: a press is consented by what the control does. This is the policy of THIS
// build, while Ty gets used to her hands: a later build may let her earn more (a send or a delete on her own, a purchase with
// its card) once she has proven reliable. In this build, in this order:
//   1. a window holding a payment, password or other sensitive field: no press there at all (SENSITIVE_FIELD), said why;
//   2. a control named on the pay list: not offered;
//   3. a control named on the send or the delete list: its own card every time (the app, the window, the control, the kind);
//   4. any other press: his pill "Pressing in your apps", "Ask first" (the default) or "On her own".

/** What each act needs in this build (v6.8.8.8). Session 9 added reading and typing; session 10 pressing (H4). */
export const HANDS_ACT_CONSENT = Object.freeze({ read: 'when-asked', open: 'when-asked', type: 'pill', press: 'pill', send: 'card', delete: 'card', buy: 'not-offered' });
/** His pill for typing starts on "Ask first" [Ty, 12-12]. */
export const HANDS_TYPING_DEFAULT = 'ask';
/** s10 (H4): his pill for pressing starts on "Ask first" too. */
export const HANDS_PRESSING_DEFAULT = 'ask';
/** s10 (H4): the safety list of controls by what they do, in the order a control is classed (pay first). A control is of a
 *  kind when its name's words hold one of these as a run of whole words ("Send", "Pay Now", "Move to Trash", "Don't Save").
 *  A safety list (house rules allow it), not a reading of what he means. Pay is ready for a card in a later build. */
export const HANDS_CONTROL_SAFETY = Object.freeze({
  pay: Object.freeze(['pay', 'buy', 'purchase', 'checkout', 'check out', 'place order', 'order now', 'subscribe', 'donate', 'book now']),
  send: Object.freeze(['send', 'reply', 'forward', 'post', 'publish', 'share', 'submit']),
  // s10Z (F7): replace, overwrite, reset, sign out and log out ask on their own card too (each loses what was there).
  delete: Object.freeze(['delete', 'remove', 'erase', 'trash', 'discard', 'wipe', 'uninstall', 'revert', 'dont save', 'empty', 'clear', 'replace', 'overwrite', 'reset', 'sign out', 'log out']),
});
export const HANDS_CONTROL_KINDS = Object.freeze(['pay', 'send', 'delete']);
/** s10 (H2): at most this many controls are named back when a name matches none or more than one. */
export const HANDS_PRESS_NAMES_MAX = 5;
/** s10 (H3): at most this many enabled buttons are named after a window's text. */
export const HANDS_READ_CONTROLS_MAX = 25;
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

/** What an act needs, given its pill ('ask' | 'free': typing's for type, pressing's for press): 'done' (when asked), 'ask',
 *  'free', 'card' (its own card every time, in this build) or 'not-offered'. Pure. */
export function handsActConsent(act, pill = 'ask') {
  const rule = HANDS_ACT_CONSENT[act];
  if (rule === 'when-asked') return 'done';
  if (rule === 'pill') return pill === 'free' ? 'free' : 'ask';
  if (rule === 'card') return 'card';
  return 'not-offered';
}
/** s10 (H4): a control's name as words: accents and case folded, apostrophes dropped, split on what is not a letter or a
 *  digit (HandsRules.swift handsControlWords, held equal). Pure. */
export function handsControlWords(name) {
  return String(name ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['\u2019]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
/** s10 (H4): which kind a control is ('pay', 'send', 'delete'), or null: the first kind, in that order, one of whose entries
 *  is a run of whole words of its name. s10Z (F7): a menu path is classed by every item of it, so an item under "Revert To"
 *  or "Share" is classed by its menu too ("File › Revert To › Last Saved Version" is delete); before, by its last item only,
 *  it got no card. Pure. */
export function handsControlCategory(name) {
  const items = String(name ?? '').split(HANDS_PATH_SEPARATOR).map((x) => x.trim()).filter(Boolean).map(handsControlWords);
  for (const kind of HANDS_CONTROL_KINDS) {
    for (const entry of HANDS_CONTROL_SAFETY[kind]) {
      const run = handsControlWords(entry);
      for (const words of items) for (let i = 0; i + run.length <= words.length; i++) if (run.every((w, j) => words[i + j] === w)) return kind;
    }
  }
  return null;
}
/** s10 (H2): the separators of a menu path ("File › New", "File > New", "File -> New", "File / New"). */
export const HANDS_PATH_SEPARATOR = /\s*(?:\u203a|->|>|\/)\s*/;
/* v6.8.8.10 s1 (Gate B, Ty 12-19/12-20: earned autonomy, "immediately toggleable regardless of count"). Sending and deleting
   each have his own pill: 'ask' (its own card every time, as before; the default) or 'free' (on her own). Only those two
   kinds can be relaxed (HANDS_RELAXABLE): a sensitive window is refused first and pay or buy is never offered, whatever any
   pill says; a never-touch app and a secure or sensitive field are refused before any press (LocAI Senses). */
export const HANDS_RELAXABLE = Object.freeze(['send', 'delete']);
/** Gate B: his pill per relaxable kind, as a list of the kinds he set to 'free' (an unknown kind is never freed). Pure. */
export const handsRelaxedKinds = (relaxed) => (Array.isArray(relaxed) ? HANDS_RELAXABLE.filter((k) => relaxed.includes(k)) : HANDS_RELAXABLE.filter((k) => relaxed?.[k] === 'free'));
/** s10 (H4): what a press needs, in H4's order: 'refused' (a sensitive window), 'not-offered' (pay), for send or delete
 *  'card' (its own card) unless his pill for that kind is 'free' (Gate B: `relaxed`, { send?: 'ask' | 'free', delete?: … } or
 *  the list of kinds set free), else his pressing pill ('ask' or 'free'). Pure. (HandsRules.swift handsPressConsent, held equal.) */
export function handsPressConsent(category, pressing = HANDS_PRESSING_DEFAULT, windowSensitive = false, relaxed = {}) {
  if (windowSensitive) return 'refused';
  if (category === 'pay') return 'not-offered';
  if (category === 'send' || category === 'delete') return handsRelaxedKinds(relaxed).includes(category) ? 'free' : 'card';
  return pressing === 'free' ? 'free' : 'ask';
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
/** s10Z (F2): a place she may put the cursor herself when nothing usable has the focus: a text area or a text field (not a
 *  search field: that is for searching, not for his text; never a secure one or one whose names make it sensitive), enabled,
 *  offering Accessibility's own insertion at its selection. Pure (HandsRules.swift handsTypingPlace, held equal). */
export const HANDS_TYPING_PLACE_ROLES = Object.freeze(['AXTextArea', 'AXTextField']);
export const HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT = Object.freeze(['AXSearchField', 'AXSecureTextField']);
export function handsTypingPlace({ role = '', subrole = '', identity = '', enabled = false, insertable = false } = {}) {
  if (!HANDS_TYPING_PLACE_ROLES.includes(role) || HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT.includes(subrole) || !enabled || !insertable) return false;
  return !handsSensitiveIdentity(`${identity} ${subrole}`);
}
/** s10Z (F2): at most this many places are counted in one window (her line says "more than" past it). */
export const HANDS_TYPING_PLACES_MAX = 9;
/** s10Z (F2): her line when the window holds more than one place to type: how many, and that he picks one. Pure. */
export function handsPlacesLine(count, app) {
  const n = count > HANDS_TYPING_PLACES_MAX ? `more than ${HANDS_TYPING_PLACES_MAX}` : String(count);
  return `I found ${n} places to type in the ${app} window. Click the one you want, then ask again. Nothing was typed.`;
}
/** v6.8.8.9 s5 (H1): the readiness codes a typing refusal carries (`ready`), as HandsRules.swift handsReadyCodes. */
export const HANDS_READY_CODES = Object.freeze(['no-focused-field', 'not-a-text-field', 'no-insertion', 'no-window', 'no-document', 'dialog', 'sensitive-field', 'no-place', 'places-many', 'walk-out-of-time', 'cursor-not-placed']);
/* v6.8.8.9 s6 (H2). Cause (tai-mxt5exkj-v3qpqu: "Finder has no document open. Make a new one and ask again."): a refusal she
   could cure herself told him to do what he had asked her to do. These readiness codes are handed back, in one plain clause,
   to the brain that made the call, for one more round of her calls (src/utils/tai/turn/deepTools.ts; the on-device read's
   hand-off, mac/commands.ts runReadCommands). `sensitive-field`, `dialog` and `places-many` are never sent back. */
export const HANDS_CURABLE_CODES = Object.freeze(['no-document', 'no-window', 'no-place', 'no-focused-field']);
/** H2: what the brain is told of a curable refusal, one plain clause (no word of his). Pure. */
export function handsCureClause(code, app) {
  const name = String(app || 'the app');
  switch (code) {
    case 'no-document': return `${name} had no document open, so nothing was typed.`;
    case 'no-window': return `${name} had no window open, so nothing was typed.`;
    case 'no-place': return `there was no place to type in the ${name} window, so nothing was typed.`;
    case 'no-focused-field': return `nothing in ${name} was ready for text, so nothing was typed.`;
    default: return '';
  }
}
/** Her line when the app is not ready for text, by the readiness code, as HandsFront.swift handsNotReadyLine (H3, H5: the
 *  walk's outcome in one plain clause). Pure. */
export function handsNotReadyLine(why, name) {
  switch (why) {
    case 'sensitive-field': return 'That field is sensitive, so she will not type there.';
    case 'no-focused-field': return `Nothing in ${name} is ready for text: click where the text should go.`;
    case 'no-window': return `${name} has no window open.`;
    case 'no-document': return `${name} has no document open.`;   // v6.8.8.9 s6 (H2): she makes one herself first (HANDS_CURABLE_CODES)
    case 'dialog': return `${name} has a dialog open. Close it and ask again.`;
    case 'no-place': return `There was nowhere to type in ${name} that she can use: click where the text should go.`;
    case 'walk-out-of-time': return `I ran out of time looking for where to type in ${name}.`;
    case 'cursor-not-placed': return `${name} did not take the cursor where she put it: click where the text should go.`;
    default: return `${name} does not let her type there: it offers no text insertion she can use.`;
  }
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

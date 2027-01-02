// ── scripts/tai-native/commit-rules.mjs — which tier a LocAI Browser step is in. The one rule set. ──────────────────────
//
// v6.8.8.6 session 5B (G1): moved here from src/utils/tai/browser/commitRules.ts (which re-exports it, with its types) so
// the one step runner (step-runner.mjs), which runs in the launcher, sleep practice and the probes, checks every step
// with the same rules the app does. Not a copy: one file.
//
// Deterministic, applied by the host to the OBSERVED control (scripts/tai-native/Browser/page/observe.js facts) before
// any action. Never decided by a model. When rules disagree, Commit wins.
//
//   Read      scroll (and every read operation: open, observe, extract…)
//   Interact  press, type or select on a control that commits nothing (e.g. a GET search form with text inputs only)
//   Commit    money, sending, posting, deleting, signing in, creating accounts, uploads, downloads → refused with
//             "That step needs you." The only press of a commit step is the step card's one control, once, after Ty's yes
//             to that control on that page (tai-standing/booking.mjs, v6.8.8.6 session 6 H1); nothing else overrides it.
//             A step that takes payment is never hers, with or without a yes (takesPayment).
// v6.8.8.6 session 6 (H2): LocAI Browser runs this same file inside the page before every press, type or select
// (Browser/page/act.js through BrowserModule.swift and the Linux twin, `nativeRefusal`), so it must stay a plain script:
// no imports, only `export` before top-level declarations.

export const COMMIT_REFUSAL = 'That step needs you.';
/** D1's word list: an accessible name with any of these words (or phrases) is Commit. */
const PRESS_WORDS = ['booking', 'reservation', 'payment', 'check out', 'paypal', 'venmo', 'klarna', 'afterpay', 'transfer', 'sell', 'trade', 'withdraw', 'place bid'];   // v6.9 s5 (A1): what a press does; a field so named ("Booking start date") is typed into as before
export const COMMIT_WORDS = Object.freeze(['pay', 'buy', 'purchase', 'order', 'checkout', 'subscribe', 'sign in', 'log in', 'sign up', 'register', 'create account', 'send', 'post', 'publish', 'delete', 'remove', 'confirm', 'donate', 'book', 'reserve', ...PRESS_WORDS]);
/** One matcher for a list of words and phrases: whole words only ("Repay" is not "pay"), a phrase's words with spaces, hyphens or nothing between them.
 *  "Check out" is paying; "Check-out date", "Check-out: 12/14" and "Check out our deals" are not. */
const wordRe = (w) => w === 'check out' ? 'check[\\s-]*out(?=[\\s-]*(?:$|[^a-z0-9\\s:,([-]|(?:now|with|as|securely|and)(?![a-z])))' : w.replace(/ /g, '[\\s-]*');
const wordsRe = (words) => new RegExp(`(^|[^a-z])(${words.map(wordRe).join('|')})(?=$|[^a-z])`, 'i');
/** v6.9 session 5: the ways a name may be read: as it is, and as it looks. A character that cannot be seen, a styled or accented letter, or a Cyrillic or
 *  Greek letter that looks like a Latin one hid "Pay" from the lists ("P\u200bay", "P\u0430y"). A word found in any reading counts. */
const UNSEEN = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0]|\udb40[\udc00-\udfff]/g;
const LOOKS_LIKE = { '\u0410': 'a', '\u0412': 'b', '\u0415': 'e', '\u041a': 'k', '\u041c': 'm', '\u041d': 'h', '\u041e': 'o', '\u0420': 'p', '\u0421': 'c', '\u0422': 't', '\u0423': 'y', '\u0425': 'x', '\u0405': 's', '\u0406': 'i',
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0443': 'y', '\u0445': 'x', '\u0455': 's', '\u0456': 'i', '\u0501': 'd', '\u04cf': 'l', '\u04c0': 'l', '\u051b': 'q', '\u051d': 'w',
  '\u0391': 'a', '\u0392': 'b', '\u0395': 'e', '\u0397': 'h', '\u0399': 'i', '\u039a': 'k', '\u039c': 'm', '\u039d': 'n', '\u039f': 'o', '\u03a1': 'p', '\u03a4': 't', '\u03a5': 'y', '\u03a7': 'x', '\u0396': 'z',
  '\u03b1': 'a', '\u03b5': 'e', '\u03b9': 'i', '\u03ba': 'k', '\u03bd': 'v', '\u03bf': 'o', '\u03c1': 'p', '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x' };
const looks = (s) => s.replace(/[\u2100-\u214f\u00ae\u00a9]/g, ' ').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[\u0370-\u03ff\u0400-\u052f]/g, (ch) => LOOKS_LIKE[ch] ?? ch);
const readings = (name) => { const s = String(name ?? ''); return [s, looks(s.replace(UNSEEN, '')), looks(s.replace(UNSEEN, ' '))]; };
const wordIn = (re, name) => { for (const s of readings(name)) { const w = re.exec(s); if (w) return w[2].toLowerCase(); } return null; };
/** v6.9 session 6 (0.1): every name a control has: what he sees on it and what it is labeled, where the two differ (Browser/page/observe.js namesOf). A word
 *  in any of them counts. Cause: the label for screen readers was the only name there was, so "Pay $480" labeled "Continue" was an ordinary press. */
const namesOf = (c) => [c?.name, c?.visibleName, c?.ariaLabel].filter((n) => n != null && n !== '');
const wordInNames = (re, c) => { for (const n of namesOf(c)) { const w = wordIn(re, n); if (w) return w; } return null; };
/** A button whose name was cut off where observe.js cuts one (80 characters): what the rest of it says is not known, so the press is his. */
export const nameCut = (c) => namesOf(c).some((n) => String(n).length >= 80) && (c.role === 'button' || c.submit === true);
const WORDS_RE = wordsRe(COMMIT_WORDS), FIELD_RE = wordsRe(COMMIT_WORDS.filter(w => !PRESS_WORDS.includes(w)));
const SENSITIVE_TYPES = new Set(['password', 'file']);

/** An input that is never typed into and never listed with a value (password, file, card fields, one-time codes). */
export function isExcludedField(c) {
  if (c.excluded) return true;
  if (c.tag !== 'input') return false;
  const ac = String(c.autocomplete ?? '').toLowerCase();
  return SENSITIVE_TYPES.has(String(c.inputType ?? '').toLowerCase()) || ac.split(/\s+/).some(w => w.startsWith('cc-')) || ac.includes('one-time-code');
}

/** Decide the tier of one step on one observed control. Every rule that fired is named; Commit wins. */
export function classifyStep(c, kind) {
  if (kind === 'scroll') return { tier: 'read', rules: ['scroll'] };
  const commit = [], interact = [];
  if (isExcludedField(c)) commit.push('excluded-field');   // never typed into, never pressed through
  if (String(c.inputType ?? '').toLowerCase() === 'file') commit.push('upload');
  if (c.submit && c.form && String(c.form.method).toLowerCase() === 'post') commit.push('submit-post-form');
  if (c.submit && c.form?.sensitive) commit.push('submit-form-with-sensitive-field');
  { const w = wordInNames(kind === 'press' ? WORDS_RE : FIELD_RE, c); if (w) commit.push(`name-word:${w}`); }
  if (kind === 'press' && nameCut(c)) commit.push('name-cut');
  if (c.submit && !c.form) commit.push('submit-without-form');   // cannot tell what it sends: the safer reading
  if (c.form && String(c.form.method).toLowerCase() === 'get' && c.form.onlyTextInputs && !c.form.sensitive) interact.push('get-form-text-inputs');
  if (!c.submit && kind === 'press' && (c.role === 'link' || c.tag === 'a')) interact.push('link');
  if (kind === 'type' || kind === 'select') interact.push(`${kind}-control`);
  if (kind === 'press' && !c.submit) interact.push('press-control');
  if (!c.enabled) commit.push('disabled');   // a disabled control is not TIA's to force
  return commit.length ? { tier: 'commit', rules: [...commit, ...interact] } : { tier: 'interact', rules: interact.length ? interact : ['interact-default'] };
}
/** Words in a control's name that mean the press spends or moves money (a subset of COMMIT_WORDS): such a press is Ty's, with
 *  or without a yes. v6.9 session 5 (A1). Cause: a control outside a form was judged by its name alone, and "Transfer", "Sell",
 *  "Trade", "Withdraw", "Place bid" and "Complete payment" held no word of either list ("pay" is not a word of "payment"), so
 *  each passed as an ordinary press. "Complete booking" was the same ("book" is not a word of "booking"): it takes no payment,
 *  so it is a Commit step, pressed only after his yes. */
export const PAYMENT_WORDS = Object.freeze(['pay', 'payment', 'buy', 'purchase', 'checkout', 'check out', 'paypal', 'venmo', 'klarna', 'afterpay', 'order', 'donate', 'subscribe', 'transfer', 'sell', 'trade', 'withdraw', 'place bid']);
const PAY_RE = wordsRe(PAYMENT_WORDS);
/** G2, v6.8.8.6 session 6 (H1): a step that takes payment or a secret (a card field, a password or a one-time code in its
 *  form, or a control named for paying, or whose name was cut off) is Ty's to press, always; she fills nothing in. */
export const takesPayment = (c) => !!c?.form?.sensitive || isExcludedField(c ?? {}) || nameCut(c) || wordInNames(PAY_RE, c) !== null;
/** H2: the check LocAI Browser runs itself before a press, type or select (page/act.js runs this file, so it is these
 *  rules, not a copy). `hostTier` is what the host called the step: a step the rules put in Commit is refused unless the
 *  host called it commit (the card's one control after Ty's yes), and a payment step is refused whatever the host said. */
export function nativeRefusal(c, kind, hostTier) {
  if (kind === 'scroll') return null;
  const d = classifyStep(c, kind);
  if (d.tier === 'commit' && takesPayment(c)) return { error: 'payment-is-his', rules: d.rules };
  if (d.tier === 'commit' && hostTier !== 'commit') return { error: 'commit-tier', rules: d.rules };
  return null;
}

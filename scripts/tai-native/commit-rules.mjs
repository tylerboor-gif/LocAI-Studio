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
const PRESS_WORDS = ['booking', 'payment', 'transfer', 'sell', 'trade', 'withdraw', 'place bid'];   // v6.9 s5 (A1): what a press does; a field so named ("Booking start date") is typed into as before
export const COMMIT_WORDS = Object.freeze(['pay', 'buy', 'purchase', 'order', 'checkout', 'subscribe', 'sign in', 'log in', 'sign up', 'register', 'create account', 'send', 'post', 'publish', 'delete', 'remove', 'confirm', 'donate', 'book', 'reserve', ...PRESS_WORDS]);
/** One matcher for a list of words and phrases: whole words only ("Repay" is not "pay"), a phrase's words with spaces, hyphens or nothing between them. */
const wordsRe = (words) => new RegExp(`(^|[^a-z])(${words.map(w => w.replace(/ /g, '[\\s-]*')).join('|')})(?=$|[^a-z])`, 'i');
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
  { const w = (kind === 'press' ? WORDS_RE : FIELD_RE).exec(c.name ?? ''); if (w) commit.push(`name-word:${w[2].toLowerCase()}`); }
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
export const PAYMENT_WORDS = Object.freeze(['pay', 'payment', 'buy', 'purchase', 'checkout', 'order', 'donate', 'subscribe', 'transfer', 'sell', 'trade', 'withdraw', 'place bid']);
const PAY_RE = wordsRe(PAYMENT_WORDS);
/** G2, v6.8.8.6 session 6 (H1): a step that takes payment or a secret (a card field, a password or a one-time code in its
 *  form, or a control named for paying) is Ty's to press, always; she fills nothing in. */
export const takesPayment = (c) => !!c?.form?.sensitive || isExcludedField(c ?? {}) || PAY_RE.test(String(c?.name ?? ''));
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

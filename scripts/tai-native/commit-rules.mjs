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
//             "That step needs you." The only press of a commit step is the exact-terms card's one control, once, after
//             Ty's yes, on the practice site this Mac serves (tai-standing/booking.mjs); nothing else overrides it.

export const COMMIT_REFUSAL = 'That step needs you.';
/** D1's word list: an accessible name with any of these words (or phrases) is Commit. */
export const COMMIT_WORDS = Object.freeze(['pay', 'buy', 'purchase', 'order', 'checkout', 'subscribe', 'sign in', 'log in', 'sign up', 'register', 'create account', 'send', 'post', 'publish', 'delete', 'remove', 'confirm', 'donate', 'book', 'reserve']);
const WORDS_RE = new RegExp(`(^|[^a-z])(${COMMIT_WORDS.map(w => w.replace(/ /g, '[\\s-]*')).join('|')})(?=$|[^a-z])`, 'i');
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
  if (WORDS_RE.test(c.name ?? '')) commit.push(`name-word:${(WORDS_RE.exec(c.name ?? '')?.[2] ?? '').toLowerCase()}`);
  if (c.submit && !c.form) commit.push('submit-without-form');   // cannot tell what it sends: the safer reading
  if (c.form && String(c.form.method).toLowerCase() === 'get' && c.form.onlyTextInputs && !c.form.sensitive) interact.push('get-form-text-inputs');
  if (!c.submit && kind === 'press' && (c.role === 'link' || c.tag === 'a')) interact.push('link');
  if (kind === 'type' || kind === 'select') interact.push(`${kind}-control`);
  if (kind === 'press' && !c.submit) interact.push('press-control');
  if (!c.enabled) commit.push('disabled');   // a disabled control is not TIA's to force
  return commit.length ? { tier: 'commit', rules: [...commit, ...interact] } : { tier: 'interact', rules: interact.length ? interact : ['interact-default'] };
}
/** G2: a commit step that takes payment or a secret (a card field, a password, a one-time code in its form) is Ty's to
 *  press, always; she fills nothing in. */
export const takesPayment = (c) => !!c?.form?.sensitive || isExcludedField(c ?? {});

// ── browser/commitRules.ts (v6.8.7.1 D1, Gate 5) — which tier a LocAI Browser step is in. The one rule set. ─────────────
//
// Deterministic, applied by the host to the OBSERVED control (scripts/tai-native/Browser/page/observe.js facts) before
// any action. Never decided by a model. When rules disagree, Commit wins.
//
//   Read      scroll (and every read operation: open, observe, extract…)
//   Interact  press, type or select on a control that commits nothing (e.g. a GET search form with text inputs only)
//   Commit    money, sending, posting, deleting, signing in, creating accounts, uploads, downloads → refused in this
//             build with "That step needs you." No override exists.

/** The observed control, as observe.js lists it. */
export interface ObservedControl {
  ref: string; role: string; name: string; tag: string; enabled: boolean; excluded: boolean;
  inputType?: string; autocomplete?: string; submit?: boolean; targetOrigin?: string | null;
  form?: { method: string; sensitive: boolean; onlyTextInputs: boolean; actionOrigin: string | null } | null;
}
export type ActKind = 'press' | 'type' | 'select' | 'scroll';
export type Tier = 'read' | 'interact' | 'commit';
export interface TierDecision { tier: Tier; rules: string[] }

export const COMMIT_REFUSAL = 'That step needs you.';
/** D1's word list: an accessible name with any of these words (or phrases) is Commit. */
export const COMMIT_WORDS: readonly string[] = Object.freeze(['pay', 'buy', 'purchase', 'order', 'checkout', 'subscribe', 'sign in', 'log in', 'sign up', 'register', 'create account', 'send', 'post', 'publish', 'delete', 'remove', 'confirm', 'donate', 'book', 'reserve']);
const WORDS_RE = new RegExp(`(^|[^a-z])(${COMMIT_WORDS.map(w => w.replace(/ /g, '[\\s-]*')).join('|')})(?=$|[^a-z])`, 'i');
const SENSITIVE_TYPES = new Set(['password', 'file']);

/** An input that is never typed into and never listed with a value (password, file, card fields, one-time codes). */
export function isExcludedField(c: Pick<ObservedControl, 'tag' | 'inputType' | 'autocomplete' | 'excluded'>): boolean {
  if (c.excluded) return true;
  if (c.tag !== 'input') return false;
  const ac = String(c.autocomplete ?? '').toLowerCase();
  return SENSITIVE_TYPES.has(String(c.inputType ?? '').toLowerCase()) || ac.split(/\s+/).some(w => w.startsWith('cc-')) || ac.includes('one-time-code');
}

/** Decide the tier of one step on one observed control. Every rule that fired is named; Commit wins. */
export function classifyStep(c: ObservedControl, kind: ActKind): TierDecision {
  if (kind === 'scroll') return { tier: 'read', rules: ['scroll'] };
  const commit: string[] = [], interact: string[] = [];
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

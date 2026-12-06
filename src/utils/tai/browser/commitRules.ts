// ── browser/commitRules.ts (v6.8.7.1 D1, Gate 5) — which tier a LocAI Browser step is in. The one rule set. ─────────────
//
// v6.8.8.6 session 5B (G1): the rules live in scripts/tai-native/commit-rules.mjs so the one step runner (launcher, sleep
// practice, probes) and the app check every step with the same file. This module re-exports them with their types.
//
//   Read      scroll (and every read operation: open, observe, extract…)
//   Interact  press, type or select on a control that commits nothing (e.g. a GET search form with text inputs only)
//   Commit    money, sending, posting, deleting, signing in, creating accounts, uploads, downloads → refused with
//             "That step needs you." No override exists in the app.
export { COMMIT_REFUSAL, COMMIT_WORDS, isExcludedField, classifyStep, takesPayment } from '../../../../scripts/tai-native/commit-rules.mjs';
export type { ObservedControl, ActKind, Tier, TierDecision } from '../../../../scripts/tai-native/commit-rules.mjs';

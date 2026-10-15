# v6.8.4.1 R3 — Gemini Live start/stop freeze + Free/Paid rail separation

**Owner smoke accepted with documented exceptions. Full independent grid completed and FAILED (240/248); candidate remains unqualified. Bounded test/metadata recovery is tracked separately.**

## 1. Gemini Live start/stop freeze — root cause found and fixed

Owner recording 2026-10-15, frame-accurate analysis: after Start, the whole UI (orb, status strip, rail) froze 2.0 s,
1.6 s and 1.5 s during CONNECTING, then 1.8 s after Stop. The conversation itself was smooth. These are main-thread
long tasks, not a WebGL/orb-loop problem.

Cause: `hub.ts` subscribed to *every* durable-wallet publish app-wide. The Live session's own `tai-live:*` wallet
publishes ~4× on start (hydrate, admit, dispatch, settle) and once on stop. Each publish re-projected every Hub job
with a linear ledger scan per request. Cost scales with Hub history, which is why clean builder environments never
reproduced it. Once Hub requests exceed the 4,000-row ledger ring, evicted requests were re-recorded on every publish
(quadratic churn).

Fix:
- `durableBudget.ts` — listeners receive the changed wallet ids.
- `hub.ts` — projects only jobs whose own `hub:<jobId>:*` wallets changed; ledger rows looked up via a map built once
  per publish. The one-time post-load projection, previously triggered implicitly by the first unrelated publish,
  is now explicit.

Measured (headless, synthetic 20 jobs × 60 requests): one TAI wallet publish 22 ms → 0.4 ms. A 40 × 120 setup did not
finish within 4.5 min on the old code.

**Known, not changed (separate scope):** the ledger-ring churn still applies to Hub's *own* wallet publishes on large
histories. Touching it changes ledger semantics, so it should get its own build plan.

## 2. Free vs Paid consent (owner request)

Previously the controller, adapter and minter all required Paid financial authority (Advisory + Unknown exposure +
positive target) for Free too. Now there is one shared validator, `src/utils/tai/geminiLiveConsent.ts`:
- **Free:** exact profile/voice, explicit audio egress under Free terms, 1–5 min, tools off. No dollar authority.
- **Paid:** unchanged. Advisory + Unknown exposure + positive alert target required; Hard Stop refused.

Free sessions are still metered: an advisory system wallet with a $0 target, Unknown confidence, never shown as a free
invoice. `inferenceBroker.ts` gains an optional `BudgetRef.unknownApprovalSource`, so Free traces say
"Free-tier metering record …" instead of falsely claiming "Owner approved Unknown spend". Owner wallets are unchanged.

## 3. Rail (TaiConversation.tsx)

- **One tier card per profile.** Free has no folds and no target. Paid has an inline alert target and one
  "Pricing source" fold.
- **Session controls:** duration sits beside voice. "Check readiness" is tertiary, with its explanation in the tooltip.
- **Duplicated copy removed:** the repeated entitlement copy, the stray "Google native speech" line, and the
  live-session paragraphs, which are merged into one line.
- **Grok rail:** untouched.

## Verification performed (targeted)

- Typecheck and `npm run build` PASS.
- ESLint on changed files: findings identical to the baseline (all pre-existing).
- 36 targeted test files PASS:
  - Every live-session file.
  - All TAI/Test Lab mounted UI, plus app-root.
  - Gemini pricing/argon.
  - Hub economics/spend/recovery files.
  - `permanent-suites`.
- New tests: `tests/live-session/v6841-r3-gemini-start-freeze.ts` (4 checks; fails on the original code) and
  `tests/mounted-ui/v6841-r3-gemini-rail.tsx`. New claims `v6841.gemini_start_freeze` and `v6841.gemini_tier_consent`
  are registered in the claim delta, planIntent and the 6.8.4.1 manifest.
- Tests updated deliberately for the new contract:
  - `tai-provider-lifecycle` and `v684-live-accounts`: Free approval no longer carries financial fields.
  - `session-contract`: the controller import allowlist adds the pure helpers `geminiLiveConsent` and `abortable`.
    `abortable` was already imported and unlisted, so this assertion was failing on the baseline.

**Pre-existing failures, identical on the untouched baseline:**
- `mounted-ui/taui-stage` (expects "Tick the approval" in the Grok blocker).
- `bench-integrity/plan-intent` (`live-session` does not declare `v6841.provider_workflow`).
- `bench-integrity/v684-engineering-handoff`, which reads qualification receipts stripped from this slim copy.

**Owner smoke needed:**
- Start/Stop Gemini Free and Paid on the Mac. The orb should stay continuous through CONNECTING and after Stop.
- Visually review the new rail cards in light and dark mode.

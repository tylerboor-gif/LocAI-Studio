CLOUD-SOL — v6.8.4.2 R2 QUALIFICATION CORRECTIVE REISSUE

OWNER AUTHORIZATION:
Perform one surgical correction of the three independently
reproduced qualification failures.

Version remains v6.8.4.2.
No new features, broad audits, or unrelated redesign.

BASE:
tylerboor-gif/LocAI-Studio
fix/v6.8.4.2-r1-owner-smoke
Delivery commit: 7efae6d7dd05f9db1b0d46768499a12fe7c7ba3d
Frozen R1 product source: 65897796749b12256e15cf429dd1dc557660a946

Create a separate R2 branch.

INDEPENDENT RESULTS TO PRESERVE:
17 blocking suites
257 executed / 254 PASS / 3 FAIL
0 skipped, reused, unknown, or unrun
Version/typecheck/build PASS
Inherited lint: 346 errors / 194 warnings

The original qualification remains FAIL permanently.
Do not overwrite or relabel its evidence.


GATE A — DURABLE VERIFIER-REPAIR ECONOMICS

FAILED TEST:
tests/hub-execution/structured-protocol-boundary.tsx

FAILED ASSERTION:
lanea.repair_is_its_own_canonical_spend

Actual durable wallet operations:
planning
planning-repair
verifier

Expected additional operation:
verifier-repair

The test observed all four scripted transport turns.

IMPORTANT:
The failure occurs in economicSnapshot(), BEFORE the
subsequent getLedger() and total-spend assertions.

Do not assume this is merely asynchronous Ledger presentation.

SOURCE SEAMS ALREADY TRACED:
src/utils/hub.ts
src/utils/senders.ts
src/utils/geminiInteractionsEngine.ts
src/utils/inferenceBroker.ts
src/utils/durableBudget.ts
src/utils/ledger.ts

Run ONE isolated, instrumented, provider-free reproduction.

Capture for EACH of the four turns:
- operation/stage
- admitted economic request ID
- wallet identity
- dispatch and settlement state
- durable wallet request IDs
- cached wallet request IDs
- returned protocol-attempt request IDs
- canonical Ledger identities
- any storage/projection errors

Compare the failing assertion snapshot with the state
AFTER explicitly awaiting existing budget and Ledger flushes.

Establish whether the fourth request:
A. was never admitted;
B. was admitted but lost during hydration/reconciliation;
C. exists durably but was not yet published at assertion time.

Implement the smallest correction justified by that evidence.

Preserve strict financial admission, wallet authority,
provider settlement, idempotency, retries, cross-tab safety,
request correlation, and all historical receipts.

Do NOT:
- fabricate a fourth receipt;
- change prices or budget policy;
- weaken the four-operation assertion;
- insert arbitrary test sleeps;
- mark a missing economic request as zero-cost.

The repaired isolated test must establish all four
distinct wallet and Ledger records, exact correlations,
and reconciled totals.

Commit and PUSH Gate A. Report exact SHA and focused results.


GATE B — RELEASE NOTES REGRESSION

FAILED TEST:
tests/mounted-ui/app-root.tsx

The current test selects version labels using a strict
numeric-only regex.

Current application presentation is:
v6.8.4.2 R1

The selector skips it and eventually selects v6.0.0.

Fix the test to recognize the actual current candidate
and distinguish package version from corrective suffix.

Also update the stale expected current release description.

Preserve historical release notes and strict current-version
identity assertions. Do not rewrite history or hide old entries.

Focused test must PASS.

Commit and PUSH Gate B. Report exact SHA.


GATE C — SPEND SAVINGS PRESENTATION

FAILED TEST:
tests/mounted-ui/economics-readouts.tsx

The original SavingsStrip remains implemented in
src/components/EconomicsReadouts.tsx.

But src/components/HubGlobalLedger.tsx now renders
FinancialObservatory without mounting SavingsStrip.

Restore the existing economic optimization/readout
functionality as a discreet secondary element of Spend.

PRESERVE the owner-accepted Financial Observatory:
- filtering
- model attribution
- charts
- transaction exploration
- historical receipt queries
- known/derived/actual/Unknown distinctions

Do not redesign the Observatory.

The original SavingsStrip uses bounded in-memory
Ledger records, not necessarily complete persisted history.

Any restored readout must label that scope honestly.
Never advertise partial derived savings as complete historical
savings or provider-confirmed discounts.

Preserve existing optimization-mode authority.
No new pricing or dispatch logic.

Run the existing mounted economics regression and
relevant focused Observatory tests.

Commit and PUSH Gate C. Report exact SHA.


FINAL ENGINEERING VERIFICATION

Run ONLY affected tests and directly implicated regressions.

Check:
- Four individual repair-operation receipts.
- No duplicate economic requests or charges.
- Historical receipt identity and wallet durability.
- Current R1 release heading and preserved history.
- Optimization controls and truthful savings scope.
- Existing Observatory filters, attribution and drilldowns.
- Version, typecheck and production build.
- No newly introduced lint diagnostics.

NO COMPLETE 17-SUITE GRID.
NO PAID PROVIDER CALLS.
NO OFFICIAL RELEASE OR BASELINE MERGE.

Preserve all 254 original passing receipts and original
failed qualification evidence at their actual source SHA.

Deliver:
- R2 corrective branch and pushed gate checkpoints.
- Exact final source and delivery SHAs.
- Root cause and correction for each of three failures.
- Isolated before/after test evidence.
- Scoped regression results.
- Updated current engineering state outside
  docs/qualification/.
- Checksummed lean source ZIP and full-history bundle.
- Owner-smoke instructions for any visible Spend changes.

docs/qualification/ remains the historical evidence vault.

Final designation:
v6.8.4.2 R2
ENGINEERING CANDIDATE
OWNER REVIEW PENDING
INDEPENDENT QUALIFICATION PENDING
NOT OFFICIALLY RELEASED

STOP FOR OWNER REVIEW.
Do not launch another complete grid.

BUILD THE THREE CORRECTIONS. NOTHING ELSE.
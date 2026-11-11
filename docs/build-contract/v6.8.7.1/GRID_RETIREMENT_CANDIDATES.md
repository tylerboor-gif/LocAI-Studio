# Grid retirement candidates (v6.8.7.1 Gate 0)

**List only. Nothing is retired in this build.** Ty and the planner decide in a later build (house rule 7: tests protect promises TAI makes today; old paperwork is not a promise). Each line names a test file that checks only document wording, archived history, or pre-6.8.6.4 claim bookkeeping, and why. Found by searching `tests/` for reads of `docs/`, `docs/qualification/`, archived trees and claim/contract bookkeeping, then reading each file's own description.

| File | What it checks | Why it is a candidate |
|---|---|---|
| `tests/bench-integrity/build-contract.ts` | A v6.6.6.8 build plan plus addendum form one hashed "release contract"; the bench CLI writes it to `docs/qualification/runs/`. | Pre-6.8.6.4 claim bookkeeping: the plan-and-addendum contract flow is not how builds are qualified now (quick lane plus milestone grid). |
| `tests/bench-integrity/reissue-flow.ts` | Same-version corrective reissue through `bench-run` and `release-package` in a scratch tree. | Pre-6.8.6.4 release bookkeeping; reissues are now just a new branch tip (house rule 14). |
| `tests/bench-integrity/self-build-manifest.tsx` | The owner-readable Markdown contract and its derived manifest never drift. | Document wording: compares a Markdown contract to a derived file. |
| `tests/bench-integrity/v6842-evidence-packaging.ts` | `engineering-package.py` reproduces committed historical evidence bytes in a ZIP. | Archived history: packages committed `docs/qualification` evidence, which house rule 8 no longer creates. |
| `tests/bench-integrity/v6843-evidence-hygiene.ts` | The historical `docs/qualification` tree at `3eabef2` is byte-identical and new output goes elsewhere. | Archived history: guards old evidence files. The "new output never lands in docs" half is already covered by `scripts/check-no-artifacts.mjs` in every quick lane. |
| `tests/bench-integrity/evidence-integrity.ts` | v6.6.6.4 harness and grader evidence counting. | Pre-6.8.6.4 claim bookkeeping (the evidence-kind ledger); the probe kit's receipts replaced it for Mac claims. Keep any part that guards "NOT RUN is never a pass" (that is also in `artifact-contracts/sim-not-run-fails-the-file.ts`). |
| `tests/exact-models/model-census.ts` (case `v6664.d.census_artifact` only) | The committed `docs/qualification/model-census.json` artifact. | Archived history for that one case; the file's other cases check the live model contract and are not candidates. |
| `tests/artifact-contracts/v6821-canary-closeout.ts` (header only) | Its comment requires "FAIL on v6.8.2, PASS on v6.8.2.1" against a qualification comparison document. | The assertions are behaviour and stay; only the cross-version comparison wording is paperwork. Listed so the planner can confirm, not as a removal. |

Not candidates (checked and kept): tests that read user documents for the Shelf (`storage-integrity/v6865-*`), the hub build fixtures that write a scratch `docs/BUILD_PLAN.md` (`hub-execution/v6821-contained-large-build.ts`, `provider-wire/v6821-workflow-rehearsals.ts`), and `work-queue/gate-d4-adversarial.ts` (path safety).

# v6.8.6.2 — builder handoff (Gate H complete)

**v6.8.6.2 NOT QUALIFIED / NOT RELEASED · Gate S accepted by the owner (Round 5) · Gate H complete (smoke panel removed) · ready for independent qualification · release qualification NOT STARTED.**

## Identities

| Identity | Value |
|---|---|
| Branch | `claude/charming-lamport-pm1y90` (logical `feat/v6.8.6.2-capability-contract`); no rebase, no force-push |
| Development baseline | `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` `9b8a964` + Track I) |
| Owner-tested sources | Round 1 `9650647`, Round 2 `8941602`, Round 3 `f31b1056c0036b5cbb96909cb355121f904bfa7a`, Round 4 `9fea99535f2658a5fa01390babfd378e31c4fcc0`, Round 5 `b5190792368e40df6b458bc0ea2b3b1696e4bdd7` (the final corrective source, which still contained the temporary panel) |
| **Gate H final source (F)** (the code to qualify) | `d546d0785497c2d4c81a60356770d3e60a8b28fb` |
| Gate H tree | `736dc8333f0cd9a635d110f3fd256862fa9626ae` |
| Product/test source fingerprint | `f1f97a0d75c06a921b767139651442837cf28a674b5a31c6754c4b6bc2fc5e9f` (1,436 blobs) |
| **Qualifier checkout (R)** | the branch head, which is the single docs-only **record commit** right after F. `git rev-parse HEAD^` on it prints F; `git diff --stat F HEAD` lists only `docs/build-contract/v6.8.6.2/HANDOFF.md` and `PROGRESS.md`; the fingerprint of R equals F's. The qualifier cites **both**: F as the source identity and R as the checkout. If the branch head is anything else, STOP. |
| Version | 6.8.6.2 (since Gate 0); manifest: all permanent suites + v6.8.6.1 regressions + Track I + every v6.8.6.2 test (now including `v6862-closeout.ts`) |

The fingerprint is reproducible on any commit:

```
git ls-tree -r HEAD -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum
```

Bench-integrity on F (committed): 19/19 PASS. Typecheck, build, preflight `--native` (375 tests; 8/8 simulations), version check and authority check pass; the 131 dependency-selected tests pass (one `plan-intent` failure before the claim row existed, then PASS). Details: PROGRESS.md, "Gate H validation".

**Superseded identities, kept in history and not to be qualified:** `9fea995` (Round 4 source) and `b519079` (Round 5 source): both still contain the temporary smoke panel.

## Gate table

| Gate | State |
|---|---|
| 0, A–G, H0, I | done (PROGRESS.md) |
| S | **accepted by the owner** after Round 5; Rounds 1–5 recorded (PROGRESS.md; JSON at `smoke/round-2-8941602.json` and `smoke/round-5-b519079.json`) |
| H | **done**: panel and scaffolding removed, results kept, final source frozen |

Claims, with what is proven by focused tests, by accepted Mac evidence, and what is pending: [CLAIM_MATRIX.md](CLAIM_MATRIX.md). Root causes and dispositions: [PROGRESS.md](PROGRESS.md). Issues: [V6_8_6_2_ISSUE_STATUS.md](../../V6_8_6_2_ISSUE_STATUS.md). Plain-English changes and owner decisions: [V6_8_6_2_CHANGELOG.md](../../V6_8_6_2_CHANGELOG.md).

## Known issue (open, deferred by the owner)

**KNOWN-DATE-01: a one-day relative-date error the owner observed in TAI's calendar answers.** Not resolved, not claimed resolved; no production date handling was changed at closeout. The builder has only the owner's description; the Round 5 JSON holds no reply text, so the case and cause are not established, and its relation to CORR-04 (the day-range boundary filter) is not established. The qualifier records it as a known issue, not a test result: it does not turn the qualification into a FAIL by itself, and no test claims it is fixed.

## Owner-Mac status at the final source

**Accepted on the Mac:** CORR-01 (check 5), CORR-02 (check 6), CORR-03's calendar-off behavior (check 12), CORR-04 (check 4), FINAL-01 (check 8, Round 5), FINAL-02 (check 12, Round 5), the core Activity Ledger (check 9), and everything accepted in Rounds 1–3 (CLAIM_MATRIX.md has the claim-by-claim account).

**Still OWNER-MAC PENDING (the qualifier cites them as such):**
- Tool cards on a real shortcut ([OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md) D).
- A real paid batch of two models (the owner's choice; the fixture check 11 stands otherwise).
- The day-use acceptance ([OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md)).
- The four carried v6.8.6.1 items.
- FINAL-03's corrected display on the Mac (a panel defect; the panel is gone, so there is nothing left to replay).

## Gate H completion (done)

The panel removal followed the contract that was written here: deleted `TaiSmokeV6862.tsx` and `v6862Smoke.ts`; removed the host wiring, the conversation prop and fold, the controller's spoken-input hold and the panel styles; rewrote the panel-coupled assertions in `v6862-gate-s-r1.ts` to `-r4.ts` (every product assertion kept; each rewrite is recorded as R-15 to R-18 in PROGRESS.md); added `tests/live-session/v6862-closeout.ts` (claim `v6862.closeout`, registered in the manifest); committed the Round 5 JSON. One deviation, recorded: the closeout test does not require a particular historical JSON file to exist (repo rule), only that any committed one is scalars-only.

## Qualifier handoff

[QUALIFIER_RUNBOOK.md](QUALIFIER_RUNBOOK.md) holds the literal commands and the checkout rule above. **Do not run it from any commit other than R (the branch head whose parent is F).**

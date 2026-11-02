# v6.8.6.2 — builder handoff (Gate H, prepared)

**v6.8.6.2 NOT QUALIFIED / NOT RELEASED · corrective candidate delivered · final owner-Mac acceptance and Gate H smoke-panel removal PENDING · release qualification NOT STARTED.**

## Identities

| Identity | Value |
|---|---|
| Branch | `claude/charming-lamport-pm1y90` (logical `feat/v6.8.6.2-capability-contract`); no rebase, no force-push |
| Development baseline | `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` `9b8a964` + Track I) |
| Owner-tested sources | Round 1 `9650647`, Round 2 `8941602`, Round 3 `f31b1056c0036b5cbb96909cb355121f904bfa7a` |
| **Corrective candidate** (source freeze; still contains the temporary smoke panel) | `9fea99535f2658a5fa01390babfd378e31c4fcc0` |
| Corrective candidate tree | `9a08d3bfce2f55b51495ae9c28b864d86b21e31e` |
| Product/test source fingerprint | `f1420c523458577f804a9de5d604e43ce8f534b31a58f16cdb06e8059b88f452` (1,436 blobs) |
| Record commit | the single commit right after the freeze, which adds these lines (docs only); `git rev-parse HEAD^` on it prints the corrective candidate, and `git diff --stat 9fea995 HEAD` lists only `docs/build-contract/v6.8.6.2/HANDOFF.md` and `PROGRESS.md` |
| **Gate H final SHA** (after panel removal; the SHA to qualify) | **PENDING**: owner acceptance of Round 4, then Gate H step 0 |
| Version | 6.8.6.2 (since Gate 0); manifest: all permanent suites + v6.8.6.1 regressions + Track I + every v6.8.6.2 test |

The fingerprint is reproducible on any commit:

```
git ls-tree -r HEAD -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum
```

## Gate table

| Gate | State |
|---|---|
| 0, A–G, H0, I | done (PROGRESS.md) |
| S | Rounds 1–3 run by the owner; final corrective pass (CORR-01 to CORR-05) done; **final replay pending**: checks 5, 8, 6, 9, 12, 4 ([SMOKE_PANEL.md](SMOKE_PANEL.md)) |
| H | closeout documents done; **step 0 (panel removal) deferred** by the owner until the final replay is accepted; final SHA recorded after that |

Bench-integrity on the frozen tree (after the commit): 19/19 PASS (`v6843-evidence-hygiene` needs a committed `docs/qualification/`).

Claims, with what is proven by focused tests, by accepted Mac evidence, and what is pending: [CLAIM_MATRIX.md](CLAIM_MATRIX.md). Root causes and dispositions: [PROGRESS.md](PROGRESS.md) ("Gate S Round 1/2/3"). Issues: [V6_8_6_2_ISSUE_STATUS.md](../../V6_8_6_2_ISSUE_STATUS.md). Plain-English changes and owner decisions: [V6_8_6_2_CHANGELOG.md](../../V6_8_6_2_CHANGELOG.md).

## Owner-Mac verification handoff

1. **Final replay** ([SMOKE_PANEL.md](SMOKE_PANEL.md)). Order and expected results:
   1. **5** Notes: Verified, no extra line, the repeat asks.
   2. **8** memory: the verified memory is found, recalled and deleted; its Activity entry is kept.
   3. **6** calendar: Prepare → Create → Verified → Delete, confirmed gone; an earlier deleted smoke event no longer blocks.
   4. **9** Activity: every item found.
   5. **12** switches: calendar off → LocAI's own "I can’t check your calendar right now…", no events, no offer.
   6. **4** calendar tool calling: right dates; Election Day only on Tuesday, November 3.

   No native rebuild, no shortcut changes. Kept: 1, 2, 7, 10, 11, 13 (Rounds 1–2), 1b and 3 (Round 3).
2. **Day-use acceptance** ([OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md)): not required to remove the panel.

**Still unproven on the Mac:** CORR-01 to CORR-04 (Linux fixtures only); the source of the Election Day attribution (range boundary fixed; a model-only cause is not excluded); verified-memory creation and recall (check 8 has never run); tool cards on a real shortcut; a real paid batch (owner's choice).

## Gate H completion (after the owner accepts the final replay)

Remove the temporary smoke panel in one commit; keep its results.

1. **Delete:**
   - `src/components/TaiSmokeV6862.tsx`
   - `src/utils/tai/v6862Smoke.ts`
2. **`src/components/TaiAppHost.tsx`:** remove the `TaiSmokeV6862` import, the `smokeHost` `useMemo` (marked `TEMPORARY Gate S`), and the `v6862SmokeFold: <TaiSmokeV6862 …/>` prop.
3. **`src/components/tai/TaiConversation.tsx`:** remove the `v6862SmokeFold?: ReactNode` prop and its `<details className="taui-fold" data-v6862-smoke-fold>` render.
4. **`src/utils/tai/sessionController.ts`:** remove `holdSpokenInput`, `spokenInputHeld`, `heldSpokenEvents` and the held-input early return in `sinkFor` (all marked `TEMPORARY Gate S R1`). Normal barge-in is unchanged by this.
5. **`src/styles/75-v6862-capabilities.css`:** remove the rules marked temporary for the smoke panel: `.tai-v6862-smoke`, `.tai-v6862-checks`, `.tai-v6862-check-head`, `.tai-v6862-preview`, `.tai-chip[data-state=blocked]`, `.tai-v6862-round`.
6. **Tests:**
   - `tests/live-session/v6862-gate-s-r1.ts`, `-r2.ts` and `-r3.ts` import the panel's runner for their smoke-runner assertions. Remove those assertions (`v6862.s1.smoke_turns_wait_for_terminal_replies`, `v6862.s1.smoke_check_6_and_13`, the check-5/8/9/12 parts of the `s1`/`s2` notes and history assertions, `v6862.s2.memories_framed_as_past`'s `ASSERTS_EVENTS`/`SMOKE_CHECKS` lines, `v6862.s3.round4_scope`, and the `ASSERTS_EVENTS` use in `v6862.s3.round3_ghost_event`). Keep every product assertion, and record each removal as a test rewrite in PROGRESS.md.
   - Add `tests/live-session/v6862-closeout.ts` (claim `v6862.closeout`, declared in `SUITE_INTENT` and CLAIM_MATRIX.md), modeled on `v6861-closeout.ts`:
     - the two files are gone;
     - nothing in `src/`, `tests/` or `scripts/` (except the closeout test) mentions `TaiSmokeV6862`, `v6862Smoke`, `v6862SmokeFold`, `data-v6862-smoke`, `tai-v6862-smoke`, `tai-v6862-checks` or `holdSpokenInput`;
     - `docs/build-contract/v6.8.6.2/smoke/round-2-8941602.json` exists with scalars only.
   - Register it in the 6.8.6.2 manifest (`src/utils/bench/suites.ts`).
7. **Keep the results:** commit the owner's Round 4 JSON as `docs/build-contract/v6.8.6.2/smoke/round-4-<sha>.json` (scalars only), next to `round-2-8941602.json`; record Rounds 1, 3 and 4 in PROGRESS.md.
8. **Verify:** `npm run typecheck`, `npm run build`, `node scripts/preflight.mjs --native`, and the focused tests whose bundles change (the dependency selection used in PROGRESS.md). No grid.
9. **Freeze:** commit, then one record commit that writes the **Gate H final SHA**, tree and fingerprint into this file and points [QUALIFIER_RUNBOOK.md](QUALIFIER_RUNBOOK.md) at it. Push. STOP: "Ready for qualification."

## Qualifier handoff

[QUALIFIER_RUNBOOK.md](QUALIFIER_RUNBOOK.md) holds literal commands. The SHA to qualify is the **Gate H final SHA**, not the corrective candidate. Until it is recorded here, qualification must not start.

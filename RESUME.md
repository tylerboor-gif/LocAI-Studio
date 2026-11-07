# v6.8.6.4 Foundations — resume pointer

**STOPPED AT OWNER STOP A (Gate 2 reissue 1).** Ty asked for a two-axis table (disposition and execution tier); that's done. Gate 3 is on hold until Ty approves the revised table. No tests deleted; full grid not run.

- **Plan:** [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md), committed byte for byte (sha256 `1e26950b…e1ee23`). [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md) wins over older build-contract documents.
- **Branch:** `claude/v6-8-6-4-build-plan-g9yzvo`, based on `main` `85c5dec`. Version still 6.8.6.3. No merge, tag or release.
- **SHA for Ty's probe run:** `5aac88e2936df24a533055e97d4f1f11636b07b9` (Gate 2 reissue 1). Later commits on this branch change only this file and BUILD_STATE.md.

## Done

| Gate | What | Checks |
|---|---|---|
| 1a | `docs/HOUSE_RULES.md` | — |
| 1b | Probe kit: `npm run probe`, `npm run probe:verify`, exact-SHA receipt, `upsert-comment` in `scripts/github/mutations.mjs`, `docs/PROBE_KIT.md` | `npm run probe:test` 21/21 (dirty tree, wrong SHA, duplicate run, tampering, privacy block, owner decline). GitHub CI `probe-kit.yml` run 42311299471: success. Typecheck 0, preflight PASS, `work-queue/github-mutations` PASS. |
| 2 (reissue 1) | `docs/TEST_DISPOSITION.md`: disposition (Keep 368, Rewrite 12, Hold 2, Delete 13) and tier (Always-on 25, Change-impact 319, Milestone 38). `docs/TESTING.md` | Per-file times from the Gate H CI log. Always-on: 25/25 pass locally in 11.7 s. Fixed quick lane about 2 min; change-impact measured per planned change. No full grid run. |

## OWNER STOP A — what Ty does

**1. Run the probe kit once on the Mac.** In Terminal, from the LocAI folder:

```bash
git fetch origin && git checkout 5aac88e2936df24a533055e97d4f1f11636b07b9
```

This switches the folder to the exact commit to test. If git refuses because of local changes, stop and send me the output of `git status --short`.

```bash
npm run probe -- --stage foundations-a --sha 5aac88e2936df24a533055e97d4f1f11636b07b9
```

This runs the checks (Swift helper and native app builds take a few minutes), then shows the exact comment it wants to post to issue #101. Read it for anything personal before typing `y`; macOS will then ask you to approve the write. One question asks you to press "Run now" on an automation and say whether a notification banner appeared (#88); type `s` to skip it. Keep LocAI open if you can, so the "launcher answers" check runs.

```bash
git checkout main
```

This puts the folder back on `main` when you're done.

**2. Approve or edit the revised table:** [`docs/TEST_DISPOSITION.md`](docs/TEST_DISPOSITION.md). "Table approved" authorizes the 13 Delete rows and the tiers. Mark any row "keep", "hold", or a different tier, without a reason. No protected-invariant row is in Delete.

**3. Answer the questions below.**

After step 1, Cloude runs `npm run probe:verify -- --sha 5aac88e2936df24a533055e97d4f1f11636b07b9 --stage foundations-a` and records the verdict here. A receipt that verifies is the success criterion, not a post that went through.

## Questions for Ty

Answered 2026-11-07: (1) Test Bench is still used, so its rows are Keep. (2) Laya is retired and removed, so its 2 tests are Delete. (3) Fix the speaking bug in Gate 4. (4) Receipts get a separate tracking issue: #101. (5) `locai-voice-setup.sh` is Ty's own script.

New, optional:

6. **Laya source code** is still in the tree (`src/utils/governor/laya*.ts`, `scripts/locai-governor-worker.py`, Decision Lab UI). Should a later build remove it? It's not in this build's scope.

## Next (after Owner Stop A)

- **Gate 3 (on hold):** first fix the `tests/support/evidence.ts` scope declaration and add direct-import selection plus escalation rules E1–E4 to `scripts/test-impact.mjs` (with fixture tests). Then carry out the approved table. Then update `suites.ts` so old suites stop being release-blocking, add the CI guard against images or artifacts under `docs/` and `tests/`, report before-and-after counts, runtime and repo size, and open one tracking issue for held tests.
- **Gates 4–6:** then OWNER STOP B.

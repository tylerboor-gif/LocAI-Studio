# v6.8.6.4 Foundations — resume pointer

**STOPPED AT OWNER STOP A.** Gates 1 and 2 are done. Gate 3 waits for Ty's approval of the test table.

- **Plan:** [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md), committed byte for byte (sha256 `1e26950b…e1ee23`). [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md) wins over older build-contract documents.
- **Branch:** `claude/v6-8-6-4-build-plan-g9yzvo`, based on `main` `85c5dec`. Version still 6.8.6.3. No merge, tag or release.
- **SHA for Ty's probe run:** `1515487391712633d0897ae26ddf5b2e6c5dd43c` (the Gate 2 commit). Later commits on this branch change only this file.

## Done

| Gate | What | Checks |
|---|---|---|
| 1a | `docs/HOUSE_RULES.md` | — |
| 1b | Probe kit: `npm run probe`, `npm run probe:verify`, exact-SHA receipt, `upsert-comment` in `scripts/github/mutations.mjs`, `docs/PROBE_KIT.md` | `npm run probe:test` 21/21 (dirty tree, wrong SHA, duplicate run, tampering, privacy block, owner decline). GitHub CI `probe-kit.yml` run 42311299471: success. Typecheck 0, preflight PASS, `work-queue/github-mutations` PASS. |
| 2 | `docs/TEST_DISPOSITION.md` (395 rows), `docs/TESTING.md` | The 20 Gate H failures were re-run and each one diagnosed; no full grid was run. |

## OWNER STOP A — what Ty does

**1. Run the probe kit once on the Mac.** In Terminal, from the LocAI folder:

```bash
git fetch origin && git checkout 1515487391712633d0897ae26ddf5b2e6c5dd43c
```

This switches the folder to the exact commit to test. If git refuses because of local changes, stop and send me the output of `git status --short`.

```bash
npm run probe -- --stage foundations-a --sha 1515487391712633d0897ae26ddf5b2e6c5dd43c
```

This runs the checks (Swift helper and native app builds take a few minutes), then shows the exact comment it wants to post to issue #97. Read it for anything personal before typing `y`; macOS will then ask you to approve the write. One question asks you to press "Run now" on an automation and say whether a notification banner appeared (#88); type `s` to skip it. Keep LocAI open if you can, so the "launcher answers" check runs.

```bash
git checkout main
```

This puts the folder back on `main` when you're done.

**2. Approve or edit the test table:** [`docs/TEST_DISPOSITION.md`](docs/TEST_DISPOSITION.md). "Table approved" authorizes the 11 Delete rows. Mark any row "keep" or "hold" without a reason. No protected-invariant row is in Delete.

**3. Answer the questions below.**

After step 1, Cloude runs `npm run probe:verify -- --sha 1515487391712633d0897ae26ddf5b2e6c5dd43c --stage foundations-a` and records the verdict here. A receipt that verifies is the success criterion, not a post that went through.

## Questions for Ty

1. **LocAI's own Test Bench, Build From Plan and Self-Build:** do you still use them? No: 7 Hold rows become Delete. Yes: they become Core.
2. **Decision Lab's Laya Governor** (retired from active use in v6.8.3.3): does it still matter? No: 2 Hold rows become Delete.
3. **The probable regression** in `live-session/v6834-behavior-runtime.tsx`: the orb stops showing "speaking" when a barge-in is only *detected*, before the audio really stops. Fix it in Gate 4 (my recommendation; it's small and protects "Stop really stops")? Or leave it held?
4. **Probe receipts go to issue #97** (the probe-kit issue) by default. Do you want a separate v6.8.6.4 tracking issue instead? It's one line in `scripts/probe/probe-list.json`.
5. **Gate 6 script:** the plan refers to `locai-voice-setup.sh`, which isn't in the repository. I assume it's your own script that you'll run on the Mac (the build never downloads models). Please confirm, or add it to the repo if you want builders to read it.

## Next (after Owner Stop A)

- **Gate 3:** carry out the approved table. Then update `suites.ts` so old suites stop being release-blocking, add the CI guard against images or artifacts under `docs/` and `tests/`, report before-and-after counts, runtime and repo size, and open one tracking issue for held tests.
- **Gates 4–6:** then OWNER STOP B.

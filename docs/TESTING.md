# Testing

From v6.8.6.4 on, each test file has two independent labels in [`TEST_DISPOSITION.md`](TEST_DISPOSITION.md): its **disposition** (Keep, Rewrite, Hold, Delete), which says whether it stays, and its **execution tier**, which says when it runs. Keeping a test and running it on every build are separate decisions. The table was approved at Owner Stop A (2026-11-07) and carried out in Gate 3.

## Execution tiers

| Tier | Runs | Files | Time |
|---|---|---|---|
| **Always-on** | Every build, automatically | 25 | 11.7 s wall |
| **Change-impact** | Automatically, but only the tests the change selects | 319 eligible | Measured plans: docs 0 files, a UI page or stylesheet 5–15 files (40–85 s), `sessionProtocol.ts` 61 files (~195 s). Over 240 s escalates. |
| **Milestone** | Only in the milestone lane: before a merge, after an escalation, or on request | 38 | 257 s |

## Quick lane (the default for builds)

Every build runs:

1. `npm run typecheck` (46 s cold)
2. `npm run build` (54 s)
3. `node scripts/preflight.mjs` (5 s)
4. `npm run probe:test` (1 s)
5. The 25 always-on tests (12 s)
6. The change-impact tests the change selects

The fixed part takes about 2 minutes. A change to one of the two widest files (`sessionProtocol.ts`, `hub.ts`) takes about 4½–5 minutes. The measured breakdown is in `TEST_DISPOSITION.md`.

The quick lane never reports PASS for what it didn't run. Two rules run **more tests** and can still pass:

- **E2:** a changed source file has no directly importing test. The lane runs that file's transitive set instead.
- **E3:** a protected module changed (dispatcher and approvals, spend and pricing, launcher boundary, GitHub, remote access, consent, egress). The lane also runs that file's transitive set of protected tests.

These end as **ESCALATED, milestone run required** or **UNCOVERED**, and the job fails:

- **E1:** a broad file changed: `package.json`, `package-lock.json`, the runner, `suites.ts`, the shared test harness, `tsconfig*` or `vite.config.ts`.
- **E4:** the selected tests would take longer than 240 s. Protected tests run first; the rest are deferred.
- **Deleted code:** a `src/` or `scripts/` code file was deleted.
- **UNCOVERED:** no always-on or change-impact test reaches a changed source file.

**Run it locally:**

```bash
npm run test:quick
```

This plans against `origin/main` and runs the always-on tests plus the selected change-impact tests. `npm run test:quick:plan` only prints the plan.

The selector is `scripts/quick-lane.mjs`. Its data:
- tiers and holds: `src/utils/bench/suites.ts`;
- per-file times and protected tags: `scripts/quick-lane-data.json`.

It selects a test when the test itself changed, when the change touches a file the test imports directly (including through `tests/support/` helpers), or when it touches a path the test reads by name. A test that walks a whole folder, such as `src`, is also selected, but that doesn't count as coverage of the file, so E2 can still apply. Script tests (`scripts/**/*.test.mjs`) run with `node --test` and are selected by import.

**Swift simulations:** about ten live-session tests compile Swift. Without `swiftc` (for example in Claude Code's Linux container) they report NOT RUN, which counts as a failure, never a pass. GitHub's Linux runner has Swift.

## Milestone lane (on purpose only)

All Keep and Rewrite tests, plus the held tests, run uncached on GitHub against one exact commit:

- Workflow **"LocAI milestone full grid (manual only, NOT release)"** (`.github/workflows/milestone-full-grid.yml`). Start it by hand with the 40-character SHA and `AUTHORIZE_FULL_GRID`.
- It's required at least once per build on the candidate SHA before the merge decision, once per build, after all escalations are batched.
- Held tests (`HELD_TESTS`, issue #102) and named known failures (`KNOWN_FAILING`) are executed and reported, but they don't block while listed. Everything else must pass.
- A green milestone run is automated evidence only. Mac, device and paid-provider checks are separate; the probe kit (`docs/PROBE_KIT.md`) covers the Mac.

## Builder test budget

- Run the quick lane while you work; it's your only routine test.
- An escalation doesn't trigger a run. Note it in `RESUME.md` and keep going. All escalations are answered by one milestone run at the end of the build.
- Never trigger the milestone grid yourself. Ty triggers it once, on the final candidate SHA.
- Afterward, read only the verifier's verdict and the names of any failing files. Don't read raw grid logs.
- For each failure, re-run that one file. If the cause isn't clear after one focused look, mark it Hold with what's unknown, and move on.

## Mac checks

Linux CI can't build Swift helpers, launch the native apps or see notification banners. Those checks live in the probe kit's stage list (`scripts/probe/probe-list.json`), which Ty runs with one command. Receipts post to issue #101, and builders read them with `npm run probe:verify`.

## Evidence and artifacts

- No screenshots, run reports or logs under `docs/` or `tests/` (house rule 8). `npm run check:artifacts` (`scripts/check-no-artifacts.mjs`) fails CI on any new image, video, archive, log, HAR or trace there. Files already committed when the guard landed are grandfathered in `scripts/artifact-guard-allowlist.json`, which only shrinks. Small test inputs under `tests/support/fixtures/` (256 KB at most) are allowed.
- CI output goes to GitHub Actions artifacts with 14-day retention (every workflow).
- Before-and-after screenshots for UI work go in the pull request description.

## Where things live

| What | Where |
|---|---|
| Suites and release manifests | `src/utils/bench/suites.ts` |
| Runner | `scripts/run-suites.mjs` (pass reuse and impact analysis: `scripts/test-impact.mjs`) |
| Quick lane | `scripts/quick-lane.mjs`, `scripts/quick-lane-data.json`, workflow `lightweight-qualification.yml` |
| Artifact guard | `scripts/check-no-artifacts.mjs`, `scripts/artifact-guard-allowlist.json` |
| Test files | `tests/<suite>/` (shared helpers in `tests/support/`) |
| Disposition and tier of every test file | `docs/TEST_DISPOSITION.md` |
| Probe kit (owner Mac) | `scripts/probe/`, `docs/PROBE_KIT.md` |

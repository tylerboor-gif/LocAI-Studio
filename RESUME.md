# v6.8.6.4 Foundations — resume pointer

**STOPPED AT OWNER STOP A.** The Mac probe is done and **VERIFIED** (receipt for `4f89eb6`). Gate 3 waits for Ty's explicit approval of the 13 deletions and the testing tiers. No tests deleted; full grid not run; Mac probes not repeated.

- **Plan:** [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md), committed byte for byte (sha256 `1e26950b…e1ee23`). [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md) wins over older build-contract documents.
- **Branch:** `claude/v6-8-6-4-build-plan-g9yzvo`, based on `main` `85c5dec`. Version still 6.8.6.3. No merge, tag or release.
- **Probe-verified SHA:** `4f89eb6b9a71005b0f941b94698f275feb05b39f`. Later commits on this branch change only RESUME.md and BUILD_STATE.md until Gate 3 starts.

## Done

| Gate | What | Checks |
|---|---|---|
| 1a | `docs/HOUSE_RULES.md` | — |
| 1b | Probe kit: `npm run probe`, `npm run probe:verify`, exact-SHA receipt, `upsert-comment` in `scripts/github/mutations.mjs`, `docs/PROBE_KIT.md` | `npm run probe:test` 21/21 (dirty tree, wrong SHA, duplicate run, tampering, privacy block, owner decline). GitHub CI `probe-kit.yml` run 42311299471: success. Typecheck 0, preflight PASS, `work-queue/github-mutations` PASS. |
| 2 (reissue 1) | `docs/TEST_DISPOSITION.md`: disposition (Keep 368, Rewrite 12, Hold 2, Delete 13) and tier (Always-on 25, Change-impact 319, Milestone 38). `docs/TESTING.md` | Per-file times from the Gate H CI log. Always-on: 25/25 pass locally in 11.7 s. Fixed quick lane about 2 min; change-impact measured per planned change. No full grid run. |

## OWNER STOP A: status

### 1. Mac probe: done and independently VERIFIED

- **Receipt:** [#101 comment 6700325933](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6700325933). It is the only comment on #101, so there are no duplicates.
- **Tested SHA:** `4f89eb6b9a71005b0f941b94698f275feb05b39f` (branch tip, clean checkout). Mac: macOS 26.5.2 (25F84), Apple M2 Pro, LocAI 6.8.6.3.
- **Result: VALID · 8 pass · 1 fail · 1 not run.**
- **Verifier (Cloude, 2026-11-07): `VERIFIED`, exit 0.** Every check passed: comment, receipt block, schema, repo, commit, stage, payload hash, tree (`17d70bbb157333ffe7ec1f899aa65e33e79bc98d`, matches `git rev-parse 4f89eb6^{tree}`), probe-list hash (`5caf19af…eb1ca`, matches `scripts/probe/probe-list.json` at `4f89eb6`).
  - **How it was run:** the API path (`npm run probe:verify -- --sha 4f89eb6b9a71005b0f941b94698f275feb05b39f --stage foundations-a`) exited 2: the token in Cloude's sandbox gets HTTP 401 from the GitHub API, which is "could not read", not a verdict. The same verifier then ran with `--comment-file` on the comment body fetched through the GitHub connector, against this clone's git. The payload hash would expose any copying error.
  - **Not yet shown:** the API path working end to end. It needs a token with read access to this repo, on the Mac or in CI.
- **Probe results kept open:**
  - **`notification-banner` FAIL `OWNER_NO_BANNER` (#88): stays open.** Requested is not shown. Do not close it or relabel it.
  - Also: `settingsReadable: false`. The kit could not read the macOS notification settings file on 26.5.2 (probably privacy protection), so the settings half of that probe gives no data. That is a probe gap to fix later, not a pass.
  - **`echo-route` NOT RUN `PENDING_GATE_6`:** pending until Gate 6 adds the echo measurement.
- **Process notes:**
  - The handoff named `5aac88e`, but Ty's clean checkout was the tip `4f89eb6` (`5aac88e` plus the RESUME/BUILD_STATE commit). The receipt is for `4f89eb6`, which is the right call: the kit would have marked a mismatch INVALID. Future handoffs name the branch tip *after* the RESUME commit (`git rev-parse origin/<branch>`).
  - The first post timed out at the native approval dialog (the Keychain helper allows 120 s). `npm run probe -- --stage foundations-a --resend` posted the saved receipt without re-running anything, as designed.

### 2. Test table: waiting for Ty's explicit approval

`docs/TEST_DISPOSITION.md` (reissue 1). Audit by Cloude (2026-11-07):

| Protected area | Files | Always-on | Change-impact | Milestone | Delete |
|---|---|---|---|---|---|
| Security | 108 | 10 | 97 | 1 (`v6821-contained-profile`, 146 s; contract also covered by `v6821-contained-large-build`) | 0 |
| Financial | 104 | 9 | 95 | 0 | 0 |
| Privacy | 75 | 10 | 62 | 3 (2 held vision tests; `tai-perf`, keyword tag only; look-media retention also covered by `tai-look-media`) | 0 |
| Governor | 173 | 16 | 157 | 0 | 0 |

(Files can carry several tags; 25 always-on files in total.) No protected file is in Delete. Each protected area has always-on coverage and change-impact depth.

**Does the quick lane run only the 25 always-on tests plus relevant change-impact tests? Not yet.** That is the design; Gate 3 implements it. Today:
- `lightweight-qualification.yml` auto-selects at most 3 tests and has no always-on set.
- `scripts/test-impact.mjs --changed-since` selects every test (all 395 are tree-scoped because of `tests/support/evidence.ts`).

Gate 3 acceptance therefore includes:
- the quick-lane workflow runs exactly the 25 always-on files, plus a direct-import selection, plus the E1–E4 escalations;
- fixture tests prove a docs-only change selects 0 change-impact tests, `NativeCapabilitiesLab.tsx` selects 1, and `package-lock.json` escalates.

## Questions for Ty

Answered 2026-11-07: (1) Test Bench is still used, so its rows are Keep. (2) Laya is retired and removed, so its 2 tests are Delete. (3) Fix the speaking bug in Gate 4. (4) Receipts get a separate tracking issue: #101. (5) `locai-voice-setup.sh` is Ty's own script.

New, optional:

6. **Laya source code** is still in the tree (`src/utils/governor/laya*.ts`, `scripts/locai-governor-worker.py`, Decision Lab UI). Should a later build remove it? It's not in this build's scope.

## Next (after Owner Stop A)

- **Gate 3 (on hold):** first fix the `tests/support/evidence.ts` scope declaration and add direct-import selection plus escalation rules E1–E4 to `scripts/test-impact.mjs` (with fixture tests). Then carry out the approved table. Then update `suites.ts` so old suites stop being release-blocking, add the CI guard against images or artifacts under `docs/` and `tests/`, report before-and-after counts, runtime and repo size, and open one tracking issue for held tests.
- **Gates 4–6:** then OWNER STOP B.

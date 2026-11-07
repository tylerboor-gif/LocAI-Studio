# v6.8.6.4 Foundations — resume pointer

**Status: NOT RELEASED · NOT FULLY QUALIFIED.** v6.8.6.4 development on the owner-accepted v6.8.6.3 baseline (with its known exceptions).

**Gate 3 done.** Next: Gate 4 (carry-forward fixes), then Gate 5, Gate 6 and **OWNER STOP B**.

- **Plan:** [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md) wins over older build-contract documents.
- **Branch:** `claude/v6-8-6-4-build-plan-g9yzvo` (based on `main` `85c5dec`). Version still 6.8.6.3; the development manifest is 6.8.6.4 (`suites.DEVELOPMENT_RELEASE`). No merge, tag or release.
- **Gate 3 checked SHAs:** milestone grid on `08ce312dc63401a71a374eb57cb654bf49f0bf15`; macOS compile on `ab28e9eea46d507d41efa2cdc0a52964fdc0ef80`. The two differ only in `RESUME.md` and `BUILD_STATE.md`.

## Done

| Gate | What | Evidence |
|---|---|---|
| 1 | House rules; probe kit and exact-SHA receipts | First real Mac receipt [#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6700325933) (`4f89eb6`, VALID, 8 pass / 1 fail / 1 not run) **VERIFIED** by Cloude and in CI with the workflow token ([run 42332286221](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42332286221)) |
| 2 | Disposition table and tiers, approved at Owner Stop A (2026-11-07) | `docs/TEST_DISPOSITION.md`, `docs/TESTING.md` |
| 3 | Disposition carried out; quick lane; artifact guard; CI receipt verifier | Report below |

## Gate 3 report

**Tests.**
- **Deleted 13** (approved): recorded in `suites.ts` as `RETIRED_TESTS`. Preflight accepts a missing baseline file only if it's listed there.
- **Rewrote 12.** Each change is commented in its file.
- **Held 2** (vision rehearsals, [#102](https://github.com/tylerboor-gif/LocAI-Studio/issues/102)). They run in the milestone lane and don't block.
- **Known failing 1:** `v6834-behavior-runtime`, until the Gate 4 code fix. It's reported as FAIL, never hidden.

**Tiers as data** (`suites.ts`): `ALWAYS_ON_TESTS` (25), `MILESTONE_ONLY_TESTS` (38), every other kept file change-impact. The release manifest no longer blocks on every historical file: held files are reported, retired files are gone.

**Quick lane** (`npm run test:quick`, workflow "LocAI quick lane"):
- **Always runs:** typecheck, build, preflight, the artifact guard, the probe and quick-lane fixtures, the 25 always-on tests, and the change-impact tests the selector picks.
- **Selection:** by direct import, by path read, and by folder walk; script tests are selected by import.
- **Runs more tests and can still pass:** E2 (no direct test, so the file's transitive set runs) and E3 (a protected module changed, so its protected tests run).
- **Fails as ESCALATED or UNCOVERED, never a pass:** E1 (broad change), E4 (over 240 s), deleted code, or a file no test reaches.
- **Fixtures:** 15 tests cover each rule.

**Before → after** (main `85c5dec` → Gate 3):

| | Before | After |
|---|---|---|
| Test files in the permanent suites | 395 | 382 (13 retired) |
| Runs on every build | the 3 auto-picked files of the old lightweight CI, or the whole grid | **25 always-on** + typically 0–15 change-impact files |
| Always-on test time (GitHub Linux runner, Gate H timings) | — | **8.5 s** (11.7 s wall when run here, 25/25 pass) |
| Full-grid test time (GitHub Linux runner) | 938 s for 395 files (Gate H, run 42295435120) | **886 s for 382 files** (run 42333963809) |
| Tracked tree | 7,882 files, **227.2 MB** | 7,642 files, **126.8 MB** (−100.3 MB, −44%) |
| Evidence images under `docs/` and `tests/` | 471 | **226** (all newer than the archive; grandfathered) |

**Evidence images.**
- **251 images removed (101.2 MB).** Each one is byte-identical (same git blob) to its copy in the archive release `archive-locai-v6.8.6-9b9152cf` (download-and-restore PASS on record), and no code references any of them. Each is listed in `docs/engineering/modernization/RETIREMENT.json` with path, blob, size and sha256, so `tests/bench-integrity/v6843-evidence-hygiene.ts` still proves every historical file is either present or restore-backed.
- **Guard in place.** `scripts/check-no-artifacts.mjs` (`npm run check:artifacts`, run in the quick-lane CI) fails on any *new* image, video, archive, log, HAR or trace under `docs/` or `tests/`.
- **Grandfathered.** 226 newer images and 2,729 logs (9.8 MB; 2,639 of them already in the archive) are listed in `scripts/artifact-guard-allowlist.json`, which only shrinks.
- **Git history is unchanged** (no rewrite), so a full clone is not smaller. Only the tree you check out is.

**Artifact retention:** 14 days in every workflow.

**CI receipt verifier.** `.github/workflows/probe-receipt-verify.yml` runs `probe:verify` with GitHub's built-in token:
- on a receipt comment on #101 (once the workflow is on `main`);
- on manual dispatch;
- on verifier pushes, re-checking `4f89eb6`. That push trigger passed: [run 42332286221](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42332286221).

**Done-when checks:**

| Check | Result |
|---|---|
| Quick lane on GitHub (`08ce312`, [run 42333960334](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42333960334)) | Typecheck, build, preflight, artifact guard and fixtures pass; the 25 always-on tests and every selected change-impact test **pass**. Verdict **ESCALATED (E1)**: this gate edits `suites.ts`, `package.json` and the runner, so it requires a milestone run, which follows. The job shows red by design, never a silent pass. Total about 3 minutes. |
| Milestone grid on GitHub, every kept test (`08ce312`, [run 42333963809](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42333963809)) | **382 executed, 379 PASS, 3 FAIL.** The 3 are exactly the 2 held tests (#102) and the 1 known failure (`v6834`, Gate 4). Zero skipped, reused or unknown. Verifier: **"Exact-source automated full grid verified (NOT RELEASE)"**. The job still showed failure because the grid step aborted on the runner's expected non-zero exit (default `bash -e`), now fixed with `set +e`. The verdict comes from the verifier. Wall 888 s. |
| macOS compile workflow (`ab28e9e`, [run 42333802778](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42333802778)) | **PASS.** Xcode 26.3 / macOS SDK 26.2 / Swift 6.2.4: LocAI Voice and LocAI Senses built and ad-hoc signed; `playback-sim` (6/6) and `apple-tools-sim` (10/10) correct. The first run had used Xcode 16.4 / SDK 15.5; the workflow now selects the installed Xcode 26 (ported from v6.8.6.3 `1d980da`). |
| Same full set in Cloude's Linux container (no Swift) | 382 executed, 369 pass. The 13 non-passes are the 2 held tests, the 1 known failure, and 10 Swift simulations that report NOT RUN without `swiftc` (counted as failures, by design). |

**Fixed along the way (CI that had never worked on this branch):**
- The milestone workflow's `setup-node` pin was truncated on `main`, so the workflow could not start. Fixed in `929ae70`.
- Its grid step aborted on the runner's exit instead of recording it. Fixed after this run.
- The native macOS workflow was on its first run: wrong Xcode, and `bash -e` hid which check failed. Fixed in `ab28e9e`.
- The quick-lane CI re-fetched without credentials. Fixed in `dcc7a57`.
- The status entry files lacked the not-released / not-fully-qualified wording that `check-current-authority.py` requires. Fixed in `08ce312`.

**Pre-existing, not changed:** `scripts/verify-evidence-retirement.py`, a one-off check from the modernization branch that no active workflow runs, already fails on this tree (`UNDECLARED_REMOVAL`), because v6.8.6.1–6.8.6.3 changed files relative to its pinned base. It was already failing before this build.

## Open items carried forward

- **#88 notification banner: FAIL** (`OWNER_NO_BANNER` on `4f89eb6`). Stays open; not a pass.
- **Probe follow-up:** the #88 probe could not read macOS notification settings on 26.5.2 (`settingsReadable: false`), so that half of the probe gives no data. Find a readable source, or report it as a known gap; never a pass.
- **Echo experiment:** NOT RUN `PENDING_GATE_6` until Gate 6.
- **Held tests:** #102.
- **Known failure `v6834-behavior-runtime`:** fixed in Gate 4.
- **Possible follow-up:** retire the 2,639 archived `.log` files (9.65 MB) the same restore-backed way, and archive the 226 newer images so they can leave the tree too. Neither is in this build's scope.

## Next: Gate 4

Carry-forward fixes from the plan: TAI05–TAI12, D03/D04, UI01/UI02, P05, DEP02 (Vite 8.2.4 on its own commit; the lockfile change escalates the quick lane by design), and the #96 correctness items, plus the speaking fix. Each gets a focused test or probe.

## Owner answers (2026-11-07, after Gate 3)

1. **Laya source:** leave it for a later build to remove.
2. **Second archive:** delegated to a lighter model. Instructions: [`docs/engineering/modernization/HANDOFF_SECOND_ARCHIVE.md`](docs/engineering/modernization/HANDOFF_SECOND_ARCHIVE.md). Not part of this build's gates.
3. **Continue through to Owner Stop B.**

## Questions for Ty

1. **Audit register not in the repo.** The plan says to read "the audit register" for detail on TAI05–TAI12, D03/D04, UI01/UI02, P05 and DEP02. It isn't in the repo or in issues #96/#97. Gate 4 works from the plan's one-line descriptions plus the code. If the register has acceptance criteria that differ, please attach it.

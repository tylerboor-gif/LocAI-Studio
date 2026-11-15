# v6.8.7.3 Gate 0 — repository cleanup (D10)

**What happened:** the old evidence and the old build papers left the working tree. Every removed file is still on GitHub, on an archive branch, byte for byte. The tree went from 8,010 files and 131 MB to 1,995 files and 28 MB. A new hygiene check in the quick lane stops evidence from piling up again.

Nothing here needs Ty to touch git. Owner-Mac acceptance is not claimed; this was done and checked in the Linux container.

## 1. The archive branch

| | |
|---|---|
| Branch | `archive/evidence-pre-v6873` |
| Points at | `25e25e69d6082664695091c88fc5635abeda23ca` (the base: `main` after v6.8.7.2 merged) |
| Pushed | Before any file was removed. Checked on GitHub with `git ls-remote` (same SHA). |
| Why a new branch | The existing `archive/locai-pre-modernization-v6.8.6` (`9b9152c`) held 5,630 of the 6,016 files removed here, byte-identical. It did not hold the other 386: the v6.8.6.1 to v6.8.6.3 screenshots, smoke receipts and logs, and the last changelogs. The new branch is the base commit itself, so it holds all 6,016. |
| Other branches | Not touched (`archive/locai-pre-modernization-v6.8.6`, `evidence/*`, `docs/v6.8.3.4-vendor-issue-evidence-…`). |

To see an old file: open the branch on GitHub and use the same path, for example `docs/qualification/v6.8.4/…`.

## 2. How the bloat happened

The history we can see starts on 2026-10-11, when the v6.8.3.1 release ZIP was imported as one commit that already carried about 1,100 of these files (36 MB). From then on, almost every build from v6.8.3.2 to v6.8.6.3 committed its qualification receipts, test logs and screenshots into `docs/qualification/` or its own build folder. The biggest single additions were the v6.8.5.4 Gate S browser evidence (9.9 MB) and the v6.8.6.1 to v6.8.6.3 smoke screenshots (about 15 MB). The Test Bench, `scripts/bench-run.mjs` and the `scripts/qualification/` capture scripts write their output inside the repository, and the commit messages show builders were asked to "preserve" and "record" that evidence there.

Nothing stopped it until v6.8.6.4. The v6.8.6 modernization moved some evidence into a release archive, but later builds kept adding more. The artifact guard (`scripts/check-no-artifacts.mjs`, house rule 8) arrived on 2026-11-07, and nothing has been added since. But it let 2,637 old files stay through an allowlist. It also never looked at JSON receipts, at how big a build folder was, or at anything outside `docs/` and `tests/`.

## 3. What was removed

| What | Files | Size |
|---|---|---|
| `docs/qualification/` (run receipts, logs, screenshots) | 4,175 | 50.5 MB |
| `docs/archive/` | 497 | 7.4 MB |
| `docs/owner-evidence/` (a PDF and an HTML prototype) | 3 | 0.5 MB |
| Root-level `docs/V6_*` changelogs, smoke lists, issue status | 68 | 0.4 MB |
| Loose pre-v6.8.6 plans in `docs/build-contract/` (v6.6.6.8 to v6.8.4.2) | 56 | 1.8 MB |
| Build folders v6.8.4.2, v6.8.4.3, v6.8.5, v6.8.5.1 to v6.8.5.4 | 827 | 26.1 MB |
| Evidence inside the kept v6.8.6 to v6.8.6.3 folders (`screens/`, `smoke/`, `corrective/evidence`, `ui-acceptance`, `visuals`: PNG, JPG, logs, receipt JSON, capture scripts) | 382 | 16.1 MB |
| Repository-root `artifacts/` and `attachments/` (v5.2.8 plans, one image, one RTF) | 8 | 0.7 MB |
| **Total** | **6,016** | **103.4 MB** |

Also removed: `scripts/check-current-authority.py` (see section 5).

**Kept:** `HOUSE_RULES.md`, `DESIGN_RULES.md`, `TESTING.md`, `PROBE_KIT.md`, `TEST_DISPOSITION.md`, the `LocAI_*` reference docs, `OS_UPGRADE.md`, `OWNER_GITHUB_SETUP.md`, `README_WINDOWS.txt` (the Releases page names it), every build folder from v6.8.6 on (their Markdown), and these, decided case by case:

| Kept | Why |
|---|---|
| `docs/build-contract/v6.8.6.5/LocAI_Audit_Register_2026-11-02.html` (450 KB) | Astra's full audit register. The v6.8.6.5 findings say "where this extract and the register differ, the register wins". It is a document, not evidence. |
| `docs/architecture/` | Current direction and protocol documents. A Swift file and a script cite them. |
| `docs/reference/` (HTML and the TAI Wormhole source) | Design reference the horizon was built from. Small. |
| `docs/engineering/` (incl. the 4.1 MB `RETIREMENT.json`) | The ledger of the first archive. `scripts/preflight.mjs`, `scripts/historical-evidence.mjs` and its test read it. See proposal P7. |

**Moved:** the loose v6.8.6.2 and v6.8.6.3 plans now sit in `docs/build-contract/v6.8.6.2/` and `v6.8.6.3/`.

**Dangling links:** many kept documents link into removed folders (mostly older build reports). Fixing each link wasn't cheap. Instead, `LocAI_START_HERE.md`, `LocAI_HISTORY.md` and `LocAI_CODEMAP.md` now open with a one-line note: those links point at the archive branch, at the same path.

## 4. Tests: none deleted, three rewritten, one strengthened

A search over `src/`, `scripts/`, `tests/`, `server/`, `.github/`, `package.json` and the root documents found about 100 files naming paths under `docs/`. Most are comments, scratch folders created inside a test's own temp directory, or the Test Bench writing new runs. I ran every test that mentions `docs`, `qualification`, `build-contract` or the removed root folders (59 files) after the removal. Four failed. Two of the four were known Linux failures. The other two, plus one kept test and the paperwork check, needed the changes below.

**Deleted tests:** none. The v6.8.6.4 sweep had already retired the paperwork tests (`RETIRED_TESTS` in `suites.ts`), and nothing new turned out to be paperwork only. `suites.ts` is unchanged.

**Deleted checks and assertions:**

| What | What it checked | Why it went |
|---|---|---|
| `scripts/check-current-authority.py` (ran in the quick-lane and milestone workflows) | That `docs/qualification/current.json` and the old v6.8.6 qualification report still matched, and that `BUILD_STATE.md`, `RESUME.md` and `LocAI_START_HERE.md` used exact status wording. | Release paperwork (house rule 13). It read a removed file, and it already failed on the base (`ENTRYPOINT_SCOPE`). Removed from `lightweight-qualification.yml`, `milestone-full-grid.yml` and `repository-modernization.yml`. |
| One line in `full-release-execution.ts` | That `docs/archive/scripts/run-v6665-tests.mjs` existed. | Checked an archive copy. Replaced by a check that the retired runner is not in `scripts/`. |

**Kept by moving a fixture:**

| Test | Change |
|---|---|
| `tests/bench-integrity/evidence-integrity.ts` (always-on, Governor) | Its report-rendering check needed a qualification manifest's shape. It read a 249 KB file from `docs/qualification/`. It now reads a 19 KB trimmed copy (one plan claim, two claims): `tests/support/fixtures/qualification/manifest-v6791-trimmed.json`. Same assertions. |

**Protected tests rewritten:**

| Test | Before | Now |
|---|---|---|
| `tests/bench-integrity/v6843-evidence-hygiene.ts` (Privacy) | Hashed all 4,175 historical files against two old commits and checked nothing under `docs/qualification` changed (19 s on GitHub, 30 s here). | Checks that nothing under `docs/qualification` is tracked by git or left in the work tree. That is house rule 8 itself. The checks on new output (written outside the checkout, unique per process, escape refused) are unchanged. About 0.2 s. |
| `tests/work-queue/remote-lane.ts` (Security, Governor) | Checked the checkpoint zip leaves out `docs/qualification/` and `.env`. | Also checks it leaves out build plans and `artifacts/` (section 7). |

## 5. Test speed

**Wins made:**

| Change | Before | After |
|---|---|---|
| `npm run probe:test`: the `ready-voice-stop` test passed its fake clock in the wrong argument, so it waited 60 real seconds | 84.1 s | 23.9 s |
| `v6843-evidence-hygiene.ts` no longer hashes the historical tree | 30.5 s here (19.2 s on GitHub) | 0.2 s |
| `package-hygiene.ts` packages a much smaller tree | 11.3 s | 4.2 s |
| `v6821-contained-profile.ts` (milestone) copies and builds a much smaller tree | 195.8 s | 60.1 s |

**Quick lane, fixed part** (same Linux container, cold typecheck):

| Step | Before | After |
|---|---|---|
| Typecheck | 44.7 s | 43.0 s |
| Build | 45.4 s | 49.5 s |
| Preflight | 3.6 s | 3.6 s |
| Probe-kit tests | 84.1 s | 23.9 s |
| Repository hygiene check | — | 0.1 s |
| 25 always-on tests (one after another) | 12.0 s | 11.4 s |
| **Total** | **about 190 s** | **about 132 s** |

Typecheck and build vary by a few seconds between runs. The cleanup doesn't change them.

**Full grid:** from the per-file times in `scripts/quick-lane-data.json` (GitHub run 42295435120), the grid's test time goes from about 884 s to about 865 s. That counts only `v6843-evidence-hygiene` (19.2 s to 0.2 s). Measured here, `package-hygiene` and `v6821-contained-profile` also got about 2½ minutes faster, so the real grid gain should be larger. I did not start any GitHub workflow.

**Proposals for Ty (not done):**

| # | Proposal | Gain | Why not now |
|---|---|---|---|
| P1 | Run the 25 always-on tests four at a time in the quick lane | about 11 s to 4 s | Changes the runner (an E1 change). Some tests use git and shared temp folders, so each needs checking. |
| P2 | Give the probe kit's browse-takeover and stop-telegraph twins a fake clock (they use real 2 s delays) | probe tests 24 s to about 4 s | Changes probe modules the next probe stages rely on. |
| P3 | Let the quick lane reuse compiled test bundles (`run-suites.mjs` already has `--compile-cache`) | a few seconds per selected file | Changes the runner. Cache keys need review. |
| P4 | Send the Test Bench's run records (`docs/qualification/runs/`) and the env-gated replay writers (`tests/support/session3Replay.tsx`, `v6822-roundtable-continuity.tsx`, `scripts/qualification/v6863-*.cjs`) to `.locai/` or a temp folder, and add `docs/qualification/` to `.gitignore` | Stops evidence at the source, not only at commit time | Product and Bench code, outside this cleanup's lane. The hygiene check already blocks committing what they write. |
| P5 | Fix the pre-existing preflight failure (30 "undeclared claim" lines for v6.8.7 and v6.8.7.2 tests, 5 "removed claim" lines) | Preflight passes again | Needs `src/utils/bench/planIntent.ts` claim declarations, which the other builder owns. Same output before and after this cleanup. |
| P6 | Remove the duplicated `public/__grok/__grok/` folder (byte-identical copies of the 8 files in `public/__grok/`, 222 KB) | Smaller app bundle | App assets. Needs a check that nothing loads the doubled path. |
| P7 | Retire the first archive's machinery: `docs/engineering/modernization/` (4.2 MB), the manual workflows `historical-archive*.yml`, `evidence-retirement-plan.yml`, `repository-modernization.yml`, and the scripts and tests they use | 4.2 MB and four workflows that can no longer pass | `preflight.mjs` reads `BASELINE.json` for its list of protected tests. That needs a replacement first. |

## 6. The hygiene check

`npm run check:artifacts` (`scripts/check-no-artifacts.mjs`). The quick lane now runs it first, and the quick-lane workflow runs it and its test. It looks only at file types and sizes in the git tree, never at what a document says. Its own test, `scripts/check-no-artifacts.test.mjs`, covers each rule with made-up paths.

It fails when:

| Rule | Fails when |
|---|---|
| EVIDENCE | An image, video, audio file, archive, log, HAR, trace, packet capture, NDJSON/JSONL stream, PDF or office file is tracked anywhere except `public/`, `src/assets/` or a small fixture folder (`fixture*/` or `fixtures/` under `scripts/` or `tests/`, at most 256 KB per file). |
| RECEIPT | A JSON file sits in a run-output folder (`receipts/`, `evidence/`, `smoke/`, `screens/`, `screenshots/`, `traces/`, `runs/`) outside a fixture folder. |
| DOC_TYPE | A file under `docs/` is not `.md` or `.txt`. `.html` is allowed only inside a build folder or `docs/reference/`. |
| DOC_SIZE | A single document under `docs/` is over 512 KB. |
| LOOSE_PLAN | A file sits directly in `docs/build-contract/` instead of its version folder (house rule 11). |
| FOLDER | A `docs/build-contract/<version>/` folder is over 400 KB in total. The largest text-only folder today is v6.8.6.3 at 311 KB. The one exception is v6.8.6.5, allowed up to 700 KB, because it holds the 450 KB audit register. |

The allowlist (`scripts/artifact-guard-allowlist.json`) went from 2,637 entries to 13: six ledgers in `docs/engineering/modernization/` and seven TAI Wormhole reference source files. It still only shrinks.

## 7. The checkpoint zip

The script that builds a checkpoint zip is the remote lane's source transfer (`scripts/heal/remote-lane.mjs`, output `locai-checkpoint-<gate>.zip`, sent to a hosted gate). It already left out `docs/qualification/`, `docs/archive/`, `docs/owner-evidence/`, `attachments/` and `.github/`. Now it also leaves out `docs/build-contract/`, `docs/engineering/` and `artifacts/`. `.locai/` was already left out. The remote verifier reads the same list from the transfer, so both sides agree. A remote job also can't change these paths.

**Narrowed after Ty's answer (question 10).** Of the build folders, only the current build's travels: the newest `docs/build-contract/v<version>/` (by version number). Every older build folder, and anything else under `docs/build-contract/`, is still left out, so a remote job can read the plan it works to but not the history. The transfer records the kept folder; the remote verifier gets the older folders in its list, and LocAI refuses a checkpoint that writes anywhere under `docs/build-contract/` outside the kept folder.

Two other zips exist and were left alone: `scripts/release-package.mjs` (the Test Bench release package, whose file list must match the qualified fingerprint) and `scripts/heal/exportZip.mjs` (the candidate ZIP). Both already leave out `.git`, `node_modules`, `.locai` and `docs/qualification/`.

## 8. Before and after

| | Before | After |
|---|---|---|
| Whole tree | 8,010 files, 131.4 MB | 1,995 files, 27.7 MB (with this report) |
| `docs/` | 6,149 files, 109.0 MB | 142 files, 6.4 MB (4.1 MB of that is one ledger, `RETIREMENT.json`) |
| Code (everything else) | 1,861 files, 22.3 MB | 1,853 files, 21.3 MB |

Sizes are the sum of file sizes in git (`git ls-tree -r -l`). The plan's 149 MB and 123 MB were disk usage, which rounds every file up.

## 9. Checks run (Linux container)

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run build` | Pass |
| `node scripts/preflight.mjs` | Fails, with the same 36 lines before and after this work (P5) |
| `npm run probe:test` | 81/81 pass |
| `npm run check:artifacts`, `npm run check:design` | Pass |
| 25 always-on tests | 25/25 pass |
| Quick lane vs the base | All 41 selected files and the hygiene check pass. Verdict **ESCALATED (E1)**: a new file in `tests/support/` counts as a broad change, so a milestone run is required. |
| 74 files that read `docs/` paths, every touched test, every script test, everything that imports the remote lane | 69 pass. The 5 failures are the known Linux ones (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`, `with-app-env`, `write-atomic`). |

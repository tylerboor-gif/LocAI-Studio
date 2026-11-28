# v6.8.8.3 Gate A - dead code out, stale copy, the stuck activity records, the check-up's brains

**Status: built on Linux, not proven on Ty's Mac.** Branch `claude/adoring-mccarthy-efele7`, builder's commit `4e829c20` (on top of Gate 0). The candidate is the branch tip, named in the builder's report (house rule 14). Gate A adds no feature: it removes what nothing uses, fixes one loop and makes the check-up test the brains TIA uses.

## Ty's steps (about 20 min)

1. **Pull and restart (about 3 min).** Pull the branch tip in GitHub Desktop and restart LocAI. `package.json` and the lock did not change, so no `npm install`.
2. **Decision Lab › TIA's models › Skills.** The "Also check Qwen" switch is there (on only if Qwen is loaded). Run the full check-up (about 13 min). It now asks Apple, the router and the private cloud.
3. **TIA Activity.** Open it once. The 8 old records that could never be recorded should show as "couldn't be recorded" with a Dismiss, and the "not in this list yet" line should stop counting them. Dismiss them.
4. **If the check-up fails a step,** the error stays on Skills until Dismiss, and the CSV/export now carries it (see "The actual Swift error").

## 1. What was removed (`git show --stat 4e829c20`: 38 files, 198 insertions, 3,605 deletions)

| What | Where | Lines out |
|---|---|---|
| **Forge** (5 files, imported only by `App.tsx`) | `src/utils/forge.ts` 700, `src/pages/ForgeImage.tsx` 492, `src/components/ForgeSettings.tsx` 483, `src/pages/ForgeBackend.tsx` 230, `src/pages/ForgeSeedLab.tsx` 135 | 2,040 |
| Forge's seed-lab axes | `forgeAxes` in `src/utils/seedLab.ts` | 69 |
| The xAI Welcome overlay (`xaiWelcomeVisible`) | `src/pages/Home.tsx` deleted | 275 |
| The GPT, Gemini and Kimi Welcome pages | `src/pages/GptHome.tsx` 179, `GeminiHome.tsx` 182, `KimiHome.tsx` 226 | 587 |
| The 'ty' chrome (`uiMode`) and the overlay's wiring | `src/App.tsx` (456 changed lines), `src/components/StudioRail.tsx`, `src/spaces.ts` | (counted in the 38-file total) |
| Styles only those pages used | `src/styles/01-base.css` 84, `02-system-v34.css` 4 | 88 |
| Design-lint allowlist entries for the deleted files | `scripts/design-rules-allowlist.json` | 5 |

- **Routes keep working.** An old Forge or Comfy link or saved record opens the retired notice (`canonicalNavigation`, unchanged). A saved `gpt-home`, `gemini-home` or `kimi-home` page now opens `<provider>-chat`. `spaces.ts`'s home for those spaces is the chat page. `nav.ts`'s "Welcome" items are gone.
- **Tests updated.** `tests/mounted-ui/about-locai.tsx` (the builder: it checked that `ForgeImage.tsx` exists). `tests/mounted-ui/taui-stage.tsx` (this pass: it asserted "None · experiment only"; it now checks that the experiment's Lifecycle fact and the honesty note stay).

## 2. Stale copy removed

- Hover hints in `src/nav.ts`: "Try interaction experiments without production promotion" (Test Lab) and "Audition governor judgments against retained evidence" (Decision Lab). Now: "TIA's pages: Companion, Today, Activity and her settings." and "The Governor's decisions, and how TIA's models are doing."
- The Test Lab aside's "Production authority · None · experiment only" (`TestLabShell.tsx`, and the same line in `TestLab.tsx`'s facts).
- "Temporary Test Lab placement" (`TaiCompanion.tsx`).
- The Activity lede about practising a parking booking (`TaiTuningWorkspace.tsx`). Now: "Your conversations, what TIA did and the receipts. Model costs stay in the Global Ledger."

## 3. The stuck activity records

**Cause (named from code).** The capability `browser.act` ("Type and press on a web page") has the effect `interact` (`src/utils/tai/capabilities/declared.ts`). The page journals it (`policy.ts` `recordsActivity`), and phase 2 sends it to the Activity store. The store's list `ACTIVITY_EFFECTS` (`scripts/tai-store/activity.mjs`) did not include `interact`, so every append of one was refused with 422 `invalid` ("effect must be one of create, send, delete, spend, unknown"). Phase 2 tried three times and left the record as unrecorded; recovery then retried it every 60 s, for ever. Nothing about the record was wrong except that the store did not know its kind.

**The arithmetic.** 8 records x 1 retry a minute x 60 x 24 x about 15 days = 8 x 21,600 = 172,800 retries, against the 166,619 measured by `g0-activity-stuck`. The two agree within 4 %. (The gap is not explained from code; recovery runs only while a page is open, so the measured count is expected to be a little under the ceiling.)

**The fix.**
- The store accepts `interact` (`ACTIVITY_EFFECTS`). New `interact` records are recorded.
- A record the store refuses as `invalid` (its own answer, never a network or timeout fault) is tried `INVALID_TRIES` = 3 times and then gets the state `set-aside`. Recovery never retries a set-aside record. `pendingUnrecorded(..., code 'invalid')` sets it aside at once, because phase 2 has already tried three times.
- API in `src/utils/tai/capabilities/pendingActivity.ts`: `pendingSummary().setAside`, `pendingSetAside()`, `pendingDismiss(id?)`. `pendingSummary().unrecorded` and the ledger's "not in this list yet" count exclude set-aside records. The probe row (`activity-pending`) carries a `setAside` count.
- `TaiActivityLedger.tsx` shows set-aside records once, as "couldn't be recorded", with what ran and when, and a Dismiss (`data-tai-activity-set-aside`, `data-tai-activity-dismiss`). Nothing is dropped silently.
- Network and timeout failures (and a launcher that is down, `http-503`) keep retrying, as before.
- The 8 old records are expected to be recorded on the first recovery after the pull if their effect is `interact`, and any the store still refuses are set aside after three tries. **Not yet seen on Ty's Mac**; `g0-activity-stuck` reads it.

## 4. The check-up

- **Default subjects** are `apple`, `router-apple` and `pcc` (`DEFAULT_SUBJECTS` in `scripts/tai-native/evals.mjs`; before: `apple` and `qwen`, and Qwen has been unloaded unless chosen since v6.8.8.2).
- **Qwen** is added by the app only when the "Also check Qwen" switch is on. Its default is `qwenLoaded`, which `GET /tai/evals/list` now returns together with `defaultSubjects`.
- **The private cloud is asked the quick set inside a full run.** Each plan step carries its `size`; a `pcc` step in a `full` run is planned (and spawned) at `quick`. The old 422 `pcc-quick-only` refusal is gone.
- **A failed step is recorded and the run goes on.** `run.failures` holds each (skill, subject, one-line reason, up to 2,000 characters of detail, time). Each also becomes a bench row of kind `evaluation-failure`. The run ends `failed` with a `reason` ("N of the steps failed. First: ..."). Before, the first failure ended the whole check-up.
- **The last failed run is kept** in `.locai/tai/evals/last-failed-run.json` under the launcher's root, returned as `failed` by `GET /tai/evals/status` until `POST /tai/evals/dismiss {runId}`. It survives a restart of the launcher and a change of tab. The Skills page shows it with a Dismiss.
- The checkup export (`locai-tai-checkup-export/1`) now has `failures` beside `rows`.

### The actual Swift error: not recoverable from any stored run

Gate A's item 4 asked for the actual Swift error from the stored run. **No stored run carries it.** Before this gate a failed step was never written to the store, and the error tail (`run.failTail`) was neither returned by the routes nor kept after the page changed tab. That is why Ty saw an error that vanished when he clicked away, and why the telemetry store has no row for it. From this gate on it is kept: `evaluation-failure` rows and the export's `failures` carry the reason and the error tail, and the run stays on screen until dismissed. The next failure names it.

## 5. Tests

New (behaviour only; no test reads a document):
- `scripts/tai-store/activity-interact.test.mjs` (1): an `interact` entry is appended, read back and listed; an unknown effect is still refused. Fails on `7ada15d6`.
- `scripts/tai-native/evals-gate-a.test.mjs` (6): default plan (apple, router-apple, pcc; no Qwen unless named); pcc steps in a full plan are `quick` and the others `full`; a failing step does not stop the run, gives `failures`, state `failed`, a reason, an `evaluation-failure` row and an export `failures`; status returns `failed` until dismiss, across a restart; a clean run keeps none; list returns `defaultSubjects` and `qwenLoaded`.
- `tests/live-session/v6883-gate-a.ts` (4 checks, registered in `src/utils/bench/suites.ts` as a regression): an `invalid` record is set aside on the third try and never retried, shows in `pendingSetAside()`, and `pendingDismiss` removes it; network, timeout and `http-503` failures are never set aside; `pendingUnrecorded` with `invalid` sets aside at once and `unrecorded` excludes it; `canonicalNavigation` maps `gpt-home`, `gemini-home`, `kimi-home` to `<x>-chat`.

Changed because the behaviour changed: `scripts/tai-native/evals.test.mjs` (a failed step's `reason` is now the summary line, and the step's own `failures[0].reason` is `swift-missing`; the picks-up-where-you-left-off plan names Apple and Qwen explicitly), `scripts/tai-native/evals-pcc.test.mjs` (the default plan includes pcc; a full pcc run is accepted, not refused), `tests/mounted-ui/taui-stage.tsx`.

## Checks

All on Linux, in the container, from this branch's tip. Nothing here is a claim about Ty's Mac.

- `npm run typecheck`: clean (no output, exit 0).
- `node scripts/check-design-rules.mjs`: PASS (no new raw checkboxes, native selects or ad-hoc card styles).
- `npm run check:artifacts`: OK (2,542 tracked files; 13 grandfathered; build folders at most 400 KB).
- `node --test scripts/tai-native/evals.test.mjs scripts/tai-native/evals-pcc.test.mjs scripts/tai-native/evals-c8.test.mjs scripts/tai-native/evals-gate-a.test.mjs scripts/tai-store/activity-interact.test.mjs scripts/tai-store/jobs.test.mjs scripts/probe/insights.test.mjs`: 57 tests, 57 pass, 0 fail. Before the test fixes, `evals.test.mjs` had 2 failures (18 tests) and `evals-pcc.test.mjs` 2 (the old Apple-and-Qwen default and the `pcc-quick-only` 422); all four were tests of the old behaviour.
- `node scripts/run-suites.mjs <names>` (the one-file runner), run per touched or directly related file; every file passed except `v6863-test-lab-nav.tsx` (see "Found, not changed"): `v6883-gate-a`, `v6883-g0-diagnostics`, `taui-stage`, `about-locai`, `v6862-activity-ledger`, `v6863-u-corrections`, `v6862-verification`, `memory-provenance`, `v684-r1-usage-pacing`, `v6835-r11-presentation`, `v6853-hex-tunnel`, `v6853-horizon-reissue`, `layer-contract`, `tai-memory-panel`, `v6873-kept-objects`, `v6873-object-intents`, `locai-source-surfaces`, `v67-discovery-truth`, the five `v6872-insights-*` mounted tests, `v6872-insights-view`, `v6873-checkup-skills`, `v6874-allowed`, `v687-hands-activity`, `v688-p0-workbench-today`, `source-production-contract`, and `v688-gate-a-turns`, `session-contract`, `v6882-gate-c`, `v684-tai-stage`, `workspace-recovery`, `v6866-mini-navigation`, `v6854-test-lab-header`, `tai-tuning-workspace`, `ledger-visuals`, `v6862-capability-surfaces`, `conversation-navigation`, `v6853-d2-navigation`, `tai-companion`, `tai-rail-rehome`, `app-root`, `test-lab`, `tai-model-cards`, `v6874-whats-running`, `v688-u1`, `v688-a2-mic-start-line`. New in this gate: 4 checks in `v6883-gate-a.ts`, all PASS.
- `npm run test:quick -- --pre-push`, second run, from a checkout at a path with no dot-folder (see below): **PRE-PUSH PASS: the boot check and 102 test files (8 NOT RUN (needs macOS)).** The boot check: 62 views visited, 0 failed, 0 problems. 475 test files are left to the push (sandbox-ci runs them). For the milestone run it lists the 9 deleted code files (the five Forge files, `Home.tsx`, `GptHome.tsx`, `GeminiHome.tsx`, `KimiHome.tsx`). `suites.ts` is REGISTERED (it only adds one test path). It is the pre-push verdict only, not a quick-lane PASS for the whole change.
- The first `--pre-push` run, from the agent's worktree at `.claude/worktrees/...`, ended `FAIL: tests/live-session/tai-senses.ts` (after its one rerun; the boot check passed with the same 62 views). Cause: the test asserts that `process.cwd()` has no dot-folder in its path (Spotlight indexes nothing inside one) and the worktree path contains `.claude`, so `v685.m6.spotlight_stays_in_its_scopes` and `v685.m6.loop_c_sense_checks` failed. The same test from a path with no dot-folder passes those two (its other three failures are the Swift-toolchain NOT RUN cases the lane reports as NOT RUN). Not a product fault; it is why the second run was made.

## Found, not changed

1. **`tests/mounted-ui/v6863-test-lab-nav.tsx` fails on `main` (`7ada15d6`) and on this branch** with `v6863.c.header_pills_open_their_areas_and_navigation_is_saved: Cannot read properties of undefined (reading 'at')`. Found by running it with `node scripts/run-suites.mjs v6863-test-lab-nav` on both. It is not in `KNOWN_FAILING`. The pre-push run defers it to the push, so sandbox-ci will report it. Cause not looked into (Gate B rewrites this test for the new navigation, PLAN item B3). **Default:** leave, and let Gate B's rewrite replace it.
2. **No mounted test covers the new Activity "couldn't be recorded" block or the Skills "last check-up had errors" block** (`data-tai-activity-set-aside`, `data-tai-activity-dismiss`, `data-sk-failed`, `data-sk-failed-dismiss`, `data-sk-with-qwen`). The page's logic and the launcher's routes are tested; the two components were only built and boot-checked. **Default:** add a mounted test in Gate B, which touches both pages.
3. **`tests/mounted-ui/v6872-insights-skills.tsx` still passes but does not check the Qwen switch.** Same default.
4. **The first `--pre-push` run fails from any checkout whose path has a dot-folder** (`tai-senses.ts`, above), so a builder in `.claude/worktrees/` cannot get a PRE-PUSH PASS there. It is a property of the test, not of this gate. **Default:** run the lane from a checkout outside `.claude/`.
5. **Two older evals tests named the old behaviour** (`evals-pcc.test.mjs`'s default-run test and `evals.test.mjs`'s `planRun` test title said "Apple and Qwen by default"); both are rewritten or renamed here.

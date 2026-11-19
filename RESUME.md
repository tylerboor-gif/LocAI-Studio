# v6.8.7.5 — Bring It Home

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.5. Branch `claude/ecstatic-hopper-n3rktv` from `main` at `073dae0b`.
**The candidate is the tip of this branch** (named in the session report; nothing is pushed after it). The last product code is `2426f871`'s tree
(launch-crash fix `bbdd6e7c`); the close added documents, the version number, the release notes entry and 86 claim declarations in
`src/utils/bench/planIntent.ts`. Linux-verified only; **nothing here is owner-Mac acceptance.** The milestone grid ran on `5836ba7b` and failed on 8 of 528 files (7 blocking): [GRID_RESULT](docs/build-contract/v6.8.7.5/GRID_RESULT.md).

Read: [CLOSEOUT](docs/build-contract/v6.8.7.5/CLOSEOUT.md) (what shipped, what the Mac proved, what did not pass) ·
[HUB_KNOWN_ISSUES](docs/build-contract/v6.8.7.5/HUB_KNOWN_ISSUES_2026-11-19.md) (every Hub failure and gap, 71 items; guidance, verify in code) ·
[RESUME as it was before the close](docs/build-contract/v6.8.7.5/RESUME_AT_CLOSE.md) (per-gate escalations, builder questions as asked) ·
[build plan](docs/build-contract/v6.8.7.5/LocAI_v6_8_7_5_BRING_IT_HOME_BUILD_PLAN_2026-11-17.md) ·
gate reports in `docs/build-contract/v6.8.7.5/`: GATE_0, 1, 2, 3, 3B, 4, 5, 6A, 6B, 6C, 7, 8, 9, 10.

## Where it stands

- **Passed on Ty's Mac:** Checkpoints 0, 1 and 2 (chess against Grok, $0.35); Checkpoint 4, TAI at the controls, on its main bar
  (by voice on the Qwen and Apple brain TAI started a job and pressed Go, $0.27 estimate, $0.162 settled; with the Hub off TAI said
  "The Hub is switched off in What TAI can do."). Not proven: a relayed crew question answered by voice.
- **Checkpoint 3 (ticket to draft pull request) NOT PASSED.** Three attempts, none reached a provider sandbox; the last was refused at
  the publishing grant before any macOS dialog ("Remote issue changed"). Nothing was sent. Carried to a design pass in a later build
  (Ty's decision); it does not hold this close.
- **Owner checks not run:** Gate 6a ("Run the checks again"), Gate 6b, Gate 9, Gate 10 except the Models pill.
- **Launch crashes found only on the Mac:** `bbdd6e7c` (every launch) and `cfc910c9` (Gemini settings). Nothing loads the whole app in
  a real browser before Ty does; a boot check is not built.

## Verified at the close (Linux, `npm ci --ignore-scripts`)

- `npx tsc --noEmit -p .`: pass. `npm run build`: pass (design rules and `check:version` ran inside it). `npm run check:version`: 6.8.7.5.
- `node scripts/preflight.mjs`: **PREFLIGHT_METADATA_PASS**; native and product grid `NOT_RUN`. Before the close it exited 1 with 86
  "undeclared claim" lines (the build-wide v6875 claims, Gates 0 to 10) and nothing else; they are now declared in
  `src/utils/bench/planIntent.ts` (86 added, none removed). Preflight reads a baseline commit, so a shallow clone needs
  `git fetch --unshallow origin` first.
- The v6875 tests are still selected after the bump: `current` resolves to `DEVELOPMENT_RELEASE` (`'6.8.7'` in `suites.ts`), not
  `package.json`'s version. Checked by running the runner's own resolution before and after: 33 v6875 files registered and on disk,
  0 missing, 0 manifest problems, identical both times.
- Quick lane (`npm run test:quick`, vs `origin/main`): **ESCALATED, exit 3, not a pass** (E1 `package.json`, `package-lock.json` and `suites.ts`; UNCOVERED `scripts/heal/remote-verify/verify.mjs`, `scripts/hub/plan-check.mjs`, `scripts/hub/planCheckEntry.ts`; E4 selection 1,404 s against the 240 s budget). 255 changed files, 25 always-on, 222 ran, 247 deferred. Every test that ran passed; the only FAIL lines are Swift "NOT RUN (needs macOS)" (`v685.calendar`, `v685.vision_sources`, `v686.mic_picker`, with `tai-senses.ts` and `v686-mic.ts`). It finished by itself; it was not waited past its limit. The lane deferred `tests/mounted-ui/app-root.tsx`; run alone it **failed** on the first draft of the release label (the test pins "Owner smoke: exceptions recorded" and "Qualification in progress" in the current release heading); the label was corrected (no test changed) and it passes (1 file, 0 FAIL). `tests/hub-execution/v6821-contained-profile.ts` (the other `APP_VERSION` reader) passes alone. Typecheck, build, `check:version` and preflight were re-run after that last edit: all pass.
- Not run at the time of these checks: the milestone grid (it ran afterwards, see Next steps); anything needing macOS (`tai-senses.ts`, `v686-mic.ts`, the Swift-dependent claims). Sandbox CI for the starting tip `2426f871` (run 149) had landed and was success (read only; not a release verdict); the CI for the close commit could not exist before the push and was not waited for.

## Next steps

1. **Grid result (run 44570297618 on `5836ba7b`): FAIL, 528 files, 520 passed, 8 failed, 7 blocking.** Run for analysis; Ty's decision: no corrective work in this build, merged with these failures recorded. [GRID_RESULT](docs/build-contract/v6.8.7.5/GRID_RESULT.md).
2. **Carried to the later Hub build:** the `v6875-gate8` planning-limit finding and `v6821-contained-profile` (cause not named; needs its failure line from the run's artifact). The five Shelf tests are test apparatus on macOS; `v6873-desk-routing` was already carried.
3. **Ty's owner checks** (listed above; steps are in each gate's report: [GATE_6A](docs/build-contract/v6.8.7.5/GATE_6A.md), [GATE_6B](docs/build-contract/v6.8.7.5/GATE_6B.md), [GATE_9](docs/build-contract/v6.8.7.5/GATE_9.md#owner-check), [GATE_10](docs/build-contract/v6.8.7.5/GATE_10.md)).
4. **The merge is Ty's.** The pull request is open and not merged.
5. **Later builds:** v6.8.8 Gate 0 takes the small Hub items (planner's proposal, not agreed: HUB_KNOWN_ISSUES §4); the self-build design pass works from the six questions in HUB_KNOWN_ISSUES §2.6. TIA becomes the assistant's identity in v6.8.8; until then every surface says TAI, he and him.

## Questions for Ty

Defaults in force (taken because Ty raised no objection; not decisions he made; the table is in [CLOSEOUT](docs/build-contract/v6.8.7.5/CLOSEOUT.md#builder-questions-the-defaults-in-force)): (a) keep, (c) keep, (e) keep, (f) keep, (g) leave, (j) accept, (k) leave, (l) leave (a real plan was 459 tokens), (G8a) to (G8f) keep.

Still open:
- (d) and (G10j): the Gemini delete addresses. Google's API description lists an environment delete (`DELETE v1beta/environments/{id}:delete`, now sent) and none for a stored interaction; the environment read path is also unchecked. Check against the reference page on a machine that can read it?
- (G10i): the Claude cache-read rate is $0.20 per million, Anthropic's page says $0.10 (over-states). Correct it in a later change?
- (G10k): Alibaba is left out of the scheduled model check. Include it later?
- To place: the Checkpoint 4 findings (items 61 to 71) and the lag Ty reports (items 30, 68). The one-connection change meets the plan's 500 ms rule but the screen itself is unmeasured.

## Holds

- **Gate 3b item 11** (first-open flicker of the chess artifact): HOLD; cause (layout loop versus first-load cost) not named.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then CLOSEOUT. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history).
- Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Do not rebuild the thread or the shell (`hubShell.ts`, `HubShell.tsx`, `HubJobSettings.tsx`): the screen calls `hubCommands` only; `HubThreadView` is the one conversation component.
- New logic lives in `hubBrief`, `hubSize`, `hubCapabilitySheet`, `hubPlanCheck`, `hubProof`, `hubSelfCheck`, `artifactReplay`, `acceptanceSettle`, `hubReviewer`, `hubSelectable`, `hubRecheck`, `hubBoxDefaults`, `runtimeSpendRow`, `hubBuild`, `hubBuildThread`, `hubToolResult`, `hubPlanBudget`, `hubPlanMap`, `hubRemoteCall`, `hubJobFiles`, `hubJobExtras`, `hubSecondOpinion`, `hubProcedures`; `hub.ts` and `HubWorkspace.tsx` take hooks only. TAI's Hub control is `src/utils/tai/controls/`.

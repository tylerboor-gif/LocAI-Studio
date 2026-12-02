# v6.8.8.4 "Turn" - close

**NOT RELEASED · candidate.** Built and checked on Linux and the sandbox Mac's CI. Voice turn-taking and build-1 passed on Ty's Mac (below); the rest of this build is not proven there until his pass. The milestone grid has not been run.

Candidate: the branch tip, named by its SHA in the pull request (house rule 14: nothing is pushed after it is named). Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. PR: the one pull request from this branch to `main`.

## Ty's verification list (total about 50 min; about 57 private-cloud calls in all)

Never type a SHA; each command fills it in. If a step fails, stop and send its output.

1. **Pull and restart (about 5 min).** Pull the branch in GitHub Desktop, run `npm install` (the lock changed: the version line and cross-spawn), restart LocAI. No private-cloud call.
2. **Probes (about 18 min).** Run each as its own command and send back the receipts:
   - `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)` (about 6 min). You read six sentences to TIA from the screen. **Uses the private cloud: about 6 calls.**
   - `npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)` (about 5 min). On device only, no private-cloud call.
   - `npm run probe -- --stage memory-1 --sha $(git rev-parse HEAD)` (about 2 min). A dry read of the noticer's decisions. No private-cloud call.
   - `npm run probe -- --stage sleep-1 --sha $(git rev-parse HEAD)` (about 1 min). A dry run of sleep; changes nothing. No private-cloud call (it only reads the private cloud's state).
   - `npm run probe -- --stage pcc-1 --sha $(git rev-parse HEAD)` (about 3 min). **Uses the private cloud: about 10 calls.** Start LocAI with `npm run dev` in Terminal first.
   - `npm run probe -- --stage build-0 --sha $(git rev-parse HEAD)` (about 1 min). A free rehearsal of the Hub's repository job on your folder: $0, no model call, no dialog, no GitHub write. No private-cloud call.
3. **The full check-up (about 15 min). Uses the private cloud: about 41 calls.** Run it to the end. Routing should be at least 47 of 61. Export it from Skills.
4. **Voice and typing (about 7 min).** One voice conversation with pauses in the middle of sentences: she should answer each whole sentence once. One typed conversation. No private-cloud call beyond the check-up's.
5. **New models (about 2 min).** Hub > Squad > New models. On a model at stage 3 (marked ready), the card's sentence and the "Integrate with the Hub" button's hover text say it cannot finish until v6.8.8.5. Do not press Start.
6. **Releases (about 1 min).** Releases shows v6.8.8.4 with its label.

PLAN's step "Gemini 4 Neon on Interact, Projects, Compare, Roundtable and as a Hub crew member" is dropped: the Neon job was not run, so Neon is not integrated.

## When to dispatch the milestone grid, and what Ty merges

Ty merges the one PR from `claude/tender-brahmagupta-9an06v` to `main`. Nothing else.

As things stand the grid fails at preflight (Question 2 below); answer that first. Then dispatch the grid once, on the candidate SHA named in the PR, after your verification list passes and before you merge. Workflow "LocAI milestone full grid (manual only, NOT release)": the 40-character SHA, `AUTHORIZE_FULL_GRID`, runner `locai-sandbox`, VM on (see `docs/TESTING.md`). If your list finds a fault, the fix makes a new candidate and the grid runs on that one instead.

Merge steps, one PR to `main`, opened at the close. Ty merges; no builder merges anything.

1. In the PR on GitHub, press **Merge**.
2. In GitHub Desktop, switch to `main` and press **Pull origin**.
3. Quit LocAI.
4. In Terminal, in the LocAI-Studio folder, run `npm install`. (The lock changed.)
5. Start LocAI again (`npm run dev`).

## Ty's results

Nothing below is claimed beyond what his Mac showed. His verification list above has not run.

**Checkpoint 1 (Ty's Mac, `ca59b344`, 11-30).**

| Check | Result |
|---|---|
| turn-1 | Fail, SENTENCES_SPLIT: 6 of 6 found, 1 split, 7 replies, hostLineOnFragment 0, closesWhileVoiced 0, median first sound 3,238 ms |
| Before (a0f19c28) | 5 of 6 found, 1 split, 8 replies, 3 fragment replies, 1 host line on a fragment, 2 closes while voiced |
| practice-1 | Pass, PRACTICE_PASSES: 4 of 4, 15 single-candidate picks |
| TV conversation | One 236-character sentence with pauses, heard whole, answered once; the preference was kept in Memory, nothing from the TV |
| Smart Turn trial | 13 closes scored; he kept talking after 6; the model would have held 2 of those; 1 wrong delay; 47 ms median |
| Ty | "This convo went waaaay better in terms of allowing me to finish." |

**Checkpoint 2 (Ty's Mac, `cdfcc101`, 11-30).**

| Check | Result |
|---|---|
| build-0 | Pass, REACHED_THE_GRANT_DIALOG. New copy equals the commit (2,617 files); the old folder copy had 2,425 extra files; canary outside refused |
| The typo job from the one box | Staged from the branch at cdfcc10, base line shown, planned for $0.05, waiting at Go. Both Go buttons say "Go · est $0.24" and nothing says the first press opens the sheet and spends nothing. Ty read Go as spending |
| turn-1, gain raised | Fail: 5 of 6 found, 2 split with a sounded part reply, median first sound 5,473 ms, 8 quiet-input closes, 19 suppressed turns |
| turn-1, gain back to his original | Fail: 5 of 6 found, 1 split, 1 sounded part reply, median first sound 1,682 ms, 5 quiet-input closes, 4 suppressed turns |
| Dependencies | 2 advisories left; cleared by Ty |

**Session 4 kickoff (Ty's Mac, `5f09d2ca`, 12-01).**

| Check | Result |
|---|---|
| turn-1 | 6 of 6 sentences matched, `echoTurnsAnswered` 0, `echoTurnsRouted` 0, 1 interruption stopped in 2 ms, median first sound 2,087 ms, one split (38 ms of a reply sounded in a two-second pause) |

**Checkpoint 3 (Ty's Mac, `ffe4fd42`, 12-01).**

| Step | Result |
|---|---|
| turn-1 (on 5f09d2ca) | 6 of 6 sentences, 0 echo turns answered or routed, 1 interruption stopped in 2 ms, median first sound 2,087 ms; one split of 38 ms |
| build-1 | Pass, REACHED_THE_DRAFT: 2,645 files staged, both dialogs approved, pushed, sandbox run 46741290847 green for that commit, draft #119 read back. Ty closed it and deleted the branch |
| The typo job (job_mx58ut6l_or0u) | Failed at the writer. $0.05 spent. Nothing was pushed |
| The Gemini 4 Neon job | Not run |

## What each gate did

"Built" means built, pushed and checked on Linux, with the sandbox Mac's CI as the full check. Archived reports are on `archive/build-contracts-to-v6.8.8.4` (base URL below); GATE_F and GATE_GH stay in this folder.

- **Gate 0, the baseline.** Numbers from Ty's run on `main`: check-up 224 of 253, routing 47 of 61, `pcc-1` 10 of 10. Paperwork only. [GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_0.md).
- **Gate A, turn-taking.** LocAI Voice owns the close; one rule for speech after she starts; the Smart Turn trial, off by default. [GATE_A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_A.md).
- **Gate A5, the Checkpoint 1 corrective.** Her own voice no longer answered as his turn; the repeated lookup; the probe's scoring; the Mini preview; "Qwen" on a private-cloud session. [GATE_A5](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_A5.md).
- **Gate A6, the Checkpoint 2 corrective.** One native rule for "whose audio", probe host lines, Mini "Show less", `not-applicable` receipts, adm-zip 0.6.1 and katex 0.19.1, the red CI run's log tail. [GATE_A6](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_A6.md).
- **Gate B, TIA tells the truth about herself.** Memory skips speech the voice layer was unsure of; practice; the brain label; the private-cloud lines; the transcript preview; the Commands block. [GATE_B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_B.md).
- **Gate C, the repository job's start.** Named refusals; the job's copy is the commit; `build-0`; the lanes; one start; money that fits the task. [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_C.md).
- **Gate D and D3, new models.** One function says what a model is missing; the 44-model grandfather file; "Integrate with the Hub"; the base line's own heading; the Go label; the one box shows its crew. [GATE_D](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_D.md).
- **Gate E, three blocks.** The CI Mac lane sends no pack and Approve can be pressed; one completeness rule with a permanent unwired fixture; the closing probe judges a no-ticket job by its grant. [GATE_E](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/GATE_E.md).
- **Gate F, the no-ticket path.** F1 (12-file repository and an over-cap case, with a stand-in writer) and build-1 below the page. [GATE_F](GATE_F.md).
- **Gate G, truth during and after the CI wait.** G1 (reopening a job), G2 (the receipt read from the job log), G3, G4, G5 (one summary), G6. [GATE_GH](GATE_GH.md).
- **Gate H, CI time.** Quick lane in 3 shards plus a serial shard (481 s on the VM, whole run 13m24s, against 22m25s to 27m26s); typecheck stops the sandbox stage; house rule 20. [GATE_GH](GATE_GH.md).
- **Gate Z, this close.**
  - Version 6.8.8.4 in four places (`package.json`, `package-lock.json`, `APP_VERSION`, the first `RELEASES` entry) and the release entry.
  - The "Integrate with the Hub" card and button text say it cannot finish until v6.8.8.5 (`src/utils/modelIntake.ts` `stageSentence`, `src/components/NewModelsSpace.tsx` title).
  - cross-spawn 7.0.6 to 7.1.2 in `package-lock.json`: the advisory of 12-01 (7.0.0 to 7.0.6, critical, Windows-only, a dev dependency of eslint). `npm audit` shows 0 vulnerabilities.
  - Master docs; the archive (below).

## The release notes say

They lead with voice turn-taking on Ty's Mac, then build-1 below the page, then the plain sentence: a Hub job has not yet changed LocAI's code; the first real one stopped at the writer, and "Integrate with the Hub" cannot finish until v6.8.8.5.

## CI

Last green before the close: run 46724416494 on `ffe4fd42`. The close's own run on the candidate tip is read after the push and named in the PR with the SHA.

## Questions for Ty

1. The three old master docs (architecture, state and direction, contracts) did not move to the archive: `scripts/plan-evidence-retirement.py` reads them (see "The archive"). Move them in .5 and retire or repoint that script's roots?
2. **The grid will fail at preflight today.** `node scripts/preflight.mjs` reports `tests/work-queue/v6884-session5-build-1.ts: undeclared claim v6884.session5_build_1` and `tests/work-queue/v6884-session5-g2.ts: undeclared claim v6884.session5_g2`. It already failed this way at `ffe4fd42`; sandbox CI does not run it, the milestone grid does (`milestone-full-grid.yml:115`). The fix is registration only (the two claims in `src/utils/bench/planIntent.ts`, rows in `suites.ts` and `TEST_DISPOSITION.md`), but this session was limited to the one dependency, so it was not made. Register them as a new candidate before you dispatch the grid, or carry it to .5 and dispatch the grid after?

## Carried to v6.8.8.5

**The typo job's three faults** (job `job_mx58ut6l_or0u`, as seen on his screen, SESSION_6):

1. The sheet's first box read "LocAI could not read this job's branch or GitHub (Remote issue changed. Reload and review both versions.)" on three opens over an hour; a page reload and one more try cleared it. GitHub answered 200 for the ref throughout. On the base action that sentence can only be PUBLISHER_BUSY (publisher.mjs:758) or a 409/412/422 from GitHub (service.mjs:133), so the publisher was busy; what held it is not known. The sheet printed the sentence and dropped the named reason.
2. After Approve and the grant, the Implementer (gpt-6.1-sol) answered: "No project files are in scope for this job, so I could not read or edit src/utils/hubCost.ts. No files were changed." and asked the Lead to "enable access … in the job settings". It used no workspace tool.
   That is filesIndex's sentence (hub.ts:1757-1759: "No project files are in scope for this job. Say so rather than guessing at file contents — the user chooses which files a crew may see, in the job settings."). A contained code job gets it alongside the code-job briefing that tells the writer to use workspace_search and workspace_read (hub.ts:4246). The two instructions contradict each other and the model followed the first. Only output === 'repo' gets the other wording.
   The planner has not confirmed whether the workspace tools were offered on that turn.
3. Then "script ci:push · Not run · The candidate could not be pushed to the job branch: Rem…" on a candidate with 0 files changed, and the job stopped at "Needs review · 1 of 1 check could not run".

**From SESSION_6's "Carried to v6.8.8.5":**

- The repository job's writer has never been exercised by a test: F1 uses a stand-in writer. The first gate of .5 is a test that runs the real job engine and the real writer tool loop against a scripted provider at the wire, in CI, on a model-integration change; Ty is not asked to try a Hub job again until it is green.
- The publisher refuses a read while another action is in flight; reads should wait their turn. The fixture should drive the real lock.
- "1 not run: ci-quick-lane (ESCALATED)" on a lane that ran 552 files and passed.
- The sheet's spend limits start at $2; the steps said $0.50.
- Retiring the page's five older echo rules: after a second clean turn-1.
- "Use my own change" as an idea.
- Everything already listed for .5 and .6 in RESUME.md. (Collected below.)

**Everything already listed for .5 and .6.** There are no ".6" items in any of these files. Each item keeps its wording; the source is named. Duplicates are dropped.

From PLAN.md, "Carried to .5":
- TIA noticing new models and launching the job; several models in one job; generative models' contract; retiring `selfbuild-locai`, `repair-ticket-backlog` and the batch flow's old ending; wiring a turn model into the close if A4's numbers earn it; Carbon and Hydrogen's contract and profile disagreement; discovery for Alibaba, DeepSeek and Z.ai; Antigravity as a lane; the behaviour checks that only assert elements exist (#63); the launcher's one connection; the .3 carried list's toggle rows, 13 caret folds and grandfathered checkboxes and selects.

From SESSION_3.md, "Carried to .5 (do not build)" (items not already above):
- Smart Turn re-run at normal gain; a recogniser trial; lag; one source for the registries.

From GATE_A5.md, "Carried to .5 (additions)":
- Smart Turn: re-run the trial at normal gain with more closes (Checkpoint 1: 13 closes, 6 continued, 2 caught, 1 wrong delay, 47 ms).
- The speed proposal (the decision during the settle wait), if Ty takes it.
- The memory check-up's cap coupling, if Ty agrees.

From GATE_A6.md, "Carried to .5 (additions)":
- Retire the page's older echo rules (Question 1).
- The echo canceller and gate level question (item 5), from Ty's re-run.
- A trial of another on-device recogniser, with the level record as baseline.

From GATE_C.md, "Carried to .5" (its first item, the log tail, was built in Gate A6):
- TIA's wiring onto the one start (the plan puts it in .5).
- Retire `selfbuild-locai`, `repair-ticket-backlog`, `IssueJobPublishing` and the hand-set-up code-job controls onto the one path.

From GATE_D.md, "Carried to .5 (additions)":
- Carbon and Hydrogen's profile against their contract (Question 1).
- The Opus 5.5 and Grok 4.7 price mismatches (Question 2).

From GATE_0.md, "Check-up misses carried":
- Check-up misses to carry: routing r17, r18, r32, r33, r36, r37, r44, r45, r48, r49, r50, r51, r57, r60; Apple b18, b21, b26, b28, b29, f03, u10, s06, n1, n2, r4, r5; private cloud t02, b21, s07.

From GATE_F.md:
- Carbon and Hydrogen read NOT "Wired in" (grandfathered, carried to .5).
- ".5 idea: "Use my own change" (not built; judge on its own merits)": Ty, 12-01 [T]: do not build this now. The design text is in GATE_F. (Same as the SESSION_6 bullet above.)

From GATE_GH.md, SESSION_4.md, SESSION_5.md and BUILD_STATE.md: no further carried lines. SESSION_5 records that the CI speed items Session 4 carried to .5 were reversed and built in .4. Open Questions in BUILD_STATE (A6-1 to A6-3, D-1, D-2) were answered 12-01 and are covered above.

## The archive

Per house rule 16, v6.8.8.3's folder and this build's superseded gate reports (GATE_0, GATE_A, GATE_A5, GATE_A6, GATE_B, GATE_C, GATE_D, GATE_E) moved to `archive/build-contracts-to-v6.8.8.4` (at `c7fe87b4`), same paths: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract

`docs/LocAI_HISTORY.md` also moved there and leaves a three-line pointer. `docs/LocAI_ARCHITECTURE.md`, `docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md` and `docs/LocAI_CONTRACTS.md` did not move: `scripts/plan-evidence-retirement.py` reads them as roots when it traces references, and pointers would shrink what it traces, so its plan could retire evidence they still name. They stay, untrusted, until Ty answers the question below. This folder keeps PLAN, SESSION_2 to SESSION_6, GATE_F, GATE_GH, BUILD_STATE and this file.

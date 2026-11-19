> **Historical copy.** This is `RESUME.md` as it stood on the branch tip `2426f871` (Gate 10 and the launch-crash corrective built, Checkpoint 4 run on Ty's Mac but not yet recorded), before the close shortened it (house rule 12). It keeps the per-gate escalations for the one milestone run and the builder questions as they were asked. Its "Next steps" are out of date and its links are written from the repository root. The close is in [CLOSEOUT](CLOSEOUT.md); the Hub's known failures are in [HUB_KNOWN_ISSUES_2026-11-19](HUB_KNOWN_ISSUES_2026-11-19.md); the live status is the repository root `RESUME.md`.

# v6.8.7.5 — Bring It Home

**IN PROGRESS · Gates 4, 5, 6a, 6b, 6c and 7 done; Gate 8 built and pushed, Checkpoint 4 pending; Gate 9 and its follow-up (PDF and Word attachments, Ty's answers) built and Linux-verified, owner check pending · NOT RELEASED · NOT QUALIFIED.** App version stays 6.8.7.4 until the close.
**Gate 10 (carried items): built, pushed and Linux-verified; the candidate is the tip of this branch; owner check pending; NOT RELEASED · NOT QUALIFIED.** Report: [GATE_10](docs/build-contract/v6.8.7.5/GATE_10.md).
**Launch-crash corrective:** the app crashed at every launch because `startModelChecks` (`src/utils/modelCheck.ts`) called the bare timer globals as members of an object ("Illegal invocation" in a browser; Node allows it, so tests passed).
Fix commit `bbdd6e7c` makes the default timers wrappers that call the globals, with a test that fails on the old line; Linux-verified only; the candidate is the new branch tip; owner check: the app opens and the Models pill reads "checked just now" about 20 s later.
Base: `main` at `073dae0b`. Branch `claude/ecstatic-hopper-n3rktv`. **The candidate is the tip of this branch** (named in the
session report; nothing is pushed after it). Linux-verified only; nothing here is owner-Mac acceptance.
Gate 7 and its two correctives are done on this branch (code commits `a9e6ac11` to `da16086e`, corrective commit `9cf703aa`, corrective 2 commit `6d84802a`, plus its docs commit). Gate 8 (TAI at the controls) is merged on top of corrective 2 and pushed, with Ty's corrections in (the routing decision for every unrecognized local turn, the measurement, the Stop wording); Checkpoint 4 is next (GATE_8). Open on it (GATE_8 › Verified where): `scripts/preflight.mjs` exits 1 for the build-wide undeclared v6875 claims (not new in this gate). The quick lane found one test broken by the new header label (`tests/mounted-ui/mission-control-polish.tsx`); it was moved and passes (see GATE_7). Gate 7 corrective 3 (one planning request with no tool schemas, one shared figure, Team and tabs fix, `plan-check`) is built and Linux-verified, not pushed; Ty must recheck tabs and Team on the Mac (see GATE_7 › Corrective 3). Checkpoint 3 (the paid self-build run, see GATE_7) will also produce the `openHub` and `launcherWaitWorstMs` numbers.

Links: [build plan](docs/build-contract/v6.8.7.5/LocAI_v6_8_7_5_BRING_IT_HOME_BUILD_PLAN_2026-11-17.md) ·
[GATE_0](docs/build-contract/v6.8.7.5/GATE_0.md) (what changed, the measurements, test results, Checkpoint 0) ·
[GATE_1](docs/build-contract/v6.8.7.5/GATE_1.md) (the conversation engine, test results, escalation) ·
[GATE_2](docs/build-contract/v6.8.7.5/GATE_2.md) (the conversation on screen, test results, Holds) ·
[GATE_3](docs/build-contract/v6.8.7.5/GATE_3.md) (the shell, Hold closed, test results) ·
[GATE_3B](docs/build-contract/v6.8.7.5/GATE_3B.md) (the corrective: next step, Job panel, thread, artifact stage; item 11 Hold) ·
[GATE_4](docs/build-contract/v6.8.7.5/GATE_4.md) (Say it: one sticky row, the brief, questions, size, crew, capability sheet, plan check) ·
[GATE_5](docs/build-contract/v6.8.7.5/GATE_5.md) (Prove it: rehearsed or proven live, consent, manifest, patient driver, check_my_work, hub-chess probe) ·
[GATE_6A](docs/build-contract/v6.8.7.5/GATE_6A.md) (Checkpoint 2 fixes: checks isolated, one-turn reviewer, one time limit, viewer cost, model ids, Expand, box first, run the checks again) ·
[GATE_6B](docs/build-contract/v6.8.7.5/GATE_6B.md) (packs, the remote lane and provider copies: code map, packs, default pack under the cap, one writer at a time; delete the provider's copy, Antigravity decision, retention line) ·
[GATE_6C](docs/build-contract/v6.8.7.5/GATE_6C.md) (a running Hub job crowds the polls; Hub provider streams counted; launcher wait on the hub-chess receipt) ·
[GATE_7](docs/build-contract/v6.8.7.5/GATE_7.md) (issue to draft PR as one conversation: Fix with the Hub, one consent sheet, receipts and draft PR in the thread, Stop at the provider, Checkpoint 3) ·
[GATE_8](docs/build-contract/v6.8.7.5/GATE_8.md) (TAI at the controls: the Hub switch and two limits, start, Go rule, relay, answer, stop, one job two views, probe stage hub-tai, Checkpoint 4) ·
[GATE_9](docs/build-contract/v6.8.7.5/GATE_9.md) (files on a job, the Roundtable writes the brief, second opinion, saved procedures, owner check) ·
[GATE_10](docs/build-contract/v6.8.7.5/GATE_10.md) (carried items: model lists checked every 4 hours, the quiet models pill, claude-sonnet-5 cache rates, Gemini environment delete path, check-up speeds, the Bench tests the candidate; owner check) ·
[v6.8.7.4 RESUME as it closed](docs/build-contract/v6.8.7.4/RESUME_AT_CLOSE.md).

## Next steps

1. **Owner check for 6a** on the Mac: [GATE_6A](docs/build-contract/v6.8.7.5/GATE_6A.md).
2. **Owner check for 6b** on the Mac: [GATE_6B](docs/build-contract/v6.8.7.5/GATE_6B.md).
3. **Checkpoint 3** (the paid self-build run) on the Mac: see [GATE_7](docs/build-contract/v6.8.7.5/GATE_7.md).
4. **Gate 8** is built and pushed, merged on top of Gate 7 corrective 2: next is **Checkpoint 4** (steps in [GATE_8](docs/build-contract/v6.8.7.5/GATE_8.md)).
5. **Gate 9 owner check** (no spend, about 6 minutes; also in [GATE_9](docs/build-contract/v6.8.7.5/GATE_9.md)):

```
Owner check (Gate 9) · no spend · about 6 minutes
1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI.
2. Hub › ＋ New job › "What do you want?" › Attach files… › choose your resume as a PDF or a Word (.docx) file. It is listed under the box with its size; the line beside the button states the limits. Drag a small text file onto the box: it joins the list. Press Remove beside it. Then Attach files… › choose a picture (.png or .jpg): it is refused by name with the reason. Press Cancel. Nothing was created and nothing was sent.
3. Hub › the job list › a job whose plan is waiting for Go › Job tab › the reply box at the bottom of the conversation › Attach files… › choose a harmless one-line text file › Attach to the job · held until Go. The conversation shows "You attached <file>", and the plan check in the plan reply shows "The crew may read the file you attached. Its contents stay on this Mac until you press Go." with its name, type and size. Then, in the same reply box, under "Held on this Mac until you press Go:", press Remove beside the file: it leaves the list and the plan check. Do not press Go.
   If no job is waiting for Go, seeing the plan check needs a new plan, which is a paid Lead turn (Hub › ＋ New job › type an ask › Attach files… › Start · plan est $…; the button shows the estimate). Skip it if you want no spend.
4. Roundtable › a room whose last session has finished replies › Files (the tab beside Panel and Notes) › ⬢ Send to Hub. The sheet shows "Brief for the Hub" with What do you want?, How will you know it is right? and Open questions for the Lead filled in from the discussion, and "Open Hub draft" is gone. If the room's verdict line reads READY_FOR_HUB, it also has "Send to Hub as a brief", which opens the same sheet. Press Cancel: "Start in the Hub" would begin a paid planning turn.
```

6. **Gate 10 owner check** (also in [GATE_10](docs/build-contract/v6.8.7.5/GATE_10.md)):

```
OWNER CHECK (no spend, about 2 minutes)
 1. GitHub Desktop › this branch › Pull origin. Quit LocAI and start it again. Do not open the GPT space or Compare.
 2. Wait about 20 seconds on whatever space opens. In the top bar, just left of the ticket pill, the models pill is there. With nothing new it reads "Models" and "checked just now" (or "checked N min ago"), with no count. Hold the pointer over it: "No new models since you last looked · model lists checked …". If a provider's list could not be read, it also says "Could not read: <provider>". If something new arrived, it reads "New models" with a count, as before.
 3. Hub › Labs › Decision Lab › Governor › Candidates. Under the candidate cards, "Reading and writing speed" shows Qwen3.5-4B and Apple Intelligence, each with "Reading speed" and "Writing speed" side by side in tokens/s from the last 30 days. Apple's reading speed reads "Not measured: Apple reports no prompt token count." and Apple's writing speed is marked "estimate". Nothing is sent.
```
7. **Gate 11 (close) is a separate session; do not start it.**


## Questions for Ty

- (a) Saved revisions without a "capabilities" list keep their model access in the viewer. Keep that, or switch it off?
- (b) was answered by Gate 6a item 10: the box is now the first screen.
- (c) Delete a finished task's runtime too (container; Claude session, environment and files), at the cost of the existing "reuse the runtime" promise? Today it is deleted when LocAI retires it; deleting after every run broke five protected tests on reuse and crash recovery.
- (d) OpenAI `DELETE /responses/{id}` and `/containers/{id}` and Claude `DELETE /v1/sessions/{id}` are confirmed; the Gemini delete addresses for a stored interaction and an agent environment are still unconfirmed against Google's reference.
- (e) Stop on an OpenAI Hosted Shell run now deletes its container, because that request has no cancel address. A reopened job starts in a fresh container (it would have anyway). Keep?
- (f) Approving the consent sheet also approves hosted runtime whose price LocAI cannot bound in advance (the sheet says so). The old screen left that to a separate setting. Keep it on the sheet?
- (g) A ticket job's crew drops read-only workers, because in the remote lane every worker task is a remote gate that needs a writer. A checker that reads the result without running a gate would need a lane change. Leave for a later gate?
- (h) Caching on Hub tool loops is now on unless the optimizer setting is "off" (before, it needed "apply"). For claude-sonnet-5 the admission estimate still prices new input at 1x, so the first call of a loop can settle up to 25% above its estimate. Add exact cache rates for claude-sonnet-5 to the table?
- (j) A code job made by hand keeps the folded workspace controls under the crew on the Team sheet. Accept, or give them a different home?
- (k) A ticket job has no restage control now. Is restaging needed?
- (l) Is the planning output cap (4,000 tokens times the thinking factor; 8,000 for Gemini) right?
- (i) was answered by corrective 3: one check, one figure.

## Questions for Ty (Gate 8)

- (G8a) Hub control by voice works on the Qwen + Apple brain only; other brains and the cloud voices cannot start or steer a Hub job this gate. Keep?
- (G8b) TAI never answers "prove this live" at Go, even inside the per-job limit. Keep?
- (G8c) "A fact TAI already holds" means only what Ty already said for that same job. Keep?
- (G8d) A request heard only through the wake word starts nothing. Keep?
- (G8e) After a restart TAI does not press Go by itself on an older plan. Keep?
- (G8f) A job TAI starts has the per-job limit as its hard ceiling, and corrective 2 limits planning to a quarter of a job's ceiling: $0.25 for a $1 limit. A Lead whose planning call is estimated higher is refused by the Hub, and TAI says the Hub's reason. Keep the per-job limit as the ceiling (and use $2 at Checkpoint 4 if $1 does not plan), or give planning its own allowance?

Decided by Ty (not questions): with the Hub's engine registered, every unrecognized local turn takes the routing decision, switch on or off, and a job is refused with "The Hub is switched off in What TAI can do." when off; the hub-tai probe measures speech-end-to-first-sound and the decision wait, on and off; TAI says "I’ve stopped talking; the job is still running." versus "I’ve stopped the job." (TAI's Stop still does not stop a Hub job).

## Answered by Ty (2026-11-19, Gate 9)

- (G9a) Yes: the Lead sees attached file names, never content, before Go.
- (G9b) Keep: a file attached in the conversation after Go is readable at once.
- (G9c) Yes: a Remove button for a held file.
- (G9d) No paid polish.
- (G9e) Offer "Save how this was done" on ticket jobs as well.
- (G9f) Keep the default-model chips.
- (G9g) Remove "Open Hub draft" from the Roundtable sheet.

## Questions for Ty (Gate 10)

- (G10i) claude-sonnet-5-5 cache read: Anthropic's page says $0.10/MTok; LocAI uses $0.20, so it over-states (the safe side). Correct it in a later change?
- (G10j) Gemini: the interaction delete is still unconfirmed (Google's API description lists none), and the environment read there is `GET environments/{id}:get` where LocAI reads `GET /environments/{id}`. Check both against the reference page on a machine that can read it?
- (G10k) Alibaba is left out of the scheduled model check (needs a chosen profile). Include it later?

## Answered by Ty (2026-11-18)

- The plan's six questions: all defaults accepted, including changes C1-C5.
- Checkpoint 0 is done: the hub-0 receipt on issue #101 is PASS, REACHES_EDGE, on `a2c5d190`. The gap Ty meant is closed; the empty pane under a short Board is fine as it is.
- The builder's three Gate 1 choices stand: Go never approves a stale plan; a finished job's conversation stays writable for Ask now; a queued note on a failed turn returns to the queue.
- Note (not a question): Compare Projects kept its 12 px; only the Hub pages lost it.

## Holds

- **Item 11** (first-open flicker of the chess artifact): HOLD. Measured by `hub-chess` play (first-open counts); nothing changed. Cause (layout loop versus first-load cost) still not named.
- The `runtime-ii-network-edge` Hold was closed in Gate 3 (Item 0).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts` reads as a broad change (a registration list for the two new tests), not as REGISTERED.
- **E3/E4:** `src/utils/hub.ts` changed, so 265 protected tests were selected; over budget, the changed test files and many protected tests were deferred. The builder ran the three changed test files and `v6821-canary-closeout.ts` alone: all pass.
- **Gate 1:** quick lane ESCALATED again, E1 (suites.ts registration), E3 (hub.ts, 265 protected tests selected), E4 (656 s over 240 s budget; 214 ran, 68 deferred). All that ran passed; the new test and 14 related tests passed alone; tsc passes. Details in GATE_1.
- **Gate 2:** quick lane ESCALATED, E1, E3 (hub.ts from Gate 1), E4 (661 s over 240 s; 214 ran, 69 deferred). All that ran passed; the new test and 46 related tests ran alone, all pass except the Hold (the new test was intermittent, then fixed: 15 of 15 alone); tsc and design check pass. Details in GATE_2.
- **Gate 3:** quick lane ESCALATED, E1, E3, E4 (683 s over 240 s; 61 changed files; 215 ran, 73 deferred). All that ran passed; 21 related files ran alone, all pass; probe tests 130/130, quick-lane tests 17/17; tsc and design check pass. Details in GATE_3.
- **Gate 3b:** quick lane ESCALATED, E1, E3, E4 (698 s over 240 s; 71 changed files; 215 ran, 76 deferred). No file failed; 12 related files and all bench-integrity files ran alone, all exit 0; probe tests 337/337; tsc and design check pass. Sandbox CI run for `f982117c` was still queued. Details in GATE_3B.
- **Gates 4-5:** quick lane ESCALATED, E1, E2, E3, E4 (719 s over 240 s; 97 changed files; 215 ran, 83 deferred). Every test that ran passed; only the known Swift NOT RUN lines fail. 207 of 207 related files passed on their own; probe tests 343/343; tsc and design check pass. Sandbox CI on the tip showed success (read only, not release). Details in GATE_4 and GATE_5.
- **Gate 6a:** quick lane ESCALATED and one file failed, since moved: E1, E2, E3, E4 (1243 s over 240 s; 112 changed files; 215 ran, 213 deferred). `tests/recovery-review/discard-draft.tsx` failed (box-first screen); moved after the lane, it and all 8 `recovery-review` files pass alone. Wide run before the registration: all related files pass; tsc, design check pass; probe tests 343/343. Details in GATE_6A.
- **Gate 6b:** quick lane ESCALATED (UNCOVERED, E1, E4) after slice B; no file failed. See GATE_6B.
- **Gate 6c:** quick lane ESCALATED (UNCOVERED, E1, E4; 141 changed files; 216 ran, 221 deferred); no file failed. See GATE_6C.
- **Gate 7 (with its correctives):** quick lane did not reach ESCALATED: it ended FAIL on `tests/mounted-ui/mission-control-polish.tsx` (`header_order` expects "Standalone", the header now says "Code job"; `per_crew_spend_kept` 0 !== 3). 172 changed files; 25 always-on; 217 ran, 227 deferred; codes UNCOVERED, E1, E2, E3, E4. No other file failed. The file was moved after the lane and passes alone; the lane was not re-run. See GATE_7.
- **Gate 8:** quick lane vs `cfc910c9`: E4 (867 s over 240 s; 39 changed files; 216 ran, 108 deferred, the new gate 8 tests among them; run alone instead). Results on the corrected tip are in GATE_8 › Verified where. See GATE_8.
- **Gate 9:** quick lane vs `origin/main` ESCALATED (UNCOVERED x3 in older scripts, E1, E4: 1360 s over 240 s; 225 changed files; 25 always-on; 219 ran, 237 deferred). No file failed; the three new test files were deferred by the lane and pass alone (9, 1, 2 proofs); design check and artifact check pass. See GATE_9.
- **Gate 9 follow-up** (`b4e20245` plus its docs commit): quick lane vs `origin/main` ESCALATED (UNCOVERED x3 in older scripts, E1, E4: 1360 s over 240 s; 227 changed files; 25 always-on; 219 ran, 237 deferred). No file failed; the five related suites pass alone; design and artifact checks pass. See GATE_9.
- Not run (need macOS): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.
- Every test that ran passed. Details in GATE_0.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the plan.
- Never read `src/utils/hub.ts` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` for the quick lane.
- Ty pulls in GitHub Desktop; never ask him to check out a commit.
- Do not rebuild the thread or the shell (`hubShell.ts`, `HubShell.tsx`, `HubJobSettings.tsx`): the screen calls `hubCommands` only; `HubThreadView` is the one conversation component.
- New logic lives in `hubBrief`, `hubSize`, `hubCapabilitySheet`, `hubPlanCheck`, `hubProof`, `hubSelfCheck`, `artifactReplay`, `acceptanceSettle`, `hubReviewer`, `hubSelectable`, `hubRecheck`, `hubBoxDefaults`, `runtimeSpendRow`, `hubBuild`, `hubBuildThread`, `hubToolResult`, `hubPlanBudget`, `hubPlanMap`, `hubRemoteCall`, `hubJobFiles`, `hubJobExtras`, `hubSecondOpinion`, `hubProcedures`; `hub.ts` and `HubWorkspace.tsx` take hooks only.

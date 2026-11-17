# LocAI v6.8.7.5 — Bring It Home (the Hub build)

Planner: Claude (Fable 5.2, claude.ai), with Opus 5.5's investigation earlier in the same chat · Owner: Ty · 2026-11-17
Base: `main` at `073dae0bfb7b9076a9f8728e2fb2c017973420f2` (v6.8.7.4 + grid modernization). Build folder: `docs/build-contract/v6.8.7.5/`.
The number and name are working titles. Ty names builds; rename the folder if he does.

Ty's standing instruction applies: this plan is guidance, not contract. Where the code disagrees with it, take the safer reading and write the question in `RESUME.md`.

---

## Why this build exists

Ty wants to state a goal in plain words and have the Hub plan it, do it, and prove it by using the result. Soon TAI will do the asking for him. The Hub already has most of the machinery. It is operated like machinery: seven stages, four tabs, eight buttons, a settings rail, and no way to talk to the crew.

**The one idea of this build: a job is a conversation.** The brief is Ty's first message. The plan is the Lead's reply, with a cost and one Go. Crew members can be spoken to and can ask. Verification reports into the same thread, line by line. Acceptance is Ty's last message. Every control becomes a named command on the job, and the screen and TAI call the same commands.

Two real jobs prove it: a chess game Ty plays against Grok, and one bite-sized fix to LocAI itself that ends as a draft pull request.

## What was verified (the basis for this plan)

Read on `main` `073dae0` on 2026-11-17. Function names are given, not line numbers, because lines move.

### What already exists (build on it; do not rebuild)

| Thing | Where | Note |
|---|---|---|
| A live Crew Room | `CrewRoom` in `HubWorkspace.tsx` | Per-member columns: the assembled prompt, the live reply (last 12,000 characters), the tool log. Read-only. **The 11-17 handoff said no live view exists; that was wrong.** What is missing is talking back. |
| A try-check-fix loop | `requestScopedRepair`, `requestCausalRepair` in `hubRepair.ts`; `maxRepairs` | A failed check queues a repair task with the failure evidence. It works between turns, not inside one. |
| Verification by use, for web artifacts | `artifactAcceptance.ts` (`observeArtifactCriterion`, `verifyArtifactAcceptance`) | A separate source-blind turn writes click/type/assert/wait/reload scripts; the host runs them in a frame and records what it observed at each step. |
| Hold states | `HubTask.holdpoint` (`waiting-owner`, `waiting-authority`, `waiting-spend`, `paused-safely`, …) | "Waiting on you" maps onto `waiting-owner`. |
| A control-truth table | `jobActions` in `hubJobActions.ts` | Says for each lifecycle control whether it is available, enabled, and why not. The seed of the command layer. |
| Popovers | `WorkerInspector` (`HubWorkerInspector.tsx`), the Task Inspector in `Board`, `HubSheet` | Today they hold settings and reports only. |
| Auto crew advice | The guided Draft (v6.8.2.1), `workerFitness`, `observedTaskCostRange` | Recommends seats from the catalog and real costs. |
| Issue-linked publishing | `scripts/github/publisher.mjs`, `IssueJobPublishing.tsx`, `remoteCodeJob.ts` | Remote-verified jobs publish to `locai/issue-N-job-X` and open a **draft** PR, each step confirmed in a native dialog. Never run live. Local-lane publishing is denied by design. |
| Tickets are GitHub issues | `tickets.ts`, `WorkQueue.tsx` (`Repair with Hub`), preset `repair-ticket-backlog` | The bite-sized self-build path. |
| TAI's Hub placeholder | `hub.escalate` in `src/utils/tai/capabilities/declared.ts` | Declared, `not-in-this-build`, `not-switchable`. `refusalFor` in `dispatch.ts` refuses every `spend` effect with "Spending arrives in a later build." |
| TAI jobs and Today | `src/utils/tai/jobs/queue.ts` (states include `waiting-on-you`), `TaiToday.tsx` | Where a Hub job started by TAI shows up. |
| Chess vs Grok | `src/data/benchmarks.ts` | **Active**, not "planned" as the 11-16 handoff said. |
| Connection counting | `launcherPool.ts`, `telemetry/pageLoad.ts` (`openWorst`, `openKinds`) | Counts what holds the browser's six connections. |

### What is broken or missing (each verified in code)

| # | Finding | Where |
|---|---|---|
| F1 | The Hub stops 12 px short of the window. One padding rule out-ranks the later rule that zeroes it. Removing it was measured in a headless browser: the Hub reaches the edge. | `src/styles/29-v662.css`, the rule for `[data-page="hub"] .main-content`, `padding-bottom: 12px` |
| F2 | A real failed check is recorded as "succeeded, unverified" whenever another check is inconclusive. | `verifierVerdict` in `hub.ts` |
| F3 | A 502 followed by a network error on the retry sends a third request. | `retryGateway.ts` |
| F4 | Acceptance runs against a host that only allows **the crew's own models**. A chess job with a Claude Lead and a GPT Implementer can never get a Grok move during acceptance. | the `acceptance` branch of `runTaskChecks` (`live.policy`, `live.requestPermission`) |
| F5 | The other artifact check runs on a stand-in host that treats `grok-4.7` as available and approves everything. It cannot fail the way the real page fails. | `verifyRuntimeBridge` in `runtimeContract.ts`, `createStubRuntimeDeps` |
| F6 | An artifact whose `locai.runtime.json` omits the `capabilities` list is accepted as valid, and its saving rights come out empty. Ty's chess page shows exactly this refusal. Only benchmark jobs are handed the correct manifest text. | `validateRuntimeManifest`, `declaredStateCapabilities`, the producer briefing in `runJob` |
| F7 | Nobody can message a running worker; a worker cannot ask Ty anything; "Revise with intent" refuses while a job runs. | `revisePlanWithIntent`; no message path exists |
| F8 | Hub workers get each transport's default tool rounds: 6 on Claude and the OpenAI-style transports, 4 on Gemini. Set by accident, never by the Hub. | `runHubWorkerTurn` passes no `maxToolRounds` |
| F9 | The remote lane refuses the repo today: **2,164** entries against a cap of 2,000 (counted with the lane's own `transferredFor`). 23.7 MiB against 64, so only the count is over. `scripts/probe` (222) and `scripts/tai-native` (131) alone bring it to 1,811. | `SOURCE_TRANSFER_LIMITS` in `scripts/heal/remote-lane.mjs` |
| F10 | LocAI never deletes the provider's copy after a remote job. Anthropic managed sessions persist until deleted; OpenAI responses default to 30 days; Gemini interactions 55 days on the paid tier. All three have delete calls. | `providerExecution.ts` has no delete call |
| F11 | The Test Bench's "current release" is the last entry of a newest-first list: **6.7.4**. Its lanes run in the folder LocAI runs from, not the candidate. | `CURRENT_BENCH_RELEASE` in `bench/report.ts`; `cwd: process.cwd()` in `scripts/bench-run.mjs` |
| F12 | A code job's workers share one staged copy with no rule against two writers at once. | `codeWorkspace` in `scripts/heal/session.mjs`; the scheduler in `runJob` |
| F13 | Still present from the Astra audit: H06 (the Hub page subscribes to the whole ledger), H07, H08, H09, R01, R04, R05. | see the planner chat; H08 and R01 are used as self-build issues below |
| F14 | `RESUME.md`, `AGENTS.md` and `docs/LocAI_START_HERE.md` on `main` point at old builds. | repo root and `docs/` |

**Not verified:** why Ty's chess artifact passed 11 of 11 with a manifest that fails live (the job's files are needed; F4–F6 are the candidates). Whether a second, smaller gap remains under the Board's card once F1 is fixed. What holds the six connections during a Hub run with TAI talking.

---

## Decisions

### Made by Ty (2026-11-17)

1. A job is a conversation; that is the spine of the build.
2. The plan check is a script. Behind it is an optional "second opinion" seat any model can fill; Luna is the first candidate, measured with and without.
3. TAI may start a Hub job within a spend limit Ty sets, answer crew questions from facts he knows, and tell Ty when something waits. He never accepts work or raises a limit. **Everything TAI does in the Hub is tied to the Hub switch in "What TAI can do" being on.**
4. Chess first, then a bite-sized self-build: fixing a linked GitHub issue or a model integration.
5. Antigravity is allowed on the remote lane. Ty sets retention in the provider consoles himself.
6. Crew threads appear as a popover on a worker, and must work with the Hub's existing model and task popovers.
7. Fable and Opus never run or watch test grids and never do documentation upkeep. Sonnet does both and escalates named failures only.

### Changed by the planner from earlier agreements (Ty to confirm; each has a reason)

| # | Earlier | Now | Reason |
|---|---|---|---|
| C1 | One staged copy per writing worker | **One writer at a time** in a code job; readers stay parallel | Same safety, a few lines in the scheduler, no merge step. Per-writer copies wait for a job that needs parallel writers. |
| C2 | Screenshots per acceptance line | **Recorded observations per step, plus "Watch this check"** (the host replays the script in the open viewer at human speed) | A browser page cannot screenshot its own frame. The observations already exist. Screenshots through LocAI Browser can follow later. |
| C3 | Test Bench candidate fix first | The one-line "current release" fix in Gate 0; **running lanes in the candidate moves behind the home line** (Gate 10) | The self-build runs on the remote lane, which already tests the changed copy. The Bench is not on its path. |
| C4 | TAI as analyst ("what would it take to…") in this build | **Carried to the TAI build.** The pack format is built so it serves him. | Keeps this build about the Hub. |
| C5 | Tool rounds as the worker's limit | **Attempts and dollars** as the limits; tool rounds set generously and out of sight | Ty already understands both, and the Ledger already enforces dollars. |

### The home line

Gates 0–8 are the product: the conversation, the two proofs, and TAI at the controls. Gates 9–10 are valuable extras. If budget or patience runs short, the build closes after Gate 8 and they become the next point build. Nothing in 0–8 depends on them.

---

## How to work

**Sessions.** One gate is one fresh builder session. Each gate ends with a push, and the branch tip is the candidate (house rule 14). The planner writes a self-contained kickoff for every gate; the first is at the end of this plan.

**Models.** Fable for judgement-heavy gates, and it builds the hard parts itself. Opus (high) for conventional gates and correctives. Sonnet for everything in "Sonnet's job" below.

**Sonnet's job, at the end of every gate.** The builder hands a Sonnet subagent this list and reads back only failures:
1. Run the quick lane (`npm run test:quick`) and the script tests the change touches.
2. Register new tests the usual way.
3. Write `GATE_n.md` in the build folder: what changed, what was verified where, what was not.
4. Update `RESUME.md` (short) and `BUILD_STATE.md`.
5. When a `sandbox-ci` run lands, read its verdict. Report failing file names only.
Fable and Opus do not read raw logs. One focused look per failure; if the cause isn't clear, mark it Hold with what's unknown (docs/TESTING.md, "Builder test budget").

**The grid.** Never dispatched by a builder. Ty starts it once on the final candidate; the Sonnet close session reads it with `scripts/grid-diagnose.mjs` and escalates named failures to Opus with a kickoff from the planner.

**Keep context small.**
- `hub.ts` is 6,848 lines and one of the two widest files in the quick lane. **Never read it whole.** Each gate lists the functions to read; open them by name.
- **New logic goes in new files** named in each gate (`hubThread.ts`, `hubCommands.ts`, …). `hub.ts` and `HubWorkspace.tsx` get hooks and calls only. This keeps the quick lane inside its 240 s budget and keeps the next session's reading short.
- Stop rule for every gate: when the gate's "done when" is met, push and stop. Do not start the next gate in the same session.

**House rules that bite here.** 1 (nothing leaves the Mac without Ty's say-so: packs, the remote lane, live proof); 2 (approval is bound to the exact plan: the plan fingerprint stays); 3 (Stop really stops, including a worker waiting on an answer); 4 (TAI says "started", never "done"); 9 (shared UI blocks; no native dropdowns, and Ty dislikes caret dropdowns: use segmented buttons, chips and sheets); 13 (no paperwork tests); 15 (probe first: the chess cause is named before its fix).

**No trigger-phrase lists, no per-job presets, no special job types.** Size and routing come from facts about the job. Benchmarks stay as tests of the general path; nothing is tuned to chess.

---

## Gates

| Gate | What | Model | Ends with |
|---|---|---|---|
| 0 | Ground: fast fixes, stale docs, probe scaffolding | Opus | **Checkpoint 0** (5 min) |
| 1 | The conversation engine: commands, thread, steer, queue, ask, questions | Fable | push |
| 2 | The conversation on screen: Job tab, peek, dock, room | Fable | push |
| 3 | The shell: rail dissolved, one primary action, "Needs you", host refusals shown | Opus | **Checkpoint 1** (10 min) |
| 4 | Say it: brief, two questions, size, capability sheet, plan check, one Go | Fable | push |
| 5 | Prove it: rehearsed against proven live, the chess fixes, self-check | Fable | **Checkpoint 2: chess** (15 min) |
| 6 | Code map, packs, the remote lane fits, one writer, provider copies deleted | Opus | push |
| 7 | Issue to draft PR as one conversation | Fable | **Checkpoint 3: self-build** (15 min) |
| 8 | TAI at the controls | Fable | **Checkpoint 4** (10 min) · *home line* |
| 9 | Roundtable writes the brief; second opinion; saved procedures | Opus | push |
| 10 | Carried: streams (by the numbers), check-up speeds, Bench in the candidate | Opus | push |
| 11 | Close | Sonnet | Ty's grid, merge |

Planned owner time: about 55 minutes across five checkpoints, plus the grid. Expected job spend across all checkpoints: under $3.

---

### Gate 0 — Ground (Opus)

Read: `docs/HOUSE_RULES.md`, `docs/TESTING.md`, `docs/PROBE_KIT.md` ("Adding probes"), this plan. In code: `verifierVerdict` and `verificationOutcome` (`hub.ts`), `retryGateway.ts`, `bench/report.ts`, `29-v662.css` lines 1–20, `53-v682.css` line 50.

1. Commit this plan to `docs/build-contract/v6.8.7.5/`. Sonnet: correct `RESUME.md`, `AGENTS.md` and `docs/LocAI_START_HERE.md` so they point here (F14).
2. **F1.** Delete `padding-bottom: 12px` from the Hub rule in `29-v662.css`. Then load a fixture job (`hubFixtures.ts`) in a mounted test or a headless page and measure the Board's card, the jobs column and the window bottom. If a second gap remains, name its rule in `GATE_0.md` before changing anything.
3. **F2.** One verdict rule: any failed check is `failed`; otherwise any inconclusive is `skipped`; otherwise `passed`. A purely inconclusive result stays "succeeded, unverified" as today. Test: failed + timed-out together must read failed.
4. **F3.** At most two sends per call in `retryGateway.ts`. Test: 502, then a network error, then success must show two sends and surface the error.
5. **F11 (half).** `CURRENT_BENCH_RELEASE` is the newest version in the list, not the last entry. Report in `GATE_0.md` whether release manifests are still the authority after 6.8.7 (no manifest exists for 6.8.7.1–.4).
6. Probe stage `hub-0`: one part, one "y". The page writes a numbers-and-flags row (window height, Hub mount bottom, Board card bottom, jobs column bottom); the probe reads it. Follow §"Probe rules" below.

Done when: the five fixes are pushed with tests, `hub-0` exists, docs are true. Do not touch anything else.

**Checkpoint 0 (Ty, 5 min).** Pull, restart LocAI, open Hub › Mission Control with any job, look at the bottom edge. Run `npm run probe -- --stage hub-0 --sha <sha>`, answer its one question.

---

### Gate 1 — The conversation engine (Fable)

No screen work in this gate beyond what a test needs.

Read: `jobActions` (`hubJobActions.ts`), `HubTask` and `HubJob` types, `runHubWorkerTurn` (especially its `onFileTool` callback), `toolsForRole`, `revisePlanWithIntent`, `stopJobByOwner`, `approvePlanRevision`, `acceptArtifact`, `requestArtifactRevision`, `attention.ts`, `CrewRoom`.

**New file `src/utils/hubCommands.ts`: the one way to act on a job.** Each command returns `{ ok, reason }` and wraps a function that already exists. The screen (Gates 2–3) and TAI (Gate 8) call nothing else.

| Command | Wraps |
|---|---|
| `start(brief)` | `newJob` + planning (Gate 4 fills in the brief) |
| `go()` | `approvePlanRevision` + `runJob` |
| `revise(text)` | `revisePlanWithIntent` |
| `say(member, text, mode)` | new, below |
| `answer(questionId, text)` | new, below |
| `stop()` / `reopen()` | `stopJobByOwner` / `reopenStoppedJob` |
| `accept()` / `sendBack(reason)` | `acceptArtifact` / `requestArtifactRevision` |

Availability and "why not" come from `jobActions`, extended, never from the screen.

**New file `src/utils/hubThread.ts`: the conversation, derived.** `jobThread(job)` is a pure function that orders what the job already records into one timeline: the brief, the plan, approvals, each turn (prompt reference, tool chips from `toolLog`, reply), checks, acceptance results with their observations, repairs, owner decisions. Only messages that exist nowhere else are stored, in a new `HubJob.thread` list: Ty's notes to a member, a member's questions, answers, and side replies. It is not a second record of the job.

**Talking to a member: three modes.**
- **Steer now.** The note is appended to the member's next tool result inside the running turn (one place: the `onFileTool` callback), worded: *"Note from the owner, arrived while you work. It adds to your task and does not replace it unless it says so: …"*. If the turn ends before a tool call, the note becomes queued. (Cursor's lesson: an unqualified mid-run message makes the model drop its first task.)
- **Send after turn.** Delivered at the start of that member's next turn: the next task, a repair, or for the Lead the next planning or review turn.
- **Ask now.** A short side turn with no tools and no writes: the member's last prompt and reply tail plus the question. The estimate is shown before sending; it counts against the role's limit. Available whenever the member isn't mid-turn, including after the job is done ("why did you do it that way?").

**A member asking Ty.** A new worker tool `ask_owner(question)`, at most two per task. It records the question, sets the task's hold to `waiting-owner`, raises attention, and waits. The answer returns as the tool's result. Stop aborts the wait. In a job nobody is watching (started by TAI, or Ty chose "don't wait for me"), it gives up after a stated wait (default 10 minutes) with "No answer. Proceed on your best reading and say what you assumed." Not offered to hosted-shell workers, which run remotely; say so in the tool list.

**Limits (C5).** `runHubWorkerTurn` passes an explicit `maxToolRounds` (default 12) so the transports' accidental 4 and 6 stop deciding. The limits Ty sees are attempts (`maxRepairs`) and dollars.

Done when: fixture tests show a steer note reaching a mid-turn worker once and only once; a queued note arriving at the next turn; a question pausing the task and resuming on the answer; Stop ending a wait; every command refusing with a reason when it should. Push.

---

### Gate 2 — The conversation on screen (Fable)

Read: `CrewRoom`, `WorkerInspector`, the Task Inspector block in `Board`, `HubSheet`, `docs/DESIGN_RULES.md`, `LOCAI_UI_UX_SKILL.md` if present in the repo.

**One component, `HubThreadView.tsx`, in three sizes.** It renders `jobThread(job)` filtered to everyone, one member, or one task, with a reply box and three buttons: Send after turn · Steer now · Ask now. No dropdowns.

| Size | Where | What it shows |
|---|---|---|
| **Peek** | The worker popover (`WorkerInspector`) and the Task Inspector | The last few entries and the reply box on its face. The existing settings sit behind a "Settings" button that swaps the popover's face. |
| **Dock** | A pin on the peek moves the thread into the right column beside the Board | The full thread for that member or task while the Board stays visible |
| **Room** | The Crew tab (`CrewRoom`, extended) | "Everyone" plus one row per member on the left; the selected thread on the right |

**A Job tab, first and default.** Tabs become Job · Board · Crew · Ledger. The Job tab is the whole conversation in order, with one reply box addressed to the Lead by default and member chips to address someone else. Team becomes a sheet opened from the crew line (Gate 4).

**"Waiting on you"** shows on the member, on the task card, on the Crew tab, on the job in the left list, and as attention on the Hub.

Entries are compact: tool calls are chips, long replies fold to their first lines with "Show all", checks are one line each with pass, fail or not run.

Done when: mounted tests cover the three sizes, the reply box in each mode, a question arriving and being answered, and keyboard use (Esc closes the peek; focus returns). Push.

---

### Gate 3 — The shell (Opus)

Read: `RailPanel`, `OutcomeCard`, `StageStrip`, `Scoreboard`, the action row in `HubWorkspace`, `ArtifactViewer.tsx` (`onFrameLoad`, `runtimeReceipts`).

1. **Dissolve the right rail for jobs.** Outcome becomes the header's status sentence. Build crew, job settings and spending posture move into one "Job settings" sheet; the header carries a one-line summary ("Advisory · target $2 · one at a time · review at the end"). The right column is then free for a docked thread and the files.
2. **One primary action.** The header shows the single next step from `jobActions` (Go, Stop, Review, Accept). Everything else goes in a "More" sheet. Every button calls `hubCommands`.
3. **"Needs you" strip** at the top of Mission Control, across all jobs: questions waiting, plans waiting for Go, results waiting for judgement. Derived from holds and phases; no new store.
4. **Show the host's refusals.** The artifact viewer gets a "Host" line listing the last runtime receipts in plain words: what the page asked for, the target, and the outcome code (`undeclared`, `model-unavailable`, `model-not-allowed`, permission denied…). This is the probe-first step for chess.
5. **F13/H06.** Move the ledger subscription from `HubWorkspace` to the Ledger tab.
6. Re-measure the bottom edge with a fixture job after the rail change.
7. Probe stage `hub-1` (parts: `talk`, `host`). `host` asks Ty to open the old chess artifact and reads the Host line's codes.

**Checkpoint 1 (Ty, 10 min).** Run the built-in "Tiny stateful website" job (about $0.10). One Go. Steer the worker once, ask it one question, accept. Then open "Chess Smoke Take a-billion" › Open artifact, try a move. Run `hub-1`. *The planner names the chess cause from that receipt, or sooner from the package: Mission Control › the chess job › Download package, attached to the planner chat.*

---

### Gate 4 — Say it (Fable)

Read: `planJob` (the prompt assembly and `readPlan`), `validateAcceptanceCriteria`, `hubPlanContract.ts`, `planRange` / `jobEstimateDetail`, `Composer` in `HubWorkspace.tsx`, the guided-draft recommendation code, `toolCapabilities.ts`, `runtimeAuthority.ts`, `renderRoundtableHandoff`.

**The brief** (`hubBrief.ts`). A job starts from one box: "What do you want?", with optional plain acceptance lines ("I can play a full game", "Grok answers within a few seconds"). Stored on the job as `{ ask, acceptance[], questions[] }`. The old Composer stays reachable as "Set it up by hand".

**At most two questions.** The Lead's first reply may be up to two questions instead of a plan; they appear in the thread, Ty answers, planning continues. Otherwise the Lead plans. Each brief line must be covered by at least one acceptance criterion; the Lead returns which.

**Size decides the ceremony** (`hubSize.ts`). After planning, a script sizes the job from facts: task count, estimate, whether it writes to a repository, whether it needs qualification.
- **Small:** the plan, the cost range and the crew arrive as one reply with one **Go**. No stage strip.
- **Medium:** the same, with the plan card expandable and the Board one click away.
- **Large** (code jobs, build-from-plan): the existing stages, unchanged.
A single-seat job plans its own work as today (`canPlanDirectly`).

**The crew picks itself.** One line in the reply: "Claude leads, GPT builds, Gemini checks · change". Seats come from the existing recommendations and real cost history. "change" opens the Team sheet.

**The capability sheet** (`hubCapabilitySheet.ts`). Text generated from the registries, given to the Lead: artifact kinds; what a web artifact may ask the host for and the exact manifest shape; check kinds; which seats can run code where; limits. It replaces the hand-written hints in `planJob` that say the same things. This is also the instruction audit's §5H for the Hub's own prompts: list in `GATE_4.md` each Hub prompt read, and every duplicate or contradiction removed. (Chat, Projects and Compare prompts are not this build's.)

**The plan check** (`hubPlanCheck.ts`), a script, free and instant, shown as plain lines:
- every brief line is covered; every criterion has a way to be checked;
- dependencies resolve; every seat can do what it is assigned (`assignmentCapabilityProblems`);
- no two tasks write the same files at once;
- anything the result must call live (a model the crew doesn't include) is listed for consent (Gate 5).
A failure blocks Go and offers "Ask the Lead to fix it", which sends the failed lines through `revise`.

Done when: from one sentence, a fixture Lead produces a plan that passes the check and runs on one Go; two questions round-trip; a plan missing a brief line is blocked with the line named. Push.

---

### Gate 5 — Prove it (Fable)

**Does not start until the chess cause is named** from Checkpoint 1 (house rule 15). The planner's kickoff will state it.

Read: the `acceptance` and `interactive-web` branches of `runTaskChecks`, `verifyRuntimeBridge`, `validateRuntimeManifest`, `declaredStateCapabilities`, the producer briefing in `runJob` (search `REQUIRED ${RUNTIME_MANIFEST_FILE}`), `artifactAcceptance.ts`.

1. **Two words, never mixed.** *Rehearsed*: passed on the stand-in host, $0. *Proven live*: passed against Ty's real accounts. A criterion that depends on a live model is not passed on rehearsal alone. The thread, the result and the Ledger use these words.
2. **Live proof with consent (F4).** When the plan check finds the result calls a model outside the crew, Go shows it: "Proving this live will call grok-4.7, at most $0.25." Approved models that are selectable in Squad join the acceptance host's allowed list. Not selectable means the criterion reports "not proven: grok-4.7 isn't available on your accounts", never a pass.
3. **The manifest (F6).** Every producer whose plan uses host abilities is handed the exact `locai.runtime.json` text, built from the plan, not only benchmark jobs. Verification fails in plain words when the page calls saving or a model that its manifest doesn't list.
4. **Self-check inside the turn.** A producer tool `check_my_work` runs the task's own free checks against the workspace and returns the failures, so a worker fixes before handing over. Code jobs already have `workspace_run_check`.
5. **Evidence (C2).** Each acceptance line in the thread shows its steps and what the host observed. "Watch this check" replays it in the open viewer.
6. Probe stage `hub-chess` (parts: `build`, `play`). It also reports `openWorst` and `openKinds` during the run, for Gate 10.

Done when: fixtures show a rehearsed-only pass labelled as such; a live-dependent line refusing to pass without consent; a manifest without saving rights failing verification with the reason; the chess benchmark canary passing end to end on the twin.

**Checkpoint 2 (Ty, 15 min): chess.** New job, one sentence, no preset: "Build me a chess game I can play against Grok." Answer any question. Go, including the live proof. Play three moves each. Accept or send back. Run `hub-chess`. **Passes only if Grok moves.**

---

### Gate 6 — Packs and the remote lane (Opus)

Two slices, each pushed. If context is past about 60% after slice A, hand slice B to a fresh session.

Read: `scripts/heal/repoIndex.mjs`, `scripts/quick-lane.mjs` (its import graph), `scripts/heal/remote-lane.mjs` (`transferredFor`, `buildSourceTransfer`), `scripts/heal/session.mjs`, the scheduler loop in `runJob`, `providerExecution.ts` (the four environment branches).

**Slice A.**
- **Code map** (`scripts/heal/codeMap.mjs`), a script, no model: for each file its purpose line, exports, imports, and the tests that reach it. Reuse the quick lane's import graph.
- **Packs** (`hubPacks.ts` plus a launcher route): a task-sized selection from the map, shown to Ty as a pre-ticked folder list with the count against the cap and the size. One format: the same pack is files for a Hub worker and passages for a small model later (C4).
- **The remote lane takes a pack.** Checkpoints may write only inside it. Default when the whole tree is over the cap: everything except `scripts/probe/` and `scripts/tai-native/`, unless the task touches them (1,811 entries today). Prove the default pack typechecks and runs its selected tests in a clean folder.
- **One writer at a time (C1)** in a code job; readers run alongside.

**Slice B.**
- **Delete the provider's copy (F10)** once LocAI has the result: OpenAI responses and containers, Anthropic managed sessions, Gemini interactions and environments where a delete exists. A failed delete is recorded and shown ("provider copy not deleted"), never hidden.
- **Antigravity joins the remote lane** if it meets the lane's capability contract; if it doesn't, say exactly what is missing.
- **A retention line on every lane's consent sheet:** who keeps the code, for how long by default, and that LocAI deletes it after use.

Done when: a pack built for a fixture change transfers under the cap; two writing tasks never overlap; delete calls are covered on substituted transports. Push.

---

### Gate 7 — Issue to draft PR (Fable)

Read: `WorkQueue.tsx` (`route`, `Repair with Hub`), `workHandoff.ts`, `remoteCodeJob.ts`, `IssueJobPublishing.tsx`, `tests/work-queue/remote-lane.ts`, `setCodeJobRemoteLane`.

The pieces exist (v6.8.4.3) and have never run live. This gate makes them one conversation and removes ceremony without removing any native approval.

1. **"Fix with the Hub"** on a GitHub ticket starts a job whose brief is the issue: its title and body are the ask; its checklist, if any, the acceptance lines.
2. **One consent sheet** at Go: which provider runs it, the pack (tick-list), the retention line, the spend limit. The native macOS dialogs for the publishing grant and the draft PR stay exactly as they are (house rule 2).
3. **In the thread:** the plan, each worker turn, the remote check receipts, the diff summary, and the **draft PR link**. Ty reviews and merges in GitHub; the ticket moves to Review; Ty closes the issue. The Hub never merges and never writes "fixes #N".
4. An end-to-end test on substituted transports: ticket to draft PR.
5. Probe stage `hub-build` (parts: `run`, `pr`).

**Checkpoint 3 (Ty, 15 min): self-build.** Two issues, written out in Appendix A for Ty to file with ＋ Ticket:
- **First, bite-sized (F13/H08):** the video path says "Generation stopped to protect credits" when LocAI only stopped checking. Change the words and settle the state as unknown. One file, one test.
- **Then, if the first lands (F13/R01):** Stop in the Roundtable skips recording the interrupted seat's message and spend. A real logic fix.
Each: Fix with the Hub, Go, watch, open the draft PR. Run `hub-build`. **Passes when a draft PR exists that Ty would merge.**

---

### Gate 8 — TAI at the controls (Fable) · the home line

Read: `declared.ts` (`hub.escalate`), `dispatch.ts` (`refusalFor`), `policy.ts`, `TaiCapabilitiesView.tsx`, `TaiAllowed.tsx`, `src/utils/tai/jobs/queue.ts` and `conversation.ts`, `TaiToday.tsx`, the turn router, `hubCommands.ts`.

1. **The switch.** `hub.escalate` becomes a real, switchable capability in "What TAI can do", **off by default**. Everything below refuses with "The Hub is switched off in What TAI can do" while it is off.
2. **The limit.** Beside it in "What TAI may do without asking": a per-job and a per-day dollar limit for jobs TAI starts, unset until Ty sets them. The blanket spend refusal in `refusalFor` stays for everything else.
3. **What TAI can do, through `hubCommands` only:** start a job from Ty's words; report on it; relay a member's question and carry Ty's answer back; answer a question himself only from a fact he holds (and say that he did); stop a job. **Never:** accept or send back work, raise a limit, approve live proof beyond the limit, approve publishing.
4. **Size decides.** The turn's own decision says whether a request is answered inline or becomes a job, judged by the amount of work; rules only guard. A quick lookup is never a job. No phrase list.
5. **One job, two views.** A Hub job TAI starts is also a TAI job (`waiting-on-you` when a member asks), shown on Today with its result card.
6. **Truth.** "I've started it" and "it's waiting on you", never "done" until the Hub says accepted.
7. Probe stage `hub-tai` (parts: `start`, `answer`).

**Checkpoint 4 (Ty, 10 min).** Turn the switch on, set $1 per job. By voice: ask TAI for something small the Hub should build. Answer one question by voice. Check Today. Turn the switch off and ask again; TAI must refuse plainly. Run `hub-tai`.

---

### Gate 9 — Planning room, second opinion, procedures (Opus)

1. **The Roundtable writes the brief.** "Send to Hub" produces a brief (ask plus acceptance lines) from the agreed outcome, with dissent carried as open questions for the Lead. A `READY_FOR_HUB` verdict offers it.
2. **Second opinion** (`hubSecondOpinion.ts`). An optional seat on the plan: any model reads the brief, the plan and the plan check, and returns concerns as advice in the thread. Luna is the first candidate. Jobs record whether it ran, so the Governor lens can show with and without.
3. **Saved procedures.** After Ty accepts a job, "Save how this was done" drafts a `SKILL.md` in the open Agent Skills format (a `name`, a `description`, then the steps and the pitfalls the repairs revealed). Ty approves it. Later Leads see names and descriptions only and load one when a job matches.

### Gate 10 — Carried (Opus)

1. **Streams, by the numbers.** If `hub-chess` or `hub-tai` shows six or more connections held, or a launcher request stalled over 500 ms during a Hub run, move the launcher's always-on streams (voice events, polls) onto one WebSocket. If not, record the numbers and carry it.
2. **Check-up speeds:** reading and writing speed per model, side by side, in Decision Lab › Governor › Candidates.
3. **The Bench tests the candidate (F11, C3):** lanes run in the candidate's folder; first proof is a deliberately broken candidate failing while `main` passes.

### Gate 11 — Close (Sonnet)

Documents and the version only. `CLOSEOUT.md` (what shipped, what was proven on Ty's Mac, exceptions, carried), release notes, `RESUME.md`, `BUILD_STATE.md`. Ty starts the grid on the candidate; Sonnet reads the verdict and escalates named failures.

---

## Probe rules (for every stage in this build)

1. One instruction and one "y" per part. The full path to every button: Space › Tab › Panel › Button.
2. The probe never asks Ty to do something this plan's checkpoint didn't name.
3. Ty does the paid step in the app himself. The probe never spends, creates or sends; it reads a numbers-and-flags row the page wrote for this exact commit.
4. No on-cue timing. Every wait prints what it is waiting for and that thing's status at least every 20 seconds.
5. Owner-wait time never counts against a step's limit. A timed-out step cancels its own prompt. "Post it?" always appears.
6. A part that passed is not re-run unless a change touches what it measures.
7. Each stage states its expected owner time at the top of its output.
8. Receipts carry counts, timings, codes and pass/fail. Never goals, prompts, replies or file contents.

## Out of scope

- Per-writer copies and parallel writers (C1). Parallel teams of any kind beyond today's readers.
- Screenshots as evidence (C2). Driving LocAI itself in a browser to verify a self-build.
- TAI as analyst (C4). The Auto working mode, Dynamic Profiles, and all TAI and Desk debt in the 11-17 handoff §8.
- Local-lane publishing. The Hub merging, closing issues, or dispatching the grid.
- Any model change. Any new database. Any new space.
- The spaces consolidation review, except the Hub's own right rail (Gate 3).
- Astra findings outside the Hub and Roundtable. H07 and H09 (creative spend and image handoff) and R04–R05 stay on the list for later self-build issues.

## Contradiction check

- **"No presets" against the benchmarks and `repair-ticket-backlog`.** Benchmarks remain as tests. Gate 7 reuses the ticket preset's settings underneath; Ty never picks a preset.
- **"One Go" against approval bound to the exact plan.** Go approves the fingerprinted plan and starts it in one press; a changed plan needs a new Go. Unchanged.
- **TAI spending against "Spending arrives in a later build."** Only `hub.escalate` gains spend, only with its switch on and limits set, and only by starting a job whose own limits still apply.
- **`ask_owner` waiting against Stop.** Stop aborts the wait and the turn.
- **Steer against checkpointed turns.** A note is delivered as part of a tool result, so it is inside the turn's record; a resumed turn does not receive it twice (mark delivered before returning).
- **Deleting provider copies against resuming a remote job.** Delete only after the checkpoint is ingested and the job no longer needs the runtime; an unfinished or unconfirmed runtime is never deleted.
- **Packs against "the workspace copy is execution truth."** The staged copy stays whole on the Mac; a pack limits only what travels.
- **This plan against the 11-17 handoff.** Where they differ (Crew Room, chess status, items C1–C5), this plan is newer and verified.

## Questions for Ty (defaults in italics)

1. Number and name. *v6.8.7.5 "Bring It Home".*
2. Planner changes C1–C5. *Accept all five.*
3. Self-build issues: H08 first, then R01. *Yes.*
4. Live-proof spend shown at Go, default cap $0.25 per job. *Yes.*
5. TAI's limits start unset, and the Hub switch off. *Yes.*
6. If budget runs short, close at the home line (after Gate 8). *Yes.*

## Appendix A — the two self-build issues (for ＋ Ticket)

**Issue 1 · Video: say what actually stopped.**
When checking on a video fails, LocAI says "Auto-cancelled — … Generation stopped to protect credits." LocAI only stopped checking; the provider may still be generating and billing.
Acceptance: the message says LocAI stopped checking and the provider's state is unknown; no wording claims the generation was cancelled; the job's identity is kept so it can be looked up; one test covers a failed check.
Where: `src/utils/api.ts`, the video polling path.

**Issue 2 · Roundtable: Stop loses the interrupted seat.**
Pressing Stop while a seat is answering exits before that seat's partial reply and spend are recorded.
Acceptance: after Stop, the interrupted seat's partial text is kept and marked interrupted; its settled spend is recorded once; no further seat is called; one test covers Stop mid-seat.
Where: `src/components/RoundtableWorkspace.tsx`, the seat loop's abort path.

## Appendix B — kickoff for Gate 0 (paste into a fresh Opus session, high)

```
LocAI v6.8.7.5 "Bring It Home", Gate 0. You are the builder. Owner: Ty (not a coder: plain English, verdict first).

Repo: tylerboor-gif/LocAI-Studio. Start a new branch from main at 073dae0bfb7b9076a9f8728e2fb2c017973420f2.
The build plan is attached to this message. First action: commit it as
docs/build-contract/v6.8.7.5/LocAI_v6_8_7_5_BRING_IT_HOME_BUILD_PLAN_2026-11-17.md

Read, in this order and nothing more: docs/HOUSE_RULES.md; the plan's "How to work", "Probe rules" and "Gate 0";
docs/TESTING.md ("Quick lane", "Builder test budget"); docs/PROBE_KIT.md ("Adding probes").
Never read src/utils/hub.ts whole; open only verifierVerdict and verificationOutcome.

Do exactly Gate 0's six items:
1. Stale docs (RESUME.md, AGENTS.md, docs/LocAI_START_HERE.md) point at this build.
2. Delete padding-bottom: 12px from the Hub rule in src/styles/29-v662.css (lines 11-17). Measure the bottom edge
   with a fixture job; if a second gap remains, name its rule in GATE_0.md and change nothing.
3. verifierVerdict: any failed check is failed; else any inconclusive is skipped; else passed. Test: failed + timeout.
4. retryGateway.ts: at most two sends per call. Test: 502, network error, success.
5. CURRENT_BENCH_RELEASE is the newest version, not the last list entry.
6. Probe stage hub-0 (one part, one "y") reading a numbers-and-flags row for the bottom-edge measurements.

Rules: one cause per fix; never weaken a test; do not touch workflows, the grid or the quick lane's selection.
Never merge, dispatch the grid or claim owner-Mac acceptance. npm ci fails in the cloud container: use
npm ci --ignore-scripts.

At the end, hand a Sonnet subagent: run npm run test:quick and the touched script tests; register new tests;
write docs/build-contract/v6.8.7.5/GATE_0.md; update RESUME.md and BUILD_STATE.md. Read back failures only.

Stop rule: push, name the branch tip as the candidate, give Ty the Checkpoint 0 steps from the plan
(GitHub Desktop: Pull origin; restart LocAI; look at the Hub's bottom edge; npm run probe -- --stage hub-0 --sha <sha>),
and stop. Do not start Gate 1.
```

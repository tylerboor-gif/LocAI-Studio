# LocAI v6.8.8.4 "Turn": build plan and kickoff (2026-11-29)

For Ty: paste everything under "Kickoff" into a fresh **Opus** session in Claude Code. It is the whole instruction for session 1. The resume messages for sessions 2 and 3 are at the end.

Sources:
- PART12 (§92–100) and PART13 (§101–106): the onboarding audit and the .3 baseline on `main`;
- the planner's four code readers on 11-29 (voice turn-taking, the CI-verified lane, Gemini intake and close requirements), each read at `46e56949` (same tree as `main` `e5e1c1b8`);
- Ty's answers through 11-29 16:37.

Proof marks: [T] Ty ruled it; [P] read in code, receipts or exports; [S] the planner's default, for Ty to overrule; [U] unverified, the builder checks before relying on it.

**What .4 does, in one line:** TIA stops cutting Ty off, and the Hub gets one working way to change LocAI's own code, proven by integrating Gemini 4 Neon through it.

**What .5 is (not this build):** several models in one job, generative models, TIA noticing new models and launching the job herself.

---

## Kickoff

You are building **LocAI v6.8.8.4 "Turn"**.
- Repo: `tylerboor-gif/LocAI-Studio`.
- **Branch from `main` at `e5e1c1b86db3972f59ed4a78ecab6ad3f37c68e0`** (v6.8.8.3). Tell Ty your branch's full name in your first reply.

**This kickoff wins over anything older where they differ,** including `docs/TESTING.md`'s pre-push line (see "Testing rule"). Copy this whole document to `docs/build-contract/v6.8.8.4/PLAN.md` first and push.

**Build order and sessions.** One fresh Opus session per block; each block ends in a push, a stop and an owner checkpoint.
- **Session 1:** Gate 0 (paperwork only) → Gate A (voice) → Gate B (TIA truths) → **stop for Checkpoint 1.**
- **Session 2:** Gate C (the Hub's repository job) → **stop for Checkpoint 2.**
- **Session 3:** Gate D (integrated means proven) → **stop for Checkpoint 3** (Ty's live Hub job) → Gate Z (close).

### The standing guideline for this build [T]
"No bolted on, one-off solutions. Everything from this point forward must elevate the user experience of using the Hub/TIA as a whole, not just adapted to meet a short term goal."
- No new modes, no per-case patches on top of a patch. Where this plan replaces a mechanism, the old one is removed in the same gate with its tests (house rule 19).
- If a third patch to one function looks necessary, stop and write the question in RESUME.md.

### Who does what (house rules 17 and 18)
- **You (Opus) write all code** and review every diff. You orchestrate.
- **Sonnet subagents do the rest:** reading and mapping code before you edit; running the touched tests and typecheck; writing and registering tests; writing each GATE_X.md, BUILD_STATE.md, RESUME.md, the release notes and CLOSEOUT.md; reading sandbox CI after each push.
- **You read back failures only.**
- **Push at the end of every gate,** and at the end of each batch inside a gate that runs past about 45 minutes. Mid-batch commits use `[skip ci]`.
- **Never merge. Never dispatch the milestone grid. Never claim owner-Mac results from Linux.**
- Fable is not used unless Ty says so [T].

### Read first
1. `docs/HOUSE_RULES.md`, `AGENTS.md`, `RESUME.md`
2. `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/PROBE_KIT.md`, `docs/reference/tia-design/README.md`
3. `docs/build-contract/v6.8.8.3/CLOSEOUT.md` (its "Carried" list)
4. This kickoff

**Do not trust** `docs/LocAI_ARCHITECTURE.md`, `docs/LocAI_CODEMAP.md`, `docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md`, `docs/LocAI_CONTRACTS.md` or `docs/LocAI_HISTORY.md`; they stop at v6.8.5.1 or earlier.

**Never read `src/utils/hub.ts` (7,047 lines) or `src/components/HubWorkspace.tsx` (3,560) whole.** `scripts/github/publisher.mjs` is 69 very long lines: have a Sonnet subagent map it before you edit, and when you touch a function there, reformat that function to one statement per line in the same commit.

**Every file:line in this plan was read at `46e56949`. Re-check each before editing.** If the code disagrees with the plan, stop that item, write what you found in RESUME.md, and carry on with the rest.

### Testing rule (binding) [T]
- Fix first. Between fixes, run only the touched tests.
- **Before each push, once: typecheck and the tests your gate's code touches.** Do not run the whole quick lane for code you did not touch; sandbox CI on the VM is the full check, and a Sonnet subagent reads its result.
- UI gates: build and boot-check once per gate.
- Never run the full selection in the container.
- **The milestone grid is Ty's to dispatch, once, at the very end.** It refuses unless the version agrees in four places and the release entry has the required label (Gate Z).
- New test files must be registered or `scripts/preflight.mjs` fails: a regressions list in `src/utils/bench/suites.ts`, their claims in `src/utils/bench/planIntent.ts`, a row in `docs/TEST_DISPOSITION.md`.
- Sandbox CI runs only on pushes to `claude/**`, and only while Ty's VM is on. A queued run is not a failure.

### Rules that bite here
- **The one firm rule [T]: no planner and no cloud builder works on Ty's Mac.** TIA is the only agent that may. The sandbox CI VM is the agreed exception: it is isolated from his Mac, and it may run builders' and Hub-written branches [T].
- Every other rule is a strong default. If one blocks the right design, say so in RESUME.md with the reason; do not work around it quietly.
- Rule 1: nothing personal leaves the Mac without Ty's say-so. Rule 2: approvals are bound to the exact action shown. Rule 4: no claimed actions. Rule 5: Ty installs models himself. Rule 8: no evidence, audio or model files in git. Rule 14: nothing is pushed after the candidate SHA is named. Rule 15: probe first for anything only the Mac can prove. Rule 19: replaced code takes its tests with it, listed in `docs/TEST_DISPOSITION.md`.
- **No word lists, phrase triggers, baked-in replies or rewrites of her words.** Every judgement comes from a typed decision or from fields in the turn's own record.
- **Probe receipts carry counts, timings and codes only.** Metric names are camelCase, at most 64 per result. Never type a SHA: `npm run probe -- --stage X --sha $(git rev-parse HEAD)`.
- **UI:** follow `docs/reference/tia-design/` (extrapolate the practices, do not copy details). Toggles and pill buttons, never checkboxes; no caret folds, dropdown menus or long lists; a long collection opens in a popover; a toggle sits beside its label; no opaque white cards. Header rows stay. Put before and after screenshots on the PR, never in git.
- **Do not integrate Gemini 4 Neon by hand.** The Hub does that at Checkpoint 3. It is the proof this build exists for.

### Do not touch in .4
- Studio's Welcome (`WelcomeLauncher`); the First Light film (nothing of it goes in the repo).
- Generate, Projects, Roundtable and Gallery layouts.
- The provider-sandbox lane's own transport (`providerExecution.ts`, `scripts/heal/remote-verify/`), beyond the shared fixes Gate C names.
- Antigravity as a lane, the launcher's one-connection move, cold-entry stutter (#53), Luna, swarms.
- Native Mac notifications, the Senses run loop, Reminders writes, the document desk.

---

## Gate 0: the baseline (paperwork only)

The planner and Ty already ran it on `main` `e5e1c1b8` on 11-29. A Sonnet subagent writes `GATE_0.md` from these numbers; nothing is re-run.

| Check | Result |
|---|---|
| Full check-up `eval-1795984103361-248b716d` | 224 of 253 |
| Routing | 47 of 61, decision median 1,183 ms |
| `pcc-1` | 10 of 10; first text 1,314 ms; 64,000 chars accepted |
| `sleep-1` | 27 live memories; last six passes quiet |
| `memory-1` | Valid; 1 session read, 1 fact kept |
| `practice-0` | Pass, `RUNS_UNATTENDED`, 3 of 3 |
| `practice-1` | **Fail, `DID_NOT_COMPLETE`:** 4 runs, 2 completed, 1 passed, 8 retries |
| Voice pauses (G3) | **Fail** on both of Ty's conversations |

Check-up misses to carry: routing r17, r18, r32, r33, r36, r37, r44, r45, r48, r49, r50, r51, r57, r60; Apple b18, b21, b26, b28, b29, f03, u10, s06, n1, n2, r4, r5; private cloud t02, b21, s07.

---

## Gate A: she lets him finish

### What Ty's two conversations showed [P]
Sessions `tai-mx2bqb69-238a4c` and `tai-mx2bw3w7-3l413l`, 11-29. The planner hands the two exports and the turns export to the builder as fixtures' source (Ty attaches them with this kickoff).

1. **Two clocks close a turn.** LocAI Voice closes on recogniser-result inactivity, not on silence (`scripts/tai-native/Voice/BargeIn.swift:634-635`, `closeTurn` `:705`; `partialTurnDelayMs` 2200 and `finalTurnDelayMs` 1400 on Ty's Mac). The page then answers a provisional close after its own 1,400 ms cap (`src/utils/tai/appleSpeechAdapter.ts:63`, `:1077-1088`).
2. **Both first sentences were closed while he was still speaking.** The page had 21 of 95 characters, then 64 of 138. No new words reached it for about 3.7 s although the audio range shows speech throughout. Whether the recogniser stalled or events were delayed is not known: there is no native event log.
3. **The rest of the sentence came back as a revision of the same turn and was refused the join.** The join needs a spoken model reply (`plainAnswers`, `:467`, `:1006`); the first reply was a hold or a host line, so the words became a new turn (`:1011-1018`). G3's `maybeJoinAfterCap` (`:1138-1170`) only handles a new native turn id.
4. **A hold drops the turn.** The typed decision read "has not finished" correctly on three turns (`request: hold`), and `hybridBrain.ts:654-658` then returns an empty reply. Nothing keeps listening on that turn, and it disables both joins for the words that follow.
5. **Fragments fire host actions.** Three fragments were read as `request: waiting`, and she opened the drawer and said "Here's what's waiting…" each time (`hybridBrain.ts:660-668`).
6. **Joined turns repeat themselves.** After a reply starts, the native side opens a new turn that still carries the old audio's tail (`BargeIn.swift:571-584`, `:651-665`), and the page appends without trimming (`appleSpeechAdapter.ts:1154-1155`): "Oh is Oh is thati".
7. **Her acknowledgment line counts as playback,** so his continuing speech was held or yielded (`partialsHeldDuringPlayback` 16, `decision.yield` 13).
8. Result: 8 replies for 5 turns, 3 cancelled, 2 empty.

### A1. Measure first (rule 15)
1. **A native event log in LocAI Voice.** A bounded ring of the engine's own events with times: result (volatile or final, character count, audio range), timer armed and fired, close (provisional or not), reopen, late result and what was done with it, playback segment start and end, yield, energy level bucket. It is exported with the session export on the Mac and never posted. Text stays out of receipts.
2. **Probe stage `turn-1`** (owner speaks; about 6 minutes; private-cloud calls: about 6). Six scripted sentences read from the screen: two short, two with a two-second pause in the middle, one long with two pauses, one said while she is speaking. Metrics, counts only: sentences, sentencesSplit, repliesPerSentenceMilli, hostLineOnFragment, lateByOutcome (joined, restarted, newTurn, absorbed), closesWhileVoiced, speechEndToFirstSoundMedianMs, holds, holdsResumed.
3. **Fixtures.** Script the two sessions through the existing harnesses: page side `tests/live-session/v6883-corrective-g3.ts`'s fake `SpeechBridge`; native side `scripts/tai-native/bargein-sim.mjs` with `tests/support/voice-bargein/`. They must fail on today's code for the reasons above before any fix lands.

Push A1 on its own so Ty can run `turn-1` as the "before" (Checkpoint 1 runs it again as the "after"). Do not wait for his result to continue.

### A2. One owner of the turn boundary: LocAI Voice
- LocAI Voice alone decides when a turn has closed. The page's settle cap stays only as a guard for a helper that has stopped answering; it no longer answers a turn the helper still considers open.
- **The close uses audio as well as recogniser inactivity.** While the input is still voiced (the engine's existing `energy()` levels, `BargeIn.swift:373`), a turn is not closed. Guard against a quiet microphone: `input.speechNotAboveFloor` was 117 in Ty's window, so the rule must fall back to today's timer when the level never rises above the floor. Report the fallback count as a metric.
- **Her acknowledgment line is not a reply.** It does not set `responseStarted` (`BargeIn.swift:285`, `:599`) and does not open the playback window that holds his speech.
- After a reply starts, a result that still covers already-answered audio is a continuation of that turn, not a new turn carrying the old tail.
- `partialTurnDelayMs` and `finalTurnDelayMs` stay Ty's tunables. `lateFinalWindowMs` (4000) is reported in the calibration export.

### A3. One rule for speech that arrives after she starts
Replace the four outcomes at `appleSpeechAdapter.ts:976-1019` and G3's separate path at `:1138-1170` with one rule, for same-id revisions and new-id continuations alike:
- Until her reply has been audible for a set time (start with 1,500 ms; make it one named constant and report it), **more words from him extend the same turn.** The reply is cancelled, the overlap is trimmed by audio range, and the whole sentence is answered once.
- After that, his words are a new turn (a barge-in), as today.
- The record keeps what happened (`lateRevision` values stay readable in old exports).
- **A hold keeps the turn open.** When the decision reads `hold`, she says nothing, plays no acknowledgment, keeps listening, and the next words join that turn. A hold with no further speech within the late window ends quietly. `holdsResumed` counts the joins.
- **A host action waits for a settled turn.** `waiting`, `save`, `deeper` and `qwen` are acted on only when LocAI Voice reports the turn closed and not provisional. No phrase list. If `turn-1` still shows a host line on a complete sentence that did not ask for it, add a fragment part to probe `c1-decide` and bring the numbers to Ty; do not reword the field by guesswork.
- **No acknowledgment before the decision** on a turn that closed provisionally.

Retire under rule 19, in this gate, the tests pinned to the removed paths (K1, R6, G3: `tests/live-session/v6883-corrective-g3.ts` and whichever of `v688-gate-a-turn-taking.ts` and `v6853-speech-turn-integrity.ts` pin them). Rewrite what protects a promise she still makes.

### A4. Smart Turn: a measured trial, not a wiring [T asked; S design]
Ty asked whether the open-source turn model floated on 11-09 could help. It is **Smart Turn** (Pipecat): v3.2, BSD 2-clause, about 8 MB as a quantised ONNX file, judges from the last 8 seconds of 16 kHz mono audio whether the speaker has finished, and runs in tens of milliseconds on a CPU. It was deferred on 11-09 "until cut-offs actually bother Ty". They do now.
- It would add the one signal A2 lacks: "he paused but is not done". It does not fix items 3 to 8 above; A2 and A3 do. So measure it before building it in.
- **The trial, off by default, on Ty's Mac only:** while `turn-1` runs with the trial switch on, LocAI Voice keeps the last 8 seconds of input and writes that clip at each close to `.locai/tai/turn-trial/`. A script (`npm run turn:trial`) scores each clip with the model in the launcher's Node and compares it with what actually happened next in the event log: did he keep talking within 3 seconds? It prints: closes scored, closes where he kept talking, how many of those the model would have held, closes it would have delayed wrongly, and the scoring time. Then it deletes the clips.
- Rule 5: Ty downloads the model himself with `npm run turn:setup` (one file from Hugging Face `pipecat-ai/smart-turn-v3`, into the same place the other local models live). Nothing is bundled or committed.
- [U] `@huggingface/transformers` (`package.json:51`) brings onnxruntime-node and a Whisper feature extractor; confirm both load in the launcher. **Stop rule:** if they do not within one focused attempt, write what is missing in GATE_A.md and skip A4.
- Wiring the model into the close decision is .5 at the earliest, and only on these numbers.

**Done when:** both fixtures pass; on the bench harness no sentence with a mid-pause is split; GATE_A.md lists every retired test. **Push Gate A.**

---

## Gate B: TIA tells the truth about herself

1. **Memory does not learn from speech the voice layer was unsure of.** Today's noticer kept "Ty is in a long-term commitment" and "Ty is in a long-term relationship" (two entries, from a TV in the room and garbled joins) and put the first in the handover note's "In progress". From fields, never from words: a turn that was held during playback, suppressed, re-reported with overlapping audio, or closed while voiced is not offered to the noticer or the handover note. Near-identical sentences from one session are kept once. `memory-1` gains counts for each exclusion. The check-up's no-invented-memories and remembers-correctly skills must not get worse; name from the stored run why n1, n2 and r4 failed on 11-29 and fix only if it is bounded.
2. **Practice.** `practice-1` failed with 8 retries. The planner's reader recomputed the four seeds: two runs stopped where the page had exactly one candidate button and the model's pick was not accepted ("Review booking" wanted, "See the total" offered; "Search" wanted, "Show spaces" offered), and with `RETRY_LIMIT` 2 (`scripts/tai-store/sleepPractice.mjs:19`) three of four renaming seeds cannot pass at all. Read the receipt's `detail` first. Then: add metrics that name the failing step and the pick outcome (none, errored, refused, accepted); fix the pick so a validated single candidate is taken; make "passed" mean something a fully renamed site can reach (a host-validated pick is not a failure). Ty reruns `practice-1` at Checkpoint 1.
3. **The brain label.** A deep turn that ends before the deep seat reports is labelled "Qwen" because `deepLabelOf` defaults to it (`src/utils/tai/brains/deepBrainNames.ts:20-23`) and `hybridBrain.ts:640` writes `answeredBy` at decision time without `deepBrain`. Record the seat chosen at decision time; with no seat recorded, show no brain rather than a wrong one. The session export's turn telemetry line (`sessionEvidence.ts:209`) prints the same label, not the legacy enum.
4. **The private-cloud lines.** One wording for Apple's state everywhere ("plenty left", `TiaQuotaChip.tsx:10`; "below the limit", `pccServe.ts`). The day's calls in three buckets: conversation, check-ups and probes, sleep (`pccServe.ts:82`). "limits not learned yet" becomes a plain sentence saying Apple has not changed state on any day LocAI has counted. Remove the stale start-up line once `fm serve` is answering.
5. **The transcript preview.** `.tai-bubble` (`src/components/TaiDelivery.tsx:248`) is placed from the orb each frame, while the Mini composer is placed separately (`tai/TaiCompanion.tsx:333-346`), so they drift apart or overlap. The composer-attached design already exists (`TaiMiniConversation.tsx`, rendered inside the composer at `TaiCompanion.tsx:837`). The preview becomes part of the Mini composer's own stack and is never positioned from the orb; remove the orb-side placement code and its tests.
6. **The rail's "Commands & examples" block** [T: .4]. `LabComposerHelp` (`src/components/LabComposer.tsx:194`, mounted as the rail's Tools slot at `TaiAppHost.tsx:779`) repeats what the composer's "/" menu already lists (`LabComposer.tsx:92-104`). Replace the block with one line and a "Commands" pill that opens the list in a popover (the reference's pattern for a long collection), with "Refresh destination names" inside it. [S: no separate mock-up; this follows the locked reference. Ty sees the screenshot at Checkpoint 1 and can ask for one.]
7. **Small truths:** the decision's `factsMs` reaches the turn record and the turns export (it is absent today, and CLOSEOUT asked for it to be watched); the stale comment at `src/utils/tai/brains/cloudLane.ts:35` (images do go to the private cloud).

**Push Gate B. Stop.** A Sonnet subagent writes GATE_A.md and GATE_B.md with Ty's Checkpoint 1 steps and minutes at the top, rewrites RESUME.md and BUILD_STATE.md, and reads CI.

### Checkpoint 1 (Ty, about 25 minutes, no money; private-cloud calls: about 12)
1. Pull the branch in GitHub Desktop, `npm install`, restart LocAI.
2. `npm run turn:setup` (once; downloads the 8 MB turn model).
3. Turn the trial switch on (GATE_A.md says where), then `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)` and read the six sentences.
4. `npm run turn:trial` and paste its printed lines to the planner.
5. `npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)`.
6. One free conversation with the TV on: tell her one fact and one preference with pauses. Afterwards Memory shows them once each and nothing from the TV.
7. Look: the rail's Commands pill; the preview attached to the Mini composer; the Conversations row's brain label; the private-cloud line.
8. Send the planner: the two conversation exports, anything that looked wrong.

**Bar:** 0 of 6 sentences split; 1 reply per sentence; no host line on a fragment; speech end to first sound no more than 300 ms slower than the "before" run.

---

## Gate C: the Hub's repository job, one path that works

### Where it stands [P]
Self-build has failed three times and has never reached a provider, a macOS dialog or a GitHub write. Every fault below is still in the code.

| Fault | Where |
|---|---|
| The staged copy is the working folder, so it can never match the commit the publisher compares it with | `scripts/heal/session.mjs:53`, `scripts/heal/intake.mjs:76`; the comparison at `scripts/github/publisher.mjs:40` |
| The job is enrolled one-way before the grant | `src/utils/hubBuild.ts:305` then `:312` |
| 31 different refusals print one sentence | `fail('conflict')` in `publisher.mjs`; text at `scripts/github/service.mjs:6`; flattened again at `scripts/github/routes.mjs:27` |
| The page-artifact checker runs on repository jobs and blocks them | `src/utils/hub.ts:3784` and `:5731`; `src/utils/containedExecution.ts:27` |
| The sheet's branch check ignores the folder's state, so it reads green and fails later | `publisher.mjs:60-65` |
| The provider sandbox cannot pass the default checks; its pack is over the 2,000-entry cap [S]; 20 minutes a gate | `scripts/heal/profile.mjs:157-165`, `scripts/run-suites.mjs:55-56`, `src/utils/providerExecution.ts:108` |
| Only a ticket can start one; TIA and the one box cannot | `src/utils/hubCommands.ts:135-144` |
| Reservations sized to the model's whole output allowance | `src/utils/hubModelContract.ts:285-294`, `src/utils/hubOutputRequirement.ts:13-19` |

**Do not fix the fingerprint mismatch by loosening the comparison.** The exact match is the only thing keeping untracked files (for example `.grok/app-env.json`) off a provider today. Fix it by staging from the commit.

### Rulings [T]
- **Ty's sandbox CI VM verifies a Hub-written change.** The provider sandbox stays as a second lane.
- **Ty and TIA use the Hub interchangeably.** One start path; nothing owner-only except what the next line names.
- **Ty keeps:** the price confirm, and the two macOS dialogs (the publishing grant and the draft pull request). With TIA, she launches and presses Go inside her limits.
- Live attempts: $2 a job, $6 for the build.

### C1. Named refusals
- `GitHubFault` gains a machine-readable `reason` (not `detail`, which is appended to the message). Group the 31 sites into about 15 codes, no free text and no secrets: `LOCAL_RUN_ACTIVE`, `PUBLISHER_BUSY`, `BASE_COPY_CHANGED`, `STAGED_COPY_NOT_COMMIT`, `ALREADY_GRANTED`, `JOB_BRANCH_EXISTS`, `RECEIPT_MISMATCH`, `CHECKS_NOT_PASSED`, `NO_RECEIPT`, `GATE_REUSED`, `BRANCH_MOVED`, `CANDIDATE_MOVING`, `GITHUB_OBJECT_MISMATCH`, `NOTHING_PUBLISHED`, `CANDIDATE_CHANGED_SINCE_PUSH`, `PR_READBACK_MISMATCH`.
- Carry it through `routes.mjs:27` and `src/utils/githubClient.ts:10,19`; one table of plain sentences in `hubBuild.ts` (`:56`, `:319`, `:396`, `:399`), each saying what Ty can do.

### C2. The copy is the commit
- Move the publisher's `git()` environment and `scratch()` (`publisher.mjs:20`, `:35`) into one shared module. `stage` makes the copy from a detached checkout of the commit through that module, so the fingerprint matches by construction.
- `source.json` records `baseSHA` and the branch; `authorization` uses the recorded SHA, not `rev-parse HEAD` at grant time.
- **The sheet and the Plan button tell the truth before anything is spent or latched:** the commit and branch the job will build on; the count of uncommitted and untracked files that are **not** part of it; a refusal with its sentence when the branch is not on GitHub, GitHub has more, or HEAD is detached (`baseCheck`, `hubBuild.ts:41-53`, today only at the sheet).
- Two tracked files are executable (`scripts/remote/tailscale-probe.sh`, `scripts/tai-native/build.sh`) and the publisher writes every entry as a plain file (`publisher.mjs:52`): refuse a change to an executable file with its own code.
- `tests/support/publisherFixture.ts` stages before it dirties the folder, which is why every test passed. Add the dirty-folder case: untracked file, ignored file, uncommitted edit, each staged and then authorised.

### C3. A free rehearsal: probe stage `build-0`
On Ty's real folder, $0, no model call, no dialog, no GitHub write (GETs only). Parts: stage; manifest count against `git ls-files`; the staged copy against a clean checkout; **the old folder copy against the same checkout** (expected to differ: it names the cause of attempt 3 on his Mac for the first time, as counts of extra and changed files); the changed-path rules on a canary edit (export `validateChanges` as a pure function); the branch relation; then `authorization` with an owner-presence stand-in that records "reached" and stops.
- Codes: `REACHED_THE_GRANT_DIALOG` (pass); `STAGE_FAILED`, `STAGED_COPY_NOT_THE_COMMIT`, `PATH_OUTSIDE_ALLOWED`, `BRANCH_NOT_ON_GITHUB`, `LOCAL_AHEAD_OF_GITHUB`, `DETACHED_HEAD`, `ORIGIN_NOT_LOCAI`, `JOB_BRANCH_EXISTS`, `NOT_CONNECTED`.
- The kit marks a dirty tree INVALID (`scripts/probe/`, `DIRTY_TREE`). This stage is about a dirty folder: give it a declared allowance and report the dirty counts as metrics.
- `hub-build-run` and `hub-build-pr` stay for after a real job.

### C4. The lanes
- **The latch only adds restriction, so it is set at staging,** not at approval: once a job is a repository job, nothing model-written runs on Ty's Mac (`session.mjs:237,248,263`, `scripts/heal/remote-lane.mjs:121`). `remoteLaneOf` (`remote-lane.mjs:96-101`) accepts a lane value instead of calling any other value corrupt. This removes "enrolled, then refused" (#16): choosing who verifies happens on the sheet, and a refused or cancelled grant leaves the job exactly as it was, ready to approve again.
- **Lane `ci-verified`** (the default; on screen "Checked on your CI Mac"):
  - the writer edits the contained copy with the file tools only; `workspace_run_check` is not offered (`src/utils/hubCodeJob.ts:129-135`); `code-profile` (`src/utils/hubLifecycle.ts:211-216`) is satisfied by the CI result, not by `verifyCodeChange`;
  - after the grant, the publisher pushes the candidate to the job's branch as a work-in-progress checkpoint (the existing `wip` path, `publisher.mjs:39`, `:47`);
  - `.github/workflows/sandbox-ci.yml:9-12` also runs on `locai/**`;
  - a read-only publisher action reads the sandbox run for that exact commit (`service.mjs:47-48` allows `GET /actions/workflows/sandbox-ci.yml/runs?head_sha=…`; nothing else is added);
  - **the draft pull request is offered only when that run is green for exactly that commit.** A cancelled run is not a failure. A green run that contains not-run or escalated steps is shown as "green, N not run" with their names, never as a plain pass.
  - On red, the failing step's code and the bounded tail of its output return to the job as repair evidence (at most `DEFAULT_MAX_REPAIRS`), then it waits for Ty.
  - The dependency-path refusal (`publisher.mjs:43`, gated on the remote lane today) applies to this lane too.
- **Lane `remote-verified`** (provider sandbox): keeps working as built, with C1, C2 and the latch change. Not on this build's proof path.
- Unchanged: `allowedPaths`, `safePath`, the secret scans, the base fingerprint, Git Data API writes only, no merge, no force, no closing keyword, both native dialogs.
- **The branch.** A job from a ticket keeps `locai/issue-N-job-<id>`. A job with no ticket uses `locai/job-<id>` and needs no issue [S: the alternative is a third macOS dialog to create an issue; Ty can overrule]. Update every place that assumes an issue (`BRANCH` `publisher.mjs:16`, `active` `:30`, `authorization` `:40`, `service.mjs:48`, the PR body, `fixWithHubOffer` `hubBuild.ts:96`, probe `hub-build-pr`).
- [U] Prove in tests on substituted transports; only the Mac and VM can prove that a branch written through the Git Data API starts the workflow and that Ty's token can read runs. Checkpoint 2 covers both.

### C5. What proves a repository job
- No page verifier: a repository job does not call `containedAcceptanceSnapshot` over the whole copy (`hub.ts:3784`, `:5731`).
- The Lead is told (in `leadSheet()`, `src/utils/hubCapabilitySheet.ts:124`) that a repository job exists, what its lanes are, and that its criteria use `reviewer` and `owner` only; `host-script` is for pages.
- Proof is three things, shown as three lines: the CI result for the commit; the checker's read of the diff (the reviewer batch already receives `changes` and `diff`, `hub.ts:5770`), restored as a read-only seat on a different provider from the writer; Ty's review of the draft PR.

### C6. One start
- `StartBrief` (`hubCommands.ts:41-54`) gains `repository` (the registered root, and an optional ticket). A repository job is started by `hubCommands.start` from: a Work Queue ticket; the one box, with a "LocAI's code" target pill; a New models card (Gate D). All three call the same function with the same fields.
- A repository start plans on the same press as any other job, with the estimate shown first.
- TIA's executor (`src/utils/tai/controls/taiHub.ts:277`) is **not** changed in .4, but nothing in the path may require the Hub screen: every step is a command on `hubCommands`, and the two dialogs and the price confirm are the only owner-only steps. Write a test that drives ticket-less start → plan → go → sheet approval through commands alone. Her wiring is .5.
- `selfbuild-locai` and `repair-ticket-backlog` (`hub.ts:1369`), `IssueJobPublishing.tsx` and the hand-set-up code-job controls overlap this path. In .4: build nothing new on them, and list each in GATE_C.md with what still uses it. They retire in .5 when the batch flow moves onto the one path.
- `KNOWN_FAILING` (`src/utils/bench/suites.ts:586`): `tests/hub-execution/v6875-gate8.ts` pins a planning limit removed in v6.8.7.5; `tests/hub-execution/v6821-contained-profile.ts` pins the old stage-and-copy. Rewrite or retire both under rule 19 and empty the list.

### C7. Money that fits the task
- `resolveHubRequest` (`hubModelContract.ts:285-294`) takes the task's class and caps the output allowance: planning, check scripts and reviews small; a code edit medium; generation large; each overridable by a task that declares a need (`requiredOutputTokens`). The writer's minimum (`hubOutputRequirement.ts:13-19`) follows the class, not the model's whole allowance. Hard Stop stays exact.
- Thinking is set low on check-script and review turns (`hub.ts:3797`).
- A role's shown limit is never above the job's (`hub.ts:1354`, `:1455`).
- `remoteCallPreview` (`src/utils/hubRemoteCall.ts:27`) prices input and output separately.
- Show before and after reservations for one planning call and one edit call in GATE_C.md.

**Push Gate C. Stop.** Paperwork as before.

### Checkpoint 2 (Ty, about 20 minutes, $0)
1. Start the CI VM. Pull, `npm install`, restart.
2. One-time, on github.com: add **Actions: Read-only** to the "LocAI publisher" fine-grained token (GATE_C.md gives the exact clicks).
3. `npm run probe -- --stage build-0 --sha $(git rev-parse HEAD)`. Expected: `REACHED_THE_GRANT_DIALOG`, with the old folder copy shown not matching.
4. In the Hub, on the one box with "LocAI's code" on: type a trivial ask, press Plan, and stop at the sheet. Read it: commit, branch, what is left out, who verifies, the limit. **Do not approve.**
5. Tell the planner what the sheet said and anything unclear.

---

## Gate D: integrated means proven

### Where it stands [P]
- "Wired in" (`src/utils/modelIntake.ts:197-209`) checks a contract or price, lifecycle and five surfaces. It does not check controls, tools, Compare, the price log or tests. A new id can pass on a price row while wearing a neighbour's settings through a family rule.
- A bare `gemini-4-*` id today: temperature is sent although Gemini 4 takes a thinking level only (`modelCapabilities.ts:227`); no thinking ladder; the output cap is the generic 65,536 (`modelContract.ts:56-59`); the transport defaults differ (`geminiTransport.ts:205-206`).
- `REGISTRIES_TO_TOUCH` (`modelIntake.ts:246-255`) omits `geminiPricing.ts`, `geminiProfiles.ts`, `gemini.ts` `FALLBACK_CHAT`, `GEMINI_THINKING_MATRIX` and `modelContract.ts:42`.
- TIA already gathers a model's facts for free (18 `PACKET_FIELDS`, each with a source; prices wait for Ty's Confirm). "Hand to a builder" only downloads a file.
- Ty's contract for intake is GitHub issue #45. Read it; it is the definition of done.

### D1. One function that says what is missing
`integrationGaps(provider, id)` returns named gaps, and the same list drives the intake page, the job's acceptance lines and a test. Compose it from what exists (`exactContractFor` / `geminiExact`, `temperatureFor` / `effortFor` / `thinkingFor` and their `basis`, `pricingAuthorityFor`, `modelSelectable` over every surface including Compare, `rateAsOf`, `toolAllowedOnModel`, `PROVEN_BY_TESTS`). Gaps, at least:
- `no-exact-contract`;
- `control-on-family-rule:<control>` and `control-on-fallthrough:<control>` (bases `family-rule` and `fallthrough`);
- `price-unresolved`, `price-restated-mismatch:<field>`, `no-price-log-row`;
- `contract-profile-disagree:<field>`;
- `not-selectable:<surface>`;
- `name-rule-missing:<file>` (hand-kept name lists such as `modelContract.ts:42`);
- `no-request-shape-test`, `test-not-registered`.
- **"Wired in" on the New models page means zero gaps.** `REGISTRIES_TO_TOUCH` and the integration brief are derived from the gaps, per provider, not kept by hand.
- **Existing models are grandfathered by name** in one shrink-only data file with each one's current gaps; the test fails on a new gap or a new model with any gap, never on the listed ones. Expect about 35 to 40 entries; put the count in GATE_D.md. Carbon and Hydrogen will show `contract-profile-disagree` (profile `functionCalling: 'unknown'` against a contract that names functions): list it, do not fix it here.
- If registering a new test needs an edit under `scripts/` (a dependency path a repository job may not touch without a grant), change the requirement so a model integration touches none: name what you changed.
- Generative models: the function accepts them and reports honestly what it cannot yet check. Their contract is .5.

### D2. "Integrate with the Hub"
On a New models card at "Ready to wire in", the main action starts a repository job through Gate C's one start: the ask names the model; the acceptance lines are its gaps in plain words plus "the completeness test passes for this model"; the confirmed packet facts and their sources go as a file. The download stays as a secondary action. The job's result moves the card to "Wired in" only when a build containing it has zero gaps (detected, not declared).

**Push Gate D. Stop.**

### Checkpoint 3 (Ty, about 45 minutes; at most $6; private-cloud calls: TIA's fact gathering only)
The first real Hub job on LocAI's own code. VM on. Your Mac on the build branch, pulled, restarted.
1. Hub › Squad › New models › Gemini 4 Neon › ask TIA to gather the facts (free). Check them against the planner's reading below, **Confirm** the price, **Mark ready**.
2. **Integrate with the Hub** → read the estimate → **Plan** → **Go**.
3. The sheet: "Checked on your CI Mac", limit $2. Approve. **macOS dialog 1** (the publishing grant): read it, approve.
4. Watch the thread: the plan, each writer turn, the push, the CI run on your VM (about 10 minutes when it is free), the checker's read.
5. When CI is green: **Open draft PR** → **macOS dialog 2**.
6. On github.com, open the draft PR, read the changed files, press **Ready for review**, then **Merge pull request** (GATE_D.md gives the clicks). It merges into the build branch, not `main`.
7. Pull, restart, send Gemini 4 Neon one message in Interact. The card reads "Proven".
8. `npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)`.
9. Export the job's diagnostics and send them to the planner, pass or fail.

**If it fails:** stop, export, send. One corrective changes one thing. At most three attempts ($6).
**Passes when** a draft PR exists that Ty merged, CI was green on it, and the model has zero gaps.

**The planner's reading of Google's pages on 11-29, for Ty's cross-check only (the job cites its own sources):** id `gemini-4-neon`; released 2026-11-18; $3.00 input, $15.00 output and $0.15 cached input per million tokens, thinking billed as output, flat across the window; Batch half price; no free API tier; one 1,048,576-token limit shared by input and output; 65,536 output tokens per foreground request by default; thinking levels low, medium, high (the default) and xhigh, with "minimal" and a thinking budget rejected. Sources: `blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/`, `docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/4-neon`. Not confirmed by the planner: the Priority rates, tool support, and whether Gemini 4 rejects temperature on Neon as it does on Carbon.

---

## Gate Z: close
Only after Checkpoint 3 is answered (pass, or Ty says close without it) and CI is green.
1. **Version 6.8.8.4 in all four places:** `package.json`; `package-lock.json` (`version` and `packages[''].version`); `APP_VERSION` in `src/types.ts:12`; the first entry of `RELEASES` in `src/pages/Releases.tsx` as `v6.8.8.4`. `DEVELOPMENT_RELEASE` stays `'6.8.7'`.
2. **The release entry's label must pass `tests/mounted-ui/app-root.tsx:139-155`:** it contains an owner-smoke phrase ("Owner smoke: exceptions recorded (…)"), "Qualification in progress (the milestone grid has not run)" and "Candidate, not released", and never the whole words "qualified" or "officially released". House form: `'Turn · the close · Owner smoke: … · Qualification in progress (the milestone grid has not run) · Candidate, not released'`.
3. **Master documentation.** A Sonnet subagent rewrites `docs/LocAI_CODEMAP.md` from the code as it is (surfaces, TIA's pieces, the Hub's repository job, the registries, where state lives on the Mac). `docs/LocAI_ARCHITECTURE.md`, `docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md`, `docs/LocAI_CONTRACTS.md` and `docs/LocAI_HISTORY.md` move to the archive branch and leave a three-line pointer. Update `AGENTS.md`, `docs/LocAI_START_HERE.md`, `docs/PROBE_KIT.md` (new stages `turn-1`, `build-0`; retire dead ones you can prove unused) and `docs/TESTING.md` (this build's pre-push rule; a "Closing a build" section with the exact archive commands, which are written down nowhere today).
4. **Archive (rule 16):** create `archive/build-contracts-to-v6.8.8.4` at the tip before trimming; remove v6.8.8.3's folder and this build's superseded gate reports from the branch; rewrite links to the archive branch; name it in CLOSEOUT, AGENTS and BUILD_STATE. `scripts/check-no-artifacts.mjs` must pass (400 KB a build folder).
5. **CLOSEOUT.md** with Ty's verification list at the very top, total minutes first, the private-cloud call count on every step that makes any, then "Ty's results", what each gate did, CI, questions, **Carried**, the archive, merge steps.
6. BUILD_STATE and RESUME: "closed, waiting for Ty's verification".
7. Push, wait for green CI, open the one PR to `main`, name the candidate SHA. Nothing is pushed after that. Do not merge. Do not dispatch the grid.

### Ty's verification list (for the top of CLOSEOUT; fill in the minutes)
1. Pull, `npm install`, restart.
2. Probes: `turn-1`, `practice-1`, `memory-1`, `sleep-1`, `pcc-1` (about 10 private-cloud calls), `build-0`.
3. The full check-up (about 41 private-cloud calls): routing at least 47 of 61; export it.
4. One voice conversation with pauses; one typed.
5. Gemini 4 Neon on Interact, Projects, Compare, Roundtable and as a Hub crew member; its price in the Global Ledger and Squad.
6. The planner relays this list to Ty as his steps. It does not stay in the builder's file.

### Carried to .5 (start of the list; add what you find)
TIA noticing new models and launching the job; several models in one job; generative models' contract; retiring `selfbuild-locai`, `repair-ticket-backlog` and the batch flow's old ending; wiring a turn model into the close if A4's numbers earn it; Carbon and Hydrogen's contract and profile disagreement; discovery for Alibaba, DeepSeek and Z.ai; Antigravity as a lane; the behaviour checks that only assert elements exist (#63); the launcher's one connection; the .3 carried list's toggle rows, 13 caret folds and grandfathered checkboxes and selects.

---

## Resume messages (Ty pastes these; the planner adds each checkpoint's results first)

**Session 2:**
> Continue LocAI v6.8.8.4 on `<branch>`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Rewrite RESUME and BUILD_STATE first if they are stale. Checkpoint 1's results are below; fix what they name before starting Gate C. Then build Gate C and stop for Checkpoint 2. Same rules: you write code; Sonnet subagents read, test, write docs and read CI; push every gate; touched tests only; never merge; never dispatch the grid.

**Session 3:**
> Continue LocAI v6.8.8.4 on `<branch>`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Rewrite RESUME and BUILD_STATE first if they are stale. Checkpoint 2's results are below; fix what they name first. Then build Gate D and stop for Checkpoint 3. Do not integrate Gemini 4 Neon by hand. Gate Z starts only when Ty says Checkpoint 3 is answered. Same rules as before.

## If a session runs out of room
> Continue LocAI v6.8.8.4 on `<branch>`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.4/BUILD_STATE.md` and `PLAN.md`. Rewrite RESUME and BUILD_STATE first. Resume from the last pushed gate. Same rules.

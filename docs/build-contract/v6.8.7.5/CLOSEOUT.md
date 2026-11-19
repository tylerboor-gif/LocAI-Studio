# v6.8.7.5 — Bring It Home: close-out (2026-11-19)

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.5. Branch
`claude/ecstatic-hopper-n3rktv` from `main` at `073dae0b`. The last product code is on the branch tip `2426f871` (the launch-crash fix
is `bbdd6e7c`); this close adds documents, the version number, the release notes entry and 86 claim declarations in the bench
registry (`src/utils/bench/planIntent.ts`), and no product code or test logic. **The candidate is the tip of this branch** (named in the
session report; nothing is pushed after it).
Everything was built and tested on Linux. What Ty's Mac showed is quoted below with the figures he gave. **Nothing here is
owner-Mac acceptance of the build.** The milestone grid ran on `5836ba7b` and **failed on 8 of 528 files** (7 blocking); see [GRID_RESULT](GRID_RESULT.md). It is not a
qualification. The escalations ([RESUME_AT_CLOSE](RESUME_AT_CLOSE.md#escalations-for-the-one-milestone-run) lists them gate by gate) were answered by that one run.

**The one exception Ty has accepted: self-build (Checkpoint 3) did not pass and is carried to a design pass in a later build; it
does not hold this close** (his decision, 2026-11-19). The owner checks that were not run are listed in their own section; they are
not passed and Ty has not accepted them as exceptions.

## What shipped, gate by gate

"Shipped" here means built, pushed and verified on Linux. Where the Mac has shown a result, the next section says so.

| Gate | What Ty gets | Report |
|---|---|---|
| 0 — Edge, verdict, retry | The Hub reaches the bottom of the window (a 12 px padding rule removed for the Hub and Hub queue); a real failed check beside an inconclusive one now reads failed; a gateway retry sends at most twice; the Test Bench names the newest release; probe stage `hub-0`. | [GATE_0](GATE_0.md) |
| 1 — The conversation engine | `hubCommands` and a derived thread: steer a worker now, queue a note for its next turn, answer a worker's question (`ask_owner`), ask a side question. Every command refuses with a reason. | [GATE_1](GATE_1.md) |
| 2 — The conversation on screen | One conversation component in four places (Job tab, peek, dock, Crew room); "Waiting on you" marks. | [GATE_2](GATE_2.md) |
| 3 and 3b — The shell | The job's right rail replaced by a Job settings sheet and a Job panel; one primary action and a More sheet; one next step with a pulse; a "Needs you" strip; the thread folds passing checks and ends in a decision card; full-window artifact Expand; the artifact Host line; probe stage `hub-1`. The `runtime-ii-network-edge` Hold closed. | [GATE_3](GATE_3.md), [GATE_3B](GATE_3B.md) |
| 4 — Say it | One sticky row with one state pill; one box, "What do you want?"; at most two questions from the Lead; job size decided from facts; the crew picks itself; one capability sheet for the Lead; a plan check that blocks Go. | [GATE_4](GATE_4.md) |
| 5 — Prove it | A pass says "Rehearsed" or "Proven live"; live proof asks first; a manifest without capabilities fails in words; the host's own record decides; one page API; a patient check driver; `check_my_work`; "Watch this check"; probe stage `hub-chess`. | [GATE_5](GATE_5.md) |
| 6a — Checkpoint 2 fixes | Each check gets its own host session and waits for its calls; one reviewer turn per run; one 45 s host limit; viewer cost shown to three decimals and written to the job's ledger; the Lead is given the selectable model ids; Expand fills the stage; the box is the first screen; "Run the checks again". | [GATE_6A](GATE_6A.md) |
| 6b — Packs, the remote lane, provider copies | A code map with no model in it; task-sized packs and a default pack under the 2,000-entry cap; one writing seat at a time; LocAI deletes the provider's stored copy of a run; a failed delete is shown and never retried; the consent sheet says what each provider keeps. | [GATE_6B](GATE_6B.md) |
| 6c — Hub runs and the launcher polls | A running Hub job crowds the launcher's always-on polls the way a conversation does; the Hub's provider streams are counted; `openHub` and `launcherWaitWorstMs` on the receipt. | [GATE_6C](GATE_6C.md) |
| 7 — Issue to draft pull request | Hub › Work Queue › "Fix with the Hub": one ticket, one consent sheet at Go, receipts and the diff in the thread, a draft pull request at the end, Stop reaching the provider. Correctives: the draft pull request targets the branch the copy came from (corrective 1); planning a repository job (2); **planning is one request with no tools, one shared figure, the Team sheet and tabs fixed, and a free `plan-check` script** (3). **Linux-verified on substituted transports only; Checkpoint 3 did not pass.** | [GATE_7](GATE_7.md) |
| 8 — TAI at the controls | A Hub switch (off by default) and two dollar limits (per job, per day), unset until set; by voice on the Qwen and Apple brain TAI can start, steer and stop a Hub job and press Go himself inside a stated rule; every unrecognized local turn takes a routing decision; probe stage `hub-tai`. Item 0: Gemini's `xhigh` level translated (`cfc910c9`). | [GATE_8](GATE_8.md) |
| 9 — Files and procedures | Attach text, PDF and Word (.docx) files to a new job or a running one, held on this Mac until Go; the Roundtable writes the brief for the Hub; an optional second opinion on a plan; "Save how this was done". Ty's answers (2026-11-19) are in. **Linux-verified; owner check not run.** | [GATE_9](GATE_9.md) |
| 10 — Carried items | Every keyed provider's model list checked 15 s after launch and every 4 hours; a quiet "Models" pill; exact cache rates for claude-sonnet-5; the Gemini environment delete path; reading and writing speeds under Decision Lab › Governor › Candidates; the Bench runs in the candidate's folder. Launch-crash corrective `bbdd6e7c`. | [GATE_10](GATE_10.md) |
| 11 — The close | Version 6.8.7.5, the release notes, claim declarations, this page, [HUB_KNOWN_ISSUES](HUB_KNOWN_ISSUES_2026-11-19.md), `RESUME` and `BUILD_STATE` true. | this page |

**Built but not proven on the Mac, so the table is not read as more than it is:** the self-build path from a ticket to a draft pull
request (Gate 7), the remote lane and its provider sandbox, the two macOS dialogs, any GitHub write by the Hub, deleting the
provider's stored copy, Stop reaching the provider, and probe stage `hub-build` have **never run for real**
([HUB_KNOWN_ISSUES §2.4](HUB_KNOWN_ISSUES_2026-11-19.md#24-never-run-for-real)).

## What was proven on Ty's Mac

All figures are as Ty gave them. Receipts are on issue #101.

- **Checkpoints 0, 1 and 2 passed earlier** (receipts `hub-0`, `hub-1` and `hub-chess`). The Hub works as a conversation, and the
  chess game against Grok was built end to end for **$0.35**.
- **2026-11-19 · launch crash fixed.** The app crashed at every launch on tip `d6001411` ("Illegal invocation" in
  `startModelChecks`). Fixed in `bbdd6e7c`. Ty confirmed LocAI opens and the Models pill shows.
- **Checkpoint 4 (TAI at the controls) passed on its main bar.** By voice, on the Qwen and Apple brain, TAI started job
  `job_mwnqdgjo_8mu3` (a countdown page), the Lead planned it, the estimate (**$0.27**) was inside both limits (**$2** per job,
  **$3** per day), TAI pressed Go, the crew built and checked the page, and Ty accepted it. **Settled cost $0.162.** About 4
  minutes 40 seconds from his sentence to "the crew has a result". Receipt `hub-tai` on `2426f871`: `hub-tai-start` **PASS**
  `STARTED_AND_TAI_PRESSED_GO`; `hub-tai-answer` **FAIL** `NO_QUESTION_WAS_ASKED`, which is a limit of the check, because no crew
  member asked a question.
- **With the Hub switched off** TAI said exactly "The Hub is switched off in What TAI can do." (transcript `tai-mwnr74ie-scgfwu`).
- **Timings from Ty's transcripts:** about **7.4 s** from the turn closing to TAI's first sound with the Hub on, about **3.5 s**
  with it off; the routing decision took **2,306 ms** (it ran in both cases). Receipt: at most **5** launcher connections held,
  longest launcher wait **659 ms**.
- **Not proven by this run:** a relayed crew question answered by voice (nobody asked one).
- **Ty reports that lag on the Hub and TAI is more noticeable than before.** The receipt measures connections and request waits,
  not the screen freezing, so it is not known whether the plan's one-connection change would cure what he feels. The plan's rule
  (a launcher request stalled over 500 ms during a Hub run) is met by the 659 ms; the change is **not made** ([carried](#carried)).
- **Seen on the Mac, not formally checked:** the consent sheet read correctly on every line; spend limits and approvals held under
  every failure ([HUB_KNOWN_ISSUES §1](HUB_KNOWN_ISSUES_2026-11-19.md#1-where-the-hub-stands)).

## Checkpoint 3 did not pass, and is carried

Checkpoint 3 is the path from a GitHub ticket to a draft pull request. **Three attempts; none reached a provider sandbox.**

1. **2026-11-18, Claude Sonnet 5 Lead: $0.80, no plan.** Planning was a tool loop (three Lead calls of 6,494, then 192,342, then
   197,452 input tokens) and "Fix with the Hub" began planning on the click. Patched by Gate 7 correctives 2 and 3.
2. **2026-11-18, Gemini 3.8 Flash Lead: stopped at $0.04.** The new planning limit stopped the second planning call; the Plan
   button and the pre-send check used different figures; Hub tabs stopped answering during planning. Patched by corrective 3.
3. **2026-11-19, Gemini 3.8 Flash Lead, GPT-6.1 Terra Implementer, job `job_mwnommee_vtdk`: planned, then refused at the
   publishing grant.** Planning was one call, **7,770 tokens in and 459 out, $0.0075 against an estimate of $0.048**. Three
   approval blockers appeared on a correct plan and Ty cleared them in the Checks sheet. The consent sheet read correctly on every
   line. **The publishing grant was then refused before any macOS dialog, with the text "Remote issue changed".** Nothing was sent;
   no branch or pull request was created. Total spend $0.0075.

**Cause, as the planner read the code (guidance, not contract):** the Hub's copy is made from the working folder, including files
not in git, while the publisher builds a clean checkout of the same commit and requires an exact match; and the message hides which
of about ten refusals fired. Files that are not in git were also in the pack headed to the provider (nothing was sent; credential
files and `.locai` are filtered). That is a truth and privacy matter (house rule 1), not cosmetic. The full list (items 10 to 28),
the design gaps, and the six questions a working design has to settle are in
[HUB_KNOWN_ISSUES §2](HUB_KNOWN_ISSUES_2026-11-19.md#2-self-build-every-failure-so-far).

**Ty's decision (2026-11-19):** self-build is not patched further now. Its failures are analysed and a working design is drawn up in
a later build. This build is not held for it.

## Owner checks not run

Not passed, not failed, and **not accepted as exceptions by Ty**. They are on the Mac and only Ty can run them.

- **Gate 6a:** "Run the checks again" on the chess job, the only Mac proof that checks no longer bleed into each other (a few
  cents). [GATE_6A](GATE_6A.md).
- **Gate 6b:** the pack list and the retention line were seen in passing on the consent sheet; the owner check itself was not run.
  [GATE_6B](GATE_6B.md).
- **Gate 9:** attaching a PDF or Word file; Roundtable › Files › Send to Hub; second opinion; "Save how this was done". About
  6 minutes, no spend. [GATE_9](GATE_9.md#owner-check).
- **Gate 10, except the Models pill, which Ty saw working:** Hub › Labs › Decision Lab › Governor › Candidates speeds; the Bench
  running in the candidate's folder. [GATE_10](GATE_10.md).
- **Also never run on the Mac:** the paid self-build run (Checkpoint 3), and probe stage `hub-build`.


## The two launch-level crashes found only on the Mac

Both crashed the app on every entry to a screen, both passed every test in the sandbox, and both were found by Ty on his Mac.

| Crash | Cause | Fix |
|---|---|---|
| **Every launch** on tip `d6001411`: "Illegal invocation" | The model checker (`startModelChecks`, `src/utils/modelCheck.ts`) kept the browser's timer functions in an object and called them as members. A browser rejects that; Node allows it, so the tests passed. | `bbdd6e7c`, 2026-11-19. Confirmed on the Mac: LocAI opens and the Models pill shows. A new test fails on the old line. |
| **The Gemini settings panel, on every space change** | Hydrogen's `xhigh` thinking level was not translated, and the panel read a copy entry that does not exist. | `cfc910c9`, 2026-11-18 (Gate 8 item 0). Test `tests/exact-models/v6875-effort-levels.tsx`. |

**The standing gap behind both: nothing loads the whole app in a real browser before Ty does.** The sandbox CI passed on both
crashing tips. A headless-Chrome boot check that opens every space would have caught both. It is **not built** (item 37 in
[HUB_KNOWN_ISSUES §3.2](HUB_KNOWN_ISSUES_2026-11-19.md#32-crashes-found-only-on-the-mac-this-build-both-patched)).

## Spend on checkpoints

Only the figures Ty gave. They are not a total of the build: no figure is recorded here for Checkpoints 0 and 1.

| Checkpoint | Spend |
|---|---|
| 2 — chess against Grok, end to end | $0.35 |
| 3 — attempt 1 (no plan) | $0.80 |
| 3 — attempt 2 (stopped) | $0.04 |
| 3 — attempt 3 (planned, grant refused) | $0.0075 |
| 4 — TAI at the controls (countdown page, settled) | $0.162 |
| **The five figures given** | **about $1.36** |

Of the Checkpoint 4 job's $0.162, one Gemini 3.8 Flash call that wrote the three behaviour-check scripts cost $0.045 and took 101
seconds ([HUB_KNOWN_ISSUES item 64](HUB_KNOWN_ISSUES_2026-11-19.md#38-checkpoint-4-result-2026-11-19-added-after-the-run)).

## Builder questions: the defaults in force

**Ty raised no objection to these, so they stand as defaults. They are not decisions he made.** Anything he wants differently is
a change for a later build.

| Question | Default in force |
|---|---|
| (a) | **Keep.** A revision saved before this build, without a "capabilities" list, keeps the model access it had in the viewer. |
| (c) | **Keep.** A finished task's runtime is deleted when LocAI retires it, not after every run (deleting after every run broke five protected tests on reuse and crash recovery). The "reuse the runtime" promise stands. |
| (e) | **Keep.** Stop on an OpenAI Hosted Shell run deletes its container (that request has no cancel address); a reopened job starts in a fresh container. |
| (f) | **Keep.** Approving the consent sheet also approves hosted runtime whose price LocAI cannot bound in advance. The sheet says so; $2 is LocAI's stop line, and the provider-side cap is best effort. |
| (g) | **Leave.** A ticket job's crew drops read-only workers (in the remote lane every worker task needs a writer). A read-only checker would need a lane change; it goes to the design pass (item 22). |
| (j) | **Accept.** A code job made by hand keeps the folded workspace controls under the crew on the Team sheet (item 27). |
| (k) | **Leave.** A ticket job has no restage control; if the branch moves after the copy is made, start a new job from the ticket (item 23). |
| (l) | **Leave.** The planning output cap (4,000 tokens times the thinking factor; 8,000 for Gemini) is far above a real plan: **the real plan was 459 tokens.** The estimate reserved for the longest allowed reply ($0.048) was about six times the cost ($0.0075), on the safe side (item 21). |
| (G8a) | **Keep.** Hub control by voice works on the Qwen and Apple brain only. |
| (G8b) | **Keep.** TAI never answers "prove this live" at Go, even inside the per-job limit. |
| (G8c) | **Keep.** "A fact TAI already holds" means only what Ty already said for that same job. |
| (G8d) | **Keep.** A request heard only through the wake word starts nothing. |
| (G8e) | **Keep.** After a restart TAI does not press Go by itself on an older plan. |
| (G8f) | **Keep.** A job TAI starts has the per-job limit as its hard ceiling, and planning is limited to a quarter of it ($0.25 for $1). Use $2 (as Checkpoint 4 did; item 57). |

Already answered or done, so not open: (b) by Gate 6a item 10; (i) by corrective 3 ("one check, one figure"); (h) is the change
Gate 10 item 3 built (exact claude-sonnet-5 cache rates); the Gate 9 questions (G9a to G9g) were answered by Ty on 2026-11-19.

**Carried open:**
- **(d) and (G10j) Gemini delete addresses.** OpenAI `DELETE /responses/{id}` and `/containers/{id}` and Claude
  `DELETE /v1/sessions/{id}` are confirmed. For Gemini, Google's machine-readable API description lists an environment delete
  (`DELETE v1beta/environments/{id}:delete`, now what LocAI sends) and **none for a stored interaction**; the human reference page
  was not read. The environment *read* path (`GET environments/{id}:get`, where LocAI reads `GET /environments/{id}`) is also
  unchecked. The consent sheet's retention line for Gemini must not promise a delete of a stored interaction (item 51).
- **(G10i) The Claude cache-read rate.** LocAI prices claude-sonnet-5-5 cache reads at $0.20 per million; Anthropic's page says
  $0.10. It over-states cost (item 52).
- **(G10k) Alibaba** is left out of the scheduled model check (its list needs a chosen profile) (item 48).

## Carried

**To the self-build design pass (a later build).** Items 10, 12, 13, 15, 16, 17, 22, 23, 24 and 26, and everything in
[HUB_KNOWN_ISSUES §2.4](HUB_KNOWN_ISSUES_2026-11-19.md#24-never-run-for-real), worked from
[the six questions in §2.6](HUB_KNOWN_ISSUES_2026-11-19.md#26-questions-for-the-later-design-pass): what the copy is made from, what proves a ticket job,
whether the remote check can run honestly on a partial pack, the order of enrolment, grant and first send, whether the grant path
can be rehearsed for free, and tests that use a real folder. Two things in that list are not cosmetic: the
files-not-in-git pack (item 15, house rule 1) and the job left enrolled in the remote lane with no grant (item 16).

**Small Hub items proposed for v6.8.8 Gate 0** (Ty decided cosmetic Hub items go there; the planner's split is a starting point
and **Ty has not agreed it**): 11, 14, 18, 19, 20, 31, 32, 33, 37, 51, 52, and, if there is room, 25, 43, 44, 45, 48. In plain
words: the empty "Review success criteria" popover; one "Remote issue changed" sentence for about ten refusals; the consent sheet's
"Claude Managed Agent" line reading like an account fault; the pack total not saying how many files the copy has; the Implementer's
$3 limit against the job's $2; the "Needs you" strip listing every job and an Active job card with no attention colour; the Hub
spend chip at $0.00 with $0.008 settled; the boot check above; the Gemini retention wording; the cache-read rate.

**Found at Checkpoint 4, to place** (items 61 to 71, [HUB_KNOWN_ISSUES §3.8](HUB_KNOWN_ISSUES_2026-11-19.md#38-checkpoint-4-result-2026-11-19-added-after-the-run)):
TAI said the job was "waiting on you" while the Lead was still planning (an untrue line, house rule 4); the job's name is the
request cut off mid-phrase and TAI reads the whole name in every update (8 to 13 seconds each); the three behaviour checks passed
as "Rehearsed" but their scripts only assert that elements exist, so the pass claims more than was observed; writing them took one
101-second, $0.045 call; reservations are far above real cost ($0.70 reserved for a $0.034 planning call, $1.32 for each builder call), so
a job that would cost cents could be refused at a lower limit; the probe's speech-to-first-sound median (82,211 ms) and its
estimate (43 cents where TAI said $0.27) are the probe's own faults; Mini TAI shows "Simulation · completed" and "Stop simulation"
during real work and a "1" badge after the job was accepted; the two Apple Cloud switches under TAI › Apple Cloud read as redundant
(one three-way control is suggested). Ty wants Mini TAI's spot kept and used to relay what TAI is doing.

**Lag and streams.** Moving the launcher's always-on streams to one connection (items 30, 68; GitHub #53 for the cold-entry
stutter, owner deferred) is not done. Gate 6c's change (a running Hub job crowds the polls) is built and its effect on the screen is
unmeasured; the Checkpoint 4 receipt meets the plan's 500 ms rule but does not measure the screen. A measurement of the screen
itself has to come before the change.

**Not scheduled, known** (items 29, 30, 34, 58, 59): the old Mission Control cockpit showing briefly on first entry to the Hub
(GitHub #53); lag during a job; Mini TAI jumping to a "safe spot" while an artifact is open, and the Gate 3b Hold on the chess
artifact's first-open flicker (**cause still not named**); the quick lane cannot finish inside its budget (about 1,300 s of selected
tests against 240 s; no gate of this build had a clean pre-push verdict); `src/utils/hub.ts` is about 6,900 lines.

**Never checked on the Mac, built this build** (items 38 to 41, listed above under owner checks) and **known limits** (items 42 to
50: attachments refuse pictures, scanned PDFs and old `.doc` files; a removed file keeps its name in the brief; second opinion is
recorded but the Governor lens does not compare; check-up speeds cover Qwen and Apple only; the Bench was proven on a version case
only; new models are detected and not integrated; Alibaba is not in the automatic check; old saved artifacts have no permissions
list; the slow first Grok move in chess was never explained, limit now 45 s). All are in
[HUB_KNOWN_ISSUES §3](HUB_KNOWN_ISSUES_2026-11-19.md#3-other-hub-issues-and-gaps).

**Naming.** Ty set it on 2026-11-19: TAI ("Ty's Assistive, soon Autonomous, Intelligence") is the system, and TIA becomes the
assistant's identity in v6.8.8. Until that build every surface still says TAI, he and him. **Nothing was renamed in this build.**

**From earlier builds, unchanged by this one** ([v6.8.7.4 close-out](../v6.8.7.4/CLOSEOUT.md#carried)): the Auto working mode and Apple's
Dynamic Profiles, the remaining TAI and Desk Lab debt, the shortcut designer, the review of LocAI's spaces for consolidation, and
Apple's model on pictures (Ty's decision).

## Verified at the close (Linux)

Run on the final tree, `npm ci --ignore-scripts` (plus `git fetch --unshallow origin`, which preflight needs).

- `npx tsc --noEmit -p .`: pass. `npm run build`: pass (design rules and `check:version` inside it). `npm run check:version`: 6.8.7.5.
- `node scripts/preflight.mjs`: **PREFLIGHT_METADATA_PASS** (native and product grid `NOT_RUN`). Before the close it exited 1 with 86
  "undeclared claim" lines and nothing else; the 86 are declared in `src/utils/bench/planIntent.ts`, none removed.
- v6875 selection after the version bump: unchanged (`current` resolves to `DEVELOPMENT_RELEASE`, `'6.8.7'`; 33 registered, 33 on disk).
- **Quick lane: ESCALATED, exit 3. Not a pass.** E1 (`package.json`, `package-lock.json`, `suites.ts`), UNCOVERED (`scripts/heal/remote-verify/verify.mjs`,
  `scripts/hub/plan-check.mjs`, `scripts/hub/planCheckEntry.ts`), E4 (1,404 s of selected tests against the 240 s budget). 255 changed files,
  25 always-on, 222 ran, 247 deferred. Every test that ran passed; the only FAIL lines are Swift "NOT RUN (needs macOS)". It is the known
  budget problem (item 58), not fixed here.
- `tests/mounted-ui/app-root.tsx` (deferred by the lane) failed on the first draft of this build's release label, because it pins the
  current heading's wording; the label was corrected, no test was changed, and the file passes. `tests/hub-execution/v6821-contained-profile.ts` passes.
- Not run at the time of this check: the milestone grid (it ran afterwards, below); `tai-senses.ts`, `v686-mic.ts` and the Swift-dependent claims (need macOS). Sandbox CI for the starting tip
  `2426f871` (run 149) had landed and was success (read only; not a release verdict); the CI for the close commit was not waited for.
- `/context` could not be run from this session, so no stop rule that depends on it was invoked.

## Grid

**Run 44570297618 on `5836ba7b` (the candidate), 2026-11-19: FAIL. 528 files, 520 passed, 8 failed, 7 blocking** (`v6873-desk-routing` is on the known-failing list and does not block). Ty ran it for analysis: **no corrective work in this build; merged with these failures recorded.**
The `v6875-gate8` planning-limit finding and `v6821-contained-profile` are carried to the later Hub build; the five Shelf tests are test apparatus on macOS; desk routing was already carried. Evidence and the lists: [GRID_RESULT](GRID_RESULT.md). Status stays **NOT RELEASED · NOT QUALIFIED**.

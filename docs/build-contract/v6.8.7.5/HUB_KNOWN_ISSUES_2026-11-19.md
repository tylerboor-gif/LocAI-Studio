# LocAI Hub: known failures, issues and gaps (2026-11-19)

Written by the planner during the v6.8.7.5 close, for Ty and the next planner. Branch `claude/ecstatic-hopper-n3rktv`, tip `2426f871fdff4e49caa57a9b2dc62b8eff5df331`. Guidance, not contract: verify in code before planning on it.

How to read the "Basis" notes: **Mac** means seen on Ty's Mac (export, screenshot or his report). **Code** means read in the code on the tip. **Carried** means taken from the 2026-11-19 planner handoff and not re-verified today.

## 1. Where the Hub stands

- **Works on Ty's Mac:** the Hub as a conversation (Checkpoints 0, 1 and 2 passed); the chess game against Grok built end to end for $0.35; planning a ticket job in one call for $0.0075; a consent sheet that reads correctly on every line; spend limits and approvals that held under every failure.
- **Does not work:** self-build, the path from a GitHub ticket to a draft pull request. Three attempts, none reached the provider sandbox. Checkpoint 3 is **not passed**.
- **Ty's decision (2026-11-19):** cosmetic Hub items go into v6.8.8 Gate 0. Self-build is not patched further now; its failures are analysed and a working design is drawn up in a later build. v6.8.8 is not held for it.
- **Checkpoint 4** (TAI at the controls) was running when this was written. Its result is not in this file.

## 2. Self-build: every failure so far

### 2.1 Attempt 1, 2026-11-18 (Claude Sonnet 5 Lead): $0.80, no plan. Patched.

| # | Fault | State |
|---|---|---|
| 1 | "Fix with the Hub" began planning on the click, with no priced button and no approval. | Patched (corrective 2): Plan is a separate press showing "Plan · est $X". Confirmed on the Mac today. |
| 2 | Planning was a tool loop. Three Lead calls of 6,494, then 192,342, then 197,452 input tokens. One file-tool result of about 186,000 tokens went into the window. | Patched (corrective 3): planning a repository job is one call with no tools. Confirmed on the Mac today: 7,770 tokens in, 459 out. |
| 3 | No caching on the Claude Lead's tool continuations. | Patched in code (corrective 2). Never observed on the Mac, because planning no longer loops. |
| 4 | The estimate ($0.05 to $0.19) came from the plain-job figure, not the request actually sent. | Patched (corrective 3): one check, one figure. |
| 5 | The job header read "Standalone · 1 ticket". | Patched. Today's header reads "Code job · staged copy of self (4,879 files) · 1 ticket". The diagnostics export still says `workspaceKind: "standalone"`; that field means "not bound to a Project" and is not a fault. |
| 6 | The draft pull request would have targeted `main` with the whole build in it. | Caught by the planner before a run. Patched: it targets the branch the copy came from. Confirmed on the consent sheet today. |

### 2.2 Attempt 2, 2026-11-18 (Gemini 3.8 Flash Lead): stopped at $0.04. Patched.

| # | Fault | State |
|---|---|---|
| 7 | The new planning limit stopped the second planning call. | Patched by removing the loop (corrective 3). |
| 8 | The Plan button and the pre-send check used different figures. | Patched (corrective 3). |
| 9 | Hub tabs stopped answering during planning; More › Team showed the old panel. | Patched (corrective 3). Tabs and the Team sheet behaved today. |

### 2.3 Attempt 3, 2026-11-19 (Gemini 3.8 Flash Lead, GPT-6.1 Terra Implementer): planned, then refused at the publishing grant. Open.

Job `job_mwnommee_vtdk`. Total spend $0.0075. Nothing left the Mac.

| # | Fault | Cause | Basis |
|---|---|---|---|
| 10 | Three approval blockers on a correct plan: "Contained source cannot currently be exercised by the bounded verifier: Authorized contained workspace listing is incomplete". | The acceptance checker built for small jobs runs on ticket jobs too. It lists the whole workspace (capped at 4,000 files; the copy has 4,879) and then reads every file under a 128 KB limit (`src` alone is about 14 MB). It can never work on a copy of LocAI. `containedExecution.ts`, `hub.ts` near line 3762, `scripts/heal/tools.mjs` `wsList`. | Mac + Code |
| 11 | "Review success criteria" on each blocker opens a popover with only the message and nothing to press. | For this kind of blocker the popover renders controls only when the blocker carries a task; these do not. The checkboxes live in Mission Control side panel › Checks row. `HubWorkspace.tsx` near lines 1474 and 3456. | Mac + Code |
| 12 | With the three boxes ticked, the three criteria will read "NOT EXERCISED" at the end of any ticket job, and the job will ask for review rather than show a pass. | Same checker as item 10 runs again at the end. It does not trigger a paid repair and does not block the draft PR. | Code |
| 13 | **The publishing grant was refused. No macOS dialog appeared.** The sheet said "Remote issue changed. Reload and review both versions." | The Hub's copy is made from the working folder, including files not in git (4,879 files against 2,462 tracked; `scripts/tai-native` 2,544 against 131; `locai-spotlight-smoke` is git-ignored and was in the pack). Before the dialog, the publisher builds a clean checkout of the same commit and requires an exact match. They cannot match on a Mac with build output in the folder. `scripts/heal/session.mjs` `stage` and `copyRoot`; `scripts/github/publisher.mjs` `authorization`. Highest-confidence cause; the message hides which refusal fired (item 14). Issue #113 itself was unchanged on GitHub. | Mac + Code |
| 14 | One sentence for about ten different refusals. | The publisher raises the same `conflict` code for: a local run still active; a grant already recorded; the copy's base changed; the copy not matching the commit; the job's branch already on GitHub; an expired grant; several issue-edit conflicts. All print "Remote issue changed". `scripts/github/service.mjs` line 6. | Code |
| 15 | **Files that are not in git were in the pack headed to the provider.** | Same cause as 13. Credential files and `.locai` are filtered; nothing was sent today. The consent sheet names a commit, but the copy is "whatever is in the folder". This is a truth and privacy matter (house rule 1), not cosmetic. | Mac + Code |
| 16 | The job was enrolled in the remote lane before the grant succeeded. | The log shows "Remote-verified lane enabled (openai-shell) … local execution for this job is now refused" at approval, then the grant failed. Enrolment is one-way, so the job is left enrolled with no grant. | Mac |
| 17 | The pack leaves test files on the Mac to fit under 2,000 entries (31 of 153 in `tests/live-session`, 6 of 137 in `tests/mounted-ui`, most of `scripts/probe` and `scripts/tai-native`), and the remote "test" check then runs without them. | Not traced. Whether the test run tolerates missing files is unknown. Expected to be the next wall. | Mac (sheet); untraced |
| 18 | On the consent sheet, "Claude Managed Agent" is shown with "No Anthropic text model is available to do the writing." | The sheet lists every remote lane LocAI supports, not the crew's. The wording reads like an account fault; the fact is that this crew has no Claude writer. `hubBuild.ts` `buildLanes`. | Mac + Code |
| 19 | The pack total ("1,923 of 2,000 entries · 22.4 MB") is small and does not say how many files the full copy has. | Presentation. | Mac |
| 20 | The Implementer's own limit reads $3 while the job limit is $2. | The job limit governs. The two should not disagree. | Mac (export) |
| 21 | The Plan estimate was $0.048 and the call cost $0.0075. | The estimate reserves for the longest allowed reply (8,000 tokens for Gemini); the real plan was 459 tokens. Safe side, about six times high. This answers builder question (l): the cap is far above a real plan. | Mac (export) |

### 2.4 Never run for real

Every one of these is still unproven on the Mac, because no attempt has reached them:

- A provider sandbox run (OpenAI Hosted Shell or Claude Managed Agent).
- The two macOS dialogs: the publishing grant and the draft pull request.
- Any GitHub write by the Hub: a checkpoint branch or a draft pull request.
- Deleting the provider's stored response and container after a run.
- Stop reaching the provider.
- The first remote call's "what it carries and its estimate" line in the thread.
- Sandbox run time against the $2 limit. LocAI cannot price it in advance; the sheet says so.
- Probe stage `hub-build`.

### 2.5 Design gaps in self-build

| # | Gap | Basis |
|---|---|---|
| 22 | A ticket job has no read-only checker on the crew; in the remote lane every worker task needs a writer. | Carried (builder question g) |
| 23 | A ticket job has no restage control. If the branch moves after the copy is made, start a new job from the ticket. | Carried (builder question k) |
| 24 | The "What do you want?" box cannot start a repository job. Only a ticket can. | Carried |
| 25 | The plan-check's window around a quoted match ends at the matching line, so the Lead sees the lines before the message and not after. | Carried |
| 26 | Antigravity is not a remote lane. Ty has said he is fine allowing it. Gemini's Squad card says "Execution available", which refers to ordinary Hub jobs. | Carried + Code |
| 27 | A code job set up by hand still shows the old workspace controls folded under the crew on the Team sheet. | Carried (builder question j) |
| 28 | Some Gemini and xAI Leads cannot ask the two clarifying questions. | Carried |

### 2.6 Questions for the later design pass

Not answers. These are what the three attempts say a working design has to settle.

1. **What is the copy made from?** The commit the sheet names, or the folder. Today it is the folder, and both the publisher and the privacy promise assume the commit.
2. **What proves a ticket job?** The small-job checker cannot. The candidates are the remote check's result, a reviewer reading the diff, and Ty.
3. **Can the remote check run honestly on a partial pack?** Either the pack carries what the checks need, or the checks run only what the pack can support.
4. **What order do enrolment, the grant and the first send happen in,** so a refusal leaves the job as it was?
5. **Can the whole grant path be rehearsed for free?** The plan-check script turned planning cost into a number before any spend. Nothing equivalent exists for the publisher, the pack or the sandbox, so each one is discovered by a live attempt.
6. **Tests that use a real folder.** Every failure in attempt 3 passed in tests because test folders are clean checkouts with no build output.

## 3. Other Hub issues and gaps

### 3.1 Screen and feel

| # | Issue | State | Basis |
|---|---|---|---|
| 29 | On first navigation to the Hub, the old Mission Control draft cockpit shows briefly while the wallets hydrate. | Open. The hydration lag itself is the known cold-entry issue, GitHub #53 ("Hub: cold-entry initialization/stutter", owner deferred), with no viable fix yet. | Mac (Ty) |
| 30 | Lag on the Hub screen during a job. | Open. Gate 6c (a running job makes the always-on polls give way) is built and unmeasured. `openWorst`, `openHub` and `launcherWaitWorstMs` come from a paid run. Moving the launcher's streams to one connection waits on those numbers. | Carried |
| 31 | The sticky row's "Needs you" strip lists every job that needs Ty. It should show only the open job's item. | Ty's request, 2026-11-19. | Mac (Ty) |
| 32 | A job card in the Active list has no attention colour. It should turn yellow when that job needs Ty. | Ty's request, 2026-11-19. | Mac (Ty) |
| 33 | The Hub spend chip in the right settings rail shows $0.00 while the job has $0.008 settled. | Open. Cause not named. | Mac (Ty) |
| 34 | Mini TAI jumps to a "safe spot" and reads as flicker while an artifact is open. The repo's Hold for "first-open flicker" still says cause not named. | Open. | Carried |

### 3.2 Crashes found only on the Mac this build (both patched)

| # | Fault | Fix |
|---|---|---|
| 35 | The app crashed at every launch on tip `d6001411`: "Illegal invocation". The Gate 10 model checker called the browser's timers from an object. | `bbdd6e7c`, 2026-11-19. Confirmed on the Mac. |
| 36 | The Gemini settings panel crashed on every space change: Hydrogen's `xhigh` level was not translated. | `cfc910c9`, 2026-11-18. |
| 37 | **Standing gap behind both:** nothing loads the whole app in a real browser before Ty does. The sandbox CI passed on both crashing tips. | Open. A headless Chrome boot check that opens every space would have caught both. |

### 3.3 Built this build, never checked on the Mac

| # | Item |
|---|---|
| 38 | Gate 6a: "Run the checks again" on the chess job. The only Mac proof that checks no longer bleed into each other. A few cents. |
| 39 | Gate 6b: the pack list and the retention line (seen in passing on today's consent sheet; the owner check itself was not run). |
| 40 | Gate 9: attaching a PDF or Word file; Roundtable "Send to Hub"; second opinion; "Save how this was done". |
| 41 | Gate 10: Decision Lab › Governor › Candidates speeds; the Bench running in the candidate's folder. The models pill was confirmed on the Mac today. |

### 3.4 Known limits

| # | Limit | Basis |
|---|---|---|
| 42 | Attachments: pictures, scanned PDFs and old `.doc` files are refused. | Carried |
| 43 | A file removed from the box after the Lead has planned keeps its name in the brief. | Carried |
| 44 | Second opinion is recorded per job, but the Governor lens does not show jobs with and without one. | Carried |
| 45 | Check-up speeds cover Qwen and Apple only. Luna is missing. | Carried |
| 46 | The Bench was proven on a version case only, not a full candidate run. | Carried |
| 47 | New models are detected and not integrated. GPT-6.2 Astra, GPT-6.2 Sol and Gemini 4 Neon show under "New models"; the crew still defaults to Claude Sonnet 5 and GPT-6.1 Sol. | Carried |
| 48 | Alibaba is left out of the automatic new-model check. | Carried |
| 49 | Old saved artifacts keep working without a permissions list (builder question a; recommendation: keep). | Carried |
| 50 | The slow first Grok move in the chess game was never explained. The limit is now 45 s. | Carried |

### 3.5 Truth and money

| # | Issue | Basis |
|---|---|---|
| 51 | Gemini stored interactions may be undeletable. Google's API description lists a delete for an agent environment and none for a stored interaction. The consent sheet's retention line for Gemini must not promise one. Retention is 55 days on paid accounts. | Carried |
| 52 | One Claude cache-read rate is priced at $0.20 per million against Anthropic's $0.10. It over-states cost. | Carried |
| 53 | Approving the consent sheet also approves sandbox run time LocAI cannot price in advance. The sheet says so; the $2 is LocAI's stop line and the provider-side cap is best effort. | Mac (sheet) |

### 3.6 The Hub and TAI (Gate 8). Checkpoint 4 in progress.

| # | Issue | Basis |
|---|---|---|
| 54 | Every unrecognised local turn waits for a routing decision, with the Hub switch on or off. The `hub-tai` receipt measures the wait. | Carried |
| 55 | TAI's own Stop does not stop a Hub job; "stop the job" does. She says which happened. | Carried |
| 56 | Voice control of the Hub works on the Qwen and Apple brain only. | Carried |
| 57 | With a $1 per-job limit, planning is limited to $0.25 and some Leads are refused. Use $2. | Carried |

### 3.7 Building the Hub

| # | Issue | Basis |
|---|---|---|
| 58 | The quick test lane cannot finish: about 1,300 s of selected tests against a 240 s budget. No gate this build had a clean pre-push verdict. | Carried |
| 59 | `src/utils/hub.ts` is about 6,900 lines. | Carried |
| 60 | The milestone grid has not run on this build. It will be the first full run of ten gates of work from several sessions. | Carried |

## 3.8 Checkpoint 4 result, 2026-11-19 (added after the run)

**Passed on its main bar.** By voice, on the Qwen and Apple brain, TAI started job `job_mwnqdgjo_8mu3` ("Make me a small webpage that counts down to my next gig…"), the Lead planned it, the estimate ($0.27) was inside both limits ($2 per job, $3 per day), she pressed Go herself, the crew built and checked it, and Ty accepted it. Settled cost $0.162. About 4 minutes 40 seconds from his sentence to "the crew has a result". Probe `hub-tai` on `2426f871`: `hub-tai-start` PASS `STARTED_AND_TAI_PRESSED_GO`; `hub-tai-answer` FAIL `NO_QUESTION_WAS_ASKED`.

**Switched off, then asked again (run separately, transcript `tai-mwnr74ie-scgfwu`): passed.** She said exactly "The Hub is switched off in What TAI can do." About 3.5 seconds from the turn closing to her first sound, against about 7.4 with the Hub on. The routing decision ran in both cases.

**Not proven by this run:** a relayed crew question answered by voice (nobody asked one).

Naming, as Ty set it on 2026-11-19: TAI ("Ty's Assistive, soon Autonomous, Intelligence") is the system. TIA becomes the assistant's identity in v6.8.8. Until that build every surface still says TAI, he and him; this file says "she" for the assistant where it describes today's runs on the Vera voice.

How the crew was chosen (Code, `hubBrief.ts` `pickCrew`): every job from the one box or from TAI gets a Lead, one builder that may write, and, when one is connected, a read-only checker on a different provider from the builder. Each seat takes the first connected entry in Squad for that seat, unless Ty's own past receipts show a later entry is cheaper. This job recorded "no cost history yet" for all three seats.

| # | Finding | Basis |
|---|---|---|
| 61 | While the Lead was still planning, she said the job was "waiting on you: the job needs setting up". Nothing was waiting on Ty. An untrue line (house rule 4). | Mac (transcript) |
| 62 | The job's name is the request cut off mid-phrase ("…my next gig with"), and she reads the whole name aloud in every update. Her three updates ran 8 to 13 seconds each. | Mac (transcript) |
| 63 | The three behaviour checks passed as "Rehearsed", but their scripts only assert that elements exist. Criterion c1 says the value must be seen to decrease and c2 that Reset must change it; no step reads a value. The pass claims more than was observed. The checker model's code read and Ty's own use are what showed it works. | Mac (export) |
| 64 | Writing those three scripts took one Gemini 3.8 Flash call of 101 seconds and 11,451 thinking tokens ($0.045). It was the largest single cost on the job and most of the wait before Go. | Mac (export) |
| 65 | Reservations are far above real cost: $0.70 reserved for a $0.034 planning call; $1.32 reserved for each builder call (a 128,000-token reply allowance) under a $2 limit. At a lower limit, or with two builder tasks at once, a job that would cost cents could be refused. | Mac (export) |
| 66 | The probe's speech-to-first-sound numbers are wrong (`soundOnMedianMs` 82,211). It counts her later job updates as replies to his one sentence. From the transcript: about 7 seconds from the turn closing to her first sound, about 10 from the recogniser's final text. The routing decision took 2,306 ms. | Mac (receipt + transcript) |
| 67 | The probe reports the estimate as 43 cents where she said $0.27. It appears to add what the job had already cost. | Mac (receipt) |
| 68 | Lag: the receipt shows at most 5 launcher connections held (4 polls, 1 events) and a longest launcher wait of 659 ms. The build plan's rule was to move the launcher's always-on streams to one connection if a request stalled over 500 ms during a Hub run. That rule is now met. Ty reports the lag is more noticeable than before. Nothing in the receipt measures the screen itself freezing, so whether one connection cures the lag he feels is not known. | Mac (receipt, Ty) |
| 69 | Mini TAI shows "Simulation · completed" and "Stop simulation" while she is doing real work. The text is left over from the first Hands build. Ty wants that spot kept and used to relay what she is actually doing. | Mac (Ty) |
| 70 | TAI › Apple Cloud: two switches drawn in two different styles ("Apple Cloud", and "Let TAI use Apple's private cloud when he needs to"). The first means available on "think harder"; the second means she may reach for it herself. Ty reads them as redundant. One three-way control would cover it: Off, When I say "think harder", When she decides. The text also says "he" and "himself". | Mac (Ty) + planner suggestion |
| 71 | Mini TAI keeps showing a "1" badge after the job was accepted and complete. What the badge counts, and why it did not clear, has not been traced in code. | Mac (Ty); untraced |

## 4. Proposed split

**v6.8.8 Gate 0 (small, cosmetic or truth):** items 11, 14, 18, 19, 20, 31, 32, 33, 37, 51, 52, and the small limits 25, 43, 44, 45, 48 if there is room.

**The later self-build design pass:** items 10, 12, 13, 15, 16, 17, 22, 23, 24, 26, and everything in 2.4, worked from the questions in 2.6.

**Not scheduled, known:** items 29 and 30 (GitHub #53), 34, 58, 59.

Ty has not agreed this split. It is a starting point.

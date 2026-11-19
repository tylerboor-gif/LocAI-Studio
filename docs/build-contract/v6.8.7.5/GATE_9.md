# v6.8.7.5 Gate 9 - report (files on a job, the Roundtable brief, second opinion, saved procedures)

**Verdict: Gate 9 is built and verified on Linux only. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance. Start tip `d518d89` / `e5495f01`. Gate 9 commits: `24d532f4` (files on a job, the Roundtable writes the brief, second opinion, saved procedures), `e3ea41fb` (tests, and a settled job keeps its procedure record), plus the registration and documents commit that carries this file. A new job can now take text files, the Roundtable can write the brief for the Hub, a plan that waits for Go can get a second opinion, and an accepted job can be saved as a procedure.**

## What changed

**Item 1 - files on a job.** Before, a new job could only get files by binding a Project in Job settings. Now "What do you want?" (Hub › ＋ New job) and the thread's reply box (Job tab and Crew room, not the small peek) have "Attach files…" and accept dropped files.
- Limits: text files only (txt, md, csv, json, html, code and similar, from a fixed list of extensions; content with a NUL byte is refused as binary), 256 KB a file, 8 files and 1 MB in all per job. A refused file is named with the reason.
- Box files are held on this Mac. The crew cannot list or read them. The Lead's planning turn is told only how many files there are and their total size, never a name or content.
- The plan check gains a line "The crew may read the file(s) you attached. Nothing is sent until you press Go" listing name, type, size and "held on this Mac". It never fails the check and appears only when there is something to list.
- Go releases the held files into the job's input files (the same immutable copies a Roundtable hand-off makes; workers use list_files and read_file). Stop pressed during that short hand-over starts nothing.
- In the thread: before Go a file is held ("Attach to the job · held until Go"). After Go the press itself is the say-so and the crew may read it at once ("Attach · the crew may read it now"). Attaching to a settled job is refused with the reason. A thread attachment does not change the brief the plan was made from. Each attachment is a line in the conversation.

**Item 2 - the Roundtable writes the brief.** Roundtable › a room › Files › ⬢ Send to Hub now opens the sheet with "Brief for the Hub" filled in: What do you want? (the ask), How will you know it is right? (acceptance lines), Open questions for the Lead (the room's dissent lines plus anything typed as unresolved).
- A script reads it, no model call: the chair's stated "ASK:" and "ACCEPTANCE:" block when it wrote one (a chair whose verdicts include READY_FOR_HUB is now asked to write it), else the chair's verdict turn with its checklist items, else the session's last reply. Every line is editable.
- A READY_FOR_HUB verdict line shows "Send to Hub as a brief", which opens the same sheet.
- "Start in the Hub" starts the job through `hubCommands.start`, the same as the one box. The open questions go on the brief and into the goal; picked room files travel as job files held until Go (within the limits).
- The old "Open Hub draft" (hand set-up with the structured hand-off) stays as the secondary button. Send to Hub is now enabled when a session has a reply even with no saved files.

**Item 3 - second opinion.** Under a plan that waits for Go, on the Job tab: "Second opinion (optional)" with chips (no dropdown) of each connected provider's default text model, models not already on the crew first, and "Ask for a second opinion · est $X". The estimate is on the button before it runs.
- The seat reads the brief, the plan (tasks, details, success criteria) and the plan check. It has no tools, cannot write, and returns concerns as JSON. They land in the conversation as "Second opinion · <model> · advice, not a change to the plan".
- It never blocks Go, never edits the plan (the plan's fingerprint is unchanged; tested), Stop ends it, and its spend is its own seat ("second-opinion" in the spend by role) under the job's ceiling.
- Each run is recorded on the job (model, plan fingerprint, estimate, state, concerns, cost), and `secondOpinionRan(job)` says whether one finished with advice, for the Governor lens's with/without comparison. The lens itself was not changed in this gate.
- Offered before Go only. It is not a preset; any connected model is just a chip.

**Item 4 - saved procedures.** After Ty accepts a job, the Job tab shows "Save how this was done". It drafts a SKILL.md in the open Agent Skills format: front matter with name (lower-case letters, digits, single hyphens, up to 64 characters) and description (up to 1024 characters), then When to use, Steps (each task, who did it, its detail), How it was proven, and Pitfalls the repairs revealed (attempts that did not stand, repairs queued, results sent back, the Lead review's defects).
- Drafted by a script from the job record: free, no model call. Shown in an editable box. "Keep this procedure" validates and saves it; "Discard" throws it away; nothing is kept until Keep. Stored on this Mac only.
- Delete: Hub › ＋ New job › under the box "Saved procedures: … · Manage" › Delete beside its name › Delete "<name>" (also from the card's "Saved procedures" button).
- A later job started from the box (or a Roundtable brief) carries the saved procedures' names and descriptions only in its brief (at most 20, descriptions cut to 240 characters). The Lead sees them when it plans and, if one matches, names it. At Go the full SKILL.md becomes a job input file `procedures/<name>/SKILL.md`, the conversation says so, and the plan check lists it under what the crew may read.
- Ticket jobs and jobs set up by hand are not offered procedures.
- `hub.ts`: 'procedure' joined the settled-job history list because saving happens on an accepted, settled job. It changes no task, evidence or spend.

## Where the code lives

- New logic: `src/utils/hubJobFiles.ts` (limits, holding, release), `src/utils/hubJobExtras.ts` (types and the Gate 9 conversation lines; no runtime import of `hub.ts`), `src/utils/hubSecondOpinion.ts`, `src/utils/hubProcedures.ts`.
- New screens: `src/components/HubAttach.tsx`, `HubSecondOpinion.tsx`, `HubProcedures.tsx`, `RoundtableBrief.tsx`; `src/styles/87-hub-files-advice.css`.
- Hooks only: `hub.ts` (three optional job fields: attachments, secondOpinions, procedure; 'procedure' in the settled-job history list), `hubCommands.ts` (start takes files and open questions; go releases held files and loads the chosen procedure; stop ends a second opinion and the hand-over; new commands attach, removeAttachment, secondOpinionCost, secondOpinion, draftProcedure, keepProcedure, discardProcedure), `hubThread.ts` (entry kinds files, opinion, procedure), `hubPlanCheck.ts` (the reads line), `hubBrief.ts` (attached, procedures and open fields; the brief-job request bus), `HubSayIt.tsx` (the box only; the plan reply is untouched), `HubThreadView.tsx`, `HubWorkspace.tsx`, `RoundtableWorkspace.tsx`, `roundtable.ts`, `App.tsx`, `instructions/registry.ts`, `index.css` (one import).
- The planning path in `hub.ts` (`planJob`, `planRequestFor`) and the Team sheet were not edited. The Lead sees the new lines through the existing brief block.

## Tests

New, registered in `src/utils/bench/suites.ts` (`V6875_REGRESSIONS`, path lines only):

- `tests/hub-execution/v6875-gate9.ts`, 9 proofs: `v6875.gate9.box_files_held_until_go_listed_by_the_plan_check`, `size_and_type_limits`, `binary_content_refused_on_read`, `thread_attach_before_and_after_go`, `stop_during_go_handover_starts_nothing`, `second_opinion_is_advice_with_its_estimate_first`, `second_opinion_never_blocks_go_and_stop_ends_it`, `save_how_this_was_done_then_a_later_lead_loads_it`, `roundtable_brief_starts_through_hubcommands_start`.
- `tests/mounted-ui/v6875-gate9.tsx`, 1 proof: `v6875.gate9.attach_and_drop_in_the_box_and_the_thread`.
- `tests/surface-parity/v6875-roundtable-brief.tsx`, 2 proofs: `v6875.gate9.brief_from_the_agreed_outcome_with_dissent_as_open_questions`, `v6875.gate9.send_to_hub_writes_the_brief_and_starts_it`.
- `scripts/quick-lane-data.json` and `docs/TEST_DISPOSITION.md` have no per-file entries for the earlier v6875 gate tests, so none were added.

## Test results (Linux)

Linux container only, planned against `origin/main`. No sandbox CI run exists for these commits (not pushed).

- Quick lane: **ESCALATED, milestone run required** (UNCOVERED, UNCOVERED, UNCOVERED, E1, E4). Not a pass, not a failure. 225 changed files; 25 always-on; 219 change-impact selected; E4: 1360 s over the 240 s budget, so 219 protected tests ran and 237 were deferred (the three new test files were among those deferred and were run alone instead). The three UNCOVERED files are scripts from earlier gates (`scripts/heal/remote-verify/verify.mjs`, `scripts/hub/plan-check.mjs`, `scripts/hub/planCheckEntry.ts`); E1 is `suites.ts` against `origin/main` (the whole branch's registrations).
- Everything that ran passed. No file failed. The only FAIL lines are three Swift tests reported "NOT RUN (needs macOS)" (`tai-senses`, `v686-mic`), which is expected on Linux.
- The three new tests, each alone: `v6875-gate9.ts` 9 of 9 pass, mounted `v6875-gate9.tsx` 1 of 1 pass, `v6875-roundtable-brief.tsx` 2 of 2 pass.
- `node scripts/check-design-rules.mjs`: PASS. `npm run check:artifacts`: OK (2452 tracked files).

## Not verified

- Nothing was run on Ty's Mac.
- No real provider call: second opinion and planning ran against scripted transports.
- Real drag and drop from Finder into the app window (the mounted test calls the drop handler with files).
- The real file-picker dialog.
- Light and dark look of the new controls.
- Whether the Lead actually picks a matching procedure in a live plan.
- The Governor lens does not yet show with/without second opinion (only the record exists).

## Questions for Ty (Gate 9)

- (G9a) Before Go, the Lead is told only how many files are attached and their total size, never their names. Should it see the names (still no content)?
- (G9b) After Go, attaching in the thread lets the crew read the file at once (that press is the say-so). Keep, or always hold until a fresh Go?
- (G9c) A held file attached in the thread cannot yet be removed from the screen (the command exists; there is no button). Add a Remove button?
- (G9d) "Save how this was done" is drafted by a script from the job's record (free). Add an optional paid "Ask the Lead to polish it"?
- (G9e) Saved procedures are offered only to jobs started from the box or a Roundtable brief, not to ticket jobs or jobs set up by hand. Keep?
- (G9f) The second-opinion chips are each connected provider's default model only. Enough, or offer every model?
- (G9g) The Roundtable sheet keeps the old "Open Hub draft" (hand set-up) beside "Start in the Hub". Keep or remove?

## Owner check

```
Owner check (Gate 9) · no spend · about 5 minutes
1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI.
2. Hub › ＋ New job › "What do you want?" › Attach files… › choose one small text file (.txt, .md or .csv, under 256 KB). It is listed under the box with its size; the line beside the button states the limits. Drag a second text file onto the box: it joins the list. Press Remove beside it. Press Cancel. Nothing was created and nothing was sent.
3. Hub › the job list › a job whose plan is waiting for Go › Job tab › the reply box at the bottom of the conversation › Attach files… › choose a harmless one-line text file › Attach to the job · held until Go. The conversation shows "You attached <file>", and the plan check in the plan reply shows "The crew may read the file you attached. Nothing is sent until you press Go." with its name, type and size. Do not press Go.
   If no job is waiting for Go, seeing the plan check needs a new plan, which is a paid Lead turn (Hub › ＋ New job › type an ask › Attach files… › Start · plan est $…; the button shows the estimate). Skip it if you want no spend.
4. Roundtable › a room whose last session has finished replies › Files (the tab beside Panel and Notes) › ⬢ Send to Hub. The sheet shows "Brief for the Hub" with What do you want?, How will you know it is right? and Open questions for the Lead filled in from the discussion. If the room's verdict line reads READY_FOR_HUB, it also has "Send to Hub as a brief", which opens the same sheet. Press Cancel: "Start in the Hub" would begin a paid planning turn.
```

Step 3 uses the thread's Attach because the plan check only exists once a plan does, and making a plan is a paid Lead turn; the box's Attach and the plan check listing a box file are proven together in `tests/mounted-ui/v6875-gate9.tsx`.

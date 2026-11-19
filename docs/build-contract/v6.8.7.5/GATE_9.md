# v6.8.7.5 Gate 9 - report (files on a job, the Roundtable brief, second opinion, saved procedures)

**Verdict: Gate 9 is built and verified on Linux only. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance. Start tip `d518d89` / `e5495f01`. Gate 9 follow-up: `b4e20245` plus the documents commit after it (see "Follow-up (Ty's answers, 2026-11-19)" below). Gate 9 commits: `24d532f4` (files on a job, the Roundtable writes the brief, second opinion, saved procedures), `e3ea41fb` (tests, and a settled job keeps its procedure record), plus the registration and documents commit that carries this file. A new job can now take text files, the Roundtable can write the brief for the Hub, a plan that waits for Go can get a second opinion, and an accepted job can be saved as a procedure.**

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

## Questions for Ty (Gate 9) - all answered, see the follow-up

- (G9a) Before Go, the Lead is told only how many files are attached and their total size, never their names. Should it see the names (still no content)? **Answered by Ty (2026-11-19): Yes: the Lead sees attached file names, never content, before Go.**
- (G9b) After Go, attaching in the thread lets the crew read the file at once (that press is the say-so). Keep, or always hold until a fresh Go? **Answered by Ty (2026-11-19): Keep: a file attached in the conversation after Go is readable at once.**
- (G9c) A held file attached in the thread cannot yet be removed from the screen (the command exists; there is no button). Add a Remove button? **Answered by Ty (2026-11-19): Yes: a Remove button for a held file.**
- (G9d) "Save how this was done" is drafted by a script from the job's record (free). Add an optional paid "Ask the Lead to polish it"? **Answered by Ty (2026-11-19): No paid polish.**
- (G9e) Saved procedures are offered only to jobs started from the box or a Roundtable brief, not to ticket jobs or jobs set up by hand. Keep? **Answered by Ty (2026-11-19): Offer "Save how this was done" on ticket jobs as well.**
- (G9f) The second-opinion chips are each connected provider's default model only. Enough, or offer every model? **Answered by Ty (2026-11-19): Keep the default-model chips.**
- (G9g) The Roundtable sheet keeps the old "Open Hub draft" (hand set-up) beside "Start in the Hub". Keep or remove? **Answered by Ty (2026-11-19): Remove "Open Hub draft" from the Roundtable sheet.**

## Owner check

(Replaced by the follow-up check below.)

```
Owner check (Gate 9) · no spend · about 6 minutes
1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI.
2. Hub › ＋ New job › "What do you want?" › Attach files… › choose your resume as a PDF or a Word (.docx) file. It is listed under the box with its size; the line beside the button states the limits. Drag a small text file onto the box: it joins the list. Press Remove beside it. Then Attach files… › choose a picture (.png or .jpg): it is refused by name with the reason. Press Cancel. Nothing was created and nothing was sent.
3. Hub › the job list › a job whose plan is waiting for Go › Job tab › the reply box at the bottom of the conversation › Attach files… › choose a harmless one-line text file › Attach to the job · held until Go. The conversation shows "You attached <file>", and the plan check in the plan reply shows "The crew may read the file you attached. Its contents stay on this Mac until you press Go." with its name, type and size. Then, in the same reply box, under "Held on this Mac until you press Go:", press Remove beside the file: it leaves the list and the plan check. Do not press Go.
   If no job is waiting for Go, seeing the plan check needs a new plan, which is a paid Lead turn (Hub › ＋ New job › type an ask › Attach files… › Start · plan est $…; the button shows the estimate). Skip it if you want no spend.
4. Roundtable › a room whose last session has finished replies › Files (the tab beside Panel and Notes) › ⬢ Send to Hub. The sheet shows "Brief for the Hub" with What do you want?, How will you know it is right? and Open questions for the Lead filled in from the discussion, and "Open Hub draft" is gone. If the room's verdict line reads READY_FOR_HUB, it also has "Send to Hub as a brief", which opens the same sheet. Press Cancel: "Start in the Hub" would begin a paid planning turn.
```

Step 3 uses the thread's Attach because the plan check only exists once a plan does, and making a plan is a paid Lead turn; the box's Attach and the plan check listing a box file are proven together in `tests/mounted-ui/v6875-gate9.tsx`.

## Follow-up (Ty's answers, 2026-11-19)

**Verdict: built and verified on Linux only. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance.** Code and tests: `b4e20245` (on top of `195273ee`). This documents commit carries the three documents. Not pushed by this close-out; the builder pushes.

**Ty's answers.** (a) Yes, the Lead sees attached file names, never content, before Go. (b) Keep: a file attached in the conversation after Go is readable at once. (c) Yes, a Remove button for a held file. (d) No paid polish. (e) Offer "Save how this was done" on ticket jobs as well. (f) Keep the default-model chips. (g) Remove "Open Hub draft" from the Roundtable sheet.

**PDF and Word attachments.** How LocAI already handled them: Projects turns a dropped PDF or Word (.docx) file into text on the Mac - `documentSources.parsePdf` (pdf.js, bundled, no network, page limit) and `parseDocx` (only the document's text parts unzipped locally) - keeps the original bytes, and models read the extracted text (`projectChat.extractFiles`; the Knowing shelf uses the same two extractors). Nothing passes the file itself to a model. Attachments now reuse those same two extractors; no second reader was added (`src/utils/hubJobFiles.ts` `readAttachments` / `readDocument`, loaded on demand).
- A PDF or Word file becomes two job files at Go: its text "<name>.txt" (every worker reads it with read_file) and the original "<name>" (base64, correct MIME type) for a worker that runs code, for example to write an updated resume. Before Go it is still held on the Mac.
- A file that cannot be read is refused by name with the reason, worded as Projects words it: "could not be read as a PDF: ..." / "could not be read as a Word document: ..."; "has no text LocAI can read. It may be a scanned PDF; reading scanned pages is not included."; an older .doc: "Save it as .docx or PDF and attach that."; over the page or size limit.
- New limits (`ATTACH_LIMITS`): text files 256 KB each; PDF and Word files up to 10 MB and 300 pages each, at most 1 MB of extracted text; 8 files and 20 MB in all per job (was 1 MB). On screen: "Text files (txt, md, csv, json, html, code and similar) up to 256 KB each; PDF and Word (.docx) files up to 10.0 MB and 300 pages each. 8 files and 20.0 MB in all."
- Room files that are PDFs or Word files are already text in a Roundtable, so they travel as "<name>.txt".

**(a) Names to the Lead.** The Lead's planning turn now gets each file's name, type and size (and for a PDF or Word file the .txt name to read), never content. Copy changed from "nothing is sent anywhere until Go" to "the Lead sees their names; their contents stay on this Mac until you press Go". The plan check line reads "... Its/Their contents stay on this Mac until you press Go" and each detail says, for example, "resume.docx · Word · 34 KB · the crew reads its text as resume.docx.txt · held on this Mac".

**(c) Remove.** The thread's reply box lists held files with Remove (`data-held-remove`). A file the crew may already read is not listed and cannot be taken back. A removed file is never released at Go. Removing a box file after planning does not rewrite the brief the plan was made from (its name stays in the goal); the plan check stops listing it.

**(e) Ticket jobs.** A ticket job ends in a draft pull request reviewed in GitHub, and the Hub never records it accepted. So "Save how this was done" is offered once a ticket job's draft pull request exists. A failed remote check on a ticket job is listed as a pitfall in the draft.

**(g) Open Hub draft removed.** It is gone from the Roundtable's Send to Hub sheet, with its two fields (agreed outcome, dissent for the old hand-off) and the dead App path (`sendRoundtableToHub`, the `onSendToHub` prop). The sheet's only start is "Start in the Hub". To keep the protected promise in `tests/surface-parity/locai-source-surfaces.tsx` (Privacy, Keep: "Send to Hub takes the REAL refs behind the latest answers"), "Start in the Hub" now carries the room's real source evidence behind its latest answers as the job's structured Roundtable hand-off (`roundtableHandoff`, which the Lead's planning turn already renders). That test failed after the removal and passes again with no change to the test.

**Test helper and proofs.** New helper `tests/support/documents.ts` (not a test): builds a real one-page PDF and a real .docx in memory and runs the real pdf.js in Node through the existing test seam `documentSources.setPdfModuleForTests` (Node has no DOMMatrix and cannot load the bundled worker URL, so the helper supplies a minimal DOMMatrix and the worker file on disk; extraction itself is pdf.js's).
- `tests/hub-execution/v6875-gate9.ts`: `v6875.gate9.pdf_and_docx_read_by_the_projects_extractors` (a PDF and a .docx read to text plus original; a scanned PDF, a broken .docx and an old .doc refused by name; names but no content reach the Lead; job files at Go are the .txt and the unchanged original), `v6875.gate9.a_held_file_can_be_removed`; the procedures proof also covers a ticket job with a draft PR; the Roundtable proof covers the hand-off evidence.
- `tests/mounted-ui/v6875-gate9.tsx`: a .docx dropped in the box, names in the plan prompt, the Remove button.
- `tests/surface-parity/v6875-roundtable-brief.tsx`: no "Open Hub draft"; evidence travels.

**Test results (Linux, on `b4e20245`).** No sandbox CI exists for it (not pushed).
- Quick lane: **ESCALATED, milestone run required** (UNCOVERED, UNCOVERED, UNCOVERED, E1, E4). Not a pass, not a failure. 227 changed files; 25 always-on; 219 change-impact; E4: 1360 s over the 240 s budget, 219 protected tests ran, 237 deferred. Everything that ran passed. The only FAIL lines are Swift tests reported "NOT RUN (needs macOS)" (`tai-senses`, `v686-mic`), expected on Linux. The three UNCOVERED files are the same older scripts as before (`scripts/heal/remote-verify/verify.mjs`, `scripts/hub/plan-check.mjs`, `scripts/hub/planCheckEntry.ts`).
- Alone, each exit 0: `hub-execution v6875-gate9` (11 proofs), `mounted-ui v6875-gate9` (1), `surface-parity v6875-roundtable-brief` (2), `surface-parity locai-source-surfaces` (8), `storage-integrity v6865-document-integrity` (7).
- `node scripts/check-design-rules.mjs`: PASS. `npm run check:artifacts`: OK (2454 tracked files).

**Not verified on Linux.** A real PDF or Word file from Ty's Mac in the app's web view (pdf.js runs there with its bundled worker); large or scanned files; a worker actually producing an updated .docx from the original. Everything in the earlier "Not verified" list still stands.

**Owner check (replaces the one above).**

```
Owner check (Gate 9) · no spend · about 6 minutes
1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI.
2. Hub › ＋ New job › "What do you want?" › Attach files… › choose your resume as a PDF or a Word (.docx) file. It is listed under the box with its size; the line beside the button states the limits. Drag a small text file onto the box: it joins the list. Press Remove beside it. Then Attach files… › choose a picture (.png or .jpg): it is refused by name with the reason. Press Cancel. Nothing was created and nothing was sent.
3. Hub › the job list › a job whose plan is waiting for Go › Job tab › the reply box at the bottom of the conversation › Attach files… › choose a harmless one-line text file › Attach to the job · held until Go. The conversation shows "You attached <file>", and the plan check in the plan reply shows "The crew may read the file you attached. Its contents stay on this Mac until you press Go." with its name, type and size. Then, in the same reply box, under "Held on this Mac until you press Go:", press Remove beside the file: it leaves the list and the plan check. Do not press Go.
   If no job is waiting for Go, seeing the plan check needs a new plan, which is a paid Lead turn (Hub › ＋ New job › type an ask › Attach files… › Start · plan est $…; the button shows the estimate). Skip it if you want no spend.
4. Roundtable › a room whose last session has finished replies › Files (the tab beside Panel and Notes) › ⬢ Send to Hub. The sheet shows "Brief for the Hub" with What do you want?, How will you know it is right? and Open questions for the Lead filled in from the discussion, and "Open Hub draft" is gone. If the room's verdict line reads READY_FOR_HUB, it also has "Send to Hub as a brief", which opens the same sheet. Press Cancel: "Start in the Hub" would begin a paid planning turn.
```

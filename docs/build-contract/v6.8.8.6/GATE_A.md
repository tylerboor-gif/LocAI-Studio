# Gate A (session 2): Today and her records tell the truth

Kickoff: [SESSION_2](SESSION_2.md), section "Gate A" (plan items A1 to A9). Branch `claude/exciting-lovelace-bouhrn`. Commit `52bb99ad`, pushed with `[skip ci]`.

**Nothing in this gate has run on the CI Mac yet.** The session's last push runs it. Everything below was run in the container only. The Swift change (`MailModule.swift`) was not compiled: no Swift on Linux.

Cost for Ty: $0; 0 private-cloud calls.

Tests for the gate:
- `tests/live-session/v6886-s2-gate-a-standing.ts` (15 proves, ids `v6886.s2a.a1_…` to `a8_…`): A1 to A4 and A8's pure part.
- `tests/mounted-ui/v6886-s2-today.tsx` (5 proves): A8 on the mounted page.
- `tests/live-session/v6886-s2-gate-a-claims.ts` (5): A5.
- `tests/live-session/v6886-s2-gate-a-records.ts` (3): A6.
- `tests/live-session/v6886-s2-gate-a-proposals.ts` (5): A7.
- `scripts/tai-standing/claims.test.mjs` (5) and `scripts/tai-standing/standing.test.mjs` (8 new).

Rewritten tests are in `docs/TEST_DISPOSITION.md`, section "v6.8.8.6 session 2, Gate A".

## A1: real outcomes

**Wrong.** A loop closed as done whenever its job was no longer open. A failed or cancelled job read as done, and a job the board had lost read as done too.

**Changed.**
- `src/utils/tai/standing/client.ts`: an `OpenLoop` has `state` open or closed, `outcome` done, failed, cancelled or unknown, and `closedBy` ty or tia.
- `src/utils/tai/standing/board.ts` `updateLoops`: a job loop closes with the job's real outcome. A job missing from the page's board is closed "unknown" only once the job history was read (`jobsList`, limit 200, in `live.ts`).
- Words (`board.ts:114`, `LOOP_OUTCOME_WORD`): Done, Failed, Cancelled, "Ended, outcome not recorded".
- `scripts/tai-standing/state.mjs` `sanitizeLoop` checks the new fields.

**The spoken paths I found.**
- The speak-up that offers to close a loop (`speakUp` suggestions): offered for open loops only.
- The job-finished speak-up in `src/utils/tai/standing/live.ts`: done jobs only.
- `src/utils/tai/jobs/conversation.ts` `deliveryLine`: a failed job says "I couldn't finish it". Already read the job's own state.
- `src/utils/tai/controls/taiHub.ts` `reportOn` and `hubFactLine`: read the Hub job's own state.
- `src/utils/tai/delivery/waiting.ts` `waitingLine`: it says what is waiting from the pill label.
- The since-last-time line that she speaks with Chatty (`board.ts`, around line 181): it now says failed and cancelled jobs ("N jobs failed."). A job Ty cancelled with Stop or never-mind is not counted.
- The handover note's `openLoops` seam (`src/utils/tai/memory/handoverNote.ts:69`): it is never wired and defaults to `[]`. Left as it is.

**Difference from the builder's list.** Gate A did not touch `conversation.ts`, `taiHub.ts` or `waiting.ts`. They already read a job's real state, so they were checked and left alone.

**Proof.** `a1_failed_and_cancelled_jobs_close_with_their_outcome`, `a1_a_job_the_board_lost_is_unknown_only_once_history_was_read`, `a1_ty_closing_a_loop_is_done_by_ty`, `a3_the_beat_reads_the_job_history_and_says_failed_jobs`. Old fault: failed and cancelled read done. Fix: each reads as itself.

## A2: closed stays closed

**Wrong.** A commitment noticed in Ty's words was added when its id was absent. Closed loops were dropped after 7 days, the memory was still there, and it came back as open.

**Changed.** `board.ts` and `scripts/tai-standing/state.mjs` `mergeLoops`: a closed loop is kept while its source exists, or within `DONE_KEEP_MS` (7 days, `board.ts:17`). The launcher never reopens a closed loop. A commitment Ty makes again is a new memory, so a new loop.

**Proof.** `a2_a_closed_noticed_loop_stays_closed_while_its_memory_exists`, `a2_noticed_unreadable_adds_nothing_and_drops_nothing`.

## A3: a failed or stale read never replaces the list

**Wrong.** `beat.ts` turned a failed read into null, built the loops from `state?.loops ?? []`, and patched the whole list. The launcher replaced loops outright.

**Changed.**
- `src/utils/tai/standing/beat.ts`: a failed state read patches no loops. The beat sends only the loops that changed, plus `dropLoops` (closed ones only).
- `scripts/tai-standing/state.mjs` `mergeLoops`: the launcher merges by id. Ty's close (`closedBy` 'ty') wins over a later write from any page. A known outcome replaces 'unknown'. `LOOPS_MAX` is 300; past it the oldest closed loops go first. The body is capped at 8192 bytes.
- `acceptSuggestion` and Today's Done send only that one loop.

**Proof.** `a3_a_failed_state_read_patches_no_loops`, `a3_two_windows_cannot_reopen_a_closed_loop`, `a3_tys_close_wins_over_a_later_tia_close_or_open`; and the 8 new `standing.test.mjs` cases.

## A4: Mail says "at least N"

**Wrong.** The read asked for ten messages and the beat counted what came back as the exact number, then moved the marker to the newest.

**Changed.**
- `scripts/tai-native/Senses/MailModule.swift`: `list` takes `sinceByAccount` ("acct:id@iso,…", up to 20 accounts). Rows carry `inRange` and `newest`. The unread window is `MAIL_UNREAD_WINDOW` 60 (`MailModule.swift:48`).
- `src/utils/tai/senses/readers.ts` and `live.ts` `mailSince`: send the markers. `board.ts` `mailCountOf` counts per account.
- Markers (`mailMarkers`) move only as far as fully read. A failed account keeps its marker. An account whose window ran out moves its marker to the newest it read, and the line says "At least N". The global `mailMarker` moves only on a complete read.
- `MAIL_COUNT_LINE` in `state.mjs` is now `/^(?:At least )?\d{1,4} new emails? since …/`. It accepts the new wording only. "From Sam" is still refused. Containment is unchanged: counts and a date only.
- The Linux fixture twin (`scripts/tai-native/fixture-senses.mjs`) mirrors it.

**Proof.** `a4_twelve_in_range_counts_twelve_not_the_ten_returned`, `a4_window_exhausted_and_older_reads_say_at_least`, `a4_a_failed_account_keeps_its_marker_and_makes_it_at_least`, `a4_the_beat_sends_markers_and_writes_the_at_least_note`, `a4_fixture_twin_mail_list_counts_per_account_since_its_marker`. `scripts/probe/onit-b.test.mjs` checks "At least 11 new emails since …" matches and "At least 3 new emails from Sam since …" does not.

## A5: one launcher claim per action that changes something

**Already covered before** (mapped at 0f9c92b5): the same browser's tabs (localStorage records), a stable action id, and an outcome-less record read as uncertain. **New:** another browser, cleared storage, and a race between two windows.

**Changed.**
- `scripts/tai-standing/claims.mjs`: the claims file `action-claims.json` (mode 600). `CLAIM_HELD_MS` is 10 minutes. A claim reads as its outcome if it has one, else "in progress" (same boot, under 10 minutes), else "uncertain".
- Routes in `scripts/tai-standing/service.mjs`: `POST /launcher/tai/standing/claim`, `POST …/claim/finish`, `GET …/claim?id=`.
- `src/utils/tai/capabilities/actionClaims.ts`: the page's side.
- `src/utils/tai/capabilities/dispatch.ts`: after approval and before `beginAction`, the dispatcher claims the id. An existing claim gives 'duplicate'. A launcher that does not answer gives 'refused'. The outcome finishes the claim. Registered by `TaiAppHost` only. With no transport the browser records alone, as before.
- A claim with no outcome after a restart reads uncertain and is never run again by itself.

**Session 5's booking.** It calls ``dispatchCapability({ id, actionId: `booking:<errand id>:<step>`, … })``. Each booking step then has one stable id and one claim, across windows and restarts. The header of `actionClaims.ts` says the same.

**Proof.** `second_window_same_action_does_not_execute`, `an_unfinished_claim_reads_uncertain_and_is_never_run_again`, `a_launcher_that_does_not_answer_refuses_the_action`, `outcome_is_finished_at_the_launcher`, `no_transport_keeps_the_browser_record_alone`; `claims.test.mjs`.

## A6: "Did you save yesterday's notes?"

**Wrong.** The recall pack did not carry the action records, so an unfinished or uncertain action could be answered as if it were done.

**Changed.**
- `src/utils/tai/memory/withMemory.ts` `recordedActionLines` (`ACTION_RECORD_DAYS` 7): uncertain and outcome-less records always; finished ones only if they share a word of 4 or more letters with the question; at most 4. Line form: "Action record: <title> (<day>; params). <reading>". `recallFor` returns a pack even with no memory hits.
- `src/utils/tai/memory/packer.ts`: `RECORDS_HEADER` (full and compact) says an unknown outcome means uncertain, never done.
- The same lines go to Apple's on-device model (compact) and the deep seat (full).
- Limit: only this browser's records are used. Other browsers' launcher claims are not (A5 holds those).

**Proof.** `an_uncertain_record_reaches_the_pack`, `finished_records_only_when_the_question_names_them`, `both_brains_get_the_same_line_even_with_no_memory_hits`.

## A7: one open proposal per subject

**Wrong.** Ids carried issue lists or commit ids, so one subject could appear twice. The cap of five counted only open ones.

**Changed.**
- `src/utils/tai/analyst/finding.ts`: `about`, `aboutOf`, `holdsPlace` (open or snoozed). `openProposals` dedupes by subject. `MAX_OPEN_PROPOSALS` is 5 and counts snoozed ones.
- `src/utils/tai/analyst/store.ts` `writeFinding`: refuses a finding for a subject that has one open or snoozed.
- `src/utils/tai/analyst/cleanup.ts` subjects: addressed gives `issue:#N`; duplicate gives `duplicate:<normalised title>`; unlabelled and stale use the code itself (one of each at a time); a job gives `job:<id>`.

**Proof.** `one_proposal_per_issue_across_commits`, `open_proposals_dedupes_legacy_same_subject`, `a_snoozed_proposal_still_holds_its_place`, `cleanup_findings_name_their_subject`.

## A8: the Today page

`src/components/TaiToday.tsx`:
- "Still open": a closed loop shows its outcome as a Badge and a "Why it's here" DetailPill. Up to 3 show; the rest are under "All closed this week (N)".
- "Since last time" uses the time Ty last looked, kept by the launcher (`todaySeenAt`; the first time it is the start of today). At most 8 lines, then an "Everything since then" pill. A closed line says how it closed.
- Proposals and suggestions: why on demand (`proposalWhy`, `SUGGESTION_RULES`).

**Proof.** `a8_loop_why_and_since_looked_lines`; in `v6886-s2-today.tsx`: `today_closed_failed_loop_shows_its_outcome_badge`, `today_more_than_three_closed_open_in_a_pill_and_unknown_is_worded`, `today_opening_patches_todayseenat_and_the_first_read_is_kept`, `today_since_last_time_closed_after_the_seen_time_only`, `today_why_pill_opens_with_the_loop_why_text`, and the proposal-why case (`proposal_why_text_per_code`, in the proposals file).

**A change to say plainly.** Today's "Since last time" no longer shows a board note's own "why" line (for example "due in 8 minutes"). One assertion in `tests/mounted-ui/v6874-today.tsx` was dropped for it, and its row in TEST_DISPOSITION says so.

## A9: "TIA" everywhere he can see or hear it

Changed:
- `src/components/desklab/ReplicaLayer.tsx`: buttons "Ask TIA what this is" and "Ask TIA to read the label".
- `src/utils/tai/senses/deskLook.ts`: the sentence.
- `src/components/TaiShortcutsPanel.tsx`: the aria-label.
- `src/utils/tai/scribe/minutesDelivery.ts`: "TIA's Shortcuts panel".
- `appleBrain.ts`, `qwenResponder.ts`, `cloudLane.ts`: the model-saw labels, now "TIA · …".
- `src/utils/knowing/modelSaw.ts` `surfaceOf`: accepts tai or tia.
- `src/components/GeminiLiveProfileManager.tsx`: "TIA's Test Lab".
- `scripts/locai-tai-services.mjs`: the secret error says "TIA Live Session".
- `src/utils/tai/standing/live.ts`: the speak-up's say name is 'TIA'.
- `src/components/TaiAppHost.tsx`: stop reason 'TIA unavailable'.
- Also `declared.ts` and `scripts/probe/probes/onit-b-lib.mjs` (one line each).

Left alone on purpose:
- Names in Ty's own Shortcuts app: "TAI Save to Notes", "TAI Cloud", the "Ask TAI" shortcut, and the "TAI" Shortcuts folder.
- The "Hey TAI" wake phrase.
- Release notes, comments, identifiers.

## Questions for Ty

Each has the builder's default. Nothing waited on them.
- Q1 (A4): when a mail account has more unread than the read window (60) can see, the line says "At least N" and that account's marker jumps to the newest mail read. Otherwise every beat would count the same mail again. Default: as built.
- Q2 (A8): want the board note's "why" (for example "due in 8 minutes") back on Today's "Since last time" lines, as a pill? Default: not shown.

## Not proven

- Everything on Ty's Mac, including Today as he sees it.
- The Swift change to `MailModule.swift`, until the CI Mac's native build at the session's last push.
- A5 across two real browsers. The fixtures prove two windows and the race; they do not run two browsers.

## How it was checked

In the container: `npx tsc -b` clean; `node scripts/preflight.mjs` exits 0; every test listed at the top and every rewritten test passes. Swift-only subtests were NOT run: there is no `swiftc` on Linux. The quick lane was not run in the container. The CI Mac runs at the session's last push.

# v6.8.8.6 "Errand": session 2 kickoff, "truth and timing" (Ty, 2026-12-05)

Saved as written. The build's plan is [PLAN.md](PLAN.md) (locked by Ty, 2026-12-05). Ty's fill-in lines below were blank when the session started.

---

Continue LocAI v6.8.8.6 "Errand", session 2, "truth and timing". Work on the build's branch, claude/exciting-lovelace-bouhrn (session 1 is on it; Ty has it pulled). If this session gave you another branch, check that one out and push to it instead.

Read docs/HOUSE_RULES.md, RESUME.md, docs/LocAI_CODEMAP.md, docs/DESIGN_RULES.md, docs/build-contract/v6.8.8.6/PLAN.md and the "Questions for Ty" of GATE_0, GATE_R and GATE_V. Save this message as docs/build-contract/v6.8.8.6/SESSION_2.md and push it with the skip marker.

## From Ty (he fills these in)

notify-0 result: PASSED / FAILED, and the code it printed:

My comments on the rail, the big orb, Mini TIA and the working look:

Session 1's questions. The planner's defaults stand unless I write otherwise here: GATE_0 Q1 build the rule (Gate H item 2); Q2 as built; Q3 report only. GATE_R Q1 keep, Q2 keep. GATE_V Q1 to Q3 as built.

## How you work, all session

* You write code. Sonnet agents map code, write and run tests, register them, write the gate reports and read CI.
* Push at the end of every gate, with the skip marker. The session's last push carries none anywhere in its message: commit, run node scripts/preflight.mjs --runs-ci, then push, so the CI Mac runs once.
* Inside a gate: npx tsc -b, node scripts/preflight.mjs, and only the tests of the code that gate touched. Never the quick lane in the container.
* Never read src/utils/hub.ts or HubWorkspace.tsx whole. No word lists, no baked replies. Never merge, never dispatch the grid.
* Made-up data only. Nothing on Ty's Mac; the CI VM is the one exception.
* A test pinned to code you replace is retired or rewritten in the same gate (rule 19), with its row in docs/TEST_DISPOSITION.md.
* What Ty looks at uses the shared blocks already on that page: pills, toggles beside their labels, detail on demand. No carets, no checkboxes, no native dropdowns, no stray or orphaned text. If an item needs a new layout, stop that item and say so; the planner mocks it up first.
* The line numbers below were read at 0f9c92b5. If the code says otherwise, stop that item, say what you found in the gate report, and carry on. Questions for Ty go in the report with your default; do not wait on them.

## Gate H: carried from session 1 (small)

1. scripts/native-preflight.mjs prints "Native components ready (unchanged source/platform stamps reused)" whether or not it built anything. It says what it built.
2. The lane rule from GATE_0 Q1: a test that reaches a changed pure-data file only by naming its path as text (no import), and whose recorded time is over 5 s, is listed as "left to the grid" and not run. Import-reachable tests always run. Refresh the two stale recorded times GATE_0 names.
3. Each of Ty's comments above: fixed, or answered in GATE_H.md with the reason.

Push Gate H.

## Gate A: Today and her records tell the truth

**A1. Real outcomes.** src/utils/tai/standing/board.ts:27 closes a loop as done whenever its job is no longer open, so a failed or cancelled job reads as done. Line 38 marks a job the board no longer knows as done too. OpenLoop.state is only open or done (standing/client.ts; checked in scripts/tai-standing/state.mjs sanitizeLoop).

* A closed loop carries its outcome: done, failed, cancelled, or unknown (the job is gone and nobody recorded how it ended).
* Today shows it, and so does anything she says about what is open or finished. Find those spoken paths and list them.

**A2. Closed stays closed.** A commitment noticed in Ty's words is added when its id is absent (board.ts:33-36). Closed loops are dropped after seven days (:40, DONE_KEEP_MS), and the memory is still there, so it comes back as open.

* A closed source is remembered for as long as its source exists. A commitment he makes again is a new memory, so a new loop.

**A3. A failed or stale read never replaces the list.** standing/beat.ts turns a failed read into null (safe), builds the loops from state?.loops ?? [] and noticed ?? [], and patches the whole list. state.mjs patch replaces loops outright.

* A source that failed to read is left as it was for that beat.
* The launcher merges loops by id; it never swaps the list. Two windows cannot undo each other.
* A close Ty made wins over a later write from any page.
* "The job is no longer known" (board.ts:38) applies only once the job board has loaded.

**A4. Mail says "at least N".** The mail read asks for ten messages (src/utils/tai/senses/readers.ts:58, limit: 10); the beat counts what came back as the exact number (standing/live.ts, mailSince) and moves the marker to the newest one (beat.ts).

* The read reports, per account, whether it saw everything since the marker. When it did not, the line says "at least N".
* The marker moves only as far as what was fully read.
* Mail's containment does not change: counts and a date only. The board's rule for a mail line (MAIL_COUNT_LINE in state.mjs) accepts the new wording and nothing else.

**A5. One claim per action that changes something.** Map first and report what is already covered. Today the "already done" stop and the duplicate guard read the page's own records (src/utils/tai/capabilities/dispatch.ts:319, 393-397). Automation approvals already claim at the launcher (scripts/tai-store/triggers.mjs:345-354); that is the pattern.

* Before any capability that changes something runs, its action id is claimed at the launcher. A second window, or a retry after a restart, gets the first one's record and does not run.
* A claim with no recorded outcome after a restart is "uncertain". It is never run again by itself.
* Session 5's booking uses this claim. Say in GATE_A.md how it will call it.

**A6. "Did you save yesterday's notes?"** She answers from the action records (capabilities/actionRecords.ts, pendingActivity.ts, actionTruth.ts). An action that never finished, or whose outcome is uncertain, is reported as uncertain. The same fixture gives the same answer on Apple's on-device brain and on the deep seat.

**A7. Proposals.** One open proposal per subject: ids carry issue lists or commit ids today, so one subject can appear twice (src/utils/tai/analyst/finding.ts, cleanup.ts). The cap of five counts snoozed ones too (finding.ts:74, 98-100; analyst/store.ts:119 counts only open).

**A8. The Today page** (src/components/TaiToday.tsx).

* "Still open": each row shows its outcome once closed, and why it is on the list, opened on demand.
* "Since last time" says what changed since Ty last opened Today: what is new, what closed and how. The time he last looked is kept by the launcher.
* Proposals and suggestions: why each is there, on demand.

**A9. "TIA" everywhere he can see or hear it.** standing/live.ts:69 still passes the name TAI. Sweep what is shown or spoken; leave code names alone. List what you changed.

Done when: each item has a fixture test showing the old fault and the fix. Push Gate A.

## Gate B: she reaches him at the right time

**B1. The next deadline is scheduled when it is read.** The heartbeat beats every 15 minutes (standing/heartbeat.ts:9) and offers "starts in N minutes" only for events within ten minutes at a beat (beat.ts, DUE_SOON_MIN). An event 11 to 14 minutes away at one beat has started by the next.

* When the calendar is read, the next event's ten-minute mark is scheduled then. The same for a reminder with a time.
* Offered once per event. A changed or deleted event moves or cancels it.

**B2. Native notifications.**

* If notify-0 PASSED: scripts/tai-native/Senses/NotifyModule.swift posts fixed text today. It gains: post a given line now or at a time, with an id; cancel by id. B1's deadline is scheduled natively when the event is read, so it reaches him with the page closed. What goes to the browser notification today (standing/live.ts notify) goes to the native one. notificationText's rule holds: never Mail text. The speak-up setting and quiet hours decide, as now. The permission state shows in Readiness. Say whether clicking it can open Today.
* If notify-0 FAILED: build none of this. B1 schedules in the page only. Carry native notifications in RESUME with the code and what it means.

**B3. She can make a reminder.** RemindersModule.swift has requestAccess, lists and read only; capabilities/declared.ts:128 declares the read only. Copy the calendar's path: sense.calendar.create (declared.ts:113), senses/calendarDraft.ts, and its preview card.

* sense.reminders.create: an exact draft (title, list, due), the same preview card block, the write, then a read back by id. It uses A5's claim.
* Nothing is guessed: a missing title or an unclear time is asked for.

**B4. A minutes action item becomes a reminder.** src/utils/tai/scribe/minutes.ts grounds each action item's owner and date. On the minutes, each item offers "Make a reminder", which opens B3's preview. Never by itself.

**B5. The reminder bridge.** Today a reminder Ty set leads her next reply as host text (src/utils/tai/triggers/nextConversation.ts), marked on the turn so no model reads it back as conversation (src/utils/tai/hostText.ts).

* Ty's ruling: she acknowledges him, bridges in her own words, gives the reminder, then answers. The bridge comes from her brain, not a fixed line. The reminder's own text stays exact and stays marked.
* Check every history path named at the top of hostText.ts still reads a turn through modelTurn, and any path added since v6.8.8.2 (the cloud-safe history in sourcePolicy.ts, the private-cloud transport). List them with a yes or no.

**B6. A probe for session 4: recall-0.** A dry read at the launcher: no model call, counts only, nothing personal in the receipt. Over the last seven days of stored turn measures: turns that asked for recall; turns where recall gave up at its wait (QUERY_EMBED_WAIT_MS, scripts/tai-store/memory.mjs); turns where the language helper had unloaded; turns where the word gate returned nothing. If a count is not stored today, say so and start storing it.

Push Gate B.

## End of the session

Sonnet: run the touched tests, register the new ones (suites.ts, planIntent.ts, TEST_DISPOSITION.md), write GATE_H.md, GATE_A.md, GATE_B.md.

Rewrite RESUME.md and BUILD_STATE.md. Commit with no skip marker, run node scripts/preflight.mjs --runs-ci, push, and read the CI Mac's run. Fix what is yours; report what is not.

RESUME.md opens with Ty's steps, in order, each with its true minutes and private-cloud calls:

1. pull and restart (say whether npm install is needed);
2. memory-1, sleep-1, recall-0: session 4's "before";
3. make one reminder by asking her, and see it in Reminders;
4. see one notification (only if B2 was built);
5. what to look at on Today, as a short list. List nothing else. A probe with no changed code behind it does not belong unless it feeds the next session.

Stop. Session 3 is a new session.

## Not in this session

Conversation and voice (session 3), memory and sleep (session 4), the errand (sessions 5 and 6), and everything in v6.8.8.7.

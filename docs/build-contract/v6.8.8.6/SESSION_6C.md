LocAI v6.8.8.6 "Errand", session 6C kickoff, version 1 of 12-07 16:30: the close's corrective. Small on purpose. Repeat this line as the first line of your first reply.
Fresh Opus builder with Sonnet sub-agents. Branch claude/exciting-lovelace-bouhrn, tip 200fc2b (CI green on 8eb4d4d, run 47887163451; PR #125 is open). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.6/CLOSEOUT.md, GATE_C6B.md, GATE_E6B.md, docs/DESIGN_RULES.md, docs/reference/tia-design/today.dc.html and terms-card.dc.html. Save this document as docs/build-contract/v6.8.8.6/SESSION_6C.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.
How the session runs

* One gate, K, five items. One code push, with no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci` and the tests you wrote or edited. A Sonnet agent watches that run to green and fixes by cause if red. Paperwork after a green tip goes up with the skip marker.
* Ty's condition for this push (12-07): nothing that passed in run 47887163451 and is not touched by these changes is run again. Change no file outside the five items. Add no Swift change (so the native builds read "unchanged"). After the run, write in BUILD_STATE what the lane planned and how long it took.
* Rule 19: code you remove takes the tests pinned to it with it, in this push.
* No merge, no grid dispatch, no claim of acceptance on Ty's Mac.
* Scope honesty: your closing message and CLOSEOUT carry a row for K1 to K5: built as written / built differently (how, why) / not built (why). A missing row reads as not built.
* Questions for Ty: one table, each with the default taken, what it means in use, and a one-line scenario.
* Your closing message repeats Ty's steps in full, one list, every command in its own code block, with minutes and private-cloud calls per step. No step has Ty edit a file.

Standing limits

* No bolted-on patches (house rule 21). No word or phrase lists to read what Ty means. No baked replies. Nothing personal leaves the Mac without his say-so. Made-up data only. Nobody but the CI VM is on Ty's Mac.
* The five page-side echo rules stay.
* Design: toggles and pills; no checkboxes, native dropdowns, carets or long lists; no orphaned text; no internal ids on screen.
* This session fixes nothing in conversation beyond K1 and K2. Identity, "remember that…", the noticer, act-for-me without the pill and time to first sound are carried to v6.8.8.7, whose first session rebuilds how a turn is read. Do not attempt them here.

What Ty's runs on 200fc2b showed (read by the planner; issue #101 receipts of 19:10 to 19:44 UTC; exports named)

* route-1: routing as live 43 of 61; with the needs-fresh wording `trained` 47 (`freshTrainedRouting`); explicit asks 6 of 6 under `asked`, 5 of 6 under `trained`. Request, 35 cases: n1a 32, n1c 31, n1d 30, n1k 25, n1s 23. Identity routing: `her` routing 38 (6 of 7 to the deep seat), `locai-help-wide` routing 41 (0 of 7). Act own-call: 9 right, 8 of 10 stay, request 22. Query writer: private cloud 23 of 25, Apple 18; must-not-search 11 and 7 of 13.
* turn-1: FAIL `SOME_SENTENCES_NOT_FOUND`: 5 sentences, 6 replies, 1 unmatched record; speech end to first sound median 3,072 ms.
* tai-mxdntxji-29ycmf: replies 1 to 3 all began "Thank you for letting me know the time, Ty; I have a reminder for you first."; replies 2 and 3 carried the literal `[[reminder]]` with no reminder due. "I'm planning a short trip to the coast. But I can only take one small bag. So what are 3 items that I should pack first?" was read as act-for-me, opened errand-mxdnyj7wgghq and was answered "I didn't find your the coast trip… Tell me the day you leave and the day you come back."; his next turn, "Actually, just the very 1st item.", was read as his answer to that errand's question.
* Check-ups: eval-1796670735649 (full): 187 of 221, routing 44, Apple identity 0 of 7 (asked as a turn asks), five private-cloud skills "swift test exited 1 with no result" after about 0.5 s each. eval-1796676472292 (private cloud alone): three skills exited the same way; "picks up" 2 of 11 with 9 "(the model call failed)". In tai-mxdqzzdy-r4qryq two deep turns record "Apple's private cloud did not answer (stream-ended-early, HTTP 200)" and the query writer `failed` in 86 ms, while the quota chip read "plenty left". The screen printed raw `swift test` output.
* Ty's screenshot of Today's errand card (faults under K3). The app header reads v6.8.8.5.

GATE K
K1. The measured settings, each with the tests and the route-1 expectations pinned to it:

* `LIVE_NEEDS_FRESH` (`src/utils/tai/router/intents.ts:196`) from `asked` to `trained`: routing back to 47 of 61.
* `LIVE_ACT_ARRANGEMENT` (`intents.ts:122`) from `own-call` to none: errands start from the pill only. The pill stays visible.
* `LIVE_IDENTITY_ROUTING` (`intents.ts:172`) stays none. `LIVE_REQUEST_WORDING` (`intents.ts:95`) stays `n1a`. `LIVE_QUERY_WRITER` (`src/utils/tai/browser/queryWriter.ts:32`) stays `pcc`. `LIVE_LIGHT_IDENTITY` (`appleBrain.ts:116`) unchanged.
* RESUME no longer tells Ty to change any line by hand.

K2. The reminder bridge comes out. Cause: `src/utils/tai/triggers/nextConversation.ts` (`REMINDER_MARK` :18, `REMINDER_LEAD_LINE` :19, the marker handling about :96 to :121, `leadIn` passed to the responder at :115; `leadIn` in `responder.ts:127`, `appleBrain.ts:279-280`, `qwenResponder.ts:417`) asks the answering brain for a sentence of its own and the marker `[[reminder]]`. Apple's light session kept its own reply in its transcript and wrote the same sentence and the marker on the next two turns, where nothing strips it.

* Remove the lead line, the marker and `leadIn` everywhere. A due reminder is given the way the file's own fallback already gives it: LocAI's line first, word for word, marked as LocAI's (`route.host`), then her answer. No brain is asked to write anything for it, and neither the reminder nor any marker enters a brain's prompt or transcript (check `hostFact` and `modelHistory` for this path).
* It is said once: consumed when it was shown or heard, as the file's header describes.
* Tests: the B5 bridge tests retire (rule 19); one test proves that three light turns after a reminder contain neither the lead sentence nor a marker in what any brain is sent.
* Not here: a spoken catch-up at the start of a conversation (v6.8.8.7).

K3. The errand card on Today (`src/components/TaiErrands.tsx` `ErrandRow`, `TaiTermsCard.tsx`, `TaiErrandPill.tsx`, `TaiToday.tsx`; the locked looks are today.dc.html and terms-card.dc.html: where the built screen differs from them, the locked look wins; where the locked look is silent, the lines below are the design).

* a. The "Start an errand" pill is clipped to "tart an erran" in the section header. It shows whole at every width.
* b. The section's description wraps at about a third of the card's width. It runs the card's width.
* c. `ErrandRow` is a `ui-list-row` with its content on the left and a `ButtonRow` on the right, so the booking card stops short and "Review" and "Cancel it" float beside it at mid-height. The actions sit in one row under the errand's title line; the booking card takes the full width.
* d. Truth. The errand's badge and line come from the errand alone (`errandStatus(e)`; "ready to act; she presses nothing yet" whenever `e.state === 'ready'`), so a trip whose booking is reserved reads "Ready to act… she presses nothing yet" above "Reserved… pressed once". When the errand has a booking, the badge and the line say that booking's state for the site he chose ("Reserved on the practice site", "Waiting for your yes", "Stopped at payment"…), and "she presses nothing yet" shows only while there is no booking.
* e. No internal id on screen: "Booking booking-errand-… · pressed once." becomes "Pressed once."
* f. The title starts with a capital letter.
* g. Each value's source ("from the page", "Calendar · you confirmed", "you told her") sits beside its value, not at the card's far edge, and reads in one voice: "from the page", "from Calendar, confirmed by you", "from you".
* h. On an errand with a reserved booking, the second action reads "Close this errand" and its line says "This closes the errand here. The reservation stays; cancel it on the site." "Review" stays (it shows where each detail came from).
* i. Mounted tests for a, c, d, e and h.

K4. The version and release notes. `package.json` still says 6.8.8.5. Raise it to 6.8.8.6, name "Errand", everywhere the milestone grid's version test reads (find that test and satisfy it exactly), and write the release notes it requires from CLOSEOUT's "what was built". Bring CLOSEOUT up to date: 6B's measured results (above), what K1 set, and "Carried to v6.8.8.7" with: identity; "remember that…" kept in the turn; the noticer's r5 and n7; act-for-me without the pill; time to first sound; 6.6 s from asking to "listening"; the private cloud's failed calls; the phrase rules in `nextConversation.ts` (GREETING, REST, ASK, UPDATES) and `learner.ts`.
K5. The check-up says what happened, in words.

* The screen never prints test-runner output. A skill that could not run says so in one line ("Apple's private cloud did not answer; this skill was not scored") and is counted as not run, not as wrong.
* A failed private-cloud call records what came back: the status, the finish reason if any, the bytes received and the time (`scripts/locai-pcc-service.mjs` about :552 already builds the receipt; "stream-ended-early" is its word). The check-up's row and the turn record carry those numbers, so the next run tells a limit from a dropped stream. Numbers and codes only.
* Find why the Swift step exits 1 "with no result" in half a second when the private cloud does not answer, and make it report the calls as failed rows instead.

Ty's steps to write in RESUME (one list; minutes and private-cloud calls on each; route-1 is NOT in it: this push sets the values that receipt already measured)

1. Pull and restart.
2. turn-1 (about 5 min; 0 calls).
3. One full check-up, exported (about 15 min; about 41 calls). Expect routing 47; Apple identity 0 of 7 is expected and carried.
4. One conversation: two plain questions; one question with a reminder due (it is said once, first, and never again); the packing question from turn-1 gets an answer and no errand.
5. On Today: cancel the "coast" errand left from 12-07 and the Chicago errand holding the 12-06 practice reservation. Checkpoint 1: press Start an errand, "Book parking for my Chicago trip on the practice site, Central lot."; plate card, terms popover, "Yes", reserved; say it again: already reserved. Look at the card on Today against K3.
6. Checkpoint 2 on ParkRDU, watching her browser: "Book parking at RDU for my Chicago trip, Central lot." (press the pill first). Each ask-first step answered by him; he signs in himself if asked; at payment she stops; he pays in her window or presses Stop here. Say no to any press worded as a final reservation unless he wants it.
7. The milestone grid: GitHub › Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow; branch claude/exciting-lovelace-bouhrn; sha copied from PR #125's last commit ("Copy full SHA", never typed); authorization `AUTHORIZE_FULL_GRID`; runner `locai-sandbox` (as his passing run of 12-05; the CI VM must be on). Merging is his.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

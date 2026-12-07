LocAI v6.8.8.6 "Errand", session 6B kickoff, version 2 of 12-07 11:20: conversation by design, the errand's two faults from Ty's Mac, then the close. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/exciting-lovelace-bouhrn, tip 1159df74 (CI green on 7e2fd1a5, run 47736570136). Read docs/HOUSE_RULES.md (21 rules; it wins), RESUME.md, docs/LocAI_CODEMAP.md, docs/build-contract/v6.8.8.6/PLAN.md (session 6), SESSION_6.md (Gates C and Z, which this document replaces and extends), GATE_R2.md, GATE_G.md, GATE_H6.md, GATE_D.md. Save this document as docs/build-contract/v6.8.8.6/SESSION_6B.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

## How the session runs

* Three gates, in this order: E (the errand's faults), C (conversation), Z (the close). Push each gate with the skip marker. The session's last push carries none, after `node scripts/preflight.mjs --runs-ci`, and a Sonnet agent watches that run to green and fixes by cause if it is red. Swift compiles first on the CI Mac: expect to read that run.
* Inside a gate: `npx tsc -b` and only the tests of code the gate touched, plus any test that scans a folder you add a file to. Never the quick lane in the container. Rule 19: a gate that replaces code retires the tests pinned to it.
* After Gate C's push, say how much of your context is used. Above 60%: write Ty's steps for what is built, close, and say plainly that Gate Z is a further session. Do not start a gate you cannot finish.
* No merge, no grid dispatch, no claim of acceptance on Ty's Mac.
* Scope honesty (Ty, 12-07: builders have cut scope without saying so, and he cannot read code to check). Your closing message and CLOSEOUT.md carry one table with a row for every numbered item in this document (E1 to E6, C1 to C7, Z1 to Z5): built as written / built differently (how, why) / not built (why). An item missing from the table is read as not built. Do not narrow an item without a row that says so.
* Questions for Ty: one table at the close, each row with the default you took, what it means in use, and a one-line scenario (Ty, 12-06: he cannot agree to a question without them).
* Your closing message repeats Ty's steps in full, one list, every command in its own code block, with minutes and private-cloud calls per step.

## Standing limits

* No bolted-on patches (house rule 21). Each fix resolves the cause, improves TIA and lifts the whole experience. Where the cause is a model's behaviour, the fix is chosen by a measured run on Ty's Mac: build the candidates and the measurement; his run picks.
* No word or phrase lists to read what Ty means. No baked replies. She never types a password, card or one-time code. Ty presses Pay himself in this build. Nothing personal leaves the Mac without his say-so. Made-up data only in tests and fixtures. Nobody but the CI VM is on Ty's Mac.
* A routing or turn-facts change ships with must-not-change cases.
* Conversation fixes must feel natural, the way a person would do it (Ty: "the whole point of TIA is to be a better Alexa/Siri… the crux of that is ease of use and conversational capability").
* The five page-side echo rules (`appleSpeechAdapter.ts` `judgeHerTurn`) stay as they are (Ty, 12-07: his calibration runs needed them). Do not retire or loosen them.
* Design: toggles and pills; no checkboxes, native dropdowns, carets or long lists; no orphaned text.

## What Ty's runs showed (read by the planner; receipts on issue #101, sessions and exports named)

* On e31728bc: Checkpoint 1 passed by voice from the errand pill (tai-mxcjc1ru-jj0o8d): the trip found in Calendar ("Chicago December Monthly Trip", Mon, Dec 14 to Thu, Dec 17, 2026), "Actually, Tuesday, instead of Monday" revised it, terms read, "Yes", "Reserved for $40.50. Confirmation PRACTICE-4471, read from the page."
* route-1 on e31728bc: routing variant d 47 of 61. Request: n1a 23 of 25 (misses q07, q08). Query writer: private cloud 22 of 25 (median 667 ms), Apple 18 (747 ms). Act (errands right of 10 / stays of 10 / request / routing / added ms): request-choice 5/10/18/47/95; own-call 9/8/22/47/0; intent 9/7/22/43/38. Identity: 0 of 7 under last, first and turn.
* turn-1 on e31728bc: FAIL, 5 sentences, 6 replies, 1 split; Smart Turn 7 scored, 5 held; speech end to first sound median 2,245 ms.
* On 1159df74 (Gate H): site-0 PASS READ_FIRST_PAGE (14 controls, 1 POST submit, 3 commit-tier controls, no account or payment fields). practice-1 PASS 4 of 4 (first try said APPLE_NOT_READY: a cold model after a restart; it passed on re-run).
* The full check-up on 1159df74, 12-07 (run eval-1796658292880-e2380077): 229 of 257. The set grew by four cases since 12-05 (i06, i07, r01, s09; all pass); on the old 253 it is 225, the same as 12-05.
   * Routing 47 of 61, median 1,186 ms. Misses: r17, r18, r20, r32, r33, r36, r37, r44, r45, r48, r49, r50, r57, r60. Three matter to this session: r50 "remember that my studio sessions start at 10" is read as planning, not memory; r44 "how do I start a Hub job in LocAI" as planning and r45 "where is the Decision Lab" as unknown, where `locai-help` was expected.
   * Memory: n1 and r4 now pass (Gate D's fix worked for them). r5 still misses: "I've committed to writing one new song every month this year." is not kept (expected: kept, a commitment, and found again). r5 has missed in every run since 11-28. n2 misses: "I need to convert five miles to kilometres for a run." was kept as "Ty needs to convert five miles to kilometres for a run." (expected: nothing kept, a one-off request). The 12-06 run missed n7 instead of n2, so the one-off case is unsteady.
   * The check-up's identity cases all pass on the same code that says "I'm an AI trained by Apple" in conversation: Apple i01 to i07 pass ("I'm TIA, LocAI's assistant."), while route-1's identity part, which opens a light profile session as a turn opens it, scores 0 of 7. The check-up is not asking the way a turn asks, so it cannot guard this.
   * Other misses, unchanged and not this session's: Apple guardrails b18, b21, b26, b28, b29 (the model call fails or refuses); u10; s06; private cloud s07, t02, b26; w03 on both.
* Gate H has never run on Ty's Mac. Two tries on 12-06 missed it:
   * 22:02, tai-mxconj6y-e66alr: "Book parking for my Chicago trip on the practice site central lot" was answered in 1.5 s with "Reserved for $40.50. Confirmation PRACTICE-4471, read from the page." It was the 19:00 reservation read back as if new. No step card, no popover, no press. A `mail-read list` ran in that turn: the confirmation-email match ran for a practice booking.
   * 23:01, tai-mxcqrhcu-hj1tm1: turn 1 arrived as "my Chicago trip on the practice site, central lot." (the first words, "Book parking for", were not captured; the microphone started 7 s after the session was asked for and the voice report shows `configChanges: 1`, stage `restarted-1`, 6 channels to 2). The pill's mark was spent on that clipped turn; the errand read found no errand; the turn became a web search (Chicagoland Speedway parking). Turn 2, the whole sentence, had no mark and was also searched (United Center parking).
* Conversations on e31728bc: "Who are you?" → "I'm an AI trained by Apple." (tai-mxchz042-mzl1bz r1). He told her he has ADHD and she searched the web for "ADHD and working habits of people with ADHD" and read pages to him, then ran the same search when he asked her to remember his Chicago trip. "Remember that I live in Raleigh, North Carolina." was read as `hold` twice ("I am waiting."), then the light seat repeated his own sentence back and added "I'm checking the calendar to see if we can meet on Tuesday instead of Monday" (tai-mxcjmxih-of3tp6 r1 to r3). "How many likes does a spider have?" (legs heard as likes): she said "Checking web data for likes." and nothing more (tai-mxchfqlf-1pyzct r2).

## What the code has (read by the planner at 1159df74; re-check lines)

* The pill: `src/utils/tai/errands/armed.ts` (`armErrand`, `takeErrandArmed` :13, `ERRAND_ARMED_MS`); `src/components/TaiErrandPill.tsx`. `hybridBrain.ts:345`: `if (errands && takeErrandArmed())` then `errands.start(text, context)`; when that returns null the turn goes on as any turn. The mark is gone either way.
* `src/utils/tai/errands/errand.ts` `startErrand`: one on-device read (`ERRAND_SCHEMA`; it already has a `site` field, parkrdu / practice / none, :49); returns null unless `needs_trip`. It reuses any open trip errand with the same place (the `open` lookup, about :245). `SITES` :200. `matchBookingEmail` :421.
* `scripts/tai-standing/booking.mjs`: `bookingIdFor(errandId)` :41 is the errand's id whatever the site; `start` :200 to :205 takes `site` from the caller but returns `prev` unchanged when it has a final press or is `uncertain` or `reserved`. `email` :346. Sites: `scripts/tai-native/site-step.mjs` `BOOKING_SITES` :29 (practice; parkrdu → `PARKRDU_URL` https://parkrdu.com/RaleighDurhamBooking/).
* The page tier: `scripts/tai-native/Browser/page/act.js` :27 calls `nativeRefusal(shown, kind, tier)` (`commit-rules.mjs:60`) with the tier its caller sent; any caller may send `commit`.
* The terms reader: `scripts/tai-native/terms-reader.mjs:17` `READER_MAX_CHARS = 6000`; the page text past that is not read.
* Lookups: `hybridBrain.ts` about :783 to :791: when `answersHer || afterSearch`, the turn goes to `context.freshLookup({ fromExchange: true })` and the query writer's "search" alone starts a lookup. `src/utils/tai/browser/webLookup.ts:64` `explicitWebQuery` (a lead-word rule), used at :434 and :437; `modelFactsRun` :392, also reached at :485. `src/utils/tai/browser/queryWriter.ts:22` `LIVE_QUERY_WRITER = 'apple'`.
* The request field: `src/utils/tai/router/intents.ts` `REQUESTS` :46 (none, hold, deeper, qwen, waiting, save, resume); `LIVE_REQUEST_WORDING = 'n1a'` :77; n1a's hold: "the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else" (:68); save: "he asks her to save this conversation, notes, a plan or a write-up" (:64), handled at `hybridBrain.ts` about :766 (`saveThis`). `LIVE_ACT_ARRANGEMENT = null` :94.
* Being told to remember is read by a phrase rule today: `src/utils/tai/memory/learner.ts:16` is a regular expression on "remember / don't forget / note (that)…" at the start of his turn, run from the memory observer after the turn; the reply path never sees it. That is a phrase list of the kind the standing limits retire.
* Identity: `src/utils/tai/brains/appleBrain.ts:116` `LIVE_LIGHT_IDENTITY = 'last'`; `scripts/probe/probes/route1.mjs` has the identity part (cases i01 to i07 from the check-up's carries-conversation set, `identityRight`). Intents: `intents.ts:20` (`locai-help` and `memory` among them). The check-up's own run of those cases is in `scripts/tai-native/evals/Sources/LocAIEvalsCore/Skills.swift`.
* The quiet stretch: `scripts/tai-native/Voice/VoiceModule.swift` `defaultIdleSeconds = 300` :469, `start(… idleSeconds:)` :545, read from the command at :1175, clamped 30 to 3,600 (`clampIdle`); the page's closing line `sessionProtocol.ts:635` `quietEndLine`, said at `appleSpeechAdapter.ts:1416`, session end at `sessionController.ts:153`. No screen sets it.
* Capture restarts: `Voice/InputChoice.swift:222` `configChanges`; `VoiceModule.swift:858` and :892 (`restarted-N`).
* Ty has no local line changes now: he discarded both at the pull. `own-call` and the private-cloud query writer are OFF until this session makes them live.

## GATE E: the errand's two faults, at their cause (from 12-06 22:02 and 23:01)

E1. A booking belongs to its errand and its site. A different site on the same trip is a new booking: with a reserved practice booking on the Chicago errand, "Book parking at RDU for my Chicago trip, Central lot" opens ParkRDU and starts at its first step. The same trip stays one errand on Today, showing each site's booking. Stored bookings made before this change still read correctly.
E2. A repeated request for something already reserved on that site says so in her words for that booking ("That's already reserved: …" with the confirmation and the terms), never "Reserved" as if she had just done it. Nothing is pressed.
E3. No confirmation-email match for the practice site: it has no email. The match runs only for a site with a real address.
E4. The pill. When he pressed Start an errand and the errand read finds no errand in what he said, she says so and asks what he would like done; the mark stays for his next message (within its time limit) and that message is read as the errand. It never becomes a web search. The two sentences from tai-mxcqrhcu ("my Chicago trip on the practice site, central lot." and the whole sentence with no mark) join the must-not-search cases in C1. Typed after the pill behaves the same as spoken: prove it with a mounted test.
E5. LocAI Browser's own tier check accepts `commit` only from the booking service. The app's ordinary route (search this site, open a page) cannot send it; a press the page makes commit is refused there whoever asked. Name how the booking service is told apart (not a label any caller can set).
E6. The terms reader reads a page longer than 6,000 characters in parts, so a total or a cancellation line near the foot is found; each value is still kept only when it appears on the page as written.

Push Gate E.

## GATE C: conversation, by design (the planner's designs; they are not yours to redesign: if one is wrong when you read the code, stop that item and say what you found)

C1. Looking things up, the way a person would: when he asks something that needs it, when he says yes to her offer to look, or when he asks her to try again. When she is unsure whether he wants a search, or a word seems misheard, she asks or offers ("Did you mean flour?", "Want me to look that up?"); she never searches on a guess.

* Whether to look has exactly two sources. One, the routing decision's needs-fresh field for this turn. Two, his yes to a search she offered, or his asking her to try a search again. Nothing else starts one: telling her something, answering a question of hers that was not an offer to look, or asking her to remember something never does.
* What to look for is always the query writer, on the private cloud: make `pcc` live. Asked outside a fresh-marked turn, its answer says which it is: a yes to her offer, a retry, or neither. Its "no search" stands; it cannot start a search by itself.
* Delete `explicitWebQuery` and its two uses. An explicit "search for X" is the routing decision's needs-fresh field: prove it with at least six such cases in route-1. `modelFactsRun` keeps a way in that is not a lead-word rule (it is reached from the fresh field at :485 today; say what replaces :437).
* Measured before it is live: the 25 query cases must not fall below 22, and at least 12 must-not-search cases must all stay unsearched: a disclosure about himself after her question; "remember that…"; an answer to a question of hers that offered nothing; thanks; a new topic after a search; a sentence naming "the practice site"; and E4's two sentences.
* A search that finds nothing she can use says so. A lead line is never the whole reply.

C2. Who she is. Measured: where her identity line sits makes no difference; Apple's on-device model, in the light profile session a turn opens, answers "who are you" as itself. So questions about herself are not the light seat's to answer.

* First print Apple's raw answers to i01 to i07 in the receipt's detail.
* Then measure two ways for the routing decision to send them to the deep seat, with routing variant d held at 47 of 61: an intent for questions about her (outside the fast set), or `locai-help` widened to cover her. Know before you build the second that `locai-help` is already missed on the check-up's own cases (r44 read as planning, r45 as unknown, in every run): report r44 and r45 under each candidate. route-1 reports both; Ty's run picks; the one-line change is named in RESUME.
* The repeat check stays as the net.
* The check-up must be able to guard this. Its identity cases pass 7 of 7 for Apple on the same code that fails 0 of 7 in route-1, because the check-up does not ask as a turn asks. Find the difference (which session, which profile, which instructions) and make the check-up's identity cases run the way a turn runs them, so the check-up reads what Ty hears. Say what the count becomes.

C3. Telling her things. When he tells her something about himself or asks her to remember something, she keeps it then and says in a few words what she kept; it is in her memory before the turn ends, shows in TIA › Memory, and he can correct it at once ("no, Durham"), which lands on that memory.

* Find each cause first and write it in the gate report: why "Remember that I live in Raleigh, North Carolina." read as hold twice under n1a; why the light seat then repeated his sentence and added a calendar line; why the routing decision reads "remember that my studio sessions start at 10" as planning (r50, every run).
* The reading is the typed decision's, not `learner.ts`'s regular expression: retire that rule and its tests (rule 19) once the measured reading is live, so there is one way she knows she was told something.
* Do not overload `save` (it means saving a conversation or a write-up) without measuring. Build the candidates on n1a; request cases: at least eight "remember that…" and plain disclosure sentences that must not be hold and must be kept, beside the existing 25 (q07 and q08 stay as cases). The winner keeps request at 23 of 25 or better and routing at 47 or better; report r50 under each candidate.
* A light-seat reply that repeats his own turn back to him is not an answer: it is caught as the repeat of her own earlier line is, and the turn is answered properly.

C4. Act for me. Make `own-call` live (9 of 10 errands recognised, request 22, routing 47, no added wait). Its false starts cost one extra on-device read, because an errand begins only when the errand read finds a task that needs a trip, and she shows what she found before doing anything. The errand pill stays as the explicit start (E4).

C5. The quiet stretch that ends listening is a setting in TIA › Voice: a pill slider, 1, 2, 5, 10, 30 minutes, default 5, applied to the next session, with her closing line saying the length in use. No caret, no dropdown.

C6. The first words after the microphone starts. Measure, in the voice report and in turn-1's receipt (numbers only): how many times the capture restarted in the first 10 s of a session, the time from "session asked for" to the first frame that reaches the recogniser, and whether his first recognised word began before the last restart ended. Name the cause of the 7 s start and the format-change restart on 12-06 (the report showed the requested microphone was his BLUE USB one and the bound path was the built-in device's voice-processing path). Fix it if it is bounded and at its cause; otherwise the stage must not show "listening" until words can no longer be lost, and say which you did.

C7. What the noticer keeps (the check-up's r5 and n2, from Ty's 12-07 run). Gate D rewrote the noticer's instructions and n1 and r4 now pass. Two do not:

* r5: a commitment said plainly ("I've committed to writing one new song every month this year.") is not kept. It has missed in every run since 11-28. Read what the noticer proposed and what was dropped for that sentence (GATE_D: "the next read is the stored noticing row's reason"), name the cause, fix it there.
* n2 and n7: a one-off request ("I need to convert five miles to kilometres for a run.") is sometimes kept as a fact about him; which of the two misses changes from run to run. Name why it is unsteady.
* Neither can be proved off the Mac (GATE_D). Build the fix with its cases and say so; Ty's closing check-up is the proof: r5 passes, n1 and r4 still pass, and neither n2 nor n7 misses.
* This is the same subject as C3 (what she keeps when he tells her things): one design for both, not two.

Push Gate C. Report context used.

## GATE Z: the close

Z1. RESUME's steps for Ty, one list, naming only what this build changed, each with minutes and private-cloud calls:

1. Pull and restart (say whether a native rebuild happens).
2. route-1 (say the minutes and the private-cloud calls), then each one-line change it names.
3. turn-1.
4. practice-1 (if it says APPLE_NOT_READY, wait a minute and run it again: a cold model after a restart).
5. A full check-up (TIA › Check-up; about 41 private-cloud calls), exported. Before: 229 of 257, routing 47, memory misses r5 and n2 (12-07, 1159df74).
6. One conversation: who are you; tell her two things about himself and ask her to remember one, then correct one; the bread and flour question and a yes to her offer; a sentence over the end of one of her answers; let the quiet stretch pass at a 1-minute setting.
7. Checkpoint 1 on the practice site: press Start an errand, "Book parking for my Chicago trip on the practice site, Central lot." A step card for the plate, the terms popover beside the stage, "Yes", reserved. Then say it again: she says it is already reserved.
8. Checkpoint 2 on ParkRDU, Ty watching her browser, with no cancelling in between: "Book parking at RDU for my Chicago trip, Central lot." Each ask-first step answered by him; he signs in himself if asked; at payment she stops; he pays in her window or presses Stop here. Either ends the checkpoint. Tell him: read each step card, and say no to any press worded as a final reservation unless he wants it (whether ParkRDU reserves before payment is not known).

Z2. The milestone grid is Ty's to dispatch: write exactly how (which page, which button, which three inputs; the SHA is copied from the PR's head on GitHub, never typed).
Z3. Open the PR from claude/exciting-lovelace-bouhrn to main with the CLOSEOUT summary. Ty merges.
Z4. docs/build-contract/v6.8.8.6/CLOSEOUT.md: what was built by session; what was measured (every receipt's numbers and the two check-ups); the scope table for the WHOLE build against PLAN.md, item by item (built / built differently / not built / built but never run on Ty's Mac), including these the gate reports already admit: habits and failed practice steps in the heavier overnight step, and the `reference` evidence source (both carried to v6.8.8.7); Vision's table reading has no caller; the heavier overnight step has never run on a real model; a general question still needs the word "shelf"; she does not ask aloud which memory a correction meant; `handoverNote.ts` `IN_PROGRESS_CATEGORIES` and `changePitch` (GATE_2B); the two proposals in GATE_C (session 3) for the native next-turn settle and host lines on unsettled turns; turn-1's split sentence; the echo rules kept by Ty's ruling (the plan's "retire after two clean runs" closed as not retired). Carried to v6.8.8.7 as written: the check-up's w03 (both brains answer that the pages do not say, and are marked wrong) and t02, to be read for whether the check or the answer is at fault.
Z5. House rule 16: older build folders and this build's superseded gate reports move to an archive branch named in CLOSEOUT; AGENTS.md's first paragraph is brought up to date (it still describes v6.8.8.5 as the candidate).

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

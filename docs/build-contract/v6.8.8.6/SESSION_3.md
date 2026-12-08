LocAI v6.8.8.6 "Errand", session 3 kickoff, version 1 of 12-05 20:08: Today, timing carries, conversation and voice. Repeat this line as the first line of your first reply.

Work on the build's branch, claude/exciting-lovelace-bouhrn (sessions 1, 2 and 2B are on it; tip fd5b8f26 or its paperwork commit; Ty has it pulled). If this session gave you another branch, check that one out and push to it instead.

Read docs/HOUSE_RULES.md, RESUME.md, docs/LocAI_CODEMAP.md, docs/DESIGN_RULES.md, docs/build-contract/v6.8.8.6/PLAN.md. Save this message as docs/build-contract/v6.8.8.6/SESSION_3.md and push it with the skip marker.

Where things stand (Ty, 12-05)
Sessions 1, 2 and 2B: his steps all pass and CI is green.
turn-1 on 0f9c92b5 failed MORE_THAN_ONE_REPLY_PER_SENTENCE: each of the three sentences with a pause closed early, she began a reply, he went on, the reply was cancelled and a second given.
Smart Turn trial at his normal microphone gain: 11 closes scored; he kept talking after 5; the model would have held 3 of those; 1 wrong delay; 43 ms to score. Ty: Smart Turn is wired in. The page-side echo rules stay (in that run they dropped ten pickups of her own voice; none became a turn).
His rulings on session 2's questions: clicking a notification opens Today; a deleted event's notification never fires; every notification is logged in Activity; her brains are told she can make reminders; the "why she spoke" line returns on Today.
The Today page's new design is locked.
How you work, all session
You write code. Sonnet agents map code, write and run tests, register them, write the gate reports and read CI. Use them for every read you do not need in your own context.
Push at the end of every gate, with the skip marker. The session's last push carries none anywhere in its message: commit, run node scripts/preflight.mjs --runs-ci, then push, so the CI Mac runs once.
Inside a gate: npx tsc -b, node scripts/preflight.mjs, and only the tests of the code that gate touched. Never the quick lane in the container.
Never read src/utils/hub.ts or HubWorkspace.tsx whole. No word lists, no baked replies. Never merge, never dispatch the grid.
Made-up data only. Nothing on Ty's Mac; the CI VM is the one exception.
A test pinned to code you replace is retired or rewritten in the same gate (rule 19), with its row in docs/TEST_DISPOSITION.md.
Design: the shared blocks; toggles beside their labels; pills; detail on demand. No carets, no checkboxes, no native dropdowns, no stray or orphaned text. Every function a page has today survives a redesign.
Line numbers were read at fd5b8f26. If the code says otherwise, stop that item, say what you found in the gate report, and carry on. Questions for Ty go in the report, each with your default; do not wait on them.
Gate T: Today, from the locked mock-up

The mock-up: https://claude.ai/artifact/5EAEHhxJMfaB3kRyuPa11b. Save its source as docs/reference/tia-design/today.dc.html (as session 1 did for the Mini nodes). If you cannot read it, build from the description below and say so. Its data is made up; the layout and the rules are what is locked.

Today's page is src/components/TaiToday.tsx (with TaiProposals and TaiJobs). Session 2's Gate A built the facts; GATE_A.md says what one read returns. Build the page on that.

Header row. "Today", the date, "last checked <time>", and that she keeps an eye on things only while LocAI is open. Two buttons: "Check now" (one beat, as the timer would: standing/heartbeat.ts beatNow) and "Make today's brief" (the page's one main button).
Four readouts. Next up (the next timed event or reminder, and when she will tell him: session 2's ten-minute mark). Needs you (a count, split by kind). TIA is doing (running and waiting on him). Since you last looked (the time he last opened Today, and how many changes; a failed job and a mail count are named).
The brief opens under the readouts when made: one tile per section (calendar, reminders, mail as a count, notes…), each with its status words as today ("Off, so not included." and the rest). "Read it to me" says it through the existing speak-up path; if that is more than a small change, leave the button out and say so.
Needs you: one list. It replaces the three sections "Still open" (his side), "Suggestions" and "TIA's proposals". Each row: a kind tag (Yours, Suggestion, Idea), the title, one line of where it came from, one main action, one quiet action, and "Why" on demand. Filter pills with counts: All, Yours, Suggestions, Ideas. An item appears once.
Yours: Done; and "Remind me", which opens session 2's reminder review card with the item as the title.
Suggestion: its accept action and "Not now", as today.
Idea: every action a proposal has today (Open in Work Queue, Make a draft job, File as a ticket, Dismiss) and its evidence links. The first that applies is the main action; the others sit under "More" on demand.
TIA is working on. Her side of the loops and the live jobs (TaiJobs), each with its state tag, when it started and its controls as today. A step row for an errand is in the mock-up; there is no errand record until session 5, so build no errand row now, but leave the row component able to show steps.
Your day: one time line. In time order: the "you last looked" mark; what closed and how (the outcome badge: Done, Failed, Cancelled, "Ended, outcome not recorded"); mail as a count ("At least N" when partial); what she said and why she spoke; "Now"; then what is ahead: the scheduled marks, events, reminders. Kinds are told apart by words and shape, not colour alone.
Closed this week. Counts by outcome, the list on demand.
Reads well at a narrow width: the two columns stack.

Done when: mounted tests show each part from fixture data, one item never appears twice, and every action Today has at fd5b8f26 is still reachable. Push Gate T.

Gate N: the timing carries from session 2
Clicking a notification opens Today. scripts/tai-native/Senses/NotifyModule.swift handles willPresent only; nothing handles a click, so macOS brings Senses forward, which has no window. On a click, LocAI's page comes forward on Today; with no page open, LocAI opens at Today. Say how it travels (Senses, launcher, page).
A deleted or moved event's old notification never fires, also after a reload (GATE_B, question 2): what is scheduled natively is reconciled with what the read finds, at start-up and at each read.
Every notification she posts is a row in TIA Activity (what, when, why she spoke). They stay outside the consent ledger.
Her brains know she can make reminders. src/utils/tai/capabilities/capabilityList.ts has lines for the calendar (:16-17) and none for reminders. Add read and create. This changes every brain's fixed instructions: say so in GATE_N.md, with the character counts before and after.
The calendar's read-back (src/utils/tai/senses/calendarIntent.ts:60-66) has the "not found" pattern session 2 fixed for reminders. Give it the same fix.

Push Gate N.

Gate C: conversation and voice

C1. Smart Turn joins the close. Today it is a recorder only (scripts/tai-native/Voice/TurnTrial.swift; VoiceModule.swift:490-494, 967, 1213-1217), scored afterwards by scripts/turn-trial.mjs; the model is installed by scripts/turn-setup.mjs.

Before LocAI Voice sends a close, the model scores the last seconds of his audio. "He is not finished" holds the close; the hold ends when he speaks again or after a bound you choose and name.
It runs on this Mac, adds no more than about 100 ms to a close it does not hold, and never blocks: model missing, slow or failing means today's close, and the record says so.
One switch, on by default, beside the other voice timing controls, toggle beside its label. Off is exactly today's behaviour.
Each close records: scored or not, the score, held or not, how the hold ended. turn-1 reports them.
Write your design in GATE_C.md before you build it: where the model runs, what it costs in memory, the bound.
The trial recorder and turn:trial keep working.

C2. One reply per sentence. With C1, a reply already started for a close that then reopens is still cancelled as today. Say in GATE_C.md what else, if anything, starts a reply too early (the acknowledgment segment counted in the transcript's cancelled replies is a candidate).

C3. An empty reply is never silent. src/utils/tai/appleSpeechAdapter.ts:880 speaks "The link is on screen." when a reply has no speakable text. That line goes. Map every way a reply can end with nothing said (empty from the brain, all text removed for speech, cancelled before first sound) and make each one say something true in her own words or record why it was silent. The turn's route records the cause.

C4. After an interruption. A follow-up to a reply he cut off carries that reply's sources (browser/webLookup.ts:322-328, 438 followUp, webAnswerBefore). "Continue where you stopped" gives the unheard rest: the turn keeps generatedText and heardText.

C5. The lookup line comes as the search starts. src/utils/tai/floor/lookupBridge.ts:18 waits LOOKUP_BRIDGE_MS (2,000 ms) before Apple writes the line. Start writing it when the lookup starts, so it is spoken while the pages are read. It stays one line, hers, marked as host text.

C6. "Ready" is true. src/utils/tai/brains/deepSeat.ts:161-168: with the private cloud chosen and both Apple paths unavailable, availability() returns ready. It reports what is true, and the card says which brain will answer.

C7. "Ask Qwen" does not wait for the private cloud. deepSeat.ts:190-194 awaits the quota read and ensurePcc before chooseDeep looks at whether he asked for Qwen (:78). Decide first; wait only for what the choice needs.

C8. Time to first sound. Report, from the code and the turn records' timing fields, where the wait goes on a spoken turn: the close delays (1,400 ms after a final, 2,200 ms after a partial, from his calibration), the settle wait (9.3 s on one turn in his transcript), the decision call beside Apple's answer (decisionAlongside), the voice's first segment. Remove what is avoidable without making her cut him off; C1 is what makes shorter close delays safe, so propose numbers and leave his calibration as it is. List each change with its before and after.

C9. Two routes to trace (session tai-mxawv8bv-ck4wap, 12-05):

"…what are 3 items that I should pack first?" went to a web lookup, and its reply carries the Hands source restriction with the reason "Answered from a bounded local Hands task projection" (src/utils/tai/qwenResponder.ts:603). Say why a general question was looked up, and whether a web read should mark the turn as Hands. Fix what is wrong; no word list.
"Flours" was heard as "flowers" and she looked up edible flowers. Report only: say whether anything she already has (the sentence itself: "bake bread… which flowers") could let her ask before searching. Build nothing for it.

C10. The five page-side echo rules stay (appleSpeechAdapter.ts:183-217). Echo cancellation's default does not change. No other recogniser.

Push Gate C.

End of the session
Sonnet: run the touched tests, register the new ones (suites.ts, planIntent.ts, TEST_DISPOSITION.md), write GATE_T.md, GATE_N.md, GATE_C.md.
Rewrite RESUME.md and BUILD_STATE.md. Commit with no skip marker, run node scripts/preflight.mjs --runs-ci, push, and read the CI Mac's run. Fix what is yours; report what is not.
RESUME.md opens with Ty's steps, in order, each with its true minutes and private-cloud calls:
pull and restart (say whether npm install is needed, and what rebuilds);
turn-1, with Smart Turn on, at his normal gain, no setting changed first: the "after";
one spoken conversation: interrupt her, ask a follow-up, then "continue where you stopped";
make a reminder a few minutes out, close the tab, click the notification: Today opens;
what to look at on Today, as a short list. List nothing else.
Your last message to Ty lists every question you have for him, each with the default you took, in one table.
Stop. Session 4 is a new session.
Not in this session

Memory and sleep (session 4). The errand (sessions 5 and 6). Everything in v6.8.8.7.

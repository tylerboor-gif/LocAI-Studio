# v6.8.7.4 Owner Checkpoint A2 — corrective round 3

Built on Ty's six `onit-a-*` receipts for `c4e3f88` (issue #101), read in full, and the planner's reading of his export
(session `tai-mwjxxavm-p1504q`). **Linux-verified only; nothing here is proven on Ty's Mac.** House rule 15 was applied to
every item: one cause each, named only when a receipt or the code shows it, and no test was weakened. K4 ships a
measurement and no fix. Gate 5 is not started.

## What the receipts said

| Part | Met | Missed |
|---|---|---|
| Desk look | Acknowledgment 1.7 s, picture 1.5 s, answer 8.5 s | — |
| Speed check | Light turn 2.5 s; thinking acknowledgment 1.2 s; follow-up first sound 1.2 s; acknowledgments all as expected; the browser no longer holds requests (stalled about 0) | Thinking answer 6.0 s (target 5). Qwen reading 3.5 s with 512 of about 1,800 tokens reused (36%). Native app calls: 1.8 s typical, 4.5 s worst |
| Spoken part | — | Found 1 of 5 sentences |
| Continuity | Thread and handover note pass | — |
| Check-up | — | Refused: "A check-up is already running." |
| Week | — | `fm` did not answer |

## Decisions recorded

- Ty turned the 350 ms early close **off**: turns close on his own tuned delays.
- A sense never turns on because a sentence mentions its subject.
- Desk Lab off and an unclear pointing question: one clarifying question, nothing turns on.
- A look never falls back to a different camera.
- Qwen stays out of Apple's Dynamic Profiles. Private-cloud routing is unchanged.

## Correctives

| | Finding | Cause | What changed | Where |
|---|---|---|---|---|
| K1 | Swallowed speech: after "What is that?" what Ty said next was dropped | **Named (his export).** LocAI closed "What is that?" after 350 ms. LocAI Voice kept the same recognition turn open and reported his next words as revisions of it. LocAI treated them as late revisions and, the reply having started, kept the reply and dropped the words. Separately, LocAI Voice reopened an answered turn when results carried no audio ranges (10 turns reopened, 8 late results absorbed). | (1) The early close is off by default; the rule is kept and its tests switch it on explicitly. (2) Words that arrive after TAI's reply began sounding are a new turn with their own reply, never dropped: only the words beyond what was answered. A revision while a look runs stays one request, and a revision ending where the answered turn ended is a re-recognition, not new words (both protected tests pass). (3) LocAI now tells LocAI Voice when a turn is answered or closed; LocAI Voice then closes it, starts a new one and never reopens an answered turn. Sent only to a LocAI Voice that says it takes it. (4) A reply spoken as one utterance now counts as started (it never did, so a late revision restarted an audible reply). | `floor/finishRule.ts`, `appleSpeechAdapter.ts`, `scripts/tai-native/Voice/BargeIn.swift` |
| K2 | The camera came on for "What is the capital of France?" | **Named (code).** K1 swallowed his answer, so the clarifying question was still pending and the next sentence was read as "holding". | A reply that is itself a complete question and points at nothing ends the pending question and is answered normally. A camera or the screen turns on from a reply only when the reply points at one. Plain answers like "the little brass thing I just picked up" still go to the model, whose instruction now says to choose nothing for a new question. Both of Ty's sentences are tests. | `senses/pointingAsk.ts` |
| K3 | Qwen reused only 512 prompt tokens | **Named (code and receipt arithmetic).** The speed check ends every reply with a Stop, so the next turn wrote each earlier reply as "[Previous response interrupted. …]" while the warm read had read it as written. The first earlier reply begins just under token 1,024, so only the 512 checkpoint could match. Same in real use whenever Ty talks over TAI. First turn of a conversation: the warm read used the previous conversation's note. | A cut-short reply stays as written in the history and the note about the cut opens the next message. A newly loaded note re-warms Qwen. New measurement: each Qwen turn records where its prompt first differs from the warm read (never the text). Tested with two real-responder turns, the first cut short. | `qwenResponder.ts`, `memory/conversationNote.ts` |
| K4 | Native app calls 1.8 s typical, 4.5 s worst | **Not named.** The slowest median (1,835 ms, desk part) matches the routing decision's own model time (1,834 ms), which points at Apple's model, but the receipt cannot say which operation. | **Measurement only.** Both apps' receipts now carry the wait for the app's main thread; each turn keeps up to twelve calls by name with page, launcher, app and wait times. | `Shared/BrokerCore.swift`, `telemetry/pageLoad.ts`, `appleSpeechAdapter.ts` (`command`), `locai-tai-services.mjs` (speech command receipt) |
| K5 | The transcript sheet's export menu landed mid-screen, and the sheet was hard to read | **Named (code).** The menu used fixed screen coordinates 150 px above its button; inside a sheet with a backdrop filter that counts from the sheet. | The menu anchors to its button each time it opens and on scroll or resize (below if it fits, else above, kept inside the window). One header; the sheet centred; Ty's and TAI's turns aligned and tinted differently with a light speaker label; the detail line in plain words ("answered by Qwen"); timings folded into a "Timings" disclosure; the close control matches the shared icon button. | `ExportButton.tsx`, `TaiTranscriptHistory.tsx`, `styles/81-tai-transcript-sheet.css` |

## Probe repairs

| | Problem | Cause | Repair |
|---|---|---|---|
| Q1 | The check-up step was refused when one was already running | The step stopped at once instead of waiting. | It waits for the running check-up to finish, says so in the terminal about every 30 s, and gives up after 20 minutes (NOT RUN, `…CHECKUP_WAIT_TIMED_OUT`). |
| Q2 | `fm` "did not answer" | **The probe, not `fm`.** The step ran `fm` through the kit's generic runner, whose result has a different shape, so exit, time and error were all missing (exit read as -1 twice; the retry never ran; 67 ms was two quick real calls). That runner also made the step skip looking for `/usr/bin/fm`, so it always read as absent. `which fm` finding it was never in conflict. | The step runs `fm` itself and records whether `/usr/bin/fm` exists, its type, where it resolves, whether it is executable, whether `/usr/bin` is on the probe's path, `which fm` from inside the probe, how each call ended and the first error line (scrubbed). Posted even when not run. |
| Q3 | 73 unheard in one part, 26 in another | `onit-week` counted replies the speed check ended on purpose. | One rule: those are counted apart (`scriptEnded`) in `onit-week` and `onit-a-unheard`; Health uses the same function. |
| Q4 | The spoken part passed at 1 of 5 sentences | It tolerated missing sentences. | It fails if any sentence is not found or gets no reply. |

New report-only measurements: late-revision outcomes by kind (including the new-turn kind), the warm-read difference by kind with its median offset, and native calls by name (count, median and worst app time, median main-thread wait, median page time).

## What ships a measurement and no fix

- **K4**, which native operation takes 1.8 s.

## What was not done

- The rolling summary that leads a long conversation's history may also move the prefix. The new difference record will say if it does.

## Verification (Linux)

Typecheck, production build with the design lint, and probe kit tests (292 of 292) pass. The round-3, floor, speech-turn-integrity, LocAI Voice simulation and transcript-sheet files pass. Apple's open-source Swift 6.0.3 compiled the real turn engine in the existing simulation: a new scenario of Ty's sequence fails on the old Swift and passes on the new. Two older simulation cases (the v685 scripted reproduction "known limit" and aligned gate Y3) fail identically before and after on Linux. Quick lane and the hand-run of deferred files: see `RESUME.md` › Escalations.

## Questions for Ty

They are in `RESUME.md` under "Questions for Ty".

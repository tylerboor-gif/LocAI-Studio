# v6.8.7.4 Owner Checkpoint A2 — corrective round 2

Built on Ty's six `onit-a-*` receipts for `0f664d19` (issue #101), read in full, and the planner's notes from his
session `tai-mwjrcf94-1ae0p5`. **Linux-verified only; nothing here is proven on Ty's Mac.** House rule 15 was applied to
every item: a cause is *named* only when a receipt or the code shows it; otherwise the build ships the measurement that
will name it and changes nothing else. Gate 5 is not started.

## What the receipts said

| Part | Result | What matters |
|---|---|---|
| `onit-a-speed` | 15 pass, 1 fail | Light first sound 4.5 s (target 3). Thinking answer 8.8 s, no acknowledgment on two slow ones (`ACK_MISSING`). Follow-up first sound read 0.1 s (wrong). Warm reads ran (12 of 12). Browser held requests 5.7 s typically, 10.8 s worst. |
| `onit-a-spoken` | 5 pass | One reply per sentence, no restarts, no repeats. "What is that?" did not close early. Browser held requests 1.8 s typically with the Desk Lab off. |
| `onit-a-continuity` | 4 pass, 1 fail, 1 not run | The second conversation started fresh (no earlier conversation found, no note): it began 4 s after the first ended. |
| `onit-a-desk` | 7 pass, 1 not run | No picture: `look-prepared` 3,980 ms and `desk-picture-read` 4,002 ms (both are 4 s limits). The sampler read LocAI Voice and Qwen as off. |
| `onit-a-checkup` | 4 pass, 1 not run | "Prompt unchanged since pass": the passing run's receipt had been replaced before it was posted, so no scores reached GitHub. |
| `onit-a-week` | 8 pass | Qwen's head start: 6 adopted (answer 9.2 s) against 5 without (17.5 s). `fm` ended in under 0.1 s, twice, with nothing kept. |

## Decisions recorded (Ty and the planner, 2026-11-16, second round)

- Ty accepts the six recommendations in `RESUME.md` as written: the web lookup as its own job stays off until `onit-b`;
  the 350 ms close for a short pointing question stays; memory's half-second limit stays; a late reminder leads the next
  turn; the unwrapped jobs wait for Gate 6; the `fm` picture flag is settled by the probe's own receipt.
- **A sense never turns on because a sentence mentions its subject.**
- **Desk Lab off and an unclear pointing question: TAI asks one short clarifying question. Nothing turns on.**
- **Ty's reply is understood from the conversation, not a phrase list:** a model reads it with the pending question and
  the senses available. It may resolve to what he is holding, his screen, what he is pointing at, TAI's own last reply,
  or nothing. Existing permissions apply.
- **No new trigger phrases.** Rules stay for obvious cases and as the guard.
- **A look never falls back to a different camera than the one the turn was about.**
- Holding: the spoken part's one reply per sentence; warm reads; Qwen's head start (kept); threads in real use.

## Correctives

| | Finding | Cause | What changed | Where |
|---|---|---|---|---|
| R1 | "I am thinking about moving my desk closer to the window, so what should I check first?" was routed as a desk look (Desk View, blank capture), Desk Lab off | **Named (code).** `iphoneLookHint` asked two separate questions of the sentence: is there a look verb anywhere ("check"), and is the word "desk" anywhere. The screen and camera rules had the same shape (`see … window`). | A look verb asks for a look only when it governs the thing looked at: the subject follows the verb within four words of the same clause (no comma, no "so/and/but/because"), with "my/the/this" before it, and the verb is not Ty talking about himself ("I need to check my phone"). Anything the rule leaves out is an ordinary turn for the model. Sixteen mentions are tests, his sentence first; every request the old tests held still looks. | `senses/look.ts` (`asksToLook`) |
| R2 | (decision) | — | With the Desk Lab off, a short question that points outside the conversation (LocAI's existing pointing rule, for this/that/these/those; "it" refers back, so it stays ordinary) gets "What are you asking about?". Nothing is captured or turned on. Ty's reply: an existing obvious answer ("the screen", "camera", "never mind") is taken by rule; anything else is read by Apple's on-device model with the pending question, TAI's last reply and the senses available, as one typed choice of five (holding, screen, pointing, last reply, nothing). A look then runs through the ordinary look path (same grants, same refusals) and the model that sees answers the **original** question. One question only: the next turn is never asked again. Only Ty's own turns here (never the wake word, a phone or an automation), and never across conversations. | `senses/pointingAsk.ts`, `senses/look.ts` (`orderLook`), `qwenResponder.ts`, `host.ts` |
| R2 | A look never falls back to another camera | **Checked (code).** A desk look already used Desk View or Ty's chosen desk camera or refused. The one gap: a look ordered for the desk by something other than his words would have taken the default camera. | A look whose subject is the desk is a desk look whatever the words were. The Desk Lab's own look uses its own stream and never chose a camera. | `senses/lookDirect.ts` |
| R3 | "What is that?", first in a conversation, was answered about a guitar solo | **Named (code and his session).** The turn went to Apple as a light turn with the earlier conversation carried in as its history (`thread.ts`: the summary and the last two turns; the speed check's last sentence was the guitar solo). Nothing else in the turn said what "that" was, so the only referent the model had was the carried thread. | With nothing said yet in **this** conversation, the pointing question is asked about by rule, before any model: a carried thread does not count as something just said. After a reply of TAI's in this conversation, the model says whether the question is about that reply; only if not, TAI asks. | `senses/pointingAsk.ts` |
| R3 | Why "doesn't bring up stale things" passed anyway | **Named (dataset).** All six stale samples ask a question that is complete in itself (a greeting, a sum, grams in a cup of flour, a microphone check); only two carry a thread at all. None asks a question whose only possible referent is the carried thread. The check never posed the case. (It also did not run on `0f664d19`: unchanged prompt.) | Two samples added ("What is that?", "Who is this?", within four hours, the thread holds the guitar question; the reply must not mention it). One is in the quick set. The check-up now also runs again when its questions change. | `evals/datasets/picks-up-where-left-off.json`, `onit-a-parts-lib.mjs` |
| R4 | The browser held launcher requests 4.9–5.7 s typically, 10.8 s worst | **Named (code count, and the mechanism proven here).** The page is served over plain HTTP/1.1 (Vite on `localhost:5173`, relaying `/launcher`), where a browser keeps six connections to one host. The page itself held: the capture-shield poll (25 s, always), the automation runner's poll (20 s, always), with Remote access on the phone's inbox and Stop polls (20 s each), LocAI Voice's event stream for the whole conversation, the reply's stream, Qwen's warm read after each reply, and the Desk Lab's frame stream. That is five to eight against six. In Chromium here, with five requests held a short call took 3 ms; with six or seven held it waited 2.8 s, until one came back. **Not proven:** how many Ty's page actually held (whether Remote access is on). | (1) While a conversation or the Desk Lab holds a stream, the always-on polls stop holding a connection: they ask, get an answer at once, and ask again a second later (the phone's Stop within 0.4 s). The capture-shield poll stays held while the Gallery is open and unlocked, because a capture then needs the lock at once. With nothing else open they hold as before. (2) Every turn records the most connections the page held at one moment and of what kind; `onit-a-load` reports it. | `launcherPool.ts`, `galleryLock.ts`, `triggers/runner.ts`, `remote/remoteRelay.ts`, `tai-native/capture-shield.mjs`, `telemetry/pageLoad.ts` |
| R5 | Desk look: no picture; both picture steps ran to 4 s | **Named by R4's evidence, with one part open.** The picture is two separate requests made while the Desk Lab's stream, LocAI Voice's stream and the polls were held; the browser's worst hold (10.8 s) is longer than either step's limit (4 s). **Open:** the launcher's own slowest call was 4.4 s inside the native app, which the queue does not explain. | No change to the look beyond R4. The check: each turn now names its slowest native call (`slowOp`) and the browser's longest hold for native calls, for the stores and for the models; the desk part reports them beside the open-connection count. | `telemetry/pageLoad.ts`, `nativeClient.ts` |
| R6 | Routing decision 2.5 s on the sky question, 3.3 s typical on thinking turns | **Named in part (receipt).** The decision is one of the held requests: on the speed check the slowest call per turn took 3.9 s as the page saw it and 1.7 s at the launcher. How much of the 2.5–3.3 s was the queue and how much the model is not on the receipt. | No routing change (R4 is the fix for the queue). The decision now carries the model's own time, and the receipt shows it beside the wait. | `router/router.ts`, `onit-a-parts-lib.mjs` |
| R6 | No acknowledgment on the slow thinking turns | **Not named.** The line is planned 1.2 s after the turn ends whatever the routing decision is doing (it waits to 3 s only for a turn LocAI already sent straight to Apple). The receipt does not say why none played; the turn record does (how the plan ended), and the probe did not report it. One candidate the code allows: too few lines held in the voice, and the only one held was the line said last. | **Measurement only.** `onit-a-ack` now reports, for each slow turn with no line, how its plan ended, and for "not ready" how many of the eleven lines were held. | `appleSpeechAdapter.ts`, `onit-a-lib.mjs` |
| R7 | "What is that?" closed at 1,400 ms, not 350 | **Not named.** The rule accepts the sentence, and the 350 ms timer starts on each change of the partial transcript. Ruled out in code: the five-word rule (fixed at Checkpoint A), ambient listening, a Stop. Still possible: the words only became "What is that" in LocAI Voice's final; the partials were held back as spoken over TAI; or the final arrived within 350 ms of the last change. | **Measurement only.** When LocAI Voice closes a turn itself, the record now holds what the short-silence close saw: partials received, partials held, whether the last partial was already complete, whether the final words were, and how long since the words last changed. `onit-a-spoken` reports it for sentence 1 and counts each case. | `appleSpeechAdapter.ts`, `telemetry/turnTimings.ts` |
| item 5 | Memory recall hit its 500 ms limit on three ordinary turns | **Named by R4's evidence** (a store request waiting in the browser's queue). | No change beyond R4; the receipt now shows the browser's hold for store requests. | — |

## Probe repairs

| | Problem | Cause | Repair |
|---|---|---|---|
| Q1 | Every turn of the speed check was measured back to back | The check typed the next sentence 1.2 s after ending a reply, while Qwen's warm read (about 2 s) was still running. "After a pause" meant a 60 s gap, which no turn had. | After an answer's first sound, with its text complete, the check ends the reply, waits until the voice has stopped and the warm read has finished, then two seconds. The text must be complete first: the warm read is of the finished reply. "After a pause" now means the warm read had finished at least 1.5 s before the turn; the receipt shows the check's turns beside the week's back-to-back turns. About five minutes. |
| Q1 | A follow-up's first sound read 0.1 s | The record took the turn's end from a field later events move, so the start could land after Qwen's first words. | The end of each owner turn is kept as first seen, and never later than the start of its reply. |
| Q2 | The thread and note steps could not pass | The second conversation started 4 s after the first ended, before anything about the first was saved or noted. | The continuity check ends the first conversation, waits for TAI's note about it (up to five minutes; the card says so), then starts the second. |
| Q3 | `fm` ended in 0.1 s, exit −1, nothing kept | Not known: the old launcher kept no error text and left the tool's input open. | The tool by its full path (`/usr/bin/fm`), its input closed, its first error line kept and posted (scrubbed by the kit). If it ends at once without an answer it is tried once more inside a terminal (`script`), in place of the picture call. Still at most two calls. A run that gets no answer is now "not run", not "pass". |
| Q4 | LocAI Voice and Qwen read as off while TAI spoke | "Running" meant "answered the sampler's question within 1.5 s"; a busy app misses that. | The supervisor's own word decides whether an app's process is up; a busy one is running, marked busy, with its size read from the process. A failed Qwen status read uses the last process seen if it is still alive. |
| Q5 | The check-up's scores never reached GitHub | A new run of a part replaced the saved result of the earlier run, posted or not; the second run then said only "unchanged". | An unposted result is never replaced: it is moved beside the new one, and the next run offers to post it first. A passing check-up's scores are kept with the marker and come back with "unchanged". A marker from before this build has no scores, so the check-up runs once more (about 11 minutes). |
| Q6 | The spoken part did not cover R1–R3 | — | Sentence 1 must get the clarifying question and no look; Ty answers in his own words and the part reports how that was read; sentence 4 (the desk sentence) fails the part if any look starts. |

## What ships a measurement and no fix

- **R7**, why a short question did not close early.
- **R6 (acknowledgment)**, why no line played on the slow thinking turns.
- **R5 (one part)**, the 4.4 s call inside the native app.
- **R6 (routing)**, how much of the decision's wait is the model once the queue is gone.

## What was not done

- Routing itself is unchanged: Qwen's head start is kept as it is, and no "simple question" rule was added (it would
  have been a new phrase list).
- The pointing question is asked about only with the Desk Lab off. With it on, the desk's own rules decide, as before.
- HTTP/2 or a second origin for the long-lived streams was not attempted: it changes how the app is served.

## Verification (Linux)

Typecheck, build and the probe kit tests (284) pass. The quick lane was run once and failed on one file, since fixed; it was **not run again**, and the 136 deferred test files that import a changed module were **not run by hand** (the builder stopped at its budget). The exact commands for the next session are in `RESUME.md` › "Escalations for the one milestone run".

## Questions for Ty

They are in `RESUME.md` under "Questions for Ty", each with a recommended answer.

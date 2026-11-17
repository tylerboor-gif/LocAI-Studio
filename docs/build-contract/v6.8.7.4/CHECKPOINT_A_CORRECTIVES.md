# v6.8.7.4 Owner Checkpoint A — correctives and probe repairs

Built on Ty's `onit-a` receipt for `0333ebb6` (issue #101: 18 pass, 3 fail, 4 not run), his turns export and one desk
session. **Linux-verified only.** House rule 15 was applied to every item: a cause is called *named* only when the
receipt or the code shows it; where neither does, the build ships the measurement that will name it and fixes nothing.

## Decisions recorded (Ty and the planner, 2026-11-16)

| | Decision | In this build |
|---|---|---|
| B | Follow-ups go straight to Qwen | The run that took the routing decision alongside is removed from the turn path, the speed script and the probe. |
| D | Looks stay on Qwen until Ty has seen both on a real desk picture | Unchanged. C8 gives him the side-by-side. |
| G | Cache checkpoints stay at 512 / 8 until C5 is explained | Unchanged. |
| H | Picture turns keep no cache reuse | Unchanged. |
| I | Fix audit contradictions C4 and C8 now | Done: TAI's style line now says "answer a complete question; ask one short question only when the intent is unclear"; the line that always named Apple Cloud is gone (the capability list names it only while it is on). The rest waits for Gate 7. |
| J | Save the rolling summary when a conversation ends | Done, when every turn it covers is that conversation's and none came from a private source; otherwise the summary is written as before. |
| K | Carried turns may reach Apple's private cloud after the explicit-only screen | Done: a carried turn about health, money, another person or mail is withheld from a private-cloud request. |

## Correctives

| | Finding on Ty's Mac | Cause | What changed | Where |
|---|---|---|---|---|
| C1 | The look waited 9.4 s on notices and 7.6 s on memory before anything looked; the line said was a thinking one | **Named (code).** The desk was the innermost step of a turn, behind every step that only gathers words. The line is chosen from what the turn is doing, and the turn only learned it was a look after those waits. | A look is now the first thing a turn of Ty's reaches: it says it is looking, takes the picture, and marks the turn so notices and memory do not hold it. | `senses/deskFirst.ts`, `host.ts` |
| C1 | The picture steps ran to their 4 s limits twice | **Not named.** LocAI Senses answers this request from memory at once (`ObjectLiftModule.swift`), so the time went between the page and Senses: this page's thread, the browser's queue, or the launcher. Linux cannot tell which. | **Measurement only.** Every turn now records where its slowest launcher call spent its time (`load`), and `onit-a-load` names the place. | `telemetry/pageLoad.ts`, `nativeClient.ts` |
| C2 | "What's this?" never closed early | **Named (code).** The early-close rule needed five words. | A short question that points at something ("what's this", "who is that") closes after the short silence. | `floor/finishRule.ts` |
| C2 | "What", "Whats", "What's this?" started four replies | **Named (code).** Every revision of a closed turn started a new reply at once. | The old reply stops at once; one new reply starts when the words have stopped changing (350 ms for a complete request, 700 ms otherwise). One acknowledgment per owner turn. | `appleSpeechAdapter.ts` |
| C2 | The next reply waited 12.8 s for a cancelled one | **Named (code).** A new reply waited without limit for the old one to finish tidying, and the old one was stuck in a call that ignored its cancellation. | The old reply gets 250 ms; the interruption itself is timed under its own name. | `appleSpeechAdapter.ts` |
| C3 | Apple's session took 14.3 s to open on a light turn | **Named (code), partly.** The sessions were opened at warm-up without the handover note, so the first turn carrying the note reopened one on the turn's path (0 on the speed check, where no note existed yet). Why a reopen took 14 s is the same unknown as C1's picture. | Sessions open with the note at warm-up; a reopen on a turn is recorded with its reason. | `brains/appleBrain.ts` |
| C4 | "senses" cost 1.2 s typical, 9.4 s worst | **Named (code).** One launcher read per Qwen turn, to choose one sentence of the prompt. | Only a calendar turn reads; others use what LocAI already holds and refresh behind the turn. | `senses/senseContext.ts` |
| C4 | Notices 9.4 s; memory 3.6–7.6 s | **Named (code)**: both were awaited without limit. | Notices: at most 150 ms, then the list as last read (a late reminder leads the next turn). Memory: at most 500 ms, then the turn goes on without it and says so in its record. A pointing sentence recalls nothing in a continued thread. | `triggers/nextConversation.ts`, `memory/withMemory.ts`, `recallTopic.ts` |
| C5 | Warm-read counters all 0 | **The counters were wrong; the reads ran.** Evidence: first turns arrived with 708 cached tokens and later ones with 1,432, neither a multiple of the 512 checkpoint, which only a warm read's own checkpoint produces. The counters lived in Qwen's worker and start at 0 with each worker start. What restarted the worker is not proven. | The launcher keeps its own count; each Qwen turn records what became of the read before it. `onit-a-warm-read` reports the cached share back to back and after a pause. | `locai-qwen-service.mjs`, `qwenResponder.ts` |
| C6 | Voice start 4.0 s on Qwen's turns, 0.1 s on Apple's | **Not named.** By elimination it is not the acknowledgment (that line ends before Qwen's first words) and the pattern fits synthesis competing with Qwen still writing, but nothing measured it. | **Measurement only**, per turn: first words to the voice request, time behind the acknowledgment, the launcher's queue and synthesis times, first-sentence length, whether Qwen was still writing. `onit-a-voice-start` names the largest part. | `appleSpeechAdapter.ts`, `locai-tai-services.mjs` |
| C7 | Three slow turns had no acknowledgment | **Named (code).** One line whose audio was not held yet silenced the whole row. | The next ready line is said, never the last one; "One moment." when no line of the row is ready. | `floor/acknowledgment.ts` |
| C7 | A quick light turn had one | **Named (code), reduced.** A turn whose route was still unknown at 1.2 s got a line. With C4 the route is normally known by then; it can still happen. | No rule change. | |
| C7 | Ty heard one line four times; the records showed two | **Not named.** | The record is written when a line is asked for, marked heard on LocAI Voice's own report, and marked when the launcher's own count says it repeated the line before. | `appleSpeechAdapter.ts`, `telemetry/*` |
| C8 | Apple against Qwen on a real desk picture | | The Workbench's picture trial offers "The last desk look's picture": Apple is asked the same question about the same picture, beside Qwen's time and answer from the look itself. The picture stays in the page; a large one is made smaller there. | `ApplePictureTrial.tsx`, `senses/lastLook.ts` |
| C9 | Qwen's head start | The receipt had one adopted, none dropped: too few to judge. | **Report only** (`onit-a-head-start`): adopted, dropped and their costs over seven days. Not removed. | probe |
| — | 0 conversation starts recorded | **Named (code).** The record had no `id`; the store refused it and the whole batch with it. | Fixed. | `floor/conversationStart.ts` |
| — | Health and the probe disagreed on follow-ups | **Named (code).** The probe went by the script's label, Health by what LocAI did. | One rule (what LocAI did); both show how many turns each figure rests on (`onit-a-kind-counts`). | `turn-measures.mjs` |

## Probe repairs

| | Repair |
|---|---|
| P1 | `onit-a` is six parts with their own receipts: `onit-a-speed`, `onit-a-spoken`, `onit-a-continuity`, `onit-a-desk`, `onit-a-checkup`, `onit-a-week`. |
| P2 | The speed check moves on once an answer's first sound has played and its text is complete; the reply it ends is marked `script-ended` and is not counted as never heard. The receipt carries the real duration. |
| P3 | Every step's limit is at least 15 minutes against estimates of 1–4. A step that waits for Ty rings and says so, and `r` reads the last run again without resetting its marker. |
| P4 | Five fixed sentences read aloud measure finish-detection, cut-offs, restarts and conversation starts on real speech. |
| P5 | The check-up runs only when the prompt text changed since the last passing run on that Mac (it changed in this build: decision I). |
| P6 | `onit-a-pcc` times `fm respond --model pcc` on LocAI's own sentence and one synthetic picture, at most two calls, beside the existing route's times from Ty's own turns. Report only. The `--image` flag is a guess: if `fm` refuses it the step reports the exit code. |

## Only a Mac can prove

Every time above. That the look now starts at once and where its picture's time goes. That a revised sentence makes one
reply. Whether the early close on a short pointing question raises cut-offs. That the Swift is unchanged (no Swift file
changed in this build). What `fm` accepts for a picture.

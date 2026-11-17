# v6.8.7.4 — final corrections before the close

Built on Ty's `onit-b` receipts for `940bfeea` (issue #101: speed, spoken, jobs, mac, continuity, check-up, desk, week),
read in full, and the heartbeat results the planner relayed (that receipt never posted). **Linux-verified only; nothing here
is proven on Ty's Mac.** House rule 15 was applied to every item: one cause each, named from a receipt or the code, and no
test was weakened. Gate 7 (the documentation of the close) is not done here; a separate session does it after Ty's probes.

## Where `940bfee` stood

| Settled | Missed |
|---|---|
| Spoken: 6 of 6 heard and replied, no swallowed words, quit asked and declined. Continuity: thread carried after 5 minutes, note loaded on both first turns. Check-up: new layout at least equal on every skill. Desk: acknowledgment 1.7 s, answer 8.8 s. Mac sense; governor. Qwen reuses 82% of his prompt (read 1.8 s). Follow-up answer 3.2 s. Light turn 3.0 s (3 turns, memory warning). | Thinking answer 6.1 s (target 5). Replies never heard 15.3% for the week (21 of 27 from before reasons were kept). |

## Ty's answers to the round-3 questions (recorded)

1. Early close stays off.
2. A spoken "yes" approves quitting an app only within about 15 s of the question that names it.
3. Agreed (a check-up Ty starts runs under pressure; one nobody asked for waits).
4. Agreed; the setting reads "Off (your own Say automations still speak)".
5. Changed: the handover note and noticing (Apple's on-device model) run under "warning" and wait only under "critical".
   Qwen work and check-ups Ty didn't ask for keep waiting under "warning".
6. Agreed; the mute read is carried to a later build.
7. Agreed (Speaking up has its own quiet hours).
8. Agreed on both. Remote access was on during the runs, unused.

## Corrections

| | Finding | Cause | What changed | Where |
|---|---|---|---|---|
| C1 | In `onit-b-jobs`, "What time is it?" ended the lookup job (3 created, 2 cancelled, 1 done); it never resumed | **Named (code).** The job machinery cancelled a job whenever the turn it belonged to ended (`spec.signal` → `cancel(…, 'turn-ended')`). The time question replaced the lookup's turn, so the job died with it. | **The machinery's rule:** a turn ending never cancels a job. The job is released from that turn (its waiter gets `JobReleased`), held while a turn is in progress (stopped and put back, or kept from starting), resumed afterwards, and delivered like any job Ty asked for (said when the conversation is quiet, else a card). Only "never mind" and Stop end a job. A look released from its turn is a card, never said (`turnOnly`). The private-cloud job now runs on its own signal and its result is the answer. **Ty's decision:** a quick web lookup is never a job (it is part of its turn again; lookup-as-a-job stays off). No job types were added. The launcher's store now keeps `why`, `held` and `released` (it dropped `why`, which is why that receipt counted 0 "never mind" cancels). "Rewrite now" on TAI's note is now a job Ty asked for: before, it was filed as TAI's own idle work and waited for two idle minutes despite its name; it is the close probe's job. | `jobs/queue.ts`, `jobs/inTurn.ts`, `jobs/conversation.ts`, `browser/webLookup.ts`, `brains/cloudLane.ts`, `senses/withDesk.ts`, `brains/hybridBrain.ts`, `memory/handoverNote.ts`, `TaiHandoverNote.tsx`, `scripts/tai-store/activity.mjs` |
| C2 | Qwen's first spoken piece doubled (median 91 → 182 characters); `LARGEST_FIRST_SENTENCE_BEING_WRITTEN` | **Named (receipt and code).** The voice was asked for nothing until a whole first sentence was written (`SpeechSegments` cut only at `.`, `!`, `?` or a new line). | A streamed reply's **first** piece ends at its first natural break (a comma, semicolon or colon followed by a space, or a spaced dash) once it has 24 characters; every later piece is still a whole sentence. Each turn records how the first piece was cut (`voiceStart.firstCut`). | `speechSegments.ts`, `appleSpeechAdapter.ts`, `telemetry/types.ts` |
| C3 | No wake beat after a 3-minute sleep from the Apple menu; no beat of any kind in the 288 s after waking (`WAKE_BEAT_NOT_SEEN`) | **Named (code; matches the receipt).** The wake test was "this 60 s tick arrived more than two minutes late". A browser fires an overdue timer at wake, so the tick was late by the sleep minus what was left of its minute: after a three-minute sleep, 120–180 s, often not over 120. Then neither rule fired (no wake; the 15-minute timer was not due) and the following ticks were on time, so nothing beat. A test reproduces it: a three-minute sleep just after a tick gives exactly 120 s of lateness. | The heartbeat looks at the clock every 15 s and calls a gap of more than 100 s since its last look a wake (well above a hidden page's once-a-minute timers). A page coming back into view or getting focus looks at once. The gap that made the wake is kept (`heartbeat.gapMs`). | `standing/heartbeat.ts`, `standing/live.ts`, `scripts/tai-standing/state.mjs` |
| C4 | The start-up beat count rose within 28 s, but "last beat" still read as the earlier timer beat (`LAST_BEAT_REASON_NOT_START_UP`) | **Named (code): the order the state is written.** The beat was counted as its first act, but its state (when, why) was saved only after all of the beat's reads had finished. The probe read the new count beside the old reason. The probe's reading was right. | The beat's state is saved before its reads run; the count follows the save. | `standing/heartbeat.ts` |
| C5 | Ty's answers 5, 2 and 4 | — | **5:** the governor has three kinds of TAI's own work: `apple` (the note, noticing) waits only under critical; `idle` (Qwen's work, the brief) and `checkup` (one nobody asked for) wait under warning too. Noticing, which the governor never held before, now waits under critical. New counts: `appleHeld`, `appleRanUnderWarning`. **2:** the approval lasts 15 s (launcher and page); a later yes gets "That yes came too late…" and quits nothing; a "no" needs no window. **4:** the label. | `governor.mjs`, `service.mjs`, `noticer.mjs`, `locai-tai-services.mjs`, `standing/client.ts`, `jobs/client.ts`, `quitApp.mjs`, `standing/macTurn.ts`, `TaiAllowed.tsx` |
| C6 | `fm` cannot reach the private cloud: "Private Cloud Compute is not available in this context. Please use the Terminal app." | **Recorded.** Apple allows its private cloud to `fm` only from the Terminal app. | The shortcut stays the route. The close's week part makes one on-device `fm respond` call on LocAI's own fixed sentence, report only (`onit-close-fm`). | `onit-close-lib.mjs` |

## Probe runner repairs

| | Problem | Cause | Repair |
|---|---|---|---|
| R1 | A step's time limit counted the time it waited for Ty; a timed-out step's question kept the terminal, reappeared after the receipt and blocked "Post it?" | The kit's limit was one timer from the step's start, and a step's question (`readline`) could not be cancelled. | The clock stops while Ty's question is on the screen. A step that times out aborts its own question (the question takes a cancel signal) and its own waits (`ctx.signal`; `ctx.sleep` rejects at once). "Post it?" is never behind an orphaned question. |
| R2 | Waits could be silent | — | The kit prints "… still working (N s of this step so far, limit L s): what" after 30 s of silence and every 30 s after, never over Ty's question. The close's waits say what they wait for when they start and every 30 s. |
| R3 | Ty's Say automation was spoken and the speaking-up counters never saw it | **Named (code).** A Say went straight from the automation runner to the voice; only TAI's own speaking-up lines were counted. | A Say that is spoken counts `spoke` and notes "TAI said this: you set it" on the board; a Say Stop dropped counts `droppedByStop`. |
| R4 | A look on Ty's answer to "What are you asking about?" failed the spoken part | The step failed on any look. | Only a look on the fixed sentences (or his "no") fails; a look on his answer is reported (`answerLooked`). |
| R5 | `NO_MAIL_MARKER` | Mail for the brief was not switched on. | The Mail step is left out of the close. |

## The close probe (`onit-close`)

| Part | Checks | Ty does | Honest time |
|---|---|---|---|
| `onit-close-speed` | C2: thinking turns only (five light, five thinking, in the check's order), the first piece's cut, cached tokens | Health › Feels fast › **Thinking turns only** | about 2½ minutes |
| `onit-close-jobs` | C1: the note job is held by a turn, resumes, finishes and is delivered; no web lookup | Voice conversation on; TAI › Memory › **Rewrite now**, then at once say "What time is it?"; wait | about 2½ minutes |
| `onit-close-heartbeat` | C4 start-up beat (and last), R3 Say counted, C3 wake beat with its gap, a notification, R1/R2 by running | Set a Say three minutes ahead, then restart LocAI; sleep the Mac about 2½ minutes; click a notification if one shows | about 8 minutes |
| `onit-close-week` | The week as before; the governor's counts and idle answer (C5); one on-device `fm` call (C6) | Nothing | about 1 minute |

**Parts that passed on 940bfee and are not run again, and why:**

- **Spoken** (passed 6 of 6). This round touches the quit (only a *late yes* is now refused; the asked-and-declined path it
  measures is unchanged, and a "no" needs no window) and the probe's look rule (R4, which only stops a false failure).
- **Continuity** (passed). The note may now run under "warning" instead of waiting (sooner, never later); "Rewrite now" and
  turn holds do not touch TAI's own note after a conversation.
- **Check-up** (passed). Untouched: a check-up nobody asked for still waits under "warning"; one Ty starts runs as before.
- **Desk** (passed: 1.7 s / 8.8 s). Touched in two ways that cannot slow it: the look is marked a turn-only job (it matters
  only if its turn is replaced), and C2 may start the answer's voice earlier at a natural break. C2 is measured in the speed
  part on the same voice path. Not re-run to keep Ty's time under 15 minutes; it can be run with `onit-b-desk` (about three
  minutes) if he wants the figure.
- **Speed's light and follow-up turns** (passed). C2 touches them the same way (only earlier); the planner's close runs the
  thinking turns only.
- **Mac sense and governor** (passed). The governor changed, so its count and idle steps run again inside `onit-close-week`
  (no action, seconds). The Mac sense did not change.

## What was not done

- The share of replies never heard (15.3% for the week; 21 of 27 from before reasons were kept) has no correction in this
  round: the week's figure is still made mostly of turns from earlier builds. `onit-close-week` reports it again.
- Which requests become jobs ("size decides") is the Hub build's design (RESUME); nothing of it is built here.

## Verification (Linux)

See `RESUME.md` › Escalations for the runs on the candidate's code.

---

# The last corrective (2026-11-17, after Ty's `onit-close` receipts on `f435c808`)

Ty's answers to the round's questions 1–3: **accepted as recommended** ("Rewrite now" is a job Ty asked for; the voice
starts at the first natural break; a job whose turn is talked over is finished and delivered).

## What the close showed on `f435c808` (issue #101, and the planner's relay)

| Part | Result |
|---|---|
| `onit-close-speed` | Thinking answer **3.95 s** (target 5 s, **met**); acknowledgment 1.2 s (met); Qwen reading his prompt 1.8 s (target 1.5 s; **accepted as is**). The first spoken piece was cut at a natural break on 5 of 5 Qwen turns (median 58 characters). |
| `onit-close-heartbeat` | Start-up beat, wake beat and speaking up: pass. |
| `onit-close-week` | `fm` on-device answer in 1.0 s. |
| `onit-close-jobs` | **NOT RUN, `NO_JOB_TURNS_FOUND`**: no "Rewrite now" job in the jobs table (`jobsAsked 0`), 1 turn, no time question; it waited 180 s. On Ty's Mac, with a voice conversation open, "Rewrite now" left "Writing my note for next time" on **Waiting** for over five minutes, twice. In `onit-b-continuity` (`940bfeea`) the note step also waited its full 300 s and found only a 29-minute-old note. |

## J1 — the one product fix (house rule 15: the cause first)

**Which hypothesis.** Not the first. The second, in part, and a product cause beside it:

1. *A turn token that never ends* — **not supported by the code.** Both places that begin a turn
   (`appleSpeechAdapter.ts` `speakReply`, `jobs/conversation.ts` `withJobs`) end it in a `finally`. Every wait between
   them is bounded (each spoken piece 90 s, the acknowledgment's guard, the previous reply's settle) except the brain's own
   answer, and a hung answer is a silent TAI; every other turn of the close was answered. A job held by a turn also says
   "Waiting while you talk." on its card, which is not what Ty saw.
2. *The product cause, named from the code:* **TAI's own note pass held the one heavy slot while it only waited.** After
   a conversation ends TAI rewrites his note as his own work (origin `heartbeat`). Once it starts it is a *running* heavy
   job for as long as it waits for the Mac-side noticer to be idle (`noticerIdle`, up to five minutes). With a voice
   conversation open the noticer reports `active`, so that wait always runs the full five minutes and then writes
   nothing. The queue's rule 3 ("jobs Ty asked for outrank the heartbeat's") only **ordered** the queue: nothing put a
   running job of TAI's own back for one Ty asked for. So "Rewrite now" sat on "Waiting", with **no reason on its card**,
   for up to five minutes, behind a job with the same title. This fits the five-minute waits and the continuity step's
   full 300 s. **Check output naming it** (the new test with the real note code, run against `f435c808`'s queue):
   `FAIL v6874.close.j1_rewrite_now_is_never_held_by_tais_own_note_pass — Ty's job starts at once (was: queued · no reason)`.
3. *Why the probe saw nothing:* it reads the page's jobs only through the launcher's table, and it counted only note
   jobs **created after its question appeared**. A "Rewrite now" pressed before that and still waiting (the button stays
   disabled, "Rewriting…", while it waits, so it cannot be pressed again) was invisible to it, and it could not say why a
   job waited. Which of these Ty's run was is not provable from the receipt; the re-run prints it.

**The change (one rule, plus what the planner asked for).**

| | What changed | Where |
|---|---|---|
| Rule 6 | TAI's own heavy work never holds a job Ty asked for: when one is waiting, a running heavy job of TAI's own is stopped and put back (it starts again afterwards). A turn still comes first. | `src/utils/tai/jobs/queue.ts` |
| The card says why | A queued job always carries why it waits, as a fixed code (`waitReason`: `turn`, `heavy-job`, `quiet`, `idle`) and in words on its card's line: "Waiting while you talk.", "Waiting for "…" to finish." (the job named), "Waiting for a quiet moment after you spoke.", "Waiting until the Mac is idle." Once it runs, the reason is gone. | `jobs/queue.ts`; the board shows it unchanged (`TaiJobs.tsx`: state word · progress) |
| The probe reads it | The launcher's jobs table keeps `waitReason` (an unknown value is dropped). | `scripts/tai-store/activity.mjs` |

## The re-run: `onit-close-jobs`, rewritten

- **One instruction, one y, about three minutes.** Start a voice conversation, press **Rewrite now** in TAI › Memory,
  answer y. Nothing to time: Ty may talk to TAI or not. Whether a turn held the job is reported (`jobHeld`), not required.
- **The launcher cannot start the job** (the queue and the note's writer live in LocAI's page; the launcher has no way to
  ask the page to do something, and building one is not a corrective), so it is **one button press**.
- **Every 15 s** it prints the job's own state and the line on its card (and, while it waits, the heavy job running).
- **Never more than three minutes in all** after the y; then it reads the turns and posts.
- It sees a "Rewrite now" still waiting from before the part (`jobBeforePart`), and whether TAI's own note pass was
  running when Ty answered (`ownPassRunningAtStart`).
- Verdicts: pass `WRITTEN_AND_SAID` / `WRITTEN_AND_ON_THE_BOARD` (or `HELD_RESUMED_AND_…` when a turn held it). A job
  still waiting at three minutes fails **named by its card's reason**: `STILL_WAITING_WHILE_YOU_TALK`,
  `STILL_WAITING_FOR_ANOTHER_JOB`, `STILL_WAITING_FOR_A_QUIET_MOMENT`, `STILL_WAITING_FOR_IDLE`,
  `STILL_WAITING_NO_REASON_GIVEN`; or `STILL_WRITING_AFTER_THREE_MINUTES`, `RESULT_NOT_DELIVERED`, `A_TURN_ENDED_THE_JOB`.
  No job at all: `NO_REWRITE_JOB_FOUND`.

## Grid items on this branch (one each)

| | Item | Done |
|---|---|---|
| G10 | Grid question 10: the metadata preflight stopped on three undeclared claims | `v6874.g6_allowed`, `v6874.g6_today`, `v6874.g5_whats_running` added to `SUITE_INTENT["mounted-ui"]` (`planIntent.ts`). `node scripts/preflight.mjs`: **`PREFLIGHT_METADATA_PASS`** (495 tests). |
| G9 | Grid question 9: `v686-macos27-readiness` counted one `#if LOCAI_SDK_27` block | `AppleModelModule.swift` has **three** (the context size and token counts; the picture trial's two). The check counts directives (a comment naming one is not a block) and takes the grid branch's own `#else` check word for word. Passes. Merging the grid branch after this one conflicts in this one file (simulated); the resolution is this branch's version, which is the grid's file plus the count. |
| G8 | Grid question 8: instruction senders with no registry entry | `noticer.mjs` and `pickup-routing-cost.mjs` already had entries; `src/utils/tai/senses/pointingAsk.ts` (this build's) did not and now does. The routing-cost probe takes its light instruction from `persona.ts` (Apple's compact rendering, bundled the way it already takes the router's) and carries no "You are TAI" of its own. `tai-persona-registry`: **passes** (was 2 failures). |
| G5 | Grid question 5: two "known limit still reproduces" checks failed because the limit is fixed | The energy-gate scenarios `S8-music-in-room-*` and `Y3-stereo-voice-on-channel-1` now say ordinary words ("how about reverb", which only the energy gate can carry); new `S8-music-in-room-60s-says-wait` and `Y3-stereo-voice-on-channel-1-says-wait` report the command-word path as **handled** (asserted correct). **Not run here:** the simulation needs Swift, and installing Apple's Linux Swift was refused in this session; the JS twin of the rule (`interruption-words.mjs`) agrees (ordinary three words: not carried; "wait …": command). The grid or the sandbox runs it. |
| Q4 | Grid question 4: desk routing for "Where do I start?" | **Carried to the post-Hub Desk build** (recorded; nothing changed here). |

## Tests whose expectations followed this round (none weakened or removed)

- `v6874-jobs.ts`: the queue-order check's already-running job is now an automation's (a running job of TAI's own is
  put back for one Ty asked for, rule 6, which `v6874-close.ts` proves).
- `onit-close.test.mjs`: the jobs part as rewritten (a job that finished without a turn holding it now passes; a waiting
  job is named by its reason).
- `tai-voice-bargein.ts`, `v686-macos27-readiness.ts`: G5 and G9 above.

## What was not done

- The page writes each job row to the launcher without waiting, so two writes can in principle land out of order; nothing
  in the receipts points to it, so it is not changed. The 15 s lines would show it (the card and the line would differ).
- C1's hold by a turn is report-only on the Mac in this re-run (Ty no longer times a sentence); the Linux tests prove it.
- The share of replies never heard is unchanged (see above).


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

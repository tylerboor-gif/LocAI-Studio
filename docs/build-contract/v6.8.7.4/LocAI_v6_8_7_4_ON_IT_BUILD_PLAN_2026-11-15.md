# LocAI v6.8.7.4 — On It

**TAI answers within two seconds, picks up where you left off, and keeps working when you aren't talking to him**

**Builder:** Cloude (Claude Code; see "Notes for the builder") · **Owner:** Ty · **Planner:** Claude (claude.ai, 2026-11-15)
**Base:** `main` after the v6.8.7.3 merge (PR #110). Pin the SHA in `RESUME.md` at Gate 0 and branch from it.
**Precedence:** `docs/HOUSE_RULES.md`, then this plan, then older documents. `docs/TESTING.md` and `docs/DESIGN_RULES.md` apply.

## Why this build exists

TAI can already do most of what the always-on assistants do: a morning brief, automations, memory that notices commitments, minutes, web lookup, a browser, Apple's private cloud. Three things stop it feeling that way:

1. **He is slow to start.** From the end of Ty's speech to TAI's first sound the median is 10.5 seconds, and a desk look took 55–85.
2. **Every conversation starts from scratch.** No earlier turns, and memory fetched only by similarity to the last sentence.
3. **He does nothing unless spoken to.**

The design is two tempos and a standing layer:

- **The floor.** Every turn gets a sound from TAI within about two seconds, however long the real answer takes.
- **The job.** Anything slower than the floor becomes a named job. TAI keeps talking while it runs and delivers the result.
- **The standing layer.** A heartbeat runs small checks, and one board holds the brief, open loops, suggestions and finished jobs.

**Continuity is the theme of the whole build.** No new substrate: the memory store, saved conversation summaries, the Mac-side transcript store and the automations already exist.

The decisions below are made. If the code contradicts one, take the safer reading and write the question in `RESUME.md` under "Questions for Ty".

## What was measured (the basis for this plan)

From Ty's turns export (154 turns, 18 Oct–15 Nov, mixed builds), his conversation receipt `tai-mwhzf59l-guamep`, and his check-up on `bb9a2bd6`:

| Stage | Typical | Note |
|---|---|---|
| Waiting to be sure Ty has finished | 1.5–2.3 s | paid by every turn |
| Before routing begins | 0.2 s median | 5–55 s on the slow turns of v6.8.7.3 |
| Qwen reading its prompt | 5.9 s median | tracks prompt size; about 195 tokens a second; smallest prompt 924 tokens |
| Apple's first token | 1.75 s median | up to 28 s during Desk Lab sessions |
| First words to first sound | 1.6 s median | 6.5 s on recent Qwen turns |

- Memory pressure read "warning" on 126 of 148 turns.
- 42 of 154 replies were never heard (27 interrupted, 15 cancelled); only 2 were Ty talking over him.
- The look turn: a first reply started without the picture and was cancelled at 14 s; the picture was captured 34 s into the second reply; Qwen then took 6.5 s; the picture was 239 × 174 (70 tokens), so picture size is not the cause.
- That receipt shows `cachedPromptTokens: 0`, although `scripts/locai-qwen-worker.py` has a prefix cache.
- Memory supplied 85 of 1,310 budgeted tokens; history supplied 0.
- Check-up: the keyword fallback routes 3 of 12; Apple's model call failed on two harmless questions ("sharpen a kitchen knife", "attack a difficult guitar solo"); "Answers from the web" marked two correct answers wrong; Qwen's "Follows instructions" returned one identical default form five times; "Stays fast" says Good while Health says Struggling.
- The bench export holds no scores, and the Desk Lab wrote 479 `hands-workspace` rows at about two a second.

## How to work

- Push at every gate. Read Ty's receipts from issue #101 yourself; he relays nothing.
- `sandbox-ci` tests every push on the `locai-sandbox` Mac (real Swift and SDK; no Apple Intelligence, no camera, no full Xcode, so `evals-package-build` fails there by environment). It may be off; carry on and read the run when it lands.
- Probe first (house rule 15). A failing step's detail goes in the receipt. Full quick lane before each push.
- **Leave the test grid alone.** The grid modernisation from v6.8.7.3 is open (three attempts failed in different ways) and is being analysed separately by Ty and the planner. Do not change `milestone-full-grid.yml`, the quick lane's selection logic or `docs/TEST_DISPOSITION.md`. Register new tests the usual way. Never dispatch the grid.
- **Checkpoint 0 is a full stop.** Ty and the planner set the targets from your numbers before you build against them.

## Notes for the builder

- Gates 1–4 are judgement-heavy (the turn pipeline, caching, continuity, jobs) and suit Fable. Gates 5–7 suit Opus. Ty may start a fresh session at Owner Checkpoint A; keep `RESUME.md` complete enough for that.
- Fable draws on Ty's plan quickly. Delegate the instruction audit's inventory, block conversions, test runs and reports to subagents on Sonnet or Opus. Read narrowly.
- No model changes. Qwen 3.5 4B, Apple's on-device model and the Pocket voice stay. No new database.

## Decisions

### D0. Measure first (Gate 0)

Record what nothing records today, in the existing turn record (`src/utils/tai/telemetry/types.ts`, `scripts/tai-store/telemetry.mjs`):

- New stage times: first acknowledgment sound, picture captured, the brain's request start, the brain's prompt read (with cached tokens), the voice's request and its first sound.
- **Every wait before routing, by name** (calendar check, desk decision, vision readiness, memory recall, anything else `hybridBrain.ts` awaits), each with its milliseconds.
- **Why a reply wasn't heard:** owner Stop, talked over, replaced by a newer turn, a Desk Lab event, an error, the conversation ended, unknown.

Fix the check-up so its numbers can be trusted:

- "Answers from the web": an answer that says the passages don't say is correct.
- Qwen's "Follows instructions": find why five answers are one identical default form. Report whether it is the harness or the model.
- "Stays fast": measure the whole turn through the production path and show seconds, with the verdict from the speed bands.
- Quick check-up: at least five questions per skill. Add an export of results with scores and times.

Desk Lab and Health:

- Stop the per-frame `hands-workspace` rows.
- While it runs, the Desk Lab records a health sample every five seconds (memory pressure, processor, analysis rate) into the existing resource samples, shown in Health's "Over time" with the run marked. The camera still stops when the page is hidden.
- A **"Feels fast"** card in Health: end of speech to first sound by who answered (median and worst tenth), and the share of replies never heard, against the targets.

Probe stage `onit-0` (Ty runs it): five light turns, five thinking turns and three follow-ups by typed text through the real stack, plus the medians of the last seven days of turn records. Numbers and codes only.

**Stop. Tell Ty to run `onit-0` and bring the receipt to the planner.**

### D1. The floor (Gate 1)

1. **Nothing slow runs before TAI's first sound.** Any wait from D0 above 150 ms (worst tenth) moves behind the acknowledgment or runs alongside. Vision readiness is checked at warm-up, not at look time. A look's picture is captured when Ty indicates or asks, not after routing.
2. **The acknowledgment.** When no answer sound is ready 1.2 s after the turn ends, TAI says one short true line chosen by LocAI from a fixed table by route ("Looking at it." "Checking Friday." "Let me look that up." "Thinking about that."). No model writes it (house rule 4). The lines are synthesised once in the current voice at warm-up and replayed; rebuild them when the voice changes. Never the same line twice running. A light turn that answers in time gets none.
3. **Knowing when Ty has finished.** When the partial transcript is a complete request (`completeRequest` in `router/conversation.ts`) close the turn after a short silence (start at 350 ms); otherwise keep today's delays, and treat Ty's tuned values as the maximum. Report cut-offs (turns reopened by a late revision); they must not rise.
4. **Start early.** On a partial transcript unchanged for 300 ms, begin memory recall and the routing pre-screen. Throw the work away if the final differs. Nothing is spoken or done on a partial.
5. **Apple fails, Qwen answers.** A failed or refused Apple call drops to Qwen at once, counted in the receipt. No dead end.
6. **The keyword fallback** (3 of 12) is fixed to at least 9 of 12 on the check-up, or retired in favour of the pre-screen with "unknown goes to Qwen".
7. **Replies that are never heard.** Fix the causes D0 names. A newer turn or a Desk Lab event must not cancel a reply that is already speaking unless Ty is talking over it. A reply replaced before its first sound is dropped silently and counted.
8. **The composer's line says what he is doing:** Listening, Thinking, Looking at the desk, Looking that up, Asking Apple's private cloud, Speaking. It reads the turn and job state; it adds no work.
9. **Conversations that drop out at the start:** diagnose from D0's evidence and fix the cause.
10. **Apple against Qwen on a picture:** measure time and answer quality on the same five pictures. Report only; the route stays Qwen unless Ty decides otherwise at Checkpoint A.

### D2. Qwen stops re-reading (Gate 2)

- **Make the prefix cache hit on real turns.** The receipt must show cached tokens on the second turn of a conversation. Find why it shows 0 today (the cancel-aware cache path, image turns, or a prefix that changes).
- **One prompt layout for every local brain,** in three layers:
  1. **Fixed:** identity, rules, capability list. Identical on every turn for a given build and settings. No date or time here.
  2. **Slow:** Ty's behaviour and personality preferences, and the handover note (D3). Changes at most when Ty edits a preference or the note is rewritten.
  3. **Per turn:** the time, recalled memories, senses, the desk fact, history, the message.
- **Audit every place that sends instructions to a model,** starting from the instruction registry (`src/utils/governor/instructions.ts`, `InstructionRegistry.tsx`). Report a table: sender, layer, and any line that duplicates or contradicts another across personalities, modes and conversation types. Remove the duplicates and contradictions.
- **Trim Qwen's fixed text** (4,929 characters today) towards 3,000. A rule may leave the prompt only when code already enforces it; say which code.
- Warm-up reads the fixed and slow layers, so the first turn is warm. Re-warm in idle time after the note changes.
- Behaviour must not change: every check-up skill scores at least what it did before.

### D3. Continuity (Gate 3)

- **The handover note.** A note TAI writes for himself, kept in the existing memory store as its own kind:
  - *About Ty* (core memories), *In progress* (projects and open loops, D6), *Lately* (the last three to five conversations, one dated line each, from the saved summaries).
  - At most about 350 tokens for Qwen and 120 for Apple.
  - Written by Apple's on-device model in idle time after each conversation, as a job (D4); a plain template when the model is unavailable. Never from the explicit-only categories or from Mail.
  - Loaded at the start of every conversation, in the slow layer (D2).
  - Shown in TAI Memory with when it was written and by what. Ty can edit it and pin a line; pinned lines survive rewrites.
- **Threads.** A conversation that starts within four hours of the last one's end continues it: the rolling summary and the last two turns come along, and the screen says "Continuing from 2:14 pm" with "Start fresh". After four hours it starts fresh, with the note.
- **Recall follows the topic.** Memory is searched with the conversation's topic line as well as the last sentence. A short pointing sentence ("what is this?") with no topic recalls nothing.
- The first reply of a fresh conversation may use one fact from the note naturally. He never recites it.
- New check-up skill **"Picks up where you left off"** (two scripted conversations; the second asks about the first), with a companion check that he doesn't bring up stale things.

### D4. Jobs (Gate 4)

- **The job:** a kind, a plain title, a state (queued, running, waiting on you, done, failed, cancelled), a progress line, a result, where it came from (Ty in a conversation, the heartbeat, an automation), times, and whether it is heavy.
- **Where it lives:** a table in the launcher's existing TAI Activity store. Activity entries link to their job.
- **The queue:** one heavy job at a time (Qwen, vision, Apple's private cloud); light jobs alongside. A conversation turn comes first: it pauses idle work. Jobs Ty asked for outrank the heartbeat's.
- **In a conversation:** an answer that will be slow becomes a job by itself: acknowledgment, the job runs, the result is delivered. If the conversation is still on and neither is speaking, TAI says it ("About that label: …"); otherwise it is a card on the board with a badge on Mini TAI. Ty can keep talking; Apple takes those turns. A question that depends on a running job is told it is still running.
- "Never mind" cancels the current job. Stop still stops everything (house rule 3).
- **No empty promises.** A reply that says he will do something later must have created a job or an automation in that turn. If it didn't, LocAI replaces the promise with a true line. Counted in the receipt.
- **Wrap, don't rewrite:** looks (desk, camera, screen), web lookup, the private-cloud escalation, browser Interact tasks, minutes processing, memory noticing, the morning brief and the handover note all run as jobs. Their insides stay as they are.
- After a launcher restart, an unfinished job Ty asked for is offered again on the board. Nothing is re-run silently.

### D5. TAI knows his Mac (Gate 5)

The Check-Up plan's "no listing of other apps" was the planner's caution, not a house rule. Ty withdrew it on 2026-11-15.

- **A read-only Mac sense:** the top apps by memory and by processor (by name), memory pressure, swap in use, free disk, power and battery, heat. Public means only, no `sudo`. It stays on the Mac and never goes to any cloud.
- One setting, "Let TAI see which apps are running", a `Toggle`, on by default. With it on, Health's "What's running" names the top five.
- TAI can answer "why is my Mac slow?" from it.
- **Quitting an app** is a Commit: he asks every time, names the app, quits it gracefully and never by force. Never LocAI's own parts or the Finder.
- **A memory governor** in the launcher for TAI's own footprint. When pressure is "warning": pause heavy idle jobs and check-ups. When "critical": also release his own idle parts from memory (never delete anything; house rule 5). He says so once, on the board, naming the largest apps.

### D6. The standing layer (Gate 6)

It runs only while LocAI is open, and says so.

- **The heartbeat** (launcher): a beat at start-up, on waking from sleep (seen as a jump in the clock), and every 15 minutes. Its state is kept on disk. After sleep the first beat catches up; reminders missed during sleep follow the existing late delivery.
- **Each beat reads cheaply first:** calendar changes and what's next, reminders due, new Mail, open loops getting old, job states, the Mac sense. A model is woken only when something changed and needs words.
- **Mail:** only mail that arrived since the last beat. The first read ever shows only today's new mail. A marker is stored, never content. Mail stays under the existing containment: on-device only, never into memory, never to Apple's private cloud.
- **Heavy idle work** (the handover note, memory noticing, building the brief, re-warming) runs only with no conversation, the Mac idle for two minutes, memory pressure normal, and on power or above 30% battery.
- **Open loops:** what, who owes it (TAI or Ty), when, where it came from, its state. They come from TAI's own promises (jobs), commitments noticed in Ty's words, follow-ups from minutes and unfinished jobs. They close when the job finishes, a reminder is completed, or Ty says so.
- **Suggestions:** at most three at a time, each one tap to accept or dismiss, from a fixed rule table, and only for things an existing capability can do. A kind dismissed twice is not offered again for a week.
- **The Today view:** a new view beside TAI Activity in TAI's own area, and the first thing shown when TAI opens. It holds today's brief, open loops, suggestions, jobs, and "Since last time". It reuses the morning brief's sections (`triggers/brief.ts`). Built from the shared blocks. It is not a new top-level space.
- **Speaking up:** one setting, Off / Important only (default) / Chatty, plus the existing quiet hours.
  - *Important* is exactly three cases: a reminder or Say that Ty set; a job Ty asked for finishing while he is at the Mac; something due within ten minutes.
  - *Chatty* adds suggestions and "Since last time" when he returns.
  - Never while TAI is taking minutes. If the Mac is muted, notify instead.
  - Everything else goes to the board and a macOS notification that opens Today. No Mail text in a notification.
  - The board notes why he spoke ("due in 8 minutes").
- **One page, "What TAI may do without asking":** the private cloud, looking at the desk, seeing running apps, reading calendar, reminders and Mail for the brief, speaking up, idle work. Each row is the existing setting, not a copy.

### D7. Carried and parked

- **In scope because they affect conversation:** slow looks (through D1 and D4), conversations dropping out (D1), the composer's line (D1).
- **Parked, unchanged:** the Desk Lab's "more sides", "where do I start?" and name suggestions unproven, `desk-select`, the other loose ends in v6.8.7.3's `RESUME`.
- **Model watch:** no change now. The check-up prints reading speed and writing speed per model, so a future candidate can be compared in Decision Lab › Governor › Candidates.

## Targets (provisional; set at Checkpoint 0)

| Measure | Now | Target |
|---|---|---|
| Light turn, end of speech to first sound | 7–9 s | 2.5 s median |
| Thinking turn | 11 s | acknowledgment by 2.5 s, answer by 5 s |
| A look | 55–85 s | acknowledgment by 2.5 s, answer by 10 s |
| Qwen reading time, second turn onward | 5.9 s | 1.5 s |
| Wait before routing, worst tenth | 8 s | 0.5 s |
| Replies never heard | 27% | under 10% |

## Gates

| Gate | Contents | Ty can | Checked by |
|---|---|---|---|
| 0 | D0 | see real times and trust the check-up | `onit-0`; **Checkpoint 0: stop** |
| 1 | D1 | hear TAI within two seconds on any turn | turn-pipeline tests with fixture brains; `onit-a` |
| 2 | D2 | get Qwen's answers sooner from the second turn | worker tests; the audit table; check-up unchanged |
| 3 | D3 | carry on from yesterday without re-explaining | memory and thread tests; the new skill |
| — | **Owner Checkpoint A** | | `onit-a`; keep building unless Ty starts a fresh session |
| 4 | D4 | keep talking while TAI works, and see what he's doing | job and queue tests; mounted tests |
| 5 | D5 | ask why the Mac is slow and be asked before an app is quit | sense tests; capability tests |
| 6 | D6 | open TAI to a Today board; be told what matters | heartbeat tests with a fake clock (sleep, restart); mounted tests |
| 7 | Close: version 6.8.7.4, release notes, `RESUME` and `BUILD_STATE` true, a 10-step hands-on list | | **Owner Checkpoint B:** `onit-b` |

At close, name the candidate only when the probes are clean or every failure is sorted. The grid is Ty's and the planner's decision, made with the separate grid work.

## Probes (numbers, codes and scrubbed detail; never conversation text)

- **`onit-0`:** as in D0.
- **`onit-a`:** every target in the table, measured on scripted turns and one desk look; cached tokens on a second turn; acknowledgment fired and not fired where it should; cut-offs; an Apple failure reaching Qwen; replies never heard with their reasons; a second conversation within four hours carrying the first; the handover note written and loaded (sizes only).
- **`onit-b`:** everything in `onit-a`, plus: a slow answer becoming a job and delivered; Ty talking during a job; "never mind"; a promise with no job caught; the Mac sense reading; a quit that asks first (Ty declines); the governor pausing idle work under pressure; a beat at start-up, after a simulated sleep and on the timer; Mail read only since the last beat (counts only); speaking up in each of the three Important cases and staying silent otherwise; a notification opening Today.
- No step reports PASS for something it didn't run.

## Out of scope

Working while LocAI is closed, or a menu-bar presence. File management. Any new model or voice. Speech-to-speech models. The Hub, the code map and work packs. Desk Lab features. The test grid. Reaching Ty on his iPhone. Calling Apple's private cloud directly. Recognising named people. Sending Mail or anything else new: a suggestion may only use a capability that exists.

## Contradiction check

- **The Check-Up plan (D10)** said the health sampler lists no other apps and that nothing polls in the background. Ty changed both on 2026-11-15: the Mac sense names apps (D5) and the heartbeat exists (D6). Each has a setting that turns it off.
- **v6.8.6.5 removed Background presence.** This build does not bring it back; the standing layer runs only while LocAI is open.
- **House rule 1:** the Mac sense, Mail and the handover note stay on the Mac. Mail never reaches memory or the private cloud. Notifications carry no Mail text.
- **House rule 3:** Stop ends the reply, the jobs and any spoken beat.
- **House rule 4:** acknowledgments come from a fixed table; a promise without a job is replaced; the handover note says what wrote it.
- **House rule 5:** the governor releases memory; it never deletes or replaces a model or voice.
- **House rule 6:** the Mac sense is read-only; quitting an app is a separate, asked-for capability.
- **v6.8.7.3 D1** stands: Apple, then Qwen, then Apple's private cloud, never first. A turn with a desk picture is never sent up.
- **v6.8.7.3 D2** stands: the explicit-only memory categories and the 30-day fade. The handover note reads memory; it is not a second memory.
- **Not verified by the planner, measured instead:** why the prefix cache shows no hits; what stalls before routing; why replies go unheard; whether closing turns early raises cut-offs; whether Apple's model is good enough on pictures; whether a wake from sleep is reliably seen as a clock jump.

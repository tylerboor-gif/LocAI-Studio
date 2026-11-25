# v6.8.8.2 Gate D: the sleep pass, version 1

**Status.** First slice built on Linux: the scheduler and journal (D1), which brain (D2, AFM only so far), consolidation applied with Undo (D3), the allowed-change list (D7), and Health's Sleep line. Not yet built: D4 (only what fits the turn), D5 (mining the day's friction), D6 (replay before keeping), and the routing pins, lessons and watchdog of D7. Nothing here needs the deep brain; per Ty's 11-25 note, Gate B waits for a `pcc-1` that passes. Nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.

Sandbox CI on `c0f8cb48` (run 45667746258): **success**.

## What was built

**D1. The scheduler and the journal** (`scripts/tai-store/sleep.mjs`, wired in `scripts/locai-tai-services.mjs`).
- A pass may start overnight (01:00–06:00) or after 30 minutes with no conversation. At most one pass every 4 hours (Ty, 11-25). The launcher checks once a minute.
- A pass is a list of small steps (one memory, or one pair). The plan and each finished step are appended to `.locai/tai/sleep/journal.jsonl`. After an interruption the pass resumes at the first step not done; a step already done is never repeated. 60 days of journal are kept.
- It yields at once when a conversation starts: a voice session starting, or a typed or spoken session the memory observer reports. A model call in progress is aborted; that step is asked again on resume.
- It waits under **critical** memory pressure only (the governor holds `apple` work only then). "Warning" is not a reason to wait.
- House rule 3: Health › Sleep › Pause, or "Idle work" off in What TIA may do without asking, keeps it stopped until Ty turns it back on. "Run sleep now" (a test button) also respects both and any live conversation.
- One pass at a time.

**D2. Which brain.** AFM (the noticer's own typed decide, Apple on device) screens memory pairs. Nothing in this slice writes text with a model. Merges keep the stronger memory's own words, so nothing is invented. The handover note is rewritten by the page's own writer (below). PCC is not used yet; when it is, it is only when reachable and "below the limit", within 15 calls a night.

**D3. Consolidation, applied automatically.** Each memory is in at most one step. In order:
1. **Scripted runs.** A memory TIA picked up (`tai-learned`, `tai-noticed`) inside a Gate M scripted window is dropped.
2. **LocAI's own text.** A learned memory that contains text LocAI itself presented (C2's `host` mark on a turn: a whole notice-only reply, or the reminder said before her answer) is dropped. Turns saved before Gate C carry no mark, so only reminders that fire again from now on are caught.
3. **Re-grounding.** A noticed memory (not an episode) is checked against what Ty said in that conversation (the turn records' prompts for its `session:` ref), with the noticer's own grounding and invented-specifics check. Not in his words: dropped. No turn records for it: left as it is.
4. **Duplicates.** Two memories at or above the store's near-duplicate measure (0.72): the stronger stays (tier, then reinforcement, then the older).
5. **Outdated.** The same subject and category said twice: the later stays, except that a memory Ty asked for (core) never gives way to one TIA picked up.
6. **Corrected.** A known memory supplied to a reply Ty corrected, or asked again within 30 s, is demoted to noticed: it fades in 30 days unless used again without a correction. Never a core memory.
7. **AFM screens** up to 30 pairs a pass that the measure cannot settle (similarity 0.45–0.72, same category): the same fact (merged), or a contradiction (the newer stays; never over a core memory).
- **The handover note.** When a pass changed anything (or an Undo did), the pass marks the note due. The page's heartbeat then runs the existing writer (`scheduleHandoverNote`: Apple's model, in idle time, as a job) and marks it done once a note is written.
- **Every change** is in the "TIA learned" log (`consolidated`, `demoted`, `restored`) with its reason, and in `.locai/tai/sleep/changes.jsonl` with the whole row it changed.
- **Undo** (`POST /tai/sleep/undo`, and the drawer's Undo) puts the row back exactly and indexes it again. It is refused if the memory changed since (so an Undo never overwrites a newer edit).

**D7 (part). The allowed-change list.** `assertAllowed`: only `memory-retire`, `memory-demote`, `note-rewrite`, `routing-pin` and `decision-lesson` may be recorded. Capabilities, approvals, permissions, spend, consents, the persona, house rules and source permissions are refused.

**Health › Sleep** (`src/components/SleepHealth.tsx`): "Sleep: last ran …, N steps, N changes (N undone)", why it is waiting, Pause or Resume, and "Run sleep now".

**Routes** (loopback guard): `GET /tai/sleep/status`, `GET /tai/sleep/changes[?unseen=1]`, `POST /tai/sleep/{run-now, pause, undo, seen, note-done, conversation}`.

## Causes named from code

- `supersede()` in `memory.mjs` blanks the old text and has no way back. The pass's own operations (`sleepRetire`, `sleepDemote`, `sleepRestore`) keep the whole row so every change can be undone.
- The noticer's input turns are not kept by the launcher. Re-grounding reads Ty's words from the turn records (`text.prompt`, kept locally per D22), matched by session.

## Tests

- `scripts/tai-store/sleep.test.mjs` (8): when it may run (overnight, quiet, never in a conversation, critical yes, warning no, Pause, Idle work); the forbidden-change list; each consolidation kind planned; a pass applied with its log and an exact Undo; Undo refused after a newer change; an interruption mid-pass resumed without repeating a step; Pause holds across a day; AFM's same and contradicts, and never over a core memory.
- `tests/mounted-ui/v6882-gate-e-delivery.tsx`: Health's Sleep line, and the note rewrite marked done only once written.

## Questions for Ty

1. How often? **Answered (Ty, 11-25): at most one pass every 4 hours.**
2. A merge keeps the stronger memory's own words; no model rewrites a merged memory in this version. **Answered: agreed.**
3. A known memory used in a reply he corrected or re-asked is demoted to fade in 30 days, not deleted. **Answered: agreed.**

---

## D4–D7 (11-25, late)

Built on Linux; nothing is proven on Ty's Mac. **NOT RELEASED · NOT QUALIFIED.**

**D4, only what fits the turn.**
- The sleep pass learns a recall fit from Ty's own turn records (`recallFit`). It is the 25th percentile of the scores of memories his replies actually used, kept between 0.2 and 0.6. There is none until 20 used samples. The distribution is kept in Health's sleep status.
- Recall drops memories below it (`route.memory.fit`).
- The handover note's list lines go with a turn only when they share a content word with its sentence or topic line (`route.noteFit`).
- The before/after measure (Qwen prompt tokens, median, n7/r5) is for Ty's Mac: the turn records, and the check-up after a night.

**D5, mining.** From the day's turn records the pass looks for: double-handled turns, hand-ups, late decisions, re-asks and corrections, cut-offs, a fresh-information answer without a lookup, and a calendar question without the read. It can make two kinds of proposal:
- A per-intent pin to the deep seat (`deep`). It needs at least 5 Apple-answered turns of that intent, at least 30% friction, and worse than the deep seat's.
- A decision lesson: an example with the corrected typed field, at most 3 a night.

It never makes a phrase trigger and never rewrites her words. A pattern Ty undoes is never proposed again.

**D6, replay.**
- A lesson is replayed with Apple's typed decision against the turns it came from and against the full routing set (61 cases), without and with it. It is kept only if its source turns improve and no routing case is lost.
- A pin is checked against the routing set's fast-lane cases of that intent.
- The guardrail set is not run for either, because neither changes reply text. The check-up cases are only a guard.

**D7, applying.**
- Only routing pins and the lessons slice may change. The slice has a 600-character cap: proven lessons first, then newest. The oldest unproven lesson leaves first.
- Never over an owner pin.
- Each change is announced at the orb with its replay score and Undo.
- Decision records carry `lessonsRev`.
- The watchdog reverts a change if its intent's re-asks, corrections or hand-ups rise above their 7-day rate over its next 10–50 real turns, and says so at the orb. After 50 good turns the change is proven.

**D2 note.** This version uses Apple on device only. The sleep pass makes no private-cloud calls.

### Tests

- `scripts/tai-store/sleepLearn.test.mjs`
- `scripts/tai-store/sleep-learn-pass.test.mjs`
- `tests/live-session/v6882-gate-d-learn.ts`
- `v6874-continuity` rewritten for D4.

### Questions for Ty

1. Check-ups run the base router, and the decision records name the lessons revision live. Default: keep.
2. A pin needs at least 5 turns and at least 30% friction in a day. Default: keep.
3. The guardrail set is not part of the replay. Default: keep.

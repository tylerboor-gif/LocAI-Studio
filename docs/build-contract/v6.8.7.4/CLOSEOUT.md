# v6.8.7.4 — On It: close-out (2026-11-17)

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.4. Branch
`claude/locai-v6-8-7-4-gate-0-546rz2` from `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). The candidate for the close is
`a59f943d` (the last corrective, J1); this close adds documents and the version number only, no product code.
Everything was built and tested on Linux. What Ty's Mac showed is in his probe receipts on issue #101 and is quoted below
with the figures. **Nothing here is owner-Mac acceptance of the build**: that is Ty's, after he pulls and tries it
([GATE_7](GATE_7.md) has his hands-on list).

**Grid: modernization on its own branch; Ty merges v6.8.7.4 first, then that branch, then starts the grid on main.**
(Merging `claude/grid-modernization` after this branch conflicts in one file, `tests/live-session/v686-macos27-readiness.ts`:
take this branch's version; see [RESUME](../../../RESUME.md#merging-for-whoever-merges-not-tys-run).) The milestone grid was not
touched, dispatched or changed by this build.

## What shipped, gate by gate

| Gate | What Ty gets | Report |
|---|---|---|
| 0 — Measure first | The turn record names every wait before routing, every stage time and why a reply was not heard; Health's "Feels fast" card; a check-up whose numbers can be trusted (web answers, five questions per skill, results with scores and times); the Desk Lab stops writing a row per frame and records a health sample every five seconds. `onit-0` passed. | [GATE_0](GATE_0.md) |
| 1 — The floor | Nothing slow runs before the first sound; a short true line at 1.2 seconds when the answer is slow (from a fixed table, never a model); a follow-up goes straight to Qwen; Apple failing means Qwen answers, counted; the keyword fallback 3 of 12 → 12 of 12 on the quick set; a reply speaking is no longer cancelled by a newer turn or a Desk Lab event; the composer's line says what TAI is doing. The 350 ms early close was built and Ty turned it off. | [GATE_1](GATE_1.md) |
| 2 — Qwen stops re-reading | One prompt layout in three layers (fixed, slow, per turn); the fixed text trimmed 4,889 → 2,955 characters with every removed rule tied to the code that enforces it; Qwen reads its real prompt at warm-up and after each reply, so later turns reuse about 77–82% of it. | [GATE_2](GATE_2.md), [INSTRUCTION_AUDIT](INSTRUCTION_AUDIT.md) |
| 3 — Continuity | TAI's note to himself (About Ty, In progress, Lately), written after a conversation; a conversation within four hours continues the last ("Continuing from …", Start fresh); memory searched by the conversation's topic; the check-up skill "Picks up where you left off". | [GATE_3](GATE_3.md) |
| Checkpoint A, A2, round 3 | Fixes from Ty's `onit-a` receipts: the look is the first step of a turn; the early close for a short pointing question; a cancelled reply no longer holds the next one; notices and memory have time limits; swallowed speech after "What is that?"; the camera no longer turns on because a sentence mentions it; the cache prefix kept when replies end in Stop; the probe's own faults (spoken part, `fm`, check-up wait). | [A](CHECKPOINT_A_CORRECTIVES.md), [A2](CHECKPOINT_A2_CORRECTIVES.md), [round 3](CORRECTIVES_ROUND_3.md) |
| 4 — Jobs | A job (kind, title, state, progress, result, where from) kept in the launcher's store; one heavy job at a time, a conversation first, Ty's jobs before the heartbeat's; "What TAI is working on" with Cancel; a finished job is said or boarded with a badge on Mini TAI; "never mind" and Stop; no empty promises; an unfinished job is offered again after a restart. | [GATE_4](GATE_4.md) |
| 5 — TAI knows his Mac | A read-only reading of the top apps, memory pressure, swap, disk, power and heat that never leaves the Mac; "Why is my Mac slow?"; quitting an app asks every time, by name; a memory governor for TAI's own work. | [GATE_5](GATE_5.md) |
| 6 — The standing layer | The heartbeat (start-up, wake from sleep, every 15 minutes); the Today view; open loops and up to three suggestions; Speaking up (Off, Important only, Chatty) with its own quiet hours; the page "What TAI may do without asking"; Mail counted only as a number. | [GATE_6](GATE_6.md) |
| Final corrections | A turn never ends a job (only "never mind" or Stop); the voice starts at the first natural break; the wake after a sleep is seen; the beat's state saved before its reads; Ty's answers on quitting, "Off" wording and the governor; `fm` recorded; the probe runner's repairs. | [CORRECTIONS_FINAL](CORRECTIONS_FINAL.md) |
| The last corrective (J1) | "Rewrite now" is never held by TAI's own note pass; a waiting job's card says why. Grid items G10, G9, G8 and G5 on the way. | [CORRECTIONS_FINAL](CORRECTIONS_FINAL.md#the-last-corrective-2026-11-17-after-tys-onit-close-receipts-on-f435c808) |
| 7 — The close | Version 6.8.7.4, the release notes, the instruction audit settled, this page, Ty's hands-on list, `RESUME` and `BUILD_STATE` true. | [GATE_7](GATE_7.md) |

**Built but not switched on, and parts of the plan not done** (so the table above is not read as more than it is):
a slow answer becoming a job by itself is built and **off** (a quick web lookup is never a job: Ty's decision); of the plan's
list of things to wrap as jobs, the handover note, desk looks, the private-cloud escalation and "Rewrite now" run as jobs,
while camera and screen looks, browser Interact tasks, minutes processing, memory noticing and the morning brief do not
([GATE_4](GATE_4.md)); the plan's "if the Mac is muted, notify instead" is not built (see the exceptions).

## Targets, met and missed

Each figure is from the latest receipt that measured it. The targets are the ones Ty and the planner set at Checkpoint 0
(2026-11-16; `scripts/probe/onit-targets.json`); the plan's table was provisional.

| Measure | Plan's start | Target | Latest | Receipt | |
|---|---|---|---|---|---|
| Thinking turn: acknowledgment | none | by 2 s | **1.2 s** | `onit-close-speed`, `f435c808` | Met |
| Thinking turn: answer | 11 s | by 5 s | **3.95 s** | `onit-close-speed`, `f435c808` | Met |
| Follow-up: first sound / answer | — | first sound 4 s | **1.2 s** / 3.2 s | `onit-b-speed`, `940bfeea` | Met |
| A look at the desk: acknowledgment / answer | 55–85 s | 2.5 s / 10 s | **1.7 s / 8.8 s** | `onit-b-desk`, `940bfeea` | Met |
| Light turn: first sound (median) | 7–9 s | 3.0 s (the plan's provisional 2.5 s was set to 3.0 at Checkpoint 0) | **3.02 s** (3 turns; memory warning) | `onit-b-speed`, `940bfeea` | **Missed by 0.02 s.** Not on Ty's accepted list; not re-run. |
| Wait before routing, worst tenth | 8 s | 0.5 s | **0.07–0.36 s** on the scripted turns (thinking 95 ms, light 360 ms, follow-up 74 ms); **1.15 s** over the week | `onit-close-speed`, `onit-b-speed`, `onit-close-week` | Met on the scripted turns. **Missed over the week**, whose seven days still reach back to before the build's first run on the Mac (16 Nov). Not on Ty's accepted list. |
| Qwen reading his prompt, second turn on | 5.9 s | 1.5 s | **1.8 s**, 77% reused | `onit-close-speed`, `f435c808` | Missed. **Owner-accepted.** |
| Replies never heard, a week | 27% | under 10% | **14.4%** (27 of 187) | `onit-close-week`, `f435c808` | Missed. **Owner-accepted.** |
| Knowing Ty has finished, for a complete request | 1.5–2.3 s | under 1 s | his own delays, about **1.4 s** median (worst 2.2 s); 6 of 31 turns closed early at 350 ms | `onit-close-week`, `f435c808` | Unmet by decision: **Owner-accepted** (the early close stays off). |

Also measured, with no target: cut-offs (a turn reopened by a late revision) 0 on the scripted turns, 4 in 210 turns over the
week; Apple failing reached Qwen both times (`onit-a-apple-refuses`); the keyword fallback 12 of 12 on the quick set; the
check-up scored at least what it did before on every skill (`onit-b-checkup`); the first spoken piece was cut at a natural
break on 5 of 5 Qwen turns (median 58 characters).

**Standing and jobs, on Ty's Mac:** the start-up beat, the wake beat (a gap of 306 s) and a Say automation counted as
"you set it" all passed (`onit-close-heartbeat`, `f435c808`). The jobs part passed on `a59f943d`: **written in 6.7 s,
said aloud, the turn during it answered** (`WRITTEN_AND_SAID`; it waited 46 ms to start). No turn held the job on the Mac
(`jobHeld` 0), so "a turn holds the job and it resumes" is proven by the Linux tests only. Spoken, continuity, check-up,
the Mac sense and the governor passed on `940bfeea` and were not re-run.

## Owner-accepted exceptions

1. **Qwen reading his prompt 1.8 s against 1.5 s** (77% reused).
2. **Replies never heard: 14.4% for the week, about 4% since reasons were recorded** (6 of the 27 have a recorded reason;
   the other 21 are from before the reasons were kept).
3. **Knowing Ty has finished (under 1 s) unmet:** LocAI's early end-of-turn close stays off.
4. **The heartbeat's notification check not run** (none was due) **and the Mail step not run** (no Mail marker). The same
   receipt's "stays silent otherwise" check also found no case to read (`NO_SILENT_CASE_SEEN`); that is the same reason and
   is recorded here with them.
5. **The Mac's mute setting is not read.** Every line that is not spoken goes to the board and a notification, and every
   spoken line is noted on the board.

## Carried

**To the Hub build**
- "Size decides" which requests become jobs (the Hub build's design; a quick web lookup stays out of jobs until then).
- Merging the launcher's long-lived streams (WebSocket or HTTP/2): research first.
- The check-up's reading speed and writing speed per model, printed so a future model can be compared in Decision Lab ›
  Governor › Candidates.
- Antigravity's remote-lane exclusion (`store:true` retention) to be reviewed.
- *Proposed by this close, planner to confirm:* the instruction audit's code items: duplicates D9–D18 and D20,
  contradictions C7, C9 and C10, whether Qwen's fixed layer needs the spoken-style sentence, the Workbench and Desk Lab
  one-shots that send the full persona for a one-line job, and the senders in Chat, Projects, Hub, Compare, Roundtable and
  artifacts that were never read. [INSTRUCTION_AUDIT](INSTRUCTION_AUDIT.md#gate-7-resolution-2026-11-17-the-close) names each.

**To the build after the Hub**
- The Auto working mode and Apple's Dynamic Profiles (Qwen stays out of them).
- The remaining TAI debt.
- The Desk Lab debt, including grid question 4: "Where do I start?" gets no desk decision (`v6873-desk-routing.ts`, two cases,
  fails the same way on untouched `main`).
- The shortcut designer.

**After the Hub build**
- A review of LocAI's spaces for consolidation. It starts with where **"TAI's note to himself"** sits (at the bottom of TAI
  Activity › TAI memory, under a long list), and with **"What TAI can do"** against **"What TAI may do without asking"**.

**Still open**
- **Apple's model on pictures.** The Workbench (Decision Lab › TAI's models › Workbench › Try Apple on a picture › "The last
  desk look's picture") compares it with Qwen on the last desk look's picture; **Ty decides the look's route from that.** Until
  then a look stays on Qwen. (On the five built-in test pictures Apple answered 4 of 5 in a median 0.8 s; `onit-a-apple-picture`.)

**Not on the planner's list, found while writing the close (Ty to place):** the unwrapped jobs above (camera and screen
looks, browser Interact tasks, minutes processing, memory noticing, the morning brief) and "a slow answer becoming a job by
itself", which is built and off; the light turn's 0.02 s; the week's 1.15 s wait before routing; the inherited failing tests
(`tai-vision-evidence.tsx`, `tai-native-rail.tsx` which fails to build and is fixed on the grid branch, and the files that need
Swift); `tai-voice-bargein.ts` (G5) was never run, because Swift could not be installed in the session that built it; the
grid or the sandbox Mac runs it.

## Findings to record

- **Apple's private cloud through `fm` works only from the Terminal app** ("Private Cloud Compute is not available in this
  context. Please use the Terminal app."), so **Ty's shortcut stays the route.**
- **`fm` on-device answers from LocAI, in 1.0 s** (`onit-close-fm`, `f435c808`).
- Memory pressure read "warning" on 94 of 188 turns in the week; the governor acted once and never held a turn or a warm read.

## The probes: what each part cost Ty, and the lesson

The times are start to finish of each receipt, so they include Ty's waiting. They do not include pulling the branch,
restarting LocAI or the heartbeat part of `onit-b`, whose receipt never posted.

| Probe | Receipts | Time on Ty |
|---|---|---|
| `onit-0` | 1 | 13 min |
| `onit-a`, one run (lost three steps) | 1 | 45 min |
| `onit-a` in six parts, run twice (`0f664d19`, then `c4e3f88d`) | 12 | 17.5 min, then 19.2 min |
| `onit-b` in parts (`940bfeea`; the heartbeat part is not counted) | 8 | 34.5 min (continuity 11.3, check-up 10.1) |
| `onit-close` (`f435c808`), then the jobs re-run (`a59f943d`) | 4 + 1 | 26.9 min, then 4.7 min |
| **Total** | **27** | **about 2 hours 41 minutes** |

The close was promised at "about 14 minutes of your time" and cost 26.9: the jobs part alone ran 15.1 minutes and came back
NOT RUN, because it waited for something Ty had to do at a moment the probe could not see. The re-run, rewritten, cost 4.7
minutes and gave the answer.

**The lesson for the next plan:** every part Ty runs gets **one instruction and one `y`**; it **prints its status while it
waits**, every 15 to 30 seconds, saying what it waits for; and the plan **states a budget of Ty's time** for each part and for
the whole probe, and a part that cannot finish inside its budget stops and says why instead of waiting. A part that needs Ty
to do something at a precise moment is rewritten so the moment does not matter (as `onit-close-jobs` was).

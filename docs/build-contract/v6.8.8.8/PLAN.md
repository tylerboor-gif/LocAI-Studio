# v6.8.8.8: build plan (2026-12-09, revision 1)

Starts when v6.8.8.7 "Everyday" is on `main` (PR #126). Sources: `claude/LocAI_v6_8_8_8_SCOPE_2026-12-08.md` (draft 2, where each item came from), groundwork PART126 to PART139, the staged plan of 12-05 (Gates M, M2, J, W, X). Marks: [T] Ty said it, [P] read in code or receipts, [S] planner's design.

## The goal [T 12-09]
"TIA should ultimately work for free with the design and tools at hand." The paid brain is locked in and in daily use; its turns are the evidence her free brains learn from. "She's almost ready for prime time." "We're looking for perfection."

## Where v6.8.8.7 left her [P]
| Brain in the deep seat | Arrangement | Replay, of 28 | State |
|---|---|---|---|
| Paid, Claude Sonnet 5.5 | deep brain first, with tools | 26 | live |
| Apple's private cloud | as she is (on-device decision, then the cloud, no tools) | 19 on 12-08 (older judge; never run on the final code) | live |
| Apple's private cloud | deep brain first, with tools | 19 | off |
| On-device command read | its own call | 18 of 28 commands, 2 false starts of 22, 1 of 8 pairs, 0.9 to 2.4 s added | off |

**Did the free path get worse since .5 and .6? [T asked]** The record says no: it was never as good as it felt, and the exam got harder. The first replay (12-07, 24 cases) read 21, or 20 under the stricter judge. On 12-08 four harder cases were added (two errands by words, the brother's name and its recall) and she missed all four: 19 of 28. Nothing in between changed how the free path answers. What v6.8.8.7 showed is which faults are hers on each arrangement:
- as she is: "I'm Apple." to "Who are you?"; "remember…" read as "hold on"; errands not started from plain words;
- deep brain first with tools: the web searched for what she knows (4 of 28); an earlier errand's question given to an unrelated turn (2); "Correction: nothing was actually done" after something was; arithmetic wrong; one item where three were asked.
Session 1 measures the free path on the final code before anything is changed.

## Rules of the build (v6.8.8.7's, kept) [T]
- The replay is the one measure; a replay under 15 minutes; nothing goes live without its number; one grid at the close; a PR at the end.
- One code push per gate after the builder's own checks; the next gate only after the last run finishes.
- No gate or item is left out, thinned or carried by a builder. Every kickoff has numbered rows; the builder's report has one row per item; the planner reads the code against the rows before Ty runs anything.
- A session may pause for Ty's measurements. Nothing is set live on numbers nobody has seen.
- Every step written for Ty names the page, the tab, the control and the line on screen that proves the right thing is selected.
- Private-cloud calls are budgeted: a session's measurements say their calls up front; a replay is about 33.
- Standing safety rules: the handoff (`claude/LocAI_PLANNER_HANDOFF_2026-12-08.md` §2).

## Part 1: the free path (proposed as v6.8.8.8)

### Session 1: the measure made clean, and the free path's faults by cause
- **Gate B.** Replay conversations sealed from Ty's real ones (nothing carried in, nothing written out). Each case records which tool was called and which ran. The judge misses a false "nothing was done". Ty's baseline: "As she is" on the private cloud, on the final code.
- **Gate D.** By cause: the errand that came back in another conversation; the false correction; exact arithmetic as a tool LocAI computes; which tools the private cloud should be handed at all, measured on a short set (it is handed 11 to 12 today).
- Ends with numbers. The planner chooses, with Ty, which arrangement the private cloud is taught on.

### Session 2: learning from the paid brain (Gates M and M2) [T: first gate]
- **Gate M, the teacher.** A paid turn's answer is the reference for how she should have answered: her free brain answers the same turn, Apple on device judges the pair, the check-ups guard, a kept change shows its proof and Undo. Nothing is taught to the paid brain. Turns that read a private source never qualify. No paid call is made in sleep: the night uses paid answers already on the Mac.
- **Gate M2, a lesson he starts.** From Check-up, cost shown first, the paid brain works through her failing cases (the replay's misses on the free path, the routing, request, identity and query sets, the week's friction) and gives the right reading for each; these fill the `reference` slot v6.8.8.6 built (`scripts/tai-store/sleepHeavy.mjs`) and nothing fills. That night's heavier step keeps only what fixes the cases and loses nothing on the routing set.
- Homework owed before its kickoff [S]: `sleepHeavy.mjs` (decision lessons, never run on a real model), `sleepHabits.mjs` `dreamTest` (answers), the paid turn records (`brains/paidSpend.ts`, the launcher's telemetry) and their source marks, and session 1's numbers.
- Measure: the free path's replay before and after one lesson and one night.

### Session 3: commands, done properly [T: on device, read first]
- The on-device read redesigned as small questions: first "is this a command for the Mac, and which kind" (one enum), then that kind's own details (a timer's length with its unit; an app's name; a media action and what to play). Measured against v6.8.8.7's numbers (18 of 28, 2 false starts, 1 of 8 pairs, 878 ms); live only on its bar.
- New commands, each one ability with its card, pill and Activity record:
  - a timer in seconds, minutes or hours [T: "30 seconds" set 30 minutes];
  - play a named artist, album, song or playlist in Music (and Spotify where its scripting allows) [T: "where Siri would be able to"];
  - open a page or a search in his browser: "open Chrome and google projectors" [T]; the browser he names, his default otherwise;
  - add a calendar event or a reminder, read by meaning (the word rules in `senses/calendarIntent.ts` and `reminderCreate.ts` go).
- remember, start an errand and wait join the read if session 1 and 2's numbers say the free path still misses them; then `triggers/nextConversation.ts` and `memory/learner.ts` retire.
- What LocAI did on a turn ("Timer set for…") is part of what any deep brain is sent next.
- Qwen [T asked]: with commands read on device, a fully local setup acts without Qwen needing tools; Qwen's worker stays text only by design. A newer, faster local model is scouted at this session's homework [T: "still on the lookout"].

### Sessions 4 and 5: her hands in apps (new) [T 12-09: "let's finish it out"]
What exists [P]: reading a window he selects (its text through Accessibility and on-device reading, `Senses/HandsModule.swift`), and an executor that can press a button, type in a field, pick an option and scroll, with a lease that ends on his own input (`HandsExecutor.swift`, `HandsRules.swift`), allowed only on LocAI's practice page today.
- **Gate H1, seeing.** "Check my Amazon cart in Chrome": she reads the window in front (or the one he names) and answers from it. On device or the private cloud by default; the paid brain only if he lets it see "your desk and screen". This is the desktop bridge of the old roadmap, pulled forward.
- **Gate H2, pressing and typing.** Outside the practice page, app by app: an "Apps she may press and type in" card (pills, all off); each task shown as its steps before it starts; "Asks first" per task until he sets an app to "On her own"; never a password, card or one-time code field; nothing that buys, sends or deletes without its own yes; his own mouse or keyboard stops her; every step in Activity.
- Acceptance [S, his to change]: one real task in one app he picks (for example, hand a prompt to the Claude app and read back the first lines of its answer).
- Size: two sessions. The machinery is built; the work is the policy, the cards, the step preview, the recovery paths and their tests, and it is the most safety-sensitive work in the build.

### Session 6: how she speaks, and the close of Part 1
- One way of saying a date (full day and month names) used everywhere she speaks one (twelve places today) [T].
- The chain streamed more tightly; speech end to first sound, 6.6 to 7 s from asking to "listening", `turn-1`'s unfound sentence [T 12-07].
- The close: version, release notes, one check-up, the grid, the map.

## Part 2 (proposed as the next build, same order Ty agreed) [T 12-09: order agreed]
7. Realtime tools for Grok and Gemini Live, off by default, own controls, spend on the chip.
8. The document desk and her own project (mock-up first).
9. Web errands beyond parking: find-options with filters, sign-ins kept; .6's carried items.
10. The Gallery's Timeline and Randomize, and the readout drawer (mock-ups first).
11. "More models"; the reserve becomes everything but sleep's; her model facts.
12. Her memory's upkeep: the noticer's misses, the check-up's w03 and t02, his test-era memories.
Then the Hub's UI and debts as their own build [T 12-08], then the inbox, then v6.9.

Why two parts [S]: twelve sessions in one build is one long branch with one grid at the far end. Part 1 is everything that makes the free path good; it deserves its own close and its own grid. The order does not change.

## Open, for Ty
1. Part 1 as v6.8.8.8 and Part 2 as the build after (planner's pick), or all twelve sessions under one number.
2. Hands in sessions 4 and 5 (planner's pick: straight after commands), or later.
3. The first app she may press and type in, for H2's acceptance.
4. The paid card starts at the lowest effort since v6.8.8.7; on 12-09 Claude at Low gave one item where three were asked. Keep Low (fast), or measure Medium in session 1 (about $0.30).

## Carried from v6.8.8.7 (each placed)
- The private cloud's faults: session 1. The command read: session 3. The phrase rules: session 3. Dates: session 6. Speed: session 6.
- v6.8.8.6's Checkpoint 2 (ParkRDU): Ty's own booking for Dec 14 to 17, right after the .7 close; its result goes to session 9.
- The check-up's Swift result fix never compiled on his Mac: session 12.
- The terms card's source placement, the browser's "commit" label, the terms reader's 6,000 characters: session 9.

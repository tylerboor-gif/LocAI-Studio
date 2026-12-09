# v6.8.8.7 "Everyday" - close

**NOT RELEASED. Candidate.** Closed in session 5 (Gates F, U, L and Z; report [GATE_S5](GATE_S5.md)). The candidate tip is `a2c8ca7c` (or the paperwork tip after it); its CI run is run [48358460648](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48358460648) on `a2c8ca7c`: **green** (receipt VALID, 9 pass, 0 fail, 1 not run, 7 not applicable, `locaiVersion` 6.8.8.7; the one not-run check is the quick lane, which ran 42 files, all 42 passed, and reads ESCALATED E1 for the version number in `package.json` and `package-lock.json`, so the milestone grid is Ty's to dispatch). Gate L's green run is [48356202208](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48356202208) on `eb4e7a87` (receipt VALID, 10 pass, 0 fail, 7 not applicable; quick lane 124 of 124). The pull request to `main` is #126 (open). Built and checked on Linux and on the CI Mac. The milestone grid has not been run; it is Ty's to dispatch (RESUME). The closing check-up, the closing replay and the stage on the final tip have not run yet; they are Ty's closing steps.

Candidate: the tip of `claude/inspiring-einstein-cg57ph`. Its CI run is named in [BUILD_STATE](../../../BUILD_STATE.md). Ty merges.

Plain words used below. "The replay" is TIA, Check-up, Conversation replay: 28 sentences she is judged on, with an export. "The check-up" is TIA, Check-up. "The private cloud" is Apple's Private Cloud Compute. "The paid model" is a Gemini or Claude model Ty picks on the card "Apple + Paid Cloud", through his own key. "Deep brain first, with tools" means the big model reads each turn first and acts through tools (look something up, keep something, wait, open an app, set a timer) instead of two reads on this Mac first.

## The objective, and where it stands

The plan's goal (Ty, 12-07): "By the end of .7 I should be able to use TIA like an every day assistant... at least like I can use Siri", with the paid deep brain in this build. The design was one capable model per turn that acts through tools, measured by one replay before anything went live.

- With "Apple + Paid Cloud" selected she now answers with the paid model first, with her tools. On Ty's replay on Claude it scored 26 of 28 (his bar was 24). This is the part that is live.
- With the private cloud it scored 19 of 28. It is not live for the private cloud; Ty's trial switch still tries it there.
- She is not yet an everyday assistant by this measure alone: the two misses on Claude and the nine on the private cloud, and the faults below, are carried to v6.8.8.8. Nothing in this build has had its closing check on his Mac.

## What was built, by session

Reports marked (archive) moved to the archive branch (see "The archive"). The plan, the kickoffs and the last report stay in this folder.

| Session | What was built | Report |
|---|---|---|
| 1 | Measure before anything changes. Gate R: the conversation replay (a scripted set of sentences, run in the app, judged, with an export). Gate P: what Apple said reaches the check-up and the turn record; tool calls arrive whole; the check-up writes failed rows. Gate T: the candidate tools and the replay steps for today's reading, the private cloud and Qwen. Gate C: the lane steps. Nothing she says or does changed | [GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S1.md) (archive) |
| 2 | Gate A: the private cloud's allowance told truthfully (answered and refused calls counted apart). Gate D: the depth chart (Cloud Pro as the deep seat's understudy, his pick). Gate T: tools on the deep brain and deep brain first, both off. Gate J: the judge and the baseline step | [GATE_S2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S2.md) (archive) |
| 3 | Gate F: the allowance made honest (conversation's reserve, "Run it anyway", the Private cloud use page, the Terminal window proved and reopened, the query writer). Gate L1: the paid deep brain (the seat, the broker, the spend). Gate L2: what the paid brain may see. Gate L3 (her own tools on the paid brain) was not built here; the paid card's tools were built in session 4 | [GATE_S3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S3.md) (archive) |
| 4 | Gate P: the paid brain as its own card "Apple + Paid Cloud", with the rail's tint, one "may see" card, her turn tools on it. Gate M: a true measurement and Check-up's trial switch. Gate H: her hands on the Mac (open an app, music controls, a shortcut by what it does, which calendars), and the on-device command read, off. Gate C: the countdown. Gate D: her day (the morning brief, quiet hours, "Hey TIA") | [GATE_S4](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S4.md) (archive) |
| 5 | Gate F: what she does (the paid brain sees her own replies, the command read's schema, `remember` and `wait` are called, an errand's question waits in its conversation, she answers what she knows, two commands in a turn, the read first, "Run freely" restored). Gate U: what he sees (each model's own spend, a paid turn says what it was, nothing spoken into a replay, the countdown inside the horizon, the lowest thinking level for a spoken answer). Gate F part 2 after Ty's first measurements (a kept fact about another person, "hold on" holds, the export says who answered, the judge's check for a command on a plain sentence, the command read not live). Gate L on his rulings: deep brain first live for the paid model; the trial switch for the private cloud only; the replay withdraws every memory it kept. Gate Z: this close | [GATE_S5](GATE_S5.md) |

Archive links: every `(archive)` report is at `https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/<name>.md`, for example [GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S1.md). v6.8.8.6's whole folder is there too, at `.../docs/build-contract/v6.8.8.6/<name>.md`, for example its [close report](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md).

## What went live in this build, and what did not

**Live:**
- Deep brain first, with tools, for the paid model (Ty's ruling, from 26 of 28 on his replay). Selecting the card "Apple + Paid Cloud" is the choice; the paid model answers, acts through her tools and runs up to two Mac commands in a turn, each by its own "Asks first" or "On her own".
- The paid model's own spend on its own mark, a paid turn named by its model and provider, the allowance told truthfully, "Run it anyway", the Private cloud use page.
- A fact he asks her to keep about someone else is kept; a refused keep says why in LocAI's own words; "hold on" holds; "Run freely" on a shortcut for reads and creates (sends and deletes still ask).
- The replay withdraws its errands and every memory it kept, so no made-up fact stays in his Memory.

**Built but not live, and why:**
- Deep brain first for the private cloud: its replay scored 19 of 28, below his bar. It runs only when he turns on the trial switch, which now says "for the private cloud only".
- The on-device command read (L2): its own call 18 of 28 right, 2 false starts of 22, 1 of 8 pairs, 878 ms added; in the turn-facts call 18, 6, 0 and 1,227 ms. On his Mac it read "30 seconds" as 30 minutes and asked "Open Notes?" after "play a song". It stays behind the probe step and is not live (`LIVE_COMMAND_READ` stays null).
- The phrase rules (`triggers/nextConversation.ts`, `memory/learner.ts`): they were to retire only if the private cloud went live; it did not, so they and their tests stay.

## Ty's results

Everything here is what Ty's Mac showed, from his exports and receipts as the planner and the session kickoffs recorded them. Nothing is claimed beyond it. The closing check-up, the closing replay and the stage on the final tip have not run; they are his closing steps in RESUME.

**Before session 5 (12-07 and 12-08, as recorded in the kickoffs).**
- 12-07: with the private cloud answering, the replay scored 21 of 24 (first sound 1,626 ms). Re-scored on 12-08 with the stricter judge: 20 of the 24 it holds.
- 12-08, on `c5290f21`: the "Deep brain first, with tools" replay did not run deep brain first (`deepFirst: 0`), 19 of 28; a reserve rule had turned it off (fixed in session 4).
- 12-08, on `e726a548`: deep brain first, paid Claude Sonnet 5.5 22 of 28; the private cloud 22 of 28 (first sound median 1,403 ms, 33 private-cloud calls). The on-device command read failed 50 of 50 because its schema used a field kind Senses does not accept (fixed in F2). Faults seen: the paid brain saw none of her earlier replies; "Remember..." answered in words with nothing kept; "Hold on a second." got "Waiting." with no hold; an errand's question took his next turn.

**First measurement of session 5 (12-08, on `ffdb8c4c` and before).**
- The on-device command read, its own call: 18 of 28 right, 2 false starts of 22, 1 of 8 pairs, 878 ms added. In the turn-facts call: 18, 6, 0, 1,227 ms.
- Live faults: "30 seconds" read as 30 minutes; "Open Notes?" after "play a song".
- The keeper refused his brother's name (`explicit-only:other-person`); "Hold on" did not hold; the export read "qwen" for turns Qwen did not answer. These are F9, F10 and F11.

**Second measurement (12-09, on `5b6719c2`).**
- The paid replay (Claude, deep brain first, with tools): **26 of 28**.
- The private cloud's replay: **19 of 28**; its faults are in "Carried to v6.8.8.8".
- The builder's reading, not a measurement: the judge is stricter since Gate F (F5 added "no look-up" to five sentences; F12 marks a Mac command on a sentence that is not one), so the private cloud's 19 is not a like-for-like drop from 22.

**Not yet run:** the closing check-up, the closing replay as she now is on the paid model, the stage on the final tip, the merge, the grid.

## Scope of session 5, item by item

Four words are used. **Built as written**, **Built differently** (the row says how), **Not built** (the row says why), and **As ruled** (Ty ruled a different setting than the kickoff proposed). Nothing in this table is tested on Ty's Mac beyond what "Ty's results" lists. Details are in [GATE_S5](GATE_S5.md).

| Item | Status |
|---|---|
| F1 | built as written: a paid reply carries her own earlier paid replies; carried turns and what LocAI read stay withheld |
| F2 | built as written: the command read asks `minutes` as a string; one list of the field kinds Senses accepts, held by one test |
| F3 | built as written: `remember` and `wait` are described for anything he asks her to keep and for "hold on"; measured by his replays, not asserted |
| F4 | built differently: the early "errand follows" branch is gone; the question belongs to its conversation and waits up to 10 minutes; a turn takes it only when the deep brain's `answer_errand` tool (or the on-device `answers_errand` field) says it answers it |
| F5 | built as written: `look_up` is for what may have changed or what she cannot know; b1, b2, b3, f1, g1 gained `noLookup` (how many exports would now miss: the container has no copy of the exports; from the kickoff's account, three more on the private cloud's) |
| F6 | built as written, with choices: up to two Mac commands in the order called, each through the dispatcher; a command that asks first holds the next; a failed one stops the rest; eight two-command sentences in the probe |
| F7 | built as written: the on-device read goes first when the command read is on (never both at once); it is not live (F13) |
| F8 | built as written, with a safer reading: "Run freely" returns for reads and creates, bound to the shortcut's macOS identity and counted only when chosen from this build on (question S5-2) |
| F9 | built as written, with a second cause found: his remember call is the explicit ask for the keeper's one screen; the keeper's own-words check reads a possessive as grammar; a refused keep says why in LocAI's own line; the same fact is not sent again |
| F10 | built as written: `wait` always sets the hold |
| F11 | built as written: the export says who answered each turn in plain words |
| F12 | built as written: the judge misses LocAI asking "Open ...?" or running a Mac command on a sentence whose act is not a command |
| F13 | built as written: the command read is not live; the trial switch does not turn it on; numbers and faults carried |
| U1 | built as written: each paid model's own dollars beside its own mark; the hover lists each |
| U2 | built as written: a paid turn names its model and provider; `privacy.egress` says deep turns went to that provider; a paid receipt is not `fm-serve` or `pcc-`; token counts on tool-call turns |
| U3 | built as written: reminders, Says, timers and the brief wait while a replay runs and come after it (also after a Stop; question S5-3) |
| U4 | built as written: the countdown pills sit inside the horizon at 12 o'clock below the recording mark, never in the composer; the rim pulses white once a second while a timer runs; still under Calm motion and reduced motion |
| U5 | built as written (the planner's proposal): each paid model starts at its lowest thinking level for a spoken answer and says so; his own choice wins (question S5-1) |
| L1 | as ruled: deep brain first, with tools is live for the paid model (26 of 28); the private cloud's two settings do not change (19 of 28) |
| L2 | as ruled: `LIVE_COMMAND_READ` stays null |
| L3 | as ruled: the phrase rules and their tests stay; carried to v6.8.8.8 |
| L4 | built as written: the trial switch turns on only what is not yet live (the private cloud), its line says so, the chip's "trying deep brain first" shows only where it applies |
| L5 | built as written (Ty's ruling): the replay withdraws every memory it kept, in the same `finally` as its errands; tested through a run that finishes, throws or is stopped |
| Z1 | built as written: version 6.8.8.7 in `package.json`, the lock and `APP_VERSION`; `npm install` is in his steps |
| Z2 | built as written: the release entry says what went live, what did not and why |
| Z3 | built as written: AGENTS.md, RESUME.md, BUILD_STATE.md, the code map and this report current; "Ty's results" filled; the folder archived (below) |
| Z4 | built as written: Ty's closing steps are in RESUME, each naming the page, the tab, the control and the line on screen that proves the right thing is selected; the closing paperwork carries `[skip ci]` |
| Z5 | built as written: the carried list is below and in RESUME |

## Carried to v6.8.8.8

Written here and in RESUME so nothing is lost.

From the kickoff's Z5 list:
- v6.8.8.6's Checkpoint 2 (booking on ParkRDU) and its milestone-grid note: still not run. v6.8.8.6's merge (PR #125) is done; its grid was not dispatched.
- `turn-1`'s unfound sentence.
- About 7 s from asking to "listening".
- The noticer's two misses.
- The check-up's w03 and t02.
- The terms card's source placement.
- The check-up's Swift result fix (Gate P of session 1): it is not compiled on the CI Mac (LocAIEvals needs full Xcode there), and whether it compiled on Ty's Mac is not known from his results; the first full check-up in his closing steps shows it (each skill reading "Scored by ... just now", not "The check stopped (code 1)").
- The calendar and reminder "add" rules read a sentence by its words ("...when you call me boss" was answered as a calendar add): for v6.8.8.8's commands gate.
- The reserve becoming everything but sleep's.
- Qwen taking tools.
- Learning from the paid brain.
- The Hub's UI and debts as their own build after v6.8.8.8.

From GATE_S5:
- The on-device command read: own call 18 of 28 right, 2 false starts of 22, 1 of 8 pairs, 878 ms added; turn-facts call 18, 6, 0, 1,227 ms; faults "30 seconds" as 30 minutes and "Open Notes?" after "play a song". Not live.
- The turn-facts keep path still tells the reply seat when a keep is refused instead of giving LocAI's own line.

From Ty's rulings of 12-09:
- The phrase rules (`triggers/nextConversation.ts`, `memory/learner.ts`) and their tests stay (L3).
- Deep brain first for the private cloud: 19 of 28; the trial switch only.
- From the private cloud's run: "Who are you?" and "Remember that my brother's name is Oswin." were answered with an earlier parking question; b1, b3, g1 and h1 searched for what she knows; "Correction: nothing was actually done on this turn" on c1 (which was kept) and on m1; f1 gave one of three; i2 said 399.
- Dates are worded with a short weekday in twelve places: one shared spoken date.
- Replay conversations are not clean of Ty's last real conversation.
- The replay's cost line counts "As she is" as about 24 answers; with the paid model deep brain first, all 28 are asked (about $0.30, not about $0.26).

From the plan's roadmap ([PLAN](PLAN.md), "The roadmap, so nothing is lost"): unchanged; v6.8.8.8 starts from it and from this list.

## Ty's steps

They are in RESUME, one list.

## Questions for Ty

No answers were brought to S5-1 to S5-3. Their defaults stand. The full table is in [GATE_S5](GATE_S5.md).

| # | What I am asking | Default taken | What you would notice | Example |
|---|---|---|---|---|
| S5-1 | Should the paid card keep starting at its lowest thinking or effort level? | Yes | Quicker first words; you can raise it for a run | Claude Sonnet 5.5 shows "Low (for a spoken answer)"; you press High for this run |
| S5-2 | Should a shortcut you set to "Run freely" before this build ask until you choose "Run freely" again? | Yes, choose it once more | That shortcut still asks once you name it | "Turn the yurt lights on" asks "Run Yurt Lights On with no input?" until you press Run freely on its row |
| S5-3 | If you press Stop to end a replay, should a reminder that came due during it still be said afterwards? | Yes, just after the replay ends | A reminder spoken a moment after the replay stops | "Call the plumber" came due mid-replay; she says it when the replay stops |

## The archive (house rule 16)

Branch: `archive/build-contracts-to-v6.8.8.7`. It holds everything as it was written at the close, at the same paths: `https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract`.

- Moved off this branch: the whole folder `docs/build-contract/v6.8.8.6` and this build's reports GATE_S1, GATE_S2, GATE_S3 and GATE_S4.
- Kept here: PLAN, every SESSION kickoff (they carry the amendments), GATE_S5 and this report.
- Earlier builds' folders are on the earlier archive branches (the latest before this one is `archive/build-contracts-to-v6.8.8.6`).
- Every link in the repository that pointed at a moved file now points at the archive branch.

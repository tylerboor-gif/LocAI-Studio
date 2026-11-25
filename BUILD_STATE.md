# v6.8.8.2 "Sleep" (IN PROGRESS · NOT RELEASED)

Branch `claude/gifted-mayer-yywhg7`, started from `main` at `90b04da1` (the v6.8.8.1 merge). Plan: [PLAN](docs/build-contract/v6.8.8.2/PLAN.md). Gate reports in `docs/build-contract/v6.8.8.2/`.

**Status: Gates A and C built; A1b (PCC through Terminal) works on Ty's Mac (the "LocAI private cloud" Terminal window). Ty's `pcc-1` on `c2f7a714` passes the stop rule (8 of 8), so Gate B goes ahead.** Linux-checked; the sandbox Mac CI is the full check. Nothing is claimed on Ty's Mac until he runs it.

- **Gate A, measure Apple's private cloud through `fm serve`: built, plus A1b.** Ty's `pcc-1` on `c94ca5e7`: every `pcc` call was a 503 "not available in this context"; `fm` serves the private cloud only when attached to a terminal. A1b runs `fm serve` with LocAI's own Terminal session as its input, else in a minimised "LocAI private cloud" Terminal window, else keeps the "TAI Cloud" shortcut, proven by one tiny call at start. Which way worked waits for Ty's next `pcc-1`. Also: a 503 is NOT RUN in `pcc1-tools` and `pcc1-size`; GitHub posting names the real status or error. [GATE_A](docs/build-contract/v6.8.8.2/GATE_A.md)
- **Gate C, leftovers: built.** Each with its cause named from code. Ty's `c1-decide`: about-Ty costs 164 ms, the shorter wording saves 21 ms, so no change. The `c94ca5e7` CI failure was C4's invented-specifics rule refusing "I'm" (check-up n1); the rule is fixed, the test unchanged. r5 carried to Gate D. [GATE_C](docs/build-contract/v6.8.8.2/GATE_C.md)
- **Gate B, the private cloud in the deep seat: built.** Deep turns go to Apple's private cloud through fm serve, streamed, with what Qwen gets (persona, capabilities, memory, history, web passages, private sources by Ty's ruling; never MacGPT). Qwen answers images and every fallback (setting, cloud off, quota, fm serve down, a failure before text), each named on the route; nothing is sent before the decision; Qwen loads on demand. [GATE_B](docs/build-contract/v6.8.8.2/GATE_B.md)
- **Gate D, the sleep pass: first slice built.** The scheduler and journal (overnight or after 30 quiet minutes; yields to any conversation; waits only under critical pressure; Pause and Idle work hold it), consolidation applied with Undo (scripted-run and LocAI-text memories dropped, re-grounding, duplicates, outdated, corrected demoted, AFM screening pairs), the handover note rewritten after, the allowed-change list, Health's Sleep line. D4–D7's mining, replay, pins, lessons and watchdog are next. [GATE_D](docs/build-contract/v6.8.8.2/GATE_D.md)
- **Gate E, delivery: first slice built.** The pill at the orb's rim, Mini TIA's ribbon and drawer (Undo, Keep, Do it, Later, Dismiss, the transcript). "What's waiting?" by the typed decision, "Save this" and Help are next. [GATE_E](docs/build-contract/v6.8.8.2/GATE_E.md)
- **Next:** Ty's Gate B check (GATE_B.md); the rest of D and E; one owner check; the close. Ty's "Check-up · Private cloud" result is still to come.
- **Last merged build:** v6.8.8.1 "Scan", merged by Ty at `90b04da1` ([pull request 116](https://github.com/tylerboor-gif/LocAI-Studio/pull/116)).
- **Known failing, not from this build:** `tests/hub-execution/v6875-gate8.ts` and `tests/hub-execution/v6821-contained-profile.ts` (in `KNOWN_FAILING`, for the later Hub build).

The v6.8.8.1 close state is in its [CLOSEOUT](docs/build-contract/v6.8.8.1/CLOSEOUT.md).

## History

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is kept on the archive branch at the same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md

# v6.8.8.4 "Turn" build state

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Code tip `6e245872`; the paperwork commit after it carries [skip ci]. Not released. Never merged by a builder; the milestone grid has not been dispatched.

| Gate | State |
|---|---|
| 0 | Done (paperwork only). [GATE_0](GATE_0.md). Baseline from Ty's run on `main`. |
| A | Built on Linux with tests. [GATE_A](GATE_A.md). A1 pushed alone as `a0f19c28` (sandbox CI run 46319086053 passed). A2 to A4 are in `bb86c843`; CI fixes in `6e245872` (sandbox CI green). Checkpoint 1 run: turn-1 failed SENTENCES_SPLIT (1 split; 6 of 6 found), practice-1 passed; corrective A5 in session 2. |
| B | Built on Linux with tests. [GATE_B](GATE_B.md). Checkpoint 1 run: turn-1 failed SENTENCES_SPLIT (1 split; 6 of 6 found), practice-1 passed; corrective A5 in session 2. |
| A5 | Built on Linux with tests. [GATE_A5](GATE_A5.md). Sandbox CI run 46457589445 on 3302e43a green (7 pass, 0 fail, 2 not run: NEEDS_FULL_XCODE and the quick lane's ESCALATED E1 from the lock change; 292 of 292 passed). |
| C | Built on Linux with tests. [GATE_C](GATE_C.md). Sandbox CI run 46465972452 on ff45ab4d failed on one stale probe-kit test (open-1: talk-1 without talk-turns), fixed under rule 19; run 46470632142 on 9c1c6295 green (7 pass, 0 fail, 2 not run: NEEDS_FULL_XCODE and the quick lane's ESCALATED E1; 385 of 385 passed). Stopped for Checkpoint 2. |
| D, Z | Not started. |

**Checkpoint 1 results (Ty's Mac, `ca59b344`, 11-30).** Details in [SESSION_2](SESSION_2.md).

| Check | Result |
|---|---|
| turn-1 | Fail, SENTENCES_SPLIT: 6 of 6 found, 1 split, 7 replies, hostLineOnFragment 0, closesWhileVoiced 0, median first sound 3,238 ms |
| Before (a0f19c28) | 5 of 6 found, 1 split, 8 replies, 3 fragment replies, 1 host line on a fragment, 2 closes while voiced |
| practice-1 | Pass, PRACTICE_PASSES: 4 of 4, 15 single-candidate picks |
| TV conversation | One 236-character sentence with pauses, heard whole, answered once; the preference was kept in Memory, nothing from the TV |
| Smart Turn trial | 13 closes scored; he kept talking after 6; the model would have held 2 of those; 1 wrong delay; 47 ms median |
| Ty | "This convo went waaaay better in terms of allowing me to finish." |

**Session 2:** Gate A5, then Gate C, then stop for Checkpoint 2.

**State: Stopped for Checkpoint 2. Ty's steps are at the top of GATE_C.md.**

**CI:** Sandbox CI run 46325283682 on bb86c843 failed: 9 quick-lane files and `tai-ambient.ts` in the Swift step. Causes and fixes:
  - (a) Production: the one rule's window did not end when her reply finished sounding. Her short question "Which camera?" had his answer joined to his previous turn. Ambient wake-word turns were also joined to each other. Now her finished reply ends the window, and only conversation turns join.
  - (b) Production: the Insights "Asked again within 30 seconds" tile now names the deep seat "Deep brain".
  - (c) Tests pinned to the old behaviour were rewritten under rule 19. The voice picker and the Apple bridge wait past `CONTINUATION_MS` before a second sentence, and the bridge adds a joined-redirect case. The label fixtures record the deep seat. The host-lifecycle test allows the preview stack; its old failure message dumped the whole tree and the process was OOM-killed.
  - Run 46333369971 on 6e245872: green (job `sandbox-ci` success). Receipt VALID: 7 pass, 0 fail, 2 not run. Quick lane: 322 files, 322 passed, 0 failed, 2 escalations (verdict ESCALATED, code E1), 10 deferred. Swift step: 15 files, 15 passed. Not run: `evals-package-build` (NEEDS_FULL_XCODE, runs in Ty's check-up probe) and the quick lane's ESCALATED verdict. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46333369971.
  - The earlier run for the A1 commit a0f19c28 (46319086053) passed.

**Not verified on Ty's Mac:** all of it. The fixtures are scripted inputs, not acoustic evidence. The Smart Turn model could not be loaded in the container (its CDN is blocked), so the trial's scoring is unchecked against the real model.

**Testing rule for this build:** before each push run typecheck and the touched tests only. Sandbox CI is the full check. The plan wins over TESTING.md's pre-push line. Never run the full selection in the container.

**For builders:** to run the barge-in simulator on Linux, download a Swift 6.1 Linux toolchain into `/opt` and point `LOCAI_SWIFTC` at its `swiftc`.

**Questions for Ty:**
1. The turn trial uses a switch on the command line (`npm run turn:trial -- on`), not a toggle in the app. It is a measurement on your Mac only and is off by default. If you want a toggle, I can add one in .5. (Gate A)
2. A turn answered by the helper guard does not act on "what's waiting" or "save". If LocAI Voice ever stops answering, those two need a second ask. (Gate A)
3. Should `CONTINUATION_MS` (1.5 s) change? A short answer within 1.5 s of her reply first sounding joins the turn before it. (Gate A)
4. Is the reading right that the reply path refuses only the `held-during-playback` unsure mark, not all four (the other three would break promises she makes today)? Memory still skips all four. (Gate A5)
5. Should the memory check-up score "remembers correctly" in its own session run, without the cap of 5, so one wrong keep cannot fail up to three cases? (Gate A5)
6. Take adm-zip 0.6.1 now, with a try/catch around `intake.mjs`'s `getData`, and katex 0.19.1 with a visual check of a math message on your Mac? (Gate A5)
7. A red CI run returns the failing steps' names and the run link, not the log's tail. Add GET `/actions/jobs/<id>/logs` to the publisher's allowlist in .5? (Gate C)
8. Ticket jobs now plan on Start (one press, estimate first); the separate Plan button is gone. OK? (Gate C)
9. The checker must be on a different provider from the writer; an all-one-provider crew is BLOCKED. OK, or fall back to the Lead with a warning? (Gate C)
10. The task check waits up to 40 minutes for the CI run, reading it every 30 seconds. OK? (Gate C)
11. The probe-list allowance mechanism (`stageAllowances`, DIRTY_TREE only) is new to the kit. Keep it? (Gate C)

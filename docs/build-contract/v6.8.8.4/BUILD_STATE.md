# v6.8.8.4 "Turn" build state

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Code tip `6e245872`; the paperwork commit after it carries [skip ci]. Not released. Never merged by a builder; the milestone grid has not been dispatched.

| Gate | State |
|---|---|
| 0 | Done (paperwork only). [GATE_0](GATE_0.md). Baseline from Ty's run on `main`. |
| A | Built on Linux with tests. [GATE_A](GATE_A.md). A1 pushed alone as `a0f19c28` (sandbox CI run 46319086053 passed). A2 to A4 are in `bb86c843`; CI fixes in `6e245872` (sandbox CI green). Waiting for Checkpoint 1. |
| B | Built on Linux with tests. [GATE_B](GATE_B.md). Waiting for Checkpoint 1. |
| C | Not started. Session 2, after Checkpoint 1's fixes. |
| D, Z | Not started. |

**Stopped for Checkpoint 1.** Ty's steps are at the top of GATE_A.md.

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
4. Please export the 11-29 check-up run's memory skill rows (Check-up > Skills > Export this run) and send them to the planner. They hold the `actual` strings for n1, n2, r4 and r5. No fix was made blind. (Gate B)
5. Registration of Gate B's three new test files was done by the builder with your approval (11-29), after the permission classifier blocked a subagent's edit. (Gate B)

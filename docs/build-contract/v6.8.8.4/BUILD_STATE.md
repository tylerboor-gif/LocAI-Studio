# v6.8.8.4 "Turn" build state

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Code tip `bb86c843`; the paperwork commit after it carries [skip ci]. Not released. Never merged by a builder; the milestone grid has not been dispatched.

| Gate | State |
|---|---|
| 0 | Done (paperwork only). [GATE_0](GATE_0.md). Baseline from Ty's run on `main`. |
| A | Built on Linux with tests. [GATE_A](GATE_A.md). A1 pushed alone as `a0f19c28` (sandbox CI run 46319086053 passed). A2 to A4 are in `bb86c843`. Waiting for Checkpoint 1. |
| B | Built on Linux with tests. [GATE_B](GATE_B.md). Waiting for Checkpoint 1. |
| C | Not started. Session 2, after Checkpoint 1's fixes. |
| D, Z | Not started. |

**Stopped for Checkpoint 1.** Ty's steps are at the top of GATE_A.md.

**CI:** Sandbox CI run 46325283682 for bb86c843: in progress (job `sandbox-ci`, at step 8 of 11 when read; no step has failed). https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46325283682. The earlier run for the A1 commit a0f19c28 (46319086053) passed.

**Not verified on Ty's Mac:** all of it. The fixtures are scripted inputs, not acoustic evidence. The Smart Turn model could not be loaded in the container (its CDN is blocked), so the trial's scoring is unchecked against the real model.

**Testing rule for this build:** before each push run typecheck and the touched tests only. Sandbox CI is the full check. The plan wins over TESTING.md's pre-push line. Never run the full selection in the container.

**For builders:** to run the barge-in simulator on Linux, download a Swift 6.1 Linux toolchain into `/opt` and point `LOCAI_SWIFTC` at its `swiftc`.

**Questions for Ty:**
1. The turn trial uses a switch on the command line (`npm run turn:trial -- on`), not a toggle in the app. It is a measurement on your Mac only and is off by default. If you want a toggle, I can add one in .5. (Gate A)
2. A turn answered by the helper guard does not act on "what's waiting" or "save". If LocAI Voice ever stops answering, those two need a second ask. (Gate A)
3. Should `CONTINUATION_MS` (1.5 s) change? A short answer within 1.5 s of her reply first sounding joins the turn before it. (Gate A)
4. Please export the 11-29 check-up run's memory skill rows (Check-up > Skills > Export this run) and send them to the planner. They hold the `actual` strings for n1, n2, r4 and r5. No fix was made blind. (Gate B)
5. Registration of Gate B's three new test files was done by the builder with your approval (11-29), after the permission classifier blocked a subagent's edit. (Gate B)

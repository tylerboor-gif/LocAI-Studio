# v6.8.8.4 "Turn" build state

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Checkpoint 2 ran on `cdfcc101`; sandbox CI green on `9c1c6295`. Not released. Never merged by a builder; the milestone grid has not been dispatched.

| Gate | State |
|---|---|
| 0 | Done (paperwork only). [GATE_0](GATE_0.md). Baseline from Ty's run on `main`. |
| A | Built on Linux with tests. [GATE_A](GATE_A.md). A1 pushed alone as `a0f19c28` (sandbox CI run 46319086053 passed). A2 to A4 are in `bb86c843`; CI fixes in `6e245872` (sandbox CI green). Checkpoint 1 run: turn-1 failed SENTENCES_SPLIT (1 split; 6 of 6 found), practice-1 passed; corrective A5 done in session 2. |
| B | Built on Linux with tests. [GATE_B](GATE_B.md). Checkpoint 1 run: turn-1 failed SENTENCES_SPLIT (1 split; 6 of 6 found), practice-1 passed; corrective A5 done in session 2. |
| A5 | Built on Linux with tests. [GATE_A5](GATE_A5.md). Sandbox CI run 46457589445 on 3302e43a green (7 pass, 0 fail, 2 not run: NEEDS_FULL_XCODE and the quick lane's ESCALATED E1 from the lock change; 292 of 292 passed). |
| C | Built on Linux with tests. [GATE_C](GATE_C.md). Sandbox CI run 46465972452 on ff45ab4d failed on one stale probe-kit test (open-1: talk-1 without talk-turns), fixed under rule 19; run 46470632142 on 9c1c6295 green (7 pass, 0 fail, 2 not run: NEEDS_FULL_XCODE and the quick lane's ESCALATED E1; 385 of 385 passed). Checkpoint 2 run by Ty on `cdfcc101` (below). |
| A6 | Built on Linux with tests. [GATE_A6](GATE_A6.md). Checkpoint 2 corrective: one native rule for "whose audio", Qwen fact, probe host lines, Mini "Show less", not-applicable, adm-zip/katex, CI log tail. Native simulator 16 of 16. Sandbox CI green on `1d2655e6` (run 46528411204: 7 pass, 0 fail, quick lane 430 of 430 ESCALATED E1, evals-package-build not applicable). |
| D | Built on Linux with tests. [GATE_D](GATE_D.md). `integrationGaps`, the 44-model grandfather file, "Integrate with the Hub", the base line's own heading, the Go label. Sandbox CI green on `1d2655e6` (run 46528411204: 7 pass, 0 fail, quick lane 430 of 430 ESCALATED E1, evals-package-build not applicable). |
| D3 | Built on Linux with tests. [GATE_D](GATE_D.md). The one box shows its crew on the shared chooser. Sandbox CI green on `1d2655e6` (run 46528411204: 7 pass, 0 fail, quick lane 430 of 430 ESCALATED E1, evals-package-build not applicable). |
| E | Built on Linux with tests. [GATE_E](GATE_E.md). The CI Mac lane sends no pack and Approve can be pressed; one completeness rule with a permanent unwired fixture; the closing probe judges a no-ticket job by its grant. Quick lane (test owner): 112 files passed. Sandbox CI on the session tip: pending. |
| F | Built on Linux with tests. F1 (the no-ticket path, stand-ins; small repository plus an over-cap case). F2 build-1, below the page, built in session 5: `npm run probe -- --stage build-1`. [GATE_F](GATE_F.md). Checkpoint 3 ready. Sandbox CI: run 46711050891 green on a71ce919; the session's last code commit: run 46721946163 green on 6f173ed9. |
| G | Built on Linux with tests: G3, G4, G6 (session 4); G2 (receipt read from the job log), G1 (reopening recovers the job), G5 (one summary) in session 5. [GATE_GH](GATE_GH.md). Sandbox CI: run 46711050891 green on a71ce919; the session's last code commit: run 46721946163 green on 6f173ed9. |
| H | Built: H1, H2, H3 (typecheck stops the sandbox stage), house rule 20, and in session 5 the quick lane in parallel (3 shards plus a serial shard): 481 s on the VM, whole run 13m24s. [GATE_GH](GATE_GH.md). Sandbox CI: run 46711050891 green on a71ce919; the session's last code commit: run 46721946163 green on 6f173ed9. |
| Z | Not started. After Checkpoint 3. |

**Checkpoint 1 results (Ty's Mac, `ca59b344`, 11-30).** Details in [SESSION_2](SESSION_2.md).

| Check | Result |
|---|---|
| turn-1 | Fail, SENTENCES_SPLIT: 6 of 6 found, 1 split, 7 replies, hostLineOnFragment 0, closesWhileVoiced 0, median first sound 3,238 ms |
| Before (a0f19c28) | 5 of 6 found, 1 split, 8 replies, 3 fragment replies, 1 host line on a fragment, 2 closes while voiced |
| practice-1 | Pass, PRACTICE_PASSES: 4 of 4, 15 single-candidate picks |
| TV conversation | One 236-character sentence with pauses, heard whole, answered once; the preference was kept in Memory, nothing from the TV |
| Smart Turn trial | 13 closes scored; he kept talking after 6; the model would have held 2 of those; 1 wrong delay; 47 ms median |
| Ty | "This convo went waaaay better in terms of allowing me to finish." |

**Checkpoint 2 results (Ty's Mac, `cdfcc101`, 11-30).** Details in [SESSION_3](SESSION_3.md).

| Check | Result |
|---|---|
| build-0 | Pass, REACHED_THE_GRANT_DIALOG. New copy equals the commit (2,617 files); the old folder copy had 2,425 extra files; canary outside refused |
| The typo job from the one box | Staged from the branch at cdfcc10, base line shown, planned for $0.05, waiting at Go. Both Go buttons say "Go · est $0.24" and nothing says the first press opens the sheet and spends nothing. Ty read Go as spending |
| turn-1, gain raised | Fail: 5 of 6 found, 2 split with a sounded part reply, median first sound 5,473 ms, 8 quiet-input closes, 19 suppressed turns |
| turn-1, gain back to his original | Fail: 5 of 6 found, 1 split, 1 sounded part reply, median first sound 1,682 ms, 5 quiet-input closes, 4 suppressed turns |
| Dependencies | 2 advisories left; cleared by Ty |

**Session 4 kickoff results (Ty's Mac, `5f09d2ca`, 12-01).** Details in [SESSION_4](SESSION_4.md).

| Check | Result |
|---|---|
| turn-1 | 6 of 6 sentences matched, `echoTurnsAnswered` 0, `echoTurnsRouted` 0, 1 interruption stopped in 2 ms, median first sound 2,087 ms, one split (38 ms of a reply sounded in a two-second pause) |
| The sheet | Button reads "Open the sheet · nothing is spent yet"; the crew line names the CI Mac as checker. It also read "2,086 of 2,000 entries ... over the limit" with the CI Mac chosen (Gate E1) |
| Ty's answers to SESSION_3's questions | 1 yes, only after two clean turn-1 runs (this was the first); 2 yes; 3 keep in .4; 4 yes; 5 yes |

**Session 4 order:** Gate E -> Gate F -> push -> Gate G (if room) -> Gate H -> push -> stop for Checkpoint 3 -> Gate Z. [SESSION_4](SESSION_4.md) wins over PLAN.md, GATE_C, GATE_D, SESSION_3 and this file where they differ.

**Session 5:** CI time (quick lane in shards, F1 on a small repository), G2, G1, G5 and build-1, each with tests; then stop for Checkpoint 3. Product finding: staging could fail when the folder is repacked meanwhile (`git clone` exit 128 in `checkoutCommit`), fixed in 6f173ed9 with `--no-local`; the next VM run (46721946163) was green, the over-cap case staging 2,014 files in 1,014 ms ([GATE_GH](GATE_GH.md)). [SESSION_5](SESSION_5.md) wins where it differs from SESSION_4.

**State: session 5 built CI time, G2, G1, G5 and build-1 on Linux with tests; stopped for Checkpoint 3 (steps at the top of [GATE_F](GATE_F.md) and RESUME.md); CI: run 46721946163 green on 6f173ed9 (the last code commit): 8 pass, 0 fail, 1 not applicable (evals-package-build, NEEDS_FULL_XCODE); quick lane 350 of 350 in 442 s; whole run 11m54s; the F1 over-cap case staged 2,014 files in 1,014 ms with the clone fix. The commits after it are paperwork only and have their own run. Nothing is verified on Ty's Mac. Gate Z waits for Checkpoint 3.**

**Decisions (Ty, 12-01) [T].**
1. Do not build "Use my own change" now; it is a .5 idea to judge on its own merits (design text kept in GATE_F). Build the smaller build-1 below the page: the probe drives the launcher's publisher (stage, real grant dialog, wip push of a fixed harmless change, real CI run on the VM, real draft dialog; counts and codes only; names the first failing step; Ty closes the draft and deletes the branch). The product path is rehearsed by a real one-line typo job from the Hub's one box with "LocAI's code" on and a $0.50 limit. Checkpoint 3 is build-1, then the typo job, then the Neon job ($2 a job, $6 in all).
2. G1, G2 and G5 are built before the Neon job (session 5).
3. Retiring the older echo rules waits for a second clean turn-1.

**Decisions (Ty, 11-30).** All session 1 and 2 questions were answered "default agreed":
1. Turn trial stays a command-line switch (`npm run turn:trial -- on`); no app toggle in this build. (Gate A)
2. A helper-guard turn answers but takes no drawer or save action. (Gate A)
3. `CONTINUATION_MS` stays 1,500 ms. (Gate A)
4. The reply path refuses only the `held-during-playback` unsure mark; Memory still skips all four. (Gate A5)
5. The memory check-up scores "remembers correctly" in its own run, without the cap of 5. (Gate A5)
6. Take adm-zip 0.6.1 (with a try/catch in `intake.mjs`) and katex 0.19.1. (Gate A5)
7. Add GET `/actions/jobs/<id>/logs` so a red CI run returns the log's tail. (Gate C)
8. Ticket jobs plan on Start (one press); no separate Plan button. (Gate C)
9. The checker must be on another provider; an all-one-provider crew is BLOCKED. (Gate C)
10. The task check waits up to 40 minutes for the CI run, reading every 30 seconds. (Gate C)
11. Keep the probe-list allowance (`stageAllowances`, DIRTY_TREE only). (Gate C)

**CI:** Sandbox CI run 46325283682 on bb86c843 failed: 9 quick-lane files and `tai-ambient.ts` in the Swift step. Causes and fixes:
  - (a) Production: the one rule's window did not end when her reply finished sounding. Her short question "Which camera?" had his answer joined to his previous turn. Ambient wake-word turns were also joined to each other. Now her finished reply ends the window, and only conversation turns join.
  - (b) Production: the Insights "Asked again within 30 seconds" tile now names the deep seat "Deep brain".
  - (c) Tests pinned to the old behaviour were rewritten under rule 19. The voice picker and the Apple bridge wait past `CONTINUATION_MS` before a second sentence, and the bridge adds a joined-redirect case. The label fixtures record the deep seat. The host-lifecycle test allows the preview stack; its old failure message dumped the whole tree and the process was OOM-killed.
  - Run 46333369971 on 6e245872: green (job `sandbox-ci` success). Receipt VALID: 7 pass, 0 fail, 2 not run. Quick lane: 322 files, 322 passed, 0 failed, 2 escalations (verdict ESCALATED, code E1), 10 deferred. Swift step: 15 files, 15 passed. Not run: `evals-package-build` (NEEDS_FULL_XCODE, runs in Ty's check-up probe) and the quick lane's ESCALATED verdict. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46333369971.
  - The earlier run for the A1 commit a0f19c28 (46319086053) passed.

**Not verified on Ty's Mac:** all of it. The fixtures are scripted inputs, not acoustic evidence. The Smart Turn model could not be loaded in the container (its CDN is blocked), so the trial's scoring is unchecked against the real model.

**Testing rule for this build:** before each push run typecheck and the touched tests only. Sandbox CI is the full check. The plan wins over TESTING.md's pre-push line. Never run the full selection in the container.

**For builders:** to run the barge-in simulator on Linux, download a Swift 6.1 Linux toolchain into `/opt` and point `LOCAI_SWIFTC` at its `swiftc`.

**Questions for Ty, session 4:** all answered 12-01 (see Decisions above and RESUME.md). None open.

**Questions for Ty (session 3; answered 12-01 as in the table above).**
- A6-1: retire the page's older echo rules in .5? Default: yes, after Checkpoint 3's turn-1.
- A6-2: keep `herSoundTailMs` at 100 ms? Default: yes.
- A6-3: a due reminder leads an unrelated answer by design; keep? Default: keep.
- D-1: Carbon and Hydrogen read below Wired in until their profile matches their contract (.5); OK? Default: yes.
- D-2: the Opus 5.5 and Grok 4.7 price mismatches are listed, not fixed; fix in .5? Default: yes.

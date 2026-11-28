# v6.8.8.3 "Home" - close

**NOT RELEASED · candidate.** Built and checked on Linux and the sandbox Mac's CI. Nothing here is proven on Ty's Mac until his pass below. The milestone grid has not been run.

Candidate: the branch tip, named by its SHA in the pull request (house rule 14: nothing is pushed after it is named). Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. PR: the one pull request from this branch to `main`.

## Ty's verification list (total about 90 min today, plus a night's wait for items 12 and 13)

1. **Pull and restart (about 5 min).** Pull the tip in GitHub Desktop, run `npm install` (the lock's version line changed), restart LocAI (`npm run dev` in Terminal).
2. **Probes (about 15 min).** Run each of these, one at a time, and send back the receipts. Never type a SHA; the command fills it in.
   - `npm run probe -- --stage memory-1 --sha $(git rev-parse HEAD)` (about 2 min). On device, a dry read of the noticer's decisions and retired memories. No private-cloud call.
   - `npm run probe -- --stage sleep-1 --sha $(git rev-parse HEAD)` (about 1 min). A dry run of sleep: counts and settings only, changes nothing. No private-cloud call (it only reads the private cloud's state).
   - `npm run probe -- --stage pcc-1 --sha $(git rev-parse HEAD)` (about 3 min). **Uses the private cloud: about 10 calls** of Apple's allowance (5 for speed, up to 4 for the size limit, 1 for tools, 1 for the picture; its last step reports the quota before and after). Start LocAI with `npm run dev` in Terminal first.
   - `npm run probe -- --stage practice-0 --sha $(git rev-parse HEAD)` (about 2 min). No model and no private cloud.
   - `npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)` (about 5 min). On device only, no private cloud, at most about 16 on-device picks.
   - Not `route-1`: it is dropped from this list. The stage stays in the kit, and the full check-up (item 11) measures the same 61 cases.
3. **The Companion (about 8 min).**
   - The settings are in the right rail, a little wider than before; the transcript is uncovered; the rotating greeting is in the header; the stage does not scroll.
   - The rail runs top to bottom: Working mode, Conversation style, the brain cards with their no-cost and privacy lines, the session, Local and Deep brain, How TIA is set up, Tools, Wake phrases, Shortcuts, Readiness, session usage last. No caret folds in it.
   - The brain cards look as they did before .3, the selected one filled in its colour. Every card is shown, with no "Other voices" fold (Grok Realtime and Gemini Live are plain cards after the local brains).
   - Qwen's "Apple voice" and "Text only" pills show only while the Qwen card is selected.
4. **Activity (about 6 min).**
   - The strip first: the chart, the "Needs your look" and "Failed this week" cards. Then one row of chips, folded days, and the inspector only when you pick an action. "Show all" conversations opens the popover.
   - Conversations is wider beside the list, and each has Open, Export and Delete in one row.
   - "Working on" shows only what is running now. When idle it says "Nothing running" and a quiet "Last: ... " with the day.
5. **Abilities (about 5 min).** Every toggle is on its card's title line, even for the long titles; each card has "Asks first / On her own"; Keep is here. The minutes card's settings open from a "Settings" pill in a popover. Clicking a card leaves no black outline.
6. **Memory (about 3 min).** No carets; the Working habits tab is there.
7. **Check-up › Skills (about 2 min).** "Export this run" and "Export all" are there; "Also check Qwen" sits beside its label.
8. **Anywhere on TIA's pages (about 3 min).** No carets, checkboxes or white cards on the pages you use; no stray dot above titles; no MLX fields on a private-cloud session.
9. **Voice (about 5 min).** Say a long sentence with a pause in the middle. She answers the whole sentence once, and Memory and the "Lately" line hold the whole thought.
10. **Memory quality (about 8 min).** Tell her one fact and one preference in a conversation. After it ends and the Mac is idle a minute or two, Memory shows them in plain words, not quotes.
11. **The full check-up (about 15 min).** Run it to the end (it asks Apple, the router and the private cloud; the run shows its private-cloud calls). Routing should be at least 47 of 61, at a decision median of about 1.25 s. Export it from Skills.
12. **Habits (about 10 min today, a few minutes next morning).** Steer her the same way on a deep answer in two conversations. After a sleep, the pill announces a habit, and Memory › Working habits lists it with Undo.
13. **Practice in sleep (about 3 min, after a sleep).** Check-up › Health › Sleep shows practice as "N of M passed".

Send back: the probe receipts (they post to #101), the check-up export from item 11, the session transcripts and turns export for items 9 and 10, and a line on anything in items 3 to 8 that looks wrong (screenshots go on the PR, not in git).

## Ty's results

To come. Nothing below is claimed on Ty's Mac.

Earlier receipts, on earlier tips and not this candidate: `practice-0` on `b34c2d7c` was RUNS_UNATTENDED (3 of 3 runs, 20 steps, 2.1 s, 0 site posts). `route-1` gave variant d 47 of 61 at about 1,255 ms, which G4 took.

## What this build did

One line per gate. "Built" means built, pushed and checked on Linux, with the sandbox Mac's CI as the full check.

- **Gate 0, measure first: built.** The `sleep-1` receipt fixed, sleep efficiency, probe stage `g0`, the code inventory. [GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0.md) (archive branch).
- **Gate A, dead code out: built.** Forge, the 'ty' chrome, the xAI Welcome overlay and the GPT, Gemini and Kimi home pages removed; the check-up asks Apple, the router and the private cloud. [GATE_A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_A.md) (archive branch).
- **Gate B, TIA's own tab: built.** A top-bar tab with a sidebar of nine pages; Test Lab left the Hub; the stage does not scroll. [GATE_B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_B.md) (archive branch).
- **Gate C, one thing in one place: built.** Duplicates removed, one look, Activity and Conversations rebuilt (the corrective redid them to the locked reference). [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_C.md) (archive branch).
- **Gate D, accounts: built.** One section spine for every provider; saved layouts reset once; the Hub's chip shows its own spend. [GATE_D](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_D.md) (archive branch).
- **Gate E, her learning: built.** Memory health, sleep's budget of 40, the history view, lessons that hold on variations, working habits. The cause of six days without facts is named from code, not confirmed on the Mac; `memory-1` confirms or refutes it. [GATE_E](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_E.md) (archive branch).
- **Corrective G1 to G5, built.** [GATE_G](GATE_G.md).
  - G1: the settings rail's host mounts on every TIA page; migrations re-runnable; tail-words; the `talk` probe split; `practice-0` waits for the page to change.
  - G2 and G2b: Activity, Conversations, Abilities, Memory and Check-up to the locked reference, then Ty's seven notes (rail width and order, brain cards restored, Qwen's pills, Conversations wider, "Working on" honest, Abilities' cards and popover, no carets on his daily pages).
  - G3: a turn the 1,400 ms bound closed stays joinable for 4 s; memory learns the joined text; the noticer keeps one plain sentence.
  - G4: routing variant d (the facts call beside the decision, the keyword fallback for `unknown`).
  - G5: a deleted file runs only the tests that imported it; sandbox CI plans from the last green run; the lane lists the 20 slowest files; house rule 19.
- **Gate F, practice in sleep: built.** Stored playbooks, a model pick for a missing label, practice in its own browser on loopback, replay on held-out runs, change kind `playbook` with Undo and watch, the pass rate in the Sleep history, probe `practice-1`. [GATE_F](GATE_F.md).

## CI

Sandbox CI is green on `b787fdb5` (run 46187809294): 8 jobs pass, 1 not run (NEEDS_FULL_XCODE). The quick lane passed 220 of 220 on the last green run. The milestone grid has not run. (If a close commit is pushed after `b787fdb5`, its own run is read before the PR names the candidate.)

## Questions for Ty

1. G4 asks `request` on every turn, through the side facts call, not only on lookup turns as RESUME_AFTER_G2 worded it. Hold, "what's waiting", save, "think harder" and "ask Qwen" all need it on any turn. **Default: every turn.** If you want it only on lookups, those five stop working.

Answered earlier (CORRECTIVE, "Answers to your earlier questions"): the noticer rule is accepted; the Hub job limits editor stays on TIA's page; screenshots go on the PR, not in git.

## Carried

From [GATE_G](GATE_G.md) and [GATE_F](GATE_F.md), for v6.8.8.4's start:

1. **Ad-hoc toggle rows** not moved onto the label line: 3 `SettingRow` toggles in the Companion's rail (`TaiCloudLanes` 1, `tai/TaiConversation` 2) and 19 others: `CapabilitySwitch` (7 uses: `TaiVisionEvidence` 3, `TaiAlwaysOnPanel` 1, `TaiAppHost` 1, `tai/TaiCompanion` 2), the `ttune` rows, `tai/TaiConversation` consent rows and the resume row, `TaiMicPill`'s echo row, `ModelSawPanel`, `TaiPerfPanel`'s mode toggles, `insights/InsightsTurns`'s filter toggle, `insights/InsightsSkills`'s own row.
2. **13 caret folds** on pages Ty does not use daily, on the shrink-only `tiaFolds` list: Desk Lab (`DeskLab` 3, `desklab/DeskReadouts` 1, `desklab/KeptObjects` 1), `TaiAppHost` 3 (Voice reliability and Rehearsal sessions on Voice, Vision on This Mac), `TaiReliabilityCard` 2 and `TaiTuningWorkspace` 2 (Voice), `TaiRemoteAccessPanel` 1 (This Mac).
3. **Checkboxes (49), selects (157) and inline cards (20) outside TIA's pages** stay grandfathered in the design lint's allowlists.
4. **Hard-coded narrow description widths** on TIA's pages were not audited; a long ability title wrapping its toggle in a 280 px card, and the look of every changed page, light and dark, are Mac checks.
5. **`scripts/boot-check.mjs` has no test reaching it**, so the lane reads UNCOVERED and ESCALATED (CI: not run, not failed). The other UNCOVERED files are `scripts/diagnostics/tai-lifecycle.mjs`, `scripts/qualification/fixtures/v6863-test-lab-acceptance.tsx`, `scripts/qualification/v687-desk-visual.mjs` and `tests/support/capability-rows-layout/entry.tsx`.
6. **The facts call's latency.** If the Mac serialises the two on-device calls, a turn's routing wait grows by the facts call. The decision records `factsMs`; watch it in the check-up.
7. **Quiet sleep passes still practise but make no playbook proposal** (G0.2's rule of no private-cloud call on a quiet pass). Deliberate.
8. **Sleep's `continues_topic` replay** mirrors the old decision layout (the decision no longer carries the field); the facts call now owns it.
9. **Slow tests.** The lane lists the 20 slowest files in its log (`slow1` to `slow20`); the receipt carries the numbers only. GATE_G's lane-size figures (about 1,203 s estimated from the last green run, about 1,952 s from `origin/main`) are the estimate to bring down.
10. **`KNOWN_FAILING`:** `tests/hub-execution/v6875-gate8.ts` and `tests/hub-execution/v6821-contained-profile.ts`, for a later Hub build. Nothing was added to `KNOWN_FAILING` or `HELD_TESTS`.
11. **Gate F:** the probe's `BUILD_FAILED` path calls `buildNative`, which throws for a root with no `package.json`; harmless on a real checkout. Real sites, watch-me capture and mining takeovers are not in .3.
12. **Not in this build (PLAN.md):** the ChatGPT refusal analysis; Apple flagging casual words as unsafe; the `afm3-permissive-profile` hang; the Hub list; Hunyuan3D; swapping Qwen for another local model; the move to an app platform.

## The archive

Per house rule 16, v6.8.8.2's folder and this build's superseded gate reports (Gate 0 and its inventory, Gates A to E) moved to `archive/build-contracts-to-v6.8.8.3` (at `b787fdb5`), same paths: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.3/docs/build-contract. This folder keeps PLAN, CORRECTIVE, RESUME_AFTER_G2, GATE_F, GATE_G, BUILD_STATE and this file.

## Merge steps for Ty

One PR to `main`, opened at the close. Ty merges; no builder merges anything.

1. In GitHub Desktop, open the PR link and press **Merge**.
2. In GitHub Desktop, switch to `main` and press **Pull origin**.
3. Quit LocAI.
4. In Terminal, in the LocAI-Studio folder, run `npm install`. (The lock's version line changed.)
5. Start LocAI again (`npm run dev`).

The milestone grid runs only if Ty dispatches it. No builder does.

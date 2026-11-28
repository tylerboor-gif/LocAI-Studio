# LocAI v6.8.8.3 "Home": the corrective and close (kickoff, 2026-11-28)

**For Ty:** paste everything under "Kickoff" into a **fresh Opus session**. It is the whole instruction. Optional: attach a screenshot of each mockup board from the canvas.

Sources:
- PART9 §75–81;
- Ty's first pass on `27ec5d3a` (11-28);
- the full check-up `eval-…-a486a641`;
- the `practice-0` and `memory-1` receipts on #101;
- the sandbox CI on `d4778a6f` (run 46102590116);
- the locked design reference.

---

## Kickoff

You are finishing **LocAI v6.8.8.3 "Home"**.
- Repo: `tylerboor-gif/LocAI-Studio`.
- **Continue on `claude/adoring-mccarthy-efele7`, tip `0db7ad44`.**
  - Gates 0 and A–E are built.
  - Gate F is built up to its `practice-0` probe, which failed.
  - Gate Z is not started.
  - `0db7ad44` is a docs-only planner commit (`docs/reference/tia-design/`) on top of the builder's `d4778a6f`.

**This kickoff wins over PLAN.md where they differ.** Copy it to `docs/build-contract/v6.8.8.3/CORRECTIVE.md` first, and push.

**What this session does:**
- fixes what Ty found on his first pass;
- rebuilds TIA's content areas to the design reference Ty locked;
- fixes the routing regression from measured numbers;
- makes CI faster and retires dead tests;
- finishes Gate F if its probe passes;
- closes the build.

**Order:**
1. **G1, unblock.** Push at its end; then Ty runs two probes while you continue.
2. **G2, the UI to the reference.**
3. **G3, voice and memory quality.**
4. **G4, routing, from Ty's `route-1` numbers.**
5. **G5, CI.**
6. **F, the rest of practice** (only if `practice-0` passes).
7. **Z, close.**

Push at the end of every batch.

### Who does what (`docs/HOUSE_RULES.md` 17 and 18, binding)
- **You (Opus) write all code** and review every diff.
- **Sonnet subagents do the rest:**
  - run the touched tests, typecheck and the quick lane;
  - write and register tests;
  - write GATE_G.md, BUILD_STATE.md, RESUME.md, the release notes and CLOSEOUT.md;
  - read the sandbox Mac CI after each push.
- **You read back failures only.**
- **Push at the end of every batch.** If one runs past about 45 minutes, push mid-batch too. Commit tests with their code; never hold a push for paperwork.
- **Never merge.** Never claim owner-Mac results from Linux.

### Read first
1. `docs/HOUSE_RULES.md`, `AGENTS.md`, `RESUME.md`
2. `docs/build-contract/v6.8.8.3/BUILD_STATE.md`, `PLAN.md`, [`GATE_0_INVENTORY.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0_INVENTORY.md), [`GATE_C.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_C.md), [`GATE_E.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_E.md), `GATE_F.md`
3. **`docs/reference/tia-design/README.md` and its two mockups** (`abilities.dc.html`, `activity.dc.html`)
4. This kickoff

- **Do not trust** `docs/LocAI_ARCHITECTURE.md`, `LocAI_CODEMAP.md` or `architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md`; they stop at v6.8.5.1.
- **Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.**

### Testing rule (binding)
- Fix first; between fixes, run only the touched tests.
- Before each push, once: typecheck, the touched tests and the quick lane.
- Never run the full selection in the container; the sandbox Mac CI is the full check.
- **For UI batches, build and boot-check once per batch, and take screenshots** (attach them to the PR, never commit them; rule 8).
- If `package.json` or the lock changes, Ty's steps start with `npm install`.

### Rules that bite here
- **Rule 1:** her thinking and Ty's data stay inside Apple's boundary (on-device plus Private Cloud Compute). PCC may read all his private sources; MacGPT gets none.
- **Rule 2:** approvals are bound to the exact action.
- **Rule 4:** no claimed actions.
- **Rule 5:** Ty installs models.
- **Rule 8:** no evidence or model files in git.
- **Rule 9:** use the shared UI blocks.
- **Rule 14:** the candidate SHA is the tip named at close.
- **Rule 15:** probe first for anything only the Mac proves.
- **Rule 16:** archive at close.
- **No word lists, phrase triggers, baked-in replies or rewrites of her words.** Every judgement comes from the typed decision or from fields in the turn's own record.
- **Sleep may never change her persona** (`FORBIDDEN_CHANGES`).
- **Do not spoof Terminal.** PCC runs through `fm serve` in the "LocAI private cloud" Terminal window (route 2).
- **Practice touches only the loopback fixture:** no real site, network, credentials or money; commit steps stay refused by `commitRules.ts`.

### Do not touch
- Studio's Welcome (`WelcomeLauncher`), until v6.9.
- Generate, Interact, Projects, Compare and Roundtable.
- The Hub's own layouts (Mission Control, Work Queue, Test Bench, Global Ledger, Squad).
- **The header rows of TIA's pages** [T]. Only the central content areas change. The Companion keeps its own header with the rotating greeting.
- The internal mode name `qwen-apple`.

### Answers to your earlier questions [T]
- **The noticer rule** (just the Reminders or Mail turn and the next, not the rest of the conversation): accepted.
- **Hub job limits:** keep their editor on TIA's page for now.
- **Screenshots:** on the PR, not committed.

---

## G1. Unblock (push, then tell Ty to run the probes)

1. **The Companion settings rail escaped into the stage** [P].
   - Cause: `App.tsx:5245` mounts `project-settings-rail-host` only for a page list that still names the retired `'hub-test-lab'` and no TIA page. So `TaiAppHost.tsx:737` has no portal target, and `TaiCompanion.tsx:933` falls back to the in-stage `aside.taui-rail-session`.
   - You updated `showRail` (:3261) and the usage slot (:4997) to `tiaStagePage`; this third condition was missed.
   - **Fix:** use `tiaStagePage` there.
   - **Mounted test:** on every TIA stage page, the settings render in the app's right rail, and no `aside.taui-rail-session` exists in the stage.
   - This also fixes Ty's second report: the escaped column pushed the orb and composer left until they **covered the transcript.** Test that the transcript is not overlapped at 1,440 px and at 1,100 px.
2. **The three red tests on CI** (run 46102590116).
   - **`v6875-gate-a-ty-and-echo` and `v688-gate-t-identity`:** `duplicate column name: retired_reason`.
     - Both tests roll `PRAGMA user_version` back by one to re-run "the last migration", meaning `migrateToTy`. Your E1 migration (`memory.mjs:120`, `ALTER TABLE memories ADD COLUMN retired_reason …`) is now last, so they re-run it, and it isn't safe to run twice.
     - **Fix both sides:**
       - the E1 migration checks `PRAGMA table_info(memories)` before each `ADD COLUMN`, and uses `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`;
       - the two tests roll back to `migrateToTy`'s own index, found by reference rather than "last".
     - Add a test that every migration in `MIGRATIONS` can run twice.
   - **`v688-gate-a-turn-taking`** (`her_voice_in_a_range_that_began_before_her`): make `appleSpeechAdapter.ts:203` drop her closing words when the recognizer's range began before her playback, as the test and the code's own comment say. This is the "here." echo leak Ty heard.
3. **The `talk` probe's metrics:** split within 64, as `sleep-1` was; `talk-1.test.mjs` goes green.
4. **`practice-0`: `LABEL_NOT_FOUND` at step 3** on macOS WebKit, all three runs. It passed on the Linux twin.
   - Look up controls by their **accessible name**: aria-label, the `<label for>` text, then visible text, normalised for whitespace and case. Use the observed control list `BrowserReader` returns on the Mac, not the DOM shape of the twin.
   - Add a test with the WebKit-shaped observation.
   - Focus was never stolen in those runs; keep it that way.
5. **New probe stage `route-1`** (for G4; the numbers decide the fix).
   - All **61** routing cases under five decision variants, interleaved, **twice each**, on-device only (no private-cloud calls):
     - (a) today's 8 fields and 375-character instructions;
     - (b) without `request`;
     - (c) without `continuesTopic`;
     - (d) without both;
     - (e) both removed and the instructions back at their pre-.2 186 characters.
   - Metrics per variant: correct of 61, count answered `unknown`, median and p90 ms, and the ids missed (as one compact string, within the 64-metric limit, camelCase names).
   - About 610 on-device calls, roughly 13 minutes. Print the estimate before it starts.

**Push G1.** Then tell Ty, in one short block, to:
- pull and restart;
- run `practice-0` and `route-1` with the full SHA;
- look at the Companion page.

Continue with G2 while he does.

## G2. TIA's content areas, to the locked design reference [T]

**The reference is `docs/reference/tia-design/`.** Ty's words: follow the practices, not the exact details; the data in the mockups is approximate. His live examples of good UI are **Check-up › Health** and **Hub › Global Ledger**. Read the README's ten practices; they apply to every TIA page, not only the two mocked.

1. **Activity**, to the Activity mockup:
   - **A visual strip first:**
     - a 7-day stacked bar chart of actions by kind, where clicking a day opens it;
     - the "Needs your look" count in amber, with "Show me";
     - "Failed this week" in red;
     - "Working on".
   - **One row of kind chips** with counts, plus a "Needs a look" chip, plus search. This replaces the two rows of 18 chips.
   - **Days fold into one summary line** (a mini stacked bar plus counts), opened in place. No Later/Earlier paging, no long scroll.
   - **Outcome badges:** coloured only for Failed, Needs a look and Verified; everything else is grey. **Reads carry no badge.**
     - "Uncertain · check it" (`TaiActivityLedger.tsx:25`) shows only for a real unwritten outcome, worded so Ty knows what happened. "Scanned object 1" must not show it when the scan succeeded. Name the cause in GATE_G.
   - **The inspector appears only when an action is picked:** a card with four fields (where it came from, approval, result, undo).
   - **The orphan "What TIA keeps" caret at the bottom goes.** Retention ("Keep") moves to Abilities.
   - The CSV export moves into the page's header actions, not the bottom of the list.
2. **Conversations**, to the same mockup:
   - compact rows: a brain-colour dot, **a summary title** (not his first words), the time, a one-line gist, and one row of three labelled pill buttons, **Open · Export · Delete**;
   - the five most recent show; **"Show all" under them opens a scrollable popover** holding every conversation in exactly the same rows, with its own search. The page itself never grows [T].
   - The brain label follows who answered (`answeredModel` / `deepBrain`); there is no "Qwen + Apple Intelligence" on private-cloud conversations.
3. **Abilities**, to the Abilities mockup:
   - group tabs;
   - the KPI strip;
   - a card grid with each toggle on the title line beside its status chip, and the description on its own line;
   - sub-choices as chips inside the card;
   - **"Asks first / On her own" on each card**, which replaces the separate "may do without asking" list if Gate C kept one;
   - "Always on" for fixed abilities;
   - "Keep" settings arrive here.
4. **Memory:** the four new carets go (Past conversations, TIA learned, Matching and storage, Browser copy; `TaiMemoryPanel.tsx:153`, `:165` and the others).
   - Apply the practices: a KPI strip (live memories by kind, noticed this week, retired this week), then group tabs (About Ty · What she learned · **Working habits** · Past conversations · Storage).
   - **Working habits (new) [T]:** her current habits, each with its text, its evidence (which conversations, when), watch progress (turns seen of 25), **Undo** and **Delete**. Read `.locai/tai/sleep/habits.json` through the launcher. Empty state: "No habits yet. She forms one when you steer her the same way in two conversations."
   - **Browser copy:** if its one-build rollback period is over (`macStore.ts:8`), retire it. Otherwise it becomes a row in Storage, not a fold.
5. **Check-up › Skills:**
   - **"Export this run"** on each finished run, where it ran;
   - **"Export all"** next to the run buttons.

   Ty must no longer fetch the CSV from the bottom of Turns (`TelemetryData.tsx:33`). Turns keeps its own export, without a caret.
6. **Toggles beside their labels everywhere on TIA's pages** [T].
   - Ty's rule: "I should not have to turn my head from reading a toggle's description to see the toggle."
   - Every `SettingRow` that puts the label at the far left and the control at the far right of a wide row changes to the reference's card pattern, or keeps the control within the label's own column.
   - Example: Check-up › Skills › "Also check Qwen".
   - Have a Sonnet subagent list every instance before you change them, and put the before and after count in GATE_G.
7. **Text wraps where it reads naturally** [T: "the text wrapping… makes no sense where the line breaks are"]. No hard-coded narrow widths on descriptions; `text-wrap: pretty` on paragraphs; descriptions take their card's width.
8. **Small defects:**
   - **The faint stray dot above each page title** (breadcrumb): remove it.
   - **The right rail's "TIA session usage"** shows Qwen-era MLX fields ("MLX peak allocation Unknown") on a private-cloud session (`TaiSessionUsage.tsx`, `TaiConversation.tsx:405`). Show the fields of the brain that answered; MLX fields only on a Qwen session.
   - Any remaining Qwen-era wording on TIA's pages follows the brain that answered.
9. **`docs/DESIGN_RULES.md`** is out of step with Ty's rulings. Update it:
   - Remove `Button`'s "`primary` (the one main action)" wording. There is no one-primary rule [T].
   - Replace "Longer explanations go in a `Disclosure`" with: no caret folds on TIA's pages; detail opens on demand (popover, inspector or tab).
   - Add Ty's rules: toggle beside its label; visual first; no long scrolling lists or menus; toggles and pills, never checkboxes; one selected style.
   - Link `docs/reference/tia-design/README.md` as the reference for TIA's content areas.
   - **Design lint:** a new `<details>` or caret fold, a checkbox, a raw `<select>` or an opaque card on TIA's pages fails. Raw diagnostics behind an explicit "Diagnostics" view are the only exception.

**Push G2,** with the screenshots on the PR and the lint counts before and after in GATE_G.

## G3. Voice turn-ending and memory quality

1. **Ty's turns end too early** [P, conversation `tai-mx0jyg7v-a5np06`].
   - "I work pretty fast and chaotically" was stored as "I work pretty":
     - u5 has `settledBy: browser-cap` at 1,404 ms (`PROVISIONAL_SETTLE_CAP_MS = 1400`, `appleSpeechAdapter.ts:63`) and `shorterFinal: true`;
     - the counters show `playbackTurnsSuppressed` 2 and `partialsHeldDuringPlayback` 11.
     - So the cap closed his turn at a natural pause, and his continuation, arriving as her reply began, was **suppressed as playback**.
   - His opening sentence in the same conversation was also split (u1 closed by `settled` / `next-turn`, `lateRevision: restarted`).
   - `g0-cutoffs`: 12 of 19 cut-offs were late-revision restarts, with 0 barge-ins.
   - **Fix:**
     - **(a)** A turn closed by the cap, not by a final, stays **joinable**. Speech that arrives during her reply's first 4 s is judged by the echo reference comparison, not by timing. If it isn't her words, it is his continuation: stop her reply, join it to his turn, and answer once.
     - **(b)** The noticer, the handover note's "Lately" line and memory read **only the joined final**, never the cut fragment.
     - **(c)** Record `joinedAfterCap` on the turn.
     - Don't simply raise the cap: fast replies are worth keeping.
   - Tests: a capped turn plus a non-echo continuation is joined and answered once; an echo of her opening words is still dropped; the stored and noticed text is the joined final.
   - **Ty verifies by voice:** a long sentence with a mid-sentence pause.
2. **The noticer stores raw quote fragments** [P].
   - It kept "Ty said: like work assistance and things like, you know, working on my computer…".
   - It should write **one distilled fact or preference in plain words**, grounded in what he said: for example "Ty works fast and chaotically and wants help with his computer."
   - Keep the grounding checks: n7 (no names or numbers he never said) and the no-invented-memories checks must still pass.
   - Never store filler or a fragment of under one clause.
   - `memory-1` shows kept against refused, by reason.

**Push G3.**

## G4. Routing, from the numbers

The full check-up's routing (base router, no lessons) went **47 (11-24) → 43 (11-27) → 41/61 (11-28)**.
- The misses come back as intent **`unknown`**. New misses: r20, r22, r30, r34, r46, r52.
- The keyword fallback scores 57/60. The decision median is 1,377 ms.
- Prime suspect: .2 added `request` and `continuesTopic`, taking the decision from 7 to 8 fields and its instructions from 186 to 375 characters.

**When Ty's `route-1` receipt is in:**
- Choose the variant that recovers the most cases without losing what the fields feed:
  - `request` feeds the hand-up and lookup query (.2 Gate B);
  - `continuesTopic` gates web follow-ups (.2 F1).
- If dropping a field from the decision wins, move what it fed to where it's needed: for example, set `continuesTopic` only when a web answer is in the last 10 minutes, or take it from a second small typed call only on those turns. Then prove the feature still works.
- Also, **an intent answered `unknown` falls back to the keyword rules' intent** when they have one.
  - This is not a phrase trigger: the rules are LocAI's existing typed fallback (57/60), used only when the model abstains.
  - Record `intentFrom: 'fallback'` on the turn.
- **Target:** at least 47/61 on the base router with the decision median no slower than today.
- Write the `route-1` table and the choice into GATE_G.
- **If `route-1` isn't in when G5 ends,** build F (if `practice-0` passed), then come back. Don't guess the fix.

**Push G4.**

## G5. CI: faster, and tests retire [T: "Why does it always seem to grow without also removing irrelevant tests?"]

Every push on this branch runs about 573 test files for about 22 minutes, because `scripts/quick-lane.mjs` diffs against `origin/main` (:225) and **any deleted code file escalates to the full selection** (:146). Gate A deleted Forge and more.

1. **A deleted file escalates only the tests that imported it** (an import-graph lookup on the base commit), not everything.
2. **The base is the branch's last commit with a green sandbox run** (from the run history, through `gh` when available), falling back to `origin/main`.
3. **Retire the dead tests now:** every test pinned to code .3 deleted or replaced is deleted or rewritten in this batch, and listed in `docs/TEST_DISPOSITION.md` with its reason.
4. **The lane reports its 20 slowest files** in the receipt (`slow1`…`slow20` as compact `file:ms` strings within the metric limit).
5. **HOUSE_RULES rule 19 (new) [T]:** "A build that deletes or replaces code deletes or rewrites the tests pinned to it in the same gate, and lists each in TEST_DISPOSITION.md." Add it, and the pointer in `AGENTS.md`.
6. Report in GATE_G the lane's file count and time on this branch, before and after.

**Push G5.**

## F, the rest of practice

- **If Ty's `practice-0` passes:** build the rest of Gate F as PLAN.md lays out:
  - the randomised scenarios;
  - the playbook format;
  - step choice with host validation;
  - practice in sleep with held-out replay;
  - the `playbook` change kind with Undo;
  - the pass rate in the Sleep history.
- **If it fails again:** F closes as "probed, not built", with the cause in GATE_F.

**Push F.**

## Z. Close

Only after everything above is green on CI:
1. Version **6.8.8.3** in `package.json` and the lock; release name "Home"; release notes.
2. **CLOSEOUT.md with Ty's verification list at the very top, total time first** (below), and a "Carried" section.
3. Archive per rule 16 (`archive/build-contracts-to-v6.8.8.3`), then trim.
4. BUILD_STATE and RESUME: "closed, waiting for Ty's verification".
5. Push, wait for green CI, **open the PR to `main`, and name the candidate SHA.** Do not push after naming it. **Do not merge.**

### Ty's verification list (top of CLOSEOUT; fill in the times)
1. Pull, `npm install` if the lock changed, and restart LocAI.
2. **Probes** with the full SHA: `memory-1`, `sleep-1`, `pcc-1`, `route-1`, and `practice-0` if F was built.
3. **The Companion:**
   - the settings are in the right rail;
   - the transcript is uncovered;
   - the rotating greeting is in its header;
   - the stage doesn't scroll.
4. **Activity:**
   - the chart, needs-you and failed cards first;
   - one row of chips;
   - days fold;
   - the inspector only on pick;
   - "Show all" conversations opens the popover.
5. **Abilities:** toggles on the title line; "Asks first / On her own" on each card; Keep is here.
6. **Memory:** no carets; the Working habits tab.
7. **Check-up › Skills:** "Export this run" and "Export all"; "Also check Qwen" sits beside its label.
8. **Anywhere on TIA's pages:**
   - no carets, checkboxes or white cards;
   - no stray dot above titles;
   - no MLX fields on a private-cloud session.
9. **Voice:** say a long sentence with a pause in the middle. She answers the whole sentence once, and Memory and the "Lately" line hold the whole thought.
10. **Memory quality:** tell her one fact and one preference in a conversation. After it ends, Memory shows them in plain words, not quotes.
11. **The full check-up** runs to the end. Routing is at least 47/61. Export it from Skills.
12. **Habits:** steer her the same way on a deep answer in two conversations. After a sleep, the pill announces a habit, and Memory › Working habits lists it with Undo.

---

## If the session runs out of room
Start a fresh session with:
> Continue the LocAI v6.8.8.3 corrective on `claude/adoring-mccarthy-efele7`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.3/BUILD_STATE.md` and `CORRECTIVE.md`. Resume from the last pushed batch. Same rules: you write code; Sonnet subagents test, write docs and read CI; push every batch; never merge.

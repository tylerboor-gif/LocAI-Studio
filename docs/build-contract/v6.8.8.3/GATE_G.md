# v6.8.8.3 Gate G - corrective: unblock the probes, and TIA's content areas to the locked reference

**Status: built on Linux, not proven on Ty's Mac.** Nothing here is accepted until Ty has looked at the pages (G2b needs no probe). Screenshots are attached to the PR and are never committed (house rule 8).

## Ty's steps for G2b (about 10 minutes)

1. Pull and restart. No `npm install` (`package.json` and the lock did not change).
2. No probe is needed for G2b. Your `practice-0` and `route-1` receipts are already in; do not re-run `route-1`.
3. Look at these pages:
   - **the Companion:**
     - the rail is a little wider;
     - top to bottom: TIA (Working mode, Conversation style, the brain cards, the session), then Brains, How TIA is set up, Tools, Wake phrases, Shortcuts, Readiness, session usage;
     - no carets anywhere in it;
     - the brain cards look as before .3, the selected card in its colour;
     - Grok and Gemini are plain cards after the local brains;
     - Qwen's two pills ("Apple voice", "Text only") show only when Qwen is picked;
     - Deep brain is two pills, not a menu.
   - **Activity:**
     - Conversations is wider beside the list;
     - Open · Export · Delete are in one row;
     - "Working on" says "Nothing running", then "Last: ...", when idle.
   - **Abilities:**
     - every toggle is on its card's title line;
     - the minutes card's settings open from "Settings";
     - clicking a card leaves no black outline.
   - **Companion, Activity, Memory, Abilities, Check-up:** no caret folds. Detail opens from a pill, in a popover.

## G1. Unblock

What was fixed, and the cause of each.

1. **The settings rail escaped into the stage.**
   - Cause: `App.tsx` mounted `project-settings-rail-host` only for a page list that still named the retired `hub-test-lab` and no TIA page. So the Companion had no portal target and fell back to an in-stage column, which pushed the orb and composer left until they covered the transcript.
   - Fix: the host mounts on every TIA stage page (`tiaStagePage`). Mounted test: `tests/mounted-ui/v6883-corrective-g1.tsx`, at 1,440 and 1,100 px.
2. **Two red tests on CI (`v6875-gate-a-ty-and-echo`, `v688-gate-t-identity`): `duplicate column name: retired_reason`.**
   - Cause: the E1 migration was not re-runnable (a bare `ADD COLUMN`), and both tests rolled back "the last" migration, which E1 had made the one they re-ran.
   - Fix: each migration checks `PRAGMA table_info` before `ADD COLUMN` and uses `IF NOT EXISTS`; `MIGRATIONS` and `migrateToTy` are exported; the Ty tests roll back to `migrateToTy`'s own index. Test: `scripts/tai-store/migrations-twice.test.mjs` (every migration runs twice).
3. **`v688-gate-a-turn-taking` (`her_voice_in_a_range_that_began_before_her`): tail-words.**
   - Cause: tail-words judged a range by overlap with her playback, not by where it started. So the test's "add it to your notes", said right after her question, was dropped.
   - **A note on the kickoff:** its text says "drop her closing words when the range began before her playback". That contradicts the test and the code comment it cites. The builder followed the test and the comment: a range that began in her playback, or just after it, is hers; one that began after is his.
4. **The `talk` probe's metrics were over 64.** Split into `talk` (summary, t1, t2) and `talk-turns` (t3, t4), each within 64. `talk-1.test.mjs` is green.
5. **`practice-0`: `LABEL_NOT_FOUND` after 3 steps** on macOS WebKit.
   - Cause, from the code: LocAI Browser's `act` returns before WebKit's GET navigation has loaded, so the next observation still saw the search page and the step's control was not there.
   - Fix: after a press, the loop observes again until the page URL changes. Controls also match by accessible name, with case and spacing folded. A stop now names its step and page.
   - **Not proven until Ty's receipt** (house rule 15). The Linux twin passed before the fix too, so a green twin proves nothing about this.
6. **New probe stage `route-1`** (for G4; the numbers decide the routing fix).
   - 61 cases x 5 decision variants x 2 samples, on device, no private-cloud calls. Variants: (a) today's fields; (b) no `request`; (c) no `continuesTopic`; (d) neither; (e) neither, and the instructions without the lessons.
   - **Metric design:** a passing receipt carries numbers only, so the missed ids are two 31-bit masks per variant, `aMissLo` and `aMissHi` (bit i of `Lo` is r(i+1) for r01 to r31, bit i of `Hi` is r(i+32) for r32 to r61). `missedIds(lo, hi)` in `scripts/probe/probes/route1.mjs` decodes them.
   - **One thing to know when reading it:** the dataset's router instructions (`ROUTER_INSTRUCTIONS`) are 186 characters, not the 375 the kickoff names. So variant (e) differs from (d) only by the lessons slice the live router appends. The 375 is the instructions plus lessons.

## G2. TIA's content areas, to the locked reference

Reference: `docs/reference/tia-design/README.md`. Rules are in `docs/DESIGN_RULES.md` (updated, item 9).

1. **Activity.**
   - A visual strip opens the page: this week's actions by kind (7 stacked bars, a day is a button), "Needs your look" in amber with Show me, "Failed this week" in red, "Working on".
   - One row of chips with counts (All, Needs a look, then the kinds present), plus search. The two rows of 18 chips are gone.
   - Days fold into one summary line (a mini bar and counts) and open in place. Seven days show; older ones are behind "All N days", a popover. No Later/Earlier paging.
   - Outcome badges are coloured only for Failed (red), Needs a look (amber) and Verified (green). Everything else is grey. Reads carry no badge.
   - The inspector appears only when an action is picked: four fields (where it came from, approval, result, undo) and a Receipt popover with the full detail.
   - CSV and JSON export are in the list's toolbar. The orphan "What TIA keeps" fold is gone; Keep moved to Abilities.
   - **The scan cause ("Scanned object 1 · Uncertain · check it").** The scan's record (`senses/deskScan.ts`, `scanActivity`) has no verifier (`verification.spec` null) and writes no outcome. `outcomeKey` read a missing outcome as "checking" whenever it had no verifier, so after the two-minute deadline (`CHECKING_DEADLINE_MS`) a scan that worked turned "Uncertain". Now an outcome is awaited only when a verifier is due: no verifier and no outcome reads "Unverified · no verifier" (grey), and "Uncertain · check it" is kept for a due verifier's outcome that was never written.
2. **Conversations.** Five compact rows (a dot in the colour of the brain that answered, a summary title, the time, a one-line gist, and Open · Export · Delete pills; Delete asks on the row). "Show all N" opens a scrollable popover with every conversation in the same rows and its own search. The label follows who answered; a hybrid conversation with no brain on record says "TIA", never "Qwen + Apple Intelligence".
3. **Abilities.** Group tabs (All, Decides, Accounts, This Mac, Web, Brains & Hub, On her own, Keep, Automations, Files she can read). A KPI strip under All. Every ability is a card: the toggle on the title line beside one status chip, the description below, the Reminders lists as chips. Each card has "Asks first / On her own". The choice is stricter-only (`capabilitiesAsk`): an "Asks first" read is not offered to the Apple model (`appleToolEligible`), and sends, deletes and spend always say "Asks every time" and have no choice. Keep (conversations, activity, saved look images) arrived here as cards.
4. **Memory.** KPI strip, tabs (About Ty, What she learned, Working habits, Past conversations, Storage), no folds. Working habits reads `GET /launcher/tai/sleep/habits` (`habitsView` in `sleep.mjs`): text, evidence (conversations, turns), watch (turns seen of 25). **Undo** posts `undo` (never this one again). **Delete** posts `habit-delete` (undone by `owner-delete`; the same steering may form it again). The browser copy's rollback period is over, so it is a retired Storage card, not an import.
5. **Check-up › Skills.** "Export this run" on each finished run (CSV, `?run=<runId>`; `telemetry.mjs` `exportData` filters by run) and "Export all" next to the run buttons. Turns lost its check-up export and its caret.
6. **Toggles beside their labels.** `SettingRow` under `SettingLayout kind="beside"` (provided by `TaiWorkspaceFrame` and `pages/TiaCheckup`) puts the control inside `.ui-setting-head`, on the label's line. "Also check Qwen" is beside its label. Inventory, counted by a regex over the TIA files at `0db7ad44` and now (a Sonnet pass; the method is rough, so the counts are of toggles, not of rows):

   | | Before | After |
   |---|---|---|
   | Toggle in a `SettingRow`'s far-right control (wide row, label far left) | 43 | 3 (all in the Companion's right rail, outside the page frames: `TaiCloudLanes` 1, `tai/TaiConversation` 2) |
   | Toggle on an ability's card title line (`Card`) | 0 | 12 |
   | `SettingRow` under 'beside' (counted as fixed) | 0 | 26 |
   | Other toggles outside a `SettingRow` | 18 | 19 |

   Remaining ad-hoc rows, not changed: `CapabilitySwitch` (`.capsw-row` spreads label and toggle apart; 7 uses on TIA's pages: `TaiVisionEvidence` 3, `TaiAlwaysOnPanel` 1, `TaiAppHost` 1, `tai/TaiCompanion` 2), the `ttune` rows, `tai/TaiConversation` consent rows (`taui-consent-row`, the resume row), `TaiMicPill`'s echo row, `ModelSawPanel`, `TaiPerfPanel`'s mode toggles, `insights/InsightsTurns`'s filter toggle, `insights/InsightsSkills`'s own row. Carried.
7. **Text wraps where it reads naturally.** Card descriptions take their card's width and use `text-wrap: pretty` (`78-ui-blocks.css`). Whether any other description on TIA's pages still has a hard-coded narrow width was not audited; carried.
8. **Small defects.**
   - The stray dot above each page title: CSS hides the "• TIA" eyebrow on `data-page^="tia-"` and an empty `.page-header-nav`.
   - The right rail's "TIA session usage" follows the brain that answered the last reply. MLX fields show only for Qwen; a private-cloud or Apple reply shows its own words; no raw mode name.
   - Customize shows only on native and capabilities.
9. **`docs/DESIGN_RULES.md`:** the one-primary wording is removed; "Disclosure" is out of TIA's pages (detail opens in a popover, inspector or tab); Ty's rules are added; the new blocks are listed; the reference is linked; the new lint rule is described.

**Design lint** (`node scripts/check-design-rules.mjs`):

| | Before (`0db7ad44`) | After |
|---|---|---|
| Caret folds on TIA's pages (`tiaFolds`) | 69 in 32 files | 62 in 29 files |
| Raw checkboxes (allowlisted) | 24 files, 49 | 24 files, 49 |
| Native selects (allowlisted) | 53 files, 157 | 53 files, 157 |
| Inline cards (allowlisted) | 16 files, 20 | 16 files, 20 |
| `tiaViolations` (zero allowed) | 0 | 0 |

The new rule: a `<Disclosure>` or `<details>` in a TIA file counts toward a per-file `tiaFolds` allowlist that only shrinks; a fold titled "Diagnostics" is exempt.

**Tests.** The old-layout assertions were rewritten (paging, eight to a page, two chip rows, folds, setting rows) and `tests/mounted-ui/v6883-corrective-g2.tsx` is new (registered in `suites.ts`). `scripts/tai-store/gate-e-sleep.test.mjs` and `feels-fast.test.mjs` hold the habits route, `habit-delete` and the `?run=` export tests; `scripts/check-design-rules.test.mjs` holds the fold rule.

**Not done, carried.**
- The remaining ad-hoc toggle rows above (3 `SettingRow` toggles in the rail, 19 other).
- 62 caret folds on TIA's pages remain on the shrink-only list (29 files).
- Checkboxes (49), selects (157) and inline cards (20) outside TIA's pages stay grandfathered.
- Screenshots of each changed page, light and dark, are for the PR.
- Mac checks: the look of every changed page, and whether a long ability title wraps its toggle to a second line in a 280 px card.

## G2b. Ty's G2 check: his seven notes

Ty looked at G2 (11-28 13:22): "Much better". He gave seven notes. Code is in `2a70387f`. Tests and paperwork are in the next commit. Not proven on Ty's Mac.

1. **Rail width.**
   - TIA's pages run in the hub space, so the rule is keyed on `.app-shell[data-page^="tia-"]`: a 304 px rail, 296 px at 1,500 px and under, 288 px at 1,280 px and under (`src/styles/01-base.css`).
   - Measured: the rail host's 13 px side padding is the shared Studio rail padding, the same on `main`. The extra squeeze was Gate C's tinted Conversation style card. Its padding is trimmed to 6/8 px.
   - Boot check: the Companion stage still fits with no scrollbar at 1440×900 screen, 1440×900 window, 1920×1080 and 2560×1440.
2. **Brain cards are back to `main`'s look** (the selected card filled with its provider colour).
   - Cause: Gate C's "compact chooser" CSS (sub-lines hidden on unselected cards) and the shared "one selected style" rule in `78-ui-blocks.css`. They had taken over the brain cards and their parameter pills. Both are removed for `.taui-models` and `.taui-model-settings`.
   - Every card is shown. The "Other voices" fold is gone. Grok Realtime and Gemini Live are ordinary cards after the local brains.
3. **Qwen's "Apple voice / Text only" pills** show only while the Qwen card is selected.
4. **The rail, in Ty's order.**
   - **TIA · intelligence & session:** Working mode; Conversation style; the local brain cards, with the no-cost and privacy lines and "Notes only" directly under them; the session's facts; one row with the link to Conversations in Activity and a "Diagnostics" pill; the selected brain's parameters. On the hybrid card only Apple's show, with a line saying Qwen's are on the Qwen card.
   - **Brains:** Local brain (Automatic / Apple first / Qwen first) and Deep brain (Private cloud / Qwen). Both are now segmented controls, not caret menus. Neither had a home on Abilities › Brains & Hub, so the rail is their one home. They show only with the hybrid card, the only one they affect.
   - Then **How TIA is set up**, then **Tools** (moved from the left column, no fold), then **Wake phrases**.
   - In the rail's lower slot: Shortcuts, Readiness (with the native status line), and TIA session usage last. Ty's list did not name session usage; the default is last.
   - Deleted: "These controls reuse the Studio settings rail..." and "Retained session facts... Separate from the next selected transport."
   - No caret folds in the rail. "Session usage & diagnostics", "Voice engines", "Apple response metrics", "Local response metrics" and the rate-source folds are gone. Raw metrics open from the "Diagnostics" pill in a popover. The rate source is one plain line.
   - The inner "Tools" label in the parameters is now "Model tools" (it was a second "Tools" heading).
5. **Activity › Conversations.**
   - The pane is at least 420 px and at most about a third of the content (flex basis 420 px). The list's basis went from 520 to 360 px, so they sit side by side at 1,440 px.
   - Open · Export · Delete are one row of pill buttons.
   - Cause of the stacked full-width buttons: v6.8.4.2 rules in `src/styles/62-v684-tai-context.css` made every button in `.tai-history-list` a full-width grid block. Removed.
6. **"Working on" shows only work running now:** an action in progress, a running job (a Hub job reads "Hub job · ..."), or a sleep pass (practice runs inside one; read from the launcher's sleep status every 30 s while Activity is open).
   - When nothing runs: "Nothing running", then a quiet "Last: <title> · <time>", with the weekday when it is not today.
   - The planner's mockup modelled it as the newest record, so this was partly the planner's miss.
7. **Abilities.**
   - The card head is a grid. The title wraps in its own column; the status chip and toggle stay on its line. Cards are at least 300 px (`minmax(min(300px,100%),1fr)`) and top-aligned.
   - The minutes card keeps only the ability. Its settings (take minutes, project, raw transcripts, Apple Cloud polish, Apple Notes, rolling summary, maximum scribing) open from a "Settings" pill in a popover. No other ability card held nested settings (Reminders lists are chips and stay).
   - The black outline: the page's scroll container takes focus on a click (`tabIndex` 0 so the keyboard can scroll it). Its outline now shows for keyboard focus only.
   - Also fixed: the "Customize" button covered the Automations tab (it did before G2b). The first tab row now keeps clear of it.
   - Browser check added to `scripts/boot-check.mjs`: on Abilities, at 1,440 and 1,100 px, no card's toggle or status sits below its title line, and zero cards is a failure. It bites: against the old CSS it failed on 9 cards at 1,440 px (e.g. "Look at your screen or camera", "Recognise language and names") and 6 at 1,100 px. With G2b it passes on 41 cards at both widths. jsdom has no layout, so this lives in the boot check, not a mounted test.

**Folds (Ty's rule: no carets on TIA's pages).**
- A new shared block, `DetailPill` (`src/components/ui`): a labelled pill that opens its content in the existing Popover, mounted only while open, placed on the app shell.
- Every fold in the rail and on Ty's daily pages (Companion, Activity, Memory, Abilities, Check-up) became a `DetailPill`, or is shown outright when it held controls or started open (Visualization & advanced graphics, What TIA reacted to, the native rehearsal, the custom style editor, the exact scope of a read approval, minutes sections).
- Two raw records inside the saved-conversation sheet are titled "Diagnostics · timings" and "Diagnostics · generated text, delivery and full provenance".
- `tiaFolds` allowlist: 62 folds in 29 files to 13 in 7 files.
- The 13 left are not on Ty's daily pages. Carried: `DeskLab` 3, `desklab/DeskReadouts` 1 and `desklab/KeptObjects` 1 (Desk Lab); `TaiAppHost` 3 (Voice reliability and Rehearsal sessions on Voice; Vision on This Mac); `TaiReliabilityCard` 2 (Voice); `TaiTuningWorkspace` 2 (Voice); `TaiRemoteAccessPanel` 1 (This Mac).

**Tests.**
- New: `tests/mounted-ui/v6883-corrective-g2b.tsx`, 9 proofs (rail order, no folds, every card, Qwen pills, hybrid parameters, the brain radiogroups save, Working on, the minutes popover, DetailPill). Registered in `src/utils/bench/suites.ts`.
- 16 files rewritten from old layouts:
  - `tests/live-session/v6863-r2-corrections.tsx`: Local brain and Deep brain are `TaiBrainSettings`; Ambient listening is the standalone `AmbientListeningSetting` (`TaiModelSettings` has no `ambient` prop).
  - `tests/mounted-ui/tai-appearance-save.tsx`: "Advanced horizon tuning" and "Saved appearance" are pills; their content is in a popover.
  - `tai-companion.tsx`: the shared blocks' purity check allows `react-dom` (`DetailPill` portals its popover).
  - `tai-model-cards.tsx`: the Qwen card is picked before its pills; no pills before; the card mark is back in `70-v6852-tai-models.css`.
  - `tai-provider-lifecycle.tsx`: "Previous session usage" is now `[data-tai-usage-context="previous-session"]`.
  - `tai-vision-evidence.tsx` and `tai-vision-turn-evidence.tsx`: the Qwen card is picked before its `qwen-text` pill.
  - `taui-stage.tsx`: Tools moved from the left column to the right rail.
  - `v6835-r11-presentation.tsx`: only Volatility and Horizon intensity show; the other sliders mount when "Advanced horizon tuning" opens.
  - `v684-r1-usage-pacing.tsx`: receipt references sit behind the "Provider usage and receipt references" pill.
  - `v684-tai-stage.tsx`: Qwen's pills are absent until the Qwen card is picked.
  - `v6841-r3-gemini-rail.tsx`: the Paid card's pricing source is one plain line, not a fold.
  - `v6854-composer-safety.tsx`: "Graphics reaction previews" is a pill and popover.
  - `v6872-insights-health.tsx` and `v6872-insights-workbench.tsx`: Check-up's folds (Mac acceptance, "Where the time goes", raw output) are pills with popovers.
  - `v688-gate-c.tsx`: the rail test (no folds, Brains and Wake phrases sections, Tools a section), "every card shown" in place of "Other voices", and the minutes Settings pill.
- Typecheck clean. The 20 touched and new files pass. Design lint PASS; `check-design-rules.test.mjs` 8/8. Boot check PASS (63 views).
- Quick lane `--pre-push`: 7m19s, 138 files planned, 1 fail. That was `gallery-radial-preview`: the clone was shallow and lacked commit `94815e99`. After `git fetch --unshallow`, the file passes (4 of 4 checks).
- `tests/hub-execution/v6875-gate8.ts` fails the same way before G2b. It is already in `KNOWN_FAILING`; not this batch.
- Screenshots are for the PR, not committed.

## G3. Voice turn-ending and memory quality

Not started.

## G4. Routing, from the numbers

Not started.

## G5. CI: faster, and tests retire

Not started.

### G2, found by the tests and fixed before the push
- **Activity froze when opened on a receipt** (`focusId` set, e.g. from "Show me" or a hands receipt): `laterChecks` was a new `Map` every render, so the day list changed every render and the "open the focused day" effect set state each time ("Maximum update depth exceeded"). It is memoized, and the effect leaves the open days alone when that day is already open.
- **The Hub card said "Ready" with its job limits unset.** The card's one status chip now says "Needs setting up" when the ability is ready but a rule refuses it until it is set up (the approval's source says why on hover); "Not ready" still wins when the ability itself is not ready.
- **The rail's usage note showed the raw mode name** (`qwen-apple`); it says "TIA" for the hybrid, else the transport's own label.

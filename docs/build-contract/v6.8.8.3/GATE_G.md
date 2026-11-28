# v6.8.8.3 Gate G - corrective: unblock the probes, and TIA's content areas to the locked reference

**Status: built on Linux, not proven on Ty's Mac.** Nothing here is accepted until Ty has run the probes and looked at the pages. Screenshots are attached to the PR and are never committed (house rule 8).

## Ty's steps (about 20 minutes)

1. Pull and restart. No `npm install`.
2. Run both probes with the branch tip (the full SHA):
   - `npm run probe -- --stage practice-0 --sha <tip>`
   - `npm run probe -- --stage route-1 --sha <tip>` (about 13 minutes, 610 on-device decisions, no spend)
3. Look at these pages:
   - **the Companion:** her settings are in the right rail, and the transcript is not covered;
   - **Activity:** the strip, one row of chips, days folded, Conversations beside the list;
   - **Abilities:** the group tabs, a card per ability, "Asks first / On her own";
   - **Memory:** the tabs, Working habits;
   - **Check-up › Skills:** "Export this run", "Export all", "Also check Qwen".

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

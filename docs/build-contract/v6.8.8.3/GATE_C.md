# v6.8.8.3 Gate C - one thing in one place, one look (TIA's pages only)

**Status: built on Linux, not proven on Ty's Mac.** Builder's commit `c5f8e080` (on top of Gate B). The candidate is the branch tip, named in the builder's report (house rule 14). Gate C touches only TIA's pages: it takes duplicate controls out, gives her pages one look, and rebuilds Activity and Conversations.

## Ty's steps (about 20 min)

1. **Pull and restart (about 3 min).** Pull the branch tip and restart LocAI. No `npm install`.
2. **Abilities.** One list with each ability's switch; "On her own" below it holds only what the switches above do not (seeing running apps, the two Hub job limits, speaking up and quiet hours, idle work). The Shelf tab now reads "Files she can read". Find files is where the folders are chosen.
3. **This Mac.** The senses and permissions; the desk switch and the Vision fold are here. The folders box is gone (a link to Abilities instead). The model and integration tests are not here.
4. **Check-up › Health.** The model and integration tests are here, and the private cloud's quota and status are here and nowhere else.
5. **Activity.** A day timeline, seven days at a time (Later and Earlier), a search box, and Kind and Outcome chips. Web reads and browser steps carry no outcome badge. "What TIA keeps" is at the foot of the page.
6. **Conversations.** One row each, with a title, who answered, and Export and Delete on hover. The title is Apple's model's, once the noticer has made one for that conversation (older conversations show their first words until then).
7. **Companion rail.** In order: Conversation style, the parameters, How TIA is set up, TIA's local brain. Grok Realtime and Gemini Live (and MacGPT) are under "Other voices".

## 1. Duplicates (`GATE_0_INVENTORY` §3)

| # | Thing | What was done |
|---|---|---|
| D1 | Folders she may search | **Done, with one difference from the plan.** The folders are chosen on the Find files row in Abilities. This Mac's box is replaced by a note and an "Open Abilities" button. The Shelf tab is renamed "Files she can read". The editor did **not** move into that tab: it is still on the Find files row. |
| D2 | Quiet hours | **Done.** Their one home is "On her own" in Abilities. The automation editor has no quiet-time fields: turning on "Not during my quiet time" copies the standing hours (or the old 22:00 to 07:00 default when they are off) and says which, with a pointer to Abilities. |
| D3 | Trigger approvals | **Done.** They live in Activity. The automation detail no longer mounts `TaiTriggerApprovals`; when a run of that automation is waiting it says so and points to Activity. |
| D4 | Hub jobs, live and ended | **Unchanged** (stays split: live on Today, ended in Activity). |
| D5 | Hub job limits | **NOT changed.** The plan said the Hub's own editor with a read-only number on TIA's side. The two limits ("Hub jobs: limit per job" and "per day", in "On her own") have **only one editor**; the Hub's "Job ceiling" is a different setting. Making TIA's copy read-only would leave nobody able to change them. **Question for Ty** (below). |
| D6 | Private cloud | **Done, except** the read-only pointer row was also removed from "On her own" (the control is the rail's Deep brain; the row only repeated where it was). Quota and status are in Check-up › Health only: `PccQuotaLine` is out of `RoutingLab`, `TaiCloudLanes` and `TaiModelSettings` and kept in `InsightsHealth`. |
| D7 | Model tests | **Done.** The Apple model micro-bench, the private cloud's serve card and the compose test (the model and integration tests) are in Check-up › Health (`NativeCapabilitiesLab only="model-tests"`, mounted in `InsightsHealth.tsx`). The per-sense "Run smoke" and micro-bench buttons stay on This Mac, because they check the Mac's senses. |
| D8 | Desk and vision permissions | **Done.** The desk switch is in `LookSourcesSettings` (This Mac › Where TIA looks), and the Vision fold moved from Abilities to This Mac. The Desk Lab keeps its own working copy of the desk switch, and the capability rows in Abilities remain. |
| D9 | "What TIA can do" and "may do without asking" | **Done as one page and one list.** "What TIA can do" is shown with "On her own" inside it (no separate pill). The calendar, reminders and Mail reads, the private cloud and the desk rows are not repeated: the three reads are their abilities' own switches above. The remaining "on her own" rows follow the abilities; they are not a second per-row switch on each ability. |
| D10 | Spend | **Unchanged.** |
| D11 | Working mode | **Already so** (a summary line, the chips the only control). |
| D12 | Conversations | **One heading, redesigned** (section 3). |

## 2. One look

**Converted:**
- The 4 raw checkboxes are gone: the paid-session and the Google Live consents in `TaiConversation.tsx` are Toggles (`data-tai-consent`, `data-google-live-consent`, same attributes, each switch names the exact session), the non-commercial statement in `TaiRetrievalApprovals.tsx` is a Toggle, and the fourth was in `TestPlans.tsx`, which is deleted.
- The raw `<select>`s are Segmented or the shared Select: the Companion's cadence and tunnel preview (Segmented), `TaiVisionEvidence` (Select) and `TaiShortcutsPanel` (Select and Segmented). `TestPlans.tsx` is deleted.
- The caret folds are the shared Disclosure: `TaiCompanion`, `TaiConversation`, `TaiBehaviorEditor`, `TaiShortcutsPanel`, `TaiTuningWorkspace`.
- Glass: `78-ui-blocks.css` gives the legacy TIA card classes the shared glass, and gives one selected style (the shared Segmented's) to every selected pill, chip, radio and brain card on her pages.

**NOT converted (carried):**
- The Companion's raw buttons were not moved to `Button` / `IconButton` (the plan's 127). Orb and stage controls may keep their look; the settings ones are carried.
- `TaiMinutes.tsx` section folds and the raw-diagnostics folds keep native `<details>` (the plan allows carets for raw diagnostics).
- `RadialSendTo`'s two selects stay, because the Gallery shares that component.
- The glass and the selected style are applied by CSS over the existing markup rather than by rebuilding each card with `Surface`. Carried: rebuild them.

**Design-lint counts, before and after** (the allowlist at `0ad209b2`, Gate B's tip, against today's `scripts/design-rules-allowlist.json`):

| | Before (files / total) | After (files / total) |
|---|---|---|
| Raw checkboxes | 27 / 53 | 24 / 49 |
| Native selects | 58 / 166 | 53 / 157 |
| Inline card styles | 16 / 20 | 16 / 20 |
| Grandfathered card classes | 91 | 91 |

The allowlist only shrank: 8 files left it (3 for checkboxes, 5 for selects) and none was added. **A new rule holds her pages at zero with no allowlist** (`tiaViolations` in `scripts/check-design-rules.mjs`): any raw checkbox, native select, inline card or card class that is not one of the known glass cards fails, on her components, her tab's pages, Check-up, the Desk Lab and This Mac. Today it finds none.

## 3. Activity and Conversations

**Activity** (`TaiActivityLedger.tsx`) is a timeline grouped by day, newest first, with `DAYS_SHOWN` = 7 days a page and Later and Earlier buttons, a search box (`data-tai-activity-search`) and two chip rows, Kind and Outcome. A chip row shows only what is in the list (All plus the kinds and outcomes present); an empty list has none. **Reads carry no alarm badge:** a read that ran (`quietRead`: effect `read`, status `ran`, which covers a web read, a LocAI Browser step and a desk look) shows no outcome chip, never "Unverified · no verifier" and never "Uncertain". A read that failed or is uncertain still says so. The retention Select is gone; "Keep" is in "What TIA keeps".

**Conversations** (`TaiTranscriptHistory.tsx`, rewritten): one row each (`data-tai-history-row`). The title is `summaryTitle`, the title the noticer's episode gave the conversation (`EPISODE_SCHEMA` has a `title` field, kept as the episode's `subject`; for an older episode, its summary's first sentence), else the first words (`data-titled` says which). The label under it names who answered (`conversationLabel`: the brains from the turns' own records; the session's mode name only when no reply says). Search, `CONVERSATIONS_SHOWN` = 8 a page (Newer and Older), and per-row Export and Delete, where Delete asks on the row first. Opening a row shows the transcript sheet as before.

**Who answered** (`src/utils/tai/conversationBrains.ts`): `brainOfTurn` reads `route.answeredBy` and `deepBrain` (private cloud, Qwen, Apple on device; a record without `deepBrain` was Qwen), a cloud model only when it answered, and falls back to the turn's source. So a private-cloud conversation never says "Qwen + Apple Intelligence". `transcriptStore.ts` entries carry `brains` and `summaryTitle`; the new `annotateTaiHistory` keeps a title and fills in `brains` for an entry saved before.

**What TIA keeps** (`TaiKeepSettings.tsx`, at the foot of Activity, in a Disclosure): conversation retention (on or off, how many, for how long) and activity retention, as Toggle and Segmented, through the same stores and limits as before.

## 4. The rail (`TaiCompanion.tsx`)

In Ty's order: Conversation style (tinted with the selected brain's provider colour), the parameters, How TIA is set up (the working-mode chips and the setup lines), then TIA's local brain. The brain cards are one compact chooser: her local brains first, one line each until chosen, with the cloud cards inside a Disclosure "Other voices" (`data-tai-other-voices`). They stay selectable, and the fold opens while one of them is chosen or live. (MacGPT is a cloud-family card and so is in "Other voices" too; the fold's hint names Grok Realtime and Gemini Live only; see "Found, not changed".)

## 5. Wording

Place names in components were fixed (Abilities, This Mac, Check-up, "TIA's pages"). **The model-facing and spoken strings in `src/utils/tai` that still say "What TIA can do", "Native capabilities" or "Test Lab" were NOT changed**: they are prompt and spoken text, with tests and a check-up baseline behind them. Carried, with the count: `grep -rn "Test Lab\|Native capabilities" src/utils/tai --include=*.ts | grep -vc "^\S*:\s*[0-9]*:\s*//"` gives **49** lines; 40 files in `src/utils/tai` name at least one of the three phrases.

## 6. Tests

New (behaviour only; no test reads a document):
- `tests/live-session/v6883-gate-c.ts` (4, registered in `suites.ts`): `brainOfTurn` for apple, the deep seat by `deepBrain` (pcc, qwen, apple, and absent), cloud answered and not, and each source fallback; `conversationBrains` order and ties; `conversationLabel` (never the mode name when brains exist); `titleFromSummary` (sentence, whitespace, a dot inside a number, the 72-character cut); `annotateTaiHistory` keeps a title, writes nothing when nothing changed, fills `brains` for an older entry, bounds a title, and a later save keeps the title.
- `tests/mounted-ui/v6883-gate-c.tsx` (7, registered): `quietRead`; reads carry no chip while a send with no verifier keeps "Unverified · no verifier" and a failed read still says Failed; the timeline shows 7 days, pages, and searches; chips only for what is there (and none on an empty list); Conversation rows (the noticer's title over first words, the brains label, one Export per row, Delete asks and Keep keeps, only that row goes); 8 to a page and search; "What TIA keeps" changes retention through the stores.
- `tests/mounted-ui/v688-gate-c.tsx`: the rail order (style, parameters, working mode, setup, brain), the style panel's tint, and the cloud cards inside "Other voices" (closed while a local brain is chosen; choosing Grok still picks it).
- `tests/mounted-ui/v6873-automation-builder.tsx`: the editor has no quiet-time fields and copies the standing quiet hours when its quiet switch is turned on (and says so; the old default when they are off).
- `scripts/tai-store/noticer-title.test.mjs` (4): the episode call asks for a title, stores it as the episode's `subject`, bounds it, and a session with no title or a refused call stores none.
- `scripts/check-design-rules.test.mjs` (+3): `tiaViolations` flags a checkbox, a native `<select>`, an inline card and an unknown card class in a TIA file, passes clean files, comments and other pages, and finds none in the real tree. The lint matches paths against the real `src/`, so the probes are written there for one check and removed.
- In `tests/mounted-ui/native-capabilities-lab.tsx`: This Mac has the senses and no tests; `only="model-tests"` has the Apple model, the serve card and the compose test; the folders box is a link to Abilities.
- In `tests/mounted-ui/v6874-allowed.tsx`: the rows that moved (private cloud, desk, calendar, reminders, Mail) are absent, the Hub limits row is present, and apps, idle work, speaking up and quiet hours are still saved through the standing settings. In `v6866-look-sources.tsx`: the desk switch is the existing desk setting.

Changed because the behaviour changed: the consent tests (`taui-stage`, `tai-composer`, `tai-rail-legibility`, `tai-provider-lifecycle`, `tai-model-cards`, `v6841-r3-gemini-rail`, `v684-r1-settings`, `v684-live-accounts`: a switch, not a checkbox), `v688-gate-c` and `v688-u1` (tab names, no raw checkbox), `v688-gate-a-setup-card` ("Abilities"), `tai-always-on-panel` ("TIA's pages"), `tai-appearance-save` (a Disclosure), `tai-vision-evidence` (the Vision fold is in This Mac), `v6854-composer-safety` (the fold's own button), `v6862-capability-surfaces` (Kind chips), `v6871-show-me` (a read has no chip), `v684-tai-stage` (rows and "What TIA keeps"), `v684-r1-settings` (per-row Export), `v6872-insights-lens` and `v6863-test-lab-nav` (Gate B).

## Checks

All on Linux, in the container, from this branch's tip with the Gate B and C test changes (this covers both gates). Nothing here is a claim about Ty's Mac.

- `npm run typecheck`: clean (no output, exit 0).
- `node scripts/check-design-rules.mjs`: PASS (no new raw checkboxes, native selects or ad-hoc card styles; `tiaViolations` finds none on her pages).
- `npm run check:artifacts`: OK (2,550 tracked files; 13 grandfathered; build folders at most 400 KB).
- `node --test` per script file: `scripts/check-design-rules.test.mjs` 6 of 6, `scripts/tai-store/noticer-title.test.mjs` 4 of 4, `noticer-c4.test.mjs` 5, `sleep.test.mjs` 18, `g0Diagnostics.test.mjs` 13, `scripts/probe/pickup-memory.test.mjs` 4, `sleep-1.test.mjs` 10, `scripts/tai-standing/standing.test.mjs` 10; all pass.
- `node scripts/run-suites.mjs <name>`, one file at a time, on every touched test file (36 files) and, before that, on the 160 or so test files that import or read a changed file: every one passes except `v6863-test-lab-nav.tsx` (and `test-lab.tsx`, whose name filter also runs it), whose single failing proof `v6883.b.an_unknown_or_empty_id_opens_the_companion` is the product fault in "Found, not changed" 1, and the files that need Swift (NOT RUN, as the lane reports them). The final pass over the touched files: `app-root` 19 proofs, `test-lab` 11 (+1), `v6863-test-lab-nav` 2 (+1), `v6883-gate-b` 3, `v6883-gate-c.tsx` and `v6883-gate-c.ts` 11 (the filter runs both: 7 and 4), `v688-gate-c` 11, `tai-companion` 15, and the rest as listed in section 6; all pass.
- `npm run test:quick -- --pre-push`: **PRE-PUSH PASS: the boot check and 121 test files (8 NOT RUN (needs macOS)).** The boot check: 63 views visited, 0 failed, 0 problems, with the four stage lines in GATE_B.md. 469 test files are left to the push (sandbox-ci runs them), **among them `v6863-test-lab-nav.tsx`, so this verdict does not include its one failing proof.** It lists `boot-check.mjs`, `tai-lifecycle.mjs`, `v6863-test-lab-acceptance.tsx` and `v687-desk-visual.mjs` as UNCOVERED and the ten deleted code files for the milestone run. `suites.ts` is REGISTERED (it only adds test paths). It is the pre-push verdict only, not a quick-lane PASS for the whole change.

## Found, not changed

1. **An unknown, empty or unsaved id opens Check-up, not the Companion** (`src/utils/tai/hostBridge.ts:60`). **FIXED in `eb83ea15`**; `v6883.b.an_unknown_or_empty_id_opens_the_companion` passes (`node scripts/run-suites.mjs v6863-test-lab-nav`: 3 of 3). See GATE_B.md, "Found, not changed" 1.
2. **FIXED in `eb83ea15` (paths are made relative to the given root).** Was: **`tiaViolations(root)` ignores its `root` argument for path matching** (`scripts/check-design-rules.mjs`, `walk` makes paths relative to the real `ROOT`), so a temp-dir fixture cannot be checked; the test writes probe files into the real `src/` instead. **Default:** leave; harmless today.
3. **FIXED in `eb83ea15` (the hint reads "Cloud voices and models").** Was: **"Other voices" also holds MacGPT**, a cloud-family card (accent Apple), and its hint names only Grok Realtime and Gemini Live (`TaiConversation.tsx`, the Disclosure's `hint`). **Default:** leave; say "and MacGPT" in the hint when the builder next touches it.
4. **FIXED in `eb83ea15` (`TaiActivityLedger.tsx`; a read's verification line says "A read: nothing was changed, so there is nothing to verify.").** Was: **A read's expanded detail still says "No verifier for this capability."** in its Verification line (the badge is gone, the sentence is not). It is plain and not alarming, but it is the old wording. **Default:** leave.
5. **The chip rows show "All" plus a single kind** when only one kind is present (the plan's wording, "only when there is more than All", is met by "not on an empty list"). **Default:** leave.
6. **`tests/hub-execution/v6875-gate8.ts` still fails** (it is in `KNOWN_FAILING`; the Hub planning wallet, unchanged here).

## Questions for Ty

1. **D5, the Hub job limits.** The two limits (per job, per day) have one editor, in TIA's Abilities › On her own; the Hub's "Job ceiling" is a different setting. The plan says "the Hub's own editor; TIA shows the number and a link", but that editor does not exist. Making TIA's copy read-only would leave no way to change them. **Default taken:** unchanged; the limits stay editable in TIA's "On her own". Say if you want the Hub to get an editor in Gate D.
2. **Screenshots** (also in GATE_B.md). The kickoff asks for screenshots in the gate reports; house rule 8 keeps images out of git. **Default taken:** not committed; attached at the pull request.

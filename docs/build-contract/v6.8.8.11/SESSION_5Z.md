# v6.8.8.11 Gate Z.0 (Adaptive Ultrawide UI Polish & Siderail Fixes) + Gate Z Release Closeout

## CONTEXT & REFERENCE MOCKUP
- **Continue from:** Branch `claude/beautiful-dijkstra-5j1qyg` at tip `063281058` (Session 5 green CI run `51155791121` on `45a2a7e3`).
- **Attached reference file:** Ty has attached the locked v2 interactive reference (`tia-spaces-overhaul-v68811-v2.html`). Save it into the repository at `docs/reference/tia-design/supporting-spaces-v68811.html` on your first `[skip ci]` commit.
- **CRITICAL — NOT A 1:1 PORT:** Treat `supporting-spaces-v68811.html` strictly as a **layout, adaptive-grid, density, and interaction reference**, NOT raw HTML/CSS to paste into TIA. Build every adjustment using LocAI's real React components, real data stores, LocAI's existing Light/Dark theme tokens, and shared `src/components/ui/` primitives (`npm run check:design` MUST pass with zero new allowlist entries).
- **One deliberate override from the v2 HTML:** For the **Right Siderail**, use the **tighter, more compact morning siderail feel** (detailed in Gate Z.0.2 below) while adopting v2's adaptive full-canvas layouts for every supporting page (`Abilities`, `Memory`, `Check-up`, `Activity`, `Today`, `Voice`, `System & Remote`).
- **Zero Swift changes** in this pass (do not touch any `.swift` file or `scripts/tai-native/build.mjs`).

---

## Gate Z.0 — Surgical Fixes & Adaptive Ultrawide Polish (Before Version Bump)

### Z.0.1 Replace the 1080 px Left-Huddle With Adaptive Full-Canvas Grids (`98-v68811-tia-pages.css` + Supporting Pages)
Ty's ultrawide monitor (3440 px) showed all supporting pages huddled in a narrow 1080 px left column with huge wasted space beside them. Remove the hard `max-width: 1080px` page wall and let panes **expand and adapt intelligently across Ultrawide (`≥1600px`) → Laptop (`~1440px`) → Compact (`≤1100px`)** using CSS Grid (`repeat(auto-fill, minmax(...))` and responsive multi-column templates), while keeping individual prose paragraphs legible and keeping row actions directly adjacent to their row text:

1. **Memory (`TaiMemoryPanel.tsx`, `TaiBriefingCard.tsx`):**
   - **Adaptive 3-column layout on wide screens (`≥1500px`)** for `What TIA knows`:
     - Col 1 (`~360–400px`): Search, filter chips, `#label` topic pills, and unified memory list.
     - Col 2 (`1fr`): **Inspector pane** — **auto-select the first visible memory on load** (never greet Ty with a blank `"Pick a memory…"` box when memories exist!). Same auto-select on `Past conversations`.
     - Col 3 (`~360–420px`): Live **`Briefing Card`** panel right beside the inspector (updating live when he pins/unpins or edits a memory). On narrower viewports (`<1500px`), collapse cleanly to 2 columns with the `Briefing Card` toggle button switching the right pane (and 1 column on `<960px`).
   - **Remove duplicated handover list:** Do **NOT** render the old `<TaiHandoverNote />` stacked underneath `<TaiBriefingCard />` inside the Briefing pane (it recreated the exact two-list duplication). Keep a quiet `Rewrite now` action if needed, never two stacked note lists.
   - **Separate Verified Action Receipts from Personal Memories:** Keep `source === 'tai-verified'` items (`"Added 'Leaf' to the calendar..."`, `"Make a reminder ran..."`) behind their own dedicated **`Receipts`** filter chip (excluded from `All` personal memories and excluded from the top `#label` topic bar by default) so action logs stop drowning out real personal facts and polluting `#labels` with `#past`, `#action`, `#cta`.
   - **Cleaner link actions in Inspector:** Only render the `Confirm` button on unconfirmed auto-links (check `locked` / link state if present, or mark confirmed cleanly after click); always keep `Unlink`.
   - **Restore 1-click Conversation Export:** Add an **`Export JSON`** button inside `Memory › Past conversations` (exporting the matched retained transcript from `transcriptStore.ts` if found, or the conversation summary JSON cleanly) AND verify `Activity › Conversations` keeps its clear `Open | Export | Delete` controls.
2. **Abilities (`TaiCapabilitiesWorkspace.tsx`, `TaiCapabilitiesView.tsx`, `TaiControls.tsx`):**
   - **Overview:** KPI strip across the top + responsive `CardGrid` (`repeat(auto-fill, minmax(300px, 1fr))`) so the 9 master cards flow 3–4 across on ultrawide, 2–3 on laptop, 1 on narrow.
   - **Permissions & Sources:** Responsive 2-column grid of source groups on ultrawide (collapsing to 1 column below `1350px`), keeping each source's `Source | On | How she uses it | Cloud may see` side-by-side in one compact row.
   - **RESTORE `"Where TIA looks"` (`vision` prop):** Session 5 accidentally dropped the `vision` prop from `TaiCapabilitiesWorkspace.tsx` (even though `TaiVisionEvidence.tsx` still points to `Abilities › Permissions & Sources › Where TIA looks`). Re-wire `vision` from `TaiAppHost.tsx` into `TaiCapabilitiesWorkspace.tsx` and mount it cleanly inside `Abilities › Permissions & Sources`!
   - **Automations & Retention:** Adaptive 2-column layout on wide screens (Automations workbench on left; `On her own`, `Hub jobs`, `Approved Shortcuts`, `What is kept` cleanly organized on right; `Advanced` fold cleanly below) rather than one tall vertical stack.
3. **Check-up (`TaiModelsLens.tsx`, `InsightsScoreboard.tsx`, `InsightsHealth.tsx`, `InsightsLab.tsx`, `BrainFamilies.tsx`):**
   - **Fix toolbar clipping:** In Ty's screenshot, the `7 days` time-range selector in `.ins-toolbar` is visually clipped under the top header bar. Fix the header/toolbar spacing/z-index so brain chips and `Time range` always sit completely unclipped with breathing room.
   - **Scoreboard:** Responsive full-width layout — `CheckRunCard` + headline/latest results arranged cleanly side-by-side on wide screens; active Brain cards flowing `repeat(auto-fill, minmax(260px, 1fr))` across the canvas; `Skills` cards flowing 3–4 across on ultrawide.
   - **System & Spend:** Adaptive 2–3 column bento on wide screens (`Now` meters, upgraded `BrainFamilies` 6-brain chart, `Over time`, `LocAI's parts`, `Sleep`, `Teach her`, `Apple Intelligence`, `PrivateCloudUse`, `Native apps`).
4. **Activity (`TaiActivityLedger.tsx`):**
   - Let Activity breathe across the full canvas (Conversations column + Action Ledger column + Transcript/Detail pane cleanly adapting on wide screens; collapsing cleanly on smaller viewports) instead of cramping into a left 1080 px strip.
5. **Mini TIA Dock (`useTaiDock.ts`):**
   - Remove the Session 5 `BOUNDED_PAGE` right-gutter assumption so Mini TIA uses her normal obstacle-avoidance logic cleanly on full-canvas adaptive pages without sitting awkwardly in dead space or covering controls.

### Z.0.2 Compact Right Siderail & Paid Cloud Bug Fixes (`TaiAppHost.tsx`, `TaiCompanion.tsx`, `TaiModelSettings.tsx`, `localSeat.ts`)
1. **Fix `Apple + Paid Cloud` leaving `Deep brain` stranded in the rail (BUG):**
   - **Cause:** `TaiAppHost.tsx` renders `brainSettings: mode => mode === 'qwen-apple' ? <TaiBrainSettings /> : null`, and `Apple + Paid Cloud` also runs under `mode === 'qwen-apple'` (with `paidChoice() !== null`).
   - **Fix:** Gate `brainSettings` on `mode === 'qwen-apple' && !paidChoice()` so selecting **`Apple + Paid Cloud`** immediately hides `Deep brain` (Private cloud / Cloud Pro / Qwen / Gemma) and shows ONLY **`Apple + Paid Cloud · parameters`** with the strict `Claude | Gemini` Option 1 picker right below the brain cards!
2. **Pull active model parameters right under the brain cards (Compact Siderail):**
   - Eliminate the huge gap separating the selected brain card from its live sliders/parameters:
     - Tighten the verbose multi-paragraph boilerplate inside `DeepBrainSetting` (keep `DeepNowLine` and any active memory/failure warning concise — move the long explanatory paragraph into a `title`/quiet 1-line note or `DetailPill`).
     - Inside `TaiModelSettings.tsx` for `Qwen + Apple`, show the active local model's sliders (`Qwen 3.5 4B` / `Gemma 4 E4B`) **first** right beneath the Deep brain picker, and tuck the rarely touched `Apple Intelligence` on-device sliders/guardrails (`Temperature`, `Max tokens`, `Permissive content transformations`) behind a clean 1-line **`Apple on-device ▸`** `DetailPill` fold so Qwen/Gemma's parameters don't sit half a rail away!
     - Keep `More brains ▸` (`MacGPT` & `Notes only`) compact, and keep the rail's bottom clean (`Tools`, `Wake phrases`, `Shortcuts`, `Readiness` as compact pills + minimal footer).
3. **Remove `(trial)` from `"Qwen 3.5 4B uses her tools (trial)"` (`src/utils/tai/brains/localSeat.ts`):**
   - Local tools are no longer a trial — update `localToolsLabel()` (e.g. `${name} uses her tools`) and tighten its 1-line description (update any tests pinned to `(trial)` under Rule 19 and log in `docs/TEST_DISPOSITION.md`).

### Z.0.3 Deflake `tests/surface-parity/source-iterative-authority.tsx`
- Fix the flaky fixed 30 ms wait noted in `GATE_S5.md` by waiting on the real state/event condition (with a clean bounded timeout) so it passes reliably in parallel under load without needing `SERIAL_TESTS` (verify by running it concurrently with other tests).

---

## Gate Z — v6.8.8.11 Release Closeout & Pull Request

1. **Version bump to `6.8.8.11`:**
   - Update `package.json`, `package-lock.json` (root version fields), and `src/types.ts` (`APP_VERSION = '6.8.8.11'`).
   - Add the **`v6.8.8.11`** release entry at the top of `RELEASES` in `src/pages/Releases.tsx` summarizing the build cleanly in Ty's plain language:
     - Desktop Bridge Automation permission checks (`Test permission` + 120 s first-grant window),
     - Living Stage background-work nodes (`Dreaming` / `Check-up running` / `Handover note`, rock-steady pills) & active violet **`Thought`** synapse node,
     - Cloud Voice Previews (cached local clips) + **Grok Voice 3.0** with all 28 voices,
     - Model-callable **`look_camera` & `look_screen`** across Local, PCC, and Paid Cloud + post-document prefix-cache fix + seamless first-turn PCC window reopen,
     - Unified multi-brain context windows (**16K Local / 32K PCC / 64K Paid Cloud**) with lossless brain switching + hidden `deep-first` trap audit,
     - Tip-and-Label Memory substrate (SQLite FTS5 + `#labels` + 1-hop links + always-on Briefing Card + **`recall_past`** across all brains + strict delete scrubbing),
     - Adaptive ultrawide TIA Supporting Spaces overhaul (4-room Abilities with `Where TIA looks`, 3-view Tip-and-Label Memory, 3-view background-resilient Check-up, `System & Remote`, compact Right Siderail, and future-proof strict `Claude | Gemini` Option 1 Paid Model Picker),
     - Fast CI quick-lane hygiene + honest single-test runner (`run-bundled-test.mjs`).
2. **Closeout paperwork:**
   - Write `docs/build-contract/v6.8.8.11/CLOSEOUT.md` summarizing every session (S1–S5 + Gate Z.0), all CI runs, tests added/updated, what was intentionally deferred to **v6.9** (`MediaModule.swift` first-permission timeouts, `DesktopBridgeModule.swift` `"Abilities › This Mac"` string), and `E1` milestone-grid readiness.
   - Update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md` (with a crisp **≤10-minute final Mac verification checklist** for Ty before he dispatches `milestone-full-grid.yml` and merges the PR).
3. **Verification under Node 24 (parallel Sonnet sub-agents):**
   - `npx tsc -b`
   - `npm run check:design`
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs` (verify 69/69 views clean)
   - `node scripts/run-bundled-test.mjs tests/mounted-ui/tai-companion.tsx`
   - `node scripts/run-bundled-test.mjs tests/live-session/tai-persona-registry.tsx`
   - `node scripts/run-bundled-test.mjs tests/surface-parity/source-iterative-authority.tsx`
   - All new & updated Gate Z.0 / Session 5 tests + `PUSH_TEST_FILES` (updating `v68811-s5-layout.tsx` to prove the new adaptive full-canvas widths + responsive breakpoints at 1720px, 1440px, and 1100px, and adding tests for `!paidChoice()` hiding `TaiBrainSettings`, restored `vision` in Abilities, Receipts separation in Memory, and Conversation export).
   - Quick headless Chromium screenshot check on Light (`1720px` & `1440px`) verifying: no clipped Check-up `7 days` toolbar, no empty Memory inspector, no `Deep brain` under `Apple + Paid Cloud`, and clean multi-column fill.
4. **One single CI-triggering push + Open PR (DO NOT MERGE, DO NOT DISPATCH GRID):**
   - Push intermediate commits with `[skip ci]`, then make **one single CI-triggering push** (no skip marker).
   - Wait for `sandbox-ci` on `locai-sandbox` to finish green, verify its receipt (`0 failed`), record the run URL/time/receipt in `CLOSEOUT.md` and `RESUME.md` (with `[skip ci]` on that final paperwork commit).
   - Open a clean GitHub Pull Request from `claude/beautiful-dijkstra-5j1qyg` → `main` titled **`v6.8.8.11 — Living Stage, Eyes Everywhere, Unified Context, Tip-and-Label Memory & Adaptive TIA Spaces`** with a concise summary and the `milestone-full-grid.yml` note for Ty. **Do NOT merge the PR and do NOT trigger the milestone grid.**

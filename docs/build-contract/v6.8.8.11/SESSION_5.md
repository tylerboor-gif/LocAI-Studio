# v6.8.8.11 Session 5 — Smoke Fixes, Thought Synapse Node, Future-Proof Paid Model Picker & Locked TIA Supporting Spaces UI Overhaul (Stops Before Gate Z)

## START & GUARDRAILS
- **Start from:** Branch `claude/beautiful-dijkstra-5j1qyg` at tip `ebec3c5bf` (Session 4 green CI run `51126325682` on `4ddcefa9` in 1 min 43 s). Verify `git rev-parse --short=8 HEAD` is `ebec3c5b` (or newer on this branch) and the tree is clean before editing.
- **Read first:** `docs/HOUSE_RULES.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/build-contract/v6.8.8.11/PLAN.md`, `docs/build-contract/v6.8.8.11/GATE_S4.md`, `RESUME.md`.
- **Save this kickoff** to `docs/build-contract/v6.8.8.11/SESSION_5.md` on your first `[skip ci]` commit.
- **STOP BEFORE GATE Z:** Do NOT bump the version to `6.8.8.11`, do NOT write `CLOSEOUT.md`, do NOT open a PR, do NOT merge, and do NOT dispatch `milestone-full-grid.yml`. Session 5 ends on a green CI push with a visual walkthrough checklist in `RESUME.md` so Ty can click through every redesigned screen on his Mac before Gate Z closes the build.
- **Operating discipline:**
  - **Zero Swift changes** in this session (do not touch any `.swift` file or `scripts/tai-native/build.mjs`).
  - **Design discipline (`docs/DESIGN_RULES.md`):** Use shared `src/components/ui/` primitives (`Surface`, `SurfaceHead`, `Card`, `CardGrid`, `Button`, `ButtonRow`, `Toggle`, `Segmented`, `Select`, `Field`, `TextArea`, `Badge`, `Stat`, `StatStrip`, `DetailPill`, `Popover`, `onShell`). `npm run check:design` MUST pass with zero new allowlist entries.
  - **Containment discipline:** Keep `src/components/tai/` strictly presentation-only so `tests/mounted-ui/tai-companion.tsx` stays 100% green (pass data/callbacks from `TaiAppHost.tsx`).
  - **Testing:** Run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, and run single/targeted tests using the fixed `node scripts/run-bundled-test.mjs <file>` command under **Node 24** (via parallel Sonnet sub-agents).
  - Push intermediate gates with `[skip ci]` so this session triggers **one single CI run** on `locai-sandbox` at session close (zero skip markers in the final CI commit message).
  - **Stop cleanly at ~65% context** with a `"Continue here"` handoff in `GATE_S5.md` if needed.

---

## Gate 0 — Session 3 & 4 Smoke Fixes (Surgical, Root-Cause Only)

1. **Fix `Handover note` (and all neural-node) DOM pill jitter (`src/components/tai/taiScene.ts`, `TaiDelivery.tsx`):**
   - **Observed in Ty's 12-22 screen recording (`video_1.mov`):** As the sphere rotates and amber stream pulses arrive at the `handover-note` neuron, the floating glass pill visibly shakes/jitters (most pronounced near the outer limb of the orb).
   - **Cause:** `taiScene.ts` displaces node positions every frame (`dpos = g.pos + g.dir * (w * amp + fl[i] * 9 * VOL)`), and each arriving stream pulse spikes `fl[openIdx]`, kicking `dpos` radially outward. Projecting DOM pill anchors from `dpos` (without damping) transfers every radial wobble and pulse kick directly into pixel jitter on the HTML pill.
   - **Fix:** Project the screen coordinates exported for anchored DOM pills (`openIdx` nodes) from the **undisplaced rest sphere position (`g.pos`)** transformed by the scene's rotation (or apply smooth exponential damping to the projected pill screen coordinates with hysteresis on perimeter clamping / anti-overlap nudging), while keeping the 3D WebGL neuron dot itself glowing and pulsing on `dpos`. Verify in tests / headless render that `handover-note` pill coordinates move smoothly with zero pulse-kick jitter.
2. **Fix `desktop_context` double-call & empty-reply fallback (`src/utils/tai/turn/deepTools.ts`):**
   - **Observed in Ty's 12-22 Qwen smoke (`tai-mxyyd2a0-8vukud` Turn 3):** Qwen called `desktop_context(browser_tab)`, LocAI ran it (`ok: true`), then asked Qwen again with tools still attached (`keepTools: true`); Qwen called `desktop_context` a second time with no text (`afterToolCalls: ["desktop_context"]`) and LocAI fell back to `"I looked, but I don't have anything to add. Ask me again in other words?"`.
   - **Fix:** When the follow-up answer after `desktop_context` (or any read-only data tool where `keepTools` is active) returns empty text and an unrun `afterToolCalls` repeat, re-ask once cleanly with `turnTools: undefined` (just as `deepTools.ts` already does for unreadable Mac commands) OR reinforce the post-tool instruction so Qwen reads the provided `hostRead` data and speaks a real answer instead of re-calling `desktop_context`. Also inspect `desktopDataText('browser_tab', ...)` so if the active tab is LocAI's own localhost page (or blank), the data line clearly says that (e.g., `"Your front Chrome tab is LocAI itself (localhost:5173)"`) instead of confusing the model.
3. **Fix `calendarReadRequest` false match on thank-you / past-tense remarks (`src/utils/tai/senses/calendarRange.ts`):**
   - **Observed in Ty's 12-22 Claude smoke (`tai-mxyym4hm-blct0o` Turn 4):** `"Well, realistically, that's going to be like a 7.5 hour drive, but thanks for putting it on the calendar."` tripped `calendarReadRequest` (matching `"calendar"` + `"on"`, while `calendarChangeRequest` matched `"put"` but not `"putting"`), causing Apple on-device to hijack the turn twice with `"LocAI read your calendar."`.
   - **Fix:** Tighten `calendarReadRequest` so thanking/past-tense references (`"putting ... on the calendar"`, `"thanks for ... calendar"`, statements without a calendar-query intent) do NOT trigger a host-first calendar read. Add unit tests covering `"thanks for putting it on the calendar"` vs real calendar questions (`"what's on my calendar this week?"`, `"anything on my calendar tomorrow?"`).
4. **Fix `"himself"` on Apple on-device strings (`src/utils/tai/insights/view.ts`, `src/utils/tai/insights/workbench.ts`):**
   - Replace `'Answers quick things himself and decides who should answer'` (`view.ts:13`) and `'Apple can answer it himself'` (`workbench.ts:98`) with gender-neutral wording (`'Answers quick things on this Mac and decides who should answer'`, `'Apple can answer it on this Mac'`). Keep any pinned tests updated under Rule 19.
5. **Unblock automatic Paid Cloud model discovery (`src/utils/tai/brains/paidChoice.ts`):**
   - **Root cause:** `paidModels()` currently filters `GEMINI_EXACT_CONTRACTS` and `contractsOf('anthropic')` through the hardcoded `PAID_LINEUP` array — meaning any newly integrated model (like Opus 5.6 or Sonnet 5.6 added via the Hub's New Model Intake) is invisible in TIA without a code edit!
   - **Fix:** Return **every** non-retired chat-capable Gemini and Anthropic model from `GEMINI_EXACT_CONTRACTS` and `contractsOf('anthropic')` automatically! Keep `PAID_LINEUP` purely as the default ordering / initial quick-swap priority (newest / newly added models sorted cleanly to the top of their provider group so newly integrated models appear immediately at the top with zero code changes). Verify all existing `paidChoice` / `paidBrain` tests pass and add a test proving an extra contract entry appears automatically without editing `PAID_LINEUP`.

---

## Gate A — Active "Thought" Synapse Node & Pill on TIA's Neural Web

Ty's request (2026-12-22): Move model reasoning/thinking visibility onto an **active synapse node + pill on TIA's neural web** (using the exact same architecture as the Ideas, Changes, and Background-Work nodes):

1. **Strict visibility rule:**
   - **Dormant / Invisible by default:** When the active model does NOT emit reasoning/thought text (Apple on-device, PCC, Grok Realtime, or any turn where `thought` is empty), the Thought node, pathway, and pill are **100% hidden** (zero visual clutter, never faked).
   - **Fires & lights up ONLY when thought is invoked:** The instant a turn streams `thought` tokens (from Local Qwen/Gemma `<think>`/`<|channel>thought`, Claude adaptive thinking `onThinking`, or Gemini thought summaries — check `sessionProtocol.ts` / `TaiAppHost.tsx` / `TaiConversation.tsx` where `thought` already lands on the active/latest assistant turn):
     - Light up a dedicated **Thought neuron** (placed cleanly in the `interact` or `collaborate` lobe, ≥2 hops away from Ideas, Changes, and Background-Work nodes) and fire a subtle luminous violet/cyan synaptic pathway toward it while thinking streams.
     - Anchor a compact glass pill on that node: **`Thinking…`** (with subtle live pulse while reasoning streams) → **`Thought`** (calm steady glow once the reply finishes, staying inspectable for the latest reply until a new turn starts without thought, the session stops, or the user closes/dismisses it).
2. **Anchored glass popover inspector:**
   - Clicking the **`Thinking…` / `Thought`** pill opens a compact, scrollable anchored glass popover right on the stage showing:
     - Which model produced the reasoning (e.g., `Claude Sonnet 5.5 · Thinking`, `Qwen 3.5 4B · Thinking`),
     - Live-updating or completed reasoning text (formatted cleanly, never spoken by TTS),
     - A quiet `Copy` and `Close` button.
   - Keep `t.thought` preserved on the turn record in **Activity › Conversations** for historical review, and retire or quiet the duplicate inline stage-transcript pill so reasoning has one unmistakable home on the stage.
   - Keep `TaiCompanion.tsx` strictly presentation-only (pass a plain `thought?: { active: boolean; model?: string; text: string; turnId: string } | null` prop from `TaiAppHost.tsx`).
3. **Also check `TaiModelSettings` / `TaiPaidCloudSettings` honesty:** Confirm that models supporting thinking/effort clearly show when thinking is set to `Low` / `Minimal` vs `Medium` / `High`, and that switching models updates every thinking/effort control immediately.

---

## Gate B — Streamlined Right Siderail & Future-Proof Paid Model Picker (Option 1, Locked)

Build to Ty's locked choices (2026-12-22):

1. **Remove obsolete `Local brain` 3-way switch (`Automatic | Apple first | Gemma first`) (`TaiModelSettings.tsx`):**
   - Per Ty's 12-22 ruling (`RESUME.md` Ruling #2): remove `LocalBrainSetting` from the Right Siderail (keep the underlying storage helper only if legacy tests/migrations read it, defaulting cleanly so nothing can trap `deep-first` in split mode).
2. **Streamline the Right Siderail (keep daily controls dialed in, strip redundant recaps):**
   - Keep the siderail focused on **"Right Now"**:
     1. **Working mode** + **Conversation style** (compact).
     2. **Brain selector cards** (`Apple Intelligence`, `Apple + Private Cloud` / `Local + Apple`, `Apple + Paid Cloud`, `Grok Realtime`, `Gemini Live · Free`, `Gemini Live · Paid`) — tuck **`MacGPT`** and **`Notes only`** cleanly under a collapsible **`More brains ▸`** fold so MacGPT remains 100% selectable and wired without occupying a prime daily card slot.
     3. **Active brain's live parameters & Deep Brain picker** (only for the currently selected card; remove the redundant read-only `How TIA is set up` summary block that repeated Working mode, Conversation style, and Tools already visible above).
     4. Compact footer links (`Abilities`, `System & Remote`, `Check-up`) + Wake / Shortcuts / Readiness as clean quiet folds.
3. **Option 1 Paid Model Picker (`src/components/TaiPaidCloudSettings.tsx` + `src/utils/tai/brains/paidChoice.ts`):**
   - **Strict Provider Split (Ty's hard rule):** Keep the top **`Claude` | `Gemini`** `Segmented` toggle. When **Claude** is active, ONLY Claude models appear in the quick-swap pills and the picker sheet; when **Gemini** is active, ONLY Gemini models appear. Never mix providers.
   - **Pinned Quick-Swap Pills + Floating `All models ▸` Sheet:**
     - Show **up to 3 pinned quick-swap pills** for the active provider (persisted in local prefs per provider, e.g. `locai:tai:paid-pinned:v1`, defaulting to the provider's top 3 newest models from `paidModels()`), plus one **`All models ▸`** pill button. (If the currently active model isn't pinned, show it cleanly as the selected pill beside the pinned ones so the active model is always visible.)
     - Clicking **`All models ▸`** opens an anchored floating glass `Popover` (`onShell`, above the siderail — zero native `<select>` dropdowns!) containing:
       - A search input (`Filter Claude models…` / `Filter Gemini models…`),
       - Clean grouped model rows (e.g., **Pinned**, **All Claude models** / **All Gemini models** — newest first, automatically including any newly Hub-integrated model), each showing model label, compact price/output hint (from `pricing.ts` / contract), and a **`★` / `☆` Pin** button (up to 3 pinned per provider).
       - Clicking a row selects that model, closes the sheet, and **immediately flips all model-specific controls** (`Thinking` vs `Effort` levels, `Output` steps, model's own hosted `Tools` toggles, and spend/key note) strictly from that model's exact contract record!

---

## Gate C — Locked TIA Supporting Spaces UI & Information Architecture Overhaul

Build faithfully to Ty's locked interactive mockup (`tia-spaces-overhaul-v68811.html`, locked 2026-12-22). Every single existing capability/setting stays reachable without a code change — zero controls lost, zero duplicates:

### C1: Bounded Master–Detail Foundation & Navigation Rename
- **Bounded page container:** Cap all non-stage TIA pages (`Today`, `Activity`, `Memory`, `Abilities`, `Voice`, `System & Remote`, `Check-up`) to a comfortable reading width (`max-width: 1080px`, centered or clean left-aligned workspace) so ultrawide monitors never stretch row actions 1,500 px away from labels or render wall-to-wall stretched banners. Keep subtle row hover highlights and put row actions right beside row text or inside the right inspector.
- **Rename `SETTINGS › This Mac` → `System & Remote`** (`src/utils/tai/hostBridge.ts`, `src/nav.ts`, `TaiNativeRail.tsx`): keep internal page id `'tia-mac'` and view id `'tai-native'` untouched so every saved route and deep link continues to work, while updating the visible sidebar label and header to **`System & Remote`** (ending the collision with Abilities). Keep `Voice` (Ty's vocal mini-DAW + `TaiCloudVoicePreviews`) completely intact with comfortable bounded width.

### C2: Abilities Collapsed From 8–10 Sub-Tabs to 4 Rooms (`TaiCapabilitiesView.tsx`, `TaiControls.tsx`)
- Replace the 8-tab sprawl (`Controls`, `Decides`, `Accounts`, `This Mac`, `Web`, `Brains & Hub`, `On her own`, `Keep`) with **4 clean rooms** (map any legacy tab id cleanly):
  1. **`Overview` (Controls):** Top 4 readouts (`Leaves this Mac`, `Can spend money`, `Acts without asking`, `Listening`) + the clean master toggle cards (`Zero-egress`, `Spending money`, `Writing and editing files`, `Outside contact`, `Acts on her own`, `Her hands in your apps`, `Microphone always on`, `Camera and screen`, `What cloud brains may see`). **Delete duplicates:** remove `BrainInTheSeat` (right siderail owns it), remove read-only `LocalParams` slider bars, remove the dead-end `Always the same` card, remove duplicate `What they may spend` card (keep one `Spending money` master), and replace `What she learns from them` with a quiet link to `Check-up`.
  2. **`Permissions & Sources`:** Clean grouped rows (Accounts, Mac & Files, Desktop Bridge with `Test permission`, Web & Browser) showing each source's **On/Off toggle**, **`Ask first` / `On her own`** choice, and **`Cloud may see`** toggle **side-by-side in one row** (zero hunting across 3 tabs for one source).
  3. **`Hands & Guardrails`:** Typing in apps, Pressing in apps (with earned-streak counter + Send / Delete toggles), Never-Touch app list (with Pause/Remove/Restore), and the permanent safety lock line (`pay` / passwords / OTPs / cards).
  4. **`Automations & Retention`:** Quiet hours, Sleep schedule link, conversation & activity retention, approved Shortcuts, `Hub jobs, within your limits` (tucked cleanly here, off by default), plus a clean **`Advanced` fold** holding power knobs (`Let TIA decide`, per-kind `MacCommandPills`, `MusicLibraryPill`, `Governor model advice`, `DeepFallbackCard`) so 100% of settings remain editable without a code change.

### C3: Memory Rebuilt Around Tip-and-Label — 5 Tabs → 3 Views (`TaiMemoryPanel.tsx`, `TaiHandoverNote.tsx`)
Consume the real Session 4 backend APIs (`memorySetLabels`, `memoryUpdateLink`, `memorySetPinned`, `briefingGet`, `briefingPut` in `src/utils/tai/memory/client.ts`):
1. **`What TIA Knows` (Bounded Master–Detail):**
   - Top bar: Search input (`Search memories or #labels…`), tier filter chips (`All`, `Pinned`, `You told TIA`, `Known`, `Noticed`), `#label` topic filter pills derived from live memories, `+ Add memory` button, and a toggle button **`Briefing Card`** to inspect/edit the always-on Table-of-Contents card right in the inspector pane!
   - **Left list (~420 px):** Unified scrollable list of every live fact/preference (no more invisible two-layer split!), each row showing its text preview, tier badge, pinned star if pinned, and `#label` chips.
   - **Right inspector pane:**
     - When a memory is selected: full text with inline **Edit**, one consistent toolbar (**`Pin to Briefing` / `Unpin`**, **`Edit`**, **`Delete`**), **Topic `#labels`** editor (`×` remove chip + `+ Add label` input calling `memorySetLabels`, showing a subtle `Locked` indicator when owner-edited), **Connected memories (1-hop links)** with `Confirm` / `Unlink` / `+ Link memory` calling `memoryUpdateLink`, and provenance (`Why she kept it`, date, fade date if noticed).
     - When **`Briefing Card`** mode is toggled: shows the exact live Table-of-Contents card (`About you`, `Active topics & #label tips`, `Recent conversations`) with inline `Edit` / `Pin` / `Rewrite now` (`briefingPut` / `scheduleHandoverNote`) and token-budget readout.
2. **`Past Conversations`:**
   - Searchable Master–Detail or bounded list of saved episode summaries with date, title, `#label` chips (editable!), summary text, and `Delete` — plus a quiet **`Activity log` / `Working habits`** filter pill (filtering out empty `Deleted (text removed)` ghosts by default unless `Show deleted` is toggled) so `What she learned` and `Working habits` stay reachable without cluttering top-level tabs.
3. **`Manage & Export`:**
   - Plain **`Export TIA memory (.json)`** button with reassuring copy (*"Downloads a readable JSON file to your Downloads folder — never touches GitHub"*), **`Prune test-era memories`** (with count preview + confirmation), and **`Forget everything TIA picked up by herself`** (with count preview + confirmation).
   - **Delete** the retired `Browser copy` tombstone card completely.
   - **Move** `Match memories by` (Apple NaturalLanguage vs Keywords) and `Memory probe ageing` out of Memory into `Check-up › Lab`.

### C4: Check-up Consolidated (6 Tabs → 3 Views) + Background-Resilient Runner + Today Polish
1. **Lift `useCheckRun` / Conversation Replay runner state to app shell (`TaiAppHost.tsx` or a module store `src/utils/tai/insights/checkRunStore.ts`):**
   - Navigating away from **Check-up** to Companion, Memory, or Abilities MUST NEVER kill or reset a running Check-up or Conversation Replay!
   - Wire the live runner state straight into the existing `checkup-running` neural node on Big TIA and Mini-TIA so you see live progress anywhere in LocAI and can click back into Check-up seamlessly.
   - Add a quiet **`Spoken`** toggle (off/silent by default) on the Conversation Replay check option in `CheckRunCard.tsx`.
2. **Consolidate Check-up from 6 tabs → 3 views (`src/utils/tai/insights/labNav.ts`, `TaiModelsLens.tsx`):**
   - Map all legacy tab ids cleanly (`overview`/`skills` → `scoreboard`, `health` → `health`, `routing`/`turns`/`workbench` → `lab`) so deep links and saved preferences never break!
   - **`Scoreboard` (merged Overview + Skills):** Unified `CheckRunCard` at top, clean per-brain summary strip (all active brains — Apple, Qwen, Gemma, PCC, Cloud Pro, Paid Cloud, Realtime — zero empty placeholder clutter), unified latest Replay & Check-up result cards with per-run **Export CSV**, and expandable skill breakdown cards without repeating identical `What this means` boxes a dozen times.
   - **`System & Spend` (Upgraded Multi-Brain Health):** Live Mac meters (`Memory`, `Heat`, `Speed`, `Responsiveness`), upgraded **Multi-Brain Activity & Speed view** displaying **all 6 brain families** (Apple On-Device, Qwen 3.5 4B, Gemma 4 E4B, Apple PCC / Cloud Pro, Paid Cloud Claude/Gemini, Realtime Gemini Live / Grok 3.0) with turns, median first-word speed, and cost/quota side-by-side, `SleepHealth` (including `What she changed` & `Teach her`), and `PrivateCloudUse` / unified spend ledger.
   - **`Lab`:** Clean sub-switcher holding `Workbench`, `Routing`, `Turns`, `Mac acceptance`, `Stalls`, and the two memory dev knobs moved from Memory (`Embedding backend` & `Memory probe ageing`).
3. **Keep `Today` focused on today (`TaiToday.tsx`):**
   - Move `TaiReadIdeas` (command-read ML tuning suggestions) off `Today` into `Check-up › Scoreboard` / `Lab` so `Today` stays strictly your daily brief, timers, open errands, open loops, and active jobs.

---

## Verification & Close of Session 5 (Pre-Gate Z Stop)
1. Register all new test files in `src/utils/bench/suites.ts` and record any Rule 19 test rewrites in `docs/TEST_DISPOSITION.md`.
2. Add focused tests covering:
   - Gate 0: smooth non-jittering pill projection on `handover-note`, `desktop_context` follow-up recovery, `calendarReadRequest` rejecting `"thanks for putting it on the calendar"`, zero `"himself"` in insights strings, and `paidModels()` auto-including a new contract without touching `PAID_LINEUP`.
   - Gate A: Thought synapse node hidden when no thought exists, lights up and opens popover with live/final thought when thought streams, containment proof in `tai-companion.tsx` passing.
   - Gate B: Right Siderail without obsolete `Local brain`, `MacGPT` under `More brains`, Option 1 Paid Model Picker strict provider split + pinning + search + honest parameter switching.
   - Gate C: Abilities 4 rooms (zero duplicate cards, all switches wired to real `controls.ts`), Memory 3 views (labels add/remove, link confirm/remove, Briefing Card toggle, tombstone gone), Check-up 3 views + shell-lifted runner surviving tab/page unmount + `Spoken` toggle, `System & Remote` label.
3. Run locally under **Node 24** (parallel Sonnet sub-agents):
   - `npx tsc -b`
   - `npm run check:design`
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/run-bundled-test.mjs tests/mounted-ui/tai-companion.tsx`
   - `node scripts/run-bundled-test.mjs tests/live-session/tai-persona-registry.tsx`
   - Every test in `PUSH_TEST_FILES` plus all new Session 5 tests.
4. Write `docs/build-contract/v6.8.8.11/GATE_S5.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` with a crisp **≤15-minute visual & interactive Mac walkthrough** for Ty before Gate Z.
5. Make **one single CI-triggering push** (no skip marker in the commit message). Wait for `sandbox-ci` on `locai-sandbox` to finish (zero Swift changed → fast run!), read its receipt and wall time, and record them in `GATE_S5.md` / `RESUME.md`.

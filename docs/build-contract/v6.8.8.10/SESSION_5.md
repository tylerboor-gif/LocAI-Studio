# v6.8.8.10 session 5 kickoff — session 4 smoke fixes, locked stage readout drawer & visual-state previewer, gallery timeline/randomize & hover shootout, document-work visual state, and final .10 closure walkthrough (STOP before Gate Z)

## START (verify before touching any file)

1. Fetch and fast-forward your working branch onto Session 4's green tip `f12f8ad9` (from `origin/claude/great-pascal-xgebkz`; CI run `50822923710` on `9cfd3234` passed green). Confirm `git log -n 2 --oneline` includes `f12f8ad9` before touching any file. Save this kickoff verbatim as `docs/build-contract/v6.8.8.10/SESSION_5.md` (`[skip ci]`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/build-contract/v6.8.8.10/PLAN.md`, and `docs/build-contract/v6.8.8.10/GATE_S4.md`.
3. **Record Ty's 12-21 rulings in `BUILD_STATE.md` / `GATE_S5.md` (`[skip ci]`):**
   - Stage Readout Drawer (+ Visual-State Previewer), Gallery Timeline/Randomize (+ Hover Metadata Shootout), and Document Work (`document-edit`) visual state (default: **Measured** pacing + **Pronounced** synaptic cascade, continuously looping until document work completes) are **LOCKED** by Ty (12-21).
   - Session 2's open question `mh5` is **closed**: Gemma's 12-21 CSV (`locai-tia-checkup-gemma4-e4b-2026-12-21-10-42.csv`, 81/92) proved `mh5` emitted `599 seconds` from fake prior history rather than a timer-unit defect.
4. **HARD STOP BEFORE GATE Z (strict):**
   - Do **NOT** bump version strings to `6.8.8.10`, write `CLOSEOUT.md`, add `Releases.tsx` entries, create archive branches, or open a pull request in this pass.
   - Finish Gates 0, A, B, and C, run the session's **one** CI push, write `GATE_S5.md` and the comprehensive final `.10` closure walkthrough in `RESUME.md`, and **STOP for further instruction** so Ty can gather his final walkthrough & VM-off check-up results before Gate Z closeout.
5. **Execution, parallelism & NO redundant test sweeps (strict):**
   - **No 500-file container sweep:** Locally run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, `tests/live-session/tai-persona-registry.tsx`, and **only** the new + directly touched tests.
   - **Parallelize code and tests:** As soon as Gate 0 code lands, spawn Sonnet sub-agents for Gate 0 tests while you immediately begin Gate A code (and repeat across Gates A, B, and C).
   - **One CI run:** Push Gates 0, A, and B with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push after Gate C. Paperwork commits carry `[skip ci]`.
   - **Zero Swift, zero voice-path drift, zero downloads:** Do NOT modify any `.swift` file, any echo/barge-in/turn-ending tunable, or `mlx-vlm 0.7.8`.
   - **Design lint compliance:** Never introduce raw `<input type="checkbox">`, raw `<select>`, or ad-hoc card markup (`npm run build` / `design-lint` must pass cleanly).
   - **Context guard:** At 65% context, stop cleanly at the current gate and write `"Continue here"` in `GATE_S5.md`.

---

## Gate 0: Eight surgical bugfixes from Ty's Session 4 smokes & screenshots

### 0.1 Decouple `"Paid brain"` permission on `Abilities › Controls` from switching TIA's active card (`controls.ts`, `paidChoice.ts`, `TaiPaidCloudSettings.tsx`)
- **Cause (Ty 12-21):** In `src/utils/tai/capabilities/controls.ts`, `{ id: 'paid:card', label: 'Paid brain', set: on => selectPaidCard(on) }` directly selects **Apple + Paid Cloud** (defaulting to Gemini) in the siderail and across TIA the moment Ty toggles `"Paid brain"` on in Controls.
- **Fix:** Add a dedicated standing permission pref (`paidBrainAllowed` / `setPaidBrainAllowed`, default `false`, stored in `taiPref`, overridden/restored by Zero-egress just like `realtimePrefs` / `browserUsePrefs`).
  - Turning `"Paid brain"` ON in **Abilities › Controls** unlocks the **Apple + Paid Cloud** siderail card **without** switching TIA away from her current local brain card.
  - Turning `"Paid brain"` OFF in Controls (or turning Zero-egress ON) deselects `paidChoice` if currently active (`selectPaidCard(false)`) and blocks selecting the Paid Cloud card until re-enabled.
  - Keep selecting the **Apple + Paid Cloud** card in the siderail working smoothly whenever `"Paid brain"` is allowed (or show the exact Controls hint when off).

### 0.2 Restore `"Loading [model]"` composer posture when switching back from Live/Paid onto an unloaded local brain (`warmWalk.ts`, `TaiAppHost.tsx`, `host.ts`)
- **Cause (Ty 12-21):** Restarting LocAI while a Live or Paid brain was active leaves the local MLX worker unloaded; switching back to `Qwen + Apple` or `Gemma + Apple` starts the local worker silently without going through `warmSeatedModel()`, so the composer never shows `"Loading Gemma 4 E4B"` / `"Loading Qwen 3.5 4B"`.
- **Fix:** Whenever the active transport switches onto the local hybrid card (`qwen-apple` with a local deep brain seated) and the seated local model is not yet warm/ready, kick off `warmSeatedModel()` for the seated profile so `modelPostureWord` immediately shows `"Loading <model>"` in the composer until ready (never double-loading an already-ready worker).

### 0.3 Fix skewed `Find files` / `Your documents` ability cards & clipped Abilities sub-tabs (`TaiCapabilitiesView.tsx`, `78-ui-blocks.css`)
- **Cause (`image_fdea26.png`):** `.ui-card-head` uses `grid-auto-flow: column` with `white-space: nowrap` on siblings; cards with `PaidSightTag`, `Ready`, `Change folders`, and `<Toggle>` jam 5 items onto one narrow header row, crushing `"Paid brain: on"` into `"Paid"` and wrapping `"Your documents"` to `"Your / doc / ume"`. The top Abilities sub-tab strip (`Controls | Decides | ...`) also clips slightly at its top edge.
- **Fix:**
  1. Move the `Change folder` / `Change folders` button out of `.ui-card-head` (`control`) into a clean action pill inside the card body (matching `Take minutes`'s `Settings` pill) so `.ui-card-head` only ever holds Title + Status + Toggle.
  2. Place `PaidSightTag` cleanly on its own non-squished sub-line / pill row directly below the title (never jammed inline inside a narrow `grid-auto-flow: column` cell).
  3. Add clean vertical breathing room / remove clipping on the Abilities sub-tab strip so every tab pill renders whole.

### 0.4 Truthful Vision Evidence popover for cloud looks (`TaiVisionEvidence` / look evidence UI & receipt)
- **Cause (`image_fe5ade.png`, `tai-mxxfsjgx`):** Paid Cloud vision worked (`pictureBy: 'paid'`, Claude Sonnet 5.5 answered from the webcam), but clicking **View vision evidence** still printed `"On this Mac only. Pixels were never sent to a cloud model."`, `"Model input: Unknown×Unknown px"`, and `"model copy discard not verified"`.
- **Fix:** Update the Vision Evidence drawer to inspect the turn's `pictureBy` / `paid` / `paid.image` metadata:
  - When `pictureBy === 'paid'` (or cloud), show truthful destination text naming the model (e.g., `"Sent to Claude Sonnet 5.5 on your paid key; local capture slot discarded."`), display the real encoded dimensions/bytes from `captureGeometry` / `paid.image`, and never claim `"On this Mac only. Pixels were never sent to a cloud model."`
  - Keep `"On this Mac only..."` strictly for local Qwen/Apple turns.

### 0.5 Show finished score & 1-click `Export CSV` right on `CheckRunCard` (`Health`, `Overview`, and `Skills`)
- **Cause (`image_fec3ba.png`):** Running a check-up from **Check-up › Health** ended with plain `"Gemma: finished"` and no score or CSV download button—forcing Ty to navigate to **Skills** to export.
- **Fix:** On the shared check-up runner card (`CheckRunCard`), once a run finishes, display its passed/total summary (e.g., `Gemma: finished · 81 / 92 passed`) and a direct `Export CSV` button right beside it, working identically across Overview, Health, and Skills.

### 0.6 Persistent Realtime/Live top-bar spend chip + Global Ledger verification (`realtimeSpend.ts`, `voiceReceipt.ts`, `TaiAppHost.tsx` / `StudioTopBar.tsx`)
- **Cause (`image_0a9240.png`):** Top-bar spend for Gemini Live / Grok Realtime vanishes the instant a session ends.
- **Fix:**
  1. Verify (and wire if any path is missing) that every finished Gemini Live Paid and Grok Realtime session records its estimated spend in LocAI's Global Ledger (`recordLedger`) as well as `voiceReceipt` / realtime spend history so it appears in Accounts/Ledger totals.
  2. Keep the top-bar realtime spend chip visible **whenever** a paid Realtime/Live card (`gemini-live-paid`, `xai-realtime`) is selected—showing that mode's running session/today total (e.g., `Gemini Live ≈ $0.12 today` / live session increment while active), matching how `Apple + Paid Cloud` shows running spend even between turns.

### 0.7 Align Mini-TIA dock spend readout with the top-bar chip (`TaiCompanion.tsx`)
- **Cause (`image_0a9240.png`):** During a live Gemini Live Paid session, the top bar showed `Gemini Live ≈ $0.12 est.` while Mini-TIA's dock status showed `· spend unknown`, because `TaiCompanion.tsx` read `conversation.session.spend.estimateUsd` (`null` on Gemini Live token sessions) instead of summing `providerUsage`.
- **Fix:** Derive Mini-TIA's dock spend figure through `liveSpendOf(conversation.session)` (from `realtimeSpend.ts`), falling back to `spend.estimateUsd` only when absent, so Mini-TIA and the top bar always agree.

### 0.8 Remember & immediately seed default voice on Realtime/Live cards (`TaiAppHost.tsx`, `voicePrefs.ts`, `TaiConversation.tsx`)
- **Cause (`image_0a3748.png`):** Switching to Gemini Live or Grok Realtime leaves the composer voice pill showing `Voice · Loading...` and blocks mic initialization until Ty opens the popup and picks a voice.
- **Fix:** Persist the last-selected voice ID per realtime mode (`gemini-live-free`, `gemini-live-paid`, `xai-realtime`) in local prefs, and immediately seed each mode with its saved voice—or its static default from the built-in prebuilt roster (e.g., `Despina` / `Zephyr` for Gemini Live, `Eve` for Grok Realtime)—synchronously on mode selection so the composer never stalls on `Loading...` and the mic initializes on the first click.

---

## Gate A: Stage Readout Drawer & Visual-State Previewer (LOCKED design, Ty 12-21)

Implement the locked **Stage Readout Drawer** in `src/components/tai/TaiCompanion.tsx` (and its stage stylesheet):
1. **Remove the fixed left `TIA Companion` pane (`taui-rail-context`) from the stage** and **re-center TIA's orb and the universal composer cleanly on the stage** (updating `stageLayout.ts` / CSS grid so the center stage fills the full width cleanly between the left nav and the right settings rail).
2. **Readout-attached shootout drawer:**
   - Keep the compact upper-right performance readout block (`QUALITY · FRAME RATE · ENERGY · FOCUS · BLOOM`).
   - Hovering over the readout block reveals a crisp pull-handle (e.g., `Visuals ▾` / handle tab attached to the block).
   - Clicking the handle slides out the Companion graphics panel as a **pinned floating popover drawer anchored to the readout block** (`position: fixed` / overlay—never shifting the orb or stage).
   - Provide an explicit **Pin / Unpin** button in the drawer header (`Pinned` when opened by click). When **Unpinned**, moving the mouse off the readout block + drawer closes the drawer smoothly; `Escape` also closes it.
3. **Cleaned-up drawer contents (exact locked layout):**
   - **Remove `Minimize` and `Close` buttons** from the drawer.
   - **Unified `Motion` card:** Replace the separate 4 quality buttons + `Calm motion` toggle card with one **`Motion`** card featuring a **4-way segmented selector** (`Auto | High | Balanced | Low`) plus clean reduced-motion / calm status (preserving `prefers-reduced-motion` compliance cleanly).
   - **Grouped sliders card:** Group all three top-level sliders (**`Volatility`**, **`Horizon intensity`**, **`Black point`**) together inside one clean surface card instead of splitting them across separate cards.
   - Keep **`Show horizon`** toggle, **`Advanced horizon tuning`** popover trigger, **`Save appearance`**, **`Saved appearance`**, **`What TIA reacted to`**, **`About this visualization`**, and **`Owner evaluation`** neatly organized inside the drawer (using `DetailPill` / `onShell` popovers where secondary so the drawer stays crisp and scrollable).
4. **Visual-State Previewer inside the drawer (Ty 12-21):**
   - Add a **Visual state preview** row inside the drawer following the modern LocAI design spec: a custom LocAI pill/popover selector (NO raw `<select>` — must pass `design-lint`!) listing every TIA visual state (`Rest`, `Listening`, `Ambient`, `Thinking`, `Speaking`, `Interrupted`, `Scribing`, `Camera look`, `Screen look`, `Hands typing`, `Hands pressing`, **`Document work`**) right next to a **`Play` / `Stop`** button.
   - Presentation-only override: clicking **Play** drives TIA's orb & horizon in that state until **Stop** is clicked or a real live session takes over. Zero mic capture, zero network, zero session authority.

---

## Gate B: Gallery `Timeline` & `Randomize` + Welcome-Style Hover Metadata Shootout (LOCKED design, Ty 12-21)

Implement the locked **Gallery** upgrades in `src/pages/Gallery.tsx` (and `src/styles/08-gallery.css` / helper module if cleanest):
1. **Prominent top-bar action controls:**
   - Upgrade the top Gallery action bar buttons (`Sort Compare runs`, `Favorite selected`, `Backup`, `Import`, `Wipe archive`) with higher-contrast frosted pill/button styling (crisp borders, clear hover elevation, legible icons/labels) so they feel deliberate and easy to spot.
   - Add the **Randomize** split control right beside them:
     - A **`Randomize`** action button (reshuffles entries on every click; if currently in Timeline, also switches into Randomize view).
     - An adjacent **`Randomize` toggle** (using LocAI's shared `Toggle` / segmented pill — NO raw checkbox) switching cleanly between **Timeline** (chronological day-grouped wall) and **Randomize** view.
2. **Receding timespine & flying FLIP shuffle:**
   - Switching Randomize ON smoothly **recedes/collapses the left `.gal-spine` timespine** (letting the wall expand seamlessly) and **animates visible cards gliding/flying into their new shuffled slots** via lightweight FLIP transforms (`requestAnimationFrame` + Web Animations / CSS transform; disabled gracefully under `prefers-reduced-motion`).
   - Switching Randomize OFF brings the timespine back and restores day headers cleanly.
3. **New-entry pinning rule in Randomize mode:**
   - Track the set/timestamp of IDs present when the current shuffle was generated. Any **new entry** added to the archive while Randomize is ON (via `subscribeArchive` or reload) renders **pinned at the very top of the Gallery** (newest-first, clearly ordered ahead of the shuffled wall) until Ty clicks the **Randomize** button again—which folds the new entries into a fresh shuffle.
4. **Persisted view state across navigation:**
   - Persist Gallery's active mode (`timeline` vs `randomize`) and current shuffle order/seed across tab switches and page navigations (`localStorage` + module state) so navigating away and returning lands on the exact mode and order Ty left.
5. **Welcome-style hover metadata shootout on Gallery cards:**
   - Bring `WelcomeLauncher.tsx`'s intent-gated hover shootout (`140 ms` hover delay, `200 ms` close grace, keyboard focus support, portaled to `document.body`) directly to Gallery cards:
     - Renders the thin horizontal SVG wire + glowing node dot anchored to the hovered card's left or right edge (auto-flipping sides inside viewport bounds) connected to a frosted glass metadata card showing **Prompt, Model, Mode, Space/Provider, Created**, plus quick **`Open`** (opens detail overlay) and **`Redo`** actions.
     - Automatically dismisses cleanly on scroll, card click, drag-start, or when the detail overlay / lightbox opens so it never interferes with selection or dragging to collections.

---

## Gate C: Document Work (`document-edit`) Visual State (LOCKED design, Ty 12-21)

Implement the locked **Document Work** visual state across `src/components/tai/taiScene.ts`, `taiModel.ts`, `horizonBus.ts`, `useTaiHorizon.ts`, `TaiCompanion.tsx`, and document tool wiring:
1. **3D WebGL neural-web choreography (default: Measured pacing + Pronounced cascade, continuous loop):**
   - Add `'document-edit'` to `TaiRuntimeVisual['state']` / `HorizonState` (rendered on **both** the Full Stage and Mini-TIA, respecting `reducedMotion` / `Calm` with a calm steady glow instead of rapid flight).
   - While `'document-edit'` is active, continuously alternate through two phases until TIA finishes working:
     - **Phase 1 — Word Formation (~2.6 s, Measured):** Smoothly spring-rearrange the 3D neural web's nodes into crisp, centered short editorial words (`DRAFT`, `EDIT`, `ALIGN`, `PARSE`, `FORMAT`, `SAVE`, `REVISE`, `WRITE`, picking a fresh word each cycle) rendered with warm luminous glyphs + a gentle left-to-right scanning highlight, while the outer shell/halo stays alive.
     - **Phase 2 — Pronounced Synaptic Cascade (~2.8 s, Pronounced):** Smoothly spring nodes back into the living 3D spherical neural network and fire **pronounced multi-region synaptic cascades** (bright BFS wave-fronts lighting clusters and edges sequentially across multiple regions of the web, with subtle horizon energy breathing).
   - On exit (document work completes or aborts), nodes smoothly settle back to TIA's normal spherical rest/speaking state with zero jarring snap.
2. **Live document-work trigger + Previewer hook:**
   - Publish a lightweight document-work active signal from `src/utils/tai/turn/deepTools.ts` / `documents/` (just like `hands/events.ts` `publishExecution`) whenever a `document` tool call (`read`, `edit`, `create`, `export`) is actively running, clearing unconditionally in `finally`.
   - Wire that signal into `TaiAppHost.tsx` → `TaiCompanion.tsx` so TIA automatically shifts into `document-edit` during live document work, AND wire **`Document work`** into Gate A's Visual-State Previewer so Ty can preview it anytime with one click.

---

## Testing, Single CI Run & Final `.10` Closure Walkthrough (`RESUME.md`) — STOP BEFORE GATE Z

1. Register all new tests in `src/utils/bench/suites.ts` and document any Rule 19 rewrites in `docs/TEST_DISPOSITION.md`.
2. Locally run:
   - `npx tsc -b`
   - `node scripts/preflight.mjs --runs-ci`
   - `tests/live-session/tai-persona-registry.tsx`
   - All new + directly touched Session 5 tests (do **NOT** run the 500-file container sweep).
3. Push **once** without `[skip ci]` after Gate C to trigger a single CI run on Ty's Mac VM.
4. Write `GATE_S5.md` (ending with `"Stopped for Ty's final .10 closure walkthrough before Gate Z closeout."`) and update `RESUME.md` with a **clear, common-sense final `.10` closure walkthrough** that explicitly names the **exact model/card**, **switches**, **minutes**, **PCC calls**, and **dollars** for every step, covering:
   - **Step 1 — Pull & restart (0 PCC, $0):** Fetch/Pull, `npm install`, restart LocAI (no Swift rebuild, no permission prompts). Confirm `"Getting ready"` completes cleanly.
   - **Step 2 — Gate 0 bugfix verification (0 PCC, $0):**
     - `Abilities › Controls`: toggle **Paid brain** ON/OFF and verify TIA does **not** yank your active brain card away from your local model.
     - `Abilities › This Mac`: verify `Find files` and `Your documents` headers are clean/unskewed and sub-tabs are not clipped.
     - Switch from a Live/Paid card back to an unloaded local brain (**Qwen 3.5 4B** or **Gemma 4 E4B**) and confirm `"Loading <model>"` appears in the composer.
     - Click **Gemini Live · Paid** (`Live 1`) and **Grok Realtime** without starting a session: verify the composer immediately shows the remembered/default voice (never stuck on `Loading...`) and the top bar shows the selected realtime brain's running spend total.
   - **Step 3 — Stage Readout Drawer & Visual-State Previewer (0 PCC, $0):**
     - Companion stage: verify the left pane is gone and TIA + composer are centered. Hover the top-right readout block → click handle → drawer slides out pinned without shifting the stage; verify `Minimize`/`Close` are gone, `Motion` 4-way selector works, 3 sliders are grouped, and Unpin hides on mouse-leave.
     - Inside the drawer's **Visual state preview**: select **Document work**, click **Play**, watch the Measured word-morphing ↔ Pronounced synaptic cascade loop on both Full stage and Mini-TIA, preview 2–3 other states, then click **Stop**.
   - **Step 4 — Gallery `Timeline` & `Randomize` + Hover Shootout (0 PCC, $0):**
     - Open **Gallery**: confirm top action buttons are prominent; hover an entry to confirm the Welcome-style metadata shootout wire + card + **Open** / **Redo**.
     - Toggle **Randomize** ON (timespine recedes, cards fly/shuffle), click **Randomize** button to reshuffle, switch tabs and return (state remembered), toggle back to **Timeline** (timespine returns).
   - **Step 5 — Everyday Local + Live Document Work + Vision Evidence (0 PCC, ~$0.01):**
     - **Model: `Qwen + Apple` (`Qwen 3.5 4B`):** Attach a `.docx` file with `+` and ask TIA to change a header date/line — verify TIA enters live **Document work** visual state while editing and returns a valid versioned copy. Also ask `"What file do I have selected?"`, `"What page do I have open?"`, and `"Summarize what I just copied"` to confirm Desktop Bridge fires cleanly on Qwen.
     - **Model: `Apple + Paid Cloud` (`Claude Sonnet 5.5`, `What they may see › pictures and looks` ON):** Ask `"What am I holding?"` → open **Vision evidence** and verify it truthfully says pixels were sent to Claude Sonnet 5.5 (not `"On this Mac only"`).
   - **Step 6 — Untested Session 4 Web Errands, Computer Use & Grok Realtime (0 PCC, ~$0.05):**
     - **Free ParkRDU + `Keep me signed in` (Model: `Qwen + Apple`, $0):** Say *"Book parking on ParkRDU for a trip leaving January 15th and coming back January 18th."* At sign-in, flip **Keep me signed in** ON (window reopens with kept store), sign in yourself, click **I've signed in**, and stop at payment (pay nothing). Restart LocAI and verify you stay signed in.
     - **Paid Browser Computer Use (Model: `Apple + Paid Cloud` — `Claude Sonnet 5.5` or `Gemini 4 Hydrogen`; `Browser computer use` ON in Controls):** Ask *"Use LocAI Browser to check the opening hours on https://www.ncmuseumofart.org."* Confirm she navigates/reads cleanly and stops if asked to press a Sign in / Book button.
     - **Realtime Voice (`Grok Realtime` + optional `Gemini Live · Paid` `Live 1`, `Cloud voice sessions` + `Tools in cloud voice sessions` ON):** 2-turn tool test on **Grok Realtime** (e.g., *"What's on my calendar tomorrow?"*), confirming tool execution and that Mini-TIA's spend readout matches the top-bar chip.
   - **Step 7 — Clean VM-Off End-of-`.10` Check-ups & Conversation Replays (0 PCC, $0 — CLOSE THE CI VM FIRST!):**
     - **Quit the macOS CI VM completely** so unified memory bandwidth is unthrottled.
     - Open **TIA › Check-up › Health**: run **Full check-up** on **Qwen 3.5 4B** and **Gemma 4 E4B** (`0` PCC, `$0`), verify score + `Export CSV` appear right on **Health**, and download both CSVs.
     - Run **Conversation replay** on **Qwen 3.5 4B** and **Gemma 4 E4B** (`0` PCC, `$0`) and save results.
     - Re-open the CI VM and send results back to kick off **Gate Z final closeout** (`6.8.8.10` version bump, `CLOSEOUT.md`, Releases notes, doc updates, and PR for Ty's approval).

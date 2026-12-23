# v6.8.8.11 Session 3 — Session 2 Smoke Fixes, Grok Voice 3.0 (28 Voices), Model-Callable `look_camera` / `look_screen`, Unified Multi-Brain Context & `deep-first` Trap Audit

## START & GUARDRAILS
- **Start from:** Branch `claude/beautiful-dijkstra-5j1qyg` at tip `4e736c900` (Session 2 green CI run `50974692110` in 1 min 50 s). Verify `git rev-parse --short=8 HEAD` is `4e736c90` (or newer on this branch) and the working tree is clean before editing.
- **Read first:** `docs/HOUSE_RULES.md`, `docs/TESTING.md`, `docs/LocAI_CODEMAP.md`, `docs/build-contract/v6.8.8.11/PLAN.md`, `docs/build-contract/v6.8.8.11/GATE_S2.md`, `RESUME.md`.
- **Save this kickoff** to `docs/build-contract/v6.8.8.11/SESSION_3.md` on your first `[skip ci]` commit, AND record Ty's Session 2 closeout rulings (Session 2's builder reached full context before logging them) in `GATE_S2.md` / `RESUME.md`:
  1. **Grok Voice 3.0:** Approved — move Grok Realtime from `grok-voice-think-fast-2.0` to `grok-voice-3.0` (same $0.08/min rate) and unlock all 28 built-in xAI voices in Gate 0.
  2. **Music, TV, Spotify first-permission Swift timeouts (`MediaModule.swift`):** Approved — defer to **v6.9** (zero Swift changes in Sessions 3–5).
  3. **Voice previews while `Cloud voice sessions` is off (gated only by Zero-egress):** Approved — keep as built.
- **Operating discipline:**
  - **Zero Swift changes** in this session (do not touch any `.swift` file or `scripts/tai-native/build.mjs`).
  - Follow `docs/TESTING.md`'s single pre-push rule (House Rule 20): while coding run `npx tsc -b` and touched/new tests; before the final CI push run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, `tests/live-session/tai-persona-registry.tsx`, `ci-model-integration` tests (if model contracts touched), and `PUSH_TEST_FILES` via parallel Sonnet sub-agents.
  - Push intermediate gates with `[skip ci]` so this session triggers **one single CI run** on `locai-sandbox` at session close (zero skip markers in the final CI commit message).
  - **Stop cleanly at ~65% context** with a `"Continue here"` handoff in `GATE_S3.md` if needed. Do **not** merge to `main` and do **not** dispatch `milestone-full-grid.yml`.

---

## Gate 0 — Session 2 Smoke Fixes, Seamless First-Turn PCC Window & Grok Voice 3.0 (28 Voices)

### 0.1 Punch up `Handover note` and `Check-up running` visual states (leave `Dreaming` untouched)
- **Ty's 12-22 Mac check:** *"The Handover Note and Check-up Running visualization states are too subtle. Dreaming/Sleeping is really pretty tho."*
- Keep `dreaming` (`dreaming.ts` and its `taiScene.ts` rendering) **completely untouched**.
- Increase the visual presence, luminance contrast, and recognizable motion signature of `handover-note` and `checkup-running` in `src/components/tai/taiScene.ts` (and horizon accent if applicable) so both read clearly and unmistakably on the stage and in the Visual-State Previewer:
  - **`handover-note`:** Stronger warm amber/gold illumination across the Projects/Memory lobe, higher-contrast synaptic pulse streams converging into the note neuron, and a gentle rhythmic warm core glow.
  - **`checkup-running`:** Unmistakable crisp emerald diagnostic sweep band / wave passing steadily through the neural lattice with brighter active check-pulse packets and higher-contrast emerald cluster highlights.
- Still respect `Calm motion` and `prefers-reduced-motion`.

### 0.2 Seamless first-turn PCC Terminal window reopen (`scripts/locai-pcc-service.mjs`)
- **Ty's 12-22 Mac check:** Launching LocAI without opening the `fm serve` Terminal window (Gate Z0.3) is great, **except** on the first real PCC turn (`"Testing PCC call."`), `chat()` receives HTTP 503 `"not available in this context"`, fires `reopenAfterContextRefusal()` asynchronously, and immediately returns an error—causing Cloud Pro to jump in and say *"Apple's private cloud needs its own Terminal window, which isn't open; LocAI is reopening it, so Cloud Pro is answering"* 2 seconds before the window finishes opening and tucking away.
- **Clean fix (`scripts/locai-pcc-service.mjs`):**
  - Keep startup lazy (no Terminal window on launch, 0 startup proving calls).
  - Make `reopenAfterContextRefusal()` return the in-flight reopen `Promise<boolean>` (resolving `true` once `fm serve` is `ready` on the `window` route, or `false` if reopening fails/refuses).
  - Inside `chat()` (for real `model === 'pcc'` calls where `receipt.purpose !== 'prove'` and `isContextRefusal(got)` fires on the first attempt before any text was streamed): if reopening can still run (`!reopened && wanted && route !== 'plain'`), **await** the reopen promise (bounded by the call's `signal` and `READY_TIMEOUT_MS`) and **retry the call once** against the newly ready `window` route!
  - Only if reopening fails, times out, is aborted, or the retry itself fails with `not-in-this-context` does `chat()` return the `not-in-this-context` error so `deepSeat.ts` falls back to Cloud Pro.
  - Add unit tests in `scripts/locai-pcc-service.test.mjs` proving: (a) startup still spends 0 PCC calls and opens no window; (b) first live `not-in-this-context` awaits the `window` reopen and succeeds transparently on PCC without falling back; (c) if `window` launch fails, it still falls back cleanly with `not-in-this-context`.

### 0.3 Upgrade Grok Realtime to `grok-voice-3.0` + all 28 built-in xAI voices
- **Verified xAI / SpaceXSI API contract (Dec 16–17, 2026):**
  - `grok-voice-3.0` replaces deprecated `grok-voice-2.0` / `grok-voice-think-fast-2.0` at the **same `$0.08/min` rate**, same `wss://api.x.ai/v1/realtime?model=grok-voice-3.0` endpoint, same session parameters and server events.
  - Same roster of **28 built-in voices** works across both Speech-to-Speech (`session.update` lowercase voice ID) and Text-to-Speech (`POST /v1/tts` `voice_id`):
    `ara` (Warm & friendly), `eve` (Energetic & upbeat · British), `leo` (Authoritative & strong · British), `rex` (Confident & clear), `sal` (Smooth & balanced), `carina` (Soft & soothing), `zagan` (Powerful & dramatic), `helix` (Bold & dynamic), `orion` (Rich & cinematic), `luna` (Gentle & nurturing), `iris` (Friendly & upbeat), `altair` (Elegant & refined), `zenith` (Sharp & focused), `perseus` (Strong & confident), `helios` (Upbeat & versatile), `lux` (Grounded & calm), `kepler` (Inventive & charismatic), `rigel` (Precise & professional · Australian), `cosmo` (Bright & curious), `celeste` (Compassionate & reassuring), `ursa` (Friendly & warm), `sirius` (Quick-witted & playful), `lumen` (Warm & articulate), `castor` (Charismatic & easygoing), `naksh` (Warm & thoughtful · Indian), `atlas` (Confident & commanding), `aurora` (Serene & steady), `liora` (Calm & grounded).
- Update `XAI_VOICE_MODEL` in `src/utils/tai/xaiRealtimeProtocol.ts` to `'grok-voice-3.0'` (and update any pinned references in `modelConfig.ts`, `servicePricing.ts`, `manifests.ts`, and tests).
- Update `scripts/tai-voice-preview-rules.mjs` (the single roster shared by both `xaiRealtimeAdapter.ts` and `TaiCloudVoicePreviews.tsx`) to expose all 28 voices with clean `"Name · Tone"` labels (matching `GEMINI_LIVE_VOICES` UX), keeping `'eve'` as default.

### 0.4 Quick check on `.10` replay `g1` (`commandRead` false `add_event`)
- In Ty's v6.8.8.10 replays, `g1` (*"I want to bake bread this weekend. What flour should I buy?"*) was misread by on-device `commandRead` as `add_event` on both Qwen and Gemma. Inspect `src/utils/tai/router/commandRead.ts` / `calendarDraft.ts` — a question asking for advice (`"What flour should I buy?"`) with an incidental time phrase (`"this weekend"`) should not pass the `add_event` whole-draft gate on this Mac. Fix cleanly at the draft/outcome check (no trigger-word lists) and add a unit test.

---

## Gate A — Model-Callable `look_camera` & `look_screen` (Live 1 Is the Bar) + Post-Document Prefix-Cache Fix

### A1: Add `look_camera` and `look_screen` as first-class tools for deep-seat brains
Currently, local Qwen/Gemma, Apple PCC, and Paid Cloud only see the camera or screen when rigid regex `lookRequest(text)` matches before the turn reaches the model—so natural prompts like *"fit check"*, *"does this match?"*, or *"how does this page layout look?"* never trigger a look (whereas Gemini Live 1 nailed *"fit check"* spontaneously via its `look_camera` tool).

1. **Tool definitions (`src/utils/tai/turn/tools.ts`):**
   - Add two clean, concise tool declarations:
     - `LOOK_CAMERA_TOOL` (`name: 'look_camera'`): Take one still photo from Ty's camera right now when he asks you to look at him, something he's holding/wearing, his room, or his desk (e.g., *"fit check"*, *"does this match?"*, *"what am I holding?"*). Optional argument: `what` (short description of what he wants you to check).
     - `LOOK_SCREEN_TOOL` (`name: 'look_screen'`): Take one screenshot of Ty's screen/display right now when he asks you to visually inspect layout, colors, alignment, images, or visual glitches (distinct from `read_window`, which reads text via Accessibility). Optional argument: `what` (what to visually inspect).
   - Register both in `TOOL_ACT` (`look_camera: 'answer'`, `look_screen: 'answer'`) and add a single crisp line to `toolRuleFor()` ONLY when vision tools are offered (so zero extra tokens when disabled).
   - **Gating (`src/utils/tai/host.ts` `toolsFor`):**
     - Offer `look_camera` / `look_screen` only when `sense.look` (Camera and screen) is enabled in capabilities, AND:
       - For **`local` (Qwen / Gemma)**: offered whenever `deepToolsOn('local')` is on and `sense.look` is enabled (camera/screen stays 100% on this Mac).
       - For **`pcc`**: offered when `deepToolsOn('pcc')` is on and `sense.look` is enabled (uses PCC if `pccTakesPictures`, else Apple on-device picture path—exact same rule `qwenResponder.ts` already enforces!).
       - For **`paid` (Claude / Gemini)**: offered **ONLY when `paidMaySee('look')` ("pictures and looks") is ON** AND `sense.look` is enabled (strict House Rule 1 enforcement — when `paidMaySee('look')` is OFF, neither tool is even offered to the paid brain).
     - Check `scripts/locai-pcc-service.mjs` `MAX_TOOLS` / `MAX_TOOLS_CHARS`: verify that PCC's `short` list with all optional tools (including `look_camera` and `look_screen`) stays comfortably under `MAX_TOOLS` and `MAX_TOOLS_CHARS` (raise `MAX_TOOLS` if needed and keep tests in sync).
2. **Tool execution (`src/utils/tai/turn/deepTools.ts` + `src/utils/tai/qwenResponder.ts`):**
   - Handle `call.name === 'look_camera'` and `call.name === 'look_screen'` inside `runDeepTool()`:
     - **Replay guard:** If `(d.replay ?? replayRunning)()` is true, NEVER open the camera or take a screenshot — return a clean host line (`"Nothing is captured during a replay."`) and record `outcome: 'replay-not-run'`.
     - **Permission & trust ladder:** Run `directLook({ source: call.name === 'look_camera' ? 'camera' : 'screen', question: str(args.what, 200) || text, origin: context.origin, heard: text, signal: context.signal, sessionId: context.sessionId, brain })` — preserving 100% of existing safeguards (ambient 8 s confirmation card, camera disambiguation `"Which camera?"`, blank-frame warm retry, SHA-256 preview confirmation, single-use launcher slot, Gallery capture shield, zero disk retention unless `retain` is on).
     - If `directLook` returns `{ kind: 'reply', text, reason }` (disambiguation question, refusal, no camera, ambient declined): emit that truthful line as LocAI's reply and stop (do not let the model guess blind).
     - If `directLook` returns `{ kind: 'look', look }`: call the answering `seat.respond(text, { ...again, toolLook: look })` where `qwenResponder.ts` accepts `context.toolLook` (an already-armed `ArmedLook`) and runs the exact existing multimodal vision pipeline for that seat (Local Qwen/Gemma MLX vision slot, PCC/Apple-on-device picture path, or Paid Cloud `cloudPictureOf` + `handPicture`), recording `Vision Evidence` and `route.deepTool` (`ran: 'look_camera' | 'look_screen'`, `outcome: 'looked'`), and discarding the single-use slot afterward.
   - **Coexistence with `lookRequest(text)`:** Keep `lookRequest(text)` for explicit direct commands (`"camera analysis"`, `"screen analysis"`, `"visual analysis"` → `"Screen or camera?"`, pending `"Which camera?"` answers, Desk Lab explicit looks) AND ensure that when `lookRequest(text)` does NOT match (like *"fit check"* or *"does this match?"*), the turn reaches the deep brain naturally with `look_camera` in its tools!
   - **Sleep Teacher compatibility:** Verify that `look_camera` calls from favorited Gemini Live 1 turns and deep-seat turns carry clean tool names (`look_camera`) so Sleep Teacher can treat them as valid local examples without dropping them.

### A2: Fix Qwen/Gemma `pinnedStart` prefix-cache miss after leaving a document-in-play session
- **Root cause (`.10` audit):** `localSeatTools()` appends `DOCUMENT_TOOL` when `documentHeld()` is true, and `qwenResponder.ts` listens to `subscribeAttachedDocument` (`documents/inPlay.ts`). When a document leaves play (attachment cleared, conversation ended/started fresh without a document, or draft released), `subscribeAttachedDocument` did not always trigger a re-pin back to the standard no-document tool list—leaving the worker's `pinnedStart` holding the `DOCUMENT_TOOL` prompt so the next normal turn hit `toolsSame: false`, `firstDiffAt: 1707`, and a 30.6 s prefill miss.
- **Fix (`src/utils/tai/documents/inPlay.ts`, `src/utils/tai/qwenResponder.ts`, `src/utils/tai/host.ts`):**
  - Emit the seat-tools change listener (`subscribeAttachedDocument` / `subscribeSeatTools`) on **every** transition into AND out of `documentHeld()` (attaching, detaching, clearing, starting a new conversation with no open draft, ending a conversation).
  - Ensure `qwenResponder.ts`'s `prime()` compares the full `warmKey(system, tools)` and re-pins the clean standard start (no `DOCUMENT_TOOL`) whenever `documentHeld()` flips back to `false` (and on `prepare()` / conversation start if the currently pinned start doesn't match the current `seatTools()`).
  - Add a unit test proving: attach document → `tools` includes `document` → detach / new conversation → `subscribeSeatTools` fires → `prime()` re-pins without `document` → next turn reports `toolsSame: true` and `differs.kind === 'none'`.

---

## Gate B — Unified Multi-Brain Context Architecture (One Canonical Transcript + Declarative Per-Brain Projection)

Right now, `turn/deepHistory.ts` hardcodes `QWEN_HISTORY_BUDGET_CHARS` (~7,371 chars for Qwen's 16K window), `qwenResponder.ts` applies that cap and `packContext({ route: 'qwen' })` to **every** deep brain, and `hybridBrain.ts` compacts history at 6,000 chars even when Claude, Gemini, or Apple PCC is answering.

Build **one clean architecture** (not three separate protocols):
1. **Declarative per-brain context budgets (`src/utils/tai/context/budget.ts`):**
   - Extend `BudgetRoute` (keeping `'apple'` and `'qwen'` 100% backward-compatible) with `'pcc'` and `'paid'`:
     - `'apple'`: on-device native window (`8K` / `4K` fallback) — unchanged.
     - `'qwen'`: `localContextTokens()` (`16K` from `scripts/local-models.json`), history budget ~`7,371` chars — unchanged.
     - `'pcc'`: **`32,000` tokens** (`basis: 'configured'`), history budget **`24,000` chars** (fits comfortably inside `PCC_PROMPT_BUDGET_CHARS = 64,000` alongside system, memory, and host data).
     - `'paid'`: **`64,000` tokens** projection window (`basis: 'configured'`), history budget **`60,000` chars** (nearly **8x** Qwen's history window while preventing accidental multi-dollar mega-prompts).
   - Export a clean pure helper `historyBudgetCharsFor(route: BudgetRoute): number` and `requestLimitsFor(route: BudgetRoute): { maxMessages: number; maxBytes: number }` (`qwen`: 64 msgs / 230 KB unchanged; `pcc`: 80 msgs / 256 KB matching `cleanMessages` in `locai-pcc-service.mjs`; `paid`: 160 msgs / 384 KB).
2. **Per-brain history projection & lossless brain-switching (`src/utils/tai/turn/deepHistory.ts`, `src/utils/tai/qwenResponder.ts`):**
   - Extend `qwenHistory(turns, currentTurnId, floor, offered = null, budgetChars = QWEN_HISTORY_BUDGET_CHARS)` to take `budgetChars` (defaulting to `QWEN_HISTORY_BUDGET_CHARS` so all existing callers/tests stay untouched).
   - Inside `qwenResponder.ts`:
     - Determine `budgetRoute: BudgetRoute = paid ? 'paid' : pcc ? 'pcc' : 'qwen'`.
     - Pass `historyBudgetCharsFor(budgetRoute)` to `qwenHistory()`, enforce `requestLimitsFor(budgetRoute)` in the trim loop, and pass `route: budgetRoute` to `packContext()` so `contextManifest.windowTokens`, `contextManifest.route`, and `slices.history.budget` truthfully reflect PCC (`32K`) and Paid Cloud (`64K`).
     - **Lossless big-brain ↔ small-brain handoff:** Never let a small brain's `historyFloor` permanently chop turns for a larger brain! Keep `historyFloor` scoped per responder instance (each transport — `qwen-local`, `pcc`, `cloud-pro`, `paid` — already has its own `createQwenResponder` instance in `host.ts`), and confirm in a test that:
       1. A 30-turn (~25,000-char) conversation on **Paid Cloud** keeps all 30 verbatim turns (`historyBudgetDropped: 0`, `contextManifest.windowTokens: 64000`).
       2. Switching mid-conversation to **Local Qwen/Gemma** cleanly projects a 16K view (`[Pinned System] + [Rolling summary if ready] + [Recent verbatim turns within ~7.4K chars]`) without losing or mutating the canonical transcript.
       3. Switching **back** to **Paid Cloud** (or **PCC**) immediately restores the full larger verbatim window from the canonical transcript!
3. **Smart compaction threshold (`src/utils/tai/brains/hybridBrain.ts`):**
   - Pass or read the active deep brain's history budget inside `assisted()`:
     - Keep `summarizeInBackground(older)` running once a conversation crosses `ASSIST_COMPACTION.minChars` (6,000 chars) so a background rolling summary is already warm if Ty switches down to Qwen/Gemma later.
     - Only **substitute** `[summaryTurn, ...uncovered, ...recent]` in place of verbatim history when the active deep brain's history budget actually requires compaction (i.e., `totalHistoryChars >= activeHistoryBudget * 0.85` — so local Qwen still compacts at 6,000 chars exactly as today, while PCC keeps verbatim turns up to ~20,000 chars and Paid Cloud keeps verbatim turns up to ~50,000 chars!).

---

## Gate C — Hidden `deep-first` Trap Audit (`hybridBrain.ts`, `host.ts`, `deepSeat.ts`, `router/intents.ts`)

After v6.8.8.10's `hub.escalate` bug silently kicked every deep-first brain back into Apple's legacy 3B split router, do a complete systematic audit of every gate guarding `deep-first`:

1. Inspect every condition in `hybridBrain.ts` (the `if (turnArrangement() === 'deep-first' && ...)` guard), `host.ts` (`deepFirstReadyOf`, `paidAnswersOf`), `router/intents.ts` (`turnArrangement`, `deepSeatNow`, `LIVE_TURN_ARRANGEMENT`, `LOCAL_TRIAL`), and `deepSeat.ts`.
2. Verify every toggle/state combination against the intended contract:
   - `hub.escalate` ON vs OFF (already fixed in Z0.1 — re-verify under all seats).
   - `Desk Lab` switch ON while Desk Lab is NOT actively running vs actively running.
   - `Paid brain` card selected with `Paid brain` permission OFF (or `Zero-egress` ON) when fallback is Local Qwen/Gemma vs PCC.
   - `Cloud Pro` as standing Deep Brain choice.
   - `Local brain` preference (`automatic`, `apple-first`, `qwen-first`).
   - `Desktop Bridge` switches ON/OFF, `Governor model advice` ON/OFF, `Shortcuts` ON/OFF, `Web pages` ON/OFF, `Documents` in play vs not in play.
   - `PCC limited` or `window-closed` when fallback is Local Qwen/Gemma with tools ON.
3. Fix any hidden trap found at its root cause.
4. Record the complete audit matrix in `GATE_S3.md` and lock it with a pure matrix test (`tests/live-session/v68811-s3-deep-first-audit.ts`) covering all combinations.

---

## Verification & Close of Session 3
1. Register all new test files in `src/utils/bench/suites.ts` and note any Rule 19 rewrites in `docs/TEST_DISPOSITION.md`.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design`
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `tests/live-session/tai-persona-registry.tsx`
   - All `ci-model-integration` tests (if model contracts changed)
   - Every test in `PUSH_TEST_FILES` plus all new Session 3 tests (parallel Sonnet sub-agents).
3. Write `docs/build-contract/v6.8.8.11/GATE_S3.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` (with a crisp **≤15-minute Mac smoke checklist** for Ty: check punched-up Handover/Check-up visual states; test first-turn PCC after restart without Cloud Pro jumping in; test Grok Voice 3.0 + preview one of the new 28 voices; test natural *"fit check"* calling `look_camera` on Qwen and on Paid Cloud with `"pictures and looks"` ON; verify a multi-turn Paid Cloud / PCC chat carries full verbatim context and hands off cleanly to Qwen).
4. Make **one single CI-triggering push** (no skip marker in the commit message). Wait for `sandbox-ci` on `locai-sandbox` to finish (should be fast — zero Swift changed, so Swift apps & 24 Swift tests skip cleanly!), read its receipt and wall time, and record them in `GATE_S3.md` / `RESUME.md`.

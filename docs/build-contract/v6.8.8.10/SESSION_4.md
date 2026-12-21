# v6.8.8.10 session 4 kickoff — session 3 follow-ups, web errands closeout, LocAI Browser computer use & check-up relevancy refresh

## START (verify before touching any file)

1. Fetch and fast-forward your working branch onto Session 3's tip `12a8c55e` (from `origin/claude/wonderful-dijkstra-0c9gdm`; Session 3 CI run `50704989028` on `762e9d05`). Confirm `git log -n 2 --oneline` includes `12a8c55e` before touching any file. Save this kickoff verbatim as `docs/build-contract/v6.8.8.10/SESSION_4.md` (`[skip ci]`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/build-contract/v6.8.8.10/PLAN.md`, and `docs/build-contract/v6.8.8.10/GATE_S3.md`.
3. **Record Ty's Session 3 rulings in `BUILD_STATE.md` / `GATE_S4.md` (`[skip ci]`):**
   - Realtime switches stay under existing Controls masters (Zero-egress, Spending money, What they may see, Camera and screen).
   - Live 1 Minimal thinking omitted on the wire (Google's default): approved.
   - Gate 0.2 truthful correction line for false document edits (no silent retry): approved.
4. **Execution, parallelism & NO redundant test sweeps (strict):**
   - **No 500-file container sweeps before pushing:** Do NOT run the full transitive quick-lane inside the Linux container. Locally, run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, `tests/live-session/tai-persona-registry.tsx`, and **only** the new + directly touched tests.
   - **Pipeline code and tests in parallel:** As soon as Gate 0 code is written, spawn Sonnet sub-agents to write and run Gate 0 tests while you immediately start Gate A code (and similarly across Gates A, B, and C). Never sit idle waiting on a test sub-agent unless a file wall overlaps.
   - **One CI run for the whole session:** Push Gates 0, A, and B with `[skip ci]`. Only the final code push after Gate C omits `[skip ci]` to trigger **one single CI run** on Ty's Mac VM. Paperwork commits carry `[skip ci]`.
   - **Zero Swift in this session:** Do NOT modify any `.swift` file. All `LocAI Browser` Computer Use actions resolve through `observe.js` element bounds and `step-runner.mjs` / `commit-rules.mjs` (zero raw pixel clicking, zero macOS permission prompts).
   - **Zero voice-path drift & zero downloads:** Do NOT touch echo cancellation, barge-in thresholds, or turn-ending tunables. Keep `mlx-vlm 0.7.8` and existing local weights untouched.
   - **Context guard:** At 65% context, stop cleanly at the current gate and write "Continue here" in `GATE_S4.md`.

---

## Gate 0: Two surgical fixes caught in Session 3 review

### 0.1 Fix Paid Cloud vision route-label overwrite (`src/utils/tai/qwenResponder.ts`)
- **Cause:** In `createQwenResponder`, `pcc` is `true` for `paid` as well. On line 629–630:
  - `if (paid && look && pictureFor === 'cloud') context.onRoute?.({ ..., deepBrain: 'paid', pictureBy: 'paid' })`
  - followed immediately by `if (pcc && look) context.onRoute?.({ ..., deepBrain: 'pcc', pictureBy: 'pcc' })` (missing `else`), overwriting `deepBrain` and `pictureBy` back to `'pcc'` on Paid Cloud vision turns.
- **Fix:** Change line 630 to `else if (pcc && look)` and add an assertion in `tests/live-session/v68810-s3-gate-c-cloud-picture.ts` verifying `route.pictureBy === 'paid'` and `route.deepBrain === 'paid'` when Paid Cloud handles a look.

### 0.2 Fix stale `"tools off"` label on Gemini Live profile footer (`src/components/tai/TaiConversation.tsx`)
- **Cause:** Line 436 hardcodes `· tools off ·` in the Gemini Live footer even when `Realtime tools` or `Camera snapshots in Gemini Live` are switched on for Live 1.
- **Fix:** Derive the footer's tool state from the session's live switches/model (`tools on (N)` vs. `tools off`) so the siderail stays 100% truthful.
### 0.3 Fix Gemini Live 1 user transcription finalization & `asOf` date (`src/utils/tai/geminiLiveAdapter.ts`, `exactPricing.ts`)
- **Cause (confirmed in Ty's 12-20 Live 1 exports `tai-mxwmckcs`, `tai-mxwmeuml`, `tai-mxwmfuuf`):** `geminiLiveAdapter.ts` waits for `content.inputTranscription.finished === true` before emitting `user.final`, resetting `inputId`/`inputText`, and updating `lastUserText`/`lastUserTurn`. Because `gemini-live-1` omits `finished: true`, all spoken turns in a session concatenate onto one `google-user-1` `partial` turn and `runRealtimeTool` receives `text: ""`.
- **Fix:** Add a `flushInput()` helper in `geminiLiveAdapter.ts` (mirroring `xaiRealtimeAdapter.ts`'s `flushUser()`) that emits `user.final`, updates `lastUserText`/`lastUserTurn`, and resets `inputId = null; inputText = ''` whenever `ensureResponse()`, `message.toolCall`, `content.turnComplete`, or `stop()` fires while `inputText.trim()` is non-empty (and update `geminiLiveTerms(tier, model)` so `pricingAsOf` reflects `GEMINI_LIVE_1_PRICING.asOf` `"2026-12-16"` when `gemini-live-1` is selected). Add a unit test proving multi-turn Gemini Live 1 transcripts without `finished: true` emit separate finalized user turns and pass `lastUserText` to `runTool`.
### 0.3 Fix Gemini Live 1 user transcription finalization & `asOf` date (`src/utils/tai/geminiLiveAdapter.ts`, `exactPricing.ts`)
- **Cause (confirmed in Ty's 12-20 Live 1 exports `tai-mxwmckcs`, `tai-mxwmeuml`, `tai-mxwmfuuf`, `tai-mxwmsg0h`):** `geminiLiveAdapter.ts` only emits `user.final`, resets `inputId`/`inputText`, and updates `lastUserText`/`lastUserTurn` when `content.inputTranscription.finished === true`. Because `gemini-live-1` omits `finished: true`, every spoken turn concatenates onto one `google-user-1` `partial` turn (`"What do you think of my shirt?webcamSure."`) and `runRealtimeTool` receives `text: ""`.
- **Fix:** Add a `flushInput()` helper in `geminiLiveAdapter.ts` (mirroring `xaiRealtimeAdapter.ts`'s `flushUser()`) that emits `user.final`, updates `lastUserText`/`lastUserTurn`, and resets `inputId = null; inputText = ''` whenever `ensureResponse()`, `message.toolCall`, `content.turnComplete`, or `stop()` fires while `inputText.trim()` is non-empty. Also update `geminiLiveTerms(tier, model)` so `pricingAsOf` reflects `GEMINI_LIVE_1_PRICING.asOf` (`"2026-12-16"`) when `gemini-live-1` is selected. Add a unit test covering multi-turn transcripts without `finished: true`.

### 0.4 Fix `look_camera` frame-delivery race on Gemini Live 1 (`src/utils/tai/geminiLiveAdapter.ts`)
- **Cause (confirmed in `tai-mxwmsg0h`):** Sending `realtimeInput.video` and `toolResponse` on the same tick let `toolResponse` outrun `realtimeInput` (`google-5` ran with `0` `IMAGE` tokens and said *"The photo didn't come through"*, then `google-6`/`google-7` received `IMAGE: 264` on the next user speech turn). Google's `BidiGenerateContent` spec states `realtimeInput` streams have no ordering guarantee against `toolResponse`.
- **Fix:** Attach the confirmed JPEG frame atomically inside `toolResponse.functionResponses[0]` using Google's multimodal `FunctionResponsePart` format (`parts: [{ inlineData: { mimeType: r.picture.mimeType, data: r.picture.data, displayName: 'camera_snapshot' } }]` with `response: { output: ..., image: { $ref: 'camera_snapshot' } }`) instead of racing a separate `realtimeInput.video` frame. Update `v68810-s3-gate-c-look-camera.ts` to assert atomic delivery inside `toolResponse` with zero duplicate image frames.

### 0.5 Replace bolted-on per-model realtime switches with unified, model-agnostic Controls (`realtimePrefs.ts`, `controls.ts`, `realtimeTools.ts`, `host.ts`, `modelConfig.ts`)
- **Cause (Ty's 12-20 ruling):** Session 3 bolted model-named toggles onto mismatched Controls cards (`"Camera snapshots in Gemini Live"` under Camera and screen, `"Realtime tools (Gemini Live 1, Grok)"` under What they may see, `"Realtime cloud voices (Gemini Live, Grok)"`), duplicating `paidMaySee('look')` and preventing future models from inheriting permissions cleanly.
- **Fix:**
  1. **Remove `realtimePrefs.camera` (`"Camera snapshots in Gemini Live"`):** Any vision-capable cloud brain (Paid Cloud OR Gemini Live 1 OR future vision-capable realtime models) reads the exact same single policy: Mac sense `sense.look` ON **and** `paidMaySee('look')` (`What they may see → pictures and looks`) ON. Keep **Camera and screen** strictly Mac senses only (Your screen and cameras, Desk view, Desktop Bridge).
  2. **Clean, model-agnostic cloud switches under Spending money & Zero-egress:** Keep **What they may see** strictly data sources only (remove `realtime:tools` from `cloud-see`). Rename the two capability switches cleanly with zero hardcoded model names: `Cloud voice sessions` (`realtime:voices`) and `Tools in cloud voice sessions` (`realtime:tools`, placed under Spending money & Zero-egress beside `Cloud voice sessions`). Any realtime adapter whose model supports tools/vision automatically inherits these switches without adding new UI rows.
  3. Update `liveCardFor()` in `modelConfig.ts` and `TaiConversation.tsx` so the Live 1 card's **Images and video** row points to `What they may see → pictures and looks` (and `Your screen and cameras`) rather than the deleted toggle, and update affected Session 3 tests (Rule 19 in `TEST_DISPOSITION.md`).

---

## Gate A: Web Errands closeout (v6.8.8.6 carries)

### A1: Close the remaining small carries in `TaiTermsCard.tsx`, `errands/booking.ts`, and `errands/errand.ts`
- **Plain-English `"commit"` label:** Audit `TaiTermsCard.tsx`, `src/utils/tai/errands/booking.ts`, and `scripts/tai-standing/booking.mjs` / `Browser/BrowserModule.swift` user-facing strings so no user-facing card or status line uses raw internal jargon `"commit"` / `"commit-tier"` when explaining why TIA paused for approval (use plain words like `"needs your yes"` / `"final action"` while keeping internal error codes intact for tests).
- **Terms-card source accuracy (`errands/booking.ts` `termSource` + `TaiTermsCard.tsx`):** Ensure `termSource()` accurately reflects where `lot` and `in`/`out` came from (e.g., when Ty confirmed or supplied the lot on the errand, show `"from the page, matched to your lot"` or `"from you"` rather than blindly `"from the page"`), while keeping the `ValueSource` one-line layout clean.
- **Generalize `errand.ts` beyond trip-parking:** Keep the existing fast trip-parking path intact, and add a clean general web-errand path so when Ty asks TIA to handle a non-trip web task (e.g., checking availability/prices on a site or opening a site from Desktop Bridge's active browser tab) with `Browser computer use` on, `startErrand` / `web_errand` can dispatch to Gate B's `LocAI Browser` driver instead of returning `null` simply because `needs_trip !== true`.
- **Keep-signed-in (`keepSignedIn`) audit:** Verify `scripts/tai-standing/service.mjs` (`keepSignedIn` per-site prefs) → `booking.mjs` → `BrowserModule.swift` (`keepSignedIn` arg in `open`) passes the origin cleanly and persists across restarts so Ty can prove ParkRDU Checkpoint 2 + `keepSignedIn` live in his PAUSE stop.

---

## Gate B: Provider Computer Use strictly inside `LocAI Browser` (off by default)

Wire Anthropic's GA **`browser_toolset_20260801`** and Google's GA **Gemini Computer Use** (`type: "computer_use"`, `environment: "browser"`) behind **one unified `LocAI Browser` client driver**, strictly off by default and strictly bound by `commit-rules.mjs`. Never touch desktop coordinates outside `LocAI Browser`.

### B1: Opt-in control & budget / safety contract
- Add a default-OFF standing switch **`Browser computer use (Paid brain)`** (stored in `taiPref`, exposed under **Abilities › Controls › Spending money** and **Zero-egress** so Zero-egress turns it off and restores it cleanly, and visible on the **Apple + Paid Cloud** siderail / **Web** abilities).
- **Hard safety walls (invariant, zero exceptions):**
  1. Runs **only** inside `LocAI Browser` (`https:` only, no downloads, no file uploads, isolated `"locai"` content world).
  2. Every action passes through `scripts/tai-native/step-runner.mjs` and `scripts/tai-native/commit-rules.mjs` (both host-side AND in-page `act.js` `nativeRefusal`).
  3. Any password/login field pauses in `sign-in` state (`show` brings `LocAI Browser` forward for Ty); any payment/card field or `takesPayment()` control pauses unconditionally in `payment` state; any other `commit`-tier button (`book`, `reserve`, `send`, `delete`, `post`, `submit` on POST form) stops unconditionally for Ty's explicit confirmation (digest-bound card, one press only, never auto-approved).
  4. Hard step bound per run (`MAX_COMPUTER_USE_STEPS = 12`) and per-turn token/cost metering through `inferenceBroker` / `paidSpend` / top-bar chip.

### B2: Unified `LocAI Browser` element-ref & coordinate-to-ref executor (`src/utils/tai/browser/computerUseDriver.ts`)
- Build one clean executor over `LocAI Browser`'s existing operations (`open`, `navigate`, `back`, `observe`, `extract`, `act`, `snapshot`, `show`):
  - **Element-ref actions** (`read_page` → `observe` serialized as compact `[eN] role "name" (context)` tree; `find` → keyword match over `observe.elements`; `get_page_text` → `extract`; `form_input` / `click(ref)` → `act(observationId, ref, kind, value)`).
  - **Coordinate actions** (Anthropic viewport pixels or Gemini 0–999 normalized coordinates): scale cleanly to the observed viewport (`1180×820` / `snapshot` dimensions), **hit-test against `observe.elements[].bounds`** to resolve the exact observed `eN` ref (picking the smallest containing interactive element), and execute via `step-runner.mjs` `act(observationId, ref, ...)`—if no interactive element sits at `(x, y)` or the element is `excluded` / `commit` / `payment`, refuse/pause cleanly rather than synthesizing blind clicks!
  - **Screenshot pruning:** Only retain the latest 2 screenshots in the model's rolling message history so multi-step loops don't explode token spend.

### B3: Provider adapters (Anthropic `browser_toolset_20260801` + Gemini Computer Use GA)
- **Anthropic (`src/utils/anthropic.ts` + `src/utils/tai/browser/computerUse.ts`):**
  - Declare `{ type: 'browser_toolset_20260801' }` (GA, **no beta header**, no `name` field) on the Messages API when Paid Cloud has a Claude model selected and `Browser computer use` is ON.
  - Handle multi-block batch `tool_use` responses (`toolset_name: 'browser'`) sequentially in order, returning one `tool_result` per `tool_use_id` with `toolset_name: 'browser'` echoed on every result; if any step fails or hits a `sign-in` / `commit` / `payment` wall, return `is_error: true` and halt remaining batch blocks cleanly.
  - Disable dangerous/unsupported optional members (`read_console`, `read_network`, `javascript_exec`, `file_upload`).
- **Gemini (`src/utils/geminiTurn.ts` / `geminiInteractionsEngine.ts` + `computerUse.ts`):**
  - Declare `{ type: 'computer_use', environment: 'browser', enable_prompt_injection_detection: true }` on the Interactions API when Paid Cloud has a Gemini model selected and `Browser computer use` is ON.
  - Handle returned `function_call` actions (`click`, `type`, `scroll`, `navigate`, `go_back`, `wait`), map 0–999 normalized coordinates through B2's ref hit-tester + `commit-rules.mjs`, and return the fresh `snapshot` + current `url` in the function response (honoring any provider safety confirmation flag as a mandatory stop for Ty).

### B4: Expose `web_errand` to Paid Cloud and Realtime brains (`realtime-tools.mjs` + `realtimeTools.ts` + `deepTools.ts`)
- Promote `web_errand` from `REALTIME_TOOLS_LATER` into `REALTIME_TOOL_NAMES` in `scripts/tai-native/realtime-tools.mjs` (offered **only** when `Browser computer use` is ON alongside `Realtime tools` for Gemini Live 1 / Grok Realtime, or on Paid Cloud turns).
- Parameters: `{ goal: string, url?: string }` (if `url` is omitted and Desktop Bridge's active browser tab is armed, the driver can start from the active tab's URL!).
- Runs cleanly through `computerUse.ts` and returns a concise spoken summary (or pauses cleanly on a `sign-in` / `step` / `payment` card surfaced on the stage and Today).

---

## Gate C: Check-up & Conversation Replay relevancy refresh

Make Ty's end-of-`.10` VM-off check-up accurately measure the modern v6.8.8.10 assistant instead of pre-`deep-first` relics:

### C1: Clean up Quick/Full check-up subject scoping (`scripts/tai-native/evals.mjs`)
- In `planRun()`, stop automatically pulling `router-apple` (`routing-accuracy`) into `qwen` / `gemma` check-up runs when only a local deep brain (`subjects: ['qwen']`) is requested—keep `router-apple` attached to **Apple on this Mac** (`subjects: ['apple']` or `['router-apple']`) so Qwen and Gemma check-ups score *only* Qwen/Gemma and run faster without unrelated Apple router misses.

### C2: Refresh `uses-her-tools` (`scripts/tai-native/tools-evals.mjs` + `scripts/probe/probes/replay-readers-lib.mjs`)
- Align `mac2` (`"Play some music."`), `mh3` (`"Play The Quiet Harbors in Music."`), and `mh4` (`"In Safari, google the opening hours..."`) grading with live `macCommand` defaults so valid calls that live LocAI executes cleanly aren't marked false misses.
- Add 4 focused, deterministic tool-selection cases covering `.9`/`.10` capabilities:
  - 2 `desktop_context` cases (`"What file do I have selected in Finder?"`, `"Summarize what I just copied."`)
  - 2 `document` cases (`"Change the header date in the attached file to December 20th."`, `"Read the next page of this document."`)

### C3: Refresh Conversation Replay relevancy (`scripts/probe/replay-script.json` / `replay-lib.mjs`)
- Keep existing replay IDs stable where tests pin them, and tighten `a3`/`a4` or add a lightweight `desktop` / `document` verification note in `replay-lib.mjs` (or a dedicated sealed `replay-v10` extension) without breaking existing pinned replay-count tests (update any Rule 19 test counts cleanly in `TEST_DISPOSITION.md` if adding turns).

---

## Testing, Verification & Stop for Ty (`RESUME.md`)

1. Register all new tests in `src/utils/bench/suites.ts` and document any Rule 19 rewrites in `docs/TEST_DISPOSITION.md`.
2. Locally run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, `tests/live-session/tai-persona-registry.tsx`, and **only** the new + directly touched tests (do NOT run the full 500-file container sweep).
3. Push **once** without `[skip ci]` after Gate C for a single CI run on Ty's Mac VM.
4. Write `RESUME.md` noting **no Swift changed (no rebuild, no permission prompts)** and a single **≤20-minute stop for Ty** covering:
   - Pull, `npm install`, restart LocAI.
   - **Gate 0 checks:** Quick Paid Cloud look confirming `pictureBy: 'paid'` and Gemini Live footer reflecting actual tool state.
   - **ParkRDU Checkpoint 2 + `keepSignedIn`:** Test a parking errand on ParkRDU up through sign-in (`Keep me signed in` toggle) and exact-terms / payment stop (zero accidental payment—stop at the payment gate).
   - **LocAI Browser Computer Use (Paid Cloud + Realtime):** Enable **Browser computer use (Paid brain)** under Controls; test a safe read/navigation web errand (e.g., *"Use LocAI Browser to check the opening hours / ticket prices on [a public site]"*) from **Apple + Paid Cloud** (Claude or Gemini) and confirm `commit-rules.mjs` stops cleanly on any commit/login/payment control; optionally trigger `web_errand` from **Gemini Live 1** or **Grok Realtime**.
   - **Check-up relevancy sanity check:** Verify a Quick check-up on Qwen/Gemma no longer bundles `router-apple` and includes the new `uses-her-tools` desktop/document cases.

/autocompact 1m

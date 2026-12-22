# v6.8.8.10 session 3 kickoff — session 2 follow-ups, Gemini Live 1 intake & selector, realtime tools & live/paid vision

## START (verify before touching any file)

1. Confirm you are on branch `claude/optimistic-dirac-hcs5bn` at tip `107b2739`. Save this kickoff verbatim as `docs/build-contract/v6.8.8.10/SESSION_3.md` (`[skip ci]`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md` (especially Section 5: The registries), `docs/TESTING.md`, `docs/build-contract/v6.8.8.10/PLAN.md`, and `docs/build-contract/v6.8.8.10/GATE_S2.md`.
3. **Execution, parallelism & NO redundant test sweeps (strict):**
   - **No 500-file container sweeps before pushing:** Do NOT run the full transitive quick-lane inside the Linux container. Locally, run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, all 8 `ci-model-integration` tests (mandatory because Gate A onboards `gemini-live-1`), `tests/live-session/tai-persona-registry.tsx`, and **only** the new + directly touched tests.
   - **Pipeline code and tests in parallel:** As soon as Gate 0 code is written, spawn Sonnet sub-agents to write and run Gate 0 tests while you immediately start Gate A code (and similarly between Gates A, B, and C). Never sit idle waiting on a test sub-agent unless a file wall overlaps.
   - **One CI run for the whole session:** Push Gates 0, A, and B with `[skip ci]`. Only the final code push after Gate C omits `[skip ci]` to trigger **one single CI run** on Ty's Mac VM. Paperwork commits carry `[skip ci]`.
   - **Zero Swift in this session:** Do NOT modify any `.swift` file.
   - **Zero voice-path drift & zero downloads:** Do NOT touch echo cancellation, barge-in thresholds, or turn-ending tunables. Keep `mlx-vlm 0.7.8` and existing local weights untouched.
   - **Context guard:** At 65% context, stop cleanly at the current gate and write "Continue here" in `GATE_S3.md`.

---

## Gate 0: Surgical fixes from Ty's Session 2 Mac smokes (all proven from 12-20 exports & screenshots)

### 0.1 Desktop Bridge tool steering & `speaksOfHim()` false trigger (`tai-mxwh9j88`)
- **Cause:** On all 4 turns of `tai-mxwh9j88` (`"What file do I have selected?"`, `"Can you summarize what I just copied?"`, `"What page do I have open?"`, `"The current Chrome page."`), `desktop_context` was in Gemma's tool list (`+148` tokens), yet Gemma called 0 tools. Two reasons:
  1. `TURN_TOOLS_RULE` (`src/utils/tai/turn/tools.ts`) does not mention `desktop_context` when offered, and `desktopContextTool`'s description frames it narrowly around `"when he points at it ('this')"` instead of directly covering Finder selection, active browser tab, and clipboard queries.
  2. On Turn 2 (`"Can you summarize what I just copied?"`), `speaksOfHim()` in `src/utils/tai/memory/withMemory.ts` fired `aboutHimRecall()` simply because `"I"` appeared in a turn with `no content words`, dumping unrelated studio memories onto a clipboard request.
- **Fix:**
  1. Tighten `desktopContextTool`'s description in `turn/tools.ts` so it explicitly directs the model to call `desktop_context` whenever Ty asks about selected Finder files, the open Chrome/Safari page/tab, or what he copied / what is on his clipboard, and append a concise 1-line rule to the offered tool rule (`toolRuleFor` / `host.ts`) whenever `desktop_context` is active.
  2. Narrow `speaksOfHim()` in `withMemory.ts` so `aboutHimRecall()` only fires for actual self-referential/identity/recall questions about Ty (e.g., `"Who am I?"`, `"What do you know/remember about me?"`) and does NOT hijack action/desktop turns like `"Can you summarize what I just copied?"`, `"What file do I have selected?"`, or `"What page do I have open?"`.

### 0.2 Block false document-edit claims (`tai-mxwfkv1c` Turn 2)
- **Cause:** With a Word file attached, Gemma asked `"Shall I proceed?"`, Ty said `"Yes, please."`, and Gemma called **0 tools** (`deepTool: null, document: null`) while claiming `"I've updated the header in 'Test Document for TIA1.docx' to read December 19th, 2026."` Because `commandFirstSkipped: "document-in-play"` skipped `commandRead`, `actExpected` wasn't set, and the false claim slipped straight through—and even got saved by the Noticer into Ty's memory!
- **Fix:** In `src/utils/tai/capabilities/actionState.ts` / `brains/deepSeat.ts`, when a document is in play (`context.document`) and the model claims it edited/updated/saved/exported/changed a file/header/document without `document` having succeeded on that turn (`!startedOnTurn`), treat it as an unverified false claim: hold/correct it (1 silent retry with `ACT_ROUND_LINE` or LocAI's truthful `"Nothing was changed in the file on this turn."` notice) and mark the turn so the Noticer never memorizes a fake edit.

### 0.3 Stage transcript retroactive brain label & missing `"Loading [model]"` composer indicator
- **Retroactive brain label (`image_a959bb.png`):** Switching Deep Brain from Qwen to Gemma retroactively rewrote past Qwen turns on the stage transcript to say `Gemma + Apple Intelligence · ... · Rules → Qwen` because the stage reads the live `TRANSPORT_LABEL['qwen-apple']` getter instead of the brain recorded on that turn. Fix the turn subtitle in `src/components/tai/TaiConversation.tsx` (or its label helper) to render each historical turn's own recorded brain (`turn.route?.localModel` / `turn.route?.deepBrain` / `turn.model?.resolved`), falling back to `TRANSPORT_LABEL` only when absent.
- **Missing `"Loading [model]"` composer indicator:** Investigate why switching Deep Brain (`Qwen 3.5 4B` ↔ `Gemma 4 E4B`) no longer displays the `"Loading [model]"` status text in the composer (it worked in v6.8.8.9 closeout, likely regressed when local-start status or seat-switch warm-up changed) and restore clear live loading feedback whenever a local model swap is in flight.

### 0.4 `"Find files"` folder-picker popover glitch (`image_aaba1f.png`)
- **Cause:** On **Abilities › This Mac**, clicking the `"Find files"` (`sense.spotlight.search`) toggle opens `"Folders TIA may search"` trapped inside the narrow 1-column card (squishing the textarea mid-word, overlapping card text, and disrupting the surrounding grid/sidebar paint).
- **Fix:** Inspect `src/components/TaiCapabilityRow.tsx` (and the folder-picker popover/dialog component + CSS) and render `"Folders TIA may search"` cleanly in a properly sized, high-z-index popover/dialog (matching `DESIGN_RULES.md`, never trapped inside a narrow grid card or hiding sibling cards/sidebar).

---

## Gate A: `gemini-live-1` strict model intake, Gemini Live model selector (Free & Paid) & legacy egress cleanup

### A1: Strict LocAI new-model intake for `gemini-live-1` (zero grandfathering)
Onboard **`gemini-live-1`** cleanly through every canonical registry checked by `ci-model-integration` and `exactPricing.ts`—do **NOT** add `gemini-live-1` to `src/data/integrationGrandfather.ts`:
- **Official verified specs (Google AI Studio, verified `2026-12-16`):**
  - Model ID: `gemini-live-1` (label: `Gemini Live 1`)
  - Transport: Existing `BidiGenerateContent` WebSocket (`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained`)
  - Tiers: **Both Free Tier** (`$0`, Google may use submitted content to improve products) and **Paid Tier** (`131,072` context tokens, `65,536` max output tokens)
  - Paid API rates (USD per 1M tokens, `accountScope: 'Paid Live endpoint only'`, implicit caching only at 95% discount):
    - `text`: `$0.75` input, `$4.50` output (thinking included), `$0.0375` cached input
    - `audio`: `$3.00` input, `$12.00` output, `$0.15` cached input
    - `image` / `video` (1 FPS): `$1.00` input, `$0.05` cached input
  - Thinking levels: `minimal` (default / omitted, fastest voice), `low`, `medium`, `high` (`thinking_budget` and `xhigh` are unsupported/rejected).
- Update `src/utils/pricingRegistry.ts`, `src/data/geminiPricing.ts`, `src/data/priceChangeLog.ts`, `src/data/modelLifecycleRegistry.ts`, `src/utils/modelCapabilities.ts`, `src/utils/tai/modelConfig.ts`, and `src/utils/modelIntegration.ts` (plus a dedicated request-shape test for `gemini-live-1` registered in `REQUEST_SHAPE_TESTS` / `suites.ts`) so `ci-model-integration` passes 100% with zero gaps.
- Keep `gemini-3.8-live` intact and selectable (do NOT overwrite or remove it).

### A2: Fix `geminiLiveUsageEstimate()` billing bug (`src/utils/tai/geminiLiveProtocol.ts`)
- **Cause:** `geminiLiveUsageEstimate()` currently hardcodes `gemini-3.8-live`, only recognizes `TEXT` and `AUDIO`, and returns `null` (`"price not given"`) whenever `cachedContentTokenCount > 0`, `toolUsePromptTokenCount > 0`, `thoughtsTokenCount > 0`, or `IMAGE`/`VIDEO` modalities appear.
- **Fix:** Make `geminiLiveUsageEstimate(raw, model = GEMINI_LIVE_MODEL)` and `geminiLiveRatesLabel(tier, model)` model-aware:
  - Price `TEXT`, `AUDIO`, `IMAGE`, and `VIDEO` input tokens from `exactPriceRecords()` for the active Live model.
  - Price cached input tokens (`cacheTokensDetails` / `cachedContentTokenCount`) at the model's exact 95% discounted cached rate (`$0.0375` text, `$0.15` audio, `$0.05` image/video) instead of returning `null`.
  - Price `toolUsePromptTokenCount` (using `toolUsePromptTokensDetails` or text input rate) and `thoughtsTokenCount` (included in text output rate on `gemini-live-1`) accurately so the top-bar spend chip (`realtimeSpend.ts`) stays live and truthful.

### A3: Gemini Live model selector (Free & Paid) & legacy egress cleanup
- **Model selector in both cards (`src/components/TaiModelSettings.tsx`, `scripts/gemini-live-wire.mjs`, `scripts/locai-gemini-live-broker.mjs`, `src/utils/tai/geminiLiveAdapter.ts`, `geminiLiveBroker.ts`):**
  - Add a clean **Model** pill selector (`3.8 Live` | `Live 1`) to **both** the **Gemini Live · Free profile** and **Gemini Live · Paid profile** siderail cards (mirroring `TaiPaidCloudSettings.tsx`'s model pill layout).
  - When `gemini-live-1` is selected:
    - Unlock the **Thinking level** pills (`Minimal` [default] | `Low` | `Medium` | `High`), passing `generationConfig.thinkingConfig = { thinkingLevel }` in `geminiLiveSetup` (omitting or sending `MINIMAL` for fastest default voice).
    - Update the `Images and video` fact row from `Unsupported` to reflect on-demand camera snapshot support (Gate C).
  - Update `locai-gemini-live-broker.mjs` and `gemini-live-wire.mjs` to accept `model` restricted strictly to the allowlist `['gemini-3.8-live', 'gemini-live-1']` (default `gemini-3.8-live` unless selected), plus optional `thinkingLevel` and `tools` when enabled.
  - Include `model` in `compatibleGeminiResumption()` so a `3.8` handle is never replayed onto `Live 1`.
- **Legacy egress approval cleanup (siderail → Abilities › Controls):**
  - Replace the bulky orange per-session egress approval checkboxes at the bottom of the **Gemini Live · Free**, **Gemini Live · Paid**, and **Grok Realtime** siderail cards with clean standing switches under **Abilities › Controls** (e.g., `Realtime cloud voices` under **Spending money** / **Zero-egress**, respecting `Zero-egress` cleanly, while keeping duration cap `1 min / 2 min / 5 min` and paid alert target accessible in the siderail).
  - Update `geminiLiveConsent.ts` and `sessionController.ts` so once Ty has enabled the standing Realtime egress switch (and Zero-egress is off), starting a Gemini Live or Grok Realtime session connects directly without re-checking a legacy orange box every single session—while still strictly enforcing Zero-egress, duration caps, and spend metering on the top-bar chip.

---

## Gate B: Realtime tools (off by default, metered on chip)

### B1: Shared Realtime tool switch & safe tool bridge
- Add a default-OFF standing switch **Realtime tools** (visible under **Abilities › Controls** and surfaced cleanly on the **Gemini Live 1** and **Grok Realtime** siderail cards) so tools remain OFF until Ty flips them on.
- Build one shared Realtime tool bridge (`src/utils/tai/brains/realtimeTools.ts`) exposing TIA's safe tools (`look_up`, `read_calendar`, `remember`, `desktop_context`, `on_this_mac`, and a placeholder/hook for Session 4's `web_errand`)—strictly honoring every existing standing consent, `neverTouch` list, `PAID_SEEABLE` / privacy guard, and Activity Ledger logging.

### B2: `gemini-live-1` tool calling (`gemini-live-wire.mjs`, `geminiLiveAdapter.ts`)
- When Realtime tools are ON and `gemini-live-1` is selected:
  - Pass `tools: [{ functionDeclarations }]` in `geminiLiveSetup()` (omitting the old `"Tools and unauthorized actions remain disabled."` line only when tools are explicitly enabled).
  - **CRITICAL Google `BidiGenerateContent` contract:**
    - When `thinkingLevel` is `low`, `medium`, or `high`, set `behavior: 'NON_BLOCKING'` on all function declarations and do **not** send `scheduling` on `functionResponses` (Google rejects `BLOCKING` tools and explicit scheduling in deeper thinking mode). Also handle multi-utterance turns via `serverContent.interactionStatus` (`'IN_PROGRESS'` vs `'IDLE'`).
    - When `thinkingLevel` is `minimal` (or omitted), support standard tool calls cleanly.
  - Handle incoming `message.toolCall` frames (`functionCalls`), execute each through `realtimeTools.ts` (never executing unknown or disabled tool names), send back `toolResponse: { functionResponses: [...] }`, and log tool uses on the turn/session record.

### B3: Grok Voice 3.0 tool calling (`xaiRealtimeProtocol.ts`, `xaiRealtimeAdapter.ts`)
- When Realtime tools are ON for Grok Realtime:
  - Pass the same safe function declarations in `sessionUpdate({ ..., tools })` and remove the v6.8.3 empty-tools block in `sessionController.ts` when Realtime tools are explicitly enabled.
  - Handle `response.function_call_arguments.delta` / `.done` (already listed in `XAI_SERVER_EVENTS`), execute via `realtimeTools.ts`, send `conversation.item.create` (`type: 'function_call_output'`) + `response.create`, and record tool uses on `session.spend.toolsEnabled` and the top-bar spend chip (`realtimeSpend.ts`).
  - Also parse `usage.billable_audio_seconds` from `response.done` when present (storing it on the session receipt for comparison against the elapsed-time meter).

---

## Gate C: Live Vision (`"What am I holding?"`) & Paid Cloud Image Opt-In

### C1: Gemini Live 1 on-demand camera snapshots (`"What am I holding?"`)
- Add a clean on-demand camera snapshot action/tool (`look_camera` / composer camera button during a live `gemini-live-1` session, gated behind `sense.look` + a default-OFF `"Camera snapshots in Gemini Live"` switch under Controls / the Gemini Live 1 card).
- Reuse `src/utils/tai/senses/lookDirect.ts` + `LocAI Senses` `imageSource.look` (single-use capture, warm-frame retry, zero disk persistence) to grab one confirmed JPEG frame and send it inline over the live socket as `{ realtimeInput: { video: { mimeType: 'image/jpeg', data: base64 } } }` (matching Google's `BidiGenerateContent` inline base64 contract—never a File API URI).
- Zero raw image bytes persisted in transcripts or logs; record scalar look evidence (`looks` count) and accurate `$1.00/M` image token cost on the chip.

### C2: Paid Cloud image opt-in (`paidBrain.ts`, `deepSeat.ts`, `qwenResponder.ts`, `paidSight.ts`)
- Wire the existing `'look'` switch (`"pictures and looks"`, default OFF) in `paidSight.ts` / **What the paid brain may see** all the way through to Claude and Gemini in `Apple + Paid Cloud`:
  - Lift `deepSeat.ts`'s `early.why !== 'image'` skip and `qwenResponder.ts`'s `pccTakesPictures = false` / `lookBrain()` block whenever the paid brain is selected AND `paidMaySee('look')` is ON (while keeping pictures off the paid brain whenever the switch is OFF).
  - In `src/utils/tai/brains/paidBrain.ts` `paidGenerate()`, fetch/consume the single-use confirmed capture slot (`imageRef` + `sha256` from the launcher's vision slot—zeroing bytes after send, identical to local Qwen/Gemma) and attach it natively:
    - **Gemini:** `{ inlineData: { mimeType, data: base64 } }` part on the user turn.
    - **Claude:** `{ type: 'image', source: { type: 'base64', media_type: mimeType, data: base64 } }` content block on the user turn.
  - Record exact image/vision receipt metadata and cost on the turn record and Global Ledger.

---

## Testing, Verification & Stop for Ty (`RESUME.md`)

1. Register all new tests in `src/utils/bench/suites.ts` and note any Rule 19 rewrites in `docs/TEST_DISPOSITION.md`.
2. Locally run:
   - `npx tsc -b`
   - `node scripts/preflight.mjs --runs-ci`
   - All `ci-model-integration` tests (proving `gemini-live-1` passes zero-gaps intake)
   - `tests/live-session/tai-persona-registry.tsx`
   - All new + directly touched Session 3 tests (do NOT run the full 500-file container sweep).
3. Push **once** without `[skip ci]` after Gate C for a single CI run on Ty's Mac VM.
4. Write `RESUME.md` with a **≤20-minute stop for Ty** (0 PCC calls; a few cents for Live/Paid vision smokes) covering:
   - Pull, `npm install`, restart LocAI (no Swift rebuild!).
   - **Gate 0 checks:** Desktop Bridge (`"What file do I have selected?"`, `"Summarize what I just copied"`, `"What page do I have open?"` — verifying tool call fires cleanly and `aboutHimRecall` doesn't hijack clipboard), `"Find files"` folder-picker popover check on **Abilities › This Mac**, switching Qwen ↔ Gemma (composer shows `"Loading [model]"`, past stage turns keep their original brain label), and Gemma doc-edit false-claim check.
   - **Gemini Live 1 (`Free` & `Paid`) + Live Vision:** Confirm the `3.8 Live | Live 1` model selector on both cards and standing egress switch in Controls; start a `Gemini Live 1` session with Realtime tools + camera snapshots ON; test a tool call (`"What's on my calendar tomorrow?"` or web lookup) and ask `"What am I holding?"` to feel live vision speed + verify the top-bar spend chip estimates accurately.
   - **Grok Realtime tools:** Quick 2-turn tool test with Realtime tools ON, confirming spend chip + full transcripts.
   - **Apple + Paid Cloud vision:** Enable `"pictures and looks"` in **What the paid brain may see**, pick Claude or Gemini, and ask `"What am I holding?"` to confirm Paid Cloud receives and answers from the camera capture (and confirm turning the switch OFF keeps pictures off the paid brain).

/autocompact 1m

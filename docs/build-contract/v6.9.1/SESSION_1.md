# v6.9.1 ("TIA Unified Spine & Natural Voice") Session 1 — `v6.9` Archive, Warm-Cache & Gemma Glue Fixes, 26→8 Domain Tool Consolidation, Pinned Markdown-KV Capability Card & Tier-0 Reflex Trim

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are cutting a fresh feature branch from merged `main` at **`9b66d5d77157631661474ca18bb4be508045b652`** (`package.json` reads `6.9.0`). Keep version at **`6.9.0`** throughout Session 1 (`6.9.1` is stamped at Session 4 Gate Z).
2. **GOLDEN RULE (zero band-aids):** Every change must be a first-class architectural primitive that elevates LocAI/TIA as a whole product. We are replacing brittle, overlapping pre-routers and 26-tool sprawl with ONE clean, fast, unified tool-calling spine.
3. **Anti-Slop Engineering Rules (mandatory):**
   - **Diagnose glue before blaming the model:** Assert exact rendered prompts, tool schemas, and wire payloads at the engine seam — never test only helper formatters.
   - **Small-model prompt budget:** Keep domain tool schemas and the Markdown-KV Capability Card short, positive, explicit, and non-redundant. Never repeat rule prose across both system instructions and field descriptions.
   - **Zero silent scope cuts:** Every item below gets an explicit `DONE (file:line)` or `NOT DONE (reason)` row in `GATE_S1.md`.
   - **Rule 19 discipline:** Whenever legacy granular tool tests or legacy `commandFirst` default-on tests are superseded by the Spine, update them cleanly and record every change in `docs/TEST_DISPOSITION.md`.
4. **ZERO SWIFT CHANGES in `v6.9.1`:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
5. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/CLOSEOUT.md`, `scripts/local-models.json`, `scripts/locai-qwen-service.mjs`, `scripts/locai-qwen-worker.py`, `src/utils/tai/qwenResponder.ts`, `src/utils/tai/qwenPrompt.ts`, `src/utils/tai/persona.ts`, `src/utils/tai/capabilities/declared.ts`, `src/utils/tai/capabilities/capabilityList.ts`, `src/utils/tai/turn/tools.ts`, `src/utils/tai/turn/deepTools.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/brains/hybridBrain.ts`, `src/utils/tai/router/commandRead.ts`, `src/utils/tai/router/router.ts`, `src/utils/tai/router/intents.ts`, `src/utils/tai/host.ts`, and `src/utils/tai/hostText.ts`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
6. Create `docs/build-contract/v6.9.1/PLAN.md` (recording the 4-session `v6.9.1` Master Plan: S1 Core Unified Spine & Tier-0 Reflex Trim; S2 4-Tier Free-First Escalation, Background Quota Wall, Negative-Star Feedback & Repeating Timers; S3 Natural Voice Over Deterministic Safety; S4 Fair Multi-Brain Eval Harness & `6.9.1` Gate Z Closeout) and save this kickoff verbatim as `docs/build-contract/v6.9.1/SESSION_1.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9.1/GATE_S1.md`.
7. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, Python unit tests for `locai-qwen-worker.py`, `node --test scripts/remote/*.test.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 1 code push after Gate C and local verification pass. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.

---

## Gate 0: `v6.9` Contract Archive, Warm-Cache Turn-0 Collision Fix & Gemma Worker Glue Parity

### 0.1 Archive `v6.9` Build Contracts (House Rule 16)
- Before trimming or adding new build-contract docs, create and push tag/branch **`archive/build-contracts-to-v6.9`** from merged `main` (`9b66d5d7`) per House Rule 16 (matching `archive/build-contracts-to-v6.8.8.14` pattern). Record proof in `GATE_S1.md`.

### 0.2 Fix Background `prime()` / `pinAtReady()` GPU Collisions (`src/utils/tai/qwenResponder.ts`, `scripts/locai-qwen-service.mjs`, `scripts/locai-qwen-worker.py`, `src/utils/tai/floor/turnFloor.ts`)
- **Live smoke root cause (Jan 2 `tai-mydxo6q4-y6f72t.json` + `.10` audit):**
  1. When a session opened from iPhone, `qwenResponder.ts:489` kicked off a 4,586-token `/prime` 1 second *after* Turn 0 had already started opening `LocAI Browser` and synthesizing Pocket TTS — saturating the M2 GPU for 32 seconds during Turn 0 because `prime()` only checked `inFlight` inside `qwenResponder`, ignoring active host-rule/errand turns and `turnFloor`!
  2. At worker startup, `locai-qwen-service.mjs` `pinAtReady()` and `qwenResponder.ts` `prime()` race each other (`409 prime-busy`).
- **First-class fix:**
  1. Gate every background `prime()` in `qwenResponder.ts` on **idle turn floor** (`!turnFloor()` — deferring/re-queuing until the active turn finishes, whether that turn is local, errand, host-rule, or cloud!) AND abort any background `prime()` immediately when *any* new turn begins (`beginTurnFloor`).
  2. Eliminate the `pinAtReady()` vs. browser `prime()` race cleanly so one authoritative prime runs with the exact live tools + Capability Card prefix, never returning `409 prime-busy` at boot.

### 0.3 Fix Gemma 4 E4B Worker Glue Bugs Before Fair Eval (`src/utils/tai/qwenResponder.ts`, `scripts/locai-qwen-worker.py`, `scripts/local-models.json`)
- **Verified bugs from audit:**
  1. **`topK: null` silently dropped:** In `qwenResponder.ts` `samplingFields()`, omitting `topK` when explicitly set to `null` lets `locai-qwen-worker.py` fall back to Gemma's default `64`. Send explicit `topK: null` over the wire and honor `topK is None` in `locai-qwen-worker.py` so disabling Top-K actually disables it!
  2. **Gemma image-token budget using Qwen math:** Update `image_tokens()` in `scripts/locai-qwen-worker.py` so Gemma 4 E4B uses profile-appropriate image token accounting instead of hardcoding Qwen3-VL's 32×32 patch sizing.
  3. **Model-agnostic `toolParser` & sampling check:** Verify `locai-qwen-worker.py` parses Gemma 4 E4B and Qwen 3.5 4B tool calls cleanly with zero leaked markup and zero empty-response crashes on valid tool calls. Add Python unit tests proving both fixes.

---

## Gate A: Core Unified Spine — Consolidate 26 Tools → 8 Coarse Domain Tools

### A1. Canonical 8-Domain-Tool Registry (`src/utils/tai/turn/tools.ts`, `src/utils/tai/turn/deepTools.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/host.ts`, `src/utils/tai/hostText.ts`)
- **Root cause:** Today Apple PCC is maxed at `25–26 / 26` tools (`~16 KB` ceiling), while Qwen 3.5 4B (`28/36 = 77.8%`) and Gemma 4 E4B (`27/36 = 75.0%`) both fail the exact same 8–9 `uses-her-tools` cases (`mac2`, `mac4`, `mac5`, `mac8`, `mh3`, `mh4`, `doc1`, `doc2`) because `on_this_mac` packs 11 unrelated kinds with 16 optional untyped string parameters — causing 4B models to omit `action` (`action: none`) or route timers to `open_app`!
- **First-class Spine design — replace the 26 granular tools & `on_this_mac` mega-tool with ONE clean, small-model-friendly set of 8 domain tools (offered identically across Local, PCC, and Paid seats, dynamically pruned only by live Abilities/consent switches so off-switches spend 0 tokens):**
  1. **`web`** (`action: enum ['search', 'calculate']`, `query?: string`, `expression?: string`) — web search for current/changeable facts (`LOOK_UP_RULE`), plus exact arithmetic (`calculate`) cleanly scoped by required `action` enum (or keep `calculate` as an ultra-tiny companion if cleaner for PCC/4B precision — document exact tool count & char budget in `GATE_S1.md`, targeting **≤10 tools total** and **<7,000 chars** on PCC!).
  2. **`calendar`** (`action: enum ['read', 'add_event']`, `from?`, `to?`, `title?`, `day?`, `time?`) — reads calendar range or drafts a new calendar event.
  3. **`reminders_timers`** (`action: enum ['set_timer', 'cancel_timer', 'time_left', 'add_reminder']`, `amount?`, `unit?: enum ['seconds','minutes','hours']`, `label?`, `title?`, `day?`, `time?`) — clean dedicated domain separating timers/reminders completely from `open_app` (directly eliminating Qwen's `mac4`/`mac5` `open_app` confusion and Gemma's empty responses!).
  4. **`mac_hands`** (`action: enum ['open_app', 'media', 'browser', 'read_window', 'type_text', 'press', 'shortcut', 'desktop_context']`, explicit `enum` fields for `media_action: ['play','pause','next','previous']`, `browser_action: ['open','search']`, `desktop_kind: ['finder','browser_tab','clipboard']`, plus targeted `app`, `target`, `what`, `what_is`, `text`, `control`, `shortcut`, `engine`, `browser`) — explicit enums for every action so small models can NEVER emit `action: none` on media/browser! Omit `read_window` when `screen === false` (mapping cleanly to `private_cloud_reads_window` behavior) and include `desktop_context` / `shortcut` only when enabled.
  5. **`memory`** (`action: enum ['remember', 'recall_past']`, `fact?`, `query?`, `label?`, `scope?: enum ['all','conversations','facts']`) — unifies saving a fact and searching past memories/conversations under one clean memory tool.
  6. **`errand`** (`request: string`) — our Session 6/7 unified stateful errand/booking tool (host deterministically routes waiting errand/booking answers vs. new errands; never mutated per turn so `toolsSame === true`!).
  7. **`vision`** (`action: enum ['look_camera', 'look_screen']`, `what?: string`) — offered only when Camera/Screen ability (and Paid sight toggle for paid brains) is on.
  8. **`files`** (`action: enum ['doc_read', 'doc_edit', 'doc_create', 'doc_export', 'locai_code']` — offered conditionally when a document is in play or `locai_code` is enabled, keeping `document`'s proven schema/aliases intact; plus `wait` as a minimal 0-arg hold tool so `"hold on"` still works cleanly).
  *(Note: keep `model_advice` / `governor_advice` strictly opt-in behind its existing off-by-default switch. Verify total serialized tool JSON on Apple PCC stays well under `10,000 / 16,384` chars — cutting PCC tool overhead by >40%!)*
- **Backward-compatible dispatch & history (`deepTools.ts`, `hostText.ts`, `TOOL_ACT`):**
  - Wire `runDeepTool` to dispatch every new domain tool through the **exact existing governed capability/dispatcher/consent/safety seams** (zero duplicate execution paths, zero weakened consent cards, zero changes to `commit-rules.mjs` or `actionTruth.ts` invariants).
  - Keep legacy tool name recognition in `TOOL_ACT` and `hostText.ts` read-only for old saved conversations, while all live turns emit and replay the clean consolidated domain tools.
  - Ensure **both** Qwen (`qwen3.5-4b`), Gemma (`gemma4-e4b`), Apple PCC, and Paid Cloud share this exact unified domain-tool list (retiring the legacy split between `'short'` vs. `'full'` tool lists so there is ONE canonical Spine!).

---

## Gate B: Auto-Generated Pinned Markdown-KV Capability Card (`declared.ts` → Warm Prefix)

### B1. Canonical Capability Card Builder (`src/utils/tai/capabilities/capabilityCard.ts`, `src/utils/tai/qwenPrompt.ts`, `src/utils/tai/qwenResponder.ts`, `src/utils/tai/persona.ts`)
- **Root cause:** Today `persona.ts`, `capabilityList.ts`, and `turn/tools.ts` (`TURN_TOOLS_RULE`, `W1_RULE_LINE`, `TOOLS_PERSONA_LINE`, `DESKTOP_RULE_LINE`, `LOOK_RULE_LINE`, `RECALL_RULE_LINE`, `LOCAI_CODE_RULE_LINE`) scatter redundant prose across ~2,700+ chars of system prompt — bloating prefill tokens and starving 4B attention without explicitly stating hard limits.
- **First-class Spine fix:**
  1. Build a pure generator `buildCapabilityCard(snapshot, opts)` in `src/utils/tai/capabilities/capabilityCard.ts` driven directly from `DECLARED_CAPABILITIES` (`declared.ts`) + live Abilities switches + active brain constraints.
  2. Format it as a crisp, **~150–250 token (~650–1,050 char) Markdown-KV Capability Card** with explicit `| limit:` boundaries, e.g.:
     ```markdown
     ## Capabilities (live)
     - web: search current facts, exact math | limit: answer general knowledge directly
     - calendar: read 90d, draft events (review card) | limit: never invent dates
     - reminders_timers: timers 5s–24h, one-time reminders | limit: repeating nudges coming in S2
     - mail: host-read recent/unread/search (headers only) | limit: no sending, no bodies
     - mac_hands: apps, media, browser, window read/type/press | limit: never passwords/cards/send/delete
     - memory: remember on ask, recall_past episodes | limit: never save unasked
     - errand: multi-step bookings/web tasks | limit: stops before payment/commit
     - vision: camera/screen on ask | limit: single frame, zero retention
     ```
     (Dynamically omitting or marking `OFF` any capability switched off in Abilities, and respecting `paidMaySee` boundaries for Paid brains!)
  3. Pin this static Capability Card cleanly inside the warm KV-cache prefix (`stableStart` in `qwenPrompt.ts` / `qwenResponder.ts`), trimming duplicated prose from `TURN_TOOLS_RULE` / `capabilityList.ts` so total pinned system + tools tokens **shrink measurably** while preserving 100% APC prefix-cache hit (`toolsSame === true`, `cachedPromptTokens === pinnedStart.tokens`)!
  4. Verify through a wire-boundary test that toggling an Ability switch updates the Capability Card cleanly and triggers one idle re-prime without leaking turn-varying text into the pinned prefix.

---

## Gate C: Narrow Tier 0 Strictly to 0 ms Deterministic Reflexes (Retire 3–5 s `commandFirst` Drag)

### C1. Zero-Millisecond Tier-0 Reflex Gate (`src/utils/tai/router/tier0Reflex.ts`, `src/utils/tai/brains/hybridBrain.ts`, `src/utils/tai/router/commandRead.ts`)
- **Live smoke root cause (Dec 30 – Jan 2):** `commandRead.ts` (`commandFirst`) sat in front of the deep brain on nearly every turn, burning **2.4–5.4 seconds** running AFM3 to guess `"open"` / `"add"` before failing over to the deep brain — causing sluggish Alexa cadence and hijacking nuanced prompts.
- **First-class Spine fix:**
  1. Build a clean, pure **Tier-0 Deterministic Reflex** module (`src/utils/tai/router/tier0Reflex.ts`, **0 ms, $0, 0 LLM calls**) handling **strictly unambiguous, zero-nuance reflexes**:
     - Playback/session transport reflexes: bare `"Stop"`, `"Pause"`, `"Resume"`, `"Next"` / `"Skip"`, `"Previous"` (strictly bare/polite single-intent media controls when Music/media is active or explicitly named — never hijacking sentences like `"Stop talking about X"` or `"Skip to the second option"`!).
     - `"Good morning, TIA"` (preserving v6.9's morning brief trigger).
     - Unambiguous single-step timer reflexes: `"Set a 5 minute timer"` / `"Set a 30 second timer for tea"` / `"Cancel my timer"` / `"How much time is left on my timer?"` (validated by existing `timerLength` / `timerRepeats` — anything repeating or ambiguous passes cleanly to the unified deep brain!).
  2. **Retire `commandFirst` (AFM3 pre-router) from the live default path:**
     - Set `LIVE_COMMAND_KINDS` default in `src/utils/tai/router/commandRead.ts` to `[]` (empty — so `commandReadNow()` returns `null` by default and **0 ms** is spent in AFM3 pre-guessing on live turns, with a one-time clean migration for existing prefs unless Ty explicitly re-enables legacy on-device command reading in Advanced).
     - Everything beyond Tier-0 reflexes flows straight to **ONE unified tool-calling brain** (Tier 1 Local / Tier 2 PCC / Paid) with the clean 8-domain-tool Spine!
     - Keep `commandRead.ts` intact for legacy opt-in / probe comparison, and record superseded default-on `commandFirst` tests honestly in `docs/TEST_DISPOSITION.md` (Rule 19).

### C2. Verification, Tests, Paperwork & Single CI Push
1. **Automated wire-boundary tests (registered in `src/utils/bench/suites.ts` & `docs/TEST_DISPOSITION.md`):**
   - `scripts/locai-qwen-worker-spine.test.mjs` (Python `unittest` harness): proves `topK: null` stays `None` (never defaulting back to `64` on Gemma), Gemma image token accounting differs cleanly from Qwen3-VL, and both Qwen & Gemma tool frames parse cleanly with zero leaked markup.
   - `tests/live-session/v691-s1-unified-spine.ts`: proves end-to-end at the wire seam:
     1. **Gate 0:** Background `prime()` defers while *any* turn (including host-rule/errand) is active on `turnFloor` and aborts cleanly on `beginTurnFloor` (zero Turn-0 GPU collision); `pinAtReady` and browser `prime()` do not collide (`0` `prime-busy`).
     2. **Gate A:** All 8 domain tools serialize cleanly under `<10,000` chars (`≤10` tools total on PCC), every action enum is strictly typed, `runDeepTool` dispatches `calendar`, `reminders_timers`, `mac_hands` (including `media`, `browser`, `open_app`, `read_window`, `type_text`, `desktop_context`), `memory`, `web` (`search` + `calculate`), `errand`, `vision`, and `files` through canonical governed capabilities + consent cards, and `toolsSame === true` holds across warm turns.
     3. **Gate B:** `buildCapabilityCard()` auto-generates a `≤250`-token Markdown-KV card from `declared.ts` + live Abilities switches with `| limit:` bounds, pinned inside `stableStart` with zero dynamic turn leakage, and drops/marks `OFF` capabilities when toggled off.
     4. **Gate C:** Tier-0 reflexes (`"Pause."`, `"Set a 5 minute timer."`, `"Good morning, TIA"`) execute in 0 ms with 0 LLM calls, while nuanced requests (`"Stop talking about that"`, `"Why does a kettle whistle?"`, `"Remind me every 30 minutes to stretch"`, `"Book parking..."`) bypass AFM3 `commandFirst` completely (`0 ms` pre-router lag) and go straight to the unified tool-calling brain.
2. **Paperwork:**
   - Write `docs/build-contract/v6.9.1/PLAN.md`, `SESSION_1.md`, `GATE_S1.md` (including measured before/after PCC tool count, serialized tool chars, and pinned system prompt tokens!).
   - Update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md` with a crisp **≤6-minute Mac + iPhone smoke** (verify zero Swift rebuild, test 0 ms Tier-0 timer/media reflex, test nuanced Mac command & web/memory turn going straight to the unified 8-tool brain with zero `commandFirst` lag, and verify `warmRead` no longer collides with Turn 0).
3. **Local pre-push checks:**
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node --test scripts/locai-qwen-worker-spine.test.mjs scripts/remote/*.test.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
4. **One single CI-triggering push** on your new `v6.9.1` branch. Wait for `sandbox-ci` green; fix if red; record the green run URL (`[skip ci]`). Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

# v6.8.8.13 Session 5 — Phone Paid-Brain Scope, `locai_code` (TIA Reads Her Own Codebase), `GPT-6.3 Astra`, `GPT-Live-1.2` & UI Polish (Stops Before Gate Z)

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/stoic-wright-a45yj5` at tip `0fd415b8` (Session 4 CI run `51676463817` green on `83b5e066`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.13/PLAN.md`, and `docs/build-contract/v6.8.8.13/GATE_S4.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
3. **ZERO SWIFT CHANGES in Session 5:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
4. **STOP BEFORE GATE Z:** Keep `package.json` at `6.8.8.12`. Do NOT bump the version, write `CLOSEOUT.md`, open a PR, merge to `main`, or dispatch `milestone-full-grid.yml`. Session 5 ends on one clean green CI push so Ty can run a final feature smoke before Gate Z closes `v6.8.8.13`.
5. Save this kickoff verbatim as `docs/build-contract/v6.8.8.13/SESSION_5.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.13/GATE_S5.md` (one row per item, DONE with file:line or NOT DONE with reason).
6. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests (including `tests/exact-models/v6884-integration-gaps.ts`) via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 5. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.

---

## Gate 0: Session 4 Owner Ruling — Phone-Scoped Paid Brain Selection

- **Ty's ruling (2026-12-24):** **Allow a paired phone to choose a paid brain for TIA even when the Mac is on a free brain — scoped strictly to phone-originated messages.**
- **Fix (`scripts/remote/tia-link.mjs`, `scripts/remote/link-rules.mjs`, `src/utils/tai/link/mindSide.ts`):**
  - When a paired phone sends `brain.pick` selecting a paid brain while the Mac is on a free brain (and Zero-egress is OFF, and the phone's daily spend cap has headroom), accept it as a **per-device phone override** rather than mutating the Mac's standing desktop brain choice.
  - Every paid turn from that phone remains governed by the Mac-enforced daily phone spend ceiling (`remoteDailySpendCapUsd`, holding `$0.25` per in-flight call as in Session 4), while turns spoken/typed on the Mac keep using the Mac's own chosen brain untouched.
  - Record this ruling in `GATE_S5.md` / `BUILD_STATE.md` and add a focused test in `scripts/remote/tia-link.test.mjs` proving: (a) phone selects paid brain when Mac is on free brain → phone turn uses paid brain under phone daily cap; (b) Mac's own standing brain stays free; (c) phone daily cap and Zero-egress still enforce fail-closed.

---

## Gate A: `locai_code` — TIA Reads Her Own Live Source Code (Read-Only, Opt-In)

Give TIA a clean, read-only, opt-in tool to inspect LocAI's live source tree mid-conversation with zero manual codepacks, backed directly by LocAI's existing prepared repository index (`scripts/heal/repoIndex.mjs` & launcher `/repo/index-search`, `/repo/index-summary`, `/repo/read` — zero new indexing engines, zero write/exec surface):

1. **Capabilities, Permissions & Privacy (`src/utils/tai/capabilities/declared.ts`, `src/utils/tai/sourcePolicy.ts`, `src/utils/tai/capabilities/controls.ts`, `src/components/TaiCapabilitiesView.tsx`):**
   - Declare a read-only capability **`locai.code.read`** (`title: "Read LocAI's source code"`, `residency: 'this-mac'`, `egress: null`, `effect: 'read'`, **OFF by default**, standing opt-in under **`Abilities › Permissions & Sources › Mac & Files`**).
   - Add **`locaiCode`** (`label: "LocAI's own source code"`) to **`PAID_SEEABLE`** in `src/utils/tai/sourcePolicy.ts` (default **OFF**), so the existing 3-part source row (`On` · `Ask first / On her own` · `Cloud may see`) governs `locai_code` identically to Documents and Desktop Bridge!
   - **Strict privacy wall (House Rule 1):**
     - Local brains (Qwen / Gemma) and Apple PCC can use `locai_code` whenever `locai.code.read` is ON.
     - Paid Cloud (Claude / Gemini) and Realtime cloud voices (Gemini Live 1, Grok Voice 3.0, GPT Live 1.2) are **ONLY** offered `locai_code` when BOTH `locai.code.read` AND `paidMaySee('locaiCode')` (`Cloud may see`) are ON — and `Zero-egress` still blocks all cloud calls as always.
     - Never expose `.env`, `.locai/`, `.git/`, `node_modules/`, or any path outside the launcher's existing read allowlist (`READ_DIRS` + `ROOT_FILES`).
2. **Tool Declaration & Execution (`src/utils/tai/turn/tools.ts`, `src/utils/tai/turn/deepTools.ts`, `src/utils/tai/host.ts`, `scripts/tai-native/realtime-tools.mjs`, `src/utils/tai/brains/realtimeTools.ts`):**
   - Declare `LOCAI_CODE_TOOL` (`name: 'locai_code'`, `TOOL_ACT: 'answer'`):
     - Parameters:
       - `action`: `'search' | 'outline' | 'read_range'`
       - `query` (for `search`): short symbol/keyword query
       - `path` (for `outline` / `read_range`): repo-relative file path (e.g. `src/utils/tai/host.ts`)
       - `from` / `to` (for `read_range`): 1-based line range (capped at max 160 lines per read so context stays lean)
     - Description clearly instructs TIA to use `search` or `outline` first, then `read_range` on exact line slices, and never guess file contents or line numbers.
   - Wire execution in `src/utils/tai/senses/locaiCode.ts` through `dispatchCapability({ id: 'locai.code.read', ... })` calling the launcher's existing read-only `/repo/index-search`, `/repo/index-summary`, and `/repo/read` routes (via `launcherBase.ts` so it works identically in Chrome AND headless `TIA Home`!).
   - Compact output cap (~`6,000` characters per call, matching `.12` Gate Z.0's compact `file:line: snippet` format, plus `outline` returning exports/symbols + line numbers).
   - Verify total tool count & chars stay comfortably inside `MAX_TOOLS = 24` / `MAX_TOOLS_CHARS = 16384` for Apple PCC.
   - Record compact non-PII telemetry on `route.deepTool` (`ran: 'locai_code'`, `outcome`, action & file count only — never file contents).
   - Add focused tests (`tests/live-session/v68813-s5-locai-code.ts`) proving: (a) off by default; (b) `search`, `outline`, `read_range` work read-only against allowlisted files and refuse `../` / `.env` / `.locai/`; (c) Paid Cloud & Realtime cannot see or invoke `locai_code` unless `paidMaySee('locaiCode')` is ON; (d) works inside headless `TIA Home`.

---

## Gate B: Wire `GPT-6.3 Astra` & `GPT-Live-1.2`

### B1. Wire `gpt-6.3-astra` (`GPT-6.3 Astra`) — Zero Integration Gaps
Wire **`gpt-6.3-astra`** cleanly through every LocAI registry with **zero integration gaps** (`tests/exact-models/v6884-integration-gaps.ts` must pass unmodified with `gpt-6.3-astra` NOT added to `src/data/integrationGrandfather.ts`):

#### Authoritative Verified Facts (OpenAI Platform Docs, read 2026-12-24)
- **ID:** `gpt-6.3-astra` · **Label:** `GPT-6.3 Astra` · **Released:** `2026-12-11` · **Lifecycle:** `active` · **Knowledge cutoff:** `2026-05-18`
- **Limits:** `contextWindow: 1_050_000`, `maxOutput: 128_000`, `outputLimit: { kind: 'tokens', value: 128_000 }`
- **Modalities:** Input `['text', 'image', 'audio']` → Output `['text']` (note: video is inspected via tool, not direct input modality)
- **Thinking & Controls:** `thinking: 'reasoning-effort'`, `efforts: ['low', 'medium', 'high', 'xhigh', 'max']`, `defaultEffort: 'medium'`, `params: { temperature: 'unsupported' }`
- **CRITICAL DIFFERENCES from `gpt-6.2-astra`:**
  - **NO `Pro` reasoning mode** (`reasoningModes`: standard only — NEVER send `reasoning.mode: "pro"` for `gpt-6.3-astra`!).
  - **NO `Ultrafast` tier** — supports standard + **`Fast`** (`service_tier: 'fast'`, `OPENAI_FAST`, 2× multiplier) only; NEVER send `service_tier: 'ultrafast'`.
  - Leave beta unpriced `persistent` mode out of standard chat/Hub requests.
- **Pricing (per 1M tokens):**
  - Standard (≤272K input): `input: 8`, `output: 40`, `cachedInput: 0.40`, `cacheWrite: 10` (30m)
  - Long-context (>272,000 input tokens): `input: 16`, `output: 60`, `cachedInput: 0.80`, `cacheWrite: 20`
  - `fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST }`
- **Tools:** `functionCalling: 'supported'`, `structuredOutput: 'supported'`, `hostedTools: ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch']`
- **Sources:** `https://developers.openai.com/api/docs/models/gpt-6.3-astra`, `https://developers.openai.com/api/docs/guides/latest-model`, `https://developers.openai.com/api/docs/models`, `https://openai.com/index/introducing-gpt-6-3-astra/`
- **Required Wiring:**
  - Add exact contract in `src/data/exactModelContracts.ts` (verify `OPENAI_PRICING`, `modelCapabilities.ts`, `priceChangeLog.ts`, `pricingProvenance.ts`, `hubRoster.ts`, `composerContract.ts`, and all 5 active surfaces — `interact`, `projects`, `roundtable`, `hub`, `squad` — pick it up with zero `contract-profile-disagree`).
  - Add wire test `tests/provider-wire/v68813-gpt-6-3-astra.ts` asserting effort levels, omitted `temperature`, omitted `reasoning.mode: "pro"`, `service_tier: "fast"` (never `"ultrafast"`), and long-context pricing above 272K.

### B2. Wire `GPT-Live-1.2` (`gpt-live-1.2`) Into TIA Alongside Gemini Live 1 & Grok Voice 3.0
Wire OpenAI's realtime voice/multimodal model **`gpt-live-1.2`** cleanly as a first-class cloud voice option in TIA, matching the exact architecture and safety boundaries of `xai-realtime` and `gemini-live-paid`:

#### Authoritative Verified Facts (OpenAI Platform Docs, read 2026-12-24)
- **Model ID:** `gpt-live-1.2` · **Released:** `2026-12-18` · **Endpoint:** `v1/live/sessions` (full-duplex audio/text over WebSocket, live camera/screen video over WebRTC)
- **Pricing (billed per minute of session time, per second — NOT per token):**
  - Active audio: **`$0.05/min`**
  - Active audio + video: **`$0.07/min`** (`+$0.02/min` only while video is shared)
  - Standby: **`$0.02/min`**
- **Controls:** `session.speech_eagerness`: `'low' | 'medium' | 'high'` (default `'medium'`); voice picker (OpenAI API voices, e.g. `alloy`, `ash`, `ballad`, `coral`, `echo`, `sage`, `shimmer`, `verse`, `marin`, `cedar` — check existing OpenAI voice constants or OpenAI docs cleanly); supports function calling / backend delegation to LocAI's tools.
- **Required Wiring:**
  1. **Launcher ephemeral session broker (`scripts/locai-openai-live-broker.mjs`, mounted in `scripts/locai-local-services.mjs` / `locai-tai-services.mjs`):**
     - Mints single-use ephemeral client secrets / session tokens against `https://api.openai.com/v1/live/sessions` (or client secret endpoint), **routing through `LocAI Vault.app`'s `openai` slot** when Vault holds the OpenAI key (so the OpenAI key never returns to Chrome!) and checking **Zero-egress** fail-closed before minting.
  2. **TIA Adapter & Brain Card (`src/utils/tai/openaiLiveAdapter.ts`, `src/utils/tai/modelConfig.ts`, `src/utils/tai/host.ts`, `src/utils/tai/sessionProtocol.ts`, `src/utils/tai/realtimeVoices.ts`, `src/utils/tai/brains/realtimeSpend.ts`, `src/utils/tai/link/composerContract.ts`):**
     - Add session mode `'openai-live'` and card `'openai-live'` (`GPT Live`, residency `'OpenAI cloud'`, egress `'Your voice is sent to OpenAI'`, model `'gpt-live-1.2'`, section `'openaiLive'` with `speech_eagerness` selector).
     - Governed by the exact same model-agnostic switches (`Cloud voice sessions`, `Tools in cloud voice sessions`, `Zero-egress`, and `What cloud brains may see` — including `locai_code` when `paidMaySee('locaiCode')` is ON and camera snapshots when `paidMaySee('look')` is ON).
     - Meter session time accurately at `$0.05/min` audio (`$0.07/min` when video active) onto the top-bar spend chip and Global Ledger, and stop immediately if Zero-egress is switched ON mid-session (`endCloudVoiceOnZeroEgress`).
     - Export `openaiLive` brain settings cleanly in Session 4's `composerContract.ts` (`D64` sync for `.14`'s phone app!).
  3. **Wire & integration tests (`tests/provider-wire/v68813-s5-gpt-live.ts`):** Test ephemeral token minting through Vault + Zero-egress refusal, `session.speech_eagerness` wire payload, per-minute billing math, tool delegation through `runRealtimeTool`, and `composerContract.ts` inclusion.

---

## Gate C: Five Locked UI Polish Items (Zero Design-Lint Allowlist Additions)

### C1. Fix `TIA › System & Remote` Stranded Card Layout (S3 Smoke Catch)
- **Observed (`image_1d463d.png`):** On `System & Remote`, `Keep going when LocAI is closed` (`TaiHomeCard`) and `Keys in your Mac's Keychain` (`VaultKeysCard`) sit stranded far down the page beneath a giant empty void left by the short `Vision` card next to the tall `Remote access` card.
- **Fix:** Inspect how `System & Remote` (`TaiAppHost.tsx` / `NativeCapabilitiesLab.tsx` / `TaiWorkspaceFrame.tsx` / `styles/98-v68811-tia-pages.css`) arranges `Vision`, `Keep going when LocAI is closed`, `Keys in your Mac's Keychain`, `Remote access`, and `Senses & permissions`. Stack the compact left-column cards (`Keep going when LocAI is closed`, `Keys in your Mac's Keychain`, `Vision` / readiness) together cleanly beside `Remote access` (or in a balanced 2-column vertical flex/grid layout where columns flow independently) so there is zero wasted vertical void on ultrawide or laptop screens.

### C2. Fold `Apple Intelligence` Under `More brains` in TIA's Side Rail
- In `src/components/tai/TaiConversation.tsx:569`, change `MORE_BRAINS` from `new Set(['macgpt'])` to `new Set(['apple-intelligence', 'macgpt'])`.
- Confirm existing `pickedInMore` behavior stays intact: when `Apple Intelligence` is currently selected, the fold stays open so the active card is never hidden; otherwise `Apple Intelligence` and `MacGPT` sit cleanly behind the `More brains` pill (keeping the daily rail crisp: Local/PCC hybrid, Apple + Paid Cloud, Grok Realtime, Gemini Live Free/Paid, GPT Live). Update affected rail-order tests cleanly under Rule 19.

### C3. Remove Redundant `"Companion"` Title Text From TIA's Stage Header Row
- In `src/components/TestLabShell.tsx` (and `LocalSurfaceHeader.tsx` if needed), omit the visible `"Companion"` heading text when `companion === true` (keeping `aria-label="Companion"` on `<section className="test-lab">` for accessibility and keeping `<TestLabGreeting anchored />` centered cleanly). All other TIA pages (`Today`, `Activity`, `Memory`, `Abilities`, `Voice`, `System & Remote`, `Desk Lab`, `Check-up`) keep their visible page titles unchanged.

### C4. Mini-TIA Header-Row Seating (`src/components/tai/useTaiDock.ts`)
- **Cause:** Line 37 of `src/components/tai/useTaiDock.ts` lists `.studio-pagehead` and `.tai-workspace-tools` as whole-element hard obstacles in `TAI_HARD`, which turns the entire full-width header strip (even 1,200+ px of empty horizontal void on the right side of page headers and Test Bench's `.bench-head`) into a forbidden wall that shoves Mini-TIA down onto page content.
- **Fix:** Replace whole-strip selectors (`.studio-pagehead`, `.tai-workspace-tools`, `.bench-head`) in `TAI_HARD` with their actual visible non-empty child title/control elements (e.g., `.studio-pagehead > *`, `.tai-workspace-tools > *`, `.bench-head > *`, ignoring empty spacer nodes), so Mini-TIA still NEVER covers any title text, greeting, tab, or button — while gaining full freedom to seat neatly in the open empty area of a page's header row! Add a unit/layout test in `tests/mounted-ui/` proving Mini-TIA can seat in the empty right half of a wide `.studio-pagehead` while avoiding its title and action buttons.

### C5. Auto-Cycle Already-Integrated Models Off `New Models` (`src/utils/modelIntake.ts`, `src/components/NewModelsSpace.tsx`)
- **Cause:** `RECENTLY_ADDED` (`Claude Fable 5.2`, `GPT-6.1 Terra`, `Gemini 4 Carbon`, `Gemini 4 Hydrogen`) permanently renders 4 already-wired stage-4 cards on the `New Models` page forever.
- **Fix:** In `NewModelsSpace.tsx`, automatically cycle any `RECENTLY_ADDED` entry whose live `intakeStage(m) >= 4` (fully wired with zero integration gaps) out of the active visible `Recently added` grid — if all entries are stage 4, hide the open grid cleanly (or fold completed entries under a compact collapsed `Disclosure` like `"Wired in recently (N)"`), so `New Models` only displays models that still genuinely need intake work. Add a mounted-UI test.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node scripts/run-bundled-test.mjs tests/exact-models/v6884-integration-gaps.ts` (must pass unmodified with zero gaps for `gpt-6.3-astra`)
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/tia-link.test.mjs`.
3. Write `docs/build-contract/v6.8.8.13/GATE_S5.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` noting **zero Swift changed / no Mac app rebuild** plus a concise **≤12-minute final feature smoke before Gate Z**:
   - Turn on `Read LocAI's source code` (and `Cloud may see` if testing on Claude 5.6) in `Abilities › Permissions & Sources`, ask TIA *"Look up where `paidBudget` is defined in your own code and tell me what it does"* → confirm `locai_code` returns real file/line facts with zero codepack!
   - Confirm `GPT-6.3 Astra` selectable across Interact, Projects, Roundtable, Hub, Squad (no Pro mode, no Ultrafast, Fast 2× only).
   - Confirm `GPT Live` (`gpt-live-1.2`) card appears in TIA's rail with `speech_eagerness` and voice controls (optional 15-second live voice smoke).
   - Visual glance at all 5 UI polish items: `System & Remote` clean card grid, `Apple Intelligence` tucked under `More brains`, no `"Companion"` text on stage header, Mini-TIA seating cleanly in wide header space, and `New Models` free of already-wired `RECENTLY_ADDED` clutter.
4. Make **one single CI-triggering push** on `claude/stoic-wright-a45yj5`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`).

Target total time from start to final push: 1hr - 1.5hrs (goal, not a requirement. No trimming scope.)

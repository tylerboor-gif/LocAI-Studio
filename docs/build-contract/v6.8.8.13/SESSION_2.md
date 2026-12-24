# v6.8.8.13 Session 2 — Session 1 Follow-Ups (`xai-mgmt` Vault Slot), Retire Compare Space, Surface Parity & Trust Gap Fixes

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/stoic-wright-a45yj5` at tip `d8dc40e0` (Session 1 CI run `51625025894` green; Ty's real-Mac `npm run tai:native-check` PASSED with `LocAI Local Code Signing` across all 5 apps including `LocAI Vault.app`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.13/PLAN.md`, and `docs/build-contract/v6.8.8.13/GATE_S1.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
3. Save this kickoff verbatim as `docs/build-contract/v6.8.8.13/SESSION_2.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.13/GATE_S2.md` (one row per item, DONE with file:line or NOT DONE with reason).
4. **Swift boundary (strict):**
   - The **ONLY** Swift file allowed to change in this session is `scripts/tai-native/Vault/VaultRules.swift` (one line adding the isolated `xai-mgmt` provider slot for `management-api.x.ai`).
   - Do **NOT** touch any file under `Senses/`, `Voice/`, `Browser/`, `Shape/`, `Shared/`, or `scripts/tai-native/build.mjs` so ONLY `LocAI Vault.app` (zero TCC permissions, ~4 s build) rebuilds and zero macOS permissions are disturbed.
5. **Operating & CI rules:**
   - **Parallelize code + Sonnet tests** across gates (Gate 0 → Gate A → Gate B → Gate C).
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node scripts/tai-native/vault-sim.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 2. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Keep `package.json` at `6.8.8.12`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Session 1 Follow-Ups & Owner Rulings

### 0.1 Add Dedicated `xai-mgmt` Slot to LocAI Vault (`VaultRules.swift` + `vault-rules.mjs`)
- **Why:** xAI's account page (balance / API keys) uses a **separate management key** at `management-api.x.ai`.
- **Fix (Rule 22 parity):** Do **NOT** add `management-api.x.ai` to `xai`'s host list (keep inference and management keys strictly separated). Add a dedicated provider slot **`xai-mgmt`**:
  - `hosts: ['management-api.x.ai']`, `header: 'Authorization'`, `scheme: 'Bearer '`
  - Update both `scripts/tai-native/Vault/VaultRules.swift` and `scripts/tai-native/vault-rules.mjs` (plus `vault-sim.mjs` / `vault.test.mjs`) to prove `xai-mgmt` allows `https://management-api.x.ai/...`, refuses `api.x.ai`, and `xai` still refuses `management-api.x.ai`.
- **Tiny preflight label fix:** Fix `scripts/native-preflight.mjs:3` so `"Native components ready"` prints `LocAI Vault` instead of raw `vault`.

### 0.2 Automations + Owner Rulings from Session 1 AAR
- **Automations `allowCloud === false`:** When an automation has `"allow cloud"` off (or Zero-egress is on), refuse opening external web pages (`mac.browser.open` / browser URL open) too, matching Gate 0.3. Add a focused unit test.
- **TIA Claude default → `Claude Sonnet 5.6`:** Flip `PAID_DEFAULT_OF.anthropic` in `src/utils/tai/brains/paidChoice.ts` from `'claude-sonnet-5-5'` to `'claude-sonnet-5-6'` (same `$2/$10` price, 1M context, always-on adaptive thinking; update any tests pinned to `claude-sonnet-5-5` under Rule 19).
- **Record Ty's rulings in `BUILD_STATE.md` / `GATE_S2.md`:**
  - Grok 4.7 under Hard Stop keeps the honest `$3.00` worst-case hold (`$4.40` >200K).
  - `repository-modernization.yml` stays blocked in Test Bench › GitHub Actions.
  - `Compare` space is permanently retired (Gate A below).

---

## Gate A: Retire the Obsolete `Compare` Space Cleanly

Ty has officially retired **Compare** (Roundtable already replaces multi-model chat, and Compare is a dead parity/Sora sink). Follow the exact same retirement pattern already used for `forge` and `comfy` — **without breaking Roundtable or losing Roundtable's stored conversations**:

1. **Navigation & Top Bar (`src/spaces.ts`, `src/nav.ts`, `src/globalNavigation.ts`, `src/components/StudioTopBar.tsx`, `src/App.tsx`):**
   - Remove `'compare'` from `SPACE_ORDER` (`src/spaces.ts`) and from `GLOBAL_DESTINATIONS` (`src/globalNavigation.ts`).
   - Mark `SPACES.compare.retired = true` (mirroring `forge` and `comfy`) and remove Compare routes from `INTENT_ROUTE` in `src/nav.ts` (note: keep `roundtable` intent routing straight to `{ page: 'roundtable' }` under `roundtable`, NOT `compare`!).
   - In `canonicalNavigation()` (`src/globalNavigation.ts`) and `App.tsx` route restoration, redirect any saved `'compare'` or `'compare-account'` route cleanly to `'roundtable'` (`space: 'roundtable'`).
   - **CRITICAL PRESERVATION:** Roundtable's saved sessions currently use `loadProjects('compare')` / `chatproj:compare` and `page === 'roundtable-account'` renders `CompareAccountPage` (`App.tsx:3943`). Do **NOT** delete or break Roundtable's storage key (`chatproj:compare`) or `roundtable-account`! Keep `CompareAccountPage` (or rename/keep its export) strictly for `roundtable-account` if needed, and stop mounting the dead `ComparePage` and `CompareVideoPage` (and remove `runCompareVideo` / retired Sora compare polling from `App.tsx`).
2. **Registries & Parity Checks (`src/utils/modelIntegration.ts`, `tests/exact-models/v6884-integration-gaps.ts`, `src/utils/hubRoster.ts`, `src/components/NewModelsSpace.tsx`):**
   - Update active chat/model surface parity lists from 6 surfaces → **5 active surfaces** (`interact`, `projects`, `roundtable`, `hub`, `squad`) — removing `'compare'` cleanly rather than grandfathering it.
   - Update affected mounted-UI / navigation / surface-parity tests cleanly under Rule 19 (log every touched test in `docs/TEST_DISPOSITION.md`).

---

## Gate B: Unified Surface Request-Option Parity (Audit Gaps #1 & #8)

Fix the root cause of Opus 5.6 / GPT-6.2 Sol / other models behaving differently across **Interact**, **Projects**, and **Roundtable**:

1. **Single Shared Surface Option Builder (`src/utils/modelRequestOptions.ts` or extending `resolveProductionRequest` / `modelCapabilities.ts`):**
   - Audit every place where **Interact** (`useInteractConversation.ts`, `useChatSession.ts`, `Chat.tsx`), **Projects** (`ProjectWorkspace.tsx`, `App.tsx` provider senders), and **Roundtable** (`RoundtableWorkspace.tsx`) translate UI state (effort/thinking level, thinking mode, temperature, Fast mode, hosted tools) into provider wire options (`anthropic.ts`, `api.ts`, `openai.ts`, `geminiInteractionsEngine.ts`, etc.).
   - **Fix every dropped switch found by the `.12` gap audit:**
     - **Projects:** Stop dropping `effort` / `reasoningEffort` for Anthropic (Opus 5.6 / Sonnet 5.6) and other reasoning models; stop dropping Claude's `urlContext` (`Read a page`), `codeInterpreter`, `computerUse`, and `browserUse` switches; stop dropping OpenAI `computerUse`, `hostedShell`, and `skills` switches when visible/enabled.
     - **Interact:** Stop dropping Claude's `toolSearch` switch and OpenAI's `editFiles`, `toolSearch`, `hostedShell`, and `skills` switches when visible/enabled.
     - **Roundtable:** Verify all visible effort/tool switches serialize cleanly (preserve deliberate documented exclusions such as no computer/browser use in Hub/Roundtable, with their existing documented reasons).
2. **Fix OpenAI Image Generation "Off" Choice (Gap #8):**
   - In the Interact/Projects OpenAI composer image-generation tool control, add an explicit **Off** choice (default off unless enabled) so the OpenAI `image_generation` tool is never silently attached when image generation is turned off.
3. **Permanent CI Parity Test (`tests/surface-parity/v68813-s2-visible-switches-sent.ts`):**
   - Add a permanent test proving that for flagship models (`claude-opus-5-6`, `claude-sonnet-5-6`, `gpt-6.2-sol`, `gemini-4-argon`, `grok-4.7`), every visible effort/thinking/tool switch enabled on Interact and Projects actually reaches the serialized provider request body at the engine seam (House Rule 22).

---

## Gate C: Trust, Spend, Claude Output/Caching & UX Gaps (Audit Gaps #2, #3, #4, #5, #7, #9, #10)

### C1. Gallery Delete & Wipe Resurrection Fix (Gap #2)
- **Cause:** Deleting individual Gallery items or clicking **Wipe** clears IndexedDB (`idb.ts`), but startup migration from the legacy `grok_studio_history` `localStorage` list copies those deleted items right back into Gallery on reload.
- **Fix:** Inspect `src/pages/Gallery.tsx`, `src/utils/idb.ts`, and `src/hooks/useStorage.ts`:
  - When a user deletes an item or wipes the Gallery, remove matching entries from `grok_studio_history` (and/or persist a durable migration-complete/tombstone flag in IDB + `localStorage` so legacy history migration runs **once** and never resurrects deleted or wiped items after reload).
  - Also fix Download and View Full on saved Gallery notes if broken (small item from the button test).
  - Add a regression test proving deleted and wiped Gallery items stay gone across a simulated reload with legacy `grok_studio_history` populated.

### C2. Honest Spend Ledger on Stop in Interact & Roundtable (Gap #3)
- **Cause:** Pressing **Stop** mid-stream in Interact (`useInteractConversation.ts` / `useChatSession.ts`) or Roundtable (`RoundtableWorkspace.tsx`) cancels the request after bytes already left the Mac, yet logs `$0.00` / writes no ledger entry (whereas Hub already settles honestly).
- **Fix:** Whenever a dispatched Interact or Roundtable request is aborted by the user (or fails after dispatch):
  - If the provider already emitted usage counts before abort, record actual spend; otherwise record an honest **`unresolved` / `aborted`** spend entry (matching `inferenceBroker.ts` / Hub's `unresolved` convention) and surface that truthfully in the turn/session readout instead of `$0.00`.
  - Add unit tests for both Interact and Roundtable abort settlement.

### C3. Claude `max_tokens` Cap, Truncation Notice & Default Prompt Caching (Gaps #4 & #7)
- **Raise Claude `max_tokens` default & show `max_tokens` truncation notice (Gap #4):**
  - **Cause:** Thinking tokens count toward Anthropic's required `max_tokens`. Sending a legacy `8,192` default in Interact/Projects/Roundtable cuts off Opus 5.6 / Sonnet 5.6 mid-sentence when thinking eats 5K–6K tokens, and Interact hides `stop_reason: 'max_tokens'`.
  - **Fix:** Update `resolveProductionRequest` / Claude surface defaults (for streaming Interact, Projects, and Roundtable) to use an effort-aware cap instead of `8,192` — e.g. **`16,384`** at `low`/`medium`, **`32,768`** at `high`, and **`64,000`** at `xhigh`/`max` (matching Anthropic's official Opus/Sonnet 5.6 guidance, always clamped to `contract.maxOutput`, and respecting any explicit user-chosen cap in TIA). Keep Hard Stop budget math honest against the actual `max_tokens` sent.
  - Whenever `anthropic.ts` finishes with `stop_reason === 'max_tokens'` (whether partial text or zero text), emit a clear, unmistakable UI notice in Interact, Projects, and Roundtable (*"Stopped at the N-token output limit (thinking included). Raise output limit, lower Effort, or say 'Continue'."*) instead of ending silently mid-sentence.
- **Enable Claude Automatic Prompt Caching by Default Outside the Hub (Gap #7):**
  - **Cause:** Ongoing Claude chats in Interact, Projects, and Roundtable resent full conversation history at 100% base input price unless the user hunted down a hidden Optimization toggle.
  - **Fix:** Per Anthropic's official Messages API docs (`cache_control: { type: 'ephemeral' }` at top-level or explicit breakpoint — 5m TTL, 1.25× write / 0.1× read, breaks even on Turn 2), enable Claude prompt caching **ON by default** for multi-turn Claude chats in Interact, Projects, and Roundtable (keeping any existing explicit opt-out switch functional if someone wants it off), and verify `cache_creation_input_tokens` / `cache_read_input_tokens` are priced accurately in the ledger.
  - Add wire tests proving multi-turn Interact/Projects Claude requests send `cache_control` by default, use the raised effort-aware `max_tokens`, and surface `stop_reason: 'max_tokens'` visibly.

### C4. Interact Archived Chats Viewer & Restore (Gap #5)
- **Cause:** Archiving a conversation in Interact marks it archived in `conversationStore.ts`, hiding it from the sidebar with no UI to view or restore it.
- **Fix:** Add a clean, quiet **Archived (N)** filter/toggle in the Interact conversation sidebar (`ConversationSidebar` / `Chat.tsx`, following `docs/DESIGN_RULES.md`) that lets Ty view archived conversations read-only, **Unarchive / Restore** them to the active list, or **Delete** them permanently. Add a mounted-UI test.

### C5. Top-Bar Overlap at 1440/1920px (#9) & Hub "Set It Up By Hand" Text Carry (#10)
- **Top-bar overlap (`StudioTopBar.tsx` + topbar CSS):** Retiring Compare frees a full destination chip; also verify `.topbar-search-region` / `.studio-dests` never overlap or cover destination tabs at `1440px` and `1920px` viewports (use flex/grid spacing or graceful shrinking instead of absolute-centered overlap over tabs). Add a layout regression check.
- **Hub "Set it up by hand" prompt carry (`HubWorkspace.tsx` / `HubNewJob.tsx`):** When Ty has typed text in Mission Control's Quick box and clicks **"Set it up by hand"**, carry that draft text cleanly into the manual New Job goal box instead of wiping it. Add a test.
- **Bonus tiny cleanup:** Ensure **"Log out"** clears all stored browser provider keys (not only the xAI cookie), or label it clearly if per-provider.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record all Rule 19 updates (including Compare retirement test updates) in `docs/TEST_DISPOSITION.md`.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node scripts/tai-native/vault-sim.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
3. Write `docs/build-contract/v6.8.8.13/GATE_S2.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` with:
   - Note at top that **ONLY `LocAI Vault.app`** rebuilds (~4 s, zero TCC permissions; `Voice`/`Senses`/`Browser`/`Shape` stay untouched) — run `npm run tai:native-check` or restart launcher.
   - Concise **≤10-minute Mac smoke**: Confirm Compare tab is gone (no broken routes), archive & restore a chat in Interact, delete a test Gallery item and reload to verify it stays gone, send a 2-turn Claude Sonnet 5.6 / Opus 5.6 chat in Interact and confirm cache read + raised `max_tokens`, click Stop mid-stream and check honest spend readout, and type in Hub Quick box → click *"Set it up by hand"* to verify text carries over.
4. Make **one single CI-triggering push** on `claude/stoic-wright-a45yj5`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`).

Two additional notes: 
1. a paperwork push happened to the branch after this kickoff was written, so the commit may not match exactly. Please incorporate. 
2. Target total time from start to final push: 1 hour (goal, not a requirement).

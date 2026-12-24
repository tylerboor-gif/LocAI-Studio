# v6.8.8.12 Gate Z.0 + Gate Z Closeout — Wire `Claude Opus 5.6` & `Claude Sonnet 5.6`, Surgical Hub Burn/Blocker Fixes, and Release Closeout

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/friendly-clarke-zbn6z5` at tip `6cb878fd3` (Session 3 CI run `51437073961` green).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, [`docs/build-contract/v6.8.8.11/CLOSEOUT.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.12/docs/build-contract/v6.8.8.11/CLOSEOUT.md) (exact Gate Z closeout pattern), and `docs/build-contract/v6.8.8.12/GATE_S3.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
   - **Zero Swift changes** in this session (do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`). Native app versions stay unchanged.
3. Save this kickoff as `docs/build-contract/v6.8.8.12/SESSION_Z.md` (`[skip ci]`). Your closeout report is `docs/build-contract/v6.8.8.12/CLOSEOUT.md`.
4. **Execution & CI rules:**
   - **Parallelize code + Sonnet tests:** As soon as Gate Z.0.1 lands, spawn Sonnet sub-agents for its tests while you code Gate Z.0.2.
   - **No 500-file container test sweeps:** Locally run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and the new + directly touched tests (including `tests/exact-models/v6884-integration-gaps.ts`) via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate Z.0 with `[skip ci]`. Omit `[skip ci]` ONLY on the final Gate Z closeout push (version bumped to `6.8.8.12`, all docs/reports complete, zero uncovered files). Wait for CI green, record the run link if needed (`[skip ci]`), and open the Draft/Ready Pull Request into `main` — **do NOT merge and do NOT dispatch the milestone grid** (Ty handles both).
   - **Design lint:** Zero new entries in `scripts/design-rules-allowlist.json`.

---

## Gate Z.0.1: Wire `claude-opus-5-6` & `claude-sonnet-5-6` (Zero Integration Gaps)

Wire both **`claude-opus-5-6`** (`Claude Opus 5.6`) and **`claude-sonnet-5-6`** (`Claude Sonnet 5.6`) cleanly through every LocAI registry with **zero integration gaps** (`tests/exact-models/v6884-integration-gaps.ts` must pass with **neither** model added to `src/data/integrationGrandfather.ts` and without modifying `v6884-integration-gaps.ts`).

### Authoritative Verified Facts (Anthropic Platform Docs, read 2026-12-23)
1. **`claude-opus-5-6` (`Claude Opus 5.6`)**
   - **ID:** `claude-opus-5-6` (fixed ID, no date suffix, no alias) · **Released:** `2026-12-21` · **Retirement:** `not before 2027-12-21` · **Lifecycle:** `active`
   - **Limits:** `contextWindow: 1_000_000`, `maxOutput: 128_000`
   - **Pricing (per 1M tokens):** `input: 4`, `output: 20`, `cachedInput: 0.20`, `cacheWrite: 5` (5m), `cacheWrite1h: 8` (1h)
   - **Modes:** `batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] }`; `fastMode: { status: 'unsupported', reason: 'Fast mode for Claude Opus 5.6 is Google Cloud only right now, not on the native Claude API.' }` (must NOT offer or send `speed: 'fast'`)
   - **Thinking & Controls:** Adaptive thinking **always on** (cannot disable; rejects `thinking.type: "disabled"`, `"between_tools"`, and manual `budget_tokens`); `efforts: ['low', 'medium', 'high', 'xhigh', 'max']`, `defaultEffort: 'medium'`; `temperature: 'unsupported'` (omit `temperature`, `top_p`, `top_k`)
   - **Modalities & Tools:** Input `text`, `image` → Output `text`; `functionCalling: 'supported'`, `structuredOutput: 'supported'`, hosted tools matching Anthropic's Messages API (`webSearch`, `urlContext`, `codeInterpreter`, `toolSearch`, `computerUse`, `mcp` — note `computer_toolset_20260801` only, rejects `computer_20251124`)
   - **Restrictions:** Thinking always on; omit sampling parameters; `tool_choice` `auto` or `none` only; no prefill; 30-day data retention required unless organization is ZDR-eligible; thinking summaries arrive after reasoning ends; thinking blocks do not carry over across models.
   - **Sources:** `https://platform.claude.com/docs/en/models/opus-5-6/overview`, `https://platform.claude.com/docs/en/models/opus-5-6/migration-guide`, `https://platform.claude.com/docs/en/about-claude/pricing`, `https://platform.claude.com/docs/en/build-with-claude/effort`, `https://platform.claude.com/docs/en/build-with-claude/fast-mode`

2. **`claude-sonnet-5-6` (`Claude Sonnet 5.6`)**
   - **ID:** `claude-sonnet-5-6` (fixed ID, no date suffix, no alias) · **Released:** `2026-12-21` · **Retirement:** `not before 2027-12-21` · **Lifecycle:** `active`
   - **Limits:** `contextWindow: 1_000_000`, `maxOutput: 128_000`
   - **Pricing (per 1M tokens):** `input: 2`, `output: 10`, `cachedInput: 0.10`, `cacheWrite: 2.50` (5m), `cacheWrite1h: 4` (1h)
   - **Modes:** `batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] }`; `fastMode: { status: 'unsupported', reason: 'Claude Sonnet 5.6 does not offer Fast mode on the Claude API.' }` (must NOT offer or send `speed: 'fast'`)
   - **Thinking & Controls:** Adaptive thinking **always on** (cannot disable — **CRITICAL difference from Sonnet 5.5:** rejects `thinking.type: "disabled"`, `"between_tools"`, and manual `budget_tokens`); `efforts: ['low', 'medium', 'high', 'xhigh', 'max']`, `defaultEffort: 'medium'`; `temperature: 'unsupported'` (omit `temperature`, `top_p`, `top_k`)
   - **Modalities & Tools:** Input `text`, `image` → Output `text`; `functionCalling: 'supported'`, `structuredOutput: 'supported'`, hosted tools matching Anthropic's Messages API (`webSearch`, `urlContext`, `codeInterpreter`, `toolSearch`, `computerUse`, `mcp`)
   - **Restrictions:** Thinking always on; omit sampling parameters; `tool_choice` `auto` or `none` only; no prefill; thinking summaries arrive after reasoning ends; thinking blocks carry over only to `claude-opus-5-6`.
   - **Sources:** `https://platform.claude.com/docs/en/models/sonnet-5-6/overview`, `https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide`, `https://platform.claude.com/docs/en/about-claude/pricing`, `https://platform.claude.com/docs/en/build-with-claude/effort`, `https://platform.claude.com/docs/en/build-with-claude/fast-mode`

### Required Wiring & Verification
- Add both exact contracts in `src/data/exactModelContracts.ts` (and verify `paidChoice.ts` / TIA Paid Cloud picks them up automatically from `contractsOf('anthropic')`).
- Add per-model documented rules (`effortFor`, `thinkingFor`, `temperatureFor`) in `src/utils/modelCapabilities.ts` (never family/fallthrough).
- Add both to `CLAUDE_PRICING`, `CLAUDE_EXACT_CACHE_RATES`, `FALLBACK_CLAUDE_CHAT`, and any name lists in `src/utils/anthropic.ts`. Verify `anthropic.ts` **never** sends `thinking.type: "between_tools"`, `thinking.type: "disabled"`, `temperature`, or `speed: "fast"` for either `claude-opus-5-6` or `claude-sonnet-5-6`, and DOES send `thinking: { type: 'adaptive', display: 'summarized' }` + `output_config: { effort }`.
- Add `PRICE_SOURCES` entries in `src/utils/pricingProvenance.ts` and matching standard rows in `src/data/priceChangeLog.ts` (ensure `price-restated-mismatch` cannot trigger).
- Confirm selectability across all 6 surfaces (`interact`, `projects`, `roundtable`, `hub`, `squad`, `compare`) via `hubRoster.ts` / `incumbentProfiles.ts` / `modelProfile.ts` with zero `contract-profile-disagree`.
- Add request-shape wire tests (`tests/exact-models/claude-opus-5-6-contract.ts` and `tests/exact-models/claude-sonnet-5-6-contract.ts`), register both in `REQUEST_SHAPE_TESTS` (`src/utils/modelIntegration.ts`) and `src/utils/bench/suites.ts`, and verify `node scripts/run-bundled-test.mjs tests/exact-models/v6884-integration-gaps.ts` passes cleanly with zero gaps for both IDs.

---

## Gate Z.0.2: Five Surgical Hub Burn & Blocker Fixes (From Ty's `job_my0piuiv_dl2p` Diagnostics)

Do NOT rewrite the Hub harness (a full overhaul is planned post-v6.9). Apply only these five targeted, surgical fixes proven directly by Ty's `job_my0piuiv_dl2p` diagnostics:

1. **Compact `workspace_search` results (`scripts/heal/tools.mjs` / `src/utils/hub.ts`):**
   - **Cause:** `workspace_search` returned 28–43 KB walls (truncated at 24 KB ≈ 6K tokens per call), inflating `gemini-4-neon` context to `203,919` tokens in minutes and blowing `$8.41` across 132 calls.
   - **Fix:** Cap `workspace_search` output cleanly (~`6,000` characters / bounded compact `file:line: snippet` hits with total match count + narrowing hint) so searches stop flooding worker context windows.
2. **Realistic mid-loop tool-continuation reservations (`src/utils/geminiInteractionsEngine.ts`, `src/utils/billingEnvelope.ts`, `src/utils/hub.ts`):**
   - **Cause:** Routine `gemini-4-neon` tool-continuation calls that settled for `$0.06`–`$0.10` reserved **`$1.80`–`$2.48`** up front (25× real cost) because every mid-loop call reserved full `65,536` max output tokens (`$0.98` output reserve alone) + 0% cache hit — hard-blocking Task 4 when `$1.59` still remained.
   - **Fix:** Use a realistic bounded output cap on intermediate tool-calling steps (or reserve against the task/step's actual requested output cap rather than blindly multiplying the model's entire 65K–128K hardware ceiling on every mid-loop tool call), while keeping hard settlement and job ceiling enforcement 100% honest and fail-closed.
3. **Consolidate Lead model-integration plans (`src/utils/modelIntake.ts` `integrationJob` / `hubBrief.ts`):**
   - **Cause:** The Lead split a single-model intake into 6 sequential tasks (causing 4 cold-start cache resets and `$1.98` spent on a read-only mapping task whose files the Implementer immediately re-read from scratch).
   - **Fix:** Guide `integrationJob` briefs so a single-model integration plans as **1 consolidated Implementer task** (all registry edits + request-shape test in one warm-cache session) plus at most 1 lightweight diff/gap check, rather than splitting one model into 5–6 cold-start tasks.
4. **Fix `xai/grok-4.7` false `"Pricing is unknown"` pre-dispatch block (`src/utils/api.ts`, `src/utils/billingEnvelope.ts`):**
   - **Cause:** `grok-4.7` has a verified exact contract (`$2/$6`), and the Hub sent bounded `max_tokens: 32768`, yet the broker rejected Task 1 before dispatch with `Pricing is unknown; $4.8399 remains` because `outputLimit.kind === 'unlimited'` or `requestEstimate` returned `null` for `xai/grok-4.7`.
   - **Fix:** Trace and fix why `xai/grok-4.7` evaluated to `Pricing is unknown` when `max_tokens` is explicitly bounded in the request body, and add a regression test proving a `grok-4.7` Hub seat reserves and dispatches cleanly with a known dollar bound.
5. **Fix blocked-task recovery UX (`src/components/HubWorkspace.tsx`, `src/utils/hubShell.ts`, `src/utils/hubCommands.ts`):**
   - Never label an `"Unknown pricing"` refusal as **`Spend ceiling`** (use `"Unpriced model / unknown cost"` so Ty isn't baited into raising the dollar cap when headroom is plenty).
   - Allow swapping a blocked seat's model in `Team` and resuming the existing plan **without** forcing a paid re-plan (don't fall through `primaryAction` to `Plan · est $0.50` when the user only swapped a blocked seat's model and kept the existing task list).

---

## Gate Z: `v6.8.8.12` Release Closeout & Pull Request

1. **Version bump to `6.8.8.12` in all standard places** (matching `v6.8.8.11` Gate Z: `package.json`, `package-lock.json`, `src/version.ts` / `APP_VERSION` / wherever the 5 version stamps live — verify with `node scripts/preflight.mjs --runs-ci`; do NOT change Swift native versions since zero Swift changed).
2. **Update release paperwork:**
   - Add the `v6.8.8.12` entry in `Releases` / changelog.
   - Write `docs/build-contract/v6.8.8.12/CLOSEOUT.md` summarizing Sessions 1, 2A, 2B, 3, and Gate Z.0, every verification result, CI run links, and honest "Not done / deferred to .13 / v6.9 / post-v6.9" notes.
   - Update `BUILD_STATE.md`, `AGENTS.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md` (concise ≤5-minute final Mac smoke: confirm `Claude Opus 5.6` and `Claude Sonnet 5.6` selectable across Interact/Hub/Squad/TIA Paid Cloud + merge & milestone-grid instructions).
3. **Local pre-push verification:** `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, plus all new/touched tests and `v6884-integration-gaps.ts`.
4. **One single CI-triggering push** on `claude/friendly-clarke-zbn6z5`. Wait for `sandbox-ci` on the CI Mac to turn green (fix if anything is red).
5. **Open the Pull Request** from `claude/friendly-clarke-zbn6z5` → `main` titled `v6.8.8.12: Hub overhaul, Gemini Decision 2, Test Bench GitHub Actions, Claude Opus 5.6 & Sonnet 5.6` with a clear summary and CI link. **Stop there — do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**

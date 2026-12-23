# v6.8.8.12 Session 2B — Speed Tiers, New Models Lag & Deep-Brain Fact Gathering, RPG Squad Party Builder, and Test Bench GitHub Actions Runner

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/friendly-clarke-zbn6z5` at tip `1d949061` (Session 2A CI run `51385278016` green). Keep `package.json` at `6.8.8.11` until Gate Z.
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and `docs/build-contract/v6.8.8.12/GATE_S2A.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
   - **CRITICAL:** Preserve `tests/v666-bench.ts`'s strict browser-safe boundary in `src/pages/TestBench.tsx` (zero `node:*` imports reachable from the browser; all GitHub Actions calls go through `src/utils/githubClient.ts` → launcher `/github/*`).
3. Save this kickoff as `docs/build-contract/v6.8.8.12/SESSION_2B.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.12/GATE_S2B.md` (one row per item, DONE with file:line or NOT DONE with reason).
4. **Execution rules:**
   - **Zero Swift changes** in Session 2B (do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`).
   - **Parallelize code + Sonnet tests:** As soon as Gate 0 code lands, spawn Sonnet sub-agents to write/run Gate 0 tests while you immediately start coding Gate A (and likewise Gate A → Gate B). Never sit idle waiting on test sub-agents unless a file wall overlaps.
   - **No 500-file container test sweeps:** Locally run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and **only** the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate 0 and Gate A with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push after Gate B. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At 65% context, stop cleanly at the current gate, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.
   - **Design lint:** Zero new entries in `scripts/design-rules-allowlist.json`; use `src/components/ui/` primitives and Light & Dark theme tokens.

---

## Gate 0: Session 2A Smoke Fixes, Confirmed Speed Tiers & Deep-Brain Fact Gathering

### 0.1 Confirm Speed Tiers: `GPT-6.2 Sol` / `GPT-6.2 Astra` Fast Mode & `Grok 4.7` Priority Tier
- **OpenAI (`gpt-6.2-sol`, `gpt-6.2-astra`):** Ty confirmed OpenAI's 2× Fast tier for both models. Enable `fastMode` (`status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST`) on `gpt-6.2-sol` ($4/$20) and `gpt-6.2-astra` ($16/$80) in `src/data/exactModelContracts.ts` so `fastModeOf()` offers Fast mode for both across Hub seats, Interact, and pricing/reservations.
- **xAI (`grok-4.7` Priority tier):** xAI's public API documents **Priority Processing** (`service_tier: "priority"`, 2× standard rates across input, output, cached, and reasoning tokens; billed at 2× **only** when the response confirms `"service_tier": "priority"`, else standard).
  - Add `grok-4.7` Priority support in `src/data/exactModelContracts.ts`, `src/utils/fastMode.ts` (`name: 'Priority'`, `request: { body: { service_tier: 'priority' } }`), `src/utils/api.ts` (send `service_tier: 'priority'` on xAI Responses & Chat Completions when requested and admitted; bill strictly by returned `service_tier`, or `cost_in_usd_ticks` when present), and `src/components/FastModeControl.tsx` (add `'xai'` to `HAS_ONE`, rendering the identical toggle labeled **`Priority`**).
  - Keep `Grok 4.7 Fast` explicitly off (Grok Build only, not public API).

### 0.2 Mission Control Smoke Polish (`HubNewJob.tsx`, `HubSayIt.tsx`, `HubWorkspace.tsx`, `HubShell.tsx`)
1. **Back to Quick Box from `"Set it up by hand"`:** Add a quiet **`Quick box`** button in `DraftStrip` (`HubNewJob.tsx` / `HubWorkspace.tsx`) so Ty can switch back to the default `"What do you want?"` box without discarding his draft.
2. **`Decision check` in default `"What do you want?"` box + judge selector:**
   - Add `<PlanCheckSwitch />` into `BriefBox` (`HubSayIt.tsx`) so Ty can toggle Decision check from default drafts too (sharing the exact same saved preference).
   - Add a clean judge choice (`Gemini Decision 2` | `GPT-6 Luna`, defaulting to `Gemini Decision 2` when connected, falling back to `GPT-6 Luna` if Gemini is missing) in `src/utils/decisionCheck.ts` and `PlanDecisionCheck.tsx` / `NewModelsSpace.tsx` so Ty can choose either cloud judge when both keys are connected.
3. **Cut redundant notices & wasted space on the open job board (`HubWorkspace.tsx` / `HubShell.tsx`):**
   - When a job is open, stop repeating its identical attention notice across three surfaces (top title row, the sub-bar `Needs your attention` + `NEEDS YOU` pill, and the right rail `NEXT STEP`). Keep the top status chip + right rail `NEXT STEP` crisp and remove the duplicate `NeedsYouStrip` banner when it only repeats the open job's own primary action.
   - Tighten the open job's top `Scoreboard` / spend strip CSS so `$X.XX · derived from token counts` and seat bars sit cleanly on compact single lines without wrapping into tall skinny vertical stacks across empty whitespace.

### 0.3 Kill New Models Lag, Upgrade TIA Fact Gathering to Active Deep Brain & Make Mini-TIA Working Obvious
1. **Eliminate New Models open-lag and fact-gathering lag (`NewModelsSpace.tsx`):**
   - **Cause (Ty's 12-23 smoke — 79 chat cards mounted at once):** Every card subscribed globally to `packetRunsRevision`, and every fact write bumped the parent `version` prop across all 79 cards, forcing 79 full registry scans + 4,000+ DOM nodes to re-render on every progress tick.
   - **Fix:**
     - Scope `useTiaPacket` and `subscribeIntake` per model key (so gathering facts on `claude-opus-5-6` re-renders **only that 1 card**, never the other 78).
     - Show the top **12** newest/in-progress chat cards by default with a clean **`Show all (N)`** button (preserving search/provider/kind filters across all models).
     - Collapse untouched Stage 1 (`Spotted`) cards' 18-row parameter tables behind a lightweight **`Parameters (N) ▸`** disclosure (auto-expanded on Stage ≥ 2 or when opened) so initial navigation to New Models is instant.
2. **Use TIA's active Deep Brain for fact gathering (`src/utils/tai/analyst/live.ts`, `packet.ts`, `modelDiscovery.ts`):**
   - **Cause:** Apple's 3B on-device model scraped marketing blog posts (`anthropic.com`) and wrote blurbs like `"producing 3D models..."` into `Output kinds` and `"1M context window"` into `Longest reply`.
   - **Fix:** Let `preparePacketFor` (`analyst/live.ts`) use **TIA's currently active Deep Brain** (local Qwen/Gemma via `qwenResponder`, Apple Private Cloud, or Paid Cloud — honoring Zero-egress and spending switches, falling back cleanly to Apple on-device only when no deep brain is ready), preferring official API doc hosts (`platform.claude.com`, `developers.openai.com`, `ai.google.dev`, `docs.grok.com`) ahead of marketing pages in `PACKET_LOOKUPS` queries. Tighten `fitsPacketField` (`modelDiscovery.ts`) to reject marketing prose/sentences in structured fields (`modalities.*`, `limits.*`, `reasoning.*`, `lifecycle.deprecation`).
3. **Make Mini-TIA's background fact-gathering state unmistakable (`TaiDelivery.tsx` / `TaiCompanion.tsx`):**
   - Surface background `prepare.model-packet` work with an obvious active pulsing ring/indicator and compact status pill on Mini-TIA (e.g., `Looking up Opus 5.6…`), with a clear tooltip/note that Ty can still talk to her normally while she researches in the background.

---

## Gate A: RPG Squad & Party Builder (`src/components/HubAccount.tsx` & Built-In Seats)

### A1. Rename `UI / UX Design` → `Designer` & Add `Researcher` Seat (`src/utils/hub.ts`, `HubNewJob.tsx`)
- **Decision (Ty 12-23):** Naming a seat `"UI / UX Design"` risks tunnel-visioning the model into web interfaces on non-UI jobs.
  - Rename the built-in `uiux` role preset to **`Designer`** (keeping UI/UX inside its brief as one specialty among visual, document, and system design; migrate/resolve existing jobs or presets referencing `'UI / UX Design'` cleanly so nothing breaks).
  - Add **`Researcher`** (`id: 'researcher'`, read-only `canWrite: false`, web/doc/source investigation brief) as a built-in Squad role preset.
  - Update `SEAT_ORDER` in `HubNewJob.tsx` so New Job's `Add a seat` row offers `+ V&V / QA`, `+ Reviewer`, `+ Designer`, `+ Researcher` (matching Ty's locked layout).

### A2. Overhaul `Hub › Squad › Models & Roles` Into an RPG Party & Character Sheet (`HubAccount.tsx`)
Redesign `HubAccount.tsx` (using LocAI's shared `ui/` primitives, Light & Dark theme tokens, full-canvas adaptive layout, and **zero** new design-rule allowlist entries):
1. **Top Section — Active Party Builder (RPG Party Slots):**
   - Display the core Squad roles (`Lead`, `Implementer`, `V&V / QA`, `Reviewer`, `Designer`, `Researcher`) as crisp, provider-tinted party cards at the top of Squad, each showing its role title, equipped provider + model, default effort/Fast/Priority badge, wallet ceiling, and an inline **Swap model** picker (`Select` portal).
   - **Action A — Assemble & Launch (optional, never a job prerequisite):** Each party card can be toggled in/out of the active mission party, with a primary **`Send party to a new job`** button that opens Mission Control pre-seated with that exact assembled crew (using existing brief/seed handoff).
   - **Action B — Slot Default Models for Job Presets:** Clean, direct preset-slotting panel/controls on Squad letting Ty pick any Job Preset and assign default models/crew seats right there without digging through raw forms.
2. **Frontier Bench First + `Legacy & older generations (N) ▸` Fold:**
   - Separate the 67-card wall cleanly: show **current frontier families per provider** (~14–18 cards in an adaptive multi-column grid) by default, and tuck older/legacy models behind a **`Legacy & older generations (N) ▸`** `Disclosure` (search/filters still find legacy models cleanly).
3. **True Character Sheet Attributes & Honest Skill Badges (No Boilerplate Walls):**
   - Strip repetitive `"Accepts remote MCP servers."` / `"Profile composed from this app's own catalog..."` filler text off cards.
   - Pull context window & max output from `exactContractFor` / `geminiExact` first (fixing daily-driver models like `Claude Sonnet 5.5` showing `Window: Unknown`).
   - Show crisp compact stats on every card + the right-rail `Model Character Sheet`: **Context window**, **Pricing** (`$in/$out`), **Speed** (`Fast` / `Priority` badge when supported), **Effort ladder**, **LocAI combat record** (`calls · tasks · pass rate`), and color-coded **Skill Chips** (`Tools`, `Structured Output`, `Web Search`, `Code`, `Vision`, `Audio`, `Cache`) explicitly badged as **Proven (green)**, **Documented (amber)**, or **Unsupported (dim/crossed)** so neither Ty nor the Hub is ever misled.

---

## Gate B: Test Bench → GitHub Actions Mission Control (`scripts/github/` + `src/pages/TestBench.tsx`)

### B1. Launcher GitHub Actions Routes (`scripts/github/service.mjs`, `scripts/github/routes.mjs`, `src/utils/githubClient.ts`)
Extend the existing loopback-guarded GitHub boundary (preserving every existing security check, token isolation, and capability-token guard for `POST` mutations):
1. **`scripts/github/service.mjs`:**
   - Extend `actionsPath` allowlist cleanly for:
     - `GET /actions/workflows`
     - `GET /actions/runs` (bounded query params `per_page`, `branch`, `status`) and `GET /actions/workflows/<file>.yml/runs`
     - `GET /actions/runs/<id>/jobs`
     - `POST /actions/workflows/<file>.yml/dispatches` (strictly validated against real `.yml` filenames inside `.github/workflows/` and `usableBranch(ref)`)
     - `POST /actions/runs/<id>/cancel`
   - Add a read-only local workflow-manifest reader (`listWorkflows`) reading `.github/workflows/*.yml` on this Mac to surface each workflow's human title, filename, whether it supports `workflow_dispatch`, and its declared `inputs` (name, description, default, required, options/type) — never executing YAML.
   - Add clean methods on the service: `actionsWorkflows()`, `actionsRuns({ branch, workflow, perPage })`, `actionsRunJobs(runId)`, `actionsDispatch({ workflow, ref, inputs })`, `actionsCancel(runId)` (plus reuse existing `jobLogTail(jobId)`).
   - **Honest PAT scope error:** If GitHub returns HTTP `403` on `dispatches` or `cancel`, return a specific, readable message explaining that the GitHub token needs `workflow` scope (classic PAT) or **Actions: Read & write** (fine-grained PAT), while keeping read-only run viewing working.
2. **`scripts/github/routes.mjs` & `src/utils/githubClient.ts`:**
   - Mount:
     - `GET /github/actions/workflows`
     - `GET /github/actions/runs`
     - `GET /github/actions/runs/:id/jobs`
     - `GET /github/actions/jobs/:id/tail`
     - `POST /github/actions/dispatch` (mutating, capability-guarded)
     - `POST /github/actions/runs/:id/cancel` (mutating, capability-guarded)
   - Expose clean typed wrappers in `src/utils/githubClient.ts` (browser-safe only).

### B2. Visual GitHub Actions Runner in `Hub › Test Bench` (`src/pages/TestBench.tsx`)
Add a first-class **`GitHub Actions`** view right beside Test Bench's existing `New Run · Runs · Report` tabs (defaulting cleanly or easily 1-click accessible, keeping all existing deterministic Test Bench functionality intact):
1. **Launch Bar:**
   - **Workflow** `Select` (showing friendly names for `sandbox-ci.yml`, `milestone-full-grid.yml`, `native-preflight-macos.yml`, `v687-desk-visual.yml`, `probe-kit.yml`, etc., filtered to `workflow_dispatch`-enabled workflows with a toggle to view all).
   - **Branch** `Select` (reusing `BranchSelect` / `useRepositoryBranches('self')`, defaulting to the checked-out branch with short SHA).
   - Dynamic **Inputs** row rendered automatically from the selected workflow's `workflow_dispatch.inputs` (e.g., `milestone-full-grid.yml`'s confirmation phrase / SHA inputs).
   - Primary **`Run workflow`** button (shows clear inline feedback and immediately refreshes the runs list; shows honest PAT-scope guidance if `403`).
2. **Visual Progress Board (Replaces Scrolling 30-Minute `......[PASS]` Log Walls):**
   - Adaptive 2-column split:
     - **Left column — Recent runs:** Compact rows with live status indicator (pulsing amber `in_progress`, blue `queued`, green `success`, red `failure`, grey `cancelled`), workflow name, branch + short SHA, elapsed/total duration, relative start time, and external GitHub link.
     - **Right column — Selected run board:** Header with workflow name, branch, commit SHA, live elapsed timer, **`Cancel run`** button (when `queued`/`in_progress`), and **`Refresh`**. Underneath, one clean card per GitHub Job featuring:
       - A visual **progress bar** (`completed steps / total steps`).
       - Compact **per-step pill timeline** (green ✓ passed, pulsing amber ● running, red ✕ failed, grey ○ queued/skipped) with per-step duration — **no raw scrolling log wall**.
       - For any failed job, an on-demand **`Show failed log tail`** disclosure calling `GET /github/actions/jobs/:id/tail` so Ty only ever sees the exact failure lines.
   - Smart polling: while the selected run (or any visible run) is `queued` or `in_progress` AND the tab is visible (`active && !document.hidden`), poll cleanly every `5 s` and stop automatically once completed or navigated away.

---

## Testing, Verification & Stop for Ty (`RESUME.md`)
1. Register all new tests in `src/utils/bench/suites.ts` and document any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
   - Include unit/wire tests for: GPT-6.2 Fast + Grok 4.7 Priority wire & billing; New Models per-card subscription isolation + deep-brain fact-gathering + stricter `fitsPacketField`; `Designer` + `Researcher` seats & Squad party handoff/preset slotting; GitHub Actions route allowlist, workflow input parser, dispatch/cancel capability guard, 403 PAT-scope error, and Test Bench browser-safe boundary (`tests/v666-bench.ts`).
2. Headless Chromium layout verification in Light & Dark at `1720px` and `1440px` covering: **New Models** (snappy open + 1-card update), **Squad RPG Party Builder** (party slots, frontier bench, legacy fold, skill chips), and **Test Bench › GitHub Actions** (launch bar + visual step board).
3. Push Gate 0 and Gate A with `[skip ci]`, then make **one single CI-triggering push** after Gate B.
4. Write a concise **≤10-minute `RESUME.md`** for Ty covering:
   - Pull & restart launcher (required for new `/github/actions/*` routes).
   - **Squad:** Check RPG Party slots, swap a model, click `Send party to a new job`, check `Legacy ▸` fold and `Claude Sonnet 5.5`'s real context window + skill badges.
   - **New Models:** Confirm zero lag spike on open; click **`Ask TIA to gather facts (free)`** on **`claude-opus-5-6`** (now powered by TIA's active deep brain — watch Mini-TIA's pulsing working indicator and confirm smooth UI + cleaner facts!), then run **`Decision check`** (`Gemini Decision 2`).
   - **Test Bench › GitHub Actions:** Open the new Actions view, inspect the recent CI runs visually, and test dispatching a lightweight workflow (or confirm PAT scope status).
   - Green light to run the live **`Claude Opus 5.6` New Model Intake** job right after!

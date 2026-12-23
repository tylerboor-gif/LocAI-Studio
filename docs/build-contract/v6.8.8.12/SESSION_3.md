# v6.8.8.12 Session 3 — Direct-Doc Frontier Fact Gathering, Unified New Models Card, Hub Session Spend Chip, Squad RPG Party Polish & Test Bench Live CI Monitor

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/friendly-clarke-zbn6z5` at tip `ec11092f4` (Session 2B CI run `51406388672` green). Keep `package.json` at `6.8.8.11` until Gate Z.
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and `docs/build-contract/v6.8.8.12/GATE_S2B.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
   - **CRITICAL:** Keep `src/pages/TestBench.tsx` 100% browser-safe (zero `node:*` imports reachable from the browser; all GitHub Actions calls go through `src/utils/githubClient.ts` → launcher `/github/*`).
3. Save this kickoff as `docs/build-contract/v6.8.8.12/SESSION_3.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.12/GATE_S3.md` (one row per item, DONE with file:line or NOT DONE with reason).
4. **Execution rules:**
   - **Zero Swift changes** in Session 3 (do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`).
   - **Parallelize code + Sonnet tests:** As soon as Gate 0 code lands, spawn Sonnet sub-agents to write/run Gate 0 tests while you immediately start coding Gate A (and likewise Gate A → Gate B).
   - **No 500-file container test sweeps:** Locally run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and **only** the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate 0 and Gate A with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push after Gate B (and make sure every new layout test explicitly names its test page so the quick lane has 0 `UNCOVERED` verdicts). Paperwork commits carry `[skip ci]`.
   - **Context guard:** At 65% context, stop cleanly at the current gate, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.
   - **Design lint:** Zero new entries in `scripts/design-rules-allowlist.json`; use `src/components/ui/` primitives and Light & Dark theme tokens.

---

## Gate 0: Backup-Export Notification Fix, `Hub session` Spend Chip & Release-Workflow Guard

### 0.1 Fix Backup Export Double-Firing OS Notifications for Old Hub Jobs (`src/utils/hubNeeds.ts`, `src/utils/tai/standing/live.ts`)
- **Cause (Ty's 12-23 smoke):**
  1. `watchHubNeeds` never seeds pre-existing waiting Hub jobs as already-seen on boot, so old waiting jobs enter `activeNeeds()` with a live 2-second notice timer.
  2. Clicking **Export backup** opens macOS/Chrome's native Save dialog, momentarily setting `document.hasFocus()` to `false` inside `lookingAtLocai()`, tricking `watchNeedsForNotices` into firing OS notifications while Ty is still on LocAI.
  3. Because `hubNeeds.ts` keys each waiting reason separately (`hub:${jobId}:${kind}`), an old job with two waiting reasons (e.g., `grant` + `decision`) blasts two OS notifications back-to-back.
- **Fix:**
  1. On initial mount/hydration of `watchHubNeeds` / `watchNeedsForNotices`, seed already-waiting Hub needs into `told` so only **newly** waiting or newly finished jobs trigger OS alerts during the session.
  2. Coalesce Hub OS notifications to **at most 1 notification per job** (combining reasons cleanly just like `NeedsYouPill`).
  3. Only treat LocAI as not-in-front when `document.visibilityState === 'hidden'` (tab/window actually backgrounded or minimized) — or if `!document.hasFocus()` persists continuously for a grace period (`> 5000 ms`, never firing on a brief native Save/Download sheet). Add unit tests covering boot-seeding, per-job coalescing, and transient Save-dialog focus blips.

### 0.2 Roll All Hub-Space Spend Into the Top-Bar `Hub session` Chip (`src/App.tsx` + Hub Spend Accounting)
- **Cause (Ty's 12-23 smoke):** `Hub session: $0.00` missed both New Models paid fact-gathering (`paidAsk` logged only to TIA's `paidSpend`) and Hub/New Models `Decision check` calls (`decisionCheckSpend` routed only to Interact's `addGeminiSpend`/`addGptSpend`), leaving `Hub session: $0.00` even after real paid calls ran inside Hub.
- **Fix:**
  - Track every paid call initiated inside the Hub space — **Hub jobs**, **New Models paid fact gathering**, and **Decision checks** (on New Models and Hub plans) — in the top-bar `Hub session` total.
  - Format sub-cent non-zero totals honestly (e.g., `$0.0004` or `<$0.01` rather than rounding `$0.0004` down to `$0.00`), and show a concise hover/click breakdown (`Jobs · Fact gathering · Decision checks`) so Ty always sees every fraction of a cent spent in Hub.

### 0.3 Block Release-Publishing & Historical-Archive Workflows From Test Bench Dispatch (`scripts/github/workflows.mjs`, `scripts/github/service.mjs`, `src/components/ActionsRunner.tsx`)
- **Cause (Ty's 12-23 smoke):** `historical-archive.yml` / `historical-archive-2.yml` (one of which publishes a GitHub release) appear in Test Bench's dispatchable workflow dropdown.
- **Fix:**
  - In `scripts/github/workflows.mjs`, mark any workflow matching `historical-archive*.yml` OR whose YAML body invokes release publishing (`gh release create`, `action-gh-release`, `create-release`) as `blocked: true` (with a plain `blockedReason: 'Publishes or archives releases — run on GitHub only.'`).
  - Enforce this **server-side** in `service.mjs` `actionsDispatch()` (refusing dispatch with a clear `GitHubFault` even if called directly) AND hide blocked workflows from the default dispatch dropdown in `ActionsRunner.tsx` (if `"Show the ones that start by themselves"` is toggled on, show them disabled with their plain reason).

---

## Gate A: Direct-Doc Frontier Fact Gathering, Relaxed Mark Ready & Unified New Models Card

### A1. Direct Model-Page Fetch & One-Shot Frontier Extraction (`src/utils/tai/analyst/live.ts`, `packet.ts`, `deepAsk.ts`, `modelDiscovery.ts`, `src/utils/tai/brains/paidBrain.ts`)
- **Cause (Ty's 12-23 smoke):** Even with **Claude Sonnet 5.5**, generic `site:platform.claude.com` search returned Anthropic's docs homepage (`platform.claude.com/docs/en/home`) instead of the actual model overview page (`platform.claude.com/docs/en/models/opus-5-6/overview`), and tiny 2.8K–9K character chunks missed the Standard pricing rows right above Cache Read. Meanwhile, `statesField()` rejected Anthropic's own `Text and images → text` string, and Qwen echoed our schema description into `Built-in tools`.
- **Fix:**
  1. **Direct canonical model URLs first:** Add `directModelDocUrls(provider, model)` in `modelDiscovery.ts` generating each provider's canonical model page before falling back to web search:
     - Anthropic: `https://platform.claude.com/docs/en/models/<slug>/overview` (stripping leading `claude-`, e.g. `claude-opus-5-6` → `opus-5-6`, `claude-sonnet-5-6` → `sonnet-5-6`) plus `https://platform.claude.com/docs/en/about-claude/pricing`.
     - OpenAI: `https://developers.openai.com/api/docs/models/<model>` plus `https://developers.openai.com/api/docs/pricing`.
     - Google: `https://aistudio.google.com/docs/models/<model>` plus `https://aistudio.google.com/docs/pricing`.
     - xAI: `https://docs.grok.com/docs/models/<model>` plus `https://docs.grok.com/docs/pricing`.
     Fetch those direct pages first in `liveWeb` (ignoring 404s cleanly and falling back to search if needed).
  2. **One-shot whole-page extraction for frontier cloud readers (independent of TIA's Companion brain):**
     - Add a clean, dedicated **Reader** choice on New Models (e.g., `Claude` / `Gemini` frontier reader when connected, ~`$0.01–$0.03`, OR `Local (free)` using TIA's local/on-device brain) so Ty does NOT have to switch TIA's voice Companion brain just to gather clean facts on Squad.
     - When a frontier cloud reader runs, pass the **full cleaned text of the fetched model overview + pricing pages** (up to ~`32,000` chars, never starving it with 2,800-char snippets; and if the direct model page failed to load, enable the model's native hosted web search so it can locate the official doc page itself) in **one single structured JSON call** covering all missing fields — explicitly instructing it to report **Standard** API pricing (never Batch or Cache Write as Input/Output), never echo field descriptions, and quote the exact supporting snippet per field for `Decision check`.
     - Route the paid reader's spend into the `Hub session` spend chip (`onFactSpend`).
  3. **Fix parser rejections (`modelDiscovery.ts`):**
     - Update `statesField` for `modalities.input` / `modalities.output` so arrow-delimited strings like `"Text and images → text"` or `"Input → output Text and images → text"` split cleanly around `→` / `->` (taking left side for `input`, right side for `output`) instead of being dropped.
     - Reject obvious schema-description echoes (e.g., values matching `PACKET_FIELD_QUESTION` wording like `"Which built-in tools the provider runs..."`).

### A2. Relax Over-Strict `Mark ready` Gates (`src/utils/modelIntake.ts`)
- **Cause:** Even when a model's `/v1/models` limits and core prices are known, `readinessMissing()` still blocked `Mark ready` on fields providers rarely print on model overview pages (like `temperature`, `tool prices`, or four separate thinking sub-fields).
- **Fix:** Require for `Mark ready` only what is genuinely needed to wire a model safely:
  - Model ID (known at discovery)
  - Confirmed Standard **Input** and **Output** token prices (cached input optional unless published)
  - **Context window** and **Max output** (already auto-seeded when reported by `/v1/models`)
  - **Thinking / Effort** summary (any one confirmed thinking/effort fact satisfies the core thinking requirement when the rest aren't separately listed; `temperature` defaults cleanly to `"not stated (omit on wire)"` rather than blocking `Mark ready`).
  - Keep optional/unconfirmed fields visible as editable rows so Ty or a Hub builder can enrich them anytime without getting locked out of `Mark ready`.

### A3. Unified New Models Card Layout (`src/components/NewModelsSpace.tsx`, `src/styles/100-v68812-mission.css`)
- **Fixes from Ty's 12-23 screenshots:**
  1. **One unified action bar at the top of each card:** Group `Gather facts` (with the compact Reader selector on the New Models toolbar or right beside it), `Confirm prices` (when unconfirmed prices exist), `Decision check` (+ judge selector), and `Mark ready` / `Integrate with the Hub` cleanly into **one coherent top action strip** — no second button cluster stranded halfway down a 3-screen card.
  2. **One unified fact table (eliminate 3× duplicate lists):** Replace the three stacked lists (`What TIA found` + `What is known` + `Parameters (22)`) with **one clean, scannable fact table** grouped by category (`Price & Limits`, `Thinking & Controls`, `Tools & Modalities`, `Lifecycle`), showing each fact's status pill (`Confirmed`, `Needs confirm`, `Missing`, `Optional`), value, source link/date, and a quick inline edit icon (keeping `Add what you found` and `More ways to do this` compact at the bottom).

---

## Gate B: Squad Cleanup (Retire `Presets & Repository` + Click-to-Equip RPG Party) & Test Bench Live CI Monitor

### B1. Retire `Presets & Repository` & Upgrade Squad Into a True RPG Party Builder (`src/components/HubAccount.tsx`, `SquadParty.tsx`, `SquadBench.tsx`, `src/styles/101-v68812-s2b.css`)
1. **Drop `Presets & Repository` tab (4 tabs → 3 tabs: `Squad` | `Capabilities` | `New models`):**
   - Route any legacy `viewRequest` for `'presets'` gracefully to `'models'` (`Squad`).
   - Preserve 100% of custom role & job preset capabilities directly on `Squad`:
     - Add **`+ New role`** (and an `Edit` action on custom roles like `Product Manager`) inside **`Your party`** via a clean `Popover` / inline drawer.
     - Add **`+ New preset`** and **`Edit preset`** inside **`Job presets`** via a clean `Popover` / inline drawer.
     - Move `RepoBrowser` + Backups into a quiet **`Repositories & Backups`** button/popover in Squad's header bar so nothing is lost while eliminating the redundant tab.
2. **True RPG Click-to-Equip Flow (`SquadParty.tsx` + `SquadBench.tsx`):**
   - Clicking a **Party slot card** (outside its toggle/buttons) selects that slot as the active **"Equipping `<Role>`"** target (ring highlight + compact banner: `Equipping Implementer — click any available model below to slot it, or Done`).
   - While equipping a slot, eligible model cards in the bench below show a crisp hover/equip affordance (`Click to equip → <Role>`), so clicking any model immediately equips it into that seat and highlights the change—keeping the `Swap model` dropdown working too.
   - Keep the 23-model front bench + `Legacy & older generations (44) ▸` fold, and refine card visual hierarchy so the Party section clearly feels like your active RPG roster above the model catalog.

### B2. Test Bench › GitHub Actions — Live CI Monitor Glow-Up & Idle Auto-Watch (`src/components/ActionsRunner.tsx`, `src/styles/101-v68812-s2b.css`)
1. **Idle Auto-Watch Polling (`20 s` idle → `5 s` live):**
   - When Test Bench › GitHub Actions is active and visible (`active && !document.hidden`), poll runs gently every **`20 s`** even when nothing is currently live (so newly pushed cloud CI runs appear automatically with zero manual Refresh), displaying a subtle live indicator (`Watching · 5 s live` when a run is queued/running, `Watching · 20 s` when idle, and pausing completely when the tab is hidden or inactive).
2. **Visual Glow-Up so Watching CI Runs Actually Pops:**
   - **Hero Run Stage (right pane):** Give the selected run a bold header card with a large status emblem, animated full-width progress bar (emerald on pass, pulsing amber gradient sweep while live, crimson on fail), large tabular elapsed timer (`12m 02s` ticking live), branch + short SHA pills, commit title, and a clean **`Cancel run`** / **`Refresh`** / **`On GitHub`** action row.
   - **Clean Stage Pipeline (de-clutter GitHub boilerplate):**
     - Group GitHub's boilerplate steps (`Set up job`, `Post Run actions/...`, `Complete job`) into a compact collapsible **`Setup & cleanup (N)`** chip so the main stage highlights the **real CI steps** (`Clean checkout`, `Install locked dependencies`, `Probe stage sandbox-ci`, etc.) with clean readable names (stripping raw `@49933ea52...` commit-pinned action SHAs from display titles while preserving full names in `title`).
     - Render real CI steps as crisp visual timeline rows/cards (icon + readable name + proportional duration bar + elapsed time), spotlighting the currently running step in a dedicated **"Running now"** highlight banner with a live ticking step timer and an on-demand **`Peek live tail`** disclosure while running (and automatic prominent **`Show failed log tail`** on failure).

---

## Testing, Verification & Stop for Ty (`RESUME.md`)
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
   - Cover: boot-seeded & per-job coalesced Hub OS notifications + Save-dialog focus guard; `Hub session` chip summing jobs + fact gathering + sub-cent Decision checks; `historical-archive` & release-publishing workflow blocklist (server-side + UI); `directModelDocUrls` + one-shot frontier extraction + `→` modality parsing + relaxed `Mark ready` + unified New Models card; Squad 3-tab layout + custom role/preset popovers + click-to-equip party flow; Test Bench `20 s` idle → `5 s` live polling + boilerplate step grouping + Live CI Monitor rendering.
   - Ensure every new layout test explicitly references its `tests/support/*-layout/entry.tsx` so the quick lane has **0 `UNCOVERED`** files.
2. Headless Chromium layout verification in Light & Dark at `1720px` and `1440px` covering **New Models**, **Squad**, and **Test Bench › GitHub Actions** (including a simulated mid-run live job state).
3. Push Gate 0 and Gate A with `[skip ci]`, then make **one single CI-triggering push** after Gate B.
4. Write a concise **≤10-minute `RESUME.md`** for Ty covering:
   - Pull & restart launcher (for the workflow blocklist).
   - **Export backup** check: zero OS notification storm for old Hub jobs.
   - **New Models (`claude-opus-5-6`):** Pick the frontier reader right on the card, click **Gather facts** (single unified bar, single fact table), confirm `$4 / $20`, run **Decision check**, verify `Hub session` chip updates with the real spend, and confirm **`Mark ready` is now green and clickable with zero manual data entry**.
   - **Squad:** Confirm 3 clean tabs (`Presets & Repository` retired), test click-to-equip on a Party slot, check custom role/preset & `Repositories & Backups` popovers.
   - **Test Bench › GitHub Actions:** Confirm `historical-archive` is blocked/hidden, verify the Live CI Monitor glow-up and `Watching` auto-watch indicator, and kick off one short `sandbox-ci` focus run to see a real run mid-flight.
   - Green light for the live **`Claude Opus 5.6` New Model Intake** followed by **`.12` Gate Z closeout**!

# v6.8.8.12 Session 2A — Mission Control Polish, Branch Selector, Model-Level Fast Mode, `Gemini Decision 2` (Governor + Lie-Detector) & New Models Overhaul

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/friendly-clarke-zbn6z5` at tip `b799985f7` (Session 1 CI run `51277293445` green). Keep `package.json` at `6.8.8.11` until Gate Z.
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and `docs/build-contract/v6.8.8.12/GATE_S1.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
3. Save this kickoff as `docs/build-contract/v6.8.8.12/SESSION_2A.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.12/GATE_S2A.md`.
4. **Execution rules:**
   - **Zero Swift changes** in Session 2A (do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`).
   - **Parallelize code + Sonnet tests:** As soon as Gate 0 code lands, spawn Sonnet sub-agents for Gate 0 tests while you immediately code Gate A (and Gate A → Gate B).
   - **No 500-file container sweeps:** Locally run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and **only** the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate 0 and Gate A with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push after Gate B. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At 65% context, stop cleanly at the current gate, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.
   - **Design lint:** Zero new entries in `scripts/design-rules-allowlist.json`; use `src/components/ui/` primitives and theme tokens (Light & Dark).

---

## Gate 0: Mission Control, Stage & Repo-Job Polish (All From Ty's Session 1 Smokes)

### 0.1 Fix `Discard draft` stranding Ty in a blank Draft cockpit (`HubWorkspace.tsx`)
- **Cause:** On `HubWorkspace.tsx` (`onDiscard`), `finish()` calls `applySelection({ ...NEW_JOB_SELECTION })` after deleting the draft from the job rail, leaving the empty `"New job, set up by hand"` cockpit open even when navigating away and back to Hub.
- **Fix:** After `clearDraft` succeeds, if other active/recent jobs exist, select the first non-discarded job (or return to the clean Hub `"What do you want?"` landing box if none is appropriate) so discarding a draft genuinely exits the manual draft form and never resurrects it on tab return.

### 0.2 Collapse the multi-job `NEEDS YOU` wall on Mission Control (`HubWorkspace.tsx` / `HubShell.tsx`)
- **Cause (Ty's 12-23 screenshot):** Every active job's `NEEDS YOU` pill renders in a multi-row strip at the top of Mission Control, cluttering the Draft/New Job cockpit with 8 unrelated jobs.
- **Fix:** Replace the sprawling multi-row strip with a single compact **`Needs you (N) ▸`** popover pill (`DetailPill` or `Popover`) in the Mission Control bar showing the clickable job-need list on demand (keeping the current job's own single status pill clean and unobstructed).

### 0.3 Revision-checked `Accept` on Mission Control's status pill + styled `ExecutionControl` dropdowns
- Wire the same `reviewCardOf` / `expect` revision+hash check (`hubCommands.ts` `accept` / `sendBack`) onto Mission Control's status-pill owner-decision panel (answering Session 1 Question 1 = **Yes**).
- In `src/components/ExecutionControl.tsx` (`detail = true` popover `"What it may use"`), replace raw browser `<select>` elements with LocAI's portaled `Select` primitive from `./ui`.

### 0.4 Explicit Base / Target Branch Selector for Repository & Intake Jobs
- **Need:** Ty runs Hub repo/model-intake jobs while working on feature branches (e.g. `claude/friendly-clarke-zbn6z5`) and wants full visibility and control over which branch is staged and targeted by the resulting Draft PR.
- **Fix:** Expose a clean read-only local/remote branch list helper via the launcher (from this Mac's git repo / `git branch` + current checked-out branch) and surface a **Branch** `Select` on `SourceIntakeCard` / New Job Repository setup (defaulting honestly to the repo's current checked-out branch, showing branch name + short HEAD SHA, and carrying that explicit target branch through staging and Draft PR creation). Never silently switch the user's own working checkout.

### 0.5 Smooth `Thought` neuron's initial mount (`TaiDelivery.tsx` / `TaiThought.tsx`)
- Ty noted a brief FPS dip the exact frame `Thought` first lit up on Claude Opus 5.5. Ensure mounting the `Thought` pill does not trigger synchronous layout thrashing inside the animation frame (defer/batch the pill measurement to `requestAnimationFrame` / ResizeObserver cleanly).

---

## Gate A: xAI `grok-4.7` Reasoning Fix & Strictly Model-Level Fast Mode

### A1. Fix `grok-4.7` (and future `grok-4.x`) `reasoning_effort` in `src/utils/api.ts`
- **Cause (`src/utils/api.ts:2436`):** `const SUPPORTS_REASONING = new Set(['grok-4.3', 'grok-4.5', 'grok-4.6'])` omits `grok-4.7`, even though `grok-4.7` supports `low`, `medium`, `high` (default), and `xhigh`.
- **Fix:** Drive xAI reasoning support from exact contracts / capability registry (covering `grok-4.3`, `grok-4.5`, `grok-4.6`, `grok-4.7`, and any future `grok-4.x` whose contract documents reasoning effort, while continuing to exclude `grok-4.20` and non-reasoning models). Update/add wire tests proving `grok-4.7` sends `reasoning_effort` (`low`/`medium`/`high`/`xhigh`) cleanly.

### A2. Strictly Model-Level Fast Mode Contract & Wire Audit (Anthropic, OpenAI, Google)
- **Rule (Ty 12-23):** Fast Mode MUST be gated down to the **individual model ID** via exact contracts — never provider-wide, because models inside the same family frequently differ.
- **Verified Dec 2026 availability (enforce exactly in contracts & wire):**
  1. **Anthropic (`anthropic.ts`, Messages API `speed: 'fast'`, 2× price):** Supported on native Anthropic API for `claude-fable-5-2`, `claude-mythos-5-2`, `claude-opus-5-5`, and `claude-opus-5` (research preview). **Explicitly NOT supported on native Anthropic API for `claude-opus-5-6` yet** (Google Cloud only right now — must NOT be offered or sent for `claude-opus-5-6`). Verify `usage.speed` metering & cost multiplier (`2×`) when `speed: 'fast'` is active.
  2. **OpenAI (`api.ts`, Responses API `service_tier: 'fast'`):** Check exact contracts per GPT-6.x model (`gpt-6.3-astra`, `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-sol`, `gpt-6-luna`, etc.) and wire `service_tier: 'fast'` only where confirmed by contract, with accurate fast-tier pricing multiplier.
  3. **Google Gemini (`geminiInteractionsEngine.ts`, Interactions API `service_tier: 'priority'`):** Wire `service_tier: 'priority'` only on Gemini models whose contract explicitly enables priority tier, with honest pricing disclosure (`~1.8×–2×` / preview) and graceful handling when Google downgrades to standard.
  4. **xAI / Kimi / DeepSeek / Z.ai / Qwen:** Confirm none exposes a public API `speed` toggle (`Grok 4.7 Fast` is Grok Build only, not on public API).
- Ensure Hub (`hubModelContract.ts` / `hub.ts` `request.admitted.speed`), Interact, and TIA Paid Cloud only enable the Fast Mode control when the exact selected model supports it, and add wire + pricing tests covering supported vs. unsupported models (including `opus-5-5` fast ON vs. `opus-5-6` fast OFF).

---

## Gate B: `Gemini Decision 2` (Governor + Decision Lab), Hub/Intake Lie-Detector Toggle & New Models Overhaul

### B1. Wire Google `gemini-decision-2` into `src/utils/governor/` AND Decision Lab
- Create `src/utils/governor/geminiDecision.ts` using LocAI's existing Gemini API key (and inference broker metering + ledger recording):
  - **Model ID:** `gemini-decision-2`
  - **Endpoint:** `POST https://generativelanguage.googleapis.com/v1beta/decisions` (via LocAI's existing Gemini proxy/fetch path, respecting Zero-egress and `x-goog-api-key` auth).
  - **Exact wire contract (verified Dec 2026):**
    - Context: `262,144` input tokens, `0` output tokens, up to `1,000` independent questions per request.
    - Pricing: flat `$0.10 / 1M` input tokens, `$0` output tokens (no context caching, no Batch/Flex/Priority). Register canonical endpoint rate in `exactPricing.ts` / `geminiArgonContract.ts` (matching how `luna.ts` uses `canonicalEndpointRates`).
    - Request body: `{ model: 'gemini-decision-2', input: <string or content blocks>, questions: { [id]: ... } }` — note `questions` is a **keyed object map** (not an array), and Google's model never sees question keys, so put the full question text in `instructions`.
    - Question types mapped cleanly from `governor/protocol.ts`:
      - `boolean` → `{ type: 'noul', instructions, criteria?: { true_description, false_description } }` → response `{ type: 'noul', noul: <0..1>, confidence: <0..1> }` (`value = noul >= 0.5`).
      - `categorical` → `{ type: 'choice', instructions, criteria: Object.fromEntries(choices.map(c => [c, ''])) }` → response `{ type: 'choice', choice, probabilities: Record<string, number>, confidence }`.
      - `ordinal` → `{ type: 'score', instructions, ... }` → response `{ type: 'score', score, probabilities, confidence }`.
- Register `gemini-decision-2` in `governor/protocol.ts`, `governor/adapter.ts`, `governor/audition.ts`, and **Decision Lab** (`DecisionLab.tsx` / `GovernorPreferences.tsx`) right alongside `GPT-6 Luna` so Ty can select, audition, and compare `Gemini Decision 2` vs `GPT-6 Luna` head-to-head.

### B2. Visible `Decision check` Lie-Detector Toggle (New Model Intake + Hub Mission Control)
- Build one shared, clean helper (e.g. `src/utils/decisionCheck.ts`) backed by the active Decisions adapter (`Gemini Decision 2` preferred when Gemini key is connected, falling back to `GPT-6 Luna` when OpenAI key is connected; honestly disabled with a plain reason when neither key is present or Zero-egress is on):
  1. **New Model Intake (`NewModelsSpace.tsx`):** Add a **`Decision check`** button/toggle on each model card (available once facts are gathered/entered). One sub-penny call checks the raw gathered evidence/pages against the proposed contract fields (e.g., *"Does the source confirm native API Fast Mode?"*, *"Does it confirm audio input?"*, *"Is thinking always-on, adaptive, or toggleable?"*, *"Does any price or limit contradict the source?"*) and displays crisp green/amber pass/warning rows with calibrated probabilities + exact cost (`<$0.001`) before Mark Ready.
  2. **Hub Mission Control (`HubNewJob.tsx` / `HubWorkspace.tsx`):** Add a visible **`Decision check`** toggle (`Toggle` in `How should it run?` / Plan approval bar, off by default until Ty flips it on, persisted per preference). When enabled, right after the Lead produces a plan (before Ty presses Go), run a fast Decisions pass checking: seat-to-task capability fit (e.g., flagging an audio/vision task assigned to a text-only seat like Claude), file-scope alignment, and Build Plan claim coverage — rendering any warnings cleanly on the Plan approval card with calibrated confidence and cost.

### B3. Redesign `Hub › Squad › New models` (`src/components/NewModelsSpace.tsx`)
- **Full-canvas adaptive grid:** Remove the narrow single-column lock so model cards flow cleanly in **2 columns** at laptop width (`~1440px`) and **2–3 columns** on ultrawide (`3440px`), collapsing to 1 column when narrow (`<900px`).
- **One clear primary action (kill the Interact › GPT slingshot):** On Stage 1 (`Spotted`), make **`Ask TIA to gather facts (free)`** the single primary action button. Remove the duplicate bottom blue `Gather facts` button that threw Ty into Interact › GPT, tucking the manual Interact/Project/Roundtable research draft shortcut cleanly inside **`More ways to do this`** (preserving `onRoute` for tests/manual use).
- **Fix the colliding bottom batch bar & laggy `Pick this model` toggle:**
  - Fix the sticky/floating batch footer (`1 picked · Clear · Integrate N with the Hub`) so it sits in its own clean layout bar with proper padding/backdrop and NEVER overlaps the card header below it (like `gemini-helium` in Ty's screenshot).
  - Replace the clunky `[On] Pick this model` `Toggle` with a lightweight, crisp selectable pill/checkbox button (`Select for batch` / `Selected ✓`) and memoize per-card calculations (`factsChecklist`, `parameterRows`, `readinessMissing`) so toggling selection stays silky at 100 fps with zero stutter.

---

## Testing, Verification & Stop for Ty (`RESUME.md`)
1. Register new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
2. Headless Chromium layout verification on **New Models** (2–3 columns Light & Dark, zero footer collision, smooth selection) and **Mission Control** (collapsed `Needs you (N) ▸`, branch selector, clean `Discard draft`).
3. Push Gate 0 and Gate A with `[skip ci]`, then make **one single CI-triggering push** after Gate B.
4. Write a concise **≤10-minute `RESUME.md`** for Ty covering:
   - Visual check of **Mission Control** (`Discard draft`, `Needs you (N) ▸` pill, **Branch** selector, styled `What it may use` dropdowns) and **New Models** (multi-column cards, single `Ask TIA to gather facts` button, no footer overlap, snappy selection).
   - Live check of **`Gemini Decision 2`** in **Decision Lab** and clicking **Decision check** on **`claude-opus-5-6`** right after TIA gathers its facts.
   - Ready-to-go green light to either fire the **Opus 5.6 New Model Intake** right away OR roll straight into **Session 2B** (RPG Squad Party Builder + Test Bench GitHub Actions Runner)!

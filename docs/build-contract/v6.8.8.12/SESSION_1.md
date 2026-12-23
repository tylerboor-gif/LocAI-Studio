# v6.8.8.12 Session 1 (Overnight): Hub New-Job UI Redesign, `.11` Non-Swift Fixes & `TIA Home` Prep

Ty's kickoff, 12-23, as given. The screenshot it names (`Hub › Mission Control › New job, set up by hand.png`) arrived a few minutes later and is the locked layout for Gate B. It is not committed (house rule 8); what it shows is written down in `GATE_S1.md`.

## START & GUARDRAILS (verify before touching any file)
1. Confirm `v6.8.8.11` (PR #130) is merged onto `main` (`package.json` reads `6.8.8.11`). If not merged, **STOP** and report it.
2. **Archive branch (House Rule 16):** Create and push `archive/build-contracts-to-v6.8.8.11` from merged `main` (preserving every build contract folder at its existing paths), then cut a fresh working branch from `main` for `v6.8.8.12`. Keep `package.json` at `6.8.8.11` until Gate Z.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and `docs/build-contract/v6.8.8.11/CLOSEOUT.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole; always use targeted `grep` / line-range reads so you preserve context headroom.
4. Save this kickoff as `docs/build-contract/v6.8.8.12/SESSION_1.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.12/GATE_S1.md` (one row per item, DONE with file:line or NOT DONE with reason).
5. **Execution rules (overnight efficiency, no sitting idle):**
   - **Zero Swift changes** in Session 1 (do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`).
   - **Do NOT alter Hub self-build execution/PR-writing semantics**: Ty is running a live **New Model Intake** smoke (Opus 5.6 / Astra 6.3) right after Session 1.
   - **Parallelize code + Sonnet tests:** As soon as Gate 0 code lands, spawn Sonnet sub-agents to write/run Gate 0 tests while you immediately code Gate A (and likewise Gate A → Gate B).
   - **No 500-file container test sweeps:** Locally run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and **only** the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate 0 and Gate A with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push after Gate B so Ty's Mac VM runs one clean CI pass. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At 65% context, stop cleanly at the current gate, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.

## Gate 0: Surgical Non-Swift Follow-Ups From `v6.8.8.11` Acceptance

### 0.1 Anthropic Adaptive Thinking Display (`display: "summarized"`)
- **Cause:** On Claude Opus 4.7+ / 5.5 / 5.6, Anthropic defaults `thinking.display` to `"omitted"`, streaming empty thinking blocks so TIA's violet `Thought` neuron stayed dark during Ty's `v6.8.8.11` Opus 5.5 smoke even though Opus billed ~290 thinking tokens. Anthropic's API charges the same cost with `display: "summarized"`.
- **Fix:** Inspect `src/utils/anthropic.ts` and `src/utils/tai/brains/paidBrain.ts`. Whenever adaptive thinking is sent (`thinking: { type: 'adaptive' }`), include `display: 'summarized'` (guarded cleanly for models supporting adaptive thinking) so Claude Opus 5.5 / 5.6 stream real summarized thinking into `onThinking` and light up TIA's `Thought` neuron (and Chat/Interact thinking blocks). Verify with unit tests that the request body sends `thinking: { type: 'adaptive', display: 'summarized' }` and does not break non-adaptive models.

### 0.2 Eliminate Top-Right Stage Text Flicker (`TaiJobs.tsx`, `StageReadoutDrawer.tsx` / `TaiCompanion.tsx`)
- **Cause:** Sub-second in-turn tool reads (`desktop_context`, `web_lookup`, `memory`) briefly mount and unmount `TaiDoingLine` in `.taui-status-slot`, reading as an errant text flicker, while `StageReadoutDrawer`'s top-right HUD pill can shift width when `FOCUS` / `ENERGY` values change.
- **Fix:**
  1. Add a ~350 ms show-delay (debounce) before displaying transient foreground status lines in `TaiDoingLine` (`foreground = true`) so sub-350 ms reads never flash on the bare stage; cancel the timer cleanly if the tool finishes first.
  2. Lock `font-variant-numeric: tabular-nums` and stable minimum column widths on the compact `.tai-hud` readout items inside `StageReadoutDrawer` so live `FOCUS`/`ENERGY`/`FRAME RATE` updates never jitter horizontally.

### 0.3 Deflake `tests/ui-honesty/approval-resolvers.tsx`
- Replace its fixed 30 ms sleep (flagged in `v6.8.8.11/CLOSEOUT.md`) with a deterministic state/condition wait (bounded timeout), proving 0 failures across parallel runs just like `source-iterative-authority.tsx`.

## Gate A: The 3 `TIA Home` / iOS Companion Prep Asks + New Model Intake Pre-Flight

### A1. Cut the `hub.ts` Import Dragging 88 Hub Files Into TIA's Mind
- **Cause (`docs/ios-companion/TIA_HOME.md`):** `src/utils/tai/browser/webLookup.ts` → `src/utils/tai/analyst/live.ts` imports `src/utils/hub.ts` solely to recognize a model's name, dragging ~400 KB / 88 Hub files into TIA's mind bundle.
- **Fix:** Extract the pure model-name lookup table/helper into a lightweight leaf module (e.g. `src/utils/modelNames.ts` or similar zero-Hub-dependency file) imported by both `src/utils/hub.ts` and `analyst/live.ts`. Verify with a targeted import/bundle check that `src/utils/tai/host.ts` no longer pulls in `src/utils/hub.ts` at all, with zero runtime behavior change.

### A2. Canonical `ReviewCard` Record Per Finished Hub Job (`src/utils/hubReviewCard.ts`)
- Build one pure, typed `ReviewCard` builder + contract derived from `hub.ts` `ArtifactStatus`, `interactiveArtifact.ts`, and `hubJobStore.ts`:
  - `{ jobId, artifactId, revision, contentHash, kind: 'interactive-web' | 'document' | 'code' | 'answer', line, checks: { passed, of, notes }, workers, spentUsd, actions: ('accept' | 'revise' | 'reject')[], body }`
  - `contentHash` deterministically hashes the revision's artifact payload so Accept/Revise actions can verify they act on that exact revision.
  - Wire a clean selector/getter so Mission Control's Review surface (and future `.13` `TIA Link`) reads the same `ReviewCard` record.

### A3. Unified `"Needs Ty"` Event Bus (`src/utils/needsTy.ts`)
- Create one lightweight, typed `needs` event bus (`subscribeNeeds`, `emitNeed`, `clearNeed`, `activeNeeds`) carrying `{ id, kind: 'approval' | 'hub-decision' | 'hub-finished' | 'trigger' | 'booking', urgency: 'now' | 'soon', line, target: { space, view, id }, at }`.
- Wire emitters from: (1) Hub `needsYou` / user-started finished jobs (`src/utils/hubShell.ts` / `hubJobStore.ts`), (2) TIA waiting approvals / bookings (`standing/speakUp.ts` / `dispatch.ts`), and (3) clear the matching need automatically the moment the item is answered/settled.
- Keep existing native notification permissions/quiet-hours gates respected; clicking a Hub `"Needs Ty"` notice navigates straight to the exact job (not just generic `Today`).

### A4. New Model Intake Pre-Flight (No Regressions Before Ty's Live Smoke)
- Run `tests/live-session/ci-model-integration.ts` (or the model-integration suite) and inspect `src/components/NewModelsSpace.tsx`, `src/utils/modelIntegration.ts`, and `src/utils/integrationBatch.ts` to confirm the `"Integrate with the Hub"` flow works cleanly against current `v6.8.8.11` `main` (including `.11`'s automatic Paid Model Picker in TIA's rail picking up newly integrated Claude/Gemini models without manual rail edits). Fix any stale path or broken test found; do NOT alter the intake contract unnecessarily.

## Gate B: Hub › Mission Control › "New job, set up by hand" UI Redesign

Ty has attached the locked visual design screenshot (**`Hub › Mission Control › New job, set up by hand.png`**). Save a brief reference note if helpful, and rebuild Mission Control's **New Job Draft Workbench** (`HubBuildSheet.tsx`, `HubBuildCrew.tsx`, `HubAttach.tsx`, `HubMissionControlUI.tsx`, and its styles) to match this exact layout, hierarchy, and polish, **using LocAI's real `src/components/ui/` primitives, real data/stores, Light & Dark theme tokens, and zero new `scripts/design-rules-allowlist.json` entries**:

1. **Top Draft Header Strip:**
   - Left: Editable job title (`Untitled job`), status pill (`Draft`), and compact 7-stage lifecycle breadcrumb (`Draft · Team · Plan · Approve · Run · Review · Complete`).
   - Right: Live amber readiness chip (`Needs you: write the goal`, updating dynamically as goal/crew are ready), `Discard draft`, `Save as preset`, and primary `Create job` CTA.
2. **4-Card KPI Strip (`StatStrip`):**
   - `GOAL` (`Not written` / live summary + `Say what done looks like`),
   - `CREW` (`2 seats` / `Claude leads, GPT builds`),
   - `SOURCES` (live count + clip duration or file count),
   - `PLANNING ESTIMATE` (live `$min–$max` estimate + `Target $X.XX · Advisory / Hard stop`).
3. **Adaptive 2-Column Workbench (Full Canvas, No 1080 px Narrow Wall):**
   - Expands gracefully across Ultrawide (`≥1500px`) and Laptop (`1440px`), collapsing cleanly to 1 column on narrow viewports (`<1000px`).
   - **Left Column (~1.6fr):**
     - **Card 1, `What are we building?`:** `Job name` input, `Goal` textarea with live `0 / 4000` counter, and a compact inline footer bar for `Project` (`Standalone · job files only [Change]`), `Preset` (`[Choose]`), and `Carry on from` (`[Choose]`).
     - **Card 2, `What are they working from?`:** Source-category pills (`Project files`, `Roundtable`, `Repository`, `Audio clip`, `Earlier job`, `Something else`), inline **Audio Clip Trimmer** when an audio file is attached (header with clip range + `Clip ready` badge + `Details`, interactive waveform bar highlighting the selected range, `Play`, `Preview selection`, `0:00 / total`, `Start (s)` / `Stop (s)` inputs + `Selected` readout, `Re-cut the clip`, `Use the full file`, `Reset`, `Remove`), and clean dashed file dropzone (`Drop a file here — audio, a document, an image or a folder of notes` + `Choose a file`). Preserve every existing attachment capability cleanly!
     - **Card 3, `Build from a plan`:** Clean card with helper line (`Build a release against a frozen build plan and its release claims. The plan is hashed and read here; nothing is sent.`) and dashed Markdown build-plan dropzone + `Choose a file`.
   - **Right Column (~1fr):**
     - **Card 1, `Crew`:** Header with `Why this crew?` and `Presets` buttons; tinted provider seat cards (Lead, Implementer, etc.) with model subtitle and `×` remove button; `Add a seat` row (`+ V&V / QA`, `+ Researcher`, `+ Designer`).
     - **Card 2, `How should it run?`:** `Output` segmented pills (`Project files | Job workspace | Repository`), `Workers at once` (`1 | 2 | 3 | 4 | 5`), `You review` (`Final artifact | Every task | Off`) with live 1-line explanation, `Target $` numeric input + `Advisory | Hard stop` segmented pills with live 1-line explanation, plus `Full Send` and `Provider's own workspace` toggles with concise subtitles.
     - **Card 3, Resilience:** `Keep it going if a model stops` toggle, `If a worker stops` pills (`Ask me | Resume same worker | Cost-aware failover`), `Durable checkpoints` toggle, and `Resume in the same workspace` toggle.
4. **Visual & Functional Verification:**
   - Headless Chromium check in both **Light** and **Dark** at `1720px` and `1440px` confirming zero clipped controls, clean 2-column alignment, intact audio trimmer/source switching, and working Draft → Create Job flow.
   - Verify `npm run check:design` passes with zero new allowlist entries and `node scripts/boot-check.mjs` passes 100%.

## Testing, CI Push & Morning `RESUME.md`
1. Register new tests in `src/utils/bench/suites.ts` and log any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
2. Push Gate 0 and Gate A with `[skip ci]`, then make **one single CI-triggering push** after Gate B (and wait/record the green run if quick, or note the triggered run ID cleanly in `RESUME.md`).
3. Write a concise **≤10-minute morning `RESUME.md`** for Ty covering:
   - Visual check of **Hub › Mission Control › New job** (Light & Dark, adding a seat, dropping an audio clip/file, checking Planning Estimate).
   - 1-turn **Claude Opus 5.5 (`Effort: High`)** check confirming the violet `Thought` neuron now lights up live.
   - Ready-to-go green light for Ty's **New Model Intake** smoke on **Claude Opus 5.6** and **GPT-6.3 Astra** before we spec Session 2!

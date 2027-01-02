# v6.9 ("First Light") Session 3 — Test Bench & Cross-LocAI Header Alignment, Light-Theme Contrast Polish & Time-Driven, Size-Matched Historical CI ETA Bars

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/loving-wright-aojtfz` at tip `4441390a` (Session 2 CI run `52047515635` green on `92d77078`; `package.json` stays `6.8.8.14` until Gate Z).
2. **ZERO SWIFT CHANGES in Session 3:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/PLAN.md`, `docs/build-contract/v6.9/GATE_S2.md`, `src/components/LocalSurfaceHeader.tsx`, `src/pages/TestBench.tsx`, `src/styles/31-v6642.css`, `src/styles/36-v6661.css`, `src/styles/41-v6668.css`, `src/styles/78-ui-blocks.css`, `src/styles/101-v68812-s2b.css`, `src/components/tai/useTaiDock.ts`, `src/components/MessageContent.tsx`, `src/components/ActionsRunner.tsx`, `src/utils/actionsRuns.ts`, `src/utils/githubClient.ts`, `scripts/github/service.mjs`, `scripts/github/routes.mjs`, and `.github/workflows/sandbox-ci.yml`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
   - **CRITICAL:** Keep `src/pages/TestBench.tsx` and `src/components/ActionsRunner.tsx` 100% browser-safe (zero `scripts/` or `node:*` imports reachable from the browser bundle — `v68812-s2b-actions-runner.tsx` guards this!).
4. Save this kickoff verbatim as `docs/build-contract/v6.9/SESSION_3.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9/GATE_S3.md` (one row per item, DONE with file:line or NOT DONE with reason).
5. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate A → Gate B.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate A with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 3 push after Gate B and local verification pass. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate A: Cross-LocAI Header & View-Pill Alignment Sweep + Light-Theme Contrast & CodeBlock Polish

### A1. Move Test Bench's View Tabs Into the Canonical `LocalSurfaceHeader` (`src/pages/TestBench.tsx`, `31-v6642.css`, `36-v6661.css`, `101-v68812-s2b.css`, `src/components/tai/useTaiDock.ts`)
- **Problem:** Every other top-level tabbed LocAI space (`Squad`, `Global Ledger`, `Decision Lab`, `TIA › Check-up`, `About`) already publishes its view tabs into `StudioPageHeader` via `LocalSurfaceHeader`. **Test Bench** is the sole outlier drawing a sticky zero-height `.bench-head` floating right in the page body, colliding with `Workflow`/`Branch` labels on GitHub Actions and forcing fragile top-padding hacks.
- **Fix:**
  1. Replace `<header className="bench-head">…</header>` in `src/pages/TestBench.tsx` with `<LocalSurfaceHeader title="Test Bench" label="Test Bench views" surface="test-bench" active={active}>` rendering the four `<button role="tab" aria-selected={view === v} className={view === v ? 'on' : ''}>` pills (`New run`, `Runs (N)`, `Report`, `GitHub Actions`), matching `Squad`, `Global Ledger`, `Decision Lab`, `Check-up`, and `About`.
  2. Delete the legacy floating `.bench-head` / `.bench-views` / `.bench-view-btn` rules and `.bench-card:first-of-type { padding-top: 52px }` from `src/styles/31-v6642.css` and `src/styles/36-v6661.css`, and remove the `.gha { margin-top: 30px }` workaround in `src/styles/101-v68812-s2b.css` so Test Bench's body starts cleanly right under the canonical header with zero wasted band or overlap.
  3. **Update Mini-TIA dock obstacle rules & tests:** Remove stale `.bench-head` from `HEAD_STRIP` in `src/components/tai/useTaiDock.ts` (since Test Bench's tabs now live inside `.studio-pagehead`, which `HEAD_STRIP` already measures via `shownIn`!) and update `tests/mounted-ui/v68813-s5-dock-header.tsx` under Rule 19 (log in `docs/TEST_DISPOSITION.md`) to verify Mini-TIA clears Test Bench's `.page-header-nav` tabs inside `.studio-pagehead`.

### A2. Cross-Space Header Audit & Explicit Selected-Pill Rule (`docs/DESIGN_RULES.md`, CSS sweep)
- **Locked decisions (zero ambiguity):**
  1. **TIA body `Tabs` stay in the body:** Keep `TaiCapabilitiesWorkspace` (4 rooms + per-room help line), `TaiMemoryPanel` (below `StatStrip` KPIs so Memory stays visual-first), and `InsightsLab` (level-2 sub-switcher under Check-up's header tabs) in the page body. Keep Hub job-internal `.hub-tabs` inside the job card.
  2. **Selected pill rule (reconcile `DESIGN_RULES.md`):** Keep the **accent-tinted pill** (`.page-header-nav button.on`) as the single canonical selected style for top-level page-header navigation across all spaces (`Squad`, `Global Ledger`, `Decision Lab`, `Check-up`, `About`, `Test Bench`), and keep the **black pill** (`.ui-chip.is-selected`) for `ChipFilter` list filters. Update `docs/DESIGN_RULES.md` so that distinction is explicit and zero rules contradict.
  3. Audit all top-level header-row spaces (`Squad`, `Global Ledger`, `Decision Lab`, `Check-up`, `About`, `Test Bench`) at `1440px`, `1720px`, and `3440px` in Light & Dark themes (and narrow `820px` wrapping) to verify zero header collisions, zero clipping, and zero new `design-rules-allowlist.json` entries (run `node scripts/check-design-rules.mjs --update` if any grandfathered count shrinks!).

### A3. Light-Theme Contrast & CodeBlock Hit-Target Polish (Carried From S2 `GATE_S2.md`)
- **Light-theme contrast (`src/styles/78-ui-blocks.css`):**
  - Session 2 noted that in Light theme, `.ui-button--primary` (`#3b6cff` on `#ffffff` ≈ 4.1:1), `.ui-button--danger`, and `.ui-alert` (`var(--red)` on `var(--red-bg)` ≈ 3.7:1) read below WCAG AA `4.5:1`.
  - Deepen light-mode `--ui-accent` (e.g., `#2554e6` / `#2952d6` → ≥ 5.5:1 with `#ffffff`) and light-mode `--ui-danger` / `.ui-alert` text color (e.g., `#b91c1c` / darkened `--red` mix → ≥ 5.0:1 on `--red-bg` and glass surfaces), verifying Dark theme stays crisp and ≥ 4.5:1 as well.
- **CodeBlock buttons (`src/components/MessageContent.tsx`):**
  - Upgrade `Preview`, `Copy`, and `Download` buttons in `CodeBlock` from tiny `10px` / `16–18px` inline-styled buttons to crisp `min-height: 28px`, readable `12px` pill/quiet controls (consistent with `DistillPlanModal` and `DESIGN_RULES.md`, with proper `type="button"` and focus ring).

---

## Gate B: Test Bench › GitHub Actions — Time-Driven, Size-Matched Historical ETA Progress Bars

### B1. Publish Live Quick-Lane File Count Early in `sandbox-ci.yml` (`.github/workflows/sandbox-ci.yml`)
- **Why:** GitHub does not expose job logs until a job completes, so while `Probe stage sandbox-ci` runs (which is **78%–97%** of the entire run!), Test Bench has no live test-file count unless the workflow emits it upfront.
- **Clean, zero-risk addition to `.github/workflows/sandbox-ci.yml`:**
  - Right after `"The branch's last sandbox runs"` and right before `"Probe stage sandbox-ci (no post)"`, add a fast (~2–3 s) step **`Plan quick lane (size for live progress)`** that computes the exact planned count using the same base + carried files (`node scripts/quick-lane.mjs --plan-only --no-budget --json`, skipping gracefully on `LOCAI_FOCUS_FILES` focus runs where `focus` already names the files!), writes a tiny JSON summary `$OUT/plan-size.json` (`{ files, queue, serial, expectedMs, focus, base }` — zero secrets, pure counts), and uploads it immediately via `actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02` (`name: locai-plan-${{ github.run_id }}`, `retention-days: 1`, `if-no-files-found: ignore`, `continue-on-error: true` so it can **never** fail CI!).

### B2. Launcher Benchmark Cache & Live Plan-Size Reader (`scripts/github/service.mjs`, `scripts/github/routes.mjs`, `scripts/github/benchmarks.mjs`, `src/utils/githubClient.ts`)
- **Pure, fail-soft, loopback-only launcher module (`scripts/github/benchmarks.mjs` + `service.mjs` / `routes.mjs`):**
  1. **Extend `ACTIONS_READ` allowlist in `scripts/github/service.mjs`** cleanly for read-only artifact inspection:
     - `GET /actions/runs/<id>/artifacts?per_page=...`
     - Signed artifact ZIP download (`GET /actions/artifacts/<id>/zip` → redirect strictly validated to `https:` GitHub Actions storage hosts `actions.githubusercontent.com` / `blob.core.windows.net`, max `256 KiB`, extracted safely with `unzip -p` or pure Node ZIP reader — zero arbitrary writes, zero npm packages!).
  2. **Disk-cached historical benchmarks (`.locai/github/actions-benchmarks.json`, read-only on GitHub):**
     - Add `GET /github/actions/benchmarks?workflow=<file>` (mounted in `routes.mjs`, typed wrapper `readActionsBenchmarks(workflow, signal)` in `src/utils/githubClient.ts`).
     - Inspects recent completed runs (up to 30) for that workflow, **filtering out `cancelled` / `skipped` / `stale` runs** (keeping `success` and `failure` runs that actually ran to completion), and keeping `event` (`push` vs `workflow_dispatch`) separate so manual focus runs never pollute `push` averages!
     - For each finished `runId` not yet in the local disk cache:
       - Reads the run's jobs once to capture true **active job execution time** (`jobMs = sum or max of completedAt - startedAt` — NEVER `run.updatedAt - run.createdAt`, which includes 1-hour VM queue waits like run `51996937955`!) and `probeMs` (duration of the `Probe stage sandbox-ci` step if present).
       - For `sandbox-ci.yml`, streams the finished job log via existing `readJobLog(jobId, each)` and stops immediately on the **FIRST** line matching `/quick lane:\s+(\d+)\s+files in one queue[\s\S]*?then\s+(\d+)\s+alone/i` (NEVER matching `"Quick lane timing"` or inner test lines like `"6 files on 2 lane processes"`!), recording `files = queue + serial`.
       - Caches the immutable finished run record on disk (cap ~200 newest runs, atomic write) so completed runs are never re-fetched from GitHub again!
     - Rate/budget guard: cap log reads per request (e.g., backfill at most 8–10 uncached runs per request) so opening Test Bench is always snappy and never hammers GitHub's API.
  3. **Live run plan size (`GET /github/actions/runs/:id/plan`):**
     - Checks `GET /actions/runs/<id>/artifacts` for `locai-plan-<id>`. If present, downloads & parses `plan-size.json` and returns `{ files, queue, serial, expectedMs, focus }`; if not yet uploaded (still queued or running earlier steps, or a non-quick-lane workflow like `milestone-full-grid.yml`), returns `{ files: null }` cleanly (never an error!).

### B3. Pure Size-Matched ETA Estimator & Time-Driven Hero Progress Bar (`src/utils/actionsRuns.ts`, `src/components/ActionsRunner.tsx`, `src/styles/101-v68812-s2b.css`)
- **Pure estimator in `src/utils/actionsRuns.ts` (`estimateRunDuration`, `liveBarProgress`, `activeJobMs`, `queuedWaitMs`):**
  1. **Separate waiting vs. working time:**
     - Compute `queuedWaitMs` (`job.startedAt - run.createdAt` when `> 10 s`) and `activeJobMs` (`now - job.startedAt` for a running job, `job.completedAt - job.startedAt` for a completed job). Display active working time as the primary hero clock (with a quiet `waited Xm in queue` pill if it waited in queue > 15 s) so a VM boot delay never distorts elapsed time or ETA!
  2. **Size-matched historical ETA (`estimateRunDuration(run, benchmarks, liveFiles)`):**
     - Filter `benchmarks` to matching `workflow` AND matching `event` (and excluding `focus` runs when the live run isn't a focus run).
     - **When `liveFiles` is known (e.g., live `sandbox-ci` push):** Select the K nearest historical runs by `Math.abs(b.files - liveFiles)` (preferring runs within `±40%` of `liveFiles`, taking 3–6 nearest neighbors; if fewer than 2 exist within ±40%, take the 3–5 closest overall and scale/interpolate carefully). Compute `{ lowMs, midMs, highMs, sampleCount, fileRange: [minF, maxF], basis: 'size-matched' }`.
     - **When `liveFiles` is unknown (`milestone-full-grid.yml`, other workflows, or `sandbox-ci` before `plan-size.json` lands):** Match on `workflow` + `event` (e.g., last 5–8 completed runs of `milestone-full-grid.yml` → `~30–39 min`), returning `{ lowMs, midMs, highMs, sampleCount, basis: 'workflow' }`.
     - If fewer than 2 historical samples exist, return `null` (honestly falling back to step-count progress).
  3. **Time-driven Hero progress bar (`ActionsRunner.tsx` `RunBoard`):**
     - When `live && estimate && activeJobMs !== null`:
       - Compute smooth time-based percent: `Math.min(95, Math.max(2, Math.round((activeJobMs / estimate.midMs) * 100)))` (updates every second with `useNow(live)` — NEVER jumps to `100%` before GitHub reports `completed`!).
       - Show a crisp, honest ETA readout in `.gha-hero-foot` beside the step count (`X of Y steps`):
         - While within estimate: e.g., **`About 4 min left`** (or **`About 2–5 min left`**) + quiet basis line **`Typical 6–9 min · 5 similar runs (450–640 files)`** (or **`520 files · typical 7–10 min`** / **`Typical 30–39 min · 5 runs`** for Milestone Grid).
         - If `activeJobMs > estimate.highMs`: hold bar smoothly at `95%` and say honestly **`Taking longer than usual (+2m past 9m)`** — never negative remaining time!
     - When `live && !estimate` (no historical data yet, or queued before `job.startedAt`): keep the existing step-based progress (`done / total`) cleanly so existing stand-in tests with no history behave identically!
     - On completed runs: bar is `100%` (pass) or stopped at the failed step (fail), showing actual active job duration (`It took 3m 02s` + `files` pill if known, e.g., `58 test files`).

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`:
   - `tests/mounted-ui/v69-s3-header-and-contrast.tsx`: proves Test Bench renders its view tabs inside `LocalSurfaceHeader` (`[data-page-header-nav="test-bench"]`, zero `.bench-head` in DOM), verifies Mini-TIA clears Test Bench's header tabs cleanly, verifies light-mode primary/danger buttons & `.ui-alert` contrast tokens meet ≥ 4.5:1, and verifies `CodeBlock` buttons meet ≥ 28 px height.
   - `tests/live-session/v69-s3-ci-benchmarks.ts`: proves `scripts/github/benchmarks.mjs` parses ONLY the FIRST `"files in one queue ... then N alone"` line (ignoring `"Quick lane timing"` and inner test lines), excludes cancelled/skipped runs, separates `push` from `workflow_dispatch` focus runs, persists/reuses disk cache without re-reading finished logs, safely reads `locai-plan-<id>` artifacts within the `256 KiB` & host-allowlist guard, and proves `estimateRunDuration` / `activeJobMs` / `liveBarProgress` (including queued wait separation, nearest-neighbor size matching on Clod's 15 real measured runs, `95%` live cap, `"Taking longer than usual"`, and `milestone-full-grid.yml` workflow fallback).
   - Update `tests/mounted-ui/v68812-s2b-actions-runner.tsx`, `v68812-s3-ci-monitor.tsx`, `v68812-s2b-actions-layout.tsx`, and `v68813-s5-dock-header.tsx` under Rule 19 where needed (especially verifying `TestBench.tsx` still imports zero `scripts/` or `node:*` modules, and running `v68812-s2b-actions-layout.tsx` in headless Chrome at `820 / 1440 / 1720` Light & Dark!).
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries; `--update` if any grandfathered violations shrank!)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
3. Write `docs/build-contract/v6.9/GATE_S3.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` noting **zero Swift changed** plus a **≤5-minute Mac check** (pull, restart launcher for the new `/github/actions/benchmarks` & `/plan` routes, verify Test Bench's tabs sit cleanly in the left header row with zero overlap on `Workflow`/`Branch`, check light-theme button/alert contrast & CodeBlock buttons, and inspect Test Bench › GitHub Actions historical durations + live size-matched ETA bar on a short focus/push run!).
4. Make **one single CI-triggering push** on `claude/loving-wright-aojtfz`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`). Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

Target total time from start to final push: 45min - 1hr (goal, not a requirement)

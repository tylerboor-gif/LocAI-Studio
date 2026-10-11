# LocAI v6.6.6.4 — Hub Recovery, Decisioning & Artifact Runtime II

**Baseline:** `LocAI-studio_v6.6.6.3.zip` (sha256 `3dae8824…4b95c`) · **Plan:** `LocAI_v6_6_6_4_HUB_RECOVERY_DECISIONING_ARTIFACT_RUNTIME_II_BUILD_PLAN.md`
**Qualification:** `docs/qualification/v6.6.6.4-qualification.md` · **Owner smokes:** `docs/V6_6_6_4_OWNER_SMOKE.md`

This file is the current authority for what changed and how the changed parts work. It supersedes the v6.6.6.3 notes for the areas below.

---

## 1. Hub execution truth (Gate A)

- **Authority:** `hub.ts` keeps one `ActiveAttempt` per live task, keyed `jobId::taskId`. Job-level surfaces call `jobActivity(jobId)`, which derives from *all* of the job's attempts (memoised per version for `useSyncExternalStore`).
- **Visual state:** the one mapping from runtime truth to visuals is `taskLiveState(task, attempt)`:
  - `live` needs a running attempt **and** a `doing` task, so a blocked task can never look busy;
  - queued recovery is `queued`.
- **React bindings:** `utils/useHubActivity.ts`.
- **Live burn:** idle reads `$0.00/min`. While any request is live the cell stays live, showing the settled 5-minute rate, or "in flight" when nothing has settled yet. Queued recovery spends nothing.

## 2. Mission Control composition (Gate B)

- **Title row:** `usePublishBanner('hub', …)` publishes `mc-compose` beside the heading. It holds the job title, one `MissionStateChip` from `missionState()`, the compact `StageStrip`, and the **unchanged** `Scoreboard`.
- **Sticky bar:** `hub-job-sticky hub-actions-bar` holds actions only (tabs, action cluster, approval summary), with no slab surface.
- **Former bands:** each is now a `ContextChip` (`components/MissionHeader.tsx`) whose popover holds the same JSX, handlers and data attributes as the band did.
- **Review Required:** `ReviewRequiredPanel` carries the reason-required override.

## 3. Closing review lifecycle (Gate G)

- **Phase:** `closingReviewBlocksCompletion(job)` gives the `review-required` phase.
- **Owner Stop:** remains only `ownerStoppedAt`. `status: 'stopped'` is the scheduler's mechanical "not running".
- **Repair:**
  - `needs-repair` calls `queueClosingReviewRepair()`: one bounded repair (the job's `maxRepairs`) routed through the capability gate, followed by a rerun under the same consent.
  - `admitRepairUnderConsent()` re-stamps the approved fingerprint only if the plan was clean immediately before, so an owner edit stays dirty.
- **Override:** `overrideClosingReview(jobId, reason)` records an override beside the untouched review.

## 4. Model contract & census (Gates D, E, F)

**Provenance, not defaults.**
- Every return from `temperatureFor` / `effortFor` / `thinkingFor` carries a `basis`: `observed | documented | family-rule | transport | fallthrough`.
- Wire values are byte-identical to v6.6.6.3 across 132 model/option cases.

**One answer per model.**
- `hubModelContract(provider, model)` composes, without copying, these sources:
  - `resolveModelContract`,
  - `modelCapabilities`,
  - `toolCapabilities`,
  - `modelProfile`,
  - `audioWorker`,
  - `hubPlanContract`,
  - `pricing`.
- It reports tri-state facts with their sources, the controls, the exclusions between controls, and any unknowns or contradictions.
- `basis: 'fallthrough'` is **Unknown** and is never offered as a control.

**Incumbent profiles.**
- Image input that isn't recorded is Unknown (it used to be a hard-coded `false`).
- Function calling comes from the verified `supportsTools` allow-list (it used to be `true` for everyone).
- Static profiles self-seed on first use, and never overwrite live ones.

**Census.**
- `utils/hubRoster.ts` defines `MODEL_CATALOG_SOURCES`: provider, kind, surfaces and status per catalog.
- `PLANNED_MODELS` takes future integrations.
- `registerLiveModels()` is called by App when live catalogs load.
- `tests/v6664/gate-d-census.ts` writes `docs/qualification/v6.6.6.4-model-census.json`. It covers 64 models, 37 of them Hub-selectable, and fails if a model list is added without being registered.

**Parameters.**
- `HubRole.requestedModelConfig` (LocAI vocabulary) is set by `setRoleModelConfig`. This is execution policy, so it never stales an approved plan.
- At send time, `resolveHubRequest()` → `resolveProductionRequest()` runs, and dropped fields are recorded with reasons on `task.requestConfig`.
- The UI is `components/HubRoleControls.tsx`.

**Planner.**
- `taskRequirements()` and `workerFitness()` rate each worker `proven | unproven | unfit`.
- Unfit blocks approval. Unproven is disclosed, and the task moves to a proven worker when one exists.
- `PlanNormalization` records are persisted on the job.
- The planner may declare `tools` and `structuredOutput` per task.

## 5. Deliverables & tablature (Gates H, I)

**Contract.**
- `ExpectedArtifact { kind, path, shape, required, authority }` is resolved through `expectationOf()`, which also honours the legacy `artifactFile`.
- `effectiveChecks()` implies each file's own check.
- Shapes live in `utils/artifactShapes.ts`: tablature, markdown-document, json, html-page, svg.

**Status.**
- `ArtifactStatus` tracks `produced / pathExists / shapeValid / authority` separately, with `contentSha256 → previousSha256 → revision` lineage.
- The task that owes a file must write it; existing bytes from an earlier task don't count.
- `unsatisfiedArtifactExpectations()` is path-scoped and decided by the latest revision. Its defects feed the closing-review repair loop with no Lead call.

**Repairs.**
- A repair inherits the whole obligation.
- `writeScope` is the owed path only, enforced by both write paths through `writeScopeRefusal()`.
- Contained code jobs are deliberately not filename-scoped.

**Standalone writes.** Jobs with Output = job workspace now offer `write_file` / `edit_file` into the job workspace; previously they offered no write tool at all. The v6.6.6.3 reply→file materialization is removed.

**Tablature split.**
- `splitListenAndWrite()` splits the work: the listen task is `listenOnly` and returns evidence, and the writer is text-only and routed to any proven writer.
- Audio tasks receive upstream files inline via `upstreamFilesForListener()`.
- Transcription evidence passes at up to 12k characters.

## 6. Artifact Runtime II website preview (Gate N)

Built on Slice 0, with the sandbox, security policy, bridge protocol and state limits unchanged.

- **Minting:** `finalizeStandaloneInteractiveArtifact()` mints and revises from the job workspace. It records on `job.artifacts` only and pins every revision with `pinArtifactSnapshot`.
- **Records:** `jobArtifactRecords()` is owner-aware.
- **Capabilities:** `declaredBridgeCapabilities()` derives `state.read` / `state.write` from the site's own bridge calls, for Project and Standalone alike. The host still validates every request.
- **Viewer:** `ArtifactViewer` accepts a job owner and renders **pinned bytes only** for Standalone.
- **Entry point:** "Open preview" appears in the job's Outputs.
- **Fixture and preset:** `src/data/artifactRuntimeFixture.ts` and the `runtime-ii-website` preset.
- **Out of scope:** no deployment and no Interact actions.

## 7. Global Ledger, pricing & decisioning (Gate M)

- **Decisioning:**
  - `recommendModels()` is extended, not duplicated.
  - Hard `requires` needs are judged by the model contract, and Unknown is ineligible.
  - Evidence from the same task class comes first; cross-class evidence counts at half weight, and the reason says so.
  - Cost-to-success and repair history are small, confidence-weighted and explained.
  - `recommendationId` and override tracking are unchanged.
- **Telemetry:** `aggregateLessons()` accepts `taskClass / roleId / provider` scope filters. Absent filters behave exactly as in v6.6.6.3.
- **Leaderboard:**
  - `leaderboardRows()` / `sortLeaderboard()` report every dimension.
  - The composite `evidenceScore = performance × confidence` is shown with its factors.
  - Rows with no measurement sort last, never as zero.
- **Pricing:**
  - `utils/pricingProvenance.ts` holds the official source and as-of date per table, plus computed freshness (fresh ≤14 days, aging ≤45, then stale; no date means unverified).
  - `recordPriceVerification()` logs an audited re-check and never edits a rate.
  - Rates are text-token only; other units are listed separately.
- **Change record:** `src/data/priceChangeLog.ts` is append-only (from → to, when, source, table). `rateAsOf()` re-prices history at the rate the table held then.
- **UI:** `components/HubLedgerEvidence.tsx`.

### Live price refresh — 22 Sep 2026

| Provider | Result |
|---|---|
| OpenAI | gpt-6-astra and gpt-5.6-sol match. **gpt-5.3-codex corrected: Unknown → $1.75 / $14 / $0.175 cached** (recorded in the change log). gpt-5.6-sol's $4/$20 is promotional through at least 2026-11-21 (standard $5/$30). gpt-5.5, 5.4, 5.4-mini, o4-mini, o3 and gpt-audio-1.5 are not on the current page and were not re-verified. |
| Anthropic | No change. Sonnet 5's $2/$10 is now the permanent standard price. Fable/Mythos 5.1 cache hits at 0.025× were already applied. |
| Gemini | No change. 3.6–3.8 Flash $0.75/$3.75 is introductory through 2026-12-31, then $1.50/$7.50. |
| xAI | Input and output rates match. Cached rates for grok-4.5 and 4.3 were not confirmed first-party and stay Unknown. grok-4.20 is reported inconsistently by secondary sources and was left unchanged. |
| Kimi | Not re-checked this pass (recorded 2026-09-08). |
| DeepSeek, Z.ai, Alibaba | Not re-checked; shown as **unverified**. |

## 8. Test Bench evidence integrity (Gate L)

- **Earned labels:** `tests/support/evidence.ts` watches each check. If a check reads a source file or pattern-matches source text, a behavioural label is downgraded to `source-static`.
- **Mechanisms:** `bench/assertions.ts` records a `mechanism` for each check. `earnedKind()` re-labels static and helper evidence, and the grader explains when only weak evidence was offered.
- **Release gate:** `source-static` and `helper-unit` can never satisfy a behavioural claim, so a RELEASE is refused on them.
- **Honest static checks:** use `provesStatic()`.

## 9. Clear draft & handoff (Gates C, J, K, O)

- **Clear draft:**
  - `draftClearBlockers()` is the one eligibility authority. Unpriced calls, spend, started tasks, artifacts, reviews and execution events all disqualify.
  - `clearDraft()` removes only the draft, its own files and the pending handoff.
- **New job:** an explicit ＋ New job discards an unsubmitted handoff, fixing a leak found by the J/K/O regression.

## 10. Carry-forward / deferred (owner-approved)

- **Owner-approved deferrals:**
  - website deployment (Interact trust ladder),
  - chess against Grok,
  - Gemini provider modernization,
  - paid provider canaries by the builder.
- **Also deferred:** the Artifact Runtime II model/tool invocation capability.
- **Pricing follow-ups:**
  - first-party re-check for Kimi, DeepSeek, Z.ai and Alibaba;
  - cached rates for grok-4.5/4.3;
  - a first-party grok-4.20 rate;
  - re-verifying OpenAI's older rows.
- **Census follow-ups:** 23 image/video/Codex models have no capability profile (reported Unknown), and the census lists Unknown facts to verify, such as Kimi K2.x temperature and glm-5.3 / o4-mini function calling.

---

## Corrective reissue: owner smoke findings (same version, 6.6.6.4)

This is a targeted reissue. It adds no new features, and all v6.6.6.4 proofs still pass unchanged. The regressions are in `tests/v6664r/` and run with `npm run test:v6664-reissue`.

### Repair artifact bookkeeping (defect)

- **The defect:** `requestScopedRepair()` and `queueClosingReviewRepair()` seeded a repair's `producedFiles` with the parent's files. A repair therefore looked like it had delivered before it had written anything.
- **Now:**
  - Repairs start with `producedFiles: []`.
  - `repairFileNames` (read) and `writeScope` (write) define what a repair **may** touch.
  - Only the real `write_file` / `edit_file` / project-write paths append to `producedFiles`.
  - The verifier assigns revision lineage (`contentSha256 → previousSha256 → revision`) only when the task actually wrote the owed file. A no-op leaves the lineage exactly as it was.
- **Regression proofs:** `v6664r.r.*` covers a valid owed file followed by a prose-only repair: the obligation stays open, no new revision is minted, the file is unchanged, and the web artifact stays at r1. These tests **fail on the original v6.6.6.4 source and pass now**.

### Mission Control polish

- **Per-crew spend:** the scoreboard is an `auto 1fr` grid. The Gate A active-workers label joined every live task title and grew the `auto` column until the role lanes collapsed. The label is now bounded (ellipsis, full text on hover), and the lanes keep a 260px floor. Aggregate metrics are unchanged.
- **Header order:** Job title → Standalone/Project → current state chip, left-justified, with the stages after.
- **Crew cards:** the read-only *Capabilities / controls* disclosure is removed. `RoleModelControls` already shows the same facts as working controls.
- **Lead planning:**
  - `--accent` is grayscale in this app, so the old glow read as faint gray. A dedicated `--planning` tone (both themes) now drives three places: the header chip (larger, filled, ringed), the Lead card, and the **Lead swimlane** (`hub-lane.is-planning`), which is new.
  - Under reduced motion there is no pulse; the full ring and raise stay.
- **Live plan-flow tasks:**
  - `.hub-flow-track` scrolls horizontally, which clips vertically, so the v6.6.6.4 scale and lift were being cut off.
  - Live nodes now grow **in layout** (width 210 → 240px, more padding), lift inside a padded track, and pulse with a matching stronger ring. Every parallel live node gets this treatment.
  - Queued and blocked tasks never match `.is-live`.
- **Styles:** `src/styles/38-v6664-reissue.css`.

### Global Ledger containment

- **Panels:** every Leaderboard and Published Pricing section is a `ledger-panel`, using the same recipe as the existing Ledger panes. That covers the intro, controls, sources, text table, units table, change record and notes, so nothing prints onto the backdrop.
- **Source cards:** they use `minmax(min(100%, 300px), 1fr)`, `min-width: 0` children and `overflow-wrap: anywhere`. Long notes clamp to three lines with "more" to expand.
- **Image, video and audio services:** now a contained table with billing units and provider links, replacing the loose list.

### Carry-forward found while packaging the reissue: identity ordering hazard

- **What:** `scripts/release-package.mjs` computes the tree identity in `buildManifest` walk order but the ZIP identity in full-path code-unit order.
- **When they diverge:** whenever a sibling folder's name equals another's plus a character that sorts before `/`, for example `tests/v6664` beside `tests/v6664-reissue`.
- **Effect:** the packager then refuses a correct tree, and it fails safe.
- **For this reissue:** the folder was renamed to `tests/v6664r`.
- **Proper fix (deferred on purpose):** sort both sides, and Bench `identifyInput`, by one explicit comparator. That changes how identity is computed everywhere, so it belongs in a planned release rather than a corrective reissue.

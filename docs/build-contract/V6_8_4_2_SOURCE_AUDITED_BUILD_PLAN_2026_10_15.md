# LocAI Studio v6.8.4.2 — Source-Audited Build Plan
## TAI Experience · Financial Observatory · Hub / Ledger Integrity · Evidence Hygiene

**Status:** **OWNER-APPROVED QUALIFIED v6.8.4.1 SOURCE BASELINE BOUND** / SOURCE-AUDITED v6.8.4.2 BUILD CONTRACT PREPARED / **BUILD EXECUTION NOT YET AUTHORIZED**  
**Prepared:** 2026-10-15  
**Target builder:** Cloud-Sol (Codex), after separate owner authorization for v6.8.4.2 execution  
**Owner approval:** Plan is a draft handoff; no source edits, tests, storage migration, branch operation, merge, cloud inference, release, or provider spending authorized merely by possession of this file.  
**Version target:** `6.8.4.2` (actual version bump at delivery).  
**Repository:** [`tylerboor-gif/LocAI-Studio`](https://github.com/tylerboor-gif/LocAI-Studio)

## 0. Freeze the facts, THEN bind the baseline

### 0.1 Qualified baseline — source bound; externally held receipt hashes pending

Cloud-Luna's final screenshot reports **one complete, uncached, independently executed 17-suite run: 248/248 test files PASS, 0 FAIL / reused / skipped / unknown / not-run, runner exit 0**. It reports a clean checkout, 248 per-file logs, checksum-verified evidence archive, and preserved original 240/248 failure/recovery receipts. The owner explicitly authorized qualified baseline promotion. **GitHub confirms the EXISTING stable baseline branch was advanced by non-force, expected-SHA, forward-only fast-forward and read back at the identical qualified SHA.** See the promotion record in [Issue #52](https://github.com/tylerboor-gif/LocAI-Studio/issues/52#issuecomment-6203759861).

**Exact approved SOURCE baseline (not an official release tag):**

```yaml
baseline_release: "6.8.4.1"  # source baseline/version; NOT official RELEASE
baseline_approved_branch: "v6.8.3.2"  # existing stable baseline REF NAME retained (historical name)
baseline_qualified_branch: "fix/v6.8.4.1-r3-qualification-recovery"
baseline_qualified_source_sha: "c856114b522517e9fb75e5ab96e066ea7be484b5"
baseline_qualified_tree_sha: "9a6908905f7991457a183034a4670bee8b6cc7e5"
baseline_source_inventory_sha256: null  # PENDING: exact Luna source-inventory manifest digest, not Git tree SHA
baseline_qualification_run_id: null  # PENDING: Luna's actual runner ID or timestamped unique run key
baseline_qualification_report_path: null  # PENDING: immutable path/URL to Luna final 248/248 report
baseline_qualification_report_sha256: null  # PENDING: digest of actual Luna report bytes
baseline_evidence_bundle_sha256: null  # PENDING: digest of actual Luna full-grid bundle
baseline_grid_result: "17/17 suites; 248/248 executed PASS; 0 FAIL/reused/skipped/unknown/not-run; exit 0"
baseline_owner_acceptance_reference: "https://github.com/tylerboor-gif/LocAI-Studio/issues/52#issuecomment-6203759861"
baseline_promotion: "fast-forward v6.8.3.2 c2669433193e2313464ae45b61180feda8bd6362 -> c856114b522517e9fb75e5ab96e066ea7be484b5"
baseline_final_receipt_or_docs_commit: null  # not present in GitHub as of 2026-10-15; do not assume source HEAD changed
baseline_app_build_authorized: false
baseline_qualifier: "Cloud-Luna; final owner-presented screenshot; original receipt files in Luna workspace"
baseline_owner_summary_screenshot: "LUNA_FINAL_QUALIFICATION_OWNER_SUMMARY.png"  # Report SUMMARY SCREENSHOT ONLY, not underlying machine report
baseline_owner_summary_screenshot_sha256: "f6fc64cb57c58f1e4e7c683a26577332b03c314f66e5a95efa113162d1b449a5"  # PNG bytes; not qualification archive SHA-256
target_working_branch: "feat/v6.8.4.2-tai-ledger-observatory"
```

**Final qualification summary attachment (owner-provided 2026-10-15):** `LUNA_FINAL_QUALIFICATION_OWNER_SUMMARY.png` is included in this handoff (SHA-256 `f6fc64cb57c58f1e4e7c683a26577332b03c314f66e5a95efa113162d1b449a5`). It captures Luna's final statement that the **single authorized, full, uncached run** completed **17/17 suites and 248/248 files PASS**, runner exit **0**, with **all 248 per-file logs** present; the report and archive links were offered in Luna's workspace and the **evidence checksum manifest verified successfully**. Luna states the qualification checkout was clean at the frozen SHA after two generated qualification-index documents were diff-captured and restored; the previously failed 240/248 run and R2 comparison remain separate and unchanged. The owner-live pending Apple barge-in and two accepted UI deferments are preserved. **This PNG is a screenshot of the final summary, not the final report itself or its checksummed machine-readable evidence.**

**Evidence distinction:** GitHub currently contains the original recovery README/targeted receipts and source commit. Luna's **final** report, full-grid archive, archive checksum file, complete per-file logs and source-inventory SHA-256 have **not been uploaded to this conversation or independently read here**. The 248/248 outcome and verified checksum are **Luna-reported and owner-presented**, while branch identity/tree/promotion are **independently GitHub-verified**. The missing digest/path/run fields above are intentionally `null`, not fabricated. Source Git SHA and tree SHA are Git object identifiers, **not** substitutes for the unavailable actual SHA-256 values.

**Historically preserved prior failed run:** Original R3 independent grid (17 suites, 248 executed, 240 PASS / 8 FAIL) remains an immutable failed attempt; seven failures reproduced on frozen R2 and one was R3-specific. The separate qualification-recovery commit addressed test/metadata-only defects. The later **final 248/248 clean qualification** is a distinct run against that recovery commit, not a reinterpretation of the earlier failure. R3 production fix source `a35e0a0cd50ca538d48558b0589cee5324557ab1` is retained as its parent.

**Baseline binding gate (A0): SOURCE SHA/tree and owner authorization COMPLETE.** The source audited for this plan is **exactly** the qualified/promoted source, so no application-code delta addendum is required. Before Sol **executes** v6.8.4.2, collect Luna's immutable final-run report, source-inventory manifest and checksum file and populate the `null` provenance fields, independently verify those receipts and compare source inventory. Do not claim full evidence-chain handoff complete until then; do not re-run the 248-file grid to compensate for missing document links. A later docs-only receipt commit must be separately recorded and **must not be confused with the qualified source SHA/tree**. If a ref moves unexpectedly, stop and recheck against the **fixed SHA**, not an arbitrary HEAD. No application/financial authority changes, Git rewrites or source-version bump were part of promotion.

### 0.2 Binding precedence and authority

1. Actual owner-accepted baseline + frozen qualification evidence.
2. This plan's owner decisions, including **approved Ledger Option 2** and provider-tint refinement.
3. Current implementation / canonical economic contracts and existing source-of-truth providers.
4. Current LocAI shared design tokens, `LOCAI_DESIGN_SYSTEM.md`, `LOCAI_UI_UX_SKILL.md`, accepted Interact/xAI primitives.
5. Historical plans and generated mockups, **only** as annotated references.

Where these differ, **never silently resolve** a source/authority conflict in favor of a visual mockup. The owner chooses.

### 0.3 Locked owner decisions / preserved v6.8.4.1 wins

**Design chosen:** The owner's **second** Global Ledger/Financial Observatory mockup for **information hierarchy and visual treatment**, evolved using **actual LocAI provider-specific colors**. Package references:
- `LEDGER_OPTION_2_INFORMATION_ARCHITECTURE.png` — accepted second concept's content architecture.
- `LEDGER_APPROVED_PROVIDER_TINT_REFERENCE.png` — later approved provider-colored refinement.

**EXPLICIT EXCLUSION:** Replace neither LocAI's existing left navigation nor the global top bar with the psychedelic/faux-product navigation drawn in those images. This is the **existing Global Ledger tab**, not a new Accounts app. The generated charts, model names, budgets, monetary totals, token counts, forecasts, transaction examples, percentage improvements and suggested savings are fictional composition examples—**NOT** source data, billing facts, price authorities, or mandatory unsupported product features. No further speculative design rounds are necessary unless actual-source constraints make one materially necessary.

**Preserve owner-accepted** big Gemini Event Horizon Start/Stop smoothness (R3 cross-wallet fix), Gemini Free native barge-in, Qwen+Apple visual smoothness, mini docking and corrected ring flicker, accepted Black point, Apple installed voice roster, Hub action-button sizing/row alignment, Worker inspector close, tier-specific Free/Paid consent, financial Governor semantics, and retained Tesseract artifact/verification provenance. Earlier **Qwen+Apple deliberate barge-in remains owner-live unconfirmed**—not an implicit 6.8.4.2 audio rewrite and not a PASS.

**Scope tickets:** [#1 backlog](https://github.com/tylerboor-gif/LocAI-Studio/issues/1), [#7 artifacts](https://github.com/tylerboor-gif/LocAI-Studio/issues/7), [#13 optimization evidence](https://github.com/tylerboor-gif/LocAI-Studio/issues/13), [#26 test/evidence efficiency](https://github.com/tylerboor-gif/LocAI-Studio/issues/26), [#37 composer](https://github.com/tylerboor-gif/LocAI-Studio/issues/37), [#41 Ledger design](https://github.com/tylerboor-gif/LocAI-Studio/issues/41), [#52 R3 accepted exceptions](https://github.com/tylerboor-gif/LocAI-Studio/issues/52), [#53 Hub first entry](https://github.com/tylerboor-gif/LocAI-Studio/issues/53). Do not close any issue automatically.

---

## 1. Source audit — independently inspected before the build plan

**Source-audit basis:** The following observations are source-supported in the exact qualified/promoted v6.8.4.1 source (Git tree `9a6908905f7991457a183034a4670bee8b6cc7e5`). Source paths are the current reality, not permission to edit unrelated callers.

| Subsystem | Real owner / path | Verified behavior and engineering consequence |
|---|---|---|
| Ledger memory and persistence | `src/utils/ledger.ts` | `RING=4000`; `getLedger()` exposes a bounded in-memory row array. `ensureLedgerLoaded()` obtains `idbKeys('ledger:')`, **lexically sorts keys, takes last 4,000, then sorts the loaded values by `at`**. Mixed `economic-*` and timestamp IDs mean this key order cannot be presumed to mean the most recent 4,000 *chronological* events. Persistent storage and UI memory are different scopes. |
| Ledger writes and execution telemetry | `src/utils/ledger.ts` → `src/utils/telemetry.ts` | `recordLedger()` invokes `recordExecution()` **before** its `usd>0`/unknown filter or in-memory-ID replacement. Re-projecting a historical economic request can create repeated execution telemetry unless a separate idempotent contract prevents it. **Risk verified; historical duplicates/data loss not yet proven.** |
| Ledger storage backend | `src/utils/idb.ts` | Shared IndexedDB database `grok-studio`, object store `images`, generic `ledger:` keys. `idbKeys()` lists keys; `idbGet()` and ordinary `idbPut()` are fail-soft, while strict storage helpers exist for authority-critical writes. Do not casually introduce destructive IndexedDB schema migration or pretend fail-soft writes provide strong confirmation. |
| Hub budget projection | `src/utils/hub.ts` ~1469–1505, `src/utils/durableBudget.ts` | R3's wallet-scope filter ignores unrelated TAI wallet publications. On Hub-owned wallet updates `projectJobEconomics()` still checks its bounded Ledger index, may call `recordLedger()` for evicted older request IDs, then emits/persists job state. Protect the R3 filter; investigate actual Hub-owned ring churn separately. |
| Cold Hub entry | `src/utils/hub.ts` ~1520–1555 | `ensureJobsLoaded()` reads one job-list record, **awaits `hydrateBudgets()` sequentially per job**, emits loaded jobs, then calls **one explicit `projectJobEconomics(() => true)`**. This is a plausible startup workload, NOT yet a measured cause of #53 stutter. |
| Spend view computation | `src/components/HubGlobalLedger.tsx` | `useSyncExternalStore` subscribes to Ledger/telemetry and jobs, loads all job attempt ledgers with a `Promise.all(jobs.map(loadLedger))` effect, computes executor economics and builds 30-day bars with **two `ledger.filter(...).reduce(...)` passes for each day**. Costs/coverage currently reflect in-memory windows. Replace repeated render-time preparation with honest, scoped read models rather than new billing authority. |
| Provider actual reconciliation | `src/components/ProviderFinance.tsx`, `src/utils/providerFinance.ts` | Actual amounts are separately recorded owner/provider snapshots with provider, account/region and period scope. `reconcileFinance()` compares them with LocAI estimates/settlement; it does **not rewrite** request receipts. Never put actuals, estimated, derived and unknown numbers into one unlabeled “Total spent.” |
| Existing Ledger views | `src/components/HubLedgerEvidence.tsx`, `src/components/LedgerCharts.tsx`, `src/components/RequestTracePanel.tsx` | Header nav currently owns **Spend / Lessons Learned / Leaderboard / Published Pricing**. The chart code explicitly avoids plotting Unknown as $0 and uses same filtered rows as table. **Preserve all four views, learned-evidence strength, published pricing authority and drilldown contracts** when refreshing Spend. |
| Provider tint authority | `src/providerTints.ts` and styles `01-base.css` | `PROVIDER_TINT`/`PROVIDER_TINT_SOFT` define actual colors. Canonical e.g. `gemini #3b82f6`, `gpt #0e9384`, `anthropic #a8482a`, `xai #6b7280`, `kimi #ff1f6b`, `deepseek #4f7cff`, `zai #7c6cff`, `alibaba #ff6a00`. Normalize provider aliases via existing utilities; **never copy image-generated made-up brand colors or invent per-view hexes**. |
| TAI settings ownership | `src/components/tai/TaiCompanion.tsx` ~160–193, ~390–430, ~560–600; `src/pages/TestLab.tsx` | `TaiCompanion` owns session-scoped `quality`, `volatility`, `calm`, `horizon` state and `controlsNode`. `TaiStage` currently wraps `controls` under right-rail `Visualization & advanced graphics` disclosure, while left context is supplied through `context` and the right rail via `renderSettings(...)` portal in `TestLab`. **Move the existing control node, not clone its state**. |
| TAI conversation/session | `src/components/tai/TaiConversation.tsx`, `src/components/TaiTranscriptHistory.tsx` | Conversation `sessionPanel` shares the same right rail; native/correct Free versus Paid tier consent lives here. Transcript-history uses a native checkbox with `role=switch` for local retention; provenance is nested raw JSON in `<details>`. Leave stored settings/consent/receipt logic unchanged while reorganizing presentation. |
| Composer authority | `src/components/LabComposer.tsx`, `src/utils/testLab/useLabComposer.ts`, `src/pages/TestLab.tsx` | The full TAI stage renders `<LabComposer ... quick />` through `TaiConversation` and one `useLabComposer` owner. `COMMANDS` derives from existing destination registry. Slash commands fill **unsent drafts**; `say()` / `navigate()` remain explicit. `TaiCompanion` places it in `.taui-composer`. Style it, **do not create a second dispatcher**. |
| Composer/rail CSS | `src/styles/62-v684-tai-context.css`, `src/styles/51-v681-tai.css`, current other `.taui-*` rule owners | A bounded fixed-position voice popup already exists; `TaiConversation` uses `taiVoiceMenuRect`. The rail still exhibits owner-observed **horizontal scrolling**; eliminate actual overflowing descendants, do not hide them with global `overflow-x:hidden`. Composer's styling spans multiple files—resolve cascade ownership before editing. |
| Hub artifact action duplication | `src/components/HubWorkspace.tsx` ~645–676, ~775–815, ~1216–1245; `src/components/ArtifactViewer.tsx` | `renderArtifactResult()` produces Open Artifact/Create Revision/Chain/Inspect/Verification/Lineage. The *same result card* is supplied as `ArtifactViewer.headerSummary` while the artifact stage is already open. Independent top sticky actions also include Chain. **Two component owners render competing actions**. Preserve stage mounting across WBS/Timeline/Log, acceptance evidence and inspector navigation; adapt contextual action ownership rather than CSS-hide buttons. |
| Existing tests | `tests/mounted-ui/{global-ledger,ledger-visuals,ledger-containment,tai-composer,tai-companion,tai-rail-legibility,hub-artifact-presentation,hub-toolbar-consolidation}.tsx` plus relevant `tests/provider-wire/`, `tests/storage-integrity/`, `tests/bench-integrity/` | Mature targeted suites already exist. Select affected tests only, add minimal new >4,000/history/presentation claims, preserve all old passes and full-grid authority for independently authorized Luna. |
| Qualification bloat — measured at audited tree | Git tree inventory | **7,460 tracked blobs / ~270.6 MB uncompressed; `docs/qualification/`: 5,809 blobs / ~246.3 MB; 201 PNGs ~128.1 MB; six `tar.gz` bundles ~50.7 MB.** Remaining ~67.5 MB under that directory includes logs and other reports. This validates the owner's ~200MB archive versus ~9MB slim ZIP result, but is NOT a declaration that those files are disposable. |

**Key correctness nuance:** A 4,000-row UI window is not evidence that IndexedDB has erased older history. Conversely, a `getLedger()`-based “all-time total” **cannot truthfully assert complete history once more than 4,000 eligible rows exist**. We must repair read scope and idempotency without mutating authority or sweeping historical duplicate evidence under the rug.

---

## 2. Gate plan (stop/go, owner decisions, proofs)

### GATE A — Baseline bind, source fingerprint and preservation

**Prerequisite:** All §0.1 source fields are bound already; obtain and validate still-pending original Luna run-report/manifest/archive provenance fields before builder implementation. The included summary screenshot does not substitute for those files. Original source, full Git history, frozen R3, Luna reports and owner PASS state are preserved.

**Builder actions:**
1. Branch **forward-only** from the approved qualified source SHA, never a convenient nearby HEAD. Record exact parent SHA, tree, dependency lockfile hash, production source inventory and source/evidence receipt checksums. Preserve exact test count and owner exceptions.
2. `git status` clean. Preflight exact current code and test files in §1; record any differences since audited `c856114...`. If changed behavior/ownership invalidates the prepared RCA, stop for scoped owner amendment instead of patching assumptions.
3. Capture zero-edit application screenshots of current Test Lab/TAI, Ledger Spend, Hub artifact stage, and first Hub cold entry as **comparison evidence**. No provider call. Don't force any owner IndexedDB export or reset.
4. Draft reversible source/file change map and scoped claims. Store small manifests outside `docs/qualification` binary hot spots as needed.

**Acceptance:** No baseline ambiguity, old reports intact, no stored owner-data migration, no provider cost. **Checkpoint A:** source SHA/tree, change map and evidence pointers. **Stop if baseline not qualified.**

### GATE B — Ledger evidence integrity, >4,000 rows and controlled cold-Hub performance

**Priority:** P0 source-of-truth prerequisite for Global Ledger visualization; #41 + #53. Keep this separate from graphics.

**B1 — Prove and contain Ledger read window.**
- Implement a **read-only, paged/date-range historical Ledger query seam** backed by existing persisted `ledger:` records, *without* using the `getLedger()` 4,000-row hot array as an all-time source. Version query/cursor semantics; stable order by `at` + ID, not just lexicographic key, deterministic tie handling. Cursor/filter for period, provider, model, wallet/surface, confidence, job/attempt/request; either reliable bounded paging or bounded derived index. If actual storage cannot support a performant precise query without migration, ship an explicitly scoped fallback **and obtain owner approval before any storage schema change**. Never scan all history for every widget render or every budget tick.
- Document distinctions: chronological tail vs persisted total; ledger rows vs telemetry executions; unpriced/free zero vs Unknown; Hub job estimate vs derived settlement vs provider-console actual; account/region/time windows. Data quality/capability should drive chart visibility and labels.
- Preserve `RING` as a justified live hot-window size unless measured evidence warrants changing it; blindly increasing it is not a historical query fix.

**B2 — Historical projection and telemetry idempotency.**
- For each `economicRequestId`, audit canonical request identity and confidence priority before writing. Prevent unchanged/evicted request replay from re-emitting `ModelExecution`, duplicating receipts, reordering events or writing unchanged keys. True late settlement or corrected confidence must **update/append with explicit causality**, never silently replace original actuals or devalue confidence. Verify legacy records without IDs/fields remain readable. Preserve original timestamps and references.
- Reuse R3's **changed-wallet ID** fanout filter. No TAI wallet publication should trigger unrelated Hub work. Avoid redundant `emit()`/`persist()` on no-op projects. If a late higher-confidence usage receipt legitimately modifies a request, ensure dependent summaries reflect it once.
- Compare snapshots, counts, row IDs, sums, job economic assignments and telemetry executions before/after, not merely browser FPS. **Never “fix” history by deleting duplicates** from owner production storage without separate forensic migration authority.

**B3 — Cold Hub entry (#53): bounded measured RCA first.**
- Instrument one provider-free, synthetic *populated-profile* cold navigation trace: route click → `ensureJobsLoaded()`/`idbGet(KEY)` → sequential per-job `hydrateBudgets()` → `projectJobEconomics(() => true)` → `HubWorkspace` mount and sidebar history → `HubGlobalLedger` lazy loads (if selected) → React commit/RAF intervals. Contrast empty-profile and warm re-entry, fixed workload, no live cloud provider. Attribute long tasks to concrete functions; visible progressive hydration isn't automatically a freeze.
- Candidate improvements must be **proven**: deduplicated/wave-scoped budget hydration, one-time bounded economics projection, off-critical-path read-only analytics, memoized/indexed projections, expensive `loadLedger(jobs)` effect throttling, row virtualization where warranted. Never parallelize authority-bearing transactions speculatively; no race exposing unhydrated wallet as “safe to spend.” Blocking/Unknown readiness must remain honest until loaded.
- Keep Hub operation/consent/ledger correctness intact. Diagnose animation/stutter after navigation on actual owner Mac separately and don't equate headless speed with GUI owner PASS.

**B4 — Deterministic fixtures / acceptance:**
- 0 / sparse / 3,999 / 4,000 / 4,001 / 6,000+ chronological records, mixed timestamp and `economic-*` keys, duplicate notifications and jobs with evicted request IDs; replay same Hub budget event 10 times; one legitimate later actual/derived correction; pending Unknown exposure; reload. Include large Hub-owned job/request history and TAI-owned budget publications (must not wake Hub).
- Verify: no lost canonical records; no duplicate `ModelExecution` from replay; no false invoice/savings; historical query window stable and complete for requested scope; bounded memory and query/update durations measured against R3 on same fixture; no new provider calls; no owner IndexedDB changes. Record complexity/elapsed time with evidence rather than a made-up latency threshold.

**Source focus:** `src/utils/{ledger,telemetry,idb,hub,durableBudget,buildLedger,providerFinance,hubSpendTruth}.ts`, `src/components/HubGlobalLedger.tsx` and actual query consumers. This is NOT approval for price/Governor rewrite or unrelated storage migration.

**Checkpoint B:** data-contract diagram, source diff, >4k fixture receipts, timing traces, zero destructive writes. **B must pass before Gate C chart integration.** If owner-only storage migration is necessary, stop that subgate, present options, and preserve all data.

### GATE C — Approved Global Ledger Financial Observatory

**Owner-selected design:** Option 2 reference + provider-tinted refinement packaged with this plan; **the existing LocAI nav and header remain unchanged**. Build *inside* the current `HubGlobalLedger` Spend view; maintain existing Spend / Lessons Learned / Leaderboard / Published Pricing navigation and all evidence contracts. Adapt compositions responsively to 1920×1080, 1440×900, 1000–1200, narrow pinned/unpinned settings rail; light/dark; reduced motion. No sidebar makeover.

**C1 — Header and fact/status cards (financially honest):** Period control (e.g. 7/30/90/all when historical-query contract supports it), filter chips, explicit scope label. Present only available metrics from canonical evidence: recorded **known subtotal** (≥ when unknown present), estimated vs derived/settled separately, verified provider actual for exact matching provider/scope/window, Unknown request count and financial confidence, job count and model/provider coverage. Tokens, request volume and cost/job only where sample scope and token units truly match. No “Total Spend $X” that pretends unknown exposure equals zero. No forecast/monthly budget unless explicitly backed by established authoritative configuration and calculations; otherwise hide/mark *not available*, not synthetic.

**C2 — Large, inspectable spend timeline:** Source from Gate B period-indexed query; deterministic daily/weekly buckets; enable provider attribution via **actual `PROVIDER_TINT`** and aliases. Visually distinguish known priced contribution from Unknown executions/calls (unknown can be a separate count overlay/hatch/not-plotted note, never a $0 bar); allow toggles for Hub vs all, known vs derived/actual, time granularity. Tooltip/focus for date, provider and evidence IDs; click pins selection and opens a read-only filtered transaction list. Correct axes, units, legend, density and no invented events. Do not use duplicate shading to imply Hub is an additive provider (Hub is a **surface**, provider is a separate dimension).

**C3 — Provider / wallet / model attribution:** Compact composition panels and sortable model cost table, with clear dimensions/denominators. Provider colors from `src/providerTints.ts` (not mockup colors), wallet/space as orthogonal category. Unknown/not priced visually separate. Distinguish spend, usage, calls, tokens, task outcomes and job counts; don't “sum” incomparable dimensions or double count model + wallet totals. Include samples/coverage for thin data and classify unsupported metrics as unavailable.

**C4 — Transaction explorer and analysis:** Read-only sortable/filterable, paginated historical record table; provider/model, exact timestamp, job/surface, request ID/attempt, usage when available, billing classification, derived/actual/Unknown, receipt provenance and links to existing request trace; keyboard accessible. Read-only detail pane with source evidence, no unauthorized token/provenance expansion, secrets or transcript leakage. Preserve `LedgerReconciliation`'s provider-console period/account actual separate from derived LocAI arithmetic; no auto edits from graph interactions. For recommendations, show only **recorded** cache/batch savings and available comparative evidence; Lead prose mentioning “savings” is **not realized savings** without an actual economic receipt.

**C5 — Implementation strategy:** Reuse `HubLedgerEvidence.tsx`, `LedgerCharts.tsx` patterns, `ProviderFinance`, `RequestTracePanel`, `PROVIDER_TINT`, existing provider utilities and LocAI theme CSS; modular pure selector/aggregation layer with deterministic exports for unit tests. Avoid heavy new chart dependencies/3D/realtime per-frame effects. Stage charts over real and synthetic truthful fixtures with actual/derived/Unknown labels. No “AaaS” RGB/glow carnival; accents communicate PROVIDER identity. Preserve owner visual direction: lush/clear hierarchy and informative graphical density, but restrained LocAI chrome.

**Gate C acceptance:** Source-backed numbers match independent test fixture sums across filters and >4k history; 1-to-1 chart/table evidence parity; no unsupported forecast/cost claims; light/dark, keyboard, contrast and narrow-panels visually usable. Owner sees actual screenshots at 1920 and 1440 (light/dark) and accepts the integration against the selected design, not an AI image's invented finance.

### GATE D — TAI stage/settings and Universal Composer refinement

**D1 — Temporary Test Lab rail relocation.** In `TaiStage` (`src/components/tai/TaiCompanion.tsx`), render existing `controlsNode` for quality, volatility, calm, Horizon enabled/intensity/Black point/advanced warp/focus/bloom where implemented **under the LEFT TAI Companion context pane**, not in the RIGHT conversation/session rail. Keep single state owner `TaiCompanion` and the current graphics source. The right rail remains provider/voice/mic/readiness/session, consent/financial controls, transcript settings and history. Persist stage/minimized/expanded modes, same settings values and waveform; don't reinitialize WebGL or force TAI into a new stage. This left move is an **explicit temporary Test Lab experiment**, not the permanent v6.9 architecture.

**D2 — Rail legibility and no horizontal scroll.** Measured viewport/scrollWidth tests on real pinned/unpinned rail, dropdowns, German-length/long IDs and selected Paid/Free profiles. Reuse actual Interact/LocAI card/toggle primitives; ensure text/fieldset widths, popovers, `min-width:0`, focus/Escape/outside-click; preserve tier privacy and native voice lazy discovery. No global overflow clipping that conceals live controls. Gradually replace carets/orphan text with compact sensible cards and secondary actions without burying consent; not a new modal/settings system.

**D3 — Retention/transcript cleanup.** Replace the orphan native `<input type=checkbox role=switch>` visual with the established `CapabilitySwitch` (or owner-approved equivalent retaining real `role=switch`, accessible checked state), wired to existing `setTaiHistoryPreferences`. Split retained transcript **View** and **Export** actions; keep markdown/JSON export and real selected-record identity, no automatic replay or destructive deletion. Long-form provenance preview via Hub-style inspector and auto-minimize are **design exploration only**; do NOT implement cross-stage preview behavior without separate owner design approval.

**D4 — Full-stage composer “sexification” (#37), not Universal Remote.** Source view `src/components/LabComposer.tsx` and state `src/utils/testLab/useLabComposer.ts`. Make `taui-composer` visibly **wider, lower, sleeker, more translucent**, with controlled blur and contrast; responsive size, unobtrusive error/status, growing textarea without layout jumps, unclipped slash menu, coherent Enter/Shift+Enter/pointer/keyboard focus. Use one canonical draft, `COMMANDS` registry, navigation/say callbacks and explicit activation. Compact contextual destination/attachment/status actions only as existing behavior supports: no permanent controls wall and no new tools/provider-session activation. Opening/focusing/typing never sends, connects, uploads or spends. Preserve unsent drafts through full/mini/restore and don't collide with left pane or right rail; use direct DOM geometry checks at multiple windows.

**Gate D acceptance:** owner can change all visualization values in left pane; right rail fits without lateral scroll; previous values persist; Free/Paid approvals/voice rosters remain correct; transcript view/export and retention semantics unchanged; composer passes real intent/navigation/draft tests and owner visual review. No new arbitrary defaults or price requests.

### GATE E — Contextual Hub artifact actions (#7)

**Source-level suspected duplication CONFIRMED:** `HubWorkspace.tsx::renderArtifactResult()` renders `ArtifactResultCard`'s Open/Create Revision/Chain/Inspect Files/Verification/Lineage. When `openArtifactId` is active, `ArtifactViewer` is passed **the same `renderArtifactResult(rec)` as `headerSummary`**, so an unnecessary “Open artifact” remains visible inside the open stage; separate sticky header already shows Chain. `OwnerDecisionPanel` also has its own Preview button outside stage.

**Implement:** centralize context conditions by `artifactId`, `openArtifactId`, `stageTab`, exact revision existence/acceptance and job state. Move appropriate contextual buttons into the **existing upper-right sticky job action row**, retaining Diagnostics/Archive. Show **one** Chain a Job per applicable job. Suppress Open Artifact/Open Preview **while artifact stage open**, and when there is no genuine artifact. Outside stage, provide one coherent artifact-open action only when the exact revision exists and is viewable; use “Open artifact” or “Preview” consistently after owner review. Preserve Create Revision, Inspect Files, Verification, Lineage, acceptance/verification exceptions and permission/read-only states. Do not remove the actual chain capability, fake acceptance, re-run jobs or destroy the mounted artifact iframe across tabs.

**Test:** no artifact / one artifact / historical accepted-with-exceptions / multiple revisions / open stage Artifact-WBS-Timeline-Log / close-return / pinned/narrow toolbar / keyboard click and focus. Existing action sizing/alignment remains owner PASS. **Gate E checkpoint:** focused DOM and browser screenshots.

### GATE F — Evidence source-repository hygiene (source vs auditable history)

**Owner intent:** Runtime/build source should not routinely carry hundreds of MB of screenshots and compressed test evidence; **no historical loss or Git-history mismatch**. Measured raw Git tree at audited source: `docs/qualification/` alone ~246.3 MB / 5,809 files. Source ZIP compressed after exclusion was ~9 MB locally. This is an archive-distribution concern plus separate future-tip tracking policy.

**F1 — Inventory and classify without destructive operations.** For every heavy tracked item record relative path, bytes, SHA-256, exact source commit/test/run/claim, refs from docs/tests, security/privacy category, whether build/runtime/fixture reads it, and whether it is canonical or copy. Keep human-readable run summaries, machine-readable receipts and mandatory test inputs in source where needed. Identify actual shared heavy file dependencies via grep/tests; do not blanket-delete `docs/qualification`.

**F2 — Choose durable archive location; OWNER APPROVAL HARD STOP.** Present owner a concrete retention option (e.g. restricted dedicated immutable evidence storage with independent backup), its pricing, access rights, backup/recovery, mutability controls and URL stability. Do not assume GitHub issue attachments suffice, or silently use a transient CI artifact store. **No migration/untracking until owner chooses the location and retention policy.**

**F3 — Verify migration before any forward deletion.** Copy heavy evidence to a versioned archive with original paths and byte-for-byte manifests; SHA-256 compare; test an independent retrieval/restore; prove every claim/report reference resolves to a stable archival locator or retained thin index. Historical originals remain in Git history; avoid force push/rebase/BFG/filter-repo or frozen-tag rewrite. Only after explicit owner approval make a normal forward commit removing selected copied binaries from current source *tip* and updating index/pointers. Historical Git bundles remain large by design. Never change the meaning of archived PASS/FAIL claims or erase logs needed by claim/manifest tests.

**F4 — Future builder delivery protocol.** Produce: (i) reproducible **lean source ZIP** with the exact source SHA and necessary build/test contracts; (ii) separate checksum-verified full evidence bundle; (iii) full-history Git bundle when required; (iv) compact manifest with SHA256 of each, source SHA, evidence locator and recovery instructions. Distinguish `git archive` excluded material from untracked content, and do not claim .gitignore alone untracks committed blobs. Add CI/release guard discouraging new duplicated binary evidence commits, without hiding receipts or silently deleting existing tracked assets. Confirm build and selected baseline-dependent tests still work after any actual file removal.

**Gate F status variants:** `ARCHIVE MIGRATION VERIFIED` only after F2/F3 owner consent+restore; otherwise `ARCHIVE MIGRATION NOT AUTHORIZED — PACKAGING HYGIENE COMPLETE` with data unchanged. Do not block unrelated design owner-smokes on unanswered storage destination; do not mislabel future source repo “cleaned” if it was only exported slim.

### GATE G — Targeted verification, owner acceptance, final package

**Never let builder perform Luna's independent full grid.** During development Sol chooses **only directly affected suites** and one representative use-case per changed authority path. Capture exact tests/versions/exit codes and test fixtures. Do not rerun old passing tests on unchanged source, don't optimize for a failing assertion by changing financial authority, and don't run multiple qualification grids. Suggested focused existing files:

| Changed area | Focused entry points (select actually impacted only) |
|---|---|
| Ledger query/4k/history/idempotency | `tests/mounted-ui/global-ledger.tsx`, `ledger-containment.tsx`, `ledger-visuals.tsx`; `tests/provider-wire/durable-hub-economics.ts`, `hub-spend-truth.tsx`, `interrupted-hub-economics.ts`; `tests/storage-integrity/governor-evidence-integrity.tsx`; **new single scoped >4k ledger-idempotency fixture** |
| Hub cold load | `tests/mounted-ui/hub-product-truth.tsx`, relevant `tests/hub-execution/durable-ownership.ts` and exact affected retained job test; **new narrow cold-hydration timing/ordering assertion** |
| Ledger provider/model views | `tests/mounted-ui/global-ledger.tsx`, `ledger-visuals.tsx`, `ledger-containment.tsx` and directly relevant `tests/surface-parity/` economic truth file |
| TAI rail/composer/retention | `tests/mounted-ui/tai-composer.tsx`, `tai-companion.tsx`, `tai-rail-legibility.tsx`, `tai-provider-lifecycle.tsx`; `tests/storage-integrity/v684-tai-transcripts.ts` |
| Hub artifact actions | `tests/mounted-ui/hub-artifact-presentation.tsx`, `hub-toolbar-consolidation.tsx`; relevant `tests/artifact-runtime/viewer-stage.tsx` |
| Evidence migration/package integrity | `tests/bench-integrity/evidence-integrity.ts`, `qualification-efficiency.ts`; narrow archive-manifest/restore check if migration authorized |

**Mandatory on actual changed build inputs:** source-tree clean check; TypeScript typecheck; production build; app version **6.8.4.2**; no new dependency without explicit need and report. For high-risk Ledger changes, require deterministic **before/after source/receipt counts** and independent check of the core economic assertions; for visuals, require real browser screenshots + geometry at 1920×1080 and 1440×900, light/dark and narrow pinned rails. Source test fixtures and owner visuals are different levels of evidence.

**Owner smoke checklist, separated by claim:** real global Ledger period/filter/chart vs table and original transaction IDs; actual vs derived vs Unknown; large-history behavior and reopening; Hub cold first-entry; TAI left sliders and composer unsent draft; rail no horizontal scroll, Paid/Free profile; Hub stage relevant buttons; Gemini Start/Stop unchanged; Qwen visual/mini dock unchanged. Never run paid canaries or new Hub execution solely to decorate screenshots.

**Deliver:** version-bumped fully tracked source ZIP; full-history Git bundle; checksum/source manifest; exact changed-file list and source diff; gate/checkpoint receipts; owner visual evidence and missing-evidence register; release notes; issue status; `RESUME.md`; independent qualification handoff with changed files/claim IDs and previous Luna receipt references. Include selected Ledger reference artwork in the **handoff/design package**, not as a fake production asset. Preserve all original branches/SHAs and no merge, tag, official RELEASE, or issue closure without owner authorization.

**Final label before owner and Luna:** `v6.8.4.2 — ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION PENDING`. Qualifier Luna receives one later independently authorized grid at frozen source only after owner acceptance. If a nonoptional integrity gate fails, deliver `CANDIDATE / BLOCKED` with honest issue register; never promote incomplete coverage.

---

## 3. Stop conditions and design exclusions

**Hard stops / approval gates:** Unqualified baseline; irreversible Ledger/IndexedDB migration or owner browser-data work; financial-authority/price/consent contract alteration; evidence archive destination undecided before attempting untracking; provider-live/paid calls; new large dependency or chart library absent justification; owner-visual direction conflict; regression in R3 Gemini freeze fix; inability to preserve old receipts/late settlement; unsupported mockup finance data rendered as fact.

**Explicitly out of v6.8.4.2:** new provider/model integrations, Gemini Live transport rewrite, new Apple native acoustic system or claims of Apple barge-in PASS, wholesale v6.9 composer orchestration, mini slideout global rollout, source/artifact upload/router architecture rewrite, autonomous Hub Lead, a new Ledger billing authority, Mission Control orchestration-graph overhaul (#41's *separate* lane), #3 global viewport rewrite, new native desktop/Tai presence projection/home automation, Git history rewriting, expensive provider qualification initiated by builder.

**Split release if needed:** If the Ledger historical query cannot be made safe without unapproved storage migration, or archive destination is not approved, preserve working app features and deliver exact gated partial claims. Do not smuggle either migration into a visual change. Owner decides whether to defer an item or hold the candidate; builder cannot redefine release scope unilaterally.

---

## 4. Cloud-Sol execution contract (paste with this baseline-bound file after separate build authorization)

> Use the owner-approved qualified v6.8.4.1 commit/tree/receipt SHA values in §0.1 as your **only** baseline. Never silently branch from the audit snapshot. Perform A0 first. Treat the Ledger Option 2 images as visual composition/IA references only; keep LocAI's existing navigation and canonical actual provider-tint tokens. Execute Gates A→B→C→D→E→F→G in bounded order, preserving every R3 owner PASS and all stored evidence. Publish checkpointed branch commits at Ledger-data gate, Observatory gate, TAI/Hub UI gate and final version-bumped candidate. Sol runs only directly affected tests and necessary type/build; no 17-suite grid and no provider charges. Never change financial/qualification authority to meet a test. No owner IndexedDB migration and no evidence untracking without separate owner explicit approval after verified independent archive restore. Deliver complete candidate source/history/checksums/receipts/RESUME and stop for owner live smoke. No stable merge/tag/release/issue closure.

---

## 5. Baseline binding and remaining receipt checklist (2026-10-15)

- [x] Luna completed one independent uncached grid and reported **17/17 suites, 248/248 files PASS, zero failed/reused/skipped/unknown/not run**, exit 0 and checkout clean; preserve the separate original 240/248 failure.
- [x] Final owner-supplied Luna **summary screenshot preserved inside this handoff** (SHA-256 `f6fc64cb57c58f1e4e7c683a26577332b03c314f66e5a95efa113162d1b449a5`); it additionally confirms 248 individual logs present and checksum verification success. This is **not** the original report or evidence ZIP.
- [x] Owner explicitly approved baseline promotion (not an official public release).
- [x] GitHub ref fast-forwarded **without force**, using expected previous SHA; both stable ref and qualified branch read back at the exact qualified SHA/tree.
- [x] Exact qualified source is byte-identical to audited R3-recovery commit; no source-audit delta required.
- [x] Keep Option 2 Ledger references, actual LocAI provider tints, and existing navigation; do not import invented mockup navigation/data.
- [ ] **Collect Luna's actual final-run report and exact checksum manifest** (report SHA-256, full evidence archive SHA-256, source inventory SHA-256, run ID/path); verify bytes/retrieval, record verified values in §0.1 and template YAML. Never infer SHA-256 from Git SHAs or screenshot.
- [ ] Owner separately authorizes v6.8.4.2 **implementation** after final provenance fields are verified. Baseline approval is not new build authorization.

**Qualified baseline committed and stable ref promoted; build execution awaits explicit authorization and final Luna receipt attachment.**

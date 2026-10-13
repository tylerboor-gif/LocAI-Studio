# v6.8.3.3 Gate A — freeze, map and reproduce

**Status: CHECKPOINT A.** No product code changed in this commit. Evidence only.

## Freeze

| Item | Value |
|---|---|
| Frozen input branch | `v6.8.3.2` |
| Verified source HEAD (local and `origin/v6.8.3.2`) | `fd2564625ba3a11f3251a206ee701732067812c7` |
| Historical graded reissue commit (reference only, not re-graded) | `32785570642b7d849a33624bd1a7336f20584afe`, 211/211 frozen-grid PASS |
| Builder branch | `claude/busy-cannon-pyaddj`, created at `fd256462`. The harness supplied this branch, so the contract's example name `build/v6.8.3.3-debt-closure` was not used. |
| Tree at start | clean (`git status --short` empty) |
| Toolchain | node v22.22.0 · npm 10.9.4 · `npm ci --no-audit --no-fund --ignore-scripts` (the `onnxruntime-node` postinstall download failed with ECONNRESET through the proxy; `RESUME.md` already prescribes `--ignore-scripts`) |
| Baseline `npm run typecheck` | PASS (56 s) |
| Old 211-file grid | **not re-run** (as the contract requires); receipts remain at `docs/qualification/v6.8.3.2/reissue/final-grid/` |

## Environment and evidence boundary

- Browser: Playwright Chromium 1194 (headless, SwiftShader WebGL), Vite dev server of this tree, Linux cloud container.
- **Every Hub screenshot uses a FIXTURE job**, seeded in-page through the app's own `hub.ts` module and named `FIXTURE · Tesseract Instrument Mini`. It is **not** the owner's IndexedDB record. The owner's Mac, IndexedDB, MLX cache and Ollama install are not reachable from here.
- TAI captures use the software-GPU first-frame accommodation from the v6.8.3.2 harness: the init script extends only the 4000 ms watchdog. Product code is unchanged.
- The harness is in `docs/qualification/v6.8.3.3/harness/`; "before" screenshots are in `gate-a/shots/`.

## Per-issue source / reproduction matrix

| ID | Source owner | Repro in this environment | Measured result | Root cause status |
|---|---|---|---|---|
| #2 C-01 | `hubLifecycle.artifactReviewReadiness` (`safeHalt`, `hasRevisionEvidence`) · `hub.acceptArtifactWithExceptions` · `HubWorkspace` result card | Partial. The exported real job (`tests/support/fixtures/tesseract-owner/`) has no task records. | The six exported files hash to **`3526af11`**, exactly the exported revision 3. Native `checkInteractiveWeb` passes on all six files (12/12), so the write-path native gate would accept these bytes. `hasRevisionEvidence` evaluates **true**: all 5 required criteria have revision-3 evidence (FAIL), and no criterion text or detail matches the security/authority regex. The economics ledger reconstructs a single-producer job (`t_mv1fog38_0`) with two repair helpers (2/2 attempts), $0.314 settled. | **Eligibility blocker UNKNOWN.** It must be one of the `safeHalt` task-state terms (job status, task statuses/failureClass, producer `checkResults`, `checks.kind==='script'`, `containedSource`/`codeJob`, `artifactExpectation`), none of which are in the export. Separately, ac2–ac4 use quoted `"1"` counts and ac1 asserts a positive `link[href]` count on an asset that LocAI inlines. **Current** `validateAcceptanceScript` rejects both for new approval (`verification-truth.ts` already proves the real exported contract is rejected), so these FAILs are host-contract defects recorded under older validation. That is diagnosis, not a reason to rewrite the stored FAIL. |
| #3 D-01 | `29-v662.css` (Hub height authority), `03-studio-chrome.css` page head, `16-hub.css` hero scoreboard, `38-v6664-reissue.css` | **Reproduced.** | The fill chain (`.main-content` → page mount → `.hub` → `.hub-main`) is bounded and correct: `.hub-main` is the only vertical scroller and ends 12 px above the viewport (the main-content tail). Height is lost **above** `.hub`: `.studio-pagehead` = **147 px** at 1920×1080 and **240 px** at 1440×900 (pinned). Its parts: eyebrow 16 px; identity row 28–63 px; hero scoreboard 65 px, or 123 px when its 260 px role column forced the KPIs to wrap onto 2 rows. | **Established** (measured DOM rects, `gate-a/shots/a-hub-board-*.png`). |
| #4 | `57-v6831.css` (inspector `position:fixed; right:16px`), `MissionHeader` → `placeOwnerPopover` (viewport-wide clamp) | **Reproduced.** | Rail pinned at 1440×900: the Task Inspector spans x 824→1424 and the pinned rail starts at x 1168, so **256 px of the inspector is under the rail** (dependency checkboxes and the ac2 failure line are clipped). Chip popovers clamp to `window.innerWidth`, not the workspace. | **Established**: neither consumer reads the shell's own `--rail-w` (272 px pinned, 0 overlay). |
| #5 | `HubWorkspace` `hub-job-sticky` (tabs + actions) and the separate `[data-context-chips]` row | Reproduced (composition). | Two stacked rows: 86 px sticky block, chips on their own line. | Confirmed composition. |
| #6 | `HubWorkspace` chips: `review-locked` (defaultOpen), `blocked`, attention | Reproduced. | One stopped job shows three overlapping chips: "Owner review locked until verification passes", "1 blocked" and "Needs your attention". The locked popover **opens by default over the artifact card**. | Confirmed presentation. |
| #7 | `ArtifactResultCard` | Observed. | State-aware: Open artifact (primary), Request revision, then Inspect files / Verification / Lineage as secondary. No Accept on a failed native gate. | Mostly implemented; see Gate C. |
| #29 | `TaiConversation` session panel · `59-v6832-reissue.css` `.taui-rail` | **Reproduced.** | With Grok selected, rail children span x 1599→1892 while the rail ends at 1872, so every line is clipped on the right ("(Unknow…", "invoice is…", selects). | **Established**: `.taui-rail` is a grid whose implicit `auto` track grows to its widest child's min-content (the unbreakable rate-source URL), 293 px in a 288 px rail. |
| #32 | `TaiCompanion` stage frame, `59-v6832-reissue.css` mask | **Reproduced.** | The hover card ("Hub · implementer", rect 1342,716 224×76) at the lower-right of the bloom is nearly invisible. Its only masked ancestor is `.tai-stage-frame`. | **Established**: the radial `mask-image` is on the whole frame, so every descendant (hover card, Wake/Bring back/Retry controls) inherits the fade. |
| #25 | `DecisionLab` `.dl-fit` `<details open={!answerable}>` | **Not reproduced.** | Laya plus three seed cases ("Quick question", "Create an image", "Local capability boundary") all preview as "5 of 8 answerable": closed, ▶, content hidden, which is consistent. The owner's case ("Explain a common concept in two sentences") comes from their own retained telemetry, which is not present here. | **REPRO NOT ESTABLISHED.** No speculative change. |
| #24 | `RoundtableWorkspace`, `RoundtableEconomicsPills` | Not reproduced (no owner screenshot in the issue, stale chip previously not source-reproduced). | n/a | **REPRO NOT ESTABLISHED.** No finance change. |
| #14 | `governor/{protocol,store,adapter}.ts`, `DecisionLab`, `GovernorLocalPanel`, `locai-local-services.mjs`, `locai-governor-worker.py`, `ollama.ts`, Hub roles | Source map (Gate E). | `store.ts` re-adds Laya on every decode. The supervisor script binds to the Laya model id. | Confirmed integration seams. |
| #19 | `RadialSendTo`, `TestLab` rehearsal, `Gallery` Send-To array | Source map (Gate F). | The Gallery action array remains in production. | Confirmed integration gap. |

## Finance invariants snapshot (unchanged, not re-run here)

Hard Stop / Advisory, unknown pricing, cache/Batch `off` / not eligible, failed optimizer, standard-price admission and real receipts are covered by the existing `pricing`, `provider-wire`, `hub-execution` and `storage-integrity` suites. The protected-seam list in the build contract §4 is the check list. No finance source file is in this build's diff; this is re-verified at Gate G.

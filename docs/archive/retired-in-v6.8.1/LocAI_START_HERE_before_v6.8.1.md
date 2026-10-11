# LocAI start here — v6.8.0 (in progress)

## Current v6.8.0

The completed v6.8.0 implementation adds frozen Hub protocol repairs, audition-only Governor/Decision Lab, Test Lab safe draft navigation and About/local preferences/safe Forge-unComfy retirement. Code/data remain preserved; Ollama stays Hub-only. Exact release authority is the generated v6.8.0 Bench/package receipt. Owner visual/live and Self-Build remain pending; previous version entries below are historical. See `V6_8_0_CHANGELOG.md`, `V6_8_0_OWNER_SMOKE.md` and BUILD_STATE.


## v6.8.0 — Intelligence Governor / Decision Lab / Test Lab / Product Comprehension

Frozen plan: `build-contract/LocAI_v6_8_0_INTELLIGENCE_GOVERNOR_DECISION_LAB_TEST_LAB_BUILD_PLAN_2026-10-07.md`
(SHA-256 `2b96be84…b2a8`) with visual reference `build-contract/LocAI_v6_8_DECISION_LAB_VISUAL_REFERENCE.png`.
Exact baseline `LocAI-studio_v6.7.9.2-corrective.zip` (SHA-256 `8569a366…7bcb`, normalized 1,293 files ·
`cd6089bf…429a`) verified before editing. Read `V6_8_0_SOURCE_AUDIT.md` first: it is the authoritative Phase 0 audit.

**Failure B root cause, stated plainly:** it was *not* "the planner cannot parse fenced JSON". The planner already had
tolerant extraction (`recoverPlanJson`). The brittle production seam was the **source-blind verifier parser**, whose
anchored fence regex rejected valid JSON accompanied by fencing plus trailing prose. Lane A replaced it with one shared
conservative boundary (`hubStructuredProtocol.ts`), host-owned positional verifier binding under a frozen order
contract, one bounded repair per stage with its own canonical economics (`planning-repair` / `verifier-repair`),
preserved failing turns in diagnostics, and a real mounted Retry planning/revision action. Lane A is frozen.

Progress and resume state: `../BUILD_STATE.md`.

### Restoring a builder checkpoint (install note)

Builder checkpoints are restored with `npm ci --ignore-scripts`. **This is a deliberate exception, not the canonical
install method.** The only install script it skips that matters is `onnxruntime-node`'s native binary download
(pulled in by `@huggingface/transformers`). v6.7.9.2 established that native ONNX inference is not on any current
production path and the download times out in the cloud build sandbox; no LocAI qualification exercises it, and
`esbuild`'s platform binary installs as an optional dependency without scripts. For a normal owner/developer install
use plain `npm ci` (or the launchers in `README_WINDOWS.txt`), which also fetches the native ONNX runtime for future
local-model work.

### Working agreements (preserved from the owner's `AGENTS.project.md`)

These apply to every builder/agent working on LocAI. The root `AGENTS.md` (a Grok Build sandbox contract that does
not describe LocAI) and `AGENTS.project.md` stay **in place** because `scripts/repo-intel.mjs` indexes both as root
files and `scripts/brand-check.test.mjs` asserts on `AGENTS.md`; archived copies live in `archive/`.

- **Fix the class, not the instance.** Before claiming a bug fixed, grep `src/` for the same pattern and report
  "N of M", never "done" after one callsite.
- **Declare scope changes before writing code.** Never silently drop an item the owner named.
- **No unrequested rework mid-build.** Finish the requested work; report secondary discoveries (fix them only if they
  block the requested work, and say so first).
- **Verify in the artifact, not the source.** CSS/wiring claims are confirmed in the built bundle or by grep.
- **State confidence and what was not checked**, at the top of every handoff.
- **Read before writing.** Name the exact element/selector before changing it.
- **Checkpoint as you go.** Builds are long; save and hand off resumable state at every phase boundary.
- Communication: lead with the answer, then the mechanism; own mistakes in a sentence and move to the fix; explain
  the rationale behind design choices; prose for reasoning, tables for reference data.

## Historical release records (not current instructions)

# LocAI start here — v6.7.9.2 (previous release)

## v6.7.9.2 surgical corrective reissue (2026-10-07)

Preserved completed baseline commit `27c250779d92e419b65d59d08e6c34782de82551`; no version bump. Revise Plan returns a goal-bearing response and commits one coherent semantic bundle after criteria and source-blind checks succeed. Missing goals and missing verifier scripts roll back. Fix plan uses existing `savePlanEdits` with current semantic basis/revision and derived recovery; acceptance-changing corrections hand off without partial mutation. Real owner buttons are regression tested without manual goal patches or Advanced settings.

Claude Projects hosted/client results now use the existing ChatToolEvent → ProjectMessage → persistence/reload → shared ToolDisclosure → full evidence export path. Qwen currency/prose corruption reproduces in the baseline shared renderer: paired `$0` mentions were interpreted as inline math. The streamed production fixture compares raw sender text, persisted content and mounted DOM; the narrow math-boundary/code-span correction preserves all three stages. The owner's original raw response was not supplied, so that specific historical wire trace is not claimed.

Account session-label surfaces are transparent; xAI values, refresh/source metadata and financial explanations use shared section typography. Pre-run sibling disclosures are mutually exclusive and viewport constrained. Deterministic structure/behavior may PASS; aesthetic acceptance stays PENDING.

Dependency hygiene used non-force `npm audit fix`; the first native ONNX installer download timed out. Compatible cleanup completed with `npm audit fix --ignore-scripts` (no force, no declared dependency-range changes). Both production-only and full audits report **2 vulnerabilities: 1 high (root adm-zip), 1 low (KaTeX), 0 moderate/critical**. Their remaining fixes are breaking/outside scope. The compatible transformer graph updated ONNX Runtime within 1.x and resolved its nested adm-zip advisory; native ONNX inference was not exercised. Qualification and package identity must use this updated lockfile, never the earlier ZIP fingerprint. See `V6_7_9_2_CORRECTIVE_REISSUE.md` and generated `qualification/v6.7.9.2-corrective/` receipts.


## Current release (2026-10-07)

Owner flow / conversation parity: all implementation phases recorded in `../BUILD_STATE.md`. Frozen REV2 contract adds 21 required claims and retains 60 accepted v6.7.9.1 claims. See `V6_7_9_2_CHANGELOG.md`, `V6_7_9_2_OWNER_SMOKE.md`, and generated qualification artifacts. Owner Hub/live/visual acceptance remains PENDING; Self-Build remains unearned.

Current source map: `executionEnvironment.ts` semantic normalizer; `hub.ts` atomic intent revision / typed delta; `hubMissionControl.ts` Save & reconcile gate; `HubWorkspace.tsx` intent resolver/readiness; `ConversationEvidence.tsx` common tool/source/usage/failure composition; `workLog.ts` safe durable activity; `conversationExport.ts` normalized evidence schema; actual workspace lifecycle/matrix in `tests/surface-parity/conversation-workspace-lifecycle.tsx`.

## Historical release records (not current instructions)

# LocAI start here — v6.7.9.1

## v6.7.9.1 — previous release (2026-10-06)

Frozen owner plan: `build-contract/LocAI_v6_7_9_1_HUB_ECONOMIC_RECOVERY_PRODUCT_POLISH_CORRECTIVE_BUILD_PLAN_AMENDED_2026-10-06.md` + owner verification supplement (59 required claims). Exact baseline v6.7.9 ZIP SHA-256 `5c0dd3fd35dc3645a833a9896535710c05321b3eded2fee22bd8e3f0e7f845de`. See `V6_7_9_1_CHANGELOG.md`; owner smokes A0 → A1 → Self-Build pending (`V6_7_9_1_OWNER_SMOKE.md`).

Read the current release record and owner smoke checklist first. The generated promoting qualification and exact ZIP identity determine deterministic qualification; owner visual/live success is a separate pending judgment.

## v6.7.9 — previous release (2026-10-05)

Hub approval uses typed blockers and real claim, crew, execution, verification and repair resolvers. Approve & Run reaches the existing scheduler; Standalone jobs have no invented claim gate. Task requirements resolve bounded dependency egress independently from isolated offline verification, including read-only workers. Diagnostics report the same blockers, task authority and effective recovery policy as dispatch. Draft stacks are independent, Crew separates identity/facts/tools, and plan economics has one Spend details cluster. Job Files / Outputs includes produced, bound and intermediate durable files with one current job ZIP and exact historical revisions in Inspector.

Accounts and Connections share the actual translucent AccountSurface content primitive without replacing provider content or saved board arrangements. Alibaba Inspect catalog follows configured regional pagination into canonical raw discovery; availability still does not qualify a model. Exact Tokyo pricing covers normal selectable Interact/Generate models, including Qwen Image 2.1 Pro at $0.035333/image. Generate displays parameter-aware ranges, model-neutral titles, model-aware controls/Tips and stable source wells. Veo shares negative-prompt editing and save behavior.

Owner funds/actual-spend entries are an append-only scoped reconciliation journal, separate from LocAI telemetry, estimates and settlement. Missing exposure remains Unknown, including unbounded Hosted Shell. Squad Capability Lens reads existing authorities without changing them. Global Ledger has an interactive bundled 3D evidence constellation and an accessible fallback over the same canonical rows, with a readable evidence table and real metrics Inspector.

Frozen owner plan: `build-contract/LocAI_v6_7_9_HUB_PRODUCT_TRUTH_STERLING_CLOSURE_BUILD_PLAN_2026-10-05.md` (29 required claims; no addenda). Exact baseline ZIP SHA-256 `4df33b171facc286c0eb64d0b0025c7dca73cfdecb9c7b947a9f1eaacc8e1f44`. Release notes: `V6_7_9_CHANGELOG.md`; owner checks: `V6_7_9_OWNER_SMOKE.md`; generated result authority: `qualification/v6.7.9-qualification.{json,md}`. Package `LocAI-studio_v6_7_9.zip`, root `LocAI-studio_v6.7.9/`. Historical qualification is preserved, including development corrections and checkpoint recovery. No paid/provider/browser/devserver calls by builder. Owner Smoke A is PENDING; Self-Build remains UNEARNED behind A.

**Historical: v6.7.8 corrective reissue (2026-10-05), no version bump.** Gemini Antigravity thought billing uses canonical settlement; shared durable spend completeness distinguishes known subtotal from provider actual and unresolved exposure without introducing holds. Recovery economics/performance follow the actual WorkerAttempt executor; logical owners remain independent and ambiguous legacy outcomes are not guessed. Mission navigation moves left, actions stay right; Account panes retain the translucent reference. xAI uses signed prepaid-credit semantics and invalidates stale refreshes. OpenAI separates connection management from its external console. Exact Qwen function-tool gates are restored without sibling/generative bleed; Qwen3.7 tool contracts remain Unknown where frozen evidence is absent. See `docs/V6_7_8_CHANGELOG.md` for the precise corrective contract, limitations and machine acceptance appendix. Prior v6.7.8 qualification is preserved as history; only the corrected final tree may be packaged. Owner visual/live remains PENDING; no paid/provider/browser/devserver smoke.


## v6.7.8 — historical release

v6.7.8 binds recovery to complete approved execution seats while preserving logical task ownership. Dispatch, functional requirements, containment/networking, real crew candidates, wallets, attempt history, timeline, Inspector, receipts and artifact lineage use that same contract. Incomplete/token limits get bounded continuation; stale runtimes are read-only validated and recreated from canonical checkpoints. Genuine authority, provider setup, money and product defects stay distinct. Claude filenames are sanitized collision-safely without renaming canonical paths.

Accounts retain their provider content and saved movable/resizable boards under one legible translucent pane treatment. Connections follows the bounded parent fill chain. Compact balance states distinguish current Unknown from last-known stale; xAI requires authoritative total, including real zero. Mission actions share geometry and a clear primary, with Spend details beside job status. Draft middle panes are responsive 2×2; Projects/Table options sit below input, and transcript clearance is measured.

Alibaba preserves the existing Tokyo profile/key reference and adds named local profiles with explicit switching/read-only validation and raw catalog inspection. Exact modern Qwen Responses and native Qwen Image 2.1 Pro/Wan 2.7 contracts extend existing families. Existing Image 3.0/Pro and Wan 3.0/Prime are retained. Tokyo text rates use the 2026-10-04 frozen exact inputs; unqualified snapshots, siblings, other regional prices and generative runtime exposure remain Unknown where evidence is absent. No hosted DeepSeek/Kimi/GLM aliases, HappyHorse or Decision Model integration. API paging is provider-driven and allowlisted; full raw responses remain reachable. DeepSeek/GLM/conversational Qwen memory uses canonical family cores from new writes, without historical backfill or creative-model memory.

Frozen owner plan: `build-contract/LocAI_v6_7_8_HUB_RELIABILITY_ALIBABA_PROVIDER_ACCOUNTS_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md` (58 required numbered claims). Exact corrective v6.7.7 baseline ZIP SHA-256 `5e29b45083e15a47424b84ed3462df9321ea149fd2548c946e43c184a8228709`; historical promoted run `bench_muu6lfog` remains unchanged. Release notes: `V6_7_8_CHANGELOG.md`. Qualification: `qualification/v6.7.8-qualification.{json,md}`; package `LocAI-studio_v6_7_8.zip`, inner root `LocAI-studio_v6.7.8/`. The generated qualification is the final result authority; development corrections are retained. No paid/provider/browser/devserver smoke by builder. Owner visual/live promotion remains PENDING; Self-Build UNEARNED. Older entries below are historical.


**v6.7.7 corrective reissue (2026-10-04).** App now routes DeepSeek, Z.ai and Alibaba consoles through the canonical existing saved credential; no key or deployment configuration is rewritten. Alibaba exposes read-only `GET /api/v1/models` on the configured regional workspace host, streams the raw response and does not register, qualify or price catalog models. All provider WidgetBoards share one translucent pane treatment and retain their content, IDs and saved arrangements. Connections uses the bounded Account fill chain and the standard quiet settings-rail slot, with one page title and one instance of each global widget. Core System Prompts has the canonical `chat`, `roundtable`, `projects` and `compare` definitions. Legacy provider Chat overrides remain active and visible until the owner saves/resets the shared Chat authority; retained values remain available as reference. Build Crew copy describes current Cost-aware recovery without changing the engine.

**Historical release: v6.7.7 corrective reissue.** `V6_7_7_CHANGELOG.md`; owner checks: `V6_7_7_OWNER_SMOKE.md`; generated qualification: `qualification/v6.7.7-qualification.{json,md}`; ZIP `LocAI-studio_v6_7_7.zip`, root `LocAI-studio_v6.7.7/`. Frozen owner plan: `build-contract/LocAI_v6_7_7_HUB_AUTONOMY_PROVIDER_EXECUTION_ACCOUNTS_MODERNIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md`.

v6.7.7 closes the Hub autonomy/provider seams and consolidates Accounts. A single approved execution envelope binds task-aware dispatch and replacement to tools, capabilities, containment, networking, ceilings and both Unknown approvals. Cost-aware policy activates recovery directly. One bounded transient provisioning retry precedes eligible failover; configuration/credential/permission failures produce stable holdpoints with safe provider evidence instead of a retry storm. Durable work, checkpoint, spend and attempt history survive. Mission Control uses compact approval/revision controls, independent Draft stacks, useful retained-setup navigation and visible failure history. Projects/Roundtable Source controls share the composer option row; Roundtable clearance follows measured composer height. Connections hosts one global WidgetBoard while provider pages retain provider-owned controls. Read-only provider-aware consoles and supported exact xAI API price evidence feed the existing canonical registry with source/freshness; pricing never grants model support.

1. `../BUILD_STATE.md` — current status and bounded future backlog.
2. `LocAI_ARCHITECTURE.md` — application structure and release seams.
3. `LocAI_CONTRACTS.md` — invariants and authority boundaries.
4. `LocAI_CODEMAP.md` — implementation entry points.
5. `LocAI_HISTORY.md` — newest-first changes and rationale.
6. `V6_7_7_CHANGELOG.md` / `V6_7_7_OWNER_SMOKE.md` — release scope, lineage and owner gates.
7. `INTERACT_CAPABILITY_RESEARCH.md` — historical provider offers versus implemented surfaces, with dated sources.
8. `README_WINDOWS.txt` — Windows launcher notes.

Deterministic release authority is the frozen owner plan, not this changelog. Existing permanent suites host all regressions; no version-named test tree or duplicate manifest. Final typecheck and all 16 populated blocking suites precede canonical Full Release `--promote`; that Bench creates the exact production `dist`, so there is no redundant standalone build. Generated qualification aliases point to immutable run-addressed evidence and preserve corrections. The shared release packager recomputes source/ZIP identity against the promoted candidate and refuses mismatch. Actual results, command exits, durations and fingerprints are in `qualification/v6.7.7-qualification.{json,md}`. Development audit and targeted logs remain alongside them. No paid/provider, browser/devserver or visual smoke by Cloud-Sol; owner visual/live promotion is pending, and Self-Build remains UNEARNED.

Previous version docs and qualification runs are historical. Current engineering qualification never claims visual/provider promotion or Self-Build proof.


## v6.7.9.1 corrective reissue closure (2026-10-06)

Recovered from complete supplied checkpoint 9ba6ebe; preserved all valid megabuild work. DeepSeek economics, approved-only recovery, sibling Spend Details and Alibaba catalog status were already implemented in that checkpoint. This continuation closes Account interiors across all eight providers, Ledger comparison/chart/analytics hierarchy, working Leaderboard View and Size behavior, the Capability Lens composition, and whole-document release-state / owner-visual reporting truth. No v6.7.9.2 conversational presentation changes are included.

Parent 59 claims plus the narrow recovery authority claim remain required (60 total). Deterministic structural/behavioral evidence does not establish owner visual acceptance; Accounts / Alibaba / Ledger / Leaderboard / Capabilities / Hub visual checks remain PENDING. Owner A0 → A1 → Self-Build remain pending. Generated qualification and package fingerprint govern delivery; historical BUILD_STATE entries are preserved separately under docs/archive.

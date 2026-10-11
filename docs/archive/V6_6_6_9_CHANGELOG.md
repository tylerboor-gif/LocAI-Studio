# LocAI v6.6.6.9 — De-benchmarked Hub, Repository Intelligence, Self-Heal handoffs & Memory provenance

Plan: `LocAI_v6_6_6_9_DEBENCHMARK_REPOSITORY_INTELLIGENCE_SELF_HEAL_MEMORY_PROVENANCE_BUILD_PLAN.md` · baseline: qualified v6.6.6.8 tree.
Qualification: `npm test` → release manifest 6.6.6.9 (16 release-blocking suites), run once at the end, plus typecheck and production build (`docs/qualification/v6.6.6.9-qualification.md`).

## A — Benchmarks exercise the Hub; they do not define it
- **Benchmark identity is host-owned.** `hub.activeBenchmarkId` reads it from the job definition (`benchmarkId` / preset), never from model output or goal text.
- **The generic planner teaches no benchmark literal.** The interactive-web example no longer carries `"benchmark":"odd-meter"` (the v6.6.6.8 Chess defect).
- **Model-proposed benchmark metadata is stripped at parse time.** Each removal is recorded as a plan correction before approval.
- **`isOddMeterJob` no longer matches goal regexes.** Any goal mentioning "visualizer/metronome" used to silently get Odd Meter checks.
- **Tablature semantics sit behind the Tablature adapter:** planner guidance, listen/write split, the `tablature.md` obligation, the specialist-evidence check, the causal-repair evidence test, and the repair wording. Found: the guitar-evidence check had applied to *every* listen-only audio task, so a podcast transcript would fail on "no tuning or frets".
- **Tablature gets a Benchmark preset**, so owner-composed Tablature jobs keep host-owned identity.
- **Runtime defense in depth:** a mismatched benchmark validator is refused and never executed. The Task Inspector shows the effective contract.

## G — Test Bench owner-smoke closure
- **Scroll owners.** Each view has one scroll owner. Root cause: `.bench { overflow: hidden }` from v6.6.6.1.
- **Candidate acknowledgement.** "✓ Current LocAI tree selected" (or "✓ ZIP selected").
- **Persistent run status** above every view: state, run id, started and finished times, elapsed, parsed `[k/N]` progress, exit code, and Open report.
- **Durable history.** The launcher's `GET /bench/runs` (`scripts/bench-history.mjs`) reads the immutable on-disk manifests, and the app merges them on load and after each run.

## H — New Models containment
- Root cause: `.nm-pop` and `.nm-list` grid containers had implicit `auto` tracks, sized to the min-content of long ids. The fix pins them to `minmax(0,1fr)`, gives each card `contain: inline-size`, and clamps text with full-text titles.

## B/C — Repository Intelligence (read-only LocAI Source)
- **Index** (`scripts/repo-intel.mjs`) of the live tree:
  - snapshot identity;
  - retrieval by lexical match, symbols, path authority, import-neighbourhood edges, and style-reference edges (component `className` → CSS rules);
  - bounded windows (≤ 320 lines) and bounded reads (≤ 200 lines);
  - launcher routes `/repo/status|search|read` only, with no write, patch, run or package route.
- **Gate** (`utils/repoIntel.ts`): "LocAI" plus source intent, or armed for the conversation. Off always wins. "LocAI looks great today" never retrieves. Every use shows a receipt.
- **Surfaces** (`utils/locaiSourceContext.ts`, `components/LocaiSourceControl.tsx`):
  - *Interact:* gated evidence for this turn only, with the receipt on the reply.
  - *Projects:* a separate "LocAI Source" virtual source with mode, pinned refs (≤ 80 lines each) and a Deep Work subsystem map ($0, no raw source).
  - *Roundtable:* shared evidence once per run, plus bounded seat follow-up reads via `[[locai-read path:a-b]]`. "Full files to every seat" never sends the repository.

## D — Memory provenance
- **Source refs.** `MemoryProvenance.sourceRefs` / `derivedFrom` / `origin`. Explicit memory writes during a sourced turn carry the evidence refs and origin (surface, conversation, turn, provider, model, seat). Retrieval itself never writes memory.
- **One freshness resolver** (`utils/memorySourceRefs.ts`) used by the manifest for repository snapshots and legacy project-file digests. `ACCEPTED · STALE · derived from LocAI snapshot …` is shown, and current source outranks memory (`implementationTruth`).
- **Fixed — deletion:** both delete paths left the provenance sidecar behind. Sidecars are now removed with the body, and a startup orphan cleanup removes old ones.
- **Fixed — compaction data loss:** an oversized destination was refused, yet the run-scratch sources were archived and deleted anyway. The destination is now verified before archiving, and `derivedFrom` lineage is recorded.

## E — Thinking surfaces → Work Queue → Hub
- **Drafts only on explicit request.** A "make a ticket for that" request produces an owner-review draft from the reply's ```locai-ticket block, with provenance and refs. `requestWorkHandoff` refuses it until the owner confirms it in Work Queue.
- **Found:** `newTicket` / `normalizeTicket` whitelists dropped the new fields, which would have disabled the review gate.
- **Structured `RepairRequest`** in the Hub-bound packet, and the owner-selected `RoundtableHandoff` (outcome, dissent, file hashes). The planner renders both as ADVISORY; the Lead plans.

## F — Self-Build manifest
- **Derived manifest.** `utils/bench/buildManifest.ts` derives a canonical manifest from the Markdown contract (primary plus addenda): identity, effective claims with sources and overrides, file expectations, acceptance, verification and package. It is attached at plan-attach.
- **Drift gate.** A PASS run against a drifted manifest is never green.

## I — Pricing coverage closure
- **Verified from Z.ai's official page:** GLM-Image at $0.015 per image and CogVideoX-3 at $0.2 per video (new `per-video` unit).
- **Not on OpenAI's official page:** `gpt-5.1-codex-max`, `gpt-5.1-codex-mini` and `gpt-5.2-codex` are absent (only `gpt-5.3-codex` is listed). They stay Unknown with the reason recorded; aggregators are rejected as a source.
- **Report:** 8 genuine gaps plus 2 rolling aliases (Unknown by design), and no false zeros.

## J — Identity
- `BUILD_STATE.md` banner, `package.json`, the lockfile, `APP_VERSION`, the release notes and the qualification all agree on 6.6.6.9.


---

# Corrective reissue (same version) — 2026-09-27

Contract: the original plan plus `docs/build-contract/V6_6_6_9_CORRECTIVE_ADDENDUM_1.md` (the reissue plan and the owner addenda). This reissue does not roll back any original v6.6.6.9 work unless the reissue plan says so. The original qualification is preserved as `docs/qualification/v6.6.6.9-qualification-original.*`.

## A — Chess vs Grok crash closure
- **Root causes:**
  1. The lenient parser silently reduced an obsolete `{"requests":[…]}` manifest to "no capabilities", so the bridge check was skipped.
  2. Job state saved on a debounce, so finished paid work was lost when the renderer crashed during verification.
- **Manifest:** `runtimeAuthority.validateRuntimeManifest` is the single, strict authority: `parseRuntimeManifest` derives from it, and a malformed manifest grants nothing. The benchmark owns its canonical manifest (`runtime.manifest`), injected as exact JSON. `verifyRuntimeBridge(required)` fails closed.
- **Durable before risky:** `writeOutputCheckpoint` stores file hashes, artifact id/revision and the dependency-input fingerprint, then `flushJobs()` runs before any verification. The owner preview is gated too (`artifactPreviewAllowed`).
- **$0 recovery:** `recoverableOutput` replays verification and settlement from hash-matched bytes. The artifact id, revision and content hash are preserved, with zero worker or provider turns; the paid closing review is deferred to an explicit owner choice. Changed inputs are never replayed.
- **Standalone continuity and diagnostics:** Standalone jobs use Job Files, with no contained-workspace reconcile. Diagnostics resolve each file's authority.
- **Seam breadcrumbs:** hidden verification and owner preview are labelled distinctly.

## B–L
- **B:** `utils/benchmarkAdapters.ts` plus `benchmarkAdapters/{tablature,oddMeter}.ts` own all specialist semantics; generic Hub files name no benchmark.
- **C:** Repository Intelligence adds server/ and migrations/ and reference/usage edges; each Projects and Roundtable answer carries its own receipt.
- **D/E:**
  - The Projects LocAI Source card uses a vertical rail layout.
  - Roundtable file context and LocAI Source moved to Files.
  - Send to Hub carries the real evidence, snapshot and turn.
- **F/G:**
  - Stance cleanup, with a load-path migration where custom ids are untouched.
  - Engineering Design Sprint with root-cause analysis.
  - `VerdictPolicy` with a deterministic chair (the Producer, otherwise the first configured participant) and retained dissent.
  - Stance requirements enforced; explicit `DEFAULT_STANCE_ID='panel'`.
  - The Producer role is capability-gated (tool-capable model and route).
- **H3:** `selfBuildFreeze.ts` and `SelfBuildFreeze` produce a Build Contract `.md` plus a manifest with provenance.
- **I:** Promotion keeps the union of lineage; the startup repository status is metadata only.
- **J:** The New Models intro copy is bounded to its popover.
- **K:**
  - Alibaba Tokyo media pricing and estimators.
  - Kimi Highspeed: the official CNY row was verified (a strict 2× of K2.7 Code); the USD values are owner-supplied. It is now a single source row; the Hub had been prefix-pricing it.
  - The Codex models shut down on 2026-07-23 are tombstoned, with historical prices kept.
- **L:** The same-version flow is proven end to end. **Fixed:** the Bench and the packager computed candidate fingerprints differently. They now share one `isCandidateSource`.

## Owner request — draft-stage header pill
`DraftHeaderActions` (Ready chip · Discard draft · Save as preset · Create job →) in a fit-to-content pill; the bottom Ready bar is removed.


---

# Final recovery reissue (same version) — 2026-09-28

Contract: the original plan, then addendum 1, then addendum 2 (`docs/build-contract/V6_6_6_9_CORRECTIVE_ADDENDUM_2.md`). Nothing earlier is rolled back unless the plan says so. The earlier qualifications are preserved.

## B — Chess Move (the blocker)
- **Root cause:** the sandbox was `allow-scripts` only, so the browser blocked form submission and the submit handler never fired.
- **Fix:** one `ARTIFACT_SANDBOX` (`allow-scripts allow-forms`) shared by owner preview and the hidden verifier. The single CSP in `composeSrcdoc` gains `form-action 'none'` and `base-uri 'none'`; `form-action` does not fall back to `default-src`.
- **Tests:** the reference Chess artifact uses a real form. A $0 owner-path canary (linkedom real DOM → production composition → real bridge → stub) plays e2e4 and gets e7e5.

## A — Owner decision lifecycle
- **No review before the owner:** `awaitsOwnerDecision` means artifact jobs never buy a Lead review before the owner decides.
- **Owner actions:** `ownerAccept` · `ownerAcceptWithReview` (exactly one explicit review) · `ownerReject(attribution)` · `ownerRevise` (neutral; an owner-mode repair of the same artifact, not capped by the repair budget).
- **Disposition vs attribution:** `objectiveDisposition` and `failureAttribution` are separate. Only a `model` attribution emits a competence outcome. The not-run review state is truthful (`not-run-owner-accepted`).
- **Found and fixed:**
  1. Artifact state always went to the Project store. `setArtifactState` now routes by authority, so Standalone artifacts were stuck pending until this fix.
  2. The history guard silently dropped owner patches. The disposition is now written while the job is still under review.
  3. A revision run went straight to an automatic review; the disposition is now cleared at run start.
  4. Owner revisions skipped deterministic checks; they now inherit the producer's checks.

## C · D · E · F · G
- **C — artifact viewer:**
  - `artifactStageHeight`: expanded mode fills the workspace (the old rule reused the content height).
  - A single scroll owner.
  - A boot gate (frame loaded + handshake + first size).
  - A persistent hidden mount across WBS/Timeline/Log.
  - Permission and session-close receipts.
- **D — live activity:** `beginJobCall`/`endJobCall` make planning and closing review live activity; Stop is truthful.
- **E — spend:**
  - **E1 root cause:** Responses settlement ran only on the success path, so interrupted requests recorded $0. They are now settled from usage if it was reported, otherwise as a labelled estimate.
  - **E3–E5:** Kimi Highspeed row (owner console); Batch rows (never Highspeed); `KIMI_TOOL_PRICING` + `kimiToolCharge` billing conditions, replacing the stale flat $0.005.
- **F — cosmetic:** the New Models intro wraps in full (the clamp is reversed per plan); the draft header uses three zones.
- **G — cleanup:**
  - "Producer" in visible UI and model-facing contracts, including uppercase BUILDER in two stance prompts.
  - The dead `oddMeterTaskChecks` removed; the core `artifactFile.shape` type made generic.
  - The strict-parser comments corrected.

## Owner request
- **Download candidate ZIP:** `BuildFromPlanBoundary` in `packaged` → `healDownloadUrl(job, candidatePackage.zip.name)`, with the SHA and qualification on the link.

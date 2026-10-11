# LocAI v6.6.6.6 — Hub Closure, Durable Bench, Model Lifecycle, Pricing Truth & Benchmark Framework

Plan: `LocAI_v6_6_6_6_HUB_CLOSURE_DURABLE_BENCH_PRICING_TRUTH_BUILD_PLAN_REVISED.md` · baseline v6.6.6.5 · price inputs frozen 2026-09-23.
Qualification: `npm test` → release manifest 6.6.6.6, **16 release-blocking suites, 44 files, all pass** ($0, no provider, no network). Report: `docs/qualification/v6.6.6.6-qualification.md`.

## Gate B — Permanent Bench
- `src/utils/bench/suites.ts`: 16 permanent suites (one folder each under `tests/`) + release manifests. `scripts/run-suites.mjs` is the only runner (`npm test`, `npm run test:suite <id>`, `npm run test:all`).
- Bench cases are derived one-per-suite; Full Release = core + the manifest's blocking suites.
- **Defect fixed:** Full Release filtered to case ids that no longer existed and silently ran only version/typecheck/build.
- An empty suite is **UNQUALIFIED** (Bench verdict UNPROVEN; runner exit 3), never a pass. The version-pile guard applies only to executable test locations.

## Gate C — Hub presets + Benchmark contract
- `src/data/benchmarks.ts` is the canonical benchmark contract: launch content, producer checks, runtime capabilities, canary, crew selection. Hub presets are generated from it.
- Presets: Build LocAI from Plan, Repair Ticket Backlog, Debug this, Build plan, Model Integration, plus Benchmarks (behold, odd-meter, Tiny Stateful Website). Parity audit / Button honesty / Path check → Test Bench suites. Changelog + digest and the project smoke preset → retired.
- `$0` canaries (`tests/benchmark-canaries/`): only model output is substituted (`tests/support/canary.ts`). Each asserts zero provider calls, that every turn was built by the Hub and addressed to a real crew seat, and that the job settled at $0. Real Website and Chess vs Grok are declared but not runnable.

## Gate A — Tablature causal repair + general dependency invalidation
- `src/utils/specialistEvidence.ts`: a listen-only audio reply needs substantive evidence (tuning, string/fret, notes/chords, bars/phrases, rhythm/technique, proof verdict, or a bounded inability tied to the clip). A preamble does not settle.
- `hubRepair.requestCausalRepair`: a downstream failure caused by empty upstream evidence repairs the upstream; the writer is not retried. It is bounded, and ends honestly as blocked.
- `hub.invalidateDependents` + `buildLedger.invalidateTaskCheckpoint`: fresh-attempt semantics.
  - Prior attempts are kept in history.
  - Attempt-local bookkeeping is cleared.
  - The workspace is untouched.
- Checkpoints carry a dependency-input fingerprint (`utils/dependencyInputs.ts`), so a changed input is detected automatically before the task runs.
- **Defect fixed:** a fresh attempt of the same task lost its file-lineage parent.

## Gate D — Discovery + lifecycle
- xAI `/v1/models` sends the bearer credential; with no key, no request is made.
- `data/modelLifecycleRegistry.ts` + `modelDiscovery.reconcileRawId`: every raw id is recorded and reconciled as supported, alias, deprecated, retired, ignored or new.
- Retirements are durable tombstones. Lifecycle is re-checked on read (New→Supported and Supported→Retired take effect without rediscovery), and the stored backlog is migrated.
- New image/video/audio/realtime ids alert (no Hub route); embedding/moderation/internal ids are recorded only.

## Gates E/F — Pricing truth
- `utils/exactPricing.ts` is the ONE resolver. Data lives in `data/exactModelContracts.ts` and `data/geminiPricing.ts`.
- Contracts carry an explicit `outputLimit` ("unlimited" for Grok 4.7), batch, Fast Mode with its request shape, and mode combinations. Fast+Batch is `not-documented`/`unsupported` and is refused, never inferred.
- **Defects fixed:** Grok 4.7 >200K output was billed at $6 instead of $12; the legacy xAI cost path lacked grok-4.7.
- Opus 5.5 Fast Mode: `speed:"fast"` + `fast-mode-2026-02-01`, admitted by the Hub only where the contract allows.
- Gemini:
  - every published rate, including the UTC Dec 31 / Jan 1 introductory boundary;
  - aliases are never priced as a family;
  - audio settles from reported tokens, and only the preflight conversion is Unknown;
  - image per-resolution and Veo per-second prices;
  - coverage is shown separately from freshness.

## Gate H — Mission Control lifecycle truth
- Stop appears only for stoppable execution (a live request or approved runnable work). Paused offers Resume. Owner-stop provenance is kept.
- Finished jobs read Complete or Ended with failures.
- The Build Crew line comes from the canonical lifecycle.
- One context popover is open at a time.
- The timeline records job creation → planning (including cancelled) → corrections → awaiting approval → tasks → review → terminal.
- The artifact view has a header row.

## Gates I/J/K/L
- **I:** "Discard draft" is available from the first composer screen. It removes the ledger and any pending seed, and is blocked by any provider-attempt evidence. Standalone jobs show an explicit no-Project state.
- **J:** each role's basis is one of preset seed, your choice, evidence recommendation, capability fallback, default · no evidence, or Legacy / origin unknown. Capability substitutions stay task-level.
- **K:** one Work Queue action bar and one router. Resolve ticket records evidence. The Bench reconciliation hook reopens a ticket only on a fresh FAIL of the exact linked id, and preserves the prior resolution. Demo fixtures moved to the Test Bench.
- **L:** the closing reviewer receives the immutable bytes of the exact revision, the verifier contract and the required behaviour. Defects are classified: additive enhancements and claims about uninspected existing files never trigger a repair. Artifact identity comes from lineage first (`repairsArtifactId`), so a repair produces r2 of the same artifact.

## Gate G — Ledger/Squad UX
- Sticky local navigation.
- Leaderboard scatter and Published Pricing comparison charts over the same rows as the tables; creative prices are charted in their own units.
- Sources cards: labelled facts and a single action whose emphasis follows need.

## Gate M — Artifact Runtime II substrate
- `utils/artifactCapabilities.ts`: capabilities are enabled, reserved-unimplemented or unknown. Structured denials; declaration never activates a reserved capability.
- `handleArtifactBridgeRequest` gives an envelope and receipts. The state handler is unchanged.
- Benchmark capability hooks.

## v6.6.6.6 corrective reissue (same version)

Follow-up RCA reissue: fixed non-converging discovery reconciliation that retained stale lifecycle fields and recursively notified the New Models indicator. Retired tombstones are now persisted on catalog writes/migration, while raw-id reconciliation is read-only. Five targeted regressions were added to the existing suite. The release Bench was not rerun for this follow-up; the earlier qualification applies only to its prior candidate.

- Fixed the root-render stack overflow from stored model discoveries: reconciliation no longer asks the full display roster which may itself read discovery. Its supported-id index comes from declared curated sources and live registrations, with lazy initialization after provider imports. Permanent mounted regressions cover fresh StrictMode boot, persisted discovery and Hub job reload, and Hub → Global Ledger → Squad; a discovery regression exercises the recursive selector edge.
- Sora 2 and Sora 2 Pro are durable retired tombstones (sunset 2026-09-24). Raw OpenAI discovery cannot relabel them New / Unqualified or offer Learn & Integrate.
- Gemini Sources & Freshness now identifies the published `geminiPricing.ts` input (verified 2026-09-23) and exact/date-aware `exactPricing.ts` resolver. Numerical rates are unchanged.
- Artifact Runtime II stale revisions now return `revision-not-authorized` in the guest response and per-revision receipt. No new artifact capability was granted.
- Corrected `BUILD_STATE.md`'s current heading and historical v6.6.6.5 TODO. This is a corrective reissue, not a new version.

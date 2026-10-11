# LocAI v6.7.9.1 changelog — Hub economic recovery / product polish corrective

Release 6.7.9.1 implements the frozen owner plan `docs/build-contract/LocAI_v6_7_9_1_HUB_ECONOMIC_RECOVERY_PRODUCT_POLISH_CORRECTIVE_BUILD_PLAN_AMENDED_2026-10-06.md` (SHA-256 `e97bfb6555db92290e9cc4f2d277d1ba99ed47cf578b75d0afbaea0bb3ac07e8`) with the four-clause owner verification supplement (SHA-256 `f517ac03aab50ecc94cca450b0df00d17433670fc305e4f58b72799fa88e5044`): 59 required claims, none dropped, weakened or merged. Baseline: exact v6.7.9 ZIP SHA-256 `5c0dd3fd35dc3645a833a9896535710c05321b3eded2fee22bd8e3f0e7f845de`.

## Hub economics and recovery
- One durable economic record per wallet (IndexedDB, immutable request IDs); visible and scheduler money agree. Failed/ambiguous dispatch is unresolved exposure, never hidden known spend (baseline defect $0.86 vs $0.06 reproduced and retained).
- Atomic competing admissions, idempotent late/duplicate reconciliation, one-time migration of historic jobs, scheduler leases with epoch fencing, durable owner Stop.
- Bounded persistent recovery: one same-seat retry, finite attempt ceiling, no alternate cycling, 10-minute window, bounded Retry-After backoff; hidden adapter retries suppressed in Hub.
- Approved task output minimum preserved; truncated output (including Responses-family `max_output_tokens`) never completes a task.
- Managed runtime provisioning journaled before dependent dispatch; changed inputs advance only after acknowledgement.

## Acceptance
- Goal-derived Acceptance Contract frozen at approval, visible before approval, owner acknowledgement for uncheckable criteria; source-blind verifier scripts; budgeted reviewer verdicts; contained source/diff grading; failed criteria drive bounded repair with exact evidence.
- Runtime II network-edge proof: reference chess artifact through the production host, Hub sender, broker, actual adapter and parser with only `fetch` replayed; typed fault matrix (429, 502, timeout, malformed body, contract violation, spend policy, missing credential, 401); provider success never implies artifact success; final verified revision is the recorded, opened, packaged and accepted one.

## Product polish
- Unified Account interiors, Leaderboard size/controls, Capabilities subspace, spend chart and reconciliation, finance snapshots, Alibaba catalog/Generate truth, read-only contained dependency readiness.

## Evidence and qualification
- All 59 claims mapped to executed production-path assertions (`scripts/claim-evidence-map.mjs`); suite intents declared and integrity-checked.
- Deterministic replay evidence is labelled separately from live evidence. No paid, live-provider, browser or Self-Build calls were made by builders.
- Owner smokes pending: A0 (immutable artifact lifecycle) → A1 (Runtime II / Three.js execution) → final-boss Self-Build. See `docs/V6_7_9_1_OWNER_SMOKE.md`.


## v6.7.9.1 corrective reissue closure (2026-10-06)

Recovered from complete supplied checkpoint 9ba6ebe; preserved all valid megabuild work. DeepSeek economics, approved-only recovery, sibling Spend Details and Alibaba catalog status were already implemented in that checkpoint. This continuation closes Account interiors across all eight providers, Ledger comparison/chart/analytics hierarchy, working Leaderboard View and Size behavior, the Capability Lens composition, and whole-document release-state / owner-visual reporting truth. No v6.7.9.2 conversational presentation changes are included.

Parent 59 claims plus the narrow recovery authority claim remain required (60 total). Deterministic structural/behavioral evidence does not establish owner visual acceptance; Accounts / Alibaba / Ledger / Leaderboard / Capabilities / Hub visual checks remain PENDING. Owner A0 → A1 → Self-Build remain pending. Generated qualification and package fingerprint govern delivery; historical BUILD_STATE entries are preserved separately under docs/archive.

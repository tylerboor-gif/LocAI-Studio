# v6.8.6.2 — claim matrix

Each claim → its focused tests (fixtures, $0) → its owner evidence or what is pending. Track I (Gate I) registers its claim here first; Track M adds its gates' claims to this same table.

| Claim | What it means | Focused tests | Owner-Mac |
|---|---|---|---|
| `v6862.batch_integration` | New Models multi-select → one packet per model → one Hub approval card (unchanged $1 per job, batch total, concurrency 1–4) → one `model-integration` job per packet bounded by a shared hard batch wallet, failures isolated, never auto-retried → deterministic Combine into `INTEGRATION_BATCH_PLAN.md` (qualified sections, cross-model checklist, Excluded) that the Build From Plan intake accepts; the single-model flow is unchanged | `model-discovery/batch-integration.tsx` (12 assertions, golden `model-discovery/golden/integration-batch-plan.md`) | Track M smoke panel check 11 (fixture mode) PENDING; first real paid batch is an owner action after release, not a build claim |
| `v6862.capability_contract` | TaiCapability contract v1 (additive to CapabilityContract v1) and the resolver: effect-class derivation table (read auto with consent / card / refused; create owner choice; send and delete always ask; spend refused; unknown treated as send), owner approval only tightens, Unknown propagates, readiness mapped from broker manifests, capability switches with the existing approval stores, deterministic snapshot that references model facts and never copies them | `live-session/v6862-capability-contract.ts` | Smoke panel check 2 (resolver snapshot) PENDING |

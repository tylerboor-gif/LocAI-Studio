# v6.8.1 — qualification claim delta and plan-ID → qualification-ID mapping

Frozen plan: `LocAI_v6_8_1_INTELLIGENCE_GOVERNOR_EVIDENCE_INTEGRITY.md`
(SHA-256 `ca70394abf92bad0a36b3fe20b837ea6d90cab25631acf446cfc2dbd5b39f04f`).

## Claim identity rule (owner direction, 2026-10-07)

Every required v6.8.1 plan claim uses the build plan's own identity **verbatim** as its canonical qualification-manifest ID.
The plan defines one dotted ID (§8.1 `governor.production_authority.none`); its §35 required-coverage list is numbered,
so those claims take the mechanical form `plan.35.N` (section · item), following LocAI's existing `owner.SS.II` precedent.
No plan claim may be renamed, collapsed into a broader claim, substituted with a "similar" existing claim, or dropped
because adjacent behavior happens to be tested. One plan claim may own several assertions. Implementation-only
subclaims may be added beneath a plan claim but never replace it. Inherited historical claim IDs are not churned.

`tests/bench-integrity/v681-claim-traceability.ts` proves: every required ID below exists exactly once in this manifest,
appears in the mapping table, and — once the package version is 6.8.1 — has at least one passing assertion. A `pending`
row is permitted only before the version bump.

```yaml
release: "6.8.1"
schema: "locai-build-claims-v1"
claims:
  - id: governor.production_authority.none
    required: true
    evidence: [source-static]
  - id: plan.35.1
    required: true
    evidence: [production-behavior]
  - id: plan.35.2
    required: true
    evidence: [production-behavior]
  - id: plan.35.3
    required: true
    evidence: [production-behavior]
  - id: plan.35.4
    required: true
    evidence: [production-behavior]
  - id: plan.35.5
    required: true
    evidence: [production-mount]
  - id: plan.35.6
    required: true
    evidence: [production-behavior]
  - id: plan.35.7
    required: true
    evidence: [production-behavior]
  - id: plan.35.8
    required: true
    evidence: [production-behavior]
  - id: plan.35.9
    required: true
    evidence: [source-static]
  - id: plan.35.10
    required: true
    evidence: [source-static]
  - id: plan.35.11
    required: true
    evidence: [production-mount]
  - id: plan.35.12
    required: true
    evidence: [production-mount]
  - id: plan.35.13
    required: true
    evidence: [production-mount]
  - id: plan.35.14
    required: true
    evidence: [production-mount]
  - id: plan.35.15
    required: true
    evidence: [production-mount]
  - id: plan.35.16
    required: true
    evidence: [production-mount]
  - id: plan.35.17
    required: true
    evidence: [production-behavior]
  - id: plan.35.18
    required: true
    evidence: [production-mount]
  - id: plan.35.19
    required: true
    evidence: [source-static]
  - id: plan.35.20
    required: true
    evidence: [production-behavior]
  - id: plan.35.21
    required: true
    evidence: [production-behavior]
  - id: plan.35.22
    required: true
    evidence: [production-behavior]
  - id: corrective.6.1
    required: true
    evidence: [wire-request, production-behavior]
  - id: corrective.6.2
    required: true
    evidence: [wire-request, production-behavior]
  - id: corrective.6.3
    required: true
    evidence: [wire-request, production-behavior]
  - id: corrective.6.4
    required: true
    evidence: [wire-request, production-behavior]
  - id: corrective.6.5
    required: true
    evidence: [production-behavior]
  - id: corrective.6.6
    required: true
    evidence: [wire-request, production-behavior]
  - id: corrective.6.7
    required: true
    evidence: [production-behavior]
  - id: corrective.6.8
    required: true
    evidence: [production-behavior]
  - id: corrective.6.9
    required: true
    evidence: [production-behavior]
  - id: corrective.6.10
    required: true
    evidence: [wire-request, production-behavior]
  - id: corrective.6.11
    required: true
    evidence: [production-behavior]
  - id: corrective.18.a
    required: true
    evidence: [wire-request, production-callsite, production-behavior]
  - id: corrective.18.b
    required: true
    evidence: [wire-request, production-callsite, production-behavior]
  - id: corrective.18.c
    required: true
    evidence: [wire-request, production-callsite, production-behavior]
  - id: corrective.18.d
    required: true
    evidence: [production-behavior]
  - id: corrective.18.e
    required: true
    evidence: [production-callsite, production-behavior]
```

## Mapping

| Plan ID | Plan text (verbatim) | Qualification ID | Status | Evidence (test file · assertion ids) |
|---|---|---|---|---|
| §8.1 `governor.production_authority.none` | Explicit no-production-authority gate | governor.production_authority.none | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.no_production_authority |
| §35.1 | telemetry self-exclusion | plan.35.1 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.self_exclusion |
| §35.2 | strict historical as-of boundary | plan.35.2 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.strict_as_of |
| §35.3 | downstream outcome self-exclusion | plan.35.3 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.downstream_outcomes |
| §35.4 | aggregate evidence bounds | plan.35.4 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.aggregate_bounds, v681.gov.projection_manifest |
| §35.5 | Capability Lens/Governor parity | plan.35.5 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.lens_parity |
| §35.6 | Compare/Roundtable minimum eligibility | plan.35.6 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.min_participants |
| §35.7 | integer ordinal validation | plan.35.7 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.integer_ordinals |
| §35.8 | Seed anti-leading/rubric integrity | plan.35.8 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.seed_integrity |
| §35.9 | explicit no-production-Governor authority | plan.35.9 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.no_production_authority (shared with §8.1, both IDs carried) |
| §35.10 | plan-ID → qualified-ID traceability | plan.35.10 | implemented | bench-integrity/v681-claim-traceability.ts · v681.trace.manifest |
| §35.11 | human evidence preview | plan.35.11 | implemented | mounted-ui/decision-lab.tsx · v680.lab.mounted_preview_run_grade_reload |
| §35.12 | case-level fast grading | plan.35.12 | implemented | mounted-ui/decision-lab.tsx · v680.lab.mounted_preview_run_grade_reload |
| §35.13 | Results/Evaluations separation | plan.35.13 | implemented | mounted-ui/decision-lab.tsx · v680.lab.mounted_preview_run_grade_reload |
| §35.14 | Preferences numeric editing | plan.35.14 | implemented | mounted-ui/about-locai.tsx · v680.about.local_preferences_hard_enforcement |
| §35.15 | Test Lab Enter/Shift+Enter | plan.35.15 | implemented | mounted-ui/test-lab.tsx · v680.lab.real_destination_prefill_no_send |
| §35.16 | Test Plan bundling | plan.35.16 | implemented | mounted-ui/test-lab.tsx · v681.lab.test_plans |
| §35.17 | radial provider/destination derivation | plan.35.17 | implemented | mounted-ui/test-lab.tsx · v681.lab.radial_destinations; mounted-ui/app-root.tsx · v681.lab.radial_app_prefill |
| §35.18 | TAI Test-Lab-only isolation | plan.35.18 | implemented | mounted-ui/tai-companion.tsx · v681.tai.* (10 assertions) |
| §35.19 | fixed/full-height shell behavior | plan.35.19 | implemented | mounted-ui/decision-lab.tsx · v680.lab.route_style_contract |
| §35.20 | policy snapshot provenance | plan.35.20 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.immutable_decision_provenance |
| §35.21 | capability snapshot provenance | plan.35.21 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.immutable_decision_provenance |
| §35.22 | outcome linkage cannot mutate decision-time evidence | plan.35.22 | implemented | storage-integrity/governor-evidence-integrity.tsx · v681.gov.immutable_decision_provenance |

### Corrective addendum (owner-smoke RCA, 2026-10-08) — Hub Hosted Shell + shared spend admission

Authority: `LocAI_v6_8_1_CORRECTIVE_RCA_HUB_HOSTED_SHELL_AND_ROUNDTABLE_SPEND_ADMISSION.md` (frozen beside the plan).
That addendum numbers its required regressions (§6.1–6.11, §18 Cases A–E) without dotted IDs, so they take the same
mechanical form: `corrective.6.N` and `corrective.18.x` (Case A → `corrective.18.a`; the canonical claim parser admits lowercase identifiers only).

| Plan ID | Plan text | Qualification ID | Status | Evidence |
|---|---|---|---|---|
| Corrective §6.1 | Fixture accepts dispatch and lists >1,000 unrelated scratch files; LocAI retrieves only declared exports. Real provider large-build acceptance remains OWNER LIVE SMOKE PENDING | corrective.6.1 | implemented | hub-execution/hosted-shell-export.tsx · v681c.hub.scratch_vs_export |
| Corrective §6.2 | provider artifact-export location does not contain node_modules or build scratch | corrective.6.2 | implemented | hub-execution/hosted-shell-export.tsx · v681c.hub.scratch_vs_export |
| Corrective §6.3 | OpenAI container file listing paginates correctly | corrective.6.3 | implemented | hub-execution/hosted-shell-export.tsx · v681c.hub.scratch_vs_export, v681c.hub.exact_outputs_stop_early |
| Corrective §6.4 | retrieval imports only declared outputs, not arbitrary changed runtime files | corrective.6.4 | implemented | hub-execution/hosted-shell-export.tsx · v681c.hub.scratch_vs_export, v681c.hub.exact_outputs_stop_early |
| Corrective §6.5 | interactive-web gets an explicit export boundary even when expectedArtifact.kind !== file | corrective.6.5 | implemented | hub-execution/hosted-shell-export.tsx · v681c.hub.interactive_web_contract |
| Corrective §6.6 | ambiguous transport after mutation: no blind dirty-runtime reuse; canonical inputs restored into a fresh runtime; prior spend and provenance retained | corrective.6.6 | implemented | hub-execution/hosted-shell-export.tsx · v681c.hub.no_dirty_runtime_reuse, v681c.hub.clean_reuse_and_expired_probe; hub-execution/502-complete-job.tsx · hub.complete_502-same |
| Corrective §6.7 | existing bounded recovery remains intact | corrective.6.7 | implemented | hub-execution/502-complete-job.tsx · hub.complete_502-same (bounded attempts, resumedFromAttemptId) |
| Corrective §6.8 | existing spend/accounting remains intact | corrective.6.8 | implemented | hub-execution/502-complete-job.tsx · hub.complete_502-same (known container charges preserved, both sessions billed) |
| Corrective §6.9 | existing lineage remains intact | corrective.6.9 | implemented | hub-execution/502-complete-job.tsx · hub.complete_502-same (attempt lineage) |
| Corrective §6.10 | pinned-artifact behavior remains intact | corrective.6.10 | implemented | provider-wire/execution-environments.ts · v672.execution.openai_roundtrip (durable pinned snapshot) |
| Corrective §6.11 | isolated offline/no-network verification still runs against final canonical revision | corrective.6.11 | implemented | hub-execution/502-complete-job.tsx · hub.complete_502-same (runtime self-test behind a fixture that throws on any non-fixture network) |
| Corrective §18 Case A | known model estimate + optional hosted tools: known seats admitted | corrective.18.a | implemented | provider-wire/shared-spend-admission.tsx · v681c.spend.known_seats_wire_parity |
| Corrective §18 Case B | provider wire-shape parity (Gemini vs OpenAI-compatible) | corrective.18.b | implemented | provider-wire/shared-spend-admission.tsx · v681c.spend.known_seats_wire_parity |
| Corrective §18 Case C | one genuinely Unknown-price seat does not block known seats | corrective.18.c | implemented | provider-wire/shared-spend-admission.tsx · v681c.spend.unknown_seat_isolated, v681c.spend.preflight_honesty |
| Corrective §18 Case D | hosted tool requested after model admission: policy at the tool boundary | corrective.18.d | implemented | provider-wire/shared-spend-admission.tsx · v681c.spend.invoked_tool_boundary |
| Corrective §18 Case E | canonical pricing identity shared by Roundtable and the broker | corrective.18.e | implemented | provider-wire/shared-spend-admission.tsx · v681c.spend.canonical_price_identity |

### Superseded inherited claim

| Historical claim | Status | Reason |
|---|---|---|
| `hub.execution.retry_reuses_runtime` (v6.7.9.1) | **superseded by `corrective.6.6`** | Owner-authorized corrective §5.D reverses its meaning: after an ambiguous stateful dispatch the runtime is retired and a fresh one is materialized from LocAI's canonical inputs. Its assertions in `hub-execution/502-complete-job.tsx` were inverted (one container → two; a reuse probe → no probe of the dirty runtime) and now prove `corrective.6.6`. Historical v6.7.9.1 qualification records are unchanged. |

### Inherited v6.8.0 claims touched by this release

These keep their canonical v6.8.0 identities; their assertions were updated to the corrected v6.8.1 contract.

| v6.8.0 claim | Test | Change |
|---|---|---|
| governor.evidence | storage-integrity/governor-evidence.ts · v680.evidence.asof_and_eligibility | The v6.8.0 assertion *required* the case's own sourceRef execution in its evidence (the leak). Now asserts it is excluded and counted. |
| governor.protocol | provider-wire/governor-decisions.ts · v680.protocol.fail_closed | The v6.8.0 assertion *accepted* ordinal `1.25`. Now rejects fractional and out-of-bounds levels. |
| governor.economics | provider-wire/governor-decisions.ts · v680.decisions.* | Wire body is the recorded candidate projection, not the raw snapshot. |
| decision_lab.owner_flow | mounted-ui/decision-lab.tsx · v680.lab.mounted_preview_run_grade_reload | Egress asserted to equal the projection payload; no snapshot id or raw rows sent. |

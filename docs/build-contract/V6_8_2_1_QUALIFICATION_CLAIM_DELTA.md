# v6.8.2.1 qualification claim projection

Frozen owner plan: `LocAI_v6_8_2_1_STABILITY_HUB_ROUNDTABLE_FULL_SEND_RADIAL_BUILD_PLAN_2026-10-08.md` · SHA-256 `5520bcdff4e0ada7e22da6ca1f56b14598a19d96bdda665e0066717fc1e7b4c1`.
Every `v6821.*` ID from the plan, verbatim, exactly once. Status vocabulary: **implemented** (deterministic behavioral
evidence names the claim) · **partial** (shipped, evidence incomplete) · **pending-owner** (requires real-browser/owner
proof) · **not-implemented**. Deterministic evidence is not owner acceptance. No paid builder calls.

Counts after surgical corrective reissue: 31 implemented · 1 partial · 2 pending-owner · 0 not-implemented (of 34). All original IDs and the frozen owner plan are preserved.

**Release disposition: BLOCKED** (plan §12 vocabulary). Mandatory popover geometry / Test Lab rail proof and real iframe readability remain unqualified. All five owner smokes remain pending. The shipped 16-suite passing record is preserved, with selective corrective evidence in `docs/qualification/v6.8.2.1-corrective/`; it is not represented as a new complete-grid qualification or promoted release manifest. Hosted Shell large-build compatibility is UNKNOWN; the separately permissioned offline contained Vite/Three alternative is tested with a real installed dependency tree. The >85% owner success aspiration is NOT demonstrated.

```yaml
release: "6.8.2.1"
schema: "locai-build-claims-v1"
claims:
  - id: v6821.roundtable.semantic_admission_parity
    required: true
    evidence: [production-behavior]
  - id: v6821.roundtable.estimate_reservation_coherence
    required: true
    evidence: [production-behavior]
  - id: v6821.roundtable.output_allowance_real_wire
    required: true
    evidence: [production-behavior]
  - id: v6821.roundtable.unknown_spend_separation
    required: true
    evidence: [production-behavior]
  - id: v6821.roundtable.multi_seat_execution_recovery
    required: true
    evidence: [production-behavior]
  - id: v6821.roundtable.end_to_end_bench
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.hosted_shell.large_build_contract
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.execution_receipt_provenance
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.lease_review_transition
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.job_task_status_consistency
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.verifier_dom_assertions
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.verifier_truncation_classification
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.artifact_produced_vs_verified
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.no_replan_review_actions
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.closing_review_completion
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.no_paid_retries_for_persisted_output
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.integration_and_self_build
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.guided_defaults_owner_flow
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.one_approval_normal_execution
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.full_send_single_authority_ui
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.full_send_truthful_receipts
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.context_popover_geometry
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.inspector_close_location
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.artifact_viewer_readability_controls
    required: true
    evidence: [production-behavior]
  - id: v6821.hub.review_action_and_recovery_copy
    required: true
    evidence: [production-behavior]
  - id: v6821.testlab.experiment_sidebar_wrap
    required: true
    evidence: [production-behavior]
  - id: v6821.radial.gallery_rehearsal_source
    required: true
    evidence: [production-behavior]
  - id: v6821.radial.gallery_thumbnail_picker
    required: true
    evidence: [production-behavior]
  - id: v6821.radial.full_generate_inventory
    required: true
    evidence: [production-behavior]
  - id: v6821.radial.hover_nested_icons
    required: true
    evidence: [production-behavior]
  - id: v6821.radial.source_slot_third_level
    required: true
    evidence: [production-behavior]
  - id: v6821.radial.list_view_functional
    required: true
    evidence: [production-behavior]
  - id: v6821.testlab.tai_event_parity
    required: true
    evidence: [production-behavior]
  - id: v6821.tai.quality_log_copy
    required: true
    evidence: [production-behavior]
```

| Plan / qualification ID | Status | Evidence | Scope / limitation |
|---|---|---|---|
| v6821.roundtable.semantic_admission_parity | implemented | tests/mounted-ui/v6821-roundtable-conversation.tsx; tests/provider-wire/shared-spend-admission.tsx | Mocked network edge; owner low-cost live smoke pending |
| v6821.roundtable.estimate_reservation_coherence | implemented | tests/mounted-ui/v6821-roundtable-conversation.tsx; tests/provider-wire/openai-settlement.ts | One estimator family (UTF-8 byte bound of the whole transmitted request) |
| v6821.roundtable.output_allowance_real_wire | implemented | tests/mounted-ui/v6821-roundtable-conversation.tsx | Caps transmitted in contract field names; reasoning-in-cap UNVERIFIED for Gemini/xAI/Z.ai/DeepSeek/Alibaba (docs/qualification/V6_8_2_1_OUTPUT_CAP_CONTRACTS.md) |
| v6821.roundtable.unknown_spend_separation | implemented | tests/mounted-ui/v6821-roundtable-conversation.tsx; tests/provider-wire/durable-hub-economics.ts | A failed request on an UNVERIFIED-cap provider can still block later seats under a strict ceiling (disclosed) |
| v6821.roundtable.multi_seat_execution_recovery | implemented | tests/mounted-ui/v6821-roundtable-conversation.tsx |  |
| v6821.roundtable.end_to_end_bench | implemented | tests/mounted-ui/v6821-roundtable-conversation.tsx | Fails on v6.8.2 baseline, passes on v6.8.2.1 (docs/qualification/v6.8.2.1-baseline-comparison) |
| v6821.hub.hosted_shell.large_build_contract | implemented | tests/hub-execution/v6821-contained-large-build.ts; tests/hub-execution/v6821-contained-profile.ts; tests/provider-wire/v6821-execution-provenance.ts | Actual installed npm tree: 14,691 files; real contained Vite/Three build, approved offline profile, immutable source and candidate packaging. Native refusal is replayed, not a live success. Hosted Shell compatibility UNKNOWN; no scratch quota exemption or automatic runtime switch. Full LocAI contained-build receipt recorded separately. |
| v6821.hub.execution_receipt_provenance | implemented | tests/provider-wire/v6821-execution-provenance.ts | Returned provider events identify separate shell calls, returned order, runtime, actual replacement role/attempt, request IDs, observed listing and immutable output hashes. Wrong runtime refuses import. Full sanitized response retained internally; hashes/typed facts in diagnostics. Response order does not prove wall-clock timing or real file-count success. |
| v6821.hub.lease_review_transition | implemented | tests/artifact-contracts/v6821-canary-closeout.ts; tests/provider-wire/v6821-canary-lifecycle.tsx | Baseline-fail / corrected-pass recorded |
| v6821.hub.job_task_status_consistency | implemented | tests/provider-wire/v6821-authority-lifecycle.tsx; inherited tests/provider-wire/v6821-canary-lifecycle.tsx | Canonical phase matrix, legacy stopped-with-review vs owner Stop, finished lease aging, checkpoint byte causality; inherited canary reload and corrective workflow reload evidence. Not an exhaustive enumeration of every possible corrupted store. |
| v6821.hub.verifier_dom_assertions | implemented | tests/artifact-contracts/v6821-canary-closeout.ts | Production observer code on an EMULATED DOM (not a real browser); baseline-fail recorded |
| v6821.hub.verifier_truncation_classification | implemented | tests/provider-wire/v6821-canary-lifecycle.tsx |  |
| v6821.hub.artifact_produced_vs_verified | implemented | tests/provider-wire/v6821-canary-lifecycle.tsx; tests/artifact-contracts/v6821-canary-closeout.ts |  |
| v6821.hub.no_replan_review_actions | implemented | tests/provider-wire/v6821-canary-lifecycle.tsx | $0 verify dispatches no provider request |
| v6821.hub.closing_review_completion | implemented | tests/provider-wire/v6821-canary-lifecycle.tsx |  |
| v6821.hub.no_paid_retries_for_persisted_output | implemented | tests/provider-wire/v6821-execution-provenance.ts; tests/provider-wire/v6821-authority-lifecycle.tsx; inherited tests/provider-wire/v6821-canary-lifecycle.tsx | Matching completed action reuses hash-checked output with zero model calls; failed import survives retry; changed binding/bytes refuse replay; review/lease reload remains covered. Explicit new action or causal input change is distinct from repeating a delivery. |
| v6821.hub.integration_and_self_build | implemented | tests/hub-execution/v6821-contained-large-build.ts; inherited tests/provider-wire/v6821-workflow-rehearsals.ts | 10/10 diversified fresh contained fixture workflows of each type; real edits/checks/package/owner decision, bounded repair and reload/lease aging. Native model transports replayed. Provider refusal/dirty runtime/partial/unknown/truncation evidence is separate adapter/Hub regression evidence. Owner smokes 3–4 pending; no real-world probability claim. |
| v6821.hub.guided_defaults_owner_flow | implemented | tests/mounted-ui/v6821-guided-draft.tsx | Actual Hub New job passes Connections into Composer; recommendations use shared fitness/catalog/presets. One worker, final-output review, $2 job target, Full Send/execution off. Existing explicit source/crew/models/settings retained; no provider dispatch. Planning projection excludes unpriced execution and missing model prices. |
| v6821.hub.one_approval_normal_execution | implemented | tests/provider-wire/v6821-full-send.tsx; tests/provider-wire/v6821-workflow-rehearsals.ts |  |
| v6821.hub.full_send_single_authority_ui | implemented | tests/provider-wire/v6821-full-send.tsx; tests/mounted-ui/v6821-spending-posture.tsx |  |
| v6821.hub.full_send_truthful_receipts | implemented | tests/provider-wire/v6821-authority-lifecycle.tsx; inherited tests/provider-wire/v6821-full-send.tsx | Native broker known-target crossing, role wallet refusal before dispatch, in-flight Stop abort/disarm and reopen without resurrected consent; inherited owner-approved Unknown evidence. Full Send waives the job-total stop only; role wallets and execution allowances retained. See corrective policy audit. |
| v6821.hub.context_popover_geometry | pending-owner | — | Containing-block-corrected placement shipped; REAL BROWSER proof required (owner smoke 0) |
| v6821.hub.inspector_close_location | implemented | tests/provider-wire/v6821-authority-lifecycle.tsx | Mounted task inspector upper-left header close is first child; named close and Escape dismiss without changing tasks. Actual positioning/visual contrast remains part of pending owner smoke 0. |
| v6821.hub.artifact_viewer_readability_controls | partial | tests/mounted-ui/v6821-preview-quality.tsx | Pinned real canary bytes unchanged, baseline srcDoc injection, sandbox, loading/error/reload and host-owned single close including missing artifact. REAL iframe rendering/contrast still pending owner smoke 0; emulated DOM does not qualify it. |
| v6821.hub.review_action_and_recovery_copy | implemented | tests/provider-wire/v6821-authority-lifecycle.tsx; inherited tests/provider-wire/v6821-canary-lifecycle.tsx | Canonical presentation separates completed/produced, verification, owner decision, spend, provider setup and environment blockers; mounted Review shows produced output rather than speculative worker recovery. Paid repair/plan retains its existing explicit authorization. |
| v6821.testlab.experiment_sidebar_wrap | pending-owner | — | CSS shipped; browser screenshots required (owner smoke 0) |
| v6821.radial.gallery_rehearsal_source | implemented | tests/mounted-ui/test-lab.tsx; tests/mounted-ui/app-root.tsx | File-drop path asserted structurally; real drag/drop is owner visual |
| v6821.radial.gallery_thumbnail_picker | implemented | tests/mounted-ui/test-lab.tsx; tests/mounted-ui/app-root.tsx |  |
| v6821.radial.full_generate_inventory | implemented | tests/mounted-ui/test-lab.tsx | 22 routes from the canonical registry |
| v6821.radial.hover_nested_icons | implemented | tests/mounted-ui/test-lab.tsx | Pointer feel is owner visual |
| v6821.radial.source_slot_third_level | implemented | tests/mounted-ui/test-lab.tsx |  |
| v6821.radial.list_view_functional | implemented | tests/mounted-ui/test-lab.tsx |  |
| v6821.testlab.tai_event_parity | implemented | tests/mounted-ui/test-lab.tsx |  |
| v6821.tai.quality_log_copy | implemented | tests/mounted-ui/v6821-preview-quality.tsx | Real TaiScene uses typed manual/adaptive cause; mounted manual choice never logs slow-frame recovery; actual adaptive frame branch recorded. WebGL renderer substituted; appearance remains owner visual. |

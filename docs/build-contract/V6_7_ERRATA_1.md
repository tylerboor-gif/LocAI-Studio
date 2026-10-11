# LocAI v6.7 — RECORDED ERRATA 1 (corrective addendum to the frozen plan)

**Dated 2026-09-29 · owner-authorized · ordered after `V6_7_ADDENDUM_B.md`.** Under the Build Contract rules a later document that re-declares a claim id
overrides it, and the Test Bench records every override in the report. Nothing here deletes a claim; each is re-declared with an explicit resolution.

## E1 — The seven owner smokes are PENDING owner-smoke resolutions, not deterministic blockers
`smoke.*` rows described the owner's live judgement but also demanded mount/callsite evidence that only the *feature* claims (`gemini.surface.*`,
`gemini.omni.*`, `gemini.image.*`, …) can carry. The owner smokes must not block creation of the candidate they exist to smoke. They are re-declared
`resolution: OWNER_SMOKE` with no deterministic evidence of their own. The grader therefore reports them as **OWNER_SMOKE (pending)** — never PROVEN.

## E2 — `selfbuild.gemini.*` cannot be earned by this build and are DEFERRED, visibly UNEARNED
v6.7 was implemented through the approved cloud-recovery path (Plan §1.1), **not** a Self-Build run, so a registered-root Self-Build, an immutable
original and a Self-Build product path cannot honestly be proven in this run. The three claims are re-declared with a quoted deferment; they are reported
`DEFERRED` with that authority, are **not** marked Passed, and **v6.7 does not claim the Self-Build benchmark**. They are earned only by a later
registered-root Self-Build of the finished product.

```yaml
release: "6.7.0"
schema: "locai-build-claims-v1"

claims:
  - id: smoke.gemini.interactions
    required: true
    resolution: OWNER_SMOKE

  - id: smoke.gemini.multimodal_tools
    required: true
    resolution: OWNER_SMOKE

  - id: smoke.gemini.image
    required: true
    resolution: OWNER_SMOKE

  - id: smoke.gemini.omni
    required: true
    resolution: OWNER_SMOKE

  - id: smoke.gemini.veo
    required: true
    resolution: OWNER_SMOKE

  - id: smoke.frontier_model.sonnet_5_5
    required: true
    resolution: OWNER_SMOKE

  - id: smoke.selfbuild.runtime_reliability
    required: true
    resolution: OWNER_SMOKE

  - id: selfbuild.gemini.registered_root
    required: true
    deferred_by: "Errata 1 (owner, 2026-09-29): v6.7 was built through the approved cloud-recovery path, not a Self-Build run. UNEARNED until a registered-root Self-Build of the finished product proves it. v6.7 does not claim the Self-Build benchmark."

  - id: selfbuild.gemini.original_immutable
    required: true
    deferred_by: "Errata 1 (owner, 2026-09-29): v6.7 was built through the approved cloud-recovery path, not a Self-Build run. UNEARNED until a registered-root Self-Build of the finished product proves it. v6.7 does not claim the Self-Build benchmark."

  - id: selfbuild.gemini.product_path
    required: true
    deferred_by: "Errata 1 (owner, 2026-09-29): v6.7 was built through the approved cloud-recovery path, not a Self-Build run. UNEARNED until a registered-root Self-Build of the finished product proves it. v6.7 does not claim the Self-Build benchmark."
```

# v6.8.4.1 permanent qualification claim mapping

These machine identities map implemented acceptance boundaries in the frozen owner contract to permanent suites. They do not replace the owner plan or claim hardware/provider-live acceptance. All approved lanes map to these bounded engineering claims; visual/hardware/provider acceptance remains separate. Long decode remains explicitly gated, not a claimed synchronous capability.

```yaml
release: "6.8.4.1"
schema: "locai-build-claims-v1"
claims:
  - id: v6841.mini_stability
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.mini_geometry
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.voice_discovery
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.interruption
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.provider_workflow
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.gemini_start_freeze
    required: true
    evidence: [production-behavior]
  - id: v6841.gemini_tier_consent
    required: true
    evidence: [production-behavior, production-mount]
  - id: v6841.argon_contract
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.argon_economics
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.argon_presentation
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.argon_surfaces
    required: true
    evidence: [production-behavior, production-mount, wire-request]
  - id: v6841.hub_artifact
    required: true
    evidence: [production-behavior, production-mount]
  - id: v6841.worker_dismissal
    required: true
    evidence: [production-behavior, production-mount]
  - id: v6841.engineering_handoff
    required: true
    evidence: [production-behavior, artifact]
```

Owner visual/GPU, installed Apple voice identity, actual acoustic interruption and provider-live smokes are separate owner decisions. Deterministic compatibility never settles those decisions.

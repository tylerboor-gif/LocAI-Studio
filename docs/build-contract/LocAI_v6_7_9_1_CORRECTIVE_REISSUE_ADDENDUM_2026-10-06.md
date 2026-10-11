# v6.7.9.1 corrective reissue — narrow claim addendum

Authority: `LocAI_v6_7_9_1_CORRECTIVE_REISSUE_CLOSURE_BUILD_PLAN_2026-10-06.md` §3.4 (frozen, copied unchanged). The 59 parent claims remain in force; every other reissue correction strengthens evidence for an existing claim. This addendum adds only the one invariant no existing claim covers.

During an approved running or interrupted Hub job, recovery (automatic or owner "Resume with…") may select only already-approved eligible seats. No action may append a seat or rewrite the approved crew/authority envelope; a genuinely new seat requires Revise crew → plan → owner re-approval, preserving prior tasks, receipts, attempts, artifacts and spend.

```yaml
release: "6.7.9.1"
schema: "locai-build-claims-v1"
claims:
  - id: hub.recovery.no_post_approval_authority_expansion
    required: true
    evidence: [production-callsite, production-behavior, production-mount]
```

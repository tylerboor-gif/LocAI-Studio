# v6.7.9.1 — Owner supplemental verification clauses

1. At planning, or before any verifier sees artifact code, a verifier model writes bounded behavioral interaction scripts. Host-observed click/type/reload/state evidence is authoritative. Freeze scripts and source-blind provenance with approval; do not adapt them to implementation.
2. Content/quality criteria use a reviewer model within existing known-cost/Unknown authority and recovery budgets. Store criterion verdicts and reasoning as evidence. Builder deterministic tests replay recorded verdicts without paid calls.
3. Before Approve, every criterion has an exercisable mechanism or an explicit owner-judgment disclosure/consent. Reword uncheckable criteria through ordinary plan revision; unresolved required criteria cannot silently complete.
4. In addition to chess, prove the same generated-script production path against an unrelated fixture with no pre-built subject oracle.

```yaml
release: "6.7.9.1"
schema: "locai-build-claims-v1"
claims:
  - id: hub.acceptance.blind_executable_checks
    required: true
    evidence: [production-callsite, production-behavior, artifact]
  - id: hub.acceptance.budgeted_reviewer_verdicts
    required: true
    evidence: [production-callsite, production-behavior, artifact]
  - id: hub.acceptance.uncheckable_owner_authority
    required: true
    evidence: [production-mount, production-behavior]
  - id: hub.acceptance.generic_unseen_fixture
    required: true
    evidence: [production-callsite, production-behavior, artifact]
```

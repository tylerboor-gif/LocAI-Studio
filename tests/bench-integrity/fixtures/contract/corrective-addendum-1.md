# Fixture corrective addendum 1

The reissue changes the alias requirement (override) and adds one claim.

```yaml
release: 9.9.9.9
schema: locai-build-claims-v1
claims:
  - id: fixture.pricing.alias
    required: true
    evidence: [production-mount]
  - id: fixture.reissue.new_claim
    required: true
    evidence: [production-behavior]
```

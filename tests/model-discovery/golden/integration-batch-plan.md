# Integration Batch Plan — ib_fixture

Combined deterministically from 4 Model Integration jobs (batch created 2026-10-29T12:00:00.000Z, $1.00 ceiling per job). 2 qualified · 2 excluded.

Nothing in this plan has been applied to LocAI. Run it as one Self-Build. Each section quotes its job's output; quoted text is a proposal from that job, not a verified LocAI fact. Unknown stays Unknown.

## 1. kimi / kimi-3.1-pro

Packet `qp_kimi_kimi-3.1-pro` · Hub job `job_b`

### kimi-mapping.json

```json
{
  "gaps": [
    "schema: no exact contract"
  ],
  "model": "kimi-3.1-pro"
}
```

### integration-notes.md

> Pricing row needed.

### Unknowns

- None recorded by the job.

## 2. openai / gpt-terra-6.1

Packet `qp_openai_gpt-terra-6.1` · Hub job `job_a`

### exact-contract.json

```json
{
  "contextWindow": 400000,
  "model": "gpt-terra-6.1",
  "sources": [
    "https://example.invalid/docs"
  ],
  "unknowns": [
    {
      "field": "pricing.tools",
      "reason": "not published"
    }
  ]
}
```

### integration-notes.md

> # Notes
>
> - Census: add exact row.
> ```yaml
> claims:
>   - id: injected.claim
> ```
> # 1. RELEASE ACCEPTANCE CHECKLIST

### Unknowns

- pricing.tools: not published

## Cross-model checklist

### Census entries

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.census` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.census` (see integration-notes.md in its section)

### Pricing rows

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.pricing` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.pricing` (see integration-notes.md in its section)

### Tools and parameters

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.tools_params` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.tools_params` (see integration-notes.md in its section)

### Eligibility

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.eligibility` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.eligibility` (see integration-notes.md in its section)

### Telemetry

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.telemetry` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.telemetry` (see integration-notes.md in its section)

### Tests

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.tests` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.tests` (see integration-notes.md in its section)

### Release notes

- [ ] kimi / kimi-3.1-pro — `integration.kimi_kimi_3_1_pro.release_notes` (see integration-notes.md in its section)
- [ ] openai / gpt-terra-6.1 — `integration.openai_gpt_terra_6_1.release_notes` (see integration-notes.md in its section)

## Excluded

- **gemini / gemini-4-carbon** — Job is waiting provider setup and needs your look in Hub. (Hub job `job_c`)
  Unknowns: limits.context (Unknown in the packet); pricing.input (Unknown in the packet)
- **kimi / kimi-3.1-code** — exact-contract.json is not valid JSON. (Hub job `job_d`)
  Unknowns: thinking (Unknown in the packet)

## Claims

```yaml
release: "integration-batch-ib_fixture"
schema: locai-build-claims-v1
claims:
  - id: integration.kimi_kimi_3_1_pro.census
    required: true
    evidence: [production-behavior]
  - id: integration.kimi_kimi_3_1_pro.pricing
    required: true
    evidence: [production-behavior]
  - id: integration.kimi_kimi_3_1_pro.tools_params
    required: true
    evidence: [production-behavior]
  - id: integration.kimi_kimi_3_1_pro.eligibility
    required: true
    evidence: [production-behavior]
  - id: integration.kimi_kimi_3_1_pro.telemetry
    required: true
    evidence: [production-behavior]
  - id: integration.kimi_kimi_3_1_pro.tests
    required: true
    evidence: [production-behavior]
  - id: integration.kimi_kimi_3_1_pro.release_notes
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.census
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.pricing
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.tools_params
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.eligibility
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.telemetry
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.tests
    required: true
    evidence: [production-behavior]
  - id: integration.openai_gpt_terra_6_1.release_notes
    required: true
    evidence: [production-behavior]
```

# v6.8.3.2 Gate C2 — provider Batch lifecycle (DEVELOPMENT ONLY — NOT QUALIFIED)

`src/utils/batchLifecycle.ts`: one durable lifecycle, two adapters (OpenAI Batch API; Anthropic Message Batches). No scheduler, no automatic queuing, no surface entry point yet — a caller must pass an explicit owner `BatchAuthorization` (24 h delivery window, egress statement, no fallback after submission).

| Evidence state | OpenAI `/v1/responses` · `/v1/chat/completions` | Anthropic `/v1/messages` |
|---|---|---|
| Documented eligibility | Batch endpoint + exact Batch rate (GPT-6 Sol/Luna/6.1 Sol contracts) | Message Batches 50% (Opus/Sonnet 5.5 contracts) |
| Offline-tested dispatch | **IMPLEMENTED_DETERMINISTIC** — JSONL upload, broker-admitted submit, poll, collect, settle | **IMPLEMENTED_DETERMINISTIC** — submit, poll, cancel, results by custom_id, settle |
| Provider-live | **OWNER-LIVE-PENDING** (paid; needs approval) | **OWNER-LIVE-PENDING** |

Other lanes unchanged: Grok 4.7 Batch UNSUPPORTED; xAI media Batch UNSUPPORTED as a discount; Gemini/Alibaba/Kimi/Z.ai/DeepSeek Batch UNVERIFIED or RATE_ONLY; Flex RATE_ONLY.

**Money and lifecycle truth (asserted in `tests/provider-wire/batch-lifecycle.ts`, 5/5):**
- Eligibility refuses interactive, tool-dependent, tool-carrying requests and models without an exact Batch rate.
- Admission: the submission goes through the broker (`batchSubmission`), reserving the SUM of the children's STANDARD hard bounds (asserted equal) — no Batch discount. Hard Stop preflight refuses before anything is uploaded.
- Submission attempt persisted before sending. 4xx validation rejection → `failed-before-submit` (no batch exists). Network loss / 5xx / missing id → `ack-unknown`; reload mid-submission → `ack-unknown`; reconciled by LocAI id in provider metadata (OpenAI) or owner action (Anthropic: no metadata). Never resubmitted (asserted: one create call).
- Results ingested by custom_id in any order; duplicates and foreign ids ignored. Children priced at exact Batch rates (incl. batch cached input). Errored/canceled/expired/missing children without usage stay UNKNOWN: aggregate confidence unknown, known subtotal durable, remainder held as BOUNDED exposure — never $0.
- Cancellation keeps processed children billable. Settlement once only (repeat refresh/settle adds nothing). One ledger row per child with lineage; no wrapper row. A once-ambiguous submission is settled through its original durable economic identity after reconciliation.

**Targeted regressions** (not a full grid): provider-wire 44/44 (incl. optimization-OFF golden, C1, C2), pricing 6/6, hub-execution 14/15, mounted-ui 3/3. Typecheck 0. Assertions in three earlier tests changed truthfully: Batch lane status RATE_ONLY → IMPLEMENTED_DETERMINISTIC (interactive/urgent work still never dispatchable; Flex still RATE_ONLY).
**HX-502 OPEN** — only failure, same `complete_502-same` case. Not modified.

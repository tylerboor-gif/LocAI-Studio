# LocAI v6.4.6 contract amendments

1. **Hub source scope is explicit.** `none`, selected/legacy, all Project sources and named sources are persisted policy states. Planning and Run perform the same local preflight before a provider can be called.
2. **One Job phase is derived.** Consumers do not independently infer Draft/Team/Plan/Approve/Run/Review/Blocked/Complete from ad hoc flags.
3. **Narration is not evidence.** Worker report, observed side effects, deterministic verification and final outcome are stored and displayed separately. A failed verifier cannot become success through Accept.
4. **Attention is semantic.** Opening/changing a Job does not clear all Hub attention. Each reason is settled only when its own condition is acknowledged or no longer exists.
5. **Telemetry subscriptions are snapshot-based.** A revisioned snapshot changes identity when executions or outcomes change. Canonical provider/model identity is recorded at ingest; unknown providers are not folded together.
6. **Legacy quality is not promoted.** Older inferred outcomes remain available as `legacy-unverified`, but strong recommendation evidence uses v6.4.6-verified outcome events.
7. **Original Project source bytes are authoritative.** Extracted text, structured documents and Deep Work indexes are separate derivatives carrying provenance/stale state. A full backup includes originals; state-only does not claim to.
8. **Exact retrieval outranks ranked retrieval.** `search_sources` is deterministic discovery over authorized chunks. `read_file` is the exact-source authority.
9. **Project and Gallery indexes are isolated.** v6.4.6 ships no shared semantic vector store. Project Deep Work cannot return or mutate Gallery items.
10. **Generation scrolling belongs to the central canvas.** Result panels remain ordinary content; they do not own a nested vertical scroll region. Gallery is a provider-neutral destination and does not inherit xAI creative child navigation.
11. **Superseded regression assertions were amended, not deleted.** v6.4.1's broad Hub-attention clear, v6.4.2's pre-owner-smoke Qwen async/truncation expectations, and v6.4.3.1's pre-provider-neutral asset-route/artifact predicates now assert current accepted contracts.

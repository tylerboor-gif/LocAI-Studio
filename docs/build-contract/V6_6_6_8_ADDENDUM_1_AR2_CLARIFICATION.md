# v6.6.6.8 — Corrective addendum 1: Artifact Runtime II clarification (Hub authoring + benchmark closure)

Owner-supplied during the build (resume 4). Applies to AR2-01…08. Recorded verbatim in substance:

1. Versioned guest-side API (`window.locai` — invokeModel / invokeTool / readFile) injected by the host; host-created MessageChannel port at runtime initialization so the session nonce and request correlation stay host-owned. Validate exact iframe instance, artifact ID, revision, runtime session, request ID, schema and size on every call.
2. Hub learns to author Runtime-II artifacts: the artifact contract given to planners/workers includes the capability-manifest schema and guest API contract; registration / saved revision retains the requested manifest.
3. Hub verification uses the same deterministic stub host as Test Bench — real bridge/protocol, no real permission prompt, no spend.
4. Manifest values are REQUESTS, never grants. Effective authority = manifest request ∩ host policy ∩ owner grant (models, tools, files, call counts, output limits, spend). The requested manifest is shown at registration / permission review.
5. Permissions never carry into a repaired/new revision; runtime state does not silently leak across revisions. A new revision starts with fresh state, stated explicitly in the UI and the benchmark contract.
6. Chess vs Grok needs two proofs: a reference artifact for the permanent $0 bridge canary, AND the owner smoke: benchmark contract → Hub builds Chess artifact → saved Runtime-II revision → owner opens it → artifact requests Grok through host → one legal live move.
7. Chess legality is benchmark-owned truth: an independent host/test validator decides; artifact-side checks are UX only.
8. Permanent permission regressions: Allow-once consumed after one authorized invocation (also when dispatched then failed); new revision does not inherit grants; revoke during in-flight stops further calls with truthful receipts; manifest ceilings cannot exceed owner/host authority; a Hub-built Runtime-II artifact works through the deterministic stub bridge.
9. Initial tool.invoke allowlist: `web.search` only.

Pricing / typed estimation / spend policy remain the substrate for model.invoke — no Runtime-II-specific price or budget logic.

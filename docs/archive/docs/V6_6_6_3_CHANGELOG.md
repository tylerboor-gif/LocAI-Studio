# v6.6.6.3 — Three-Smoke Closure

v6.6.6.3 is a focused operational-truth release for the existing Tablature, Self-Build and Self-Heal paths. It does not add a provider integration and the builder made no provider calls.

## Hub execution and recovery

- One adjacent active-attempt authority records selected/queued/dispatching/running identity. Provider start events are emitted only at real dispatch; Stop clears active request and live burn state.
- The sticky job header names the active task, provider and model. Idle jobs display `$0.00/min live`; historical throughput is labelled average rather than live.
- `Resume with…` is a queued recovery selection, preserves an otherwise unchanged approval, and keeps the recovery worker visible.
- Spend ceiling changes are execution-policy edits. A sufficient increase clears the spend blocker in place without falsely staling the plan or routing through New Job.
- Closing review is structured authority. Only `achieved` may complete; concerns, repair or failure remain actionable with evidence intact.

## Planning, artifacts and build identity

- Normal and generated-repair tasks pass the same actual-payload/model eligibility checks before approval or dispatch. Unknown model controls remain explicitly unknown rather than inferred from a family name.
- Tablature artifact checks reject promises/placeholders and require substantive tablature shape.
- Standalone output records one durable job-owned artifact identity; Project output stays in the existing Project registry without a mirror.
- Work Queue → Hub keeps its structured Self-Heal handoff through the navigation boundary.
- Build receipts persist starting and target version separately. Candidate manifests use the canonical workspace diff totals and reject inconsistent totals.
- Verification-profile guidance separates required checks, retained regression suites and advisory order without changing approved commands. Unattended build guidance does not enable Computer, Browser or arbitrary shell authority.

## Controlled Artifact II — Slice 0

Interactive-web manifests may declare exactly `state.read` and `state.write`. The sandbox guest gets a versioned request API; the host validates the iframe window, protocol, declaration, payload, size and current artifact revision. JSON state is capped at 64 KiB and stored durably in LocAI-owned IndexedDB under artifact/revision identity. A new revision starts clean. No model, provider, tool, credential or network authority was added; `sandbox="allow-scripts"` and `connect-src 'none'` remain intact.

## Validation boundary

The release runs the new v6.6.6.3 production-path closure suite, the retained v6.6.6.2 suite, version check, typecheck, production build, package hygiene and one Full Release Test Bench against the exact accepted v6.6.6.2 baseline. Live browser/provider judgments remain owner smokes.

# v6.4.8 handoff

This tree is the packaged v6.4.8 build. package.json and APP_VERSION are 6.4.8.

## What closed after the working checkpoint
- Generate `.main-content` uses `overflow-y: auto; overflow-x: hidden` and drops the stacked 168px studio composer pad on Generate pages.
- Roundtable `onSeatSpend` writes one correlated ledger/telemetry row (`space: compare`, `taskClass: roundtable`) and bumps the matching session float with `ledger: false` so the room total and the shared ledger do not double-count.
- Compare/Roundtable topbar chips include DeepSeek / GLM / Qwen when those keys exist.

## Still owner-only
Computed production ancestor layout, PDF canvas rendering, Projects column clip, inspector-vs-rail geometry. Deterministic tests passing is not that proof.

## Authority
Prepared and raw retrieval use the existing shared selector. `modelConfiguration` owns native controls. Projects remains source authority. Roundtable proposes work and requires explicit Builder. Mission Control manages execution and acceptance. Squad manages recommendations. A candidate artifact is not acceptance.

# Gate C — targeted qualification (deterministic; owner visual checks separate)

| Seam | Result |
|---|---|
| surface-parity gemini-evidence-in-turn (new) | 3/3 — and **fails 2/3 on baseline placement** (Interact, Roundtable: "orphaned sibling"; `gem01-baseline-placement.log`) |
| artifact-contracts verification-evidence-compat (new) | 3/3 |
| surface-parity (entire suite) | 102/102 |
| mounted-ui conversation-navigation · roundtable-notes · roundtable-presentation-scope · v6821-roundtable-conversation · v6821-roundtable-kimi-web · v6822-roundtable-continuity | 3/3 · 1/1 · 1/1 · 1/1 · 5/5 · 7/7 |
| artifact-contracts verification-truth · owner-verification-exceptions | 5/5 · 4/4 |
| mounted-ui app-root · tai-companion | 17/17 · 13/13 |
| typecheck · build · PostCSS warnings | 0 · 0 · 0 |

Findings: the audit's Projects GEM-01 claim did not reproduce in this checkout (evidence already inside the bubble); Compare is deferred (GEM-01c).
Explicitly OPEN (not closed by adjacent fixes): C-01 (owner-live), C-06 (no samples), C-07 (provider-live), D-01 (needs browser measurement), D-03, E-01.

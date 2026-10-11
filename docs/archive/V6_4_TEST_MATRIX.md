# v6.4 test matrix (plan §N → `tests/v64-contracts.tsx`)

Evidence: **render** = production component rendered; **production** = the function the workspace or
tool bridge calls; **store+idb** = shared store through fake IndexedDB; **source** = grep contract.

| Requirement | Test | Evidence |
|---|---|---|
| Auto-download dedupe across rerender/remount | A1 ResultStage… | render |
| Edit Session uses the same claim; all call sites pass an id | A1 Edit Session… | production + source |
| Loader animation, accent, no fabricated progress | A2 generation loader… | render + source |
| Browser-default controls restyled | A3 … | source |
| Duration control contract, 4 surfaces | A4 … | render + source |
| Reference Builder Upload-mode tray visibility | A5 Reference Builder: Upload… | render |
| Reference Builder bounded scrolling | A5 … height-bounded | source |
| Legacy chat opens; Home is the landing view | B/I Projects mount… | render |
| Any provider continues; provenance persists; multi-hop spend | B1/B2/D Grok continues… | render |
| Available indexed not injected; read_file via workspace handler | E1/E2 migrated… | render |
| Cross-chat ON manifest; middle turn retrievable; provenance | F1/F2 cross-chat ON… | render |
| Responder switch recolors nothing; spend survives | B2/C/D switching… | render |
| Provider buckets sum to total; receipts consistent | B1/D any provider… | render |
| Cross-chat OFF isolates | F1 cross-chat OFF… | render |
| Pinned injected / excluded neither / new sources Available / no new-chat reinjection | E1 Available vs Pinned… | production (+source) |
| read_file 60k pages with exact continuation | E4 … | production (+source) |
| Index and reads keep provenance | F2 … | production |
| Project-scoped by default; A cannot read B; Core readable | G memory… | production |
| Model cannot self-promote; user acceptance; edit demotes | G2 … | production |
| Conflicting observations coexist | G4 … | production |
| Project→Core needs the user; other surfaces unchanged | G5 … | production |
| Digest stale on source change; unrelated fresh | H … | production |
| Hub hierarchy (own + parent Project + Core only) | Hub hierarchy… | production |
| Ledger projectId + model additive | D/#4 … | production (+source) |
| Home metadata + artifacts survive reload; legacy migration | I/J … | store+idb |
| Artifacts are references; removal leaves the asset | J … | production |

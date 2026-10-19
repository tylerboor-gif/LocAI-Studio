# LocAI v6.8.5.1 issue status

Status: ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

- **Scope:** Chunk 1 (Gates A–F) of `docs/build-contract/v6.8.5.1/BUILD_PLAN.md`. This register lists only what v6.8.5.1 changes.
- **Branch:** `claude/modest-heisenberg-7qgcqn`. `main` is unchanged at `0a557f3`.
- **What "PASS" means here:** the focused deterministic tests (fixtures and twins, $0). Nothing here is owner acceptance or independent qualification.

| Item | State | Evidence |
| --- | --- | --- |
| **#59** TAI sees: the two owner vision tests (camera, screen/window) | BUILT · focused PASS · **NEEDS OWNER MAC**: real MLX image inference on the M2 Pro / 16 GB, its latency and memory, the answer quality, the LocAI Senses compile on macOS 26.5.2, the camera light, and the iris/scan look on the owner's display | `tests/live-session/tai-qwen-vision.ts` 15/15 · `tests/mounted-ui/tai-vision-evidence.tsx` 2/2 · headless WebGL2 render `docs/build-contract/v6.8.5.1/evidence/event-horizon-vision-states.png` |
| Spotlight in conversation (D1, app-directed) | BUILT · focused PASS · **NEEDS OWNER MAC**: a real search of the owner's armed folders | `tests/live-session/tai-spotlight-conductor.ts` 5/5 · `tests/mounted-ui/tai-retrieval-approvals.tsx` 1/1 |
| Model-native Qwen function calling | **NOT IMPLEMENTED** by owner decision D1. No missing capability was found that it would add (`GATE_A_DELTA.md` §2, §7). | — |
| Dropped images ("Ask TAI about this image") | **HELD** by the owner ("hold off for now, but I like the idea"). Recorded as a recommendation, not built. | `GATE_A_DELTA.md` §7 |
| **#61** Conversation export menu produced no file | **FIXED** (`f33f862`). The reproduction fails without the fix and passes with it · **NEEDS OWNER MAC**: a real Chrome download | `tests/mounted-ui/export-button-portal.tsx` 3/3 |
| **#62** DeepSeek seat receipt missing | **FIXED** (`e625108`): the broker-settled receipt is handed to the seat; nothing is re-priced | `tests/provider-wire/roundtable-seat-receipts.ts` 3/3 |
| **#62** GPT "No tool call found for function call output with call_id …" | **MECHANISM REPRODUCED AND FIXED** (`e625108`): a shared tool-call list let one seat's leftover call reach the next seat. **Not proven** to be the cause in the owner's sprint; that needs the sprint's export or trace | `tests/provider-wire/roundtable-tool-call-isolation.ts` 3/3 |
| **#62** Qwen "answered without finishing its thought" | **CANDIDATE MECHANISM FIXED** (`e625108`): continuations now report their stop reason, so a cut-off seat reads as truncated. The cause is **not established**. Behaviour change for owner review: the existing single "continue" recovery (paid, under the Dollar Ceiling) now applies in this case | same file |
| **#45** receipt parity (DeepSeek) | DeepSeek now matches the other providers' per-seat receipt. Grok, Claude and Gemini were not re-qualified beyond their existing suites. Provider-live: NOT RUN | as above |
| **#65** Session evidence in every retained conversation | **BUILT** (`bd0a8ed`) inside the existing transcript record and exports, with explicit statuses (OBSERVED / ATTRIBUTION UNKNOWN / NOT RUN / UNSUPPORTED / UNAVAILABLE / WITHHELD) · **NEEDS OWNER MAC**: the issue's qualification voice session | `tests/storage-integrity/tai-session-evidence.ts` 4/4 |
| **#54** Rail compression, OCR overflow, acceptance lost on navigation, "Hey Ty" legibility | **BUILT** (`f87766b`; OCR and acceptance in Gate C `bbab56d`): the rail keeps live controls; diagnostics are in TAI Tuning; switches show their state · **NEEDS OWNER MAC**: layout in light/dark, pinned/unpinned and narrow/wide | `tests/mounted-ui/tai-rail-rehome.tsx` 2/2 · `tests/mounted-ui/tai-vision-evidence.tsx` |
| **#60** TAI Tuning: diagnostics home, Appearance area | **BUILT** (`f87766b`, `9aaa8ac`): the area nav is real (Voice calibration · Diagnostics · Appearance). Apple probe and benchmarks are in Decision Lab | same |
| **#57** Save appearance | **BUILT** (`9aaa8ac`): versioned launcher file, previous save kept, restore on launch, failure reported · **NEEDS OWNER MAC**: real restart and upgrade | `tests/storage-integrity/tai-appearance-store.ts` 3/3 · `tests/mounted-ui/tai-appearance-save.tsx` 2/2 |
| Camera permission text (LocAI Senses `Info.plist`) | **CORRECTED** at Gate F: it said "TAI cannot use the camera in this version", which is no longer true after Gate B | `tests/live-session/tai-native-build-stall.ts` |
| Three deferred v6.8.5 native checks | **Still tracked on GitHub; not declared passed** | v6.8.5 issues |
| #66 Gallery conversations library | NOT STARTED (later increment, per the owner) | — |

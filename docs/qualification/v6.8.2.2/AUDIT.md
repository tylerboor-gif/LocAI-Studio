# LocAI v6.8.2.2 corrective audit

**Disposition: BLOCKED; no paid builder calls.** Continued cp4 `5f02a4a` on its supplied history. Preserves c3 standalone Moonshot integration and original 34 claim statuses. The final qualification JSON identifies the exact tested source commit, fingerprint, commands and exit statuses. Complete logs accompany it; the archived c2/c3 results are not relabeled as this grid.

## Baseline and evidence boundary

The exact c3 import is `3c2a7242e35963e773133b5e07ba635ffc225c84`, from source ZIP SHA-256 `f92152f3fa9894d8fe490b64bc9455531e01f2b877df45e78426dd2ee8cf5170`. The same mounted production continuity regression fails there (7 assertions), including the removed UI counter, Advisory crossing, inherited cascade and per-request strict behavior. See `regression-c3.log`. The replay harness is transplanted as test code only; baseline production code is unchanged.

Cp4's faithful Session 3 replay and eight Kimi usage-shape variants do **not** reproduce an unbounded Kimi request: those hops settle or retain a documented finite bound. The baseline GLM-first missing-usage variant does reproduce the precise inherited refusal text and seven unsent seats. This proves the shared bug class; it does not identify the original live blocking request. Request-level owner exports were not supplied. Both exact-live-root-cause and faithful-live-cascade claims remain partial.

## Findings

| Finding | Status | Consequence |
|---|---|---|
| c3 shares one strict budget and rejects later seats after an unbounded receipt | Source and deterministic replay verified | Metering and target enforcement are separated through explicit posture. |
| c3 also has an independent spentThisRun veto | Source verified; baseline regression fails | Removed; Roundtable consumes broker refusal scope. |
| New operations historically receive hard suggested targets | Source verified | New Roundtables/Hub UI Drafts Advisory; saved/approved intent preserved. |
| Actual c3 live blocking hop | Vendor/owner telemetry unknown | No fabricated identity or zero-cost assumption. |
| Kimi current cap alias and usage frames | First-party documentation verified | Cp4 current field/fallback preserved; separate service and model receipts. |
| Cp4 Full Send can override newly selected Hard Stop | Source and production test verified | Explicit hard posture wins; included in approval fingerprint. |
| Gemini Interactions and exact DeepSeek Responses reasoning caps | First-party documentation verified | Scoped documented bounds; no compatible-provider generalization. |
| GLM/Grok current wire reasoning bounds | Unknown in reviewed direct-provider contract | Per-request strict limitation; Advisory remains available. |
| Qwen current max_tokens includes all reasoning | Not established for current model wire; docs distinguish answer cap | Strict limitation; no unrelated adapter rewrite. |
| Mock transport succeeds | Deterministic only | No live compatibility claim. |

## Behavior traces

`traces/case-1.json`: Kimi first, one Search Basic call, $0.01 Advisory target crossed; all eight substantive seats complete, derived model charges and separate $0.002 tool fee retained, one notice.

`case-2.json`: Advisory with one GLM usage missing; its unbounded charge remains inspectable and all later authorized seats complete.

`case-3.json`: $1 selected Hard Stop; Kimi, Claude, GPT, DeepSeek and Gemini complete with documented caps. GLM/Qwen/Grok are skipped individually before transmission; no whole-operation cascade. `case-4.json` preserves inherited saved Hard Stop. `case-5.json` refuses an expensive Kimi request and completes the cheaper Claude seat. `case-6.json` deliberately supplies a provider actual beyond its fixture cap to prove honest exhaustion: no later dispatch, one summary, accurate unsent counts. This fixture violation is not a vendor guarantee.

All trace tables redact prompt/search payloads and credentials. They retain economic IDs, stage, provider/model, cap, fingerprint, known charge, reservation and residual classification. SHA-256 fingerprints replace the old 32-bit identity; legacy fingerprints remain matchable for unresolved c3 records. Active and ambiguous identical requests are refused; a real tool-result continuation is a distinct request. Managed provisioning keeps its existing authorized journal/recovery contract.

## Scope and policy inventory

The complete changed-file inventory is `changed-files.txt`, relative to the c3 import; cp4 work is carried forward. Financial changes are limited to canonical posture, shared admission, Roundtable scoped lifecycle/status and Hub Draft/authority labels. Role wallets, execution allowances, Full Send unknown-cost consent, files/network/credentials, cancellation/leases and Moonshot adapter authorization remain separate. No provider downgrade or new capability catalog.

Chronological activity uses `InterleavedTurn`/`WorkLogPanel` evidence linkage across Chat, Projects and Roundtable. It preserves one semantic Markdown document and an honest ordered activity group, rather than inventing exact text/event interleaving. Immutable tool fees, sources and URL disclosures are retained. Existing surface/Compare tests remain blocking.

## Qualification and residuals

Run `npm ci`, `npm run typecheck`, `node scripts/run-suites.mjs --release current`, `npm run build` from the clean source. Deterministic test transports replace only network edges; substantive mounted Roundtable tests use the production speaker, broker, ledger and provider adapters. The fixture-only Full Release grid does not evaluate model intelligence or paid provider interoperability.

The 34 previous IDs retain 31 implemented, 1 partial, 2 pending-owner. The 20 new IDs are in the v6.8.2.2 delta; original live blocking-hop identification remains partial and owner gates remain pending. The owner plan reports successful live Search Basic, not final continuity acceptance. Pro/Fetch live compatibility, popover/Test Lab/iframe visual geometry and real Hub large-build provider compatibility remain unproven. Follow `../../V6_8_2_2_OWNER_SMOKE.md` only after this final grid passes. Stop on failure; retain immutable receipts and provider request IDs. No release promotion from deterministic qualification alone.

## Final frozen verification

Tested source commit `12fe9af8ba482fc9ef1225cbd588bd9e37f1acae`; candidate SHA-256 `b3dea22b44ff4ceb920999b6083258d855d71daf8132f3f5266616ca8657a272` (1414 source files). All 16 suites passed: 181 test files, 892 passing proof entries. Typecheck and production build both exited 0. The Hub suite ran serially with a 6 GiB Node heap; mounted UI, pricing and surface parity final records also ran serially after contention/incomplete logs. Complete final records are in `permanent-grid`; initial failures are in `contention-run`, never counted as final passing evidence. The Hub log is authoritative because its serial run did not capture structured assertion packets.

| Suite | Test files | Proof entries | Exit |
|---|---:|---:|---:|
| artifact-contracts | 7 | 28 | 0 |
| artifact-runtime | 8 | 38 | 0 |
| bench-integrity | 13 | 38 | 0 |
| benchmark-canaries | 6 | 28 | 0 |
| exact-models | 5 | 40 | 0 |
| hub-execution | 14 | 54 | 0 |
| model-discovery | 4 | 29 | 0 |
| mounted-ui | 28 | 136 | 0 |
| planner-routing | 7 | 30 | 0 |
| pricing | 6 | 34 | 0 |
| provider-wire | 41 | 232 | 0 |
| recovery-review | 8 | 37 | 0 |
| storage-integrity | 6 | 37 | 0 |
| surface-parity | 18 | 99 | 0 |
| ui-honesty | 7 | 21 | 0 |
| work-queue | 3 | 11 | 0 |

The final evidence commit changes qualification output only, excluded by canonical source identity. Source packaging must reproduce this fingerprint. Still BLOCKED pending owner acceptance; paid builder calls: 0.

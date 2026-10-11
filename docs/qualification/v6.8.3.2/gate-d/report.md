# Gate D development checkpoint — CANDIDATE / BLOCKED

**Not checked:** real-browser viewport geometry and owner visual acceptance (no installed browser; Chromium download returned an invalid archive); paid provider validation (not authorized); Gate E full grid/version bump/package qualification (owner requested a stop at D).

## Disposition

Gate C correction is implemented and deterministically proven. Gate D evidence and TAI source changes are implemented with targeted deterministic checks passing. This is a resumable **DEV checkpoint**, not a promoted release or a fully measured Gate D visual pass. App version intentionally remains 6.8.3.1 until Gate E. The earlier baseline qualification history and HX-502 open status are preserved.

## Gate C carried forward

`HubWorkspace → HubBatchWork → BatchOffer → batchLifecycle` is a useful independent, noninteractive text-work path. Owner chooses an exact eligible OpenAI/Anthropic model from the existing catalogs, enters independent prompts, chooses a positive ceiling and authorizes one submission. Standard Hub jobs are not claimed, rescheduled or auto-batched. Financial admission remains the existing broker at full standard bounds. The shared status panel retains and displays generated output, correlates children by custom_id, retries failed result-file collection, and exposes refresh/cancel/reconcile using the existing account credentials. Ledger records one row per settled child. Draft edits invalidate authorization; accepted drafts cannot be resubmitted through the same control.

The end-to-end fixture exercises GPT-6 Sol on Responses, no paid calls. Full Hub mounting proves the real entry exists and does not invoke the job engine. OpenAI and Anthropic lifecycle fixtures retain cancellation, partial/unknown settlement and ambiguous acknowledgement/reload coverage. See `../gate-c-correction/report.md`.

## D1 — provider evidence

- Responses hosted-tool collector is request-local, deduplicates item IDs across streaming item completion and terminal summaries, preserves citation evidence and distinguishes Web, X, file search and code. Usage-reported search without citations yields **Search executed · no citations returned**. Mixed Web/X citations with no provider attribution remain explicitly unassigned. Interrupted requests preserve observed events and pass the unknown/estimated receipt to the host.
- Anthropic search/fetch result blocks retain success/empty/error status, output and links. A usage-confirmed search without a result block is still disclosed; empty search has the same no-citations vocabulary. Existing server-tool continuation and service-fee accounting remain in place.
- Gemini's three sender paths preserve grounding and suggestions; all three now report count-only search honestly. Consecutive real-shaped Interactions SSE fixtures flow through the existing evidence component.
- Kimi Basic/Pro/Fetch fixtures cover success, empty, failed and withheld outcomes, actual standalone-service receipt confidence, continuation, and chronological work-log links. The new host fixture exposed repeated permission-notice IDs across continuations; a request-local notice set now suppresses duplicates without suppressing distinct executions.
- GLM `web_search` and Qwen `search_info.search_results` metadata normalize only when observed. A toggle alone creates no execution event. Fees/counts remain unresolved where the provider did not supply enough evidence. The Qwen chat fixture is metadata observation, not a new grant of hosted-search permission to a model with Unknown capability.
- DeepSeek's real function-call adapter is tested with actual callback output; fabricated hosted-search metadata is ignored.

`provider-evidence-v6832.tsx` feeds actual production-parser output to Interact, Projects and mixed-provider Roundtable, then remounts the persisted Projects/Roundtable shapes. It checks turn ownership, receipt preservation and unique event IDs. Existing workspace lifecycle tests exercise production storage and sender wiring. Compare-specific code is unchanged and no Compare qualification is claimed (GEM-01c remains deferred). Shared sender fixes are shared by their existing consumers.

## D2 — TAI

The existing TestLabShell/TaiCompanion renderer/controller tree is retained. On desktop the fill-workspace header chain grants remaining height to Test Lab; the immersive grid, stage host, panel and center use min-height:0 with a minmax(0,1fr) stage row instead of an additive 58vh stage. Rails scroll independently; the composer and preview have bounded overflow. Narrow/short viewports retain scrolling. These CSS rules are verified in the built asset, **not measured in a browser**.

HUD comes from the existing TaiStats data, now outside the masked frame in the upper-right stage column, with bounded values and focus title. Liveness is compact context in the left rail. The same Tools fold is moved left, once. Destinations is one native keyboard-accessible select populated from every destination entry in COMMANDS; selection only fills the existing combobox. Composer focus/elevation is strengthened. The lower-left transcript overlay is aria-hidden, bounded and faded, showing the latest eight entries with speaker/provenance; complete accessible Conversation history stays in the session rail. No session starts on render. Consent also clears on changed rate/availability, and existing stop-on-navigation and tools-off rules remain.

Mounted checks cover the single canvas through modes and tabs, composer fill-without-navigation, left-only Tools, accessible history, consent/voice behavior, and unchanged radial controls. Geometry at 1366×768, 1440×900, 1680×900, 1920×1080, wide, narrow and large text remains a required follow-up. Owner screenshot judgment remains OWNER-VISUAL-PENDING independently.

## Validation and reproducibility

37 distinct targeted files PASS; 169 PASS assertion packets. `targeted-results.json` selects each file's latest run, with original runner metadata and logs retained under `runs/` and `test-logs/`. Runs used `--compile-cache --report --timeout 45`; they executed tests, not reused pass verdicts. Working-tree metadata is deliberately preserved. Earlier transient fixture/claim-table failures remain visible in the raw run summaries; corrected files were rerun. No full-grid run or HX-502 campaign was performed.

Groups: provider-wire 7; surface-parity 5; mounted-ui 8; live-session 3; bench-integrity 14. Optimization-OFF golden and Anthropic wire golden remain passing. `npm run build` checks version, TypeScript and production Vite build; existing chunk/dynamic-import warnings are not qualification failures. Build evidence and source fingerprints accompany this report.

Class audit: one Responses citations-only disclosure site replaced by one request-local collector; both metadata-less native compatible providers gain observation-only adapters; 3 of 3 Gemini sender disclosure sites handle observed searches without links; 2 of 2 Kimi permission-notice emission sites share request-local deduplication; one Tools placement moved left; one six-button destination implementation replaced; one full-mode frame HUD moved outside. Other providers, generative lanes and unknown fees are not inferred from these changes.

## Open contractual items / next authorized work

| ID | State | Required next evidence |
| --- | --- | --- |
| D-GEOMETRY | BLOCKED / NOT EXECUTED | Measure actual compiled app at listed desktop/wide/narrow/large-text sizes; inspect root/header/TestLab/grid/stage/composer geometry, independent rail scrolling and no clipping. Browser download failure is recorded, not a pass. |
| D-OWNER-VISUAL | OWNER-VISUAL-PENDING | Owner review of orb position, HUD, composer and streamer overlay. |
| C-PROVIDER-LIVE | OWNER-LIVE-PENDING | Existing paid menu L1–L4, only after explicit owner authorization. Deterministic support is not observed live savings. |
| C-BROADER-LANES | Explicit coverage gap | Generative Batch, other provider Batch/Flex and other surface integrations retain their prior UNVERIFIED/RATE_ONLY states. One Hub path is not universal support. |
| HX-502 | OPEN | Existing bounded-wait fix stays; single Gate E full grid must confirm. No repeat campaign. |
| E-QUALIFICATION | NOT STARTED | Await owner instruction, then docs archive/master docs/pins/version bump, one full grid on frozen commit, truthful release disposition and final package. |

Confidence: high in the exercised deterministic paths and committed source/build identity; no claim of live provider behavior, pixel geometry or release qualification. Do not automatically continue beyond this checkpoint.

# LocAI v6.8.6.5 — Knowing II: Integrity and the Shelf

Planning draft for Ty and the builder · November 7, 2026 · Private home installation

## Decision

Proceed with two bounded builds on macOS 26: v6.8.6.5 repairs shared knowledge integrity and adds a small, governed Shelf; v6.8.6.6 adds useful personal integrations and removes proven-obsolete voice code. Then pause for an owner-controlled macOS 27 upgrade and compatibility assessment before Hands.

The v6.8.6.4 inspection strengthens this sequence. Useful fixes landed, but context coverage and derived-data privacy still need repair before more sources are ingested. Do not rebuild working transports or roll back the Foundations work. Extend its probe kit, UI blocks, dispatcher and targeted qualification.

This document authorizes no repository mutations, installations, account connections, OS upgrade or real-world transactions. It is a reviewable proposed build contract. Version numbers beyond .5 are planning labels, subject to owner sequencing.

## Reviewed baseline and evidence limits

- Repository: `tylerboor-gif/LocAI-Studio`.
- Inspected branch: `claude/v6-8-6-4-build-plan-g9yzvo`.
- Exact inspected SHA: `18966c0f4c860058d5ffb782432a73cc65870d8b`.
- Branch documentation places the candidate at Owner Stop C, NOT RELEASED / NOT FULLY QUALIFIED. It also says the application version remains 6.8.6.3 despite the development manifest being 6.8.6.4. Reconcile those identifiers at closeout.
- At inspection, [milestone run 42399104167](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42399104167) was in progress; [quick-lane run 42399099288](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42399099288) reported failure. Its cause was not inspected; do not infer application regression or expected escalation merely from that status.
- Source and selected test definitions were inspected. No application tests, Mac probes, paid calls or owner smoke were executed by this reviewer. Builder-recorded results remain attributed evidence, not independently repeated results.
- The comparison API returned its 300-file cap. This review used direct pinned-file reads for the relevant paths; it is not an exhaustive review of the entire .4 diff.
- Before .5 begins, pin the owner-accepted .4 source and reconcile changes since the SHA above. Attach the full audit register to the builder handoff: RESUME explicitly says Gate 4 was implemented from one-line descriptions because the register was unavailable.

## What .4 changes in the assessment

| Area | Inspected result | Consequence for .5 |
|---|---|---|
| Remote response timing | `remoteRelay.replyFor` observes text completion instead of first awaiting speech completion. | Preserve; measure independently from audible completion. |
| Recall versus indexing | Memory search no longer awaits the indexing chain; unindexed records can contribute keyword hits. | Preserve. This is not yet an app-wide priority scheduler or a bound on query embedding latency. |
| Routing rules | Light rules endpoint and bounded wait on the general path; deterministic fast path also has a bound. | Preserve; do not redo TAI11 as if unchanged. |
| Telemetry | Decision retention/clear and multiple-batch draining exist. | Preserve; add clear-versus-in-flight race coverage. |
| Hybrid context | Delivered-text handling and summary reuse across a moving window improved. | Coverage accounting still overstates what was summarized. |
| Apple context | Bounded catch-up now exists. | Omitted turns are incorrectly marked seen; repeated native compaction still omits its prior summary. |
| Mail/Gmail | Mail.app reader supports enabled iCloud/Gmail account kinds; host quotes an extract rather than asking a model to summarize. | Gmail via Mail.app is already an integration, not a missing Gmail API project. Follow-up history still needs policy enforcement. |
| Voice | RESUME records Pocket working on the Mac and Qwen3-TTS voices retired; modules remain. | Treat removal as a later dependency-aware cleanup. Do not remove the Qwen reasoning/vision model. |

## Builder comments to carry back before closing .4

These are scoped source findings, not a demand to reopen every gate. The Mail privacy item deserves resolution or an explicit containment decision before ordinary sensitive-mail use. Context corrections may be a focused .4 patch or mandatory first work in .5; label their status honestly.

### R64-01 — Hybrid summary coverage is still overstated

**Source-confirmed mechanism:** `appleBrain.summarize` passes only `text.slice(0, 20000)`. `hybridBrain.summarizeInBackground` records every older turn ID in the cache. Reuse can therefore replace turns that never reached the summarizer. The delivered-text correction does not fix this original TAI06 dimension.

**Smallest correction:** select a bounded set of source spans before summarization; return exact covered IDs/revisions/spans alongside the summary. Leave uncovered content available for normal packing. A summary must not claim complete coverage of a partially included turn.

**Unrun reproduction:** put distinct facts before and after the 20,000-character boundary, await cache creation, then inspect the next packed request. The later fact must remain explicitly uncovered or represented by a summary that actually received it.

### R64-02 — Bounded Apple catch-up marks omitted history as seen

**Source-confirmed mechanism:** `appleCatchUp` limits input to eight turns / 1,800 characters, clipping each line to 600; `markAppleSeen` marks all history IDs after success. A later turn will not retry omitted material. Limits are legitimate; inaccurate coverage is not.

**Smallest correction:** have packing return included spans and omitted reasons, then acknowledge only supplied spans. Track revisions so an interrupted/delivered-text update cannot remain falsely acknowledged.

**Unrun reproduction:** provide more than eight mixed-model turns and a fact beyond a clipped line; run one Apple response, then inspect the next catch-up. Excluded content must not be reported as seen. Avoid blindly replaying all history into a small model.

### R64-03 — Native compaction still loses the previous summary

**Source-confirmed mechanism:** `AppleModelModule.compact` summarizes the suffix of `conv.turns`, stores a replacement summary, and clears turns. A later compaction does not include `conv.summary` in the summarizer prompt. The hybrid cache reuse correction is a different path.

**Smallest correction:** explicitly merge the prior summary with newly covered turns, with bounded packing and provenance. Keep omissions visible rather than expanding context without limit.

**Unrun reproduction:** establish a distinctive fact, force two native compactions with intervening turns, and inspect the second summarizer input. It must include the prior summary or explicitly declare that coverage lost.

### R64-04 — Mail extracts can enter later cloud context

**Source-supported execution path, no observed transfer:** `withReaders` emits quoted sender/subject/body opening as ordinary assistant text. Session history stores generated text. A later non-reader request passes that history to the brain; `cloudLane` calls `buildCloudPrompt`, which filters selected vision-derived turns but has no Mail-derived policy filter. With a permitted cloud lane and a fitting history budget, the Mail quote is eligible for inclusion. The initial read being host-only does not guarantee later model/cloud exclusion.

**Immediate containment option:** keep cloud lanes disabled for conversations containing Mail-derived content until source-aware filtering exists. Zero-egress blocks cloud lanes but does not prevent a local model from seeing the quotation later; narrow the documentation's “no model ever sees a body” claim accordingly.

**Required correction:** attach source IDs and restrictions to host output and propagate them through summaries, recall and final provider packing. Private Cloud Compute is still off-device for this policy. Existing general cloud permission must not silently authorize newly connected Mail data.

**Unrun reproduction:** use an invented email containing a unique sentinel; perform a host preview, then a non-Mail follow-up through a mocked cloud transport. Assert the sentinel is excluded without explicit applicable permission, including after summarization. No real mail or provider call is needed.

### R64-05 — Clear-all can race an in-flight telemetry batch

**Source-confirmed missing coordination; timing-dependent behavior unrun:** `flushDecisions` removes a batch from the queue before posting and reinserts it on failure. `clearTelemetry` empties the queue but has no generation fence for that removed batch. A failed pre-clear post can requeue old raw text after clear; late server arrival is another ordering scenario to test.

**Smallest correction:** a clear epoch carried through pending/in-flight writes, with server enforcement or coordinated draining so old writes cannot restore cleared data. Apply the same contract to turn telemetry and other retained derivatives where relevant.

**Unrun reproduction:** defer a mocked decision POST, complete clear-all, reject the old POST, then flush again. No cleared record may be reposted. Also test a late successful request and multiple windows.

### R64-06 — Priority and final packing need completion, not replacement

Recall still directly awaits `embedder.embed([q])`. Hybrid background summaries use an independent AbortController and have no foreground-preemption path in the inspected function. `withMemory` still resolves verified-action records serially. These are optimization candidates; actual contention impact needs measurement.

Qwen's browser packer now tries to preserve `assist-summary`, but the worker's final token-budget loop deletes the first non-system message. A worker-only overflow can still discard that summary. The authoritative manifest must reflect the final worker selection, not merely the browser's intended request. Preserve turn grouping, the current request and mandatory policy while making any summary eviction explicit.

**Unrun probes:** hold query embedding indefinitely and verify bounded lexical fallback; start a background summary before foreground work and measure contention; exceed the worker token budget despite passing the browser character budget and compare supplied IDs against the final receipt.

### R64-07 — Account kind is not account identity

The new reader grants `icloud`/`gmail` kinds, not individual account IDs. Multiple Gmail accounts therefore need an explicit scope decision before claiming a per-account allowlist. Message references use an account index plus message ID; account reordering should be tested before these become durable trip/source references. Mail enumeration/newest ordering remains an owner-Mac VERIFY item in RESUME.

**Next integration increment:** stable opaque account identity, per-account approval, bounded query receipts and stable message references. Never persist a reference that can silently resolve to another account after reordering.

## v6.8.6.5 scope and promises

1. Repairs apply to all active source/memory/index consumers, not just TAI. Share contracts and adapters; do not replace every surface with one monolithic implementation.
2. Every source has a stable logical ID, immutable content revision, location, extraction version and current authorization state. Identical bytes do not automatically merge separately governed sources.
3. Every retrieval/index result names its source revision, chunk range and embedding model/version. Updates invalidate stale results immediately.
4. Every active model path can expose an honest record of supplied context and omissions. “Supplied” does not mean the model relied on it or that a citation proves a claim.
5. Background work yields promptly at safe boundaries. Atomic commits finish; cancellation never leaves partial state masquerading as complete.
6. Shelf is explicit opt-in, local-first, bounded, reversible, and built on the repaired services.
7. No new financial authority, arbitrary computer use, automatic account connection or model installation.

## Gate A — Baseline and integrity contract

Pin accepted .4 code, final probe receipts and owner exceptions. Import the actual audit register and map each requirement to an acceptance case; do not work from issue titles alone.

Inventory existing memory stores (application and TAI), browser IndexedDB, embeddings, document extraction, provider packing and source grants. Define shared types at the boundaries without forcing a risky immediate storage consolidation.

Contract fields: source ID; revision/content digest; provenance/parent revisions; opaque location reference; extraction/chunker versions; chunk ID and range; embedding backend/model/dimensions; access policy and policy revision; lifecycle state; indexed/current timestamps; operation/attempt identity.

Define compatibility and rollback: old records are explicitly legacy/unverified, not retroactively given invented provenance. Migration is resumable and preserves a recoverable prior store. No whole-library automatic reindex.

**Acceptance:** repeated migration, interrupted migration, duplicate content under different permissions, unavailable old source and policy changes all have explicit outcomes.

## Gate B — Store, index and document integrity

Mandatory: M01–03, E01–03 and DOC04–06, after confirming exact applicability on the accepted .4 SHA.

- Bind approvals to exact revisions/arguments; reject stale promotion or edit approvals.
- Use transactional or compare-and-swap updates; detect conflicts instead of last-writer-wins loss. Surface failed persistence and do not report success from an in-memory fallback.
- Separate vectors by backend/model/dimensions, source revision and extraction version. Never rank incompatible or stale embeddings together.
- Coalesce duplicate indexing work; use job generations so cancelled/stale jobs cannot publish over newer work. Build replacement index generations before swapping them into service.
- Ensure previews, extracted text, revision hashes and locators describe the same revision. Preserve an original-to-normalized-text mapping. Citations must resolve to actual supplied text, not merely a matching filename.
- Include the relevant M04–08 lineage/change-detection/promotion issues as mandatory dependencies when those paths are reused; record explicit evidence-backed non-applicability for any excluded item.
- Harden the ingestion paths used by Shelf with bounded expansion, file counts, parse time and cancellation. DOC02/DOC03 are dependencies if archive ingestion is enabled; otherwise explicitly exclude archives in this build. Repair DOC01 lifecycle cleanup if the existing PDF viewer is reused.

**Acceptance:** parallel edit/index, edit-after-approval, backend switch, failed IndexedDB write, duplicate names, moved files, changed text near the end of a large file, old citations and restart during publication. Use synthetic fixtures.

## Gate C — Final context manifests and privacy propagation

Complete R64-01–05 and the final worker-accounting portion of R64-06. Capture manifests at the final packing boundary, per invocation/attempt/model—not one record per overall Hub job or Roundtable session.

Record: request ID, model/provider resolved, source revisions, supplied spans, derived-summary parents and covered spans, omitted/truncated reasons, budget basis (measured tokens versus estimates), destination policy decision, and final request digest. Record metadata by default; storing full payloads is a separate local retention choice.

Distinguish available, retrieved, supplied, omitted, stale/unavailable and derived. Do not list an entire private corpus in every manifest. Unknown coverage must remain unknown. A citation references a supplied revision/span; factual support is a separate evaluation.

Apply to active Chat/provider surfaces, Projects, Hub steps, Roundtable seats/chair, TAI local/cloud paths and source-bearing tools. Use a coverage matrix. Legacy Compare remains owner-deferred; clearly label its unsupported manifest state rather than silently claiming parity. Integrate J05–08 where those existing packing paths are touched.

Mail, Reminders and future Contacts/Shelf data carry restrictions into answers and summaries. Recheck policy at retrieval, model dispatch and citation opening. Derived summaries inherit the applicable restrictions of their parents; do not upgrade permission through paraphrasing. Keep untrusted source text outside authority/instruction channels.

**Acceptance:** overflow at both browser and worker, mixed-model histories, repeated compaction, interrupted speech versus text shown remotely, retries, revoked data, Mail sentinel across a cloud follow-up, and clear-all with in-flight writes. No paid calls required for packing/privacy assertions.

## Gate D — Shared foreground priority

Introduce a small resource-aware scheduling interface around the workers actually shared by interactive and background work. Do not globally serialize unrelated providers or block the UI behind a single app-wide queue.

Prioritize owner-facing reads/answers over indexing and summarization; give background work a fairness budget. Bound work units, enforce request deadlines and forward cancellation to the real worker where supported. Discard stale results even if a native operation cannot be interrupted safely. Never interrupt an atomic commit halfway through.

Recall gets a bounded query-embedding wait with lexical fallback, explicit freshness/basis and safe late-result handling. Deduplicate embedding calls; batch or parallelize bounded activity lookups. Background summaries must not continue publishing after session replacement, deletion or permission revocation.

Measure baseline and candidate on the same Mac/workload: p50/p95 first text, first audio, navigation responsiveness, queue wait, cancellation latency, resource pressure and background completion. Set an owner-reviewed regression budget from those measurements; do not invent universal millisecond promises.

**Acceptance:** chat + TAI voice + Hub navigation during a large index job; sustained conversation followed by idle resumption; cancellation, restart and worker failure. Preserve paid-provider budgeting and do not add automatic paid fallback for local contention.

### Owner checkpoint A

Review the supplied-context view, migration/conflict behavior and foreground-load measurements using synthetic data. Integrity and privacy must work before real Shelf ingestion. This checkpoint is independently useful even if Shelf needs another iteration.

## Gate E — A small useful Shelf

Initial scope: one or a few explicitly selected folders; plain text/Markdown plus existing PDF/DOCX extraction only when Gate B passes. Exclude archives, OCR expansion, full-home indexing, network volumes and automatic cloud hydration initially. Show unsupported files honestly.

Preview included/excluded counts, types, sizes and reasons before extraction/indexing. Default exclusions: credential files, hidden application stores, version-control data, build/dependency/cache folders, model files and symlinks. Enforce canonical-path containment at use time; preview alone is not authority. A denylist cannot guarantee detection of every secret—owner root selection and fail-closed handling remain essential.

Use bounded file/expanded-byte/page/chunk limits, local extraction and local embeddings. Persist consent to specific roots and policy revisions. No network fetching of document-linked resources. Display indexing state, last scan, exclusions, failures, pause and revoke controls using Foundations blocks.

Deletion/revocation tombstones retrieval eligibility before physical cleanup. Filesystem notifications have latency and can be missed: revalidate selected results before dispatch, reconcile on startup/overflow and show stale/offline state. Promise immediate exclusion after detection, not magical instantaneous observation.

Preserve identity across a confidently recognized move; ambiguous moves become remove/add with an explicit relationship, not a guessed merge. Source removal must distinguish detach from future retrieval, purge retained copies, and historical answer handling. If a revision has been purged, old citations say unavailable; they never redirect silently to new text.

Do not populate a second independent Shelf memory store. Store source truth once and derive replaceable search indexes. Personal facts promoted from sources need reviewed lineage and conflict handling; ingestion is not automatic belief formation.

**Acceptance:** move/edit/delete/revoke during indexing and answering; replace a selected file with a symlink; duplicate filenames; failed parser; missing drive; restart mid-index; changed source between retrieval and dispatch; stale citation; local-only source with cloud selected.

### Owner checkpoint B and close

Ty previews and indexes a small chosen collection, asks real questions, opens citations, changes a document and removes a source. Confirm context omissions are understandable and live conversation remains responsive.

Deliver source SHA, focused test/probe results, migrations/rollback instructions, context coverage matrix, audit disposition ledger and exceptions. Use the existing quick lane and required escalation rules. Run broader qualification only for a documented impact reason; never report NOT RUN/held failures as passes. Preserve durable acceptance receipts separately from short-lived diagnostic artifacts. Stop before merge for owner decision.

## Targeted cleanup and audit dispositions

| Item | Placement | Boundary |
|---|---|---|
| M01–03, E01–03, DOC04–06 | .5 mandatory | Shared storage/index/document correctness. |
| Relevant M04–08 | .5 mandatory dependencies | No stale approval, false freshness or invented lineage in reused paths. |
| TAI06–09 residuals; R64-01–03 | .5 Gate C, earlier patch welcome | Distinguish hybrid and native compaction; fix actual coverage. |
| R64-04 Mail-derived policy | Before sensitive-mail expansion; .5 shared contract | Contain on .4 if not fixed there. |
| D03/D04 race residual | .5 Gate C | Retain existing retention/drain improvements. |
| TAI10 residual / R64-06 | .5 Gate D | Query budget, shared-resource priority, bounded lookup overhead. |
| DOC01–03 | Conditional dependencies | No unsafe parser/archive path enabled merely to broaden file support. |
| W01/W03 | Extend .4 probe system | Bind actual run, app/helpers and source; preserve attempts; do not build a second uploader. |
| A03 durable action receipts | Before new consequential actions in .6 | Fix or explicitly constrain actions; a swallowed journal failure is not durable evidence. |
| H03 retry, H07–09 result/accounting, R01 cancellation | Separate financial reliability tranche or targeted prerequisite | Keep tracked; cannot be declared fixed by Shelf work. Required before affected paid orchestration is expanded. |
| H04–06 wallet/navigation | Bounded companion optimization if measured | Cache/incremental projection only after transactional integrity; no wallet rewrite for cosmetic speed. |
| Qwen3-TTS retirement | .6, isolated commit | Remove engine-specific dead code, not Qwen LLM, shared playback or historical failures. |
| Laya and evidence archives | Separate reviewed cleanup | Follow dependency and restore-backed manifests; not free bonus deletion. |

“Bonus” work must share the changed path, have a small reversible diff and a focused check. Anything else gets a tracked follow-up rather than expanding the build.

## Roadmap after .5

| Stage | Deliverable | Exit condition |
|---|---|---|
| Finish .4 | Owner Stop C, exact candidate identity, reader/voice exceptions | Owner acceptance and containment of any remaining sensitive-data issue. |
| .5 Knowing II | Integrity, final context manifests, foreground priority, bounded Shelf | Owner checkpoints A/B and source-to-citation integrity. |
| .6 Personal workflows and cleanup, macOS 26 | Contacts; trips from authorized sources; first-class governed Shortcuts; bounded create proposals; optional local Mail summaries; Qwen3-TTS cleanup | Useful complete workflows with approval, provenance and verified outcomes; scope can be reduced without weakening contracts. |
| Upgrade checkpoint | Owner backup/recovery preparation and macOS 27 migration; no simultaneous feature rollout | Same app build and fixture corpus requalified on the new OS, then a separate adapter update if necessary. |
| .7 Hands pilot | One bounded app/browser task on the Mini, with semantic controls and vision assistance where useful | Observe → propose → approve → act → verify, including ambiguous-timeout and owner-takeover cases. |
| Later | Broader workflow coverage, desk view, richer planning and task execution | Expand from measured reliable tasks, not unrestricted desktop authority. |

### What .6 should actually include

**Contacts:** read-only approved scope, stable contact identity, minimal retrieval and source policy. Resolve ambiguous names before any person-directed action. Contacts are not automatic permission to send messages.

**Trips:** a provenance-backed trip workspace linking calendar entries, selected Mail messages, Shelf documents and owner corrections. Start with itinerary/booking-fact extraction, timezone/date consistency, missing-information prompts and reminders. No autonomous purchase. A cancellation email must supersede a reservation fact rather than coexist as equally current truth.

**Gmail:** first qualify and refine the Mail.app path already present in .4, including stable per-account allowlisting. Add a direct Gmail API only for a concrete capability or reliability gap. Avoid duplicate ingestion/transports merely to check a roadmap box.

**First-class Shortcuts tool and builder:** separate discovery, recipe drafting, installation/editing and execution. Discover only approved shortcuts; a user shortcut can have arbitrary side effects, so its friendly name is not a read-only guarantee. Build reviewed recipes with typed inputs and declared effects; generate an importable artifact only through a verified supported mechanism. Otherwise provide an exact owner construction recipe. Do not assume a supported arbitrary Shortcuts editor API exists. Changed shortcuts invalidate prior trust until re-reviewed. Runtime execution stays in the dispatcher with timeout/unknown handling and honest receipts.

**Model-proposed creates:** a host-owned draft/pending operation, exact-argument approval and existing execution capabilities. Do not loosen the current read-only Apple tool boundary to make writes fit. Tool timeout cannot become permission to replay a create. A03 receipt behavior is a prerequisite for stronger action guarantees.

**Voice cleanup:** inventory references to Qwen3-TTS worker/service/preferences/probes and shared playback. Preserve Pocket/Apple paths, Qwen reasoning/vision, historical A4.1 failure and owner-installed model files. Migrate stale voice selections visibly; do not silently delete models. Remove engine-specific code only after Pocket owner acceptance and an explicit rollback decision.

These contracts should survive an OS upgrade conceptually; that is not a promise that EventKit, Apple Events, audio, permissions or Shortcuts behavior will remain unchanged.

## OS27 and Hands: a deliberate pause

Apple documents Foundation Models image attachments and on-device multimodal prompting, with Vision OCR/barcode tools, and advises retesting prompts when the OS model changes. This supports an OS27 vision evaluation; it does not establish reliable GUI grounding or autonomous computer use on Ty's Mini.

Keep platform-neutral source, policy, task, approval and receipt contracts stable. Put framework/version-specific calls behind adapters with explicit capability detection. Preserve macOS 26 behavior until the owner chooses the upgrade.

Before upgrade: save an accepted app/source identity, recoverable data backup, migration rollback instructions, permissions inventory and a small representative fixture/probe corpus. After upgrade: test the same workload for context limits, compaction, tool schemas, refusal behavior, privacy, model availability, microphone/echo, Pocket playback/cancel, Mail/Reminders/Contacts, Shortcuts and filesystem access. Do not treat old performance baselines as current or automatically reindex everything on an OS version change; invalidate only representations whose model/extraction identity actually changed.

For Hands, use the narrowest reliable application API or approved Shortcut first; Accessibility semantics next; screenshot/vision grounding when needed. Vision output is untrusted evidence, not authority. Require an exclusive automation lease across capabilities, explicit target/window, re-observation, owner takeover, bounded actions and outcome verification. A click is not a booking. Inspect outcome before retrying uncertain payment/send actions.

Start with a simulated parking flow, then real search and preparation, then a separately approved purchase. The spare old MacBook is optional isolation infrastructure, not a prerequisite. The Mini-first path remains appropriate unless measurements or access constraints show otherwise.

## Evidence map

All repository links below are pinned to the inspected candidate, not moving HEAD.

| Concern | Evidence |
|---|---|
| Candidate / owner stop / limitations | [RESUME.md](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/RESUME.md), [BUILD_STATE.md](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/BUILD_STATE.md) |
| Summary truncation and seen bookkeeping | [appleBrain.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/brains/appleBrain.ts#L64), [hybridBrain.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/brains/hybridBrain.ts#L245) |
| Native repeated compaction | [AppleModelModule.swift](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/scripts/tai-native/Senses/AppleModelModule.swift#L361) |
| Mail output to history/cloud | [readers.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/senses/readers.ts#L118), [host.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/host.ts#L83), [sessionProtocol.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/sessionProtocol.ts#L548), [cloudLane.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/brains/cloudLane.ts#L105), [cloudPrompt.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/brains/cloudPrompt.ts) |
| Clear/drain race | [telemetry client](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/telemetry/client.ts#L74), [store clear](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/scripts/tai-store/telemetry.mjs#L193) |
| Recall and final packing | [memory search](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/scripts/tai-store/memory.mjs#L179), [Qwen browser packing](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/qwenResponder.ts#L163), [worker token packing](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/scripts/locai-qwen-worker.py#L319) |
| Mail account scope | [MailModule.swift](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/scripts/tai-native/Senses/MailModule.swift#L107) |
| Improvements and fixture limits | [carry-forward tests](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/tests/live-session/v6864-gate4-carry-forward.ts), [remoteRelay.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/remote/remoteRelay.ts#L58), [router.ts](https://github.com/tylerboor-gif/LocAI-Studio/blob/18966c0f4c860058d5ffb782432a73cc65870d8b/src/utils/tai/router/router.ts#L118) |

Official Apple references consulted November 7, 2026: [Foundation Models updates](https://developer.apple.com/documentation/updates/foundationmodels), [Analyzing images with multimodal prompting](https://developer.apple.com/documentation/foundationmodels/analyzing-images-with-multimodal-prompting), [Attachment](https://developer.apple.com/documentation/foundationmodels/attachment). Availability and actual GUI-task performance must be checked against the installed SDK/runtime at the upgrade checkpoint.

This is a completed planning draft and focused .4 source review. It does not close the broader audit's remaining integration reconciliation or any live validation requirement.

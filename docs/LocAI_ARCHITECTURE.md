> **Architectural scope:** This file tracks **implemented code structure and owning seams**, not product-direction authority. The one maintained [LocAI / TAI Constitution and Owner Decision Register](architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md) records lasting owner decisions; [Issue #1](https://github.com/tylerboor-gif/LocAI-Studio/issues/1) and linked tickets track actionable work. Historical architecture paragraphs below are not the current release qualification.

## v6.8.5.1 engineering candidate — owning seams added or changed

- **One owner-approved image to local Qwen.** `scripts/tai-native/Senses/ImageSources.swift` (`look` op) captures into the launcher's 0700 exchange folder, and `scripts/tai-native/services.mjs` (`POST /tai/native/look`) reads and deletes it.
  - `scripts/locai-qwen-service.mjs` holds it in a single-use, SHA-256-bound slot (`/tai/local/vision/confirm|discard`, `/tai/local/vision-check`). `scripts/locai-qwen-worker.py` validates, decodes once and passes `image=[PIL]` to the same resident model.
  - Browser side: `src/utils/tai/senses/look.ts` (store and flow), `src/components/TaiVisionEvidence.tsx` (Test Lab fold), and TAI's aperture and scan states in `src/components/tai/horizon/*` (`taiScene.ts` untouched).
- **Spotlight in conversation (D1):** a `qwenConductor` branch using `senses/spotlight.ts` `fileSearchRequest` and the existing approval card.
- **Roundtable/Hub seats** (`src/utils/senders.ts`): DeepSeek turns return broker-settled receipts; tool calls are per turn; continuations report their stop reason.
- **Session evidence:** `src/utils/tai/sessionEvidence.ts` adds an optional section to the existing transcript record (`transcriptStore.ts`, `transcriptExport.ts`).
- **Rail and Tuning:** `TaiRailStatus` (rail) and `TaiNativeRail` (TAI Tuning → Diagnostics); `TaiTuningWorkspace` areas; Apple probe and benchmarks in Decision Lab → Native capabilities.
- **Appearance:** `scripts/tai-store/appearance.mjs` (launcher file) and `src/utils/tai/appearancePrefs.ts` (client and browser copy). The schema lives in `horizonBus.ts` and the one look store in `TaiCompanion.tsx`.

## v6.8.4 Gate A–B implemented structure

`createLocalServices` mounts one `createQwenService` inside the existing launcher. It reuses the loopback guard, bounded JSON and path resolver, chooses an OS port, authenticates with a per-spawn worker token and owns one locally loaded MLX-VLM process. `locai-qwen-worker.py` is text-only, offline, non-tool-executing and serialized; real tokenizer budgets and local telemetry precede further qualification. TAI's existing `TaiResponder` injection gains abort/current-session/stream callbacks. `appleSpeechAdapter` queues safe segments through the unchanged native helper and aggregates factual delivery. `sessionController` retains epoch/audio/stop authority, and the existing session reducer retains per-response model and generation receipts. No new renderer, autonomous agent or financial subsystem.

Gate C Governor/tool, D Gemini Live and E durable history/rail are not yet implemented at this B review hold. The current session remains in memory. Hardware and live acceptance remain distinct from deterministic fixtures. Current exact evidence: `qualification/v6.8.4/README.md`.

# LocAI architecture — v6.8.3

## v6.8.3.3 candidate

Layout: the Hub height authority (`29-v662.css`) also bounds the Hub page head; the shell's `--rail-w` is the one reservation every workspace overlay reads (`57-v6831.css` inspector, `popoverPlacement.workspaceViewport`). Governor: retirement is a derived registry (`protocol.RETIRED_CANDIDATES`, keyed by id and adapter identity), never a rewrite of stored lab records; the supervised local worker is model-agnostic with no default. Radial: `RadialSendTo` gains a host seam (bound source, host card, destination builder) so the Gallery entry preview composes the same engine.

## v6.8.3.2 candidate

The shared BatchOffer and batchLifecycle support explicit independent Hub work for eligible models. Authorization and admission continue through existing financial authorities; the standard Hub path and scheduler are unchanged and there is no automatic batching. Deterministic coverage is not provider-live proof. Full qualification and open owner gates are recorded in `qualification/v6.8.3.2/final-report.md` and `V6_8_3_2_ISSUE_STATUS.md`.

## Historical context (prior release statements)

TAI visual components consume the pure sessionProtocol. Reusable sessionController owns epoch/state/audio/interruption and emits final connection facts through an injected onClosed callback. host.ts binds Apple/Grok/fixture and voiceReceipt.ts persists the canonical Global Ledger row. No ledger, network, navigation or Test Lab import enters the controller layer. Laya uses the supervised local worker and existing audition adapter. Radial remains a rehearsal with real source-prefill handlers, not Generate authority.

## Historical context (prior release statements)

# LocAI architecture — v6.8.2.2

v6.8.2.2 amendment: `spendPosture.ts` owns explicit Advisory/Hard intent; `inferenceBroker.ts` and `durableBudget.ts` own request admission and immutable accounting. `SpendTargetControl`/`roundtableSpend` display ledger projections and scoped refusals; no independent dollar-counter veto. Hub Draft targets are Advisory; legacy approved authority is retained. Explicit Hard Stop cannot be overridden by Full Send and is approval-fingerprinted. `modelContract.ts` scopes the new Gemini Interactions/DeepSeek Responses documented caps. Kimi uses max_completion_tokens/per-choice usage and shared chronological evidence. See V6_8_2_2_CHANGELOG.md and qualification/v6.8.2.2/AUDIT.md. Historical paragraphs below describe their release, not current acceptance.


Moonshot standalone services are canonical registry entries projected into existing surfaces. The shared `serviceToolExecution.ts` adapter uses `inferenceFetch`, durable budgets and existing receipt projections; it adds an atomic invocation journal rather than a provider-specific spend ledger. `api.ts` owns the full function-calling transcript and mixed application/service continuation. See `V6_8_2_1_KIMI_CORRECTIVE.md`.

The v6.8.2.1 surgical reissue adds guided recommendations to the existing Draft using connected presets/catalog/shared fitness; safe defaults apply only to new Hub drafts. `executionProvenance.ts` persists sanitized provider boundaries and output hashes through the native adapter; canonical broker/role wallet authority remains separate. Same completed execution action reuses its immutable delivery binding. File-limit refusal stops with retained evidence; an explicitly staged/profile-approved offline contained runner is the qualified local alternative. Stop disarms plan-bound Full Send; role ceilings remain hard. TAI manual/adaptive cause is typed. Mandatory owner/browser evidence remains BLOCKED; see `V6_8_2_1_CORRECTIVE_REISSUE.md`.

Canonical LocalSurfaceHeader/PageHeaderNav owns Lab/About navigation. The App workspace-fill contract owns flex/min-height/scroll boundaries. TAI stays isolated; its existing scene has first-frame and runtime-failure reporting with retry. ContextChip and Roundtable share bounded popover placement. Decisions endpoint pricing is canonical and distinct from ordinary Luna pricing.

The completed v6.8.0 Hub protocol/acceptance/economics/Runtime II work is preserved. This release finishes the supplied advisory Governor and Test Lab work without introducing a production routing authority.

Decision Lab calls the existing provider-neutral Governor adapter through the canonical request broker/ledger. `governor/evidence.ts` materializes bounded facts with strict historical as-of and case/downstream self-exclusion. Capability Lens and Governor consume the existing capability query. `projection.ts` records the exact bounded candidate payload and manifest; local rubrics and raw debug telemetry are never egress.

`audition.ts` freezes policy, eligible capability choices, version identities and question/projection records before approval. `store.ts` uses the existing atomic local Decision Lab store; retained decisions cannot be rewritten. Outcome links append references to actual canonical executions/outcomes/economic receipts and local grades separately. They never become historical decision inputs. Missing usage/prices remain Unknown.

`GovernorPreferences` is shared presentation over the existing local policy store. Numeric drafts commit on blur/Enter. Test Plans are local experiment metadata; each experiment retains independent notes/lifecycle/proposal. Radial routes are a read-time projection of actual Generate/source-prefill consumers plus existing capability/roster/pricing authorities. App revalidates before navigation. No automatic generation.

One persistent TAI Companion scene stays in Test Lab, reacts only to actual powerless local events, and retains its existing quality/lifecycle/fallback controls. About, Decision Lab, Test Lab and Hub use bounded viewport/flex chains with scoped shared surface tokens. Owner visual acceptance is pending.


## v6.8.2.3 stabilization addendum (2026-10-09)

Canonical qualification packets now store editable per-surface drafts and history in modelDiscovery; QualificationDraftPanel exposes explicit use without auto-send or target promotion. RadialSendTo remains Test Lab rehearsal-only. Native verification distinguishes typed contracts, file presence, assembled DOM and unverified visual behavior; the pure parser executes no artifact code. Owner completion is stopped-only with immutable byte/native safety and durable lease guards; automated failures and failed model outcomes remain unchanged. Hub empirical estimates consume unrounded stage-matched canonical receipts from independent jobs. Financial authority is unchanged; Full Send audit/choice matrix is in V6_8_2_3_FINANCIAL_AUDIT.md. Issue status and owner acceptance limits are in V6_8_2_3_ISSUE_STATUS.md and V6_8_2_3_OWNER_SMOKE.md. Final disposition is candidate/BLOCKED, not RELEASE.

## v6.8.3.1 notes
- Local services: each speech-helper process, pipe and event subscriber has one lifecycle owner; a closed peer is a recorded fault, never a launcher crash. A read-only `/tai/xai/broker-status` preflight reports launcher/credential readiness without contacting xAI.
- TAI stage: Test Lab gives the TAI experiment the whole canvas through one stable shell tree (no remount of the single TAI canvas).


**v6.8.3.2 reissue:** presentation-only changes (TAI stage, Mission Control Batch moved into the settings rail portal) plus the qualification runner's full-grid classification and safety stop (`scripts/run-suites.mjs`). No change to financial authority, broker, receipts or Ledger.

## v6.8.4 local TAI / Governor / native Live source additions (engineering candidate)

TAI remains Test Lab-contained and presentation/authority-separated. The accepted Qwen runtime is `scripts/locai-qwen-service.mjs` + `locai-qwen-worker.py`, mounted through the existing local launcher. `src/utils/tai/qwenResponder.ts` is its streaming identity/context/cancel client; `qwenConductor.ts` reuses the existing repository source gate/transport and approval broker for bounded read-only retrieval and canonical Governor auditions. `src/utils/governor/qwen.ts` adds generated structured advisory judgments/explanation through protocol/adapter/projection/audition/store, preserving Luna and retired Laya history. No dispatch, file/shell, new financial authority or paid fallback is exposed. `freeWeather.ts` is a fixed, bounded, owner-approved non-commercial Open-Meteo current-data client.

Google Live uses `scripts/gemini-live-wire.mjs` and `locai-gemini-live-broker.mjs` for safe reconstructed constrained setup/one-shot selected-key token minting; browser `geminiLiveAdapter.ts`, `geminiLiveBroker.ts` and `geminiLiveProtocol.ts` implement native wire/audio/finality/lifecycle, canonical pricing/admission/Unknown settlement and explicit manual profile/key-bound resumption. `geminiLiveProfiles.ts` and the existing Gemini Accounts widget isolate dedicated Free intake from the unchanged existing Paid key. The shared controller/disclosure distinguishes egress, profile/tier, token modality, conditional-free/paid/Unknown and duration. No live model appears in regular Gemini text menus; no automatic reconnect/fallback.

`localTextAdapter.ts` uses the same responder without capture/playback. Per-response speech/model facts remain with each turn. Test Lab portals the same TaiCompanion control callbacks into the established Studio SettingsRail, never a new floating settings system. `transcriptStore.ts` uses the existing strict IndexedDB KV with atomic index/complete records, retention/pruning/tombstones and no raw audio/opaque secrets; `transcriptExport.ts` produces explicit local Markdown/JSON downloads. Host-owned `TaiTranscriptHistory` and `TaiRetrievalApprovals` remain outside pure renderer components. Accepted scene/horizon/radial/helper leaves stay unchanged.

[Exact engineering/claim/evidence index](qualification/v6.8.4/README.md). Source compatibility is separate from final owner smokes, independent full qualification, stable integration and official release. Local audio-feedback false barge-in and mini elevated-volatility stutter remain accepted open deferments.

## v6.8.4 R1 corrective checkpoint

R1 preserves controller/adapter/strict IndexedDB/canonical financial ownership. Compatible resume metadata is projected without opaque handles, consent binds exact revision/voice/terms, terminal local errors teardown owned resources, native Apple invalid IDs refuse. Gemini prebuilt voice is locked by the shared token/socket setup; usage is a read-only projection into a Test Lab-specific Studio rail slot, never a second ledger. Resting cadence changes no shader/simulation geometry.

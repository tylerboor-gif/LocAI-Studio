> **v6.8.7.3 cleanup:** links below into `docs/qualification/`, `docs/archive/`, `docs/owner-evidence/`, the root-level `V6_*` files and build folders before v6.8.6 point at files that now live on the archive branch `archive/evidence-pre-v6873` (same paths). See `docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md`.

> **v6.8.8 close:** links below into `docs/build-contract/v6.8.6` … `v6.8.7.5`, and into v6.8.8's gate reports other than the plan, Amendment 1, GATE_A, GATE_A2 and CLOSEOUT, point at files that now live on the archive branch `archive/build-contracts-to-v6.8.8` (same paths).

## v6.8.4.3 remote integration — engineering candidate / owner review pending

Launcher boundary: scripts/github/{service,credentials,keychain.swift,routes,mutations,journal,publisher}. Remote data coordinator: scripts/heal/remote-coordinator.mjs → remote-lane.mjs; shipped verifier: heal/remote-verify/verify.mjs. GitHub POST /remote requires client/origin/capability and a native bounded grant; no naked heal remote mutation. Durable remote enrollment covers runner/session and generic job execution; local-lane publishing stays denied. guard.cjs unchanged; process tracking is not OS isolation.

Hub dispatch/checks: hub.ts → remoteCodeJob.ts → healClient.ts → githubClient.ts; hosted binary upload/retrieval remains in providerExecution.ts. IssueJobPublishing presents grant, receipt and publication states separately and retries saved bytes. Permanent integration regressions: work-queue/remote-lane.ts, remote-lane-ui.tsx and provider-wire/remote-lane-hosted.ts. Provider/GitHub transports and native consent are substituted, not a live compatibility claim. Source/evidence/STOP: build-contract/v6.8.4.3/HANDOFF.md.

GitHub Issues remains canonical ticket truth, with explicit local unsent drafts/orphans. TAI review/export and read-only Decision Lab interface/quality interpretation retain prior ownership. Qualification writers remain external; historical tree unchanged. Prior local publisher blocker and earlier gate receipts remain in GATE_D.md and the handoff.

## v6.8.5.1 map (engineering candidate)

- **Vision:**
  - `scripts/locai-qwen-worker.py` (`validate_image`, `decode_image`, `vision_check`)
  - `scripts/locai-qwen-service.mjs` (`holdImage`/`confirmImage`/`takeImage`)
  - `scripts/tai-native/services.mjs` (`/tai/native/look`), `scripts/tai-native/consent.mjs` (`camera-look`, `screen-look`)
  - `scripts/tai-native/Senses/ImageSources.swift` (`look`), `scripts/tai-native/fixture-senses.mjs` (`look` twin)
  - `src/utils/tai/senses/look.ts`, `src/utils/tai/qwenResponder.ts` (image turn), `src/components/TaiVisionEvidence.tsx`, `src/components/tai/horizon/{horizonBus,horizonShader,horizonCanvas}.ts`
- **Spotlight route:** `src/utils/tai/qwenConductor.ts`, `src/utils/tai/senses/spotlight.ts`, `src/components/TaiRetrievalApprovals.tsx`, `src/utils/tai/brains/hybridBrain.ts`.
- **Export menu:** `src/components/ExportButton.tsx`, `src/utils/conversationExport.ts`.
- **Seats:** `src/utils/senders.ts` (`deepSeekTurnReceipt`, turn-local `turnCalls`, continuation `onFinishReason`).
- **Session evidence:** `src/utils/tai/sessionEvidence.ts`, `transcriptStore.ts` (`evidence`, `recorder.current`), `transcriptExport.ts`.
- **Rail and Tuning:** `src/components/TaiNativeRail.tsx` (`TaiRailStatus`, `TaiNativeRail`, `LazyDetails`), `src/components/TaiTuningWorkspace.tsx` (areas), `src/components/TaiAlwaysOnPanel.tsx`, `src/pages/DecisionLab.tsx`.
- **Appearance:** `scripts/tai-store/appearance.mjs`, `scripts/locai-tai-services.mjs` (`/tai/preferences/appearance`), `src/utils/tai/appearancePrefs.ts`, `src/components/TaiAppearancePanel.tsx`, `src/components/tai/TaiCompanion.tsx`.
- **Tests:** the 11 files in the 6.8.5.1 release manifest (`src/utils/bench/suites.ts`).

## v6.8.4.1 scoped Hub composition

`HubWorkspace.tsx` reuses its existing result-card actions for collapsed output and the selected viewer summary. `ArtifactViewer.tsx` exposes that summary slot, preserves detailed revision evidence and measures the existing job toolbar for artifact-local expanded placement. `HubWorkerInspector.tsx` uses incumbent `useEscape` / red `hub-inspector-close` styling with focus return. CSS stays in `62-v684-tai-context.css`; no global Hub viewport or execution authority change. Permanent interaction regression: `tests/mounted-ui/hub-artifact-presentation.tsx`.

## v6.8.4.1 engineering ownership

Test Lab owns transient voice discovery (`src/utils/tai/useVoiceDiscovery.ts`) and inert per-transport preference (`voicePrefs.ts`); the rail remains a callback/type-only presentation consumer. Mini geometry is local `components/tai/useTaiDock.ts`; stable host/renderer lifecycle stays in `TaiCompanion.tsx` / `taiScene.ts`. Native interruption translation stays in `appleSpeechAdapter.ts` and the existing shared controller.

Exact Argon facts: `src/data/geminiArgonContract.ts`; prices: existing `geminiPricing.ts` → `pricingRegistry.ts` / `exactPricing.ts` / `pricingProvenance.ts`. Existing `geminiTransport.ts`, `geminiTurn.ts`, `geminiInteractionsEngine.ts` own transport/config/tool/usage lineage. Shared `senders.ts` and conversation components present tool evidence; no Argon-specific renderer or client. Gate B/D receipts: `docs/qualification/v6.8.4.1/`.

## v6.8.4 Gate A–B map

* Owned local Qwen service: `scripts/locai-qwen-service.mjs`, mounted by `locai-local-services.mjs`; worker `scripts/locai-qwen-worker.py` uses verified MLX-VLM APIs. Test-only runtime fixture: `tests/support/qwen-worker-fixture.py`.
* Local responder: `src/utils/tai/qwenResponder.ts`; shared seam `responder.ts`; sequential speech `speechSegments.ts` and existing `appleSpeechAdapter.ts` / native helper. Existing `host.ts` binds explicit Qwen mode.
* Shared epoch/history/audio truth: `sessionProtocol.ts`, `sessionController.ts`, `voiceAdapter.ts`, `voicePrefs.ts`, `testLab/events.ts`; unchanged visual consumer receives Qwen's actual accepted facts through `testLabBridge.ts`.
* Existing Test Lab controls: `src/components/tai/TaiConversation.tsx`, `TaiBehaviorEditor.tsx`, `src/pages/TestLab.tsx`. Rail/history maturity remains Gate E.
* Regressions: `tests/live-session/v684-qwen-runtime.ts`, `v684-qwen-conversation.ts`; standard release manifest/claim declarations `src/utils/bench/{suites,planIntent}.ts`. Current/historical release-doc integrity uses the source APP_VERSION while frozen historical hashes stay unchanged.

# LocAI v6.8.3.4 — current candidate

Corrective seams and action matrix: `qualification/v6.8.3.4/reissue/FINAL_REPORT.md`. Gallery/App reuse existing injected-source handlers; Interact stores optional per-response identity in existing messages/exports; Hub resumes existing draft ID; Grok roster and countdown use existing session infrastructure.

**CANDIDATE / BLOCKED · NOT RELEASED.** Exact intake: `data/exactModelContracts.ts`, `data/xaiVideoContracts.ts`, canonical pricing/profiles, `utils/anthropic.ts` and `api.ts`. TAI: `utils/tai/behaviorContract.ts`, `behaviorPrefs.ts`, session controller/protocol and `components/tai`. Gallery: `pages/Gallery.tsx`, shared `RadialSendTo.tsx`, `galleryIndex.ts` and App existing destination seams. Hub: `HubWorkspace.tsx`, `HubMissionControlUI.tsx`. Permanent new regressions are listed in the 6.8.3.4 suite manifest.

## Preserved historical documentation

# LocAI code map — v6.8.3

## v6.8.3.3 map

Hub: `src/utils/hubLifecycle.ts` (`exceptionEligibilityTerms`, `exceptionEligibilityDiagnostic`), `src/components/HubWorkspace.tsx` (`ExceptionEligibilityWhy`, toolbar/pill consolidation, goal disclosure), `src/utils/hubRepair.ts` + `hubJobActions.ts` (ceiling classification), `src/utils/popoverPlacement.ts` (`workspaceViewport`), `src/styles/29-v662.css` · `46-v676.css` · `57-v6831.css` · `16-hub.css`. TAI: `src/components/tai/TaiConversation.tsx`, `TaiCompanion.tsx`, `src/styles/59-v6832-reissue.css`. Governor: `src/utils/governor/{protocol,store,adapter,audition}.ts`, `src/components/GovernorLocalPanel.tsx`, `src/pages/DecisionLab.tsx`, `scripts/locai-local-services.mjs`, `scripts/locai-governor-worker.py`, `src/utils/ollama.ts`. Radial preview: `src/components/GalleryRadialPreview.tsx`, `RadialSendTo.tsx`, `src/pages/TestLab.tsx`. New tests: listed in the 6.8.3.3 release manifest (`src/utils/bench/suites.ts`).

## v6.8.3.2 qualification seams

Economics and explicit Batch coverage use `src/utils/executionEconomics.ts`, provider adapters, `src/utils/batchLifecycle.ts`, `BatchOffer` and the existing Hub broker/settlement/Ledger. Permanent regressions are grouped in `tests/provider-wire/`, `tests/mounted-ui/` and `tests/surface-parity/`. Release qualification is governed by `src/utils/bench/suites.ts`; exact Gate E results are retained under `docs/qualification/v6.8.3.2/`.

## Historical context (prior release statements)

v6.8.3 seams: utils/tai/sessionProtocol.ts, sessionController.ts, audioCoordinator.ts and voiceAdapter.ts (reusable state/audio); host.ts and voiceReceipt.ts (adapter hosting/canonical receipt); appleSpeechAdapter.ts, xaiRealtimeAdapter.ts/protocol, browserAudio.ts; scripts/tai-speech and locai-tai-services.mjs (native speech/loopback broker); utils/governor/laya.ts and scripts/locai-governor-worker.py (local typed audition); components/LabComposer.tsx and tai/TaiConversation.tsx, utils/testLab/useLabComposer.ts; components/RadialSendTo.tsx and styles/56-v683.css. Permanent live-session and mounted-ui tests provide deterministic evidence; owner-smoke and issue docs track real acceptance.

## Historical context (prior release statements)

# LocAI code map — v6.8.2.2

v6.8.2.2 amendment: `spendPosture.ts` owns explicit Advisory/Hard intent; `inferenceBroker.ts` and `durableBudget.ts` own request admission and immutable accounting. `SpendTargetControl`/`roundtableSpend` display ledger projections and scoped refusals; no independent dollar-counter veto. Hub Draft targets are Advisory; legacy approved authority is retained. Explicit Hard Stop cannot be overridden by Full Send and is approval-fingerprinted. `modelContract.ts` scopes the new Gemini Interactions/DeepSeek Responses documented caps. Kimi uses max_completion_tokens/per-choice usage and shared chronological evidence. See V6_8_2_2_CHANGELOG.md and qualification/v6.8.2.2/AUDIT.md. Historical paragraphs below describe their release, not current acceptance.


Kimi c3 owning seams: `toolCapabilities.ts` (canonical capabilities/schemas/permissions/limits), `servicePricing.ts` (canonical prices and billing conditions), `serviceToolExecution.ts` → `inferenceBroker.ts`/`durableBudget.ts` (dispatch/holds/settlement/receipts), `api.ts` (complete streamed function continuation), shared rails/senders and Compare. Permanent additions: `provider-wire/moonshot-standalone-tools.ts`, `surface-parity/moonshot-surface-integration.tsx`; affected mounted Roundtable replay retained.

Corrective owning seams: `HubWorkspace.tsx` (guided Draft, actual Connections binding, recovery presentation); `hub.ts` / `hubJobActions.ts` (Stop/disarm and truthful blocker state); `providerExecution.ts` / `executionProvenance.ts` / `providerExecutionError.ts` (native boundaries, delivery identity, hash validation, file-limit refusal); `executionReadiness.ts`, `hubDiagnostics.ts`; `ArtifactViewer.tsx`; TAI scene/companion typed quality causes. New permanent tests: `v6821-guided-draft`, `v6821-preview-quality`, `v6821-execution-provenance`, `v6821-authority-lifecycle`, `v6821-contained-large-build`, `v6821-contained-profile`. The existing `scripts/heal/profile.mjs` now derives the literal tool in an approved app-env wrapper. Current 34-ID projection: `build-contract/V6_8_2_1_QUALIFICATION_CLAIM_DELTA.md`; incremental receipt: `qualification/v6.8.2.1-corrective/`. Historical v6.8.2 summaries are not current release promotion.

v6.8.2 owning seams: `src/components/tai/{TaiCompanion,taiScene}.tsx/ts`; `src/utils/popoverPlacement.ts`; `src/components/{MissionHeader,RoundtableEconomicsPills,LocalSurfaceHeader,TestLabShell}.tsx`; `src/styles/53-v682.css`. Verbatim qualification projection: `docs/build-contract/V6_8_2_QUALIFICATION_CLAIM_DELTA.md`.

| Surface/authority | Current files |
|---|---|
| Decision Lab | `src/pages/DecisionLab.tsx`; `src/components/GovernorPreferences.tsx` |
| Governor evidence/projection/protocol | `src/utils/governor/{evidence,projection,protocol}.ts` |
| Audition & durable local records | `src/utils/governor/{audition,store,adapter,luna}.ts` |
| Test Lab / shell | `src/pages/TestLab.tsx`; `src/components/TestLabShell.tsx` |
| Test Plans & lifecycle | `src/components/TestPlans.tsx`; `src/utils/testLab/experiments.ts` |
| Radial Send To | `src/components/RadialSendTo.tsx`; source-prefill routing in `src/App.tsx` |
| TAI Companion | `src/components/tai/{TaiCompanion,taiScene,taiModel}`; `src/utils/testLab/events.ts` |
| About / scoped shell styling | `src/pages/AboutLocai.tsx`; `src/styles/52-v681-product.css` |
| Permanent release qualification | `src/utils/bench/{suites,planIntent}.ts`; `scripts/bench-run.mjs` |
| Exact package identity | `scripts/release-package.mjs` |

Nearest mounted tests live in `tests/mounted-ui/{decision-lab,test-lab,about-locai,tai-companion}.tsx`. Evidence integrity/provenance is in `tests/storage-integrity/governor-evidence-integrity.tsx`. Verbatim claim traceability is in `tests/bench-integrity/v681-claim-traceability.ts`. No version-specific test framework was added.


## v6.8.2.3 stabilization addendum (2026-10-09)

Canonical qualification packets now store editable per-surface drafts and history in modelDiscovery; QualificationDraftPanel exposes explicit use without auto-send or target promotion. RadialSendTo remains Test Lab rehearsal-only. Native verification distinguishes typed contracts, file presence, assembled DOM and unverified visual behavior; the pure parser executes no artifact code. Owner completion is stopped-only with immutable byte/native safety and durable lease guards; automated failures and failed model outcomes remain unchanged. Hub empirical estimates consume unrounded stage-matched canonical receipts from independent jobs. Financial authority is unchanged; Full Send audit/choice matrix is in V6_8_2_3_FINANCIAL_AUDIT.md. Issue status and owner acceptance limits are in V6_8_2_3_ISSUE_STATUS.md and V6_8_2_3_OWNER_SMOKE.md. Final disposition is candidate/BLOCKED, not RELEASE.

## v6.8.3.1 additions
`src/utils/verificationEvidence.ts` (evidence categories) · `src/components/tai/TaiConversation.tsx` (`useTaiConversationParts`) · `TaiStage` in `src/components/tai/TaiCompanion.tsx` · `scripts/locai-tai-services.mjs` (stream lifecycle, broker classes, broker-status) · `src/utils/governor/laya.ts` (`layaReadiness`) · tests: `tests/live-session/{launcher-resilience,grok-broker-taxonomy,laya-result-truth}`, `tests/mounted-ui/{taui-stage,v6831-controls}`, `tests/hub-execution/gate-b-lifecycle`, `tests/surface-parity/gemini-evidence-in-turn`, `tests/artifact-contracts/verification-evidence-compat`.


**v6.8.3.2 reissue map:** `src/styles/59-v6832-reissue.css` (TAI stage + rail Batch styles), `src/components/LabComposer.tsx` (universal composer layout), `src/components/tai/TaiCompanion.tsx` (HUD slot, disclosures), `src/components/HubBatchWork.tsx` + `BatchOffer.tsx` (rail section, compact status), `src/components/HubWorkspace.tsx` (single settings-rail portal), `scripts/run-suites.mjs` (failure classes, preflight, safety stop, NOT RUN), `.gitignore`.

## v6.8.4 local TAI / Governor / native Live source additions (engineering candidate)

TAI remains Test Lab-contained and presentation/authority-separated. The accepted Qwen runtime is `scripts/locai-qwen-service.mjs` + `locai-qwen-worker.py`, mounted through the existing local launcher. `src/utils/tai/qwenResponder.ts` is its streaming identity/context/cancel client; `qwenConductor.ts` reuses the existing repository source gate/transport and approval broker for bounded read-only retrieval and canonical Governor auditions. `src/utils/governor/qwen.ts` adds generated structured advisory judgments/explanation through protocol/adapter/projection/audition/store, preserving Luna and retired Laya history. No dispatch, file/shell, new financial authority or paid fallback is exposed. `freeWeather.ts` is a fixed, bounded, owner-approved non-commercial Open-Meteo current-data client.

Google Live uses `scripts/gemini-live-wire.mjs` and `locai-gemini-live-broker.mjs` for safe reconstructed constrained setup/one-shot selected-key token minting; browser `geminiLiveAdapter.ts`, `geminiLiveBroker.ts` and `geminiLiveProtocol.ts` implement native wire/audio/finality/lifecycle, canonical pricing/admission/Unknown settlement and explicit manual profile/key-bound resumption. `geminiLiveProfiles.ts` and the existing Gemini Accounts widget isolate dedicated Free intake from the unchanged existing Paid key. The shared controller/disclosure distinguishes egress, profile/tier, token modality, conditional-free/paid/Unknown and duration. No live model appears in regular Gemini text menus; no automatic reconnect/fallback.

`localTextAdapter.ts` uses the same responder without capture/playback. Per-response speech/model facts remain with each turn. Test Lab portals the same TaiCompanion control callbacks into the established Studio SettingsRail, never a new floating settings system. `transcriptStore.ts` uses the existing strict IndexedDB KV with atomic index/complete records, retention/pruning/tombstones and no raw audio/opaque secrets; `transcriptExport.ts` produces explicit local Markdown/JSON downloads. Host-owned `TaiTranscriptHistory` and `TaiRetrievalApprovals` remain outside pure renderer components. Accepted scene/horizon/radial/helper leaves stay unchanged.

[Exact engineering/claim/evidence index](qualification/v6.8.4/README.md). Source compatibility is separate from final owner smokes, independent full qualification, stable integration and official release. Local audio-feedback false barge-in and mini elevated-volatility stutter remain accepted open deferments.

## v6.8.4 R1 corrective checkpoint

R1 correction map: `components/TaiSessionUsage.tsx` current-session facts; `StudioRail.tsx` optional Test Lab override slot; `TestLab.tsx` owned portal/voice/history; `TaiConversation.tsx` compact selector/consent/anchored voices; `TaiTranscriptHistory.tsx` selected-session export; `scripts/gemini-live-wire.mjs` single verified prebuilt roster/setup shared by guarded broker and adapter; `horizonBus.ts` rest cadence and existing `TaiCompanion` advanced comparison. See v6.8.4/r1 report for exact SHA and tests.

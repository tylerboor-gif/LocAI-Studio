# LocAI v6.8.5.2 changelog

Final disposition: **OWNER ACCEPTED WITH DOCUMENTED EXCEPTIONS / IMPACT-SCOPED QUALIFICATION RECONCILED / INTEGRATED DEVELOPMENT BASELINE / NOT OFFICIALLY RELEASED.** Qualified source/test SHA `267345c947a91d51a068212f29f6060e07316d97`; integrated validated checkpoint `1c9060c7d253ecbc308909da84efe94025ed9c2c`; later main commits are documentation-only. 308/308 current tests reconcile PASS across 17 suites (114 fresh uncached + 194 valid carry-forward; two historical tests excluded). This is not a single complete fresh-grid run. Evidence archive SHA-256: `1846ed8eba19d42edb82e87cd6acc23b05c38c685238c7b007fff198b388e8cd`.

Candidate: `fix/v6.8.5.2-gate-f-qualification`, prepared from the Sol delivery `ec13ce12d7c06d41850c7f082cf1aae0d87a2a9f` (frozen product/test source `80d6da717fc70f8084eb1d24a10b16806e078bc2`). Final version-bumped candidate identity and qualification result are recorded in the Gate F handoff and evidence archive after source freeze.

## Built

- Conversational local vision: supported local Qwen voice turns can clarify camera versus screen, capture only after the owner asks, present the exact still, and answer through the same conversation only after explicit approval. Apple Intelligence does not receive image pixels.
- Conversation-linked vision evidence retains the exact approved original separately from transcript text. Optional local image retention is bounded and follows existing history, deletion, quota, and storage-failure behavior.
- TAI model cards expose validated, persisted Apple and Qwen settings. Session-bound settings remain pending until the next explicit session; unsupported or unavailable settings fail closed. Qwen sampling is checked by the local worker.
- The existing local speech path can yield briefly for a nearby aside and resume with receipts. Addressed speech and Stop remain immediate; paid live adapters retain their provider turn semantics.
- Full and Mini share the same Void Composer controls and draft. Bounded local honeycomb deformation uses the existing surface renderers and does not replace the TAI scene or its input lifecycle.
- Existing personality, guardrail, profanity-differential, and model tool-truth contracts remain covered by deterministic fixture tests. No new model or provider tool authority was added.

## Qualification mapping

The permanent claim delta remains the authority at `docs/build-contract/V6_8_5_2_QUALIFICATION_CLAIM_DELTA.md`. All 17 required claims and their existing executable proof paths are preserved:

| Required claim | Executable evidence |
| --- | --- |
| `v6852.look_intents` | `tests/live-session/tai-look-intents.ts`, `tests/mounted-ui/tai-vision-turn-evidence.tsx` |
| `v6852.look_clarification` | `tests/live-session/tai-look-intents.ts` |
| `v6852.vision_turn_evidence` | `tests/mounted-ui/tai-vision-turn-evidence.tsx` |
| `v6852.look_media_retention` | `tests/storage-integrity/tai-look-media.ts`, `tests/mounted-ui/tai-vision-turn-evidence.tsx` |
| `v6852.look_media_quota` | `tests/storage-integrity/tai-look-media.ts` |
| `v6852.iris_refinement` | `tests/mounted-ui/tai-vision-evidence.tsx` |
| `v6852.model_cards` | `tests/mounted-ui/tai-model-cards.tsx` |
| `v6852.model_config_contract` | `tests/storage-integrity/tai-model-config.ts`, `tests/live-session/tai-model-config-wire.ts` |
| `v6852.qwen_sampling` | `tests/live-session/tai-model-config-wire.ts` |
| `v6852.apple_settings` | `tests/live-session/tai-apple-brain.ts`, `tests/live-session/tai-model-config-wire.ts` |
| `v6852.live_settings` | `tests/live-session/tai-model-config-wire.ts`, `tests/mounted-ui/tai-model-cards.tsx` |
| `v6852.profanity_differential` | `tests/live-session/tai-model-config-wire.ts` |
| `v6852.tool_truth` | `tests/mounted-ui/tai-model-cards.tsx` |
| `v6852.local_interruption_yield` | `tests/live-session/tai-voice-yield.ts` |
| `v6852.void_geometry` | `tests/mounted-ui/tai-void-composer.tsx` |
| `v6852.void_composer` | `tests/mounted-ui/tai-void-composer.tsx` |
| `v6852.mini_composer` | `tests/mounted-ui/tai-void-composer.tsx` |

The release manifest declares all 17 permanent suites as blockers and names the 15 release regression files covering those capabilities and their mounted lifecycle. `tests/bench-integrity/plan-intent.ts` checks the 17-claim authority against per-suite declarations and emitted test claims. The Gate F [file selection inventory](qualification/v6.8.5.2/gate-f/TEST_SELECTION_INVENTORY.json) accounts for all 310 executable tests. Two v6.8.4.2 handoff checks are archived as `HISTORICAL CLOSED / NOT EXECUTED FOR 6.8.5.2`; their source and prior v6.8.5.1 receipts remain unchanged. Their historical PASS rows are not current-release results and do not qualify v6.8.4.2.

## Owner disposition and limitations

The owner accepts the Full/Mini composer as the current development implementation, not as a complete visual match. Remaining visual follow-up: the recessed-under-page appearance, localized honeycomb deformation and edge illumination, and final proportions. The software-renderer Retry pointer interception remains open. These were not changed or represented as resolved in Gate F.

No new owner-Mac camera/screen inference, native Apple/Qwen speech, GPU, provider-live, or paid-provider acceptance is claimed. The three v6.8.5 Mac checks remain **OWNER-ACCEPTED DEFERRED VERIFICATION — NOT PASSED, NOT FAILED**: full ambient listening lifecycle, Logic Pro coexistence, and Always on background behavior. Existing distinctions remain: Qwen memory recall was owner-observed but the automated recall check did not complete; M10 speed baselines completed but some warm runs are unavailable; natural barge-in works in all three local modes with imperfect first-attempt reliability.

The successful independent qualification result and its exact source SHA are recorded in the final Gate F evidence report. This release remains a development candidate, not an official packaged desktop release; no stable-branch promotion or release tag is authorized.

## Gate F mounted-UI compatibility recovery

The three stale mounted-UI contracts were aligned to the current v6.8.5.2 interface without application changes. The exact current release heading and candidate status are checked; TAI destination choices exercise the real portaled Destinations menu and preserve unsent drafts; voice discovery distinguishes an unknown roster from a verified native default; Test Lab uses accessible conditional route actions and verifies Generate, Project and Roundtable draft prefill while invalid routes remain nonactionable.

Final status is **308/308 current test files reconciled PASS across all 17 blocking suites**: 114 fresh uncached executions (111 invalidated tree-scoped passes plus the three corrected files) and 194 valid bundle-scoped carry-forward receipts. This is an impact-scoped evidence reconciliation, not a single complete full-grid execution. The source candidate is `267345c947a91d51a068212f29f6060e07316d97`; only `tests/mounted-ui/app-root.tsx`, `tests/mounted-ui/taui-stage.tsx`, and `tests/mounted-ui/test-lab.tsx` changed in that commit. The owner accepted the final evidence and the validated checkpoint was fast-forwarded to `main`. The candidate remains a development baseline, not an official packaged release.

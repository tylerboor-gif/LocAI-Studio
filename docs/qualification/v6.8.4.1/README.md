# Current: v6.8.4.1 Corrective Reissue R2

[R2 RCA, source, build receipts and pending focused checks](corrective-r2/README.md). Source `5ab9d8267261ca47169e7bf4de19f74ea800250b`, tree `c5e5a27ead4f658558d10bd09017e2b362be3384`, 1,038 entries / `f165c8e33110c105c0895b91e39bedb3649aa389ce3918ddbc6032f0938a0a3d`. Version/typecheck/build and JS parse PASS at recorded source; **0 tests/browser/native checks/differential runs** by builder, delegated to Luna. Gemini freeze **BLOCKED**, actual Apple barge-in and rail geometry **PARTIAL / OWNER PENDING**. Mini one-shot replay source corrected, visual acceptance pending. No qualification, release or stable integration. Original/R1 evidence below is preserved historical evidence, not an R2 PASS.

## Preserved R1 and original candidate

# Current: v6.8.4.1 Corrective Reissue R1

[Corrective report](corrective-r1/README.md): source `f7ba325206a579e027bff4f8307a8dce4ec2f455`, tree `c2aef9906d6d18c53bcdb86a86ead53d48d61bee`, fingerprint `3acded7cb0ef0be493b4f350103bd84fac0d432182ed5633909b8bcb867a712e` (1,034 entries). Version/typecheck/build PASS; **0 tests executed, all affected regressions NOT RUN**, delegated to Luna. Owner acceptance and independent qualification pending. Gemini prolonged Start/Stop freeze remains explicitly BLOCKED, not source-proven; other corrected behaviors need review. Original engineering receipts below retain exact provenance and do not qualify R1. No full grid, paid call, release or integration.

## Preserved original engineering candidate

# v6.8.4.1 engineering report

**ENGINEERING CANDIDATE / SOURCE READY FOR QUALIFICATION AFTER OWNER ACCEPTANCE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION PENDING / NOT OFFICIALLY RELEASED.**

Exact baseline: `c2669433193e2313464ae45b61180feda8bd6362`, tree `f74a7f0fd5f2ae53390a38951afaa48b63cb936d`, 1,022-entry fingerprint `63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6`. Verified in [Gate 0](gate-0/README.md); historical 239/239 / 17 suites and original failed 235/239 receipt remain untouched. Work continues only on `feat/v6.8.4.1-tai-stabilization-argon-hub-ux`.

## Recoverable checkpoints

| Gate | Frozen source | Durable report |
|---|---|---|
| B — A/B/F | `17ccebc4fa212c5b41ff2511e3c82530210eb857` | [Gate B](gate-b/README.md), pushed evidence commit `925573a62c79db4ba8f4fdea5c7b19a96a596c7c` |
| D — C/D | `9fb614ebc1a91e90a76e8b936beaa35d73996fbd` | [Gate D](gate-d/README.md), pushed evidence commit `8d83cbd` |
| E — scoped Hub | `6a90cb251750b8d1584bf27d343bd1aefd030e09` | Final engineering evidence closeout follows clean-source checks |

Final engineering source **`5fdcac09c23bf7e1449fcabcf6282cffac7586d3`**, Git tree **`08efbde4cf05e72551309f3315d7489317167361`**, application/package/lockfile **6.8.4.1**. [1,032-entry non-documentation source manifest](final-engineering/source-manifest.json), fingerprint **`bc3cd44ea3a675f86ce10537b6a85e18c1ee8c359f5fd27d182155ee6b8e8052`**. [Changed files from baseline](final-engineering/changed-files-from-baseline.txt) and [source equivalence](final-engineering/source-equivalence.json). Final documentation-only closeout must retain this exact non-documentation inventory. No new independent qualification or owner acceptance is claimed.

## Final targeted checks — exact provenance

| Source | Actual check | Result |
|---|---|---|
| `c8aac8311ca27bd2e680e7e7a81b5efa65f91359` | Version, typecheck, production build | All PASS, clean before/after, external logs |
| same source | Explicit 15-file affected selection | **15 executed / 14 PASS / 1 FAIL**, 0 reused/skipped/unknown/not-run; complete targeted runner receipt |
| `5e5f34de27cd162885198dbb72e67b85bbab24f5` | Release-notes file alone | **1 executed / 0 PASS / 1 FAIL**; original focused attempt preserved |
| `5fdcac09c23bf7e1449fcabcf6282cffac7586d3` | Corrected release-notes file alone + version check | **1/1 PASS**, version PASS, clean before/after |

The one affected fixture required v6.8.3.5 to be the visible current release. The new 6.8.4.1 entry legitimately moves it behind the existing history disclosure; historical tail rows show version/date/change bullets and omit the old current-label badge. The test now checks the visible heading against APP_VERSION, requires current changes/status, opens history, and retains the old change-text assertions. No production change, skip or financial assertion relaxation. Both failed engineering attempts are immutable in [receipts](final-engineering/receipts/).

**All 15 distinct affected files now have passing engineering evidence across these checkpoints. This is not a 15/15 run at the final SHA.** After c8aac83, only `tests/mounted-ui/app-root.tsx` changed. Application/configuration/dependencies/build inputs are byte-equivalent; their successful type/build evidence is retained at its actual source SHA rather than rerun/relabelled. The final changed file passed uncached. [Documentation closeout integrity](final-engineering/receipts/closeout-integrity-d4e111f/receipt.json) at `d4e111f93a1f302cce01e64a642d84dadc08a18b`: **3/3 PASS**, no reuse/skips/failures, clean source. No full grid was run.

New regressions/claims cover mini lifecycle/geometry, voice discovery/interruption, provider restart isolation, exact Argon wire/settings/native tool approvals/multimodal inputs/economics/shared bubbles/surfaces, retained artifact actions/dismissal and frozen handoff registration. All 17 permanent suites remain release-blocking; the new manifest registers the affected regressions without version-named suite folders or a new runner. Earlier B/D incumbent checks remain earlier-source evidence, never fabricated final-SHA passes. Existing build/deprecated renderer/React act warnings are retained in logs.

## Source RCA / implemented boundaries

| Lane | Verified source finding and change | Acceptance limit |
|---|---|---|
| A — mini | Unrelated commits re-entered placement; identical sizing reset canvas; frame budget lost refresh phase; dock ignored measured workspace/sprite overhang. Existing renderer/FLIP now stable/idempotent and measured; Black point has bounded shadow density | Chromium/software WebGL lifecycle evidence at B; full Mac smoothness, appearance and all volatility behavior owner-pending |
| B — Apple | Enumeration failures were projected as empty; capture readiness blocked voice enumeration. Provisional speechStarted and confirmed bargeIn both interrupted. Separate discovery/error/retry and confirmed-interruption mapping use incumbent controller | Actual Mac installed roster/voice audibility, leakage and intentional interruption owner-pending |
| C/D — Gemini workflow | Selected idle mode and previous-session facts could disagree; terminal readiness not explicitly refreshed; applicable Google Advisory path buried. Exact-scoped consent, deliberate posture action, inert preferences and terminal probe corrected | Owner identified settings siderail; exact original literal Test/Execute sequence not found/reproduced. Deterministic second-run correction is not owner-live acceptance |
| C/D — Argon | Exact model missing from canonical pipeline. Added through existing profiles/capability/Interactions/tool/financial/receipt/history authorities; eligible text surfaces and shared tool bubbles covered | Paid entitlement/provider-live unverified; >65,536/background long decode explicitly unsupported with [bounded proposal](gate-d/README.md). No sampling/Free/explicit cache/Live/native generation claim |
| D/E — #6/#7 | Card, stage and viewer repeated identity/actions; right-stacked contextual actions inflated the pale card. Existing expanded stage absolute inset:8px overlapped sticky job toolbar, despite its own stage header being static. One existing card/handler composition moves into preview, details retain revision evidence; local actions wrap; expanded origin follows measured toolbar | Retained exported Tesseract bytes/contract/evidence, reconstructed completed/accepted presentation only. Owner saved task state unavailable. No global viewport/scroll rebuild; #3 parked |
| E — #35 | Worker alone retained neutral right Close with no own Escape/focus lifecycle. Reused existing red affordance/shared Escape and focus return, bounded within parent | Browser close hit/focus checks, owner visual acceptance pending. Accepted other inspectors preserved |
| F — controls/handoff | Compact contextual provider/voice/consent/composer hierarchy; permanent claims/manifest and source/package/lockfile version registered | No Universal Composer/global TAI/other future features; no full qualification by Cloud-Sol |

## Evidence and limitations

B/D archives retain original development failures, corrected fixtures/metadata, exact tested identities and clean checks. The final Hub check additionally preserves native follow-up/inspector actions and unchanged task/artifact/exception/financial records. Chromium uses isolated fixture storage, actual app components and blocked provider routes. Screenshots are realistic deterministic presentation evidence, never owner database or hardware/provider-live proof.

The previously accepted v6.8.4 UI, voice-discovery, Black point, microphone-feedback and mini observations remain historical/open until owner review of this candidate. Phase pacing/signal-boundary corrections do not claim complete Mac resolution. Financial Unknowns and frozen historical prices are not changed. Background Argon lifecycle remains gated; no full compatibility claim. No paid calls, provider-live tests, Mac access, new Hub execution, full grid, stable integration, tag or issue closure.

## Next action

Engineering source is frozen and targeted checks are complete with the provenance above. Candidate delivery uses the existing `writeCandidateArchive` route (not the official release gate): `LocAI-studio_v6.8.4.1.zip`, complete-history Git bundle, checksum manifest, source identity and report under `/workspace/artifacts/LocAI-v6.8.4.1/`. The final delivery receipt records the exact documentation HEAD, archive/tree equivalence and self-contained bundle verification. Then **STOP for [owner acceptance](../../V6_8_4_1_OWNER_SMOKE.md)**. Independent full qualification is a separately authorized Luna task after acceptance. Never reuse the previous baseline's qualification as this version's result.

## Browser comparisons and scope

Real Chromium / SwiftShader; local isolated fixture storage and blocked provider routes. [Before expanded collision](final-engineering/browser/before-expanded-light.png) versus [final 6.8.4.1 expanded preview](final-engineering/browser/expanded-1440-light-pinned.png). The desktop job toolbar ends y337 and expanded stage starts y344.8; at 1000px/pinned, y545.75 vs y554.17. All navigation tab hit tests passed. No z-index-only masking or global Mission Control viewport change.

[Compact collapsed artifact](final-engineering/browser/hub-collapsed-1440-light-pinned.png), [narrow wrapped controls](final-engineering/browser/hub-expanded-1000-dark-pinned.png), [narrow artifact scroll](final-engineering/browser/hub-expanded-preview-scroll-1000-dark-pinned.png), [Worker close](final-engineering/browser/worker-close-dark.png). Narrow center space remains constrained by the existing shell; artifact-local wrapping/scroll keeps controls and preview accessible. This does not resolve parked #3.

[Final-source browser receipt](final-engineering/browser/receipt.json): v6.8.4.1 desktop/actual artifact and Worker interaction checks, zero page errors/provider requests, unchanged task/artifact/exception/financial/evidence records. [Full responsive Hub receipt](final-engineering/browser/hub-receipt.json): desktop/narrow, light/dark, pin/unpin, frame retention and toolbar clearance; Worker red hit target 26×26 at panel offset 15/15, click/Escape restore focus. Tesseract bytes/contract/evidence are retained exported data; completed/accepted task state is explicitly reconstructed for presentation, never a claim to access the owner's database. Native action tests open real Files/Verification/Lineage and revision/chain sheets without creating/executing a job.

[Hub development archive](final-engineering/hub-development-evidence.tar.gz) preserves before/after images, harness revisions, early fixture/ref/portal failures and the passing native-DOM correction. An early browser init script applied sessionStorage to sandboxed frames; the harness was corrected to top-frame-only, not the production sandbox. These development artifacts do not qualify a release. [Checkpoint B comparisons](gate-b/README.md) and [Gemini/Argon screenshots](gate-d/README.md) retain their intermediate source/version identities. Their product paths are unchanged in the final candidate except the documented version/release-note identity.

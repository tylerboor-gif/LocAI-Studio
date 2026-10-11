# LocAI v6.8.3 — builder resume ledger

**On "resume":** run `bash /mnt/user-data/outputs/v6.8.3-build/resume.sh`, read this file only, continue at **NEXT**. Do not re-read seams already summarized below.

Baseline: v6.8.2.3 owner-accepted, zip sha256 `8346a927…` (matches plan). Deterministic baseline commit `58dcdd4` (tag baseline-v6.8.2.3), work branch `v6.8.3`.
Env notes: 1 CPU / 4 GB. `npm ci --ignore-scripts` (onnxruntime-node postinstall needs nuget.org, blocked). Run suites with `NODE_OPTIONS=--max-old-space-size=3072`.
Plan: ctx/LocAI_v6.8.3_Builder_Context/…BUILD_PLAN_2026-10-10.md (in /mnt/user-data/uploads context zip).

## Owner approvals (2026-10-10, second turn)
1. Layering APPROVED: TAI Companion (visual/conversation UI, reactions) · TAI Session Controller (conversation state, audio coordination, interruptions, adapter switching — reusable, NOT Test Lab code, for v6.9 Welcome) · TAI Adapters (Apple, Grok, fixture, future) · LocAI Authority (permissions, navigation, provider access, spend, execution) · Test Lab hosts only. Preserve v681.tai.contained_no_authority. Visual components talk via typed events + callbacks.
2. `live-session` suite APPROVED with performance: fast dev checks (`npm run test:suite live-session`), full release qualification runs the whole grid.
3. Composer tab removal + two test-assertion updates APPROVED.
4. Radial APPROVED + RESPONSIVE: pagination capacity derives from available space and a minimum usable hit target (44px), not a fixed count. 10 on desktop ≠ 10 on narrow.
Next check-in must include a checkpointed bundle.

## Architecture decisions (frozen)
- TAI containment test (`tests/mounted-ui/tai-companion.tsx` v681.tai.contained_no_authority): components/tai may import only react/three/taiModel/taiScene/testLab/events. v6.8.3 amends allowlist to add `../../utils/tai/sessionProtocol` (pure types/reducer) ONLY. Transports, composer navigation, Grok/Apple bridges live in src/utils/tai/* and src/utils/testLab/*, owned by TestLab page; TAI gets state + ReactNode slots.
- New permanent suite `live-session` (tests/live-session): session contract, voice adapters, xAI wire, Laya worker/adapter, Swift IPC framing.
- Radial: one radius per semantic level (L1 donut sectors, L2 single glyph ring, paginated only above ring capacity, L3 slot sectors outside). 10 xAI routes fit one ring (existing test expects 10 buttons).
- Composer tab removed from visible EXPERIMENTS; legacy `universal-composer` record read-preserved (no storage rewrite), shown read-only in TAI lifecycle. Default experiment = tai-companion.

## Gates
| Gate | Status | Commit |
|---|---|---|
| P0 baseline grid (pinned worktree) | DONE · typecheck 0 · build 0 (PostCSS warning present) · suites 916 PASS / 1 FAIL (502-same, pre-existing nondeterminism; see docs/qualification/v6.8.3/502-isolated) | 58dcdd4 |
| P0 CSS import surgical fix | DONE | 3c506a9 |
| P0 session contract + events + fixture adapter + tests + docs/V6_8_3_TAI_SESSION_CONTRACT.md | DONE · live-session 7/7 · typecheck 0 | 381acde |
| A Laya worker + launcher routes + adapter + audition refactor + Decision Lab UI | DONE · DETERMINISTIC PASS · owner-approved for continued dev · OWNER-LIVE Laya checkpoint compatibility PENDING (never claim it) | a2ed08c |
| B Swift helper + Apple bridge + Grok transport + billing | DONE · DETERMINISTIC PASS · owner-approved for continued dev · Swift compile + real Apple speech OWNER-LIVE PENDING (Step 0) · paid Grok PENDING | c95c0e8 (+ b221f45 basis labels) |
| C Composer → TAI + experiments migration | DONE · DETERMINISTIC PASS (tai-composer 5/5, test-lab 8/8, tai-companion 13/13, app-root 17/17, live-session 19/19) · build 0, PostCSS warning gone · OWNER VISUAL PENDING | 249ca9b |
| D Radial geometry/slots/glyphs | DONE · DETERMINISTIC PASS (radial-wheel 4/4, radial-slot-closure 1/1, test-lab 8/8, app-root 17/17, live-session 20/20) · build 0 · OWNER VISUAL PENDING · NO Gallery promotion | 0370706 |
| P3 qualification grid | todo | |
| P5 docs/version/release notes/package | todo | |

## P0 artifacts (don't re-read; summary)
src/utils/tai/: sessionProtocol.ts (pure TaiSessionV1 + reduceTaiSession + postureFor + transcriptLines), voiceAdapter.ts (TaiVoiceAdapter, TaiAdapterEvent = event minus epoch), audioCoordinator.ts, sessionController.ts (start(mode,{voiceId,consent}) / say / interrupt / stop / getSnapshot / subscribe / tickMeter; observe callback; natural barge-in on user.speech-started when playback held), fixtureAdapter.ts (simulateUtterance), testLabBridge.ts (testLabObserver()). events.ts gained voice.* + TaiVia. TaiCompanion.reactionForEvent handles voice.*.
Suite `live-session` registered; manifest 6.8.3 prepended in suites.ts (add each new test path to newRegressions).

## Owner notes (third turn)
- Return checkpoint bundles / final zip INLINE via present_files every check-in (owner cannot browse outputs).
- 502 isolated run documented in docs/qualification/v6.8.3/502-isolated/README.md; Hub untouched.
- Preserve the reusable Session Controller boundary (src/utils/tai/* free of React/Test Lab/navigation).
- No claim of real Laya checkpoint compatibility until owner Mac test. No paid Grok calls without owner approval.

## Gate A artifacts (summary)
scripts/locai-governor-worker.py (stdlib server, --self-test, LOCAI_WORKER_FAKE fixture runtime, prompt-keyed questions, schema self-check), scripts/locai-local-services.mjs (guardRequest, readBoundedJson, portAnswers, resolvePath, createGovernorService, createLocalServices{handle,use,shutdown}) wired in dev-local.mjs; src/utils/governor/{laya.ts,layaWorker.ts}; LAYA in protocol.ts; adapter.ts requiresApiKey; audition apiKey optional; store additive migration; components/GovernorLocalPanel.tsx (LayaReadinessCard, PairedComparison); DecisionLab "Compare" mode. Tests: tests/live-session/laya-governor.ts.

## Gate B artifacts (summary)
scripts/tai-speech/{TaiSpeechHelper.swift,Info.plist,build.sh,README.md,fixture-helper.mjs}; scripts/locai-tai-services.mjs (speech launch/command allowlist/NDJSON events/stop, mintSecret broker) mounted lazily inside createLocalServices (handle now takes res); src/utils/tai/{responder.ts,appleSpeechAdapter.ts (SpeechBridge, launcherSpeechBridge),xaiRealtimeProtocol.ts (XAI_SERVER_EVENTS matrix, sessionUpdate, pcm16 codecs, proportionalHeard),xaiRealtimeAdapter.ts (launcherSecretMinter, injected socket/audio, compat counters, no auto-reconnect),browserAudio.ts}; servicePricing xai.voice.speech_to_speech $0.08/session-minute. Reducer: late permission grant never regresses; TaiHeardBasis + stopLatencyMs. Tests: tests/live-session/{apple-bridge,xai-realtime}.ts.

## Owner notes (fourth turn)
- Gate B approved. Native Swift compile + real Apple speech stay OWNER-LIVE PENDING; Mac compile smoke prioritized = docs/V6_8_3_OWNER_SMOKE.md Step 0 (ask owner to run it at this check-in).
- Heard-text basis labels: synthesizer-reported-range (Apple), played-to-completion / proportional-estimate (Grok), text-shown. Never "exact audible".
- 502 closed as documented; do not touch Hub.

## Gate C artifacts (summary)
utils/testLab/experiments.ts (EXPERIMENTS=[tai-companion, radial-send-to], LEGACY_EXPERIMENTS universal-composer, KNOWN_IDS decode, legacyComposerRecord); utils/testLab/useLabComposer.ts; components/LabComposer.tsx (LabComposer, LabComposerHelp); components/tai/TaiConversation.tsx (transports, consent, transcript, Tools, onProbe); TaiCompanion `conversation` prop (renderer controls behind Tools, dock live indicator + Stop, closed -> stop); utils/tai/host.ts (createTaiController), utils/tai/voicePrefs.ts; pages/TestLab.tsx host (probe on pick only; stop on inactive/unmount/archived); App passes xaiApiKey; styles/56-v683-tai.css. Owner-approved test amendments: tai-companion allowlist + default experiment; test-lab plan ids; app-root Test Lab nav count.

## Owner notes (fifth turn)
- Gate C approved. Owner Mac preflight 0.1: Swift helper compiled, signed, initialized on macOS 26.5.2 (`ready for commands`). Sendable/concurrency warnings → SW-01 (docs/V6_8_3_ISSUE_STATUS.md). Integrated Apple speech + Laya self-test PENDING owner report — keep both owner-live pending.
- Delivered: helper build-once cache (source stamp; auto-rebuild only when sources change, on owner-started Apple session; `npm run tai:speech:build`).
- STOP before qualification (P3) until owner says go.

## Gate D artifacts (summary)
RadialSendTo.tsx: radialLayout (pure; RADIAL_TARGET 44 / GAP 8; capacity from ring circumference; pages; fits→list), polar, sourceSlotsFor(page, eligibleModels) incl. Veo subject only for ref-capable models, destinationHandler, routeGlyph, existingVeoAdapter eligibility via validateVeo; SVG donut sectors + positioned 44px targets; pager ‹ › + page status; slot sectors + slot buttons at slotRadius; receipt.handler/slotId. styles: 56-v683.css (renamed from 56-v683-tai.css) wheel rules; 55 rejected slot-card rules removed. Tests: tests/mounted-ui/radial-wheel.tsx (4); amended test-lab two-arc assertion → single ring, slot label read from tooltip span.

## NEXT (await owner go-ahead)
P3 qualification: from a clean tree run grid.sh candidate (typecheck, all 17 permanent suites, build) with NODE_OPTIONS=--max-old-space-size=3072; record receipts under docs/qualification/v6.8.3/; compare to baseline (916/1, 502 nondeterminism documented). Then P5: version 6.8.3 bump (package.json, check-version, in-app release notes), BUILD_STATE.md, CHANGELOG, owner smoke doc completion, deferred register carried forward unabridged, protocol notes, final ZIP + full bundle, present inline.

## Cloud continuation 2026-10-10

Owner authorized finishing qualification/package in this turn. Private /mnt/user-data helpers are unavailable and are not dependencies. Restored clean Gate D/baseline history. LY-01/VO-01/SE-01 corrected; final version 6.8.3. Next is recorded in final-report.md; original historical receipts above are preserved. Native/live/visual statuses remain owner pending and the longer full Oct 10 plan was unavailable.

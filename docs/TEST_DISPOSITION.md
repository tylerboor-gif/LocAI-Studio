# Test disposition table (v6.8.6.4 Gate 2)

**Status: DRAFT, waiting for Ty at Owner Stop A.** Nothing is deleted, rewritten or re-suited until Ty approves this table. Gate 3 then carries it out.

This table sorts every test file in the 17 permanent suites (395 files, the same set the v6.8.6.3 full grid ran) into one of four groups:

| Group | Meaning | Count |
|---|---|---|
| **Core** | Protects a promise in `docs/HOUSE_RULES.md` or a feature Ty uses today. Stays and always runs. | 360 |
| **Rewrite** | Core, but failing because a selector, fixture or wording changed. Update it to the current UI. | 12 |
| **Hold** (Investigate / Hold) | Unclear whether the test or the code is right, or it guards a protected invariant and is failing, or it needs a yes/no from Ty. Stays in the tree and runs in the milestone lane. Gate 3 lists it in one tracking issue. Not deleted in this build, and not release-blocking while held. | 12 |
| **Delete** | Checks old paperwork, an old version's layout, or a retired claim. Gate 3 removes it from the tree; git history keeps it. | 11 |

## How to approve (Ty)

- **Approve as a whole:** say "Table approved." The 11 Delete rows are then authorized. None of them is a protected-invariant row.
- **Change rows:** for any row, write "keep" or "hold"; no reason needed.
- **Protected rows:** a row tagged with an invariant (Security, Financial, Privacy, Governor) can only be deleted if Ty writes a note on that row himself. Approving the whole table doesn't cover it.
- **Answer the two questions** below. They decide 9 of the Hold rows.

## Questions for Ty

1. **Do you still use LocAI's own Test Bench, Build From Plan, or Self-Build?** (Builds now go through Claude Code, the GitHub workflows and the probe kit.) If not, the 7 rows marked "Question 1" move to Delete. If yes, they move to Core.
2. **Does Decision Lab's local Laya Governor still matter to you?** Laya was retired from active use in v6.8.3.3; the plumbing was kept. If not, the 2 rows marked "Question 2" move to Delete.

## The 20 v6.8.6.3 full-grid failures

Gate H independent grid, [run 42295435120](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42295435120), source `813a27e`: 395 executed, 375 pass, 20 fail. Each failure was re-run on Linux at `85c5dec` (same tests, same failures) and looked at individually; the network-call causes were confirmed by logging the calls.

| File | Kind of failure | Group | Invariant |
|---|---|---|---|
| `bench-integrity/owner-plan-authority.ts` | Paperwork | **Delete** | — |
| `bench-integrity/plan-intent.ts` | Paperwork | **Delete** | — |
| `bench-integrity/v6842-engineering-handoff.ts` | Paperwork | **Delete** | — |
| `bench-integrity/v6842-r1-engineering-handoff.ts` | Paperwork | **Delete** | — |
| `live-session/tai-persona-registry.tsx` | Scan-scope drift | **Rewrite** | — |
| `live-session/v6834-behavior-runtime.tsx` | Actual regression (probable) | **Hold** | Governor |
| `live-session/v6862-closeout.ts` | Paperwork | **Delete** | — |
| `mounted-ui/app-root.tsx` | Fixture drift | **Rewrite** | Financial |
| `mounted-ui/native-capabilities-lab.tsx` | Fixture drift | **Rewrite** | Governor |
| `mounted-ui/tai-companion.tsx` | Enduring contract, allowlist drift | **Rewrite** | Security |
| `mounted-ui/tai-composer.tsx` | Fixture drift | **Rewrite** | Financial |
| `mounted-ui/tai-rail-legibility.tsx` | Fixture drift | **Rewrite** | Financial |
| `mounted-ui/tai-vision-evidence.tsx` | Unclear: selector drift or lifecycle change | **Hold** | Privacy |
| `mounted-ui/tai-vision-turn-evidence.tsx` | Unclear: selector drift or lifecycle change | **Hold** | Privacy |
| `mounted-ui/taui-stage.tsx` | Wording drift | **Rewrite** | Financial |
| `mounted-ui/test-lab.tsx` | Fixture drift | **Rewrite** | Financial |
| `mounted-ui/v6853-tai-host-lifecycle.tsx` | Contract wording vs. new by-design behavior | **Rewrite** | Privacy |
| `mounted-ui/v686-deliberating.tsx` | Fixture drift | **Rewrite** | Governor |
| `mounted-ui/v6861-scribe-ui.tsx` | Fixture drift | **Rewrite** | Governor |
| `mounted-ui/v6861-voice-studio.tsx` | Wording drift | **Rewrite** | — |

**What the failures share.** Five mounted-UI failures (app-root, tai-composer, tai-rail-legibility, test-lab, v6853-tai-host-lifecycle) have one cause, and it may also be behind the two held vision tests. v6.8.6.3 made the always-mounted TAI host poll the local launcher (`/launcher/tai/triggers`, `/launcher/tai/remote/inbox`, `/launcher/tai/remote/stop`) and stop the triggers runner on unmount. Older fixtures count every network call, or every non-GET, as "something was sent". These calls are loopback reads by design, not provider egress, so the rewrite is to answer them in the fixture and keep counting provider calls at zero.

**The one probable real regression.** `live-session/v6834-behavior-runtime.tsx`: since `52b4415`, the orb's "speaking" state follows the reply's delivery, and a barge-in that has only been *detected* already sets the delivery to `interrupted`. The orb therefore claims TAI stopped talking before the audio stopped. That breaks "Pause and Stop really stop" and "requested is not done" in the honest-display direction, so it is held, not rewritten. The likely fix is in `src/utils/tai/sessionProtocol.ts` or `taiRuntimeVisual`, not in the test.

**One small copy bug found on the way.** The Apple voice pill's accessible label reads "Voice voice: Voice unavailable" (`mounted-ui/taui-stage.tsx` run). This is noted for Gate 5.

## Rules this table follows

- Every row has a one-line reason. Rows that guard a protected invariant name it.
- **Protected invariants** (Security, Financial, Privacy, Governor; see the plan's Gate 2) appear only as Core, Rewrite or Hold. No protected row is in Delete.
- **Invariant tags lean inclusive.** They were assigned from each file's claim IDs, header and source references (for example "spend", "consent", "egress", "credential"), then reviewed for the 20 failures and every non-Core row. Over-tagging a Core row costs nothing. It only matters if someone later wants to delete it, and then it forces a per-row note from Ty.
- **The only protection for a house rule is never deleted.** None of the 11 Delete rows protects a house rule: they read documents or check that an old build's temporary smoke panel was removed.
- **Core is conservative.** A passing test that mounts or runs production code stays Core, even when its name carries an old version number: it describes today's UI. Layout tests that break when Gate 5 converts a page are rewritten or deleted then, under rule 7.
- **Two Core rows change in Gate 3:** `bench-integrity/permanent-suites.ts` and `bench-integrity/full-release-execution.ts` describe the release manifest that Gate 3 changes. Update them in the same commit.

## Full table

Reasons starting "Protects:" are taken from the test's own header or claim IDs.

### artifact-contracts (13 files: 13 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `causal-repair.ts` | Core | Security, Financial | Protects: repair the cause, not the symptom. |
| `deliverables.ts` | Core | Security, Governor | Protects: generalized deliverable contract, through the real scheduler. |
| `execution-binary-roundtrip.ts` | Core | Governor | Protects: document byte roundtrip. |
| `owner-exception-eligibility.tsx` | Core | Governor | Protects: t mv1fog38 0; t repair mv1fy2zm hlq; t repair mv1g1j6j e49. |
| `owner-verification-exceptions.ts` | Core | Governor | Protects: native verification requires no hosted authority; root titles ceiling attention; qualified owner completion preserves raw failures. |
| `repair-bookkeeping.ts` | Core | Governor | Protects: repair artifact bookkeeping. |
| `sim-not-run-fails-the-file.ts` | Core | Governor | Protects "NOT RUN is never a PASS" for Swift simulations. |
| `stabilization-baseline.ts` | Core | — | Protects current behavior of stabilization-baseline.ts. |
| `tablature-handoff.ts` | Core | Governor | Protects: tablature smoke closure, deterministic (§12.7). |
| `tablature-obligations.ts` | Core | — | Protects: analysis obligations ≠ deliverable obligations. |
| `v6821-canary-closeout.ts` | Core | Financial, Privacy, Governor | Protects: regression built from the owner's real Hosted Shell canary (tests/fixtures/v682-hosted-shell-canary.ts). |
| `verification-evidence-compat.tsx` | Core | Governor | Protects: PASS / FAIL / UNVERIFIED / INVALID / NOT RUN over EXISTING job records, without mutating history and without inferring success from task completion. |
| `verification-truth.ts` | Core | Security, Governor | Protects: typed preapproval; original and repaired file contract; real observer mismatch and invalid. |

### artifact-runtime (9 files: 9 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `acceptance-condition-wait.ts` | Core | — | Protects: bounded condition-based assertion waits in host acceptance scripts (HX-502 root cause: fixed sleep). |
| `blind-acceptance.ts` | Core | Governor | Protects: generic observer rejects self asserted success; freeze and bounds; exact contract and revision reuse. |
| `capability-substrate.ts` | Core | Security, Privacy | Protects: Artifact Runtime II substrate: an explicit capability space (enabled / host-mediated (v6.6.6.8) / reserved / unknown), structured denials, a…. |
| `package-export.ts` | Core | — | Protects: pinned bytes and safe metadata. |
| `runtime-ii-host.ts` | Core | Security, Financial, Governor | Protects: v6.6.6.8 AR2-01…07 + addendum §4/§5/§8 — the Runtime II host bridge, driven through the REAL guest shim over a REAL MessageChannel (tests/support/…. |
| `runtime-ii-live-wiring.tsx` | Core | Security, Financial | Protects: production wiring: the mounted permission card shows what leaves the machine / scope / estimate state / effective ceiling; the owner's answer…. |
| `runtime-ii-reissue.ts` | Core | Security, Governor | Protects: Workstream A: the Chess smoke's crash seam. |
| `viewer-stage.tsx` | Core | — | Protects: artifact viewer: Expand fills the workspace, one scroll owner, boot gate, persistent mount, honest lifecycle receipts. |
| `website-preview.tsx` | Core | Security | Protects: Artifact Runtime II website preview (§17.5), on Slice 0. |

### bench-integrity (19 files: 6 core, 0 rewrite, 5 hold, 8 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `amended-authoring-claims.ts` | **Delete** | — | Paperwork: grades the frozen v6.7.9.1 amended plan's 59 claims. Historical contract text, not product behavior. |
| `build-contract.ts` | **Hold** | — | Question 1: LocAI's own Test Bench release contracts (plan + addendum). Keep only if Ty still runs builds through LocAI's Bench. |
| `candidate-download.tsx` | **Hold** | — | Question 1: Build From Plan "Download candidate ZIP". Keep only if Ty still uses Build From Plan. |
| `evidence-integrity.ts` | Core | Governor | Protects the evidence harness: source-text checks are downgraded and never count as behavior. |
| `full-release-execution.ts` | Core | — | Protects "a release run executes every suite it names; empty suites are UNQUALIFIED". Gate 3 changes which suites block a release; update in the same commit. |
| `owner-plan-authority.ts` ✗ | **Delete** | — | Paperwork (named in the plan): checks old build-plan and BUILD_STATE wording. Reads documents, not behavior. |
| `package-hygiene.ts` | Core | Privacy | Protects the release package: no local state or secrets in the archive, fingerprint matches. |
| `permanent-suites.ts` | Core | — | Protects the suite registry (permanent suites, no version piles). Gate 3 edits `suites.ts`; update this test in the same commit. |
| `plan-intent.ts` ✗ | **Delete** | — | Paperwork (named in the plan): cross-checks claim IDs against historical v6.7.x plans and changelogs. Note: passes locally on this clone but failed in the Gate H grid. |
| `qualification-efficiency.ts` | Core | Governor | Protects the test runner itself: never claims a pass it did not observe (house rule 4 applied to tests). |
| `reissue-flow.ts` | **Hold** | — | Question 1: same-version corrective reissue through the Bench CLIs (bench-run + release-package). |
| `self-build-manifest.tsx` | **Hold** | — | Question 1: Self-Build Markdown contract vs. structured manifest drift. |
| `v681-claim-traceability.ts` | **Delete** | — | Paperwork: v6.8.1 plan-ID to test-ID traceability over committed claim-delta documents. |
| `v6821-claim-traceability.ts` | **Delete** | — | Paperwork: v6.8.2.1 plan/delta/BUILD_STATE wording traceability. |
| `v684-engineering-handoff.ts` | **Delete** | — | Paperwork: v6.8.4 handoff manifest and owner-deferral wording. |
| `v6842-engineering-handoff.ts` ✗ | **Delete** | — | Paperwork (named in the plan): v6.8.4.2 handoff receipts; fails because `git show` of an old commit is absent from the clone. |
| `v6842-evidence-packaging.ts` | **Hold** | — | Question 1: engineering evidence packaging (engineering-package.py), used by the old handoff process. |
| `v6842-r1-engineering-handoff.ts` ✗ | **Delete** | — | Paperwork (named in the plan): v6.8.4.2 R1 handoff receipts; same `git show` failure. |
| `v6843-evidence-hygiene.ts` | Core | Privacy | Protects house rule 8: new run output goes outside the tree; history stays byte-identical. |

### benchmark-canaries (6 files: 6 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `behold-svg.ts` | Core | Governor | Protects: `$0` canary: behold · seven-beat SVG, plus the canonical benchmark contract's own guarantees (planned benchmarks are not runnable; the provenance…. |
| `chess-owner-path.ts` | Core | Security, Governor | Protects: the OWNER-PATH canary (distinct from the Runtime-II API canary): real controls, real DOM submit event, the production document composition +…. |
| `chess-vs-grok.ts` | Core | — | Protects: v6.6.6.8 AR2-08 + addendum §6/§7/§8 — Chess vs Grok. |
| `runtime-verifier-truth.tsx` | Core | Security, Governor | Protects: used capability closure; production runner success path; self test truth never collapses. |
| `tablature.ts` | Core | Privacy | Protects: `$0` canary: Tablature benchmark plumbing. |
| `website.tsx` | Core | Governor | Protects: `$0` canary: Tiny stateful website benchmark. |

### exact-models (5 files: 5 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `frontier-contracts.ts` | Core | — | Protects: first-class exact contracts for the four frontier models. |
| `gemini-capability-authority.tsx` | Core | Security, Governor | Protects: matrix matches official table; unknown and alias get no control; alias never inherits neighbour rules. |
| `gemini-profile-authority.ts` | Core | Financial | Protects: audio worker reads profile authority; curated facts survive catalog seeding; pricing is the exact resolver. |
| `model-census.ts` | Core | — | Protects: every model resolves; fallthrough is unknown; representative truth. |
| `sonnet-5-5-contract.ts` | Core | Financial | Protects: exact contract facts; family rules never override an exact contract; no borrowed prices. |

### hub-execution (16 files: 16 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `502-complete-job.tsx` | Core | — | Protects a complete Hub job end to end. Listed as KNOWN_NONDETERMINISTIC (HX-502); always executed, never reused. |
| `composed-recovery.tsx` | Core | Security, Governor | Protects: no post approval crew expansion; owner stop never resumes; execution mismatch typed not transport. |
| `durable-ownership.ts` | Core | Security | Protects: atomic epoch fencing. |
| `gate-b-lifecycle.tsx` | Core | Governor | Protects: Hub lifecycle and research handoff (HU-15, HU-16, C-03, C-04, NM-04). |
| `hosted-shell-export.tsx` | Core | Financial, Governor | Protects: OpenAI Hosted Shell: build scratch is not the artifact. |
| `job-level-live.tsx` | Core | Governor | Protects: job-level provider calls are LIVE activity; Stop appears only while something genuinely cancellable is active. |
| `output-coverage.tsx` | Core | Security, Financial, Governor | Protects: native admission preserves approved requirement; mounted coverage uses dispatch eligibility; truncated never complete. |
| `owner-revision-reconciliation.tsx` | Core | Governor | Protects: P0 OWNER-FLOW RELEASE GATE: the failed Tesseract owner smoke, reproduced through the production planner ingestion → semantic execution-intent…. |
| `parallel-attempts.tsx` | Core | Security, Financial, Privacy, Governor | Protects: parallel execution truth, through the REAL scheduler. |
| `recovery-bounds.ts` | Core | Security, Governor | Protects: recovery durable history and preflight parity; retry hint bounded. |
| `retained-handoff.tsx` | Core | — | Protects: retained contracts, proven on the real mounted Hub. |
| `structured-protocol-boundary.tsx` | Core | Security, Financial, Governor | Protects: Hub structured-protocol boundary, host-owned verifier identity, one bounded repair per stage, repair spend as its own canonical economic requests,…. |
| `typed-estimates.tsx` | Core | Financial | Protects: the Hub's typed, evidence-backed estimate. |
| `v6821-contained-large-build.ts` | Core | Security | Protects: permissioned contained vite alternative. |
| `v6821-contained-profile.ts` | Core | Security | Protects: full locai offline contained profile. |
| `v6842-cold-hydration.ts` | Core | Financial | Protects: cold wallet readiness then noop notifications; stale async samples do not cross epochs. |

### live-session (92 files: 85 core, 1 rewrite, 3 hold, 3 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `apple-bridge.ts` | Core | Security | Protects: Apple local speech path, end to end over REAL loopback HTTP to the launcher's guarded /tai/speech/* routes and a real child helper process (the…. |
| `apple-interruption-boundary.ts` | Core | Governor | Protects: discovery independent of capture not malformed empty; provisional vs confirmed interruption and heard truth. |
| `grok-broker-taxonomy.ts` | Core | Security, Financial | Protects: Grok credential path keeps launcher / broker / transport / upstream / malformed failures distinct. |
| `launcher-resilience.ts` | Core | Security, Governor | Protects: a broken speech pipe must never kill the shared launcher. |
| `laya-governor.ts` | **Hold** | — | Question 2: the local Laya Governor (retired from active use in v6.8.3.3, plumbing kept). Keep only if Decision Lab's Laya path still matters. |
| `laya-result-truth.tsx` | **Hold** | — | Question 2: Laya result truth in Decision Lab (retired model). |
| `local-model-retirement.tsx` | Core | — | Protects: GOV-03 (#14): Laya and Llama retired from active use WITHOUT removing the generic local plumbing. |
| `session-contract.ts` | Core | Security, Financial, Privacy, Governor | Protects: TAI session contract. |
| `tai-acceptance-loop-b.ts` | Core | Privacy, Governor | Protects: the Acceptance checks the owner runs after M3–M5: Apple model (readiness, typed decision, streamed answer, cancel), telemetry (last record has…. |
| `tai-ambient.ts` | Core | Security, Governor | Protects: ambient listening and Always on, end to end against the fixture LocAI Voice twin and the real launcher routes: ambient capture needs the owner's…. |
| `tai-apple-brain.ts` | Core | Governor | Protects: Apple Intelligence as a brain, against the fixture broker through the real launcher routes. |
| `tai-apple-governor.ts` | Core | — | Protects: Apple's on-device model as a Governor candidate (fixture LocAI Senses through the real launcher routes), Governor preferences for the first pass,…. |
| `tai-ended-by.ts` | Core | Privacy, Governor | Protects: a reply cut off by ending the session is never presented as a barge-in. |
| `tai-look-intents.ts` | Core | — | Protects: conversational vision. |
| `tai-memory.ts` | Core | Financial, Privacy, Governor | Protects: TAI's memory out of the browser, end to end: launcher routes and node:sqlite store, apple-nl embeddings through the fixture LocAI Senses under the…. |
| `tai-model-config-wire.ts` | Core | Governor | Protects: model-card settings reach the exact wire, and receipts record what was actually used. |
| `tai-native-broker.ts` | Core | Governor | Protects: native broker protocol conformance and supervision, against the fixture broker (no Mac). |
| `tai-native-build-stall.ts` | Core | Security, Privacy | Protects: stall monitor from synthetic performance entries, acceptance report privacy, the native build script against a fake toolchain (signing choice,…. |
| `tai-native-launcher.ts` | Core | Governor | Protects: launcher routes for the native broker over real loopback HTTP, the Voice.app speech path behind the unchanged /tai/speech/* API, the browser…. |
| `tai-perf.ts` | Core | Privacy | Protects: speed pass: end-to-end turns per local option through the real session controller, speech adapter, launcher speech routes (LocAI Voice twin) and…. |
| `tai-persona-registry.tsx` ✗ | **Rewrite** | — | Scan-scope drift: "every model-facing instruction is registered" now also scans a qualification fixture (`scripts/qualification/fixtures/v6863-test-lab-acceptance.tsx`). Exclude test fixtures from the scan; the registry promise stays. |
| `tai-qwen-vision.ts` | Core | Governor | Protects: one owner-approved image reaches the local Qwen worker, and text turns are unchanged. |
| `tai-senses.ts` | Core | Security, Governor | Protects: TAI's native senses against the fixture twins, through the real launcher routes and consent ledger. |
| `tai-spotlight-conductor.ts` | Core | Privacy, Governor | Protects: Spotlight file search as one more app-directed qwenConductor route. |
| `tai-telemetry-router.tsx` | Core | Privacy, Governor | Protects: telemetry (store, batching, one record per turn in every mode, export/clear, fingerprint), typed routing (fast lane, fresh information, keyword…. |
| `tai-voice-bargein.ts` | Core | Security, Governor | Protects: natural barge-in correction. |
| `tai-voice-tuning.ts` | Core | Security | Protects: TAI Tuning through the real launcher routes and the LocAI Voice twin. |
| `tai-voice-yield.ts` | Core | Privacy, Governor | Protects: conversational interruption for the LOCAL voice options. |
| `v6834-behavior-runtime.tsx` ✗ | **Hold** | Governor | Probable real regression: after `52b4415`, a barge-in that is only *detected* already marks the reply `interrupted`, so the orb stops showing "speaking" before playback has actually ended. The test (intent alone is not an audible stop) is likely right and the code wrong. Guards Stop truth. |
| `v684-gemini-live.ts` | Core | Security, Financial, Privacy, Governor | Protects: exact protocol rates pcm and unknown; real guarded launcher profile token boundary; controller transcripts playback interruption resume no fallback. |
| `v684-local-text.ts` | Core | — | Protects: text intelligence independent of native voice. |
| `v684-qwen-conversation.ts` | Core | Governor | Protects: Real shared controller/Apple adapter/helper IPC, with explicit Qwen wire and audio fixtures. |
| `v684-qwen-governor-tools.ts` | Core | Security, Governor | Protects: schema advisory authority; full choices shared runtime and store; weather scope free terms bounds and no fallback. |
| `v684-qwen-runtime.ts` | Core | Security, Privacy, Governor | Protects: guarded owned launch; warm stream and limits; busy cancel restart. |
| `v684-r1-lifecycle.ts` | Core | Security, Financial | Protects: terminal identity restart and late helper; apple voice identity connect snapshot reload invalid; resumption profile revision expiry. |
| `v6841-r3-gemini-start-freeze.ts` | Core | Financial, Governor | Protects: Gemini Live Start/Stop freeze root cause. |
| `v6853-direct-look.ts` | Core | Security, Privacy, Governor | Protects: conversational vision graduation. |
| `v6853-look-choice-recovery.ts` | Core | Privacy, Governor | Protects: owner-Mac smoke regression: "What am I holding?" → "Which camera?" → Apple Speech heard "60" → TAI drifted into a model reply and the original…. |
| `v6853-personality.ts` | Core | Security, Financial | Protects: one TAI, four communication styles. |
| `v6853-reissue-truth.ts` | Core | Privacy, Governor | Protects: truthful states around the owner-Mac findings: a look refused because the worker was still busy (after the bounded wait) is "failed" with an…. |
| `v6853-screen-geometry.ts` | Core | Security | Protects: screen-look geometry. |
| `v6853-speech-turn-integrity.ts` | Core | Financial, Governor | Protects: speech turn integrity and the Qwen request lifecycle, browser side. |
| `v6854-ambient-continuation.ts` | Core | Governor | Protects: Apple adapter + real session controller; scripted native events, real consent client; no microphone or acoustic claim. |
| `v686-closeout.ts` | **Delete** | — | Paperwork: v6.8.6's temporary smoke panel removed and its evidence docs kept. |
| `v686-cloud-lanes.ts` | Core | Financial, Governor | Protects: Apple Cloud and MacGPT on TAI's existing router. |
| `v686-iphone-senses.ts` | Core | — | Protects: iPhone-assisted senses. |
| `v686-macos27-readiness.ts` | Core | — | Protects: macOS 27 readiness, inert on 26.5.2. |
| `v686-mic.ts` | Core | Governor | Protects: TAI's microphone picker and echo-cancellation test. |
| `v686-owner-shortcuts.ts` | Core | Governor | Protects: the owner's shortcuts. |
| `v686-shortcuts-boundary.ts` | Core | Security | Protects: Shortcuts and the cloud lanes are TAI-only. |
| `v686-shortcuts.ts` | Core | Privacy, Governor | Protects: TAI's Shortcuts runner. |
| `v6861-closeout.ts` | **Delete** | — | Paperwork: v6.8.6.1's temporary smoke panel removed and its evidence docs kept. |
| `v6861-dev-startup.ts` | Core | — | Protects: npm run dev → dev-local → createLocalServices → native.build; simulated Mac compiler, real HTTP/Vite. |
| `v6861-managed-setup.ts` | Core | Governor | Protects: consent integrity retry persistence; pinned manifest and native orchestration. |
| `v6861-minutes-delivery.ts` | Core | Security | Protects: delivery through the real launcher and the fixture LocAI Senses Shortcuts twin (fixture `shortcuts` command, not Apple's). |
| `v6861-minutes-pipeline.ts` | Core | Financial, Privacy | Protects: the minutes pipeline with fixture brains (not models): rolling notes on the transcript clock, Apple-first with Qwen fallback, a failed interval…. |
| `v6861-scribe-capture.ts` | Core | Governor | Protects: scribe sim; segments no turns stop phrase; tail throttle gap cancel. |
| `v6861-scribe-session.ts` | Core | Privacy, Governor | Protects: the scribe session end to end, through the real launcher, the fixture LocAI Voice twin, the production appleSpeechAdapter + TaiSessionController…. |
| `v6861-tts-cache-resolution.ts` | Core | — | Protects: real Node/Python filesystem resolvers and Python ensure/HTTP; fake MLX loader/audio, no Mac acceptance. |
| `v6861-tts-discovery.ts` | Core | — | Protects: monotonic provenance; roster and installed persistence. |
| `v6861-tts-host.ts` | Core | Privacy, Governor | Protects: worker http; models consent download; voices design preview idle. |
| `v6861-tts-playback.ts` | Core | Governor | Protects: swift playback; build sources; bounds and engines. |
| `v6861-tts-preview-path.ts` | Core | Governor | Protects: unknown discovery attempts worker; long sentence chunked under args cap. |
| `v6861-tts-runtime.ts` | Core | — | Protects: cache without python. |
| `v6862-apple-tools.ts` | Core | Governor | Protects: Apple-model tool calling, read-only. |
| `v6862-capability-contract.ts` | Core | Financial, Governor | Protects: TaiCapability contract v1 and the resolver. |
| `v6862-closeout.ts` ✗ | **Delete** | — | Paperwork: checks that v6.8.6.2's temporary smoke panel is gone and its evidence docs kept. Fails only because later tests mention the words "smoke panel". Not a promise TAI makes. |
| `v6862-dispatch.ts` | Core | Financial, Privacy, Governor | Protects: the one governed dispatcher. |
| `v6862-gate-s-r1.ts` | Core | Governor | Protects: v6.8.6.2 Gate S Round 1 corrections (owner Mac results of 9650647): calendar dates and reads (CAL-02), safe calendar create/undo with cleanup…. |
| `v6862-gate-s-r2.ts` | Core | Privacy, Governor | Protects: v6.8.6.2 Gate S Round 2 corrections (owner Mac results of 8941602): date grounding for every brain and every calendar line, Apple's held calendar…. |
| `v6862-gate-s-r3.ts` | Core | Security, Privacy, Governor | Protects: v6.8.6.2 Gate S Round 3 corrections (owner Mac results of f31b105): Notes verification matches title and body as Apple Notes keeps them (CORR-01);…. |
| `v6862-gate-s-r4.ts` | Core | Privacy, Governor | Protects: v6.8.6.2 Gate S Round 4 final correction FINAL-01 (owner Mac results of 9fea995): verified-memory recall carries LocAI's own action provenance…. |
| `v6862-persona-truth.ts` | Core | Security, Privacy, Governor | Protects: the persona truth fix. |
| `v6862-tool-cards.tsx` | Core | Financial, Governor | Protects: card persistence and rename; policy mapping; unknown as send and legacy unchanged. |
| `v6862-verification.ts` | Core | Governor | Protects: verification decides outcomes, not models. |
| `v6863-ask-tai.ts` | Core | Security, Governor | Protects: the Ask TAI endpoint for the owner's iPhone Shortcut, against the REAL launcher process (scripts/dev-local.mjs, launcher only, test ports) with…. |
| `v6863-corrective-authority.ts` | Core | Security, Governor | Protects: Bounded Stage 3 corrective: real durable store + dispatcher, fake capability side effects, no owner credentials. |
| `v6863-corrective-delivery.ts` | Core | Governor | Protects: reminder leads and interrupted stays pending; brief only explicit or greeting and consumed once; notification requested is not os visible. |
| `v6863-corrective-scheduling.ts` | Core | Governor | Protects: strict skip after five minute launcher outage; strict skip window absent launcher alive; disconnected window long poll cannot claim due work. |
| `v6863-f0-actions.ts` | Core | Security, Privacy, Governor | Protects: action authority: the D.5 remote calendar path, origin isolation, and action truthfulness. |
| `v6863-hardening.ts` | Core | Privacy, Governor | Protects: the audit's hardening and the configure effect class. |
| `v6863-latency.ts` | Core | — | Protects: everyday latency, measured where it can be on Linux: the deterministic fast path skips the router model (owner pins still win), the hybrid's Apple…. |
| `v6863-qwen-cancel.ts` | Core | Governor | Protects: Qwen cancellation hardening. |
| `v6863-r2-corrections.tsx` | Core | Security, Privacy | Protects: the corrective reissue's regressions (CORR-01…07), each through production code: CORR-01 held Qwen speech → a terminal text-only reply, through…. |
| `v6863-r3-corrections.tsx` | Core | Privacy, Governor | Protects: the corrective reissue's regressions, each through production code: VOICE-01 every synthesis job keeps a bounded receipt (held, cancelled and…. |
| `v6863-reads.ts` | Core | Governor | Protects: standing read consents (OWNER-PREF-01 / D-26), host-first reads (§4.2) and the reply date guard (audit A05, KNOWN-DATE-01). |
| `v6863-remote-tai.ts` | Core | Security, Governor | Protects: Remote TAI, against the REAL launcher process (scripts/dev-local.mjs, launcher only, test ports) with its real Remote TAI listener, the real relay…. |
| `v6863-triggers.ts` | Core | Financial, Privacy, Governor | Protects: triggers and the morning brief. |
| `v6863-tts-scheduling.ts` | Core | Governor | Protects: Qwen3-TTS scheduling, cancellation and queue recovery, from the owner's real-Mac receipts (tts-2..tts-5 held behind a slow first sentence; tts-8…. |
| `v6863-u-corrections.tsx` | Core | Privacy, Governor | Protects: voice binding and truthful voice receipts (U.1), Stop reply vs End session and the microphone label (U.3), the remote-origin presence that drives…. |
| `v6863-voice.ts` | Core | — | Protects: TAI's voice: the saved-voice report, warm start, never switching voices inside a reply, the speed slider and sentence gaps. |
| `xai-realtime.ts` | Core | Security | Protects: Grok voice wire contract with a scripted socket and fake audio. |

### model-discovery (9 files: 9 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `batch-integration.tsx` | Core | Financial, Governor | Protects: batch model integration. |
| `discovery-qualification.tsx` | Core | — | Protects: raw discovery before curation, the new-model indicator, and the portable qualification packet. |
| `lifecycle-registry.tsx` | Core | Privacy | Protects: lifecycle registry, tombstones, non-chat discovery, and the "74 new models" migration. |
| `qualification-drafts.tsx` | Core | Financial, Governor | Protects: exact haiku unknowns no integration; every surface editable durable draft no auto use; draft storage failure is explicit. |
| `research-findings.tsx` | Core | — | Protects: structured proposals not authority; ambiguous and wrong target unresolved; real inspector findings first raw collapsed. |
| `research-target-hub.tsx` | Core | Security, Governor | Protects: hub real composer seed and durable input no run; pending hub seed refused without replacement. |
| `research-target-turns.tsx` | Core | — | Protects: interact normal send conflict and snapshot; projects real send reload; roundtable distinct seats and reload. |
| `supported-catalog-reconciliation.ts` | Core | — | Protects: exact roster. |
| `v67-discovery-truth.tsx` | Core | Financial, Privacy | Protects: admission is not listing; sweep and indicator share raw truth; effort lock survives reload. |

### mounted-ui (93 files: 80 core, 11 rewrite, 2 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `about-locai.tsx` | Core | — | Protects: content and home link; local preferences hard enforcement; safe saved routes. |
| `app-root.tsx` ✗ | **Rewrite** | Financial | Fixture drift: its "no generation" fetch mock counts the app's own unmount POST to the local launcher (`/launcher/tai/triggers/runner/stop`, added with v6.8.6.3 triggers) as a send. Count only provider calls; the no-paid-send promise stays. |
| `batch-offer.tsx` | Core | Governor | Protects: ONE shared Batch offer/status for every eligible surface (Decision Lab is only the first host). |
| `code-setup.tsx` | Core | — | Protects: source selector resumes; summary matches advanced. |
| `cohesion-polish.tsx` | Core | — | Protects: New Models cards keep every region bounded; the Leaderboard evidence map is owner-sizable without touching its data. |
| `conversation-navigation.tsx` | Core | Governor | Protects: meaningful count and header actions; empty metadata not work; prospective direct create. |
| `decision-lab-apple-candidate.tsx` | Core | — | Protects: Decision Lab with Apple Intelligence as the Governor candidate shows Apple's own readiness and limits, not Qwen's (loop C: Qwen's readiness card…. |
| `decision-lab.tsx` | Core | Governor | Protects: mounted preview run grade reload; mounted inspector filters clone; route style contract. |
| `dependency-readiness.tsx` | Core | Security | Protects: real contained preflight; actual owner control. |
| `draft-header-pill.tsx` | Core | — | Protects: the DRAFT stage's header pill carries the whole action array (Discard draft · Save as preset · Create job →), shrinks to fit, and the old bottom…. |
| `economics-readouts.tsx` | Core | Financial, Governor | Protects: compact economics in EXISTING ledger surfaces: one Spend line that is partly-unknown rather than $0, negative derived benefit shown plainly,…. |
| `export-button-portal.tsx` | Core | Governor | Protects: the shared export menu (Roundtable, Interact, Code, Projects, Compare) is portaled to document.body so scrolling columns cannot clip it. |
| `gallery-radial-preview.tsx` | Core | Security | Protects: #19 Gallery entry-card radial PREVIEW (not promoted). |
| `global-ledger.tsx` | Core | Financial | Protects: Global Ledger Leaderboard + Published Pricing, mounted. |
| `governor-apple-preferences.tsx` | Core | — | Protects: Governor preferences mounted: first pass, when unsure, fresh information, Apple data access, and the Apple candidate's promotion card (each step…. |
| `hub-artifact-presentation.tsx` | Core | Security | Protects: retained result single composition real handlers preserve history; context actions exact revision and absent bytes; worker close escape and focus restore without authority changes. |
| `hub-batch-work.tsx` | Core | Governor | Protects: hub useful end to end; hub host mount. |
| `hub-product-truth.tsx` | Core | Security, Financial, Governor | Protects: actual composition revise actions; real missing envelope and resolver matrix; native run resume stop and diagnostics. |
| `hub-toolbar-consolidation.tsx` | Core | — | Protects: #4 pinned-rail bounds, #5 one toolbar row, #6 one representation per status fact. |
| `ledger-containment.tsx` | Core | Security, Financial | Protects: Global Ledger visual containment, on the mounted Ledger. |
| `ledger-visuals.tsx` | Core | Security, Financial | Protects: Ledger/Squad UX: sticky local nav, and chart VIEWS that are fed by exactly the rows their tables render (no second analytics authority). |
| `mission-control-composition.tsx` | Core | Security, Governor | Protects: Mission Control composition, through the REAL mounted HubWorkspace + the REAL BannerSlot it publishes into. |
| `mission-control-polish.tsx` | Core | Security, Financial | Protects: Mission Control polish, on the real mounted Hub + BannerSlot. |
| `mission-crew-waveform.tsx` | Core | — | Protects: Mission Control draft lifecycle + composition, crew-card defaults, waveform emphasis. |
| `native-capabilities-lab.tsx` ✗ | **Rewrite** | Governor | Fixture drift: the expected sense list predates calendar-read/calendar-create (v6.8.6.2–3). Per-sense consent and preview-then-confirm still hold. Gate 5 converts this page, so rewrite against the new page. |
| `product-truth.tsx` | Core | Security, Financial, Privacy | Protects: outputs canonical complete; actual content panes; actual catalog action. |
| `provider-store-popover.tsx` | Core | — | Protects: shared popover authority. |
| `radial-slot-closure.tsx` | Core | — | Protects: drop opens visible slot hierarchy rehearsal only. |
| `radial-wheel.tsx` | Core | — | Protects: Radial Send To wheel (Test Lab rehearsal only). |
| `roundtable-notes.tsx` | Core | — | Protects: note scope provenance. |
| `roundtable-presentation-scope.tsx` | Core | Privacy | Protects: room session rescope retains receipts clears live notice. |
| `stabilization-controls.tsx` | Core | Governor | Protects: run setup visible fresh and legacy authority preserved; room creation keyboard and accessible icon actions; measured stage expands and restores height formula. |
| `tai-always-on-panel.tsx` | Core | — | Protects: Test Lab → Ambient · always on, mounted: arming takes the owner's wake phrases and minutes; armed, it says what is heard and what is dropped and…. |
| `tai-appearance-save.tsx` | Core | — | Protects: Save appearance, mounted in the real Test Lab with the real launcher route and store (temporary folder). |
| `tai-companion.tsx` ✗ | **Rewrite** | Security | Enduring contract, allowlist drift: TAI's visual components may not import transports, brokers, navigation or spend. The new import `utils/tai/remote/remotePresence` is a read-only state module; add it to the exact allowlist (and drop it if Gate 5's indicator stops using it). |
| `tai-composer.tsx` ✗ | **Rewrite** | Financial | Fixture drift: its zero-network counter now sees the TAI host's loopback polls (`/launcher/tai/triggers`, `/launcher/tai/remote/*`, added v6.8.6.3), and the later assertions cascade from that. Answer the polls in the fixture; keep "no provider call" and the paid-consent checks. |
| `tai-memory-panel.tsx` | Core | Privacy | Protects: Test Lab → TAI memory mounted against the real launcher memory store: list, correct, delete, add, the TAI learned log and the read-only browser…. |
| `tai-model-cards.tsx` | Core | Financial, Governor | Protects: TAI model cards in the real Test Lab page and settings rail. |
| `tai-native-rail.tsx` | Core | — | Protects: the Test Lab "TAI native" rail mounted against the real launcher routes and fixture broker: stall badge from a real stall record, native app…. |
| `tai-perf-panel.tsx` | Core | Privacy, Governor | Protects: Test Lab → TAI native → Speed pass, mounted: each option's latest run against its baseline (Slower / Faster / Same), "Use latest as baseline", Run…. |
| `tai-provider-lifecycle.tsx` | Core | Financial, Governor | Protects: free stop free paid switch reload exact consent. |
| `tai-rail-legibility.tsx` ✗ | **Rewrite** | Financial | Fixture drift: same loopback polls counted as network (3 calls). Grok paid-terms visibility itself is unchanged. |
| `tai-rail-rehome.tsx` | Core | — | Protects: the rail beside TAI keeps what is used while talking to him (session settings from the companion, session usage, ambient listening with a legible…. |
| `tai-retrieval-approvals.tsx` | Core | Financial, Governor | Protects: the existing TAI read-only approval card, for a Spotlight search: the owner sees and can correct the name, sees the armed folders but cannot…. |
| `tai-stabilization.tsx` | Core | Security | Protects: stable resize and compact cadence; measured workspace destination; pane regions include visual footprint. |
| `tai-tuning-workspace.tsx` | Core | Privacy | Protects: TAI Tuning (#60) mounted in the real Test Lab page. |
| `tai-vision-evidence.tsx` ✗ | **Hold** | Privacy | Failing: the rehearsal cannot find its Stop control (`data-tai-session="stop"`) after the v6.8.6.3 Stop reply / End session split, and the camera-look flow never reaches its end. Not yet clear whether it is only selector drift or a real change in the look lifecycle; it also covers look-media retention. |
| `tai-vision-turn-evidence.tsx` ✗ | **Hold** | Privacy | Failing: the scripted camera look never reaches "answered". Cause not pinned down (the host's new loopback polls hit its strict launcher fixture, or a real lifecycle change). Covers look-media retention on the turn. |
| `tai-void-composer.tsx` | Core | — | Protects: lit paths have bounded continuous displacement; void geometry is bounded eased and single; one field one program real sample warp. |
| `taui-stage.tsx` ✗ | **Rewrite** | Financial | Copy drift: the Apple voice pill now reads "Voice unavailable" instead of "Voice · Choose…". The promise (an undiscovered roster never implies a default voice) still holds. Note: the label renders as "Voice voice: Voice unavailable", a doubled-word copy bug for Gate 5. |
| `test-lab.tsx` ✗ | **Rewrite** | Financial | Fixture drift: one shared network counter accumulates the host's loopback polls (3 → 24) and fails 7 assertions. Prefill-never-sends, draft keep-alive and fail-closed storage are unchanged. |
| `v6821-guided-draft.tsx` | Core | Security | Protects: connected defaults create and edit; preserve existing scope and no credentials; hub new job entrypoint. |
| `v6821-preview-quality.tsx` | Core | — | Protects: manual and adaptive have typed causes; immutable canary and one close states. |
| `v6821-roundtable-conversation.tsx` | Core | Financial | Protects: Scenario R1: a bounded mixed-provider Roundtable CONVERSATION, not admission only. |
| `v6821-roundtable-kimi-web.tsx` | Core | Privacy, Governor | Protects: c3: retained owner-failure regression now exercises canonical standalone search, cache-write accounting and later-seat continuation. |
| `v6821-spending-posture.tsx` | Core | Security, Financial | Protects: the Spending posture as the owner sees it: one control, two-step arm, the hard-vs-advisory distinction stated in words, the exact uncapped…. |
| `v6822-roundtable-continuity.tsx` | Core | Privacy, Governor | Protects: PERMANENT production-path regression for owner Roundtable Session 3 (2026-10-09, c3-final). |
| `v6822-spend-controls.tsx` | Core | Financial, Governor | Protects: posture explicit selection; hub fullsend hard truth. |
| `v6831-controls.tsx` | Core | — | Protects: v6.8.3.1 D-03 artifact control consolidation + E-01 name-editor compactness. |
| `v6834-gallery-production.tsx` | Core | — | Protects: production artwork metadata radial and real footer; real collection favorite and prompt date editor; legacy action parity without provider calls. |
| `v6834-inspector-ownership.tsx` | Core | Governor | Protects: actual workspace task artifact verification lineage exclusive; same job stage one reentry. |
| `v6835-horizon-lifecycle.tsx` | Core | Security, Governor | Protects: transition modes and reduced motion; failed context mask loss restore hide dispose; mini calm animation cleanup. |
| `v6835-r11-presentation.tsx` | Core | Security, Financial, Privacy, Governor | Protects: controls timer and long streamer; final transcription authority and redacted receipt. |
| `v6835-tai-image-drop.tsx` | Core | Governor | Protects: actual file validation; stage replace cancel shared routes; host eligibility and slot binding. |
| `v684-live-accounts.tsx` | Core | Security, Financial, Privacy, Governor | Protects: accounts separate intake honest tier; stage exact profile consent no selection capture. |
| `v684-r1-settings.tsx` | Core | Security, Governor | Protects: ui profile resume approval scope reload; history export selection identity. |
| `v684-r1-usage-pacing.tsx` | Core | Financial | Protects: current tai usage not hub or invoice; resting 30 60 same simulation reduced policy. |
| `v684-tai-stage.tsx` | Core | — | Protects: real host contextual portal history mode containment. |
| `v6841-r3-gemini-rail.tsx` | Core | Security, Financial, Privacy, Governor | Protects: Gemini Live siderail: Free and Paid are separate, uncluttered consent cards. |
| `v6842-financial-observatory.tsx` | Core | Security | Protects: same scope chart table filters and receipt identity; stream and array preserve exact scope semantics; signed credits keep exact amounts without invalid share graphs. |
| `v6842-r1-transaction-rows.tsx` | Core | — | Protects: whole row keyboard nested control and exact detail. |
| `v6853-composer-action.tsx` | Core | Security, Governor | Protects: the Universal Composer's one context-aware primary action, truthful route outcomes and the anchored Destinations popup. |
| `v6853-composer-fidelity.tsx` | Core | — | Protects: one envelope both renderers; composer width one and a half; menus attach to their pill. |
| `v6853-d2-navigation.tsx` | Core | Privacy | Protects: the Hex Tunnel wired to real navigation through the persistent TAI host (TaiAppHost, as App mounts it). |
| `v6853-dock-placement.tsx` | Core | — | Protects: Mini TAI placement v2 (useTaiDock taiDockPlan + gatherDockObstacles). |
| `v6853-hex-tunnel.ts` | Core | Financial | Protects: the Hex Tunnel in the existing horizon canvas: one run at a time, live-tunable from the settings, window grown to the viewport (Surface Field hole…. |
| `v6853-horizon-phase-continuity.ts` | Core | — | Protects: phase continuity under energy staircase; energy never remeasures anchor. |
| `v6853-horizon-reissue.ts` | Core | Privacy | Protects: (D) the camera look as a bold, recognizable optic IN the photon ring, never over TAI's core; (E) ambient listening's microphone: a restrained red…. |
| `v6853-tai-host-lifecycle.tsx` ✗ | **Rewrite** | Privacy | Contract drift: "no launcher or provider call when Mini appears" predates the v6.8.6.3 host polls (triggers, remote inbox), which are loopback reads by design. Rewrite to "no provider call, loopback reads only"; the persistent-host contract stays. |
| `v6854-composer-safety.tsx` | Core | Governor | Protects: named route choices preserve draft; real session emergency stop and diagnostics. |
| `v6854-composer-status.tsx` | Core | Governor | Protects: actual capture not readiness; existing footer alert and stop preserved. |
| `v6854-lint-preservation.tsx` | Core | Security | Protects: preview parse errors and formats preserved. |
| `v6854-test-lab-header.tsx` | Core | — | Protects: canonical publication clock and lifecycle. |
| `v6854-ticket-context.tsx` | Core | — | Protects: compact context truthful mutation and pending draft; roundtable latest reply and durable unlink. |
| `v686-deliberating.tsx` ✗ | **Rewrite** | Governor | Fixture drift: since v6.8.6.3 checkpoint C (`52b4415`) "speaking" requires the reply's delivery to be `playing`, which is the more honest rule. The fixture sets only `playbackResponseId`. Add `delivery: playing`. |
| `v6861-scribe-ui.tsx` ✗ | **Rewrite** | Governor | Fixture drift: same `delivery: playing` requirement as v686-deliberating. Scribing precedence is unchanged. |
| `v6861-voice-engines.tsx` | Core | — | Protects: engine settings ui. |
| `v6861-voice-studio.tsx` ✗ | **Rewrite** | — | Copy drift: v6.8.6.3 U.1 renamed the saved-voice chip from "Active voice" to "TAI's voice" / "Speaking in this session". Design, save, lock and preview behavior is unchanged. |
| `v6862-capability-surfaces.tsx` | Core | Governor | Protects: the owner-facing surfaces, mounted: the turn's verification chip inside the existing turn row (with its one follow-up line beside it and a tap…. |
| `v6863-corrective-startup.tsx` | Core | — | Protects: saved voice discovered before dropdown opens. |
| `v6863-corrective-workspaces.tsx` | Core | Security, Governor | Protects: customize save cancel reset preserve widget; board order width save cancel reset preserve live widget; export menu stays in dialog escape preserves preview. |
| `v6863-test-lab-nav.tsx` | Core | — | Protects: Test Lab's header is TAI's settings home: TAI Companion · TAI Voice · What TAI can do · TAI Activity · TAI Diagnostics · Native capabilities. |
| `workspace-recovery.tsx` | Core | Security, Privacy | Protects: receipt execution controls; async error scope; project completion warning not thinking. |

### planner-routing (8 files: 8 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `benchmark-isolation.ts` | Core | Privacy, Governor | Protects: benchmarks exercise the Hub; they do not define it. |
| `capability-validation.ts` | Core | Governor | Protects: planner capability discipline, through the REAL planJob: scripted Lead plan → planJob → routeTasksForTurnPayload / workerFitness →…. |
| `corrective-lifecycle.ts` | Core | Financial | Protects: proportional plan real rollback. |
| `decisioning-provenance.tsx` | Core | — | Protects: Decisioning provenance: why is a model in this seat? A zero-evidence default must never read as an evidence recommendation, and Benchmark presets…. |
| `decisioning.ts` | Core | Financial, Privacy | Protects: decisioning on existing telemetry, leaderboard evidence, and published-price provenance. |
| `native-json-and-recovery.ts` | Core | Financial | Protects: native gate; near json; catalog order. |
| `tool-recommendations.ts` | Core | Security | Protects: planner advisory tools. |
| `v6843-interface-quality.ts` | Core | — | Protects: interface and quality are independent. |

### pricing (8 files: 8 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `canonical-registry.ts` | Core | Financial | Protects: representative rates; no known rate unknown; family never exact. |
| `frontier-pricing.ts` | Core | Security, Financial, Governor | Protects: exact frontier pricing: tier BOUNDARIES, Fast/Batch modes, refused (never inferred) combinations, and the production settlement functions that…. |
| `gemini-argon.ts` | Core | Financial | Protects: dated rates registry profile settlement cache truth. |
| `gemini-pricing.tsx` | Core | Security, Financial | Protects: Gemini published pricing through the ONE resolver. |
| `published-exact-667.ts` | Core | Financial | Protects: canonical price; no family as published. |
| `published-pricing.tsx` | Core | Financial | Protects: Published Pricing correctness + Sources UX, mounted. |
| `service-prices.ts` | Core | Security, Financial | Protects: runtime services; x item dimensions. |
| `v6834-model-intake.ts` | Core | Financial, Governor | Protects: haiku whole request cache threshold; canonical bound and per request forecasts; accounts and registry share complete terms. |

### provider-wire (52 files: 52 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `account-balances.tsx` | Core | Security, Financial, Privacy | Protects: xai authoritative read only; deepseek balance wire mount; kimi balance wire source. |
| `alibaba-request-contracts.tsx` | Core | Security, Financial, Privacy | Protects: active profile authority; curated models separate from catalog; exact tokyo prices each model. |
| `anthropic-cache-wire.ts` | Core | — | Protects: explicit Anthropic prompt cache through the PRODUCTION Claude sender. |
| `batch-lifecycle.ts` | Core | Financial, Governor | Protects: provider Batch lifecycle (OpenAI Batch API, Anthropic Message Batches), offline and production-shaped: submit through the broker on STANDARD…. |
| `billing-allowance.ts` | Core | Financial, Privacy | Protects: atomic expected reserved settled; bounded hosted search; unpriced success is not free. |
| `blind-acceptance-hub.ts` | Core | — | Protects current behavior of blind-acceptance-hub.ts. |
| `cache-production-paths.ts` | Core | — | Protects: actual project sender; actual roundtable seat sender; actual hub lead worker. |
| `canonical-cost-authority.ts` | Core | Security, Financial | Protects: exact estimate reserve settle. |
| `contained-source-acceptance.ts` | Core | — | Protects current behavior of contained-source-acceptance.ts. |
| `current-native-tools.ts` | Core | Financial | Protects: xai file wires and actual money; claude current search fetch discovery; gemini maps computer exact wire. |
| `deepseek-control-normalization.ts` | Core | — | Protects: dsml is diagnostic; qwen web unknown; executed not narrated. |
| `durable-hub-economics.ts` | Core | Financial, Governor | Protects: http502 preserves known headroom; concurrent wire admission; strict unknown remains authority. |
| `economics-optimization-off.ts` | Core | Financial, Governor | Protects: "Hub needs to be able to operate regardless of cost savings optimization." The standard economic path must be byte-identical to v6.8.3.1 under…. |
| `execution-cost-composition.ts` | Core | Financial, Governor | Protects: finite serial envelope; hosted shell unknown approved dimensions; cntr bound fixture. |
| `execution-delivery.ts` | Core | Financial | Protects: completed import retry no rerun; completed retrieval retry no rerun. |
| `execution-environments.ts` | Core | Financial, Governor | Protects: openai roundtrip; cntr fixture; strict preflight binary guard. |
| `execution-recovery.tsx` | Core | Governor | Protects: claude legal uploads canonical mounts; classification and bounded recovery matrix. |
| `gemini-argon-contract.ts` | Core | Security, Governor | Protects: exact contract and negative transport; unsupported configuration and free key refused before dispatch; shared facade exact wire effective config receipt. |
| `gemini-estimate-budget.ts` | Core | Financial, Governor | Protects: Gemini request estimation and spend-policy propagation, through the PRODUCTION geminiGenerate → inferenceFetch path. |
| `gemini-interactions-engine.ts` | Core | Financial, Governor | Protects: wire shape text; store false on every request; builtin tool shapes. |
| `gemini-planning-json.ts` | Core | — | Protects: gemini json wire; sender exact gate; xai native wire. |
| `gemini-transport-resolver.ts` | Core | Governor | Protects: live refused not rerouted; interactions default path; store false by default. |
| `github-service.ts` | Core | Security, Privacy | Protects: fixed private read transport; error redaction backoff; local capability boundary. |
| `governor-decisions.ts` | Core | Governor | Protects: fail closed; unknown and failure; shared ceiling. |
| `hub-adapter-recovery.ts` | Core | Financial, Governor | Protects: interactions hub no hidden retries. |
| `hub-spend-authority.tsx` | Core | Financial, Governor | Protects: actual scheduler native wire; owner policy actual run; owner dimension preserves other authority. |
| `hub-spend-truth.tsx` | Core | Security, Financial, Governor | Protects: thought billed once; partial authority mount; approved unknown completes. |
| `interrupted-hub-economics.ts` | Core | Financial, Privacy, Governor | Protects: atomic owner fenced dispatch; interrupted holds preserve runtime; migration and receipt projection. |
| `kimi-native-search.ts` | Core | — | Protects: kimi builtin echo and mixed calls; kimi exhaustion keeps protocol. |
| `managed-provisioning-recovery.ts` | Core | Security | Protects: confirmed partial setup; session checkpoint write failure; read failure and corruption. |
| `moonshot-standalone-tools.ts` | Core | Financial | Protects: sendChatMessage → canonical toolsFor/servicePrice → executeServiceTool → inferenceFetch → durable budgets and receipts. |
| `openai-settlement.ts` | Core | Security, Financial, Governor | Protects: OpenAI (Responses) settlement truth, through the production sendChatMessage path with a scripted wire (no network, $0): · complete stream: fresh…. |
| `opus-fast-mode.ts` | Core | — | Protects: Opus 5.5 Fast Mode request shape, through the REAL Anthropic transport (fetch captured; nothing leaves the process) and the Hub admission/runTurn path. |
| `remote-lane-hosted.ts` | Core | Security | Protects: remoteExecutionCopies → actual runProviderExecution upload/retrieval → coordinator checkpoint → production publisher; deterministic provider. |
| `role-params.tsx` | Core | Security | Protects: per-role parameters reach the REAL production sender. |
| `roundtable-seat-receipts.ts` | Core | Financial | Protects: a DeepSeek Roundtable seat carries the same per-seat receipt the other providers do. |
| `roundtable-tool-call-isolation.ts` | Core | — | Protects: "No tool call found for function call output with call_id=…" on a GPT Roundtable seat. |
| `runtime-ii-network-edge.tsx` | Core | Financial, Governor | Protects: Runtime II provider path faked ONLY at the external network. |
| `shared-spend-admission.tsx` | Core | Security, Financial | Protects: shared spend admission must not depend on provider wire shape. |
| `task-scoped-execution.tsx` | Core | Governor | Protects: scheduler task contract on wire. |
| `v682-pricing-economics.tsx` | Core | Financial | Protects: endpoint authority; one authority; unknown is genuine. |
| `v6821-authority-lifecycle.tsx` | Core | Security, Financial, Privacy, Governor | Protects: job alert and role hard stop; stop revokes and preserves history; scope egress and write do not expand. |
| `v6821-canary-lifecycle.tsx` | Core | Governor | Protects: ONE production lifecycle from the owner's Hosted Shell canary evidence: Execution → Verification → Review → Owner decision → Complete. |
| `v6821-execution-provenance.ts` | Core | Financial, Governor | Protects: provider calls manifest and reload; delivery failure checkpoint integrity; provider file limit is blocked. |
| `v6821-full-send.tsx` | Core | Financial, Governor | Protects: Scenario L1: Full Send vs Standard on the REAL Hub path. |
| `v6821-workflow-rehearsals.ts` | Core | Security, Governor | Protects: v6.8.2.1 Lane B §integration_and_self_build — Scenarios H2 (new-model integration) and H3 (Self-Build), as full vertical rehearsals on the REAL…. |
| `v6821c2-retry-vs-continuation.ts` | Core | Financial, Governor | Protects: the "no silent retry after an ambiguous response" guard must refuse an identical re-send but must NOT refuse a seat's own continuation (a…. |
| `v6822-spend-posture.ts` | Core | Financial, Governor | Protects: persistence and hub authority; advisory bounded retry and late receipt; strict unproven unknown approval and advisory unbounded. |
| `v6834-haiku55.ts` | Core | Financial, Governor | Protects: real sender and factory adaptive default; unverified controls denied before dispatch; tools replay and fee truth. |
| `v6834-lite-basic.ts` | Core | — | Protects: basic submit poll and receipt; unsupported fields and advanced modes block before fetch; all basic limit combinations. |
| `v6842-r1-creative-receipts.ts` | Core | Financial | Protects: exact receipts single projection and confidence; actual sender correlations and returned image count; actual page callback to canonical sink. |
| `xai-discovery-auth.ts` | Core | Security | Protects: xAI raw-model discovery must authenticate. |

### recovery-review (8 files: 8 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `clear-draft.tsx` | Core | Privacy | Protects: clears only the draft; evidence disqualifies; mounted button. |
| `closing-review.ts` | Core | Security, Governor | Protects: closing review is its own authority, never owner Stop. |
| `cost-aware-failover.ts` | Core | Security, Financial, Governor | Protects: opt in remaining reservation; durable cost checkpoint; execution remaining job wallet. |
| `creative-closing-review.ts` | Core | Security, Governor | Protects: creative closing-review policy, through the REAL runJob closing review (only the reviewer's reply is scripted). |
| `discard-draft.tsx` | Core | Privacy | Protects: Discard draft (one term, from the initial composer onward, no resurrection) and Standalone source honesty. |
| `execution-seats.ts` | Core | — | Protects: real execution seat and logical owner. |
| `owner-decision.tsx` | Core | Governor | Protects: owner decision lifecycle (H1). |
| `return-to-plan-owner.ts` | Core | — | Protects: return preserves history. |

### storage-integrity (19 files: 19 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `governor-evidence-integrity.tsx` | Core | Privacy | Protects: Governor evidence integrity. |
| `governor-evidence.ts` | Core | Privacy, Governor | Protects: asof and eligibility; immutable reload and grades; strict storage and erasure. |
| `memory-provenance.ts` | Core | Privacy, Governor | Protects: memory provenance & freshness: source refs on explicit writes, one freshness resolver (repository snapshot / project file), ACCEPTED·STALE,…. |
| `package-fingerprint.ts` | Core | Security | Protects: package fingerprint ordering, fixed at the source. |
| `repository-intelligence.ts` | Core | Security | Protects: read-only Repository Intelligence: the LocAI gate, a real index of THIS tree with snapshot identity, bounded code-aware retrieval, bounded reads,…. |
| `source-production-contract.ts` | Core | — | Protects: live index namespace no edit root. |
| `tai-appearance-store.ts` | Core | — | Protects: TAI's saved look in the launcher's versioned file (`.locai/tai/preferences/appearance.json`), the same pattern as the voice calibration: written…. |
| `tai-look-media.ts` | Core | Privacy, Governor | Protects: the owner's optional local copy of a frame TAI was shown. |
| `tai-memory-store.ts` | Core | Privacy | Protects: TAI's launcher-side memory store on node:sqlite: create, read, update and delete (a delete removes the text from the store, its vectors, the…. |
| `tai-model-config.ts` | Core | — | Protects: the TAI model configuration contract (`locai.tai.modelConfig/1`). |
| `tai-session-evidence.ts` | Core | Security, Privacy, Governor | Protects: each retained TAI conversation carries its evidence inside the EXISTING transcript record and both exports: its own lifecycle and turns…. |
| `v684-r1-transcript-integrity.ts` | Core | — | Protects: long partial final retained export reload. |
| `v684-tai-transcripts.ts` | Core | Privacy | Protects: actual text delivery provenance reload export; retention atomic delete no resurrection no financial mutation; strict failures and terminal flush. |
| `v6842-ledger-history.ts` | Core | Privacy | Protects: bounded chronological paging and complete scope; evicted receipt noop and causal late actual; signed legacy amounts are not zeroed. |
| `v6842-r1-wallet-hydration.ts` | Core | Financial | Protects: valid readonly legacy atomic reload and cross tab. |
| `v6854-sanitizers.ts` | Core | Security | Protects: sanitizer control boundaries and unicode; reference failure retains original cause. |
| `v6861-tai-library.ts` | Core | Privacy, Governor | Protects: TAI's own storage (taiLibrary) and transcript retention. |
| `v6862-activity-ledger.ts` | Core | Privacy, Governor | Protects: the TAI Activity Ledger store (scripts/tai-store/activity.mjs, node:sqlite + JSONL journal, in a temp dir) and the phase-2 recorder that feeds it:…. |
| `v6863-launcher-boundary.ts` | Core | Security, Governor | Protects: the launcher's one ingress boundary, against the REAL launcher process (scripts/dev-local.mjs, launcher only, on a test loopback port). |

### surface-parity (22 files: 22 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `control-coherence.tsx` | Core | Financial | Protects: gemini thinking and sonnet lowest mounted; shared execution saved prompt budget; actual producer environment. |
| `conversation-presentation-parity.tsx` | Core | Security | Protects: PERMANENT Conversation Presentation Parity suite (release infrastructure). |
| `conversation-workspace-lifecycle.tsx` | Core | Security | Protects: actual workspace matrix; projects send persist reload; anthropic projects production events. |
| `exact-contract-parity.ts` | Core | Financial | Protects: Surface parity / capability matrix (the former "Parity audit" Hub preset, now a permanent deterministic Bench suite). |
| `gemini-argon-surfaces.tsx` | Core | — | Protects: interact real sender own bubble tool receipt reload; project real sender failed tool shared disclosure; argon roundtable hub compare existing pipeline parity. |
| `gemini-creative-closure.tsx` | Core | Financial, Privacy | Protects: routes are decided by one authority; upload receipt and reuse via production uploader; v1b omni 1. |
| `gemini-creative.tsx` | Core | Financial, Governor | Protects: v1b i; image is one shot v1beta with reason; omni keep is explicit and edit chains. |
| `gemini-defaults.ts` | Core | — | Protects: roster default is pinned 38; quickask never prefers alias; sender default model is pinned. |
| `gemini-evidence-in-turn.tsx` | Core | — | Protects: Gemini Search evidence belongs INSIDE its own assistant turn on every supported host. |
| `gemini-image-ui.tsx` | Core | Financial | Protects: v1b img; thinking control only where profile allows; unknown price is explained. |
| `gemini-plan-closure.ts` | Core | — | Protects: veo wire is unchanged long running; static rosters match qualified profiles. |
| `gemini-projects-roundtable-integration.ts` | Core | — | Protects: real sender context and file authority; real speaker context and file authority. |
| `gemini-search-widget.tsx` | Core | Financial | Protects: quickask widget renders interactions grounding; ungrounded ask has no search ui; interact tool event carries suggestions. |
| `gemini-surfaces-projects-ledger.tsx` | Core | Financial | Protects: actual composer exact or explicit unknown; projects sender streams and prices exactly; ledger shows transport and fallback. |
| `gemini-surfaces-transport.ts` | Core | Security, Financial, Governor | Protects: alias settles only reported exact model; video pdf reach shared wire; interact streams over v1. |
| `gemini-turn-identity.ts` | Core | Security | Protects: viewIdsFor aligned with viewFor; roundtable seat continues by turn id; projects chat continues by turn id. |
| `locai-source-surfaces.tsx` | Core | Privacy | Protects: ONE read-only Repository Intelligence, consumed by Interact, Projects and Roundtable in their own UX; never the whole repository, never writes. |
| `moonshot-surface-integration.tsx` | Core | — | Protects: canonical capability query + ToolsSection + ComparePage + Projects sender + runHubWorkerTurn → shared service broker. |
| `provider-evidence-v6832.tsx` | Core | — | Protects: responses search evidence; anthropic search fetch; compat metadata only. |
| `roundtable-stances.ts` | Core | Security | Protects: Roundtable stance cleanup: removed legacy built-ins, Engineering Design Sprint with RCA, explicit verdict policies, enforced requirements,…. |
| `source-iterative-authority.tsx` | Core | Security | Protects: modes failures precedence; interact gpt anthropic memory independent; projects roundtable gpt anthropic. |
| `v6834-model-intake.tsx` | Core | — | Protects: exact capabilities rosters and negative tool claims; basic pages selection hides unsupported controls without network. |

### ui-honesty (7 files: 5 core, 0 rewrite, 2 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `approval-resolvers.tsx` | Core | Security, Governor | Protects: typed task authority; resolvers and approve dispatch; unexercisable native owner ack. |
| `layer-contract.ts` | Core | Security | Protects: one overlay/stacking authority. |
| `lifecycle-actions.tsx` | Core | Governor | Protects: UI / Button Honesty (the former "Button honesty check" Hub preset, now a permanent Bench suite). |
| `mission-surfaces.tsx` | Core | Financial | Protects: every Mission Control surface consumes the canonical lifecycle: Build Crew never says "Working" on a settled job, context popovers never overlap,…. |
| `new-models-containment.ts` | Core | — | Protects: New Models containment is a LAYOUT contract (a test renderer cannot measure boxes), so this is an honest source-static check over the final…. |
| `test-bench-lifecycle.tsx` | **Hold** | — | Question 1: LocAI Test Bench owner-smoke UI (scroll owner, candidate acknowledgement, run status). Keep only if Ty still uses the Bench. |
| `test-bench-ux.tsx` | **Hold** | — | Question 1: LocAI Test Bench new-run view explains itself. |

### work-queue (9 files: 9 core, 0 rewrite, 0 hold, 0 delete)

| File | Group | Invariant | Reason |
|---|---|---|---|
| `actions-and-resolution.tsx` | Core | — | Protects: one action bar; inspector no router; resolve with evidence. |
| `gate-d4-adversarial.ts` | Core | Security, Governor | Protects: — Gate D D4, all twelve ── The twelve adversarial cases listed in docs/build-contract/v6.8.4.3/GATE_D_REMOTE_LANE.md (D4), each one named so it…. |
| `github-mutations.ts` | Core | Security | Protects owner-approved GitHub writes: preview, native owner presence, conflict and idempotent retry. The probe kit posts through this path. |
| `github-publisher.ts` | Core | Security, Governor | Protects: publisher ordered recoverable contained gates; publisher untrusted inputs and divergence. |
| `github-workqueue.tsx` | Core | Security, Governor | Protects: single authority and legacy orphan; mounted issue truth safe review; intake unsent preview remote receipt. |
| `owner-smoke-ticket.tsx` | Core | — | Protects: edit and counts; mounted resolved. |
| `remote-lane-ui.tsx` | Core | — | Protects: mounted real publication status and retry. |
| `remote-lane.ts` | Core | Security, Governor | Protects: real helper checkpoint publishes and recovers; publication failure not verification failure; execution latch actual entrypoints. |
| `surface-handoffs.ts` | Core | — | Protects: explicit request matrix; draft with provenance and review gate; structured repair request. |

✗ = failed in the v6.8.6.3 Gate H full grid.

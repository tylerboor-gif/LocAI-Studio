# LocAI code map

Written from the code at the v6.8.8.4 close (not from the older text, which stopped at v6.8.5.1 or earlier). One line per file or folder, no line numbers (they rot). When this and the code disagree, the code is right: fix this page. Build history is in `docs/build-contract/v6.8.8.4/` and the archive branches (section 8).

Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole; grep for the function you need.

## 1. The app, in one paragraph

LocAI is a React + Vite single-page app (`src/`) served by a loopback launcher (`scripts/dev-local.mjs`) on the owner's Mac. The launcher also mounts local services (speech, native apps, Qwen, private cloud, GitHub publisher, code workspaces). Provider keys stay in the owner's browser or Keychain; nothing personal leaves the Mac without the owner's say-so (house rule 1).

## 2. Surfaces: top-bar tabs and pages

- `src/App.tsx`: the shell: the `Page` union, page labels, saved-page restore, which page renders where. Big; grep it.
- `src/spaces.ts`: the top-bar tabs ("spaces"), in order via `SPACE_ORDER`: xAI, GPT, Gemini, Kimi, Claude, DeepSeek, Z.ai, Qwen (alibaba), Projects, Compare, Roundtable, Hub. Forge and unComfy are retired. There is no default space; a missing lookup throws.
- `src/nav.ts`: the sidebar of each space (`SPACE_NAV`), route for route; Studio sidebar and the Welcome launcher both read it.
- `src/globalNavigation.ts`: provider ids and cross-space navigation helpers.
- `src/components/StudioTopBar.tsx`, `StudioSidebar.tsx`, `StudioRail.tsx`, `WelcomeLauncher.tsx`, `NavRow.tsx`: the chrome.
- `src/pages/`: one file per page. Provider pages: `Chat.tsx`, `GptImage.tsx`, `GptVideo.tsx`, `GeminiImage.tsx`, `GeminiVideo.tsx`, `GeminiOmni.tsx`, `ProviderImage.tsx`, `ProviderVideo.tsx`, the `*Account.tsx` pages and `ProviderAccount.tsx`. xAI generation: `TextToImage.tsx`, `ImageToImage.tsx`, `MultiImageEdit.tsx`, `TextToVideo.tsx`, `ImageToVideo.tsx`, `VideoContinue.tsx`, `VideoComposer.tsx`, `VideoEdit.tsx`, `ReferenceBuilder.tsx`, `ReferenceToVideo.tsx`, `VideoRepair.tsx`, `VideoToFrame.tsx`, `RepairImage.tsx`.
- `src/pages/Compare.tsx`, `CompareVideo.tsx`, `CompareAccount.tsx`: Compare (one page, sub-modes t2i, i2i, chat, t2v, i2v). `src/components/RoundtableWorkspace.tsx` and `Roundtable*.tsx`: Roundtable.
- `src/pages/Projects.tsx`, `src/components/ProjectWorkspace.tsx`, `ProjectPanels.tsx`: Projects. `src/utils/projectStore.ts`: its storage.
- `src/pages/Files.tsx`, `Gallery.tsx`, `Releases.tsx` (release notes; first entry of `RELEASES` is the current version), `Connections.tsx`, `Login.tsx`, `AboutLocai.tsx`.
- `src/types.ts`: `APP_VERSION` (and shared types).
- Interact (the chat surface used by every provider): `src/hooks/useInteractConversation.ts`, `useChatSession.ts`, `src/utils/conversationStore.ts`, `src/components/Conversation*.tsx`, `MessageContent.tsx`, `ComposerPromptShelf.tsx`.
- Hub space (sidebar in `src/nav.ts`): Mission Control (`hub`), Work Queue (`hub-queue`), Test Bench (`hub-bench`), Decision Lab (`hub-decision-lab`), Global Ledger (`hub-ledger`), Squad (`hub-account`, includes the New models page). `hub-test-lab` is retired and redirects to a TIA page.
- Hub pages: `src/components/HubWorkspace.tsx` (Mission Control host), `HubShell.tsx`, `HubJobPanel.tsx`, `HubThreadView.tsx`, `HubBuildSheet.tsx`, `HubBuildCrew.tsx`, `HubCodeJobUI.tsx`, `HubMissionControlUI.tsx`, `HubSeatChooser.tsx`, `HubAttach.tsx`, `HubGlobalLedger.tsx`, `HubSayIt.tsx`; `src/components/WorkQueue.tsx`; `src/pages/TestBench.tsx`; `src/pages/DecisionLab.tsx`; `src/components/NewModelsSpace.tsx`, `NewModelsIndicator.tsx` (New models, "Integrate with the Hub").
- Shared UI building blocks: `src/components/ui/`, rules in `docs/DESIGN_RULES.md`, lint `scripts/check-design-rules.mjs` (allowlist `scripts/design-rules-allowlist.json`).
- Background surface: `src/surface/` (the void field renderer; canvas or WebGL), styles in `src/styles/`.

### TIA's pages (a top-level area inside the Hub space)

- `src/utils/tai/hostBridge.ts`: `TIA_PAGES`, the nine pages and their view ids: Companion, Today, Activity, Memory, Abilities, Voice, This Mac, Desk Lab, Check-up. Also Test Lab view routing.
- `src/pages/TestLab.tsx`, `src/components/TestLabShell.tsx`, `TestLabGreeting.tsx`: the host of TIA's views. `src/utils/testLab/`: commands, events, experiments, navigation, composer hook.
- `src/pages/TiaCheckup.tsx`, `src/components/insights/`, `src/utils/tai/insights/`: Check-up (overview, health, skills, routing, turns, workbench).
- `src/components/tai/` and `src/components/Tai*.tsx`: the page bodies (Companion/`TaiCompanion.tsx`, Today `TaiToday.tsx`, Memory `TaiMemoryPanel.tsx`, Voice `TaiVoiceEngines.tsx`, This Mac `TaiNativeRail.tsx`, remote access `TaiRemoteAccessPanel.tsx`). `src/components/desklab/`, `DeskLab.tsx`: Desk Lab.

## 3. TIA's pieces (the client side, `src/utils/tai/`)

- `sessionProtocol.ts`, `sessionController.ts`, `host.ts`: a conversation's state machine and its owner (huge; grep). `typedTurn.ts`: a typed turn.
- `floor/`: turn-taking: `turnFloor.ts`, `finishRule.ts` (when a sentence is finished), `earlyStart.ts`, `acknowledgment.ts`, `ackVoice.ts`, `replySpeaking.ts`, `conversationStart.ts`, `lookupBridge.ts`. `interruptionPolicy.ts`, `audioCoordinator.ts`, `speechSegments.ts`: barge-in and playback.
- `router/` (`router.ts`, `intents.ts`, `conversation.ts`): who answers a turn. `brains/`: the brains: `appleBrain.ts`, `qwenBrain.ts`, `hybridBrain.ts`, `cloudLane.ts`, `pccServe.ts`, `pccQuota.ts` (private cloud), `manifests.ts`. `qwenResponder.ts`, `qwenConductor.ts`, `qwenPrompt.ts`, `localBrain.ts`: Qwen client. `appleContext.ts`, `context/`: Apple's context budget.
- `capabilities/`: what she can do and the truth of what she did (`dispatch.ts`, `actionTruth.ts`, `actionRecords.ts`, `policy.ts`, `appleTools.ts`, `declared.ts`). `behaviorContract.ts`, `persona.ts`: character and promises.
- `memory/` (client for the launcher's memory store, handover note, learner, observer, recall topic, rolling summary), `sleep/client.ts`, `standing/` (heartbeat, board, speak-up, Mac turns), `triggers/` (reminders, briefs, approvals, say-aloud), `jobs/` (background lookups, queue), `delivery/waiting.ts`.
- `senses/`: desk and look (`deskLab.ts`, `deskGestures.ts`, `deskLook.ts`, `deskObjects.ts`), calendar, cameras. `objects/`: kept objects. `hands/`: Hands pilot and native execution. `browser/`: the LocAI Browser client, web lookup, commit rules. `scribe/`: minutes. `save/`: "save this". `remote/`: phone access.
- `telemetry/`: per-turn records and timings (`turnRecorder.ts`, `turnTimings.ts`, `speedScript.ts`, `continuity.ts`). `controls/`: probe rows and owner controls. `bench/`: Check-up's own suite data and runner. `analyst/`: the analyst's findings.
- `nativeClient.ts`, `macStore.ts`, `prefsStore.ts`: clients of the launcher's `/tai/native/*` and store routes.
- `src/utils/governor/`: the Governor (approvals, Luna/Qwen judgments, audition, store). `src/components/ApprovalHost.tsx`, `src/utils/toolApproval.ts`, `inferenceBroker.ts`: where an action is approved (house rule 2).
- `src/utils/knowing/`: shelf and knowing (`shelf.ts`, `hybridRank.ts`, `modelSaw.ts`). `src/utils/instructions/`: instruction registry and overrides.

### The Mac side (native apps and services)

- `scripts/tai-native/`: the three native apps and their tools. `Voice/` is **LocAI Voice** (mic, barge-in, playback, ambient, scribe, turn trial). `Senses/` is **LocAI Senses** (Apple model, Vision, desk look, Calendar/Mail/Reminders/Contacts, Shortcuts, Hands executor, Private Cloud quota). `Browser/` is **LocAI Browser**. `Shared/BrokerCore.swift`: the broker both use. `Shape/`: the shape helper. Build `build.sh`/`build.mjs`; supervision `supervisor.mjs`, `services.mjs`; checks `native-check.mjs` and the `*-sim.mjs` simulations; evals `evals.mjs`, `evals/`.
- `scripts/tai-speech/`: the older Apple speech helper (legacy path, `LOCAI_TAI_VOICE_PATH=legacy`).
- `scripts/dev-local.mjs`: **the launcher** (`npm run dev`): Vite, the loopback guard, the legacy routes; `scripts/build-local.mjs` builds the app; `scripts/dev-local-win.mjs` is Windows; `scripts/launcher-boundary.mjs` the boundary rules.
- `scripts/locai-local-services.mjs`: mounts the services behind the loopback guard (`X-LocAI-Client`). `scripts/locai-tai-services.mjs`: `/tai/speech/*`, `/tai/native/*`, xAI client secret. `scripts/locai-qwen-service.mjs` + `locai-qwen-worker.py`: Qwen. `scripts/locai-pcc-service.mjs`: private cloud. `scripts/locai-pocket-service.mjs` + `locai-pocket-worker.py`: Pocket voices. `scripts/locai-governor-worker.py`: the Governor worker. `scripts/locai-gemini-live-broker.mjs`, `gemini-live-wire.mjs`: Gemini Live. `scripts/locai-speech-fallbacks.mjs`.
- `scripts/tai-store/`: durable TIA stores served by the launcher (activity, appearance, browser, calibration, gallery pin, g0 diagnostics). `scripts/tai-standing/`: standing layer (governor, Mac sense, quit-app, state, service). `scripts/remote/`: phone remote (`remote-tai.mjs`, `remote-page.mjs`).
- `scripts/turn-setup.mjs`, `scripts/turn-trial.mjs` + `scripts/tai-native/Voice/TurnTrial.swift`: the turn trial LocAI Voice runs.

## 4. The Hub's repository job

A Hub job takes a ticket or a "What do you want?" box, plans, stages a copy of the owner's repository at its last commit, lets a writer change it, checks it, pushes to a job branch and opens a draft pull request. **Status at v6.8.8.4: the path below the page is proven (probe `build-1`); a Hub job has not yet changed LocAI's code.** The writer's turn is assembled in one place (`hub.ts` `workerTurnFor` / `workerToolsFor`; `checkerTurnFor` for the checker) from one description of a job's workspace (`src/utils/hubJobWorkspace.ts` `jobWorkspace`). `tests/hub-execution/v6885-gate-a-prompt-contract.ts` reads the assembled turns; `tests/hub-execution/v6885-gate-a-wire.ts` runs the real engine against providers stubbed at the wire (`tests/support/repositoryJobRig.ts` is the shared rig); `tests/hub-execution/v6885-gate-l-rehearsal.ts` replays the real five-task plan through the real engine at its real size. A Hub job has still not changed LocAI's code on Ty's Mac; Checkpoint 1 is where it is first tried again.

- Engine: `src/utils/hub.ts` (job engine, prompts, filesIndex; grep it), `hubCommands.ts` (the one way to act on a job), `hubLifecycle.ts`, `hubRecovery.ts`, `hubReconcile.ts`, `hubWriterLock.ts`, `hubRepair.ts`, `hubRepairLimit.ts`, `hubSelfCheck.ts`, `hubReviewer.ts`.
- Planning: `hubBrief.ts` (the box), `hubPlanContract.ts`, `hubPlanCheck.ts` + `scripts/hub/plan-check.mjs`, `hubPlanMap.ts`, `hubPlanBudget.ts`, `hubSize.ts`, `hubSecondOpinion.ts`, `src/utils/bench/planIntent.ts`, `planClaims.ts`, `planCoverage.ts`, `planGrading.ts`, `buildPlanIntake.ts`.
- Limits and stops: `src/utils/hubJobLimits.ts` (every limit a repository job can hit, said once: read by the engine, the Lead, the seat, the sheet, Settings, the estimate and the plan check). `src/utils/hubStops.ts` (a job stopped for the owner: why, and the choices). `src/components/HubLimits.tsx` (the Limits rows on the sheet and in Settings).
- Code jobs and packs: `hubCodeJob.ts`, `hubPacks.ts`, `hubToolPolicy.ts`, `hubToolResult.ts`, `hubJobFiles.ts`, `hubJobWorkspace.ts`, `jobWorkspace.ts`, `jobPromote.ts`, `src/utils/repoIntel.ts`, `scripts/heal/` (the contained workspace: `session.mjs` stage and tools, `tools.mjs`, `codeMap.mjs`, `repoIndex.mjs`, `intake.mjs`, `manifest.mjs`, `packageCandidate.mjs`, `exportZip.mjs`, `runner.mjs`, `profile.mjs`, `common.mjs`, `guard.cjs`), `scripts/job-workspace.mjs`, `scripts/repo-intel.mjs`, `scripts/repo-source-route.mjs`.
- Ticket to draft PR: `hubBuild.ts`, `hubBuildThread.ts`, `hubCandidate.ts` (one summary of a candidate), `hubProof.ts`, `hubRecheck.ts`, `hubJobExtras.ts`, `src/utils/githubClient.ts`, `TicketIntake.tsx`, `GitHubReview.tsx`, `GitHubIssueDetail.tsx`.
- State and cost: `hubJobStore.ts` (one record per job), `hubThread.ts`, `hubNextStep.ts`, `hubShell.ts`, `hubCost.ts`, `hubSpendTruth.ts`, `hubSessionSpend.ts`, `hubModelContract.ts`, `hubRoster.ts`, `hubSelectable.ts`.
- GitHub boundary (launcher only; never imported by the model worker): `scripts/github/service.mjs` (routes and GitHub calls), `publisher.mjs` (grant, checkpoint push, preview/approve PR, changed-path rules, one action at a time), `gitCopy.mjs` (reads a commit out of the owner's folder), `credentials.mjs` + `keychain.swift` (Keychain), `journal.mjs`, `mutations.mjs`, `routes.mjs`.
- The CI Mac lane: `src/utils/hubCiLane.ts` (also `IntegrationTarget`, per-model outcomes and `estimateByModel`; `src/utils/hubCarry.ts` holds what a later task carries from earlier ones; `ciVerifyCodeChange`: push, wait for the VM's run, read per-check results), `scripts/heal/remote-lane.mjs`, `remote-coordinator.mjs`, `scripts/heal/remote-verify/verify.mjs` (runs on the Mac), `.github/workflows/sandbox-ci.yml` (self-hosted runner `locai-sandbox`; runs on `claude/**` and `locai/**` pushes; probe stage `sandbox-ci`), `scripts/probe/probes/ci-*.mjs` (its steps; named checks `ci-preflight.mjs`, `ci-native-sim.mjs`, `ci-model-integration.mjs`).
- Probes for it: `build-0`, `build-1`, `hub-0`, `hub-1`, `hub-build`, `hub-save` (`scripts/probe/`). Tests: `tests/hub-execution/`, `tests/work-queue/`.

## 5. The registries (one place per fact)

- Model contracts: `src/data/exactModelContracts.ts` (exact request shape per model), `geminiArgonContract.ts`, `alibabaContracts.ts`, `xaiVideoContracts.ts`; resolved by `src/utils/modelContract.ts` (`resolveModelContract`); Hub view `hubModelContract.ts`.
- Pricing: `src/utils/pricing.ts`, `pricingRegistry.ts` (every exact rate), `pricingProvenance.ts`, `src/data/geminiPricing.ts`, `src/data/priceChangeLog.ts` (append-only), `src/utils/costs.ts`.
- Capabilities: `src/utils/modelCapabilities.ts` (which parameters a model accepts), `capabilityQuery.ts`, `modelDefaults.ts`.
- Lifecycle and discovery: `src/data/modelLifecycleRegistry.ts`, `src/utils/modelLifecycle.ts`, `modelDiscovery.ts`, `modelIntake.ts`, `wireFields.ts` (the params each wire sends; Mark ready needs them), `modelProfile.ts`, `modelCheck.ts`.
- Integration ("wired in"): `src/utils/modelIntegration.ts` (the gaps a model still has; zero gaps means wired in), `src/data/integrationGrandfather.ts` (the shrink-only list of models with known gaps; nothing is added to it).
- Bench: `src/utils/bench/suites.ts` (permanent suites, tiers, holds, release manifests), `planIntent.ts` (which suite proves which plan claim), `src/data/benchmarks.ts`, `qualificationSummary.ts`. Quick-lane data: `scripts/quick-lane-data.json`.
- Spaces and navigation: `src/spaces.ts`, `src/nav.ts`. Test disposition: `docs/TEST_DISPOSITION.md`.

## 6. Where state lives on the Mac

- **The LocAI folder's `.locai/` (gitignored; never committed):** `tai/` (TIA's stores: `memory/memory.sqlite`, `activity/activity.sqlite`, `consent/` standing consents and ledger, `triggers/`, `preferences/`, `calibration/`, `shelf/`, `scans/`, `objects/`, `pcc/usage.jsonl`, `sleep/journal.jsonl`, `remote/state.json`, `evals/`, `voices/`, `turn-trial/`, `desk-debug/`), `probe/` (`outbox/`, run logs, `onit-markers.json`), `native/` (build report), `models/` (e.g. `sharp/`), `github/` (publisher journal), `code-workspaces/` and `job-workspaces/` (staged copies), `bench-inputs/`, `bench-candidates/`, `repo-index/`, `remote-verify/`, `hands/chrome-profile/`, `test-reports/`, `test-cache`.
- **Browser storage (the launcher's origin, `localhost:5173`):** IndexedDB `grok-studio` (store `images`: generated media and thumbnails; `src/utils/idb.ts`) and `locai-session-recovery`. `localStorage`: conversations `interact:conversations`, `interact:active`; Hub `hub:jobs:index` and `hub:job:<id>` (one record per job), `hub:presets`, `hub:procedures`, `hub:integration-batches`, `hub:github-job-links:v6843`, `hub:github-unsent-drafts:v6843`; generation history `grok_studio_history`, `grok_studio_prompts`, `grok_studio_system_prompts`; spend `grok-studio-xai-spend`, `grok-studio-gpt-spend`; `grok-studio-projects`; models `locai:model-preferences:v1`, `locai:model-discovery:v1`, `locai:model-tombstones:v1`; TIA `locai:tai:*:v1` keys (persona, mic, brains, cloud lanes, action records, minutes, pcc usage); Test Lab view `test-lab:view:v1`; Decision Lab view `locai:decision-lab:view:v1`; Gemini `locai:gemini:*`; `locai-mcp-servers`. A provider key is a cookie or a browser setting (`xai_api_key` cookie), never a file in the repo.
- **macOS Keychain:** the GitHub token for the publisher (`scripts/github/credentials.mjs`). Native apps hold their own macOS permission identity (microphone, camera, screen, Calendar and so on).
- **Launcher files:** `.env` beside `package.json` (keys such as `XAI_API_KEY`, `COMFY_DIR`, `LOCAI_*` settings; read by `scripts/dev-local.mjs` and `scripts/with-app-env.mjs`); `~/locai-governor/` (the Governor's Python environment); model and voice installs are the owner's (house rule 5).
- **Not on the Mac:** CI evidence goes to GitHub Actions artifacts (14-day retention); probe receipts post to issue #101; nothing evidentiary is committed (house rule 8).

## 7. Tests, probes, CI

- `tests/<suite>/`: permanent suites (`artifact-contracts`, `bench-integrity`, `exact-models`, `hub-execution`, `live-session`, `mounted-ui`, `planner-routing`, `pricing`, `provider-wire`, `storage-integrity`, `surface-parity`, `ui-honesty`, `work-queue`, and others); shared helpers `tests/support/`. Script tests: `scripts/**/*.test.mjs`.
- `scripts/quick-lane.mjs`, `scripts/test-impact.mjs`, `scripts/run-suites.mjs`, `scripts/boot-check.mjs`, `scripts/check-no-artifacts.mjs`, `scripts/preflight.mjs`: the lanes and checks (see `docs/TESTING.md`).
- `scripts/probe/`: the probe kit for the owner's Mac: `probe.mjs` (CLI), `probe-list.json` (stages and steps), `probes/` (the steps), `kit.mjs`, `post.mjs`, `receipt.mjs`, `verify.mjs` (see `docs/PROBE_KIT.md`).
- `.github/workflows/`: `sandbox-ci.yml` (the VM; the full check), `lightweight-qualification.yml` (quick lane), `milestone-full-grid.yml` (manual only, Ty dispatches it), `probe-kit.yml`, `probe-receipt-verify.yml`, `native-preflight-macos.yml`, `screen-geometry-diagnostic.yml`, `v687-desk-visual.yml`, and the archive and modernization workflows.
- `server/` and `migrations/auth/`: the optional hosted-preview auth middleware.
- `docs/`: `HOUSE_RULES.md`, `TESTING.md`, `DESIGN_RULES.md`, `PROBE_KIT.md`, `TEST_DISPOSITION.md`, `OS_UPGRADE.md`, `architecture/TAI_BROKER_PROTOCOL.md`, `architecture/macos27-seams.md`, `build-contract/<version>/` (one folder per build).

## 8. Status, reading order, archive branches

- **State:** v6.8.8.5 "Intake" is in progress on `claude/trusting-bardeen-2ywdhk` (session 1 done, Checkpoint 1 next). v6.8.8.4 "Turn" is merged to `main` at `bad3468c` (PR #120). NOT RELEASED, NOT QUALIFIED until Ty verifies it on his Mac. The next build is v6.8.8.5; its kickoff is its plan, and `docs/build-contract/v6.8.8.4/CLOSEOUT.md`'s Carried list is its starting point.
- **The Hub:** its repository job is not finished. The path below the page was proven (probe `build-1`), but a Hub job has not yet changed LocAI's code; the first real one stopped at the writer. "Integrate with the Hub" cannot finish until v6.8.8.5.
- **Always read:** `docs/HOUSE_RULES.md` (rules 1 to 20; they win over any plan), `RESUME.md` (status, next steps, questions for Ty), this page. `BUILD_STATE.md` is gate by gate.
- **Read when the gate touches it:** `docs/TESTING.md` (pre-push rule, quick lane, closing a build; before writing or registering a test), `docs/DESIGN_RULES.md` (UI work), `docs/PROBE_KIT.md` (probes), `docs/TEST_DISPOSITION.md`.
- **Older docs:** the old architecture, contracts, state-and-direction and history master docs stopped at v6.8.5.1 or earlier and live on `archive/build-contracts-to-v6.8.8.4` at the same paths. Do not trust them; this page replaces them.
- **Archive branches** (same paths as in `docs/build-contract/`; a link into one works as `https://github.com/tylerboor-gif/LocAI-Studio/blob/<branch>/<path>`): `archive/build-contracts-to-v6.8.8.4` (v6.8.8.3's folder, v6.8.8.4's superseded gate reports, the four old master docs), `-to-v6.8.8.3`, `-to-v6.8.8.2`, `-to-v6.8.8.1` (each the folder before it plus that build's superseded gate reports), `-to-v6.8.8` (build folders v6.8.6 to v6.8.7.5 and older), `archive/evidence-pre-v6873` (evidence and contracts before v6.8.6), `archive/locai-pre-modernization-v6.8.6` (the original v6.8.6 tree).

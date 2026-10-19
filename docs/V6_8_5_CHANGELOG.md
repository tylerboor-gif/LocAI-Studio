# LocAI v6.8.5 changelog — TAI native nervous system

Status: INDEPENDENTLY QUALIFIED DEVELOPMENT BASELINE / OWNER-ACCEPTED WITH DOCUMENTED MAC-NATIVE EXCEPTIONS / NOT AN OFFICIAL PACKAGED RELEASE.

Version 6.8.5 source `0a557f3108c9a535645a1ad70fd67cb7c952b0c9` is the owner-authorized development baseline. It builds on qualified v6.8.4.3 (`de3a459`); `docs/build-contract/v6.8.5/HANDOFF.md` holds the detail and test results.

## M0 — Gate D and owner decisions

- Gate D remote-verified lane: already present on `main` (commit `bd8cd93` is the owner's patch byte-for-byte). Added `tests/work-queue/gate-d4-adversarial.ts`, one named check for each of the twelve D4 cases; all fail closed. The live publisher (D5) stays off.
- Version set to 6.8.5; release manifest registers the new focused test.
- Owner decisions for v6.8.5 recorded in the constitution's §7 register; §1 checkpoint refreshed.

## M1 — Native spine

- Two background Mac apps of TAI's own: **LocAI Voice** (speech, migrated from the v6.8.3 helper) and **LocAI Senses** (future senses; answers capabilities). Built with `swiftc` by `scripts/tai-native/build.sh`, signed with `LocAI Local Code Signing` when present.
- Broker protocol v1 over a private Unix socket with per-launch tokens, version check, 1 MiB frames, deadlines, cancel and a receipt for every call (`docs/architecture/TAI_BROKER_PROTOCOL.md`). The launcher supervises both apps with a heartbeat and restarts with backoff.
- On the Mac, Test Lab speech now runs through LocAI Voice, so the microphone permission belongs to TAI instead of Terminal. The old helper stays available with `LOCAI_TAI_VOICE_PATH=legacy` until Mac loop A passes.
- Test Lab gains a **TAI native** rail section: main-thread stall monitor (badge over 250 ms with the responsible script), native app status and receipts, and the Acceptance panel with Mac loop A checks and an exportable report.
- `npm run tai:native-check` builds, launches and checks both apps and writes `.locai/native/report.json` for the owner to upload.

## M2 — Contracts, one persona, instruction registry

- Versioned brain, capability, memory and persona contracts; a manifest for every brain.
- One TAI persona (`src/utils/tai/persona.ts`) rendered full for Qwen, compact for Apple Intelligence and realtime-voice for Grok and Gemini. The three separate "You are TAI" prompts are gone.
- Every instruction a model receives is listed under Account → Core system prompts; personality, spoken style, your style overlay and the Governor questions are editable, the rest are shown read-only with the reason.

## M3 — Apple Intelligence brain

- LocAI Senses gains Apple's on-device model (readiness, sessions, streaming, typed decisions, prewarm, compaction on overflow, guardrail refusals reported as such).
- New Test Lab choices: **Qwen + Apple Intelligence** (Apple routes each turn and answers simple ones), **Apple Intelligence · on-device**; the previous pipeline stays as **Qwen + Apple voice (control)**.
- The transcript shows who answered and how long routing took.

## M4 — Telemetry and benchmarks

- One record per TAI turn on this Mac (stage timings, route, who answered, outcomes, environment fingerprint) in a local SQLite store with retention, export and clear. Notes and rehearsals are not recorded. Raw audio is never stored.
- Test Lab panels: live Apple Intelligence indicator, Intelligence summary, TAI activity (decisions, ratings, pins), Apple probe, seven benchmark suites with export and compare across macOS builds.

## M5 — Typed routing and adaptation

- Apple's model makes one typed decision per turn (intent, fast-lane suitability, fresh information, reasoning depth, frontier need); LocAI's keyword rules are the fallback when Apple is unavailable.
- Every decision is recorded. When Apple-answered turns about an intent are re-asked, corrected or rated low too often, that intent moves to Qwen and the change is logged with its evidence. You can pin any intent.
- Decision Lab gains a **Routing** view: rule changes, thresholds, pins, decision history and dry-run replay.
- Acceptance panel: Mac loop B checks (Apple model, telemetry, benchmark baseline, natural barge-in). `npm run tai:native-check` reports Apple model readiness.

## Completed native capabilities and voice closure (M6–M10)

- LocAI Senses provides consent-bound camera smoke, screen/OCR, Spotlight and eligible calendar capabilities through the existing broker; tool approval and consent remain explicit. Native memory persists on this Mac and supports automatic recall through the existing retrieval conductor.
- Ambient listening has an explicit Hey Ty opt-in, privacy-preserving rejection diagnostics and bounded consent. Always on/background presence is implemented under the existing host lifecycle. Neither capability's implementation alone establishes Mac-native acceptance.
- The shared native turn engine handles reply-scoped barge-in, signal levels and noise-floor adaptation. TAI Tuning adds live voice calibration, Apply/Revert/Restore defaults and saved calibration at safe turn boundaries, without changing consent or financial authority.
- M10 speed baselines completed; some warm-run measurements are unavailable. Natural barge-in works in all three local modes, with imperfect first-attempt reliability. Qwen memory recall was owner-observed, but the automated recall check did not complete.

## Qualification and baseline disposition (owner-authorized)

- Exact qualified source: `0a557f3108c9a535645a1ad70fd67cb7c952b0c9`. Independent uncached result: **291/291 executable tests PASS, 17/17 blocking suites**, zero failed/unknown/skipped/reused/unrun. Version, typecheck and build PASS. This is historical qualification of v6.8.5, not qualification of a later corrective source.
- **OWNER-ACCEPTED DEFERRED VERIFICATION — NOT PASSED, NOT FAILED:** (1) full ambient music rejection, unaddressed speech, consent expiry/disarm and lifecycle (Hey Ty did elicit a spoken response); (2) Logic Pro coexistence on the studio setup; (3) Always on in actual background operation. Keep evidence requirements tracked in #1/#48 and relevant #18/#60; no Mac audio stability or absence-of-dropouts claim.
- Prior BLOCKED environment reports and qualification receipts remain historical records, unchanged. No official release/tag or packaged desktop release is implied.

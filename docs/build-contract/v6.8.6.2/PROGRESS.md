# v6.8.6.2 Track M — progress

**Current gate: S — STOPPED for the owner's smoke results.** Gates 0, A–G, H0 and I are built and pushed. The owner follows [SMOKE_PANEL.md](SMOKE_PANEL.md) on the Mac and pastes back the panel's **Copy results** JSON plus anything noticed in plain words. Resume step after the paste: fix only what the results show (at most two rounds; a check-4 failure caused by the 26.5 `Tool` protocol is escalated, not worked around), then Gate H.

### Handoff note (session limit, 2026-10-31)

- **Pushed in this commit:** the whole Gate S panel and checks, fixture twins, the `verifyAfterAct` retry fix, the narrow-window fix below, `SMOKE_PANEL.md`, and the browser evidence captured so far. Typecheck exit 0; preflight PASS (370).
- **Narrow-window fix (cramped TAI Tuning areas):** at 390 px the TAI Tuning workspace got ~74 px because the navigation column kept its width. `src/styles/75-v6862-capabilities.css` now applies the v6.8.6.1 voice studio's established rule to "What TAI can do" and "TAI Activity": below 600 px, while either area is open, `.app-shell` sets `--sidebar-w: 0px` and hides `.sidebar` (TAI Companion restores it). Measured after the fix: TAI Activity 290 px wide at a 390 px viewport (was 66 px). **Not fixed (pre-existing, outside this build):** Personality, Diagnostics and Appearance are still ~74 px at 390 px; a separate task was suggested to apply the same rule to the whole Tuning workspace (`[data-tai-tuning]`).
- **Screenshots incomplete:** the re-capture after the narrow fix finished light-1440 and light-800 only (no page errors, no horizontal overflow); light-390 is partial and dark-1440/800/390 were not re-captured. Resume: start `screens/fixture-launcher.mjs` and Vite on port 5179, then run `node docs/build-contract/v6.8.6.2/screens/capture.cjs http://127.0.0.1:5179` for all six (each run rewrites `index.json` with that run's rows only; restart the launcher before a full run, since leftover fixture state triggers duplicate-guard stops).
- **Not yet re-run since the last commit:** the dependency sweep for the Gate S files (`TaiConversation.tsx`, `TaiAppHost.tsx`, `TaiShortcutsPanel.tsx`, `TaiCapabilitiesView.tsx`, `verify.ts`, `fixture-senses.mjs`, `fixture-shortcuts.mjs`, `75-v6862-capabilities.css`). Run it first on resume (every test whose bundle includes a changed file).

### What the owner runs and pastes back

1. One time: build **“TAI Read Note”** in the TAI Shortcuts folder (steps at the top of SMOKE_PANEL.md).
2. `git pull`, then `npm run tai:native-build`, then `npm run tai:native-check`; start LocAI.
3. Arm "Read upcoming calendar events" (Decision Lab → Native capabilities).
4. Test Lab → TAI → fold **“v6.8.6.2 Smoke (temporary)”**; start a **Qwen + Apple Intelligence** session.
5. **Run all checks**, then 1b, 3, 4, 5, 6 (then Delete), 7, 8, 9, 10, 12; end the session; 13. Mark the *Needs owner look* rows.
6. **Copy results** → paste here, with anything you noticed.

- Branch: `claude/charming-lamport-pm1y90` (session-pinned; logical `feat/v6.8.6.2-capability-contract`). No rebase, no force-push.
- Baseline: `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` `9b8a964` + Track I). Track I's "merge Track I first" step is skipped (already merged, per the owner).
- Inventory, placeholders and the baseline exceptions: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md).

## Gate status

| Gate | State | Commit |
|---|---|---|
| 0 | done | (this commit) |
| A | done | see git log ("Gate A") |
| B | done | see git log ("Gate B") |
| C | done | see git log ("Gate C") |
| D | done | see git log ("Gate D") |
| E, F | done | see git log ("Gates E and F") |
| H0 | built with E/F (`TaiCapabilitiesView.tsx`) | same |
| G | done | see git log ("Gate G") |
| S | panel built; STOPPED for owner results | see git log ("Gate S") |
| H | not started | |
| I | done (Track I) | `fd4606c` and earlier; see [TRACK_I_PROGRESS.md](TRACK_I_PROGRESS.md) |

## Decisions

| ID | Decision |
|---|---|
| D-01 | Work on the session branch `claude/charming-lamport-pm1y90`; `feat/v6.8.6.2-capability-contract` is the logical name in every v6.8.6.2 document. |
| D-02 | Baseline exceptions: five recorded, none touches what Track M rebuilds → proceed (GATE_0_INVENTORY.md). The four v6.8.6.1 owner-Mac items are carried forward unchanged. |
| D-03 | **Version bumped to 6.8.6.2 at Gate 0.** `scripts/check-version.mjs` only requires `package.json` and `src/types.ts` to agree, so a development bump is permitted. `package.json`, `package-lock.json` (top-level and `packages[""]` only) and `APP_VERSION` move together. |
| D-04 | **6.8.6.2 release manifest** created at Gate 0 (`src/utils/bench/suites.ts`). `scripts/preflight.mjs` admits a test beyond the protected v6.8.6 baseline only if the manifest of `package.json`'s version lists it, so the 6.8.6.2 manifest carries v6.8.6.1's 17 focused files forward (one shared `V6861_REGRESSIONS` list, also used by the 6.8.6.1 manifest, unchanged in content) plus `tests/model-discovery/batch-integration.tsx`. Every new Track M test is added to it as it lands. All 17 permanent suites stay blocking. Preflight: green. |
| D-05 | **Current handoffs rewritten at Gate 0** (short, not appended): `BUILD_STATE.md`, `RESUME.md`, `docs/LocAI_START_HERE.md`. The bump makes the version-scoped handoff contracts (`owner-plan-authority`, `v6842-*-engineering-handoff`, `check-current-authority.py`) read 6.8.6.2 artifacts, so these name 6.8.6.2 with exactly one lifecycle token (`QUALIFICATION IN PROGRESS / NOT RELEASED`). They are rewritten again at closeout. `RETIREMENT.json` lists all three as consolidated, so `check-current-authority.py` accepts the rewrite (AUTHORITY_PASS). |
| D-06 | Version artifacts the handoff contracts require, created minimal and honest: `docs/V6_8_6_2_CHANGELOG.md`, `docs/V6_8_6_2_ISSUE_STATUS.md`, `docs/build-contract/v6.8.6.2/HANDOFF.md` (stub until Gate H), `docs/qualification/v6.8.6.2/FINAL_QUALIFICATION.md` (lifecycle placeholder, records no result), a v6.8.6.2 entry in `src/pages/Releases.tsx`, and `docs/qualification/current.json` (`version` 6.8.6.2; `current_work` describes this build; the v6.8.6.1 block is kept as `previous_work_v6861`; every other block untouched). |
| D-07 | The frozen plan is committed as `docs/build-contract/LocAI_v6_8_6_2_CAPABILITY_CONTRACT_VERIFICATION_ACTIVITY_LEDGER_BATCH_INTEGRATION_BUILD_PLAN_2026-10-29.md` (SHA-256 `da1a50c7…cbb6`). |
| D-08 | Capability placement: TaiCapability is added to the existing CapabilityContract v1 (`contracts/capability.ts`), code-declared records in `capabilities/declared.ts`, composed by `capabilities/resolve.ts`; model facts and costs are references, never copies (GATE_0_INVENTORY.md "Placement decision"). The owner-decision register row is added at closeout. |
| D-09 | Calendar intent: not added to `DEFAULT_FAST_SET`; Apple-eligible in hybrid only while "Let TAI decide" is on and the calendar read tool is offered. |
| D-10 | Settings home for "What TAI can do" and "TAI Activity": TAI Tuning areas. |
| D-12 | Capability switches live with the existing approval stores: shortcuts on their own rows in `shortcutPrefs` (`locai:tai:shortcuts:v1`, additive fields); the cloud lanes' switch is `cloudPrefs.appleCloud`; native senses keep consent in the launcher ledger; "Let TAI decide" and the on/off of the other code-declared capabilities are one additive field in the same shortcut-approvals document (TAI's existing owner-approval store for actions). No new store. |
| D-11 | Calendar undo: smallest extension `calendar.deleteCreated` (TAI-created event id only, per-use grant, always asks), with Gate E. |

## Gate A (2026-10-31)

- `contracts/capability.ts`: TaiCapability, JsonSchemaLite, VerificationSpec, DuplicateKeySpec, EvidenceExpectation, added to CapabilityContract v1 (version stays 1). The plan's field list is kept, plus `enabled` (the switch) and `sources` (per-field provenance). `effect` may be `'unknown'` only for a shortcut without a tool card (§6).
- `capabilities/policy.ts`: the table (`EFFECT_POLICY`), `deriveApproval` (stricter-only), `policyNeedsAsk`. Changing the policy later is a data change.
- `capabilities/declared.ts`: 23 code-declared capabilities (host rules, scribe/minutes, Notes, Projects, native senses, conductor retrieval, memory, cloud lanes, Hub escalation declared and unavailable). Create-class defaults are the v6.8.6.1 behavior, so migration keeps parity (e.g. `mic.choose` free; calendar create asks through its preview card).
- `capabilities/resolve.ts`: pure `resolveTaiCapabilities(inputs)` + `loadCapabilityInputs()` (reads native capabilities, consent, shortcut approvals, cloud prefs, reserved-shortcut presence cached 30 s).
- Switches (D-12) in `shortcutPrefs.ts`: `letTaiDecide`, `capabilitiesOff`, per-row `enabled`.
- Test: `tests/live-session/v6862-capability-contract.ts` (8 assertions, claim `v6862.capability_contract`), registered in the 6.8.6.2 manifest and `SUITE_INTENT["live-session"]`.
- Checks: typecheck exit 0; the new file PASS; `v686-owner-shortcuts`, `v686-shortcuts*` (with `LOCAI_SWIFTC`), `plan-intent` PASS; preflight PASS (363).

## Gate B (2026-10-31)

**Dispatcher** `src/utils/tai/capabilities/dispatch.ts`: `dispatchCapability({ id, args, requestedBy, turnId, signal, approve?, confirmation?, exec? … })` runs phase 1 in the plan's order and returns `pendingVerification` (phase 2: verification, Activity Ledger, memory — hooks filled by Gates E/F via `onCapabilityPhase2`, `setDuplicateGuard`). Bindings register with `registerCapabilityExecutor(handler, fn)`; a module may inject its own binding (`exec`, dependency injection for tests); a model can neither inject one nor skip readiness. One run per id. Native-backed capabilities read the launcher's manifests and consent fresh for each run (the v6.8.5 calendar path did the same each calendar turn); host rules resolve synchronously, so approval cards still appear in the same tick as before.

**Migrated (recognizers unchanged):** `nav.open` (navIntent), `mic.choose` (micIntent), `shortcut:<name>` and `shortcuts.refresh` (ownerShortcuts; recipes stay conversational), `cloud.apple-cloud` / `cloud.macgpt` (at `runCloudLane`, so explicit, automatic, selected-MacGPT and recipe runs are all governed), `memory.recall` (withMemory), `memory.remember` (learner), `scribe.start` (withScribe), `minutes.project-save` and `minutes.notes-send` (minutesDelivery), `retrieval.weather`, `retrieval.governor-advice`, `sense.spotlight.search`, `retrieval.locai-source` (qwenConductor, each keeping its card), `sense.look` (look.ts `captureLook`, the single capture point), `sense.calendar.read` / `.create` / `.delete-created` (calendar.ts). Voice-engine selection is a settings control, not a conversational capability, and is not migrated.

**Calendar consolidation:** `senseContext.ts` no longer prefetches 7 days/10 events. A calendar turn reads through `sense.calendar.read` for the days the owner names (`senses/calendarRange.ts`: today, tomorrow, weekdays, "next week", "the 14th", "November 20", "in N days"; nothing named = the v6.8.5 window, same text). `CalendarModule.upcoming` takes an optional `start`/`end` (≤ 90 days; default unchanged); `create` returns `eventId`; new `deleteCreated` (only events this Senses app created since it started) behind the new per-use consent `calendar-delete` bound to that id (consent.mjs). The fixture twin matches. Swift: owner-Mac compile is VERIFY (EventKit `eventIdentifier`, `event(withIdentifier:)`, `remove(_:span:)`).

**Parity:** the 18 wrapper-exercising files (plus 5 look files) were run before any change (18/18 PASS) and after (23/23 PASS). Test rewrites, each recorded:

| ID | File / assertion | Why |
|---|---|---|
| R-01 | `live-session/v686-owner-shortcuts.ts` `v686.d.run_by_chat_free_and_unapproved` | Plan §6: a shortcut approved without a tool card has an unknown effect and asks every time. The assertion "Run freely runs at once" now gives the shortcut a tool card (read) first; the no-card path is proved in Gate C's test. |
| R-02 | same file, `v686.d.non_text_and_synced_failure` | Same rule; tool cards (create) added for `Make QR` and `Set Focus (iPhone)`. |
| R-03 | `live-session/tai-senses.ts` `v685.m6.hybrid_reads_calendar_only_when_armed` | The question said "tomorrow" but expected today's fixture event, which only the fixed 7-day prefetch returned. The question now names no day (the default window is exactly the v6.8.5 one); named days are proved in `v6862-dispatch.ts`. |

**New prompt (justification):** a legacy shortcut (approved before tool cards) now asks "Run X? Say yes, or tap Run." every time until its tool card is completed — required by plan §6 (an unknown effect could be a send). Nothing else gained a prompt.

**Latency:** fixture medians of added phase-1 overhead are 0.03–0.07 ms per migrated capability (budget 20 ms). Not measured here: the loopback reads of manifests/consent for native-backed runs on the owner's Mac (smoke check 1b).

**Tests:** `tests/live-session/v6862-dispatch.ts` (10 assertions, claim `v6862.dispatcher`), registered.

**Dependency-aware sweep:** every test whose esbuild bundle includes a file changed in Gate B (93 files, selected by bundle inputs; not the grid): 91 PASS on the first run. Two FAIL, both fixed: `v686-owner-shortcuts` panel row index (R-04, below) and `storage-integrity/v6861-tai-library` ("network was used": the dispatcher had started a background launcher read for a host-only capability; host rules now never touch the launcher — a real defect, fixed in the dispatcher, not the test).

## Gate C (2026-10-31)

- Tool cards (`shortcutPrefs.ts` `ShortcutToolCard`, `setShortcutToolCard`, `validToolCard`): stored on the approval row (same store, exact-name key); a tampered card in storage is dropped; reserved shortcuts never appear in the list, so never get cards.
- Resolver (`fromShortcut`): effect from the card; read → auto once approved (Ask first tightens to ask); create → the approval (free/ask); send/delete → always-ask; spend → refused (listed, cost basis billed); no card → unknown, always-ask, never model-callable. Model-callable only for read cards with no/text input and text output; the card's one line is the model-facing description; verify-with becomes the capability's `VerificationSpec` (independent channel).
- A spend shortcut is refused at once ("Spending arrives in a later build."), not asked first: a question that can only end in a refusal is noise.
- File input: `fileInputProblem` — an absolute path, no `..`, inside a folder the owner chose (Spotlight folders in the consent ledger); otherwise TAI says why and nothing runs.
- The reserved verifier shortcut **TAI Read Note** (`READ_NOTE_SHORTCUT`, auth kind `read-note`) is reserved like the Notes lane: never approvable, never a tool.
- UI (`TaiShortcutsPanel.tsx` + `TaiToolCardEditor`, styles `src/styles/75-v6862-capabilities.css`): approving a shortcut without a card opens the questions inside its row; saved cards show an effect chip (edit on tap); legacy rows show "Add tool details" (title: TAI asks before every run until then); spend shows its plain note inside the card. One primary ("Save tool details") only while editing.
- Test: `tests/live-session/v6862-tool-cards.tsx` (6 assertions, claim `v6862.tool_cards`), registered.

| ID | File / assertion | Why |
|---|---|---|
| R-04 | `live-session/v686-owner-shortcuts.ts` `v686.d.panel` (row index 4 → 5) | The panel lists one more reserved row ("TAI Read Note"), so the owner's rows start one later; the assertion (full name reachable) is unchanged. |

## Gate D (2026-10-31)

- **Swift, Foundation only:** `scripts/tai-native/Senses/AppleToolCalls.swift` — `appleToolDecls` (≤ 8 tools, snake_case unique names, descriptions ≤ 200, ≤ 8 string/enum/boolean arguments), `appleToolBound` (≤ 1,500 characters), typed results (`unavailable`, `refused`, `cancelled`, per-turn limit), and `AppleToolBroker` (emit one toolCall chunk, await `toolResult`, per-call deadline 10 s default, bounded 500 ms–30 s, ≤ 4 calls per turn, session-bound answers, `endTurn` resolves pending calls as cancelled). **Linux simulation:** `scripts/tai-native/apple-tools-sim.mjs` + `tests/support/apple-tools/scenarios.swift`, 10 scenarios, all correct on Swift 6.2; `npm run tai:apple-tools-sim`; added to `scripts/preflight.mjs --native` (now eight simulations).
- **Swift, Apple framework (owner-Mac VERIFY):** `AppleModelModule.swift` — `open` takes `tools` (+ `toolDeadlineMs`), builds one `AppleDynamicTool` per declaration (`Tool` with a dynamic `GenerationSchema`; `call` asks the broker; the chunk goes to the session's active respond call on the main queue), keeps tools across compaction; new op `toolResult`; manifest lists `toolResult` and `tools: { supported, limits }`. `swiftc -parse` clean on Linux. If the 26.5 `Tool` protocol differs, the adapter changes and execution stays in TypeScript (escalate, do not move execution into Swift).
- **Fixture twin:** `fixture-broker.mjs` appleModel mirrors the bounds, deadline, limit, typed results and abort; the fixture model calls tools on `TOOLCALL:<name>{json}` markers or on calendar questions (passing a YYYY-MM-DD it sees). Async module calls fail their call, never the broker.
- **TypeScript:** `capabilities/appleTools.ts` (`appleToolList` from the resolver snapshot, `appleToolName`, `renderAppleToolResult`, `answerAppleToolCall` → dispatcher), `capabilities/bindings.ts` (`shortcut.run`, `projects.files.list`), Spotlight's default binding in `senses/spotlight.ts`. `appleBrain.ts` `tools: true` declares them at open (from the cached snapshot; the native cache is refreshed in `prepare` and after each reply, so nothing is added before TAI speaks), answers toolCall chunks, records `route.tools` (counts only). `host.ts` turns tools on for the hybrid's Apple brain and for Apple Intelligence mode.
- **Routing (D-09 implemented):** in the hybrid, a `calendar` turn goes to Apple only when its session declares `calendar_read`; a file-finding turn goes to Apple only when it declares `spotlight_search` (folders chosen = consent in place; Apple searches without a card, per "reads never prompt"); otherwise both route exactly as before (Qwen; Spotlight with its card).
- **Test:** `tests/live-session/v6862-apple-tools.ts` (8 assertions, claim `v6862.apple_tools`), registered.

## Gates E and F (2026-10-31)

Built together: the duplicate guard and verification records both need the Activity Ledger.

- **Activity Ledger store** `scripts/tai-store/activity.mjs` (node:sqlite + JSONL journal, the memory.mjs pattern), mounted at `/tai/activity/` in `scripts/locai-tai-services.mjs` (fixture mode uses a temp dir; `LOCAI_TAI_ACTIVITY_DIR` overrides). Entries never edited; verification/undo/notes are appended events folded into the current view; `money` must be null; `globalLedgerRefs` are receipt ids only; deletion is explicit (or the owner's retention), journalled without text. Browser client `src/utils/tai/activity/client.ts`.
- **Phase-2 pipeline** `capabilities/phase2.ts` (installed once by `TaiAppHost`): Activity entry for every non-read run/refusal/decline/duplicate stop → verification (`capabilities/verify.ts`) → chip → one follow-up line → verified-outcome memory (`capabilities/verifiedMemory.ts`). Duplicate guard: Activity Ledger lookup bounded to 300 ms (phase 1). No v1 capability declares a slow `precheck`.
- **Verification** `capabilities/verify.ts`: predicates, `postcheckArgs` (independent channels), `verifyAfterAct` (retry, conflict → needs-owner-look), chip store (`setVerificationChip`), `followUpLine`, `onVerificationFollowUp`. The host speaks the line through the live voice session's existing host-line path (`scribeSession.sayHostLine`, the same path scribe uses for its recap); a text session shows it in the turn row only.
- **Notes**: `senses/notes.ts` registers `minutes.notes-send` (any text through "TAI Save to Notes") and `notes.read` ("TAI Read Note", auth `read-note`); "TAI, save this to Notes: …" / "save a note: …" is a conversational request in `withScribe` (reply "Saved it to Notes."); a repeat within 10 minutes asks "You already have “…” from … Do it again?" and only the owner's yes saves it again; the minutes card shows "Send again" after a duplicate stop.
- **Calendar**: the preview card shows the duplicate question ("Add it again" / "Keep the one I have") and the verification result; TAI Activity offers undo for a created event (always asks; deletes only an event this Senses app created since it started, D-11).
- **Memory**: `MemoryContract` source `tai-verified` (additive); `memory.mjs` guard (verifier-only, must cite a verified Activity entry, no edits, learned-log entry by `verifier`); TAI memory panel shows the Verified badge, hides Correct, and says the Activity entry stays when the memory is deleted.
- **UI**: `TaiVerificationChip.tsx` (render prop into TaiConversation's turn row; TAI's own components still import no launcher transport), `TaiActivityLedger.tsx` and `TaiCapabilitiesView.tsx` as TAI Tuning areas ("TAI Activity", "What TAI can do"). Styles appended to `src/styles/75-v6862-capabilities.css`. *Mistake caught and corrected:* the first draft of the Activity view was written over the existing `src/components/TaiActivityPanel.tsx` (v6.8.5 decisions panel); it was restored from git within minutes and the new view is `TaiActivityLedger.tsx`. The 22 tests that mount the original were re-run: all PASS.
- **Tests:** `tests/live-session/v6862-verification.ts` (8), `tests/storage-integrity/v6862-activity-ledger.ts` (6), `tests/mounted-ui/v6862-capability-surfaces.tsx` (4), all registered.

| ID | Decision |
|---|---|
| D-13 | With Spotlight folders chosen (consent in place) and Let TAI decide on, a file-finding turn in the hybrid goes to Apple, which searches through its tool without a card ("reads never prompt", §4.2). Without folders, or with the switch off, it is the Qwen conductor's carded path exactly as before. |
| D-14 | An action without a verifier is recorded as "Unverified · no verifier" in TAI Activity, with no chip and no spoken line (a line after every mic change or memory note would be noise; the record stays honest). Chips and the one follow-up line are for verifiable actions. |
| D-15 | A failed act is already said in TAI's reply; its chip shows Failed with no second line. |
| D-16 | A verified-outcome memory is never edited (delete only), so it cannot drift from what was verified. |

**New prompts (justification):** the duplicate guard's "Do it again?" (plan §8.3) and the calendar undo's "Delete … from your calendar?" (delete always asks, §4.2). Nothing else.

## Gate G (2026-10-31)

- `persona.ts` truthfulness now separates the two truths: the model has no authority of its own; LocAI performs approved capabilities, and TAI may offer them, ask for one and report what LocAI did with its check ("confirmed" only when verified). Every earlier protection is kept word for word or tightened (no claimed actions LocAI did not perform, no invented external facts, no tool markup, the missing-capability rule).
- `behaviorContract.ts` "Tools remain off." → "Tools remain off inside the model itself: it cannot act on its own. Only LocAI performs approved capabilities, under the owner’s approval rules, and nothing can spend money." (true for every full-persona brain; the Apple model's tools are LocAI's read capabilities, described in its compact facts). `compactBoundaries` adds "Only LocAI acts, under the owner’s approval rules".
- Capability facts from the resolver snapshot (`capabilities/personaFacts.ts`): `fullCapabilityFacts` (Qwen; the host passes it to every Qwen responder/conductor) and `compactCapabilityFacts` (Apple; ≤ 6 short lines naming groups; used when the Apple brain has tools, i.e. in production). Switched-off, unready, refused and spend capabilities are absent; internal plumbing is not offered.
- Brain facts: "this conversation does not leave it" is qualified (full: approved look-ups send only their own details to the named service; a deep question may go to Apple Private Cloud Compute when Apple Cloud is on; compact: one short clause).
- Spotlight without chosen folders now resolves to refused (it cannot run; the conductor's card exists only once folders are chosen). The Gate A test's assertion was updated with that reason (my own test).
- Instruction registry: `capabilities/declared.ts` and `capabilities/appleTools.ts` are listed (their descriptions are model-facing tool text) — found by `tai-persona-registry.tsx` in the Gate E/F sweep.
- Test: `tests/live-session/v6862-persona-truth.ts` (5 assertions, claim `v6862.persona_truth`), registered. The identity-sentence and registry tests pass unchanged.
- Sweep: 153 dependency-selected files, all PASS.

| ID | Decision |
|---|---|
| D-17 | The compact (Apple) persona with capability facts stays under 1,700 characters (about 425 tokens of Apple's 4K context); without facts it stays under the v6.8.5 bound of 1,400 (checked by the existing test). |

## Gate S (2026-10-31)

- Temporary panel `src/components/TaiSmokeV6862.tsx` + checks `src/utils/tai/v6862Smoke.ts`, mounted as the "v6.8.6.2 Smoke (temporary)" fold in TAI's rail (`TaiConversation` prop `smokePanel`, passed by `TaiAppHost`); Run all checks, per-row Run, owner Pass/Fail/Unknown, raw diagnostics, Copy/Save results; reports carry scalars, ids and LocAI's own smoke items only (`smokeReportProblems`). Styles in `75-v6862-capabilities.css` (marked temporary). All of it is removed at Gate H.
- 13 checks + 1b as the plan lists them (SMOKE_PANEL.md). Check 1b measures the dispatcher's added phase-1 time per turn directly (median < 50 ms, max < 150 ms) and shows first-audio times; no v6.8.6.1 run is possible in the panel, so the comparison with v6.8.6.1 receipts is by ear or telemetry (said in the row). Check 11 is pure fixture (two packets, one approval summary, Combine with one excluded): no Hub job, no spend.
- `verifyAfterAct` now announces "checking again" when a postcheck could not run and a retry is declared (found by a fixture run of check 7).
- Fixture twins: `fixture-shortcuts.mjs` adds "TAI Read Note" (reads back the last fixture save; `--behave read-note-shortcut`, `notes-lost`), `fixture-senses.mjs` passes them through.
- Ad hoc fixture run of the automatic checks against a fixture launcher (not committed): 2 Pass, 7 Pass (after the fix), 11 Pass, 13 Pass, 1 Unknown (fixture mode by design), 9 Fail only because 5–7 had not run there.
- **Browser evidence** `docs/build-contract/v6.8.6.2/screens/` (real Chromium, fixture launcher, both themes × 1440/800/390; see its README): the verification chip (Verified; Unverified with its line) and the duplicate question are the real `TaiConversation`/`TaiVerificationChip` components mounted in the running app page with a fixture session (a live session cannot start in Linux Chromium; labelled in `index.json`); the Shortcuts panel and tool-card questions, What TAI can do, TAI Activity (with the undo confirmation), the Verified memory badge and the smoke panel are the live app. Not captured: Track I's New Models multi-select and batch card (no discovery fixture in this rig; Track I's mounted test covers them).

## Repo rules that override plan habits

| Plan habit | Repo rule (owner kickoff + modernization) | What this build does |
|---|---|---|
| Append to `BUILD_STATE.md`/`RESUME.md` | Short current handoffs, never appended | Rewritten (Gate 0, again at closeout) |
| Free-form claim ids | Versioned `v6862.*` ids, declared in `SUITE_INTENT` and in `CLAIM_MATRIX.md` | Same as Track I |
| Evidence/screenshots/logs under the build folder | No committed raw logs or evidence the operating standards forbid | Results summarized in these docs; screenshots kept small and only where the plan requires them |
| Tests may read build docs | No test may require historical files in the tree | New tests read only source, their own fixtures and the current claim matrix |

## Gate 0 validation (2026-10-31, Linux cloud container, Node v22.23.4, npm with postinstall, Swift 6.2)

| Command | Result |
|---|---|
| Swift pin: archive SHA-256, GPG `VALIDSIG 52BB7E3D…981F`, `swiftc --version` | `Swift version 6.2 (swift-6.2-RELEASE)`, x86_64-unknown-linux-gnu |
| `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` | exit 0 |
| `git fetch --unshallow` | done (the handoff tests read pinned history) |
| `node scripts/check-version.mjs` | `6.8.6.2 ✓` |
| `python3 scripts/check-current-authority.py` | AUTHORITY_PASS |
| `node scripts/preflight.mjs` | PREFLIGHT_METADATA_PASS, 362 tests (was exit 1 on the baseline: the Track I registration) |
| `LOCAI_SWIFTC=… node scripts/preflight.mjs --native` | PASS; all seven native simulations SCRIPTED_PASS on Swift 6.2 (bargein, ambient, voice-input, shortcuts, screen-geometry, scribe, playback) |
| `npm run typecheck` | exit 0 |
| `run-suites --suite bench-integrity` `owner-plan-authority`, `v6842-engineering-handoff`, `v6842-r1-engineering-handoff`, `plan-intent`, `permanent-suites`, `full-release-execution`, `v6821-claim-traceability`, `v684-engineering-handoff` | 8/8 PASS (the two `v6842` files failed on the baseline, D-05) |
| `run-suites --suite model-discovery batch-integration` | PASS |
| `run-suites --suite mounted-ui app-root` (Releases page shows v6.8.6.2) | PASS (first run FAILED: the current-row label needs its owner-smoke disposition; the label now says "Scoped owner-smoke acceptance pending", which is true) |

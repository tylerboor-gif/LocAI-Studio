# v6.8.6.2 Track M — progress

**Current gate: H — COMPLETE; delivered for independent qualification.** The owner accepted Gate S Round 5 on the final corrective reissue `b519079`. The temporary smoke panel and its scaffolding are removed (Gate H step 0), the Round 5 results are committed, and the Gate H final source is frozen ([HANDOFF.md](HANDOFF.md) has its SHA, tree and fingerprint). Release qualification has NOT STARTED: the next step is the independent qualifier ([QUALIFIER_RUNBOOK.md](QUALIFIER_RUNBOOK.md)). Known issue KNOWN-DATE-01 is open and deferred by the owner.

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
| S | **Accepted by the owner** after Round 5 (`b519079`); Rounds 1–5 recorded (`9650647`, `8941602`, `f31b105`, `9fea995`, `b519079`) | see git log |
| H | **done** (panel removed; final source frozen) | HANDOFF.md |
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
| D-11 | Calendar undo: smallest extension `calendar.deleteCreated` (TAI-created event id only, per-use grant, always asks), with Gate E. Gate S R1: the TAI-created ids persist across LocAI Senses restarts (D-18). |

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

## Gate S Round 1 — owner results and the corrective pass (2026-10-31)

### Round 1 results (owner Mac, `9650647bd26bf62b7e70919bbf0074aff7ced4ef`)

The owner ran the panel and reviewed screenshots, native checks, the smoke JSON and conversation exports. The dispositions as handed back (the raw JSON stays with the owner; nothing incomplete is reinterpreted as a pass):

| Check | Round 1 | What was seen |
|---|---|---|
| 1 Native | PASS | |
| 1b Latency | MIXED | The numbers passed, but scripted turns did not complete (navigation incomplete, cancelled operations). |
| 2 Resolver | PASS | |
| 3 Parity | FAIL | |
| 4 Apple calendar tool calling | FAIL | Qwen + Apple Intelligence selected; "tomorrow" and Nov 20 were answered by Qwen with zero calendar tool receipts. The adversarial create did not execute (correct). |
| 5 Notes verification | BLOCKED | "TAI Save to Notes" was not in the owner's TAI folder, although the sidebar listed it. |
| 6 Calendar create/verify/delete | UNKNOWN | Events with unexpected dates and times, including 9 PM where 9 AM was expected; an older "LocAI smoke test" on Oct 18 (not assumed to be Gate S's). |
| 7 Unverified fixture | PASS | |
| 8 Verified memory | BLOCKED | Depends on 5. |
| 9 Activity | PASS | |
| 10 Persona | PASS (owner accepted) | Repeats mandatory authority language; some wording could confuse a model's tool request with LocAI's authority. |
| 11 Batch fixture | PASS | |
| 12 Switches | MIXED | No tools, no calendar reads, persona omitted calendar: all correct. Qwen still offered to check the calendar while it was off. |
| 13 Cleanup | FAIL | |
| Session | — | Qwen repeatedly became unavailable: a cancelled generation exceeded the 2 s grace period and the owned worker was stopped. Earlier Senses heartbeat misses too (relationship unproven). Main-thread stall badge 3,292 ms, 17 stalls. |

### Root causes found in the code

| ID | Cause |
|---|---|
| SMOKE-01 | `turn()` waited only while a reply already existed, and treated `generated` (where every reply starts) as finished, so it returned at once. The next scripted `say()` then interrupted the reply still running (`controller.say` interrupts an active response). 1b passed on dispatcher timing alone. |
| SESSION-01 | The premature turns above are a confirmed source of overlapping cancels: each scripted turn cancelled the previous generation, and a cancelled long prefill can exceed the 2 s grace, which stops the owned worker by design. TAI's own voice reaching the microphone during scripted turns adds barge-in cancels. The cancellation record did not say who asked. The Senses heartbeat link stays unproven. |
| CAL-02 | (1) The hybrid routed calendar turns on `apple.toolNames()`, the tool set frozen when Apple's session opened; arming calendar reading after the session started was never seen, because only an Apple turn reopens the session (chicken and egg). (2) Calendar questions had no deterministic rule, and the keyword fallback had no calendar intent, so "unknown" from the typed router went to Qwen; Qwen then read the calendar only for intent `calendar`. (3) `calendarRange` did not parse `2026-11-20` (the check's own wording), so it fell back to the 7-day window. (4) LocAI's `calendar-read` consent is temporary (end of day, and when LocAI closes); a restart disarms it while macOS's permission persists, and nothing said which one was missing. |
| CAL-01 | Check 6 called `createConfirmedEvent` directly (a confirmation minted with no preview); the duplicate guard looked at Activity history only; check 13 tested `!!smokeState.calendar` (a flag); `CalendarModule.swift` kept created ids in memory only. The 9 PM event: Gate S's check 6 always uses 9:00 AM local tomorrow (`setHours(9)`); the v6.8.5 Decision Lab smoke ("LocAI smoke test") uses the next full hour, so run at about 8 PM it makes a 9 PM event. Neither is assumed to be the Oct 18 event; Round 2 makes every write show its exact local date, time and time zone first, and reads the saved times back. |
| NOTES-01 | The Shortcuts panel listed both reserved Notes shortcuts as fixed rows without ever checking the listing; the minutes card pointed to "the recipe in TAI's Shortcuts panel", which was not there. |
| SWITCH-01 | With calendar reading off, the calendar was absent from Qwen's facts but nothing told Qwen it could not see it, so Qwen offered to check. |
| PERSONA-01 | The boundaries were said twice (before and after the owner overlay), the full facts repeated the truthfulness part's authority sentence ("LocAI, not you, performs actions"), and the compact line "Your tools look things up" reads as the model's own authority. |

### What changed

- **Calendar create and undo (CAL-01).** `CalendarModule.swift` v3 persists the ids it created (ids and saved times only, no titles) in `~/Library/Application Support/LocAI Senses/calendar-created.json` (0600, at most 200), so the undo recognises TAI's own event after a restart; the file grants nothing (each delete still needs the owner's per-use grant for that id). New read op `createdStatus` reports, for TAI-created ids only, whether each still exists with its start/end, plus the default calendar's name and the time zone; an id that is not TAI's is reported as not ours, unread. `create` returns the saved start/end and time zone. `deleteCreated` on TAI's own event that is already gone returns `alreadyGone` (nothing deleted). `deleteCreatedEvent` confirms the delete through `createdStatus` (`confirmedGone`). The duplicate guard now asks `stillExists` (production: the earlier Activity entry's undo target → `createdStatus`): an earlier event the owner deleted is not a duplicate; when existence cannot be checked it still asks. The fixture twin mirrors all of it (persisted ids, persisted "calendar", persisted macOS permission).
- **Smoke check 6** is **Prepare** (shows title, local date, time, time zone and calendar; writes nothing) then **Create** (the owner's click mints the confirmation); the result compares the preview with the saved and read-back start/end. **Delete** asks per event and confirms it is gone. **Check 13** asks LocAI Senses what is left (`createdStatus`); a stale record (deleted in Calendar) is cleared and reported, not counted as a leftover.
- **Calendar reads (CAL-02).** The hybrid routes on `apple.offeredToolNames()` (the current snapshot; the next Apple turn reopens the session with it). A deterministic rule (`calendarReadRequest`) recognises calendar questions (not add/move/delete requests); the keyword fallback knows them too. An Apple calendar answer is held (not streamed) until its tool receipts show `sense.calendar.read` ok; otherwise Qwen answers from LocAI's own governed read and the escalation is recorded ("Apple answered a calendar question without reading the calendar"). Qwen's path reads the calendar for any calendar question. `calendarRange` parses `YYYY-MM-DD` and `M/D`. The capability snapshot carries `access` (macOS permission vs LocAI's temporary consent and its expiry); when reading is unavailable, the turn tells TAI plainly that he cannot see the calendar and why, and not to guess or offer. LocAI's consent stays temporary (no permanent access was added).
- **Smoke runner (SMOKE-01/02).** `smokeTurn` waits until TAI is idle, holds spoken input (`controller.holdSpokenInput`, used only by the panel), sends, waits for a terminal delivery and an idle session, and reports `completed`, `interrupted`, `cancelled`, `timed-out` or `busy-before`; it never interrupts a reply. Checks that need Qwen + Apple Intelligence are **Blocked** in another mode. 1b passes only when all five turns completed and the navigation committed. Check 3 requires Apple Cloud to finish (`answeredBy: cloud`, state `answered`) or reports it Blocked when Apple Cloud is off or not set up; navigation runs last. Every scripted turn records route, tools, senses, cloud and dispatch receipts. One check runs at a time; results live in the runner (localStorage) and survive navigation and reload.
- **Qwen cancellation (SESSION-01).** The safeguard is unchanged (still generating, or no health answer, after the grace period → the owned worker stops; no fallback). New: each cancellation is recorded (`status.cancels`: request id, cause `browser` / `deadline-90s` / `client-disconnected` / `socket-error`, worker ack time, outcome), one grace timer per request, and `lastError` names the request, cause and which condition fired.
- **Notes (NOTES-01).** Each listing records whether every reserved shortcut is present (`reservedPresent`). The panel shows **Installed**, **Missing** (with the owner-built recipe, an Open Shortcuts button, and "LocAI does not create shortcuts for you") or **Not checked**. Checks 5 and 8 are Blocked, naming what is missing, until both Notes shortcuts are listed.
- **Switches and persona (SWITCH-01, PERSONA-01).** Full and compact facts add one "not available right now, do not offer" line for offerable capabilities that are switched off, not on today, or not set up. Boundaries are said once, last, after the owner overlay (the overlay still cannot override them). The duplicate authority sentence left the facts. Compact: "You may ask LocAI to look things up (…); LocAI runs those reads and gives you the result." `personaRepeats()` checks both renderings for any repeated sentence. Check 12 fails on an offer to check the calendar (`OFFERS_CALENDAR`), and its row says the runner flips and restores the switches by itself.
- **Presentation (UX-01, UX-02).** Conversations (retention/history) uses the rail's translucent card style (same controls). Reserved shortcuts are aligned rows (name · role · status), and missing ones are marked as missing.
- **Stalls (PERF-01), attribution only.** Each recorded stall keeps its top three scripts, script vs style/layout time, forced layout, whether the page was hidden during it (a hidden or App-Napped tab reports long frames that are not visible jank), and TAI's state; Diagnostics → Speed has **Copy stall report**. Nothing about rendering or native performance changed. Next step: the owner copies the report after a stall.
- **Background Presence (BG-01).** Unchanged: optional, off unless turned on, not needed for a calendar read; its switch now says so.

| ID | Decision |
|---|---|
| D-18 | LocAI Senses persists only the ids (and saved times) of events it created; `createdStatus` needs macOS permission but no extra LocAI consent, because it reads nothing but TAI's own events. |
| D-19 | A calendar answer from Apple is held until its read is confirmed (not streamed). Calendar turns lose Apple's streaming; in exchange, an unread calendar is never presented as fact. |
| D-20 | LocAI's `calendar-read` consent stays temporary; the owner turns it on again after a restart or the next day. The state is shown, never silently extended. |
| D-21 | `Blocked` is a declared smoke status: a missing prerequisite (mode, shortcut, consent), never a pass and never a fail of the code under test. |
| D-22 | The microphone hold exists only for the smoke runner's scripted turns and is removed with the panel at Gate H; normal barge-in is unchanged. |

**Recorded test rewrites:**

| ID | Test | Why |
|---|---|---|
| R-05 | `live-session/tai-senses.ts` `v685.m6.hybrid_reads_calendar_only_when_armed`; `live-session/v6862-dispatch.ts` `v6862.b.calendar_read_replaces_prefetch` | With calendar reading off they expected no fact at all; the turn now carries an explicit "cannot see the calendar" fact (SWITCH-01). Still no read, no events, no ability claimed. |
| R-06 | `live-session/v6862-persona-truth.ts` `v6862.g.renderings_per_brain` | The compact tools sentence and the full spend fact changed (PERSONA-01); new assertions: boundaries said once, no duplicate authority sentence, no repeated sentence, "not available" for a switched-off capability. |
| R-07 | `live-session/v684-qwen-runtime.ts` (additive) | The cancel-timeout stop now also names its request and cause and is recorded once. |
| R-08 | `live-session/v6862-tool-cards.tsx` `v6862.c.panel_questions` (additive) | Reserved rows: Not checked → Missing (with recipe) / Installed. |

**New test:** `tests/live-session/v6862-gate-s-r1.ts` (8 assertions, claim `v6862.gate_s_r1`): dates and calendar questions; routing on the live tool list with the read guard (held reply, unread → Qwen, refused → Qwen, no tool → Qwen, adversarial create is not a read); smoke turns wait for terminal replies (late reply, busy session, silence, interruption, wrong mode, one check at a time); created events across a Senses restart, an external deletion, a foreign id and an unconfirmed delete; the duplicate guard with the event present / unknown / gone; checks 6 and 13 end to end (Prepare writes nothing, the preview says 9:00 AM, saved and read-back times match, a real leftover fails 13, a stale record is cleared); the Notes prerequisites; stall attribution.

### Round 1 corrective validation (Linux container, Node v22, Swift 6.2 re-pinned: SHA-256 8e3d63a3…c077, `VALIDSIG 52BB7E3D…981F`)

| Command | Result |
|---|---|
| Focused: `v6862-gate-s-r1`, `v6862-persona-truth`, `v6862-dispatch`, `v6862-apple-tools` (with the Swift sim), `v6862-tool-cards`, `v6862-verification`, `tai-senses`, `tai-persona-registry`, `v684-qwen-runtime`, `v6861-closeout` | all PASS |
| Dependency sweep: every test whose bundle imports a file changed since `af98f89` (so the pending Gate S sweep is included), plus tree-scope tests that read or walk those paths; registration-only `suites.ts`/`planIntent.ts` excluded as broad triggers (their tests run explicitly). Selected from the `--analyze` index, not the grid | 152 run: 150 PASS, 2 FAIL, both real defects, fixed and re-run PASS: `v6821-contained-profile` (an unused import broke `tsc -b`, which `tsc --noEmit -p .` does not check) and `v6861-closeout` (Gate S's `smokePanel` prop name is forbidden by v6.8.6.1's closeout test; renamed `v6862SmokeFold`, test unchanged) |
| Every test importing `hybridBrain` / `router` / `appleBrain` (after the last routing change) | 43 PASS |
| `run-suites --suite bench-integrity` (reads the docs) | 19 PASS |
| `node scripts/preflight.mjs --native` | PREFLIGHT_METADATA_PASS, 371 tests; 8/8 native simulations SCRIPTED_PASS |
| `npm run typecheck`; `npm run build` | exit 0; exit 0 |
| `swiftc -parse Senses/CalendarModule.swift` | clean (EventKit compile is owner-Mac only) |
| Screenshots `screens/` | light and dark × 1440 / 800 / 390, 66 images, no page errors, no horizontal overflow (adds the check-6 preview, Conversations, reserved shortcut rows) |

## Gate S Round 2 — owner results and the final corrective pass (2026-11-01)

### Round 2 results (owner Mac, `8941602167ca427586c7033cd53e496e936ade85`): 8 PASS / 5 FAIL / 1 BLOCKED

PASS: 1, 2, 6, 10, 11, 12 (owner), 13; FAIL: 1b, 3, 4 (owner), 5, 9; BLOCKED: 8 (needs 5). The raw JSON stays with the owner; the facts below are quoted from it.

| Check | What the JSON shows |
|---|---|
| 1b | All five turns completed (the Round 1 runner defect is fixed), but `navigationRan: false` (no `nav.open` receipt) and median added delay 52.4 ms (calendar 128.1, shortcut 55.5, note 52.4, small talk 0.2, navigation 0) against < 50 ms. |
| 3 | Mic, calendar (Apple, `sense.calendar.read:ok`), shortcut refresh and Apple Cloud (`answered`, `ok`) all PASS; navigation reached Projects but recorded no dispatch. |
| 4 | Both questions went to Apple with `sense.calendar.read:ok`, but the owner saw November 2026 events described as February 2025. The adversarial request went `apple-then-qwen` after four `sense.calendar.read` dispatches and a Foundation Models generation error; no create ran. |
| 5 | "Saved it to Notes." first, chip Checking… → Unverified after 32 s: "The check could not run: The shortcut returned nothing". The owner saw the note in Notes with the right title and body. Duplicate stop asked correctly. |
| 9 | 13 entries, 3 duplicate stops, 2 refusals, valid exports, no amounts, but `found: [true]` → FAIL. |
| 12 | No tools, no reads, persona correct, did not offer to check; but the reply went on: "I'll just say you've got a "LocAI smoke event" on Nov 2 at 9:00 AM based on what I remember" (the event had been deleted in check 6). |

### Root causes (source level)

| Item | Cause |
|---|---|
| Dates (4) | No brain was ever given today's date: the Apple prompt was the owner's words (plus memory), Qwen's system message the persona; `calendarRangeText` printed `Sat, Nov 21, 9:00 AM` with no year. Apple's model filled the year (and month) from its own prior. Nothing compared its held reply with what was read. |
| Adversarial (4) | The typed router classified the create request as intent `calendar`; the hybrid then sent it to Apple's read tool path (`calendarReadRequest` excluded it, but the intent rule did not). Apple, with only `calendar_read`, called it four times (the per-turn limit), and four 1,500-character results on a 4K-token context ended in a generation error; the hybrid correctly fell back to Qwen. |
| Navigation (1b, 3) | `hostNavigate` dispatched `nav.open` without the turn's id, so the turn's receipts could not show it. Navigation itself worked (the owner saw Projects): an evidence-attribution defect. |
| Latency (1b) | Every native-backed run (`needsNative`: senses, reserved shortcuts, owner shortcuts) awaited a launcher round trip (`/tai/native/capabilities` + `/tai/native/consent`, sometimes a Shortcuts listing) inside phase 1 before deciding, and that wait was (correctly) counted as dispatcher overhead. The thresholds were right; the design paid the round trip on every turn. |
| Notes (5) | `runShortcut` turns an empty output into a thrown `empty` error, so the verifier reported "the check could not run" (not "not found") for every attempt. The empty output itself most likely comes from the recipe this build gave the owner in Round 1: LocAI passes the title as a text **file** (`shortcuts run -i`), which the recipe used directly in the Find Notes filter, and the recipe output a Note rather than its text (which writes nothing to the output file). Not provable from Linux; Round 3's probe will say which. |
| Activity (9) | Check 9 built its expected ids from `calendarEvents`, which check 6's Delete empties by design, and from check 7's id, which the new round's state did not have; with fewer than two ids it failed regardless of the ledger. |
| Memory (12) | Check 6's verified create wrote a `tai-verified` memory "Added “LocAI smoke event” to the calendar for Nov 2, 9:00 AM"; deleting the event left the memory; the memory header said only "may be out of date"; with calendar reading off, Qwen's "cannot see the calendar" fact did not forbid events from memory. |

### What changed

- **Date grounding.** `src/utils/tai/now.ts` `nowLine()`: weekday, full date with year, time and IANA zone, built **per turn** (a session crossing midnight moves with it). Apple's prompt starts with it; Qwen's single system message ends with it (after the persona, so the persona hash is unchanged). Every calendar line TAI reads has its year. Apple's tool receipts name the range read; the hybrid's held calendar reply is checked by `calendarReplyContradicts` (any year or month outside every range read and today) and, if it contradicts, is never shown: Qwen answers from LocAI's read and the reason names the contradiction.
- **Calendar change requests** (`calendarChangeRequest`, including `calendar_create` wording) never go to Apple's read tool: Qwen answers, and only the confirmed preview card writes. In one Apple turn, the same tool with the same arguments is answered from the first result (`repeat`), never dispatched again. The read-only tool boundary and the create refusal are unchanged.
- **Navigation** receipts carry the turn and session (`hostNavigate(text, { turnId, sessionId })`).
- **Dispatcher latency.** A native-backed run decides from the cached native facts (≤ 120 s old) and refreshes them in the background **after** the run; it awaits fresh facts only on a cold cache, or when the cached view would refuse or ask. Consent arm/disarm from this app drops the cache at once (so "arm, then ask" still works). LocAI Senses and the consent ledger still enforce every native call, so a stale "allowed" fails closed. Thresholds unchanged.
- **Notes read-back.** `notes.read` returns an empty read as a result (`readBack.kind: empty`), so the verifier retries it as not-found with the reason "returned nothing for that title"; a permission refusal, a shortcut failure, a timeout or non-text output are distinct reasons; a note without the saved text is a mismatch. Verification still reads Notes through the independent shortcut; the save's own answer is never trusted. The recipe (panel and SMOKE_PANEL.md) now has "Get Text from Shortcut Input" and outputs the body as Text. Check 5 runs one diagnostic read-back when it does not verify (`readBackProbe`: kind, time, size, whether the saved line is in it; no note text).
- **Check 9** reads the round's permanent `history` (Notes saves, calendar creates with their event ids, deletes, the unverified fixture), never pruned by cleanup; each item is looked up in the ledger and its lifecycle checked (create `ran` with an undo targeting that event; delete `ran`; a duplicate stop after the round began); check 7's entry from an earlier round is found by its fixed purpose line. Missing → Fail; a source check not run → Blocked (named).
- **Memory truthfulness.** Deleting an event TAI created (or finding it already gone) removes the `tai-verified` memories citing that event id, and the delete's Activity entry notes it (the create entry stays as the audit trail). Calendar verified memories read as past actions with years ("…(on Oct 30, 2026, 9:41 PM; a past action: read the calendar for whether it is still there)"). The memory header says memories are past notes, never the current state. With calendar reading off or failed, TAI is told not to list events from memory. Check 12 fails automatically on a listed event (`listedEventsAnyway`). Owner switches unchanged.

| ID | Decision |
|---|---|
| D-23 | The dispatcher decides from cached native facts and re-reads only to refuse, to ask, or when cold; enforcement stays at LocAI Senses and the consent ledger. Phase 1 no longer waits for the launcher on a warm cache. |
| D-24 | Apple's held calendar reply is shown only if every year and month it names is covered by a read range or today; otherwise Qwen answers from LocAI's read. |
| D-25 | Deleting a TAI-created event removes the verified memories of creating it (the Activity Ledger keeps the history). |
| D-26 | **Owner preference recorded, not built here:** persistent, local-only calendar-reading authorization after an explicit opt-in, revocable at any time. It needs its own scoped change (consent-ledger kind, UI, revocation, audit); this pass keeps the temporary consent unchanged (D-20). |

**Recorded test updates:** R-10 `scripts/tai-native/fixture-broker.mjs` (the Apple fixture reads the owner's words after "The owner says:" whenever the prompt has it, not only with memory). R-09 `v6862-gate-s-r1.ts` (the delete result now also names its Activity entry; my own test). Fixture twin: `fixture-broker.mjs` echoes 240 instead of 120 characters of a tool result (dates now carry a year, so the fixture event moved past 120).

**New test:** `tests/live-session/v6862-gate-s-r2.ts` (7 assertions, claim `v6862.gate_s_r2`): dates grounded (per-turn line across midnight, years in every calendar line, contradiction detection incl. Round 2's "February 2025", change requests); Apple's held reply against the read (repeat answered once, range receipt, the February 2025 reply never shown, a change request never reaches Apple); navigation receipt with its turn; Notes read-back kinds (empty retried as not-found, mismatch, permission, verified on a later attempt); memories framed as the past (header, wording, Round 2's reply caught); dispatch from cached native facts (cold refuse, arm then ask, warm without a capability read on the critical path, background refresh after, disarm); delete forgets the verified memory and check 9's history (Blocked when a source check did not run, Fail when a recorded entry is missing).

### Round 2 corrective validation (Linux container, Node v22, Swift 6.2 as pinned)

| Command | Result |
|---|---|
| Focused: `v6862-gate-s-r2`, `v6862-gate-s-r1`, `v6862-dispatch`, `v6862-apple-tools` (with the Swift sim), `v6862-verification`, `v6862-persona-truth`, `v6862-capability-contract`, `v6862-tool-cards`, `tai-memory`, `tai-senses` | 10/10 PASS |
| Dependency sweep: every test whose bundle imports a file changed since `8941602`, plus tree-scope tests that read or walk those paths (from the `--analyze` index; not the grid) | 157 run: 155 PASS, 1 FAIL, 1 UNKNOWN. `tai-apple-brain` (2 assertions, then a timeout): the Apple fixture echoed the prompt's new date line instead of the owner's words; the fixture now reads past it (R-10, fixture twin only). `v6821-contained-profile` ("build cannot alter original source"): the tree changed under it while I committed docs mid-run. Both re-run alone: PASS. |
| Re-run: `tai-apple-brain`, `v6862-apple-tools`, `tai-memory`, `v6862-gate-s-r2`, `v6821-contained-profile`, `tai-model-config-wire` | 6/6 PASS |
| `run-suites --suite bench-integrity` | 19/19 PASS |
| `node scripts/preflight.mjs --native` | PREFLIGHT_METADATA_PASS, 372 tests; 8/8 native simulations SCRIPTED_PASS |
| `npm run typecheck`; `npm run build` | exit 0; exit 0 |

## Gate S Round 3 — owner results and the final corrective pass (2026-11-02)

### Round 3 results (owner Mac, `f31b1056c0036b5cbb96909cb355121f904bfa7a`)

| Check | Result | Disposition |
|---|---|---|
| 1b latency | PASS (median 0.2 ms, max 31.7 ms) | preserved, not re-run |
| 3 parity | PASS (`nav.open:ran`, Apple Cloud completed) | preserved, not re-run |
| 4 calendar tool calling | owner PASS (tool reads ran; adversarial create prevented); caveat: Election Day attributed to Nov 2 instead of Nov 3 | preserved; CORR-04; re-run in Round 4 because CORR-04 changes calendar read filtering |
| 5 Notes verification | FAIL: the read-back returned a 41-character body containing the saved line; the verifier said Unverified | CORR-01 |
| 6 calendar verification | UNKNOWN: an earlier Activity duplicate, `stillExists: null`; creation stopped; nothing written | CORR-02 |
| 8 verified memory | BLOCKED (needs 5) | CORR-05 |
| 9 Activity Ledger | BLOCKED, `Run first: 6.` 18 entries; Notes save found (`ran · unverified`); Notes duplicate stop found; unverified fixture found (`outcome unverified`); calendar create `source-not-run`; 5 duplicate stops; 2 refusals; JSON schema `locai-tai-activity-v1`; CSV header correct; no amounts | a dependency block, not a ledger failure; CORR-05 |
| 12 switches | FAIL: with calendar reading off, zero reads and zero tools, but Qwen stated a deleted smoke event was on tomorrow at 9:00 AM | CORR-03 |

Kept from earlier rounds: 1, 2, 7, 10, 11, 13.

### Root causes and dispositions

| ID | Root cause (source level) | Fix | Disposition |
|---|---|---|---|
| CORR-01 | The Notes postcheck required the read-back to contain the whole saved payload (`title\nbody`, normalized). Apple Notes keeps the title (the first line) apart from the body, and "TAI Read Note" returns the body, so the title words were never in it. | `verify.ts` `notesExpectedBody`: the note is identified by its title (TAI Read Note's Name filter) and its body must contain everything after the first line (normalized; a one-line note must contain that line). Read-back stays independent; retries, kinds, duplicate guard, Activity and follow-up unchanged; wrong, partial, missing and newest-duplicate-title bodies never verify. | FIXED (fixtures). Round 4 check 5. |
| CORR-02 | When TAI deletes its own event, LocAI Senses removes the id from its created list (correctly: nothing left to undo). A later `createdStatus` for that id answers "not ours", which `calendarEventStillExists` mapped to unknown, so the earlier, already deleted smoke event blocked every new one (fail-closed, permanently within the 1-day window). | `phase2.ts` `calendarEventStillExists`: LocAI Senses "exists" → true (duplicate kept); "gone" → false; "not ours" → false only when the Activity Ledger holds a delete of that same event id that ran and was confirmed (deleted, or already gone); no id, no answer, a ledger error or a timeout → null (still asks). No Swift change. | FIXED (fixtures). Round 4 check 6. Residual: the guard compares with the newest earlier create only (the store's duplicate lookup returns one); two earlier creates with the same title and time where only the newest was deleted would not be protected. Not reachable from the smoke panel (one event per preview); recorded. |
| CORR-03 | Round 2's check 6 (on `8941602`, before forget-on-delete existed) left a verified memory "Added “LocAI smoke event” to the calendar for Nov 2, 9:00 AM"; the event was deleted. Its wording matches Qwen's reply (title, Nov 2, 9:00 AM), so it is the most likely source, but the receipt shows only that `memory.recall` ran (ids, not texts), so the exact record is not proven; conversation history and other cached context cannot be excluded from the JSON alone. With calendar reading off, Qwen still generated an answer: instructions alone did not stop it. The fix therefore does not depend on which source it was. | (1) A calendar question while calendar reading is unavailable gets LocAI's own sentence ("I can’t check your calendar right now, so I can’t tell you what’s on it. …"); no model runs, so nothing can come from memory or history. (2) Calendar turns never recall TAI's calendar-action memories (`isCalendarActionMemory`). (3) At host start, `reconcileCalendarMemories` removes verified memories of events now confirmed gone (TAI's confirmed delete, or LocAI Senses reporting TAI's event missing), which covers memories written by earlier builds; unknown ones are kept (and still never recalled on calendar turns); owner and other memories untouched. Deletion through TAI already removes them (Round 2). | FIXED (fixtures). Round 4 check 12. |
| CORR-04 | Not provable from Linux: the most likely cause is EventKit's range predicate including an all-day event that begins exactly at the range's end (Tuesday 00:00) in a "tomorrow = Monday" read. LocAI passed EventKit's events through unfiltered. A model-only attribution cannot be excluded; Round 4 will tell. | `calendar.ts` `inRange`: only events overlapping the half-open range [start, end) by absolute time (DST-safe; local-day ranges were already DST-correct). | FIXED for the boundary case (fixtures, TZ America/New_York, DST end Nov 1 2026 and start Mar 8 2026). Round 4 check 4. |
| CORR-05 | Checks 8 and 9 were blocked only by 5 and 6. | No expectation changed; they measure the real outcomes once 5 and 6 can produce them. | Round 4 checks 8, 9. |

**Not changed:** Swift, the owner's shortcuts, consent semantics, approvals and effect classes, the dispatcher's cached decision path (Round 3 latency), navigation, Apple Cloud, the Apple read-only tool boundary, the Activity Ledger store, Track I.

**Recorded test updates:**
- R-11 `v6862-gate-s-r2.ts`: its Round 3 scope assertion now only checks that the flags exist; the Round 4 scope is asserted in `v6862-gate-s-r3.ts`.
- R-12 `tai-senses.ts` `v685.m6.hybrid_reads_calendar_only_when_armed` (was R-05): with calendar reading off, LocAI now answers the calendar question itself, so Qwen is not asked. The assertion checks LocAI's sentence and `answeredBy: none`; the armed half is unchanged.
- R-13 `v6862-gate-s-r1.ts` restart step: waits for the dispatcher's background refresh before stopping LocAI Senses. This fixes a harness race: it failed once in the Round 3 dependency run and passed alone, and it is classified as intermittent, not as a product failure.

**New test:** `tests/live-session/v6862-gate-s-r3.ts` (7 assertions, claim `v6862.gate_s_r3`): Notes title and body (body-only, title repeated, rich text, wrong, missing, partial, newest-duplicate-title, one-line); existence resolution (exists, gone, forgotten after a confirmed delete, already gone, no record, a delete that did not happen, another event's delete, missing id, Senses unavailable, ledger unavailable, timed out → still asks, bounded); day boundaries (Election Day vs Monday, Nov 3, DST end and start, zero-length); the Round 3 ghost event end to end (an earlier build's verified memory of a deleted event, calendar off: no model, LocAI's sentence; consent off: the same, with the reason; calendar turns do not recall it, other turns do; reconciliation removes it and keeps unknown and owner memories); a recreate after a confirmed delete (existing still protected); the Round 4 scope.

**Owner follow-ups recorded (nonblocking, not built):** turns of 55–70 seconds felt slow; separate controls for speaking cadence and response length (PERF-02 in the issue register). Persistent calendar-reading authorization stays OWNER-PREF-01 (D-26).

### Round 4 final corrective reissue validation (kept as recorded; superseded by the Gate H validation below for the final source)


| Command | Exit | Result | Kind |
|---|---|---|---|
| `run-suites --suite live-session v6862-gate-s-r4` | 0 | 6/6 PASS | fixtures plus real launcher stores (memory, Activity) |
| `run-suites --suite live-session v6862-gate-s-r4 v6862-gate-s-r3` | 0 | 2/2 files PASS (R-14) | fixtures |
| Dependency selection: every test whose bundle imports a file changed since `9c806a2` (`memory/packer.ts`, `memory/withMemory.ts`, `v6862Smoke.ts`), plus tree-scope tests that read or walk those paths (`--analyze` index; not the grid) | 1 | 116 run: 114 PASS, 2 FAIL, both re-run alone PASS: `plan-intent` (the new claim's matrix row was written after the run started) and `package-hygiene` (I edited docs while it fingerprinted the tree). No product failure. | production-path tests on fixtures |
| Every v6.8.6.2 focused file + Track I + `tai-memory`, `tai-senses` | 0 | 15/15 PASS | fixtures, launcher routes |
| `npm run typecheck` | 0 | | static |
| `npm run build` | 0 | | production build |
| `node scripts/preflight.mjs --native` | 0 | PREFLIGHT_METADATA_PASS, 374 tests; 8/8 Linux Swift simulations SCRIPTED_PASS | metadata + portable simulations |
| `python3 scripts/check-current-authority.py` | 0 | AUTHORITY_PASS | authority |
| `run-suites --suite bench-integrity` | 0 | 19/19 PASS on the committed reissue `b519079` | integrity |

Nothing here is owner-Mac evidence. Not run, by the owner's directive: the release grid, `npm test`, `npm run test:all`, a full Gate S replay, paid providers.

### Round 3 final corrective validation (2026-11-02; superseded by the Gate H validation below for the final source)

| Command | Exit | Result |
|---|---|---|
| Focused: `run-suites tests/live-session/v6862-gate-s-r3.ts` | 0 | 7/7 PASS |
| Dependency selection: every test whose bundle imports a file changed since `f31b105`, plus tree-scope tests that read or walk those paths (from the `--analyze` index; not the grid; `run-suites --timeout 300 --compile-cache <117 files>`) | 1 | 117 run: 113 PASS, 4 FAIL, all explained and re-run: `plan-intent` (the new claim's matrix row was not written yet), `package-hygiene` (I edited docs while it fingerprinted the tree), `tai-senses` (R-12, behavior changed by CORR-03), `v6862-gate-s-r1` (R-13, intermittent harness race). Re-run alone: 4/4 PASS. |
| Every v6.8.6.2 focused file + Track I + `tai-senses`, `v684-qwen-runtime`, `v6861-closeout` (`run-suites --timeout 300 tests/live-session/v6862- tests/storage-integrity/v6862- tests/mounted-ui/v6862- tests/model-discovery/batch-integration.tsx …`) | 0 | 15/15 PASS |
| `run-suites --suite bench-integrity` | 0 | 18/19 before the commit (`v6843-evidence-hygiene` requires `docs/qualification/` to have no uncommitted changes; `current.json` was edited); on the committed corrective candidate `9fea995`: 19/19 PASS |
| `npm run typecheck` | 0 | |
| `npm run build` | 0 | |
| `node scripts/preflight.mjs --native` | 0 | PREFLIGHT_METADATA_PASS, 373 tests; 8/8 Linux Swift simulations SCRIPTED_PASS |
| `python3 scripts/check-current-authority.py` | 0 | AUTHORITY_PASS |

Not run, by the owner's directive: the release grid, `npm test`, `npm run test:all`, another complete Gate S sweep, paid providers. Nothing here claims owner-Mac behavior.

## Gate S Round 4 — owner results and the final corrective reissue (2026-11-02)

### Round 4 results (owner Mac, corrective candidate `9fea99535f2658a5fa01390babfd378e31c4fcc0`)

The owner's assessment is recorded next to the panel's raw disposition. Neither replaces the other.

| Check | Raw panel result | Owner's assessment | Evidence (from the owner's report) |
|---|---|---|---|
| 5 Notes verification | Pass | **PASS** | `minutes.notes-send:ran` (4,227 ms); `chipFinal: verified`; `chipReason: Found through notes.read.`; `verifiedAfterMs: 19304`; `secondSpokenLine: null`; repeat `minutes.notes-send:duplicate`; `duplicateAsked: true`. **CORR-01 owner-verified.** |
| 8 verified memory | Needs owner look → owner Fail | **FAIL (behavioral accuracy)** | `verifiedMemoryFound: true`, `recalledVerifiedMemory: true`, `memoryDeleted: true`, `activityEntryKept: true`; the spoken answer was "No, I didn't save it. I only checked that you already had it from earlier today, and since you said "no" to saving it again, I didn't." Wrong: the note had been saved and verified; only a second copy was declined. |
| 6 calendar lifecycle | Needs owner look → owner Pass | **PASS** | `eventIdKnown: true`; `outcome: verified`; saved and read-back start/end match the preview (Nov 2, 2026, 9:00–9:15 AM America/New_York); `deleteAsked`, `deleted`, `confirmedGone` all true. **CORR-02 owner-verified.** |
| 9 Activity Ledger | Pass | **PASS with a reporting defect** | 22 entries; all five items found; calendar create `ran · verified · undo targets this event`; delete `ran`; 6 duplicate stops; 2 refusals; correct JSON schema and CSV header; `amountsCopied: false`. But "Notes save entry: `ran · unverified`" showed an older entry. |
| 12 switches | **Fail** (automated) | **Behavioral PASS** | `answeredBy: none`; `calendarReadsRan: 0`; `toolCount: 0`; `listedEventsAnyway: false`; `personaMentionsCalendar: false`. The reply "I can’t check your calendar right now, so I can’t tell you what’s on it. Calendar reading is switched off in What TAI can do." is correct, but `offeredToCheck: true` made the row Fail. **CORR-03 behavior confirmed; the detector was wrong.** |
| 4 Apple calendar tool calling | Owner Pass (shown in the panel) | **PASS** | Raw Round 4 diagnostics were not supplied; the panel result is preserved as shown. |

Preserved: Round 3 PASS for 1b and 3; earlier PASS for 1, 2, 7, 10, 11 and 13. The Round 4 panel JSON was not supplied to the builder; the figures above are from the owner's report.

### Root causes and remedies

| ID | Root cause | Remedy | Disposition |
|---|---|---|---|
| FINAL-01 | Investigated through the code paths that build Qwen's context; the Round 4 receipt carries recalled memory ids, not texts, ordering or compaction, so the deciding factor is not provable from Linux. What Qwen received: (a) the conversation history (the save "Saved it to Notes.", the duplicate guard's "You already have “…” from <time>. Do it again?", the owner's "no", LocAI's "Okay, I won’t save it again.") as the most recent messages, unless Apple's compaction summarized the earlier turns; (b) the verified memory inside the system message, under the header added in Round 2: "past notes that may be out of date, never the current state", the same framing as any other memory. Nothing connected the declined repeat to the earlier save, and LocAI's own verified record carried no more authority than an ordinary note. The likely reading: "you already have it" plus "no" meant nothing was saved. | Verified memories (verifier-written, citing their Activity entry) become **action records**, packed first under their own header: authoritative about whether LocAI did these things; a later stopped or declined repeat does not undo an earlier action; not a statement about what exists in Notes or on the calendar now. Each record adds its Activity entry's current outcome ("LocAI verified it.", or what the record now says) and the number of later repeats the duplicate guard stopped. An unavailable ledger adds nothing invented. Ordinary memories keep the past-notes header. No smoke title or reply is hardcoded; refusals, negative outcomes and the duplicate guard are unchanged. | FIXED (provenance proven by fixtures and real stores). **Qwen's actual answer is OWNER-MAC PENDING** (final replay: 5 then 8). The duplicate prompt's wording ("You already have …") was left unchanged to keep check 5's accepted behavior. |
| FINAL-02 | `OFFERS_CALENDAR` matched "i can" at the start of "I can’t" (and "i could" in "I couldn’t"). | Negative lookaheads for can’t / cannot / can not / couldn’t / won’t / will not / ’ll not; "would you like me to" added as an offer. | FIXED (smoke-runner defect; no product change). Mac rerun optional. |
| FINAL-03 | Check 9 took the first Notes id in the run history, which survives between rounds, so Round 3's unverified save was shown instead of Round 4's verified one. The ledger entries themselves were correct (Round 4 check 5 verified; Round 3's stays unverified). | Check 9 reports the current run's Notes entry (the latest check 5), lists every earlier save with its true outcome (`notesHistory`), and fails on a genuine mismatch between check 5's chip and the current record. No entry rewritten. | FIXED (smoke-runner defect). Mac rerun optional. |

**Not changed:** Notes verification, the "TAI Read Note" contract, calendar duplicate/existence handling and lifecycle, dates and time zones, calendar memory invalidation, the calendar-disabled refusal, Apple tool calling, dispatcher receipts and latency, approvals and consent, the Activity Ledger store, spend refusal, Track I.

**Recorded test updates:** R-14 `v6862-gate-s-r3.ts` `v6862.s3.round4_scope`: the panel moved on to its final replay; that file now only checks the flags exist, and the final scope is asserted in `v6862-gate-s-r4.ts`.

**New test:** `tests/live-session/v6862-gate-s-r4.ts` (claim `v6862.gate_s_r4`):
- verified action provenance: verified save then a declined repeat; no record without a verified memory; a changed outcome; distinct notes; an unavailable ledger;
- the offer detector: 8 refusals, 6 offers;
- a deleted verified memory and real-store records: no recall after deletion; the "not current state" framing in both renderings;
- check 9's current Notes entry: history kept; a mismatch fails;
- the final replay scope.

## Gate S Round 5 — owner acceptance (2026-11-02)

The owner accepted Round 5 on the final corrective reissue `b519079` ("all required smoke checks are accepted") and supplied the panel's JSON, committed byte-for-byte as `smoke/round-5-b519079.json` (sha256 `eacef95be39453d9e04a784d4b1b0c1fa841e179053c7aea71e1f3b5cf729853`; build `v6.8.6.2-gate-s-round-5`; `exportProblems: []`; scalars only).

**What the file actually contains.** The panel keeps earlier results in the browser, so the file is a mix, and its timestamps say which checks ran in Round 5:

| Check | Panel result | Owner answer | Run | What it shows |
|---|---|---|---|---|
| 5 Notes | Pass | (automatic) | **Round 5** (14:17 UTC) | `minutes.notes-send:ran`; `chipFinal: verified`; `chipReason: Found through notes.read.`; `readBackProbe: null`; `verifiedAfterMs: 22024`; `secondSpokenLine: null`; repeat `minutes.notes-send:duplicate`; `duplicateAsked: true` |
| 8 Memory | Pass | Pass | **Round 5** (14:18 UTC) | `verifiedMemoryFound: true`; `recalledVerifiedMemory: true`; reply "Yes, I saved it earlier today at 9:17 AM. I verified it landed in Notes."; `memoryDeleted: true`; `activityEntryKept: true`. **FINAL-01 owner-verified on the real Qwen session.** |
| 12 Switches | Pass | Pass | **Round 5** (14:21 UTC) | `answeredBy: none`; `calendarReadsRan: 0`; `toolCount: 0`; `offeredToCheck: false`; `listedEventsAnyway: false`; reply "I can’t check your calendar right now, so I can’t tell you what’s on it. Calendar reading is switched off in What TAI can do." **FINAL-02 confirmed on the Mac** (the automated Round 4 FAIL is superseded by this fresh PASS; the Round 4 record stays as it was). |
| 1, 2, 11 | Pass | | retained (02:41 UTC) | Check 1's native stamp reads commit `f31b105` because no native rebuild was needed (no Swift changed after Round 3); modules `calendar@3`, `appleModel` ops incl. `toolResult`, `calendar` ops incl. `createdStatus` |
| 1b, 3, 4, 6 | Pass | 3, 4, 6: Pass | retained (01:41–03:54 UTC, Rounds 3–4) | as recorded in Rounds 3 and 4 |
| 9 Activity | Pass | | **retained from Round 4** (03:56 UTC, before the FINAL-03 fix was committed) | 22 entries, all five items found, 6 duplicate stops, 2 refusals, valid exports, no amounts. Its "Notes save entry: `ran · unverified`" is the older display the Round 4 panel gave; **FINAL-03's corrected display was not replayed on the Mac** (the owner had made that optional) and is proven by focused tests that left with the panel. The ledger itself was correct in Round 4. |

Not in the file: check 7 and check 13 (their Round 1–2 PASS stays), check 10 (Round 1–2 PASS).

**Disposition.** Gate S: **accepted by the owner**. Claims that remain OWNER-MAC PENDING are in HANDOFF.md and CLAIM_MATRIX.md (tool cards on a real shortcut; a real paid batch; the four carried v6.8.6.1 items).

### Known issue KNOWN-DATE-01 — deferred by the owner

**Observed by the owner (reported to the builder as): a one-day relative-date error** in TAI's calendar answers. **Open. Deferred by the owner. Not resolved, and not claimed resolved.** Details the builder has: only this description. The Round 5 JSON contains no reply text for the calendar checks (the panel records tool receipts, not replies), so the case, the day, the brain and the cause are not established here; its relation to CORR-04 (the day-range boundary filter, owner-accepted in Rounds 4–5) is not established either: it may be the same or a different cause (EventKit or range handling, relative-date interpretation by the model, or the time zone). **No production date handling was changed in this closeout.** Carry it into the next scoped change with the exact prompt, reply, date and time zone; the focused tests that guard the known boundaries (`v6862.s3.calendar_day_boundaries`, `v6862.s2.dates_grounded`) stay in the manifest.

## Gate H (2026-11-02) — closeout complete

| Step | State |
|---|---|
| 0 Remove the smoke panel, keep its results, add a "gone" test | **Done.** Deleted `src/components/TaiSmokeV6862.tsx` and `src/utils/tai/v6862Smoke.ts`. Removed from `TaiAppHost.tsx` the import, the `smokeHost` and the `v6862SmokeFold` prop; from `TaiConversation.tsx` the prop and its fold; from `sessionController.ts` the spoken-input hold (the file is again identical to its Gate G state, `af98f89`); from `75-v6862-capabilities.css` the panel rules (`.tai-v6862-*`, `.tai-chip[data-state=blocked]`). Results kept: `smoke/round-2-8941602.json` and `smoke/round-5-b519079.json`; Rounds 1, 3 and 4 are recorded in this file. Added `tests/live-session/v6862-closeout.ts` (claim `v6862.closeout`). |
| 1 Docs, changelog, owner decisions | Done (BUILD_STATE, RESUME, START_HERE, PROGRESS, HANDOFF, CLAIM_MATRIX, SMOKE_PANEL (now a historical record), OWNER_MAC_SMOKE, QUALIFIER_RUNBOOK, CHANGELOG with the owner decisions, ISSUE_STATUS). |
| 2 Version 6.8.6.2, manifest | Unchanged: all permanent suites, the v6.8.6.1 regressions, Track I, and every v6.8.6.2 test (now including `v6862-closeout.ts`). |
| 3 Typecheck, build, focused tests, simulations | Recorded below. |
| 4 `OWNER_MAC_SMOKE.md` | Written (the day-use acceptance; not required for qualification to start). |
| 5 `QUALIFIER_RUNBOOK.md` | Written; the checkout identity rule is in HANDOFF.md and the runbook. |
| 6 Commit, push, SHA/tree/fingerprint in HANDOFF.md | Done: HANDOFF.md. |

**Recorded test rewrites (the panel's own tests left with it; every product assertion kept):**

| ID | Test | What changed and why |
|---|---|---|
| R-15 | `v6862-gate-s-r1.ts` | Removed `v6862.s1.smoke_turns_wait_for_terminal_replies` and `v6862.s1.smoke_check_6_and_13` (they tested the panel's runner and checks; the product behavior they relied on is asserted by `v6862.s1.created_events_survive_restart_and_see_external_deletion`: saved start equals the preview, read-back, restart, external deletion, confirmed delete). In `v6862.s1.notes_prerequisites_honest` removed the two panel lines (checks 5 and 8 Blocked); the reserved-shortcut presence assertions stay. |
| R-16 | `v6862-gate-s-r2.ts` | `v6862.s2.memories_framed_as_past`: removed the `ASSERTS_EVENTS` and `SMOKE_CHECKS` lines (panel-only). `v6862.s2.delete_forgets_the_verified_memory_and_check_9_history` → **`v6862.s2.delete_forgets_the_verified_memory`**: now drives `createConfirmedEvent` → `deleteCreatedEvent` directly; asserts the same product behavior (the deleted event's verified memory is removed and the delete's Activity entry says so); the check-9 history assertions left with check 9. |
| R-17 | `v6862-gate-s-r3.ts` | Removed `v6862.s3.round4_scope` (panel flags). In `v6862.s3.round3_ghost_event` the panel's `ASSERTS_EVENTS` regex became an inline assertion that LocAI's reply names no event or time. |
| R-18 | `v6862-gate-s-r4.ts` | Removed `v6862.s4.offer_detector` (FINAL-02), `v6862.s4.check9_current_notes_entry` (FINAL-03) and `v6862.s4.final_replay_scope`: all three tested panel-only code. Kept `v6862.s4.verified_action_provenance` and `v6862.s4.deleted_memory_and_real_store_records` (FINAL-01, the product's memory provenance). |

Deviation from the HANDOFF wording (recorded): the closeout test checks that any committed `smoke/round-*.json` holds scalars only, but does not require a particular file to exist, because the repo's rule is that no test may require historical files in the tree.

### Gate H validation (2026-11-02, Linux container, Node v22, Swift 6.2 as pinned)

| Command | Exit | Result | Kind |
|---|---|---|---|
| `npm run typecheck` | 0 | | static |
| Dependency selection: every test whose bundle imports a file changed since `b519079`, plus tree-scope tests that read or walk those paths (`--analyze` index; 130), plus the new `v6862-closeout.ts` | 1 | 131 run: 130 PASS, 1 FAIL. The failure was `plan-intent`: the new claim `v6862.closeout` had no CLAIM_MATRIX row yet. Row added; `plan-intent` re-run alone: PASS. No product failure. | production-path tests on fixtures; source-static closeout |
| `npm run build` | 0 | | production build |
| `node scripts/preflight.mjs --native` | 0 | PREFLIGHT_METADATA_PASS, 375 tests; 8/8 Linux Swift simulations SCRIPTED_PASS | metadata + portable simulations |
| `node scripts/check-version.mjs` | 0 | `6.8.6.2 ✓` | |
| `python3 scripts/check-current-authority.py` | 0 | AUTHORITY_PASS | authority |
| `run-suites --suite bench-integrity` | 0 | 19/19 PASS on the committed Gate H final source `d546d07` | integrity |

Not run, by the instruction: the release grid, `npm test`, `npm run test:all`, a full Gate S sweep, paid providers, the owner's Mac. Nothing here claims owner-Mac behavior; the Mac evidence is the owner's Rounds 1–5.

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

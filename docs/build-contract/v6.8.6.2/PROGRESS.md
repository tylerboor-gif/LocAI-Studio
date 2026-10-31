# v6.8.6.2 Track M — progress

**Current gate: A complete → next Gate B.** Resume step: Gate B — `src/utils/tai/capabilities/dispatch.ts` (two phases, per-id serialization, latency fixture), then migrate each `with*` wrapper behind its unchanged recognizer, parity fixtures first (plan §5).

- Branch: `claude/charming-lamport-pm1y90` (session-pinned; logical `feat/v6.8.6.2-capability-contract`). No rebase, no force-push.
- Baseline: `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` `9b8a964` + Track I). Track I's "merge Track I first" step is skipped (already merged, per the owner).
- Inventory, placeholders and the baseline exceptions: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md).

## Gate status

| Gate | State | Commit |
|---|---|---|
| 0 | done | (this commit) |
| A | done | see git log ("Gate A") |
| B–H, S | not started | |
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

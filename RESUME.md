# v6.8.7 — Corrective R3; awaiting owner hands-b

**CLOSED FOR OWNER GRID · NOT RELEASED · NOT QUALIFIED.**
Development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`. Branch `claude/v6.8.7-sol-hands`,
draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
**Candidate SHA: the branch tip** — the corrective reissue (authority validator accepts the CLOSED FOR OWNER GRID status; START_HERE aligned; no behaviour change) on top of closeout `6097614a`, which sits on `b7256d22`, the commit the hands-b receipt names. Nothing is pushed after it.

## Third hands-b receipt (5275b439, comment 6799457936) — kept exactly as posted

Proven: owner-input poller delivers (10 pointer, 1 key); window-ID match works; model eval passes under the R2 rule.
Corrective R3 (planner scope only):
1. **Input policy:** owner input never cancels or invalidates a read-only inspect/interpret; it still makes existing observations stale for any later action. Execution waits for 750 ms without input after approval ("Waiting for you to let go of the mouse and keyboard"; 15 s → `OWNER_INPUT_WAIT_TIMEOUT`, paused); later input → `OWNER_INPUT_PAUSE`. The guard requiring observed owner input is unchanged. Every pause/cancel/denial is coded (`HANDS_STEP_FAILED` is the coded catch-all; `PRACTICE_CHROME_REQUIRED` refuses the owner's own Chrome).
2. **Practice Chrome:** the dummy page opens in a separate Chrome with LocAI's own 0700 profile folder (`.locai/hands/chrome-profile`, gitignored) and `--force-renderer-accessibility`, through one helper used by the Test Lab button and the probe. Only that instance is accepted; AXManualAccessibility + AXEnhancedUserInterface, 3 s wait; reports `webAreaFound`, `webAreaWaitMs`, `launchedWithFlag`. **Last Chrome attempt in v6.8.7:** if the next receipt still shows `CHROME_WEB_AREA_MISSING`, it becomes a named owner exception and v6.8.7.1's WebKit browser replaces this route.
3. **Senses exit:** Ty's crash (`SIGABRT` in `SLSGetDisplaysWithRect` under the window-only capture filter) is fixed by capturing every window through its display, including only that window, cropped (the path proven for iPhone Mirroring). The launcher now records each exit; `native-exit-record` reports uptime, heartbeat kill, LocAI stop, crash report newer than the launch and its signal (exit code stays unknown for LaunchServices apps).
4. **Fixture failure:** the probe names the first failing file. The failing file was `v687-hands-rules.ts`; cause (reproduced with a Linux Swift toolchain) was an `Int` -1 inside `[String: Any]` in the window-match diagnostics, fixed in code. `hands-rules-sim` now also runs on the hosted macOS preflight.
5. **Pocket threads:** `LOCAI_POCKET_THREADS` applied after importing pocket_tts. Default unchanged.

Earlier receipts `357f2e0` (dummy page hard to find) and `91bf3fd0` (silent NSEvent monitor under `dispatchMain`) are answered by `bd8026f` and R2 `45bfb16`; details in those commits.

## What Ty does

1. Pull the branch in GitHub Desktop and start LocAI.
2. Confirm the app opens and TAI answers one spoken question.
3. Trigger the milestone grid on the branch tip.
4. Decide the merge.

## Quick-lane failures from c4e0acb (run 42935671945)

| Test | Outcome |
| --- | --- |
| Calendar prompt grounding (`v6862-gate-s-r2.ts`) | **Fixed.** Working-state guidance moved beside the owner's words; Apple's turn opens with the date again. |
| No-tools prompt structure (`v6863-r3-corrections.tsx`) | **Fixed.** Same cause; a simple turn opens with "Answer directly. No tools". |
| Companion dependency boundary (`tai-companion.tsx`) | **Fixed.** The host now builds the working-mode control and passes it in; `components/tai` imports nothing new. This also fixed the control always being disabled (it read the display mode, not the transport). |
| Model-card tool availability (`tai-model-cards.tsx`) | **Hold** (`HELD_TESTS`, milestone-only as holds require). See Questions for Ty. |

## Decisions recorded

- **Shortcut creation: deferred.** A route exists (generate a shortcut file, sign it with macOS's `shortcuts sign` command, owner imports it), but the file format is undocumented. Running approved shortcuts is unchanged.
- **AFM-first local brain: implemented.** Setting "TAI's local brain: Automatic / Apple first / Qwen first" (default Automatic) on the Qwen + Apple card. Automatic makes Apple's model the default only when Senses reports Apple's window at runtime (macOS 27); on macOS 26 the typed route is unchanged. Qwen answers images, packed requests over Apple's window (refused before any Apple call), when Qwen is chosen, and when Apple is unavailable or fails — each stated on the reply's route receipt. Deterministic; no model decides. Existing route/receipt fields only.
- Gate 8 (real booking): DEFERRED / NOT RUN.

## Questions for Ty

1. `tests/mounted-ui/tai-model-cards.tsx` asserts the Apple card says tools are "Unsupported". v6.8.7 changed the card to "Eligible read tools only", which is true: Apple has been offered validated read tools since v6.8.6.2 Gate D. Held, assertion untouched. The file is tagged Financial/Governor, so while held its other assertions run only in the milestone lane. Approve rewriting that one assertion to the truthful state, or keep the Hold?

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

Accepted by Ty in the closeout kickoff.

Receipt: hands-b VALID 11 pass / 0 fail / 3 not run at b7256d228885c7a4e7714af640b32bedfdaff21b (issue #101)

Closeout record and check results: [CLOSEOUT](docs/build-contract/v6.8.7/CLOSEOUT.md). Details: [engineering decisions](docs/build-contract/v6.8.7/ENGINEERING_DECISIONS.md), [active plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md).

# v6.8.7 — Corrective R3; awaiting owner hands-b

**AWAITING OWNER hands-b · QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.**
Development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`. Branch `claude/v6.8.7-sol-hands`,
draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
**Candidate SHA: the branch tip** — the commit that adds this text, whose only change is this file, on
top of code commit `2e9cb14` (corrective R3). Nothing is pushed after it. Earlier candidates are superseded.

## Third hands-b receipt (5275b439, comment 6799457936) — kept exactly as posted

Proven: owner-input poller delivers (10 pointer, 1 key); window-ID match works; model eval passes under the R2 rule.
Corrective R3 (planner scope only):
1. **Input policy:** owner input never cancels or invalidates a read-only inspect/interpret; it still makes existing
   observations stale for any later action. Execution waits for 750 ms without input after approval ("Waiting for you
   to let go of the mouse and keyboard"; 15 s → `OWNER_INPUT_WAIT_TIMEOUT`, paused); later input → `OWNER_INPUT_PAUSE`.
   The guard requiring observed owner input is unchanged. Every pause/cancel/denial is coded (`HANDS_STEP_FAILED` is
   the coded catch-all; `PRACTICE_CHROME_REQUIRED` refuses the owner's own Chrome).
2. **Practice Chrome:** the dummy page opens in a separate Chrome with LocAI's own 0700 profile folder
   (`.locai/hands/chrome-profile`, gitignored) and `--force-renderer-accessibility`, through one helper used by the
   Test Lab button and the probe. Only that instance is accepted; AXManualAccessibility + AXEnhancedUserInterface,
   3 s wait; reports `webAreaFound`, `webAreaWaitMs`, `launchedWithFlag`. **Last Chrome attempt in v6.8.7:** if the
   next receipt still shows `CHROME_WEB_AREA_MISSING`, it becomes a named owner exception and v6.8.7.1's WebKit browser
   replaces this route.
3. **Senses exit:** Ty's crash (`SIGABRT` in `SLSGetDisplaysWithRect` under the window-only capture filter) is fixed by
   capturing every window through its display, including only that window, cropped (the path proven for iPhone
   Mirroring). The launcher now records each exit; `native-exit-record` reports uptime, heartbeat kill, LocAI stop,
   crash report newer than the launch and its signal (exit code stays unknown for LaunchServices apps).
4. **Fixture failure:** the probe names the first failing file. The failing file was `v687-hands-rules.ts`; cause
   (reproduced with a Linux Swift toolchain) was an `Int` -1 inside `[String: Any]` in the window-match diagnostics,
   fixed in code. `hands-rules-sim` now also runs on the hosted macOS preflight.
5. **Pocket threads:** `LOCAI_POCKET_THREADS` applied after importing pocket_tts. Default unchanged.

Earlier receipts `357f2e0` (dummy page hard to find) and `91bf3fd0` (silent NSEvent monitor under `dispatchMain`) are
answered by `bd8026f` and R2 `45bfb16`; details in those commits.

## Owner next step

Pull in GitHub Desktop, restart LocAI (so Senses rebuilds), then run `npm run probe -- --stage hands-b` and post the
receipt. The probe opens the dummy page in LocAI's practice Chrome itself; close any older dummy page windows in your
own Chrome first. After Approve, let go of the mouse; TAI waits until you do. Steps: `senses-sdk27-build`, fixtures,
inspection, working profiles, event monitor, execution, model eval, contention, `native-exit-record`.

## Quick-lane failures from c4e0acb (run 42935671945)

| Test | Outcome |
| --- | --- |
| Calendar prompt grounding (`v6862-gate-s-r2.ts`) | **Fixed.** Working-state guidance moved beside the owner's words; Apple's turn opens with the date again. |
| No-tools prompt structure (`v6863-r3-corrections.tsx`) | **Fixed.** Same cause; a simple turn opens with "Answer directly. No tools". |
| Companion dependency boundary (`tai-companion.tsx`) | **Fixed.** The host now builds the working-mode control and passes it in; `components/tai` imports nothing new. This also fixed the control always being disabled (it read the display mode, not the transport). |
| Model-card tool availability (`tai-model-cards.tsx`) | **Hold** (`HELD_TESTS`, milestone-only as holds require). See Questions for Ty. |

## Decisions recorded

- **Shortcut creation: deferred.** A route exists (generate a shortcut file, sign it with macOS's
  `shortcuts sign` command, owner imports it), but the file format is undocumented. Running approved
  shortcuts is unchanged.
- **AFM-first local brain: implemented.** Setting "TAI's local brain: Automatic / Apple first / Qwen
  first" (default Automatic) on the Qwen + Apple card. Automatic makes Apple's model the default only
  when Senses reports Apple's window at runtime (macOS 27); on macOS 26 the typed route is unchanged.
  Qwen answers images, packed requests over Apple's window (refused before any Apple call), when Qwen is
  chosen, and when Apple is unavailable or fails — each stated on the reply's route receipt. Deterministic;
  no model decides. Existing route/receipt fields only.
- Gate 8 real parking booking: DEFERRED / NOT RUN. Supervision guard unchanged (refuses until owner input).

## Questions for Ty

1. `tests/mounted-ui/tai-model-cards.tsx` asserts the Apple card says tools are "Unsupported". v6.8.7
   changed the card to "Eligible read tools only", which is true: Apple has been offered validated read
   tools since v6.8.6.2 Gate D. Held, assertion untouched. The file is tagged Financial/Governor, so while held its
   other assertions run only in the milestone lane. Approve rewriting that one assertion to the truthful state, or keep the Hold?

## Proposed exceptions for Ty

Unproven on this candidate, because only the owner Mac can show them (all covered by hands-b unless noted):

- SDK27-only Swift bodies (DynamicProfile working profiles, AFM image interpretation): the hosted
  compiler has SDK 26 and excludes them. `senses-sdk27-build`, `afm-working-profiles`, inspection.
- AX effects and Stop/takeover in the practice Chrome; whether that Chrome exposes its page (last attempt). Execution.
- AFM-first routing live on macOS 27 and AFM vs Qwen speed/quality. `hands-local-model-eval` (route facts only;
  a live TAI conversation under Automatic is owner-observed, not probed).
- Voice + AFM + Desk Lab contention: voice is owner-observed; GPU use unknown.
- Not in hands-b: extended conversation, pauses/stutters and restart acceptance (Gate 2); real permitted
  Calendar/Mail trip sources (Gate 5); retained-history and image token cost (unknown by design).
- The quick lane reports **ESCALATED** (E1: `suites.ts` changed for the Hold and the new test; E4: over 240 s;
  UNCOVERED: probe modules no test reaches). Answered only by the one milestone grid Ty runs on the final candidate.

## Checks on this candidate

- Local `npm run test:quick` on `2e9cb14`, with a Linux Swift 6.0.3 toolchain (`LOCAI_SWIFTC`), so the Swift
  simulations ran: `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED ×11,
  E1 ×2, E4). Not a pass.` (exit 3). New R3 tests were deferred by E4; run individually they pass, including
  `hands-rules-sim` and the rewritten `v686-iphone-senses` check.
- Native preflight (now `build` + `hands-rules-sim` on push) and the hosted quick lane run on this tip after the
  push. Linux cannot compile the AppKit/AX Swift; only the hosted macOS preflight and the owner Mac do.

Details: [engineering decisions](docs/build-contract/v6.8.7/ENGINEERING_DECISIONS.md),
[active plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md).

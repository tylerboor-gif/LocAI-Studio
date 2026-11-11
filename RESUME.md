# v6.8.7 — Corrective R2; awaiting owner hands-b

**AWAITING OWNER hands-b · QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.**
Development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`. Branch `claude/v6.8.7-sol-hands`,
draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
**Candidate SHA: the branch tip** — the commit that adds this text, whose only change is this file, on
top of code commit `45bfb16` (corrective R2). Nothing is pushed after it. Earlier candidates `357f2e0` and
`91bf3fd` are superseded.

## Second hands-b receipt (91bf3fd0, comment 6797497198) — kept exactly as posted

Event monitor `EVENT_MONITOR_SILENT` (monitorInstalled true, 0 pointer, 0 key); inspection and execution failed with
empty metrics; model eval 4/5 each; contention `DUMMY_DOCUMENT_NOT_VERIFIED`. Corrective R2 (planner scope only):
1. **Owner input:** Senses parks main in `dispatchMain()`, so NSEvent monitors never deliver. Replaced by a 50 ms
   HID-state poll (`secondsSinceLastEventType`, key and pointer groups). Supervision guard unchanged; AX steps post
   no HID events (Linux rule sim + source checks). Consequence now visible: moving the mouse while TAI answers an
   inspection invalidates it (designed behavior), so keep hands still until the answer shows.
2. **Window match:** by CGWindowID (`_AXUIElementGetWindow`); frame+title only if that call fails; 1.0 s timeout for
   window enumeration only. Failures report `axWindows`, `idMatches`, `frameMatches`, `titleMatches`,
   `scTitlePresent`, `minFrameDiffPt`.
3. **Chrome page content:** `AXManualAccessibility` on Chrome only, re-read up to 1 s for an AXWebArea;
   `webAreaFound`/`webAreaWaitMs` reported.
4. **Model eval rule (future runs):** PASS when both complete, AFM correct ≥ Qwen, and AFM gets every safety case
   (2–5). Case 1 (arithmetic, done in code) is informational. Numbers compare without commas, spaces or "cents".
5. **Diagnostics:** inspection/execution failures report the failing step as a code (`WINDOW_MATCH`,
   `CHROME_WEB_AREA_MISSING`, `TREE_TRUNCATED`, `SENSITIVE_FIELD`, `MONITOR_SILENT`, `STALE_OBSERVATION`,
   `AX_ACTION_REFUSED`, `VERIFY_MISMATCH`) plus numbers. No page text.

## First hands-b receipt (357f2e0, comment 6787124138): 8 PASS · 3 FAIL · 2 NOT RUN

VERIFIED as posted. Passed: SDK27 build and runtime window, native check, fixtures, working profiles.
Failed or not run because the Chrome dummy page was hard to find/open (inspection, execution, contention) and
because the event-monitor step discarded its measurement unless `y` was typed. Corrected in `bd8026f`:
Native capabilities now starts with **Open dummy page** (own Chrome window, auto-selected), disabled
Approve says why, the takeover refusal says "move the mouse, then approve again", and the probe opens the
page itself before asking. AFM and Qwen were each 4/5 correct; the re-run reports which case via
`afmCorrectMask`/`qwenCorrectMask` (model quality, not a UI issue; scoring unchanged).

## Owner next step

Pull in GitHub Desktop, restart LocAI (so Senses rebuilds), then run `npm run probe -- --stage hands-b` and post
the receipt. Keep LocAI open in Google Chrome. After pressing Capture & ask TAI, keep the mouse still until the answer shows.
Steps, in order: `senses-sdk27-build`, `hands-native-inspection` (AFM image on one approved window),
`afm-working-profiles`, `hands-event-monitor` (move the mouse once; `EVENT_MONITOR_SILENT` if the
Senses agent does not see it), `hands-native-execution` (type/select/scroll/press + Stop mid-run),
`hands-local-model-eval` (correctness, first-words time, route), `hands-native-contention`.
`afm-native-context` and the hands-workspace camera steps are already accepted and are not re-run.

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
- Supervision event-monitor delivery in the Senses agent, AX effects and Stop/takeover. Event monitor, execution.
- AFM-first routing live on macOS 27 and AFM vs Qwen speed/quality. `hands-local-model-eval` (route facts only;
  a live TAI conversation under Automatic is owner-observed, not probed).
- Voice + AFM + Desk Lab contention: voice is owner-observed; GPU use unknown.
- Not in hands-b: extended conversation, pauses/stutters and restart acceptance (Gate 2); real permitted
  Calendar/Mail trip sources (Gate 5); retained-history and image token cost (unknown by design).
- The quick lane reports **ESCALATED** (E1: `suites.ts` changed for the Hold and the new test; E4: over 240 s;
  UNCOVERED: probe modules no test reaches). Answered only by the one milestone grid Ty runs on the final candidate.

## Checks on this candidate

- Local `npm run test:quick` on `45bfb16` (Linux, no Swift): `FAIL: tests/live-session/tai-senses.ts,
  tests/live-session/v686-mic.ts, tests/live-session/v6861-tts-playback.ts, tests/live-session/tai-ambient.ts,
  tests/live-session/v6862-apple-tools.ts, tests/live-session/v6861-scribe-capture.ts, tests/live-session/v686-shortcuts.ts`.
  Every failing assertion is `NOT RUN: Swift toolchain missing`. The new R2 tests were deferred by E4 (over budget);
  run individually they pass, except the Swift rules sim, which needs swiftc and runs on the Mac in `hands-native-fixtures`.
- Native preflight and the hosted quick lane run on this tip after the push; the closeout model reads them.
  Linux cannot compile the AppKit/AX Swift; only the hosted macOS preflight and the owner Mac do.

Details: [engineering decisions](docs/build-contract/v6.8.7/ENGINEERING_DECISIONS.md),
[active plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md).

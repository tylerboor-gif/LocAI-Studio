# v6.8.7 — Finishing pass complete; awaiting owner hands-b

**ENGINEERING COMPLETE FOR v6.8.7 SCOPE · AWAITING OWNER hands-b · NOT RELEASED · NOT QUALIFIED.**
Development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`. Branch `claude/v6.8.7-sol-hands`,
draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
**Candidate SHA: the branch tip** — the commit that adds this text, whose only change is this file, on
top of code commit `8314a52a0653ac7b20c94dd51cc562a8db6679b1`. Nothing is pushed after it.

## Owner next step

Pull in GitHub Desktop, restart LocAI, then run `npm run probe -- --stage hands-b` and post the receipt.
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

## Hosted checks on this candidate

- Native preflight (SDK 26 compile): **success** on `5360b51`, run 42949384458. No native source changed after it.
- Hosted quick lane on `8314a52`, run 42949545416: `ESCALATED: the tests that ran passed, but this change needs a
  milestone run (UNCOVERED ×11, E1 ×2, E4). Not a pass.` (exit 3). Probe kit fixtures: success.
- Desk Lab browser visuals with the new trip-form checks: **success** on `0d21041`, run 42948761832.
- Local `npm run test:quick` (Linux, no Swift) result line: `FAIL: tests/live-session/tai-senses.ts,
  tests/live-session/v686-mic.ts, tests/live-session/v6861-tts-playback.ts, tests/live-session/tai-ambient.ts,
  tests/live-session/v6862-apple-tools.ts, tests/live-session/v6861-scribe-capture.ts, tests/live-session/v686-shortcuts.ts`.
  All eight failing assertions are `NOT RUN: Swift toolchain missing`; those files ran on the hosted lane above.

Details: [engineering decisions](docs/build-contract/v6.8.7/ENGINEERING_DECISIONS.md),
[active plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md).

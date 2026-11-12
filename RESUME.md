# v6.8.7.1 — Show Me, Look It Up, TAI's Browser

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Inherited v6.8.7 development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`.
Base: `main` at `cbb2507a8f050e9bb60b7e4449b355c3a09bd418` (the v6.8.7 merge; grid ran on `ab60a680`: 421 executed, 419 passed).
Branch `claude/locai-v6-8-7-1-kickoff-h1j5lj`. **Status: v6.8.7.1.1 fixes after Owner Checkpoint B pushed (Linux-verified).
Waiting for Ty's ci and browse-b on this tip.** No candidate named: Stop and takeover must work on Ty's Mac first.

Plan: [build plan](docs/build-contract/v6.8.7.1/LocAI_v6_8_7_1_SHOW_ME_BUILD_PLAN_2026-11-10.md). Gate reports:
[GATES_0_2](docs/build-contract/v6.8.7.1/GATES_0_2.md), [CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md) (Gates 3–6, browse-b,
and the 15 v6.8.7.1.1 items). One `ci` probe stage replaces GitHub's hosted runners (owner directive 2026-11-12, see
[PROBE_KIT](docs/PROBE_KIT.md#the-ci-stage-v6871-owner-directive-2026-11-12)); `sandbox-ci` runs on the `locai-sandbox` runner.

## Owner Checkpoint B (again) — for Ty

1. In GitHub Desktop, pull `claude/locai-v6-8-7-1-kickoff-h1j5lj`. Quit LocAI and start it again.
2. Run the two checks (each posts one receipt to #101; Claude reads them):

```bash
npm run probe -- --stage ci --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage browse-b --sha $(git rev-parse HEAD)
```

   During browse-b a search page opens in LocAI Browser. When asked, press Enter, then click once inside that window.

Then by hand (about 10 minutes):

1. Say or type "open en.wikipedia.org". MiniTAI shows the page with "TAI's summary".
2. Say "search this site for bridges". TAI reads the steps back; say "go ahead". (If he says "That step needs you", that
   site's search box counts as a commit step; try another public site with a search box.) While he types, press **Stop** in
   MiniTAI. He should say "Stopped. Nothing more was done." and nothing more is typed.
3. Ask again, say "go ahead", and click once inside the LocAI Browser window while he works. He should say "You took over."
4. When a task finishes, MiniTAI keeps the last picture and says "Done" (never "Waiting for the page…"). Press the **×**
   on the preview, switch between MiniTAI and the full TAI stage: it stays closed until the next task.
5. Say "look up the weather in London". While it reads pages, press **Stop**: it stops.
6. Open TAI → TAI Activity. The "Opened …" step for Wikipedia shows **Verified** (not "Checking…"); open it to see the page LocAI captured.
7. Parking practice: there is no voice command for it. Open TAI → TAI Activity → "Actions & inspector" → **Parking
   simulation** tab, and press **Find parking**. (The LocAI Browser copy of the parking page is for the automatic checks only.)
8. Gallery lock: open the Gallery. The **Lock** button is at the top of the Gallery, beside "Gallery PIN". With no
   PIN it opens the PIN box; with a PIN it locks at once.
9. MiniTAI's small buttons (Pause, Stop, Take over, ×) now look like buttons in light and dark mode.
10. Leave LocAI Browser alone for a minute: it quits by itself, and opens again the next time TAI needs it.

## Escalations for the one milestone run

- E1: `package.json` (new `gallery:reset-pin` script), `src/utils/bench/suites.ts`, `scripts/run-suites.mjs`, `scripts/quick-lane.mjs` (`--report`).
- E3: `scripts/tai-native/services.mjs` (v6.8.7.1.1: idle quit, owner-input count), `consent.mjs`, `scripts/tai-store/activity.mjs`, `capabilities/policy.ts` (`interact` row), `contracts/capability.ts` (effect). `dispatch.ts` unchanged.

## Questions for Ty

None open. Answered: "fetch the top 3 in parallel" — now read at once in up to 3 hidden readers inside LocAI Browser (no
extra window), still one 20-second budget.

Answered by Ty: (1) no PIN → Gallery images are hidden only while TAI captures the screen and come back by themselves (implemented: launcher sends a release when the capture ends; a set PIN stays locked); (2) `tai-native-build-stall.ts` requiring all three apps: approved.

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

Accepted by Ty in the closeout kickoff. This build resolves (1) by replacing the Chrome route with LocAI Browser; the capture shield covers R3's display-capture-cropped-to-window path (6).

v6.8.7's RESUME at close: [RESUME_AT_CLOSE](docs/build-contract/v6.8.7/RESUME_AT_CLOSE.md).

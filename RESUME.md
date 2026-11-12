# v6.8.7.1 — Show Me, Look It Up, TAI's Browser

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Inherited v6.8.7 development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`.
Base: `main` at `cbb2507a8f050e9bb60b7e4449b355c3a09bd418` (the v6.8.7 merge; grid ran on `ab60a680`: 421 executed, 419 passed).
Branch `claude/locai-v6-8-7-1-kickoff-h1j5lj`. **Status: CANDIDATE — AWAITING OWNER ci + browse-b and the hands-on
steps below.** The candidate is the branch tip pushed with v6.8.7.1.3 (its SHA is in the session report; house rule 14:
nothing is pushed after it). Linux-verified; the Swift changes are first compiled by Ty's `ci` run or the sandbox Mac.

Plan: [build plan](docs/build-contract/v6.8.7.1/LocAI_v6_8_7_1_SHOW_ME_BUILD_PLAN_2026-11-10.md). Gate reports:
[GATES_0_2](docs/build-contract/v6.8.7.1/GATES_0_2.md), [CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md) (Gates 3–6, browse-b,
and the 15 v6.8.7.1.1 items). One `ci` probe stage replaces GitHub's hosted runners (owner directive 2026-11-12, see
[PROBE_KIT](docs/PROBE_KIT.md#the-ci-stage-v6871-owner-directive-2026-11-12)); `sandbox-ci` runs on the `locai-sandbox` runner.

## Final check — for Ty

1. In GitHub Desktop, pull `claude/locai-v6-8-7-1-kickoff-h1j5lj`. Quit LocAI and start it again.
2. Optional, once: open Keychain Access, search "LocAI Browser WebCrypto", and delete that item. LocAI no longer uses it.
3. Run the two checks (each posts one receipt to #101):

```bash
npm run probe -- --stage ci --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage browse-b --sha $(git rev-parse HEAD)
```

   During browse-b: press Enter, then click once inside LocAI Browser when asked. If macOS asks for keychain access, click
   **Deny**; at the end, answer the keychain question truthfully (y or n).

Then by hand (about 10 minutes):

1. "open en.wikipedia.org". Click the picture in MiniTAI: the LocAI Browser window comes to the front. (If LocAI Browser
   already quit after a minute unused, MiniTAI now says so instead of doing nothing.)
2. "search within the page for a specific reference to a bridge" (or "search this site for bridges"): TAI reads the steps
   back and MiniTAI shows Pause, Stop and Take over. Press **Pause**: it becomes **Play**. Press **Play**: he carries on.
3. Ask again, "go ahead", press **Stop** while he types: "Stopped. Nothing more was done."
4. Open the full TAI stage during a browser task: the same summary display, with the same buttons, floats just above the
   running transcript.
5. Start a conversation by typing. With the message box empty, the round button on the right is now a microphone
   ("Talk instead"); press it and keep talking in the same conversation. Same in MiniTAI.
6. Web pages on (TAI → Capabilities), ask "what's this I hear about <something in the news> being released today?": TAI
   says "Looking that up" and answers with sources.
7. Repeat steps 4–10 of the last round if you like (Done picture, ×, weather Stop, Activity Verified, parking, Gallery
   lock, buttons, idle quit); nothing there changed.

**Ready to merge when:** ci shows only the accepted apple-bridge failure, browse-b shows no failures and
`keychainPrompted: false`, and the steps above behave. Then type "receipts are in" here; Claude confirms, and you dispatch
`milestone-full-grid` (runner: `locai-sandbox`) on the candidate and merge.

## Escalations for the one milestone run

- E1: `package.json` (new `gallery:reset-pin` script), `src/utils/bench/suites.ts`, `scripts/run-suites.mjs`, `scripts/quick-lane.mjs` (`--report`).
- E3: `scripts/tai-native/services.mjs` (v6.8.7.1.1: idle quit, owner-input count), `consent.mjs`, `scripts/tai-store/activity.mjs`, `capabilities/policy.ts` (`interact` row), `contracts/capability.ts` (effect). `dispatch.ts` unchanged.

## Questions for Ty

None open. Answered 2026-11-12: **Q1 keychain → option A** (WebKit's private hook supplies a key made at each launch and
kept in memory; browser-sim proves it on every Mac run, and browse-b asks you whether macOS asked). Earlier: "fetch the
top 3 in parallel"; no PIN → Gallery images hidden only during TAI's capture; `tai-native-build-stall.ts` needs all three apps.

**Earmarked for v6.8.7.2:** a broader "is this fresh?" judgement for conversational questions (this build adds a fixed
news/release cue only, and questions about the owner's own things never search).

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

(8) **apple-bridge `v683.b.apple_end_to_end`** (accepted by Ty 2026-11-12): fails only on Ty's Mac, where real Apple
speech exists ("timed out: TAI"); passes on Linux and on the sandbox Mac. Carried to v6.8.7.2.

**Inherited, not this build's:** five Linux-only script test failures fail the same way on main `cbb2507a`
(checked 2026-11-12): `brand-check` (3), `check-auth-invariant` (1), `grok-pwa-plugin` (1), `with-app-env` (3),
`write-atomic` (1). They read template and skill files that are not in this checkout.

Accepted by Ty in the closeout kickoff. This build resolves (1) by replacing the Chrome route with LocAI Browser; the capture shield covers R3's display-capture-cropped-to-window path (6).

v6.8.7's RESUME at close: [RESUME_AT_CLOSE](docs/build-contract/v6.8.7/RESUME_AT_CLOSE.md).

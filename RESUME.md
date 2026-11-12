# v6.8.7.1 — Show Me, Look It Up, TAI's Browser

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Inherited v6.8.7 development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`.
Base: `main` at `cbb2507a8f050e9bb60b7e4449b355c3a09bd418` (the v6.8.7 merge; grid ran on `ab60a680`: 421 executed, 419 passed).
Branch `claude/locai-v6-8-7-1-kickoff-h1j5lj`. **Status: AWAITING OWNER — a decision on the keychain question below,
then browse-b and the hands-on steps.** v6.8.7.1.2 pushed (Linux-verified; sandbox-ci on the new tip: see the session
report). No candidate named: the keychain question is open (D2).

Plan: [build plan](docs/build-contract/v6.8.7.1/LocAI_v6_8_7_1_SHOW_ME_BUILD_PLAN_2026-11-10.md). Gate reports:
[GATES_0_2](docs/build-contract/v6.8.7.1/GATES_0_2.md), [CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md) (Gates 3–6, browse-b,
and the 15 v6.8.7.1.1 items). One `ci` probe stage replaces GitHub's hosted runners (owner directive 2026-11-12, see
[PROBE_KIT](docs/PROBE_KIT.md#the-ci-stage-v6871-owner-directive-2026-11-12)); `sandbox-ci` runs on the `locai-sandbox` runner.

## Owner Checkpoint B (again) — for Ty

1. In GitHub Desktop, pull `claude/locai-v6-8-7-1-kickoff-h1j5lj`. Quit LocAI and start it again.
2. Run browse-b only (it posts one receipt to #101; Claude reads it):

```bash
npm run probe -- --stage browse-b --sha $(git rev-parse HEAD)
```

   During browse-b a search page opens in LocAI Browser. When asked, press Enter, then click once inside that window.
   If macOS asks for keychain access ("LocAI Browser WebCrypto Master Key"), click **Deny**. At the end the check asks
   whether that happened: answer y or n.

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

**Q1 (open, D2): the keychain request.** WebKit (the engine inside LocAI Browser) keeps one secret key for pages that
save encryption keys. With no other instruction it keeps that key in your login keychain under "LocAI Browser WebCrypto
Master Key". That is a personal store, so it breaks D2. Apple's published WebKit has no way for an app to hand WebKit
its own key; only unpublished (private) hooks exist. The plan said: public API only, otherwise stop and ask. Options:

- **A (recommended): use WebKit's unpublished hook** to give it a fresh key at each launch, kept in memory only and never
  stored. It fixes the problem fully. Risk: Apple does not promise it, so a macOS update could silently stop it working;
  browse-b's keychain question and a browser-sim page would catch that.
- **B: stop pages from saving encryption keys** at all (a small LocAI script in every page), so WebKit never needs the
  key. Published methods only, but pages have several ways to save a key and a guard can miss one; a few sites that need
  this may misbehave.
- **C: leave it** and press Deny each time. The page that asked can stall, and the item may already be in your keychain.

Whichever you choose, you can delete the existing item: open Keychain Access, search "LocAI Browser WebCrypto", delete it.

Answered: "fetch the top 3 in parallel" (read at once in up to 3 hidden readers inside LocAI Browser, one 20-second
budget); no PIN → Gallery images hidden only during TAI's capture; `tai-native-build-stall.ts` requiring all three apps.

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

(8) **apple-bridge `v683.b.apple_end_to_end`** (accepted by Ty 2026-11-12): fails only on Ty's Mac, where real Apple
speech exists ("timed out: TAI"); passes on Linux and on the sandbox Mac. Carried to v6.8.7.2.

**Inherited, not this build's:** five Linux-only script test failures fail the same way on main `cbb2507a`
(checked 2026-11-12): `brand-check` (3), `check-auth-invariant` (1), `grok-pwa-plugin` (1), `with-app-env` (3),
`write-atomic` (1). They read template and skill files that are not in this checkout.

Accepted by Ty in the closeout kickoff. This build resolves (1) by replacing the Chrome route with LocAI Browser; the capture shield covers R3's display-capture-cropped-to-window path (6).

v6.8.7's RESUME at close: [RESUME_AT_CLOSE](docs/build-contract/v6.8.7/RESUME_AT_CLOSE.md).

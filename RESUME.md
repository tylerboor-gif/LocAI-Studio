# v6.8.7.1 — Show Me, Look It Up, TAI's Browser

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Inherited v6.8.7 development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`.
Base: `main` at `cbb2507a8f050e9bb60b7e4449b355c3a09bd418` (the v6.8.7 merge; grid ran on `ab60a680`: 421 executed, 419 passed).
Branch `claude/locai-v6-8-7-1-kickoff-h1j5lj`. **Status: Gates 0–2 pushed; Owner Checkpoint A blocked on GitHub.** No candidate named: GitHub stopped starting jobs (Mac and Linux fail in 2 s, no runner assigned) before the last Mac check could run.

Plan: [build plan](docs/build-contract/v6.8.7.1/LocAI_v6_8_7_1_SHOW_ME_BUILD_PLAN_2026-11-10.md) with two kickoff corrections:
(1) cloud escalation is Apple Private Cloud Compute through Ty's "TAI Cloud" shortcut (each run confirmed with its exact
input; the Hub only when Ty asks); (2) the next build is **v6.8.7.2** (Evaluation framework, Decision Lab consolidation,
memory substrate). Events here use stable names through `src/utils/tai/telemetry/` and the Activity ledger; no dashboards.

## Gates

| Gate | State |
| --- | --- |
| 0 — v6.8.7 debt, grid fixes, D6 | Done (see below) |
| 1 — LocAI Browser, Read tier | Done; Mac compile + `browser-sim` on GitHub's Mac pending this push |
| 2 — Show me | Done; Mac checks pending (see below) |
| Owner checkpoint A (`browse-a`) | Blocked: GitHub will not start jobs; last real Mac run 22/25 |
| 3 — Search and fetch | Not started |
| 4 — Context budget (+ PCC offer) | Not started |
| 5 — Interact tier | Not started |

## Gate 0

- `v684-local-text.ts`: Stop is timed after `/generate` reaches the wire; `/cancel` asserted as before; new case: Stop before send → no `/generate`, no reply.
- `tai-model-cards.tsx`: assertion now "Eligible read tools only" (Ty approved); removed from `HELD_TESTS`, back to change-impact.
- Releases 6.8.7 label: "Qualification failed (419/421)".
- Grid: `requiresSwift` (`REQUIRES_SWIFT_TESTS`, 7 files / 8 tests) → `NOT RUN (needs macOS)` without Swift; rerun-once (FLAKY by name); plain verdict at the top of the run page (`scripts/test-verdict.mjs`); Swift-only tests now also run on GitHub's Mac. Five finished one-off workflows deleted. [Retirement candidates](docs/build-contract/v6.8.7.1/GRID_RETIREMENT_CANDIDATES.md) listed, none retired.
- D6: Gallery PIN (PBKDF2 via WebCrypto, launcher keeps the hash; `npm run gallery:reset-pin`), capture shield (`GALLERY_OPEN_UNLOCKED`), Shelf refuses `.locai`, Recent Show/Hide per tab, Mini icon buttons. House rule 15 added.

## Gate 1

- `scripts/tai-native/Browser/` (Swift, WebKit): `LocAI Browser.app`, no privacy permissions, window never takes focus, title "TAI · …", one non-persistent data store per task, page scripts in the `locai` world (shared `.js` files), refusals recorded (http, downloads, redirects to http, dialogs, new windows, media, uploads). Ops: status, open, navigate, back, observe, stale, extract, snapshot, close.
- Linux twin `fixture-browser.mjs` runs the same page scripts (linkedom); `browser-sim.mjs` runs one check list against the real app (GitHub's Mac) or the twin (24/24 on the twin).
- `browser-read` consent (standing, off until Ty arms it). "open apple.com" → host-only `browser.open` through the dispatcher.
- Mac preflight on Gate 0 found `shortcuts_runner_sim` A20 failing only on macOS: the harness used `/bin/true` (macOS has `/usr/bin/true`). Harness path fixed; assertion unchanged.

## Gate 2

- Live view: launcher asks LocAI Browser for a 640-wide JPEG at most twice a second, keeps only the newest and only when it changed (memory only). MiniTAI shows it with "TAI's summary", Pause / Stop / Take over; the thumbnail brings the real window forward (the app's only activate).
- Evidence: LocAI captures a full-size PNG at the claimed outcome, hashes it and keeps it in `.locai/tai/evidence/<task>/` (30 days, 500 MB). TAI Activity shows it with "Captured by LocAI from the page at HH:MM:SS" and whether the file still matches its hash. Activity takes `read` only for LocAI Browser steps; every other read is still refused. Pilot step text relabelled "TAI's summary".
- Voice "hold on" / "stop" pause or stop a browser task (existing path). Highlight ring (`highlight`) ready for Gate 5.
- `tai-native-build-stall.ts` now requires all three bundles to compile and sign (was "2"; stricter; approved by Ty).
- `v6863-reads.ts`: STANDING_READS now includes `browser-read` (planned in D1; Ty's instruction).

## Mac findings (GitHub macOS 26, real LocAI Browser)

- macos-15 compiled all three apps but could not launch them (-10825: needs macOS 26); preflight moved to macos-26.
- Run on `f044ec62`: browser-sim 22/25. Causes named and fixed in `61ae53f3` (not yet run): waits finished on any navigation's event (late failure of a refused page closed the next wait) → each wait bound to its own navigation; redirect to http now refused at the redirect.
- Open: the page received a non-null answer to `prompt`; the fixture now records what it got (probe-first, no fix yet).
- Quick lane on `2ac6185d`: ESCALATED, every test that ran passed.

## Escalations for the one milestone run

- E1: `package.json` (new `gallery:reset-pin` script), `src/utils/bench/suites.ts`, `scripts/run-suites.mjs`.
- E3: `scripts/tai-native/services.mjs`, `consent.mjs`, `scripts/tai-store/activity.mjs`; later `policy.ts`, `dispatch.ts`.

## Questions for Ty

None. Answered by Ty: (1) no PIN → Gallery images are hidden only while TAI captures the screen and come back by themselves (implemented: launcher sends a release when the capture ends; a set PIN stays locked); (2) `tai-native-build-stall.ts` requiring all three apps: approved.

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

Accepted by Ty in the closeout kickoff. This build resolves (1) by replacing the Chrome route with LocAI Browser; the capture shield covers R3's display-capture-cropped-to-window path (6).

v6.8.7's RESUME at close: [RESUME_AT_CLOSE](docs/build-contract/v6.8.7/RESUME_AT_CLOSE.md).

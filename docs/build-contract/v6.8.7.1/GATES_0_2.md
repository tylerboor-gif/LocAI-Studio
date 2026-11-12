# v6.8.7.1 Gates 0–2 (moved from RESUME.md, 2026-11-12)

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

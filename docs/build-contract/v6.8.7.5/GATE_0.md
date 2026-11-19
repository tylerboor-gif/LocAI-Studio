# v6.8.7.5 Gate 0 — report

**Verdict: Gate 0 is done on Linux and waiting for your Checkpoint 0. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance.**

The Hub's bottom edge is fixed and measured, the verdict and retry bugs are fixed with tests, the Test Bench names the right release, and a new probe stage (`hub-0`) lets you prove the edge on your Mac with one question.

## What changed

- **Hub 12 px short (F1).** One CSS rule in `src/styles/29-v662.css` added `padding-bottom: 12px` to the Hub pages, and it out-ranked the fill rule in `53-v682.css` that sets it to 0. The 12 px is gone for Hub and Hub queue. Compare Projects keeps its 12 px as its own one-line rule: it is not a fill page, so deleting the line outright would have dropped it back to the 168 px composer reserve. (This is the safer reading of "delete it from the Hub rule".)
- **Verdict (F2).** `verifierVerdict` in `src/utils/hub.ts`: any real failed check means failed; otherwise any inconclusive check means "succeeded, unverified"; otherwise passed. A failed check beside a timed-out one now reads failed in either order. Test added in `tests/artifact-contracts/v6821-canary-closeout.ts`; it fails on the old code and passes on the new.
- **Retry (F3).** `fetchWithGatewayRetry` in `src/utils/retryGateway.ts` could send a third time when the retry hit a network error. Now at most two sends. Test `tests/provider-wire/v6875-gateway-retry.ts` (fails on old code, passes on new; 401 is never retried; 502 then 200 still recovers).
- **Test Bench release (F11, half).** `CURRENT_BENCH_RELEASE` is now the newest manifest by version (6.8.7; it was the list's last entry, 6.7.4). `tests/bench-integrity/permanent-suites.ts` now checks that rule and the ordering (6.8.10 above 6.8.9). Release manifests are still the authority: since v6.8.6.4 the 6.8.7 entry is the development manifest and every later build adds a `V687x_REGRESSIONS` list to it. No 6.8.7.x manifest exists or is expected. The command line and preflight already used it; only the Test Bench label and its default lanes used the stale 6.7.4. Running lanes in the candidate's folder is Gate 10.
- **hub-0 probe stage.** While the Hub is open, `src/utils/hubEdge.ts` measures the edge every 2 s and, only when it changes, stores one row in LocAI's local telemetry (pixels and true/false only). New probe `scripts/probe/probes/hub-edge.mjs`; stage `hub-0` runs the kit self-check, the launcher check and the edge check. One question, one y; it prints the expected time first, reads rows for this exact commit from the last 30 minutes, waits up to 45 s. Results: `REACHES_EDGE` (pass), `HUB_SHORT_OF_EDGE` (fail), or not run: `NO_EDGE_ROW`, `NO_BOARD_SHOWN`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Documented in `docs/PROBE_KIT.md`.
- **Docs (F14).** `AGENTS.md` and `docs/LocAI_START_HERE.md` point at this build. `RESUME.md` and `BUILD_STATE.md` updated.
- **Registration.** The two new test files are in `src/utils/bench/suites.ts` as `V6875_REGRESSIONS`, spread into the 6.8.7 development manifest.

## The Hub measurement (headless Chromium, Vite dev server, fixture job with 6 tasks, Board showing)

| Window | Before: Hub / page mount / jobs column bottom | After |
|---|---|---|
| 1920×1080 | 1068 / 1068 / 1068 (12 px short) | 1080 / 1080 / 1080 |
| 1440×900 | 888 / 888 / 888 (12 px short) | 900 / 900 / 900 |
| 1280×720 | 708 / 708 / 708 (12 px short) | 720 / 720 / 720 |

Hub queue now reaches 900 of 900. Compare Projects keeps 12 px (unchanged).

**Is there a second gap?** Not between the Hub and the window. But the Board card (`.hub-board`) is only as tall as its content, inside the scrolling middle pane (`.hub-main`). With a short board it ends at 815 px, leaving empty pane below it (265 px at 1920×1080, 85 px at 1440×900). At 1280×720 the board is taller than the window and the pane scrolls. No rule stretches the board to the pane's height, and `.hub-main { padding-bottom: 16px }` (`29-v662.css`, near line 72) is the scroll tail. Nothing was changed there (the plan says name it, change nothing). Whether that empty pane is the gap you see is for Checkpoint 0.

## What was verified, and where

- **Linux container:** typecheck passes; the tests below; the Hub measurement above in headless Chromium. In headless Chromium the live Hub page posted three rows to `/launcher/tai/telemetry/bench` as it changed (no job, Board shown, window resized), all reaching the edge.
- **Not verified:** the launcher was not running in the container, so the probe reading a stored row end to end is yours. Nothing here is owner-Mac acceptance.

## Test results

- **Quick lane (`npm run test:quick`, plans against origin/main): ESCALATED, not a pass.** Every test that ran passed; the lane says the change needs a milestone run for **E1** and **E4**.
  - **E1:** `src/utils/bench/suites.ts` is read as a broad change, even though the edit only adds a registration list and one spread. The plan does not read it as REGISTERED. The registration is kept; the escalation is reported, not worked around.
  - **E3** (src/utils/hub.ts is protected): 265 protected tests that reach it were selected.
  - **E4:** over the time budget, so these were deferred to the milestone run: the three changed test files (`tests/hub-execution/v6875-hub-edge.ts`, `tests/provider-wire/v6875-gateway-retry.ts`, `tests/bench-integrity/permanent-suites.ts`) and many protected tests reaching hub.ts (listed in the plan output). The two new tests and the bench-integrity file were run on their own earlier by the builder and passed.
  - **Not run (needs macOS, neither pass nor fail):** `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts` (no Swift toolchain here).
  - Full log: `/tmp/claude-0/quick.log` (not committed).
- **Script tests:** `node --test scripts/probe/hub-0.test.mjs scripts/probe/probe.test.mjs`: 124 pass, 0 fail.
- No real failing files, so nothing needed a comparison against main.

## Checkpoint 0 (Ty, 5 minutes)

1. GitHub Desktop › this branch › **Pull origin**.
2. Quit and restart LocAI, so it runs this commit.
3. Open **Hub › Mission Control**, click any job so its **Board** shows, and look at the bottom edge of the window. Does the Hub reach it? Is the empty space under a short Board the gap you see?
4. In Terminal, in the LocAI-Studio folder, run:
   `npm run probe -- --stage hub-0 --sha <sha>`
   and answer its one question.

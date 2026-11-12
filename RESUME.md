# v6.8.7.1 — Show Me, Look It Up, TAI's Browser

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Inherited v6.8.7 development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`.
Base: `main` at `cbb2507a8f050e9bb60b7e4449b355c3a09bd418` (the v6.8.7 merge; grid ran on `ab60a680`: 421 executed, 419 passed).
Branch `claude/locai-v6-8-7-1-kickoff-h1j5lj`. **Status: Gates 0–5 pushed; the `ci` probe stage replaces GitHub's hosted runners
(owner directive 2026-11-12); Gate 6 (close) and `browse-b` next.** No candidate named.

## Owner directive 2026-11-12 (overrides the Checkpoint A continuation's work order and stop rule)

- **One probe stage:** `npm run probe -- --stage ci --sha <tip>` runs kit, launcher, typecheck, build, native build of all
  three apps, `browser-sim-mac`, the requiresSwift files, the quick lane, the capture shield and design lint, and posts
  one receipt to #101. Each failing step carries scrubbed detail (first error, test file and first assertion, last
  event before a timeout, fixture titles, compiler lines). See [PROBE_KIT](docs/PROBE_KIT.md#the-ci-stage-v6871-owner-directive-2026-11-12).
- **Receipts are read by the builder** from #101 through the GitHub API (reachable from the cloud session).
- **Every plan check that names GitHub's hosted macOS runner** (native preflight, `browser-sim` on the hosted Mac, the
  requiresSwift files on GitHub's Mac, "read its result before naming any candidate") **is satisfied by the `ci` stage
  on Ty's Mac, or by `sandbox-ci` once the `locai-sandbox` runner is online.**
- **Workflows are manual-only** (Run workflow still works). `sandbox-ci.yml` (`[self-hosted, locai-sandbox]`, on
  `workflow_dispatch` and pushes to `claude/**`) runs stage `sandbox-ci` = `ci` minus the launcher and capture shield;
  it never posts, and stays queued until the runner exists.
- **Stop only at Owner Checkpoint B**, or on a ci receipt whose regression its metrics cannot explain.

Continuation items (probe-first):
1. **dialog** (`DIALOG_ANSWERED`): the code does not show why the page's `prompt` gets a non-null answer although the
   delegate returns nil. Reporting shipped: the step now carries the fixture title (`answered:<json>:<type>`) in the
   receipt. The earlier receipt lost it (metric keys starting uppercase and a 32-metric cap dropped it).
2. **build-stall stamp**: cause found in code. `tai-native-build-stall.ts` judged freshness against the real Mac's
   `sw_vers`/`xcrun`/`swiftc` instead of the fake toolchain's stamp, so every bundle read "stale" on a Mac. Fixed in the
   test (the promise is unchanged); passes on Linux, Mac proof is the ci receipt.
3. **apple-bridge**: no Mac-only cause visible in code (fixture helper, legacy path). Reporting shipped: the quick-lane
   step names the failing file, its first assertion (`timed out: <what>` for a wait) and its last line.

Plan: [build plan](docs/build-contract/v6.8.7.1/LocAI_v6_8_7_1_SHOW_ME_BUILD_PLAN_2026-11-10.md). Gate reports:
[GATES_0_2](docs/build-contract/v6.8.7.1/GATES_0_2.md), [CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md) (Gates 3–6, browse-b).

## Gates

| Gate | State |
| --- | --- |
| 0 — v6.8.7 debt, grid fixes, D6 | Done |
| 1 — LocAI Browser, Read tier | Done; Mac proof = `browser-sim-mac` in the `ci` stage |
| 2 — Show me | Done; Mac proof = `ci` stage (live and evidence frames) |
| Owner checkpoint A (`browse-a`) | `0f0a4eb`: 5 pass, 1 fail (`DIALOG_ANSWERED`); folded into `ci` / `browse-b` |
| 3 — Search and fetch | Done (Linux) |
| 4 — Context budget | Done (Linux); token counts are estimates until a native counter is wired |
| 5 — Interact tier | Done (Linux) |
| 6 — Close | Done: version 6.8.7.1, release notes, `browse-b` registered |
| **Owner checkpoint B** | **Waiting for Ty** |

## Owner Checkpoint B — for Ty

In GitHub Desktop pull `claude/locai-v6-8-7-1-kickoff-h1j5lj`, restart LocAI, turn on "Let TAI open, search and read
public web pages" (TAI's Capabilities), then run both (each posts one receipt to #101; the builder reads them):

```bash
npm run probe -- --stage ci --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage browse-b --sha $(git rev-parse HEAD)
```

Then try your own questions ("what happened this week…", "search this site for…"), trigger the milestone grid if you
want it, and decide the merge. `browse-b` searches the live web with a fixed query and loads three public pages.

## Escalations for the one milestone run

- E1: `package.json` (new `gallery:reset-pin` script), `src/utils/bench/suites.ts`, `scripts/run-suites.mjs`, `scripts/quick-lane.mjs` (`--report`).
- E3: `scripts/tai-native/services.mjs`, `consent.mjs`, `scripts/tai-store/activity.mjs`, `capabilities/policy.ts` (`interact` row), `contracts/capability.ts` (effect). `dispatch.ts` unchanged.

## Questions for Ty

1. **"Fetch the top 3 in parallel (20 seconds total)":** LocAI Browser has one web view, so the three pages are read in
   turn inside the one 20-second budget (safer reading; no second browser process). Say if you want parallel windows.

Answered by Ty: (1) no PIN → Gallery images are hidden only while TAI captures the screen and come back by themselves (implemented: launcher sends a release when the capture ends; a set PIN stays locked); (2) `tai-native-build-stall.ts` requiring all three apps: approved.

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

Accepted by Ty in the closeout kickoff. This build resolves (1) by replacing the Chrome route with LocAI Browser; the capture shield covers R3's display-capture-cropped-to-window path (6).

v6.8.7's RESUME at close: [RESUME_AT_CLOSE](docs/build-contract/v6.8.7/RESUME_AT_CLOSE.md).

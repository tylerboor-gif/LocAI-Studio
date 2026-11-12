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

Plan: [build plan](docs/build-contract/v6.8.7.1/LocAI_v6_8_7_1_SHOW_ME_BUILD_PLAN_2026-11-10.md) with two kickoff corrections:
(1) cloud escalation is Apple Private Cloud Compute through Ty's "TAI Cloud" shortcut (each run confirmed with its exact
input; the Hub only when Ty asks); (2) the next build is **v6.8.7.2** (Evaluation framework, Decision Lab consolidation,
memory substrate). Events here use stable names through `src/utils/tai/telemetry/` and the Activity ledger; no dashboards.

## Gates

| Gate | State |
| --- | --- |
| 0 — v6.8.7 debt, grid fixes, D6 | Done |
| 1 — LocAI Browser, Read tier | Done; Mac proof = `browser-sim-mac` in the `ci` stage |
| 2 — Show me | Done; Mac proof = `ci` stage (live and evidence frames) |
| Owner checkpoint A (`browse-a`) | `browse-a` on `0f0a4eb`: 5 pass, 1 fail (`browser-sim-mac` 24/25, `DIALOG_ANSWERED`); superseded by the `ci` stage |
| 3 — Search and fetch | Done (Linux: twin + fixture engines); Mac proof = `browser-sim-mac` search steps in the `ci` stage, live engines in `browse-b` |
| 4 — Context budget | Done (Linux); exact Apple token counts wait for the native counter (`setTokenCounter`), estimates are labelled |
| 5 — Interact tier | Done (Linux: twin + fixtures); Mac proof = `browser-sim-mac` act steps in the `ci` stage |

Gate 0–2 reports and the first Mac findings: [GATES_0_2](docs/build-contract/v6.8.7.1/GATES_0_2.md).

## Escalations for the one milestone run

- E1: `package.json` (new `gallery:reset-pin` script), `src/utils/bench/suites.ts`, `scripts/run-suites.mjs`, `scripts/quick-lane.mjs` (`--report`).
- E3: `scripts/tai-native/services.mjs`, `consent.mjs`, `scripts/tai-store/activity.mjs`, `capabilities/policy.ts` (`interact` row), `contracts/capability.ts` (effect). `dispatch.ts` unchanged.

## Gate 3 (D3) — search and fetch

- `web.search` / `web.fetch` (Read tier, `browser-read`, one dispatcher): LocAI Browser opens the engine's results page
  and `Browser/page/results.js` reads them (engine selectors, generic fallback; DuckDuckGo → Brave → Bing → Google; a bot
  wall is `engine-blocked`, never attempted). Fetch = open + `extract.js`, 60,000 chars; launcher memory only (30 min, 50
  docs, `browser-web.mjs`); Activity keeps URL, title, text hash, time.
- Answering (`src/utils/tai/browser/webLookup.ts`): ~1,200-char passages ranked with the Shelf's `rankHybrid` (words +
  Apple vectors when they answer within 1.5 s), top 6 as `[W1]…` data, tools off; LocAI appends `Sources: … (fetched HH:MM)`.
- Triggers: "search the web for / look up / google …", or the typed route's `needs_fresh_information` through the new
  `context.freshLookup` hook in `hybridBrain.ts` (web pages off → answered as before). "Looking that up" is said at once.
  A conversation holding Mail/Reminders/Contacts/Shelf/Hands facts asks `Search the web for "<query>"?` first.
- MacGPT (cloud) is not wrapped: page text is answered by a local brain only.

## Gate 4 (D5) — context budget

- One packer, `src/utils/tai/context/budget.ts`: window (Apple runtime-reported or 4K fallback; Qwen 16K), shares (task 8%,
  passages 45%, memory 8%, history 15%, output reserve 15% ≥ 512), overflow order passages → oldest history → memory, never
  instructions/task/reserve; `counting: exact|estimate` (chars ÷ 3 until a native counter is wired). Manifest on the turn
  (`route.contextManifest`; Qwen also on its receipt).
- Moved onto it: memory budgets (`MEMORY_BUDGETS`), Apple's catch-up bound, Qwen's history cap (12,000 → 7,371 chars),
  the Shelf reader's and web reader's passages (packed for Apple's window, the smallest that might answer).
- History: the hybrid's Apple-written rolling summary now keeps the last 2 turns verbatim, is rewritten in the background
  every 4 turns, and inherits the restrictions of the turns it covers. Older verbatim turns are kept only while they fit
  the 15% slice (safer reading of "last 2 turns verbatim plus a summary").
- Web follow-ups re-rank the pages already read (only right after a web answer); "summarize this page / <address>" notes
  up to 12 parts in the background lane, combines them, and says when the page was cut at 60,000 characters.
- `v686-macos27-readiness.ts`: "an OS change rebuilds both apps" counted 2; it is 3 since Gate 1 (stricter: Browser too).
- Not changed, noted: `v686-iphone-senses.ts` needs Swift but is not on the requiresSwift list (fails on Linux at base too).

## Gate 5 (D1/D2) — Interact tier

- `src/utils/tai/browser/commitRules.ts` (the one rule set, host-applied to the observed control; Commit wins):
  excluded fields, uploads, POST submits, submits in forms with sensitive fields, D1's word list (whole words), a submit
  with no form, a disabled control → Commit → "That step needs you." No override. GET text-only search forms → Interact.
- Effect `interact` (`EFFECT_POLICY`: asks, never rememberable, recorded); capability `browser.act` through the dispatcher.
- Consent `browser-interact`: one approval bound to task + https origin, reused within the task, ended by a new task,
  close, Stop, or `/tai/native/browser/end-task` (30 min at most). The app re-checks task and origin before acting.
- LocAI Browser `act` (Swift + twin, shared `act.js`): ring → telegraph delay (700 ms default, 0–2,000 setting) → Stop
  check → staleness check → script-driven press/type/select/scroll; `site-ignored-input`; never types into excluded fields.
- "search this site for X" (`browserInteract.ts`): reads the exact steps back, "go ahead"/"yes" approves the single
  pending approval, "no" ends it; owner input in the window → "You took over. Say 'go ahead' to resume."; "hold on"
  pauses, "stop" ends the task and its approval. Frames before and after are LocAI's; TAI's sentence is the caption.
- Fake parking re-homed as `parking.html`: select and type up to "Pay and reserve", which is refused (POST + "pay").
- Approval is conversational (voice or typed). No on-screen approval card was added in this gate.

## Questions for Ty

1. **"Fetch the top 3 in parallel (20 seconds total)":** LocAI Browser has one web view, so the three pages are read in
   turn inside the one 20-second budget (safer reading; no second browser process). Say if you want parallel windows.

Answered by Ty: (1) no PIN → Gallery images are hidden only while TAI captures the screen and come back by themselves (implemented: launcher sends a release when the capture ends; a set PIN stays locked); (2) `tai-native-build-stall.ts` requiring all three apps: approved.

## Owner-accepted exceptions

(1) Native Hands on real Chrome not demonstrated on Ty's Mac: hands-native-inspection, hands-native-execution and hands-native-contention NOT RUN (DUMMY_WINDOW_NOT_FOUND) after the separate-profile Chrome route; v6.8.7.1's LocAI Browser replaces this route. (2) Gate 8 real parking booking: DEFERRED / NOT RUN. (3) Shortcut creation: deferred. (4) Apple model retained-history and image-token accounting: unknown. (5) Model eval case 1 (arithmetic) missed by both models; informational, LocAI computes totals in code. (6) R3 changed one test assertion in v686-iphone-senses.ts (stricter) and moved window capture to display capture cropped to the window; review in v6.8.7.1. (7) Exceptions inherited from v6.8.6.6 stay as recorded in RESUME.md.

Accepted by Ty in the closeout kickoff. This build resolves (1) by replacing the Chrome route with LocAI Browser; the capture shield covers R3's display-capture-cropped-to-window path (6).

v6.8.7's RESUME at close: [RESUME_AT_CLOSE](docs/build-contract/v6.8.7/RESUME_AT_CLOSE.md).

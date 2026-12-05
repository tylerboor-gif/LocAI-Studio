# Gate H (session 2): small things carried from session 1, and Mini TIA's jump

Kickoff: [SESSION_2](SESSION_2.md), section "Gate H". Branch `claude/exciting-lovelace-bouhrn`. Commits `76c08b80` (items 1 and 2) and `987c4a3e` (Ty's addendum), both pushed with `[skip ci]`.

**Nothing in this gate has run on the CI Mac yet.** The session's last push runs it. Everything below was run in the container only.

Cost for Ty: $0; 0 private-cloud calls.

## Items

### 1. The native line says what it built

`scripts/native-preflight.mjs` used to print "Native components ready (unchanged source/platform stamps reused)" every time. It now prints a line made from the build report (`readyLine(report)`). For example:

"Native components ready: built LocAI Senses (41200 ms, its sources changed); LocAI Voice, LocAI Browser unchanged, reused."

- It names each app it built, how long it took, and why (sources, macOS, SDK, compiler or SDK features changed).
- It names the apps it reused.
- If the report has no apps, it says no app was asked for.
- Tests: `scripts/native-preflight.test.mjs`, 3 cases (built and reused; built nothing; the logged line comes from the report it was given).

### 2. The lane rule from GATE_0 Q1 ("build the rule")

In `scripts/quick-lane.mjs`: `PURE_DATA` is `/^src\/data\/[^/]+\.(ts|json)$/`, `GRID_LEFT_MS` is 5000.

A test is "left to the grid" when all of these hold:
- It is picked only because its source names a changed pure-data file's path as text, with no import (direct or through other files).
- It is in the change-impact tier and not held.
- Its recorded time is over 5 s.
- Nothing else selected it.

It is then listed with a note ("left to the grid: names <path> as text only (no import) and its recorded time is N s") and not run. A test that imports the file always runs. A test with no recorded time is never left, because the rule needs a time. The lane's PASS line now says "milestone, held or left-to-the-grid files touched, run before merge".

- Tests: `scripts/quick-lane.test.mjs`, 6 new `gridLeft` cases, 50 of 50 pass.
- `docs/TESTING.md` has a short paragraph on it.
- The two stale recorded times GATE_0 named are refreshed in `scripts/quick-lane-data.json`, from CI run 47444777502:
  - `v6885-gate-l-rehearsal`: 27733 ms to 65001 ms.
  - `gemini-surfaces-projects-ledger`: 79500 ms to 1079 ms.

### 3. Ty's comments

The "From Ty" lines in the kickoff were blank when the session started. So there was nothing to fix or answer, and the planner's defaults from session 1 stand: GATE_0 Q1 build the rule (item 2, built), Q2 as built, Q3 report only. GATE_R Q1 keep, Q2 keep. GATE_V Q1 to Q3 as built.

### 4. Addendum (Ty, 12-05, mid-session): Mini TIA jumped while her list was open

**What was wrong.** Opening Mini TIA's ideas or changes list made her jump around until it closed.

**Why.** Her drawer is a `role="dialog"` (`src/components/TaiDelivery.tsx:259`; it was line 246 when the kickoff was read). The dock treats every `[role="dialog"]` as a hard obstacle (`PANES`, `src/components/tai/useTaiDock.ts:34`). The dock's own exclusions (`mine`) covered only the whisper composer and the canvas. So her own drawer counted as in her way. The drawer is placed from her orb on every frame. She moved away from it, it followed her, and she moved again.

**What changed** (`src/components/tai/useTaiDock.ts`, `src/components/TaiDelivery.tsx`):
- `TAI_MINE` (useTaiDock.ts:169): her drawer and her node buttons are hers. They are never an obstacle.
- `drawerHolds` (useTaiDock.ts:171): while her Mini drawer is open she holds her spot. The dock skips placement and marks itself `data-tai-dock-held="drawer"` (useTaiDock.ts:291). Only Ty's own Move moves her. When the drawer closes she measures again.
- `miniDrawer` takes the roomier side unless a hard obstacle blocks it, and flips to the other side when that side fits (`DRAWER_H` 400).

**Test.** `tests/mounted-ui/v6886-s2-mini-drawer-hold.tsx`, 5 proves (ids `v6886.s2.h.…`):
- The drawer keeps its old side with nothing in the way.
- It flips when a hard obstacle blocks its side.
- With no room on either side, the roomy side is clamped as before.
- Her drawer and nodes are not obstacles.
- A full mount of the real `useTaiDock` and `TaiDelivery`: her spot is unchanged over 8 placement passes for each list (ideas and changes), and placement resumes after the drawer closes.

The existing `v6882-gate-e-delivery` miniDrawer test is unchanged and passes. The test is registered in `src/utils/bench/suites.ts`, with a row in `docs/TEST_DISPOSITION.md`.

## Questions for Ty

Each has the builder's default. Nothing waited on them.
- Q1: while her Mini drawer is open, only your Move moves her. If something else comes up under her, she stays and the drawer stays. Default: yes.

## Not proven

- Everything on Ty's Mac: that she now holds still, and that the drawer opens on the better side.
- The lane rule on a real CI run. It is proven by the fixtures only.

## How it was checked

In the container: `npx tsc -b` clean; `node scripts/preflight.mjs` exits 0; the tests this gate wrote or changed all pass (`native-preflight.test.mjs`, `quick-lane.test.mjs`, `v6886-s2-mini-drawer-hold.tsx`, `v6882-gate-e-delivery`). Swift-only subtests were not run: there is no `swiftc` on Linux. The quick lane was not run in the container. The CI Mac runs at the session's last push.

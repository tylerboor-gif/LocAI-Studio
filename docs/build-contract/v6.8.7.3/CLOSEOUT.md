# v6.8.7.3 — Close-out (2026-11-15)

Ty has decided to close v6.8.7.3 as it stands. This page records what his second Desk Lab run (`desk-2` on `bb9a2bd6`)
showed, how Ty sorted it, and what is carried forward. Nothing here is new product work: this push changes documents
and the words of the release notes only.

**Status: CLOSED with owner-accepted exceptions.** The milestone full grid did not complete (see "The grid"); Ty accepted that and the grid modernization effort remains OPEN. PR #110 carries the close for his review and merge.

## Ty's `desk-2` receipt on `bb9a2bd6`

Issue #101, last comment. **4 pass, 3 fail, 3 not run.** Three of the four passes are the kit, the launcher and the
native builds; the only desk step that passed outright is `desk2-tai-preview` (TAI on the picture, out of the way of a
hand, turned toward the object, never over a control: arrived 1, moved aside 1, turned 1, Ty saw it).

| Step | Receipt | What Ty did and said | Recorded as |
|---|---|---|---|
| `desk2-what-is-this` | FAIL `LOOK_NOT_IN_ACTIVITY` (1 look, attached, flashed, 0 Activity rows, 27.5 s to arm) | Repeated it by hand on `bb9a2bd6`: the look worked. | **Owner-confirmed by hand.** The probe's result is put down to the probe answering before TAI's turn had finished. **Not proven.** |
| `desk2-look-switch` | NOT RUN `NO_LOOK_ATTEMPTED` | Turned the switch off by hand; no look was taken. | **Owner-confirmed by hand.** |
| `desk2-hand-to-tai` | FAIL `HAND_OVER_NOT_ATTACHED` (with a conversation 0, without 1) | Worked by hand, very slow. | **Owner-accepted.** |
| `desk2-sides` | FAIL `NO_SIDE_ADDED` (26 tried, 0 added; 23 found nothing in front, 3 too big) | "More sides" does not work yet. | **Owner-accepted debt.** |
| `desk2-where-to-start` | NOT RUN `NO_DESK_LOOK_RECORDED` (no look, no decision recorded) | — | **Owner-accepted debt.** Unproven on Ty's Mac. |
| `desk2-names` | NOT RUN `NO_SUGGESTION_ACCEPTED` (0 suggested, 0 accepted, `byOwner` 1) | — | **Owner-accepted debt.** Unproven on Ty's Mac. |

Also accepted by Ty: the three `desk-1` steps that never ran (`desk-objects`, `desk-pickup`, `desk-replay`; the earlier
reading is that he did them before the probe asked, never proven), and `pickup-b`, which was not re-run after the Desk Lab
rework.

## What this means, plainly

- The Desk Lab's looks work by hand but are **slow**. Transcript `tai-mwhzf59l-guamep`: about 85 s from the question to
  the first sound, of which Qwen's own answer was 6.5 s. Where the other ~78 s went is not known.
- **"More sides" does not work yet.** 26 tries on Ty's desk added none.
- "Where do I start?" and TAI's name suggestions have **never been seen working** on Ty's Mac.
- The hand flip (rolling a hand over) and the shelf by hand were built after his first `desk-2` run and have not been
  seen on a real hand.

## What was rewritten in this push

- **Release notes** (the v6.8.7.3 entry in `src/pages/Releases.tsx`): words only, no logic. Raising and framing are gone.
  The entry now describes the reworked Desk Lab (corners, desk memory, numbered objects, point or close a hand to select,
  the copy from the at-rest picture, open and closed hand, TAI on the picture, the look switch) and says plainly that looks
  are slow and "more sides" does not work yet.
- **The Gate 7 hands-on list** ([GATE_7](GATE_7.md)): steps 7–10 rewritten the same way.
- `RESUME.md` (and its copy at close, [RESUME_AT_CLOSE](RESUME_AT_CLOSE.md)) and `BUILD_STATE.md`.

Every earlier report in this folder is a record of its day and is left as written; where one describes raising or
framing, the [Desk Lab rework](LocAI_v6_8_7_3_DESK_LAB_REWORK_2026-11-14.md) replaced it.

## Next builds

- **v6.8.7.4: TAI optimization.** Its Gate 0 is diagnostics.
- The Hub and code-map build follows it.

The list carried into v6.8.7.4 is in `RESUME.md` ("Carried to v6.8.7.4").

## The grid

**Correction (2026-11-15).** The run first read as "the grid" was the sandbox CI on `locai-sandbox`, not the milestone full
grid. The milestone full grid has **not** run on this build.

**Sandbox CI on candidate `609c6f4e`** (run 43731794850): 7 pass, 1 fail, 1 not run. Typecheck, production build, design
lint, native apps build, browser simulation (32 of 32) and the Swift-only tests (10 of 10) pass; the quick lane's 166 of 166
files pass (ESCALATED, as expected). The one failure, `evals-package-build`, has first error line `LocAIEvalsTests.swift:40:28
… plugin for module 'TestingMacros' not found` and `xcodeUsed: false`: the sandbox VM has the Command Line Tools, not full
Xcode. Environment, not code. Ty accepted it and will address the VM separately (exception 11 in `RESUME.md`).

**Milestone full grid attempt 1** (run 43734884754, 2026-11-15, source `289dd1b4`): **NOT RUN / INCOMPLETE.** It failed while
provisioning, before any qualification test. That run was started from `main`, so it used `main`'s copy of the workflow:
`python3` was a 3.15 pre-release, Pillow 11.3.0 had no ready-made wheel for it, pip tried to compile it and failed for lack
of the JPEG libraries. It is kept as evidence of an incomplete run. It is never a pass or a fail of the build, and no
grading rule was applied to it.

**The change** (`milestone-full-grid.yml` only; no product code, test or grading rule): the Python provisioning step is
replaced by an early *Environment preflight*, placed before the slow install. It checks git, node (24 or newer) and npm, free
disk (2 GB), and then uses `sandbox-ci.yml`'s solution: the first installed Python, newest stable first, that installs Pillow
11.3.0 from a ready-made wheel only (`--only-binary=:all:`, so nothing is ever compiled). A runner that cannot host the grid now
fails in seconds with the reason (written to `environment-preflight.txt` in the uploaded artifact), and the verify step
reports it as NOT_RUN_OR_INCOMPLETE as before.

**Checked independently** (Linux, the step's own script lifted from the YAML): healthy run exits 0 and puts the venv first on
`PATH`; Node older than 24 fails; an unobtainable Pillow fails with "no ready-made Pillow" rather than compiling. The real
GitHub-hosted and `locai-sandbox` runners have not run it yet. **A workflow runs from the ref it is dispatched from:** to use
the fix, start the grid with "Use workflow from" set to `claude/brave-fermat-w9igus`, not `main`.

**Milestone full grid attempt 2** (run 43738723676, 2026-11-15, source `61ed832a`, on `locai-sandbox`, dispatched from the
branch): **NOT RUN / INCOMPLETE.** The Python fix worked (environment preflight, `npm ci` and version, claim and production
readiness all passed). The grid then stopped in its native preflight, before any qualification test:
`PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: screen-geometry Swift compile failed`. The grid's own summary files were never written,
so the verify step reported `NOT_RUN_OR_INCOMPLETE: full grid artifacts absent`. Kept as incomplete evidence, never a pass or fail.

**The diagnostic gap, fixed.** The simulator (`screen-geometry-sim.mjs`) captures the compiler's version, whether it compiled
and the last 4000 characters of its output, but `scripts/preflight.mjs` threw only the reason, so the real error was lost.
`validateNativeResult` now appends the compiler, the `compiled` flag and the captured output to the error (for every native
simulation), with a test for the text. Nothing about what passes or fails changed. Checked independently on Linux (Swift
6.0.3): a stand-in compiler that fails produces the full evidence in the preflight error; the real `node scripts/preflight.mjs
--native` passes all 8 simulations.

**Classification of the screen-geometry failure: PROVISIONAL, evidence pending.**
- **Not an application regression:** `ScreenGeometry.swift`, `screen-geometry-sim.mjs` and its scenarios are byte-identical
  to `main` `25e25e69` (checked with `git diff`), the Swift is Foundation-only, and it compiles and passes all 5 scenarios with
  Swift 6.0.3 on Linux.
- **Environmental or inherited is not yet decided.** Only the sandbox's own compiler output can say which. A diagnostic
  workflow, `.github/workflows/screen-geometry-diagnostic.yml` (runs ONLY this simulation on `locai-sandbox`; prints the
  toolchain and the compiler's exact output; fires once when its own file changes, or by hand), was pushed on `f6baa6e6`. When
  this was written the runner had not picked it up (the sandbox Mac was likely off), so **no compiler error has been seen yet.**

## Owner decision (2026-11-15)

After attempt 2, Ty decided: "we'll fix it next time." He **accepted both failed milestone attempts** and asked that the
**testing apparatus / grid modernization effort from this build be recorded as OPEN**. Recorded as exception 12 in `RESUME.md`
and under "Carried to v6.8.7.4". Neither attempt is a pass or a fail; no qualification is claimed. The screen-geometry
diagnostic never ran (the sandbox Mac was off), so that failure's cause stays unclassified: not an application regression
(identical to `main`, passes on Linux), environmental or inherited undecided.

Left open for v6.8.7.4: read the screen-geometry compiler error on the sandbox, classify it, and complete a full grid; give the
sandbox VM a full Xcode (`evals-package-build`). Pull request #110 carries the close; Ty reviews and merges it.

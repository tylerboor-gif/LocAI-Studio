# v6.8.7.3 — Pick It Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

Version 6.8.7.3. Every gate is built. **Owner Checkpoint B was run by Ty on `c34e6835` (17 pass, 4 fail, 2 not run)**
and its fixes are pushed, verified on Linux only: [Checkpoint B](docs/build-contract/v6.8.7.3/CHECKPOINT_B.md). The
Swift in LocAI Senses changed (`ObjectLiftModule.swift`, `ObjectCutout.swift`); the sandbox Mac compiled it, but it
has never run against a real camera.
No candidate is named.

| Gate | State |
|---|---|
| 0–3 | Done. [Cleanup](docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md) · [debts](docs/build-contract/v6.8.7.3/GATE_0_DEBTS.md) · [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [Gate 3](docs/build-contract/v6.8.7.3/GATE_3.md). Archive branch `archive/evidence-pre-v6873` (never merged). |
| A | Run on `9ea94cd6`: [Checkpoint A](docs/build-contract/v6.8.7.3/CHECKPOINT_A.md). Its fixes passed at B except talking over TAI under "conversational". |
| 4–7 | Done. [Gate 4](docs/build-contract/v6.8.7.3/GATE_4.md) · [Gate 5](docs/build-contract/v6.8.7.3/GATE_5.md) · [Gate 6](docs/build-contract/v6.8.7.3/GATE_6.md) · [Gate 7](docs/build-contract/v6.8.7.3/GATE_7.md) (the command and the ten hands-on steps). |
| B | Run on `c34e6835`. Desk Lab reworked after it (how a lift starts, the cut-out, the border, one-hand gestures, Keep, picture size). **Needs a re-run.** |

## Continue here (for a fresh session)

1. **Read `sandbox-ci` for the branch tip** (GitHub tools): typecheck and build should now pass; only
   `evals-package-build` should fail. Fix anything else it names.
2. **Ty re-runs `pickup-b`**: pull, restart LocAI, `npm run probe -- --stage pickup-b --sha $(git rev-parse HEAD)`,
   then hands-on steps 3 and 8–10 in [Gate 7](docs/build-contract/v6.8.7.3/GATE_7.md), then "receipts are in".
3. **Read the receipt** from issue #101 (last comment; `get_comments` with `perPage: 1` and the last page). Fix one
   thing at a time, with the receipt naming the cause (house rule 15). What to look for:
   - `pickup-replica-lift`: `CUTOUT_IS_THE_WHOLE_PICTURE`, `noClearObject`, `borders`, `bordersFound`, `raised`, `framed`.
   - `pickup-replica-gestures`: each of the six counted.
   - `pickup-bargein`: a failure now carries its reason. `…_YIELDED` means "Ty" was heard, not "TAI" (question 2).
4. **If talking over TAI works under both settings,** retire `apple-bridge` (`v683.b.apple_end_to_end`), as Ty agreed.
5. **If Apple's voice still speaks first,** read "Reply voice" in that conversation's export before changing anything.
6. **Then name the candidate** (the branch tip; push nothing after). Ty starts the sandbox Mac, dispatches the
   milestone grid and decides the merge. Never dispatch the grid or merge.
7. Run `npm run test:quick` before each push (a fresh clone needs `git fetch --depth=200 origin main` first).

## What the sandbox Mac has shown

On `2c927ab4` (the Checkpoint B changes): **the changed Swift compiles** (LocAI Senses built from these sources), the
Swift-only tests pass 9 of 9 (the cut-out planner's 9 cases among them), and all 160 quick-lane files pass (ESCALATED:
E1, E4, UNCOVERED, for the milestone run). It failed on one TypeScript error that `tsc -b` catches and
`tsc --noEmit -p .` does not (`replica-spot` missing from `HandsEvent`), fixed in the next push: **use
`npm run typecheck`**. `evals-package-build` fails there only (that Mac's toolchain; it passes on Ty's Mac).

## Loose ends

- With a copy on the stage, Expand enlarges it and no longer lifts first (question 1).
- A hand resting on the keyboard can get a border around part of the keyboard. Not tuned; wait for Ty's Mac.
- The raise is read from the hand growing 15% in the picture (a camera looking down at the desk).
- On Linux `pickup-routing-flagged`'s harness ends `RETAINED_NOT_REPORTED`: the twin's Apple session reports no retained turns.
- TAI's orb turns when he looks, not at the lift; "I don't see anything in your hand" is shown, not spoken; the lift
  sound has its own switch; labels sit around the copy's edge.
- A kept object put back on the stage shows its saved notes; TAI does not look at it again.
- `pickup-b` has no step that keeps, recalls and deletes on the real stage (hands-on step 10 covers it).
- Object phrases are caught in the local voice options only, not in Grok or Gemini Live sessions.
- `scripts/qualification/v6863-ui-interactions.cjs` drives the old automation builder. Nothing runs it.
- A Say with no LocAI window open: a later build (Ty's answer).
- `docs/TEST_DISPOSITION.md`: the grand totals at the top were stale before this build.

## Questions for Ty

1. **Expand with a copy on the stage** now enlarges it for TAI and doesn't try to lift. The other side, or another
   object, is lifted by raising it or with the button. Right?
2. **"Ty" while talking over TAI.** If the next receipt says the recogniser heard "Ty wait", should "Ty" count as
   TAI's name for interrupting?
3. **Apple's voice at the start of a session.** Not fixed: no cause yet. If it happens, export that conversation.
4. **Still open from before** (you couldn't judge them yet): a second lift becomes the other side; a full shelf
   refuses a lift; an unnamed object is kept as "Object kept ⟨date⟩"; text read on an object passes through LocAI's
   private exchange folder for that one read and is deleted at once.

## Owner-accepted exceptions (carried unchanged from v6.8.7.2)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** fails only on Ty's Mac.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts`, `scripts/quick-lane.mjs`, `package.json` and `package-lock.json` (version 6.8.7.3).
- **E4:** `sessionProtocol.ts` changed (answered model, context record, sources): the selection exceeds 240 s.
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, `scripts/tai-store/triggers.mjs` (the Say action, late reminders), `scripts/tai-native/consent.mjs` (objectLift), `scripts/locai-tai-services.mjs` (kept-objects routes), `scripts/heal/remote-lane.mjs` (checkpoint zip), cloud lanes, memory store, the quota read, preference modules.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).

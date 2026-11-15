# v6.8.7.3 — Pick It Up

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · MILESTONE GRID NOT COMPLETED · PR OPEN FOR TY · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Close-out: [CLOSEOUT](docs/build-contract/v6.8.7.3/CLOSEOUT.md) (what Ty's `desk-2` run showed and what he accepted).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

Version 6.8.7.3. **Ty closed the build as it stands on 2026-11-15 and accepted the failures below (exceptions 11 and 12).** The milestone full
grid never completed. Both attempts are kept as **NOT RUN / INCOMPLETE** evidence, never a pass or a fail: attempt 1 (run
43734884754) failed provisioning (Python 3.15 and Pillow; fixed in the workflow); attempt 2 (run 43738723676, `61ed832a`)
passed provisioning and readiness, then stopped in the native preflight (`screen-geometry Swift compile failed`) before any
test. The cause was never classified: the Swift files are identical to `main` and pass on Linux, and the sandbox diagnostic
never ran (the Mac was off). **Ty: "we'll fix it next time."** **The testing apparatus / grid modernization effort from this
build remains OPEN** and is carried to v6.8.7.4. No qualification is claimed. After `609c6f4e` only documents, workflow
files, `scripts/preflight.mjs` and its test changed; no product code, no test weakened, no grading rule changed. Details:
[CLOSEOUT](docs/build-contract/v6.8.7.3/CLOSEOUT.md#the-grid).

| Part | State |
|---|---|
| Gates 0–7, Checkpoints A and B | Done. Reports in [the build's folder](docs/build-contract/v6.8.7.3/). Checkpoint B's Desk Lab answers were replaced by the rework. |
| Desk Lab rework, Desk Checkpoint 1 (`desk-1` on `c90d681b`) | Run by Ty: 8 pass, 1 fail, 3 not run. The three not-run steps are owner-accepted (exception 10). The one fail, `desk-select` (1 of 3 selected by pointing), was never re-run and is **not** on Ty's accepted list: open, flagged to the planner. |
| Desk Lab rework, Desk Checkpoint 2 (`desk-2` on `37df728c`, then `bb9a2bd6`) | Run twice. Second run: 4 pass, 3 fail, 3 not run, sorted by Ty. What worked by hand, what is accepted debt: see exception 9 and [CLOSEOUT](docs/build-contract/v6.8.7.3/CLOSEOUT.md). |
| `pickup-b` after the rework | Not re-run. Owner-accepted. |
| Release notes and Gate 7 hands-on list | Rewritten for the reworked Desk Lab (no raising or framing); they say plainly that looks are slow and "more sides" does not work yet. |
| Sandbox CI on `609c6f4e` (`locai-sandbox`, run 43731794850) | 7 pass, 1 fail (`evals-package-build`: environment, accepted, exception 11), 1 not run (quick lane ESCALATED, 166 of 166 files pass). Not the milestone grid. |
| Milestone full grid | **Not completed; failures owner-accepted (exception 12).** Attempts 1 and 2 are NOT RUN / INCOMPLETE. Grid modernization stays OPEN (Carried to v6.8.7.4). |
| Pull request #110 | Open for Ty to review and merge into `main` (updated to the final tip). Nobody else merges. |

## Continue here (for a fresh session)

1. **Ty reviews and merges PR #110.** Never merge it for him, never dispatch the milestone grid, and never claim owner-Mac
   acceptance or qualification from Linux.
2. **Next:** v6.8.7.4 is TAI optimization (its Gate 0 is diagnostics, starting from "Carried to v6.8.7.4" below, which
   includes the open grid modernization); the Hub and code-map build follows it.
3. **A clip Ty attaches can be replayed here:** `node -e "import('./scripts/tai-native/desk-memory.mjs').then(async m => { const { gunzipSync } = await import('node:zlib'); const { readFileSync } = await import('node:fs'); console.log(m.replayClip(m.decodeClip(gunzipSync(readFileSync(process.argv[1])))).lines.join('\n')); })" <clip.ldc.gz>`.
   Never commit a snapshot, a clip or an exported conversation.
4. **Swift on Linux:** Ty allowed downloading Apple's open-source Swift. A fresh cloud session installs it with
   `mkdir -p /opt/swift && curl -sS https://download.swift.org/swift-6.0.3-release/ubuntu2404/swift-6.0.3-RELEASE/swift-6.0.3-RELEASE-ubuntu24.04.tar.gz | tar xz --strip-components=1 -C /opt/swift`
   and puts `/opt/swift/usr/bin` on `PATH`. It compiles `DeskMemory.swift` (Foundation only); the camera code still
   needs the sandbox Mac.
5. **Next builds:** v6.8.7.4 is TAI optimization (its Gate 0 is diagnostics, starting from "Carried to v6.8.7.4" below);
   the Hub and code-map build follows it.

## How the Desk Lab is put together now

- **LocAI Senses** (`scripts/tai-native/Senses/`): `DeskMemory.swift` (pure: the work area, structure comparison, the
  settle rule, clips, the "more sides" tracker and cut), `DeskVision.swift` (the brightness grid, Apple's foreground mask
  on one part of the picture, the at-rest pictures, a side of a held object), `DeskLook.swift` (the work area with the
  numbers drawn on it), `HandPoseModule.swift` (`track` with `desk.corners`, `desk {do: corners|relearn|point|look|snapshot|clip}`,
  `replay`), `ObjectLiftModule.swift` (`lift {object}`), `AnalysisRate.swift` (30 / 15 / 5).
- **The twin** (Linux): `scripts/tai-native/desk-memory.mjs` mirrors `DeskMemory.swift` line for line;
  `desk-fixtures.mjs` generates desk scenes; `fixture-senses.mjs` plays them. `tests/live-session/v6873-desk-memory.ts`
  runs both on the same scenes and compares every event.
- **The page** (`src/utils/tai/senses/`): `deskProtocol.ts` (messages and records), `deskGeometry.ts` (corners),
  `deskObjects.ts` (inventory, selecting), `deskWatch.ts` (states, when a copy lifts, names, highlight),
  `replicaStage.ts` and `replicaGestures.ts` (the copy, its sides), `handShape.ts`, `deskDebug.ts`;
  `DeskLab.tsx`, `desklab/DeskObjectsLayer.tsx`, `desklab/ReplicaLayer.tsx`.
- **TAI and the desk:** `senses/deskSense.ts` (the fact, the pointing rule, naming, the switch), `senses/deskLook.ts`
  (a look: picture → on-device model, flash, Activity, name and highlight from the answer), `senses/withDesk.ts`
  (Qwen-only options; who counts as Ty at this Mac), `senses/deskPresence.ts` (Mini TAI on the picture),
  `brains/hybridBrain.ts` (search "Desk Lab rework (D11)"), `router/intents.ts` (`needs_desk_look`).
- **Launcher**: `/tai/native/desk-debug` (snapshots and clips in `.locai/tai/desk-debug/`); `/tai/native/lift-look`
  (a picture LocAI Senses holds → the local vision model's single-use slot; bytes from the page are never accepted);
  the first reply's wait for a warming Pocket voice is in `scripts/locai-tai-services.mjs`.

## Carried to v6.8.7.4

Everything here goes to v6.8.7.4 (TAI optimization), none of it is fixed in v6.8.7.3. The first list is the Loose ends
list exactly as it stood (one item removed, below).

- The three desk-1 steps that came back "not run" are explained by a reading (Ty did them before the probe asked), not
  by proof. One more `desk-1` run settles it.
- Same number on return is by size only (Ty: fine for now).
- Person segmentation is not used to keep arms out; the joints and a forearm brush are.
- An object lying across the edge of the work area is never outlined.
- Mini TAI's fallback spot on the picture ignores controls, so with no free corner he could sit over the shelf. Not seen; not fixed.
- Conversations dropping out at the start (Ty, desk-2 run): no cause found.
- Extra sides are not saved with a kept object (front and back only).
- A hand-over with no conversation answers only if Qwen is already loaded.
- With a Qwen-only option there is no routing decision, so only the pointing rule and naming work.
- `sense.desk.look` and `desk.highlight` are declared capabilities, but LocAI takes them for Ty's turn itself; they
  don't go through the capability dispatcher (the look path's own checks and the Activity entry stand in).
- `xai-realtime.ts`, `v684-gemini-live.ts` and `v6866-voice-picker.ts` may read Ty's real Pocket voice list the way
  `apple-bridge` did. Not checked.
- On Linux `pickup-routing-flagged`'s harness ends `RETAINED_NOT_REPORTED`: the twin's Apple session reports no retained turns.
- A kept object put back on the stage shows its saved notes; TAI does not look at it again.
- `scripts/qualification/v6863-ui-interactions.cjs` drives the old automation builder. Nothing runs it.
- A Say with no LocAI window open: a later build (Ty's answer).
- `docs/TEST_DISPOSITION.md`: the grand totals at the top were stale before this build.

Done at the close, so taken out of the list above: the release notes and the Gate 7 hands-on list used to describe raising
and framing; they now describe the reworked Desk Lab.

**Added at the close (Ty's desk-2 run, 2026-11-14):**

- **Slow desk looks.** Transcript `tai-mwhzf59l-guamep`: about 85 s from the question to the first audio, of which Qwen's
  own answer was 6.5 s. Where the rest went is not measured (this is where v6.8.7.4's Gate 0 diagnostics start).
- **The composer's "not listening" line** should say what TAI is doing (looking, thinking, speaking).
- **Conversations dropping out at the start.** Already in the list above, still no cause found; no new evidence.
- "More sides" does not work yet (exception 9); "where do I start?" and name suggestions are unproven (exception 9).
- **Testing apparatus / grid modernization (this build's effort): OPEN.** The milestone full grid has not completed on v6.8.7.3:
  attempt 1 (provisioning; workflow fixed) and attempt 2 (native preflight: `screen-geometry Swift compile failed`, cause
  unclassified) are NOT RUN / INCOMPLETE. To do: run `screen-geometry-diagnostic.yml` on `locai-sandbox` (a job from this
  build may still be queued there) to read the compiler's exact error, classify it (environmental, inherited or regression),
  then complete a full grid. The preflight now keeps compiler output; `evals-package-build` needs full Xcode on the sandbox VM.
- **`desk-select`** (desk-1: 1 of 3 selected by pointing) was never re-run, and Ty's acceptances at the close do not name it. Not accepted; the planner and Ty decide whether it is debt.

## Questions for Ty

1. **Conversations dropping out** (carried to v6.8.7.4). If it happens again, export that conversation and attach it to the session. Did it
   happen with the Desk Lab stopped as well, or only while it was running?
2. **"It".** Still open: "what is this" looks by rule; "what is it" is left to Apple's routing decision.
3. **Still open from before:** "Ty" as TAI's name while talking over him (if a receipt says `…_YIELDED`); a full shelf
   refuses a lift; an unnamed object is kept as "Object kept ⟨date⟩".

Answered on 2026-11-14: corners in a fixed order (yes); same number by size (yes, for now); Swift for Linux (yes);
`apple-bridge` (keep it); a wrist turn should flip the copy over (built); TAI's size on the picture is right;
"a pick-up needs the object selected first": hold off.

## Owner-accepted exceptions (1–8 carried unchanged from v6.8.7.2; 9–12 added at the v6.8.7.3 close)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** failed only on Ty's Mac (it read his real Pocket voices; made hermetic in Desk Checkpoint 1, kept by Ty's answer).

9. **`desk-2` on `bb9a2bd6`: 4 pass, 3 fail, 3 not run (issue #101), sorted by Ty on 2026-11-15:**
   - `desk2-what-is-this` (`LOOK_NOT_IN_ACTIVITY`): Ty repeated it by hand on `bb9a2bd6` and the look worked.
     **Owner-confirmed by hand.** The probe's result is attributed to answering before TAI's turn finished; not proven.
   - `desk2-look-switch` (not run): Ty turned the switch off by hand and no look was taken. **Owner-confirmed by hand.**
   - `desk2-hand-to-tai`: worked by hand, very slow. **Owner-accepted.**
   - `desk2-sides` (`NO_SIDE_ADDED`: 26 tried, 0 added, 23 no foreground): "more sides" does not work yet.
     **Owner-accepted debt.**
   - `desk2-where-to-start` (no desk look or decision recorded) and `desk2-names` (no suggestion): unproven on Ty's Mac.
     **Owner-accepted debt.**
10. **The three `desk-1` steps that never ran** (`desk-objects`, `desk-pickup`, `desk-replay`), **and `pickup-b` not re-run
    after the rework: owner-accepted.**

11. **`evals-package-build` fails on the sandbox VM only** (sandbox CI on `609c6f4e`, not the milestone grid): the VM has the Command Line Tools, not full Xcode, so the build reports `plugin for module 'TestingMacros' not found` (`xcodeUsed: false`). Environment, not code; Ty will address the VM separately.

12. **The milestone full grid did not complete on v6.8.7.3; Ty accepted both failed attempts** (attempt 1, run 43734884754:
    provisioning; attempt 2, run 43738723676: native preflight `screen-geometry Swift compile failed`, cause unclassified).
    Both stay NOT RUN / INCOMPLETE evidence. The grid modernization effort **remains OPEN** and is carried to v6.8.7.4.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts`, `scripts/quick-lane.mjs`, `package.json` and `package-lock.json` (version 6.8.7.3).
- **E4:** `sessionProtocol.ts` changed (answered model, context record, sources): the selection exceeds 240 s.
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, `scripts/tai-store/triggers.mjs` (the Say action, late reminders), `scripts/tai-native/consent.mjs` (objectLift), `scripts/locai-tai-services.mjs` (kept-objects routes), `scripts/heal/remote-lane.mjs` (checkpoint zip), cloud lanes, memory store, the quota read, preference modules.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).

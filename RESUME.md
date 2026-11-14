# v6.8.7.3 — Pick It Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

Version 6.8.7.3. Every gate of the original plan is built. Ty's second `pickup-b` (on `341b5517`: 18 pass, 3 fail,
2 not run) showed the Desk Lab still failing on his desk, so it is being **reworked** from a new plan:
[Desk Lab rework](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_DESK_LAB_REWORK_2026-11-14.md). It has two checkpoints.
**Desk Checkpoint 1 (hands only, no TAI) is built and waiting for Ty**:
[Desk Checkpoint 1](docs/build-contract/v6.8.7.3/DESK_CHECKPOINT_1.md). No candidate is named.

| Part | State |
|---|---|
| Gates 0–7, Checkpoints A and B | Done. Reports in [the build's folder](docs/build-contract/v6.8.7.3/). Checkpoint B's Desk Lab answers are replaced by the rework. |
| Desk Checkpoint 1 (D1–D9, D13–D15) | Built. Verified on Linux and by the sandbox Mac on `4e373a6a` (Senses compiles; Swift tests 10 of 10; quick lane 160 of 160). **Never run on a real camera.** Needs Ty's `desk-1` receipt. |
| Desk Checkpoint 2 (D5 "more sides", D10–D12: TAI on the preview, the desk as a sense) | **Not started. Do not start until the `desk-1` receipt is read and its failures fixed.** |
| Owner Checkpoint B again (`pickup-b`, hands-on list, candidate) | After Desk Checkpoint 2. |

## Continue here (for a fresh session)

1. **Wait for Ty's "receipts are in".** He runs `npm run probe -- --stage desk-1 --sha $(git rev-parse HEAD)` and
   attaches three debug snapshots (and maybe a clip) to the session.
2. **Read the `desk-1` receipt** from issue #101 (last comment; `get_comments` with `perPage: 1` and the last page).
   Fix one thing at a time, with the receipt or a snapshot naming the cause (house rule 15). What to look for:
   - `desk-reference-noise`: `referenceNoise` well above 0.01, or `relearns` > 0 with hands away → desk memory's
     thresholds don't suit his light or mat (`DESK_T_HI`, `DESK_T_LO`, `DESK_EDGE_FLOOR` in `Senses/DeskMemory.swift`
     and the same names in `scripts/tai-native/desk-memory.mjs`; keep the two identical).
   - `desk-objects`: fewer than three, or `dashed` true → look at a snapshot (the cells panel shows what changed).
   - `desk-select`, `desk-pickup` (`pickupMs`), `desk-handling` (`missing…` flags), `desk-hold-rates`, `desk-speed`.
3. **A clip Ty attaches can be replayed here:** `node -e "import('./scripts/tai-native/desk-memory.mjs').then(async m => { const { gunzipSync } = await import('node:zlib'); const { readFileSync } = await import('node:fs'); console.log(m.replayClip(m.decodeClip(gunzipSync(readFileSync(process.argv[1])))).lines.join('\n')); })" <clip.ldc.gz>`.
   Never commit a snapshot or a clip.
4. **Then Desk Checkpoint 2** from the rework plan (D10–D12 and D5's "more sides"), probe stage `desk-2`.
5. **Then** Owner Checkpoint B as the original plan has it. Before that run, replace the `pickup-b` steps
   `pickup-replica-lift` and `pickup-replica-gestures` (they still ask Ty to raise and frame).
6. Run `npm run test:quick` and `npm run typecheck` before each push (a fresh clone needs
   `git fetch --depth=200 origin main` first). Never dispatch the grid or merge.

## How the Desk Lab is put together now

- **LocAI Senses** (`scripts/tai-native/Senses/`): `DeskMemory.swift` (pure: the work area, structure comparison, the
  settle rule, clips), `DeskVision.swift` (the brightness grid, Apple's foreground mask on one part of the picture, the
  at-rest pictures), `HandPoseModule.swift` (`track` with `desk.corners`, `desk`, `replay`), `ObjectLiftModule.swift`
  (`lift {object}`), `AnalysisRate.swift` (30 / 15 / 5).
- **The twin** (Linux): `scripts/tai-native/desk-memory.mjs` mirrors `DeskMemory.swift` line for line;
  `desk-fixtures.mjs` generates desk scenes; `fixture-senses.mjs` plays them. `tests/live-session/v6873-desk-memory.ts`
  runs both on the same scenes and compares every event (the Swift half needs `swiftc`: the sandbox Mac).
- **The page** (`src/utils/tai/senses/`): `deskProtocol.ts` (messages and records), `deskGeometry.ts` (corners),
  `deskObjects.ts` (inventory, selecting), `deskWatch.ts` (states, when a copy lifts), `replicaStage.ts` and
  `replicaGestures.ts` (the copy), `handShape.ts`, `deskDebug.ts`; `DeskLab.tsx`, `desklab/DeskObjectsLayer.tsx`.
- **Launcher**: `/tai/native/desk-debug` (snapshots and clips in `.locai/tai/desk-debug/`).

## Loose ends

- A Swift compiler could not be installed in the cloud session (the download was refused), so Swift is only compiled
  by the sandbox Mac. If it is off, a Swift mistake reaches Ty's Mac unseen.
- Same number on return is by size only (the plan says size and appearance).
- Person segmentation is not used to keep arms out; the joints and a forearm brush are.
- An object lying across the edge of the work area is never outlined.
- The enlarged copy keeps two "Ask TAI" buttons until Checkpoint 2's desk sense replaces them.
- The old `pickup-b` replica steps still describe raising and framing (step 5 above).
- `xai-realtime.ts`, `v684-gemini-live.ts` and `v6866-voice-picker.ts` may read Ty's real Pocket voice list the way
  `apple-bridge` did. Not checked.
- On Linux `pickup-routing-flagged`'s harness ends `RETAINED_NOT_REPORTED`: the twin's Apple session reports no retained turns.
- A kept object put back on the stage shows its saved notes; TAI does not look at it again.
- `scripts/qualification/v6863-ui-interactions.cjs` drives the old automation builder. Nothing runs it.
- A Say with no LocAI window open: a later build (Ty's answer).
- `docs/TEST_DISPOSITION.md`: the grand totals at the top were stale before this build.

## Questions for Ty

1. **Marking the corners in a fixed order** (nearest your left hand, nearest your right hand, far right, far left) is
   how the Desk Lab learns which way is "away from you". Is that acceptable, or would you rather click any four corners
   and then one more click on your side of the desk?
2. **Tidying the desk.** A copy lifts when an object leaves in a closed hand, even if you didn't mean to select it.
   If copies appear while you are only tidying, should a pick-up need the object to be selected first (pointed at or
   its number pressed)?
3. **Same number when you set something down again** is decided by size alone for now. Good enough, or should it wait
   until it can also compare how the object looks?
4. **A Swift compiler in the cloud session.** May it download Apple's open-source Swift for Linux (from swift.org)?
   It would let the desk memory code be compiled and tested before a push even when the sandbox Mac is off.
5. **`apple-bridge`.** It should now pass on your Mac. Three of its four promises are also covered by the barge-in
   tests; the fourth (a spoken turn recognised on the Mac, nothing sent out, the microphone released) is not. Keep the
   test (my advice), or retire it and accept losing that fourth check?
6. **Still open from before:** "Ty" as TAI's name while talking over him (if a receipt says `…_YIELDED`); Apple's voice
   at the start of a session (export that conversation if it happens); a full shelf refuses a lift; an unnamed object
   is kept as "Object kept ⟨date⟩".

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

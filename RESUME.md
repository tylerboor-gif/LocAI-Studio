# v6.8.7.3 — Pick It Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

Version 6.8.7.3. Every gate of the original plan is built. The Desk Lab was **reworked** from
[Desk Lab rework](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_DESK_LAB_REWORK_2026-11-14.md) in two checkpoints.
Ty ran Desk Checkpoint 1 on `c90d681b` and Desk Checkpoint 2 on `37df728c` (`desk-2`: 4 pass, 1 fail, 5 not run).
**The fixes from his `desk-2` run are built and waiting for him**; see "After Ty's `desk-2` run" in
[Desk Checkpoint 2](docs/build-contract/v6.8.7.3/DESK_CHECKPOINT_2.md). No candidate is named.

| Part | State |
|---|---|
| Gates 0–7, Checkpoints A and B | Done. Reports in [the build's folder](docs/build-contract/v6.8.7.3/). Checkpoint B's Desk Lab answers are replaced by the rework. |
| Desk Checkpoint 1 (D1–D9, D13–D15) | Run by Ty. Receipt read and acted on. |
| Desk Checkpoint 2 (D5 "more sides", D10–D12) | Run by Ty once. The main failure (every desk look refused: the vision check was never run) is fixed with its cause proven; his other notes are fixed or instrumented. **The fixes have not run on his Mac.** Needs a second `desk-2` receipt. |
| Owner Checkpoint B again (`pickup-b`, hands-on list, candidate) | After Desk Checkpoint 2 is clean or sorted. |

## Continue here (for a fresh session)

1. **Wait for Ty.** He runs `npm run probe -- --stage desk-2 --sha $(git rev-parse HEAD)` again.
2. **Read the `desk-2` receipt** from issue #101 (last comment; `get_comments` with `perPage: 1` and the last page).
   Fix one thing at a time, the receipt naming the cause (house rule 15). What to look for:
   - `desk2-what-is-this`: `LOOK_REFUSED_VISION_NOT_READY` → Qwen isn't started or fails its vision check on his Mac
     (TAI's own sentence says which; `ensureVisionReady` in `senses/look.ts`). `LOOK_REFUSED_NO_PICTURE` → the object
     has no at-rest picture. `medianMs` is the time to arm the look; a slow ANSWER after that is Qwen, and the question
     becomes memory (his Mac is short of it with the Desk Lab on).
   - `desk2-where-to-start`: `DECISION_SAID_NO_DESK_LOOK` → Apple's decision answered none (the field's description and
     `deskRouterInstructions` in `router/intents.ts`); `DECISION_NOT_ANSWERED` → it failed; `NO_DESK_LOOK_RECORDED`
     with no decisions → the turn wasn't flagged by the pre-screen or Apple wasn't ready; `NO_HIGHLIGHT` → Qwen
     didn't say "number N".
   - `desk2-sides`: the reason counts and `medianRatio` say which bound to move (`deskSideCut` in `DeskMemory.swift`
     and its twin; `deskFindSide` in `DeskVision.swift`).
   - `desk2-tai-preview`: `underHandRows`, `movedAside`.
   - If conversations still drop out: ask for the export of one that did; read `record.evidence.timeline.events`
     (the stop event's reason, its time against the start, any error on the first reply).
   - The desk-1 steps that came back "not run" are still worth one more `desk-1` run.
3. **A clip Ty attaches can be replayed here:** `node -e "import('./scripts/tai-native/desk-memory.mjs').then(async m => { const { gunzipSync } = await import('node:zlib'); const { readFileSync } = await import('node:fs'); console.log(m.replayClip(m.decodeClip(gunzipSync(readFileSync(process.argv[1])))).lines.join('\n')); })" <clip.ldc.gz>`.
   Never commit a snapshot, a clip or an exported conversation.
4. **Then** Owner Checkpoint B as the original plan has it (full `pickup-b`, hands-on list, candidate named only when clean or sorted).
5. Run `npm run test:quick` and `npm run typecheck` before each push (a fresh clone needs
   `git fetch --depth=200 origin main` first). Never dispatch the grid or merge.
6. **Swift on Linux:** Ty allowed downloading Apple's open-source Swift. A fresh cloud session installs it with
   `mkdir -p /opt/swift && curl -sS https://download.swift.org/swift-6.0.3-release/ubuntu2404/swift-6.0.3-RELEASE/swift-6.0.3-RELEASE-ubuntu24.04.tar.gz | tar xz --strip-components=1 -C /opt/swift`
   and puts `/opt/swift/usr/bin` on `PATH`. It compiles `DeskMemory.swift` (Foundation only); the camera code still
   needs the sandbox Mac.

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

## Loose ends

- The three desk-1 steps that came back "not run" are explained by a reading (Ty did them before the probe asked), not
  by proof. One more `desk-1` run settles it.
- The release notes and the hands-on list (Gate 7) still describe raising and framing. Rewrite them for the reworked
  Desk Lab before Owner Checkpoint B.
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

## Questions for Ty

1. **Conversations dropping out.** If it happens again, export that conversation and attach it to the session. Did it
   happen with the Desk Lab stopped as well, or only while it was running?
2. **"It".** Still open: "what is this" looks by rule; "what is it" is left to Apple's routing decision.
3. **Still open from before:** "Ty" as TAI's name while talking over him (if a receipt says `…_YIELDED`); a full shelf
   refuses a lift; an unnamed object is kept as "Object kept ⟨date⟩".

Answered on 2026-11-14: corners in a fixed order (yes); same number by size (yes, for now); Swift for Linux (yes);
`apple-bridge` (keep it); a wrist turn should flip the copy over (built); TAI's size on the picture is right;
"a pick-up needs the object selected first": hold off.

## Owner-accepted exceptions (carried unchanged from v6.8.7.2)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** failed only on Ty's Mac (it read his real Pocket voices; made hermetic in Desk Checkpoint 1, kept by Ty's answer).

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts`, `scripts/quick-lane.mjs`, `package.json` and `package-lock.json` (version 6.8.7.3).
- **E4:** `sessionProtocol.ts` changed (answered model, context record, sources): the selection exceeds 240 s.
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, `scripts/tai-store/triggers.mjs` (the Say action, late reminders), `scripts/tai-native/consent.mjs` (objectLift), `scripts/locai-tai-services.mjs` (kept-objects routes), `scripts/heal/remote-lane.mjs` (checkpoint zip), cloud lanes, memory store, the quota read, preference modules.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).

# v6.8.7.3 Gate 5 — The replicator: hold, lift, look, drop (D7)

Nothing here is proven on your Mac yet. The Swift in LocAI Senses has never been compiled (no Swift in the Linux container); the sandbox Mac compiles it, and `pickup-b` proves the rest.

**Changed after Owner Checkpoint B** ([what and why](CHECKPOINT_B.md)): how a lift starts (hold it still for a
border, raise it; or frame it with both hands and widen), what Expand does with a copy on the stage (enlarges it), the
one-hand gestures (the other hand may rest in view; a pinch starts on the copy) and where Keep is. Points 1–5 below
describe the build as it was at Checkpoint B.

## What you can do

1. **Lift.** In Test Lab → Desk Lab, press Start, hold something up and make the Expand gesture (or press "Lift what I'm holding"). LocAI Senses takes one full-resolution still, cuts out the object in your hand and trims the hand away. A scan line sweeps the object on the picture, the copy peels off with a glow and floats on the stage, and a quiet sound plays ("Sound on a lift" turns it off). With reduced motion it simply fades in.
2. **Nothing in hand.** The Desk Lab says "I don't see anything in your hand." and Expand enlarges the camera view as it always did.
3. **Handle the copy.** Pinch and drag moves it. Two pinched hands turning rotates it. Pinch and hold opens a magnifier. Drag it to a side edge and let go to put it on the shelf (up to three; click one to bring it back). Push an open palm toward the camera to let it go. Buttons under the picture do the same things.
4. **The other side.** Turn the object over and lift again while its copy is on the stage: the two become front and back. Turn your open hand over (or press Flip) to see the other side.
5. **TAI looks only when you enlarge it.** With empty hands, Expand enlarges the copy (or press "Enlarge for TAI"). That is the moment TAI is shown the cut-out, with the line "TAI is looking at this object." His answer appears under the picture, the copy takes the name he gives it, and the parts he names (and text Apple Vision reads on it) are pinned to the copy as labels. Pinch or press a label and he says more. While it stays enlarged you can ask out loud, "what is this?" or "read the label"; two buttons do the same. Collapse shrinks it.
6. **Two cameras.** One menu, **Close-ups: Desk webcam · iPhone**. With the iPhone chosen it is held ready during the run (connected, not shown, not analysed) and the lift's still comes from it. Its picture appears only as a small inset during a lift and while a copy from it is enlarged. If it finds nothing in your hand or isn't connected, the still comes from the desk webcam and one line says so. "Keep the iPhone ready" off makes it start on demand, with "Getting the close-up…".
7. **When the Mac is short on memory** the Desk Lab shows: "The Mac is short on memory. Shutting the sandbox Mac down helps." (built in Gate 4).
8. **Stop** clears the stage. Copies vanish when the run ends (keeping them is Gate 6).

**Privacy line on the page:** "Frames stay on this Mac and aren't saved. TAI sees a still only when you enlarge an object you lifted. Nothing is kept unless you say to keep it." The Desk Lab's consent wording in the launcher says the same.

**Release-notes line (for Gate 7; there is no 6.8.7.3 entry yet):** "First version of lifting an object: the edges of the cut-out are rough around your fingers."

## How it is built

| Piece | Where |
|---|---|
| The copy's state, the lift, the look (outside React) | `src/utils/tai/senses/replicaStage.ts` |
| Calls to LocAI Senses: `standby`, `release`, `lift`, and the look | `src/utils/tai/senses/objectLift.ts` |
| What is drawn on the stage and under it | `src/components/desklab/ReplicaLayer.tsx` (mounted as children of `DeskStage`), styles in `src/styles/78-ui-blocks.css` |
| The Desk Lab page: Close-ups, sound, privacy copy, wiring | `src/components/DeskLab.tsx`; `TaiAppHost.tsx` passes the conversation's "say this" |
| The sound | `src/utils/tai/senses/replicaCue.ts` |
| Launcher rules and the look route | `scripts/tai-native/services.mjs`, `consent.mjs` |
| The twin of the lift for tests | `scripts/tai-native/fixture-senses.mjs` (`objectLift`), `fixture-broker.mjs` |
| LocAI Senses | `scripts/tai-native/Senses/ObjectLiftModule.swift` (the cut-out now travels in pieces) |
| New seams in the Desk Lab's run | `DeskSession.onFrame`, `DeskSession.currentRunId` |

**Consent, the safer arrangement.** Every lift, every standby and every look takes its own one-use `desk-lab` grant. Nothing reuses the running Desk Lab's grant. The launcher adds three rules of its own:
- a lift or standby is refused unless a Desk Lab run is tracking;
- when the run ends the launcher releases the close-up camera itself and forgets the cut-outs;
- a look can only send a cut-out the launcher itself received from LocAI Senses during this run. The page names it by its SHA-256 and cannot upload bytes of its own.

**The look path.** Enlarging calls `/tai/native/lift-look`. The launcher puts that cut-out in the local model's single-use slot, the page confirms the hash of what it shows (`look.ts`: `showCapture`, `confirmLook`), and the question goes to TAI as a turn of the conversation, exactly like a spoken look. It needs a conversation on a Qwen option; otherwise the panel says why and nothing is sent. No other code path in the replicator reaches a model.

**A fix found on the way.** A full-resolution cut-out is bigger than the 1 MiB limit on one message between LocAI Senses and the launcher, so every real lift would have failed. The cut-out is now sent in pieces and joined by the launcher, in memory only. A cut-out over 5 MB is made again smaller so it fits the model's slot.

## How it is tested (Linux)

| Test | What it shows |
|---|---|
| `tests/live-session/v6873-object-lift.ts` | Through the real launcher routes and the twin: a PNG with transparency; nothing-in-hand and a missing camera said; one grant per lift, standby and look; refused without a run; released and forgotten at Stop; the model's slot gets exactly the bytes LocAI Senses made. |
| `tests/live-session/v6873-replica-stage.ts` | Lift, pairing, shelf limit, hand gestures, iPhone with webcam fallback, on-demand line, TAI shown a cut-out only on enlarge (the production look path), notes, name and labels, the keeping seam. |
| `tests/mounted-ui/v6873-replicator.tsx` | The real Desk Lab with streamed joints: the Expand gesture lifts onto the stage's overlay, pinch moves it, no look until it is enlarged, then exactly one, the on-screen line, Collapse, Stop; the Close-ups menu, standby, inset, release; once more through the real launcher and twin. |
| `tests/mounted-ui/v687-desk-gestures.tsx` (changed) | With nothing in hand, Expand still enlarges the view, and says nothing was held. |
| `scripts/probe/pickup-replica.test.mjs` | The four probes' codes; nothing not done is ever a pass; numbers and flags only. |

Also run and passing: `tai-native-broker.ts`, `v6873-desk-tracker.ts`, `v6873-desk-smooth.tsx`, `v6866-desk-lab.tsx`, `v6873-replica-gestures.ts`, the look tests, `npm run typecheck`, `check:design`, `check:artifacts`, `probe:test`.

## What only your Mac can prove (`pickup-b`, after the Desk Lab steps)

| Step | What you do | What it reports |
|---|---|---|
| `pickup-replica-closeup` | Two short runs: Close-ups on the desk webcam, then on the iPhone. | Standby time, LocAI Senses' processor use and the webcam's frame rate with and without standby, time to a still per camera, thermal state. `STANDBY_DISTURBS_WEBCAM`, `STANDBY_COSTLY` or `STANDBY_WARMS_THE_MAC` mean: turn "Keep the iPhone ready" off. |
| `pickup-replica-lift` | Hold something up, Expand. | Still taken, object found, cut-out size, time from gesture to copy. `NOTHING_FOUND_IN_HAND`, `NO_STILL_TAKEN`, `OWNER_SAW_NO_COPY`. |
| `pickup-replica-gestures` | Do the six gestures once each. | A count for each; a missing one is flagged (`missingRotate`, …). |
| `pickup-replica-look` | Lift, handle the copy, then enlarge with a Qwen conversation on. | `LOOK_ONLY_ON_EXPAND`, or `LOOK_WITHOUT_EXPAND` if anything was sent earlier. |

Also only the Mac can show: that the Swift compiles (sandbox-ci); how good the cut-out is; whether the local model reads a PNG with a transparent background well; how the gestures feel while holding an object; the sound's loudness.

## The seam for Gate 6 (keeping objects)

- `ReplicaStage.expandedReplica()` → `{ id, front: Uint8Array, back: Uint8Array | null, name: string | null, notes: string | null } | null`. PNG bytes with transparency; null unless a copy is enlarged.
- `ReplicaStage.addReplica({ front, back?, name?, notes?, width?, height? })` → the new copy's id, or null when the shelf is full. A copy put back this way shows its saved notes when enlarged and is **not** sent to TAI again (the launcher only sends cut-outs from this run's lifts). If Gate 6 wants TAI to look at a kept object again, the launcher has to load it from the store itself.
- `<DeskLab keepSlot={stage => …} />` renders into `[data-replica-keep-slot]` on the enlarged copy's panel: the place for "Keep".
- `ReplicaStage.subscribe` / `state()` for a drawer; `ReplicaStage.dismiss(id)` for "forget this object" on the stage.

## Not done, or done differently

- **TAI's orb** reacts when he looks (the existing look animation). It does not turn at the lift itself; there is no hook for that outside the look.
- **"Off when LocAI is muted."** LocAI has no single mute setting, so the Desk Lab has its own "Sound on a lift" switch.
- **"I don't see anything in your hand"** is shown on the page, not spoken; there is no way to have TAI speak a fixed line outside a turn.
- **Labels** sit around the copy's edge. TAI gives no positions, and Vision's text boxes aren't used yet.
- **Text Vision reads:** the cut-out passes through LocAI's private exchange folder for that one read and is deleted at once (the existing "read text in an image" path).
- **`docs/PROBE_KIT.md`** still needs the `pickup-b` stage list (Gate 7).

## Questions for Ty

1. **Voice while enlarged.** After TAI's first answer, one more look waits for the next thing you say, whatever it is (two minutes at most, withdrawn when you shrink the copy). So an unrelated question asked then also carries the picture to the local model. Should it be limited to "what is this?" and "read the label"? That needs a small change in the conversation code.
2. **A second lift pairs as the other side** whenever a one-sided copy is on the stage. To lift a different object, put the first on the shelf or let it go. Is that right, or do you want a time limit on pairing?
3. **The sound** follows its own switch (question above). Say if it should follow something else.
4. **A full shelf** refuses a new lift with one line rather than dropping the oldest copy. Good?

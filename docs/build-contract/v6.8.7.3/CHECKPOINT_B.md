# v6.8.7.3 — Owner Checkpoint B: what the receipt said, and what changed

Ty ran `pickup-b` on `c34e6835` (2026-11-14: 17 pass · 4 fail · 2 not run), tried the Desk Lab by hand and sent a
screenshot. Everything below is verified on Linux only unless it says otherwise. The Swift in LocAI Senses was changed
and **has not been compiled here**; the sandbox Mac compiles it.

## The Desk Lab (Ty's five observations)

| # | What Ty saw | What the receipt says | What was done |
|---|---|---|---|
| 2 | The copy was a small picture of the whole desk. | `pickup-replica-lift`: the cut-out was 1920 × 1038 of a 1920 × 1080 still. Vision was asked to separate the foreground of the whole picture, and everything on the desk that touched either hand counted as "the object". | LocAI Senses now finds the hands in the whole still, then looks for the object **only in the part of the picture around one hand** (or between two framing hands). That is the zoom: the part is cut from the full-resolution still. A result that fills even that part is refused ("no clear object") instead of shown. The forearm is trimmed away like the hand. |
| 1 | Can't make Expand while holding something. | No number for this; it is how the gesture was designed. | Two new ways to lift, neither needing two free hands. **Hold it still:** a gripping hand that stays put for half a second is looked at, and a border appears around what was found. **Raise it** toward the camera and the copy lifts. Or **frame something on the desk** with both hands (border), then widen them: the Expand gesture now lifts what is between the hands. The button still works. |
| 3 | Wants a border around identified objects. | | The border above: drawn on the live picture around what LocAI Senses found, following the hand, with one line saying what to do next. Finding it makes no picture: only where the object is comes back. |
| 5 | Only the two-hand rotate worked. | `pickup-replica-gestures`: rotate 18; move, magnifier, shelf, let go and flip all 0. In the code those five needed **exactly one hand in view**; at a desk the other hand is nearly always in view (it is in the screenshot). | The hand that acts is now the one that pinches, pushes or turns; the other may rest in view. Each open palm is followed on its own, so a resting palm does nothing. A pinch has to **start on the copy** to move or magnify it, so a hand that is pinching because it holds something small doesn't drag the copy about. |
| 5 | No "keep objects" anywhere. | | Keep showed only on an enlarged copy, and "Kept objects" sat below the gesture tests. Keep (with the name field) now sits beside the copy's buttons whenever a copy is on the stage, and "Kept objects" is directly under the camera. |
| 4 | The picture should be 1.5–2× larger. | | The stage grows to 1,120 px wide (it was 640), as far as the column allows. "Expand view 2×" still doubles it. |

**Changed on purpose, so say if it's wrong:** with a copy on the stage, the Expand gesture now enlarges it (the moment
TAI looks) and does not try to lift first. To lift the other side, or another object, raise it or use the button.

**Risks, stated.** None of this has run on a Mac. Whether Vision separates an object from a busy desk inside the
smaller part is the open question; the next receipt says (`CUTOUT_IS_THE_WHOLE_PICTURE`, `noClearObject`, `borders`,
`bordersFound`, `raised`, `framed`). A hand resting on the keyboard may get a border around part of the keyboard: that
is the Desk Lab saying truthfully what it would lift. The raise is read from the hand growing by 15% in the picture,
which suits a camera looking down at the desk; from a camera in front of you it means moving the hand toward it.

Files: `Senses/ObjectLiftModule.swift`, `Senses/ObjectCutout.swift` (and its Swift test harness, 9 cases),
`senses/liftTriggers.ts` (new), `senses/replicaGestures.ts`, `senses/replicaStage.ts`, `senses/objectLift.ts`,
`senses/look.ts`, `DeskLab.tsx`, `desklab/ReplicaLayer.tsx`, `desklab/KeptObjects.tsx`, the launcher (`services.mjs`),
the twin (`fixture-senses.mjs`), the three replica probes.

## Ty's answers

| Q | Answer | Done |
|---|---|---|
| 1 | Yes, retire the five old Ollama claims | See "The rest of the receipt". |
| 2 | Leave the probe-only memory route in, and add a setting | See "The rest of the receipt". |
| 3 | Limit the picture to questions about the object; "what am I holding" should work too | Done. While a copy is enlarged, the waiting look goes only with words about the object ("what is this", "what am I holding", "read the label", "what does it say"…). Anything else carries no picture, and the look keeps waiting. |
| 4–6 | Couldn't judge: lifting and keeping weren't working | Still open; they can be judged once a lift works. |

## The rest of the receipt


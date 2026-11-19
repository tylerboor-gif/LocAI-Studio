# v6.8.8 Block D, step D0 - report (measure the held-object cut-out)

**Status.** In progress on branch `claude/zealous-lamport-joay5y`. Linux only so far. Nothing here is owner-Mac acceptance.

## 1. What decides "no-foreground" and "too-big" (read from the code, before any change)

Code read at `6c00353e`. Files: `scripts/tai-native/Senses/HandPoseModule.swift` (`deskFrame`, `takeSide`),
`scripts/tai-native/Senses/DeskVision.swift` (`deskFindSide`), `scripts/tai-native/Senses/DeskMemory.swift`
(`DeskSides`, `deskPalm`, `deskHandZones`, `deskSideCut`). The JavaScript twin `scripts/tai-native/desk-memory.mjs`
mirrors `deskSideCut` line for line.

**When a try happens.** After desk memory reports an object "removed", `DeskSides` follows the hand nearest where it
lay. A try is taken when that hand has been in view and steady for 400 ms (it moved under 0.15 palm lengths), at least
1.2 s after the last try, within 30 s of the pick-up, until 4 views were added or the object is set down again. A palm
length is wrist to middle knuckle on the desk camera's analysis grid (384 wide).

**The crop.** `takeSide`: the box of that hand's confident joints (confidence 0.3 or more), grown by 1.5 palm lengths
on every side, scaled from the grid to the camera picture. Apple's foreground instance mask
(`VNGenerateForegroundInstanceMaskRequest`) runs on that crop only. No observation back: reason `no-mask`. Crop under
16 picture pixels on a side: `crop-too-small`.

**The hand capsules.** `deskHandZones`, for every hand in the frame (not only the holding one): a capsule around each
finger bone and each wrist-to-knuckle bone, radius 0.9 palm, and one forearm capsule from the wrist 8 palms back along
the knuckle-to-wrist line, radius 0.8 palm.

**`deskSideCut`, in order:**

1. An instance (a non-zero label in the crop's mask) is "in the hand" when one of its pixels lies within any capsule
   widened 1.5 times (the grip).
2. An instance in the hand whose bounding box reaches all four edges of the crop (left, top, right and bottom) is taken
   to be the desk and skipped.
3. **`no-foreground`** (`DeskMemory.swift` line 538): no instance is left after steps 1 and 2. So it means one of:
   the mask held no instance at all in the crop; no instance came within the grip; or every instance within the grip
   had a box that spans the whole crop and was skipped as the desk.
4. Otherwise the kept pixels are those instances' pixels minus the capsule pixels (radius not widened). Kept area is
   counted in grid pixels: kept label pixels × (grid pixels per label pixel)².
5. Kept area under 0.25 × the area at rest: `only-hand` (the instances reached 0.25 before the capsules were taken
   away) or `too-small`.
6. **`too-big`** (line 542): kept area over **6 ×** the area at rest. The area at rest is the area of the hull desk
   memory saw change when the object left (`deskHullArea` of the "removed" event), in grid pixels.
7. The kept box's short side under 6 grid pixels: `sliver`. Else the view is kept (then `deskFindSide` refuses a kept
   box under 8 picture pixels as `crop-too-small`).

**What this says about the four candidates (reading only, nothing confirmed).**

- *Hand and object are one instance, so subtracting the hand removes both.* In its plain form this gives `only-hand`
  or `too-small`, **not** `no-foreground`: an instance that includes the hand always reaches the grip. It gives
  `no-foreground` only together with step 2: hand, forearm and object as one instance can touch all four edges of a crop
  that is only 1.5 palms bigger than the hand (the arm leaves by one edge, the object reaches the others), and is then
  skipped as the desk.
- *The crop is too tight.* Same mechanism: a tight crop makes step 2 more likely, and cuts the object off.
- *The object is not salient at that distance.* Gives an empty mask: `no-mask` if Apple returns no observation, or
  `no-foreground` if it returns one with no instance near the hand. Which of the two Apple does is not known from here.
- *The area band rejects an object held close to the camera.* Gives `too-big`, never `no-foreground`. The area at rest
  is measured where the object lay; held up, it is nearer the camera and looks bigger by the square of the distance
  ratio. Anything Apple joins to the instance outside the capsules (sleeve, arm past 8 palms, body) also counts.

So "no-foreground" on 23 of 26 tries means Apple returned a mask and the code then found nothing it accepts near the
hand. The measurement (item 2) counts each filter separately so the receipt names which one.

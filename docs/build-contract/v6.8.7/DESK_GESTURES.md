# Desk Lab corrective — v6.8.7

Owner reported that detected poses failed to advance or act. Treat the previous
candidate as **owner FAIL**; its fixture PASS did not prove usable gestures.

Start now visibly turns Gesture actions On for that camera run. Off remains
available for tracking only. The status above the camera shows motion/hold
progress and accepted action count. Each dispatched action completes its own
guide step, then opens the first unfinished step. Left swipe advances to Expand.
The guide reports completion only after all five actions actually dispatch.

| Gesture | Action | Acceptance |
| --- | --- | --- |
| One open hand right / left | Complete that guide step | Natural horizontal stroke, ≥3 samples / 140 ms; palm-scaled distance 12–20% of view, within 1.8 s; no stationary prelude |
| Two hands widen square / sphere | Camera view doubles, screen-capped | Open, cupped or thumb/index corners; both sides outward ≥3.5% of view and gap grows ≥10% or 25% of original gap; ≥3 samples / 220 ms |
| Two hands move inward | Close the expanded preview; camera stays on | Paired inward motion over at least 350 ms, both sides move; fast claps and two-hand translation refuse |
| Isolated middle finger | Abort camera, clear frames and close expanded view | Middle extended; pointer/ring/little visibly folded, ≥700 ms / 3 fresh samples; drift bounded |
| Pointer | Pose readout | Cannot satisfy middle-finger Stop |

The former all-21-joints ≥65% requirement rejected ordinary partial/occluded
hands. Recognition now checks only the joints needed for each pose: hand ≥45%,
position joints ≥35%, and Stop's critical middle/index joints ≥50%. Unknown
pointer identity never counts as folded. The thumb can rest on the folded
pointer; pinch still requires joined fingertips away from the palm. Loose shape
sensitivity never bypasses freshness or the strict Stop identity check.

Inter-frame continuity tolerates up to 650 ms, while the original **450 ms
maximum captured-frame age remains unchanged**. Replay, stale/future frames and
critical Stop confidence loss clear the hold. Brief motion-only uncertainty is
bounded to 180 ms. Rest or lower the hands between actions (300 ms neutral,
800 ms cooldown). Mirror, sensitivity, arming and run changes reset history.
Hidden-tab, unmount, camera-loss and screen-lock Stop paths remain in force.

A dispatched owner gesture also pauses the local Hands rehearsal, invalidates
its observation/approval and requires explicit inspection/resume. It grants no
booking or payment authority.

Eight gesture cases plus six inherited lifecycle cases pass. New cases cover
120/200/300/500 ms frame intervals, partially hidden joints, natural motion,
pointer/middle negatives, freshness/replay, all four mounted actions, visible
Start arming, guide completion, transport abort and restart. Browser checks
stream actual NDJSON against the built app with real clocks and 125 ms capture
delay in light/dark/narrow layouts. Synthetic imagery is not a real-hand or
owner-Mac accuracy measurement. The existing `desk-gestures` probe has eight
owner-observed checks; any failed or unexercised case cannot pass.

## November 10 owner follow-up

The verified Mac run accepted swipes and Expand but failed ordinary-motion
rejection and middle Stop. Both remain owner FAIL until a new measured run.
Eight cards now cover pinch, pointer, open palm, middle finger, both swipes,
Expand and Collapse, with motion progress and persistent acceptance state.

Swipe guards now reject slower than 12% of view/second, excessive vertical
drift, changes in apparent hand size above 18%, and inefficient/backtracking
paths. There is still no artificial stationary prelude. Collapse requires an
expanded target and slow inward motion; the opposite direction can follow
Expand after a short reversal guard without lowering the hands.

Middle Stop uses palm-axis and curl evidence, including a folded pointer whose
tip projects above its knuckle. It retains 50% confidence on pointer/middle
joints and immediate reset on critical confidence loss. Pointer, two raised
fingers and forward curled pinch remain refused. The middle card explains
which finger needs correction. Rotation fixtures and ordinary-motion negatives
pass; synthetic success is not live recognition proof.

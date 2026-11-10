# Desk Lab gesture slice — v6.8.7 in progress

Direct owner additions implemented on the existing Apple Vision landmark stream.
No Swift, model, capture permission, financial approval or TAI executor route added.

| Gesture | Local action | Activation |
| --- | --- | --- |
| One-hand swipe right / left | Next / previous gesture guide | Gesture actions On; open palm still for 300 ms, then horizontal stroke of 20% of the view within 900 ms |
| Two-hand widening | Camera view window at twice its prior width, capped to available screen | Two open/ cupped hands or thumb/index L-corners, both moving outward; ≥350 ms, ≥55% wider and ≥18% of frame wider |
| Isolated middle finger | Abort the camera run, clear frames, close expanded view | Pointer/ring/little folded; middle extended and steady for ≥700 ms |
| Pointer | Pose readout only | Cannot satisfy middle-finger Stop |

All actions require fresh frames and hand/joint confidence ≥0.65. Sensitivity
adjusts pose shape, never bypasses confidence, freshness or middle/index identity.
Held gestures fire once. Neutral release for 300 ms and a one-second cooldown
precede another action. Mirror changes direction in displayed coordinates.
Changing mirror/sensitivity/arming resets motion history. Run end disarms actions.
The thumb may rest on the folded pointer during middle-finger Stop; that contact
does not count as a pinch. Pinch requires the joined fingertips away from the palm.
Stop also requires the other fingertips within the palm's folded-finger boundary;
Loose sensitivity cannot turn a forward curled pointer/pinch into Stop.
Hidden tab, unmount, camera loss and screen lock retain their existing Stop paths.
Aborted runs suppress late chunks; stale frames clear the camera display. An
expanded view uses a native modal dialog, Escape, focus return and a Stop button.

Comparison measurement now starts with the first frame, excluding camera startup;
each source has a bounded 15-second startup wait. An already-aborted parent signal
does not open a run or obtain a grant.

## Verification

New `v687-desk-gestures.tsx`: five passing behavior cases, including a real mounted
DeskLab with a synthetic native transport. Tests cover both swipe directions,
mirroring, cupped/open expansion, pointer versus middle, hold/release/repeat,
confidence/hand loss, replay/stale frames, ordinary reaching and two-hand
translation negatives, UI navigation, expand, abort and restart disarmed.
Existing `v6866-desk-lab.tsx`: six passing cases after measuring from first frame.
These are fixtures, not measured real-hand accuracy or Mac acceptance.

`desk-gestures` is a separate source-bound probe stage: deterministic fixtures plus
eight explicitly owner-observed gesture/negative/lifecycle checks. No owner means
NOT RUN. Partial answers cannot pass. It uses the existing receipt preview and
approval flow; no posting is performed by the builder.

`hands-a` / `hands-b` remain required before the plan's Hands checkpoints. This
gesture probe does not replace them, qualify the fake booking or authorize a live
action. Real camera quality, false-activation rate and Pocket/AFM contention remain
NOT RUN until owner receipts are available.

# v6.8.7.3 Gate 4 — Desk Lab: smooth first (D6)

## What changed

The Desk Lab stuttered because every analysed frame made a long trip: LocAI Senses squeezed the picture into a JPEG, turned it into text, sent it to the page, and the page turned it back into a picture and drew it, then changed about a dozen pieces of the page per frame. That is gone.

1. **The picture and the hand tracking are separate now.** The Desk Lab page shows your camera with the browser's own live video, the same way a video call does. LocAI Senses only sends the hand joints (21 points per hand), no picture. The skeleton is drawn over the video and glides between tracking updates instead of jumping.
2. **If the page and LocAI Senses can't share the camera**, the Desk Lab notices while it runs (the browser isn't allowed to use the camera, the camera is busy, the video ends, goes black or stops) and switches to a picture from LocAI Senses instead: a small, lower-quality picture that is overwritten in place in LocAI's private folder on the Mac and deleted when you press Stop. It is never kept and never sent anywhere. The page says in one line when this happens and why.
3. **Matching the camera.** The browser and LocAI Senses name cameras with different ids, so the Desk Lab matches them by name. If the names differ, you can choose the browser's camera yourself under **Picture** in the Camera panel. If nothing matches, the page says so plainly and uses LocAI Senses' picture.
4. **The page does much less work.** The numbers refresh twice a second instead of with every frame. The page only redraws its text when something you can read changes (a gesture accepted, Start or Stop). Drawing the skeleton happens outside the page's normal updating.
5. **One record a second, not one per frame.** Accepted gestures are still recorded one by one, as before. Otherwise the Desk Lab records one small summary a second (numbers only). The probes read these.
6. **LocAI Senses slows down when no hand is in view.** It analyses 5 frames a second with no hand and 15 with one. It speeds up the moment it sees a hand and waits a second after the hand leaves before slowing down, so a hand flickering out of view doesn't halve the rate.
7. **The gesture guide is gone.** The step-by-step guide, its Previous and Next buttons, the hints that flipped every frame and the progress bar were removed. The gestures work, so the guide isn't needed. One line of help sits in **How to do the gestures**.
8. **When the Mac is short on memory**, the Desk Lab shows one line: "The Mac is short on memory. Shutting the sandbox Mac down helps."

The five gestures (swipe right, swipe left, expand, collapse, middle-finger stop) work exactly as before. Their tests were not loosened.

## What you will see

- **Test Lab → Desk Lab → Start.** The first time, the browser may ask to use the camera. Say yes. (Once only: to find the camera's name, the browser briefly opens a camera that first time.)
- A smooth live picture with the hand skeleton over it. **Mirror** flips the picture and the skeleton together.
- Readouts, refreshed twice a second:
  - **Picture**: frames per second of the live video (or of LocAI Senses' picture, if it had to take over).
  - **Frame rate**: frames per second analysed by Vision. It says what it is aiming for: 15 with a hand in view, 5 without.
  - **Delay**: camera to page, for the joints.
  - **Vision time**: per frame.
  - **CPU**: LocAI Senses' processor use, where one core is 100.
  - **Hands found** and **Confidence**.
- Under the picture, one line saying where the picture comes from: "Live video from this page…" or, if they couldn't share, why LocAI Senses is sending the picture.
- **Gesture tests**: the four pose cards and four action cards, the count of accepted gestures, the last gesture, and **How to do the gestures**.
- The privacy line: "Frames stay on this Mac and aren't saved. Nothing goes to a model, and TAI has no access to the Desk Lab." (Gate 5 changes this when TAI can look at a lifted object.)

## Before and after

- **Before** (from the code and the earlier receipts): one JPEG per analysed frame inside the stream, decoded and drawn by the page; about a dozen page updates for every frame (10 to 15 a second), and an analysis rate fixed at 10 a second whatever was in view. The "before" frame rate and delay for your Mac are in the earlier `ready-b` receipt (`desk-lab-tracking`) and in the readouts you saw.
- **After**: no picture in the stream; about 2 page updates a second, however many frames arrive (tested: at most 3 a second while 15 frames a second stream in); analysis at 5 or 15 a second.
- **Honest limit:** the old path was removed in this gate, so it can't be run again on your Mac for a side-by-side. The new probe reports the "after" figures and says `beforeMeasured: false`.

## What only your Mac can confirm

These run in `pickup-b`, at the end of the stage. Shut the sandbox Mac down first; your Mac has 16 GB.

| What | Probe step | What it asks you | What it reports |
|---|---|---|---|
| The page and LocAI Senses can use the desk webcam at the same time | `pickup-desk-camera-share` | Open the Desk Lab, choose the desk webcam, press Start, hold a hand in view for about 10 seconds, answer y. | `SHARE_WORKS` (shareWorks true), or `NO_SHARE_PREVIEW_FALLBACK` (they couldn't share, and LocAI Senses' picture took over), with the reason as a flag (for example `reasonBusy`, `reasonBlack`, `reasonUnmatched`) and both frame rates. A failure names the step: `SENSES_NOT_TRACKING`, `PAGE_VIDEO_NEVER_LIVE`, `PREVIEW_NO_PICTURES`. |
| It is smooth on your Mac | `pickup-desk-performance` | Press Start, move a hand around for 20 seconds, take it out of view for a few seconds, press Stop, answer y. Then: did it look smooth, with the skeleton keeping up? | Picture frames per second, analysis frames per second with and without a hand (expected about 15 and 5), delay (middle and 95th percentile), Vision time, LocAI Senses' CPU (middle and 95th percentile), your yes or no. `OWNER_SAW_STUTTER` if you answer no. |
| LocAI Senses still builds, and the new rate code matches the tested twin | `sandbox-ci` on every push (and `ci-swift-tests` in the `ci` stage) | Nothing. | The Swift build of LocAI Senses, and `v6873-desk-rate-swift.ts`: the Swift rate code and its twin pick the same frames at the same rates. |

The probes post numbers, yes/no flags and codes only. They never post a picture.

Also check by eye during the run: the camera light turns off when you press Stop, when you leave the Desk Lab, and when you hide the tab.

## Files

- Page: `src/components/DeskLab.tsx`, with `src/components/desklab/DeskStage.tsx` (picture and overlay) and `src/components/desklab/DeskReadouts.tsx` (numbers and gesture cards).
- Outside the page: `src/utils/tai/senses/deskSession.ts` (one run), `deskPicture.ts` (live video, camera matching, the switch to LocAI Senses' picture), `deskRenderer.ts` (drawing), `deskTracker.ts` (smoothing, the summary a second).
- LocAI Senses: `scripts/tai-native/Senses/HandPoseModule.swift`, new `AnalysisRate.swift`. Twin: `scripts/tai-native/fixture-senses.mjs` with `analysis-rate.mjs`. Launcher: `GET /tai/native/desk-preview` in `scripts/tai-native/services.mjs`.
- Tests: `tests/live-session/v6873-desk-tracker.ts`, `tests/mounted-ui/v6873-desk-smooth.tsx`, `tests/live-session/v6873-desk-rate-swift.ts` (needs Swift). The two existing Desk Lab tests now check for "joints only" and for accepted gesture cards instead of the old picture field and the removed guide.
- Probes: `scripts/probe/probes/pickup-desk-camera-share.mjs`, `pickup-desk-performance.mjs`, `pickup-desk-lib.mjs`; tests in `scripts/probe/pickup-desk.test.mjs`.

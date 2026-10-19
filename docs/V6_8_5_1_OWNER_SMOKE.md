# LocAI v6.8.5.1 corrective owner smoke — your Mac

Status: CORRECTIVE ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.
Branch: `codex/v6.8.5.1-owner-smoke-reissue`. No paid call or Chrome/site-data clearing is needed.

Already passed on your Mac: real local Qwen vision readiness (~3.8 GB observed peak), native single-frame camera capture and exact preview; Roundtable JSON download. Preserve those passes. The first black camera frame was intentionally lens-covered. The remaining vision acceptance is the approved still reaching Qwen and producing a grounded answer through the normal voice conversation.

## Start this candidate

In your existing LocAI repository (save any unrelated local work before switching):

```bash
git fetch origin
git switch codex/v6.8.5.1-owner-smoke-reissue
git pull --ff-only origin codex/v6.8.5.1-owner-smoke-reissue
npm ci
npm run dev
```

Use your normal local startup/environment if already configured. Do not skip native install scripts or clear application data. The version remains **6.8.5.1**. The existing launcher and model paths are retained; no new weights are needed.

1. Test Lab → **TAI Tuning → Diagnostics → Native apps → Build if changed** if the native build is stale. Observe Building → Build finished, or the genuine failure/retry state; one click must not start repeated builds.
2. Return to **TAI Companion**. Start **Qwen + Apple voice (control)** or **Qwen + Apple Intelligence** using the existing session controls. You do not need to switch to Qwen text or prime it there. The Look pane also offers an explicit Start local Qwen + Apple voice button when no eligible session is active; merely opening the pane does not start the mic.

## 1. Spoken camera Look (required)

1. During the voice conversation say **“TAI, what am I holding?”**
2. **Vision Evidence / Look Results** should open, keeping the full-size Event Horizon in place. Choose Camera / your camera, then **Take one camera still**. Readiness is checked automatically and a valid current-worker check is reused.
3. Inspect the exact still. Nothing reaches Qwen before **Show TAI this image**. The camera-access cue is for the one capture only; a held preview is not a live feed.
4. Click **Show TAI this image**. The original question should receive a spoken, grounded answer in the same conversation. Compare the answer with the actual still; record uncertainty honestly. The pane retains the answer, model/runtime and scalar receipt for inspection/grading, without saving pixels.
5. Note latency, peak memory, camera-light behavior, iris/focus/release appearance, and whether Show/Discard remain reachable in a smaller window. Grade Yes/No only from the real result.

Optional: **Ask out loud after approval** holds the approved image for your next question, expiring after two minutes. Default approval submits the question already shown in the pane.

## 2. Spoken screen Look and cancellation (required)

1. Say **“TAI, look at this screen. What’s wrong?”** Choose **Window / display → Choose window or display**, select the intended target and capture once.
2. Inspect the frame, then **Show TAI this image**. Confirm a grounded spoken answer, explicit source/model provenance, and screen examination motion only after approved pixels reach Qwen.
3. Repeat a camera Look, Discard it, then immediately try again. Try camera → cancel → screen → cancel → camera. No two-minute wait or residual aperture/frame.
4. Press **Stop session** during source selection or pending capture; no late preview/answer should appear. Close/Escape must cancel the current Look and return focus. Backend cancellation is requested; its completion is not falsely asserted.
5. Inspect the pane with a large image/long answer: content scrolls inside, confirmation/discard stay reachable, TAI keeps its allocated stage. Check light/dark and system reduced motion, then mini/full transitions without restarting the session.

## 3. Corrective surface checks (short)

- Type **h**, **he**, clear, then a normal question: composer/stage must not jump. A long multiline draft can grow only to the bounded input height. Switch Companion ↔ Tuning and verify the draft remains; slash destinations still prepare unsent drafts.
- Diagnostics → Intelligence / TAI activity / Native apps: readable labels, values and reasons, with real finished/failed build status. At very narrow widths unpin the existing global rail; both pinned rails at760px leave only148px for the workspace (an inherited shell limitation outside this reissue).
- Current conversation, saved-row and transcript review: one **Export conversation** button, with Markdown/JSON inside its menu. Check session identity and existing diagnostics in both files. No replay or reconnect.
- Release Notes: current **v6.8.5.1** describes this candidate and pending Mac acceptance; **v6.8.5** history describes its qualified baseline and the three deferred native checks. No release claim.

## Preserved original capability checks (optional; do not repeat accepted work)

## 3. Find a file by asking

1. Arm Spotlight for one folder you choose. Ask TAI: "Find my … file".
2. An approval card appears with the name to look for (you can edit it) and your folder.
3. Approve. TAI answers from names and details only; file contents are never read.
4. Also try: decline the card, and ask with Spotlight off. TAI should say it searched nothing.

## 4. Preserved Roundtable PASS (#61)

Roundtable JSON download already passed on the owner’s Mac. Do not start another paid session merely to repeat it. If inspecting an existing retained session, the same shared export menu remains available.

1. Optional existing-transcript inspection: click ⭳ and choose Markdown.
2. **Please note:**
   - Did a file arrive in Downloads each time?
   - Did "Download started: …" appear beside the icon?
3. If you can, send the JSON of a multi-seat run that showed the GPT "call_id" error or the Qwen cut-off. It is the evidence needed to confirm or rule out the fixes in #62.

## 5. TAI’s rail and TAI Tuning (#54/#60/#68)

1. Look at the rail beside TAI. It should hold the session controls, session usage, ambient listening, Always on, and a short "TAI native" line.
2. The "Hey Ty" and "Always on" switches should clearly show **On** or **Off**.
3. Click **TAI Tuning · Diagnostics** in that line. The diagnostic panels (speed, intelligence, activity, memory, native apps, telemetry, speed pass, acceptance) are there now.
4. Apple probe and benchmarks are in **Decision Lab → Native capabilities**.
5. Switch between TAI Companion and TAI Tuning. Your session, prompt draft and chosen Tuning area should stay put.
6. **Please note:** anything cramped, clipped or scrolling sideways (light/dark, pinned/unpinned, narrow window).

## 6. Save TAI's look (#57)

1. In TAI Companion → **Visualization & advanced graphics**, change a few things you will recognise: Volatility, Low quality, Horizon intensity, Photon ring. Click **Save appearance**.
2. Quit LocAI completely and start it again. TAI should come back looking the same, mini and full.
3. TAI Tuning → **Appearance** shows when it was saved and has **Restore previous save** (one step back).

## 7. What a conversation export now contains (#65)

1. After a short voice session (one reply, one interruption, Stop), export it from the conversation history as Markdown.
2. Look for the **What happened / Diagnostics** section. It holds:
   - the session's own events, marked **OBSERVED**;
   - LocAI Voice's counters for that time window, marked **ATTRIBUTION UNKNOWN**, because they are launcher-wide and cannot be tied to one session;
   - the calibration in use, consent rows in the window and any looks;
   - "Withheld" items: no audio, no pixels.
3. **Please note:** anything that reads as a zero where the true answer is "unknown".

## Not part of this smoke

- The full 17-suite qualification grid.
- Any paid provider call.
- The three deferred v6.8.5 native checks (they remain tracked on GitHub).

# LocAI v6.8.5.1 owner smoke — what to try on your Mac

Status: ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / NOT RELEASED. Branch `claude/modest-heisenberg-7qgcqn`. Nothing here spends money. Nothing here needs Chrome data cleared.

## Before you start

1. Pull the branch and start LocAI the usual way.
2. In Test Lab, open the TAI rail and build the native apps. LocAI Senses changed in this build (camera and screen looks), so it has to be rebuilt. Use "Build if changed" (now under TAI Tuning → Diagnostics → Native apps).
3. Start the local Qwen model as usual. The vision tests use the same Qwen model, with no download and no new model.

## 1. Show TAI one image from the camera

1. Start a **Qwen + Apple Intelligence** (or Qwen) session.
2. Open the **Vision Evidence · show TAI one image** fold beside TAI's conversation.
3. Click **Run vision readiness check**. It runs a two-image check (no camera).
4. Choose **Camera**, click **Choose camera**, type a question (for example "What is on my desk?") and click **Take one camera still**.
   - You see the exact frame and its size. Nothing has gone to TAI yet.
   - TAI's eye shows an aperture while the camera is capturing and holding.
5. Click **Show TAI this image**. TAI answers about that frame, and the image is discarded after that one answer.
6. Grade the answer **Yes** or **No**. That records the Vision loop check in Acceptance.
7. **Please note:**
   - Did the camera light come on only during the capture?
   - Was the answer about what was really in front of the camera?
   - How long did it take?
   - Did the iris look right on your display?

## 2. Show TAI one window or screen

1. Same fold: choose **Screen**, click **Choose window or display**, then **Capture this window or display once**.
2. Check the preview, then **Show TAI this image**.
   - TAI's eye shows a frame and a scan line.
3. **Please note:** the answer quality, the time taken, and whether the right window was captured.
4. Try **Discard** once instead of showing it. TAI should get nothing.

## 3. Find a file by asking

1. Arm Spotlight for one folder you choose. Ask TAI: "Find my … file".
2. An approval card appears with the name to look for (you can edit it) and your folder.
3. Approve. TAI answers from names and details only; file contents are never read.
4. Also try: decline the card, and ask with Spotlight off. TAI should say it searched nothing.

## 4. Export a Roundtable transcript (#61)

1. In a Roundtable session, click the small ⭳ icon and choose **JSON**, then **Markdown**.
2. **Please note:**
   - Did a file arrive in Downloads each time?
   - Did "Download started: …" appear beside the icon?
3. If you can, send the JSON of a multi-seat run that showed the GPT "call_id" error or the Qwen cut-off. It is the evidence needed to confirm or rule out the fixes in #62.

## 5. TAI's rail and TAI Tuning (#54/#60)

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

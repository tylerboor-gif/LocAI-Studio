# LocAI 6.8.6.3 — Reach: Hardening, Latency & Voice, Remote TAI, Triggers

**Development candidate, not released.** Built on the owner-accepted v6.8.6.2 development baseline (with exceptions). Independent qualification has not run.

## In plain English

- **Stage 1 (in progress):** a sturdier, faster everyday TAI:
  - TAI's actions run one at a time per capability, and every action is recorded durably.
  - Cloud settings fail closed, and a new Zero-egress switch guarantees nothing goes to a cloud lane.
  - Qwen survives cancellations.
  - TAI's chosen voice is ready before he speaks and never switches mid-reply, with a speed slider.
  - Recognized questions are answered faster.
  - Calendar reading can stay on until you turn it off.
  - Calendar questions are read by LocAI first, and the reply is checked against the dates read.

- **Stage 1, Gate S round 2 (corrective reissue, Nov 3):** after the owner's first Mac smoke:
  - A reply whose Qwen voice was not ready now ends cleanly as text, and the conversation carries on (no stuck turn).
  - One **Check Readiness** button prepares LocAI Senses, LocAI Voice, the model and TAI's voice, and reports each part. It never turns the microphone on or starts a conversation.
  - Typing to TAI works with the microphone off, even before a session is started; nothing typed is lost if it cannot be sent.
  - Everyday greetings and simple arithmetic skip the router model, and simple turns are offered no tools.
  - Calendar questions phrased in other ways ("What appointments are coming up tomorrow?") reach Apple's calendar tool.
  - Ambient listening sits under Apple Cloud in TAI's settings, in the same card style.
  - The temporary smoke panel no longer touches your saved cloud settings, and its verdicts need real evidence.

  This section is completed at each stage's end.

## Status

- Owner-Mac smoke for Stage 1 is pending. The v6.8.6.2 and v6.8.6.1 owner-Mac items stay pending.
- No spending capability exists in this build. Nothing is exposed to the public internet.

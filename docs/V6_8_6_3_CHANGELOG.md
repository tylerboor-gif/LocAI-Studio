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

  This section is completed at each stage's end.

## Status

- Owner-Mac smoke for Stage 1 is pending. The v6.8.6.2 and v6.8.6.1 owner-Mac items stay pending.
- No spending capability exists in this build. Nothing is exposed to the public internet.

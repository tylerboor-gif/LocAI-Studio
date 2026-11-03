# v6.8.6.3 — issue status

**Development candidate · QUALIFICATION IN PROGRESS (not started) · NOT RELEASED**

v6.8.6.3 is a staged feature candidate on the owner-accepted v6.8.6.2 development baseline. Carried issues:

| Issue | Status at 6.8.6.3 | Note |
|---|---|---|
| #53 | OPEN · owner-accepted deferral (unchanged) | Not in scope. |
| #56 | OPEN · lint FAIL (unchanged) | Measured again at Gate H (information only). |
| #26 | OPEN · test-efficiency work, staged separately | Not in scope. |
| KNOWN-DATE-01 | OPEN · assigned to Gate B (owner, Nov 2) | A one-day relative-date error in calendar answers. It will be recorded as "possibly addressed" only after Gate B's date guard and fixtures land, and as fixed only after the owner confirms it on the Mac. |
| SESSION-01 (v6.8.6.2) | OPEN · Gate A §3.1 | The Qwen worker stops when a cancel outlives the 2 s grace. |
| Saved-voice reset (owner report) | OPEN · Gate A §3.2 | "Use as TAI's voice" with a saved Qwen voice leaves TAI speaking in the Apple system default. |
| SMOKE-R1 findings (owner, Nov 2) | Gate S round 2 corrective reissue (CORR-01…07) · owner re-smoke PENDING | A2.3 silent Qwen reply (held, no terminal event), A3.1 latency samples on the wrong route, B.5 model-tool path not taken, typed composer not executing, Senses/Voice not started, Ambient card layout. Fixes and evidence: `build-contract/v6.8.6.3/PROGRESS.md` "Gate S round 2". The Mac-specific reason Qwen synthesis missed its deadline is still unknown (instrumented, not guessed). |
| SMOKE-R2 findings (owner, Nov 3) | Gate S round 3 corrective reissue · CANDIDATE / owner validation PENDING | A4.1 zero audible sentences (held first sentence muted the reply; held jobs left no timings; readiness meant "loaded"); two Check Readiness actions; unrelated A2.4 prompt read the calendar and Projects; B.4 tool sample without a receipt; R.2 clutter. Root-cause ledger (VERIFIED / HYPOTHESIS / UNKNOWN): `build-contract/v6.8.6.3/PROGRESS.md` "Gate S round 3". The first-sentence voice limit vs the measured cold path is flagged for an owner decision. |
| Background presence vs triggers | Decision recorded (Gate S round 2) | Background presence is to merge into the trigger/readiness architecture at Stage 3 (Gate G) rather than stay a separate everyday switch. Unchanged in this build. |
| 390 px sidebar | OPEN · pre-existing, not a blocker | The app sidebar stays 224 px at phone width; recorded, not part of this build. |

# v6.8.6.3 — issue status

**Development candidate · Stage 3 candidate, owner final smoke PENDING · QUALIFICATION IN PROGRESS · NOT RELEASED**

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
| #76 (remote access) | Stage 2 owner-accepted with exceptions (Nov 4): D.1–D.4, D.6–D.9 PASS · D.5 → Stage 3 F0 (fixed in code, owner re-check PENDING) · D.10 persistent private Serve kept (owner) | Funnel prohibited; Remote access independently revocable. |
| #79 (proactivity / triggers) | Stage 3 Gate G v1 built (schedule, calendar-relative, external; brief) · owner smoke PENDING | App Intents/Apple automation ingress stay with #77 / v6.8.6.4. |
| #65 (receipts / provenance) | Stage 3: turn-bound origin (F0.2), action states (F0.3), truthful voice attribution (U.1), transcript origin (U.5), trigger origin · owner smoke PENDING | — |
| #68 (diagnostics layout) | Stage 3 U.6: reliability evidence as full-width cards; TAI Voice bounded · owner visual PENDING | — |
| D.5 / F0 | Root cause VERIFIED: no conversational path to the calendar preview; model text only | Fixed; owner re-check PENDING (STAGE3_HANDOFF §1). |
| U.1 robot-story voice | Root cause VERIFIED in code: reply ids reused across sessions met stale launcher reply state | Fixed; Mac confirmation PENDING (§5). |
| TEST-R3-01 | Dispositioned: `v6862-dispatch` stale (TOOLS-01) → R-17; `v6863-reads` fixture date drift (not TOOLS-01) → R-18 | PASS. |
| TEST-S2-01 | `v684-tai-stage` failing since Stage 2 Gate D (relay native reads before knowing Remote access was on) | Product fix + R-21; PASS. |
| A4.1 strict | **FAILED** (kept) | Apple fallback operational criterion (D-25). |
| Background presence vs triggers | Partially merged (D-35): switch kept; triggers show the prerequisite | Full merge: later owner decision. |

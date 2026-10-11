# LocAI v6.8.3.1 — changelog (CANDIDATE · OWNER-LIVE PENDING; not RELEASE)

## TAI stage — Test Lab prototype of the home screen (Gate G)
- TAI is unboxed at the centre of Test Lab: greeting, live status, orb, transcript and one floating composer; quick destinations from the real registry only fill the composer.
- Experiment context sits in a left rail; voice, session, consent, voices and visualization settings in a right rail. Bounded to Test Lab; the v6.9 Welcome migration is not part of this release.
- Readiness is truthful and re-checked: Checking, Ready, Builds once, Helper building, Launcher offline, Helper unavailable, Needs xAI key.
- Paid Grok consent is an explicit, prominent approval row; changing the limit clears approval; Start explains why it is disabled.

## Reliability and Governor truth (Gate A)
- A broken speech-helper pipe or a closed event stream no longer kills the local launcher; the fault is recorded and shown.
- Grok credential failures name their class: launcher, broker, transport, upstream or malformed. A launcher outage is never reported as an xAI failure.
- Decision Lab: statistics belong to the selected candidate; cases that never ran are "Not run", not "interrupted"; Laya's readiness explains when a case cannot fit its window.

## Hub and research handoff (Gate B)
- Inspect Files, Verification and Lineage now open for standalone jobs (they were inert); Files reads the job's retained workspace and marks anything unreadable.
- The Task Inspector opens beside you in the viewport, wherever the task sits on the board, and returns focus when closed.
- A planned, never-run task is never titled "Verify and repair"; repairs are added only after an observed failure.
- "Needs your attention" appears only when the job has stopped and needs you — not while autonomous repair continues.
- After a research prompt reaches its destination, a compact receipt replaces the duplicate editor, with an exact-ID Send to Hub.

## Conversation and verification truth (Gate C)
- Gemini Search activity now appears inside the Gemini reply it belongs to on Interact and Roundtable (Projects already did). Each Roundtable seat keeps its own searches.
- Verification shows PASS, FAIL, UNVERIFIED, INVALID or NOT RUN per check and per task. Stored history is never rewritten; a finished task with no checks is NOT RUN, never a pass; an unsupported check is UNVERIFIED, not a failure.

## Controls (D-03, E-01)
- Artifact cards show one primary action chosen by state; follow-up actions are contextual. All actions behave as before.
- The Projects/Roundtable name editor keeps its confirm and cancel controls on one compact row (touch targets stay 44 px).

## Known limits and deferrals
- **Gemini Search in Compare (GEM-01c): DEFERRED by owner decision.** The Compare send/storage path does not carry Gemini tool events; Compare is reserved for a broader modernization. Gemini Search placement is fixed only on the other Gemini hosts (Gate C) and is **not** claimed closed across every surface.
- **Still open:** Tesseract recovery (C-01, owner-live), estimate calibration (C-06, no samples), real Hosted Shell large builds (C-07, provider-live), Hub scroll owners (D-01, needs measurement), artifact control consolidation (D-03), Roundtable density (E-01).
- **Laya is not qualified.** v6.8.3.1 corrects how Laya auditions are reported; it does not demonstrate decision quality. Unsupported cases remain explicitly unsupported and no Laya performance result exists.
- Owner-live pending: Apple voice on the Mac after the fixes (O-01/O-02/O-09), a useful real Laya decision (O-03), Swift 6 warning removal, and any paid Grok session (O-08, only with explicit consent).

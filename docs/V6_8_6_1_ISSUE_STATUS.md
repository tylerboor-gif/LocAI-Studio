# v6.8.6.1 — issue status

**Candidate · QUALIFICATION IN PROGRESS (not started) · NOT RELEASED**

v6.8.6.1 is a feature candidate (Scribe Mode, Minutes Delivery & TAI Voice Pilot). It does not change the status of the issues carried from v6.8.6:

| Issue | Status at 6.8.6.1 | Note |
|---|---|---|
| #53 | OPEN · owner-accepted deferral (unchanged) | Not touched by v6.8.6.1. |
| #56 | OPEN · lint FAIL (unchanged) | Measured at the baseline `9b9152c`: 273 errors / 204 warnings. At the freeze: 279 / 205. The six added errors are in this build's UI; details in `build-contract/v6.8.6.1/PROGRESS.md` D-32. |

## Follow-ups for the planner (not filed by the builder)

- **SoundGate tap-buffer copy** (carried from v6.8.6): still not changed. Scribe mode creates no SoundGate (PROGRESS D-03).
- **Recognizer rollover for 3–4 hour meetings** (D-07) and `.audioTimeRange` on SDK 26.5 (D-09) remain owner-Mac VERIFY. A wall-clock rolling interval covers a missing audio clock (D-30).
- **Final minutes for very long meetings.** Qwen's worker allows 768 output tokens. A long meeting's minutes JSON may not fit; if so, the minutes fall back to the rolling notes plus quoted transcript sentences, and they say so. Raising the worker limit for the minutes call is a planner decision.
- **The round-3 "redundant minutes pill"** was not reproduced. Safeguards are in place (one `scribeStopped` handled per meeting; one pill per meeting).
- **Voice consistency (smoke check 9).** The owner was unsure whether a designed voice and its Base clone sound like the same person ("different cadence, maybe"). The engine is unchanged; this is a quality item for the voice pilot.
- **Qualification speed:** measurements and options are in `build-contract/v6.8.6.1/QUALIFICATION_SPEED_OPTIONS.md`.

# v6.8.6 — issue status

**Candidate · QUALIFICATION IN PROGRESS (not started) · NOT RELEASED**

v6.8.6 is a feature candidate (Apple Cloud, Shortcuts & Senses Parity). It does not change the status of the issues carried from v6.8.5.4:

| Issue | Status at 6.8.6 | Note |
|---|---|---|
| #53 | OPEN · owner-accepted deferral (unchanged) | Not touched by v6.8.6. |
| #56 | OPEN · lint FAIL (unchanged) | Lint was not re-measured in Phase 1. Sonnet records the count as information only (last inventory: 272 errors, 204 warnings). |

## New v6.8.6 follow-ups (not filed as issues)

- **SoundGate tap-buffer lifetime (planner, round 4; for a future build, deliberately not changed in v6.8.6).** `Voice/SoundGate.swift` `SoundGate.analyze()` dispatches the tap's `AVAudioPCMBuffer` to another queue without copying it. A tap buffer is only guaranteed to stay valid during the tap callback, so it should be copied before dispatch. It is used only for the ambient sound classifier (music/speech), not for TAI's transcription path.

These are items for the planner, not filed by the builder:

- **Owner-Mac VERIFIED:** the iPhone Mirroring capture via display+including (round 3; confirmed by the owner on `25b203c`).
- **Owner-Mac VERIFY (round 5):** the explicit (non-default) iPhone microphone route: a fresh engine, the client rate aligned to the hardware, validated before the tap. The default-matched route is owner-proven (round 4). If the explicit route still gets no tap callbacks on the Mac, the planned next step is an isolated Core Audio (AUHAL) input adapter (PROGRESS D-42). See `build-contract/v6.8.6/OWNER_MAC_SMOKE.md` A1.
- **Observation:** in one round-2 escalation, the Apple Cloud answer described itself as "a language model created by Apple" rather than as TAI. This is a persona/prompt-wording item for the planner.
- **Echo cancellation:** Apple's voice processing replaces an owner-chosen iPhone microphone on this Mac. LocAI reports this and does not use the combination (D-25); echo cancellation works with the system default.

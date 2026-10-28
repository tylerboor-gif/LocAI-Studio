# Gate S preparation checkpoint

D2 pushed checkpoint: `11422e9c0c2f42713df06d8385297821025c33b7`.
Temporary owner smoke panel and instructions are implemented. Browser evidence
is being finished; this checkpoint is NOT owner acceptance or qualification.

Changes: 11 owner checks, per-check/Run all/Copy/Save, raw scalar diagnostics,
three-minute script, 10+2 minute CPU/RSS/render sampling, forced missing-voice
Apple fallback, owner answers, privacy contract and negative controls. The
retention test can age ONLY a newly-created `v6861-smoke-*` transcript; all other
transcripts and minutes/project file counts are checked unchanged.

Browser review fixes: studio action rows no longer inherit the calibration
sticky toolbar; Qwen-only hides the Apple default entry; saved voice counts
update automatic Both; persisted idle unload is applied on generated speech.
The new studio also reclaims the navigation column below 600px only while
open, and long scribe lines stay within the composer grid with a readable Stop
pill. The generated-playback check now uses simulated spoken “stop” and requires
a native bargeIn receipt. These are directly related to the new surfaces, not unrelated refactors.

Focused checks on this increment:
- live-session `v6861-smoke-panel v6861-tts`: all 3 files pass (18 rows).
- mounted-ui `v6861-smoke-panel v6861-voice-engines v6861-voice-studio`:
  all 3 files pass (5 rows).
- shared-path regressions: `v6861-scribe-session` (5 rows) and storage-integrity
  `v6861-tai-library` (5 rows) pass.
- typecheck, Python compile and `git diff --check`: pass.
- Native build/MLX/audio/heat acceptance: OWNER-MAC PENDING.

Resume: finish/review `screens/capture.cjs` browser evidence and its index,
commit/push it, then STOP for owner using `SMOKE_PANEL.md`. No H/version bump,
full grid, production qualification, merge, release or model download.

# D2 implementation checkpoint

E/F pushed checkpoint: `bb0a3e4181874ac423568757a8e7cbf12995ef40`.
D2 SHA: the commit containing this file (`git log -1 --format=%H -- docs/build-contract/v6.8.6.1/D2_CHECKPOINT.md`).

Changed: new `TaiVoiceStudio.tsx`, mounted within Voice Calibration through
`TaiTuningWorkspace.tsx` / `TaiAppHost.tsx`; existing scribe/voice CSS;
launcher/TTS service preview playback through LocAI Voice; worker current RSS
measurement; mounted studio test and its fixture-launcher helper.

Delivered: all nine official presets and descriptions; live model sizes/state,
consent/progress and delete; design → clip+exact text save → Base lock; shared
preview sentence; imported WAV + exact transcript; rename and active-voice
delete guards; load/first-audio/RTF/MLX peak/current worker RSS. Controls explain
missing models. Previews/design are disabled during a live voice session.
One playback owner: preview PCM goes through Voice.app, never browser Audio.

Focused validation (Linux fixture, not actual MLX/audio acceptance):
- `--suite mounted-ui v6861-voice-studio`: 3/3 evidence rows pass, including
  design/save/lock/new-text preview, successful import and empty-transcript
  refusal, active delete guard, missing model sizes and consent download.
- Dependency regression `--suite mounted-ui tai-tuning-workspace`: 2/2 pass.
  Its mock launcher lacks TTS details; the studio now validates roster/status
  responses and reports unavailable data without crashing the existing view.
- Shared service regression `--suite live-session v6861-tts-host`: 3/3 pass,
  including Python HTTP worker fake-runtime integration.
- `npm run typecheck`, Python compile, `git diff --check`: exit 0.

Next: Gate S temporary smoke panel, screenshots at both themes/three widths,
owner-Mac setup/checklist; commit and push, then STOP for owner results.
No version bump, release claim, full grid, paid calls or model weights.

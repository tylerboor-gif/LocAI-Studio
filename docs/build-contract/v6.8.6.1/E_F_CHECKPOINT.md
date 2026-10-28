# E/F implementation checkpoint

Parent continuation checkpoint: `1b551d2`; implementation SHA is the commit
containing this file (`git log -1 --format=%H -- docs/build-contract/v6.8.6.1/E_F_CHECKPOINT.md`).

Changed files: launcher generated-speech jobs; TTS service; VoiceModule.swift;
fixture broker; saved-voice WAV validation; SpeechSegments; appleSpeechAdapter;
ttsPrefs; new ttsClient and TaiVoiceEngines; TaiAppHost; TaiConversation;
73-v6861-scribe-voice.css; THIRD_PARTY_NOTICES; focused TTS tests/support.

Behavior: 400-character sentence bound for streaming, whole and ambient replies;
one-sentence lookahead; preserved approximation facts; Stop cancels pending audio
without later Apple speech; partial synthesis failures repeat through Apple with
a recorded reason; native playback timeline resets between sentences and holds
its generated buffers. Apple/Qwen/Both settings, installed fallback voice picker,
first-audio bound, idle unload setting and active engine badges are wired.
Download consent binds the shown model size. Malformed WAV headers are refused.

Validation (Linux; not macOS acoustic acceptance):
- `npm run typecheck`: exit 0.
- `python3 -m py_compile scripts/locai-tts-worker.py tests/support/tts-worker-http.py`: exit 0.
- `node scripts/run-suites.mjs --suite live-session v6861-tts`: 2 files pass,
  15 evidence rows, including Swift 6.2 generated-playback simulation (6/6),
  production worker HTTP with fake runtime, host, fallbacks, hold/resume and Stop.
- `node scripts/run-suites.mjs --suite mounted-ui v6861-voice-engines`: 1/1 pass.
- Dependency regressions only: `--suite live-session apple-bridge
  apple-interruption-boundary v6854-ambient-continuation v6861-scribe-session`:
  all 4 files pass. No old suites rerun beyond these shared-path dependencies.
- `git diff --check`: clean.

Initial attempts: loopback/process sandbox EPERM (rerun with execution network
permission); Swift cache under read-only home (set CLANG_MODULE_CACHE_PATH).
Both were NOT RUN/fail, never counted as pass. Host fixture source expectation,
fake bridge setup and trailing-whitespace test expectations were corrected to
match the actual contract. No qualification/test infrastructure changed.

Metadata-only source review: mlx-audio 0.5.9 wheel API and MIT license; official
Qwen CustomVoice model card (all nine presets); all seven mlx-community catalog
repositories resolve and report Apache-2.0. No weights or paid calls.

Remaining: D2 studio and focused UI tests; Gate S panel, browser screenshots,
owner-Mac build/audio/MLX/power instructions. Push D2 separately, then STOP at S.
Version/release closeout stays at H, after separate owner acceptance.

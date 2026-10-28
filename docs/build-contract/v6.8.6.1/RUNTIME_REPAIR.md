# Owner smoke corrective — weights present, runtime missing

Owner evidence: all three expected models exist under the standard Hugging Face
cache with resolving weight links (Base 5.8 GB, CustomVoice 4.3 GB, VoiceDesign
5.7 GB logical contents). These are owner observations, not hard-coded UI sizes.
The blocker is the missing `~/locai-tts/.venv/bin/python`.

The launcher now reads cache snapshots without needing Python. It checks config,
resolving weight links and indexed shards; counts logical snapshot bytes; and
keeps verified presence separate from unknown discovery. No weights are moved,
deleted or downloaded by discovery or setup. Existing cached models cannot be
redownloaded through the download button. Available previews and saved voices
precede model maintenance, and installed models sort first.

## On the owner's Mac (required)

1. Pull this branch. Do not delete, move, or download model weights.
2. If an existing **Apple Silicon compatible mlx-audio 0.5.9** environment is
   available, check its imports and use it:
   ```sh
   /path/to/venv/bin/python -c 'import importlib.metadata, mlx.core; from mlx_audio.tts.utils import load_model; print(importlib.metadata.version("mlx-audio"))'
   export LOCAI_TTS_PYTHON=/path/to/venv/bin/python
   ```
   Expected package version: `0.5.9`. Keep this export in the Terminal that starts LocAI.
3. Otherwise, use an installed native arm64 **Python 3.11** to repair the missing
   environment (the script checks OS, architecture, Python version and imports):
   ```sh
   bash scripts/setup-locai-tts.sh /path/to/python3.11
   ```
   If Python 3.11 is unavailable, install it separately first; the script does
   not install a system Python, alter Qwen's environment or touch cached weights.
4. Restart LocAI from that Terminal. Open Voice Calibration, Refresh voices &
   models. The three cached models must show installed state and measured cache
   sizes even if the runtime still fails. The runtime error must remain separate.
5. With runtime imports ready, Preview Ryan using a fixed new sentence. Then
   preview the owner's imported Base voice and run Play design for VoiceDesign.
   These actions must load the existing local snapshots and synthesize on the
   Mac. Listen for actual sound and capture load/TTFA/RTF/RSS. Do not click Download.
6. Paste smoke check 7/9 results and any runtime/import/load errors into this chat.
   A successful import check alone does not prove model loading or synthesis.

Cloud checks use synthetic cache links and fixtures only. Actual Mac environment
repair, model loading and audible synthesis remain OWNER-MAC PENDING. Gate H and
full-grid qualification remain stopped.

Focused validation: typecheck, Python compile, shell syntax and diff checks pass;
`live-session v6861-tts-host v6861-tts-runtime` passes (4 evidence rows), and
`mounted-ui v6861-voice-studio` passes (4 rows), including installed weights with
an unavailable runtime and preview-first ordering. Tests use disposable synthetic
cache links; their contents/mtime are unchanged by discovery. Existing browser
screenshots predate this corrective ordering; Mac visual/synthesis acceptance is
still pending. No full grid, automatic install, model download or cache mutation
was performed on the owner's machine.

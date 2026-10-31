#!/bin/bash
# Explicit owner-run runtime repair. Never downloads, moves or deletes model weights.
set -euo pipefail
if [[ "$(uname -s)" != Darwin || "$(uname -m)" != arm64 ]]; then
  echo 'Run this setup on the owner Apple Silicon Mac.' >&2; exit 1
fi
chosen_python="${1:-python3.11}"
"$chosen_python" -c 'import sys, platform; assert platform.machine() == "arm64", "Use native arm64 Python"; assert sys.version_info[:2] == (3,11), "Use Python 3.11 (pass its path as argument 1)."'
tts_python="$HOME/locai-tts/.venv/bin/python"
if [[ ! -x "$tts_python" ]]; then "$chosen_python" -m venv "$HOME/locai-tts/.venv"; fi
"$tts_python" -c 'import sys, platform; assert platform.machine() == "arm64", "Use native arm64 Python"; assert sys.version_info[:2] == (3,11), "Existing environment is not Python 3.11; use a separate compatible venv via LOCAI_TTS_PYTHON."'
"$tts_python" -m pip install 'mlx-audio==0.5.9'
HF_HUB_OFFLINE=1 "$tts_python" -c 'import importlib.metadata, mlx.core; from mlx_audio.tts.utils import load_model; assert importlib.metadata.version("mlx-audio") == "0.5.9"; print("Runtime imports OK. Model load/speech still need owner smoke.")'
echo 'Restart LocAI, Refresh voices & models, then Preview an installed voice. Cache weights were not modified.'

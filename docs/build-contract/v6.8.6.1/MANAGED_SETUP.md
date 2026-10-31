# Gate S corrective — application-managed voice engine

Manual Python/venv/pip/environment setup is rejected as the ordinary product flow.
`RUNTIME_REPAIR.md` and the earlier manual prerequisite steps are superseded.

## Owner flow

1. Pull this branch and use the normal `npm run dev` workflow. On macOS, the
   launcher automatically builds stale native components using the existing
   source/platform hashes and signing infrastructure. Unchanged components reuse
   their stamps. Feature readiness checks build/launch as needed; failures remain
   visible in native diagnostics and the feature error. `npm run build` likewise
   includes native preflight. Neither command installs Python or models.
2. Open Voice Calibration. Existing installed models appear above the available
   voices; model maintenance and advanced metrics are separate folds.
3. If needed, click **Set up voice engine**. Review the private installation
   location, Python/package versions, approximately **118 MB** download and about
   **1 GB** estimated disk allowance. Approve installation in the app.
4. Watch progress. Errors offer **Retry setup**. Once verified, the launcher
   reconnects/starts the worker automatically; previews enable without restarting
   LocAI. Choose a preset or saved voice, Preview, then Use as TAI's voice.
5. During owner smoke, actually load and hear CustomVoice, Base and VoiceDesign
   using the already-present cache. Record first-audio time, RTF and memory. Paste
   smoke results/errors here. Actual macOS installation, native build and audible
   synthesis remain OWNER-MAC PENDING; Linux tests cannot accept them.

## Installation boundary and provenance

- Existing compatible environments are validated first (managed path, legacy
  known TTS paths, optional advanced `LOCAI_TTS_PYTHON`). No install if reusable.
- Private root: `~/Library/Application Support/LocAI/tts/`, versioned by manifest.
  No system/global Python/package changes and no edits to Qwen's environment.
- CPython **3.11.13**, python-build-standalone **20250818**, Apple arm64 install-only
  archive from `astral-sh/python-build-standalone` GitHub release. The downloaded
  archive was checked in this cloud session against SHA-256
  `317fda280cb51852a346da5f595131fcd3e0dfda421b3983f675cb1994159838` (MATCH).
- `scripts/tts-runtime/manifest.json` pins all 35 wheel URLs, versions, sizes and
  SHA-256 values, verified against PyPI metadata. Includes Darwin-specific
  `mlx-metal==0.32.4`; mlx-audio stays **0.5.9**. Requirements lock hash is checked
  before acquisition, Python hash before extraction/execution, wheel hashes by
  pip with `--require-hashes --only-binary=:all: --no-index --no-deps`.
- No downloaded shell/bootstrap script is executed. Python/wheels are the pinned
  runtime/package artifacts. `pip check` and offline runtime imports must pass
  before atomic promotion; validation is repeated after relocation.
- Partial setup lives only inside this private root. Restart detects interrupted
  state. Retry replaces only its partial directory. Invalid recognized managed
  runtimes are quarantined locally; unknown directories are preserved.
- Downloads/installations require explicit consent bound to manifest, location
  and byte count. Launcher shutdown aborts its download/child. No privileged
  commands, automatic model downloads, moves, deletes or overwrites of HF weights.
- First-time native compiler prerequisites remain Apple's Command Line Tools if
  absent; the application reports missing-toolchain errors. No repeated manual
  Swift build/check chores. Advanced diagnostic commands remain available.

## Focused evidence / stop

Tests cover refusal without consent, checksum rejection before execution, failed
setup/retry, interrupted-state detection, persisted runtime recovery, cached
weights unchanged, unsupported-platform reporting, native build delegation and
failure propagation. Studio tests cover installed weights with missing runtime,
setup action, preview ordering/eligibility and the existing design/import flows.
Native compilation and Python/MLX execution on macOS are NOT claimed in Linux.
Earlier browser screenshots predate this corrective. STOP for owner visual/audio
acceptance; no Gate H, version bump or full qualification grid.

Validation commands/results: `--suite live-session v6861-managed-setup
v6861-tts-runtime v6861-tts-host` passes (6 evidence rows);
`--suite mounted-ui v6861-voice-studio` passes (4 rows, including reviewing
consent before POST and preview enablement after setup). Typecheck, JS syntax
and diff checks pass. The normal `npm run build` command passes on Linux and
explicitly prints “Native macOS compilation unsupported … not executed”;
existing Vite chunk/import warnings remain. No release grid was run.

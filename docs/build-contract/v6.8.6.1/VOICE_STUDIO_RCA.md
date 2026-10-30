# Voice Studio Preview — independent root-cause analysis and repair (2026-10-30)

Verified start: `claude/nifty-cerf-p7z76x` at `ce74d08e74d21dcc98e3c16fe0e15b89c4353c3b`. Earlier diagnoses were not assumed. No model, cache, runtime or Python change was made or requested.

## Path traced

Voice Studio Preview → `POST /tai/tts/preview` → `plan()` / `modelFor()` (launcher discovery: `locai-tts-cache.mjs` + worker `/models`, merged) → worker `/synthesize` → `cached_snapshot()` → `mlx_audio.tts.utils.load_model(Path)` → `generate_custom_voice(stream=True)` → PCM16 → `playPreview` → supervisor `voice.playAudio` → `Speaker.playGenerated`.

The pinned loader was read in the mlx-audio 0.5.9 wheel (the same wheel the runtime manifest pins): `load_config` needs `config.json`; `load_weights` is `glob("*.safetensors")` at the snapshot top level (else `*.npz`); the Qwen3-TTS `post_load_hook` reads tokenizer files and `speech_tokenizer/*.safetensors`. **It never reads `*.index.json`, README or `.gitattributes`.** Streaming yields ~0.4 s chunks (`streaming_interval * 12.5` tokens).

## Defects found (source-proven and reproduced on Linux)

1. **Discovery hid loadable models (both resolvers, same rules).** Each resolver walked every snapshot entry and validated every index `weight_map`. One mismatch anywhere rejected the whole snapshot as `cache-resolution` ("unavailable"). Reproduced with the real resolvers (Python 3.11 and Node) on realistic snapshots the loader accepts:
   - an index naming a file that was never fetched (mlx-audio's CLI downloads with `allow_patterns` that skip `*.bin`, `*.md` and `.gitattributes`): unavailable;
   - a nested index using snapshot-root-relative names: unavailable;
   - one dangling non-weight link (e.g. README): unavailable.

   The rules are systemic, so all three installed models vanish together: the owner's "everything disappeared" symptom. *Which* of these applies on the owner's Mac is **not** proven (no filesystem access); the class is proven.
2. **Unknown discovery blocked Preview before the worker ran.** `modelFor()` threw `discovery-unavailable` whenever no model was confirmed. Voice Studio disabled Preview while availability was unknown. So the worker's own resolver and loader, the authority that would report the real error, never ran. This is the "Preview failed before loading a model" symptom.
3. **Preview playback was refused for any sentence over ~4 s.** `playPreview` sent the whole sentence's PCM in one `playAudio` call. The supervisor caps one call's arguments at 256 KiB (`MAX_ARGS_BYTES`), about 4.1 s of base64 24 kHz PCM16. The default reference line is longer than that, so Preview would fail with `args-too-large` even after successful synthesis. Reproduced through the real launcher → supervisor → fixture Voice. The conversation path is unaffected (its streamed chunks are ~0.4 s).

## Repair (minimal)

- Both resolvers (`scripts/locai-tts-worker.py` `cached_snapshot`, `scripts/locai-tts-cache.mjs`): installed = what the loader reads. That is `config.json` plus top-level weights, resolving inside the repository, non-empty, with complete numbered shards. Other entries can't hide a model; the walk is used for size only. Safety kept: no symlinked repo/snapshot directories; caller paths are still refused. (Amended after the owner's Mac check, below: config/weight links may point outside the repository.)
- `modelFor()`: tries the preferred model that is installed, else the preferred not-confirmed-absent one; a model confirmed absent is still skipped. The worker's typed error is what the owner sees.
- Voice Studio: Preview / Play clone stay enabled while availability is unknown (only "confirmed absent" disables them), titled "Preview tries the installed model and shows the exact error".
- `playPreview`: ordered 2 s `playAudio` chunks (the same sequence conversation speech uses).

## Evidence

| Claim | Kind |
|---|---|
| Loader reads only config + top-level weights + tokenizer dirs | source (pinned 0.5.9 wheel) |
| Old resolvers reject loader-valid layouts; new ones accept, both runtimes | Linux reproduction, real resolvers, Python 3.11 + 3.13, Node |
| Escaping links, incomplete shards, missing weights still unresolved; blobs untouched | Linux, `tests/support/tts-cache-resolution.py` |
| Unknown discovery reaches the worker layer | Linux, `tests/live-session/v6861-tts-preview-path.ts` |
| A reference-line and a 22 s preview play in chunks; the old code fails with `args-too-large` | Linux, real launcher/supervisor, fixture TTS + fixture Voice (failure reproduced against the old file) |
| Real MLX load, generation and audible playback on the owner's Mac | **owner-Mac only — not claimed** |

Focused checks: `live-session v6861` 13/13 files PASS (Swift 6.2 sims run); `mounted-ui v6861-voice*`/`smoke` 3/3; typecheck, JS/Python syntax, `git diff --check` clean. No full grid, Gate H or merge.

## Owner check (one action)

Voice Calibration → Voice Studio → **Ryan → Preview** once, with the default sentence.
- **Audible speech:** done.
- **Otherwise:** the status line now shows the worker's own typed error (`cache-resolution: <rule>`, `not-downloaded`, `model-load: …` or `synthesis: …`). Paste that one line back. It names the exact remaining cause without any Terminal work.

## Owner Mac check 1 (after 2ac4cfb): `cache-resolution: ValueError: model.safetensors: link escapes selected repository`

- Evidence: the owner's screenshot. Both resolvers rejected Base 1.7B 8-bit, VoiceDesign 1.7B and CustomVoice 1.7B 4-bit with the same rule. `config.json` passed it, and `model.safetensors` failed it.
- Cause: the owner's weight links resolve outside `models--…/` (blobs kept elsewhere). mlx-audio follows the link, which is why the Terminal preview of Ryan spoke. The containment rule was LocAI's own invention, kept in 2ac4cfb "for safety"; the loader has no such rule.
- Fix: config/weight links must resolve to a regular, non-empty file wherever they point. A link whose target is gone is still `cache-resolution`, never absence. Covered in `tests/support/tts-cache-resolution.py` (weights linked outside the repo are accepted by both resolvers; a dangling one is still rejected).
- Not claimed: real-Mac synthesis. Owner check unchanged: Ryan → Preview.

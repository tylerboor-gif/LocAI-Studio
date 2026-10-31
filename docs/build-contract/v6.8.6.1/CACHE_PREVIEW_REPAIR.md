# Gate S: cached Qwen preview repair

Continues `248dc65` on `claude/nifty-cerf-p7z76x`. Owner-Mac evidence: weights installed, managed runtime installed, worker READY; preview failed before model load. No runtime reinstall or native recheck is requested.

## Discovery regression correction

Node and worker observations now retain separate provenance. Either verified positive wins over missing/unknown results from the other resolver. If neither can currently verify an installed model, its last verified positive is retained for this launcher lifetime and marked stale, with current snapshot resolution unknown. Both resolvers verifying absence, or an explicit successful model deletion, can clear it. Nothing infers disappearance from a failed lookup.

Both resolvers now resolve nested weight-index shard names beside the index (e.g. `speech_tokenizer/`), while preserving repository containment, link and complete-shard validation. No owner cache files are changed.

The voice roster returns saved voices and every preset definition immediately without starting or awaiting discovery; availability can be unknown. The UI applies independent model availability as it arrives. Models, roster and status refresh independently and retain their successful results across other endpoint failures. Errors show sanitized resolver details and a Refresh action. A known installed runtime with a failed/unknown worker gets a reconnect/refresh message, not an installation prompt; the existing runtime discovery/reuse path is unchanged.

Focused corrective checks: 9 live-session evidence rows PASS across cache-resolution, discovery, host and runtime files; 7 mounted Voice Studio rows PASS, including partial refresh and retained installed results; typecheck, JS/Python syntax and diff checks PASS. Linux tests exercise real cache/service code with explicit fake MLX/audio where required; they do not establish Mac synthesis or audible playback. No model or Python installation action was performed.

The worker previously depended on offline Hub default-revision lookup and mislabeled every lookup exception as missing weights. Both processes now use the same read-only contract:

- Cache precedence: `HF_HUB_CACHE`, `HUGGINGFACE_HUB_CACHE`, `HF_HOME/hub`, `XDG_CACHE_HOME/huggingface/hub`, then `~/.cache/huggingface/hub`.
- Exact catalog repository (shared `scripts/tts-models.json`); an existing `refs/main` snapshot first, otherwise sorted snapshot names. Missing/stale refs need no repair.
- Config object, resolving repository-local file links, positive model weights, every indexed/numbered shard. Reject directory links and links outside the selected repository. No caller-supplied model path is accepted.
- Missing repository under an accessible cache root is confirmed absence. Missing/inaccessible cache roots, broken links, incomplete snapshots and other lookup failures are `cache-resolution`, with sanitized exception details. They are never reported as confirmed missing weights.
- Pass the verified local `Path` to `load_model`. Preserve `model-load` and generation failures, including pinned loader warnings when tokenizers fail to initialize.

Diagnostics distinguish weights present, snapshot resolvable, model loaded and synthesis ready. Worker READY only means its runtime initialized. `synthesisReady` requires actual generated PCM from a completed, uncancelled generation; an empty stream fails. This does not prove audible playback or Mac acceptance. Preview errors remain visible and refresh the diagnostic state.

## Focused evidence

- `live-session`: `v6861-tts-cache-resolution`, `v6861-tts-host`, `v6861-tts-runtime`: 7 evidence rows PASS. Real Node/Python resolvers with realistic blob symlinks, missing/stale refs, main priority, custom roots, incomplete shards, escaping links, unchanged blob timestamps; actual Python ensure/HTTP with MLX loader/audio substituted; resolution/load/generation/empty-stream errors.
- `mounted-ui v6861-voice-studio`: 5 rows PASS, including installed weights + READY worker + failed preview retaining its error and unverified synthesis state.
- Typecheck and JS/Python syntax/diff checks PASS.
- Existing mlx-audio 0.5.9 wheel matched the SHA in the pinned runtime manifest. Executed its actual `load_model` Path delegation and `generate_custom_voice` wrapper through the production worker adapter with GPU internals substituted: PASS. Its Ryan/speaker, English/language, instruction and streaming API matches the worker. This is API evidence, not actual MLX model loading or generated Mac speech.

No owner weights were downloaded, moved, deleted or modified. No Python reinstall, full grid, version bump or Gate H.

## Owner stop

Use the ordinary app workflow. In Voice Calibration → Voice Studio, click **Ryan → Preview once**. Acceptance requires generated, audible speech. If silent or failed, report the displayed error and Advanced voice metrics; do not reinstall or download models. STOP here for the owner's actual Mac result.

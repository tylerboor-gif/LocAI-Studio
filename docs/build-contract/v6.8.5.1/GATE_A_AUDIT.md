# v6.8.5.1 Gate A — source and capability audit

Status: **ENGINEERING EVIDENCE / NOT QUALIFIED.** Builder: Opus 5.5, Claude Code cloud session, 2026-10-19.

## Source identity

| Item | Value |
| --- | --- |
| Qualified baseline (`origin/main`, fetched 2026-10-19) | `0a557f3108c9a535645a1ad70fd67cb7c952b0c9` (v6.8.5; owner-reported qualification 291/291, 17/17 suites; the qualification receipts are not in this tree) |
| D25 documentation commit | `328affecb6382c893bbbbc32a6fabdd650e2c7fb` from `docs/tai-governed-senses-direction-20261019`; its parent is the baseline and it adds one line (the Constitution D25 row) and nothing else |
| Working branch | `claude/modest-heisenberg-7qgcqn` (assigned by the environment). It started at the baseline; the D25 commit was brought in by fast-forward, so the branch carries the owner's exact SHA rather than a cherry-picked copy |
| Gate A start | `328affecb6382c893bbbbc32a6fabdd650e2c7fb` |
| Local `main` ref in this container | stale (`de3a459`, v6.8.4.3); never used or pushed |

## How each fact was established

- **Repository source** at the start SHA: the eight files the contract names, plus the worker's tests and twins.
- **Exact checkpoint**: the publisher captures made at v6.8.4 Gate 0 (`docs/qualification/v6.8.4/gate-0/vendor/`, revision `32f3e8ecf65426fc3306969496342d504bfa13f3`, hashes in `source-ledger.json`): `qwen-config.raw` (the checkpoint's `config.json`), `qwen-model-manifest.raw` (file list and parameter counts), `qwen-chat-template.jinja`, `qwen-template.raw` (tokenizer config) and `qwen-card.raw`. Hugging Face is not reachable from this container (the egress proxy refuses it), so nothing newer was fetched and **no weights were downloaded**.
- **Pinned runtime**: the PyPI `mlx_vlm-0.7.8.tar.gz` source distribution, SHA-256 `22a100477c932f3fd7fc667bc1e966fbc71dfb25a17b09f5f3506d63d8c3d288` verified, unpacked into the session scratchpad and read (not installed, not run; MLX needs Apple Silicon). The wheel hash pinned at v6.8.4 Gate 0 is `b731a222…100a`; both artifacts are the 0.7.8 release.
- **Owner Mac facts** come only from recorded owner evidence (OWNER_ACCEPTANCE, issue comments). Anything not recorded there is marked NEEDS OWNER MAC VERIFICATION.

## Key findings

1. **The exact checkpoint is a vision-language model.** `config.json` names `Qwen3_5ForConditionalGeneration`, carries a `vision_config` (24-layer ViT, hidden 1024, patch 16, spatial merge 2, `out_hidden_size` 2560 = the text model's hidden size) and the image/video token ids. The publisher tags it `vision-language-model`, its card shows `mlx_vlm.generate(..., image=...)`, and it ships `preprocessor_config.json` and `video_preprocessor_config.json`. Parameter counts: 4.20 B four-bit text weights plus 334 M BF16 parameters (the vision tower is about 0.30 B of those), all in one `model.safetensors` (~2.9 GB).
2. **The vision tower is already resident in the running worker.** mlx-vlm 0.7.8 maps `model_type: qwen3_5` to `models/qwen3_5/qwen3_5.py`, whose `Model.__init__` builds `vision_tower` and `language_model`. The worker loads with `load(..., strict=True)` (`scripts/locai-qwen-worker.py:132`); strict loading fails on missing weights, and the owner's Mac has loaded and served this worker since v6.8.4. So image input needs **no new model, no download and no new resident process**: only the request path is missing (`num_images=0` at `:140`).
3. **The pinned runtime accepts one in-memory image.** `stream_generate(model, processor, prompt, image=[...])` → `prepare_inputs` → `process_image`, which passes a `PIL.Image` straight through. `apply_chat_template(..., num_images=1)` uses the `LIST_WITH_IMAGE_FIRST` format for `qwen3_5`. `Model.get_input_embeddings` runs the vision tower and scatters its features into the image-token positions. **Hazard:** `utils.load_image` also opens path strings and fetches `http(s)` strings. The worker must therefore only ever pass validated `PIL.Image` objects it decoded itself, never a string.
4. **Image token budget fits the 16K policy.** The Qwen3-VL processor resizes to a multiple of 32 px (patch 16 × merge 2), so one image costs about `(H/32)·(W/32)` tokens. Its built-in default ceiling is 1,003,520 pixels (≈ 980 tokens). Capping the image at that size before it reaches the processor keeps one image under ~1K tokens, leaving the 16,384-token request budget (and its 768-token output cap) intact. No change to the context policy is justified.
5. **Native tool calls exist in the template and the runtime, but nothing is wired.** The chat template renders an offered `tools` list and instructs the XML form `<tool_call><function=…><parameter=…>…</parameter></function></tool_call>`; mlx-vlm 0.7.8 has a `qwen3_coder` parser for it. The production worker offers no tools and hides any `<tool_call>` markup from display and speech (`VisibleText`, `:73`). The four-bit checkpoint's reliability at proposing well-formed, correctly scoped calls has never been measured; it **needs owner Mac measurement** before any reliance (Gate D).
6. **AFM cannot see pixels as wired.** LocAI's `appleModel` module uses `LanguageModelSession` text prompts, streaming and `DynamicGenerationSchema` typed decisions only. Nothing in the wired SDK 26.5 surface passes an image to Apple's model. A native capture therefore gives AFM nothing to look at; AFM may only receive compatible *text* evidence (OCR lines, calendar facts) that the host chose to give it (D25).

## Capability matrix

Legend: **VERIFIED** (source or recorded owner evidence shows it working on this path) · **SUPPORTED BUT UNWIRED** (the layer supports it; LocAI does not use it) · **UNSUPPORTED** · **NEEDS OWNER MAC VERIFICATION** (only the M2 Pro / 16 GB / macOS 26.5.2 can establish it).

### A. Qwen3.5-4B model family (publisher documentation, not LocAI evidence)

| Capability | Classification | Notes |
| --- | --- | --- |
| Image understanding | Supported by the family | Native vision-language architecture. Not evidence about our quantized checkpoint's quality. |
| Tool/function calls | Supported by the family | XML `qwen3_coder` form in the official template. |
| Thinking mode | Supported by the family | `enable_thinking` in the template (on by default upstream). |
| Video | Supported by the family | `video_token_id`, temporal patches. Not wired, not in scope. |
| Audio | **UNSUPPORTED** | The tokenizer reserves audio tokens, but the config has no audio encoder. Audio understanding belongs to the separate Omni models. |
| Context | 262,144 positions (`max_position_embeddings`) | Not evidence that 262K runs on 16 GB. |
| Structured output | Prompted only | No native schema-constrained decoding in the model itself. |

### B. Our exact checkpoint (`mlx-community/Qwen3.5-4B-MLX-4bit`, revision `32f3e8e…`)

| Capability | Classification | Evidence |
| --- | --- | --- |
| Image understanding | **SUPPORTED BUT UNWIRED**; quality and feasibility **NEED OWNER MAC VERIFICATION** | `vision_config` present; vision weights in the single shard (finding 1). Four-bit text + BF16 vision tower. |
| Tool/function calls | **SUPPORTED BUT UNWIRED**; reliability **NEEDS OWNER MAC VERIFICATION** | Captured template (`qwen-chat-template.jinja`, lines 45–60, 105–130). |
| Thinking mode | SUPPORTED BUT UNWIRED (deliberately off) | Worker passes `enable_thinking=False` (`:140`, `:162`); hidden-text filter still guards `<think>`. |
| Video | SUPPORTED BUT UNWIRED (out of scope) | `video_preprocessor_config.json` present. |
| Audio | **UNSUPPORTED** | No `audio_config`. |
| Context | 262K declared; **16,384 enforced by LocAI** | Worker `CONTEXT_TOKENS` (`:24`), `max_kv_size`. |
| Memory | **NEEDS OWNER MAC VERIFICATION** | ~2.9 GB on disk. No owner measurement of `mlxPeakMemoryGb` is recorded in this repository. The ~0.6 GB vision tower is already in that resident footprint; one image adds only transient activations (unmeasured). |

### C. Pinned runtime (mlx-vlm 0.7.8)

| Capability | Classification | Evidence |
| --- | --- | --- |
| Image input for `qwen3_5` | **SUPPORTED BUT UNWIRED** (source-verified) | `models/qwen3_5/qwen3_5.py` (vision tower, feature merge), `generate/dispatch.py:796` `stream_generate(image=…)`, `utils.py:1808` `prepare_inputs`, `prompt_utils.py:52` format. |
| In-memory image objects | SUPPORTED | `utils.load_image` / `process_image` pass `PIL.Image` through. Strings are opened or fetched, so LocAI must never pass a string. |
| Image size ceiling | SUPPORTED | `qwen3_vl/processing_qwen3_vl.py` `_smart_resize_image`, default `max_pixels` 1,003,520. |
| Tool-call parsing | SUPPORTED BUT UNWIRED | `tools/parsers/qwen3_coder.py`, `tools/registry.py`. LocAI would not use this parser for authority. |
| Thinking control | SUPPORTED (used to keep thinking off) | `enable_thinking` kwarg. |
| Video / audio | Video SUPPORTED BUT UNWIRED; audio N/A for this checkpoint | — |
| Metal execution on M2 Pro | **NEEDS OWNER MAC VERIFICATION** for images | Text inference is owner-verified since v6.8.4 (TAI conversations in loop C). |

### D. Our production worker and protocol (`locai-qwen-text/1`, service `scripts/locai-qwen-service.mjs`)

| Capability | Classification | Evidence |
| --- | --- | --- |
| Text conversation | **VERIFIED** (owner Mac, v6.8.4–v6.8.5) | Owned process, per-spawn token, loopback, streaming NDJSON, cancel, 16K budget, 768-token output cap, 256 KiB body. |
| Image input | **UNSUPPORTED** (refused) | `validate_request` refuses non-string content: "no tools or media" (`:61`). Test `v684.runtime.warm_stream_and_limits` asserts a path-shaped image is refused. |
| Tools | **UNSUPPORTED** (none offered; markup hidden) | `VisibleText`; `qwenResponder.ts` refuses any control markup reaching the browser. |
| Thinking | Off by design | — |
| Structured responses | UNSUPPORTED in the worker | The Governor's Qwen adapter parses prompted JSON itself (`src/utils/governor/qwen.ts`). |
| Telemetry | VERIFIED (source) | prompt/output tokens, prefill and generation rates, peak/active MLX memory, first-token and cancel latency. |

### E. Apple Foundation Models on macOS 26.5.2 (as LocAI wires them)

| Capability | Classification | Evidence |
| --- | --- | --- |
| Text conversation, streaming | **VERIFIED** (owner loop B/C) | `AppleModelModule.swift` `respond`. |
| Structured responses | **VERIFIED** (owner loop C: 1 Governor audition completed) | `DynamicGenerationSchema` in `decide`. |
| Image understanding | **UNSUPPORTED as wired**; whether SDK 26.5 has any image prompt API **NEEDS OWNER MAC VERIFICATION** (none is used or assumed) | Text-only `respond(to: String)`. |
| Tool calling | SUPPORTED BUT UNWIRED (FoundationModels `Tool` protocol) | No `Tool` conformances in LocAI. Out of scope. |
| Context | 4,096 tokens per Apple's documentation; LocAI uses a conservative 8,601-character budget; exact limit **NEEDS OWNER MAC VERIFICATION** | `src/utils/governor/apple.ts:28`. |
| Video / audio | UNSUPPORTED | — |
| Memory | OS-managed; not attributable to LocAI | M4 benchmarks measure latency only. |

### F. LocAI native capability broker (LocAI Senses / LocAI Voice, protocol v1)

| Capability | Classification | Evidence |
| --- | --- | --- |
| Screen still (owner-chosen display/window, per-use consent) | **VERIFIED** (owner loop C round 3: 202 lines, 10 tiles) | `ImageSources.swift` `ScreenSource`, `VisionModule.swift` tiles. |
| Camera still | VERIFIED only as the owner's camera smoke (`owner-smoke` purpose, loop C) | `TAI_CAMERA_USE = false`; `CameraSource.still` refuses other purposes; `frames()` refused. |
| Delivering pixels to a model | **UNSUPPORTED** | Pixels stay inside LocAI Senses; only OCR text leaves (`imageSource.ts` contract comment). |
| OCR, NaturalLanguage, Calendar read/create, Spotlight metadata | VERIFIED (loop C round 3) | Modules and consent ledger. |
| Native frame limit | 1 MiB per NDJSON frame | `BrokerCore.swift:16`, `supervisor.mjs:22` — too small to rely on for image bytes; an exchange file is the bounded channel. |
| Sense facts given to the hybrid brain | Calendar read only, when armed and granted | `senseContext.ts`. |
| Memory retrieval | VERIFIED (owner: Qwen recalled a native memory) | `scripts/tai-store/memory.mjs`, `withMemory.ts`. |

## Gate A disposition

- **Exact-checkpoint image inference is not shown to be impossible.** Source evidence says it is supported by the exact checkpoint and pinned runtime and already resident; nothing found requires a new model, download or runtime change. The feature therefore **continues** into Gate B. It is not stopped.
- **Feasibility on the owner's Mac is not established here.** Gate B adds a built-in **vision readiness check** that runs one synthetic, in-memory image through the real loaded model on the Mac (no owner content), measures time and memory, and asks a question with a known answer plus a blank-image control. TAI's camera and screen looks stay unavailable until that check passes in the running worker. If it fails on the Mac, that failure is the evidence, and the bounded alternative is the already-verified path: Apple Vision OCR text given to Qwen as labelled text evidence, never presented as sight.
- **Plan for B–D (bounded):**
  - one image per request;
  - bytes reach the worker only from a launcher-held, single-use, two-minute capture slot (filled by LocAI Senses through the 0700 exchange directory and deleted on read);
  - never a path or URL from the browser or the model;
  - the worker decodes with a decompression-bomb guard, caps the image at 1,003,520 pixels and checks memory before inference;
  - thinking stays off;
  - tool proposals are parsed as data and validated and executed only by the host, behind consent.
- **Not enabled:** video, audio, thinking, model-native execution, AFM pixel input, continuous capture, cloud image egress.

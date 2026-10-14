# v6.8.4 Gate B — local intelligence checkpoint

**A–B IMPLEMENTED / GATE B REVIEW HOLD / OWNER MAC SMOKE PENDING / CANDIDATE / NOT YET QUALIFIED / NOT OFFICIALLY RELEASED.** The owner requested check-ins at B and D. Work stops here before C; no full release grid ran.

## Exact source and verification

* Feature branch: `feat/v6.8.4-tai-local-intelligence-gemini-live` (pushed).
* Gate 0 audit: `4558f69514a2dac101777cfe6b80ebf834492656`, dated official captures and source matrix under `../gate-0/`.
* A–B implementation source: **`68f8163f103d076ed86e112931c9a328c43e9da9`**.
* Source Git tree: **`cd7d5be2cde5047da70aeda147f67e8e57bdca12`**.
* All **991** tracked non-documentation entries are fingerprinted in [source-manifest.json](source-manifest.json): SHA-256 **`9d964ffad1112898ff16e7611f9c38aab77ba91a7f0028960d85456048b03889`** over canonical `mode type blob\tpath\n` entries. Later receipt closeout is documentation/evidence only; equality is checked again after its commit.
* Exact accepted baseline `29755a1dbb7a0cefc8e83167d46f190d85dd127a` remains on `v6.8.3.2`. The feature branch descends from it; no merge, rebase, force push, stable-branch update, tag or issue closure occurred.

**Targeted result: 13 executed / 13 passed / 0 failed / 0 reused / 0 skipped / 0 unknown / 0 not run.** Three populated permanent groups (live-session, mounted-ui, bench-integrity); the other release suites were not exercised or claimed qualified. Runner `tqe-1`, Node v24.19.0, esbuild 0.28.2, Linux x64; `dirty: false`, `--no-cache`, no compile cache. Exact input/source, complete console, summary, timing and all per-file logs are under [frozen-targeted](receipts/frozen-targeted/). UTC execution 2026-10-14T20:42:41.146Z → 20:43:19.864Z. This is not a complete qualification grid.

Version verification, TypeScript typecheck and production build each exited **0** on the same source; [precheck receipts](receipts/prechecks/). Existing ineffective dynamic-import build warnings remain disclosed, not blocking failures. No tests were rerun for the documentation-only receipt closeout.

## Implemented contract

Qwen's one worker is owned by the existing local-services launcher. Only explicit session start launches it. Default paths are portable `~/locai-qwen/.venv/bin/python` and `~/locai-qwen/model`, configurable by `LOCAI_QWEN_PYTHON` / `LOCAI_QWEN_MODEL_PATH`; optional unprivileged `LOCAI_QWEN_PORT`, default OS-assigned port 0. Readiness requires local checkpoint configuration validation, exact MLX-VLM 0.7.8, weight load and a real token self-check. Per-spawn token, loopback guard, bounded JSON, crash/load/request deadlines, one active generation, cancellation and owned stop/launcher-exit cleanup are implemented. Missing/incompatible paths are refusals; no weight download, provider key, arbitrary owner file enumeration or automatic cloud fallback exists.

Only text messages enter the inference API; no local multimodal pipeline or tool executor is exposed. Actual chat-template/tokenizer APIs come from the reviewed package/checkpoint, not MLX-LM guesses. Thinking/tool/control markup is suppressed before display/speech. Prompt + reserved output is bounded to **16,384 tokens**; conversation requests use 512 output tokens, hard worker maximum 768. Oldest history groups may be removed by wire/token budgets, with explicit counts; current user input and mandatory instructions are never silently sliced. Warm model residency is reused until stopped; cross-turn KV-cache reuse is not claimed.

The shared Apple responder seam accepts the model's streamed text. Complete safe segments are queued serially because the accepted helper replaces an active utterance. First sentence can enter native speech before generation completes. Session/controller/reducer remain the owners of epoch, audio, interruption and transcript truth. Generated text never becomes heard text without native receipt; accumulated segment receipts and cancelled/partial delivery remain distinct. Errors stop unsent speech, stop/switch aborts generation, and late text cannot issue a command for a superseded session. Production Qwen mode rejects a fixture runtime and fixture speech helper; tests inject those explicitly and do not certify actual audio.

Explicit local Qwen + Apple, Grok, and disclosed fixtures are distinct. Each Qwen response retains requested/resolved model and runtime/config identity, real token/prompt/memory telemetry, derived client-delivery latency and native playback-start time. The existing Voice & Session details expose these facts with Unknown and timing-basis explanations. A selected mode cannot retroactively change response attribution. Style snapshots stay bounded and grant no extra authority.

## Preservation and changes

[Complete changed-file inventory](changed-files.txt) covers the baseline → tested implementation (Gate 0 documentation plus 37 A–B engineering/documentation files). Source changes are grouped as owned worker/supervisor; shared responder/controller/reducer/host; existing Test Lab voice presentation; version/claim/manifest registration; and two focused permanent tests with an explicit Python support fixture. The release-currentness integrity test now chooses current release documents from APP_VERSION, checks v6.8.3.5 records as historical, and recognizes an honest intermediate review hold; frozen plan hashes, owner evidence and no-false-release assertions remain intact.

Git comparison confirms no changes to neural scene/model, horizon modules/shaders, shared RadialSendTo, TAI image-drop, Gallery, native Swift helper, Grok adapter/protocol, voice Ledger receipt authority, Governor modules, inference broker, durable budget or Gemini pricing. Existing Apple/Grok, horizon/image-drop and integrity regressions pass. Mini elevated-volatility stutter remains OPEN, accepted NONBLOCKING, not fixed. All earlier v6.8.3.5 qualification/failed attempts remain untouched.

## Honest limits and next gates

[All 45 claim statuses](CLAIM_STATUS.md) and [owner-operated Mac procedure](OWNER_MAC_SMOKE.md). No MLX model/Metal GPU/native microphone/Apple playback was run in cloud. Deterministic fixtures prove contracts and lifecycle, not M2 Pro performance, model quality or audible output. The owner's earlier 6.68-second installed-model run is not a measurement of this integrated warm path. Actual cold/warm latency, memory pressure, speech, cancellation and concurrent graphics remain owner-pending.

Gate C Governor/Decision Lab/source/free-information tools, D Gemini Live account isolation/native transport and second review, E contextual rail/durable history/export, and F final stabilization remain outstanding. Current transcript is in memory only. Type-only retains its existing no-responder behavior; at B Qwen operates inside an explicitly started Apple voice session. Independent intelligence/voice controls are part of the remaining stage work. No real current-weather retrieval, Gemini session, Free/Paid account entitlement, provider usage/invoice or complete-build PASS is claimed. No paid model call or Mac access occurred.

## Preserved development evidence

`development/` preserves the first runtime fixture failure (invalid test port produced 422 while its missing-path assertion expected 424), the four-file passing working-tree iteration, and the 12-file iteration with 11 passes plus strict claim-ID parse failure. The register was corrected to lowercase IDs; the parser was not weakened. Earlier TS nullable narrowing failure and successful correction remain in setup logs. These are development attempts, not qualified source receipts.

Initial Node setup found a non-writable default npm cache; a cache under `/tmp` resolved it. A later installer attempted optional nonbundled ONNX files from blocked `api.nuget.org`. The locked package's documented `ONNXRUNTIME_NODE_INSTALL=skip` option resolved installation using npm integrity checks and bundled artifacts. No network policy, lockfile dependency versions, TLS/checksum verification or unrelated ecosystem access changed. No optional external ONNX installation or MLX compatibility is claimed from npm setup. Actual failed/successful install logs are retained in `development/setup/`; the first missing-cache terminal attempt could not create a local npm log and is recorded in the session, not reconstructed here.

`SHA256SUMS` fingerprints the checkpoint evidence files. Recoverable source is the pushed full-history feature branch; a supplementary Git bundle is delivered at the review handoff. Stop at this B review hold before further feature work or full qualification.

# TAI native broker protocol v1 (`locai-broker/1`)

Status: v6.8.5 M1, ENGINEERING CANDIDATE. Owner Mac verification happens in Mac loop A.

The browser never talks to native code. It calls the LocAI launcher (`src/utils/tai/nativeClient.ts` → `/launcher/tai/native/*`), and the launcher talks to two signed native apps over this protocol:

| App | Bundle id | Holds | Why separate |
| --- | --- | --- | --- |
| LocAI Voice.app | `local.locai.voice` | module `voice` (SpeechAnalyzer/SpeechTranscriber, AVSpeechSynthesizer), `system` | Latency-critical speech; microphone permission belongs to "LocAI Voice" |
| LocAI Senses.app | `local.locai.senses` | `system` in M1; later the Apple model, Vision, screen, camera source, NaturalLanguage, Calendar, Spotlight | Every other sense, under its own permission identity |

Both are background agents (`LSUIElement`), built with `swiftc` by `scripts/tai-native/build.sh` (no Xcode project) and signed with the self-signed identity `LocAI Local Code Signing` when it exists, otherwise ad-hoc (reported as "permissions may not persist").

## Transport

- **Socket.** The launcher listens on a Unix domain socket `b.sock` inside a fresh private directory under `$TMPDIR` (`lb-XXXXXX`, mode `0700`; socket `0600`). The full path stays under 104 bytes; if `$TMPDIR` is too long the directory is made under `/tmp`.
- **Launch.** On the Mac each app is started through LaunchServices so macOS treats it as its own app: `open -g -j -n -a "<bundle>" --args --socket <path> --token-file <path> --app voice|senses`. Tests start the fixture broker (`scripts/tai-native/fixture-broker.mjs`) with the same arguments.
- **Token.** Each launch gets a new 32-byte random token in `<dir>/<app>-<n>.token` (mode `0600`). The app reads it and sends it in `hello`; the launcher compares in constant time and deletes the file after the handshake.
- **Framing.** Newline-delimited JSON, one object per line, each line under **1 MiB**. A sender never exceeds the cap (an oversize result becomes a `frame-too-large` error). An inbound frame over the cap is a protocol violation: the receiver closes that connection, and the supervisor restarts the app.
- **Large binaries** (images, audio) never travel inline. They go through a `0700` exchange directory beside the socket and frames carry the path (used from M6).
- **Honest limit.** Any process running as the owner can reach the socket and read the token directory. The security boundary is the owner's macOS user account, not the socket.

### LocAI Vault: the same frames over pipes (v6.8.8.13 session 1)

LocAI Vault.app (`local.locai.vault`, module `vault`) keeps the provider keys, so it has no socket and no port. The launcher (`scripts/tai-native/vault-client.mjs`) starts its program as a child and speaks over the three pipes made for that child (`BrokerRuntime.runPiped`):

- **Token.** The launcher's first frame is `{t: "auth", token}`. The app says nothing before it, and exits if anything else comes first. `hello` gives the token back. It is never on a command line, in the environment or in a file.
- **Framing.** As above, but a frame may be 48 MiB: a request or an answer of up to 32 MiB travels inside it, in base64.
- **Output.** Frames go out on a private copy of standard output. Anything that prints goes to standard error, so nothing can land between two frames.
- **End.** When the launcher's end of the pipe closes, the app exits.
- **What it does with a key:** `scripts/tai-native/vault-rules.mjs`, and its twin `Vault/VaultRules.swift`. Pages cannot reach it: the consent ledger refuses the module.
- **Honest limit.** Nobody can join a running LocAI Vault. A program running as the owner could start one of its own and have it make a call to a provider. It could not read a key.

## Messages

Every frame has a type field `t`.

### App → launcher

| `t` | Fields | Meaning |
| --- | --- | --- |
| `hello` | `protocol`, `app`, `token`, `pid`, `build {id, bundle}`, `os {version, build}` | First frame after connecting |
| `capabilities` | `app`, `modules[]` | Sent after `welcome` and on request; one manifest per module |
| `pong` | `seq`, `inFlight` | Heartbeat answer |
| `stream` | `id`, `seq`, `chunk` | One streamed piece of a call (for example a token of an Apple model answer) |
| `result` | `id`, `result`, `receipt` | The call finished |
| `error` | `id?`, `code`, `message`, `receipt?` | The call failed (with `id`), or a connection-level problem (without) |
| `event` | `module`, `event` | Unsolicited module event (speech partials, TTS progress, microphone state) |

### Launcher → app

| `t` | Fields | Meaning |
| --- | --- | --- |
| `welcome` | `protocol` | Token and version accepted |
| `error` | `code: version-mismatch \| unauthorized` | Refused; the app exits |
| `ping` | `seq` | Heartbeat, every 1 s |
| `capabilities` | — | Ask for the manifest again |
| `invoke` | `id`, `module`, `op`, `args`, `deadline` (epoch ms) | Start one call |
| `cancel` | `id`, `reason: cancel \| deadline \| shutdown` | Stop that call now |
| `shutdown` | — | Release everything (for example the microphone) and exit |

### Module manifest

`{ id, version, operations[], readiness, readinessReason?, permission, osGating {minimum, available?} }`. `readiness` is exact (`ready`, `unavailable`, `not-ready`, …), never guessed. LocAI sees capabilities, never OS versions: a macOS 27 feature appears as a new operation or module behind `if #available(macOS 27, *)`, reporting an unavailable state on Tahoe.

### Receipt (on every `result` and `error`)

`{ callId, app, module, op, startedAt, endedAt, ms, osBuild, resultClass, consentRef, metering: "not-metered", build }`, plus `roundTripMs` added by the launcher. When the app never answered (deadline, crash, refusal before sending) the launcher writes the receipt itself and marks it `writtenBy: "launcher"`.

`resultClass`: `ok`, `cancelled`, `deadline`, `refused`, `unavailable`, `denied`, `invalid`, `error`, `guardrail-refusal` (Apple model guardrails, M3; never counted as an ordinary error or a policy abstention).

Browser-initiated receipts join the request-trace spine as `provider: local-native`, `confidence: local-zero`, `$0`, "Not metered: on-device native call". They are not written to the financial Ledger.

## Error codes

| Code | Raised by | Meaning |
| --- | --- | --- |
| `version-mismatch` | launcher | The app speaks another protocol version. Fails closed: marked failed, never retried silently. Rebuild the apps. |
| `unauthorized` | launcher | Wrong or reused launch token |
| `unknown-module`, `unknown-op` | app | Not in this app's manifest |
| `invalid` | launcher | `module`/`op` not a short identifier |
| `args-too-large` | launcher | Arguments over 256 KiB (use the exchange directory) |
| `busy` | either | More than 32 calls in flight for one app |
| `duplicate-id` | app | A call with that id is already running |
| `deadline` | either | The call passed its deadline (default 15 s, maximum 120 s, plus 1.5 s launcher grace) |
| `cancelled` | either | Cancelled by the browser (request closed) or the launcher |
| `broker-exited` | launcher | The app stopped before answering |
| `launch-timeout`, `launch-failed`, `not-built`, `build-failed`, `unsupported-platform`, `restart-limit` | launcher | Start-up problems, each with the exact reason |
| `frame-too-large` | either | A frame would exceed 1 MiB |

## Supervision

- Heartbeat every 1 s; no `pong` for 3.5 s means the app is killed and restarted.
- Restart with backoff: 0.5 s, doubling to 30 s; reset after 60 s healthy. Six restarts within two minutes marks the app **failed** with the last reason; an explicit start from the owner tries again.
- An app exits on its own when the socket closes or no `ping` arrives for 10 s, releasing the microphone. It is never left listening orphaned.
- In-flight calls of an app that dies fail at once with `broker-exited` and a launcher-written receipt.

## Cancel within one frame

Browser `AbortSignal` → `fetch` closes the `/tai/native/invoke` request → launcher sees the response close → `cancel` frame → the app's call runs its `onCancel` (stops the framework work) and answers `error code=cancelled` with a receipt. The launcher resolves the browser's promise immediately on abort; it does not wait for the app's answer.

## Launcher routes

`GET /tai/native/status`, `POST /tai/native/build`, `POST /tai/native/ensure`, `GET /tai/native/capabilities[?ensure=1]`, `POST /tai/native/invoke` (NDJSON response: `stream`… then one `result` or `error`), `GET /tai/native/receipts`, `POST /tai/native/stop`, `POST /tai/native/smoke-restart`. All behind the launcher guard (loopback Host and Origin, `X-LocAI-Client: locai-app`). `services.mjs policy()` is the single gate for browser-originated calls; later milestones add the consent ledger and the camera policy there.

**v6.8.5.1:** `POST /tai/native/look {source: camera|screen, deviceId?, target?, consentRef?}` is the only route that can take an image for TAI.
- It starts LocAI Senses first, checks the per-use `camera-look` (purpose `owner-look`) or `screen-look` grant, and invokes `imageSource.look`.
- It reads and deletes the exchange file, then hands the bytes to the Qwen service's single-use slot. It returns `{imageRef, sha256, preview, facts…, receipt}`.
- The generic `/tai/native/invoke` refuses `imageSource.look`.
- Adding the operation is not a breaking change (protocol stays `locai-broker/1`).

The speech routes `/tai/speech/*` keep their v6.8.3 API. On the Mac they are served by LocAI Voice.app through this broker; `LOCAI_TAI_VOICE_PATH=legacy` in `.env` returns to the v6.8.3 spawned helper until Mac loop A passes.

## Versioning

The protocol string is `locai-broker/<major>`. A change that an older peer would misread bumps the major and is refused by version check. Adding a module, an operation or an optional field is not a breaking change; manifests carry their own `version`.

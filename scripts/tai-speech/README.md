# TAI speech helper (v6.8.3 Gate B)

**Status: IMPLEMENTED · NOT YET COMPILED.** The builder environment is Linux, so this Swift file has not been compiled or run against Apple frameworks. Compile errors on first build are API-drift fixes local to `TaiSpeechHelper.swift`. The IPC protocol, launcher supervision and adapter are proven with the disclosed fixture helper (`fixture-helper.mjs`).

## Build (owner Mac, macOS 26+, Swift 6.3 toolchain)

```sh
scripts/tai-speech/build.sh        # → .locai/bin/tai-speech-helper, ad-hoc signed, Info.plist embedded
```

The smoke at the end prints a `ready` line with `transcriberAvailable` and your installed locales; `hello` never opens the microphone. Started from Terminal, macOS attributes microphone permission to the terminal app, which is the same path your preflight proved.

## Protocol `locai-tai-speech/1` (newline JSON)

| Commands (stdin) | Events (stdout) |
|---|---|
| `hello`, `voices`, `start{locale,maxSeconds}`, `stop`, `speak{utteranceId,text,voiceId?,rate?}`, `interrupt{cause}`, `bargeIn{enabled}`, `shutdown` | `ready`, `voices`, `permission`, `micStarted`, `micStopped{reason}`, `speechStarted`, `partial{turnId,text,cumulative}`, `final`, `echoSuppressed`, `bargeIn{cause}`, `ttsStarted`, `ttsProgress{heardText,basis:"synthesizer-range"}`, `ttsEnded{completed,heardText,stopLatencyMs?}`, `interruptAck`, `deviceChanged`, `error{code,message}` |

The launcher relays only these verbs, re-building each command from validated fields. Closing stdin (launcher exit) stops capture and exits, so the helper never keeps listening when orphaned.

## Barge-in rule (what changed from the preflight's substring `stop`)

TAI stops speaking when, while it is speaking, the microphone has **≥ 200 ms of energy above 3× the learned noise floor** **and** the transcript has **≥ 2 words that are not mostly TAI's own words** (≥ 60 % overlap with the utterance is treated as echo). The word "stop" remains an extra trigger. Transcripts that look like TAI's own voice are suppressed (`echoSuppressed`) instead of answered. Headphones make this reliable; without them the echo heuristic reduces but cannot eliminate false triggers, and **Stop always works**. Capture ends automatically after `maxSeconds` (default 300, max 1800).

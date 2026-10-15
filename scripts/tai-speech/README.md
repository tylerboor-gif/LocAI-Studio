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
| `hello`, `voices`, `start{locale,maxSeconds}`, `stop`, `speak{utteranceId,text,voiceId?,rate?}`, `interrupt{cause}`, `bargeIn{enabled}`, `interruptionDiagnostics{enabled}`, `shutdown` | `ready`, `voices`, `permission`, `micStarted`, `micStopped{reason}`, `speechStarted`, `partial{turnId,text,cumulative}`, `final`, `echoSuppressed`, `bargeIn{cause}`, `ttsStarted`, `ttsProgress{heardText,basis:"synthesizer-range"}`, `ttsEnded{completed,heardText,stopLatencyMs?}`, `interruptAck`, `interruptionDiagnostic{reason,playbackActive,recognitionReceived,wordCount,echoRejected,energyQualified,energyAgeMs,interruptionEmitted}`, `deviceChanged`, `error{code,message}` |

The launcher relays only these verbs, re-building each command from validated fields. Closing stdin (launcher exit) stops capture and exits, so the helper never keeps listening when orphaned.

## Barge-in rule (what changed from the preflight's substring `stop`)

TAI requires the unchanged ≥200 ms sustained RMS gate (`max(noiseFloor*3, .02)`), recognizable non-echo speech (≥2 words, or explicit Stop/Stop please), and the same active playback utterance. R2 retains qualified energy for up to **1,500 ms** for delayed recognition and re-evaluates a recent recognition candidate when energy qualifies later. Ordered phrase echo protection remains; common words alone do not establish echo. This window corrects asynchronous evidence loss; it is not proof of the owner's actual rejection reason or of acoustic echo cancellation. Owner Mac barge-in and preserved self-feedback acceptance remain pending.

`interruptionDiagnostics` is an explicit diagnostic toggle, off by default, scalar facts only, auto-disabled after 128 emitted events. It does not start capture, synthesize, persist or upload audio/text. Use `scripts/diagnostics/native-interruption-trace.js` in DevTools **before** a separately owner-authorized local session. It observes a clone of the existing event response, avoiding a second subscriber which would steal the app's single speech stream. It never replaces the event sink or the financial/provider authority. Stop restores its wrapper and disables diagnostics. Native privacy stays local; normal application partial/final events continue through the original stream.

Luna may run the small Swift policy fixture against the **actual production block**, on a Swift-capable machine, without microphone access:

```bash
python3 - <<'PYTHON'
from pathlib import Path
import tempfile, subprocess
s=Path('scripts/tai-speech/TaiSpeechHelper.swift').read_text()
pure=s.split('// R2-POLICY-BEGIN',1)[1].split('// R2-POLICY-END',1)[0]
with tempfile.TemporaryDirectory(prefix='locai-interruption-') as d:
    p=Path(d)/'main.swift'
    p.write_text('import Foundation\n'+pure+'\n'+Path('tests/support/apple-interruption-policy.swift').read_text())
    subprocess.run(['swift',str(p)],check=True)
PYTHON
```

This is focused policy coverage, not native framework compilation or owner acoustic PASS. Full helper compilation still requires the supported macOS/Swift toolchain. Visible Stop and helper cancellation/heard-text receipts remain authoritative. No builder test execution in R2; these checks are prepared for Luna.

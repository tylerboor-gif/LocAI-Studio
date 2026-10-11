# LocAI v6.8.3 — owner smoke checklist

Qualification vocabulary: IMPLEMENTED · DETERMINISTIC PASS · OWNER LIVE PASS · OWNER VISUAL PASS · PENDING · BLOCKED. A green deterministic grid never establishes Mac compilation, Apple speech, Laya checkpoint compatibility, Grok billing or visual approval.

## Step 0 — Mac compilation & local preflight (earliest checkpoint; free; no network)

Run from the source root on the Mac mini (macOS 26.5.2, Swift 6.3.3). Record PASS/FAIL and paste any compiler errors verbatim.

| # | Command | Expected | Result |
|---|---|---|---|
| 0.1 | `scripts/tai-speech/build.sh` | Builds `.locai/bin/tai-speech-helper`, ad-hoc signs it, prints one `ready` line with `transcriberAvailable: true` and `en-US` in `installedLocales`. `hello` opens no microphone. | **OWNER LIVE PASS (2026-10-10, macOS 26.5.2)** for compile, ad-hoc signing and start: stderr `[tai-speech] ready for commands (locai-tai-speech/1)`. Several Swift Sendable/concurrency **warnings** reported → SW-01. The JSON `ready` fields (`transcriberAvailable`, locales) were not reported yet → confirm in 0.2/0.3. |
| 0.2 | `printf '{"cmd":"voices"}\n{"cmd":"shutdown"}\n' \| .locai/bin/tai-speech-helper` | A `voices` line listing installed system voices (no Siri voices the framework does not expose). | PENDING |
| 0.3 | `printf '{"cmd":"hello"}\n{"cmd":"speak","utteranceId":"t1","text":"This is TAI speaking on this Mac."}\n' \| .locai/bin/tai-speech-helper` then wait 4 s and Ctrl-C | Audible speech; `ttsStarted`, several `ttsProgress` with `basis: "synthesizer-range"`, `ttsEnded completed: true`. | PENDING |
| 0.4 | `~/locai-governor/.venv/bin/python scripts/locai-governor-worker.py --self-test` | `"state": "ready"`, `"runtime": "laya-mlx"`, the proved `schema`, checkpoint `revision`, load/self-check ms, memory. No download. | **OWNER FAIL at Gate D; source fix delivered, rerun PENDING**. Model files verified by owner; do not reinstall weights. Self-test now includes normalized probe answers and raw answer keys. |

After 0.1 the binary is cached with a source stamp (`.locai/bin/tai-speech-helper.source-sha256`); normal LocAI launches reuse it and never rebuild. Starting Local Apple voice rebuilds automatically only when the helper sources change (about a minute, shown as "building"). Manual rebuild is available as `npm run tai:speech:build`.

If 0.1 fails, paste the errors: they are expected to be macOS-26 API-name drift confined to `TaiSpeechHelper.swift`. Laya checkpoint compatibility is **not** claimed until 0.4 passes on this Mac.

## Final owner acceptance (all PENDING unless noted)

1. **Apple local, free:** verify voices/hello/TTS above, then select Local Apple voice in Test Lab TAI. Grant microphone permission explicitly; speak, interrupt naturally while it talks, redirect, revoke permission/device access, switch adapters and close/archive the experiment. Verify microphone, playback and helper transport stop. The answering dialogue is a disclosed fixture, not a local chat model. Capture synthesizer ranges and interruption latency; heard text is reported playback, not acoustic proof.
2. **Laya, free:** rerun 0.4 using the existing interpreter and cached checkpoint. Save JSON with runtime/package/revision, probe answers/raw keys, latency and memory. Expected schema `instructions-v030`. Run Decision Lab with real compact evidence and save its receipt. If prediction fails, retain diagnostics and stop; do not replace/reinstall the model. A matched Luna comparison requires separate paid approval.
3. **Grok, paid and separately approved:** use an initial ≤120-second session, tools empty. Review the $0.08/min disclosed base rate and audio egress; UI cap is not a vendor billing ceiling. Verify real negotiation, transcripts, speaking, barge-in, in-place redirect, permission loss and teardown. No automatic paid reconnect. Confirm exactly one derived base receipt for that session in Global Ledger, rate/time/cap/consent provenance and no invoice/settled claim. Provider tool charges are zero only while tools remain disabled. Review broker trust model in the session contract before this smoke.
4. **TAI/Composer visual:** wide/narrow and light/dark, typed Enter vs Shift+Enter, slash route navigation, Tools disclosure, transport/voice choice and visible Stop. No automatic provider execution from navigation.
5. **Radial visual/functional:** wide/narrow, hover, touch, keyboard/focus/Escape, pagination and list fallback. Test xAI multi-image source 2; exact eligible Gemini Veo first/last/asset-reference slots; one non-xAI direct route. Receipt must show actual handler and source slot. No Generate or Gallery writes; keep Radial in Test Lab.
6. **Carry-forward:** inherited real Hub geometry/scroll/touch, Tesseract owner completion, Haiku qualification and Hosted Shell large-file compatibility retain their existing statuses in the issue register. Do not rerun accepted paid checks merely for this release.

Report each result separately as OWNER LIVE PASS/FAIL or OWNER VISUAL PASS/FAIL with evidence. Until required acceptance is supplied, this delivery remains CANDIDATE / OWNER PENDING.

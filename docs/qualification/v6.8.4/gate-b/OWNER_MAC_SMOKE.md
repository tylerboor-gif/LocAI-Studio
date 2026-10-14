# Gate B — owner-operated Qwen + Apple acceptance

This procedure is for the owner on the existing Mac. Cloud-Sol has not accessed the Mac, its filesystem, credentials, microphone or processes. No provider call, extra model download, second model installation or billing action is required.

## Start and identity

Use the checkpointed feature branch and ordinary LocAI startup (`npm run dev`). Default discovery is the already-installed `~/locai-qwen/.venv/bin/python` and `~/locai-qwen/model`. If the installation lives elsewhere, configure `LOCAI_QWEN_PYTHON` and `LOCAI_QWEN_MODEL_PATH` in the existing `.env`, restart the launcher, and keep the model on local disk. No personal absolute path is committed. `LOCAI_QWEN_PORT=0` lets the OS choose an unused loopback worker port; an explicitly configured occupied port is refused without stopping its owner.

In Test Lab select **Local Qwen + Apple voice**. Selection checks status and must not activate the microphone. Review local privacy/source disclosure, select an installed Apple voice, then explicitly Start. The local worker must validate the four-bit Qwen3.5-4B configuration, use MLX-VLM 0.7.8, load and generate a bounded self-check token before readiness. Native Apple speech must be real: a fixture speech helper is refused in this mode. No unavailable local runtime ever falls back to Grok, Gemini or another paid model.

## Conversational smoke

1. Type “Give me one sentence explaining what you are running locally.” Confirm a newly generated answer, correct Qwen/Apple attribution, visible generated text and actual Apple speech. Do not confuse the separate Apple fixture/rehearsal entries with local intelligence.
2. Ask a follow-up about that answer. Speak a distinct short question and confirm the actual native final transcript, Qwen reply and same active-session context. Ordinary answers should be natural, not raw Governor JSON. At Gate B no tools are connected: current weather/source inspection must not be claimed performed.
3. Request a few sentences. Confirm the first complete safe sentence starts speaking while more text is generated. Inspect the transcript's generated versus native-reported spoken portion. No thinking tags, tool arguments or internal controls should be spoken.
4. Interrupt during generation, then during speech. Confirm queued speech stops; the interrupted response retains only the synthesizer-reported heard prefix and never claims full delivery. Redirect with another typed/spoken turn. Stop while loading and verify no later microphone activation.
5. Switch explicitly to Type only, Apple fixture or Grok selection. Verify no late Qwen text/audio crosses the new session epoch. Selecting Grok alone must not connect or spend; no paid Grok smoke is requested here.
6. Stop the local session. Confirm capture/playback end and the LocAI-started Qwen/helper processes stop. Restart locally and confirm a fresh readiness check. Never kill a pre-existing unrelated service to clear a port.

## Genuine performance receipt

Record the installed Python/runtime/model identity, exact checkpoint SHA and configuration fingerprint. Use **Local response metrics** in the existing Voice & Session controls for warm first generated token, first text delivered to the UI, completion, runtime token count/rate, MLX peak/active allocation, context omissions and response-start → native playback-start receipt. These timings are not framebuffer paint or acoustic proof. Null/missing measurements remain Unknown. Output is initially 512 tokens (worker hard maximum 768); context is bounded to 16,384 prompt-plus-output tokens. Longer history is omitted oldest-first with disclosed wire/token counts; the current turn and mandatory instructions are never silently sliced.

For cold load, readiness self-check, whole-worker peak RSS and cancellation metrics, the owner can inspect the loopback status while LocAI is running:

```sh
curl -s -H 'X-LocAI-Client: locai-app' http://127.0.0.1:8890/tai/local/status
```

`coldStartMs` is launch → first observed ready status, including poll delay; worker `loadMs` includes local validation/library/model initialization, `selfCheckMs` is the real token self-check. Peak RSS includes the worker, not the entire app. Use macOS Activity Monitor to record whole-app unified-memory pressure and GPU contention while the accepted full/mini horizon runs. No cloud fixture numbers are owner-hardware measurements.

Measure at least five sequential warm turns, a long context turn, cancellation while generating, restart/recovery, and sustained conversation with TAI graphics. Report natural-answer quality, time to actual first audible speech, warm token speed, memory pressure and stop responsiveness. We have not inferred reliable 32K/128K/262K operation from advertised context.

## Known gate limits

Governor/source/free-information tools are next at C; Gemini Live at D; contextual rail and durable transcript history/export at E. At B the current session transcript is in memory; stopping/changing the session replaces active context as before. No microphone audio is retained. Mini elevated-volatility stutter remains open and is not claimed fixed. Qwen + graphics may reveal additional real performance limitations; record them rather than accepting mocked compatibility as a pass.

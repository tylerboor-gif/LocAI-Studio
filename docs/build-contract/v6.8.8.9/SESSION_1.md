Repeat this line first, then begin: "v6.8.8.9 session 1: Qwen takes the seat with her tools. I push at the end of every gate and wait for nothing. No Swift, no model download, no private-cloud or paid call, nobody on Ty's Mac."

# v6.8.8.9 SESSION 1: Qwen takes the seat

## START

- Branch from `main` after v6.8.8.8 (PR #127) is merged. If `main` does not hold `docs/build-contract/v6.8.8.8/CLOSEOUT.md`, stop and say so.
- Read, in this order: `AGENTS.md`, `docs/HOUSE_RULES.md`, `docs/build-contract/v6.8.8.8/CLOSEOUT.md` (its "Carried" list), then the attached plan.
- Save the attached plan as `docs/build-contract/v6.8.8.9/PLAN.md` and this message as `docs/build-contract/v6.8.8.9/SESSION_1.md`, both unchanged.
- The version stays 6.8.8.8 until the close session, as v6.8.8.8 did (`src/utils/bench/suites.ts:702`). New tests register the way v6.8.8.8's did during its build.

## WHY

- Ty, 12-13: ".8 exposed a hard cap when I was designing a local (to an extent, but at least free and private) personal assistant." He wants Qwen able to take the private cloud's role: "Tools, executions, commands, all of it."
- Ty, 12-14: "by the end of .9, the deep brain should be interchangeable for any onboard model to take the seat."
- Today Qwen answers with no tools, so a fully local turn cannot act. The private cloud gives about 140 calls a day.
- The runtime on his Mac already does the hard part. mlx-vlm 0.7.8 passes `tools` to the model's own template (`mlx_vlm/prompt_utils.py:929-931`), keeps tool messages (`:219`, `:1030`), picks a tool-call parser from the model's template (`mlx_vlm/tools/registry.py:99-131`) and extracts the calls (`mlx_vlm/tools/extractor.py:20`). Its parsers cover Qwen (`json_tools`), Gemma 4 (`gemma4`) and Liquid (`pythonic`). LocAI's own code is what refuses.

## HOW THE SESSION RUNS

- One code push at the end of each gate. Do not wait for CI. A Sonnet sub-agent reads the last run while you work, and a red run is fixed in the next gate's push. Paperwork-only and merge commits carry `[skip ci]`.
- Sonnet sub-agents run tests, read CI and write the paperwork. `AGENTS.md` rules 17 to 20 hold.
- At 65% of your context, stop at the gate you are on, push, and write "Continue here" in `RESUME.md`. If that comes before Gate V, Gate V opens session 2.
- A question for Ty never stops you. Write it in `RESUME.md` with your default and carry on with the default.
- Made-up data only. No call to Apple's private cloud or a paid provider from the container or CI.
- No Swift in this session. If a row seems to need Swift, stop and write why.
- No word or phrase lists to read what he means. Tables of things LocAI holds are allowed (models, tools, parsers).
- Everything new is off until his Mac proves it. With every new switch off, a request to Qwen is byte for byte what it is on `main`. Tests prove that.
- Unchanged in this session: the on-device reader's tools, wording and yes or no. The private cloud's and the paid brain's seat tables. LocAI Voice.

## GATE 0: the build opened, the per-push hole closed (push)

- **0.1** The plan and this file are in the repo (START).
- **0.2 The hole.** The quick lane picks a test by what it imports or reads by name (`scripts/quick-lane.mjs:20-21`, `scripts/import-graph.mjs`). `scripts/tai-native/supervisor.mjs:251` starts `fixture-broker.mjs` as a separate process from a computed path, so a changed stand-in never selected `tests/live-session/tai-native-broker.ts`. That file then failed v6.8.8.8's grid on 12-14 (run 49315145205). Fix at the cause: a repo file that a script starts as a process is an input of that script. Test: a change to `scripts/tai-native/fixture-senses.mjs` selects `tests/live-session/tai-native-broker.ts`.
- **0.3 The sweep.** A sub-agent lists every `spawn`, `fork` and `execFile` in `scripts/` and `src/` whose target is a repo file, and confirms the lane now reaches each one. The list goes in `GATE_S1.md`.
- **0.4 Commands Ty is given are tested.** A test reads every `npm run probe` line in the current `RESUME.md` and fails when a `--stage` or `--only` name is missing from `scripts/probe/probe-list.json`.

## GATE A: one profile for the model on this Mac (push)

Cause: the model is written into three files. `scripts/locai-qwen-worker.py:36` (`MODEL`), `:37` and `:39` (context and output limits), `:115-116` (one exact shape: `qwen3_5`, 32 layers, 2560 wide, 4 bits, group 64). `scripts/locai-qwen-service.mjs:25`. `src/utils/tai/qwenResponder.ts:37` and `:69-74`.

- **A1** One JSON file, `scripts/local-models.json`, read by the worker, the service and the page. The page imports it the way it imports `scripts/probe/replay-script.json`. No second copy in another language.
- **A2** Fields per profile: key, id, label, model folder, Python environment, runtime and its version, the `config.json` values it must match, context tokens, output limit, thinking on or off, pictures yes or no, memory needed in GB, sampling defaults, and a tool-parser override that is empty when the runtime infers it.
- **A3** The worker checks a model against its profile and builds its identity from it. An error names the profile. The prefix-cache features stay probed at load (`probe_features`, `:517`): a model whose probe fails runs without that feature, as today.
- **A4** The service takes the folder, the environment and the id from the profile. For this profile they are his existing `~/locai-qwen/model` and `~/locai-qwen/.venv`. Nothing on his Mac moves.
- **A5** The page accepts an identity that equals a profile (id, runtime, version, context) with a config hash of today's form.
- **A6** One profile at the end: `mlx-community/Qwen3.5-4B-MLX-4bit`, mlx-vlm 0.7.8, 16,384 tokens, 768 output, and today's shape values.
- **Tests:** the real profile equals today's constants. A second made-up profile loads through the stand-in runtime with no code edit. An identity that matches no profile is refused.

## GATE B: the worker takes her tools (push)

Cause: `locai-qwen-worker.py:213` refuses anything but role and text. `:438` and `:597` render without tools. `:311-354` (`VisibleText`) hides tool markup from a fixed tag list and throws the call away. `locai-qwen-service.mjs:371` forwards a fixed set of fields.

- **B1 Requests.** `validate_request` (`:255`) and `validate_prime` (`:240`) accept an optional `tools` list: at most 24, each in OpenAI's function form, 32,000 characters together. Messages may be the three shapes of `DeepMessage` (`src/utils/tai/turn/deepHistory.ts:19-24`): text, an assistant message with `tool_calls`, a `tool` result with `tool_call_id`. A request with no `tools` is checked exactly as today.
- **B2 Rendering.** `prompt()` (`:438`) and `prime_plan` (`:597`) pass `tools=` to `self.template`. `fit_messages` counts the tools in the budget. The same tools give the same prefix, so a prime with tools is reused by the next turn with those tools.
- **B3 The parser comes from the runtime.** At load the runtime asks `mlx_vlm.tools` for the parser of this model's template, or uses the profile's override. The worker reports `features.tools` as on or off, with the parser's name and a reason. With no parser, a request that carries tools is refused with code `tools-unsupported`. It is never answered as if the tools were not there.
- **B4 The call is caught.** What is hidden from her voice is whatever lies between the loaded parser's `tool_call_start` and `tool_call_end`, plus thinking as today. The hidden text is kept (up to 8,000 characters) and parsed with the runtime's `process_tool_calls` when the span closes or the reply ends. Each call goes out at once as `{"type":"tool","id","name","arguments"}`, with `arguments` a JSON string of at most 4,000 characters. That is the frame `qwenResponder.ts:576-578` reads.
- **B5 Markers that are special tokens.** Qwen's markers are ordinary text. Another model's may be special tokens, which `skip_special_tokens=True` (`:482`) removes before the parser sees them. When tools are offered, keep them in the stream and let `VisibleText` drop control tokens from speech as it does today (`:347`). Prove it with the stand-in for all three marker pairs: `<tool_call>` and `</tool_call>`, `<|tool_call>` and `<tool_call|>`, `<|tool_call_start|>` and `<|tool_call_end|>`.
- **B6 Bad calls.** A call that names a tool the request did not offer is dropped and counted. A span that does not parse is counted. Neither is ever spoken. Metrics gain `toolCalls`, `toolDropped`, `toolUnparsed` and `toolParser`.
- **B7 The service** forwards `tools` on `/tai/local/generate` and `/tai/local/prime` (`:305`). A prime is "remembered" only for the same messages and the same tools.
- **B8 The stand-in.** `tests/support/qwen-worker-prefill-fixture.py` gains a scripted tool module with the runtime's interface (`tool_call_start`, `tool_call_end`, `parse_tool_call`), so the seam is tested without mlx. The real parser is proven on his Mac at the PAUSE.
- **Tests:** at the worker's seam, by spawning Python as the other Qwen stand-in tests do. A call in each of the three forms. A call split across stream chunks. A dropped call. An unparsed span. Tool markup never in a `text` frame. A request without tools identical to today's.

## GATE C: a local model is a seat like the other two (push)

Cause: `src/utils/tai/router/intents.ts:213-229` knows `pcc` and `paid` only. `src/utils/tai/host.ts:99` returns "not ready" for any Deep brain setting but the private cloud. `src/utils/tai/brains/deepSeat.ts:312-322` (`askQwen`) asks with no tools. `src/utils/tai/qwenResponder.ts:448` hands tools to the private cloud only.

- **C1 The tables.** `DeepSeatBrain` gains `local`. Its three values keep today's behaviour: tools off, arrangement `split`, list `short`. `deepSeatNow()` returns `local` when no paid model is chosen and his Deep brain setting is Qwen. His stored setting value `qwen` does not change in this session.
- **C2 One switch.** "Qwen uses her tools (trial)", off by default, under the Deep brain selector's Qwen (`deepSeat.ts:81`, `src/components/TaiModelSettings.tsx`). One line under it says what it does. On: `local` reads tools on, `deep-first`, the short list.
- **C3 Ready.** `deepFirstReadyOf` (`host.ts:95-102`) is true for the local seat when the switch is on and the worker is ready or can be started. A cloud block never applies to a model on this Mac.
- **C4 One path for all three brains.** The block that asks a brain with tools and then runs what it called exists for the paid brain (`deepSeat.ts:335-343`) and the private cloud (`:601-619`). Make it one function and use it for the local seat too, with `seat: d.qwen`. No third copy.
- **C5 The page's request.** A local turn carries `turnTools` when the seat has them (`qwenResponder.ts:448`): the offered names in the history (`:451`), the rule line (`:454`) and `tools` in the body (`:522`). The prime (`:210`) sends the tools the next turn will send.
- **C6 LocAI's checks are the same.** A call from Qwen runs through `runDeepTool` (`src/utils/tai/turn/deepTools.ts`) with the same consent cards, never-touch list, and send and delete cards as a call from the private cloud. The route says `deepBrain: 'qwen'` and carries `deepTool` as the private cloud's does. The stage shows Qwen.
- **Tests:** at the engine's seam with the stand-in worker, mirroring v6.8.8.8 session 3's private-cloud tool tests: `look_up`, `read_calendar`, `calculate`, `on_this_mac` (open an app; type text, which shows its consent card). A tool failure falls back to her words. With the switch off, the request body and prompt equal `main`'s.

## GATE D: the measure (push)

Cause: `scripts/probe/probes/replay-readers-lib.mjs:335-341` (`runQwen`) only reports why it did not run. `src/utils/tai/telemetry/replay.ts:67-71` (`replaySeat`) knows the private cloud and a paid model only.

- **D1 `replay-qwen` runs.** It asks Qwen the way `runPccTools` (`:286`) asks the private cloud: the lists `short-mac` and `mac-history`, the same judge (`readerMetrics`, prefix `qwen`), through `/tai/local/generate` with tools. It loads Qwen when it is not loaded and leaves it as it found it. It makes no private-cloud call, so `withCalls` becomes false and its title in `probe-list.json` is rewritten.
- **D2 Its receipt, numbers only:** cases, right, the miss mask, median time, median first text, median tokens a second, median cached prompt tokens and how many asks had none, `toolUnparsed`, `toolDropped`, MLX peak and active memory, and the Mac's free memory and pressure before the load and after the run (the reading `insights-hardware-sample` takes). Codes: `QWEN_NOT_INSTALLED`, `QWEN_TOOLS_UNSUPPORTED` with the parser's reason, else VALID. Missed acts are printed as the private cloud's are ("a3 said look_up, wants answer").
- **D3 The Conversation replay runs under Qwen.** `replaySeat()` returns the local seat when his Deep brain is Qwen and no paid model is chosen. It offers "As she is" and "Deep brain first, short list". The run line names Qwen. The planned-calls line says 0 private-cloud calls. The export and the receipt carry the fields the private cloud's run carries.
- **Tests:** a replay under the local seat never calls a `/tai/pcc/` route. The stand-in gives `replay-qwen` a score. The Qwen row mounted.

## GATE E: the on-device read gets a real limit (push)

Cause: `src/utils/tai/router/commandRead.ts:515` waits 20,000 ms for the reader, after up to 15,000 ms to open (`:510`). On 12-14 one plain question sat in the read for 21,496 ms and her first sound came at 27.7 s.

- **E1** The whole read, open and respond together, is bounded at 6,000 ms, as a named constant with its source: in Ty's answers file of 12-14 (222 reads) the longest read took 5,042 ms and the last call arrived by 3,352 ms.
- **E2** At the limit, calls already received are used, as `:521` does on an error today. With none, the turn goes on as it does today when the read fails. The turn's record says `readBound: true`, and the night's count includes it.
- **E3 Before the push,** re-read `scripts/probe/fixtures/command-read-28c70b47.jsonl` through the new code (`scripts/probe/probes/replay-commands-lib.mjs`, `rereadAnswers`). The results must be unchanged: first set 46 of 60, held set 50 of 60, false starts 0 and 2, one wrong action (c07). A test asserts no record in that file is over the limit.
- Nothing else in the read changes.

## GATE V: her voice, two fixes (push)

Cause of the screech of 12-12: one sentence ran 8.8 s where its twin ran 3.2 s. Pocket TTS 4.0.1 stops a sentence that never reaches end-of-speech only at `tokens / 3 per second + 2 s` (`pocket_tts/models/tts_model.py:84-85`, `:1056`) and only logs a warning (`:910-914`). LocAI's worker sends every chunk and bounds nothing (`scripts/locai-pocket-worker.py:248-268`). `src/utils/tai/speakable.ts` leaves quote marks around a name in what is spoken.

- **V1 The length guard, in the Pocket worker only.** A sentence's audio is bounded at `2.0 s + characters / 11 per second`. Source: 93 replies Ty heard between 12-11 and 12-14. All 92 normal ones pass with 22% to spare measured on whole replies, and the screech reply is over. At the bound the worker stops generation (pass a `threading.Event` as `stop=` to `generate_audio_stream`, `tts_model.py:650-657`; check the signature at load and fall back to today's chunk check), ends the audio with a 30 ms fade, and writes `lengthGuard: true` on its metrics line.
- **V2** The count of guarded sentences appears on the voice calibration report beside the worker's other numbers.
- **V3 Quote marks.** `speakable()` leaves double quote marks (straight and curly) out of what is spoken. Apostrophes stay. The map stays monotonic, so `heardAsWritten` is unchanged.
- **Not touched:** LocAI Voice (Swift), echo, barge-in, turn-ending, any tunable. If a row seems to need them, stop.
- **Tests:** the scripted Pocket stand-in runs past the bound and is cut, with the metric set. A normal sentence is not cut. Quote marks around a name are not in the spoken text, and the map tests still pass.

## PAUSE: one stop for Ty

Write `RESUME.md` for him in plain words, with exact clicks. Every step states its minutes, private-cloud calls and dollars. No Swift changed, so say at the top that macOS will not ask him to allow anything. Say that no check-up is needed. The steps, about 20 minutes, 0 private-cloud calls, $0:

1. Pull and restart LocAI, with the exact commands (2 min).
2. `npm run probe -- --stage replay-1 --only replay-qwen --sha $(git rev-parse HEAD)` (about 5 min). The receipt posts itself to issue #101.
3. In LocAI: Deep brain to Qwen, the new switch on. Insights › Conversation replay › "Deep brain first, short list" › Run (about 10 min). Then its Export.
4. Three sentences to her, typed or spoken (3 min): "What's on my calendar tomorrow?", "What is 18 percent of 240?", "Type milk and eggs in Notes." Approve the typing card. Then export the conversation.
5. Attach the two exports to the planner.

Before you write the PAUSE: a sub-agent runs the whole manifest (`node scripts/run-suites.mjs --release current --full --no-cache`) in the background from Gate C on, and its result is in `GATE_S1.md`.

The session's bar: `replay-qwen` VALID with a score. The Conversation replay under Qwen with 0 private-cloud calls. One live turn where Qwen calls a tool and LocAI runs it. Cached prompt tokens above zero on a second turn. Only a safety fault stops the close. Any other miss is carried with its cause.

## NOT IN THIS SESSION

- Any model download. Liquid, Gemma or the 9B. A second runtime.
- Renaming the selector or his stored setting. The teacher. The check-up's buttons.
- The on-device reader's tools, wording or yes or no. The private cloud's or the paid brain's tables.
- Swift, LocAI Voice, the settings layout, documents, the version number, the grid, the merge.

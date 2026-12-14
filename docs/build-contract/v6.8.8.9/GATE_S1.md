# v6.8.8.9 session 1: gate report

## Gate 0

| Item | Status | Where |
|---|---|---|
| 0.1 PLAN.md and SESSION_1.md saved unchanged | DONE | `docs/build-contract/v6.8.8.9/PLAN.md`, `docs/build-contract/v6.8.8.9/SESSION_1.md` (commit d862b3be) |
| 0.2 A file a script starts as a process is an input of that script | DONE | see below |
| 0.3 The sweep of spawn, fork and execFile targets | DONE | table below |
| 0.4 Commands Ty is given are tested | DONE | see below |
| 0.5 The stale test carried from v6.8.8.8 (planner's addendum of 12-14, Ty's ruling) | DONE | `tests/live-session/tai-native-broker.ts:31` expected the stand-in Senses manifest to end at 'apps', 'media'; since session 9 (241ae15e) `scripts/tai-native/fixture-senses.mjs` also declares hands and handsExecutor; it was the one file that failed v6.8.8.8's grid on 12-14 (run 49315145205, 832 of 833). Fixed by adding the two ids. Run in a clean checkout of HEAD (f0eebfa8) with only this edit, because other in-progress work was not yet registered: `node scripts/run-suites.mjs --release current --only tests/live-session/tai-native-broker.ts --no-cache` gave 7 PASS, 0 FAIL in suite live-session (all v685.m1 assertions passed, $0); the run's trailing line was `Bench suites: NATIVE PREFLIGHT FAILED bargein, ambient, voice-input, shortcuts, screen-geometry, scribe, playback, apple-tools (blocking)`, which is the Linux container lacking the native Mac bench and is not part of this test |
| 0.6 PLAN.md replaced by Ty's amended plan | DONE | unchanged (paid brains in Check-up, Health, Activity and Today move to session 2; the desktop bridge is v6.8.8.10 or sooner; no mock-up for the document card). Session 1's gates do not change |

### 0.2 Cause and fix

Cause: the quick lane picked a test only by what it imports or reads by name. `scripts/tai-native/supervisor.mjs:251` starts `fixture-broker.mjs` from a computed path, so the graph had no edge from a stand-in to the test, and a change to it selected nothing.

Fix (commit d862b3be):

- `scripts/import-graph.mjs:74` `spawnTargets` finds the repo files a source starts as a process (direct, joined from literal parts, or through a constant of the same file). `buildGraph` stores them as `graph.spawns` (`:143-144`).
- `scripts/import-graph.mjs:163` `processInputs`: the files of every process a test, or a file it imports, starts, with each process's own imports. `transitiveInputs` (`:173`) now follows process starts too.
- `scripts/quick-lane.mjs:249` `planQuickLane` builds `started` per test; `:295` picks the test with "starts a process that reaches <file>". This is not counted as direct coverage, so E2 still applies (more tests, never fewer).

Proof: the five Gate 0 tests at the end of `scripts/quick-lane.test.mjs` (`:499-545`; the first is on the real repo). A change to `scripts/tai-native/fixture-senses.mjs` now selects `tests/live-session/tai-native-broker.ts`.

### 0.3 The sweep

Detector as improved after the first raw table (`/tmp/claude-0/s/159086436105/scratchpad/sweep-0.3.md`): nearest constant definition before the call, destructured constants, a joined folder constant, a local wrapper function read at its call sites. "graph" is `buildGraph(root).spawns` at d862b3be. "lane" is whether `processInputs` or `transitiveInputs` of any test from `executableTests(await loadSuites())` plus `scriptTests()` (1015 tests) reaches the target.

54 rows (one per call and target): graph yes 35, no 19; lane yes 49, no 5.

| caller file:line | target | graph | lane |
|---|---|---|---|
| scripts/boot-check.mjs:48 | scripts/with-app-env.mjs | yes | yes |
| scripts/hub-entry-measure.mjs:55 | scripts/with-app-env.mjs | yes | yes |
| scripts/quick-lane.mjs:601 | scripts/check-no-artifacts.mjs | yes | yes |
| scripts/quick-lane.mjs:612 | scripts/boot-check.mjs | yes | yes |
| scripts/quick-lane.mjs:468 | scripts/quick-lane.mjs | no | yes |
| scripts/quick-lane.mjs:403 | scripts/quick-lane.test.mjs | no | no |
| scripts/locai-local-services.mjs:115 | scripts/locai-governor-worker.py | yes | yes |
| scripts/locai-qwen-service.mjs:174 | scripts/locai-qwen-worker.py | yes | yes |
| scripts/locai-pocket-service.mjs:199 | scripts/locai-pocket-worker.py | yes | yes |
| scripts/locai-tai-services.mjs:427 | scripts/tai-speech/build.sh | yes | yes |
| scripts/locai-tai-services.mjs:1093 | scripts/tai-speech/fixture-helper.mjs | yes | yes |
| scripts/tai-native/supervisor.mjs:251 | scripts/tai-native/fixture-broker.mjs | yes | yes |
| scripts/tai-native/fixture-senses.mjs:1200 | scripts/tai-native/fixture-shortcuts.mjs | yes | yes |
| scripts/tai-native/fixture-senses.mjs:1257 | scripts/tai-native/fixture-shortcuts.mjs | yes | yes |
| scripts/tai-native/shortcuts-sim.mjs:43 | scripts/tai-native/fixture-shortcuts.mjs | no | yes |
| scripts/run-bundled-test.mjs:104 | scripts/test-rusage-hook.mjs | yes | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/bargein-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/ambient-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/voice-input-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/shortcuts-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/screen-geometry-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/scribe-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/playback-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/apple-tools-sim.mjs | no | yes |
| scripts/dev-local.mjs:1028 | scripts/bench-run.mjs | yes | yes |
| scripts/build-local.mjs:7 | scripts/check-version.mjs | yes | no |
| scripts/build-local.mjs:7 | scripts/with-app-env.mjs | yes | yes |
| src/utils/bench/runner.ts:34 | scripts/check-version.mjs | no | no |
| src/utils/bench/runner.ts:34 | scripts/run-suites.mjs | no | yes |
| scripts/probe/probes/ci-lib.mjs:12 | scripts/quick-lane.mjs | no | yes |
| scripts/probe/probes/ci-quick-lane.mjs:102 | scripts/quick-lane.mjs | yes | yes |
| scripts/probe/probes/ci-focus.mjs:36 | scripts/quick-lane.mjs | no | yes |
| scripts/probe/probes/ci-preflight.mjs:27 | scripts/preflight.mjs | yes | yes |
| scripts/probe/probes/ci-browser.mjs:74 | scripts/hub-ownership-browser.test.mjs | yes | yes |
| scripts/probe/probes/ci-browser.mjs:85 | scripts/hub-entry-measure.mjs | yes | yes |
| scripts/heal/codeMap.mjs:293 | scripts/run-bundled-test.mjs | no | yes |
| scripts/hub/plan-check.mjs:60 | scripts/hub/planCheckEntry.ts | no | no |
| scripts/modernization-preflight.test.mjs:58 | scripts/run-suites.mjs | yes | yes |
| scripts/with-app-env.test.mjs:77 | scripts/with-app-env.mjs | yes | yes |
| scripts/with-app-env.test.mjs:94 | scripts/with-app-env.mjs | yes | yes |
| scripts/with-app-env.test.mjs:115 | scripts/with-app-env.mjs | yes | yes |
| scripts/preflight-skip.test.mjs:59 | scripts/preflight.mjs | yes | yes |
| scripts/preflight-skip.test.mjs:145 | scripts/preflight.mjs | yes | yes |
| scripts/brand-check.test.mjs:233 | scripts/brand-check.mjs | yes | yes |
| scripts/hub/plan-check.test.mjs:22 | scripts/hub/plan-check.mjs | yes | yes |
| scripts/bench-candidate.test.mjs:24 | scripts/bench-run.mjs | yes | yes |
| scripts/bench-candidate.test.mjs:44 | scripts/bench-run.mjs | yes | yes |
| scripts/check-no-artifacts.test.mjs:52 | scripts/check-no-artifacts.mjs | yes | yes |
| scripts/write-atomic.test.mjs:130 | scripts/write-atomic.mjs | yes | yes |
| scripts/write-atomic.test.mjs:141 | scripts/write-atomic.mjs | yes | yes |
| scripts/write-atomic.test.mjs:157 | scripts/write-atomic.mjs | yes | yes |
| scripts/write-atomic.test.mjs:173 | scripts/write-atomic.mjs | yes | yes |
| scripts/check-auth-invariant.test.mjs:109 | scripts/check-auth-invariant.mjs | no | yes |
| scripts/heal/codeMap.test.mjs:82 | scripts/heal/remote-verify/verify.mjs | no | no |

Rows still "no" (20 rows):

(a) Not reachable statically (graph "no", lane reached some other way unless noted):

- `scripts/quick-lane.mjs:468` -> `scripts/quick-lane.mjs`: the lane starts itself with a variable `self`.
- `scripts/quick-lane.mjs:403` -> `scripts/quick-lane.test.mjs`: the file is the lane's own loop variable `f` (lane also "no", see b).
- `scripts/tai-native/shortcuts-sim.mjs:43` -> `fixture-shortcuts.mjs`: the sim runs a temp copy of the file (`fake`).
- `scripts/preflight.mjs:145` -> the eight `scripts/tai-native/*-sim.mjs` (bargein, ambient, voice-input, shortcuts, screen-geometry, scribe, playback, apple-tools): the path is built at run time into code run with `-e`.
- `src/utils/bench/runner.ts:34` -> `scripts/check-version.mjs`, `scripts/run-suites.mjs`: the command is a parameter set in `src/utils/bench/report.ts`.
- `scripts/probe/probes/ci-lib.mjs:12`, `scripts/probe/probes/ci-focus.mjs:36` -> `scripts/quick-lane.mjs`: the script is a parameter from another file (`runCommand`); `ci-focus` passes it through that wrapper.
- `scripts/heal/codeMap.mjs:293` -> `scripts/run-bundled-test.mjs`: the command is a default parameter built into `-e` code.
- `scripts/hub/plan-check.mjs:60` -> `scripts/hub/planCheckEntry.ts`: the process runs an esbuild output file, not the source (lane also "no", see b).
- `scripts/check-auth-invariant.test.mjs:109` -> `scripts/check-auth-invariant.mjs`: started through a symlink in a temp folder (it is the test's own target, lane yes).
- `scripts/heal/codeMap.test.mjs:82` -> `scripts/heal/remote-verify/verify.mjs`: a temp copy of the file (lane also "no", see b).

(b) Targets no test reaches at all (lane "no"):

- `scripts/quick-lane.test.mjs` (row at `scripts/quick-lane.mjs:403`): a test file the lane runs; no other test starts it.
- `scripts/check-version.mjs` (rows `scripts/build-local.mjs:7` and `src/utils/bench/runner.ts:34`): no test imports, names or starts it. The graph does see the `build-local.mjs` call; no test reaches `build-local.mjs`.
- `scripts/hub/planCheckEntry.ts`: only run as an esbuild bundle (a test of `scripts/hub/plan-check.mjs` runs the script, but the entry is not a static input).
- `scripts/heal/remote-verify/verify.mjs`: `scripts/heal/codeMap.test.mjs` runs a temp copy, so the repo file is not an input.

### 0.4 Probe commands

`scripts/probe/resume-commands.mjs` (`probeCommandsIn` `:9`, `probeCommandProblems` `:23`, `resumeProbeProblems` `:34`) reads every `npm run probe` line in `RESUME.md` and reports a stage or step missing from `scripts/probe/probe-list.json`. Hook: `scripts/preflight.mjs:208` in `runPreflight` adds each problem to `problems`, which become `PREFLIGHT_METADATA` (`:209`), so a wrong probe command fails every push and CI. Test: `scripts/probe/resume-commands.test.mjs`.

## Push check

Run at d862b3be in an isolated worktree with `node --test <file>`, one run each:

| File | Result |
|---|---|
| `scripts/check-no-artifacts.test.mjs` | pass (7 of 7) |
| `scripts/modernization-preflight.test.mjs` | pass (13 of 13) |
| `scripts/preflight-skip.test.mjs` | pass (15 of 15) |
| `scripts/probe/ci-stage.test.mjs` | pass (29 of 29) |
| `scripts/probe/resume-commands.test.mjs` | pass (3 of 3) |
| `scripts/quick-lane-timings.test.mjs` | pass (4 of 4) |
| `scripts/quick-lane.test.mjs` | pass (54 of 54) |
| `scripts/heal/codeMap.test.mjs` | pass (6 of 6) |
| `npx tsc -b` | pass |
| `node scripts/preflight.mjs` | pass (`PREFLIGHT_METADATA_PASS`) |

## Pushes

Line numbers are from the tip `150f1353`.

| Push | What | CI |
|---|---|---|
| `b4953653` | Gate 0 | run 49333417856 green: quick lane PASS 40/40, receipt VALID |
| `dc390e3b` | Gates A and B together (they share `scripts/locai-qwen-worker.py`) | run 49338015412 red on one file: `tests/live-session/v6861-minutes-pipeline.ts`, `v6861.c.final_pass_within_worker_limit`, which read `MAX_OUTPUT_TOKENS` from the worker's source. Fixed in `150f1353` by reading the profile (rule 19) |
| `d4884ec2` | Gate C | `[skip ci]` |
| `f2dff4bc`, `2e39a5a1`, `8dd5e6f9`, `4e48b541`, `6dd762cd`, `f009f6bf` | Gates D, E and V and the rule 19 rewrites, saved as they went | `[skip ci]`. The stop hook asked for everything to be saved before the push checks were done |
| `150f1353` | Gates C, D, E and V (the CI-running push; also the `v6888-s6-gate-g.ts` rewrite) | run 49343206687 failed on one file, `tests/live-session/v6889-s1-gate-v.ts` (`v6889.s1.v1.runaway_sentence_cut_with_stop`: cut at the bound, within one chunk (0 vs 135272); 3 proofs): the CI Mac's python3 has no numpy and `scripts/locai-pocket-worker.py` `to_pcm16` returned nothing without it, silently. Everything else in that run passed: 361 files, 360 passed, receipt VALID 9 pass 1 fail, Swift tests 23/23, model integration 8/8. The carried file `v6861-minutes-pipeline` passed. Fixed in `6e30992b` |
| `6e30992b` | V fix (CI): `to_pcm16` converts in plain Python without numpy | push check green: gate-v 7/7, `v6865-keep-ready`, `v6866-pocket-warmup` 4/4, `v6864-pocket-voice` 6/6, `scripts/tai-native/hands-r3.test.mjs` 3/3, and gate-v 7/7 again under a python3 with numpy hidden; tsc and preflight clean. The next CI run is the one on the push that carries this report |

## Gate A: one profile for the model on this Mac

| Item | Status | Where |
|---|---|---|
| A1 One JSON file read by the worker, the service and the page | DONE | `scripts/local-models.json`. Worker: `scripts/locai-qwen-worker.py` `load_profiles` (`:45`), `PROFILE`, `MODEL`, `CONTEXT_TOKENS`, `MAX_OUTPUT_TOKENS`, `THINKING` and the sampling defaults (`:51-95`). Service: `scripts/locai-qwen-service.mjs:20` (import), `localModelProfile` (`:30`). Page: `src/utils/tai/localModels.ts:5` imports the file the way `replay-script.json` is imported; `LOCAL_MODEL_PROFILES`, `DEFAULT_LOCAL_MODEL` (`:14-15`). No second copy |
| A2 The fields per profile | DONE | `scripts/local-models.json`: key, id, label, modelFolder, python, runtime, runtimeVersion, config (the `config.json` values), contextTokens, maxOutputTokens, thinking, pictures, memoryGb, sampling, toolParser (empty: the runtime infers it). The type is `LocalModelProfile` in `localModels.ts:7-11` |
| A3 The worker checks a model against its profile and builds its identity from it | DONE | `validate_config` (`:146`, a mismatch raises `model-incompatible` naming the profile through `profile_named` `:132`; an unknown key raises `profile-unknown`), `profile_identity` (`:167`). `probe_features` (`:794`) is unchanged: a model whose probe fails runs without that feature |
| A4 The service takes folder, environment and id from the profile | DONE | `scripts/locai-qwen-service.mjs:48-51` (profile key from `LOCAI_LOCAL_MODEL`, Python, model folder), `:164-166` (status), `:177` (an unknown key starts nothing and says so), `:186` (passes `LOCAI_LOCAL_MODEL` to the worker). For this profile the folder and environment are `~/locai-qwen/model` and `~/locai-qwen/.venv/bin/python`; nothing on his Mac moves |
| A5 The page accepts an identity that equals a profile | DONE | `src/utils/tai/localModels.ts` `profileOfIdentity` (id, runtime, version, context, a config hash of today's form, not a fixture); `src/utils/tai/qwenResponder.ts:37,40,74` use it; `src/utils/tai/context/budget.ts:30` (`QWEN_CONTEXT_TOKENS` from the profile); `src/components/QwenReadinessCard.tsx:3,30` |
| A6 One profile at the end | DONE | `scripts/local-models.json`: `qwen3.5-4b`, `mlx-community/Qwen3.5-4B-MLX-4bit`, mlx-vlm 0.7.8, 16,384 tokens, 768 output, `qwen3_5`, 32 layers, 2560 wide, 4 bits, group 64 |

Tests of Gate A:

| File | What it proves | Pass |
|---|---|---|
| `tests/live-session/v6889-s1-gate-a.ts` | `real_profile_equals_todays_constants` (the worker's, the service's and the page's constants equal the old literals); `config_is_checked_against_the_profile`; `a_made_up_profile_loads_with_no_code_edit` (a copied worker beside a made-up profile file, stand-in runtime, real HTTP server); `service_refuses_an_unknown_key_and_passes_the_known_one`; `page_accepts_only_an_identity_that_equals_a_profile` | 5 of 5 |

## Gate B: the worker takes her tools

| Item | Status | Where |
|---|---|---|
| B1 Requests | DONE | `scripts/locai-qwen-worker.py` `validate_tools` (`:260`: at most `TOOLS_MAX` 24, OpenAI function form, `TOOLS_MAX_CHARS` 32,000), `check_messages` (`:313`: text, an assistant message with `tool_calls`, a `tool` result with `tool_call_id`; at most 8 calls per message), `validate_prime` (`:352`), `validate_request` (`:367`). A request with no `tools` is checked as before |
| B2 Rendering | DONE | `MlxRuntime.prompt` (`:699`) and `prime_plan` (`:864`) pass `tools=` to the template; `fit_messages` (`:391`) counts them and drops a tool result with its turn; the same tools give the same prefix |
| B3 The parser comes from the runtime | DONE | `load_tool_parser` (`:641`) asks `mlx_vlm.tools` for the parser of the model's template, or uses the profile's `toolParser`; `features.tools` carries enabled, parser name and reason (`:696`). With no parser a request that carries tools is refused with `tools-unsupported` (`:727`, `:911`, `:1036`, `:1134`). The parser is the one in mlx-vlm 0.7.8's own registry, read from its wheel (`mlx_vlm/tools/registry.py`, `extractor.py`; `json_tools`, `qwen3_coder`, `gemma4`, `pythonic` and others share `tool_call_start`, `tool_call_end`, `parse_tool_call`). The real parser on Ty's Mac is proven at the PAUSE, not here |
| B4 The call is caught | DONE | `VisibleText` (`:424`) hides what lies between the loaded parser's `tool_call_start` and `tool_call_end`, and thinking as before; `ToolCatcher` (`:530`) keeps the hidden span (up to `TOOL_SPAN_MAX` 8,000), parses it with the runtime's `process_tool_calls` when the span closes or the reply ends, and each call goes out at once as `{"type":"tool","id","name","arguments"}` (arguments a JSON string of at most `TOOL_ARGS_MAX` 4,000). `qwenResponder.ts:585-587` reads that frame |
| B5 Markers that are special tokens | DONE | `MlxRuntime.generate` (`:720`) passes `skip_special_tokens=not tools` (`:753`); `special_tokens` (`:658`) lists them and `VisibleText` drops them from speech. Proven with the stand-in for all three pairs: `<tool_call>`/`</tool_call>`, `<|tool_call>`/`<tool_call|>`, `<|tool_call_start|>`/`<|tool_call_end|>` |
| B6 Bad calls | DONE | `ToolCatcher._calls` (`:553`): a call naming a tool the request did not offer is dropped and counted; a span that does not parse is counted; neither is spoken. `ToolCatcher.metrics` (`:583`): `toolCalls`, `toolDropped`, `toolUnparsed`, `toolParser` |
| B7 The service forwards tools | DONE | `scripts/locai-qwen-service.mjs:331` (`/prime` with `tools`), `:385` (`/generate` with `tools`). The worker remembers a prime by hash of the messages and the tools (`scripts/locai-qwen-worker.py:1139`) |
| B8 The stand-in | DONE, with a difference | A new file, `tests/support/qwen-worker-tools-fixture.py`, wraps `qwen-worker-prefill-fixture.py` (every behaviour kept) and adds the scripted tool module with the runtime's interface; the prefill fixture itself was not edited. Marker form chosen by `LOCAI_FIXTURE_TOOL_FORM` (`qwen`, `gemma`, `pythonic`); a model path with "notools" stands for a runtime with no parser. The worker's real `ToolCatcher` runs over its scripted streams |

Tests of Gate B:

| File | What it proves | Pass |
|---|---|---|
| `tests/live-session/v6889-s1-gate-b.ts` | a call in each of the three marker forms is one `tool` frame; a call split across chunks comes out whole; two calls in order; a call to a tool not offered is dropped and counted; an unparsed span is counted and never spoken; special tokens and thinking never spoken; a reply that is only a call is not empty; tools without a parser are refused, not ignored; tool messages need tools and tools are bounded; a request without tools is answered as before; a prime is remembered for the same messages and tools; `VisibleText` as before and `fit_messages` drops a tool result with its turn | 12 of 12 |
| `tests/support/qwen-worker-tools-fixture.py` | the stand-in the tests above spawn (not a test) | none |

## Gate C: a local model is a seat like the other two

| Item | Status | Where |
|---|---|---|
| C1 The tables | DONE | `src/utils/tai/router/intents.ts`: `DeepSeatBrain` and `DEEP_SEAT_BRAINS` (`:217-218`) gain `local`; `LIVE_DEEP_TOOLS` local false (`:225`), `LIVE_TURN_ARRANGEMENT` local `split` (`:233`), `LIVE_DEEP_TOOL_LIST` local `short` (`:237`); `deepSeatNow` (`:246`) returns `local` when no paid model is chosen and his Deep brain setting is Qwen. His stored value `qwen` is unchanged (`brains/deepSeat.ts:79` registers the reader) |
| C2 One switch | DONE | `src/utils/tai/brains/localSeat.ts` (`QWEN_TOOLS_KEY`, `QWEN_TOOLS_LABEL` "Qwen uses her tools (trial)", `QWEN_TOOLS_LINE`, `qwenToolsOn`, `setQwenTools`; off unless a saved "on"); `src/components/TaiModelSettings.tsx` `QwenToolsSwitch` (`:140`, shown at `:134` only while Qwen is chosen); `intents.ts` `LOCAL_TRIAL` (`:239`), `turnArrangement` (`:255`), `deepToolsOn` (`:256`): on, `local` reads tools on, `deep-first`, the short list |
| C3 Ready | DONE | `src/utils/tai/host.ts` `deepFirstReadyOf` (`:98-101`): for the local seat, true when the switch is on and the worker is ready or can be started, before and apart from the cloud block; `localSeatReadyOf` and `readLocalSeatStatus` in `localSeat.ts`; the host reads them at `host.ts:168-171` |
| C4 One path for all three brains | DONE | `src/utils/tai/brains/deepSeat.ts` `toolsOffer` (`:318`) and `runWhatItCalled` (`:320`), used by the local seat (`:346`, `seat: d.qwen`), the paid brain (`:372`) and the private cloud (`:636`). No third copy |
| C5 The page's request | DONE | `src/utils/tai/qwenResponder.ts`: `turnTools` (`:454`), the offered names in the history (`:460`), the rule line (`:463`), `tools` in the body (`:531`), the prime sends the tools the next turn will (`primeTools` `:457`, the prime call `:214`). Qwen gets tools only when it holds the seat by his Deep brain setting (`deepSeat.ts` `askQwen`, `withTools` `:341`), not as the private cloud's understudy, not on an image turn, not on a turn LocAI already read something for |
| C6 LocAI's checks are the same | DONE | a call from Qwen goes through `runDeepTool` (`src/utils/tai/turn/deepTools.ts`) with the same consent cards, never-touch list and send and delete cards. The route says `deepBrain: 'qwen'` (`deepSeat.ts` `askQwen`) and carries `deepTool` as the private cloud's does (tested). The stage reads the route as before; there is no separate test of the stage |

A defect found by the test writer and fixed before the push: a tool-less second request reset the prime's tools. `turn/deepTools.ts:82` now marks its follow-up `afterTool` (`responder.ts:113`) and `qwenResponder.ts:457` keeps the first ask's tools for the warm read. Pinned in `v6889-s1-gate-c.ts`.

Tests of Gate C:

| File | What it proves | Pass |
|---|---|---|
| `tests/live-session/v6889-s1-gate-c.ts` | with the switch on and Qwen chosen the worker's body carries the short list and the rule line; `look_up`, `read_calendar`, `calculate` and `on_this_mac` (open an app; type text with its consent card, typed only on his yes) frames run through `runDeepTool` with Qwen as the seat, the answer a second request with no tools; a tool that fails leaves her words or Qwen answers again; a call to a tool not hers is not run; with the switch off the body and prompt equal a request with no turn tools, and the warm read has none; the switch reads only a saved "on"; Qwen as the private cloud's understudy never gets tools even with the switch on; an image turn and a turn that carries a read get none; the warm read after a tool turn keeps the first ask's tools (the defect above); `deepSeatNow` by setting; `deepFirstReadyOf` truth table; `localSeatReadyOf`; `readLocalSeatStatus` | 19 of 19 |
| `tests/mounted-ui/v6889-s1-gate-c-ui.tsx` | the switch shows only while Qwen is chosen; off by default with its label and line; toggling saves "on" under the key | 2 of 2 |

## Gate D: the measure

| Item | Status | Where |
|---|---|---|
| D1 `replay-qwen` runs | DONE | `scripts/probe/probes/replay-readers-lib.mjs` `runQwen` (`:378`), `qwenRead` (`:343`, through `/tai/local/generate` with tools), `QWEN_LISTS` (`:339`: `short-mac`, `mac-history`), judged by `readerMetrics` with prefixes `qwen` and `qwenMacHistory`. It loads Qwen when she is not loaded and stops her again only if the step started her. No `/tai/pcc/` call. `scripts/probe/probe-list.json`: `replay-qwen` has `withCalls` false and its title is rewritten |
| D2 Its receipt, numbers only | DONE | `qwenAskMetrics` (`:369`): median first text, median tokens a second, median cached prompt tokens, asks with none, `toolUnparsed`, `toolDropped`, MLX peak and active memory; cases, right, miss mask and median time from `readerMetrics`; the Mac's available and free memory and pressure before the load and after the run through `memoryReading` (`scripts/probe/probes/insights-hardware-sample.mjs:10`) as `before...` and `after...` fields. Codes `QWEN_NOT_INSTALLED`, `QWEN_TOOLS_UNSUPPORTED` with the parser's reason, else `VALID`. Missed acts print as the private cloud's do |
| D3 The Conversation replay runs under Qwen | DONE | `src/utils/tai/telemetry/replay.ts` `replaySeat` (`:75`) returns the local seat (named by the profile's label) when his Deep brain is Qwen and no paid model is chosen; the pills "As she is" and "Deep brain first, short list" (`REPLAY_ARRANGEMENTS` `:46-49`); `replayRunLine` (`:88`) names Qwen and says "0 private-cloud calls"; `replayPlan` (`:95`) allows it without asking the account; `replayRow` records the seat it holds (`localSeat: 1`, `:123`). D3's code is in `replay.ts`, committed with Gate C because Gate C needs it to compile |

Tests of Gate D:

| File | What it proves | Pass |
|---|---|---|
| `tests/live-session/v6889-s1-gate-d.ts` | the replay seat is the local seat named by the profile; it has exactly two pills and the short one is deep first with tools and the short list; the run line says 0 private-cloud calls and the row records the local seat; `replayPlan` allows it; a replay under the local seat never calls a `/tai/pcc/` route | 5 of 5 |
| `tests/mounted-ui/v6889-s1-gate-d-ui.tsx` | the Qwen row has two pills and the run line names Qwen and says 0 private-cloud calls; the private cloud's row keeps its three pills and a paid model takes the Qwen pills away | 2 of 2 |
| `scripts/probe/replay-qwen.test.mjs` | the list entry (no `--with-calls`); VALID with the score, her numbers, the miss mask, loaded for the step and stopped after, no `/tai/pcc/` route; already ready: neither launched nor stopped; a perfect Qwen scores all 18 and 8; `QWEN_NOT_INSTALLED`; `QWEN_TOOLS_UNSUPPORTED`; not running, not a Mac, three failures | 7 of 7 |

## Gate E: the on-device read gets a real limit

| Item | Status | Where |
|---|---|---|
| E1 The whole read bounded at 6,000 ms | DONE | `src/utils/tai/router/commandRead.ts` `COMMAND_READ_BOUND_MS = 6000` (`:482`, with its source in the comment: Ty's answers file of 12-14, 222 reads, longest 5,042 ms, last call by 3,352 ms); `askToolsBy` (`:515-550`): open and respond take what is left of the bound (`left`, taken once before the reply's clock starts), a race ends the read at the bound, and the session is closed without waiting past it |
| E2 At the limit | DONE | at the bound the calls already received are used (as an error does); with none, `askToolsBy` throws `READ_BOUND_CODE` (`:484`, `:539`) and `readWith` (`:728-731`) turns it into no command, so the turn goes on to the deep brain as it does when a read fails. `router.ts:338-343` (`readBound`), `hybridBrain.ts:574` and `sessionProtocol.ts:371` put `readBound: true` on the route's `commandFirst`; `scripts/tai-store/sleep.mjs:499-501` counts `readBound` in the night's read-score journal row |
| E3 Re-read before the push | DONE | `scripts/probe/fixtures/command-read-28c70b47.jsonl` through the new code (`rereadAnswers`): first set 46 of 60, held set 50 of 60, false starts 0 and 2, the one wrong action c07, all unchanged. No read in the file is over the bound: longest 5,042 ms by each row's own `ms`; the last call by 3,352 ms. Asserted in `scripts/probe/command-read-bound.test.mjs` |

Nothing else in the read changed. The sentence ids of the held set are named by id only in the comments of `commandRead.ts`: `scripts/probe/command-samples-held.test.mjs` already failed on `main` (two held sentences, h-c26 and h-c54, quoted whole in session 10Z's comments); fixed at the cause in `4e48b541`.

Tests of Gate E:

| File | What it proves | Pass |
|---|---|---|
| `tests/live-session/v6889-s1-gate-e.ts` | the bound is 6000 ms and its code is `read-bound`; a normal fast read is unchanged; a slow open eats into the same bound; a respond that never ends returns at the bound with the calls received and `bound: true`; with the real clock a hanging read returns within about 6.5 s; no call by the bound throws `read-bound` and `readCommand` gives no command; `readCommandsFirst` returns `readBound` only when reached; the route record carries `commandFirst.readBound` only when reached | 8 of 8 |
| `scripts/probe/command-read-bound.test.mjs` | the app's constant is 6000 and the file is of commit 28c70b47 with 222 reads; no read row is over the bound (maximum 5,042 ms by its `ms`, last call 3,352, questions 988); the re-read gives 46/60, 50/60, false starts 0 and 2, the wrong action c07 | 3 of 3 |
| `scripts/tai-store/sleep-read-bound.test.mjs` | `readBound` counts his turns since the last night whose read reached its bound, and no other; with none it is 0 and the row is still written | 2 of 2 |

## Gate V: her voice, two fixes

| Item | Status | Where |
|---|---|---|
| V1 The length guard in the Pocket worker | DONE | `scripts/locai-pocket-worker.py`: `LENGTH_GUARD_BASE_S` 2.0, `LENGTH_GUARD_CHARS_PER_S` 11.0, `LENGTH_GUARD_FADE_S` 0.03 (`:40-42`), `length_bound_samples` (`:45`), `takes_stop` (`:50`, checks the signature: Pocket 4.0.1's `generate_audio_stream` takes `stop: threading.Event`, read from its wheel; falls back to today's chunk check), `faded` (`:58`), the speaking loop (`:282-324`: passes `stop=`, at the bound fades the last 30 ms, sets the event, ends the audio, writes `lengthGuard: true` on the metrics line) |
| V2 The count on the calibration report | DONE | `scripts/locai-pocket-service.mjs` (`lengthGuard` since/sentences/guarded `:296`, counted `:401`, in `status()` `:428`); `src/utils/tai/tuning/tuningSession.ts` (`:80`, `:97`) puts `pocketWorker` on the report; `src/components/TaiTuningWorkspace.tsx:140-142` reads `/launcher/tai/pocket/status` for the export |
| V3 Quote marks | DONE | `src/utils/tai/speakable.ts` `DOUBLE_QUOTES` (`:128`), cut as single characters in `markRanges` (`:136`): straight, curly and low double quotes are not spoken; apostrophes and single quotes stay; the map stays monotonic |

Tests of Gate V:

| File | What it proves | Pass |
|---|---|---|
| `tests/live-session/v6889-s1-gate-v.ts` | a runaway sentence is cut with `stop` and without it and the metric is set; a normal sentence is not cut; the worker's constants and helpers; the service counts sentences and guarded ones; the calibration report carries `pocketWorker`; double quote marks around a name are not in the spoken text | 7 of 7 |
| V fix (CI): `to_pcm16` without numpy | CI run 49343206687 on `150f1353` failed this file (`v6889.s1.v1.runaway_sentence_cut_with_stop`, 0 vs 135272): the CI Mac's python3 has no numpy and `to_pcm16` returned nothing without it, silently. Fixed at the cause in `6e30992b` (`to_pcm16` converts in plain Python without numpy). Push check: gate-v 7/7, `v6865-keep-ready`, `v6866-pocket-warmup` 4/4, `v6864-pocket-voice` 6/6, `hands-r3` 3/3, and gate-v 7/7 under a python3 with numpy hidden | 7 of 7 |

## Rule 19: tests rewritten (each listed in `docs/TEST_DISPOSITION.md`)

| File | Proof |
|---|---|
| `tests/live-session/v684-qwen-runtime.ts` | `LOCAI_LOCAL_MODEL` is a profile key, not a path; the stand-in environment returns undefined for it |
| `tests/live-session/v6861-minutes-pipeline.ts` | `final_pass_within_worker_limit` reads the limit from the default profile in `scripts/local-models.json`, not from the `.py` |
| `tests/live-session/v6887-s2-deep-tools.ts` | `LIVE_DEEP_TOOLS` and `LIVE_TURN_ARRANGEMENT` gain `local` (false, `split`) |
| `tests/live-session/v6887-s2-replay-arrangement.ts` | `REPLAY_ARRANGEMENTS` gains the fourth pill `deep-first-short` |
| `tests/live-session/v6887-s4-measure.ts` | `DEEP_SEAT_BRAINS` and the two tables gain `local` (two places) |
| `tests/live-session/v6887-s5-gate-l.ts` | the same |
| `tests/live-session/v6888-s2-short-list.ts` | `LIVE_DEEP_TOOL_LIST` gains `local: 'short'`; `only` is an array of seats |
| `tests/live-session/v6888-s3-gate-a.ts` | the three tables; the pills per seat (`only` arrays, the fourth pill exists, offered to the local seat only) |
| `tests/live-session/v6888-s6-gate-g.ts` | `askToolsBy`: open and respond deadlines are what is left of `COMMAND_READ_BOUND_MS`; two more clock readings in the whole-session time |
| `scripts/probe/replay-readers.test.mjs` | the old `runQwen` test (QWEN_NOT_LOADED, QWEN_TAKES_NO_TOOLS) retired; the step is proved in `replay-qwen.test.mjs` |
| `scripts/probe/replay-commands.test.mjs`, `open-1.test.mjs`, `replay-2.test.mjs` | `replay-qwen` is no longer a `--with-calls` step |

Also edited in Gate 0 and the push checks: `tests/live-session/tai-native-broker.ts` (0.5, the stand-in Senses manifest gains `hands` and `handsExecutor`).

## Push checks

- Gates A and B: 72 test files, 71 pass, 1 NOT RUN (needs Swift, macOS only).
- Gate C and the D, E and V work: the checks found the pinned-test failures listed under "Rule 19" (the seat tables, the pills, `v6861-minutes-pipeline.ts`, `v6888-s6-gate-g.ts`, the three probe list tests, `replay-readers.test.mjs`) and `command-samples-held.test.mjs`. All were fixed and re-run green on the tip.
- `tests/mounted-ui/v6873-desk-tai.tsx`, `tests/mounted-ui/v6873-replicator.tsx` and `tests/hub-execution/v6875-gate9.ts` failed once inside the 800-file parallel check runs and pass alone on the tip (not repeatable here).
- The pass counts in the tables are from running each new test file on its own at the tip (`node scripts/run-suites.mjs --release current --only <file> --no-cache` for the `.ts` and `.tsx` files, `node --test` for the `.mjs` files).

## The whole manifest

`node scripts/run-suites.mjs --release current --full --no-cache` on `d4884ec2` (Gate C), in the container: 837 files, 806 passed, 31 failed: 22 Swift-only (NOT RUN: no swiftc here; the bench line `NATIVE PREFLIGHT FAILED bargein, ambient, voice-input, shortcuts, screen-geometry, scribe, playback, apple-tools (blocking)` for the same reason) and 9 real. Of the 9:

- Seven were the rule 19 pins (`v6861-minutes-pipeline`, `v6887-s2-deep-tools`, `v6887-s2-replay-arrangement`, `v6887-s4-measure`, `v6887-s5-gate-l`, `v6888-s2-short-list`, `v6888-s3-gate-a`), all rewritten and green on the tip.
- `tests/mounted-ui/gallery-radial-preview.tsx` failed because its pinned commit `94815e99` is not in this checkout's history (`git show 94815e99...:src/pages/Gallery.tsx` fatal), a container artefact.
- `tests/hub-execution/v6875-gate9.ts` crashed in the full sequential run (`TypeError: Cannot read properties of undefined (reading 'settings')` in `fullSendState` <- `jobCeilingHit` <- `runJob`) but passes alone on the tip and on main. Carried, cause not named.

A whole run on the final tip was not repeated (it takes about 33 minutes); the tip's own push checks are listed above.

## Questions for Ty (none blocking)

1. The plan was not attached to the kickoff at first. It was attached later and saved unchanged, then replaced by the amended plan of 12-14 (0.6).
2. Qwen as the private cloud's understudy never gets tools, even with the switch on. My default: tools only when Qwen holds the seat by his Deep brain setting.

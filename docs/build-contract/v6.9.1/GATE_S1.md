# v6.9.1 session 1: one spine of tools, one Capability Card, no model before hers

Kickoff: [SESSION_1](SESSION_1.md). Plan: [PLAN](PLAN.md). Branch `claude/sweet-babbage-bfjtf3`, from `main` at `9b66d5d7`. Version stays 6.9.0. **Zero Swift changed; no Mac app is rebuilt.** No provider was called; $0. Built on Linux: nothing here has been seen on Ty's Mac or iPhone.

CI: CI_LINE

## What changed, in numbers

| | Before (`9b66d5d7`) | Now |
|---|---|---|
| Tools the private cloud is offered, ordinary switches with looks | 10 tools, 8,019 characters | 8 tools, 6,625 |
| Tools the paid brain is offered, the same | 20 tools, 9,908 | 8 tools, 6,625 |
| Every switch on and a document open | 24 tools, 14,416 (the paid list); 14 tools, 12,527 (the private cloud's) | 9 tools, 9,774 |
| The rule beside the tools | 1,951 characters; 2,125 for the local model; 2,420 with every line | 464 |
| What she can do, as prose in the persona (`lc.can`) | 1,500 characters | gone; the Capability Card, 918 (1,035 with everything on) |
| The local model's kept start, system message and tools | 12,425 characters, about 3,106 tokens | 8,961, about 2,240 (28% less) |
| Models asked before the deep brain on a turn | 1 (2.4 to 5.4 s on his Mac) | 0 |

Characters are measured on the built request. Tokens are characters ÷ 4, an estimate; the worker's own count comes from his Mac (`pinnedStart.tokens`, which read 3,017 in December).

The private cloud's tools are 17% smaller on an ordinary turn and 22% smaller with everything on, not the 40% the kickoff hoped for: it was on the short list already. Against the list the kickoff measured (25 to 26 tools, about 16 KB) the cut is about 40% at the top end.

## Gate 0

| Item | State |
|---|---|
| 0.1 Archive | DONE. `archive/build-contracts-to-v6.9` pushed at `9b66d5d77157631661474ca18bb4be508045b652` before any trim. `v6.8.8.14/` and v6.9's superseded kickoffs and reports are trimmed here; 33 links rewritten |
| 0.2 (1) A warm read waits for the turn floor | DONE. `src/utils/tai/floor/turnFloor.ts` (`subscribeTurnFloorEdges`, `turnFloorTaken`), `src/utils/tai/qwenResponder.ts` (`prime`, `floorEdges`), `src/utils/tai/localTextAdapter.ts` (a typed turn holds the floor too) |
| 0.2 (1) A turn stops a warm read at once | DONE, and the cause went deeper than the kickoff said: the page did drop its request on a local turn, but **nothing told the worker**, so the GPU read on. The launcher now stops a read nobody waits for (`scripts/locai-qwen-service.mjs` `askPrime`, `stopPrime`), by a new worker route (`scripts/locai-qwen-worker.py` `/prime-yield`). The read keeps its checkpoints (every 512 tokens), so it goes on from there |
| 0.2 (2) No `prime-busy` at boot | DONE. The launcher's own read at a worker's start steps aside for the page's, or is shared when it is the same. Two different reads from two pages are still one at a time |
| 0.3 (1) `topK: null` | ALREADY DONE in v6.8.8.10 session 1 (`samplingFields` in `qwenResponder.ts`, `validate_sampling` in the worker). Checked down to mlx-vlm 0.7.8's own source (none sent means none used). New test at the runtime's call |
| 0.3 (2) Gemma's picture tokens | DONE for the gap that was left. v6.8.8.10 read the number from Gemma's `config.json`; a folder that states none still fell back to Qwen's arithmetic. Each profile now names its own (`scripts/local-models.json` `imageTokens`; Gemma at most 280) |
| 0.3 (3) Tool calls read cleanly | DONE. Both formats were run through the worker with the runtime's real parsers (mlx-vlm 0.7.8, outside the repository) and with a stand-in in the test. **One real defect found and fixed:** a call named by an action (`set_timer{…}`) was dropped as an unknown tool, and with no words beside it the turn ended `empty-response`. That is a likely cause of Gemma's empty replies on timers |

## Gate A: the spine

| Item | State |
|---|---|
| The domain tools | DONE. `src/utils/tai/turn/spine.ts` (what each action is), `src/utils/tai/turn/tools.ts` (`spineTools`): `web`, `calendar`, `reminders_timers`, `mac_hands`, `memory`, `errand`, `vision`, `files`, and `wait` |
| The same list for local, private cloud and paid | DONE. `src/utils/tai/host.ts` `toolsFor`. The short and full lists and the wordings W0 to W2 are gone |
| Switched off means not offered | DONE. `src/utils/tai/capabilities/capabilityCard.ts` `operationsOff`. A paid brain is offered what it may see |
| The same governed paths | DONE. A call is read into its operation once (`src/utils/tai/turn/deepTools.ts` `asOperation`). `commit-rules.mjs` and `actionTruth.ts` are untouched |
| Old conversations | DONE. Old tool names are still read, and given to a brain as today's tools (`src/utils/tai/hostText.ts`, `turn/spine.ts` `callFor`) |
| A missing action | ADDED. It is read from the call's details when they fit one action only, and recorded (`route.deepTool.actionRead`); otherwise nothing runs |
| `model_advice` | DONE. Still behind its own switch |

## Gate B: the Capability Card

| Item | State |
|---|---|
| Built from the declared capabilities, his switches and the brain | DONE. `capabilityCard.ts` `buildCapabilityCard` |
| 150 to 250 tokens, `\| limit:` on every line | DONE. About 230 tokens; about 259 with every switch on and a document open |
| In the kept start; nothing that changes from turn to turn | DONE. `qwenResponder.ts` `stableStart`, `host.ts` `ruleFor`. A switch changes it and it is read once more, between turns |
| Duplicated prose trimmed | DONE. Seven rule lines and the persona's `lc.can` are gone when the card is there |

Two lines differ from the kickoff's sample because the sample was not true of the app: Mail can also quote the opening of one message he asks about, and sending or deleting in an app asks him first instead of being impossible.

## Gate C: reflexes

| Item | State |
|---|---|
| Whole sentences with no model | DONE. `src/utils/tai/router/tier0Reflex.ts`, used in `src/utils/tai/brains/hybridBrain.ts`. Recorded as `route.reflex` |
| A bare "Pause." only while something plays | DONE. The last thing LocAI played in this conversation, else the player is asked (`mac/commands.ts` `playerInUse`, at most 0.7 s, no model). Never while she waits for an answer, and "Stop" right after her reply was cut off is for her |
| The command read off by default, once, for existing settings | DONE. `src/utils/tai/router/commandRead.ts` (`LIVE_COMMAND_KINDS` is empty; a new preference key) |
| Kept for a pill he lights, and for the probes | DONE |
| **Kept where no brain has her tools** | ADDED. With the private cloud limited or off and the local model without her tools, that read is the only way "Open Safari" still works, so it runs there, beside the on-device decision (`router.ts` `noToolBrain`) |

## Not done, and not claimed

- **The realtime voices** (Gemini Live, Grok, GPT Live) keep their own short list, `on_this_mac` in it. The kickoff names local, private cloud and paid. Their words moved unchanged to `src/utils/tai/brains/realtimeDeclarations.ts`.
- **How Qwen and Gemma score on the new list.** Only his Mac can say. The check-up and `replay-qwen` ask the new list; session 4 is the fair measure.
- **The 32-second first turn on his iPhone.** The cause is removed and proven against stand-ins. The smoke is the proof.


# v6.9.1 session 1: one spine of tools, one Capability Card, no model before hers

Kickoff: [SESSION_1](SESSION_1.md). Plan: [PLAN](PLAN.md). Branch `claude/sweet-babbage-bfjtf3`, from `main` at `9b66d5d7`. Version stays 6.9.0. **Zero Swift changed; no Mac app is rebuilt.** No provider was called; $0. Built on Linux: nothing here has been seen on Ty's Mac or iPhone.

CI: green on the first try, [53268582050](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53268582050) on `f656fd1a`: 721 of 721 test files, no reruns, no escalations, planned from where the branch left `main`, with the five Swift simulations and LocAI Browser's steps on the Mac. The lane left five files of the milestone tier to the grid; all five pass here.

## What changed, in numbers

| | Before (`9b66d5d7`) | Now |
|---|---|---|
| Tools the private cloud is offered, ordinary switches with looks | 10 tools, 8,019 characters | 8 tools, 6,457 |
| Tools the paid brain is offered, the same | 20 tools, 9,908 | 8 tools, 6,457 |
| Every switch on and a document open | 24 tools, 14,416 (the paid list); 14 tools, 12,527 (the private cloud's) | 10 tools, about 9,960, the Governor's advice among them (9 tools without it) |
| The rule beside the tools | 1,951 characters; 2,125 for the local model; 2,420 with every line | 464 |
| What she can do, as prose in the persona (`lc.can`) | 1,500 characters | gone; the Capability Card, about 890 (998 with everything on) |
| The local model's kept start, system message and tools | 12,425 characters, about 3,106 tokens | 8,779, about 2,195 (29% less) |
| Models asked before the deep brain on a turn | 1 (2.4 to 5.4 s on his Mac) | 0 |

Characters are measured on the built request. Tokens are characters ÷ 4, an estimate; the worker's own count comes from his Mac (`pinnedStart.tokens`, which read 3,017 in December).

The private cloud's tools are 19% smaller on an ordinary turn and about 20% smaller with everything on, **not the 40% the kickoff asked for**: that brain was already on the short list. The 40% holds only against the list the kickoff measured (25 to 26 tools, about 16 KB). Both limits hold: under 7,000 characters on an ordinary turn, under 10,000 at the most, at most 10 tools.

## Gate 0

| Item | State |
|---|---|
| 0.1 Archive | DONE. `archive/build-contracts-to-v6.9` pushed at `9b66d5d77157631661474ca18bb4be508045b652` before any trim. `v6.8.8.14/` and v6.9's superseded kickoffs and reports are trimmed here; 33 links rewritten |
| 0.2 (1) A warm read waits for the turn floor | DONE. `src/utils/tai/floor/turnFloor.ts` (`subscribeTurnFloorEdges`, `turnFloorTaken`), `src/utils/tai/qwenResponder.ts` (`prime`, `floorEdges`), `src/utils/tai/localTextAdapter.ts` (a typed turn holds the floor too) |
| 0.2 (1) A turn stops a warm read at once | DONE, and the cause went deeper than the kickoff said: the page did drop its request on a local turn, but **nothing told the worker**, so the GPU read on. The launcher now stops a read nobody waits for (`scripts/locai-qwen-service.mjs` `askPrime`, `stopPrime`), by a new worker route (`scripts/locai-qwen-worker.py` `/prime-yield`). The read keeps its checkpoints (every 512 tokens), so it goes on from there. A kept start stopped before it was kept is asked for again |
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
| The same governed paths | DONE. A call is read into its operation once (`src/utils/tai/turn/deepTools.ts` `asOperation`). `commit-rules.mjs` is untouched; `actionTruth.ts` changed in one comment. The list its check reads (`scripts/tai-native/turn-done.mjs`) gained typing and pressing, which makes it stricter |
| Old conversations | DONE. Old tool names are still read, and given to a brain as today's tools (`src/utils/tai/hostText.ts`, `turn/spine.ts` `callFor`) |
| A missing action | ADDED. It is read from the call's details when they fit one action only, and recorded (`route.deepTool.actionRead`). An action she names that LocAI does not have is never guessed at: nothing runs, and LocAI says that nothing was done |
| `model_advice` | DONE. Still behind its own switch |

## Gate B: the Capability Card

| Item | State |
|---|---|
| Built from the declared capabilities, his switches and the brain | DONE. `capabilityCard.ts` `buildCapabilityCard` |
| 150 to 250 tokens, `\| limit:` on every line | DONE. About 220 tokens; about 250 with every switch on and a document open |
| In the kept start; nothing that changes from turn to turn | DONE. `qwenResponder.ts` `stableStart`, `host.ts` `ruleFor`. A switch changes it and it is read once more, between turns |
| Duplicated prose trimmed | DONE. Seven rule lines and the persona's `lc.can` are gone when the card is there |

Two lines differ from the kickoff's sample because the sample was not true of the app: Mail can also quote the opening of one message he asks about, and sending or deleting in an app asks him first instead of being impossible.

## Gate C: reflexes

| Item | State |
|---|---|
| Whole sentences with no model | DONE. `src/utils/tai/router/tier0Reflex.ts`, used in `src/utils/tai/brains/hybridBrain.ts`. Recorded as `route.reflex` |
| A bare "Pause." only while something plays | DONE. The player itself is asked (`mac/commands.ts` `playerInUse`, at most 0.7 s, no model); what LocAI last played stands in only when no player can be read. "Pause the music" goes to the player that is playing, Spotify too. Never while she waits for an answer, and "Stop" right after her reply was cut off is for her |
| The command read off by default, once, for existing settings | DONE. `src/utils/tai/router/commandRead.ts` (`LIVE_COMMAND_KINDS` is empty; a new preference key) |
| Kept for a pill he lights, and for the probes | DONE |
| **Kept beside the on-device decision** | ADDED. A turn that does not go straight to the brain with her tools (the private cloud limited or off and the local model without her tools; or the Desk Lab or the Hub in play) is read by Apple's on-device decision, and Apple may answer it. There that read is the only way "Open Safari" still works, so it runs beside the decision, as in v6.9 (`router.ts`). It never stands in front of her own brain |

## Not done, and not claimed

- **The realtime voices** (Gemini Live, Grok, GPT Live) keep their own short list, `on_this_mac` in it. The kickoff names local, private cloud and paid. Their words moved unchanged to `src/utils/tai/brains/realtimeDeclarations.ts`.
- **How Qwen and Gemma score on the new list.** Only his Mac can say. The check-up and `replay-qwen` ask the new list; session 4 is the fair measure.
- **The 32-second first turn on his iPhone.** The cause is removed and proven against stand-ins. The smoke is the proof.

## Reviewed before CI

One reviewer that had not written the code read it whole and ran parts of it. It found three critical defects, six important and three minor; all twelve are fixed, each with a test.

| What it found | Now |
|---|---|
| "Forget that…" could be kept as a fact: an action LocAI does not have was read from its details | Only a call that names no action is read that way |
| "I've sent it" could stand after a press that was refused or declined | The claim check knows the free brains' presses and typing by their new record |
| A good call beside an unreadable one was dropped, in silence | The first readable call runs |
| "Opening Safari." could be the whole reply with nothing opened | LocAI says that nothing was done |
| A call named `media` or `press` was silence on the private cloud and the paid brain | Read for every brain, as in the local worker |
| "Next." long after a song could skip a player that was not playing; "Pause music" went to Music while Spotify played | The player is asked |
| Her kept start could stay unkept for a whole conversation when he spoke in its first seconds | It is asked for again |
| With one Mac command pill lit, the others were lost where no brain has her tools; and with the Desk Lab live | Both read as before |
| Three smaller ones: `open` with an app; a paid brain naming the wrong window read; code left behind | Fixed |

Running the older tests again found one more, and it was ours: with the command read off, every spoken turn began Apple's routing decision while he was still talking and threw it away. A turn that goes straight to her now begins nothing early (`hybridBrain.ts` `goesToHer`).

Moving the tests found four more (a failed tool's record, the pills' new key, a call shown to a brain that could not make it, shortcut names without a bound), and the end-to-end test two (the list over 10,000 characters with everything on, and the tool's name lost from the turn's record). All are fixed.

## Tests

Three new test files, about ninety rewritten, none deleted ([TEST_DISPOSITION](../../TEST_DISPOSITION.md)). Run here on Node 24:

- `npx tsc -b` clean; `npm run check:design` passes with no new allowlist entry; `check-no-artifacts` and `scripts/preflight.mjs --runs-ci` pass. Preflight lists 493 files for a whole push check; by the kickoff's rule they were left to CI.
- The 102 new and directly touched test files: all pass. So do 139 more that load what changed.
- `scripts/remote/*.test.mjs`: 9 of 9 files pass.
- `scripts/boot-check.mjs`: passes, 56 views, 0 failed.
- The real worker's unit tests, under both model profiles: 9 of 9 each.
- Not run here: the two files that need Apple's Swift compiler (`tai-senses.ts`, `v6862-apple-tools.ts`). CI's Mac runs them.

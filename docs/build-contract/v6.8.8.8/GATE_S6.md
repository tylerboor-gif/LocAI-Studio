# v6.8.8.8, session 6: Gate D pushed, PAUSE 1 (Gate T building; Gate G after pause 1)

Base: `c4e3e32f` (session 5's tip). Branch `claude/keen-faraday-rs7esi`. Kickoff [SESSION_6](SESSION_6.md) (version 1 of 12-11 20:33 ET, with the planner's addendum of 20:55). Built and checked on Linux; nothing here is owner-Mac acceptance. `package.json` stays 6.8.8.7. The on-device command read stays off in the app.

## Commits and CI

| Gate | Commit | CI |
|---|---|---|
| work in progress | `62ab869d`, `9e46d1e6` | `[skip ci]`: saved so nothing was lost (the stop hook asks for every change pushed). They carry Gate D's code and, ahead of Gate T's push, parts of Gate T already written: T1's guard (`capabilities/actionTruth.ts`), T2's Swift half (`Senses/MediaModule.swift`), T3's function (`mac/macCommand.ts` `wholeBrowserCommands`, not yet wired) and T4 (`evals.mjs` `storedFailureRead`). Their tests come with Gate T. |
| D | `b9de4eb2` | run [48918473269](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48918473269) **success**, 02:19Z to 02:32Z on 12-12: receipt VALID 14 pass, 0 fail, 0 not run; quick lane PASS (planned from the last green run 4ca50c26: 328 files in three shards and 10 alone, 0 escalations, 0 flaky); LocAI Senses built; the Swift-only test files passed; the LocAIEvals package check N/A (needs full Xcode) |
| work in progress | `55900bc5` | `[skip ci]`: Gate T's code before its tests |
| T | the commit "v6.8.8.8 s6 Gate T" (after `6f304d0b`, the tests in progress) | `[skip ci]` (the kickoff: Gate T's push runs no CI; the next run is Gate G's, before PAUSE 2) |

Before the push (rule 20): `npx tsc -b`; `node scripts/preflight.mjs`; the new and edited tests. The quick lane was never run in the container.

## Gate D

Why: on Ty's Mac (12-11) the receipt held counts only, so the cause of the read's two faults (the first question answering a command for nearly every sentence, and the `open` tool never giving an app) could not be read. Gate D keeps every answer, so the cause is read, not guessed. Nothing here changes what the app does today.

| Item | State | What it is |
|---|---|---|
| D1 | built as written | The read now keeps a trace of what it asked and what came back (each question with its answers, every tool call exactly as Apple returned it, what was not read and why, what was named with its reading and command, and why there was no command). The probe writes one line for every made-up sentence and candidate to `command-read.jsonl` in the run's own folder under `.locai/probe/logs/`, and the terminal names the path. The file holds the sentences' ids and Apple's answers, never the sentences; the `said` words of an event or a reminder are replaced by "(his words, not kept)". The receipt gains, per candidate, `StartMaskA/B` (the false starts over the 34), `MissMaskA/B` (the commands not right of 51) and `PairMissMask` (the pairs): bit n is the n-th sentence of that list, A the first 26 and B the rest, each under 2^26 because the receipt rounds to three decimals. |
| D2 | built, with a difference | New step `replay-commands-collapse` (a part of `replay-commands`, last). First question only, on the 51 commands and 34 stays, seven arms: today (with the prewarm), cold (today's text, no prewarm: LocAI Senses now takes `useWarm: false` on `decide`), then (0a94d4ad's text word for word), noneFirst (today's text with `none` described first), lean (the browser and look-up rule said once, in the instructions), actToday (the yes or no) and actLean (the yes or no, worded the same lean way). Per arm: false starts, kind right, failed, first-question time, how many ran prewarmed. Every answer is also in the file. The difference is in "Kickoff corrections" below. The step carries the samples' static counts. |
| D3 | built, with a difference | Every reader says why it gave nothing ("which absent", "app: target empty; text in engine", "action not a choice", "timer amount not read", and so on), never a bare null. Tests prove the empty target and the name in another field through the probe's file, and `which` absent on the reader itself (see "Kickoff corrections"). |
| D4 | built as written | Per candidate `Pairs0/1/2/More`: how many kinds (plain, fewer) or calls (tools, gated) came back for each two-command sentence, so "never asked for" is told from "asked for and not read". Gated also has `PairSecondEarly`: a second call that arrived before the first was answered, that is, in the required session's first batch. |
| D5 | built as written | One command for Ty, on device only, no private-cloud call, about 15 minutes (session 5's four candidate steps took 10.2 minutes; the collapse asks 5 arms of 85 sentences, 4 to 6 minutes). It is in [RESUME](../../../RESUME.md). |
| D6 | built as written | A tool argument keeps its own optional mark, required unless marked, from `commandRead.ts` through `apple-tool-limits.mjs` (a mark that is not true or false is refused; new `appleToolCallProblem` says what Apple's model could not have returned), `AppleToolCalls.swift` and `appleToolSchema` (it was always optional), and the stand-in (it refuses a call that leaves out a required argument or picks a value outside the choices: `invalid-call`). In the read's tools only `open`'s `engine` and the timer's `amount` and `label` are optional. Her Apple read tools keep today's behaviour: every argument of each is marked optional. |
| D7 | built as written | Media is two kinds. A control (play, pause, next, previous, in an app) has `action` and `app` and no field for a name. A named play is its own kind, `play`, with `what`, `what_is` and `app`, all required. Plain and fewer ask two kinds; tools and gated have six tools (five without shortcuts). Samples c13 to c18 and p07's first command are now `play`; the counts stay 51, 34 and 12. No word list was added. |

Sizes of the receipt's rows (the cap is 64): plain 62, fewer 61, tools 60, gated 62, collapse 47.

LocAI Senses changed (Swift): `AppleModelModule.swift` (`useWarm`; the tool argument's optional mark) and `AppleToolCalls.swift` (the field's optional mark), so it rebuilds by itself at PAUSE 1's restart.

### Tests (rule 19 and new)

Rewritten for the new behaviour (each has a line in `docs/TEST_DISPOSITION.md`):
- `scripts/probe/replay-commands.test.mjs`: whole file (play kind, six tools, five steps, the statics on the collapse step, 64 numbers, the stand-in checks each call it streams against its declarations and answers `useWarm: false` as not prewarmed); new proofs of the file's contents, the masks, D3 through the file, D4 and D2.
- `tests/live-session/v6888-s5-gate-f.ts`, `v6888-s4-gate-r.ts`, `v6888-s3-gate-r.ts`, `v6888-s3-gate-c.ts`, `v6887-s4-command-read.ts`, `v6887-s5-decide-kinds.ts`.
- `tests/live-session/v6862-apple-tools.ts`: one assertion added (her read tools' arguments are all optional).

New: `tests/live-session/v6888-s6-gate-d.ts` (registered in `suites.ts`): the reasons, the trace, media as two kinds, the optional marks, the shared list and the Swift source, and the stand-in over its real socket (`invalid-call`, `useWarm`).

Results on Linux: `replay-commands.test.mjs` with `replay-pcc-history.test.mjs` 56 of 56; `v6888-s6-gate-d`, `v6888-s4-gate-r` and `tai-persona-registry` pass. The Swift simulation of tool calls cannot run in the container (no Swift); the CI Mac runs it.

## Kickoff corrections found against the code

1. D2's "today's text with the prewarm" is read from the plain step's own first questions in the same run (the same question under the same prewarm), and the yes or no's arm from the gated step's, instead of asking them a second time. This keeps the command within about 15 minutes. If those steps did not run in that run, the collapse step asks those arms itself.
2. D3's "`which` absent" cannot come through a stand-in that obeys the real gate any more: after D6 `which` is required, so the stand-in refuses it. It is proved on the reader instead; the other two shapes are proved through the probe's file.

## Known

- Swift is compiled only on the CI Mac and on Ty's Mac, not in the container.
- Not tested on Ty's Mac: everything in this session.
- House rule 20 gained its pushes and CI line (written this session, as the kickoff asks).
- T1's request change (the result's wording and the rule's sentence) is a model-behaviour fix: it is measured on Ty's Mac at PAUSE 2 step 3 (the same named play twice, trial switch off), as rule 21 asks. The guard does not depend on it.

## Gate T: what she says she did is true

### T1: the cause, at the request

For the second identical named play, the body the private cloud was sent held, for the first turn: his sentence; her call (`on_this_mac`, the play); its result, which was LocAI's line "Playing … in Music." (present tense); then that same line as her reply; then his same sentence again. So the history said the play was going on now and gave, for that very sentence, a finished answer in her voice; and nothing in the instructions said a request made again is a new one (the only "again" line, in `TURN_TOOLS_RULE`, tells her never to call remember again for something asked earlier). A model reading that continues the exchange it was shown: the line alone, no call. The same body shape goes to Claude (`tool_use` and `tool_result`, `brains/paidBrain.ts` `claudeTurns`), so Claude is open to it too.

The fix at the cause: an earlier command's result is now "Done on that turn. LocAI told Ty then: "<line>"" (or "Not done on that turn. …"; `hostText.ts` `deedResult`, used by `deedCalls`), the line he heard stays as her reply, and `TURN_TOOLS_RULE` says a request made again is a new request and its tool is called again. The guard holds whatever a model does: a reply sentence that is one of LocAI's own deed lines from this conversation (read from the turns' records, `macCommand.steps[].line`, never from her words), on a turn where nothing ran, is said as `DEED_NOT_REPEATED`, and the route records `repeatedDeed`.

| Item | State | What it is |
|---|---|---|
| T1 | built as written | The cause above, the request fixed, the guard (`capabilities/actionTruth.ts`). Proved at the engine's seam for the private cloud's short list and for Claude, with the fault put back failing. Difference in the self-test: no seam puts the old `deedResult` back without editing source, so the old-result check runs the body assertion on the captured body with each result written back as the bare line; the guard's fault is put back by bypassing it and by handing the real guard history with no records. |
| T2 | built as written | `MediaModule.swift` waits up to 3 s for playing and reads the state, the current track and its cloud status; `doneLine` says "Playing …" only when played, otherwise what Music did (with Music's own reason when its cloud status is not one of its playable words); `notStarted` makes the step `not-done`, so a second command after it is not run. The stand-in follows (`media-found-not-playing`, `media-not-playing`). |
| T3 | built as written | `mac/macCommand.ts` `withEngineFromWords`, `browserOfName`, `wholeBrowserCommands`, used by `turn/deepTools.ts` and `router/commandRead.ts`. Both fault shapes proved with made-up search words. |
| T4 | built, with a difference | `storedFailureRead` and the status's `last` as written; the mounted proof is a new file (`v6888-s6-gate-t-stored-failure.tsx`) because the existing check-up mounted tests feed the page directly. |

### Tests (rule 19 and new)

Rewritten for the new behaviour (each has a line in `docs/TEST_DISPOSITION.md`): `tests/live-session/v6888-s5-gate-h.ts` and `v6888-s4-gate-x.ts` (a deed's result is "Done on that turn. LocAI told Ty then: …"), `v6888-s4-gate-w.ts` (a play that opened the search is `not-done`), `scripts/probe/replay-pcc-history.test.mjs` (the same result wording).

New: `tests/live-session/v6888-s6-gate-t.ts` (T1 at the seam, `deedSentencesOf`, `sameLine`, `deedResult`, T2 lines and `notStarted`, the Swift source read as text, T3 functions, `runDeepTool` and `readCommand`), `tests/mounted-ui/v6888-s6-gate-t-stored-failure.tsx`, `scripts/tai-native/fixture-senses-media.test.mjs`, `scripts/tai-native/evals-stored-failure.test.mjs`. The first two are registered in `suites.ts`.

LocAI Senses changed (Swift): `MediaModule.swift`, so it rebuilds again at pause 2's restart.

## Gate G

After pause 1, from Ty's file.

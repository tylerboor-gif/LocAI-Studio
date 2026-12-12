# v6.8.8.8 session 7B: at PAUSE 1, waiting on Ty's probe run (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (PAUSE 1: about 25 minutes; no private-cloud call)

Minutes and private-cloud calls are named first in each step. Never type a SHA: the commands fill it in. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the code and restart (about 5 minutes; no private-cloud call).**
   - In GitHub Desktop, the "Current Branch" box must read `claude/keen-faraday-rs7esi`. Press "Fetch origin", then "Pull origin". In the History tab the top line starts "v6.8.8.8 s7B" (the last lines may be paperwork lines; either is right).
   - In Terminal, in the LocAI folder: `npm run dev`.
   - Swift code changed, so LocAI Senses rebuilds. The stage reads "Building LocAI's Mac apps (…)…". Wait until that line is gone. If, once the building stops, the stage reads "LocAI's Mac apps need building (…)" and it stays, the build failed: stop and send a screenshot. The top bar still reads v6.8.8.7.
2. **The probe (about 20 minutes in all; on this Mac only; no private-cloud call).** Two commands, in a second Terminal window, in the LocAI folder. Each takes about 10 minutes (it asks the same yes or no and the same two readers for every sentence as last time, plus a second opinion about once or twice for each sentence that said yes). A command that runs past 15 minutes: let it finish and say so.
   - a. The held set first:
     ```bash
     npm run probe -- --stage replay-1 --only replay-commands-held --sha $(git rev-parse HEAD)
     ```
     The line it prints first is "Command read, the held set (never tuned on): 53 commands, 12 sentences with two, and 34 sentences that must not act…". Then eight blocks, one per form. When it asks "Post it?", type `y`.
   - b. Then the first set:
     ```bash
     npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
     ```
     Eight blocks, one per form. Then "Command read, the clean kinds on both sets, per form…", then a line "the rule names …" or "no form has a kind clean…". When it asks "Post it?", type `y`.
3. **Send the two answer files (about 2 minutes; no private-cloud call).** In Terminal: `open -R "$(ls -t .locai/probe/logs/*/command-read.jsonl | head -1)"`, then `open -R "$(ls -t .locai/probe/logs/*/command-read.jsonl | sed -n 2p)"`. Each opens Finder with one file selected. Drag both into this builder's chat and into the planner's. They hold made-up sentences' ids and Apple's answers only, nothing of yours.

Then stop and send: the two receipts are posted; the two answer files. The builder reads them, sets `TRIAL_COMMAND_READ` and `TRIAL_COMMAND_KINDS`, pushes `[skip ci]`, and writes PAUSE 2 here (about 10 minutes: trial switch on, Start fresh, one sentence per trial kind, two that must not act, "What's on my calendar tomorrow?" once, export; the chip's private-cloud count moves only on the last three).

## Questions for Ty

1. The rule that names the form (F6), as the kickoff states it: a kind is clean in a form when, on both sets, no false start and no wrong action named it and it was acted on at least once (a timer's label left out is not wrong); the yes or no stays under 500 ms. The form named is the one whose clean kinds hold the most right single commands on both sets together; on a tie, the faster. If no form has a clean kind, nothing goes live. Yours to change.
2. The saved conversation's file name now says the date in full words (it follows its heading). Keep it, or keep the old file name form?
3. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line; Claude and the private cloud get the calls.

## Status

- Session 7B is at PAUSE 1. Gate C (the hygiene check before a CI push; a red run's passes count; rule 20; older builds' disposition lines moved to their folders) and Gate F (a play's name; a play that belongs in a browser; a second opinion that names the act; the read ending at the first batch; eight forms; the rule; who read a turn) are built and pushed. C3 is NOT DONE (not a bounded change). The run on `faa8b58d` is green ([49019045344](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/49019045344)), the green tip ([GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md), "Session 7B"). PAUSE 2 and Gate L are NOT DONE: they wait on your files and your word.
- The command read stays off live; the trial switch acts on no kind yet. Swift changed (`AppleModelModule.swift`, `AppleToolOrder.swift`); the container has no Swift, so the CI run compiles LocAI Senses. Not tested on your Mac: everything in this session.
- Session 7B: kickoff [SESSION_7B](docs/build-contract/v6.8.8.8/SESSION_7B.md); report [GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md). Session 7: [SESSION_7](docs/build-contract/v6.8.8.8/SESSION_7.md). Session 6 is closed ([GATE_S6](docs/build-contract/v6.8.8.8/GATE_S6.md)); earlier: [GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md), [GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Dates in full words are done (Gate S, session 7). Carried, not in session 7: the teacher (Gates M, M2); her hands in apps; the rest of how she speaks (speed) and the close; `triggers/nextConversation.ts`'s four patterns; a local-model audition on the probe's kept arm (the lean yes or no). Closed so far: sessions 1 to 6 (see their reports), and in sessions 7 and 7B the read's reader, checks, order, second opinion and first-batch end, the held set, and dates.

## Continue here (for the next builder)

- Session 7B is at PAUSE 1 (SESSION_7B, GATE_S7 "Session 7B"). Fill the CI result in GATE_S7 once the run on the push before the pause ends (a Sonnet agent reads it). Then read Ty's two answer files and receipts: set `TRIAL_COMMAND_READ` to the form F6 names and `TRIAL_COMMAND_KINDS` to its clean kinds (`router/commandRead.ts` :43, :50), push `[skip ci]`, write PAUSE 2 above. Gate L only on Ty's word after PAUSE 2. If no form has a clean kind: nothing goes live; say so and stop; do not loosen the rule. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, session 7B's `tests/live-session/v6888-s7b-gate-f.ts`, session 7's `tests/live-session/v6888-s7-gate-a.ts`, `v6888-s7-gate-o.ts`, `v6888-s7-gate-o2.ts` and `v6888-s7-date-words.ts`, session 6's `v6888-s6-gate-d.ts`, `v6888-s6-gate-t.ts` and `v6888-s6-gate-g.ts`, the Gate W, X and R files (`v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts`, `v6888-s4-gate-r.ts`), session 5's `v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-f.ts`, `v6888-s5-gate-z.ts`, `scripts/tai-native/required-tools.test.mjs`, `scripts/tai-native/tool-order.test.mjs`, `evals-gate-a.test.mjs`, `evals-no-result.test.mjs`, `evals-pcc-subject.test.mjs`, `node --test scripts/probe/replay-commands.test.mjs scripts/probe/command-samples-held.test.mjs scripts/probe/replay-pcc-history.test.mjs` (the held-set guard is the middle one), every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts` (onnxruntime's install script fetches from a blocked host). In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. Pushes (house rule 20): "done" for a gate is its push; a gate's push carries `[skip ci]` unless the kickoff says it runs CI; CI runs on the push before each pause and at the end; a red run is read once and fixed; while a run is going keep building and hold the next push, since a push cancels it. A paperwork commit on top carries `[skip ci]`.
- The probe run is two commands (held set, then first set), eight forms each, about 20 minutes, no private-cloud call. Session 7B retired the strict forms' tests (rule 19; lines in `docs/TEST_DISPOSITION.md`); the files above that still exist are the ones to run.
- Gate L, only after Ty's ruling. If a form meets the rule: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = that form and `LIVE_COMMAND_KINDS` the kinds he rules; the other seven forms and their code and tests go (rule 19); the word rules for event and reminder adds go (`calendarCreateRequest`, `reminderCreateRequest`, and `withCalendarRequests` and `withReminderRequests`' word rules, keeping the drafts) only if those kinds are live; the trial switch and the chip's note go. If none does: the kinds stay on the deep brain; GATE_S7 says per kind what missed. House rule 20 now reads: the builder never waits on a run, and a red run's passes count.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract

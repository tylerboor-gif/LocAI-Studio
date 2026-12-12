# v6.8.8.8 session 6: Gate D pushed, at PAUSE 1 (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (PAUSE 1: about 15 minutes; no private-cloud call; nothing to pay)

Gate D's CI run is green (run 48918473269); you can start. Never type a SHA: commands fill it in. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the code and restart (a few minutes).**
   - In GitHub Desktop, the "Current Branch" box must read `claude/keen-faraday-rs7esi`. Press "Fetch origin", then "Pull origin". In the History tab the top line starts "v6.8.8.8 s6 Gate D" (or "v6.8.8.8 s6 Gate T", if the builder has pushed the next gate by then; either is right).
   - In Terminal, in the LocAI folder: `npm run dev`.
   - LocAI Senses changed (Gate D touched Swift), so it rebuilds on its own. For a minute or two the stage reads "Building LocAI's Mac apps (LocAI Senses). She can listen and look once they are built." Wait until that line is gone. The top bar still reads v6.8.8.7.
2. **The one command (about 15 minutes; on this Mac only; no private-cloud call).** In a second Terminal window, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
   ```
   - It prints "Command read, plain: 51 commands, 12 sentences with two, and 34 sentences that must not act …", then the same for fewer, tools and gated, then "Command read, the collapse measured apart: …" with seven lines (today, cold, then, noneFirst, lean, actToday, actLean). Each step says "every question and answer of this step is kept in .locai/probe/logs/…/command-read.jsonl".
   - When it asks "Post it?", type `y`.
3. **Send the file.** In Terminal: `open -R "$(ls -t .locai/probe/logs/*/command-read.jsonl | head -1)"`. A Finder window opens with the file selected. Drag it into this builder session's chat and into the planner's. It holds the made-up sentences' ids and Apple's answers only, nothing of yours.

Then stop. The builder keeps building (Gate T) while you run this; Gate G is built from the file.

## Questions for Ty

1. The read's proposed bar is replaced by Gate G's G7 bar (a kind may go live when, in one run, no false start named it, it had no wrong action, and the first questions together add under 500 ms to a turn that is not a command). It is yours to change at pause 2.
2. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line, not as its earlier calls (Gemini replays only steps it made itself); Claude and the private cloud get the calls. Nothing for you to do.

## Status

- Gate T is built and pushed with [skip ci] (its tests are in `tests/live-session/v6888-s6-gate-t.ts`); your pause 1 steps do not change.
- Session 6 is at PAUSE 1. Kickoff [SESSION_6](docs/build-contract/v6.8.8.8/SESSION_6.md); report [GATE_S6](docs/build-contract/v6.8.8.8/GATE_S6.md). Gate D (the read's answers kept, the collapse measured apart, the reasons, the pairs, a tool argument's optional mark, media as two kinds) is pushed; Gate T is being built. Session 5 is closed ([GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md)); earlier: [GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- No live setting changed: the command read stays off. Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Closed so far: session 1 (B1, B4, D1 to D3), session 2 (test runs teaching her, the Memory count, a reminder in the replay, three-item answers), session 3 (the private cloud live on deep brain first; the command read redesigned and measured next; timers in seconds; a named play; the browser; adds as commands; LocAI's own deeds sent to the deep brain), session 4 (the ledger and the stand-ins read one list; LocAI's deeds given to a deep brain as earlier calls; a command runs once a turn; the read measured four ways; a command with no match goes on to the deep brain), session 5 (what LocAI did reaches the deep brain, proven at the request; the read fixed and ready to be measured four ways; the check-up's private-cloud subjects, a replay's keep records, an automation or timer a test makes, by cause). Gate L waits for Ty's ruling after pause 2.

## Continue here (for the next builder)

- Session 6 is at PAUSE 1 (SESSION_6, GATE_S6): Gate T is built while Ty runs it, Gate G after his file. Gate L is Ty's ruling after pause 2. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the Gate W, X and R test files (`tests/live-session/v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts` and `v6888-s4-gate-r.ts`), session 5's Gate H and F files (`v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-f.ts`, `v6888-s5-gate-z.ts`, session 6's `v6888-s6-gate-d.ts`, `scripts/tai-native/required-tools.test.mjs`, `evals-gate-a.test.mjs`, `evals-no-result.test.mjs`, `evals-pcc-subject.test.mjs`), `node --test scripts/probe/replay-commands.test.mjs scripts/probe/replay-pcc-history.test.mjs` (it now covers the collapse step), every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts` (onnxruntime's install script fetches from a blocked host). In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. Pushes (session 6, house rule 20): "done" for a gate is its push; a gate's push carries `[skip ci]` unless the kickoff says it runs CI; CI runs on the push before each pause and at the end; a red run is read once and fixed; while a run is going keep building and hold the next push, since a push cancels it. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Gate L, only after Ty's ruling. If a candidate meets the bar: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = it; the other candidates and their code and tests go (rule 19); the word rules for event and reminder adds go (`calendarCreateRequest`, `reminderCreateRequest`, and `withCalendarRequests` and `withReminderRequests`' word rules, keeping the drafts); the trial switch and the chip's note go. If none does: the read is removed from the app with its trial switch and chip note, the probe's candidates stay, and her commands run through the deep brain's tools; GATE_S4 says per candidate and per kind what missed.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract

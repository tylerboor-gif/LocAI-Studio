# v6.8.8.8 session 7B: closed at Gate L (NOT RELEASED; CI pending on the last code push)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (about 5 minutes; no private-cloud call)

Never type a SHA. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the code and restart (about 5 minutes; no private-cloud call).**
   - In GitHub Desktop, the "Current Branch" box must read `claude/keen-faraday-rs7esi`. Press "Fetch origin", then "Pull origin". In the History tab the top line starts "v6.8.8.8 s7B" (the last lines may be paperwork lines; either is right).
   - In Terminal, in the LocAI folder: `npm run dev`.
   - Swift code changed, so LocAI Senses rebuilds. The stage reads "Building LocAI's Mac apps (...)...". Wait until that line is gone. If, once the building stops, the stage reads "LocAI's Mac apps need building (...)" and it stays, the build failed: stop and send a screenshot. The top bar still reads v6.8.8.7.

That is all. Nothing of Gate L has been tried on your Mac.

## What she now does on this Mac, with no deep brain asked

- Sets a timer.
- Opens a page, or does a search, in a browser you name.
- Adds an event to your calendar.
- Adds a reminder.
- Opens an app.
- Plays something you name.

Pause, skip, resume and your shortcuts still go to the deep brain; the read did not pass for them. The switch is TIA > Check-up > Skills > "Read your Mac commands on this Mac"; it is on by default. Off sends every sentence to the deep brain, as before this session. The spoken check of these six, and "What's on my calendar tomorrow?" (Gate S's look, still owed), are in session 8's pause.

## Questions for Ty

1. The saved conversation's file name now says the date in full words (it follows its heading). Keep it, or keep the old file name form?
2. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line; Claude and the private cloud get the calls.

## Status

- Session 7B is closed at Gate L. Your probe run named `simple`; you ruled open_app and play live as well (12-12 15:55), knowing h-n03 (opened Maps) and h-n19 (played a held name) were false starts. PAUSE 2 was not run: your word went straight to Gate L. The other seven forms are gone with their code; their numbers are in [GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md), "Session 7B", L2. Gates C, F and L are built. The last green run is on `faa8b58d` ([49019045344](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/49019045344)); CI on the last code push is pending. C3 is NOT DONE (not a bounded change).
- Swift changed in Gate L; the container has no Swift, so the CI run compiles LocAI Senses. Not tested on your Mac: everything in this session.
- Session 7B: kickoff [SESSION_7B](docs/build-contract/v6.8.8.8/SESSION_7B.md); report [GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md). Session 7: [SESSION_7](docs/build-contract/v6.8.8.8/SESSION_7.md). Session 6 is closed ([GATE_S6](docs/build-contract/v6.8.8.8/GATE_S6.md)); earlier: [GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md), [GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. The phrase rules for an event and a reminder are gone (Gate L). Dates in full words are done (Gate S, session 7). Carried to session 8: the teacher (Gates M, M2), speech, the ideas cap, one pill per kind in place of the switch, the spoken check of the six kinds and Gate S's look. Cloud Pro on demand and its chip count: session 9. Also carried: her hands in apps; the rest of how she speaks (speed) and the close; `triggers/nextConversation.ts`'s four patterns; a local-model audition on the probe's kept arm (the lean yes or no).

## Continue here (for the next builder)

- Session 7B is closed at Gate L (SESSION_7B, GATE_S7 "Session 7B"). Fill the CI result of the last code push into GATE_S7 and BUILD_STATE once it ends (a Sonnet agent reads it); a red run is read once and fixed. Next is session 8. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, session 7B's `tests/live-session/v6888-s7b-gate-f.ts` (plus any `v6888-s7b-gate-l*` file Gate L added: `ls tests/live-session/v6888-s7b-*`), session 7's `tests/live-session/v6888-s7-gate-a.ts`, `v6888-s7-gate-o.ts`, `v6888-s7-gate-o2.ts` and `v6888-s7-date-words.ts`, session 6's `v6888-s6-gate-d.ts`, `v6888-s6-gate-t.ts` and `v6888-s6-gate-g.ts`, the Gate W, X and R files (`v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts`, `v6888-s4-gate-r.ts`), session 5's `v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-f.ts`, `v6888-s5-gate-z.ts`, `scripts/tai-native/tool-order.test.mjs`, `evals-gate-a.test.mjs`, `evals-no-result.test.mjs`, `evals-pcc-subject.test.mjs`, `node --test scripts/probe/replay-commands.test.mjs scripts/probe/command-samples-held.test.mjs scripts/probe/replay-pcc-history.test.mjs` (the held-set guard is the middle one), every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts` (onnxruntime's install script fetches from a blocked host). In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. Pushes (house rule 20): "done" for a gate is its push; a gate's push carries `[skip ci]` unless the kickoff says it runs CI; CI runs on the push before each pause and at the end; a red run is read once and fixed; while a run is going keep building and hold the next push, since a push cancels it. A paperwork commit on top carries `[skip ci]`.
- The command read is live as `simple` (`router/commandRead.ts` `LIVE_COMMAND_READ`, `LIVE_COMMAND_KINDS`: timer, browser, calendar_event, reminder, open_app, play), behind `commandReadOn` (`router/intents.ts`; `components/insights/CommandReadSwitch.tsx`). Media and shortcut stay on the deep brain; GATE_S7 L2 says which sentences held them back and what the removed forms measured. The probe is two commands (held set, then first set), about 12 minutes, no private-cloud call.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract

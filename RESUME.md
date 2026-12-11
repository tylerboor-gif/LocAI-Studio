# v6.8.8.8 session 5: in progress (Gates H, F, Z, then a PAUSE for Ty) (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps

None yet. Session 5 is being built; this page gives your steps at its pause. Until then there is nothing for you to pull or run.

Found for you (Gate Z3, from your note of 12-11): "Stretch your legs" is a real automation in your Automations, and it is switched on. An old test step (v6.8.6.3, in November) had you make it. It is yours to keep, turn off or delete; LocAI does not touch it. The pause's steps will show you where.

## Questions for Ty

1. The read's proposed bar (session 5), yours to change at the pause: no false start; no more than 1 wrong action in 20 acted; under 500 ms added to a turn that is not a command; and it must act on at least half of the 51 commands. A kind goes live only if it had no wrong action in the run.

## Status

- Session 5 is in progress. Kickoff [SESSION_5](docs/build-contract/v6.8.8.8/SESSION_5.md); report as it is built [GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md). Gates H (what LocAI did reaches the deep brain; green) and F (the read measured again) are pushed. Session 4 closed at its PAUSE with Ty's measurement of 12-11 ([GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md); code tip `6409381f` green). Earlier: [SESSION_4](docs/build-contract/v6.8.8.8/SESSION_4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- No live setting changed: the command read stays off. Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Closed so far: session 1 (B1, B4, D1 to D3), session 2 (test runs teaching her, the Memory count, a reminder in the replay, three-item answers), session 3 (the private cloud live on deep brain first; the command read redesigned and measured next; timers in seconds; a named play; the browser; adds as commands; LocAI's own deeds sent to the deep brain), session 4 (the ledger and the stand-ins read one list; LocAI's deeds given to a deep brain as earlier calls; a command runs once a turn; the read measured four ways; a command with no match goes on to the deep brain). Gate Z1 (the check-up's private-cloud subjects) and Z2 (a replay's withdrawn keeps leave their records) come after the pause.

## Continue here (for the next builder)

- Session 5 runs Gates H, F, Z, then a PAUSE (SESSION_5). Gate L starts only after Ty's measurements and his ruling. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the Gate W, X and R test files (`tests/live-session/v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts` and `v6888-s4-gate-r.ts`), session 5's Gate H and F files (`v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-f.ts`, `scripts/tai-native/required-tools.test.mjs`), `node --test scripts/probe/replay-commands.test.mjs scripts/probe/replay-pcc-history.test.mjs`, every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts` (onnxruntime's install script fetches from a blocked host). In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Gate L, only after Ty's ruling. If a candidate meets the bar: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = it; the other candidates and their code and tests go (rule 19); the word rules for event and reminder adds go (`calendarCreateRequest`, `reminderCreateRequest`, and `withCalendarRequests` and `withReminderRequests`' word rules, keeping the drafts); the trial switch and the chip's note go. If none does: the read is removed from the app with its trial switch and chip note, the probe's candidates stay, and her commands run through the deep brain's tools; GATE_S4 says per candidate and per kind what missed.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract

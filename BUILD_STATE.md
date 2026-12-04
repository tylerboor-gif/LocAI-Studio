# v6.8.8.5 "Intake" in progress on claude/trusting-bardeen-2ywdhk (not merged, NOT RELEASED)

Session 4 Gate 0 is pushed (`63298714`; run 47208138835 red, fixed in `d4f1356b`, focus run 47212021699 green, full run 47212924038 green); session 3's gates are built and green. Ty's steps are at the top of [RESUME](RESUME.md). Plan: [PLAN](docs/build-contract/v6.8.8.5/PLAN.md). No builder merges.

| Gate | State |
|---|---|
| Gate 0 | done, green run 46903751670 ([GATE_0](docs/build-contract/v6.8.8.5/GATE_0.md)) |
| Gate A | built, CI green (run 46918862246 on `271955e3`); Checkpoint 1 run 12-02: job 1 passed (no change), job 2 stopped at the round limit → Gate L ([GATE_A](docs/build-contract/v6.8.8.5/GATE_A.md)) |
| Gate L (session 1B) | built, CI green: run 46966228760 on `7812483e` ([GATE_L](docs/build-contract/v6.8.8.5/GATE_L.md)) |
| Gate 0 (session 2) | built `4e2e3d82`, red on run 47004987653, fixed in Gate R's push ([GATE_R](docs/build-contract/v6.8.8.5/GATE_R.md)) |
| Gate R | built, CI green: run 47012499138 on `0bb1e0b6` ([GATE_R](docs/build-contract/v6.8.8.5/GATE_R.md)) |
| Gate B | built, CI green: run 47018737811 on `f9e61e91` ([GATE_B](docs/build-contract/v6.8.8.5/GATE_B.md)) |
| Gate 0 (session 3) | built `46997b6c`; its CI run 47148307421 failed only on a full CI Mac disk (fixed in `e3260b4b`), then run 47150934677 failed 10 files on a real bug (the Web Lock was taken per lease, so a page refused itself; Node 24 on the CI Mac has Web Locks, this container's Node 22 does not), fixed in `ce79d42a` + `98e93559` and proved by focus runs 47158183143 and 47161713196 (12/12, typecheck clean; a focus run is not a gate's green); full run 47163028692 on `b3aec46b` green (364/364, every probe); nothing verified on Ty's Mac ([GATE_0_S3](docs/build-contract/v6.8.8.5/GATE_0_S3.md)): a REMAINING report continues the task, the lease holds in a hidden page, a stop says what Continue does, estimates read the cache, the CI wait shows, a grant can be renewed |
| Gate U (session 3) | built `b01c9640`, CI green: run 47165912024 (sandbox-ci VALID, 14 probes pass, quick lane 116 of 116); nothing verified on Ty's Mac ([GATE_U](docs/build-contract/v6.8.8.5/GATE_U.md)): the sticky row is one line, a stop's sentence is in the "Needs you" pill popover, ended-grant and blocked jobs get a pill, two slow tests made fast, the flaky capability-surfaces test fixed in the supervisor |
| Gate C (session 3) | built `b062d48a`; CI run 47168451415 green (sandbox-ci VALID, 14 probes pass, quick lane 249 of 249); nothing verified on Ty's Mac ([GATE_C](docs/build-contract/v6.8.8.5/GATE_C.md)): TIA gathers a model's facts from the pages Google now serves, says once when a provider lists a new model, starts its intake as the card does; one start per turn, the job Ty names, her whole status |
| Resume fingerprint fix (session 3, after Ty's retest) | built `ea7f582a`, CI green: run 47184671511 (sandbox-ci VALID, 10 probes pass, quick lane 355 of 355); nothing verified on Ty's Mac ([GATE_0_S3](docs/build-contract/v6.8.8.5/GATE_0_S3.md)): a contained job's writers keep their workspace fingerprint, so Continue is no longer refused; the diagnostics export says contained-workspace and carries the continuity evidence |
| Session 4 | started 12-03: kickoff saved as [SESSION_4](docs/build-contract/v6.8.8.5/SESSION_4.md); Gate 0 (a task that cannot finish has a way forward) pushed `63298714`; run 47208138835 red on four spend tests, fixed `d4f1356b` + `3653b75b`, focus run 47212021699 green, full run 47212924038 on `a25272cf` green (358 of 358); Gate M set aside by revert `e1eb665c` until its tests are in; nothing verified on Ty's Mac ([GATE_0_S4](docs/build-contract/v6.8.8.5/GATE_0_S4.md)) |
| Gate M (session 4) | built `ad956e3d` (set aside by `e1eb665c`, back in `0eeb1294`), tests and two fixes `c7ee7c36`; CI run 47216073580 red on one test (`v6885-gate-b-wire-fields.ts` used Hydrogen as a model not wired in; Gate M wired it), rewritten under rule 19 in `d92a0de1`; focus run 47218689374 green; full run 47218995995 on `2095af69` green (321 of 321); nothing verified on Ty's Mac ([GATE_M](docs/build-contract/v6.8.8.5/GATE_M.md)): one record per model (`geminiArgonContract.ts`, `exactModelContracts.ts`) that prices, rosters, profiles, log rows, caps and the brief read; a new Gemini 4 chat model needs 3 files, not 11 + test; no price changed; Q11 built |
| Gate F1 (session 4) | built `819b773a`, CI run 47364776072 green (quick lane 68 of 68): a target that only moved forward does not cancel the draft (the draft only; planning and Go stay strict); it says the target moved, CI ran on the older commit and GitHub's mergeable answer, and is never "ready"; the draft opened on Ty's Mac as PR #122 ([GATE_F1](docs/build-contract/v6.8.8.5/GATE_F1.md)) |
| Gate P (session 4) | built `d3b1613d`, `bbc3f1e1`, CI run 47368889148 green (314 files): price-log modes (Fast, long-context, batch), Opus 5.5 combinations from Anthropic's page, Grok 4.7 re-read (batch 20% off), "derived from token counts" on every spend surface; Q16 not in this build; nothing verified on Ty's Mac ([GATE_P](docs/build-contract/v6.8.8.5/GATE_P.md)) |
| Gate N (session 4) | merge `e1069419`, tests `aeb043fb`, CI run 47371697275 green (308 files): the Hub's three Neon commits kept under their own author, resolved into Gate M's one record, no Neon fact added or changed; zero gaps, $3/$15; PR #122 marked merged by the push at 16:03 UTC; nothing verified on Ty's Mac ([GATE_N](docs/build-contract/v6.8.8.5/GATE_N.md)) |
| Gate T (session 4) | built `c920a17f`, tests `21b5c2ab`; CI result pending: a verdict is bound to the code change it judged (cause of "NOT EXERCISED"), one statement of who checked what, audit H6/H13/H14 checked, F2 designed not built; nothing verified on Ty's Mac ([GATE_T](docs/build-contract/v6.8.8.5/GATE_T.md)) |
| Z (close) | not started |

**Last closed build:** v6.8.8.4 "Turn".

**Last merged build:** v6.8.8.4 "Turn", PR #120, `main` at `bad3468c`.

**Known failing:** none. `KNOWN_FAILING` in `src/utils/bench/suites.ts` is empty (v6.8.8.4 Gate C rewrote its last two files under rule 19). Nothing was added to `KNOWN_FAILING` or `HELD_TESTS`.

## History

v6.8.8.3's folder, v6.8.8.4's Gate 0 to E reports and the four old master docs are on `archive/build-contracts-to-v6.8.8.4`, same path: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.4/docs/build-contract

Older: `archive/build-contracts-to-v6.8.8.3` (v6.8.8.2's folder and v6.8.8.3's Gate 0 to E), `archive/build-contracts-to-v6.8.8.2` (v6.8.8.1's folder), `archive/build-contracts-to-v6.8.8.1`, `archive/build-contracts-to-v6.8.8` (every v6.8.8 gate record and earlier builds; this file's older text as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md). All at the same paths.

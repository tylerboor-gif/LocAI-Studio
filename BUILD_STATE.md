# v6.8.8.6 "Errand" session 4 built on claude/exciting-lovelace-bouhrn (NOT RELEASED)

Started 12-05 from `main` at `fbb8d939` (v6.8.8.5 "Intake", PR #124). Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md) (locked by Ty, 12-05); kickoffs: [SESSION_1](docs/build-contract/v6.8.8.6/SESSION_1.md), [SESSION_2](docs/build-contract/v6.8.8.6/SESSION_2.md), [SESSION_2B](docs/build-contract/v6.8.8.6/SESSION_2B.md), [SESSION_3](docs/build-contract/v6.8.8.6/SESSION_3.md), [SESSION_4](docs/build-contract/v6.8.8.6/SESSION_4.md). No builder merges.

| Gate | State |
|---|---|
| Session 1 setup | build folder, kickoff, plan, RESUME and BUILD_STATE pushed `[skip ci]` |
| Gate 0 (a CI lane that can be trusted) | pushed `[skip ci]` at `47da2ee9`; report [GATE_0](docs/build-contract/v6.8.8.6/GATE_0.md). Seen working on the CI Mac in run 47565310027 |
| Gate R (her settings rail in Ty's order) | pushed `[skip ci]` at `921166b0`; report [GATE_R](docs/build-contract/v6.8.8.6/GATE_R.md). 66 test files pass in the container; Ty looks at the rail at the end |
| Gate V (she shows what she is doing) | pushed `[skip ci]` at `ca59cb95`; report [GATE_V](docs/build-contract/v6.8.8.6/GATE_V.md). Tests pass in the container; `notify-0`'s Swift module compiles first on the CI Mac |
| Session 1 close | RESUME and BUILD_STATE written. The first CI run tested nothing of the session (fixed). Run 47565310027 on `0fe9154d` was green, planned from where the branch left main, 239 files, every new test passed, native apps compiled. Chromium installs not run (network). Ty's steps are next (RESUME) |
| Session 2 setup | kickoff saved at `8dbfd858` `[skip ci]` |
| Gate H (small things from session 1, Mini TIA's jump) | pushed `[skip ci]` at `76c08b80`; report [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md). Addendum `987c4a3e` (Mini holds still while her drawer is open) |
| Gate A (Today and her records tell the truth) | pushed `[skip ci]` at `52bb99ad`; report [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md). `MailModule.swift` compiles first on the CI Mac |
| Gate B (timing, notifications, making a reminder) | pushed `[skip ci]` at `daa7bbd1`; report [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md). `notify-0` passed on Ty's Mac (issue #101). `NotifyModule.swift` and `RemindersModule.swift` compile first on the CI Mac |
| Session 2 close | RESUME and BUILD_STATE written; the last push carries no skip marker so the CI Mac runs once. CI Mac run 47580245045 on `6b0d9486` was green (details below). Ty's steps are next (RESUME) |
| Session 2B setup | kickoff [SESSION_2B](docs/build-contract/v6.8.8.6/SESSION_2B.md) saved in `ac56e455` `[skip ci]` |
| Gate H2 (Check-up renders, solid Mini nodes, pink changes node, rail moves) | pushed `[skip ci]` at `ac56e455`; report [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md) |
| Gate A2 (only something owed is a loop, never offer to quit LocAI's browser, one item once) | pushed `[skip ci]` at `d8b9031d`; report [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md) |
| Gate B2b (a length of time is a due time, the review card where he talks) | pushed `[skip ci]` at `9a671e49`; report [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md) |
| Session 2B close | RESUME and BUILD_STATE written; the last push carried no skip marker. CI run 47588097398 on `7dc7e3b7` is green: 10 pass, 0 fail, 0 not run, 144 quick-lane files, all session 2B files ran, `tai-companion.tsx` passed. Ty's steps are next (RESUME) |
| Session 3 setup | kickoff [SESSION_3](docs/build-contract/v6.8.8.6/SESSION_3.md) saved at `e82952d5` `[skip ci]` |
| Gate T (Today from the locked mock-up) | pushed `[skip ci]` at `ffc583fb`; report [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md) |
| Gate N (timing carries: a notification click opens Today, backups withdrawn, notifications on TIA Activity) | pushed `[skip ci]` at `9b9165cc`; report [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md). `NotifyModule.swift` compiles first on the CI Mac. Its click poll's rejection on a body without clicks was fixed in Gate C |
| Gate C (Smart Turn in the close, conversation and voice) | pushed `[skip ci]` at `27ca4228`; report [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md). `BargeIn.swift` and `VoiceModule.swift` compile first on the CI Mac; the hold itself has run nowhere yet (turn-1 on Ty's Mac) |
| Session 3 close | RESUME and BUILD_STATE written at `07972bed`. CI run 47597877795 on `07972bed` failed four older mounted tests (`v6853-tai-host-lifecycle`, `test-lab`, `tai-composer`, `tai-rail-legibility`): their fixtures counted Gate N's notification-click poll as a send. The fixtures now list it as a loopback poll (rule 19; GATE_N); the fix is pushed without a skip marker. Its run, 47599304706 on `788d7e1f`, is green: 14 pass, 0 fail, 0 not run, 3 N/A; the four files and every session 3 test file passed; LocAI Voice and LocAI Senses built. Ty's steps are next (RESUME) |
| Session 4 setup | kickoff [SESSION_4](docs/build-contract/v6.8.8.6/SESSION_4.md) saved at `33a354c1` `[skip ci]` |
| Gate S (five carries: Smart Turn wait, a hold is never silence, the Hands projection follows a live task, one proposal per issue, a misheard word) | pushed `[skip ci]` at `6b2ec3f0`; report [GATE_S](docs/build-contract/v6.8.8.6/GATE_S.md). `BargeIn.swift` compiles first on the CI Mac |
| Gates D, E, M (true evidence for learning; the heavier overnight step; the night report) | pushed together `[skip ci]` at `c2bdc3f6` (their changes share `sleep.mjs`); reports [GATE_D](docs/build-contract/v6.8.8.6/GATE_D.md), [GATE_E](docs/build-contract/v6.8.8.6/GATE_E.md), [GATE_M](docs/build-contract/v6.8.8.6/GATE_M.md) |
| Session 4 close | RESUME and BUILD_STATE written; the last push carries no skip marker so the CI Mac runs once. CI run 47608736453 on `b459fc0b` failed one file, `tai-persona-registry.tsx`: Gate E's whole-pass test wrote a fake router instruction as `instructions: 'ROUTER'`, which the registry scan reads as model-facing text. It now reads `String('ROUTER')`, as the other sleep tests do (GATE_E); the fix is pushed without a skip marker. Its run: pending. Ty's steps are next (RESUME) |

CI (session 3): run 47599304706 on `788d7e1f` is green (14 pass, 0 fail, 0 not run, 3 N/A: LocAIEvals needs full Xcode, two Chromium checks with no browser change; receipt valid; 11 min 54 s job). The quick lane planned from the last green run `7dc7e3b7` and ran 316 files in 3 shards plus 11 alone, no reruns. Every session 3 file ran and passed (`v6886-s3-gate-c-conversation`, `v6886-s3-gate-c-cards`, `v6886-s3-gate-n-notify`, `v6886-s3-today-rules`, `v6886-s3-today`, `smart-turn.test`, `turn-1.test`, `turn-trial.test`, `notifyClicks.test`, `notify-0.test`, and the rewritten today, `v6882-after-b` and `v6874-prompt-layers` files). The native line read "built LocAI Voice, LocAI Senses, LocAI Browser, LocAI Shape" (so `BargeIn.swift`, `VoiceModule.swift` and `NotifyModule.swift` compiled); the four native simulations passed. No test tried to download the Smart Turn model. Slowest: `v6886-s2b-nodes-colour.ts` 101 s. Free disk 2 to 2.9 GiB (under the 8 GiB warning). The run before it, 47597877795 on `07972bed`, failed four older mounted fixtures (Session 3 close row).

Session 2B: run 47586355563 on `fd5b8f26` failed on one test (`tai-companion.tsx`, a forbidden import added by Gate B2b; GATE_2B, last section). The fix is pushed without a skip marker; its run: 47588097398 on head `7dc7e3b7` is green (10 pass, 0 fail, 0 not run, receipt valid, 7 min 13 s job). The quick lane planned from the last green run `6b0d9486` and ran 144 files in 3 processes (151 s); `tests/mounted-ui/tai-companion.tsx` passed on its re-run. Every session 2B test file ran (all `v6886-s2b-*` files, `noticer-owed`, `host-app-owed`, and the rewritten rail-order, corrective-g2b, gate-e, gate6 and today tests); nothing was left unrun. Slowest: `v6886-s2b-nodes-colour.ts` 94 s, then `app-root.tsx` 21 s. The runner had 2.9 GiB free (under the 8 GiB warning).

Previous run (session 2): run 47580245045 on `6b0d9486` was green, 14 pass, 0 fail, 0 not run (session 1's run had 2 not run), about 11 minutes. The quick lane planned from session 1's last green run (`0fe9154d`), not from main, and ran 322 files (312 in three shards, 10 alone), all exit 0, no reruns. Every new session 2 test file ran: the 7 `live-session` files, the 3 `mounted-ui` files and the node:test files (`claims`, `standing`, `reminders-create`, `recall-week`, `recall-0`, `notify-0`, `native-preflight`, `quick-lane`). The native line read "Native components ready: built LocAI Voice, LocAI Senses, LocAI Browser, LocAI Shape", so `NotifyModule.swift` and `RemindersModule.swift` compiled. The four native simulations ran. Not run: the LocAIEvals check (no full Xcode on the Mac, same as session 1) and the two Chromium checks (no browser change). Nothing was left to the grid.

**Last closed build:** v6.8.8.5 "Intake" ([CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md)).

**Last merged build:** v6.8.8.5 "Intake", PR #124 (`main` is `fbb8d939`).

**Known failing:** none. `KNOWN_FAILING` in `src/utils/bench/suites.ts` is empty.

## History

v6.8.8.4's folder and v6.8.8.5's superseded gate reports are on `archive/build-contracts-to-v6.8.8.5`, same path: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract

Older: `archive/build-contracts-to-v6.8.8.4`, `-to-v6.8.8.3`, `-to-v6.8.8.2`, `-to-v6.8.8.1`, `-to-v6.8.8` (every v6.8.8 gate record and earlier builds). All at the same paths.

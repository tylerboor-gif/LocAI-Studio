# v6.8.8.6 "Errand" session 1 built on claude/exciting-lovelace-bouhrn (NOT RELEASED)

Started 12-05 from `main` at `fbb8d939` (v6.8.8.5 "Intake", PR #124). Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md) (locked by Ty, 12-05); session 1's kickoff: [SESSION_1](docs/build-contract/v6.8.8.6/SESSION_1.md). No builder merges.

| Gate | State |
|---|---|
| Session 1 setup | build folder, kickoff, plan, RESUME and BUILD_STATE pushed `[skip ci]` |
| Gate 0 (a CI lane that can be trusted) | pushed `[skip ci]` at `47da2ee9`; report [GATE_0](docs/build-contract/v6.8.8.6/GATE_0.md). Not proven on the CI Mac until the session's last push |
| Gate R (her settings rail in Ty's order) | pushed `[skip ci]` at `921166b0`; report [GATE_R](docs/build-contract/v6.8.8.6/GATE_R.md). 66 test files pass in the container; Ty looks at the rail at the end |
| Gate V (she shows what she is doing) | pushed `[skip ci]` at `ca59cb95`; report [GATE_V](docs/build-contract/v6.8.8.6/GATE_V.md). Tests pass in the container; `notify-0`'s Swift module compiles first on the CI Mac |
| Session 1 close | RESUME (Ty's steps first) and this file at `d48965b8`. Its CI run 47562079350 was green but planned from the push's "before" and tested none of the session's code (GATE_0, "After the session's CI run"). The fix `fb296759` was skipped by GitHub (its message named the skip marker in passing); pushed again in a new commit with no marker, preflight now refuses that (`--runs-ci`), and the disk step lists the ten largest folders. That run: not read yet |

**Last closed build:** v6.8.8.5 "Intake" ([CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md)).

**Last merged build:** v6.8.8.5 "Intake", PR #124 (`main` is `fbb8d939`).

**Known failing:** none. `KNOWN_FAILING` in `src/utils/bench/suites.ts` is empty.

## History

v6.8.8.4's folder and v6.8.8.5's superseded gate reports are on `archive/build-contracts-to-v6.8.8.5`, same path: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract

Older: `archive/build-contracts-to-v6.8.8.4`, `-to-v6.8.8.3`, `-to-v6.8.8.2`, `-to-v6.8.8.1`, `-to-v6.8.8` (every v6.8.8 gate record and earlier builds). All at the same paths.

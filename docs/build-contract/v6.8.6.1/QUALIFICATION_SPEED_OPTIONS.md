# v6.8.6.1 — qualification speed: measurements and options (plan §13; measure and propose only)

No test infrastructure was changed. This is for the owner and planner, and it feeds the separate test-dependency audit.

## Measured (v6.8.6 requalification receipt, `docs/qualification/v6.8.6/evidence/requalification/grid-e4627cc.log`)

- 344 files, all 17 permanent suites, uncached.
- Wall time **893 s**; the sum of per-file compile and run time is **892 s**: compile 49 s, run 843 s.
- **The runner is strictly sequential.** `scripts/run-suites.mjs` runs one file at a time, and there are no worker, shard or concurrency options today.

| Suite | Seconds | | Slowest files | Seconds |
|---|---|---|---|---|
| hub-execution | 267 | | `hub-execution/v6821-contained-profile.ts` | **237** |
| live-session | 184 | | `bench-integrity/package-hygiene.ts` | 56 |
| mounted-ui | 127 | | `surface-parity/gemini-surfaces-projects-ledger.tsx` | 28 |
| surface-parity | 84 | | `surface-parity/gemini-defaults.ts` | 28 |
| bench-integrity | 83 | | `live-session/tai-voice-yield.ts` | 24 |
| provider-wire | 54 | | `live-session/tai-voice-bargein.ts` | 23 |
| artifact-contracts | 25 | | `live-session/v6834-behavior-runtime.tsx` | 20 |
| work-queue | 17 | | `live-session/v686-shortcuts.ts` | 18 |
| recovery-review | 16 | | `mounted-ui/app-root.tsx` | 18 |
| storage-integrity | 8 | | `live-session/v6853-direct-look.ts` | 16 |
| artifact-runtime | 6 | | `bench-integrity/v6843-evidence-hygiene.ts` | 16 |
| benchmark-canaries | 6 | | `surface-parity/gemini-creative-closure.tsx` | 13 |
| model-discovery | 4 | | `live-session/tai-perf.ts` | 12 |
| ui-honesty | 4 | | `mounted-ui/tai-rail-rehome.tsx` | 11 |
| planner-routing | 3 | | `hub-execution/v6821-contained-large-build.ts` | 11 |
| pricing | 2 | | | |
| exact-models | 1 | | | |

The top 15 files take 532 s, 60% of the grid. One file takes 27% of it.

Wall time is about 15 minutes in the cloud. Most of the owner's waiting comes from the loops around it: freeze, qualifier session setup, `npm ci` and the Swift toolchain, and corrective rounds. Each corrective round repeats the whole grid.

## Options (estimated saving and risk)

| Option | Estimated saving | Risk |
|---|---|---|
| **1. Investigate `v6821-contained-profile.ts`** (237 s: 4 minutes of run time, likely real timers or a profile build) | Up to ~3.5 min per grid if it can use a fake clock | Low, if its assertions are unchanged; needs an owner/planner decision because it touches a test |
| **2. Parallel workers** in `run-suites.mjs` (for example 4), with suites or files isolated by process | ~893 s → ~4–5 min, bounded by the 237 s file unless option 1 also lands | Medium: shared fake-IDB state, ports and temp dirs must be process-local; the timing-sensitive voice files (`tai-voice-yield`, `tai-voice-bargein`, `tai-ambient`) may need their own lane |
| **3. Tiered policy.** Point releases (x.y.z.w) run the permanent core plus changed-area suites plus the focused files; minor versions run the full grid | ~40–60% for a point release like 6.8.6.1 (it touches live-session, mounted-ui and bench-integrity most) | Medium: a change can break an "unchanged" suite; mitigate with the dependency index (`--analyze` exists) and a weekly full grid |
| **4. Reuse install and toolchain** across qualifier sessions (a prepared environment with `node_modules` and Swift 6.2) | Several minutes of setup per session | Low, if the qualifier still verifies the lockfile hash and toolchain signature |
| **5. Fewer corrective rounds.** Before freezing, the builder runs the *impacted* files (`--impacted --changed-since <base>`), not the grid | Avoids whole extra grids (each ~15 min plus setup) | Low; already consistent with the STOP rule (no full grid by the builder) |
| **6. Split `package-hygiene.ts`** (56 s) and the Gemini surface files | ~1 min | Low |

The builder recommends **1 + 5 first** (cheap, no loss of rigor), then **2** as its own build with an isolation audit, and
**3** only after the dependency audit can name each change's impacted suites reliably.

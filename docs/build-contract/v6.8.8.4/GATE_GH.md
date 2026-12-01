# Gates G and H (session 4)

Built on Linux with tests. Not verified on Ty's Mac. Code: `25ac30d8`, `e9dfa20b`. Tests: `ea5f739c`. Kickoff: [SESSION_4](SESSION_4.md).

## Gate G: built

- **G3, no access is not "still waiting".** `ciReadFault` and `CI_READ_RETRIES` (3) in `hubCiLane.ts`.
  - Forbidden or private: shown at once, with the "Actions: Read-only" remedy.
  - Auth or not connected: "connect GitHub".
  - A reason from the publisher: named.
  - Offline or rate limit: retried, the last state kept, reported after 3 in a row.
- **G4, the checker against the writer that ran.**
  - `repositoryCrew` keeps a read-only seated reviewer and drops a retired local seat.
  - `writerThatRan` binds the check to the provider of `task.workerOverride`.
  - `independentChecks` and the crew line say, before any spend, whether an independent check is possible.
  - `diffReviewer` prefers a seated reviewer over a read-only Lead.
  - The review-batch binding in `hub.ts` is tested through `writerThatRan` and `diffReviewer`, not end to end.
- **G6, zero repairs means zero.** `hubRepairLimit.ts`: 0 means zero, unset means 2. The plan entry shows "Repair limit: ...". Five `|| 2` sites replaced.

## Gate G: Ty: yes, session 5, before the Neon job

G1 (reopen recovers the job), G2 (per-check results from the sandbox receipt; missing evidence is not green) and G5 (one summary for the thread, dialog and draft). Ty answered yes on 12-01 [T]: all three are built in session 5, before the Neon job. Reason they were not built in session 4: session room. Nothing was half-built for these.

## Gate H: built

- **H1.** Export defaults to JSON (`TaiTranscriptHistory`: menu order and the row's Export). `ExportButton` now keeps the caller's order; it ignored it before.
- **H2.** Base sentences no longer say "from the ticket". A disabled lane's reason starts with its name. "This job was not started from a ticket." is now "This is not a repository job (it has no repository copy or ticket)."
- **H3.** The sandbox stage stops after a failed typecheck (`stopsStageOnFail` on `ci-typecheck` in `probe-list.json`; later steps read not-run `STAGE_STOPPED`).
  - The quick lane running several files at once: NOT done (stays carried to .5). The runner (`run-bundled-test.mjs`, `quick-lane.mjs`) is synchronous (`spawnSync`) throughout. It needs a runner rewrite (an E1-broad change) and a measurement on the VM, which the container cannot make. Carried to .5.
  - Before: 1,217 s one at a time (Ty's VM). No after figure.
- **House rule 20 added:** `npx tsc -b` and the quick lane's own computed list before each push.

## CI

Pending: the push of this session's tip; a subagent reads the run. Result: not yet known.

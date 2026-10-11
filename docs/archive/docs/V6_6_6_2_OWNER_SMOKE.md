# v6.6.6.2 Owner Smoke

The builder did not run the owner's browser or spend provider money. Use normal owner-created inputs; the disposable sample fixture is not release proof.

## A — Tablature

1. Create a Standalone Hub job, leave Repository unselected, and attach a real MP3 clip.
2. Select a valid range and confirm the Team shows an audio-capable worker.
3. Preview Selection, then press `Use Clip`. Confirm it becomes `clip ready` without activating a code job. Repeat once in a Project-bound non-code job.
4. Plan, approve and run. Confirm the estimate describes audio duration/tokens rather than encoded payload size.
5. Inspect the plan: `Analyze audio passage` and `Draft playable tablature` must both say they require audio and may use GPT-Audio; a genuinely text-only follow-up must use a text-capable worker.
6. Run and confirm both audio tasks receive the same selected clip. The analysis task must not create the final file; the drafting task owns `tablature.md` and records source/range lineage. Judge the musical accuracy yourself.
7. If a spend ceiling blocks the turn, confirm no provider request is sent and no Retry/failover action pretends it was a transport failure.
8. If you manually assign a text-only task to GPT-Audio, Run must block or reassign it before dispatch; no provider 400 should be purchased.

## Repository identity after Start Over

1. Create a repository-backed Hub job with `LocAI (This Repo)` and let staging finish; do not run it.
2. Press Start Over. Draft must visibly show the retained repository and must not stage it again.
3. Press `Remove Repository`. The repository card disappears and the job is now a non-code job; returning to Draft must not resurrect it.

## B — Self Build

1. New Job → preset `Build LocAI from Plan`.
2. Confirm `LocAI (This Repo)` stages without reloading or leaving the composer.
3. Attach the external Build Plan and confirm required claim/task coverage before approval.
4. Run only after approval. Confirm all changes occur in the contained copy and the original repository remains unchanged.
5. Qualify and package the candidate through Test Bench.

## C — Self Heal

1. Create a normal bug ticket with reproduction, acceptance criteria and optional local evidence.
2. Work Queue → select 1–3 tickets → choose a repository → `Repair with Hub`.
3. Inspect the Repair Bundle. Use `Navigate / Edit ticket`, then remove/add only the tickets you intend; confirm attachments say they remain local unless explicitly included.
4. Confirm the bundle in Hub. Watch contained staging finish; Plan must remain unavailable until it does.
5. Plan and confirm each task names its ticket IDs. Approve and run.
6. After deterministic checks, confirm the tickets enter Review with job/task/check/artifact evidence.
7. Accept the code-change artifact and confirm the tickets resolve. Requesting revision instead must reopen them.
8. With two selected tickets, intentionally omit one from the plan. Approval must remain blocked and neither Review nor owner acceptance may advance the omitted ticket.
9. From a single ticket's Hub dropdown, confirm `Mission Control draft` remains generic while `Repair with Hub` opens the Repair Bundle.

## Lifecycle spot checks

- Standalone → remount/reload → still Standalone.
- Project → Standalone → Project → Standalone does not leak source scope.
- Stop an idle-but-pending job: rail says Stopped and Run disappears.
- Reopen requires approval again.
- Return to Plan visibly enters plan revision.
- A blocked dependency never advertises a dishonest Run estimate.
- Manage presets opens Squad/preset management directly.
- With an unresolved blocked task, confirm attention is active and `Stop job` is visible on the Board/header. Press Stop: the phase becomes Stopped, the blocked task/evidence/spend remain, and the bounce stops. Press Reopen: approval is required again and unresolved blocker attention resumes. Archive must remain a separate organizational action.

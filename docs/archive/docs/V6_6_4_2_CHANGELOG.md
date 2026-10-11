# LocAI Studio v6.6.4.2 — Project-file authority + Build Crew fail-closed

**New Job once again resolves the selected Project’s real files through to worker-readable Hub job scope. A workspace mutation cannot continue unless its durable Build Ledger checkpoint succeeds.**

## Project files (P0)
- New Job source inventory is the selected Project’s durable `project.files`.
- Selecting a Project defaults to **all Project sources**. Switching A → B swaps the inventory; names that still exist may be kept; everything else is dropped honestly.
- Scope count, chips, created job `filesInScope` / `namedSources` / `sourcePolicy`, and worker `read_file` describe the same canonical set.
- Hub workers read those files from the Project durable store, not from the conversation’s context ticks.

## Build Ledger fail-closed (P0)
- After a successful `workspace_*` mutation the fingerprint, touched-file evidence and Build Ledger checkpoint must persist **before** the tool result is treated as success.
- If that write fails: the worker aborts immediately, the live contained copy is left as-is, the scheduler halts, and resume is blocked until storage is restored and the fingerprint is reconciled.
- Missing fingerprint after files changed is unproven continuity — not “no drift.”

## Replacement preflight (P0)
- Remaining/resumed tasks preflight the **effective** worker (`task.workerOverride` when present).
- A valid replacement is not blocked because the original provider became unavailable.

## UX
- Roundtable has exactly one **Send to Hub**, owned by Files. Tooltip still states exact bytes, provenance, no conversation text, draft does not call a model.
- Role preset editor is a compact mini-form: Identity (name + icon preview) → Model → Permissions → Brief → Cancel/Save. The icon catalog opens on demand as a popover.
- Work Queue disables disconnected providers (`(not connected)` stays visible; they are not an ordinary route).
- IndexedDB: a cached failed open can be retried by a later strict write. Ticket image thumbnails revoke their object URLs. Release notes no longer imply the travelling paddle still exists.

## Tests
`npm run test:v6642` plus existing `test:v6641` / `test:v664` / `test:v663` / `test:v6631`.

## Out of scope (v6.6.5)
Interact redesign, persistent sibling chats, GPT image tools, global nav redesign, new providers, Git/PR automation, Test Bench UI, Controlled Dependency Access, paddle resurrection.

## Reissue — Project-file birth binding and reload-safe continuity

Two workflows in the first v6.6.4.2 attempt were still broken behind a green
suite. Both are fixed here, and both regressions now run the production path.

**New Job initialization.** A draft created by ＋ New job was born with
`sourcePolicy: 'none'` from `DEFAULT_SETTINGS`, which is indistinguishable from
the owner pressing **none** — so a Project full of files reported `0 files in
scope`. Drafts are now born bound through `newJobForProject`. The binding is a
policy, not a snapshot: `all-project-sources` re-resolves against the live
Project, while a ticked subset stays frozen to exactly what was ticked, and an
explicit **none** survives creation, a Project switch and a reload. The
regression mounts the real `HubWorkspace` and clicks the real button.

**Reload-safe Build Crew continuity.** A failed post-mutation checkpoint leaves
the durable ledger describing the workspace as it was *before* the change, so
after a reload the task-level drift check saw no changed files and no
fingerprint and read that as "no drift". `resumeContinuityReason` now requires
the live workspace to be accounted for by durable evidence — untouched
baseline, this task's own checkpoint, or the job ledger's fingerprint — and is
the single authority `runTask`, `resumeTaskWith`, `tryAutoFailover` and the
Build Crew panel all consult, so Auto can never start what Resume would refuse.
The regression performs a genuine ledger reload before asserting the refusal.

**Owner reconcile.** `reconcileWorkspaceCheckpoint` (Build Crew → *Reconcile
workspace*) is the only way unproven continuity becomes proven. It reads the
contained copy, records which files it adopted and at which fingerprint as a
checkpoint summary and an `owner-reconcile` receipt, and demands that the
evidence reach storage: if the write fails, nothing is adopted and resume stays
blocked.

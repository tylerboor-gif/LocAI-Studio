# LocAI Studio v6.6.2 — Mission Control Refinement

Baseline: complete v6.6.1 (owner Behold smoke passed). The Behold factory —
producer authority, lineage manifest, deterministic checks, V&V gating, repair
lineage, task-vs-artifact acceptance, review policy — is unchanged and its
v6.6.1 gates stay green (`test:v662` runs them first).

## Lifecycle (src/utils/hubMissionControl.ts)
- **New Job is a state.** Deleting the active never-run draft atomically clears
  active/draft ids, pre-run stage, inspector, artifact stage, sheets and plan
  notices, then shows the composer. Hydration auto-select never overrides an
  explicit New Job and never picks archived jobs.
- **Archive, don't delete.** `archiveJob` / `unarchiveJob` set a navigation flag
  only. Rail groups: Active · Recent (complete) · Archive (collapsible).
  Tasks, artifacts, spend, verification, outcomes, events, ledger and telemetry
  are untouched. Never-run drafts keep destructive Delete.
- **Follow-ups.** `createFollowUpJob(kind: 'chain' | 'revision')` creates a new
  job (same crew and settings, `afterJobId`, `followUpKind`). A revision names the
  source artifact's files as sources, keeps the preset, and its producer mints
  revision N+1 with `derivedFrom` lineage; `artifactInputFiles` includes the
  source files so an edit to one file still assembles the whole artifact. The
  source job and its accepted artifact record never change.
- **Save Plan vs Regenerate with Lead.** `savePlanEdits` is local: validates ids,
  roles, missing/self/cyclic dependencies (`planProblems`), re-designates the
  producer through `designateArtifactProducer` (now shared with `planJob`),
  recomputes the estimate, clears approval and returns to Approve. Planning spend
  alone is not treated as execution. Regenerate is a separate, confirmed paid
  Lead turn. "Update Plan" is gone.
- **Plan graph.** `planGraph` derives longest-path levels, parallel forks,
  producer / verifier / repair roles and problems for the board.
- **Every-task settlement.** `canContinueJob` is true when every task is settled
  but closing review/settlement has not run, so Accept & continue finishes the job.

## Mission Control UI (src/components/HubMissionControlUI.tsx)
- One sheet system (`HubSheet`) and one drawer (`ArtifactInspector`): bounded to
  the viewport, internally scrolled, explicit Close, Escape closes only the
  top-most surface (`useEscape` stack in `hubUiHelpers.ts`).
- Diagnostics sheet: Export safe (default) · Export full · Dismiss (no export).
- Result stage with peer tabs Artifact / WBS / Timeline / Log and ✕ Close
  artifact; header view tabs close the artifact before switching. WBS/Timeline/Log
  are one component (`JobSideViews`) over job state and events; Timeline lists
  state transitions.
- Artifact viewer height follows a dimensions-only `artifact:content-size`
  message from the sandbox (only from its own frame), clamped 360px…usable area,
  Expand up to 4000px.
- Inspector panels: Files (manifest, revision, entry, producing task, written vs
  source), Verification (LocAI checks, V&V evidence with model, repair history,
  owner decision), Lineage (artifact id, revision chain, originating/follow-up jobs,
  transitions).
- Result card: primary Open / Accept / Request revision; secondary Inspect files /
  Verification / Lineage; after Accept → Create revision / Chain a job.
- Plan flow strip on the Board (order, forks, producer/V&V/repair marks, live cycle
  alerts); Review plan scrolls and focuses it.
- V&V with no verdict: "V&V complete · verdict inconclusive" (still non-blocking).
- Board column "Settled"; capability chips use Interact shorthand
  (accent = on, outline = supported/off, 🔒 = unavailable in unattended Hub).

## Visual (src/styles/29-v662.css)
- Height authority: the studio shell's 168px floating-composer reserve no longer
  applies to hub, hub-queue, compare-projects (fill pages), hub-account,
  projects-account, hub-ledger (scroll pages) or Projects. `.hub-main` scrolls
  once; the board keeps a usable minimum. Generate rules (25-v648) untouched.
- Cockpit surfaces, active states, rounded modernized sidebar nav, clearer Global
  Ledger / Lessons Learned / spend panes.

## Fixes found while testing
- Safe diagnostics export embedded whole task objects (worker reports, live
  transcripts) through artifact readiness. Readiness now exports ids and reasons.

## Tests
`npm run test:v662` → v6.6.1 hub-state gates (11) + `tests/v662-mission-control.ts`
(11: plan §33 B–L). Typecheck and production build pass. Prior suites closed by owner.

## Not claimed
Browser/visual smokes, paid provider calls. Earmarked, not started: docs/test
archaeology, Projects redesign, Interact redesign, Level-3 self-healing,
standalone Job Workspace completion.

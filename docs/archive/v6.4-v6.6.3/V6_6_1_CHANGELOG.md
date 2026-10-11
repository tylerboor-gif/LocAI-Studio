# LocAI Studio v6.6.1 — Hub Artifact State Machine + Behold Recovery

Corrective stabilization release. No roadmap work. Baseline: complete v6.6.0.

## Why
The first Behold run (odd-time visualizer) minted the *interface skeleton* task's
files as the final artifact, offered owner Accept before the producer or V&V ran,
turned an unknown verification into "passed" on accept, and then stopped at the
review gate with no automatic continuation. v6.6.1 separates the four authorities
LocAI conflated: plan approval, task review, artifact verification, artifact acceptance.

## Engine
- **Producer authority** (`hubLifecycle.ts`): only the task marked
  `artifactExpectation: interactive-web` (or its repair) may mint the artifact.
  `isOddMeterJob()` no longer grants it; the "wrote HTML" heuristic applies only
  to jobs that designate no producer. Planner picks the deepest *writer* build
  task, never a QA/V&V/Scribe task. Lead `verify` accepted as object or array;
  a declared `interactiveWeb` check designates its task.
- **Lineage manifest** (`artifactInputFiles`): producer + dependency ancestors +
  repairs, plus entry/referenced assets written in this job. Existing files only.
  Used for manifest, checks, repair context and viewer.
- **Revisions change only when bytes change** (content hash in the manifest).
- **Cross-task file visibility**: downstream workers, V&V and repairs can
  `read_file` what earlier tasks in the job wrote (source policy `none` no longer
  makes them blind). Producers and verifiers get explicit briefings; V&V ends with
  `VERDICT: PASS|CONCERNS|FAIL`, stored as model evidence on the lineage.
- **Settlement**: a task stays in Doing until its checks finish; non-gated
  results settle to Done (no permanent Review). Under `final-output`/`off`, a
  failed deterministic contract auto-queues a bounded repair; failed helpers are
  superseded, the ceiling cannot reset.
- **Review policy** replaces the boolean: `final-output` (default; odd-meter and
  lowercase behold), `every-task` (legacy `reviewGate: true`), `off` (legacy
  false). Plan fingerprints unchanged by the migration.
- **acceptTask** is task review only — no `verification ?? 'passed'`, no artifact
  acceptance. **acceptArtifact** is the only writer of `accepted`, legal only when
  `artifactReviewReadiness()` says ready (or the labelled despite-warning path).
  **requestArtifactRevision** re-runs the producer and its dependants with the
  owner's feedback.
- **Final review**: finished work with a candidate artifact pauses as Review
  until the owner decides. `off` completes as "verified · not owner-accepted".
- **Planning ≠ Run**: controllers carry a kind; `isJobRunning` means execution.
- **reconcileJob** no longer promotes task acceptance to artifact acceptance
  (a second copy of the core bug); it reports the contradiction.
- Artifact note metadata merges instead of resetting the unspecified half.

## Runtime and checks
- `composeSrcdoc` preserves `defer`/`async` (moved after body content) and
  `type="module"`; inlines stylesheets only; one doctype. (v650 regression fixed.)
- New checks: module-aware JS syntax, local ES-module imports (cannot load in the
  sandbox), DOM id cross-reference (JS lookups vs HTML ids).
- Odd-meter markers are checked across the assembled artifact, not only index.html.

## Diagnostics
- Structured events on the job (`plan.*`, `task.*`, `artifact.*`, `scheduler.*`).
- `diagnoseHubState()` (read-only) — accepted/unverified, wrong producer lineage,
  sibling artifacts, stopped-with-runnable, review-without-target, etc. Findings are
  recorded after every run and surfaced as a "State check" banner.
- **⇩ Diagnostics** exports a local JSON bundle (names only unless you opt in).

## Mission Control UI
Review selector (composer, rail, preset editor) · Plan-ready card with Approve &
run · Cancel planning · Accept & continue · artifact card states with reasons,
Accept only when ready, Request revision (prefilled with failed checks / V&V
findings), Accept despite warning · V&V verdict line · queued checks listed ·
"Outcome: Not run yet" wording · "Execution preflight: N configuration checks".

## Tests
- New `npm run test:hub-state` (`tests/v661-hub-state.ts`, 11 gates, $0): exact
  Behold regression through production `planJob`/`runJob`, every-task continue,
  no synthesized verification, auto-repair r2 lineage, repair ceiling, planning
  phase + migration, review-off, generic non-odd-meter job, readiness matrix,
  read-only diagnostics, runtime/check contracts.
- `npm run test:v661` = hub-state + v660 + v651 + v650 + v648.
- Gate 0: v6.6.0 typecheck (3 errors) and build restored; v648/v650 pins fixed.
- Legitimate expectation updates: v643 (two source pins → v6.6.1 shape),
  v648 (settings seeding pin), v650 ("accept persists" now uses acceptArtifact).
- Pre-existing, untouched failures (also fail on v6.6.0): v64 (1), v643
  "outcomes at task boundaries" (1), v644 (1), v645 (1), v646 (1),
  `test:regression`. All are stale v6.4.x source/geometry pins, not Hub behaviour.

## Not claimed
Browser smoke · paid provider calls · owner visual acceptance of the artifact.

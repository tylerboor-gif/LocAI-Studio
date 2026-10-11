# BUILD_STATE — v6.6.6 corrective reissue

- Baseline: the supplied v6.6.6 checkpoint
- Version: **6.6.6** (intentionally unchanged)
- Corrective authority: `docs/LocAI_v6_6_6_RELEASE_INTEGRITY_UI_WIRING_TABLATURE_READINESS_BUILD_PLAN.md`

## State

The original v6.6.6 promotion was contradicted by production-source audit and
is retained as historical evidence. Its immutable run is not edited. The next
promoted `docs/qualification/v6.6.6-qualification.*` is the corrective run and
must contain its baseline, candidate, build-plan hash, plan coverage and run ID.

The canonical corrective Full Release run passes:

```
26 Proven · 0 Contradicted · 5 Owner Smoke · 1 Live Canary
Plan coverage: 21/24 proven/accounted · 3 plan-authorized deferments · 0 missing
Qualification level: RELEASE
Release gate: PASS
```

The promoted alias and immutable run live under `docs/qualification/`. The
generated Releases summary is qualification output and is excluded from the
candidate fingerprint, just like the manifest/Markdown it projects.

Implemented in the corrective tree:

- bounded Projects current-chat navigation with an on-demand picker;
- Test Bench profiles, staged Baseline/Build Plan file intake, canonical local
  runner control, immutable reports, and fail-closed manifest authority;
- Repository intake that preserves Output and activates the contained code job;
- npm-only Controlled Dependency Access with exact pinned request, separate
  owner approval, fixed registry, script-free acquisition, and persisted receipt;
- canonical Audio Clip Source UI, deterministic PCM WAV range materialization,
  explicit task audio scope, exact worker catalog, real Hub-to-Gemini and
  Hub-to-GPT-Audio-1.5 wire fixtures, and no hidden substitution;
- Interact, Projects and Roundtable outcome joins at real settlement callsites;
- `tablature.md` artifact registration with exact source/range lineage;
- current-version Releases/qualification authority and supersession history.

## Verification boundary

The builder runs deterministic $0 suites, typecheck, production build, and the
Test Bench qualification. The builder does not run a browser, use the owner's
machine, or call paid providers. Owner visual checks and the one paid musical
canary remain in `docs/V6_6_6_OWNER_SMOKE.md`.

## Explicit corrective-plan deferments

- local folder intake (§2.3); ZIP and prepared repository remain supported;
- Gemini Interactions/shared streaming modernization (§2.4);
- musical accuracy as a machine release gate (§2.5).

## Resume authority

Git commits and named checkpoint ZIPs are the recovery points. The release is
ready for final packaging after one identity-consistent promotion run and a
final production build of that promoted summary.

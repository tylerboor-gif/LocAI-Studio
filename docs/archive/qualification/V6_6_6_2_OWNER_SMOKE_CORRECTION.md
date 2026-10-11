# v6.6.6.2 owner-smoke correction qualification

Date: 2026-09-21  
Initial corrective implementation: `434fcefb71d2901c55187902db0f74b74a080ded`  
Owner-smoke reissue implementation: `ddd05c4ba4d2e83b4a5a0bd8a682fb784ea0aeb4`  
Current candidate identity: `6e6541e084d620cc5f322f1a58080369cdb95f3bb9a49062cb38784b3881abbe` / 878 normalized files

## Authority

This is a focused corrective qualification layered on the previously promoted Full Release Bench run `bench_muafaq4t`. It does not rewrite that historical run or claim that its candidate fingerprint covers later bytes. Per owner direction, the already-passed live tree was not subjected to another broad historical-suite or Full Release Bench run. Qualification here is limited to the two final owner-smoke corrections and the exact production paths they changed.

## Corrective scope

- Audio clip materialization now uses the generic Hub job workspace for Standalone and project-bound non-code jobs; it does not require or create `job.codeJob`. An explicit code job continues to use the same generic audio-derivative authority without creating another code workspace.
- Start Over preserves repository input by contract and makes that durable binding visible in Draft. Remove Repository explicitly clears the repository/code-job identity together without restaging.

## Focused evidence

| Check | Result |
|---|---|
| `npm run test:v6661-audio` | PASS — physical contained WAV, hash/provenance, Standalone and project-bound non-code coverage, code-job identity unchanged |
| bundled `tests/v6662-hub-lifecycle.tsx` | PASS — preserved repository is visible after Start Over and removable as one identity |
| `npm run test:v6661-recovery` | PASS — generic job-workspace CDA acquisition/materialization path |
| `npm run typecheck` | PASS |
| `npm run build` | PASS — v6.6.6.2 built application |
| built-artifact inspection | PASS — corrected materialization route and repository UI contract are present in `dist` |

No provider calls and no browser smoke were performed. The owner-smoke Tablature path is ready for owner verification; this record does not claim the owner performed that smoke.

## Owner-smoke reissue evidence

- The exact three-turn route is covered: audio analysis → GPT-Audio with the selected clip; playable-tab drafting → GPT-Audio with the same clip; text-only follow-up → text-capable worker without audio.
- A stale/manual text-only GPT-Audio assignment is rejected by local preflight and again at the worker boundary with zero provider dispatches.
- Tablature file ownership is explicit: analysis cannot opportunistically mint `tablature.md`; the drafting task owns it.
- The exact lifecycle transition is covered: blocked active attention → Stop → durable owner-stopped phase with blocker/evidence/spend preserved and attention cleared → Reopen with unresolved blocker attention restored.
- `npm run test:v6661-audio`, the bundled `tests/v6662-hub-lifecycle.tsx`, `npm run typecheck`, and `npm run build` passed. No provider call or browser smoke ran.

## Output-authority corrective reissue

- Standalone/job-output and Project-output file checks now read the same durable store used by execution; a decoy file in the other store cannot satisfy the check.
- Approval refuses contradictory hidden verifier metadata, while newly planned checks are normalized to the selected output authority.
- Review discovers produced files through that same resolver and exposes open/download actions even after a failed check.
- Generated text-only repairs are routed away from GPT-Audio; the existing worker-boundary guard proves zero provider dispatch for any stale invalid assignment.
- Project selection synchronizes the default output target, and Mission Control has one Stop action plus sticky job title/spend/progress and Lead-planning activity state.
- Closure is intentionally limited to the new focused output-authority regression, the immediately adjacent lifecycle/audio contracts, typecheck, production build, package hygiene and tested/package fingerprint equality. No provider call, browser smoke, historical-suite repair or Full Release Bench is part of this reissue.

| Corrective closure check | Result |
|---|---|
| bundled `tests/v6662-owner-smoke-reissue.ts` | PASS |
| bundled `tests/v6661-audio.ts` | PASS |
| bundled `tests/v6662-hub-lifecycle.tsx` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| prior output-authority candidate identity | `12f8ef42741f4368f324afcd1c8b3d16c9c5bfd606a99b362ad9b40c46867fcf` / 877 normalized files |

## Final presentation-only reissue

Job title/status and progress are confined to the sticky translucent Mission
Control header; the global scoreboard no longer repeats job state. The same
authority-backed Outputs component now mounts once in the Board right rail and
uses the shared file card for preview/download. No execution, verification,
routing, lifecycle, Self-Build or Self-Heal authority changed. Qualification is
limited to `tests/v6662-hub-presentation.ts`, typecheck, production build and
package hygiene/identity equality; no provider call, browser smoke or Full
Release Bench is authorized for this reissue.

| Presentation closure check | Result |
|---|---|
| bundled `tests/v6662-hub-presentation.ts` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| tested candidate identity | `6e6541e084d620cc5f322f1a58080369cdb95f3bb9a49062cb38784b3881abbe` / 878 normalized files |

## Packaging rule

The reissued owner archive must be built from this committed continuation tree, exclude `.git`, `node_modules`, and `.locai`, include the built app, and recompute to the current candidate identity above. A mismatch is not deliverable.

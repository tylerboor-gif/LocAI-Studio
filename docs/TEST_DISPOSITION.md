> v6.8.8.3 G5 (rule 19): swept every test for pins on code this build deleted or replaced (Forge, `src/pages/Home.tsx` and the xAI Welcome overlay, the GPT, Gemini and Kimi home pages, `TestPlans.tsx`, the 'ty' chrome, the `hub-test-lab` page, the experiment lifecycle UI). **No test file is deleted.** No test imports a deleted file (checked by `git grep` over `tests/` and `scripts/*.test.mjs`; every `src/` or `scripts/` path a test names exists, apart from fixture strings). The pins were already rewritten in their gates; listed here as rewritten, v6.8.8.3 G5: `tests/mounted-ui/about-locai.tsx` (pinned to deleted Forge code: now asserts `ForgeImage.tsx` and `utils/forge.ts` stay gone and Forge/Comfy links open the retired notice); `tests/mounted-ui/taui-stage.tsx` (pinned to the replaced experiment lifecycle fact); `tests/mounted-ui/v6863-test-lab-nav.tsx` (Test Lab left the Hub: nine pages, retired view ids); `tests/mounted-ui/app-root.tsx` (`v6883.b.app_saved_and_retired_pages_redirect`: a saved `hub-test-lab` opens its new page); `tests/live-session/v6883-gate-a.ts` (saved `gpt-home`, `gemini-home`, `kimi-home` open `<provider>-chat`). No protected-invariant test was removed or weakened. `HELD_TESTS` is empty; the two `KNOWN_FAILING` entries (`v6875-gate8`, `v6821-contained-profile`) are Hub items, not pinned to retired code.

> v6.8.7.3 (D10) cleanup: the old evidence left the tree for the archive branch `archive/evidence-pre-v6873`. No test file was deleted. Three kept tests changed so they stand without the removed folders: `evidence-integrity.ts` reads a trimmed manifest from `tests/support/fixtures/qualification/`; `full-release-execution.ts` checks the retired runners stay out of `scripts/` instead of checking the archive copy; `v6843-evidence-hygiene.ts` (Privacy) now asserts nothing under `docs/qualification` is tracked or left in the work tree instead of hashing the historical tree (19.2 s to about 0.2 s). `remote-lane.ts` also checks that build plans and legacy artifacts stay out of the checkpoint zip. The paperwork script `scripts/check-current-authority.py` was removed. The repository hygiene check (`scripts/check-no-artifacts.mjs`) now runs first in the quick lane. Report: `docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md`.

> v6.8.7 recovery: both #102 vision tests return to blocking status. Their launcher fixtures omitted `/tai/triggers/notices` and returned `{ok:true}`; the trigger wrapper failed before any look. Supplying the real empty `{notices:[]}` response restores all existing capture, hash-binding, Stop and retention assertions. Focused production-mounted checks pass; historical 404/411 evidence stays unchanged. The original disposition below is historical where it calls these tests held.

> Grid modernization (2026-11-17, branch `claude/grid-modernization`): where each test can run, and how each known
> failure was settled, one cause each, are in [Where tests run, and the known failures](#where-tests-run-and-the-known-failures-grid-modernization-2026-11-17)
> at the end of this page. Five checks of Grok-template documents were removed with Ty's yes; nothing else was removed,
> held or weakened. `v6873-desk-routing` (question 4) was `KNOWN_FAILING` until v6.8.8 U2, which fixed the cause; it passes, unchanged.

# Test disposition and execution tiers (v6.8.6.4 Gate 2, reissue 1)

**Status: APPROVED by Ty at Owner Stop A (2026-11-07), including the 13 deletions and the tiers. Carried out in Gate 3:**
- the 13 deletions are recorded in `suites.ts` as `RETIRED_TESTS`;
- the 12 rewrites pass;
- the 2 held tests are tracked in #102;
- tiers are data in `suites.ts`, and the quick lane is `scripts/quick-lane.mjs`.

The table below is the approved record. This reissue replaces the first table (commit `1515487`), which gave one label and made 360 of 395 tests "Core, always runs."

Every test file now has two independent labels:

1. **Disposition** (does the test stay?): **Keep**, **Rewrite**, **Hold** (Investigate / Hold), or **Delete**.
2. **Execution tier** (when does it run?):
   - **Always-on:** the critical preflight that runs automatically on every build.
   - **Change-impact:** runs automatically only when the build changes something the test imports directly.
   - **Milestone:** runs only in the milestone lane: before a merge, when the quick lane escalates, or when Ty asks.

A valuable test does not have to run on every build. Keeping it and running it often are separate decisions.

## The numbers

All times are measured, not estimated. Per-file times are compile plus run from the v6.8.6.3 Gate H full grid on GitHub's Linux runner ([run 42295435120](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42295435120)): 395 files, 938 s of test time, a 940 s wall clock. The fixed quick-lane steps were timed on this build's Linux container.

| Execution tier | Files | Test time if all ran | Protected-invariant files |
|---|---|---|---|
| **Always-on** (every build) | **25** | **8.5 s** (11.7 s wall, run locally: 25/25 pass) | 25 |
| **Change-impact** (only when touched) | **319** | 667.3 s in total, but a typical change selects 0–5 files (table below) | 256 |
| **Milestone** (on purpose) | **38** | 257.4 s | 4: the 2 held vision tests, `v6821-contained-profile` (146 s, contract covered elsewhere) and `tai-perf` (keyword tag only) |
| Deleted in Gate 3 | 13 | 5.1 s | 0 |
| **Total** | **395** | 938 s | |

| Disposition | Files |
|---|---|
| Keep | 366 |
| Rewrite | 12 |
| Hold | 4 |
| Delete | 13 |

### Quick-lane runtime

The fixed part runs on every build:

| Step | Time |
|---|---|
| Typecheck (`tsc -b`, cold) | 46.2 s |
| Build | 53.5 s |
| Preflight (metadata, claims, version) | 4.6 s |
| Probe-kit fixtures (`npm run probe:test`) | 1.3 s (84 s by v6.8.7.2; 24 s after the v6.8.7.3 fix) |
| The 25 always-on tests (wall, sequential) | 11.7 s |
| **Fixed total** | **about 117 s (2.0 min)** |

On top of that, the change-impact tests the change selects. These are the real numbers for the changes this build will make:

| Change | Directly selected (default) | Time | Transitive set (escalation path) |
|---|---|---|---|
| Docs only: `docs/TESTING.md` | 0 | 0 s | 0 files, 0 s |
| Gate 4 speaking fix: `src/utils/tai/sessionProtocol.ts` | 53 | 153.9 s | 59 files, 181.1 s |
| Gate 4 camera fallback: `src/utils/tai/lookMedia.ts` | 1 | 0.6 s | 17 files, 67.9 s |
| Gate 5 Native capabilities page: `src/components/NativeCapabilitiesLab.tsx` | 1 | 1 s | 12 files, 46.7 s |
| Gate 5 TAI Voice page: `src/components/TaiVoiceStudio.tsx` | 0 | 0 s | 11 files, 45.6 s |
| Gate 6 TTS backend: `scripts/locai-tts-service.mjs` | 5 | 25.2 s | 51 files, 224.6 s |
| GitHub write path: `scripts/github/mutations.mjs` | 2 | 1.3 s | 2 files, 1.3 s |
| Hub scheduler: `src/utils/hub.ts` | 95 | 183.1 s | 126 files, 236.8 s |
| Lockfile: `package-lock.json` | — (broad trigger) | **ESCALATE** to milestone | — |

So a quick lane takes about **2 minutes** for documentation or a single-page UI change, and about **4½–5 minutes** for the two widest files in the codebase (`sessionProtocol.ts`, `hub.ts`). The current full grid is about **16 minutes** of test time plus setup.

## Rules that keep it safe (fail closed, never a silent pass)

1. **Always-on covers every protected area** on every build: Security (4 files), Financial (5), Privacy (3), Governor (10), and test integrity (3). The reason for each file is in the full table.
2. **Change-impact selects by direct import.** A test is selected when the change touches the test file itself, a file the test imports by name, or a file imported by a `tests/support/` helper it uses. A test that reads a documentation or CSS file by path is selected when that file changes (the runner's literal-path record).
3. **Escalation rules.** Each of these makes the quick lane report **ESCALATED, milestone run required** instead of PASS:
   - **E1, broad change:** `package.json`, `package-lock.json`, the test runner, `suites.ts`, the shared test harness, `tsconfig*` or `vite.config.ts`. For example, the DEP02 Vite bump always escalates.
   - **E2, no direct coverage:** a changed `src/` or `scripts/` file that no always-on or change-impact test imports directly. The lane runs that file's transitive set instead (for example the TAI Voice page: 11 files, 45.6 s). If no test reaches the file at all, the lane reports **UNCOVERED** and is not a pass until a test is added.
   - **E3, protected module changed:** the dispatcher and approvals, spend/budget/pricing (the runner's existing CRITICAL_TRIGGERS list), `launcher-boundary`, `scripts/github/`, `scripts/remote/`, consent and egress modules. The lane also runs the transitive set of protected tests for that file.
   - **E4, over budget:** if the selected set exceeds 240 s, the protected tests run first and the result is ESCALATED.
4. **Known failures stay visible.** Rewrite rows fail until Gate 3 rewrites them. `v6834-behavior-runtime` fails until the Gate 4 fix. They are reported as FAIL, never skipped.
5. **The milestone lane runs at least once per build,** on the exact candidate SHA before Owner Stop C and the merge decision. It also runs whenever a quick lane escalated.
6. **Gate 3 prerequisite (found while measuring).** The runner currently marks all 395 tests as "may read any file" (`scope: tree`). The cause is one unvalidated runtime-dependency declaration in `tests/support/evidence.ts`. As a result, its own `--changed-since` selection runs every test on any change. Gate 3 must fix that declaration and add the direct-import selection plus rules E1–E4 to `scripts/test-impact.mjs`, with fixture tests. Until then, the quick lane must be selected by hand.

## Owner answers applied (2026-11-07)

1. **Test Bench is still used and vital for self-builds:** the 7 Bench / Build From Plan / Self-Build rows are **Keep** (change-impact).
2. **Laya is retired and removed:** `laya-governor.ts` and `laya-result-truth.tsx` are **Delete**. Laya source code is still in the tree (`src/utils/governor/laya*.ts`, `scripts/locai-governor-worker.py`, Decision Lab). Removing it is a separate decision and is not part of this build's scope.
3. **Fix the speaking bug in Gate 4:** `v6834-behavior-runtime.tsx` is **Keep** (change-impact). The test is right, and the code gets fixed.
4. **Separate tracking issue for receipts:** created as [#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101). The probe list now points there.

## The 20 v6.8.6.3 full-grid failures

Each was re-run on Linux and diagnosed one by one. The network-call causes were confirmed by logging the calls.

| File | Kind of failure | Disposition | Tier |
|---|---|---|---|
| `bench-integrity/owner-plan-authority.ts` | Paperwork | **Delete** | — |
| `bench-integrity/plan-intent.ts` | Paperwork | **Delete** | — |
| `bench-integrity/v6842-engineering-handoff.ts` | Paperwork | **Delete** | — |
| `bench-integrity/v6842-r1-engineering-handoff.ts` | Paperwork | **Delete** | — |
| `live-session/tai-persona-registry.tsx` | Scan-scope drift | **Rewrite** | Change-impact |
| `live-session/v6834-behavior-runtime.tsx` | Actual regression (Gate 4 fixes the code) | Keep | Change-impact |
| `live-session/v6862-closeout.ts` | Paperwork | **Delete** | — |
| `mounted-ui/app-root.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/native-capabilities-lab.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/tai-companion.tsx` | Enduring contract, allowlist drift | **Rewrite** | Change-impact |
| `mounted-ui/tai-composer.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/tai-rail-legibility.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/tai-vision-evidence.tsx` | Unclear: selector drift or lifecycle change | **Hold** | Milestone |
| `mounted-ui/tai-vision-turn-evidence.tsx` | Unclear: selector drift or lifecycle change | **Hold** | Milestone |
| `mounted-ui/taui-stage.tsx` | Wording drift | **Rewrite** | Change-impact |
| `mounted-ui/test-lab.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/v6853-tai-host-lifecycle.tsx` | Contract wording vs. new by-design behavior | **Rewrite** | Change-impact |
| `mounted-ui/v686-deliberating.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/v6861-scribe-ui.tsx` | Fixture drift | **Rewrite** | Change-impact |
| `mounted-ui/v6861-voice-studio.tsx` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | **Rewrite** | Milestone |

- **Five mounted-UI failures share one cause** (app-root, tai-composer, tai-rail-legibility, test-lab, v6853-tai-host-lifecycle). Since v6.8.6.3, the TAI host polls the local launcher and stops the triggers runner on unmount. Old fixtures count those loopback calls as "sent". The fix is to answer the polls in the fixtures and keep counting provider calls at zero.
- **Copy bug for Gate 5:** the Apple voice pill's label reads "Voice voice: Voice unavailable."

## Rules this table follows

- Every row has a one-line reason for its disposition. The tier column says why it runs when it does.
- **Protected invariants** (Security, Financial, Privacy, Governor) are never Delete. Every protected file is always-on or change-impact, except the 2 held vision tests (milestone, as the plan requires for holds), `v6821-contained-profile.ts` (146 s) and `tai-perf.ts` (a speed benchmark tagged Privacy only by keyword). Look-media retention stays covered in change-impact by `storage-integrity/tai-look-media.ts`; the contained-build contract by `v6821-contained-large-build.ts`.
- **Invariant tags lean inclusive.** They were assigned from claim IDs, headers and source references, then reviewed by hand for every non-Keep row and every always-on row. Over-tagging moves a test from milestone to change-impact, which costs nothing unless its code changes.
- **Milestone-only means:** held; an end-to-end benchmark canary; slower than 5 s and not protected; or a mounted presentation/composition test that guards no invariant. These still run before every merge.
- **Delete** (13): paperwork that reads old documents or checks that an old build's temporary smoke panel was removed, plus the two Laya tests. None guards a protected invariant or is the only protection for a house rule.

## Full table

Time = compile + run in the Gate H grid. ✗ = failed in that grid.

Each section heading counts the test files in the tree at v6.8.7.3 (457 in all), with tiers as `suites.ts` assigns them; "delete" counts the rows below marked deleted. Files added since this table was approved that have no row below take their tier from `suites.ts`.

### artifact-contracts (13 files: 1 always-on, 12 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `causal-repair.ts` | Keep | Change-impact | Security, Financial | 4.1 s | Protects: repair the cause, not the symptom. |
| `deliverables.ts` | Keep | Change-impact | Security, Governor | 2.4 s | Protects: generalized deliverable contract, through the real scheduler. |
| `execution-binary-roundtrip.ts` | Keep | Change-impact | Governor | 0.4 s | Protects: document byte roundtrip. |
| `owner-exception-eligibility.tsx` | Keep | Change-impact | Governor | 0.6 s | Protects: t mv1fog38 0; t repair mv1fy2zm hlq; t repair mv1g1j6j e49. |
| `owner-verification-exceptions.ts` | Keep | Change-impact | Governor | 0.4 s | Protects: native verification requires no hosted authority; root titles ceiling attention; qualified owner completion preserves raw failures. |
| `repair-bookkeeping.ts` | Keep | Change-impact | Governor | 3.2 s | Protects: repair artifact bookkeeping. |
| `sim-not-run-fails-the-file.ts` | Keep | Always-on | Governor | 0.5 s | **Always-on:** NOT RUN is never a PASS. Protects "NOT RUN is never a PASS" for Swift simulations. |
| `stabilization-baseline.ts` | Keep | Change-impact | — | 0.4 s | Protects current behavior of stabilization-baseline.ts. |
| `tablature-handoff.ts` | Keep | Change-impact | Governor | 10.5 s | Protects: tablature smoke closure, deterministic (§12.7). |
| `tablature-obligations.ts` | Keep | Change-impact | — | 2.8 s | Protects: analysis obligations ≠ deliverable obligations. |
| `v6821-canary-closeout.ts` | Keep | Change-impact | Financial, Privacy, Governor | 0.9 s | Protects: regression built from the owner's real Hosted Shell canary (tests/fixtures/v682-hosted-shell-canary.ts). |
| `verification-evidence-compat.tsx` | Keep | Change-impact | Governor | 0.5 s | Protects: PASS / FAIL / UNVERIFIED / INVALID / NOT RUN over EXISTING job records, without mutating history and without inferring success from task completion. |
| `verification-truth.ts` | Keep | Change-impact | Security, Governor | 0.3 s | Protects: typed preapproval; original and repaired file contract; real observer mismatch and invalid. |

### artifact-runtime (9 files: 0 always-on, 9 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `acceptance-condition-wait.ts` | Keep | Change-impact | — | 0.2 s | Protects: bounded condition-based assertion waits in host acceptance scripts (HX-502 root cause: fixed sleep). |
| `blind-acceptance.ts` | Keep | Change-impact | Governor | 0.3 s | Protects: generic observer rejects self asserted success; freeze and bounds; exact contract and revision reuse. |
| `capability-substrate.ts` | Keep | Change-impact | Security, Privacy | 0.1 s | Protects: Artifact Runtime II substrate: an explicit capability space (enabled / host-mediated (v6.6.6.8) / reserved / unknown), structured denials, a…. |
| `package-export.ts` | Keep | Change-impact | — | 0.4 s | Protects: pinned bytes and safe metadata. |
| `runtime-ii-host.ts` | Keep | Change-impact | Security, Financial, Governor | 0.4 s | Protects: v6.6.6.8 AR2-01…07 + addendum §4/§5/§8 — the Runtime II host bridge, driven through the REAL guest shim over a REAL MessageChannel (tests/support/…. |
| `runtime-ii-live-wiring.tsx` | Keep | Change-impact | Security, Financial | 0.4 s | Protects: production wiring: the mounted permission card shows what leaves the machine / scope / estimate state / effective ceiling; the owner's answer…. |
| `runtime-ii-reissue.ts` | Keep | Change-impact | Security, Governor | 2.5 s | Protects: Workstream A: the Chess smoke's crash seam. |
| `viewer-stage.tsx` | Keep | Change-impact | — | 0.4 s | Protects: artifact viewer: Expand fills the workspace, one scroll owner, boot gate, persistent mount, honest lifecycle receipts. |
| `website-preview.tsx` | Keep | Change-impact | Security | 2.6 s | Protects: Artifact Runtime II website preview (§17.5), on Slice 0. |

### bench-integrity (19 files: 2 always-on, 9 change-impact, 0 milestone, 8 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `amended-authoring-claims.ts` | **Delete** | — | — | 0.3 s | Paperwork: grades the frozen v6.7.9.1 amended plan's 59 claims. Historical contract text, not product behavior. |
| `build-contract.ts` | Keep | Change-impact | — | 0.5 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. LocAI's own Test Bench release contracts (plan + addendum). |
| `candidate-download.tsx` | Keep | Change-impact | — | 0.7 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. Build From Plan "Download candidate ZIP". |
| `evidence-integrity.ts` | Keep | Always-on | Governor | 0.1 s | **Always-on:** Source-text checks are downgraded, never count as behavior. Protects the evidence harness: source-text checks are downgraded and never count as behavior. v6.8.7.3: its report-rendering check reads a trimmed manifest fixture (`tests/support/fixtures/qualification/`). |
| `full-release-execution.ts` | Keep | Change-impact | — | 1.5 s | Protects "a release run executes every suite it names; empty suites are UNQUALIFIED". Gate 3 changes which suites block a release; update in the same commit. v6.8.7.3: checks the retired runners stay out of `scripts/` (the archive copy left the tree). |
| `owner-plan-authority.ts` ✗ | **Delete** | — | — | 0.2 s | Paperwork (named in the plan): checks old build-plan and BUILD_STATE wording. Reads documents, not behavior. |
| `package-hygiene.ts` | Keep | Change-impact | Privacy | 16.4 s | Protects the release package: no local state or secrets in the archive, fingerprint matches. |
| `permanent-suites.ts` | Keep | Always-on | Test integrity | 0.2 s | **Always-on:** Suite registry valid; no version piles. Protects the suite registry (permanent suites, no version piles). Gate 3 edits `suites.ts`; update this test in the same commit. |
| `plan-intent.ts` ✗ | **Delete** | — | — | 0.2 s | Paperwork (named in the plan): cross-checks claim IDs against historical v6.7.x plans and changelogs. Note: passes locally on this clone but failed in the Gate H grid. |
| `qualification-efficiency.ts` | Keep | Change-impact | Governor | 5.8 s | Protects the test runner itself: never claims a pass it did not observe (house rule 4 applied to tests). |
| `reissue-flow.ts` | Keep | Change-impact | — | 0.6 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. same-version corrective reissue through the Bench CLIs (bench-run + release-package). |
| `self-build-manifest.tsx` | Keep | Change-impact | — | 0.5 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. Self-Build Markdown contract vs. structured manifest drift. |
| `v681-claim-traceability.ts` | **Delete** | — | — | 0.3 s | Paperwork: v6.8.1 plan-ID to test-ID traceability over committed claim-delta documents. |
| `v6821-claim-traceability.ts` | **Delete** | — | — | 0.2 s | Paperwork: v6.8.2.1 plan/delta/BUILD_STATE wording traceability. |
| `v684-engineering-handoff.ts` | **Delete** | — | — | 0.2 s | Paperwork: v6.8.4 handoff manifest and owner-deferral wording. |
| `v6842-engineering-handoff.ts` ✗ | **Delete** | — | — | 0.2 s | Paperwork (named in the plan): v6.8.4.2 handoff receipts; fails because `git show` of an old commit is absent from the clone. |
| `v6842-evidence-packaging.ts` | Keep | Change-impact | — | 0.3 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. engineering evidence packaging (engineering-package.py), used by the old handoff process. |
| `v6842-r1-engineering-handoff.ts` ✗ | **Delete** | — | — | 0.2 s | Paperwork (named in the plan): v6.8.4.2 R1 handoff receipts; same `git show` failure. |
| `v6843-evidence-hygiene.ts` | Rewrite (v6.8.7.3) | Change-impact | Privacy | 0.2 s | Protects house rule 8: new run output goes outside the tree, and nothing under `docs/qualification` is tracked or left in the work tree. (Until v6.8.7.3 it hashed the historical tree, 19.2 s; that tree is now on the archive branch.) |

### benchmark-canaries (6 files: 0 always-on, 5 change-impact, 1 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `behold-svg.ts` | Keep | Change-impact | Governor | 1.7 s | Protects: `$0` canary: behold · seven-beat SVG, plus the canonical benchmark contract's own guarantees (planned benchmarks are not runnable; the provenance…. |
| `chess-owner-path.ts` | Keep | Change-impact | Security, Governor | 0.3 s | Protects: the OWNER-PATH canary (distinct from the Runtime-II API canary): real controls, real DOM submit event, the production document composition +…. |
| `chess-vs-grok.ts` | Keep | Milestone | — | 1.3 s | *Milestone: end-to-end benchmark canary.* Protects: v6.6.6.8 AR2-08 + addendum §6/§7/§8 — Chess vs Grok. |
| `runtime-verifier-truth.tsx` | Keep | Change-impact | Security, Governor | 0.9 s | Protects: used capability closure; production runner success path; self test truth never collapses. |
| `tablature.ts` | Keep | Change-impact | Privacy | 2.0 s | Protects: `$0` canary: Tablature benchmark plumbing. |
| `website.tsx` | Keep | Change-impact | Governor | 0.9 s | Protects: `$0` canary: Tiny stateful website benchmark. |

### exact-models (6 files: 0 always-on, 6 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `frontier-contracts.ts` | Keep | Change-impact | — | 0.2 s | Protects: first-class exact contracts for the four frontier models. |
| `gemini-capability-authority.tsx` | Keep | Change-impact | Security, Governor | 0.4 s | Protects: matrix matches official table; unknown and alias get no control; alias never inherits neighbour rules. |
| `gemini-profile-authority.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: audio worker reads profile authority; curated facts survive catalog seeding; pricing is the exact resolver. |
| `model-census.ts` | Keep | Change-impact | — | 0.3 s | Protects: every model resolves; fallthrough is unknown; representative truth. |
| `sonnet-5-5-contract.ts` | Keep | Change-impact | Financial | 0.3 s | Protects: exact contract facts; family rules never override an exact contract; no borrowed prices. |

### hub-execution (16 files: 0 always-on, 15 change-impact, 1 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `502-complete-job.tsx` | Keep | Change-impact | — | 4.4 s | Protects a complete Hub job end to end. Listed as KNOWN_NONDETERMINISTIC (HX-502); always executed, never reused. |
| `composed-recovery.tsx` | Keep | Change-impact | Security, Governor | 7.7 s | Protects: no post approval crew expansion; owner stop never resumes; execution mismatch typed not transport. |
| `durable-ownership.ts` | Keep | Change-impact | Security | 0.1 s | Protects: atomic epoch fencing. |
| `gate-b-lifecycle.tsx` | Keep | Change-impact | Governor | 0.5 s | Protects: Hub lifecycle and research handoff (HU-15, HU-16, C-03, C-04, NM-04). |
| `hosted-shell-export.tsx` | Keep | Change-impact | Financial, Governor | 0.4 s | Protects: OpenAI Hosted Shell: build scratch is not the artifact. |
| `job-level-live.tsx` | Keep | Change-impact | Governor | 0.9 s | Protects: job-level provider calls are LIVE activity; Stop appears only while something genuinely cancellable is active. |
| `output-coverage.tsx` | Keep | Change-impact | Security, Financial, Governor | 1.3 s | Protects: native admission preserves approved requirement; mounted coverage uses dispatch eligibility; truncated never complete. |
| `owner-revision-reconciliation.tsx` | Keep | Change-impact | Governor | 1.4 s | Protects: P0 OWNER-FLOW RELEASE GATE: the failed Tesseract owner smoke, reproduced through the production planner ingestion → semantic execution-intent…. |
| `parallel-attempts.tsx` | Keep | Change-impact | Security, Financial, Privacy, Governor | 1.8 s | Protects: parallel execution truth, through the REAL scheduler. |
| `recovery-bounds.ts` | Keep | Change-impact | Security, Governor | 0.4 s | Protects: recovery durable history and preflight parity; retry hint bounded. |
| `retained-handoff.tsx` | Keep | Change-impact | — | 0.8 s | Protects: retained contracts, proven on the real mounted Hub. |
| `structured-protocol-boundary.tsx` | Keep | Change-impact | Security, Financial, Governor | 1.0 s | Protects: Hub structured-protocol boundary, host-owned verifier identity, one bounded repair per stage, repair spend as its own canonical economic requests,…. |
| `typed-estimates.tsx` | Keep | Change-impact | Financial | 0.5 s | Protects: the Hub's typed, evidence-backed estimate. |
| `v6821-contained-large-build.ts` | Keep | Change-impact | Security | 10.7 s | Protects: permissioned contained vite alternative. |
| `v6821-contained-profile.ts` | Keep | Milestone | Security | 146.2 s | *Milestone: 146 s (whole-LocAI offline contained build). Its protected contract keeps change-impact coverage through `v6821-contained-large-build.ts` (10.7 s)..* Protects: full locai offline contained profile. |
| `v6842-cold-hydration.ts` | Keep | Change-impact | Financial | 0.4 s | Protects: cold wallet readiness then noop notifications; stale async samples do not cross epochs. |

### live-session (139 files: 11 always-on, 114 change-impact, 1 milestone, 13 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `apple-bridge.ts` | Keep | Change-impact | Security | 0.7 s | Protects: Apple local speech path, end to end over REAL loopback HTTP to the launcher's guarded /tai/speech/* routes and a real child helper process (the…. |
| `apple-interruption-boundary.ts` | Keep | Change-impact | Governor | 0.3 s | Protects: discovery independent of capture not malformed empty; provisional vs confirmed interruption and heard truth. |
| `grok-broker-taxonomy.ts` | Keep | Change-impact | Security, Financial | 0.3 s | Protects: Grok credential path keeps launcher / broker / transport / upstream / malformed failures distinct. |
| `launcher-resilience.ts` | Keep | Change-impact | Security, Governor | 0.6 s | Protects: a broken speech pipe must never kill the shared launcher. |
| `laya-governor.ts` | **Delete** | — | — | 1.0 s | Owner (2026-11-07): Laya is retired and removed. the local Laya Governor (retired from active use in v6.8.3.3, plumbing kept). Note: Laya source (`src/utils/governor/laya*.ts`, `scripts/locai-governor-worker.py`) is still in the tree; removing it is a separate decision. |
| `laya-result-truth.tsx` | **Delete** | — | — | 1.3 s | Owner (2026-11-07): Laya is retired and removed. Laya result truth in Decision Lab (retired model). Note: Laya source (`src/utils/governor/laya*.ts`, `scripts/locai-governor-worker.py`) is still in the tree; removing it is a separate decision. |
| `local-model-retirement.tsx` | Keep | Change-impact | — | 1.1 s | Protects: GOV-03 (#14): Laya retired from active use; since v6.8.7.2 the Hub offers no local (Ollama) worker. |
| `session-contract.ts` | Keep | Always-on | Security, Financial, Privacy, Governor | 0.3 s | **Always-on:** Session contract: stale epochs, heard boundary, paid gate. Protects: TAI session contract. |
| `tai-acceptance-loop-b.ts` | Keep | Change-impact | Privacy, Governor | 7.9 s | Protects: the Acceptance checks the owner runs after M3–M5: Apple model (readiness, typed decision, streamed answer, cancel), telemetry (last record has…. |
| `tai-ambient.ts` | Keep | Change-impact | Security, Governor | 6.7 s | Protects: ambient listening and Always on, end to end against the fixture LocAI Voice twin and the real launcher routes: ambient capture needs the owner's…. |
| `tai-apple-brain.ts` | Keep | Change-impact | Governor | 1.2 s | Protects: Apple Intelligence as a brain, against the fixture broker through the real launcher routes. |
| `tai-apple-governor.ts` | Keep | Change-impact | — | 0.9 s | Protects: Apple's on-device model as a Governor candidate (fixture LocAI Senses through the real launcher routes), Governor preferences for the first pass,…. |
| `tai-ended-by.ts` | Keep | Always-on | Privacy, Governor | 0.1 s | **Always-on:** A reply cut off by ending the session is never shown as a barge-in. Protects: a reply cut off by ending the session is never presented as a barge-in. |
| `tai-look-intents.ts` | Keep | Change-impact | — | 0.4 s | Protects: conversational vision. |
| `tai-memory.ts` | Keep | Change-impact | Financial, Privacy, Governor | 0.9 s | Protects: TAI's memory out of the browser, end to end: launcher routes and node:sqlite store, apple-nl embeddings through the fixture LocAI Senses under the…. |
| `tai-model-config-wire.ts` | Keep | Change-impact | Governor | 4.3 s | Protects: model-card settings reach the exact wire, and receipts record what was actually used. |
| `tai-native-broker.ts` | Keep | Change-impact | Governor | 2.5 s | Protects: native broker protocol conformance and supervision, against the fixture broker (no Mac). |
| `tai-native-build-stall.ts` | Keep | Change-impact | Security, Privacy | 2.6 s | Protects: stall monitor from synthetic performance entries, acceptance report privacy, the native build script against a fake toolchain (signing choice,…. |
| `tai-native-launcher.ts` | Keep | Change-impact | Governor | 2.3 s | Protects: launcher routes for the native broker over real loopback HTTP, the Voice.app speech path behind the unchanged /tai/speech/* API, the browser…. |
| `tai-perf.ts` | Keep | Milestone | Privacy | 12.4 s | *Milestone: speed pass benchmark (12.4 s); measures timing, not a privacy promise (keyword tag only).* Protects: speed pass: end-to-end turns per local option through the real session controller, speech adapter, launcher speech routes (LocAI Voice twin) and…. |
| `tai-persona-registry.tsx` ✗ | **Rewrite** | Change-impact | — | 0.5 s | Scan-scope drift: "every model-facing instruction is registered" now also scans a qualification fixture (`scripts/qualification/fixtures/v6863-test-lab-acceptance.tsx`). Exclude test fixtures from the scan; the registry promise stays. |
| `tai-qwen-vision.ts` | Keep | Change-impact | Governor | 2.2 s | Protects: one owner-approved image reaches the local Qwen worker, and text turns are unchanged. |
| `tai-senses.ts` | Keep | Change-impact | Security, Governor | 3.3 s | Protects: TAI's native senses against the fixture twins, through the real launcher routes and consent ledger. |
| `tai-spotlight-conductor.ts` | Keep | Change-impact | Privacy, Governor | 0.6 s | Protects: Spotlight file search as one more app-directed qwenConductor route. |
| `tai-telemetry-router.tsx` | Keep | Change-impact | Privacy, Governor | 8.5 s | Protects: telemetry (store, batching, one record per turn in every mode, export/clear, fingerprint), typed routing (fast lane, fresh information, keyword…. |
| `tai-voice-bargein.ts` | Keep | Change-impact | Security, Governor | 18.9 s | Protects: natural barge-in correction. |
| `tai-voice-tuning.ts` | Keep | Change-impact | Security | 5.8 s | Protects: TAI Tuning through the real launcher routes and the LocAI Voice twin. |
| `tai-voice-yield.ts` | Keep | Change-impact | Privacy, Governor | 20.0 s | Protects: conversational interruption for the LOCAL voice options. |
| `v6834-behavior-runtime.tsx` ✗ | Keep | Change-impact | Governor | 20.2 s | Owner (2026-11-07): fix the code in Gate 4. The test is right: since `52b4415` a barge-in that is only *detected* drops "speaking" before playback ends. Known failing until the Gate 4 fix; reported as FAIL, never hidden. Guards Stop truth. |
| `v684-gemini-live.ts` | Keep | Change-impact | Security, Financial, Privacy, Governor | 0.5 s | Protects: exact protocol rates pcm and unknown; real guarded launcher profile token boundary; controller transcripts playback interruption resume no fallback. |
| `v684-local-text.ts` | Keep | Change-impact | — | 0.2 s | Protects: text intelligence independent of native voice. |
| `v684-qwen-conversation.ts` | Keep | Change-impact | Governor | 1.8 s | Protects: Real shared controller/Apple adapter/helper IPC, with explicit Qwen wire and audio fixtures. |
| `v684-qwen-governor-tools.ts` | Keep | Change-impact | Security, Governor | 0.4 s | Protects: schema advisory authority; full choices shared runtime and store; weather scope free terms bounds and no fallback. |
| `v684-qwen-runtime.ts` | Keep | Change-impact | Security, Privacy, Governor | 2.0 s | Protects: guarded owned launch; warm stream and limits; busy cancel restart. |
| `v684-r1-lifecycle.ts` | Keep | Change-impact | Security, Financial | 0.3 s | Protects: terminal identity restart and late helper; apple voice identity connect snapshot reload invalid; resumption profile revision expiry. |
| `v6841-r3-gemini-start-freeze.ts` | Keep | Change-impact | Financial, Governor | 0.4 s | Protects: Gemini Live Start/Stop freeze root cause. |
| `v6853-direct-look.ts` | Keep | Change-impact | Security, Privacy, Governor | 16.4 s | Protects: conversational vision graduation. |
| `v6853-look-choice-recovery.ts` | Keep | Change-impact | Privacy, Governor | 2.7 s | Protects: owner-Mac smoke regression: "What am I holding?" → "Which camera?" → Apple Speech heard "60" → TAI drifted into a model reply and the original…. |
| `v6853-personality.ts` | Keep | Change-impact | Security, Financial | 0.1 s | Protects: one TAI, four communication styles. |
| `v6853-reissue-truth.ts` | Keep | Change-impact | Privacy, Governor | 4.8 s | Protects: truthful states around the owner-Mac findings: a look refused because the worker was still busy (after the bounded wait) is "failed" with an…. |
| `v6853-screen-geometry.ts` | Keep | Change-impact | Security | 0.2 s | Protects: screen-look geometry. |
| `v6853-speech-turn-integrity.ts` | Keep | Change-impact | Financial, Governor | 1.7 s | Protects: speech turn integrity and the Qwen request lifecycle, browser side. |
| `v6854-ambient-continuation.ts` | Keep | Change-impact | Governor | 0.4 s | Protects: Apple adapter + real session controller; scripted native events, real consent client; no microphone or acoustic claim. |
| `v686-closeout.ts` | **Delete** | — | — | 0.3 s | Paperwork: v6.8.6's temporary smoke panel removed and its evidence docs kept. |
| `v686-cloud-lanes.ts` | Keep | Change-impact | Financial, Governor | 0.5 s | Protects: Apple Cloud and MacGPT on TAI's existing router. |
| `v686-iphone-senses.ts` | Keep | Change-impact | — | 1.2 s | Protects: iPhone-assisted senses. |
| `v686-macos27-readiness.ts` | Keep | Change-impact | — | 0.4 s | Protects: macOS 27 readiness, inert on 26.5.2. |
| `v686-mic.ts` | Keep | Change-impact | Governor | 3.5 s | Protects: TAI's microphone picker and echo-cancellation test. |
| `v686-owner-shortcuts.ts` | Keep | Change-impact | Governor | 0.4 s | Protects: the owner's shortcuts. |
| `v686-shortcuts-boundary.ts` | Keep | Always-on | Security | 0.3 s | **Always-on:** Shortcuts and cloud lanes are TAI-only; no agent surface reaches them. Protects: Shortcuts and the cloud lanes are TAI-only. |
| `v686-shortcuts.ts` | Keep | Change-impact | Privacy, Governor | 15.9 s | Protects: TAI's Shortcuts runner. |
| `v6861-closeout.ts` | **Delete** | — | — | 0.3 s | Paperwork: v6.8.6.1's temporary smoke panel removed and its evidence docs kept. |
| `v6861-dev-startup.ts` | Keep | Change-impact | — | 3.2 s | Protects: npm run dev → dev-local → createLocalServices → native.build; simulated Mac compiler, real HTTP/Vite. |
| `v6861-managed-setup.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | Governor | 0.2 s | Protects: consent integrity retry persistence; pinned manifest and native orchestration. |
| `v6861-minutes-delivery.ts` | Keep | Change-impact | Security | 1.3 s | Protects: delivery through the real launcher and the fixture LocAI Senses Shortcuts twin (fixture `shortcuts` command, not Apple's). |
| `v6861-minutes-pipeline.ts` | Keep | Change-impact | Financial, Privacy | 0.5 s | Protects: the minutes pipeline with fixture brains (not models): rolling notes on the transcript clock, Apple-first with Qwen fallback, a failed interval…. |
| `v6861-scribe-capture.ts` | Keep | Change-impact | Governor | 12.4 s | Protects: scribe sim; segments no turns stop phrase; tail throttle gap cancel. |
| `v6861-scribe-session.ts` | Keep | Change-impact | Privacy, Governor | 4.9 s | Protects: the scribe session end to end, through the real launcher, the fixture LocAI Voice twin, the production appleSpeechAdapter + TaiSessionController…. |
| `v6861-tts-cache-resolution.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | — | 2.5 s | Protects: real Node/Python filesystem resolvers and Python ensure/HTTP; fake MLX loader/audio, no Mac acceptance. |
| `v6861-tts-discovery.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | — | 0.2 s | Protects: monotonic provenance; roster and installed persistence. |
| `v6861-tts-host.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | Privacy, Governor | 1.7 s | Protects: worker http; models consent download; voices design preview idle. |
| `v6861-tts-playback.ts` | Keep | Change-impact | Governor | 6.3 s | Protects: swift playback; build sources; bounds and engines. |
| `v6861-tts-preview-path.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | Governor | 4.6 s | Protects: unknown discovery attempts worker; long sentence chunked under args cap. |
| `v6861-tts-runtime.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | — | 0.2 s | Protects: cache without python. |
| `v6862-apple-tools.ts` | Keep | Change-impact | Governor | 8.8 s | Protects: Apple-model tool calling, read-only. |
| `v6862-capability-contract.ts` | Keep | Always-on | Financial, Governor | 0.1 s | **Always-on:** Capability contract: stricter-only policy, unknown propagates. Protects: TaiCapability contract v1 and the resolver. |
| `v6862-closeout.ts` ✗ | **Delete** | — | — | 0.3 s | Paperwork: checks that v6.8.6.2's temporary smoke panel is gone and its evidence docs kept. Fails only because later tests mention the words "smoke panel". Not a promise TAI makes. |
| `v6862-dispatch.ts` | Keep | Always-on | Financial, Privacy, Governor | 0.3 s | **Always-on:** One governed dispatcher: order, fail closed, refusals. Protects: the one governed dispatcher. |
| `v6862-gate-s-r1.ts` | Keep | Change-impact | Governor | 0.9 s | Protects: v6.8.6.2 Gate S Round 1 corrections (owner Mac results of 9650647): calendar dates and reads (CAL-02), safe calendar create/undo with cleanup…. |
| `v6862-gate-s-r2.ts` | Keep | Change-impact | Privacy, Governor | 1.1 s | Protects: v6.8.6.2 Gate S Round 2 corrections (owner Mac results of 8941602): date grounding for every brain and every calendar line, Apple's held calendar…. |
| `v6862-gate-s-r3.ts` | Keep | Change-impact | Security, Privacy, Governor | 3.1 s | Protects: v6.8.6.2 Gate S Round 3 corrections (owner Mac results of f31b105): Notes verification matches title and body as Apple Notes keeps them (CORR-01);…. |
| `v6862-gate-s-r4.ts` | Keep | Change-impact | Privacy, Governor | 0.4 s | Protects: v6.8.6.2 Gate S Round 4 final correction FINAL-01 (owner Mac results of 9fea995): verified-memory recall carries LocAI's own action provenance…. |
| `v6862-persona-truth.ts` | Keep | Change-impact | Security, Privacy, Governor | 0.3 s | Protects: the persona truth fix. |
| `v6862-tool-cards.tsx` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: card persistence and rename; policy mapping; unknown as send and legacy unchanged. |
| `v6862-verification.ts` | Keep | Change-impact | Governor | 0.6 s | Protects: verification decides outcomes, not models. |
| `v6863-ask-tai.ts` | Keep | Change-impact | Security, Governor | 2.2 s | Protects: the Ask TAI endpoint for the owner's iPhone Shortcut, against the REAL launcher process (scripts/dev-local.mjs, launcher only, test ports) with…. |
| `v6863-corrective-authority.ts` | Keep | Always-on | Security, Governor | 0.3 s | **Always-on:** Approval claims are atomic and bound; Pause/cancel stop claimed and queued work. Protects: Bounded Stage 3 corrective: real durable store + dispatcher, fake capability side effects, no owner credentials. |
| `v6863-corrective-delivery.ts` | Keep | Change-impact | Governor | 0.7 s | Protects: reminder leads and interrupted stays pending; brief only explicit or greeting and consumed once; notification requested is not os visible. |
| `v6863-corrective-scheduling.ts` | Keep | Always-on | Governor | 0.1 s | **Always-on:** Strict skip after launcher outage; no late claims. Protects: strict skip after five minute launcher outage; strict skip window absent launcher alive; disconnected window long poll cannot claim due work. |
| `v6863-f0-actions.ts` | Keep | Always-on | Security, Privacy, Governor | 0.4 s | **Always-on:** Action truth: exact drafts, writes once, edited review rewrites; origin isolation. Protects: action authority: the D.5 remote calendar path, origin isolation, and action truthfulness. |
| `v6863-hardening.ts` | Keep | Always-on | Privacy, Governor | 0.3 s | **Always-on:** Zero-egress refuses everything that would leave the Mac; corrupt cloud settings fail closed; activity is journaled before execution. Protects: the audit's hardening and the configure effect class. |
| `v6863-latency.ts` | Keep | Change-impact | — | 1.9 s | Protects: everyday latency, measured where it can be on Linux: the deterministic fast path skips the router model (owner pins still win), the hybrid's Apple…. |
| `v6863-qwen-cancel.ts` | Keep | Change-impact | Governor | 25.7 s | Protects: Qwen cancellation hardening. |
| `v6863-r2-corrections.tsx` | Keep | Change-impact | Security, Privacy | 1.5 s | Protects: the corrective reissue's regressions (CORR-01…07), each through production code: CORR-01 held Qwen speech → a terminal text-only reply, through…. |
| `v6863-r3-corrections.tsx` | Keep | Change-impact | Privacy, Governor | 3.7 s | Protects: the corrective reissue's regressions, each through production code: VOICE-01 every synthesis job keeps a bounded receipt (held, cancelled and…. |
| `v6863-reads.ts` | Keep | Always-on | Governor | 0.4 s | **Always-on:** Standing read consents: revoke at once, damaged file turns nothing on. Protects: standing read consents (OWNER-PREF-01 / D-26), host-first reads (§4.2) and the reply date guard (audit A05, KNOWN-DATE-01). |
| `v6863-remote-tai.ts` | Keep | Change-impact | Security, Governor | 2.1 s | Protects: Remote TAI, against the REAL launcher process (scripts/dev-local.mjs, launcher only, test ports) with its real Remote TAI listener, the real relay…. |
| `v6863-triggers.ts` | Keep | Always-on | Financial, Privacy, Governor | 0.4 s | **Always-on:** Trigger schedule: downtime reports one missed run, never stacks; quiet hours. Protects: triggers and the morning brief. |
| `v6863-tts-scheduling.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Change-impact | Governor | 18.5 s | Protects: Qwen3-TTS scheduling, cancellation and queue recovery, from the owner's real-Mac receipts (tts-2..tts-5 held behind a slow first sentence; tts-8…. |
| `v6863-u-corrections.tsx` | Keep | Change-impact | Privacy, Governor | 0.6 s | Protects: voice binding and truthful voice receipts (U.1), Stop reply vs End session and the microphone label (U.3), the remote-origin presence that drives…. |
| `v6863-voice.ts` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Milestone | — | 12.9 s | *Milestone: slow (12.9 s) and not protected.* Protects: TAI's voice: the saved-voice report, warm start, never switching voices inside a reply, the speed slider and sentence gaps. |
| `v6873-bargein-matrix.ts` | Keep | Change-impact | Governor | 6.0 s | Protects: barge-in under both interruption settings (v6.8.7.3 D9): Ty speaking over TAI stops him, a backchannel stops him only under Immediate, a redirect is followed, and what was heard is exactly what LocAI Voice reported before the cut. |
| `v6873-desk-rate-swift.ts` | Keep | Change-impact | — | 0.3 s (NOT RUN without swiftc) | Protects: LocAI Senses' adaptive analysis rate (v6.8.7.3 D6): `AnalysisRate.swift`, compiled with a small driver, analyses the same frames at the same rates as the fixture twin's mirror on five scripted timelines. Needs Swift. |
| `v6873-desk-tracker.ts` | Keep | Change-impact | Privacy | 3.5 s | Protects: the Desk Lab's smooth pipeline (v6.8.7.3 D6): joints smoothed between analysis frames, picture mapping, 5/15 adaptive rate in the twin, one numbers-only summary a second, cameras matched by name and never guessed, the fallback decision and run-time switch, and Senses sending joints only unless a preview is asked for, which the launcher serves only during that run and deletes after it. |
| `v6873-object-intents.ts` | Keep | Change-impact | Privacy | 0.3 s | Protects: keeping an object by voice (v6.8.7.3 D8): "keep/save this object", "keep ⟨name⟩" for a replica on the stage, bare "save"/"keep" only while one is expanded, recall and forget; "remember…" is always a memory, and the noticer, the explicit learner and the correction reader all skip object phrases (the noticer's mirror of the rule agrees phrase for phrase). |
| `v6873-object-lift.ts` | Keep | Change-impact | Privacy | 13.0 s | Protects: the replicator's lift (v6.8.7.3 D7) through the launcher and the fixture twin: a cut-out with transparency, nothing-in-hand and a missing camera said, one grant per lift, standby and look, refused without a Desk Lab run, the close-up camera released and the cut-outs forgotten when the run ends, and a look handing the local model only what LocAI Senses made. |
| `v6873-replica-stage.ts` | Keep | Change-impact | Privacy | 0.5 s | Protects: the replicator's stage (v6.8.7.3 D7): Expand lifts or says nothing is held, a second lift is the other side, the hands move, magnify, dock and dismiss the copy, the iPhone close-up with the webcam fallback, TAI shown a cut-out only when a copy is enlarged (the production look path), and the seam for keeping objects. |
| `xai-realtime.ts` | Keep | Change-impact | Security | 0.2 s | Protects: Grok voice wire contract with a scripted socket and fake audio. |

### model-discovery (9 files: 0 always-on, 9 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `batch-integration.tsx` | Keep | Change-impact | Financial, Governor | 0.5 s | Protects: batch model integration. |
| `discovery-qualification.tsx` | Keep | Change-impact | — | 0.5 s | Protects: raw discovery before curation, the new-model indicator, and the portable qualification packet. |
| `lifecycle-registry.tsx` | Keep | Change-impact | Privacy | 0.5 s | Protects: lifecycle registry, tombstones, non-chat discovery, and the "74 new models" migration. |
| `qualification-drafts.tsx` | Keep | Change-impact | Financial, Governor | 0.4 s | Protects: exact haiku unknowns no integration; every surface editable durable draft no auto use; draft storage failure is explicit. |
| `research-findings.tsx` | Keep | Change-impact | — | 0.4 s | Protects: structured proposals not authority; ambiguous and wrong target unresolved; real inspector findings first raw collapsed. |
| `research-target-hub.tsx` | Keep | Change-impact | Security, Governor | 1.0 s | Protects: hub real composer seed and durable input no run; pending hub seed refused without replacement. |
| `research-target-turns.tsx` | Keep | Change-impact | — | 2.2 s | Protects: interact normal send conflict and snapshot; projects real send reload; roundtable distinct seats and reload. |
| `supported-catalog-reconciliation.ts` | Keep | Change-impact | — | 0.2 s | Protects: exact roster. |
| `v67-discovery-truth.tsx` | Keep | Change-impact | Financial, Privacy | 0.6 s | Protects: admission is not listing; sweep and indicator share raw truth; effort lock survives reload. |

### mounted-ui (118 files: 0 always-on, 85 change-impact, 31 milestone, 2 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `about-locai.tsx` | Keep | Milestone | — | 0.9 s | *Milestone: presentation/composition, not protected.* Protects: content and home link; local preferences hard enforcement; safe saved routes. |
| `app-root.tsx` ✗ | **Rewrite** | Change-impact | Financial | 14.5 s | Fixture drift: its "no generation" fetch mock counts the app's own unmount POST to the local launcher (`/launcher/tai/triggers/runner/stop`, added with v6.8.6.3 triggers) as a send. Count only provider calls; the no-paid-send promise stays. |
| `batch-offer.tsx` | Keep | Change-impact | Governor | 0.4 s | Protects: ONE shared Batch offer/status for every eligible surface (Decision Lab is only the first host). |
| `code-setup.tsx` | Keep | Milestone | — | 0.5 s | *Milestone: presentation/composition, not protected.* Protects: source selector resumes; summary matches advanced. |
| `cohesion-polish.tsx` | Keep | Milestone | — | 1.0 s | *Milestone: presentation/composition, not protected.* Protects: New Models cards keep every region bounded; the Leaderboard evidence map is owner-sizable without touching its data. |
| `conversation-navigation.tsx` | Keep | Change-impact | Governor | 1.0 s | Protects: meaningful count and header actions; empty metadata not work; prospective direct create. |
| `decision-lab-apple-candidate.tsx` | Keep | Milestone | — | 1.1 s | *Milestone: presentation/composition, not protected.* Protects: Decision Lab with Apple Intelligence as the Governor candidate shows Apple's own readiness and limits, not Qwen's (loop C: Qwen's readiness card…. |
| `decision-lab.tsx` | Keep | Change-impact | Governor | 1.3 s | Protects: mounted preview run grade reload; mounted inspector filters clone; route style contract. |
| `dependency-readiness.tsx` | Keep | Change-impact | Security | 0.6 s | Protects: real contained preflight; actual owner control. |
| `draft-header-pill.tsx` | Keep | Milestone | — | 0.8 s | *Milestone: presentation/composition, not protected.* Protects: the DRAFT stage's header pill carries the whole action array (Discard draft · Save as preset · Create job →), shrinks to fit, and the old bottom…. |
| `economics-readouts.tsx` | Keep | Change-impact | Financial, Governor | 0.9 s | Protects: compact economics in EXISTING ledger surfaces: one Spend line that is partly-unknown rather than $0, negative derived benefit shown plainly,…. |
| `export-button-portal.tsx` | Keep | Change-impact | Governor | 0.3 s | Protects: the shared export menu (Roundtable, Interact, Code, Projects, Compare) is portaled to document.body so scrolling columns cannot clip it. |
| `gallery-radial-preview.tsx` | Keep | Change-impact | Security | 0.5 s | Protects: #19 Gallery entry-card radial PREVIEW (not promoted). |
| `global-ledger.tsx` | Keep | Change-impact | Financial | 1.1 s | Protects: Global Ledger Leaderboard + Published Pricing, mounted. |
| `governor-apple-preferences.tsx` | Keep | Milestone | — | 0.6 s | *Milestone: presentation/composition, not protected.* Protects: Governor preferences mounted: first pass, when unsure, fresh information, Apple data access, and the Apple candidate's promotion card (each step…. |
| `hub-artifact-presentation.tsx` | Keep | Change-impact | Security | 1.0 s | Protects: retained result single composition real handlers preserve history; context actions exact revision and absent bytes; worker close escape and focus restore without authority changes. |
| `hub-batch-work.tsx` | Keep | Change-impact | Governor | 0.8 s | Protects: hub useful end to end; hub host mount. |
| `hub-product-truth.tsx` | Keep | Change-impact | Security, Financial, Governor | 3.2 s | Protects: actual composition revise actions; real missing envelope and resolver matrix; native run resume stop and diagnostics. |
| `hub-toolbar-consolidation.tsx` | Keep | Milestone | — | 0.9 s | *Milestone: presentation/composition, not protected.* Protects: #4 pinned-rail bounds, #5 one toolbar row, #6 one representation per status fact. |
| `ledger-containment.tsx` | Keep | Change-impact | Security, Financial | 0.9 s | Protects: Global Ledger visual containment, on the mounted Ledger. |
| `ledger-visuals.tsx` | Keep | Change-impact | Security, Financial | 1.4 s | Protects: Ledger/Squad UX: sticky local nav, and chart VIEWS that are fed by exactly the rows their tables render (no second analytics authority). |
| `mission-control-composition.tsx` | Keep | Change-impact | Security, Governor | 1.8 s | Protects: Mission Control composition, through the REAL mounted HubWorkspace + the REAL BannerSlot it publishes into. |
| `mission-control-polish.tsx` | Keep | Change-impact | Security, Financial | 1.4 s | Protects: Mission Control polish, on the real mounted Hub + BannerSlot. |
| `mission-crew-waveform.tsx` | Keep | Milestone | — | 0.7 s | *Milestone: presentation/composition, not protected.* Protects: Mission Control draft lifecycle + composition, crew-card defaults, waveform emphasis. |
| `native-capabilities-lab.tsx` ✗ | **Rewrite** | Change-impact | Governor | 1.0 s | Fixture drift: the expected sense list predates calendar-read/calendar-create (v6.8.6.2–3). Per-sense consent and preview-then-confirm still hold. Gate 5 converts this page, so rewrite against the new page. |
| `product-truth.tsx` | Keep | Change-impact | Security, Financial, Privacy | 2.4 s | Protects: outputs canonical complete; actual content panes; actual catalog action. |
| `provider-store-popover.tsx` | Keep | Milestone | — | 0.3 s | *Milestone: presentation/composition, not protected.* Protects: shared popover authority. |
| `radial-slot-closure.tsx` | Keep | Milestone | — | 0.6 s | *Milestone: presentation/composition, not protected.* Protects: drop opens visible slot hierarchy rehearsal only. |
| `radial-wheel.tsx` | Keep | Milestone | — | 0.4 s | *Milestone: presentation/composition, not protected.* Protects: Radial Send To wheel (Test Lab rehearsal only). |
| `roundtable-notes.tsx` | Keep | Milestone | — | 0.2 s | *Milestone: presentation/composition, not protected.* Protects: note scope provenance. |
| `roundtable-presentation-scope.tsx` | Keep | Change-impact | Privacy | 1.3 s | Protects: room session rescope retains receipts clears live notice. |
| `stabilization-controls.tsx` | Keep | Change-impact | Governor | 0.5 s | Protects: run setup visible fresh and legacy authority preserved; room creation keyboard and accessible icon actions; measured stage expands and restores height formula. |
| `tai-always-on-panel.tsx` | Keep | Milestone | — | 0.8 s | *Milestone: presentation/composition, not protected.* Protects: Test Lab → Ambient · always on, mounted: arming takes the owner's wake phrases and minutes; armed, it says what is heard and what is dropped and…. |
| `tai-appearance-save.tsx` | Keep | Milestone | — | 2.5 s | *Milestone: presentation/composition, not protected.* Protects: Save appearance, mounted in the real Test Lab with the real launcher route and store (temporary folder). |
| `tai-companion.tsx` ✗ | **Rewrite** | Change-impact | Security | 8.2 s | Enduring contract, allowlist drift: TAI's visual components may not import transports, brokers, navigation or spend. The new import `utils/tai/remote/remotePresence` is a read-only state module; add it to the exact allowlist (and drop it if Gate 5's indicator stops using it). |
| `tai-composer.tsx` ✗ | **Rewrite** | Change-impact | Financial | 2.2 s | Fixture drift: its zero-network counter now sees the TAI host's loopback polls (`/launcher/tai/triggers`, `/launcher/tai/remote/*`, added v6.8.6.3), and the later assertions cascade from that. Answer the polls in the fixture; keep "no provider call" and the paid-consent checks. |
| `tai-memory-panel.tsx` | Keep | Change-impact | Privacy | 0.8 s | Protects: Test Lab → TAI memory mounted against the real launcher memory store: list, correct, delete, add, the TAI learned log and the read-only browser…. |
| `tai-model-cards.tsx` | Keep | Change-impact | Financial, Governor | 2.9 s | Protects: TAI model cards in the real Test Lab page and settings rail. |
| `tai-native-rail.tsx` | Keep | Milestone | — | 5.5 s | *Milestone: slow (5.5 s) and not protected.* Protects: the Test Lab "TAI native" rail mounted against the real launcher routes and fixture broker: stall badge from a real stall record, native app…. |
| `tai-perf-panel.tsx` | Keep | Change-impact | Privacy, Governor | 0.8 s | Protects: Test Lab → TAI native → Speed pass, mounted: each option's latest run against its baseline (Slower / Faster / Same), "Use latest as baseline", Run…. |
| `tai-provider-lifecycle.tsx` | Keep | Change-impact | Financial, Governor | 0.5 s | Protects: free stop free paid switch reload exact consent. |
| `tai-rail-legibility.tsx` ✗ | **Rewrite** | Change-impact | Financial | 1.0 s | Fixture drift: same loopback polls counted as network (3 calls). Grok paid-terms visibility itself is unchanged. |
| `tai-rail-rehome.tsx` | Keep | Milestone | — | 11.7 s | *Milestone: slow (11.7 s) and not protected.* Protects: the rail beside TAI keeps what is used while talking to him (session settings from the companion, session usage, ambient listening with a legible…. |
| `tai-retrieval-approvals.tsx` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: the existing TAI read-only approval card, for a Spotlight search: the owner sees and can correct the name, sees the armed folders but cannot…. |
| `tai-stabilization.tsx` | Keep | Change-impact | Security | 0.4 s | Protects: stable resize and compact cadence; measured workspace destination; pane regions include visual footprint. |
| `tai-tuning-workspace.tsx` | Keep | Change-impact | Privacy | 5.4 s | Protects: TAI Tuning (#60) mounted in the real Test Lab page. |
| `tai-vision-evidence.tsx` ✗ | **Hold** | Milestone | Privacy | 1.6 s | *Milestone: held: runs only in the milestone lane.* Failing: the rehearsal cannot find its Stop control (`data-tai-session="stop"`) after the v6.8.6.3 Stop reply / End session split, and the camera-look flow never reaches its end. Not yet clear whether it is only selector drift or a real change in the look lifecycle; it also covers look-media retention. |
| `tai-vision-turn-evidence.tsx` ✗ | **Hold** | Milestone | Privacy | 4.6 s | *Milestone: held: runs only in the milestone lane.* Failing: the scripted camera look never reaches "answered". Cause not pinned down (the host's new loopback polls hit its strict launcher fixture, or a real lifecycle change). Covers look-media retention on the turn. |
| `tai-void-composer.tsx` | Keep | Milestone | — | 2.8 s | *Milestone: presentation/composition, not protected.* Protects: lit paths have bounded continuous displacement; void geometry is bounded eased and single; one field one program real sample warp. |
| `taui-stage.tsx` ✗ | **Rewrite** | Change-impact | Financial | 2.1 s | Copy drift: the Apple voice pill now reads "Voice unavailable" instead of "Voice · Choose…". The promise (an undiscovered roster never implies a default voice) still holds. Note: the label renders as "Voice voice: Voice unavailable", a doubled-word copy bug for Gate 5. |
| `test-lab.tsx` ✗ | **Rewrite** | Change-impact | Financial | 2.9 s | Fixture drift: one shared network counter accumulates the host's loopback polls (3 → 24) and fails 7 assertions. Prefill-never-sends, draft keep-alive and fail-closed storage are unchanged. |
| `v6821-guided-draft.tsx` | Keep | Change-impact | Security | 0.7 s | Protects: connected defaults create and edit; preserve existing scope and no credentials; hub new job entrypoint. |
| `v6821-preview-quality.tsx` | Keep | Milestone | — | 0.9 s | *Milestone: presentation/composition, not protected.* Protects: manual and adaptive have typed causes; immutable canary and one close states. |
| `v6821-roundtable-conversation.tsx` | Keep | Change-impact | Financial | 1.1 s | Protects: Scenario R1: a bounded mixed-provider Roundtable CONVERSATION, not admission only. |
| `v6821-roundtable-kimi-web.tsx` | Keep | Change-impact | Privacy, Governor | 1.9 s | Protects: c3: retained owner-failure regression now exercises canonical standalone search, cache-write accounting and later-seat continuation. |
| `v6821-spending-posture.tsx` | Keep | Change-impact | Security, Financial | 0.2 s | Protects: the Spending posture as the owner sees it: one control, two-step arm, the hard-vs-advisory distinction stated in words, the exact uncapped…. |
| `v6822-roundtable-continuity.tsx` | Keep | Change-impact | Privacy, Governor | 3.0 s | Protects: PERMANENT production-path regression for owner Roundtable Session 3 (2026-10-09, c3-final). |
| `v6822-spend-controls.tsx` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: posture explicit selection; hub fullsend hard truth. |
| `v6831-controls.tsx` | Keep | Milestone | — | 0.5 s | *Milestone: presentation/composition, not protected.* Protects: v6.8.3.1 D-03 artifact control consolidation + E-01 name-editor compactness. |
| `v6834-gallery-production.tsx` | Keep | Milestone | — | 2.5 s | *Milestone: presentation/composition, not protected.* Protects: production artwork metadata radial and real footer; real collection favorite and prompt date editor; legacy action parity without provider calls. |
| `v6834-inspector-ownership.tsx` | Keep | Change-impact | Governor | 0.9 s | Protects: actual workspace task artifact verification lineage exclusive; same job stage one reentry. |
| `v6835-horizon-lifecycle.tsx` | Keep | Change-impact | Security, Governor | 0.2 s | Protects: transition modes and reduced motion; failed context mask loss restore hide dispose; mini calm animation cleanup. |
| `v6835-r11-presentation.tsx` | Keep | Change-impact | Security, Financial, Privacy, Governor | 0.6 s | Protects: controls timer and long streamer; final transcription authority and redacted receipt. |
| `v6835-tai-image-drop.tsx` | Keep | Change-impact | Governor | 0.4 s | Protects: actual file validation; stage replace cancel shared routes; host eligibility and slot binding. |
| `v684-live-accounts.tsx` | Keep | Change-impact | Security, Financial, Privacy, Governor | 0.3 s | Protects: accounts separate intake honest tier; stage exact profile consent no selection capture. |
| `v684-r1-settings.tsx` | Keep | Change-impact | Security, Governor | 0.8 s | Protects: ui profile resume approval scope reload; history export selection identity. |
| `v684-r1-usage-pacing.tsx` | Keep | Change-impact | Financial | 0.4 s | Protects: current tai usage not hub or invoice; resting 30 60 same simulation reduced policy. |
| `v684-tai-stage.tsx` | Keep | Milestone | — | 1.5 s | *Milestone: presentation/composition, not protected.* Protects: real host contextual portal history mode containment. |
| `v6841-r3-gemini-rail.tsx` | Keep | Change-impact | Security, Financial, Privacy, Governor | 0.2 s | Protects: Gemini Live siderail: Free and Paid are separate, uncluttered consent cards. |
| `v6842-financial-observatory.tsx` | Keep | Change-impact | Security | 1.6 s | Protects: same scope chart table filters and receipt identity; stream and array preserve exact scope semantics; signed credits keep exact amounts without invalid share graphs. |
| `v6842-r1-transaction-rows.tsx` | Keep | Milestone | — | 1.7 s | *Milestone: presentation/composition, not protected.* Protects: whole row keyboard nested control and exact detail. |
| `v6853-composer-action.tsx` | Keep | Change-impact | Security, Governor | 2.0 s | Protects: the Universal Composer's one context-aware primary action, truthful route outcomes and the anchored Destinations popup. |
| `v6853-composer-fidelity.tsx` | Keep | Milestone | — | 0.5 s | *Milestone: presentation/composition, not protected.* Protects: one envelope both renderers; composer width one and a half; menus attach to their pill. |
| `v6853-d2-navigation.tsx` | Keep | Change-impact | Privacy | 3.0 s | Protects: the Hex Tunnel wired to real navigation through the persistent TAI host (TaiAppHost, as App mounts it). |
| `v6853-dock-placement.tsx` | Keep | Milestone | — | 0.1 s | *Milestone: presentation/composition, not protected.* Protects: Mini TAI placement v2 (useTaiDock taiDockPlan + gatherDockObstacles). |
| `v6853-hex-tunnel.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: the Hex Tunnel in the existing horizon canvas: one run at a time, live-tunable from the settings, window grown to the viewport (Surface Field hole…. |
| `v6853-horizon-phase-continuity.ts` | Keep | Milestone | — | 0.3 s | *Milestone: presentation/composition, not protected.* Protects: phase continuity under energy staircase; energy never remeasures anchor. |
| `v6853-horizon-reissue.ts` | Keep | Change-impact | Privacy | 0.4 s | Protects: (D) the camera look as a bold, recognizable optic IN the photon ring, never over TAI's core; (E) ambient listening's microphone: a restrained red…. |
| `v6853-tai-host-lifecycle.tsx` ✗ | **Rewrite** | Change-impact | Privacy | 1.0 s | Contract drift: "no launcher or provider call when Mini appears" predates the v6.8.6.3 host polls (triggers, remote inbox), which are loopback reads by design. Rewrite to "no provider call, loopback reads only"; the persistent-host contract stays. |
| `v6854-composer-safety.tsx` | Keep | Change-impact | Governor | 2.3 s | Protects: named route choices preserve draft; real session emergency stop and diagnostics. |
| `v6854-composer-status.tsx` | Keep | Change-impact | Governor | 0.4 s | Protects: actual capture not readiness; existing footer alert and stop preserved. |
| `v6854-lint-preservation.tsx` | Keep | Change-impact | Security | 0.4 s | Protects: preview parse errors and formats preserved. |
| `v6854-test-lab-header.tsx` | Keep | Milestone | — | 0.3 s | *Milestone: presentation/composition, not protected.* Protects: canonical publication clock and lifecycle. |
| `v6854-ticket-context.tsx` | Keep | Milestone | — | 1.0 s | *Milestone: presentation/composition, not protected.* Protects: compact context truthful mutation and pending draft; roundtable latest reply and durable unlink. |
| `v686-deliberating.tsx` ✗ | **Rewrite** | Change-impact | Governor | 0.6 s | Fixture drift: since v6.8.6.3 checkpoint C (`52b4415`) "speaking" requires the reply's delivery to be `playing`, which is the more honest rule. The fixture sets only `playbackResponseId`. Add `delivery: playing`. |
| `v6861-scribe-ui.tsx` ✗ | **Rewrite** | Change-impact | Governor | 4.7 s | Fixture drift: same `delivery: playing` requirement as v686-deliberating. Scribing precedence is unchanged. |
| `v6861-voice-engines.tsx` | Keep | Milestone | — | 0.3 s | *Milestone: presentation/composition, not protected.* Protects: engine settings ui. |
| `v6861-voice-studio.tsx` ✗ | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Milestone | — | 7.5 s | *Milestone: slow (7.5 s) and not protected.* Copy drift: v6.8.6.3 U.1 renamed the saved-voice chip from "Active voice" to "TAI's voice" / "Speaking in this session". Design, save, lock and preview behavior is unchanged. |
| `v6862-capability-surfaces.tsx` | Keep | Change-impact | Governor | 1.0 s | Protects: the owner-facing surfaces, mounted: the turn's verification chip inside the existing turn row (with its one follow-up line beside it and a tap…. |
| `v6863-corrective-startup.tsx` | **Deleted** (v6.8.6.6 Gate 5d: Qwen3-TTS removed; Ty authorized "feature removed") | Milestone | — | 1.2 s | *Milestone: presentation/composition, not protected.* Protects: saved voice discovered before dropdown opens. |
| `v6863-corrective-workspaces.tsx` | Keep | Change-impact | Security, Governor | 0.7 s | Protects: customize save cancel reset preserve widget; board order width save cancel reset preserve live widget; export menu stays in dialog escape preserves preview. |
| `v6863-test-lab-nav.tsx` | Keep | Milestone | — | 2.4 s | *Milestone: presentation/composition, not protected.* Protects: Test Lab's header is TAI's settings home: TAI Companion · TAI Voice · What TAI can do · TAI Activity · TAI Diagnostics · Native capabilities. |
| `v6873-desk-smooth.tsx` | Keep | Change-impact | — | 5.0 s | Protects: the Desk Lab mounted with the fixture twin (v6.8.7.3 D6): no React update per frame (renders bounded while 15 frames a second stream), readouts twice a second, one static help line in a Disclosure, the memory-tight line, and the page's own video with a switch to Senses' preview when it ends. |
| `v6873-replicator.tsx` | Keep | Change-impact | Privacy | 6.6 s | Protects: the replicator mounted in the Desk Lab (v6.8.7.3 D7): the Expand gesture lifts a copy onto the stage's overlay, pinch and drag moves it, the look path fires only when it is enlarged ("TAI is looking at this object."), his answer, name and callouts appear, Collapse and Stop; the Close-ups Select, standby, inset and release; the privacy copy; the Keep slot. |
| `v6873-kept-objects-desk.tsx` | Keep | Change-impact | Privacy | 2.3 s | Protects: keeping objects in the Desk Lab (v6.8.7.3 D8): the Keep button on the enlarged copy (TAI's name or a plain default, renamed in one field, "Kept" only after the store answered, the store's words when it refuses); the "Kept objects" drawer (list with small pictures, put back, a full shelf said in one line, delete removes the files, "Clear all" behind a confirm); spoken turns while a run is on (keep, keep by name, bare keep only while enlarged, recall only on a match, forget deletes a kept one or lets an unkept one go, "remember…" and turns after Stop go on to the conversation). |
| `workspace-recovery.tsx` | Keep | Change-impact | Security, Privacy | 1.2 s | Protects: receipt execution controls; async error scope; project completion warning not thinking. |

### planner-routing (8 files: 0 always-on, 8 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `benchmark-isolation.ts` | Keep | Change-impact | Privacy, Governor | 1.7 s | Protects: benchmarks exercise the Hub; they do not define it. |
| `capability-validation.ts` | Keep | Change-impact | Governor | 0.4 s | Protects: planner capability discipline, through the REAL planJob: scripted Lead plan → planJob → routeTasksForTurnPayload / workerFitness →…. |
| `corrective-lifecycle.ts` | Keep | Change-impact | Financial | 0.4 s | Protects: proportional plan real rollback. |
| `decisioning-provenance.tsx` | Keep | Change-impact | — | 0.8 s | Protects: Decisioning provenance: why is a model in this seat? A zero-evidence default must never read as an evidence recommendation, and Benchmark presets…. |
| `decisioning.ts` | Keep | Change-impact | Financial, Privacy | 0.3 s | Protects: decisioning on existing telemetry, leaderboard evidence, and published-price provenance. |
| `native-json-and-recovery.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: native gate; near json; catalog order. |
| `tool-recommendations.ts` | Keep | Change-impact | Security | 0.4 s | Protects: planner advisory tools. |
| `v6843-interface-quality.ts` | Keep | Change-impact | — | 0.3 s | Protects: interface and quality are independent. |

### pricing (8 files: 1 always-on, 7 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `canonical-registry.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: representative rates; no known rate unknown; family never exact. |
| `frontier-pricing.ts` | Keep | Always-on | Security, Financial, Governor | 0.2 s | **Always-on:** Exact frontier tier boundaries; refused combinations are never inferred. Protects: exact frontier pricing: tier BOUNDARIES, Fast/Batch modes, refused (never inferred) combinations, and the production settlement functions that…. |
| `gemini-argon.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: dated rates registry profile settlement cache truth. |
| `gemini-pricing.tsx` | Keep | Change-impact | Security, Financial | 0.9 s | Protects: Gemini published pricing through the ONE resolver. |
| `published-exact-667.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: canonical price; no family as published. |
| `published-pricing.tsx` | Keep | Change-impact | Financial | 1.4 s | Protects: Published Pricing correctness + Sources UX, mounted. |
| `service-prices.ts` | Keep | Change-impact | Security, Financial | 0.0 s | Protects: runtime services; x item dimensions. |
| `v6834-model-intake.ts` | Keep | Change-impact | Financial, Governor | 0.2 s | Protects: haiku whole request cache threshold; canonical bound and per request forecasts; accounts and registry share complete terms. |

### provider-wire (54 files: 5 always-on, 49 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `account-balances.tsx` | Keep | Change-impact | Security, Financial, Privacy | 1.4 s | Protects: xai authoritative read only; deepseek balance wire mount; kimi balance wire source. |
| `alibaba-request-contracts.tsx` | Keep | Change-impact | Security, Financial, Privacy | 0.4 s | Protects: active profile authority; curated models separate from catalog; exact tokyo prices each model. |
| `anthropic-cache-wire.ts` | Keep | Change-impact | — | 0.3 s | Protects: explicit Anthropic prompt cache through the PRODUCTION Claude sender. |
| `batch-lifecycle.ts` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: provider Batch lifecycle (OpenAI Batch API, Anthropic Message Batches), offline and production-shaped: submit through the broker on STANDARD…. |
| `billing-allowance.ts` | Keep | Always-on | Financial, Privacy | 0.3 s | **Always-on:** Atomic expected/reserved/settled allowance; unpriced success is never free. Protects: atomic expected reserved settled; bounded hosted search; unpriced success is not free. |
| `blind-acceptance-hub.ts` | Keep | Change-impact | — | 1.3 s | Protects current behavior of blind-acceptance-hub.ts. |
| `cache-production-paths.ts` | Keep | Change-impact | — | 0.5 s | Protects: actual project sender; actual roundtable seat sender; actual hub lead worker. |
| `canonical-cost-authority.ts` | Keep | Always-on | Security, Financial | 0.3 s | **Always-on:** One cost authority: exact estimate, reserve, settle. Protects: exact estimate reserve settle. |
| `contained-source-acceptance.ts` | Keep | Change-impact | — | 2.1 s | Protects current behavior of contained-source-acceptance.ts. |
| `current-native-tools.ts` | Keep | Change-impact | Financial | 0.3 s | Protects: xai file wires and actual money; claude current search fetch discovery; gemini maps computer exact wire. |
| `deepseek-control-normalization.ts` | Keep | Change-impact | — | 0.2 s | Protects: dsml is diagnostic; qwen web unknown; executed not narrated. |
| `durable-hub-economics.ts` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: http502 preserves known headroom; concurrent wire admission; strict unknown remains authority. |
| `economics-optimization-off.ts` | Keep | Change-impact | Financial, Governor | 1.8 s | Protects: "Hub needs to be able to operate regardless of cost savings optimization." The standard economic path must be byte-identical to v6.8.3.1 under…. |
| `execution-cost-composition.ts` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: finite serial envelope; hosted shell unknown approved dimensions; cntr bound fixture. |
| `execution-delivery.ts` | Keep | Change-impact | Financial | 0.3 s | Protects: completed import retry no rerun; completed retrieval retry no rerun. |
| `execution-environments.ts` | Keep | Change-impact | Financial, Governor | 4.1 s | Protects: openai roundtrip; cntr fixture; strict preflight binary guard. |
| `execution-recovery.tsx` | Keep | Change-impact | Governor | 1.5 s | Protects: claude legal uploads canonical mounts; classification and bounded recovery matrix. |
| `gemini-argon-contract.ts` | Keep | Change-impact | Security, Governor | 0.3 s | Protects: exact contract and negative transport; unsupported configuration and free key refused before dispatch; shared facade exact wire effective config receipt. |
| `gemini-estimate-budget.ts` | Keep | Change-impact | Financial, Governor | 4.1 s | Protects: Gemini request estimation and spend-policy propagation, through the PRODUCTION geminiGenerate → inferenceFetch path. |
| `gemini-interactions-engine.ts` | Keep | Change-impact | Financial, Governor | 0.9 s | Protects: wire shape text; store false on every request; builtin tool shapes. |
| `gemini-planning-json.ts` | Keep | Change-impact | — | 0.3 s | Protects: gemini json wire; sender exact gate; xai native wire. |
| `gemini-transport-resolver.ts` | Keep | Change-impact | Governor | 0.1 s | Protects: live refused not rerouted; interactions default path; store false by default. |
| `github-service.ts` | Keep | Always-on | Security, Privacy | 0.2 s | **Always-on:** GitHub transport is fixed to the private repo, redacts errors, bounded reads. Protects: fixed private read transport; error redaction backoff; local capability boundary. |
| `governor-decisions.ts` | Keep | Change-impact | Governor | 0.3 s | Protects: fail closed; unknown and failure; shared ceiling. |
| `hub-adapter-recovery.ts` | Keep | Change-impact | Financial, Governor | 0.2 s | Protects: interactions hub no hidden retries. |
| `hub-spend-authority.tsx` | Keep | Change-impact | Financial, Governor | 4.3 s | Protects: actual scheduler native wire; owner policy actual run; owner dimension preserves other authority. |
| `hub-spend-truth.tsx` | Keep | Change-impact | Security, Financial, Governor | 1.1 s | Protects: thought billed once; partial authority mount; approved unknown completes. |
| `interrupted-hub-economics.ts` | Keep | Change-impact | Financial, Privacy, Governor | 0.3 s | Protects: atomic owner fenced dispatch; interrupted holds preserve runtime; migration and receipt projection. |
| `kimi-native-search.ts` | Keep | Change-impact | — | 0.3 s | Protects: kimi builtin echo and mixed calls; kimi exhaustion keeps protocol. |
| `managed-provisioning-recovery.ts` | Keep | Change-impact | Security | 3.3 s | Protects: confirmed partial setup; session checkpoint write failure; read failure and corruption. |
| `moonshot-standalone-tools.ts` | Keep | Change-impact | Financial | 0.3 s | Protects: sendChatMessage → canonical toolsFor/servicePrice → executeServiceTool → inferenceFetch → durable budgets and receipts. |
| `openai-settlement.ts` | Keep | Change-impact | Security, Financial, Governor | 0.3 s | Protects: OpenAI (Responses) settlement truth, through the production sendChatMessage path with a scripted wire (no network, $0): · complete stream: fresh…. |
| `opus-fast-mode.ts` | Keep | Change-impact | — | 1.3 s | Protects: Opus 5.5 Fast Mode request shape, through the REAL Anthropic transport (fetch captured; nothing leaves the process) and the Hub admission/runTurn path. |
| `remote-lane-hosted.ts` | Keep | Change-impact | Security | 2.4 s | Protects: remoteExecutionCopies → actual runProviderExecution upload/retrieval → coordinator checkpoint → production publisher; deterministic provider. |
| `role-params.tsx` | Keep | Change-impact | Security | 4.2 s | Protects: per-role parameters reach the REAL production sender. |
| `roundtable-seat-receipts.ts` | Keep | Change-impact | Financial | 0.3 s | Protects: a DeepSeek Roundtable seat carries the same per-seat receipt the other providers do. |
| `roundtable-tool-call-isolation.ts` | Keep | Change-impact | — | 0.4 s | Protects: "No tool call found for function call output with call_id=…" on a GPT Roundtable seat. |
| `runtime-ii-network-edge.tsx` | Keep | Change-impact | Financial, Governor | 6.3 s | Protects: Runtime II provider path faked ONLY at the external network. |
| `shared-spend-admission.tsx` | Keep | Always-on | Security, Financial | 0.3 s | **Always-on:** Spend admission holds regardless of provider wire shape. Protects: shared spend admission must not depend on provider wire shape. |
| `task-scoped-execution.tsx` | Keep | Change-impact | Governor | 2.8 s | Protects: scheduler task contract on wire. |
| `v682-pricing-economics.tsx` | Keep | Change-impact | Financial | 0.4 s | Protects: endpoint authority; one authority; unknown is genuine. |
| `v6821-authority-lifecycle.tsx` | Keep | Change-impact | Security, Financial, Privacy, Governor | 1.8 s | Protects: job alert and role hard stop; stop revokes and preserves history; scope egress and write do not expand. |
| `v6821-canary-lifecycle.tsx` | Keep | Change-impact | Governor | 1.1 s | Protects: ONE production lifecycle from the owner's Hosted Shell canary evidence: Execution → Verification → Review → Owner decision → Complete. |
| `v6821-execution-provenance.ts` | Keep | Change-impact | Financial, Governor | 0.9 s | Protects: provider calls manifest and reload; delivery failure checkpoint integrity; provider file limit is blocked. |
| `v6821-full-send.tsx` | Keep | Change-impact | Financial, Governor | 1.2 s | Protects: Scenario L1: Full Send vs Standard on the REAL Hub path. |
| `v6821-workflow-rehearsals.ts` | Keep | Change-impact | Security, Governor | 1.7 s | Protects: v6.8.2.1 Lane B §integration_and_self_build — Scenarios H2 (new-model integration) and H3 (Self-Build), as full vertical rehearsals on the REAL…. |
| `v6821c2-retry-vs-continuation.ts` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: the "no silent retry after an ambiguous response" guard must refuse an identical re-send but must NOT refuse a seat's own continuation (a…. |
| `v6822-spend-posture.ts` | Keep | Always-on | Financial, Governor | 0.4 s | **Always-on:** Hard vs advisory spend posture persists; strict unknown needs approval. Protects: persistence and hub authority; advisory bounded retry and late receipt; strict unproven unknown approval and advisory unbounded. |
| `v6834-haiku55.ts` | Keep | Change-impact | Financial, Governor | 0.3 s | Protects: real sender and factory adaptive default; unverified controls denied before dispatch; tools replay and fee truth. |
| `v6834-lite-basic.ts` | Keep | Change-impact | — | 0.4 s | Protects: basic submit poll and receipt; unsupported fields and advanced modes block before fetch; all basic limit combinations. |
| `v6842-r1-creative-receipts.ts` | Keep | Change-impact | Financial | 0.5 s | Protects: exact receipts single projection and confidence; actual sender correlations and returned image count; actual page callback to canonical sink. |
| `xai-discovery-auth.ts` | Keep | Change-impact | Security | 0.2 s | Protects: xAI raw-model discovery must authenticate. |

### recovery-review (8 files: 0 always-on, 8 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `clear-draft.tsx` | Keep | Change-impact | Privacy | 0.8 s | Protects: clears only the draft; evidence disqualifies; mounted button. |
| `closing-review.ts` | Keep | Change-impact | Security, Governor | 2.9 s | Protects: closing review is its own authority, never owner Stop. |
| `cost-aware-failover.ts` | Keep | Change-impact | Security, Financial, Governor | 2.8 s | Protects: opt in remaining reservation; durable cost checkpoint; execution remaining job wallet. |
| `creative-closing-review.ts` | Keep | Change-impact | Security, Governor | 2.9 s | Protects: creative closing-review policy, through the REAL runJob closing review (only the reviewer's reply is scripted). |
| `discard-draft.tsx` | Keep | Change-impact | Privacy | 1.2 s | Protects: Discard draft (one term, from the initial composer onward, no resurrection) and Standalone source honesty. |
| `execution-seats.ts` | Keep | Change-impact | — | 0.4 s | Protects: real execution seat and logical owner. |
| `owner-decision.tsx` | Keep | Change-impact | Governor | 5.5 s | Protects: owner decision lifecycle (H1). |
| `return-to-plan-owner.ts` | Keep | Change-impact | — | 0.4 s | Protects: return preserves history. |

### storage-integrity (30 files: 3 always-on, 27 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `governor-evidence-integrity.tsx` | Keep | Change-impact | Privacy | 0.6 s | Protects: Governor evidence integrity. |
| `governor-evidence.ts` | Keep | Change-impact | Privacy, Governor | 0.3 s | Protects: asof and eligibility; immutable reload and grades; strict storage and erasure. |
| `memory-provenance.ts` | Keep | Change-impact | Privacy, Governor | 0.2 s | Protects: memory provenance & freshness: source refs on explicit writes, one freshness resolver (repository snapshot / project file), ACCEPTED·STALE,…. |
| `package-fingerprint.ts` | Keep | Change-impact | Security | 0.1 s | Protects: package fingerprint ordering, fixed at the source. |
| `repository-intelligence.ts` | Keep | Change-impact | Security | 1.8 s | Protects: read-only Repository Intelligence: the LocAI gate, a real index of THIS tree with snapshot identity, bounded code-aware retrieval, bounded reads,…. |
| `source-production-contract.ts` | Keep | Change-impact | — | 2.6 s | Protects: live index namespace no edit root. |
| `tai-appearance-store.ts` | Keep | Change-impact | — | 0.3 s | Protects: TAI's saved look in the launcher's versioned file (`.locai/tai/preferences/appearance.json`), the same pattern as the voice calibration: written…. |
| `tai-look-media.ts` | Keep | Change-impact | Privacy, Governor | 0.6 s | Protects: the owner's optional local copy of a frame TAI was shown. |
| `tai-memory-store.ts` | Keep | Always-on | Privacy | 0.2 s | **Always-on:** Memory delete really removes text, vectors and logs. Protects: TAI's launcher-side memory store on node:sqlite: create, read, update and delete (a delete removes the text from the store, its vectors, the…. |
| `tai-model-config.ts` | Keep | Change-impact | — | 0.1 s | Protects: the TAI model configuration contract (`locai.tai.modelConfig/1`). |
| `tai-session-evidence.ts` | Keep | Change-impact | Security, Privacy, Governor | 0.2 s | Protects: each retained TAI conversation carries its evidence inside the EXISTING transcript record and both exports: its own lifecycle and turns…. |
| `v684-r1-transcript-integrity.ts` | Keep | Change-impact | — | 0.2 s | Protects: long partial final retained export reload. |
| `v684-tai-transcripts.ts` | Keep | Always-on | Privacy | 0.6 s | **Always-on:** Transcript retention: atomic delete, no resurrection. Protects: actual text delivery provenance reload export; retention atomic delete no resurrection no financial mutation; strict failures and terminal flush. |
| `v6842-ledger-history.ts` | Keep | Change-impact | Privacy | 2.2 s | Protects: bounded chronological paging and complete scope; evicted receipt noop and causal late actual; signed legacy amounts are not zeroed. |
| `v6842-r1-wallet-hydration.ts` | Keep | Change-impact | Financial | 0.1 s | Protects: valid readonly legacy atomic reload and cross tab. |
| `v6854-sanitizers.ts` | Keep | Change-impact | Security | 0.1 s | Protects: sanitizer control boundaries and unicode; reference failure retains original cause. |
| `v6861-tai-library.ts` | Keep | Change-impact | Privacy, Governor | 0.3 s | Protects: TAI's own storage (taiLibrary) and transcript retention. |
| `v6862-activity-ledger.ts` | Keep | Change-impact | Privacy, Governor | 0.3 s | Protects: the TAI Activity Ledger store (scripts/tai-store/activity.mjs, node:sqlite + JSONL journal, in a temp dir) and the phase-2 recorder that feeds it:…. |
| `v6863-launcher-boundary.ts` | Keep | Always-on | Security, Governor | 0.4 s | **Always-on:** Launcher ingress boundary: foreign host/origin, forged identity and missing credential refused on every route. Protects: the launcher's one ingress boundary, against the REAL launcher process (scripts/dev-local.mjs, launcher only, on a test loopback port). |
| `v6873-kept-objects.ts` | Keep | Change-impact | Privacy | 0.3 s | Protects: kept objects on the Mac (v6.8.7.3 D8): the page client through the launcher's guarded `/tai/objects` routes to the store in `.locai/tai/objects/`: keep, list without pictures, get byte for byte, rename, find by name or notes (best match or none), delete and clear all remove the files; non-PNG bytes, pictures over 8 MB and path-like ids are refused. |

### surface-parity (22 files: 0 always-on, 21 change-impact, 1 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `control-coherence.tsx` | Keep | Change-impact | Financial | 0.5 s | Protects: gemini thinking and sonnet lowest mounted; shared execution saved prompt budget; actual producer environment. |
| `conversation-presentation-parity.tsx` | Keep | Change-impact | Security | 0.6 s | Protects: PERMANENT Conversation Presentation Parity suite (release infrastructure). |
| `conversation-workspace-lifecycle.tsx` | Keep | Change-impact | Security | 3.3 s | Protects: actual workspace matrix; projects send persist reload; anthropic projects production events. |
| `exact-contract-parity.ts` | Keep | Change-impact | Financial | 0.2 s | Protects: Surface parity / capability matrix (the former "Parity audit" Hub preset, now a permanent deterministic Bench suite). |
| `gemini-argon-surfaces.tsx` | Keep | Change-impact | — | 0.9 s | Protects: interact real sender own bubble tool receipt reload; project real sender failed tool shared disclosure; argon roundtable hub compare existing pipeline parity. |
| `gemini-creative-closure.tsx` | Keep | Change-impact | Financial, Privacy | 13.0 s | Protects: routes are decided by one authority; upload receipt and reuse via production uploader; v1b omni 1. |
| `gemini-creative.tsx` | Keep | Change-impact | Financial, Governor | 2.3 s | Protects: v1b i; image is one shot v1beta with reason; omni keep is explicit and edit chains. |
| `gemini-defaults.ts` | Keep | Milestone | — | 26.2 s | *Milestone: slow (26.2 s) and not protected.* Protects: roster default is pinned 38; quickask never prefers alias; sender default model is pinned. |
| `gemini-evidence-in-turn.tsx` | Keep | Change-impact | — | 1.1 s | Protects: Gemini Search evidence belongs INSIDE its own assistant turn on every supported host. |
| `gemini-image-ui.tsx` | Keep | Change-impact | Financial | 0.5 s | Protects: v1b img; thinking control only where profile allows; unknown price is explained. |
| `gemini-plan-closure.ts` | Keep | Change-impact | — | 0.2 s | Protects: veo wire is unchanged long running; static rosters match qualified profiles. |
| `gemini-projects-roundtable-integration.ts` | Keep | Change-impact | — | 0.4 s | Protects: real sender context and file authority; real speaker context and file authority. |
| `gemini-search-widget.tsx` | Keep | Change-impact | Financial | 0.5 s | Protects: quickask widget renders interactions grounding; ungrounded ask has no search ui; interact tool event carries suggestions. |
| `gemini-surfaces-projects-ledger.tsx` | Keep | Change-impact | Financial | 28.5 s | Protects: actual composer exact or explicit unknown; projects sender streams and prices exactly; ledger shows transport and fallback. |
| `gemini-surfaces-transport.ts` | Keep | Change-impact | Security, Financial, Governor | 0.3 s | Protects: alias settles only reported exact model; video pdf reach shared wire; interact streams over v1. |
| `gemini-turn-identity.ts` | Keep | Change-impact | Security | 0.5 s | Protects: viewIdsFor aligned with viewFor; roundtable seat continues by turn id; projects chat continues by turn id. |
| `locai-source-surfaces.tsx` | Keep | Change-impact | Privacy | 0.8 s | Protects: ONE read-only Repository Intelligence, consumed by Interact, Projects and Roundtable in their own UX; never the whole repository, never writes. |
| `moonshot-surface-integration.tsx` | Keep | Change-impact | — | 1.0 s | Protects: canonical capability query + ToolsSection + ComparePage + Projects sender + runHubWorkerTurn → shared service broker. |
| `provider-evidence-v6832.tsx` | Keep | Change-impact | — | 1.5 s | Protects: responses search evidence; anthropic search fetch; compat metadata only. |
| `roundtable-stances.ts` | Keep | Change-impact | Security | 0.2 s | Protects: Roundtable stance cleanup: removed legacy built-ins, Engineering Design Sprint with RCA, explicit verdict policies, enforced requirements,…. |
| `source-iterative-authority.tsx` | Keep | Change-impact | Security | 2.7 s | Protects: modes failures precedence; interact gpt anthropic memory independent; projects roundtable gpt anthropic. |
| `v6834-model-intake.tsx` | Keep | Change-impact | — | 0.4 s | Protects: exact capabilities rosters and negative tool claims; basic pages selection hides unsupported controls without network. |

### ui-honesty (7 files: 1 always-on, 6 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `approval-resolvers.tsx` | Keep | Change-impact | Security, Governor | 0.9 s | Protects: typed task authority; resolvers and approve dispatch; unexercisable native owner ack. |
| `layer-contract.ts` | Keep | Change-impact | Security | 0.4 s | Protects: one overlay/stacking authority. |
| `lifecycle-actions.tsx` | Keep | Always-on | Governor | 1.8 s | **Always-on:** Stop Job shows only while something is cancellable; owner Stop kept. Protects: UI / Button Honesty (the former "Button honesty check" Hub preset, now a permanent Bench suite). |
| `mission-surfaces.tsx` | Keep | Change-impact | Financial | 1.0 s | Protects: every Mission Control surface consumes the canonical lifecycle: Build Crew never says "Working" on a settled job, context popovers never overlap,…. |
| `new-models-containment.ts` | Keep | Change-impact | — | 0.2 s | Protects: New Models containment is a LAYOUT contract (a test renderer cannot measure boxes), so this is an honest source-static check over the final…. |
| `test-bench-lifecycle.tsx` | Keep | Change-impact | — | 0.5 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. LocAI Test Bench owner-smoke UI (scroll owner, candidate acknowledgement, run status). |
| `test-bench-ux.tsx` | Keep | Change-impact | — | 0.5 s | Owner (2026-11-07): Test Bench is still used and vital for end-to-end self-builds. LocAI Test Bench new-run view explains itself. |

### work-queue (9 files: 1 always-on, 8 change-impact, 0 milestone, 0 delete)

| File | Disposition | Tier | Invariant | Time | Reason |
|---|---|---|---|---|---|
| `actions-and-resolution.tsx` | Keep | Change-impact | — | 0.7 s | Protects: one action bar; inspector no router; resolve with evidence. |
| `gate-d4-adversarial.ts` | Keep | Change-impact | Security, Governor | 6.9 s | Protects: — Gate D D4, all twelve ── The twelve adversarial cases listed in docs/build-contract/v6.8.4.3/GATE_D_REMOTE_LANE.md (D4), each one named so it…. |
| `github-mutations.ts` | Keep | Always-on | Security | 0.2 s | **Always-on:** GitHub writes need owner preview + native presence; conflicts and retries never duplicate. Protects owner-approved GitHub writes: preview, native owner presence, conflict and idempotent retry. The probe kit posts through this path. |
| `github-publisher.ts` | Keep | Change-impact | Security, Governor | 1.3 s | Protects: publisher ordered recoverable contained gates; publisher untrusted inputs and divergence. |
| `github-workqueue.tsx` | Keep | Change-impact | Security, Governor | 0.8 s | Protects: single authority and legacy orphan; mounted issue truth safe review; intake unsent preview remote receipt. |
| `owner-smoke-ticket.tsx` | Keep | Change-impact | — | 0.5 s | Protects: edit and counts; mounted resolved. |
| `remote-lane-ui.tsx` | Keep | Change-impact | — | 0.5 s | Protects: mounted real publication status and retry. |
| `remote-lane.ts` | Keep | Change-impact | Security, Governor | 4.4 s | Protects: real helper checkpoint publishes and recovers; publication failure not verification failure; execution latch actual entrypoints. |
| `surface-handoffs.ts` | Keep | Change-impact | — | 0.5 s | Protects: explicit request matrix; draft with provenance and review gate; structured repair request. |

## Where tests run, and the known failures (grid modernization, 2026-11-17)

### Where tests run

| Place | Swift | Apple Intelligence | Camera | Full Xcode | What runs there |
|---|---|---|---|---|---|
| Claude's Linux container | not installed (a builder can add Linux Swift) | no | no | no | The quick lane. Swift files report NOT RUN (needs macOS). |
| GitHub's hosted Linux runner | yes | no | no | no | Nothing now: the hosted Actions budget is used up. |
| **Sandbox Mac** (`locai-sandbox`, a Tart VM, 8 GB, macOS 27.2) | Apple Swift 6.4.2, Command Line Tools | no | no | no | `sandbox-ci` on every `claude/**` push; the screen-geometry diagnostic (all eight native simulations) when Swift changes; **the milestone grid**, started by Ty with runner `locai-sandbox`. |
| Ty's Mac | yes | yes | yes | yes | The probe stages (`docs/PROBE_KIT.md`). |

**Everything in the milestone grid can run on the sandbox Mac.** The grid runs `tests/` only. It needs Node 24, a Python
with a ready-made Pillow 11.3.0 (the Qwen-fixture tests) and `swiftc` (the native preflight and the Swift-compiling
tests). No grid test uses Apple Intelligence, a camera or full Xcode: those are scripted there. All eight native
simulations compile and pass on the sandbox's Swift 6.4.2 (diagnostic run 44171677565).

**What cannot run on the sandbox Mac, and where it runs instead (Ty's Mac):**
- **Full Xcode:** `evals-package-build` (in `ci` and `sandbox-ci`). The LocAIEvals package's tests need Swift Testing's
  macros and Apple's Evaluations framework, which only full Xcode has. With only the Command Line Tools it now reports
  **NOT RUN `NEEDS_FULL_XCODE`** before building (it used to FAIL every sandbox run). It counts on Ty's Mac: the `ci`
  stage and the check-up probe (`onit-b-checkup`).
- **Apple Intelligence** (Apple's on-device model, its private cloud, Evaluations): the `knowing`, `ready`, `hands`,
  `afm-native-context`, `insights`, `pickup` and `onit` stages.
- **Camera and the real desk:** the `desk-*`, `pickup-*` and `hands-*` stages.
- **Ty at the keyboard, the running app, notifications:** `locai-launcher` and `capture-shield-gallery` in `ci`, and every stage
  that asks him a question.

### Swift-compiling tests

Since Ty's answer 1, all fourteen are in `REQUIRES_SWIFT_TESTS`: without Swift they report NOT RUN (needs macOS), and
the sandbox's "Swift-only test files" step runs them. The four added are `v686-iphone-senses` (screen-geometry; it reached
the grid unseen because it was not listed), `tai-voice-yield`, `v687-hands-rules` and `tai-voice-bargein` (its one
"BLOCKED: Swift toolchain missing" message now uses the standard "NOT RUN: Swift toolchain missing" wording; any other
reason still fails).

### The five "Linux-only" script tests (settled)

They were never about Linux: each read a file from the Grok app template this project started from, which is not in this
repository, so they failed in every fresh checkout. None is in the milestone grid.

| File | Was failing | Cause | Now |
|---|---|---|---|
| `scripts/brand-check.test.mjs` | 3 of 29 | Pinned the wording of `.grok/skills/og/SKILL.md` and an archived AGENTS file, never in this repository. | Those 3 checks **removed** (Ty's yes, house rule 13); 26 of 26 pass. |
| `scripts/write-atomic.test.mjs` | 1 of 11 | Read `.grok/skills/og/` documents, never in this repository. | That check **removed** (Ty's yes); 10 of 10. |
| `scripts/grok-pwa-plugin.test.mjs` | 1 of 47 | Asserted the template's Nitro `serverDir: "./server"`, which `vite.config.ts` never had. | That assertion **removed**, the plugin-wiring check kept (Ty's yes); 47 of 47. |
| `scripts/with-app-env.test.mjs` | 3 of 12 | Read the developer's own git-ignored `.grok/app-env.json`. | **Rewritten:** each CLI test runs an exact copy of the wrapper in a temporary workspace with its own app env (and one with none); 12 of 12. |
| `scripts/check-auth-invariant.test.mjs` | 1 of 11 | The same file. | **Rewritten** to resolve temporary workspaces; 11 of 11. |

### Inherited failures (settled)

| File | Cause | Now |
|---|---|---|
| `tests/mounted-ui/tai-native-rail.tsx` | v6.8.7.2 (`bdd881f8`, D9) retired the `TaiNativeRail` wrapper; its panels moved to Insights › Health. | **Fixed:** mounts the same production panels directly; every behaviour assertion kept. |
| `tests/mounted-ui/app-root.tsx` (`release.current_ui_notes_render`) | The v6.8.7.4 close label ("Owner-accepted exceptions recorded") dropped the form every current release heading uses, so "the current release states its owner-smoke outcome and qualification lifecycle" (`owner.10.09`) failed on `main`. | **Fixed** in the release notes, words only: "Owner smoke: exceptions recorded (owner-accepted after onit-close on Ty's Mac) · Qualification in progress". |
| `tests/mounted-ui/about-locai.tsx` | v6.8.7.2 (`178de9ce`) moved the Governor switches from checkboxes to the shared `Toggle` (a `role="switch"` button). | **Fixed:** a switch is clicked when not already in the wanted state; every policy assertion kept. |
| `tests/live-session/v686-macos27-readiness.ts` | The inert-stub check pinned a first line; v6.8.7.4 then added flagged blocks. | **Fixed** here and on v6.8.7.4 (G9): the merged file passes. |
| `tests/mounted-ui/tai-vision-evidence.tsx` | (1) the private-cloud quota read counted as a capture; (2) the look instruction moved to the turn's own message (v6.8.7.4 D2); (3) the manual Look diagnostics moved to TAI Tuning › What TAI can do › Vision (v6.8.7.2 D9). | **Fixed** (Ty's answer 3): the whole file passes, every later assertion unchanged. |
| `tests/live-session/tai-persona-registry.tsx` | Two instruction senders had no registry entry. | **Fixed on v6.8.7.4** (G8); passes on the merged tree. |
| `tests/live-session/tai-voice-bargein.ts` | Since `5e8f6cd7` a recognised "wait" carries an interruption, so "known limit still reproduces" checks failed. | v6.8.7.4 G5 gave Y3 ordinary words; **this branch gives Y4 the same**, which was still failing on the merged tree. Passes. |
| `tests/mounted-ui/gallery-radial-preview.tsx` | Reads commit `94815e99`; a shallow clone lacks it. | Environment only; the grid checks out full history. |
| `tests/live-session/v6873-desk-routing.ts` | **Product:** since `c058a6f1` the desk decision is asked only for turns the pre-screen flags; "What is this?" and "Where do I start?" are not flagged, so no desk look is taken. | **Fixed in v6.8.8 U2** (was `KNOWN_FAILING`, "question 4"): with the Desk Lab live every unrecognised turn takes the desk decision. The test passes, unchanged. |

## v6.8.8.2 to v6.8.8.6 (closed, merged to main): their rule-19 lines

Moved in v6.8.8.8 session 7B, each build's lines to its own folder, word for word and in order, to keep this page under the 512 KB document limit (`scripts/check-no-artifacts.mjs` DOC_SIZE; house rule 11: a build's documents live in its folder): [v6.8.8.2](build-contract/v6.8.8.2/TEST_DISPOSITION.md), [v6.8.8.4](build-contract/v6.8.8.4/TEST_DISPOSITION.md), [v6.8.8.5](build-contract/v6.8.8.5/TEST_DISPOSITION.md), [v6.8.8.6](build-contract/v6.8.8.6/TEST_DISPOSITION.md). Those folders hold only this file on this branch (their plans and reports are on the archive branches); they move to the archive branch at v6.8.8.8's close with the other older folders (house rule 16).

## v6.8.8.7 (closed, merged to main in PR #126): its rule-19 lines

Moved in v6.8.8.8 session 7 to the build's own folder, [docs/build-contract/v6.8.8.7/TEST_DISPOSITION.md](build-contract/v6.8.8.7/TEST_DISPOSITION.md), word for word and in order, to keep this page under the 512 KB document limit (`scripts/check-no-artifacts.mjs` DOC_SIZE; house rule 11: a build's documents live in its folder). They move with that folder to the archive branch at v6.8.8.8's close (house rule 16).

## v6.8.8.8 session 1, Gate B

A replay's conversations are sealed from Ty's own (B1), the replay records what the deep brain asked for and what LocAI ran (B2), a reply that says "nothing was done" on a turn where something was is a miss (B3), and the run says its brain, arrangement and cost in one line above the button (B4).

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s1-replay-sealed.ts` | Keep (new), change-impact | B1: `newTaiSession`, the controller's two session creations, the saved record and its history entry carry `replay: true` only while the replay mark is on (absent otherwise); `resolveThread` carries nothing in while the replay runs (and carries as before when not); `loadHandoverNote` reads no note while it runs; the observer writes no handover note from a conversation carrying the mark yet still tells the noticer it ended; `lastOwnConversation` skips a replay by its index entry or by its record, so the conversation after a replay carries Ty's last real one (also through the real transcript store). |
| `tests/live-session/v6888-s1-tool-record.ts` | Keep (new), change-impact | B2: `TOOL_CODES`, `TOOL_WORDS`, `toolsOf`, `ranCode`, `toolCells`; `replayMetrics` adds the nonzero `ran<Tool>` counts, `toolCallsNotRun`, `ranCodes<a>to<b>` (two digits a case, six cases a number, a short last one padded, 99 not found, 98 another tool) and `errand<ID>`; a full run stays under the receipt's 64 metrics and the run's own fields survive its sanitizer (a saturated run is cut from the judge's tail only); the CSV gains "asked for", "LocAI ran" and "this run"; the real errand routes `errandTurn` started (start) and answered (revise, cancel); a look-up beside another call keeps `called` and records `ran`, `outcome` and `notRun`. B3: `doneOnRoute` names each kind of thing done and nothing for what was only asked or recorded elsewhere; `noFalseCorrection` is on every case, misses the correction words on a turn with something done (naming the kind), passes them on a turn with nothing done, and can be turned off; `NOTHING_DONE` holds the shared words. |
| `tests/mounted-ui/v6888-s1-run-line.tsx` | Keep (new), change-impact | B4: the real Check-up's replay row has one "This run: brain · arrangement · cost" line last in the pill block, directly above the button row, with the plan's element holding only the account's words; `data-provider` hybrid (private cloud), gemini, claude; dollars for a paid model, calls for the private cloud, all sentences counted for a paid seat; the stylesheet's three colours; the result shows the line the run began with (not the seat chosen since), the CSV's "this run" column carries it on every row, an older result shows none. |
| `tests/live-session/v6887-s4-measure.ts` | Rewrite (one proof), rule 19 | `v6887.s4.m3.the_cost_line_says_the_brain_and_the_cost` read `replayCostLine`; rewritten in v6.8.8.8 s1 B4: `replayCostLine` removed, the proof reads `replayRunLine` ("This run: brain · arrangement · cost") for the private cloud, a paid model's dollars, and a model with no price. |
| `tests/mounted-ui/v6887-s4-checkup-rows.tsx` | Rewrite (one proof), rule 19 | `v6887.s4.m3.the_replay_row_names_the_brain...` read the calls and dollars in `[data-sk-replay-plan]`; rewritten in v6.8.8.8 s1 B4: they are read from `[data-sk-replay-this-run]` and the plan's element keeps the account's words. |
| `tests/mounted-ui/v6887-s2-replay-pills.tsx` | Rewrite (one assertion), rule 19 | "about N private-cloud calls" is now read from `[data-sk-replay-this-run]`; the plan's words stay in `[data-sk-replay-plan]`. |
| `tests/live-session/v6886-s5b-gate-g-errand.ts` | Keep, one assertion added | `g_his_yes_is_sent_with_the_digest_she_read...` also asserts his yes to the booking's terms routes `errandTurn: 'answered'` (B2). |
| `scripts/probe/replay-who-answered.test.mjs` | Rewrite (one assertion), rule 19 | The CSV column test pinned `noMacCommand` as the last column and 11 base columns; it now pins `this run` last, `noFalseCorrection` the last check and 14 base columns (B2 added "asked for" and "LocAI ran", B4 "this run"). |

### Gate B, controller mark (after CI on `session-contract.ts`)

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s1-replay-sealed.ts` | Keep, rewritten (controller proof) and two proofs added | The controller no longer imports `telemetry/replayGate`; it takes `replayMark?: () => boolean` and both `newTaiSession` calls read it. The controller proof now builds `TaiSessionController` with `replayMark: replayRunning`; new `the_controllers_mark_follows_the_replayMark_it_is_given_and_none_given_means_no_mark` (a stub mark, none given, a truthy non-true value) and a source scan that `host.ts` constructs the controller with `replayMark: replayRunning` and `sessionController.ts` imports nothing from `telemetry/`. `tests/live-session/session-contract.ts` (`v683.p0.controller_no_host_authority`) passes. |

## v6.8.8.8 session 1, Gate D

The errand that comes back (D1), the false correction (D2), calculate (D3), what the private cloud should be handed (D4).

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s1-errand-carry.ts` | Keep (new), change-impact | D1: `modelTurn` strips her errand line (the cause); `carryThread` carries neither his errand request nor her errand line, other earlier turns still come, and with `errandOpen` adds one `carried-errand:<session>` line that says "waiting in Today", has no question mark and never asks to carry on (absent otherwise, carrying the restrictions of the turns it stands for); `errandExchanges` (errand and booking turns and the user turn each answered); `errandOpenFrom` (named or started there, never closed, never an unread store); `resolveThread` reads the errand store only when there are errand exchanges, a failing read says nothing, and no user turn of a new conversation's start is an errand request; `errandQuestion` and `answer_errand` are offered only in the question's own conversation (a different one, a turn with no conversation, and a question asked with none, get nothing). |
| `tests/live-session/v6888-s1-action-truth.ts` | Keep (new), change-impact | D2: a claim sentence with no dispatched action stands when the route shows something done after her words (kept, corrected, already, a tool that ran such as calculate, an errand or booking, a hold, a host action, a Mac command done), streamed or not, with no "Action claim replaced" note; the same stream with nothing done, or only `not-kept`, a look-up only asked, `remember` or a Mac command that only asked, says `NOTHING_DONE`; nothing after the claim is said before the reply resolves and the text after it follows in order; a dispatched action is still corrected from the dispatcher; a capability that ran lets the claim stand; a promise is recorded not started only when nothing was done by the time the reply resolved. |
| `tests/live-session/v6888-s1-calculate.ts` | Keep (new), change-impact | D3: `calculate` for each sum (precedence, `×`, `x`, `÷`, unicode minus, percent, thousands commas, right-associative powers, `-2^2`, `2^-1`, `0.1+0.2`, a trailing `=`) and each refusal by reason (empty, not-arithmetic, unbalanced, divide-by-zero, too-long, too-deep, not-finite); `calculate.ts` has no `eval(` or `Function`; `CALCULATE_TOOL`, `CALCULATE_RULE` at the end of `TURN_TOOLS_RULE`, `turnToolsNow` and both seats' default lists carry `calculate` right after the five (`answer_errand` after it only while one waits), `TOOL_ACT.calculate` is `answer`; `readerMessages` appends the rule; `runDeepTool` hands the result (or `NOT_CALCULATED_LINE`) to the seat in `context.calculated`, records `called`/`ran`/`outcome` (`done` or `refused-<why>`), says her words first; `qwenTurnNote` carries the line. |
| `tests/live-session/v6888-s2-test-runs.ts` | Keep (new), change-impact | S1: the turn recorder's records (a model-answered turn and a notes-only text turn) carry `replay: true` for a replay session and no such key otherwise; `endedSession` carries it for a replay session only; `noteEligible` refuses a memory marked `testRun` and `noteSources` leaves it out (also a marked conversation summary), the same memory unmarked still counts. S4: a due reminder is not presented, not consumed and not in the reply while `deps.replay` (or the real replay gate) says a replay runs, and leads the wrapper's next answer after it, consumed once; `waitingLabel` is null and `openWaiting` false, the opener never called, during a replay and both are back after. S5: the spoken-style line is `TAI_PERSONA.spokenStyle`, covers several things asked, and an owner override of `tai.persona.spoken-style` replaces it in the compact rendering. |
| `tests/mounted-ui/v6888-s2-today-kept.tsx` | Keep (new), change-impact | S2: `TaiKeptChanges` (TIA › Today) lists a marked change first with the badge words, then the memories and note lines a test run taught, then the unmarked changes; "Undo all learned from test runs" is present only when something is marked; nothing is POSTed on mount; pressing it POSTs `undo-test-runs` once and reads again; a change's own Undo POSTs `undo` with its id; the help line carries "N changes while you were away". S3: the Memory screen lists all 25 of 25 memories (no cut at 20) in a list with class `is-whole`, and the line over it is `rememberedLine(25, 3)`. |
| `scripts/tai-store/test-runs.test.mjs` | Keep (new) | Script test; S1 and S2 launcher side: what the store, the noticer and sleep do with a replay's conversations and with memories and changes a test run taught (marking, the `kept` view, `undo-test-runs`). |
| `scripts/probe/replay-pcc-tools.test.mjs` | Keep (new) | D4: the step is listed after `replay-pcc` in `replay-1`, with `withCalls` and darwin; the three tool lists (`full`, `five`, `noLook`) and their calculate line; 36 requests (12 x 3) with each list's tools as sent and the rule in the system line; per-list numbers, `UnwantedLookUps` only on sentences that are not look-up cases, under the receipt's 64; allowance refusal is NOT RUN `ALLOWANCE_*`; an overridable refusal asks Ty (y posts `/tai/pcc/override`, runs, posts `/tai/pcc/override/end` even when stopped early; anything else, or no one to ask, is NOT RUN); three first failures stop it with NOT RUN `PCC_<code>`. |
| `scripts/probe/replay-1.test.mjs` | Rewrite (counts), rule 19 | The script is 30 turns (o1, o2 added by D3); `found`, `foundOnce` and `cases` read 30. |
| `scripts/probe/replay-2.test.mjs` | Rewrite (counts), rule 19 | The script is 30 turns and its new-case set includes o1 and o2, so the baseline's re-judged 24 sentences still read `scriptCases` 24 of `cases` 30. |
| `scripts/probe/replay-readers.test.mjs` | Rewrite (counts), rule 19 | 28 sentences became 30 everywhere (calls, plan, requests, the miss mask 0x3FFFFFFF, `pccRight` 24 and 28, `todayRight` 26, 58 decisions, `todayFailed` 29). |
| `tests/live-session/v6888-s1-tool-record.ts` | Rewrite (counts), rule 19 | 30 cases; the last receipt number is `ranCodes25to30` (a full six cases); `runDone`/`runTotal` 30. |
| `tests/live-session/v6888-s1-replay-sealed.ts` | see Gate B, controller mark | |
| `tests/live-session/v6887-s5-errand-waits.ts` | Rewrite (one list), rule 19 | The deep seat's default list is the five and `calculate` (then `answer_errand` while one waits). |
| `tests/live-session/v6887-s1-replay-run.ts` | Rewrite (counts), rule 19 | 28 → 30, D3 added o1, o2: the replay is 30 sentences in 15 conversations (one literal each, the rest read `REPLAY_SCRIPT.length`); one end before each new conversation, finish and judged counts follow the script. |
| `tests/mounted-ui/v6887-s1-replay-list.tsx` | Rewrite (counts), rule 19 | 28 → 30, D3 added o1, o2: the Stat reads "1 of 30", the list has 30 rows under conversation headings counted from the script (15); the not-found reasons read `REPLAY_TURNS.length - 1` (29, all but the one pass). |
| `tests/live-session/v6887-s2-deep-tools.ts` | Rewrite (one list), rule 19 | The tools a seat passes are the five and `calculate`. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (lists), rule 19 | The default list, the list with a shortcut and the list without read `calculate` after the five. |
| `tests/live-session/v6887-s4-hands.ts` | Rewrite (lists), rule 19 | `turnToolsNow()` is the five, `calculate`, her Mac commands and the timers; with a shortcut tool it is 12 (the launcher's limit). |
| `tests/live-session/v6887-s4-countdown.ts` | Rewrite (count), rule 19 | 12 tools with a shortcut list (the five, calculate, two Mac commands, three timers, the shortcut tool). |
| `tests/live-session/v6887-s4-hands.ts` (`v6887.s4.h3.twenty_shortcuts_keep...`) | Rewrite (MAX_TOOLS 13), rule 19 | `MAX_TOOLS` is 13 (v6.8.8.8 s1 D3: calculate joins the five; `MAX_TOOLS_CHARS` unchanged at 12288); the list with a shortcut tool still fits both bounds. |
| `tests/live-session/v6887-s1-turn-tools.ts` | Rewrite (stand-in follows the launcher), rule 19 | Its local `MAX_TOOLS = 12` is now imported from `scripts/locai-pcc-service.mjs`, so the whole list with `answer_errand` (13) is held to the real bound. |
| `scripts/locai-pcc-service.test.mjs` (F2) | Rewrite (MAX_TOOLS 13), rule 19 | The chat route passes `MAX_TOOLS` (13) tools and 12288 characters; one more tool or character is still a 422 too-many-tools. |

### v6.8.8.8 session 2, Gate P (the short list, on_this_mac, the third pill, the allowance)

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s2-short-list.ts` | Keep (new), change-impact | P1: the live list is `full` for both brains and `turnToolsNow()` is `turnToolsFor('full')`; the short list's seven tools in order; his shortcut and the errand's answer ride on both; `deepToolList` follows `setArrangementForRun` and returns to live after null; the deep seat asks its list with `'pcc'` on a private-cloud turn and `'paid'` on a paid turn; both lists fit `MAX_TOOLS` and `MAX_TOOLS_CHARS` with 20 shortcuts and an errand question. P2: each `on_this_mac` kind reads as the six's own command (media as `control_media`), an unknown or missing kind reads as none; `runDeepTool` gives the same commands, line and route (but the tool names) for `on_this_mac` and its counterpart, an unreadable call is answered as any turn; `doneOnRoute` and `TOOL_ACT` treat it as a command. P3: the pills per seat, `offeredArrangement`, `runSettings`, the run line and the row's marks; a run holds the short list while it runs and clears it after. P5: `pccCallsOn`, `appleAnsweredAlone`, `asIsRunBefore`, `allowanceOf`, `allowanceLine`, and `runConversationReplay`'s allowance (null with a paid model). |
| `tests/mounted-ui/v6888-s2-short-pill.tsx` | Keep (new), change-impact | P3, P5 mounted: three pills with the private cloud in the seat and the run line for the short list; exactly the two old pills with a paid model (a short choice made before reads as the full list); a finished result shows `allowanceLine` (both forms), none for a paid seat or an older result. |
| `scripts/probe/replay-pcc-short.test.mjs` | Keep (new) | P4: `MAC_SENTENCES`, `macOf`, `macRight`, `unwantedMac`, `readerMetrics` with a `rightOf`, `missedLine`; the short-mac list is the app's own short list; `--only-list short-mac` asks and plans exactly 18 calls, a wrong kind, action or minutes is a miss, a command on a non-command sentence counts in `pccShortMacUnwantedMac`; an unknown list is NOT RUN `UNKNOWN_LIST` with no call; `--only-list` reaches the step's ctx through `runStage`; probe.mjs refuses a malformed one. |
| `scripts/probe/replay-pcc-tools.test.mjs` | Rewrite (four lists, 54 calls), rule 19 | Three lists and 36 requests became four lists and 54 (12 x 3 + the short list's 18); `listOf` reads `on_this_mac`; the plan, the override and the early-stop counts follow. |
| `scripts/probe/replay-1.test.mjs` | Keep, extended (P5) | The stage's new metrics `runShortList`, `runPccCalls`, `runPccCallsAppleAlone`, `runAppleAloneSentences`, with a reference "As she is" run (and the runs that do not count as one) and without one (-1). |
| `scripts/tai-store/test-runs.test.mjs` | Keep, extended (S2 follow-up) | `turnsWithConversations` on a real telemetry store; a habit whose evidence turns are not in `turns()` is marked `testRun` in `keptView()` through `turnsByIds` and is not marked without it. |
| `tests/live-session/v6887-s1-turn-tools.ts` | Rewrite (two assertions), rule 19 | `TOOL_ACT` has `on_this_mac`, which only the short list offers: "one act for each tool" reads the tools of both named lists, and the command-act list gains `on_this_mac`. |
| `tests/live-session/v6887-s2-replay-arrangement.ts` | Rewrite (one proof, two assertions), rule 19 | `REPLAY_ARRANGEMENTS` has a third, `deep-first-short`, "Deep brain first, short list". |
| `tests/live-session/v6887-s5-two-commands.ts` | Rewrite (one assertion), rule 19 | `MAC_COMMAND_TOOLS` gains `on_this_mac`. |
| `tests/mounted-ui/v6887-s2-replay-pills.tsx` | Rewrite (one assertion), rule 19 | With the private cloud in the seat the replay row shows three pills. |

## v6.8.8.8 session 3, Gate A

Ty's rulings from session 2 (the private cloud live on deep brain first with the short list; "On-device decision first" as a pill) and three faults by cause (a look-up that read nothing, a correction after a keep that was kept, a replay that read his calendar, a keep he did not ask for).

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s3-gate-a.ts` | Keep (new), change-impact | A0: the three live values (`LIVE_DEEP_TOOLS` both true, `LIVE_TURN_ARRANGEMENT` both deep-first, `LIVE_DEEP_TOOL_LIST` short for the private cloud and full for the paid model), `deepTrialApplies` false for both brains with the trial on, the pills per seat (the third, "On-device decision first", only for the private cloud, a pill not offered reads "As she is"), `runSettings` for each pill and seat, `replayRow`'s marks ("As she is" on the private cloud is deepFirst and shortList; on-device-first is onDeviceFirst with no deepFirst; a paid seat adds paidSeat), `replayCalls`, a run holds its pill's settings and the live values return (also when it throws), `asIsRunBefore` takes the newest finished on-device-first run and skips a deep-first one, `allowanceLine`'s words. A1: a look-up that read no page asks the seat once more with `context.unread` (the query, "could not be read"), the reply is the seat's answer and never LocAI's failure line, her words and the lead come first, an answered, stopped or off look-up asks nothing more, and `webLookup`'s `answerUnread` returns only the lead. A2: a keep's claim stands with no "Correction" when the record shows the keep kept (streamed or not; kept, corrected or already), waits until the reply resolves, and says the old correction (`UNCONFIRMED_WORDS`) when no keep is on the record, the keeper refused, or another action is also unsettled, failed or refused. A3: `replayCalendarEvents` (a trip next week, an empty today, fixed `now`), `upcomingEvents` during a replay answers from the made-up calendar and never calls the native calendar (back after `replayEnded`), `findTrip` in a replay reads the calendar only and says Mail, Shelf and files were not read, a judged replay's CSV holds no title from a stubbed real calendar. |
| `scripts/probe/replay-s3.test.mjs` | Keep (new) | A4: `noKeep` is last in `EXPECT_ORDER`, checked on every case but the keeps (c1, l1), misses a kept, corrected or already keep or her remember tool run (with `MISS_WORDS.noKeep`), passes a refused keep, is off for a `remember` case or `noKeep: false`, reads every record of a sentence, adds `missedNoKeep` and its CSV column before "this run". A2: `saysUnconfirmed`, and `noFalseCorrection` misses "Correction:" plus the unconfirmed words only on a turn whose record shows the keep kept. A0: `asIsRunBefore` and `allowanceLine` words. A3: the script's made-up calendar (a Chicago trip 7 days out for 4 days, today empty). |

### v6.8.8.8 session 3, Gate A: tests rewritten under rule 19

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s2-short-list.ts` | Rewrite (live values, pills, allowance words), rule 19 | The live list is short for the private cloud and full for the paid model; `deepToolList` follows a run and returns to live; the third pill is `on-device-first` ("On-device decision first", private cloud only; the paid model's choice reads "As she is"); `runSettings`, run line and row marks for the new pills; a run holds its list and clears it; `asIsRunBefore` is the on-device-first run; `allowanceLine` says "in your last run with the on-device decision first". The deep seat, `on_this_mac` and the bounds proofs are unchanged. |
| `tests/mounted-ui/v6888-s2-short-pill.tsx` | Rewrite (third pill, allowance words), rule 19 | The private cloud's third pill is "On-device decision first" and changes the run line; a paid model has the two old pills and an on-device-first choice made before reads "As she is"; the allowance line's two forms carry the new words. |
| `tests/mounted-ui/v6887-s2-replay-pills.tsx` | Rewrite (one assertion), rule 19 | The private cloud's third pill label is "On-device decision first". |
| `tests/live-session/v6887-s2-replay-arrangement.ts` | Rewrite (pills, calls), rule 19 | `REPLAY_ARRANGEMENTS` ends with `on-device-first`; "As she is" asks every sentence on the private cloud, "On-device decision first" fewer; the plan proofs ask for the arrangement they name. |
| `tests/live-session/v6887-s5-gate-l.ts` | Rewrite (L1 values, L4 trial), rule 19 | The records are deep-first with tools for both brains (frozen, read per seat, a held run beats them); `deepTrialApplies` is false for both brains so the trial changes no value. |
| `tests/live-session/v6887-s4-measure.ts` | Rewrite (records, trial, as-is run), rule 19 | The two records and the deep seat's tools setting read the private cloud's new values; the trial changes nothing; an ordinary turn goes deep-first on the live arrangement and asks readiness, a held split never does; "As she is" holds deep-first for either seat and "On-device decision first" holds the split; the row's paid-seat mark is independent of the arrangement marks. |
| `tests/live-session/v6887-s2-deep-tools.ts` | Rewrite (one proof), rule 19 | The settings proof reads deep-first with tools live for the private cloud and the held split with tools off. |
| `tests/live-session/v6887-s2-deep-first.ts` | Rewrite (one proof), rule 19 | "Not ready" is proved on the live deep-first arrangement (it was Ty's trial's); a held split never asks readiness. |
| `tests/live-session/v6887-s1-turn-tools.ts` | Rewrite (rule and description wording), rule 19 | `TURN_TOOLS_RULE` says remember is called only when he asks her to keep something for later, never for what she is doing now and never on her own; the remember tool's description says the same. |
| `tests/mounted-ui/v6887-s4-checkup-rows.tsx` | Rewrite (trial line and chip), rule 19 | The trial switch still flips and the line says both brains already go to the deep brain first and the switch changes nothing; the chip never says "trying deep brain first". |
| `tests/mounted-ui/v6888-s1-run-line.tsx` | Rewrite (one assertion), rule 19 | The private cloud as she is asks every sentence; the older arrangement asks fewer. |
| `tests/live-session/v6888-s1-tool-record.ts` | Rewrite (one assertion), rule 19 | `noKeep` is the last check column, directly before "this run", after `noFalseCorrection`. |
| `scripts/probe/replay-who-answered.test.mjs` | Rewrite (one assertion), rule 19 | The newest check column is `noKeep`. |
| `scripts/probe/replay-1.test.mjs` | Rewrite (judge default, reference rows), rule 19 | A case that expects a keep is a `remember` case (every other case now also checks `noKeep`); the allowance reference is a run with the on-device decision first. |
| `tests/live-session/v6871-web-lookup.ts`, `v6874-floor-routing.ts`, `v688-p1a-turns.ts`, `v688-p1b-turns.ts`, `v688-u4-web.ts`, `v6882-after-b.ts`, `v6882-gate-c.ts`, `v6882-gate-f.ts`, `v6886-s5b-gate-r-query.ts`, `v6887-s5-errand-waits.ts` | Rewrite (hold the split), rule 19 | Each tests the on-device decision and the split arrangement with the deep brain's tools off (the hand-up, the fresh lookup, the writer, the router); the private cloud's live arrangement is now deep brain first with tools, so each holds `setArrangementForRun({ arrangement: 'split', deepTools: false })`, the replay's "On-device decision first". No assertion changed. |

## v6.8.8.8 session 3, Gate R

The on-device command read as two small questions (R1, R2) and the trial switch that turns it on again (R4). The thirteen-field call, its turn-facts variant and their tests go (rule 19).

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s3-gate-r.ts` | Keep (new), change-impact | R1: a turn that is not a command asks exactly one question (its time recorded) and returns no command; a single command asks two (the first, then its kind's own); a pair asks three in his order, with the order line only when both are one kind; `first` none ignores `then`; an event or a reminder asks no second question; a failed kind's question or an unusable reading is no command and the turn goes on; a pair is all of what he named or none; the first question's failure reaches `readCommandsFirst` (null) and a stopped turn's cancel is the turn's; the two candidates differ only by two worked examples. R2: each kind's question has at most four enum and string fields (an event and a reminder have none); `readingOf` per kind (a timer's "30" seconds is half a minute, a named play is read and has no command in this gate, a browser not on his Mac reads as his default, a shortcut not in his list is none). R4: the read is off with the trial off and `plain` with it on; `readCommandsFirst` is null when off and returns the read's commands, times and first answer when on; `appleCommandAsk` sends the app's own text to the on-device decide; under deep brain first a command the read named is run and no private-cloud call is made, a turn it named none on goes to the deep seat once, a named play goes on to the deep seat once, and the route carries `commandFirst` with `ms`, `firstMs` and `first`; while a conversation replay holds its arrangement his trial switch does not turn the read on (null), and it reads with `plain` again once the arrangement is cleared. |

### v6.8.8.8 session 3, Gate R: tests rewritten under rule 19

| File | Disposition | What it proves |
|---|---|---|
| `scripts/probe/replay-commands.test.mjs` | Rewrite (whole file; the one-call and turn-facts candidates, `commandRight`, `addedMs` and the timers list go), rule 19 | `readingRight` per kind (a timer judged by its length in seconds, so 90 seconds equals 1.5 minutes and 30 seconds for 30 minutes is a miss; a named play by name and what it is; a page by its site without scheme, www or slash; a search by its words; a named browser; an event and a reminder by kind), `pairRight`, `rowRight` (a stay is a false start when the first question named a kind), `commandMetrics` (right all and per kind, false starts over the stays only, pairs, failed, the first question's median over the stays, a whole command's median, deep calls saved), `commandWinner`; the new dataset (at least 40 commands with every kind at least four times, 34 stays, 12 pairs; ids, shapes, no sentence twice, none of the two worked examples); the step in stage `replay-1`; whole runs against a stand-in launcher with the app's own bundled read (perfect, trigger-happy, first-of-two only, wrong unit, every call failing, a kind's question failing) with at most 64 receipt numbers. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (four proofs and the rigs; the deep-tool proofs unchanged), rule 19 | `readingOf` and `commandOfReading` read each kind and refuse what the host cannot use; the first question's fields and the kinds; the read is off by default and the trial switch turns it on with `plain` (R4 returns what F13 took out); the router asks the read's questions only when it is on, in one flight with the decision, and a failed read is no command; the hybrid runs a decision's command and asks no seat. |
| `tests/live-session/v6887-s5-two-commands.ts` | Rewrite (the pair proofs and the F7 rigs), rule 19 | `readCommand` reads a pair from `first` and `then` and each kind's question, in his order; the router and the hybrid brain carry it as `command` and `commandThen`; under deep brain first the route says `commandFirst` with `firstMs` and `first`; `readCommandsFirst` asks the two questions, is null off or on a failed first question and rethrows a stopped turn's cancel. |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite (the read's schemas and one proof), rule 19 | Every schema the read can send passes `decideSchemaProblem` (enum and string only): the first question for both candidates with and without shortcuts and every kind's own question with sample choices, plain, first and second, at most four fields each; the turn facts carry only the errand's field. |
| `tests/live-session/v6887-s4-countdown.ts` | Rewrite (one proof), rule 19 | The timer's own question (four fields, amount as a string) and `readingOf` / `commandOfReading` for a timer: set in seconds, minutes and hours, cancel, time left, and what is no timer. |
| `tests/live-session/v6887-s5-explicit-keep.ts` | Rewrite (one proof, renamed), rule 19 | The command read is off by default and his trial switch turns it on with `plain` (F13's "stays off" is retired); a turn that is not a command asks one question. |
| `tests/mounted-ui/v6887-s4-checkup-rows.tsx` | Rewrite (two proofs), rule 19 | The Check-up's switch reads "Your Mac commands, read on this Mac first: try it", its line says what it tries off and on, and the chip says " · trying commands read on this Mac" while it is on (with or without the paid card) and nothing while it is off. |

**Ran and passed unchanged** (pinned to something Gate R touched): every file importing `router/router`, `router/commandRead` or `brains/hybridBrain`, the tests reading the tool lists or the replay script, `tai-persona-registry.tsx`, `v6884-integration-gaps.ts`, the ten Accounts and Abilities composition tests, `test-lab.tsx`, `tai-rail-legibility.tsx`, `tai-composer.tsx` and `scripts/probe/*.test.mjs`; `tai-senses.ts` and `v6862-apple-tools.ts` are NOT RUN here (need `swiftc`).

## v6.8.8.8 session 3, Gate C

What she can do, added: a timer of any length he says in his unit (C1), something he names to play (C2), a page or a search in his browser (C3), the four everyday abilities On her own unless he set the pill (C4), an event and a reminder as commands (C5), and what LocAI did going to the next deep turn as LocAI's fact (C6).

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s3-gate-c.ts` | Keep (new), change-impact | C1: `timerLength` is 5 seconds to 24 hours (4 seconds and 25 hours refused), "30 seconds" from the read, the `set_timer` tool and `on_this_mac` is one command, run as seconds 30 and said "Timer set for 30 seconds." (hours said back in hours, a label capitalised), no `minutes` field left on either tool. C2: a named play from the read, `control_media` with `what` and `on_this_mac` is one `play` command, TV named is none, a plain play or a pause with words stays the plain command, "Playing" only when Music says it plays (else it says it could not start it and opened the search), the executor sends Music exactly the words and bad arguments never reach the Mac. Against the Senses twin (`fixture-senses.mjs`, through the real executors and dispatcher): a library hit says "Playing “Paper Lanterns” by The Quiet Harbors in Music.", a miss and Spotify say she opened the app's search and never "Playing", bad play arguments are `invalid`. C3: `browserTarget` (Google by default, a named engine, an engine LocAI does not hold says so, an address with or without its scheme, never a script, file, data or ftp address, no spaces or user names), the call carries the browser he named, the line names the browser Senses reports, a refused address sends nothing and stops a second command. Against the twin: `javascript:` and `file:` are refused (nothing reaches it), "Chrome" opens in Google Chrome, no browser opens Safari, an unknown browser fails `not-found` and the line says it did not happen. C4: the four everyday abilities resolve to On her own by default and to Asks first when he set it (one pill moves no other), an event and a reminder keep theirs. C5: `add_event` and `add_reminder` from the tool, `on_this_mac` and the read reach `addEventFromWords` and `addReminderFromWords` with his words, done only when made (a declined or unclear one is `not-done` and stops the next), the wrappers still answer a word-rule add and "add it again" is one per conversation whichever path asked. C6: `hostDeed` reads LocAI's line from the turn's own record (a command in any outcome, a keep, an errand started), never its words; the next deep turn is given it as LocAI's fact before the next message, a narration is not carried, her own words are unchanged, a deed turn that also carried her words keeps both, and a turn the paid lane withheld gives no deed. `turn-done.d.mts` names every export of `turn-done.mjs`. |
| `tests/mounted-ui/v6888-s3-gate-c-everyday.tsx` | Keep (new), change-impact | C4 mounted: the This Mac group carries the one everyday line over the four everyday cards (and no other group does), each card shows On her own until he sets a pill, a pill he set stands after a remount and moves no other card, an event and a reminder get no pill. |

### v6.8.8.8 session 3, Gate C: tests rewritten under rule 19

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6887-s4-countdown.ts` | Rewrite (timer proofs), rule 19 | The timer is one length with the amount and unit he said (`{ ms, amount, unit, label }`; `timerMinutes` and the minutes bounds are gone for `timerLength` and `TIMER_MIN_MS` / `TIMER_MAX_MS`); `timer.set` takes seconds; her line says it in his unit ("Timer set for 1.5 minutes."); the tools take an amount and a unit (the amount and unit are required, `minutes` reads as no command); the full list with a shortcut is 15 tools. |
| `tests/live-session/v6887-s4-hands.ts` | Rewrite (default pill, tool lists, bound), rule 19 | Open an app and media control are On her own by default and follow his pill (was Asks first by default); the Asks-first proofs set the pill first; the Mac tools are now five (the browser, an event and a reminder join), the full list with a shortcut is 15 and `MAX_TOOLS` is 16 (was 13). |
| `tests/mounted-ui/v6887-s4-hands-ui.tsx` | Rewrite (default pill), rule 19 | The two Mac cards show On her own by default, the dispatcher runs them at once, and a pill he set to Asks first stands and moves no other card. |
| `tests/live-session/v6887-s5-two-commands.ts` | Rewrite (pill setup, timer shape, tool names), rule 19 | The pair proofs set Asks first explicitly where a command must ask; a pair's timer is `{ ms, amount, unit }`; the Mac command tools now include `open_in_browser`, `add_event` and `add_reminder`. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (timer shape, tool list), rule 19 | A timer reading is `{ ms, amount, unit }`; the deep seat's full list carries the three new Mac tools in order. |
| `tests/live-session/v6887-s1-turn-tools.ts` | Rewrite (one assertion), rule 19 | The command act is the six Mac tools, `on_this_mac`, the browser, an event, a reminder and a shortcut. |
| `tests/live-session/v6888-s1-calculate.ts` | Rewrite (one assertion), rule 19 | The Mac tools in the full list include the browser, an event and a reminder. |
| `tests/live-session/v6888-s2-short-list.ts` | Rewrite (lists, kinds, fields, pairs), rule 19 | The full list is 14 with the three new tools; `on_this_mac` has eight kinds and takes `what`, `amount`, `unit`, `target`, `browser` and `engine` (no `minutes`); each of its kinds, with the browser, an event and a reminder, reads as its own tool's command (his words reach the event and the reminder); what is no command stays none. |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite (commands the read now gives), rule 19 | A timer is one length in his unit, a named play is the `play` command (TV named is none and goes to the deep seat), a page or a search is the `browser` command, an event and a reminder are commands with his words (a pair of them, and one beside an app, are all of what he named); `amountOf` is read from `mac/macCommand`. |
| `scripts/probe/replay-commands.test.mjs` | Rewrite (saved deep calls), rule 19 | Every sample sentence now has a command (a TV named for a play has none), so the deep calls the read would save are all of them; with every kind's own question failing only an event and a reminder, which have none, are still read and saved. |
| `scripts/probe/replay-pcc-short.test.mjs` | Rewrite (timer is seconds), rule 19 | mac4 wants a timer of 60 seconds whatever unit it was said in; `macOf` reads amount and unit as seconds (no unit: minutes; `minutes` is no longer read) and `macRight` compares seconds. |
| `scripts/locai-pcc-service.test.mjs` | Rewrite (one bound), rule 19 | `MAX_TOOLS` is 16 (was 13); the bound test still passes exactly that many tools and refuses one more. |

**Ran and passed unchanged** (pinned to something Gate C touched): every file importing `mac/commands`, `mac/macCommand`, `router/commandRead`, `turn/tools`, `turn/deepTools`, `hostText`, `qwenResponder`, `calendarIntent`, `reminderCreate`, `capabilities/declared` or `TaiCapabilitiesView`, the tests reading the tool lists, `command-samples.json` or the replay script, `tai-persona-registry.tsx`, `v6884-integration-gaps.ts`, the ten Accounts and Abilities composition tests, `test-lab.tsx`, `tai-rail-legibility.tsx`, `tai-composer.tsx`, `v6887-s5-decide-kinds.ts` and the rest of `scripts/probe/*.test.mjs`; `tai-senses.ts`, `v6862-apple-tools.ts` and `v686-iphone-senses.ts` are NOT RUN here (need `swiftc`), as is every Swift change (`AppsModule`, `MediaModule`, `Info.plist` text).

## v6.8.8.8 session 4, Gate W: a command that is built can run

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s4-gate-w.ts` | Keep (new), change-impact | W1: `capabilityFor` asks nothing of `apps` (open, find, openURL, browsers) or `media` (control, play) and refuses any other operation ("<module> has no governed operation <op>.", "There is no native module X."). W2: `NATIVE_OPERATIONS` equals the Swift manifests both ways (module ids too, failures name the module and operation); every `createSensesTwins` twin's manifest is the list; each twin answers what the ledger refuses with `policy` and the ledger's exact words and never finishes; a seam may not be a real operation and the ledger refuses the voice and browser seams; the fixture broker as the real launcher reports it lists the same operations, with mail, apps and media in senses. W3: each kind of Mac command (open_app, media, play with a hit and a miss, browser open and search, set_timer, time_left, cancel_timer, shortcut, add_event, add_reminder) runs from `runMacCommands` through the real dispatcher, launcher route and ledger to the stand-in with her exact line and the native call recorded; `media.volume` and `apps.quit` are refused 403 `policy` at the launcher and reach nothing; a completeness proof fails, naming the kind, when a `MAC_COMMAND_KINDS` entry has no test. |

### v6.8.8.8 session 4, Gate W: tests rewritten under rule 19

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s4-gate-w.ts` (`v6888.s4.w2.*`) | Rewrite (after CI run 48837647299), rule 19 | The stand-in answers an operation a module lacks with its own refusal (as its Swift module does) and the ledger refuses it at the launcher. `...w2.a_twin_answers_what_the_ledger_refuses_with_policy_and_in_its_words_and_never_finishes` is replaced by `...w2.a_twin_answers_an_operation_it_lacks_with_its_own_refusal_and_never_finishes`, plus new `...w2.a_twin_answers_an_operation_it_has_whose_arguments_the_ledger_refuses_with_policy` and `...w2.a_twin_can_never_complete_an_operation_outside_the_list`. |
| `tests/live-session/tai-native-launcher.ts` (line ~95) | Rewrite (one assertion), rule 19 | The launcher ledger refuses an operation outside the list with 'policy'. |
| `tests/live-session/tai-native-broker.ts` (`v685.m1.handshake_capabilities_and_receipts`) | Rewrite (list), rule 19 | The fixture broker's senses modules now end with 'mail', 'apps', 'media' (the stand-in has them, as LocAI Senses does). |
| `scripts/tai-native/vision-tables.test.mjs`, `scripts/probe/notify-0.test.mjs`, `tests/live-session/v6887-s4-hands.ts` (h12's quit expectation) | Restored to their original assertions | The twin answers an operation its module lacks with its own refusal, and the ledger refuses it at the launcher, so the older expectations hold again; no 'refused'/'policy' change is kept. |

**Ran and passed unchanged** (pinned to something Gate W touched): `scripts/tai-native/browser.test.mjs`, `tests/live-session/v6888-s3-gate-c.ts`, `tests/live-session/v6886-s2-gate-b-reminders.ts`.

## v6.8.8.8 session 4, Gate X: the deep brain's path is right on both brains

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s4-gate-x.ts` | Keep (new), change-impact | X1: the routes `runMacCommands` and `withMacCommands` report carry `steps` (command, line, outcome; a declined ask-first is "Okay, I won't."); after a 30-second timer and a time-left it really ran, the short list's history is exactly her two `on_this_mac` calls with LocAI's lines as results and the line Ty heard, the full list's is `set_timer` and `time_left`, a request with no tools gets one plain line in that turn's own reply and nothing added to his messages, a turn recorded before X1 (no steps) is the plain line even with tools, a keep is written as `remember` only when offered, trimming drops whole turns and never leaves a result without its call, `commandToolCall` then `macCommandOf` gives back every kind under both lists (a shortcut only as `run_shortcut`, null when nothing is offered; a named play keeps its type under `on_this_mac`, which carries `what_is` since v6.8.8.8 s5 H7). Through the real responder: the private cloud's request for "Cancel the timer." carries the two completed calls and results, ends with his words and has no note, `cleanMessages` accepts it and `fitMessages` at every small budget never leaves a result without its call. Paid: `claudeTurns` writes `tool_use` and `tool_result` blocks, the production Claude sender puts them on the wire (they were dropped before), `plainDeeds` and `paidGenerate` give Gemini the plain line. X2: the same Mac command twice runs once and `deepTool.repeated` counts it (not in `notRun`); a set and a cancel of the same timer run neither (`conflict`, `ran` null, `TIMER_CONFLICT_LINE`, tail after her words); different timers are no conflict; a third command is not run. X3: `on_this_mac` says each of its eight kinds with its details, no sentence of `command-samples.json` or `replay-script.json` is in it, the short and full lists fit `MAX_TOOLS_CHARS`. |
| `scripts/probe/replay-pcc-history.test.mjs` | Keep (new) | X4: the mac-history list of replay-pcc-tools: eight sentences each after the made-up 30-second timer and time-left, `--only-list mac-history` plans and asks exactly 8 with the history's two calls and results in each request, a right stub counts Right 8, Repeated 0, Unwanted 0, "Cancel the timer." answered with a set and a time-left counts Repeated 2 and a wrong row, a command on mh8 counts Unwanted, `historyMisses` and `macsOf` as pure functions, and all five lists together stay at or under 64 numbers (62 calls). |

### v6.8.8.8 session 4, Gate X: tests rewritten under rule 19

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s3-gate-c.ts` (`v6888.s3.c6.*`) | Rewrite (C6), rule 19 | `deedNote` and the bracketed note at the start of his next message are gone. `hostDeed` is unchanged and `deedLine` is the plain line ("On that turn LocAI told Ty: ..."). The proof `the_next_deep_turn_is_given_the_deed_as_locais_not_hers...` is replaced by `a_request_with_no_tools_is_given_the_deed_as_one_plain_line_in_that_turns_own_reply_and_a_narration_is_not_carried` (a request with tools is proved in `v6888-s4-gate-x.ts`); the paid-lane withheld-turn proof reads the plain line in the assistant turn. |
| `scripts/probe/replay-pcc-tools.test.mjs` | Rewrite (a fifth list), rule 19 | `pccToolLists` has five lists (the fifth, `mac-history`, asks eight sentences with a history); a full run is 62 requests (12 x 3 + 18 + 8) and one plan question for 62; the list a request was made under is told by its tool results (mh2 is the same sentence as mac3). |
| `scripts/probe/replay-pcc-short.test.mjs` | Rewrite (a fifth list), rule 19 | `pccToolLists` is five lists; with no `--only-list` all five are asked (62 calls). |
| `tests/live-session/v6887-s4-hands.ts` (h1, h2, h3), `tests/live-session/v6887-s5-two-commands.ts` (f6 proofs), `tests/live-session/v6887-s4-countdown.ts`, `tests/live-session/v6887-s5-run-freely.tsx` | Rewrite (whole-record deepEquals), rule 19 | The turn record `route.macCommand` now also carries `steps` (command, line, outcome). These proofs compare kind, outcome, by, then and notRun as before with `steps` set aside (`bare`); a step's kinds and outcomes are also asserted where cheap. Ids kept. |

**Ran and passed unchanged** (pinned to something Gate X touched): `tests/live-session/v6874-round3.ts`, `tests/live-session/v6882-gate-c.ts`, `tests/live-session/v6888-s2-short-list.ts`, `tests/live-session/v6887-s2-deep-tools.ts`, `tests/live-session/v6888-s3-gate-a.ts`, `tests/live-session/v6887-s4-paid-brain.ts`, `tests/live-session/v6887-s5-paid-names.ts`, `scripts/probe/replay-readers.test.mjs`, `tests/live-session/v6888-s4-gate-w.ts`.

## v6.8.8.8 session 4, Gate R: the on-device read, measured four ways before any is wired

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s4-gate-r.ts` | Keep (new), change-impact | R2: with a scripted `ask` (by schema name) and a scripted `askTools`, plain, three, fewer and tools read the same made-up intents (an app, a pause, a named play, a 30-second timer, a cancel, time left, a page, a search in a named browser, an event, a reminder, a shortcut, two in his order, two of one kind) to the same `CommandRead.commands`, naming each in its own words; a sentence that is no command costs plain and fewer one question, three one question (act false) and tools no call; fewer's `open` reads an app, a page or a search and its first question never names a kind it lacks; tools ignore unknown tool names (and names that are an object's own properties) and a third call, take `shortcut` only with shortcuts, read arguments by `readingOf`, and throw without `askTools`; a kind named but not made gives `tried` in plain words (`triedLine`; also through `readCommandsFirst`); every `decide` schema any candidate sends (all four, with and without shortcuts and browsers, 40 browsers) passes `decideSchemaProblem` and every `commandTools` declaration passes `appleToolDeclsProblem`; `KIND_COVERS` covers every name a candidate can answer with and every sample kind is reachable by each candidate; the read stays off (`LIVE_COMMAND_READ` null, `TRIAL_COMMAND_READ` 'plain', `commandReadNow()` null without the trial switch). Rule 22: `APPLE_TOOL_LIMITS` equals `AppleToolCalls.swift`'s `AppleToolLimits` and `APPLE_TOOL_FIELD_KINDS` the kinds Swift accepts (parsed from the Swift text), `appleTools.ts` re-exports the same object, and the fixture broker through the real launcher refuses with Swift's words a number field, an enum without choices, nine fields, a 201-character description, nine tools and a bad name, and opens what `commandTools` builds. R4: `runReadCommands` through the real dispatcher and launcher to the stand-in: an app (or a browser) the Mac does not have is no match, nothing is said and `tried` names what was tried; [open Notes, open "Nope App"] says "Notes is open." then `tried`; a refusal that is not a lack of a match (the stand-in's `media-denied`, a refused address) is said by LocAI and has no `tried`; through `createHybridBrain` deep-first and split, a command with no match asks the deep seat once with `context.tried` after anything said, a read that named a timer it could not read gives the deep seat `tried`, a read that named nothing gives none, and `decision.commandTried` reaches the deep seat; `qwenTurnNote` carries `tried`. |
| `tests/live-session/v6888-s4-gate-r.ts` (one proof added) | Keep, change-impact | `v6888.s4.r.apple_tool_limits_declaration_names_every_export`: every export of `scripts/tai-native/apple-tool-limits.mjs` is declared in `apple-tool-limits.d.mts` (at least 4 exports); the last CI lane escalated UNCOVERED on that types-only file. |
| `scripts/probe/replay-commands.test.mjs` | Rewrite (four steps), rule 19 | The probe is one step per candidate (`replay-commands` plain, and its parts `-three`, `-fewer`, `-tools`). The pure judges are kept; `commandMetrics` now takes `covers` and `names` and the proof checks the per-kind `Kind` (kind right) and `Right` (details right too) numbers and `Start<Name>` (what a false start named), fewer's `open` covering opening an app and a page or a search; `commandWinner` is the bar (9 in 10 commands, 3 in 4 pairs, no false start, at most 700 ms: 8 of 10, a false start and 701 ms do not win). The probe list has the four steps in order with `partOf`, `probeListProblems` refuses a `partOf` naming an unknown step, a part of a part, itself or a non-name, and `runStage` with `only: ['replay-commands']` runs all four and marks the other replay-1 steps NOT_SELECTED. Whole runs of each step against a launcher twin (decide, open, respond with toolCall chunks, toolResult, close; refusing schemas and declarations Senses would refuse): pass, at most 64 metrics, only its own numbers; the tools step answers every toolCall chunk with a toolResult (also an unknown tool and a third call), closes every session, and ignores them; the last step prints the winner (or that none meets the bar) from `ctx.results`. The old proofs of two candidates, the worked-examples instruction and the one-line change are gone. |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite (the schemas of four candidates), rule 19 | `firstQuestion(candidate, shortcuts)` is now `firstQuestion(shortcuts)`; the proof covers every schema the four candidates send (first, act, which, fewer, open, and each kind's own, with and without shortcuts and browsers: 27 detail schemas) as enum, boolean and string, at most four fields; the caller list names `replay-commands-lib.mjs` in place of `replay-commands.mjs`. Proof id `..._the_command_read_sends_two_small_questions_...` is renamed `..._sends_small_questions_of_strings_booleans_and_enums_...`. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (candidates), rule 19 | The candidates are `plain`, `three`, `fewer`, `tools` (`examples` is gone); `firstQuestion(shortcuts)`; the trial reads with `plain`; the stand-in `macCommand` takes `(cmds, context)` and returns `{ said, tried }`. |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite (R1), rule 19 | `FIRST_QUESTION_INSTRUCTIONS` and the `examples` candidate are gone: the proof of two candidates differing by two worked examples is replaced by one of the first question's two enum fields, the shortcut choice and the four candidates; `readCommandsFirst`'s result carries `tried`; `way: 'examples'` is now `'fewer'` (read through its own `open` question); the deep-first stand-in `macCommand` takes `(cmds, context)` and returns `{ said, tried }`. |
| `tests/live-session/v6887-s5-two-commands.ts` | Rewrite (R4), rule 19 | `way 'examples'` is now `'fewer'`; the deep-first rig's read result may carry `tried`; the stand-in `macCommand` takes `(cmds, context)` and returns `{ said, tried }`. |

**Ran and passed unchanged** (pinned to something Gate R touched; no `macCommand:` stand-in and no fixture-broker tool declaration relied on the old unchecked fields): every other test importing `router/commandRead`, `router/router`, `brains/hybridBrain`, `mac/commands`, `capabilities/appleTools`, `responder`, `fixture-broker.mjs`, `probe/kit.mjs` or `probes/pickup-lib.mjs`, including `tests/live-session/v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts`, `v6888-s3-gate-c.ts`, `v6887-s4-hands.ts`, `tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`, and the rest of `scripts/probe/*.test.mjs`. The tests that compile Swift report NOT RUN (needs macOS) in the container, as ever.

## v6.8.8.8 session 5, Gate H (parts): the wrapper's history, what_is, the lists, the probe's time

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s5-gate-h-parts.ts` | Keep (new), change-impact | H2: with no notice due, `withTriggerNotices` hands the inner responder the history whole, leaving out only a turn whose `route.reason` is `NOTICE_REASON`; a host-whole Mac-command turn (with its `macCommand`) and a reminder-lead turn arrive unchanged and `modelTurn` cuts the lead once. H7: `commandToolCall` then `macCommandOf` keeps `what_is` through `on_this_mac`; its parameters list `what_is` as optional. H6: both lists fit `MAX_TOOLS_CHARS`; no sentence of the samples, the replay or the mac-history is in a tool description or `TURN_TOOLS_RULE`. |
| `tests/live-session/v6888-s5-gate-h.ts` | Keep (new), change-impact | H1 to H4 (rule 22's new line, on the body each engine is handed): a made-up conversation (a 30-second timer, how long is left, cancel it, play a named artist in Music, pause, then a request that is no command) is driven through `withTriggerNotices` > `createHybridBrain` (deep first) > `createDeepSeat` > `createQwenResponder` (private cloud and paid) with real `runMacCommands`, the session built by `reduceTaiSession`. On turn 6 the claude engine's `turns` are his five sentences each followed by her own tool's `tool_use`, LocAI's line as `tool_result` and her line (5 and 5); the gemini engine's `contents` carry each deed as the plain line in a model turn with no function-call part; the private cloud's `/generate` body carries five `on_this_mac` calls, five tool messages and the short list, and its receipt counts `userTurns` 5, `calls` 5, `results` 5, `assistantTurns` 10; turns 1 to 5 each ran (dispatch saw it, route has `macCommand.steps`). Self-test: with the old `modelHistory` line put back between the wrapper and the hybrid the claude body has 0 `tool_use` and 0 assistant turns and the shared check throws. |
| `scripts/probe/replay-pcc-history.test.mjs` | Rewrite (mh4, mh7) and two proofs added, rule 19 | The stub's right answers are mh4 a Safari search for "opening hours corner bakery" and mh7 `open_app` "System Settings". New: `pccRead`'s `ms` covers a body that delays its chunk 60 ms (H8); a search is right on browser and words and wrong with the engine's word in the words, `open_app` Safari beside it is unwanted, System Settings is right by its whole name. |
| `tests/live-session/v6886-s2-gate-b-bridge.ts` (`b5_earlier_turns_reach_the_brain...`, `k2_reminder_first_word...`) | Rewrite (H2), rule 19 | The wrapper no longer renders history for a model (`presentedTexts`, `modelHistory` in it are gone): the proofs assert the history arrives whole and that the reminder is in nothing once `hostText.modelHistory` has read it, as each reader does. |
| `tests/live-session/v6888-s4-gate-x.ts` (`x1.commandToolCall_then_macCommandOf...`) | Rewrite (H7), rule 19 | A named play keeps its `whatIs` under `on_this_mac` (it came back "unsure" before). |
| `tests/live-session/v6888-s2-short-list.ts` (`p1.the_short_list_is_the_five...`) | Rewrite (H7), rule 19 | `on_this_mac`'s property list gains `what_is` after `what`. |
| `tests/live-session/v6888-s5-gate-f.ts` | Keep (new), change-impact | F1 to F7 on behaviour: the plain, fewer and gated first questions name each approved shortcut (twenty at most, one line) and carry no shortcut word without any; no sample, replay or Mac-history sentence is in any question, tool or tools instruction, and a command asked as a question is read as a command when the first answer says so; every optional field in every question is marked `optional: true` and nothing else is, `decideSchemaProblem` takes an optional boolean and refuses any other; a media control names nothing and a stand-in word (none, N/A, Nothing.) is absent in `readingOf`, `toolReading`, `playWhat`, `timerLabel`, `engineName` and the deep brain's `macCommandOf`, while a real name like Nonesuch is kept; the fixture broker leaves an optional string out, refuses a bad optional and prewarms and says `prewarmed` for a decision; the Swift decide's optional and prewarm text; media and browser question order; five tools (four without shortcuts) within Apple's limits; `gated` asks the yes or no, the tools only on yes in the required mode with its own instructions, records the mode; the stand-in answers `required`, `not-compiled`, `no-tools`, `not-with-permissive` and `not-asked`. |
| `scripts/tai-native/required-tools.test.mjs` | Keep (new), change-impact | F7: `requiredToolsFlags` with a stub compiler (the flag only when `AppleRequiredTools.swift` typechecks alone with the SDK 27 flags, never without `LOCAI_SDK_27`, nothing for another app), `buildNative`'s compile of LocAI Senses carrying `-D LOCAI_REQUIRED_TOOLS` alone and only when it compiled, the report's `requiredTools`, the file in Senses' sources and its hash, the file's shape (stands alone; the required mode behind `#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS`), and `open`'s toolMode words in the Swift text. Swift runs only on a Mac. |
| `scripts/probe/replay-commands.test.mjs` | Rewrite (whole file; `three` and its test, the old bar and the whole-set static counts on every step go), rule 19 | Four steps: `replay-commands` (plain) and its parts `-fewer`, `-tools`, `-gated` (was `-three`); `readingRight` rejects a search whose words carry the engine or the browser he named; `commandMetrics` keeps its old numbers and adds acted, acted right, acted wrong (all and per kind), harm and first questions run prewarmed; `meetsBar` (no false start, 1 wrong in 20 acted passes and 2 fails, 499 ms passes and 500 fails, 26 of 51 commands passes and 25 fails), `commandWinner` (most acted right, then least time) and `cleanKinds`; the dataset (F5: 51, 34, 12; c40 a Firefox search, n25 the old c40 sentence, p02 an app then a Bing search, no browser opened as an app before a browser command, an engine kept out of its search words); a twin that answers `prewarm`, `prewarmed` and `toolMode` and leaves optional fields out; whole runs of the four steps (static counts on plain only, at most 64 numbers each), the first question prewarmed with `forDecide`, `toolsAsk` sending `TOOLS_MAX_TOKENS` and `toolMode`, gated (no tools session on no, required on yes, `Required` counts the sessions that ran required), and the winner and the kinds with no wrong action printed by the last step. |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite (the read's schemas and one proof), rule 19 | `whichQuestion` is gone with `three`; the first, fewer and act questions take his shortcut names (were: a boolean) and are held with and without shortcuts (38 schemas, was 40); `decideSchemaProblem` takes an optional boolean and refuses any other (new assertions). |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (two assertions), rule 19 | The candidates are `plain`, `fewer`, `tools`, `gated`; `firstFields` and `firstQuestion` take shortcut names; the wording of "none" (now by meaning) is no longer pinned here (the meaning is `v6888-s5-gate-f.ts`'s). |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite (three assertions), rule 19 | The candidates list; the first question's shortcut names and the wording pin on its instructions are retired; media asks action, what, what_is, app and its `what_is` has no `none`; browser asks action, target, browser, engine (F3, F4). |
| `tests/live-session/v6888-s4-gate-r.ts` | Rewrite (candidates, intents, tools), rule 19 | `three` is replaced by `gated` (a no costs one question and no tools session; a yes opens one session in the required mode); the tools are `open`, `media`, `timer`, `shortcut`, `add` (five, four without shortcuts; `add_event` and `add_reminder` and the separate `open_app` and `browser` tools are gone, `add` covers an event and a reminder); the intents leave out what a command did not name (F3); a `tools` read with no call now has `ms` one clock reading after `firstMs` (it was equal). |
| `scripts/tai-native/evals-gate-a.test.mjs` (v6.8.8.8 s5 Z1) | Rewrite (four tests), rule 19 | A step with no result file is now not run (`NO_RESULT_LINE`, its error lines as `cause` with a `/Users/<name>` path scrubbed to `~`, `noResult` and `code` on the row), never `failed`, and does not end the run failed. The two tests that pinned "The check stopped (code 1) before it wrote a result" (private cloud with and without receipts) now pin the not-run reading. "A failing step is recorded with its error and the run goes on" and "the last failed run stays until dismissed" keep their protection with a step that really fails (swift not found, code -1, stays `failed`); the stand-in's bad step now errors instead of exiting 1. |
| `scripts/tai-native/evals-no-result.test.mjs` | Keep (new), change-impact | Z1: the no-result list survives a new service on the same root (keyed `skill:subject` with the package hash); a second check-up with the same package leaves the private-cloud step out, puts `leftOutLine` first and plans fewer calls; only private-cloud steps left is 409 `cannot-finish`; a changed package runs the step again; a step that writes a result clears its own mark. A temp root holding a copy of the package; stand-in `swift test`. |
| `scripts/tai-native/evals-pcc-subject.test.mjs` | Keep (new), change-impact | Z1, rule 15: runs the real `swift test --filter LocAIEvalsTests.fastLaneQuality` for the private-cloud subject against a local `/tai/pcc/chat` NDJSON stand-in and asserts exit 0 and a result with a samples array; on failure its message carries the last 40 lines of the output. NOT RUN (skip) without `swift` (the Linux container); the CI Mac runs it. |
| `scripts/probe/pickup-say.test.mjs` (v6.8.8.8 s5 Z3) | Keep, one assertion added | The probe's save body carries `madeFor: 'test'`. |
| `tests/live-session/v6888-s5-gate-z.ts` | Keep (new), change-impact | Z2: `withdrawActions` marks only finished matches, leaves the rest and is idempotent; a withdrawn "Remember something" record is offered by `recordedActionLines` before and not after; `keepRecordOf` by turn and by window, never another capability or an outside record on another turn; `runConversationReplay` reports `actionsWithdrawn` with a matcher that matches the keep's record. Z3: `dueInConversation`; `validateTrigger` keeps `madeFor: 'test'` from the first save and forces its delivery off; a test trigger never yields a next or remote notice after a missed run or an outcome while an owner trigger does; an owner trigger saved again as test stays owner; a notice queued earlier for a test trigger is not handed out; the replay cancels a timer set inside its window and not one set before. |

**Ran and passed unchanged** (v6.8.8.8 session 5 Gate F: pinned to `commandRead`, `macCommand` or `deepTools`, the stand-ins or the probe list): `live-session/v6887-s5-two-commands.ts`, `v6887-s5-explicit-keep.ts`, `v6887-s4-countdown.ts`, `v6888-s3-gate-c.ts`, `v6887-s2-deep-tools.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-h.ts`; every `scripts/tai-native/*.test.mjs` (the fixture broker's decide and open are used only by the rewritten proofs above) and every other `scripts/probe/*.test.mjs` (`replay-readers`, `route-1`, `pcc-1`, `gate-m`, `insights`, `notify-0` among them); `tai-senses.ts`, `v6861-scribe-capture.ts` and `v6862-apple-tools.ts` are NOT RUN here (they need Swift).

| `scripts/probe/replay-commands.test.mjs` | Keep, one test added (v6.8.8.8 s5 F5b rule) | `a page or a search is a command only when he asks for it opened or shown in a browser`: every browser search names a browser or an engine or is `shown`; every open names a browser, is a web address (has a dot) or is shown; a `shown` is a short phrase on a browser command; every `lookUp` stay (n25) has no want, no `shown` and names no browser or engine; at least one look-up; counts 51/34/12. The "no sample in any model text" check is not repeated here: `v6888-s5-gate-f.ts` F2 covers it. |
| `tests/live-session/v6888-s5-gate-f.ts` | Keep, one proof added (F5b) | `v6888.s5.f5b.plain_and_fewer_each_say_in_their_then_field...`: `firstFields(...)` and `fewerQuestion(...)` `then` descriptions each carry the one-command sentence, naming `browser` and `open`, identical otherwise. |

**Ran and passed unchanged** (pinned to `commandRead` wording or tool sizes; rule 19 found nothing to rewrite): `live-session/v6887-s5-decide-kinds.ts`, `v6887-s4-command-read.ts`, `v6888-s3-gate-r.ts`, `v6888-s4-gate-r.ts`, `v6888-s5-gate-h-parts.ts`; `npx tsc -b` clean.

## v6.8.8.8 session 6, Gate D: the read's answers kept, media as two kinds, a tool field's own optional mark

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s6-gate-d.ts` | Keep (new), change-impact | D7: a media control has `action` and `app` and no name, a named play (`play`) has `what`, `what_is` and `app`, all required, the tools are six (five without shortcuts); D3: `fieldWhy`, `elsewhere`, `openOutcome`, `readingOutcome`, `toolOutcome` and `commandOutcome` each say why they gave nothing (which absent, target empty, text in another field, name refused, not a choice, timer amount not read, nothing said to draft from), never a bare null; D1: the read's trace for plain, fewer, tools and gated (questions with their values, every call raw, what was ignored, what was named with its reading and command, why there was none; a first question that throws carries `readTrace`); D6: each tool field keeps its own optional mark, the one list refuses a non-boolean `optional` in Swift's words, `appleToolCallProblem`, the Swift source reads `optional` and builds the argument with it, the stand-in refuses a call Apple could not make (`invalid-call`) and streams one it could, and `useWarm: false` asks on a fresh session; D2: the probe-only first questions pass the schema check, carry no sample sentence and say the lean rule once. |
| `scripts/probe/replay-commands.test.mjs` | Rewrite (whole file; media/play, the five steps, the statics, the twin), rule 19 | Media is two kinds (`readingRight`: a control by app and action, a named play by app, what and what it is; eight sample kinds; six tools; the samples' `c13` to `c18` and `p07` are `play`); the static counts moved to the collapse step and every step is within 64 numbers (masks and pair counts included); the stand-in twin checks each streamed tool call with `appleToolCallProblem` against its session's declarations (`log.bad`), answers `useWarm: false` as not prewarmed, and every run gets a fresh `logDir`. Added: D1 the file (an about line, a read record for each sentence and candidate, asked, calls with raw, a stay's why, no sentence text, the terminal names it once), D1 masks (bit n, A the first 26, B the rest, `idsOfMask` round-trips, a mask survives the receipt's rounding), D3 through the probe's file, D4 pair counts and `afterAnswer`, D2 the collapse (reuse from the same run's plain and gated steps, cold sends `useWarm: false`, then is 0a94d4ad's text, lean, per-arm numbers, run alone asks seven arms) and the kit giving the probe its run's folder. |
| `tests/live-session/v6888-s5-gate-f.ts` | Rewrite (F3, F4, F6 proofs and one Swift pattern), rule 19 | A media control has no `what` or `what_is` and a named play is read by the `play` question (a stand-in word for nothing is no reading); media asks action, app and play asks what, what_is, app; the tools are six (five without shortcuts); `FEWER_KINDS` has `play`; the decide pattern for the prewarmed session reads `useWarm`. |
| `tests/live-session/v6888-s4-gate-r.ts` | Rewrite (intents, tools), rule 19 | A named play is a `play` want read by `TaiPlayCommand`; the tool list is six, five without shortcuts; the probe's schemas include `TaiPlayCommand`. |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite (R1, R2, R4), rule 19 | The first question's kinds and `COMMAND_READ_KINDS` include `play`; media asks `action`, `app` and play asks `what`, `what_is`, `app` (TV is not offered for a named play); a named play reads as a `play` reading; the made-up clock moves for each question's start and end (28 ms for two questions, 14 for one). |
| `tests/live-session/v6888-s3-gate-c.ts` (`c2.a_named_play_is_one_play_command...`) | Rewrite (one proof), rule 19 | A named play comes from the `play` question's reading; TV is not among its apps. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (two assertions), rule 19 | The kinds list includes `play`; the whole read's recorded time is 28 ms on the made-up clock (the first question 14). |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite (one count), rule 19 | The command read's held schemas are 45 (six kinds with questions with shortcuts, five without, media and play being two). |
| `tests/live-session/v6862-apple-tools.ts` | Keep, one assertion added (D6) | Every argument of her Apple read tools is marked `optional: true` (today's behaviour kept) and the list passes `appleToolDeclsProblem`. |

**Ran and passed unchanged** (pinned to `commandRead`, `appleTools`, the fixture broker or the probe list; nothing to rewrite): `live-session/v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts`, `v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-z.ts`, `tai-native-broker.ts`, `v6887-s5-two-commands.ts`; `scripts/probe/replay-pcc-history.test.mjs`.

## v6.8.8.8 session 6, Gate T: what she says she did is true

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s6-gate-t.ts` | Keep (new), change-impact | T1 (rule 22's line, at the engine's seam): the same named play of a made-up album twice, through `withActionTruth` (outermost) > `withTriggerNotices` > `createHybridBrain` (deep first) > `createDeepSeat` > `createQwenResponder` (pcc and paid) > `runDeepTool` > `runMacCommands` (stub dispatch), the session built by `reduceTaiSession`. The second request's body (the private cloud's short list; Claude) carries the first result as "Done on that turn. LocAI told Ty then: "<line>"", still followed by her line, ending with his sentence, with the rule's new sentence beside it; an engine answer that is the first turn's line alone and no call is said as `DEED_NOT_REPEATED` with `repeatedDeed` on the route and the play run once; a call again keeps the line. Self-tests: the guard bypassed, and the real guard reading history with no records (`deedSentencesOf` empty), say the line as done and the shared check throws; the bare result (the captured body with each result put back as the bare line) and a body without the rule's sentence throw the body check. Unit: `deedSentencesOf`, `sameLine`, `deedResult`. T2: `doneLine` and `notStarted` for played, found not started (with and without Music's own reason), searched, a play press not playing; a step that did not start is `not-done` and a second command is not run; `MediaModule.swift` read as text. T3: `withEngineFromWords`, `browserOfName`, `wholeBrowserCommands`, `SEARCH_ENGINES` re-exported from `mac/commands`; `runDeepTool` and `readCommand` make one browser command. |
| `tests/mounted-ui/v6888-s6-gate-t-stored-failure.tsx` | Keep (new), change-impact | T4 mounted: the old file of only no-result failures (read by `storedFailureRead`) gives no red box and shows each not-run line once with one closing stop; one real failure keeps its box with that failure only; nothing kept shows neither. |
| `scripts/tai-native/fixture-senses-media.test.mjs` | Keep (new), script test | T2 stand-in: a library hit is played, state playing; behave `media-found-not-playing` is found, not started, state stopped; a control play is done only when playing (behave `media-not-playing`: done false, stopped); the other controls unchanged. |
| `scripts/tai-native/evals-stored-failure.test.mjs` | Keep (new), script test | T4: `storedFailureRead` (only old no-result: failed null, last done with not-run entries carrying reason, `noResult`, code and cause; mixed: only the real failure stays; none old: as it was; null and garbage: both null) and `/tai/evals/status` over a `last-failed-run.json` in the old form (failed null and `last`; the file not rewritten). |
| `tests/live-session/v6888-s5-gate-h.ts` | Rewrite (T1), rule 19 | A deed's result in the Claude `tool_result` blocks and the private cloud's `tool` messages is "Done on that turn. LocAI told Ty then: "<line>"" (it was the bare line); her own line after it stays the bare line. |
| `tests/live-session/v6888-s4-gate-x.ts` | Rewrite (T1), rule 19 | The same, in the short and full list histories, the cleaned messages, `claudeTurns` and the production Claude sender; a declined ask-first is a result of "Not done on that turn. LocAI told Ty then: "Okay, I won't."" (it was "Okay, I won't."). |
| `tests/live-session/v6888-s4-gate-w.ts` (`w3.play_a_named_song...`) | Rewrite (T2), rule 19 | A named play that opened Music's search instead is outcome `not-done` (it was `done`); the line is unchanged. |
| `scripts/probe/replay-pcc-history.test.mjs` | Rewrite (T1), rule 19 | The history's two tool results are "Done on that turn. LocAI told Ty then: "<line>"" (they were the bare lines). |

**Ran and passed unchanged** (pinned to `mac/commands`, `macCommand`, `actionTruth`, `hostText`, `turn/tools`, `commandRead`, `deepTools` or the stand-ins; nothing to rewrite): `live-session/v6888-s5-gate-h-parts.ts`, `v6888-s6-gate-d.ts`, `v6888-s3-gate-c.ts`, `v6888-s1-action-truth.ts`, `v6887-s5-two-commands.ts`, `v6887-s1-turn-tools.ts`, `v6887-s2-deep-tools.ts`, `v6887-s4-command-read.ts`, `v6887-s4-hands.ts`, `tai-native-broker.ts`, `tai-persona-registry.ts` and every other live-session or mounted-ui file that imports those; `scripts/tai-native/evals-gate-a.test.mjs`, `evals-no-result.test.mjs`, `evals-k5.test.mjs`, `scripts/probe/replay-commands.test.mjs`, `replay-s3.test.mjs`, `replay-who-answered.test.mjs`. `tests/mounted-ui/v6886-s6c-k5-skills-not-run.tsx` still gives its made-up old-wording failure to the page as a failure (the page shows what it is given; T4's change is in the launcher's status). Not run here: `tai-senses.ts` and `v686-shortcuts.ts` (they compile Swift: NOT RUN, needs macOS).

## v6.8.8.8 session 6, Gate G: agreed, the checks before acting, the kinds the read may act on, the bar

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s6-gate-g.ts` | Keep (new), change-impact | G3: `agreed` asks `actQuestion` and `talkQuestion` at the same moment (both started before either answers), each with its own instructions (no sample sentence in any model text), opens the gated tools session in the required mode only on act true and talk false, and every other pair of answers is a no (`talk`, or `disagreed: act …, talk …`, no tools session); a failed question fails the read; `firstPrewarmed` is true only when both ran prewarmed. G4: `commandCheck`, `webAddressLike` and `checkedLine`; through `readCommand` an app Senses does not find (or cannot say), "time left" or "cancel" with no timer running, a page with no address and a search naming no browser or engine are no command, with the `tried` line and `check: …` in the trace, for plain, fewer and the tool route, a pair held back whole, T3's joined browser checked as one command, nothing checked when the choice is left out; the live read asks Senses' `apps.find` (`appOnThisMac`) and counts the page's timers. G6: the kinds are empty until measured, `READ_KIND_OF` covers every command, `withinKinds`, `readCommandsFirst` held back (`named`, `heldBack`, `tried` null) and within kinds, a failed check not held back, the default kinds act on nothing; the hybrid brain's `commandFirst` record (named, `heldBack`, `deepAsked` false when the read ran a command and no deep brain was asked); `askToolsBy` (calls in order, raw arguments, `atMs`, `afterAnswer`, each call answered, reply, mode, close always, a respond failure after calls keeps them) and `appleCommandAskTools` through Senses. |
| `scripts/probe/replay-commands.test.mjs` | Rewrite (rule 19: five candidates; session 5's bar replaced; the tools asker is the app's; G4 samples) | Five candidates and six steps (agreed after gated, before the collapse; its prewarm of two instructions; `Disagreed`; `PassKinds`); `toolsAsk` takes the bundled app (the probe holds no tools asker of its own); the tests of `meetsBar`, `commandWinner` and `cleanKinds` are replaced by `passingKinds` and `PassKinds` (a false start on fewer's `open` holds back open_app and browser, FirstMs of 500 or more passes nothing, a kind never acted on does not pass); each step prints its passing kinds and the last prints every candidate's; G4 through the probe (samples' made-up `apps` and `timers`, `installedApp`, a twin naming an app not installed acts on nothing, "time left" and "cancel" need the sample's timer, c39 is read right and not acted on); at most 64 numbers on every step (plain 63, fewer 62, tools 61, gated 63, agreed 64, collapse 47). |
| `tests/live-session/v6888-s4-gate-r.ts` | Rewrite (candidates, the stand-in's answers), rule 19 | Five candidates; the scripted asker answers `TaiMacCommandTalk`; `agreed` reads the same intents to the same commands, asks both yes-or-no questions on a stay and no tools session, and a tools session in the required mode for a command; the router's rig gives the read's facts (`appFound`, `timersRunning`) and `readCommandsFirst`'s test gives them and the kinds. |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite (R1, R4), rule 19 | Five candidates; `readCommandsFirst` returns `named` and `heldBack`; the deep-first turn's record is the last `commandFirst` (named, `deepAsked`); with his switch on and the kinds empty the read's timer is held back and the deep seat answers once. |
| `tests/live-session/v6887-s5-two-commands.ts` | Rewrite (F7), rule 19 | The read's stubs carry `named` and `heldBack`; the record is the last `commandFirst` of the turn (named, `deepAsked` false when a command ran, true when a deep brain was asked); `readCommandsFirst` is given the facts and the kinds. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (two assertions), rule 19 | Five candidates; the router and the hybrid are given `appFound` and `timersRunning`. |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite (one count), rule 19 | Five candidates; `talkQuestion` is one boolean and is held with the schemas sent to `decide` (47 held command-read schemas). |

**Ran and passed unchanged** (pinned to `commandRead`, the probe's lib or its list; nothing to rewrite): `live-session/v6888-s6-gate-d.ts`, `v6888-s6-gate-t.ts`, `v6888-s5-gate-f.ts`, `v6887-s5-explicit-keep.ts`, `v6887-s4-countdown.ts`, `v6887-s4-measure.ts`, `v6887-s5-gate-l.ts`, `v6888-s3-gate-a.ts`, `v6888-s3-gate-c.ts`, `tai-persona-registry.tsx`, `mounted-ui/v6888-s1-run-line.tsx`, `scripts/probe/replay-pcc-history.test.mjs`, `scripts/probe/replay-readers.test.mjs`, `scripts/probe/replay-pcc-tools.test.mjs`.

## v6.8.8.8 session 7, Gates A and O: one reader with LocAI's checks, two commands in his order (tests/ side)

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s7-gate-a.ts` | Keep (new), change-impact | A1 what the reader says he said is in what he said (an invented song, app, site or search word is refused with the word named; an installed alias, a plural and a possessive pass; a shortcut by tagged content words and by the local rule; a browser or an engine he did not name is refused); A2 a page needs an address even with a browser, a search needs words and a browser or an engine; readCommand per form (a no asks no reader, simple never asks the kind question, strict asks it at the same moment as the reader and refuses when its family does not cover the tool, a failed kind question is a no, the required forms ask for the required mode with their own instructions); A4 the play app is optional and absent is Music; A8 `deepTrialLine` for no kinds and for kinds; `readKinds` holds back a kind on both router paths; `shortcutWordsNow` tags once in the background and never makes a read wait; rule 22: the app's own askers over the fixture broker's socket send `actQuestionLean`, the kind question and the six tools (play app optional). |
| `tests/live-session/v6888-s7-gate-o.ts` | Keep (new), change-impact | O1 `inModelOrder` (name and canonical arguments, null on any mismatch), `askToolsBy` over the fixture broker with `apple-tool-calls-reversed` and `apple-no-tool-order`, two commands ordered by the model's record, else by his words, else neither is done (commands none, `tried` = `orderLine`, trace order `unknown`); the deep-first turn and the typed router's paths ask the deep brain with that line and run no Mac command; the `commandFirst` record carries `why` and `order`. |
| `tests/live-session/v6888-s6-gate-g.ts` | Rewrite (rule 19: `agreed`, `talkQuestion`, `actQuestion`, `GATED_TOOLS_INSTRUCTIONS` gone) | The G3 agreed tests are removed (the forms' questions are v6888-s7-gate-a.ts); G4 checks and G6 kinds are read through `simple` with a sentence that holds the words (A1), A2 replaces "a page in a browser he named" (a browser is not an address), the plain and fewer subtests go, the record is `way: 'simple'` with `why`; the `askToolsBy` tests are unchanged except the required instructions' name. |
| `tests/live-session/v6888-s6-gate-d.ts` | Rewrite (rule 19: `detailQuestion`, `readingOf`, the first questions gone) | D7 and D6 read the tools (play's app optional, A4); D3 reasons through `toolOutcome`; the plain and fewer trace test is removed and the tools and gated trace test is the `simple` and `simpleRequired` trace; the probe-only first-questions check is the lean, time-left and kind questions. |
| `tests/live-session/v6888-s6-gate-t.ts` | Rewrite (one assertion), rule 19 | The on-device read of "open a browser and search in it" is read by `simple`; `then` is what the reader called second (`open`). |
| `tests/live-session/v6888-s5-gate-f.ts` | Rewrite (rule 19: first, fewer, open and detail questions, `readingOf`, `toolReading`, gated gone) | F1 shortcut names in the lean yes or no; F2 no sample sentence in any question or tool; a command asked as a question is read by every form; F3 optional marks on the tools, absent values through `toolOutcome`; F4 the tools' field order; F6 the tools; F7 `simpleRequired` and `simple` ask for the required mode or not; F5b is removed. |
| `tests/live-session/v6888-s4-gate-r.ts` | Rewrite (rule 19: five candidates gone) | R2 each of the four forms reads the same made-up intents to the same commands (the sentence holds his words, the reader's calls are in the model's order), ignores unknown tools and a third call, gives `tried` for a command named and not made, sends only schemas the real gate takes, KIND_COVERS and KIND_FAMILY reach every read kind, the trial form is `strict`; R4 hybrid tests give the read's script as the yes or no and its calls, with the kinds allowed. |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite (rule 19: first and per-kind questions, `readingOf`, `plain` gone) | R1 (the small questions) is removed; R2 `toolOutcome` and `commandOutcome` read each tool as it was said (timer length, play with no app is Music, browser, shortcut, event, reminder); R4 the trial reads with `strict`, `readCommandsFirst` returns `why` and `order`, the app's asker sends the yes or no, and the default read asks the yes or no and the kind question and runs the tools session through the native transport. |
| `tests/live-session/v6888-s3-gate-c.ts` | Rewrite (two helpers), rule 19 | `readingOf` and `detailQuestion` are replaced by `toolOutcome` and `commandTools` (the play tool offers no TV). |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite (rule 19) | `toolOutcome` and `commandOfReading` read each kind; the questions and kinds are `actQuestionLean`, `kindQuestion` and the tools; the trial reads with `strict`; the router and the hybrid are given the yes or no, the reader's calls and the kinds. |
| `tests/live-session/v6887-s4-countdown.ts` | Rewrite (one test), rule 19 | The timer's command read through the timer tool (`toolOutcome`), not `detailQuestion`. |
| `tests/live-session/v6887-s5-two-commands.ts` | Rewrite (F6, F7), rule 19 | A pair is the reader's two calls in the model's order; the read's stubs are the yes or no and the reader; the form in use is `simple`. |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite (one count), rule 19 | Four forms; the held command-read schemas are six (the lean yes or no, its time-left arm and the kind question, with and without shortcuts). |
| `tests/live-session/v6887-s5-explicit-keep.ts` | Rewrite (one test), rule 19 | The trial reads with `strict` and a turn that is not a command asks the one yes or no. |
| `tests/mounted-ui/v6887-s4-checkup-rows.tsx` | Rewrite (one assertion) | The trial line says no Mac command is run from the read yet (A8), off and on. |

**Ran and passed unchanged** (session 7): `live-session/v6887-s4-measure.ts`, `v6887-s5-gate-l.ts`, `v6888-s3-gate-a.ts`, `v6888-s4-gate-x.ts`, `v6888-s5-gate-h-parts.ts`, `v6862-persona-truth.ts`, `exact-models/v6884-integration-gaps.ts`, `mounted-ui/v6888-s1-run-line.tsx`, `v6888-s2-short-pill.tsx`.

## v6.8.8.8 session 7, Gate S: one way of saying a date (rule 19)

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s7-date-words.ts` | Keep (new), change-impact | S1: `dateWords.ts` `sayDate` (full weekday and month, the day, the year only in another year, `year: 'always'` for the clock line and kept text, " at 3:30 PM" only when the caller says there is a time, numbers and ISO strings in, "" for an unreadable date), `sayDateRange` (one day said once, "from 3:30 PM to 4:30 PM"; two days both named; across midnight and the new year), `sayTime`, `sayWeekday`, `sayDayOfYear`. S2 and S3 with a fixed now: the calendar read's lines (`calendarRangeText`, the default week, another year), `calendarRange` and `rangeOfDays` labels, `readAnswerText`, `previewEvent`, `draftCalendarEvent`'s passed-time line, the handover note's header and Lately day (and the year when read in the next year), `nowLine` and `shortNowLine`, `defaultMeetingTitle`, `sayDay`/`sayDays`, `resetDay`, `defaultObjectName`. S2's scan: every line of `src/utils/tai/**/*.ts(x)` outside `dateWords.ts` that words a date by hand (`toLocaleDateString`, `toLocaleString` with no arguments or date parts, `Intl.DateTimeFormat` with date parts, weekday or month options, `toDateString` in a template, an ISO day cut from `toISOString`, a day built from `getFullYear`, hand-written month or weekday names) fails unless it is on the KEEP list (two file names, one minutes file name, three stored day keys, the calendar read's machine-read days, a comparison key), every KEEP entry must still name a line, and the scan is shown to catch each form it replaced. S3: no replay case's `has`/`hasNot` and no rule of the judge (`replay-lib.mjs`) turns on a date form. |
| `tests/live-session/v6861-scribe-session.ts` | Rewrite (one assertion), rule 19 | The default meeting title is "Meeting · Wednesday, October 28 at 2:00 PM" with a fixed now (it was "Meeting · Wed Oct 28, 2:00 PM"). |
| `tests/live-session/v6862-gate-s-r2.ts` | Rewrite (two assertions), rule 19 | The calendar read's range and event line are "Saturday, November 21, 2026 from 9:00 AM to 10:00 AM" read from another year and carry no year read in the same year, with a fixed now (it was "Sat, Nov 21, 2026, 9:00 AM" always); the verified memory is "Thursday, November 5, 2026 at 12:00 PM (on Friday, October 30, 2026 at 9:41 PM; …)" (a kept memory always has its year; it was "Nov 5, 2026, 12:00 PM"). |
| `tests/live-session/v6874-continuity.ts` | Rewrite (one assertion), rule 19 | Each Lately line starts with its day in full ("Saturday, November 14: "); it was "Sat, Nov 14: ". |
| `tests/live-session/v6874-picks-up-skill.ts` and `scripts/tai-native/evals/datasets/picks-up-where-left-off.json` | Rewrite, rule 19 | The dataset's hand-over text is re-rendered by the real formatters with each sample's own now (`templateSections`, `renderNote`, `renderCompactNote` take it); the 16 samples' `handover` fields now read "(Written Monday, November 16 at 8:21 AM …" and "- Monday, November 16: …" (they read "Mon, Nov 16 at 8:21 am"). No other field changed. |
| `tests/live-session/v688-gate-a-analyst.ts` | Rewrite (the import allowlist), rule 19 | The analyst's core may import `../dateWords` (pure; `cleanup.ts` and `finding.ts` say their dates with it); every other limit stands. |
| `tests/live-session/v6886-s5a-gate-f.ts` | Rewrite (seven assertions), rule 19 | The errand's days with the test's fixed now: `sayDay` "Saturday, December 12" this year and "Saturday, December 12, 2026" from 2027, `sayDays`, `termsLine`, the found line, the question, the revision, the ready line, "Which day is that? Say the date, like Friday, December 11." and the return-before-leaving line (they were "Fri, Dec 11, 2026" forms). |
| `tests/mounted-ui/v6886-s5a-today-errand.tsx` | Rewrite (fixtures and assertions), rule 19 | The errand card's days are the words `sayDay`/`sayDays` give at the same moment (the page measures "this year" from the clock, so the outcome never turns on today); the stored evidence and revision fixtures are in the same form. |
| `tests/mounted-ui/v6873-kept-objects-desk.tsx` | Rewrite (two assertions), rule 19 | The default name is "Object kept <Weekday>, <Month> <day>" (it was the en-GB "Object kept 12 December"). |
| `tests/storage-integrity/v6873-memory-tiers.ts` | Rewrite (five assertions), rule 19 | Recalled conversations are dated "Friday, November 6" (the year only when it is not this year, so the assertions accept both); the date note says the episode's own day (it was "Friday, November 6, 2026" always). |

**Ran and passed unchanged** (each test file that imports a file Gate S changed, plus the ones that pin a date's wording through a page): 169 files of `live-session`, `mounted-ui`, `hub-execution` and `storage-integrity`, among them `tai-persona-registry.tsx`, `v6863-reads.ts`, `v6886-s2-gate-b-reminders.ts`, `v6886-s2b-b2b-reminder-length.ts`, `v6863-f0-actions.ts`, `v6886-s5b-gate-g-errand.ts`, `v6875-gate-a-ty-and-echo.ts`, `v6861-minutes-delivery.ts`, `v6861-minutes-pipeline.ts`, `mounted-ui/v6886-s5b-terms-card.tsx`, `v6886-s6c-errand-card.tsx`, `v6886-s6-gate-h-popover.tsx`; and the script tests `replay-pcc-tools`, `afm-3`, `gate-m`, `replay-readers`, `pcc-1`, `open-1`, `talk-1`, `replay-pcc-history`, `replay-pcc-short`, `onit-a-continuity` (105 tests). `tai-senses.ts` and `v6862-apple-tools.ts` report only what the Linux container cannot run (Swift NOT RUN; Spotlight does not index this worktree's hidden folder).

## v6.8.8.8 session 7, the scripts side and Gate O2

| File | Disposition | What it proves |
|---|---|---|
| `scripts/probe/replay-commands.test.mjs` | Rewrite (rule 19; v6.8.8.8 s7), change-impact | The plain, fewer, tools, gated, agreed and collapse candidate tests go with their code. The file proves the four forms (`simple`, `simpleRequired`, `strict`, `strictRequired`) on the first and held sets apart, the yes or no once per sentence and the kind question beside each reader, `formMetrics`, the bar (A7), the rule's verdict, the checks (A1, A2, G4), O1 through the stand-in (reversed delivery with `toolCallOrder`; words; unknown runs neither), the trace file, and the held and first split through the outbox. Behaviour only. |
| `scripts/probe/command-samples-held.test.mjs` | Keep (new), change-impact | V2: the held set's shape and counts, and the guard that no held sentence (whole, or any run of six words) or made-up name appears in `src/`, the Swift files, `scripts/tai-native/*.mjs` or the probe's own steps, or equals a first-set sentence. |
| `scripts/tai-native/tool-order.test.mjs` | Keep (new), change-impact (rule 22; v6.8.8.8 s7) | `toolOrderFlags` with a stub compiler; the Swift source proofs for O1 (`AppleToolOrder.swift` stands alone; `respond`'s `toolCallOrder`) and A6 (the `defer` after `takeWarm`; the prewarm answered after `putWarm`); the stand-in tagger's bounds; `fixture-broker`'s `toolCallOrder`. |
| `tests/live-session/v6887-s4-paid-brain.ts` | Rewrite (one assertion), rule 19 | A paid answer's second call in the same batch is sent as its own `tool` event, in the model's order, and no longer dropped (it was: only the first call was sent): `call_req-1` then `call_req-1_2`, and the turn still ends as `tool_calls` (O2). |
| `tests/live-session/v6888-s7-gate-o2.ts` | Keep (new), change-impact (rule 22; v6.8.8.8 s7, O2) | At the wire (fetch) for Claude and Gemini, both calls of one answer reach the stream in the model's order, one request only, at most four; through the deep seat both become one `runMacCommands` call, first first; the old first-only behaviour put back fails. |

## v6.8.8.8 session 7B, Gate C: CI

| File | Disposition | What it proves |
|---|---|---|
| `scripts/ci-last-failed.test.mjs` | Rewrite (rule 19; v6.8.8.8 s7B) | `greenCandidates` is replaced by `baseCandidates` (finished runs: success, failure, timed_out; not the current run, cancelled, skipped or unfinished; newest first; max) and `baseOf` is new: a run whose kept lane list covers the branch is a base; a red base carries its failed files, a green one nothing; the 12-12 pair (a red run's covering lane is the base its fix plans from); covers false, no list, and `kept.why` give their reasons. The other tests stand. |
| `scripts/preflight-skip.test.mjs` | Keep, extended (v6.8.8.8 s7B) | `runsCiHygieneProblem` is null on this repository, null for a small doc in a temp git repo, and a `PREFLIGHT_HYGIENE` line naming DOC_SIZE and the file for a doc over 512 KB. |

## v6.8.8.8 session 7B, Gate F7 and F2a

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6884-gate-b-truth.ts` | Keep, extended (v6.8.8.8 s7B, F7) | A turn a deep brain or the on-device read read and LocAI ran (answeredBy `none`) is named by `whoLabel`, `brainOfTurn` and the session's `turnRefs`: "Private cloud / Cloud Pro / <paid model's name> / Apple on device read it; LocAI did it", "The deep brain read it; LocAI did it" when none is recorded; a plain rules turn stays "Rules only"; a Cloud Pro or paid answer is named, not "Qwen"; "Apple then private cloud" kept. The older tests stand. |
| `tests/mounted-ui/v6872-insights-turns.tsx` | Keep, extended (v6.8.8.8 s7B, F7) | The Turns tab's Model filter reads "Deep brain" and "Apple then the deep brain", not Qwen-named. The other tests stand. |
| `tests/live-session/v6888-s3-gate-c.ts` | Keep, extended (v6.8.8.8 s7B, F2a) | `SEARCH_ENGINES.youtube` is `https://www.youtube.com/results?search_query=`, and `browserTarget` for a search with engine "YouTube" builds that results address. The other tests stand. |

## v6.8.8.8 session 7B, Gate F: the read finished (tests/ side)

| File | Disposition | What it proves |
|---|---|---|
| `tests/live-session/v6888-s7b-gate-f.ts` | Keep (new) | F1 `playNameCheck` refuses a play whose name is only the play tool's own app and what_is values (playlist, music, a plural, a mix) and keeps a real name with what_is unsure; F2 `namesBrowserOrEngine` and `browserPlayCheck` refuse a play or media command in a sentence naming one of his browsers (its own name) or an engine (YouTube, also as two words) with no browser command, leave a browser and play pair, and the runner builds YouTube's results address; F3 through the fixture broker over its socket, LocAI Senses receives the second opinion with `CONFIRM_INSTRUCTIONS` and a prompt of his message and `Proposed action: ...` after the reader and the checks, a no (or anything but `asks: true`, or a failure) leaves no command and tells the deep brain nothing, `prewarmCommandRead` prewarms the yes or no and the second opinion once each; F4 through the broker a two-call batch with `firstBatch` ends at the batch with no `toolResult` and the calls come in batchIndex order, `apple-no-tool-batch` keeps the whole way, a later round's call and a third call are not taken by a batch form; F5 `FORM_PARTS` for all eight forms. |
| `tests/live-session/v6888-s7-gate-a.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | What it protected, on the new forms: the strict forms and `kindQuestion`/`KIND_FAMILY` (the kind question beside the reader) are gone; the same protection is now the confirm forms asking `confirmQuestion` after the reader and the checks (yes acts; no, a non-boolean or a failure is no command with `confirm: no` or `confirm: failed`; a failed check comes first and asks nothing), the simple forms never asking it, the trial form `confirm`, and the seam test showing `confirmRequired`'s request. The A1, A2, A4, A8, readKinds and shortcut-words tests stand. |
| `tests/live-session/v6888-s4-gate-r.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | Every form reads the same intents to the same commands across all eight forms (the batch forms given LocAI Senses' batch on each call), the questions asked and the reader's required and first-batch options come from `FORM_PARTS`, every `decide` schema (the yes or no and the second opinion) and every tool passes the real gates, `KIND_COVERS` reaches every read kind, and the trial form is `confirm`; `KIND_FAMILY` and the kind question are gone. |
| `tests/live-session/v6888-s5-gate-f.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | `actQuestionTimeLeft` and `kindQuestion` are gone: the yes or no and the second opinion carry no sample sentence, no optional field and (the second opinion) no shortcut word; a command asked as a question is read as a command in all eight forms; the Swift prewarm refill is `refill = warm != nil \|\| warmKnown(...)` (F3); `simple` asks the reader with no options. The tools, optional-field and required-mode tests stand. |
| `tests/live-session/v6888-s6-gate-d.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | The yes or no and the second opinion (no longer the time-left arm or the kind question) pass the schema check and carry no sample, replay or history sentence; the shortcut word appears only in the yes or no and only with shortcuts. |
| `tests/live-session/v6888-s6-gate-g.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | His switch reads with the trial form `confirm` (the scripted asker says yes to the second opinion); the pair-with-a-failed-app line uses a sentence naming no browser (F2 would refuse the pause first). The other checks and kinds tests stand. |
| `tests/live-session/v6888-s3-gate-r.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | The read is off with the trial off and `confirm` with it on, `readCommandsFirst` returns its commands and `way: 'confirm'` with the second opinion asked after the reader, a replay is not coloured by the trial, and under deep brain first the trial reads the yes or no then the second opinion to Apple on this Mac. |
| `tests/live-session/v6887-s4-command-read.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | The kind question's shortcut-choice test is replaced by the eight forms and `confirmQuestion` (one boolean on `CONFIRM_INSTRUCTIONS`); the trial switch reads with `confirm`; the router and hybrid tests stand. |
| `tests/live-session/v6887-s5-decide-kinds.ts` | Rewrite, rule 19 (v6.8.8.8 s7B) | Every `decide` schema the eight forms can send (the yes or no with and without shortcuts and the second opinion; `actQuestionTimeLeft` and `kindQuestion` are gone) is enum, boolean and string, at most four fields, and passes the Senses schema check. |
| `tests/live-session/v6887-s5-explicit-keep.ts` | Keep, extended (v6.8.8.8 s7B) | The command read's trial switch reads with `confirm` (was `strict`); the other tests stand. |

## v6.8.8.8 session 7B, Gate F: the scripts side

| File | Disposition | What it proves |
|---|---|---|
| `scripts/probe/replay-commands.test.mjs` | Rewrite, rule 19 (v6.8.8.8 s7B) | The four forms, the kind question, A4's arms (`toolsAtD896`, the slips, the time-left arm) and `runSlips` are gone, with their tests. Now: `FORMS` is the app's `COMMAND_READ_CANDIDATES` (eight, `FORM_PARTS` required / confirm / batch), the 16 form steps and `replay-commands-verdict` are in `probe-list.json` and stage replay-1 with the right `partOf`; counts 53, 34 and 12; over a launcher stand-in that obeys the real gate (rule 22: batchCount and batchIndex on each chunk, calls at once) each question is asked once per sentence (the yes or no once, each reader once, the first batch read from the same answer, the second opinion once per distinct prompt); every step's row, the largest form with every optional number present, is at most 64 numbers; `readingRight` holds a named engine; `passingBoth`, `cleanRight`, `chooseForm` (the most clean right commands, a tie to the faster, null when none is clean) and `readerMs`; F1, F2 and F3 through the steps; the verdict and the run split in two commands. |
| `scripts/probe/command-samples-held.test.mjs` | Keep, count updated (v6.8.8.8 s7B) | The held set's shape test pins 53 commands (was 51; two YouTube searches added); the other tests stand. |
| `scripts/tai-native/tool-order.test.mjs` | Rewrite in part, rule 19, and extended (v6.8.8.8 s7B) | Two tests that pinned code now changed are rewritten: AppleToolOrder.swift's "no unproven spelling outside the guard" allows `appleCanonicalJSON` (plain Foundation), and the A6 decide test pins `let refill = warm != nil \|\| warmKnown(...)` before the `defer` (the slot also refills for instructions prewarmed before). New: `appleToolCallBatch` is behind the same guard, finds a call by name and canonical arguments and answers nil otherwise, and the file still imports only Foundation and FoundationModels; the chunk carries batchCount and batchIndex from `appleToolCallBatch` (set at open on the sink); `decideWarmKnown` is set by putWarm and read by warmKnown; fixture-broker runs a two-call turn at once with batchCount 2 and batchIndex in the model's order (also reversed: arrival reversed, indexes the model's), and sends none with `apple-no-tool-batch` or `apple-no-tool-order`; the app's `askToolsBy` ends a first-batch read when the batch is known. The other tests stand. |

## v6.8.8.8 session 7B, Gate L: the scripts side

| File | Disposition | What it proves |
|---|---|---|
| `scripts/tai-native/required-tools.test.mjs` | Delete, rule 19 (v6.8.8.8 s7B) | Its subject is gone: `requiredToolsFlags`, `REQUIRED_TOOLS_SOURCE`, `AppleRequiredTools.swift`, and `open`'s `toolMode`. |
| `scripts/tai-native/tool-order.test.mjs` | Rewrite in part, rule 19 (v6.8.8.8 s7B) | The tests pinned to `appleToolCallBatch`, `appleCanonicalJSON`, the sink's `batchOf`, the chunk's `batchCount` and `batchIndex`, and the fixture's `apple-no-tool-batch` are replaced: the build tests keep `LOCAI_SDK_27` and no `LOCAI_REQUIRED_TOOLS` or `requiredTools` in the report; the Swift shape test says nothing unproven sits outside the guard and no `appleToolCallBatch` or `appleCanonicalJSON` is left; source proof that the sink holds only the call, the toolCall chunk is the payload, `open` sends no `toolMode`, and the required-mode file is gone; the fixture runs a two-call turn at once (also reversed, also with `apple-no-tool-order`) with no batch field on a chunk and keeps none of the gone behaves; `askToolsBy` reads a two-call turn to its end in the model's order. The order tests, the warm-slot tests (`decideWarmKnown`, `warmKnown`) and the contentWords stand-in test stand. |
| `scripts/probe/replay-commands.test.mjs` | Rewrite, rule 19 (v6.8.8.8 s7B) | The eight forms and their parts are gone: `FORMS` is `['simple']`, the app's one candidate, and `FORM_PARTS`, `confirmQuestion` and `REQUIRED_TOOLS_INSTRUCTIONS` are gone from its source; the three steps (`replay-commands`, `replay-commands-held`, `replay-commands-verdict`) are in `probe-list.json` and stage replay-1 and `--only` runs them as before, the 14 other step files are gone; over a stand-in that obeys the real gate (rule 22; no batch field, no toolMode) the yes or no is asked once per sentence, the free reader once per yes, nothing else; every step is at most 64 numbers; `readerMs`, `readingRight`, `passingBoth`, `cleanRight` and `chooseForm` on the one form; the verdict's `cmdLiveKinds` (the mask of `LIVE_COMMAND_KINDS`) and `cmdLiveKindsClean` on made-up numbers (open_app and play, with a held-set false start each, are not clean and are named); the run split in two commands; the trace file. The second-opinion, first-batch, required-mode and metrics tests are removed with the code they measured. |

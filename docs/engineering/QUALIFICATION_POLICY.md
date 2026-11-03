# LocAI — Lightweight Qualification Operating Policy

**Owner decision:** November 2, 2026. **Status:** Proposed for main through a separate modernization PR. This policy governs new development once merged; it does not retroactively alter historical evidence or silently revise a frozen build contract.

## Normal development (v6.8.6.3 and subsequent corrective / patch builds)

The default is **preflight + change-impact-targeted verification + owner smoke**. A full uncached release grid is **not a default exit criterion** for v6.8.6.x patches, corrective reissues, docs changes or minor iterative checkpoints. Prior passing evidence remains historical proof tied to its exact source and environment, never an automatically inherited PASS for changed code.

A build can be delivered as **CANDIDATE / OWNER-MAC PENDING** with explicitly recorded unresolved coverage. Do not call that RELEASE or falsely claim full qualification. Review real exceptions and residual risks with the owner instead of entering a rerun loop.

### Automated pull-request gate

`.github/workflows/lightweight-qualification.yml` runs on pull requests targeting `main` (and on explicit manual dispatch). It does the following:

1. Establishes exact Git source identity and a verified diff base; missing diff facts fail the gate.
2. Runs the lightweight selection-policy regression checks and current claim/version preflight.
3. Runs TypeScript typecheck for source/runtime changes.
4. Executes **no more than three explicitly selected test files**, each with a hard deadline. Edited executable tests take priority, followed by maintained domain canaries. A test index is **not assumed to exist on a fresh CI runner**.
5. Uploads a machine-readable `plan.json` and any executed test reports. Deferred tests and unmapped paths remain `NOT_RUN / NOT_CLAIMED`, not PASS or REUSED.

The current automatic canaries cover TAI, TAI UI and critical spend authority. This is a **bounded safety net, not an exhaustive dependency graph**. A new feature whose dependencies fall outside those mappings must explicitly list its focused tests and owner-only checks in its build handoff. A green lightweight workflow never means release-qualified.

### Builder continuation and test budget

A normal builder checkpoint may run its relevant targeted test files, but must name the actual changed dependency/claim and record the results. **One bounded focused pass** is the default after each correction. A failing targeted check permits RCA and one isolated rerun after a corrective change. It does not permit unbounded adjacent-suite exploration. If further coverage is needed, list it in an exception/owner decision instead of starting another grid autonomously.

No repeated screenshot matrix on every corrective round. Changed components receive a scoped visual check; previously accepted visual evidence remains attached to its original source. Real Swift/macOS/voice/network checks remain owner-Mac pending until actually observed.

### Milestone qualification

The owner can separately authorize broader qualification at a **milestone train** such as **v6.8.7, v6.8.8 or v6.9**, or sooner for a documented exceptional high-impact authority/security change. These are the owner's milestone designations, not a claim about semantic-versioning numeric segments.

A full grid requires a **specific owner authorization identifying the version, source commit, scope, and execution budget**. It is never implied by ordinary PR merges, `npm test`, an inherited release contract, an unknown test dependency, a single assertion failure, or a builder's preference. Historical full-grid workflows are not amended by this PR; maintainers should retire or explicitly gate old triggers separately.

When a full grid is authorized, every test must report actual `PASS`, `FAIL`, `UNKNOWN`, `SKIPPED`, `REUSED` or `NOT_RUN`, with attributable source evidence. No missing test or timed-out process can silently become PASS. No source SHA cascade requiring a repeated full grid after unrelated corrections without dependency-based owner review.

### Scope ownership and limits

- The builder owns production corrections and targeted fixture evidence.
- The planner/owner review the final defects, RCA, residual coverage and next scope.
- The owner accepts Mac-only behavior, visual checks, remote TAI, provider costs and any release/merge decision.
- No automatic pass-reuse assertion without a valid fingerprint and identical attributable environment.
- Changes to financial authority, permissions, cloud egress or capability boundaries retain their strict behavioral safeguards and may require extra targeted canaries, regardless of iteration size.

**Merge/branch protection note:** GitHub runs this workflow on PRs once the PR containing it is merged. Making the check *required* in branch protection/rulesets is a separate repository-administration action; opening this PR does not change protected-branch settings or cancel older workflows.

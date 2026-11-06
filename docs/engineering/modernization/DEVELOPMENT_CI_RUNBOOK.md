# LocAI GitHub Actions — development qualification runbook

**Scope:** reusable GitHub-hosted test execution for development branches; not a product release authority, not a substitute for owner-Mac/phone/Watch acceptance. This document explains the existing CI surfaces; the versioned qualification records and manifest remain authoritative.

## Workflows on `main`

| Workflow | File | Trigger | Product source tested | Result means |
|---|---|---|---|---|
| Lightweight qualification (NOT release) | `.github/workflows/lightweight-qualification.yml` | Pull request to main or manual | PR merge revision, selected branch, or optional exact SHA | Preflight, typecheck if product changed, up to 3 change-selected tests; other tests NOT RUN |
| Native preflight (Apple Silicon macOS) | `.github/workflows/native-preflight-macos.yml` | Manual only | Required exact SHA | Swift build and requested native simulations on GitHub-hosted Mac M1 |
| Milestone full grid (manual only, NOT release) | `.github/workflows/milestone-full-grid.yml` | Manual only + explicit phrase | Required exact SHA | Uncached execution of the current version's release manifest, provided every check executes and passes |

The GitHub Actions service discovers manual workflows from default branch `main`. **This does NOT mean it tests `main`**: for a development candidate, choose the workflow on `main` and supply the desired exact SHA. The workflows checkout and verify that source. Never merge a development build merely to run its tests.

## GitHub website — for builders, owner and independent qualifiers

1. Open the private repository **Actions** tab.
2. On the left choose **LocAI lightweight qualification (NOT release)**, **Native preflight (Apple Silicon macOS)**, or **LocAI milestone full grid (manual only, NOT release)**.
3. Click **Run workflow**. Select **main** in the workflow/branch dropdown. Paste the full 40-character target commit SHA into **sha** (optional for lightweight; strongly recommended for unambiguous evidence).
4. Native: enter an allowlisted comma-separated set of checks (default: `build,playback-sim,apple-tools-sim`). Milestone grid: type `AUTHORIZE_FULL_GRID` deliberately. The full grid is reserved for an owner-authorized milestone/frozen candidate, not routine daily changes.
5. Click **Run workflow**, then open the run to see each step. Download the **Artifacts** ZIP for exact-SHA logs and verdicts. A green workflow means only its explicitly executed checks passed.

## CLI examples (GitHub CLI configured with repository access)

```bash
# Use a complete 40-character development commit SHA rather than "main" as tested source.
SHA=REPLACE_WITH_40_CHARACTER_SHA

gh workflow run lightweight-qualification.yml --ref main -f sha="$SHA"

gh workflow run native-preflight-macos.yml --ref main \
  -f sha="$SHA" -f checks=build,playback-sim,apple-tools-sim

# DO NOT run the milestone full grid without specific owner approval.
gh workflow run milestone-full-grid.yml --ref main \
  -f sha="$SHA" -f authorization=AUTHORIZE_FULL_GRID
```

## Safe usage and limits

- **Lightweight** tests at most three automatically selected executable files; the plan lists all deferred or uncovered paths. It is deliberately not a full qualification verdict. A PR may run it automatically.
- **Native preflight** has a 25-minute limit, uses `macos-15` on Apple Silicon, and requires neither owner-machine access nor signing credentials. It checks compile/native simulations, *not* MLX audio, actual Apple Intelligence entitlements, real device pairing or macOS permission grants.
- **Milestone full grid** has a 120-minute ceiling, no automatic trigger, exact SHA identity, no cached/reused or skipped PASS claims, and a verification step that fails if any required evidence is absent. This is computationally expensive; reserve it for the owner-approved larger checkpoint, and never rerun merely to chase a green summary.
- Every workflow has read-only GitHub token scope and persists an artifact on failure. Do not add private API keys, cloud credentials, access tokens or model downloads.
- Private-repository GitHub-hosted runners consume GitHub Actions allowance and may incur billable minutes, especially macOS. Check **Settings → Billing and licensing → Actions** (exact settings labels may vary) and configure spending alerts/limits appropriate to the account.
- A CI PASS never approves a product release: native hardware/owner privacy, paid-provider results, scope and release authority are separately documented. For GitHub workspaces with restricted Actions policy, an admin must enable GitHub-owned actions (`actions/checkout`, `actions/setup-node`, `actions/upload-artifact`). No new GitHub secrets are needed.
- No local Mac command, including `npm run tai:native-build`, is necessary to register or invoke these GitHub-hosted workflows. Only run that command for a real local native-code change or when a specific owner-smoke procedure demands it.


## Independent qualification launcher guard — F/R freezes (2026-11-06)

**Audience:** next planner / independent qualifier, not the builder. This is a reusable launch guard, **not new full-grid authorization**. Read it alongside the exact-version `QUALIFIER_RUNBOOK.md` and `docs/qualification/current.json` before using any GitHub Actions compute.

### 1. Choose the right checkout before the expensive grid

Gate H may produce a **source freeze F** followed by a **documentation/authority record R**, with `R^ = F`. In v6.8.6.3:

- F: `40277d3e50455393a65d4c16815afd56a9dd6c45`; frozen tree `daac0c54a2a94742cd60b678832f120f5ce87b55`.
- R: `813a27efdbaa63a089b8bef2d4368d3441fabaa6`; documentation-only child of F, final `ENGINEERING_CLOSED_NOT_FULLY_QUALIFIED` authority state.

Read the *latest* handoff and record. If R exists, **checkout R for version/authority preflight and the grid**, verify that `R^ = F`, verify the exact F tree/fingerprint, and ensure `F..R` contains only enumerated documentation/authority changes. Diff `src/`, `tests/`, `scripts/`, `.github/workflows/`, package/lock and configuration to confirm no executable changes. If there are any, **STOP**: it is not a documentation-only record and needs a new freeze. The grid's checkout receipt identifies **R**, while its unchanged product/test source is **F**. Record both explicitly. If the versioned contract specifies no R, follow its exact SHA instead.

**Why:** The v6.8.6.3 checker's in-progress path at F contained a latent undefined local `current` in `scripts/check-current-authority.py`. Directly qualifying F crashed with `NameError: name 'current' is not defined` in [#42294882844](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42294882844). R contains finalized engineering-closeout metadata and follows a different guarded path. Do not rewrite application source or weaken the authority validator to hide this error; track the latent code defect separately if it remains relevant.

### 2. Validate the launcher before authorizing GitHub compute

1. **Prefer the existing `workflow_dispatch` workflow on `main`** with the owner's exact authorization and requested candidate SHA. Workflow registration on `main` does not mean `main` is the tested source.
2. If the connected GitHub interface cannot dispatch, an **isolated CI-only push-trigger branch** can reproduce the prior planner's approach ([v6.8.6.2 run #41471731249](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41471731249)). Keep it distinct from application branches and never merge it into product code. Bind checkout, R/F identities and exact expected tree rather than treating its trigger commit as the tested source.
3. **Verify every pinned GitHub Action SHA against the action's upstream commit**, especially `actions/checkout`, `actions/setup-node` and `actions/upload-artifact`. Copying a near-matching hash from another workflow is not verification. An invalid `actions/setup-node` SHA caused [#42291300556](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42291300556) to fail during **Set up job** before checkout.
4. Require a **cheap, separate preflight on the intended record checkout**: identity/tree/diff, version, claims/manifest, authority validator, then requisite typecheck/build. Only after it passes should an expensive **uncached** full grid start. Do not use a full-grid run itself as the diagnostic loop.
5. Do not dispatch duplicate concurrent jobs or repeatedly rerun failures without an identified root cause. Keep workflow trigger SHA, R checkout SHA, F frozen SHA, job ID and artifact identity distinct in every receipt.

### 3. Classify failure without manufacturing qualification

| Failure point | True outcome | Action |
|---|---|---|
| Workflow action download/job setup | **INFRASTRUCTURE FAIL; grid NOT RUN** | Repair the exact CI-only action pin, not product code |
| Checkout, metadata, authority, typecheck or build | **PREFLIGHT FAIL; grid NOT RUN** | Diagnose F/R record and the exact assertion before any full grid |
| Manifest actually executed, with failure/unknown | **EXECUTED FAIL/UNKNOWN** | Preserve test-file outcomes; bounded dependency-based investigation |
| Full manifest completed and verified fresh at exact SHA | **AUTOMATED PASS ONLY** | Reconcile owner Mac, acoustic, notification, authority exceptions; no automatic RELEASE |

Both [#42291300556](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42291300556) and [#42294882844](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42294882844) ran **zero full-grid test files**. The corrected F/R-bound qualification was started as [#42295435120](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42295435120); **check its final artifacts/result live, rather than inferring an outcome from this note**. All attempts remain distinct, auditable receipts. None authorized a merge, tag, version bump or full RELEASE claim.

**Planner standard:** Validate (1) the GitHub launcher/action pins, (2) exact R/F source identity and authority records, and (3) cheap readiness **before** full-grid budget is spent. A red infrastructure/preflight check is not an application test failure.

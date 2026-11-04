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

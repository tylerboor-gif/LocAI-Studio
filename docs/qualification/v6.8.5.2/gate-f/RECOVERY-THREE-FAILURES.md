# v6.8.5.2 Gate F — three-failure recovery record

**Status at this checkpoint: OWNER ACCEPTED WITH DOCUMENTED EXCEPTIONS / QUALIFICATION BLOCKED / NOT RELEASED.** The first campaign and all its receipts remain unchanged. This addendum records only the authorized corrections and focused diagnosis; it does not claim a complete qualification.

## Frozen starting point and original result

- Branch: `fix/v6.8.5.2-gate-f-qualification`
- Preserved starting commit/tree: `d61b70e96509eb5b3db65d2374e4650d2d2e8ea2` / `6c59570052f806bd2565edc28523afe63cda1e01`
- Application version: `6.8.5.2`
- Starting non-documentation fingerprint: `c0e8b1701d891b6321a4f7bf8ea9d470fec0db4af095992d77ea5cb22bd5afe2` across 1,260 files.
- Original impact run: 17 suite identities; 102/308 current files executed, 99 PASS / 3 FAIL / 206 NOT RUN; 0 reused, skipped, or unknown. Two files remain **HISTORICAL CLOSED / NOT EXECUTED FOR 6.8.5.2**.
- Original report and archive remain at `/workspace/artifacts/LocAI-v6852-gate-f/qualification-impact-20261022T2245Z/` and `.../qualification-impact-20261022T2245Z.tar.gz` (SHA-256 `5f4f11f141a8aab9ce361125f399622b8f337b95a06245dc5823cccfb4624ea5`). No source edit or focused rerun overwrote them.

## Original failures and narrow corrections

1. `tests/bench-integrity/owner-plan-authority.ts`, claim `release.master_docs_and_version_artifacts`: the current BUILD_STATE disposition said Gate F qualification was in progress, but the accepted-state matcher did not recognize `QUALIFICATION IN PROGRESS` or `QUALIFICATION BLOCKED`. The matcher now recognizes those two truthful states while retaining checks for owner acceptance, explicit non-release, historical qualification text, and no unearned production/live-smoke claims.
2. `tests/bench-integrity/v6843-evidence-hygiene.ts`, claim `v6843.qualification.history_immutable_and_new_output_external`: an equality check on the whole historical `docs/qualification` tree rejected legitimate new v6.8.5.2 files. The check now enumerates every blob in the original tree at `3eabef2ffdb08d1f19dcefb2d210961e829a6ead`, verifies each path remains present with the exact original Git blob hash, and permits additions. External output isolation and clean qualification-tree assertions remain.
3. `tests/hub-execution/v6821-contained-profile.ts`, claim `v6821.large_build.full_locai_offline_contained_profile`: the original parallel run reported a change in the candidate identity after the contained build. That test was run once alone, uncached, with no concurrent suite or build process. It passed; before and after candidate identity were both 2,711 entries / `6ae293932c5187d86fc9af0bb3f6a22a966b6e2769a7f599e44c6e369944773c`, and the entry-by-entry path/hash comparison found zero changes. In the original campaign, Bench Integrity began at `22:39:21.737Z` and Hub Execution began at `22:39:39.992Z`, so the suites overlapped. Parallel interference is **suspected, not proven**; the original failure remains preserved.

The current `BUILD_STATE.md` and the current heading in `docs/LocAI_START_HERE.md` now identify v6.8.5.2 as the candidate, qualified v6.8.5.1 as the stable baseline, and state the blocked/not-released disposition. Historical sections below those headings were left intact.

## Focused execution receipts before the recovery checkpoint

All focused results below were produced with `--full --no-cache` and fresh external report directories. Because the corrections were not yet committed, the runner marked them `dirty:true`; these are diagnostic receipts only, not qualification evidence for a clean committed SHA.

| Execution | Result | Receipt |
| --- | --- | --- |
| Isolated `v6821-contained-profile.ts` | PASS; candidate identity unchanged; 0 manifest paths changed | `/workspace/artifacts/LocAI-v6852-gate-f/recovery-three-failures-20261022/hub-isolated/` |
| `owner-plan-authority.ts` + `v6843-evidence-hygiene.ts` first edit run | 1 PASS / 1 FAIL because the edit omitted the `existsSync` import; no historical comparison ran | `.../bench-focused/` |
| `v6843-evidence-hygiene.ts` after import addition | FAIL because the edit had also removed the local `git` helper; no historical comparison ran | `.../evidence-hygiene-rerun/` |
| `v6843-evidence-hygiene.ts` after restoring that helper | PASS; original historical blobs all matched | `.../evidence-hygiene-final/` |

The two failed edit receipts are retained to preserve the actual iteration history. They are not application failures and do not replace the original 3 FAIL receipts. `owner-plan-authority.ts` passed in the first focused run. The isolated Hub test passed before the final evidence-hygiene helper correction; all three must be rerun against a clean committed checkpoint before recovery coverage resumes.

`npm ci` initially failed at ONNX postinstall with `getaddrinfo EAI_AGAIN api.nuget.org`. The enforced environment policy permits `api.nuget.org`; curl and Node 24's native proxy-aware HTTPS request returned HTTP 200. A single invocation-scoped retry using the existing proxy (`NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' npm ci --cache /workspace/.npm-cache`) completed successfully with normal TLS and postinstall scripts enabled. This changed no tracked dependency or lockfile.

## Carry-forward and remaining coverage

The original 99 PASS receipts remain preserved. Reconciliation against the runner's stored scopes identifies 48 bundle-scoped passes as candidates to carry forward because the authorized edits are docs plus two Bench Integrity test files; 51 tree-scoped passes require fresh execution after the corrected checkpoint is committed. All 3 original failures require corrected-source reruns. The 206 original NOT RUN files remain outstanding. Thus 260 current selections require committed-source execution before any complete disposition; the 48 carry-forward candidates remain subject to exact input/fingerprint reconciliation. The two historical checks stay outside the current 308-file count as previously authorized.

No production application behavior, financial/Governor authority, provider contracts, dependencies, lockfile, or version was changed. No merge, release tag, paid provider call, or official RELEASE is authorized.

## Recovery and final disposition

The narrow correction was committed and pushed on `fix/v6.8.5.2-gate-f-qualification` as commit `b2bf59bf82b7e00cdc059df13f79ba5a3d90b443`; the branch preserves the intervening remote documentation commit `718a8150c37e380c6b0c410411e3480f34bbce61` through a history-preserving merge. The committed-source checkpoint was `0f30007b7482228a7ee3a0916aa02438073c6853` (tree `f46ec777eb658b8786cdd0d2faae004ca0b9108b`). Both corrected Bench Integrity assertions passed, and the isolated Hub identity test passed unchanged.

The resumed impact campaign executed 260 files, with 257 PASS / 3 FAIL; 48 unaffected bundle-scoped PASS receipts were carried forward, producing 305 PASS / 3 FAIL across 308 current selections. New failures in `tests/mounted-ui/app-root.tsx`, `tests/mounted-ui/taui-stage.tsx` and `tests/mounted-ui/test-lab.tsx` stopped the candidate from qualifying. Their exact assertions and receipts are recorded in [the resumed-run report](RECOVERY-RUN-20261023.md). No further fix, reproduction, or qualification run is authorized by this recovery instruction.

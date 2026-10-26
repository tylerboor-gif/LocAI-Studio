# LocAI 6.8.5.4 independent final qualification — QUALIFIED

**Decision: QUALIFIED — PENDING OWNER RELEASE AUTHORIZATION.** The original frozen grid below remains permanent evidence (325/334, 9 failed). After the authorized recovery of those nine contracts, a new complete uncached grid on corrective commit `3ed53d2da99f3e3b1bd11c941a0d93ca153b2e24` passed **334/334** across all 17 suites. The candidate is qualified; owner release authorization is still pending.

## Frozen candidate

Repository `tylerboor-gif/LocAI-Studio`, branch `feat/v6.8.5.4-refinement`.

- Version-only commit: `2acaf2125a67203e7f00c151e1536d01a35278cc`.
- This commit changes only `package.json`, `package-lock.json`, and `src/types.ts` from the accepted Reissue III documentation tip `bf7daa09a9ae5e4f8d8c8ac0bd695dcdad52e8f0`.
- Package, lockfile and `APP_VERSION` agree at 6.8.5.4. `node scripts/check-version.mjs` passes. npm’s `version` command rejects this four-component product version, so only the three version authorities were updated directly; the lockfile dependency graph was not regenerated.
- Source/test tree: `6d46ff1ffbdd99445a8083a26917597ae1c26080`; builder digest **`7da2501b5b7f51ff62a7e07f4bf909613409c712c4f43ead3297aea512d47f9a`**, 1,307 entries. Algorithm and complete path/hash listing: [frozen-source-identity.json](frozen-source-identity.json).
- The corrective candidate’s complete v6.8.5.4 manifest validates: **17 permanent suites / 17 release-blocking**, all 10 declared regressions resolve, **334 executable test files**. [Registration and per-suite counts](manifest-audit.json).

## Full uncached grid

Runner `tqe-1`, Node 24.19.0, Linux x64; official Swift 6.2 compiler, signature provenance recorded in the Reissue III evidence. Command:

```sh
LOCAI_SWIFTC=/workspace/.locai-swift/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc \
node scripts/run-suites.mjs --release 6.8.5.4 --full --no-cache --report \
  --report-dir /workspace/artifacts/LocAI-v6854/qualification-6854/full-grid
```

| Outcome | Files |
|---|---:|
| Executed | 334 |
| Passed | 325 |
| Failed | 9 |
| Reused / skipped / unknown / not run | 0 / 0 / 0 / 0 |

All failures are assertion-class failures (not compiler or timeout failures). The original runner summary, timing, results, individual logs and command output are preserved in [full-grid/](full-grid/) and [full-grid.log](full-grid.log). The grid exited 1. It ran against clean commit `2acaf21`, with cache disabled and no source changes during testing.

### Blocking failures

| Test | Observed failure |
|---|---|
| `tests/mounted-ui/app-root.tsx` | Current-release notes still assert the visible app version is 6.8.5.3; actual is the authorized 6.8.5.4. |
| `tests/mounted-ui/tai-companion.tsx` | Containment assertion expects no `./sessionPresentation` import; the accepted Reissue II status presentation imports that module. |
| `tests/mounted-ui/tai-composer.tsx` | Composer assertion expects state `rest`; rendered state is `undefined` in the typing-only case. |
| `tests/mounted-ui/taui-stage.tsx` | Historical stage/readiness checks cannot find `.taui-status`, which was retired when status moved into the existing composer footer. |
| `tests/mounted-ui/v6835-r11-presentation.tsx` | Historical presentation check cannot find `data-tai-session-state="deciding"`. |
| `tests/mounted-ui/v6853-horizon-reissue.ts` | Shader source assertion reports “stage text too, not colour alone.” |
| `tests/bench-integrity/owner-plan-authority.ts` | Required root `docs/V6_8_5_4_ISSUE_STATUS.md` is absent. |
| `tests/bench-integrity/v6842-engineering-handoff.ts` | Historical v6.8.4.2 handoff contract expects older engineering-candidate wording/version. |
| `tests/bench-integrity/v6842-r1-engineering-handoff.ts` | Historical v6.8.4.2 R1 handoff contract expects older engineering-authority wording/version. |

These are not all established production regressions. Several assertions refer to deliberately superseded presentation/authority contracts or stale version text; the composer state assertion is a current behavioral assertion that needs owner-directed investigation before release. No test expectations were edited and no failures were suppressed. The two Reissue III native voice boundary scenarios ran and passed within `tai-voice-bargein.ts`.

## Independent core checks

- Version-integrity check: PASS, 6.8.5.4.
- TypeScript typecheck (`npm run typecheck`): PASS, exit 0.
- Production build (`npm run build`): PASS, exit 0; existing ineffective dynamic-import advisories remain.
- The repo's explicit Test Bench `core` profile defines version, typecheck and production build only. Whole-project lint is not a release-blocking case in that profile. Lint was not run in this qualification. Existing whole-project inventory remains **272 errors / 204 warnings, FAIL**; #56 remains OPEN, with no waiver inferred.

## Claim delta and issues

- Owner-reported acceptance of ordinary TAI voice conversations, Research Target usability and compact Google Search Suggestions is recorded in the owner authorization. Native simulation and prior focused browser receipts remain at [the Reissue III handoff](../../build-contract/v6.8.5.4/reissue/HANDOFF.md); this qualification does not claim exhaustive acoustic/provider testing.
- #53 remains OPEN / UNRESOLVED under the owner-accepted cold-entry deferral. Wallet-first readiness, archived-wallet hydration, Global Ledger history and financial reconciliation remain outside this qualification.
- #56 remains OPEN as described above.
- #71: owner accepts the corrected visual presentation and ordinary conversation observations. Broader acoustic limitations remain bounded by the owner's stated observation; unrelated residual claims are not closed here.
- New Models / #45, #38, #22: research lifecycle and evidence-bearing Hub handoff are included in the accepted candidate. Research is not model qualification. No Kimi K3.1 registration, provider promotion, paid canary or Hub execution was performed.
- No paid provider calls, owner Mac access, financial-authority changes, merge, tag or release occurred.

**Release recommendation:** not technically ready for owner-authorized release promotion. Resolve the nine blockers through owner-authorized, evidence-supported work, then qualify the resulting frozen source with a complete fresh grid. No corrective implementation is started under this authorization after observing the failures.

## Corrective candidate qualification

Recovery source/test candidate: `3ed53d2da99f3e3b1bd11c941a0d93ca153b2e24`; clean source tree hash `4f7cfe333d12ed830ec7239f250b1e68eb25df7936d480952e4c99aa087054ca`. Fresh uncached run completed 2026-10-26 14:36:19 UTC using the same official Swift 6.2 toolchain and runner environment. **334 executed, 334 passed, 0 failed, 0 reused, 0 skipped, 0 unknown, 0 not run; all 17 suites passed.** Original exit and per-file logs are retained under [recovery/full-grid](recovery/full-grid/) with [runner output](recovery/full-grid.log) and [machine summary](recovery/full-grid/summary.json). Final version check, typecheck and production build passed before the frozen run.

The focused recovery matrix and source/test digest are in [recovery/RECOVERY.md](recovery/RECOVERY.md). Current status is **QUALIFIED — PENDING OWNER RELEASE AUTHORIZATION**. No merge, tag or release was performed.

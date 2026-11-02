# v6.8.6.2 — qualifier runbook (Phase 2)

**Role:** run, observe, record. **Fix nothing.** This runbook follows the frozen plan's §17.

**Preconditions (all satisfied when this file was written; check them anyway):**
1. The owner accepted Gate S Round 5 on the final corrective source (PROGRESS.md, "Gate S Round 5").
2. Gate H step 0 (smoke panel removal) is committed: `tests/live-session/v6862-closeout.ts` exists and passes in the grid.
3. [HANDOFF.md](HANDOFF.md) names the **Gate H final source F**, its tree and its fingerprint.

**Checkout identity (one rule).** Qualify the **branch head R**. R is the docs-only record commit whose parent is F. The report cites both F (the source identity) and R (the checkout). `9fea995` and `b519079` still contain the temporary panel and are never the SHA to qualify.

## Hard rules

- Edit nothing outside `docs/qualification/v6.8.6.2/`.
- No test, assertion, fixture, manifest, config or dependency changes.
- No skipping, disabling, retrying until green, or reordering.
- Workarounds only if already documented in earlier reports, recorded verbatim with the failed attempt.
- No paid calls, no merge, no tag, no release, no push to `main`.
- Ambiguity is UNKNOWN, with the reason. **NOT RUN is FAIL; environment-blocked is BLOCKED, never PASS.**

## Steps

1. `git fetch origin claude/charming-lamport-pm1y90 && git checkout claude/charming-lamport-pm1y90` (logical branch `feat/v6.8.6.2-capability-contract`).
2. Identity: `git rev-parse HEAD^` must equal F in HANDOFF.md; `git diff --stat HEAD^ HEAD` must list only `docs/build-contract/v6.8.6.2/HANDOFF.md` and `PROGRESS.md`; the fingerprint command in HANDOFF.md must print the recorded fingerprint. Otherwise STOP.
3. `git status --porcelain` must be empty.
4. Record `node --version`, `npm --version` and `uname -a`.
5. `git fetch --unshallow` (the handoff tests read pinned history).
6. Install Swift 6.2 release for Linux and verify it exactly as documented in `docs/build-contract/v6.8.6/GATE_0_INVENTORY.md`:
   - SHA-256 `8e3d63a3371caad495e694414b9b9a22c5f68c6473077406c7296472a41bc077` for `swift-6.2-RELEASE-ubuntu24.04.tar.gz`
   - GPG `VALIDSIG 52BB7E3DE28A71BE22EC05FFEF80A866B47A981F`
   - then `export LOCAI_SWIFTC=<path>/usr/bin/swiftc` and record `"$LOCAI_SWIFTC" --version`.
7. `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (never `--ignore-scripts`).
8. Run and record each command's exit code, duration and output tail:
   1. `node scripts/check-version.mjs` (expect `6.8.6.2 ✓`)
   2. `python3 scripts/check-current-authority.py`
   3. `node scripts/preflight.mjs --native` (metadata plus the eight Linux Swift simulations, including `apple-tools-sim`)
   4. `npm run typecheck`
   5. `npm run build`
   6. The full release grid, uncached, from the start: `node scripts/run-suites.mjs --release 6.8.6.2 --full --no-cache --report --report-dir docs/qualification/v6.8.6.2/run`. Reused must be 0.
9. For each failure, record the suite, file, test, error and an excerpt. Re-run that one file once, unchanged. Classify it as deterministic or intermittent.
10. Lint: information only, compared with the issue #56 baseline.
11. Mac-only items: cite the committed Gate S results (PROGRESS.md "Gate S Round 1" to "Round 5", `smoke/round-2-8941602.json` and `smoke/round-5-b519079.json`) and [OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md). Anything not recorded there is **OWNER-MAC PENDING**. Record known issue **KNOWN-DATE-01** (open, deferred by the owner) in the report as a known issue, not as a test result.
12. Write `docs/qualification/v6.8.6.2/QUALIFICATION_REPORT_<short-sha>.md`. It contains: the SHA, the environment, per-suite totals with wall-clock time per suite, the failure register, a cross-check against [CLAIM_MATRIX.md](CLAIM_MATRIX.md), and a disposition of **PASS / FAIL / BLOCKED**.
13. Commit only those docs, push to the feature branch, report the SHA, and STOP.

If anything fails, follow the corrective protocol in §17.1: the qualifier records and stops; the planner classifies each item; a builder fixes only the decided items; a fresh qualifier runs one full uncached grid on the new SHA.

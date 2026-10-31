# v6.8.6.1 — independent qualification report

**Disposition: BLOCKED (environment prerequisite).** The full uncached release grid did not start. This is not a candidate failure and does not constitute qualification.

## Identity

- Branch: `claude/nifty-cerf-p7z76x`
- Handoff HEAD: `be29da7d0d03c1dd9de70f084f803c15e463bec9`
- Frozen source: `6282b9a5bce040bd2451cf979975e076266d13d3`
- Verified HEAD parent: frozen source SHA above.
- Handoff diff: only `docs/build-contract/v6.8.6.1/HANDOFF.md`.
- Source fingerprint command from HANDOFF.md, run at frozen source: `git ls-tree -r 6282b9a5bce040bd2451cf979975e076266d13d3 -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum`
- Result: `940e7471392677ab40f09f4dfb81899d2786954e14160fd3a5b927f99e4177c8` (matches handoff).
- Working tree was clean before qualification. Checkout after fetch was exact handoff commit.

## Environment and prerequisite

- Linux x86_64, Node `v24.19.0`, npm `11.9.0`, full Git history (`git rev-parse --is-shallow-repository`: false).
- Swift `6.2`, `x86_64-unknown-linux-gnu`, verified from the existing scratch toolchain; archive signature/hash provenance is recorded in GATE_0_INVENTORY.md.
- `node scripts/check-version.mjs` → exit 0, `check-version: 6.8.6.1 ✓`.
- `npm ci` was attempted. The default npm cache was not writable (`ENOENT: no such file or directory, mkdir '/home/agent/.npm/_cacache'`). The runbook's documented CA path `/root/.ccr/ca-bundle.crt` was inaccessible in this environment. Retried with network enabled and a writable invocation-scoped cache: `npm_config_cache=/tmp/locai-qualification-npm-cache NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' npm ci`. Registry packages downloaded, but npm stalled in `onnxruntime-node@1.30.0 postinstall` and the invocation was interrupted (exit 130). This report records that environment limitation; no repository dependency/configuration files were changed.
- The earlier qualification report documents an invocation-scoped proxy recovery for the Linux ONNX native binding, but this runbook does not give the exact command. No different workaround was invented.

## Checks not run

The required dependency installation did not complete, so the ordered prequalification sequence stopped before typecheck/build. The release grid command, all seven native sims, and lint were not run. No suite receipts or wall times exist. There were no suite-level failures to reproduce.

Release manifest was source-inspected at the frozen handoff: 17 permanent suites are release blocking and the runbook's 16 regression paths match the manifest. No executions are inferred from that static verification.

| Scope | Executed | Passed | Failed | Unknown | Skipped | Reused | Wall time |
|---|---:|---:|---:|---:|---:|---:|---|
| Permanent release suites (17) | 0 | 0 | 0 | 0 | 0 | 0 | NOT RUN — prerequisite blocked |
| v6.8.6.1 regressions (16) | 0 | 0 | 0 | 0 | 0 | 0 | NOT RUN — prerequisite blocked |

## Failure and owner register

No qualification tests ran, so there is no test failure register. Dependency installation is blocked by the environment as detailed above.

The four entries in `docs/build-contract/v6.8.6.1/OWNER_MAC_SMOKE.md` remain **OWNER-MAC PENDING**: real meeting (20+ minutes), conversation in the new voice, engine switching, and reduced motion. Cloud simulation is not evidence for these checks. Other owner-only VERIFY items in HANDOFF.md also remain pending.

The candidate remains **NOT RELEASED**. No product, test, manifest, version, or qualification expectation was changed.


# v6.8.3.4 final qualification setup

Gate A–D have durable targeted/browser checkpoints. Final shared-model source review approved against owner-authorized `ba2e612`, with undocumented optional capabilities and provider-live acceptance still pending. The integrated v6.8.3.3 baseline and all its receipts remain preserved; do not rerun that grid.

Freeze source/version/docs/tests, then create a detached isolated worktree of the exact commit. Reuse the existing installed dependency tree only after verifying the lockfile differs solely in package version metadata. Logs, markers, runner reports and generated census/pricing coverage must remain outside this worktree.

The actual final command is:

```bash
LOCAI_QUALIFICATION_ARTIFACT_DIR=/tmp/locai-v634-final-generated-artifacts \
node scripts/run-suites.mjs --release current --full --no-cache --report \
  --report-dir /tmp/locai-v634-final-grid
```

Do not precreate files in the report directory under the source tree. Place version/type/build logs, start marker and console output beside the external report directory, not inside the source. Capture exact SHA, tree, clean `git status`, Node/npm identity and source-file hashes externally before execution. Verify the checkout is still clean after the grid. Run exactly one complete grid; any failed/unknown/not-run/mandatory-skipped result means STOP, preserve full evidence and do not fix, retry or merge.

`qualificationArtifactPath` redirects only the two pre-existing model census and pricing-coverage report writers when the setup supplies an external root. It rejects an explicitly configured root inside the checkout. Normal developer report generation keeps its historical default. No runner selection, fingerprint, assertion or clean-tree guard was changed. Historical generic reports were restored byte-for-byte after development checks; new output is preserved externally and archived in `development/` with its original dirty-development identity.

Prefreeze checks found a stale six-contract count and negative research fixtures using now-registered Haiku. Incumbent checks remain; the seventh Haiku contract is explicit and unknown-model fixtures use a clearly unregistered identity. A positive research witness distinguishes published exact prices from unperformed provider API price fetches and keeps research packets unqualified. Current-version tests and docs distinguish frozen v6.8.3.3 notes from 6.8.3.4; historical plan SHA assertions and pending/unearned-RELEASE guards remain intact. Superseded failing development logs are retained, not counted as final qualification.

Final source equivalence must compare application/configuration/dependencies/tests to the exact qualified commit. Evidence-only documentation commits may follow; they cannot change product or test source. Candidate remains CANDIDATE / BLOCKED pending owner Mac/visual/audio and separate provider-live disposition. No tag, merge, issue closure or official RELEASE is authorized by a deterministic PASS alone.

Authenticated Git push is available. The GitHub REST operation `GET /repos/tylerboor-gif/LocAI-Studio` still returns `Forbidden` in this environment. If a draft PR cannot be created, deliver the pushed branch, compare link and reviewable PR body; do not attempt proxy bypasses or speculative alternate network routes.

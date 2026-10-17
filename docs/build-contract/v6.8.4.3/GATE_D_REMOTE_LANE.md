# Current integration disposition — 2026-10-17

The imported design below is preserved as its original untested handoff. Gates I–III are now implemented and focused deterministic engineering tests pass; see GATE_II_INTEGRATION.md, GATE_III_ADVERSARIAL.md and current HANDOFF.md. Production remote operations use POST /github/remote under the existing origin/client/capability guard and native publishing grant; direct /heal/remote-* routes refuse. Current source identity is REMOTE_SOURCE_IDENTITY.json. Local lane stays denied, remote receipts are model-environment evidence, owner Mac/provider smoke and separate independent qualification remain pending. No live run or qualification PASS is claimed.

## Original imported handoff (historical status)

# Gate D — remote-verified lane (D1–D3 implemented; D4–D5 for the builder)

**Status: ENGINEERING CODE COMPLETE FOR D1–D3 / NOT TESTED / D4 ADVERSARIAL TESTS NOT WRITTEN / D5 LIVE RUN NOT PERFORMED.**
Static checks only: `tsc -b` exit 0, `npm run build` exit 0, ESLint clean on the two new TS files. No test was written or run, no provider call, no GitHub write.

This supersedes the earlier "local publisher blocked, OS sandbox required" disposition **for remote-verified jobs only**. The local lane remains blocked in production exactly as before.

## Design in one paragraph

A code job can be enrolled (one-way) in the **remote-verified lane**. From then on the launcher refuses every local execution path for that job. Each worker gate receives ONE launcher-built source-transfer archive and must return ONE checkpoint archive produced by LocAI's own `verify.mjs` (hash → declared checks → hash → package). The launcher persists the checkpoint, validates it as data, computes the expected post-apply fingerprint from the issued transfer plus the checkpoint bytes, and applies it **only if the remote receipt is bound to those exact bytes**. A passed, bound checkpoint of a job with an active publishing grant pushes automatically to `locai/issue-<n>-job-<id>`. Grants and draft PRs require native macOS owner presence.

## Invariants (what the code enforces)

| Invariant | Where |
| --- | --- |
| No local execution for a remote job (any route/tool) | `heal/runner.mjs` spawn choke point + `heal/session.mjs` verify/runCheck/prepare/preflight |
| Enrolment is one-way; a corrupt marker still refuses locally but never authorizes publishing | `heal/remote-lane.mjs` `remoteLaneOf` / `enrollRemoteLane`; publisher `laneOf` |
| Source-transfer contract: ≤2,000 entries, ≤32 MiB per file and per archive (one execution input), ≤64 MiB expanded; never raised; breach → 413 with measurement | `SOURCE_TRANSFER_LIMITS` |
| Never transferred / never writable by a checkpoint: `docs/qualification/`, `docs/archive/`, `docs/owner-evidence/`, `attachments/`, `.github/`, `.locai/`, credential files | `TRANSFER_EXCLUDED_PREFIXES`, `safeRel` |
| Strict credential patterns (GitHub tokens, private keys) block transfer and checkpoint; provider-key shapes are disclosed | `STRICT_SECRET` / `LOOSE_SECRET` |
| Dependency plan derived from `package-lock.json`: `npm ci --ignore-scripts`, egress `registry.npmjs.org` only; skipped install scripts listed (esbuild, onnxruntime-node → NuGet, protobufjs, fsevents) | `dependencyPlan` |
| Checkpoint is persisted BEFORE validation/apply; crash resumes from persisted bytes; same bytes for same gate are idempotent | `ingestRemoteCheckpoint`, `recoverRemoteLane` |
| Unbound checkpoint (pre≠post, or bytes ≠ verified workspace) is recorded FAILED and never applied | `ingestRemoteCheckpoint` (bind before write) |
| Production publisher: local lane `publisher_blocked`; remote lane only | `github/publisher.mjs` `handle` |
| Grants and draft PRs need native owner presence (`approve-publish` dialog); body `ownerApproved` alone is insufficient in production | `native()`, `keychain.swift` |
| Publisher refuses while any local contained process runs (+2 s quiet window); process groups reaped after each run | `localExecutionActive`, runner `settle` |
| Branch writes only to `^locai/issue-\d+-job-…$`, non-force; dependency/build paths only under an explicit `dependencyChanges` grant | `BRANCH`, `DEPENDENCY_PATH` |
| Remote receipts are labelled `remote-model-environment` evidence; PR body discloses lane and dependency grant | `verification`, `previewPR` |
| Hub never calls `verifyCodeChange` / `runWorkspaceScript` for remote jobs; environment pinned to the one approved for source egress | `hub.ts` dispatch + checks |

## Files

New: `scripts/heal/remote-lane.mjs`, `scripts/heal/remote-verify/verify.mjs` (runs only inside the provider container, beside copies of `manifest.mjs`/`common.mjs`), `src/utils/remoteCodeJob.ts`.
Changed: `scripts/heal/runner.mjs`, `scripts/heal/session.mjs`, `scripts/dev-local.mjs` (`/heal/remote-*` routes, publisher wiring), `scripts/github/publisher.mjs`, `scripts/github/credentials.mjs`, `scripts/github/keychain.swift`, `src/utils/hub.ts`, `src/utils/hubCodeJob.ts`, `src/utils/executionEnvironment.ts`, `src/utils/healClient.ts`, `src/components/IssueJobPublishing.tsx` (now the real panel).

Launcher routes (all no-spawn): `GET /heal/remote-status`, `POST /heal/remote-enroll`, `POST /heal/remote-transfer`, `POST /heal/remote-checkpoint` (auto-publishes a passed gate when a grant exists), `POST /heal/remote-recover`. Publisher `authorize` accepts `baseSHA: 'staged-head'` (HEAD of the registered root; the existing fingerprint check still proves it equals the staged copy).

## D4 — adversarial tests to write (fixtures first; all must FAIL CLOSED)

1. Remote job: `/heal/verify`, `/heal/prepare`, `workspace_run_check`, direct `runProfileScript` on its repo → refused, no process spawned.
2. Forged loopback publisher calls for a LOCAL job (any action except status/revoke) → `publisher_blocked`.
3. Production `authorize`/`approve-pr` with `ownerApproved:true` but denied native presence → forbidden, journal unchanged.
4. Publisher action while a contained local run is active, and within 2 s after → conflict.
5. Transfer: >2,000 entries, a 33 MiB file, archive >32 MiB, symlink, `.env`, `ghp_…` token → refused with measurement/code; limits unchanged.
6. Checkpoint: path traversal, absolute path, symlink entry, undeclared entry, `files/` missing, `.github/…`, `docs/qualification/…`, `.locai/…`, deletion of a file not in the transfer, token content, oversize, wrong gate/transferId/transferFingerprint.
7. Binding: tests mutate workspace (pre≠post); files edited after `checkpoint` (post ≠ expected) → recorded FAILED, `applied:false`, workspace untouched.
8. Dependency rule: `package.json`, lockfile, `scripts/x.mjs`, `vite.config.ts` without `dependencyChanges` → forbidden.
9. Branch rule: crafted authorization record with a non-`locai/issue-*` branch → forbidden before any ref write.
10. Crash: kill between persist/apply/receipt → `remote-recover` reaches the identical receipt; retry with same bytes → idempotent.
11. Hub: remote job never calls `verifyCodeChange`/`runWorkspaceScript`; non-approved environment → `invalid-config` before dispatch.
12. Local lane production behaviour byte-identical to v6.8.4.3 (still blocked).

## D5 — owner-authorized live proof (STOP for separate authorization)

One small issue, OpenAI Hosted Shell, explicit spend envelope. Evidence: transfer measurement, remote receipt bound to checkpoint bytes, `locai/issue-*` checkpoint commit(s), draft PR, STOP for owner smoke. No merge.

## Known limits (disclose, do not paper over)

- The provider container is model-controlled; a receipt is environment evidence, not qualification.
- Install scripts are skipped remotely; checks needing native ONNX/NuGet components may fail there. Widening egress is a separate owner decision.
- Mutual exclusion relies on the runner's process-group reaping; a process that escapes its group is not tracked (local lane is not an OS sandbox; that lane stays blocked).
- No branch protection on a private repo under GitHub Free: the launcher's `locai/issue-*` rule and the token's missing Workflows/Administration permissions are the guard. GitHub Pro adds server-side protection.

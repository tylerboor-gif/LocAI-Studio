# v6.8.4.3 Gate A — source audit and implementation boundary

ENGINEERING IN PROGRESS / NOT QUALIFIED / NOT RELEASED. Owner scope is the adjacent OWNER_PLAN.md. Constitution remains docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md; GitHub #1 is the actionable backlog index. #1 and relevant issues/comments were read through the existing authenticated proxy. No credentials/settings changed.

## Immutable starting proof

Fresh isolated builder clone, detached verification at 3eabef2ffdb08d1f19dcefb2d210961e829a6ead, then branch feat/v6.8.4.3-github-native-debt. Remote R2 pointer matches. Product parent d547f544a34aa8579e1e7e93cb2fc968f7f00328; sorted non-documentation source fingerprint be0da6843d2b8268a3f8d6e417463c601c7fa85f7694a3198b2d13622f6325e9 (1,060 entries). Qualified development baseline remains c856114b522517e9fb75e5ab96e066ea7be484b5 on v6.8.3.2. Package lock SHA256 12d7f51b317a7ba59d114094190ae81204d9056aa23cea334181a8f22a5179b2. npm ci normal scripts/proxy completed; no dependency/lock edits.

R1 independent FAIL 254/257 and R2 independent FAIL 256/257 remain historical facts. One focused original product-truth reproduction: executed 1 / failed 1 / no skips/unknown (exit 1). It captures cold getLedger before mount; SpendOptimization loads existing durable receipts through ensureLedgerLoaded. Gate E will hydrate before snapshot and independently preserve both durable payloads and jobs/telemetry. No financial production change.

## Verified callsites and compatibility inventory

- tickets.ts exports Ticket/normalization and one hub:tickets:v66 IndexedDB store, synchronous upsert/edit/set plus flush/retry, routes/diagnoses/evidence, job/task links and resolution/Bench reconciliation. GitHub issue content/state must replace this authority; local state may hold unsent drafts and supplemental job/route/diagnosis associations only. Legacy local IDs remain read-only orphans; never mint matching GitHub issues automatically.
- workHandoff.ts submitTicket creates/upserts/awaits durability before requestWorkHandoff; createSurfaceDraftTicket/maybeCreateDraftFromReply create owner-review drafts; confirmDraftTicket unlocks routing. All must distinguish remote receipt from UNSENT local draft. App intake, HandoffBanner, RoundtableWorkspace and TicketIntake use these paths. No implicit prompt dispatch.
- diagnostics.ts promoteFinding and sampleRepo.ts create tickets; WorkQueueDevUtilities creates disposable fixtures. Finding promotion stays UNSENT draft until owner remote submission. Fixture-only local adapters stay explicitly test/demo scoped.
- WorkQueue.tsx owns filters, selection, repair bundle, labels/release editing and owner resolution. TicketIntake.tsx owns persistent input/attachments and diagnosis egress. Retain the repair-bundle/router and append GitHub detail/review actions; no second planner.
- hub.ts, hubRepair.ts, selfHealLoop.ts, workplan.ts, ticketResolution.ts and HubCodeJobUI/HubWorkspace attach job outcomes, diagnoses and machine review. These update supplemental associations, never close remote issues. Historic ID references survive.
- appContext.ts, handoffEnvelope.ts and diagnosisAttachmentLoad.ts resolve context/attachments; selfBuildFreeze.ts freezes an owner-approved contract. Reuse exact IDs/source and attachment permissions.
- Tests: complete tests/work-queue lane, hub-execution/retained-handoff, provider-wire/contained-source-acceptance, mounted intake/work queue/Hub/self-build seams, bench-integrity package/authority. New fixtures belong in existing permanent suites; no selection removal. The existing 17-suite manifest currently selects 257 executable files.

Raw rg inventory and command receipts: external /workspace/artifacts/LocAI-v6.8.4.3-engineering/ (ticket-callsites.txt, evidence-writers.txt). Full source audit is reconstructible from this base SHA.

## Minimum architecture and permission plan

Separate scripts/github service/transport + credential adapter + route module, called by launcher outside offline heal worker. Fixed api.github.com/repos/tylerboor-gif/LocAI-Studio namespace; no model-supplied URL/ref/credential. REST issue read includes comments/labels/milestones, excludes PR objects, preserves GitHub open/closed + state_reason. LocAI dispositions derive from explicit existing metadata and never invent remote states. Fetch seam injected for Linux fixtures.

Fine-grained owner PAT is repository-scoped: Metadata read; Issues read/write; Contents read/write for authorized dedicated branches; Pull requests read/write. No admin/Actions/workflow permission requested. PAT is NOT branch-scoped. Launcher rejects baseline/default branches and restricts each owner authorization to exact repo/base/job/ref/path scope. Server protection is optional defense in depth; no settings change claimed.

Mac credential provisioning uses an owner-invoked native secure dialog writing Keychain directly. Credential read goes over a private child descriptor into launcher memory, never React/IndexedDB/env/worker/ZIP/logs. Linux injects fixture credentials only. No cloud native-Keychain PASS or provisioning. Owner needs macOS Swift/Keychain tooling and separately grants live issue/job writes. A bounded OS helper is preferable to a token-bearing browser field or security CLI argument.

All GitHub routes enforce loopback Host + trusted exact UI origin and X-LocAI-Client; mutations additionally require short-lived capability/CSRF token and owner preview/approval. Reads are authenticated, capped/paginated/conditional with bounded timeout/backoff and redacted failure classes. No automatic writes on reconnect. Issue writes re-read expected version, surface conflicts, serialize per issue, detect remaining PATCH race and never claim atomic CAS. Idempotency markers + journal resolve ambiguous create/comment/PR retry; uncertain outcomes block rather than duplicate.

Publisher operates on isolated scratch Git, verifies immutable authorization, accepted base SHA, candidate hashes/diff/path/secret restrictions, feature remote head and gate publication IDs. Ordered commits/push readback; divergence blocks. PR targets explicit owner baseline and discloses merge base/qualification; no closing keywords or automatic merge/closure. Existing scripts/heal/guard.cjs unchanged. Crash states journaled; remote receipt reconciliation before retry. Owner revocation/expiry enforced.

## Lint and generated evidence audit

Exact baseline once: ESLint src JSON, exit 1, 346 errors / 194 warnings (540 diagnostics). Largest groups: set-state-in-effect 144, refresh exports 99 warnings, exhaustive-deps 91 warnings, refs 60, purity 43. Only 8 automatic fixes advertised. Raw report and grouped counts preserved externally. Ambition >=100 reductions; first safe target 50–60 from local no-empty/useless assignments/const/error handling and render-time purity in bounded UI seams. Expand only after behavioral inspection; broad lifecycle/ref/export rewrites in financial/transport code are not justified merely for count. Final exact count and any target shortfall must be explicit; no suppression/rule weakening.

Exact historical writers are tests/exact-models/model-census.ts:172 and tests/pricing/canonical-registry.ts:105, both via tests/support/qualificationArtifactPath.ts default docs/qualification. Gate E will change only new output location with per-run uniqueness and preserve all committed historical bytes.

## Planned gate order and version

B read-only transport/auth; C remote-authoritative issue adapter/UI; D contained publisher/PR owner handoff; E strict hydration/output hygiene; F bounded lint/fairness/UX; G focused validation/package/STOP. B will bump package/lock root version + APP_VERSION and append current release manifest/notes, retaining exact historical identities. Current root/status documents track incomplete checkpoints. No complete grid during engineering. Owner-live acceptance, independent qualification and baseline promotion remain separate.

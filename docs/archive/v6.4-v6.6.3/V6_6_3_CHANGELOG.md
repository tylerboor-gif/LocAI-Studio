# LocAI Studio v6.6.3 — Ticket → Prepared Repo → Contained Self-Heal → Candidate ZIP

## Gate 0 (v6.6.2 trust boundaries)
- Pinned bytes per artifact revision (`artifactSnapshots.ts`); revisions start from the source revision's snapshot.
- One recursive redaction boundary for all diagnostics exports (`redact.ts`).
- Settled history (done without pending final review, or archived) is read-only in `patchJob`; only evidence fields (events, log, recovery, late spend, archive flag) may change. Create revision / Chain job make new jobs.
- Hub height: KeepAlive renders `[data-page-mount]`; the old `.keepalive-fill` selectors never matched. Hub fills its mount by flex and the centre scrolls.

## Tickets and routing
- Schema v2 (additive): routes, diagnoses, attachments (stored separately), repo root, release bucket, integration kind/target, context. Legacy types preserved.
- `submitTicket` persists (awaited) before routing; route failures are recorded and the ticket stays.
- `workHandoff.ts`: one bus; App owns navigation; Projects and Roundtable consume their handoff in-component (Roundtable keeps an in-memory session store). No handoff sends a prompt.
- Status: checks pass → review; owner accept → resolved; revision → reopened; reject → backlog; close is owner-only.
- Topbar ＋ Ticket anchored to Quick Ask's left edge (no layout space). Work Queue redesigned.

## Contained self-heal (`scripts/heal/*`, launcher `/heal/*`, `/repo/index-*`)
- Frozen copy under `.locai/code-workspaces/<job>/{base,repo}` with base manifest; ZIP intake validated fail-closed.
- Prepared Repository index: lexical + JS symbols, incremental by fingerprint, bound to the repo read allowlist.
- Verification profile: discovery, no-network classification, owner approval; models name scripts only.
- Offline runner: `npm_config_offline`, proxy blackhole, Node preload guard (sockets/TLS/DNS/fetch, child env re-injection, network binaries refused). `npm ci --offline --ignore-scripts` only; a failed prep blocks verification.
- Workspace tools with realpath containment; edits require a workspace_read in the same task with a matching live fingerprint.
- Hub code jobs (`hubCodeJob.ts`): workspace tools only (no repo_*/Project writes); `code-profile` check (failing gates first, then the full profile); repair prompts carry script output + diff + acceptance; ceiling 2; code-change card (diff, verification, Download ZIP, Accept / Request revision / Reject).
- Audit presets (Parity, Button honesty, Path check) run read-only over a staged copy and write reports to job files.

## Tests
- `tests/v663-heal-node.mjs` — 9 groups, REAL npm execution: §46 proof (failing test → patch in copy → full profile → diff → ZIP → source byte-identical), profile refusals, network guard + adversarial egress (10 vectors, guard code asserted), offline prep honesty + ancestor resolution, ZIP safety, incremental index/scope/source-vs-workspace, tools incl. read-before-write.
- `tests/v663-contracts.ts` — 6 groups: save-before-route + failed-route record, independent seeds / side-by-side diagnoses / sprint brief / dossier reuse / egress, honest statuses, Gate 0 (pinned bytes, recursive redaction, central history guard), and a full Hub code job through the real engine and real heal session (real test failure → evidence-driven repair → full profile → V&V → candidate ZIP → owner accept resolves tickets; repair ceiling; reject → backlog; original repo unchanged).
- `npm run test:v663` = heal-node + contracts + v6.6.1 + v6.6.2 golden gates.
- LocAI self-copy proof: typecheck + test:v662 ran from a contained copy with the guard active; source unchanged.

## Known limits
- The network guard protects Node tooling; it is not an OS sandbox. Non-Node executables are refused at classification.
- Contained code jobs need the local launcher (`npm run dev`, macOS launcher); the Windows launcher has no repo bridge (pre-existing).

# LocAI Studio v6.6.4 — Resumable Hub Build Crew + final v6.6.3.x stabilization

**The build owns the state; models temporarily work on it.**

## Checkpoint One — trust fixes + durable foundation
- **§4 Offline Mode** — `scripts/heal/profile.mjs` tokenizes commands and resolves each executable atom (`refuseCommand`, `tokenizeCommand`, `segmentExecutable`). Refused: command substitution, shells (`sh -c`/`bash -c`), quoted paths to unapproved binaries, variable-built executables, unknown globals. `guard.cjs` mirrors it at runtime: approved identities only, and `exec`/`execSync`/`shell:true` text fails closed unless it IS an approved script text (`LOCAI_APPROVED_CMDS`). Offline Mode remains LocAI's contained execution/toolchain guard, not an OS sandbox.
- **§5 Snapshot durability** — pinning returns durable success; the in-memory cache is only populated after storage confirms. Failed writes stay pending (`pendingSnapshotCount`, `retryPendingSnapshots`), legacy sealing reports `storage-failed`, and the viewer says so.
- **§6 Sidebar inventory** — `resolveExpandedProvider` is the single rule for which provider row is open; a destination change never leaves a stale provider hiding the active page. Interact keeps Chat.
- **§7–§9 Build Ledger** — `src/utils/buildLedger.ts`: job state, failover policy, ceiling/total spend, per-task lease (available/leased/paused/stale/completed/blocked), attempts, receipts, files read/changed, workspace fingerprint, checkpoint summary, one `nextAction`. Checkpoints are written before each provider call, after each accepted response, after workspace mutations and check receipts, and at every pause/block/replacement.

## Checkpoint Two — resumable workers
- **§11/§12** attempt lineage; `buildResumePacket` composes objective, permissions, workspace identity, receipts, last deterministic result, failure evidence and next action — no transcript, no repo dump.
- **§13/§15** `Resume with…` uses existing eligibility (connections, catalogs, pricing, ceiling); `resumeTaskWith` adds an ATTEMPT to the same logical task with a per-task `workerOverride`.
- **§14/§20** `autoReplacement`: resumable interruptions only, same cost class or cheaper, known cost, inside the ceiling; otherwise it pauses. Spend is additive across attempts.
- **§16/§17** the same contained workspace continues; `workspaceDriftReason` blocks an unsafe resume; receipts tell the replacement what is already done.
- **§18/§19** stale leases are reclaimed on Hub load (no daemon, nothing paid starts by itself); Build Crew lives in the existing siderail with task badges and a ledger drawer.
- Fixed while testing: a 429 was classified as transport instead of `usage-limit`, and an interrupted attempt's spend was not recorded.

## Checkpoint Three — UX + release
- **§23** Ticket is a compact topbar drawer (portalled; Quick Ask untouched). **§24** New Job: Identity/Goal → Crew + Sources & context (summarised file scope) → Run setup (incl. Build Crew policy). **§25** completed jobs show Outcome + Lead Review in the siderail with a drawer. **§26/§27** role presets are edited inline in the grid with a shared icon picker (custom glyphs sanitised to plain text and reusable). **§28** paddle epitaph cleaned.

## Tests (`npm run test:v664`)
8 contract groups incl. the **golden Worker A → Worker B fixture**: real contained repo, real partial fix, real usage-limit interruption, durable resume, full profile pass, combined diff, one candidate ZIP, additive spend, one settled task, source byte-identical. Plus real-execution suites (v663 9, v6631 3) and golden chains v661/v662/v663/v6631.

## Known limits
Offline Mode is not an OS sandbox · Controlled Dependency Access is future work · Windows launcher has no repo bridge · Hub/Ticket/New Job layout needs the owner's visual smoke.

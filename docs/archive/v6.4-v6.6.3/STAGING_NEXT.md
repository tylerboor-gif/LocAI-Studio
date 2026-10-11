# Recon for the next build (topbar ticket widget + Level-3 self-healing)

## Ticket system that already exists (v6.6.0)
- `src/utils/tickets.ts` — Ticket {id,title,description,type,priority,status,surfaces,
  provider,model,projectId,evidence[],reproduction,acceptance[],source,relatedTicketIds,
  workplanId,jobId,taskIds,artifactIds,fingerprint,...}; IDB-backed store with
  `useTickets`, `upsertTicket`, `findOpenByFingerprint`, `linkTicketToJob`,
  `markTicketsReview`, `resolveTicket`.
  Types: bug|feature|improvement|ux|provider-model|maintenance. Priority p0–p3.
  **No assignee or due-date field** — the reference widget's Today / Alex M. chips need
  new optional fields (or map "assignee" to a Hub role/model).
- `src/utils/ticketResolution.ts` (artifact → ticket resolution), `workplan.ts`
  (`buildWorkplanFromTickets`), `components/WorkQueue.tsx` (page `hub-queue`),
  `components/DiagnosticsPanel.tsx`, `utils/diagnostics.ts`, `stopDiagnostics.ts`.

## Topbar
- `src/components/StudioTopBar.tsx` (150 lines): studio mark, space tabs, version →
  Release Notes. Widget anchors here; the popover must use the shared sheet/escape
  stack (`utils/hubUiHelpers.useEscape`, v6.6.2) and stay viewport-bounded.
- Reference form = title, description, type dropdown (Bug / Feature / Task), date chip,
  assignee chip, priority pill, breadcrumb (space / project), Cancel / Create.

## Self-healing — current reality (Level 2, synthetic)
- `utils/selfHealLoop.ts` `runSampleSelfHeal` applies a CANNED fix (`sampleRepo.ts`
  SAMPLE_FIX) and `containedWorkspace.runContainedChecks` does TEXT checks. Nothing executes.
- `utils/containedWorkspace.ts` + `jobWorkspace.ts`: per-job file store with path
  containment (`assertContainedPath`), `workspaceDiff`.
- Real execution plumbing lives in the local dev launcher (`scripts/dev-local.mjs`,
  768 lines): `/launcher/repo/*` bridge (read/write/apply with backup + `tsc -b` +
  rollback; roots in `.hub-roots.json`) and `scripts/job-workspace.mjs` (separate
  contained job-workspace bridge). Hub side: `hub.ts` `repoCall`, `repoCurrent`,
  `applyRepoWrite`, `repo_write` tool (queued, owner-approved), `PLAN_RUNNABLE_SCRIPTS`
  (allow-listed npm scripts for `script` checks).
- Gaps for "drop a repo in → fixed → returned":
  1. Repo ingest: no zip library in package.json (browser has no zip reader). Options:
     launcher-side unzip into a contained copy (preferred: real files for real tools),
     or add `fflate`.
  2. Real runner against the CONTAINED COPY (not the canonical repo): install/typecheck/
     test/build with allow-list, timeouts, output capture, no network by default.
  3. Hub worker read/write against the contained copy (v6.6 audit: Job Workspace
     storage exists but worker execution was not fully integrated).
  4. Diagnose → ticket → workplan → repair loop driven by real tool output; code-change
     artifact (diff) as the owner candidate; export fixed repo as zip.
- Deterministic testability here: fixture repos can be run for real in this sandbox
  (node + npm available, no network) — Level-3 gates can execute real tsc/tests.

## Preserve
- v6.6.1 artifact state machine + v6.6.2 Mission Control (`test:v662` must stay green).
- Generate scroll rules (25-v648). Release notes page `src/pages/Releases.tsx` + docs.

## v6.6.3 recon (seams)
- Interact inputs: App `useChatSession` per provider → input/setInput (xai `chat`, gpt `gpt-chat`,
  gemini, kimi, claude, deepseek/zai/alibaba via the extended table ~App.tsx:4119). Space nav:
  `runSpaceTransition(space, page)`.
- Projects: ProjectWorkspace owns `input`, `activeProjectId/ChatId`; chats in shared projectStore.
- Roundtable: sessions = ChatProject in `loadProjects('compare')`; App `exportProjectToRoundtable`
  pattern (new session + files + carried chat) then transition to `compare-projects`.
- Hub: App `hubSeed` state + `utils/hubSeed.ts` bus; HubWorkspace consumes `seed`.
- Launcher: `/launcher/repo/*` (roots, readable(), READ_EXT, SKIP_DIR) and `/launcher/workspace/*`
  (`scripts/job-workspace.mjs`, realpath containment, static RUNNABLE_SCRIPTS, npm run spawn).
  Hub has NO workspace tools (toolsForRole: BUILDER/WRITE/REPO only).

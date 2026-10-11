# LocAI v6.4.6 handoff

Baseline: exact shipped v6.4.5 archive, SHA-256 `14a4af1d2c2ba162a7c16fec3856ed82287f25989cac810ba5d1e75bbf391d76`.

The release turns the working Hub spine into a bounded Mission Control contract and adds the generic document/Deep Work substrate needed before Book Bench. The durable sources of truth are:

| Concern | Authority |
|---|---|
| Hub phase and preflight | `src/utils/hub.ts` (`deriveJobPhase`, `preflightHubJob`) |
| Task evidence/checks/artifacts | `src/utils/hub.ts`; `src/components/HubWorkspace.tsx` |
| Execution snapshot and identity | `src/utils/telemetry.ts` |
| Original/structured/Deep Work source data | `src/utils/documentSources.ts` |
| Exact Project reads and ranked source search | `src/utils/projectChat.ts`, `src/utils/projectModel.ts` |
| Original-source archive/restore | `src/utils/archiveExport.ts` |
| Shared document Preview | `src/components/PreviewPane.tsx` |
| Studio/Gallery carryover CSS | `src/styles/23-v646.css`, `src/components/StudioSidebar.tsx` |
| Focused `$0` contracts | `tests/v646-contracts.ts`, `scripts/run-v646-tests.mjs` |

Optional semantic indexing was not shipped: v1 is local deterministic lexical indexing. Creative request transports were preserved. No paid provider or browser smoke was run.

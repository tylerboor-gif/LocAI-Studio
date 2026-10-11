# LocAI Studio v6.6.4.1 — Build Crew completion + UX polish

**Checkpoints and snapshots only claim durability after a strict write succeeds. Auto failover actually resumes. New Job reads as Mission Control.**

## Durability
- **`idbPutStrict`** is the trust-boundary IndexedDB write. It rejects on unavailable DB, transaction error/abort, put/request error, thrown exceptions, and empty values. Gallery/archive still use fail-soft `idbPut`.
- Build Ledger checkpoints and artifact snapshot seals go through the strict path. A worker call that needs a pre-call checkpoint does **not** launch if the write fails; the job is marked attention-needed and retry works after storage is restored. An artifact is not sealed until the snapshot write succeeds.

## Automatic failover
- **Ask me** (default) never starts a provider call. Interrupted work exposes **Resume with…**.
- **Auto: same cost or cheaper** now really calls `runJob` after a one-shot claim when every gate passes: resumable interruption, connected candidate, Hub model/tool/write authority, known cost at or below the interrupted worker, remaining ceiling, valid workspace, no drift.
- Unknown cost, insufficient ceiling, missing tool/write capability, or drift **pauses and asks**. No silent cost or permission escalation.
- A failed launch before the attempt issues a **new** opportunity id so Auto can retry; a claimed interruption is not reused.
- Replacement eligibility uses `resolveModelContract` — not a second engine. Ollama/local failover is only offered when the role’s resource is actually `ollama`; otherwise the copy is honest.

## Workspace continuity
- Every successful `workspace_*` mutation refreshes and persists the workspace fingerprint through the strict ledger write.
- Resume compares the ledger fingerprint to the live workspace. Drift blocks; matching fingerprints resume. Worker B continues the same contained copy.

## Stale leases
- While Hub is open, a 15s timer reclaims expired leases. No background daemon, nothing paid starts by itself.

## Mission Control New Job
Hierarchy, in the central canvas only (shell / Jobs column / siderail unchanged):

> Job identity & goal → Crew → Sources & context → Run setup → Resilience / Build Crew → Ready to create

Glass cards, compact crew role chips, source-mode tabs, summarised file scope, first-class Resilience card (Ask me / Auto, durable checkpoints and same-workspace resume always on). Capabilities were not removed to match the mockup.

## Other UX
- Role preset inline editor stays inside the expanded card (`min-width: 0`, constrained controls, spans 2 columns).
- Lead Review: siderail excerpt + Open review; timeline/board are compact “Lead Review written” references. One full body, in the drawer.
- Roundtable **Send to Hub** lives in Files. Tooltip states exact bytes, sha256 provenance, no conversation text, draft does not send.
- **Restore seat defaults** is a readable pill.
- Work Queue routing is Provider / Project / Roundtable / Hub dropdown pills. Opening a menu does not send.
- Ticket body: clipboard images (and drag/drop) go through the existing attachment pipeline with thumbnails. Body stays text.

## Tests
`npm run test:v6641` — strict IDB, blocked worker on failed checkpoint, Ask-me silence, Auto → `runJob`, fingerprint + drift, additive spend, UX pins. Existing `test:v664` / `test:v663` / `test:v6631` remain.

## Out of scope (v6.6.5)
Interact redesign, persistent sibling chats, GPT image tools, global nav redesign, new providers, Git/PR automation, Test Bench UI, Controlled Dependency Access, paddle resurrection.

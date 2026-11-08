# v6.8.6.5 gate reports

Short reports per gate. `RESUME.md` links here (house rule 12).

## Gate 1 — baseline, ledger, cleanup

- **1a** [FINDINGS_LEDGER.md](FINDINGS_LEDGER.md): every card and R64 item checked against `becc331`.
- **1b** Background presence removed in one commit (`102f013`): switch, reminders, `/tai/background/*`, the background layer, the `always-on` acceptance check, the warm-brain helper. `AmbientListeningSetting` kept. One read-only route `GET /tai/retired/background-presence` drives a one-time notice; no trigger is created. Tests `tai-always-on-panel`, `tai-ambient`, `tai-rail-rehome` rewritten; claim `v685.always_on_background` retired (`RETIRED_CLAIMS`, Ty's 2026-11-07 authorization).
- **1c** `knowing-a` probe stage: `background-presence-retired` (live), `knowing-fixtures`, `knowing-responsiveness`.

## Gate 2 — one identity for every source

[SOURCE_IDENTITY.md](SOURCE_IDENTITY.md). Shared types and resumable migrations in `src/utils/knowing/`. Restore integrity B01–B04 fixed first (inspect before write, content-digest duplicates, strict counted writes, named unreadable entries, set-level completeness; exports carry `setId`). Fixtures: `v6865-source-identity.ts` (9), `v6865-restore-integrity.ts` (4).

## Gate 3 — memory, search and documents tell the truth

| Finding | Fix | Fixture |
|---|---|---|
| M01 | Compaction card binds the sha256 of the body it showed; stale or unbound compactions refused; the replaced body kept under `mem-prior:` (deleted with the entry, exported with app state) | `v6865-memory-integrity` m01 |
| M02 | `str_replace`/`insert`: per-path lock in this tab + compare-and-swap (`idbAtomicUpdate`) across tabs; a conflict is an explicit error | m02 |
| M03 | Body writes use `idbPutStrict`; "NOT saved" on failure, content unchanged; owner UI paths return the problem | m03 |
| M04 | Promotion applies model authority to the destination (accepted → proposal) | m04 |
| M05/M06 | `view` and `search` carry the manifest's freshness verdict; resolver reports `partial` (checked + uncheckable) and `unknown`, never "current" for partial | m05_m06 |
| M07 | Turn evidence attaches to the redirected destination | m07 |
| M08 | Promotion lineage normalizes legacy `sourceName`/`sourceHash` into a project-file ref | m08 |
| E01 | `emb:<id>` holds one vector per space (`backend/model/dims`); switching back reuses them; clearing one space keeps the other | `v6865-search-integrity` e01 |
| E02 | Input fingerprint per vector; stale vectors never ranked; Gallery prompt edit drops legacy vectors (date-only edits keep them) | e02 |
| E03 | Shared in-flight indexing per space/record/input; cancellation stops new batches and the query embedding; ownership checked before ranking | e03 |
| DOC01 | `parsePdf` owns and always destroys its loading task; page limit; cancellation | `v6865-document-integrity` doc01 |
| DOC02 (DOCX path) | DOCX expands only its three text parts, within actual-byte budgets; a limit is an error. ZIP import stays excluded (not enabled) | docx |
| DOC04 | Preview: a historical revision shows its own text with a label; Original says it never follows revisions | `v6865-preview-revisions` |
| DOC05/DOC06 | Deep Work index v2: locators from the original line map; one untrimmed canonical hash; v1 indexes fall back to the raw scan | doc05, doc06 |
| Shelf limits | `knowing/extractionLimits.ts`: types, per-file bytes, pages, parse time, cancellation; archives excluded | shelf_extraction |

Acceptance cases covered: parallel edit while indexing, edit after approval, backend switch, failed IndexedDB write, duplicate names and moved files, change near the end of a large file, old citation (`resolveCitation` says unavailable), restart during publication (failed build leaves the previous index untouched).

Not changed here (tracked): J05–J07 pagination, DOC03 ZIP parity (archives excluded), W03, A03.

Existing tests touching memory, embeddings, documents, previews and archives: all pass, except `gallery-radial-preview.tsx`'s frozen-baseline check, which needs git object `94815e9` that this shallow clone lacks (environment, not code).

## Gate 4 — what the model saw, and privacy that follows the data

**4a Coverage truth.**
- **R64-01** The hybrid summary packs whole turns, oldest first, under the summarizer's 20,000-character input bound and claims only those. A turn that wouldn't fit whole isn't claimed; it stays verbatim. The next summary continues from the previous one (labelled earlier notes) plus the next whole turns.
- **R64-02** Apple's catch-up returns what it supplied (`supplied`), what it cut (`partial`) and what it left out (`omitted`). Only supplied turns are marked seen; cut and omitted ones are offered again.
- **R64-03** Native compaction (Swift) carries the previous summary forward (bounded, labelled, not instructions). The old session stays until the successor exists. Compiles on macOS only: the `knowing-a` native build probe checks it.
- **R64-06 (worker)** `fit_messages` in the Qwen worker pins the summary until nothing else is left, refuses rather than slicing mandatory content, and reports `retainedIndexes`. The browser records `receipt.workerHistory`: what the model actually received.
- Fixture: `v6865-coverage-truth.ts`.

**4b "What the model saw."** `src/utils/knowing/modelSaw.ts`, one record per model call, metadata only (full payload is an owner opt-in, off). View: TAI Tuning › Diagnostics › What the model saw. J08's pinned label now follows the packer. Fixture: `v6865-model-saw.ts`.

| Surface | Record |
|---|---|
| TAI · Qwen (local) | **Itemized**: history sent and kept by the worker, summary lineage, memory ids, host read, measured tokens, request digest |
| TAI · Apple (on-device) | **Itemized**: catch-up supplied / partial / omitted, memory ids, host read; turns already inside Apple's own session are named as not re-sent |
| TAI · cloud lanes | **Itemized**: turns sent, dropped for budget, withheld by policy; off-device |
| Chat | **By kind** (broker): context items and message count; request digest |
| Projects | **Itemized**: every source full / partial / listed with hash, conversation range, LocAI Source |
| Hub steps, Roundtable seats | **By kind** (broker record, not itemized) — Ty decides at Checkpoint A |
| Legacy Compare | **Not supported** |

**4c Privacy follows the data** (replaces the v6.8.6.4 whole-conversation Mail block). `src/utils/tai/sourcePolicy.ts`:
- Mail and Reminders replies carry `restrictedSources`. A local answer made with a restricted turn in context inherits it (computed in the reducer and again at packing time). Summaries of restricted turns are never sent off the Mac.
- Every cloud lane (Private Cloud Compute included) packs `cloudSafeHistory`: restricted turns are withheld and the owner hears one line ("Mail stays on this Mac, so the cloud answer did not see it.").
- Each private source needs its own off-device permission. None is granted in this build, and there's no switch for it yet.
- TAI memory is learned only from the owner's own explicit statements, so recall carries no source content.
- Fixtures: `v6865-privacy-follows-data.ts`. `v6864-mail-containment.ts` was rewritten (privacy invariant kept: the sentinel never reaches the transport).

**4d Clear epoch (R64-05).** The telemetry client advances an epoch on clear, and a batch that fails across a clear is never re-queued. The launcher's store records `clearedAt` per table and refuses records made before it. "What the model saw" records follow the same rule.

## Gate 5 — live conversation beats background work

- **Priority layer** `src/utils/knowing/workPriority.ts`: one queue per shared worker (no app-wide queue; unrelated providers never wait for each other). Interactive work is granted first. Background still gets a turn after 4 interactive grants in a row or 4 s of waiting. A queued job leaves the queue when cancelled, and a running job receives the signal. Wait and cancel times are measured.
  - In-tab local embedder: a search query goes ahead of indexing batches. Cloud embeddings aren't queued.
  - Apple's model: an owner-facing reply goes ahead of background summaries.
- **Recall (launcher)** `scripts/tai-store/memory.mjs`:
  - waits at most 600 ms for its query embedding, then answers by keyword with `fallback: 'query-embedding-slow'` (passed to the route receipt);
  - identical concurrent queries share one embedding;
  - indexing yields between batches while a query waits (at most 2 s, so it still finishes);
  - counters in `/tai/memory/status` → `priority`.
- **Verified-action lookups** run in parallel (at most 4, order kept). The turn's abort signal reaches the memory and activity transports.
- **Background summaries** are cancelled on `close()` and never published into a new session or after Apple became unavailable.
- **No automatic paid fallback** for local contention. Paid budgets unchanged.
- **Measure, don't promise:** probe `knowing-responsiveness` (stage `knowing-a`). It measures recall p50/p95, Qwen first text p50/p95 and Qwen cancel latency, idle and while synthetic sentences are embedded continuously on LocAI Senses, plus the layer's counters. "Before" = LocAI started with `LOCAI_PRIORITY_OFF=1`; "after" = normal start. First audio and navigation responsiveness aren't measurable from the probe; Ty judges those by hand at the checkpoint.
- Fixture: `v6865-live-beats-background.ts` (deterministic ordering, bounded wait, dedupe, parallel lookups, summary never published after close).

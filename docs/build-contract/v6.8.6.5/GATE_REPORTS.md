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

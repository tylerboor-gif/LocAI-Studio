# Gate 2 — one identity for every source

Design and inventory for v6.8.6.5. Code: `src/utils/knowing/sourceIdentity.ts` (types and rules), `src/utils/knowing/migration.ts` (resumable migrations). Fixtures: `tests/storage-integrity/v6865-source-identity.ts`, `tests/storage-integrity/v6865-restore-integrity.ts`.

## Inventory (what exists at `becc331`)

| Store | Where | Identity today | Content revision | Permission today |
|---|---|---|---|---|
| App memory (Core, Shared, Project scopes) | IndexedDB `mem:/memories/…`, provenance `mem-prov:…`, meta `mem-meta` (`src/utils/memoryTool.ts`) | path | none (writer/time/command stamps only) | scope read/write rules; authority metadata |
| Memory source refs | provenance `sourceRefs`, legacy `sourceName`/`sourceHash` (`memorySourceRefs.ts`) | kind + path/name | `sourceHash` or snapshot, when recorded | none |
| TAI memory | SQLite `memories`, `vectors(memory_id, model, dim, text_hash)`, `learned` (`scripts/tai-store/memory.mjs`) | memory id | `text_hash` on vectors | consent ledger for reads; none on content |
| Gallery records + semantic vectors | IndexedDB `meta:<id>`, `emb:<id>` (`embeddings.ts`) | record id | none (backend marker only) | n/a (owner prompts) |
| Project files | `chatproj:<id>` text, `project-source:<id>` original, `project-structured:<id>`, `project-deep-work:<id>` (`documentSources.ts`) | file id | `sourceHash` (sometimes absent; DOC06) | Project scope |
| Deep Work chunks | `project-deep-work:<id>` | `<file>:chunk:<n>` | chunk hash + manifest `sourceHash` | none |
| Mail / Reminders / Calendar reads | LocAI Senses through the consent ledger (`scripts/tai-native/consent.mjs`, `senses/readers.ts`) | message/list ids (not stored) | none | per-capability consent; Mail: whole conversation local-only (`mailContainment.ts`) |
| Conversation turns, hybrid summary | session state, `summaryCache` (`hybridBrain.ts`) | turn id | none | Mail taint on turns only |
| Provider packing | `projectChat.ts`, `qwenResponder.ts`, `cloudPrompt.ts`, worker | — | — | Zero-egress, cloud prefs, Mail containment |

## The shared shape

Each store keeps its own records. Where records cross a boundary (search, packing, citation, permission checks) they map to:

- **`SourceRevision`**: stable `sourceId`, `kind`, exact `digest` (sha256 of canonical text: CRLF→LF, NFC, **not trimmed**), `parents` (`sourceId@digest`) for derived content, opaque `locationRef`, `extractorVersion`, `chunkerVersion`, `permission` (`offDevice`, `restrictions`, `policyRevision`, `reason`) and `lifecycle`.
- **`ChunkIdentity`**: source, digest, exact range (`lines`/`chars`/`page`), chunker version.
- **`VectorIdentity`**: a chunk plus a `VectorSpace` (backend, model, dims, extractor, chunker). Vectors are ranked only within one space and only for the current digest.

## Rules

1. **Legacy is honest.** A record from before this shape is `legacy-unverified`: no parents, no extractor version, no policy revision. Its digest is computed only from bytes we actually hold; if the bytes are gone, it is `unavailable` with no digest.
2. **Governance is part of identity.** `sourceKey = kind:locationRef#permissionFingerprint`. Identical bytes from Notes and from Mail, or the same Mail message under two policy revisions, are separate sources. Nothing dedupes across governance.
3. **Derived content inherits.** A summary, excerpt or answer gets the union of its parents' restrictions and is off-device only if every parent is (`inheritPermission`). Private Cloud Compute counts as off-device. This is what Gate 4c enforces at packing.
4. **Revoke/delete is immediate for retrieval.** `retrievable()` is false for revoked, deleted, purged and unavailable sources; physical cleanup can follow later.
5. **Policy change keeps content identity, changes governed identity** (`withPolicy`): caches keyed by the old governance are never reused under the new one.

## Migration path

- **Backups first.** Restore integrity (B01–B04) is fixed in this gate, before any stored shape changes:
  - inspection is read-only and the duplicate/clash decision uses the part's content digest before the first write (B01);
  - restore writes through `idbPutStrict` and counts only committed writes (B02);
  - unreadable or unsupported zip entries and short directories are named (B03);
  - completeness is judged per backup set: new exports carry a `setId`; missing parts are named; part-1-only buckets aren't reported missing from later parts (B04).
- **Migrations go through `runMigration`.** Progress is recorded per key after each committed write, so an interrupted run resumes. A completed run is a no-op. Every changed key's prior value is kept under `knowing-backup:<id>:<key>`; `rollbackMigration` restores the old store exactly (and removes keys it created). Backups go only on an explicit `discardBackups`.
- **No automatic whole-library reindex.** Gate 3's search changes are lazy: legacy vectors are read where compatible and rebuilt only when a search needs them.
- **Rollback for Ty:** a migration can be undone with `rollbackMigration(<id>)` while its backups exist. Gate 7 lists every migration id this build adds.

## Fixture outcomes (Gate 2 "done when")

| Case | Outcome | Test id |
|---|---|---|
| Repeated migration | Second run is `alreadyComplete`; nothing transformed or written twice | `v6865.g2.repeated_migration_is_a_no_op` |
| Interrupted migration | Run fails on a dead write; the next run resumes; every prior value recoverable; rollback restores the old store exactly | `v6865.g2.interrupted_migration_resumes_and_rolls_back` |
| Duplicate content, different permissions | Two sources (different `sourceKey`); a summary of both is local-only | `v6865.g2.same_bytes_different_permission_stay_separate` |
| Unavailable old source | Recorded `unavailable`, nothing created or invented | `v6865.g2.unavailable_source_is_recorded_not_invented`, `…legacy_is_unverified_and_unavailable_is_honest` |
| Policy change | Permission replaced, content digest kept, earlier decision recoverable from the backup | `v6865.g2.policy_change_migration_keeps_sources_apart`, `…policy_change_and_revoke` |
| Restore B01–B04 | See the restore test ids `v6865.g2.b01…b04` | `tests/storage-integrity/v6865-restore-integrity.ts` |

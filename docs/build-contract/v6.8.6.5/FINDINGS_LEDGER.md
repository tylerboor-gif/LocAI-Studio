# v6.8.6.5 findings ledger (Gate 1a)

Every card in `AUDIT_FINDINGS_v6_8_6_5.md`, plus the R64 items, checked against the merged v6.8.6.4 code at `becc3319db901ef10202a13df76e0d2cee115a92` (2026-11-08). Nothing is marked fixed from its title. File:line points at the code that shows the verdict.

**Status after fixes:** see [GATE_REPORTS.md](GATE_REPORTS.md); rows below record the state found at `becc331`.

**Verdicts:** **applies** (the defect is in the code as the card describes), **partly fixed** (v6.8.6.4 landed part; the residual is named), **already fixed**, **not applicable**. "Gate" is where this build handles it; "tracked" means out of scope here and carried forward.

**Missing reference:** the roadmap document `LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md` (Astra's R64-01 to R64-07 cards) was not supplied with this build. The R64 rows below are checked against the plan's one-line descriptions and the v6.8.6.4 close notes. Question for Ty in `RESUME.md`. Checkpoint A (2026-11-08): Astra's full audit register was added ([LocAI_Audit_Register_2026-11-02.html](LocAI_Audit_Register_2026-11-02.html)); it is the source of the extract and holds no R64 cards, so this note stands.

## Memory store

| ID | Verdict | Evidence (merged code) | Gate |
|---|---|---|---|
| M01 compaction approval not bound to content | **applies** | `src/utils/toolBridge.ts:113-125`: diff computed from `peekMemoryBody`, then after approval `runMemoryCommand('compact')` overwrites with no version check; `src/utils/memoryTool.ts:1576-1584` writes `proposed` unconditionally. No prior body kept (`stampWrite` records writer/time/command only, `memoryTool.ts:446`). | 3 |
| M02 concurrent edits lose updates | **applies** | `memoryTool.ts:1605-1628` (`str_replace`) and `:1640-1663` (`insert`): `readBody` then a separate `idbPut`, no compare-and-swap. | 3 |
| M03 persistence failures report success | **applies** | `src/utils/idb.ts:107-119`: `idbPut` resolves on no DB, `tx.onerror` and throw; every memory write (`memoryTool.ts:1559,1581,1628,1663`, …) then returns success. | 3 |
| M04 promotion keeps stale owner authority | **applies** | `memoryTool.ts:1476-1485`: promote appends/overwrites Core and calls `stampWrite`/`setEntryMeta` but not `applyModelAuthority`, so prior `accepted` metadata survives the changed body. | 3 |
| M05 view/search omit freshness | **applies** | `memoryTool.ts:1488-1514`: `view` returns header + body; no `entryFreshness` verdict. | 3 |
| M06 partial freshness labelled current | **applies** | `src/utils/memorySourceRefs.ts:52-70`: returns `current` when `known > 0` and none stale, even when other refs were uncheckable. | 3 |
| M07 redirected write loses turn evidence | **applies** | `memoryTool.ts:1275-1276`: `attachTurnProvenance` uses `input.path`; the redirect target is computed inside the core (`:1355-1363`) and not returned. | 3 |
| M08 promotion drops legacy name/hash | **applies** | `memoryTool.ts:1727-1732` `lineageOf` merges only `sourceRefs`; `entryFreshness` (`:1705`) shows legacy `sourceName`/`sourceHash` is a separate representation. | 3 |

## Search index

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| E01 backend switch replaces vectors | **applies** | `src/utils/embeddings.ts:218-244`: one key `emb:${id}` for both backends; only `m === backend` counts. | 3 |
| E02 edited prompt keeps stale vector | **applies** | `embeddings.ts:237`: need = missing id only, no input fingerprint. | 3 |
| E03 superseded searches keep working | **applies** | `src/pages/Gallery.tsx:615-640`: no busy guard, no ownership check between `ensureEmbeddings` and `semanticRank`; `ensureEmbeddings` takes no signal. | 3 |

## Documents

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| DOC01 PDF extraction teardown | **applies** | `src/utils/documentSources.ts:133-157`: loading task not retained, no `try/finally`, no `destroy()`. | 3 (Shelf reuses `parsePdf`) |
| DOC02 ZIP/DOCX expansion budget | **applies, not enabled** | `src/utils/archiveExport.ts:583` `readZip` has no byte/entry budget; `parseDocx` (`documentSources.ts:116`) calls it. Archives stay excluded from the Shelf; DOCX through `parseDocx` gets Shelf limits in Gate 3. | 3 (DOCX only); ZIP tracked |
| DOC03 ZIP-wrapped documents bypass handlers | **applies, not enabled** | `src/utils/projectChat.ts` ZIP branch (TextDecoder on every accepted entry). Archives excluded from the Shelf. | tracked |
| DOC04 revision selection vs preview modes | **applies** | `src/components/PreviewPane.tsx:172,225-236`: Text uses `currentText`, Rendered uses `StructuredBody` and Original the import blob regardless of `revision`. | 3 |
| DOC05 locators lose blank-line offsets | **applies** | `documentSources.ts:178-191`: `trim()` and `split(/\n{2,}/)` with `line += count + 1`. | 3 |
| DOC06 fresh index fails own hash | **applies** | `documentSources.ts:178,195` hashes trimmed text; `:290` hashes untrimmed `file.text`. | 3 |

## TAI context and recall

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| TAI06 hybrid summary claims unsent text | **partly fixed** | v6.8.6.4 made the transcript from delivered text (`hybridBrain.ts:51-52`). Residual = **R64-01**: `appleBrain.ts:138` slices to 20,000 chars while `hybridBrain.ts:266-272` records every older id as covered. | 4a |
| TAI07 trim evicts summary first | **partly fixed** | Browser: `qwenResponder.ts:169-177` keeps `assist-summary`. Residual = **R64-06**: `scripts/locai-qwen-worker.py:318-335` drops `selected[first]` (the summary) on token overflow and reports only a count. | 4a |
| TAI08 repeated Apple compaction drops summary | **applies** (native path) | v6.8.6.4 fixed the hybrid cache carry-over only. `scripts/tai-native/Senses/AppleModelModule.swift:362-368`: the summarizer sees `conv.turns.suffix(20)` with 600-char prefixes, never `conv.summary`; turns are cleared. = **R64-03**. | 4a |
| TAI09 Apple session not synchronized | **partly fixed** | Catch-up block added (`appleBrain.ts:62-92`). Residual = **R64-02**: `markAppleSeen` marks the whole history seen although `appleCatchUp` keeps at most 8 turns / 1,800 chars / 600 per line. | 4a |
| TAI10 recall waits behind indexing | **partly fixed** | `scripts/tai-store/memory.mjs:185-199` no longer awaits indexing. Residual: query embedding has no bounded wait; `withMemory.ts:31-38` enriches serially; `memory/client.ts` and `activity/client.ts` take no signal. | 5 |

## Plan, source policy and Shelf (design gaps)

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| PLAN01 policy survives derivation | **applies** | Only whole-conversation Mail containment exists (`src/utils/tai/mailContainment.ts`); summaries/recall carry no source restriction. | 4c |
| PLAN02 Shelf consent boundary | **applies** (design, no Shelf yet) | No Shelf code. | 6 |
| PLAN03 Shelf foreground contract | **applies** (design) | No priority layer around shared workers. | 5 |

## Context packing (J)

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| J05 cross-chat pagination | **applies** | `src/utils/projectModel.ts:407-412`: an over-cap message is cut and `last = i`; no within-message offset. | tracked |
| J06 oversized single line | **applies** | `projectChat.ts:681` `n = Math.max(1, n)` returns the whole first line. | tracked |
| J07 current-chat history unreachable | **applies** | `projectModel.ts:392` refuses the current chat. | tracked |
| J08 pinned manifest claims full body | **applies** | `projectModel.ts:239` "PINNED — full body included above" regardless of the 20,000/120,000 caps (`projectChat.ts:36-38`). | 4b (bonus: the "what the model saw" record must not contradict it) |

## Telemetry

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| D03 decisions survive clear/retention | **already fixed** | v6.8.6.4 Gate 4; `src/utils/tai/telemetry/client.ts:72-77` clears queued decisions; server prune/clear cover decisions (test `v6864-gate4-carry-forward.ts`). | — |
| D04 decision queue drain | **already fixed** | `telemetry/client.ts:118-125` loops until empty. | — |

## Backup and restore

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| B01 duplicate check after writes | **applies** | `src/components/ArchiveBackup.tsx:169-174`: `importArchivePart` runs before `seen.has(tag)`. | 2 (before any migration) |
| B02 counters count failed writes | **applies** | `archiveExport.ts:739-820` uses fail-soft `idbPut` and counts after it. | 2 |
| B03 ZIP entry failures vanish | **applies** | `archiveExport.ts:583-612` swallows per-entry failures. | 2 |
| B04 multipart completeness | **applies** | `archiveExport.ts:831-835` per-part absence; `ArchiveBackup.tsx` unions. | 2 |

## Probe and action receipts

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| W01 smoke records to GitHub | **already fixed (superseded)** | The v6.8.6.4 probe kit posts sanitized receipts with an outbox (`scripts/probe/`, `docs/PROBE_KIT.md`). | — |
| W03 acceptance lacks tested SHA | **applies** | `src/utils/tai/acceptance.ts`: no commit field. Probe receipts carry the SHA, which covers Mac evidence. | tracked |
| A03 action receipt persistence | **partly fixed** | Pending journal `src/utils/tai/capabilities/dispatch.ts:171-180`; persistence-failure validation still open. | tracked (required before v6.8.6.6) |

## R64 (from the plan; cards not supplied)

| ID | Verdict | Evidence | Gate |
|---|---|---|---|
| R64-01 hybrid summary claims spans it never received | **applies** | See TAI06 residual. | 4a |
| R64-02 Apple catch-up marks unsupplied spans seen | **applies** | `appleBrain.ts:72-92`. | 4a |
| R64-03 repeated native compaction drops the previous summary | **applies** | `AppleModelModule.swift:362-368`. | 4a |
| R64-04 Mail restrictions through derivation | **partly fixed** | Whole-conversation containment (`mailContainment.ts`, `senses/readers.ts`); no restriction on summaries, recall or the hybrid summary cache. | 4c |
| R64-05 clear undone by late batch | **partly fixed** | Queued decisions are dropped on clear, but `telemetry/client.ts:123` `unshift`s a failed in-flight batch back after a clear, and the turn flusher has no epoch either; the server accepts a late batch. | 4d |
| R64-06 worker trim drops summary; recall wait unbounded | **applies** | Worker: TAI07 residual. Recall: TAI10 residual. | 4a, 5 |
| R64-07 per-account Mail identity | **applies, out of scope** | Next build (v6.8.6.6). | tracked |

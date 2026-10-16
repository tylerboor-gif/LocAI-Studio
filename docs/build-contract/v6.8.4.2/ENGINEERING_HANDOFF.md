# v6.8.4.2 — engineering handoff for owner smoke

ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION PENDING / NOT OFFICIALLY RELEASED.

Implementation branch: `feat/v6.8.4.2-tai-ledger-observatory`. Exact final commit/source inventory and package checksums are in DELIVERY_RECEIPT.json after the source checkpoint. The stable historical branch `v6.8.3.2` remains at qualified parent `c856114b522517e9fb75e5ab96e066ea7be484b5` (tree `9a6908905f7991457a183034a4670bee8b6cc7e5`). Its 248/248 final qualification is preserved historical evidence, not a qualification result for this build.

## Durable checkpoints and changes

| Gate | Pushed source checkpoint | Result |
|---|---|---|
| A | b79e38f | Verified exact parent/tree, real original report/archive and source inventories; frozen owner plan and comparison screenshots |
| B | 3e3e194 | Bounded persisted Ledger queries; strict readiness waves; idempotent historical projection and linked legitimate corrections |
| C | 7a2197e | Financial Observatory in existing Spend owner/navigation, exact attribution and read-only reconciliation/trace |
| D | 01770fd | Temporary left TAI graphics; shared retention switch, retained View/Export; same growing composer/draft owner |
| E | f252fbf | Exact contextual artifact toolbar, one Chain, viewability-aware Open and unchanged mounted iframe |
| F | 35af7fc | Historical evidence inventory, reproducible source packaging and future duplicate-binary guard; no archive migration |
| G | See delivery receipt | Version 6.8.4.2, permanent registration, final targeted/build/browser receipts and candidate packaging |

Source owners: `src/utils/{idb,ledgerHistory,ledger,telemetry,hub,providerFinance}.ts`; `src/components/{FinancialObservatory,HubGlobalLedger,HubSpendDiagnostics,ProviderFinance,RequestTracePanel}.tsx`; `src/components/tai/TaiCompanion.tsx`, `TaiTranscriptHistory.tsx`, `LabComposer.tsx`; `HubWorkspace.tsx`, `ArtifactViewer.tsx`; scoped styles 63–65. Current version/manifest/release notes and suite declarations are updated. No dependency versions were changed; lockfile changes only the application version. Full diff is the baseline-to-source Git comparison.

## Source-supported RCA / authority preservation

- The old hot Ledger tail was the analytical boundary and depended on key ordering. Historical query now reads all persisted rows consistently in bounded batches, retaining only bounded page candidates and aggregate dimensions. Paging uses a documented live timestamp/id/storage-key boundary; it is not an immutable cross-page snapshot. Late corrections may change amounts between pages. Unknown coverage and unreadable rows are explicit.
- Replaying old wallet requests could re-emit executions after hot-tail eviction and wake unchanged Hub jobs. Durable exact-receipt comparison now suppresses no-op writes/emissions; legitimate corrections preserve previous bytes and causal revision links. Strict hydration finishes before jobs become ready. No admission, Governor, price or monetary enforcement rule changed.
- Spend previously exposed hot-window arithmetic without the complete historical scope. Observatory uses a single scoped query for chart/table/model summaries, actual provider tints, exact request identities and explicit derived/actual/Unknown distinctions. Provider-console actual remains separate. Free/zero executions may be telemetry-only. Signed-credit histories retain exact amounts and show unsupported share charts as unavailable. Model-less/grouped token units are unavailable, not a fabricated comparable total; the final source audit added a focused assertion for that case.
- Graphics controls had a competing location in the right session rail; the same controls/state now render once on the left. No neural renderer, shader, mini sizing or lifecycle changes. Retention/export use existing persistence and format engines. Composer activation and draft callbacks remain the same; typing/focusing does not send or connect.
- Result-card actions were duplicated in the open ArtifactViewer header and job toolbar. Toolbar context now identifies an exact artifact/revision; card metadata and all acceptance/evidence reasons remain. Revision/open permissions, genuine bytes, historical exceptions and real callbacks are retained. All stage tabs keep the existing iframe mounted.
- Heavy evidence remains tracked and unchanged. Packaging excludes only selected unreferenced binary qualification material from the lean distribution. It is not deletion, relocation or a qualified release package. Full tracked source, separate evidence and complete Git history allow restoration.

## Verification and evidence

Only focused changed-function development checks ran: 20 distinct files have successful uncached receipts, including new history/projection, hydration, Observatory, packaging and handoff tests; existing economics, Gemini R3 start-freeze, Ledger presentation, composer/retention, artifact and claim-integrity checks. TARGETED_PASS_INDEX.json records source-specific paths; original development failures/interruption and corrected runs remain alongside them. Counts must not be added together as a full qualification result. No 17-suite grid was run.

Version check PASS; project typecheck PASS; production build PASS (existing dynamic-import chunk warnings are nonblocking). Build output is not qualification evidence. Final browser receipt and precise build exits are recorded at delivery. Browser screenshots cover 1920×1080, 1440×900 light/dark and 1000px pinned layout, plus long Gemini Free/Paid profile text, voice popup Escape, slash composer and unpinned rail. Browser contexts are disposable with external/provider routes blocked; retained Tesseract and Ledger fixtures are synthetic presentation evidence, not owner financial records or live provider acceptance.

The same 30-job / 6,000-request Node fixture measured the final batched cold hydrate+flush at 4,393.10 ms versus qualified R3 6,167.84 ms; max RSS 254,508 versus 276,844 KiB. Known job sum remains 6 USD, 6,000 Ledger and 6,000 telemetry records remain, historical execution re-emissions 2,000→0 and ten no-op job emissions 10→0. These are single deterministic fake-IDB samples, not an owner-Mac speed guarantee. Additional browser route/RAF samples are descriptive only.

Raw consoles, assertion packets, browser scripts/images, per-file logs, timing and checksums: separate `LocAI-v6.8.4.2-engineering` evidence directory/package. Each gate contains compact committed receipt references. The qualified parent's complete external final receipt/archive and original failed qualification remain at their original locations; Gate A binds their exact hashes.

## Remaining authority and limitations

Owner visual acceptance is pending. The two previously accepted UI deferments (TAI rail horizontal scrolling and artifact action placement/duplicates) are addressed by this engineering candidate but require fresh owner review; their historical acceptance records are unchanged. Qwen + native Apple deliberate-barge-in remains OWNER-LIVE ACCEPTANCE PENDING. Preserve elevated-volatility mini stutter and historical voice-discovery, Black point and microphone-feedback observations; none are claimed newly fixed or owner-passed. The real-Mac Gemini animation PASS is preserved, not rerun by Sol.

No new provider entitlement/live claim, paid call, production browser-data access, archive migration, stable merge, issue closure, release tag or v6.8.4.3 work occurred. F2/F3 migration remains NOT AUTHORIZED. Luna must independently qualify the owner-accepted frozen commit only after separate owner authorization, with all existing 17 suites blocking and reports outside the checkout.

## Mac owner smoke — no new paid execution required

Use a separate clone/directory, preserving existing app data and Git workspaces:

```bash
git clone --branch feat/v6.8.4.2-tai-ledger-observatory https://github.com/tylerboor-gif/LocAI-Studio.git LocAI-v6842-smoke
cd LocAI-v6842-smoke
git rev-parse HEAD
npm ci
npm run dev
```

Compare HEAD to the delivery SHA before starting. Use the normal local launcher if that is your established Mac workflow; no credential replacement or data-clearing step is required. Do not run the release grid or create paid sessions during a presentation-only review.

1. Global Ledger: compare 7/30/90/all dates, provider/surface filters, model rows and receipt IDs with retained history; reopen and check older-than-4k records.
2. Check Unknown versus known contribution and provider-console actual; charts/filters never invent invoice, forecast or savings. Inspect an original retained trace.
3. Enter Hub cold, leave/re-enter, and check responsiveness without creating or running a job.
4. TAI: change left graphics controls, minimize/restore and inspect values; keep accepted neural/mini behavior. Check Black point and elevated-volatility behavior as observations only.
5. Type an unsent multiline draft, open slash menu, minimize/restore, and verify no automatic send/connection.
6. Check right rail pinned/unpinned and Free/Paid profile terms at narrow widths; voice selection remains the existing contract. No paid Start is needed.
7. Retained transcript: View the intended record, choose Export explicitly, confirm Markdown/JSON identity and retention switch behavior without deleting history.
8. Retained artifact: one toolbar context/Chain, no Open while stage is open, real inspectors/revision sheet; switch Artifact/WBS/Timeline/Log and close/reopen. Historical verification exceptions must stay unchanged.

Stop for owner review; independent qualification and baseline integration are not authorized in this engineering task.

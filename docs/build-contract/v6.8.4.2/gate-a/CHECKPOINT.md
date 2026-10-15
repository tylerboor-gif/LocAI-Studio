# v6.8.4.2 Gate A — verified implementation baseline

Owner execution authorization is the current request; the attachment's pre-authorization banner remains preserved verbatim in the frozen build contract. Qualified source `c856114b522517e9fb75e5ab96e066ea7be484b5`, Git tree `9a6908905f7991457a183034a4670bee8b6cc7e5`. Both authenticated remote refs (`v6.8.3.2`, `fix/v6.8.4.1-r3-qualification-recovery`) read back at that SHA. Implementation branch `feat/v6.8.4.2-tai-ledger-observatory` starts there; stable is untouched.

Luna's actual final report, complete 248/248 receipt, 248 logs, checksum manifest and full archive are present and checksum-verified. Their hashes and exact paths are recorded in `BASELINE_BINDING.json`. The attached handoff's missing receipt fields are resolved from real bytes, not its summary screenshot. The original report and summary are copied here for durable source binding; all originals remain in place.

The full 7,460-file inventory is re-derived now from the fixed qualified commit (not claimed to be a historical Luna-emitted artifact). Its whole-working-tree hash is exactly Luna's `07e768170425c33b32156798b80427d01e3c2b68709d457943a0fb3f6d607b1d`. The 733-file runtime/build inventory and dependency lockfile hash are recorded. No source-audit delta exists relative to the attached plan's exact source.

Zero-application-edit browser comparisons live in `/workspace/artifacts/LocAI-v6.8.4.2-engineering/gate-a/browser/`: Ledger and TAI at 1920×1080 and 1440×900, light/dark, plus retained artifact presentation. Browser fixtures use a disposable context, synthetic records and retained fixture bytes, with provider endpoints blocked; they do not access owner IndexedDB or run a Hub job. Raw browser scripts/logs distinguish harness errors from application findings. Provider colors and layout references were visually inspected; their navigation and illustrative finance are excluded from implementation.

## Bounded file/claim map

| Gate | Intended source seams | Required invariant |
|---|---|---|
| B | `idb.ts`, `ledger.ts`, new history/read-model helper; `hub.ts`, `telemetry.ts`, `buildLedger.ts` only where needed | Read-only bounded historical query, chronological paging, no-op receipt/telemetry projection, legitimate late confidence retained; no price, wallet authority or destructive migration changes |
| C | `HubGlobalLedger.tsx`, new Observatory selectors/components, existing Ledger evidence/reconciliation and scoped styles | Every number/graph/table derives from scoped persisted evidence; Unknown is separate; actuals remain independently scoped; incumbent four views remain |
| D | `TaiCompanion.tsx`, `TaiTranscriptHistory.tsx`, `LabComposer.tsx`, existing TAI rail/style owners | One graphics state/control owner, explicit consent unchanged, accessible retention + separate view/export, one unsent composer draft |
| E | `HubWorkspace.tsx`, contextual result-card/action owners | One contextually valid Open/Chain owner; retain exact artifact revision, exceptions and iframe lifecycle |
| F | Packaging/evidence scripts and small manifests | Inventory only, no archival destination authorized, no historical evidence removal/untracking; reproducible lean delivery plus separate evidence |
| G | Version authorities, permanent claim/suite registration, existing build-state/release/resume records | Version 6.8.4.2; engineering checks distinct from later owner smoke/Luna grid; candidate only |

No migration destination is approved. Gate F therefore proceeds with `ARCHIVE MIGRATION NOT AUTHORIZED — PACKAGING HYGIENE COMPLETE` unless the owner later explicitly authorizes storage and restoration. This does not block the design work. No historical qualification data will be relocated or deleted.

Preserve R3 Gemini smoothness/cross-wallet filtering, mini stabilization and docking, all original qualification outcomes, Hub exceptions and tier-specific consent. Native Apple deliberate-barge-in is still owner-live pending. The two accepted UI deferments (artifact action duplication and rail lateral scrolling) are the bounded UI implementation targets, not prior PASS claims.

Next: Gate B source contracts and provider-free before/after measurements. No 17-suite grid is authorized for the builder.

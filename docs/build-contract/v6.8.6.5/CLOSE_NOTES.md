# v6.8.6.5 Knowing II — close notes (Gate 7, for Owner Checkpoint B)

**IN DEVELOPMENT · NOT RELEASED · NOT FULLY QUALIFIED.** Branch `claude/brave-allen-ypz9mu` from `main` `becc3319db901ef10202a13df76e0d2cee115a92`. The candidate SHA is the head of the branch with the commit that adds this file; `RESUME.md` names it once pushed.

Reports per gate: [GATE_REPORTS.md](GATE_REPORTS.md). Findings: [FINDINGS_LEDGER.md](FINDINGS_LEDGER.md). Source identity: [SOURCE_IDENTITY.md](SOURCE_IDENTITY.md). Astra's cards: [extract](AUDIT_FINDINGS_v6_8_6_5.md) and [full register](LocAI_Audit_Register_2026-11-02.html).

## "What the model saw" coverage matrix

| Surface | Record | Linked to |
|---|---|---|
| TAI · Qwen (local) | **Itemized**: history sent and kept by the worker, summary lineage, memory ids, host read, Shelf passages, measured tokens, request digest | TAI turn id (no provider receipt on this transport) |
| TAI · Apple (on-device) | **Itemized**: catch-up supplied / partial / omitted, memory ids, host read, Shelf passages | TAI turn id |
| TAI · cloud lanes | **Itemized**: turns sent, dropped for budget, withheld by policy; off-device | TAI turn id |
| Chat | **By kind** (broker): context items, message count, request digest | Trace row + economic request → the turn's usage receipt and its Ledger row |
| Projects | **Itemized**: every source full / partial / listed with hash, conversation range, LocAI Source | Same |
| Hub steps, Roundtable seats | **By kind** (broker, not itemized). Ty's decision at Checkpoint A: kept for this build | Same |
| Legacy Compare | **Not supported** | — |

Request sent (the record), provider outcome (trace status) and settled billing (receipt confidence) are three separate facts, each from its own record.

## Stored data this build adds or reshapes

No migration rewrote existing data in this build: `runMigration` exists (Gate 2) but no production migration calls it. Shapes change lazily or by adding keys:

| Store | Change | Older code (v6.8.6.4) reading it |
|---|---|---|
| Gallery search vectors `emb:<id>` | One vector per space (`{ s: { "<backend/model/dims>": { v, h } } }`), written when a search needs one (E01–E02) | **Can't read the new shape**: it treats the vector as missing and embeds again on demand. With the OpenAI backend that re-embed is a paid call. Local backend: $0 |
| Deep Work index `project-deep-work:<id>` | Version 2 (line map, untrimmed hash); v1 is never navigated and is rebuilt locally | May use a v2 index without the v1 checks; local and deterministic |
| App memory | `mem-prior:<path>` keeps the replaced body after a compaction (M01) | Ignored |
| "What the model saw" | `model-saw:*`, at most 500, metadata only (full text only if Ty turns it on) | Ignored |
| Usage receipts | Additive `economicRequestIds` on aggregated receipts | Ignored |
| Shelf | `shelf-src:`, `shelf-text:`, `shelf-idx:`, `shelf-job:`, `shelf-answer:`, `shelf-revoked` in IndexedDB; `.locai/tai/shelf/shelf.json` (mode 600) on the launcher | Ignored. Not in backups (derived; rebuilt from the files) |
| Telemetry store | `clearedAt` per table (R64-05) | Ignored |

## Rollback

- **To undo the whole build:** check out `main` (`becc331`) and restart LocAI. Nothing has to be converted back.
  - The only cost: Gallery vectors written by this build are re-embedded when searched. Switch Gallery search to the local backend before rolling back to keep that at $0.
- **To undo a Shelf folder:** Remove it in What TAI can do › Shelf. It's out of retrieval at once, then its index is deleted, and the launcher refuses the folder from then on.
- **To clear the Shelf entirely:** remove each folder, then delete `.locai/tai/shelf/`.
- **Migrations:** none ran. A later migration made with `runMigration` keeps every prior value under `knowing-backup:<id>:<key>`, and `rollbackMigration(<id>)` restores it exactly.

## Exceptions and follow-ups (carried, not fixed here)

- **Shelf search is by words.** Meaning search is v6.8.6.6, using the launcher's Apple NL embedder (no downloads) (Ty, close).
- **Hub and Roundtable records stay by kind** (Ty, Checkpoint A).
- **Roadmap document:** now in this folder ([LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md](LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md)). R64 rows were checked against the one-line descriptions; Astra's cards may differ in detail.
- **R64-03** Swift compaction carry-forward compiles on macOS only. `knowing-a` built it on Ty's Mac (`native-apps-build` PASS on `3efa1d0`).
- **Responsiveness:** the `knowing-a` load was light (no index yields), so it shows no contention either way. Qwen first text and cancel weren't sampled.
- **Network-volume detection** relies on `statfs` types (Linux values). On macOS an unrecognized network volume is treated like an external drive. The missing-drive rule and use-time checks still apply.
- **Not in this build (plan):** DOC02/DOC03 archives (not enabled), J05–J07 pagination, W03, A03 durable action receipts (needed before v6.8.6.6 adds consequential actions), financial reliability work (H03, H07–H09, R01), R64-07 per-account Mail identity, Contacts.
- **From v6.8.6.4:**
  - #88 Mac banners fail; the echo route isn't shipped.
  - Held: #102 (2 vision tests), `v6863-voice`, `v6863-corrective-startup`.
  - Gmail isn't in the Mail app yet.
  - The `probe:verify` API path needs a read token (the CI verifier works).

## Tests

- **Quick lane** at the candidate: see `RESUME.md` (escalated E1, E2, E3, E4 and deleted code, as at Checkpoint A).
- **Expected environment failures in the build container:**
  - `gallery-radial-preview.tsx` needs git object `94815e9`, which a shallow clone lacks.
  - Swift simulations report NOT RUN without `swiftc`.
- **The one milestone run** (Ty triggers it on the candidate SHA) answers every escalation.

## Owner answers at close (2026-11-08)

1. **Shelf meaning search:** v6.8.6.6, using the launcher's Apple NL embedder (no downloads).
2. **Speed budget:** v6.8.6.6 adds a heavier background load to the probe first. No budget is set from this build's numbers.
3. **Roadmap document:** attached and added to this folder.
4. **Rollback cost:** understood. Switch Gallery search to the local backend before any rollback.

## Added at close: "Keep TAI ready while LocAI is open"

- Setting in TAI Voice, on by default. Off behaves as v6.8.6.4 did.
- `src/utils/tai/keepReady.ts` only schedules; the work is the existing readiness coordinator (`taiReadiness.ts`, `prepare`): Pocket with the selected voice, Apple's model (`appleModel prewarm`), Qwen and the native helpers, staggered 1.5 s, starting 3 s after LocAI opens. A minute-by-minute watch re-prepares only when a part is no longer ready (backing off while something stays unavailable); a mode or voice change prepares the new option. Local options only, never during a live session, never the microphone, a session, a consent or a cloud service.
- The Pocket idle-unload timer pauses through `keepWarm` (`/tai/pocket/settings`, also sent with each spoken sentence). The retired Qwen3-TTS timer is untouched.
- Check Readiness now reports Pocket voices as they are; a manual check only reads Pocket's state.
- Probe `knowing-ready` is in `knowing-b` right after the launcher check. Start LocAI fresh and open it first; it speaks one word aloud ([PROBE_KIT.md](../../PROBE_KIT.md)).
- App version 6.8.6.5. The Background presence notice names "What TAI can do › Automations" and shows once in every browser.

## Post-Gate-7 owner closeout and full-grid RCA (2026-11-08)

The Gate 7 instructions above were written before owner Checkpoint B. The owner has now reported the live Shelf smoke accepted; the targeted `knowing-ready-only` Mac probe on `fadbdd9` passed 3/0/0, while a real Pocket reply still fell back to Apple and is deferred to v6.8.6.6. The [one uncached 403-file milestone run](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42538010171) completed at source `fadbdd9a470d91033e6557c0818a160a9875f92b`: **397 PASS / 6 FAIL**, with 2 held vision failures and 4 blocking tests; its verifier returned **FAILED**, not a qualification pass. See [OWNER_EXCEPTION_RCA_2026-11-08.md](OWNER_EXCEPTION_RCA_2026-11-08.md) for per-test evidence, outstanding consent timing uncertainty, source identity, immutable artifact links, owner decision boundary and .6 obligations. PR closeout changes the visible release notes and handoff docs, not application authority logic. **Development baseline review only; NOT RELEASED, NOT FULLY QUALIFIED; merge pending explicit owner decision.**

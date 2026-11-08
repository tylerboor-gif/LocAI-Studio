# v6.8.6.5 Knowing II — resume pointer

**IN DEVELOPMENT · NOT RELEASED · NOT FULLY QUALIFIED.** Branch `claude/brave-allen-ypz9mu`, based on the merged v6.8.6.4 development baseline (`main` at `becc3319db901ef10202a13df76e0d2cee115a92`, second evidence archive included). Plan and references: [build folder](docs/build-contract/v6.8.6.5/). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md); test budget: [TESTING](docs/TESTING.md).

## Status

| Gate | State |
|---|---|
| 1a Findings ledger | **Done** — [FINDINGS_LEDGER.md](docs/build-contract/v6.8.6.5/FINDINGS_LEDGER.md) |
| 1b Remove Background presence | **Done** (`102f013`, one commit) |
| 1c `knowing-a` probe skeleton | **Done** (`41cd14e`) |
| 2 Source identity + restore integrity | **Done** — [SOURCE_IDENTITY.md](docs/build-contract/v6.8.6.5/SOURCE_IDENTITY.md); B01–B04 fixed; fixtures pass |
| 3 Memory, search, documents | **Done** — [gate reports](docs/build-contract/v6.8.6.5/GATE_REPORTS.md) |
| 4 What the model saw, privacy | **Done** — coverage matrix below |
| 5, Owner Checkpoint A | Not started |

## Next steps

1. Gate 5, then stop at **Owner Checkpoint A** (`knowing-a`).

## "What the model saw" coverage matrix

| Surface | Record |
|---|---|
| TAI (Qwen local, Apple on-device, cloud lanes) | Itemized |
| Chat | By kind (broker): context items, message count, digest |
| Projects | Itemized: every source full / partial / listed with hash |
| Hub steps, Roundtable seats | By kind only (not itemized) — **Ty decides at Checkpoint A** |
| Legacy Compare | Not supported |

## Escalations (for the one end-of-build milestone run; not acted on)

- Gate 1b quick lane: **E1** (`suites.ts`), **deleted code** (`scripts/tai-native/background.mjs`, `src/utils/tai/ambient/background.ts`), **E4** (selection over 240 s; 28 deferred). Every selected test passed except 8 Swift simulations that report NOT RUN without `swiftc` here (expected in this container).
- Gate 2 quick lane: same escalations plus E2 (`ArchiveBackup.tsx`); `DEVELOPMENT_RELEASE` is now `6.8.6.5` (new manifest). Non-Swift tests all pass.
- Gate 3: E2/E3 on memory, embeddings, documents, archive; the 6.8.6.5 manifest grows per gate (E1 via `suites.ts`).
- `check-current-authority.py` (run by the milestone workflow) failed `ENTRYPOINT_SCOPE` on `main`'s RESUME; fixed here by wording only.

## Questions for Ty

1. **Roadmap document missing.** `LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md` (Astra's R64-01 to R64-07 cards) wasn't supplied. The ledger checks R64 items against the plan's one-line descriptions. Please add it to the build folder if the cards differ.
2. **Notice wording.** The plan says "What TAI can do › Triggers"; the app's tab is labelled **Automations**. The notice says "What TAI can do › Automations" so it points at something real.
3. **Background presence notice** shows from this browser's saved switch state (Test Lab never reads the launcher on render). If it was switched on in another browser, no notice appears there; the `knowing-a` probe reports the launcher's saved state.
4. **Mail replaced, not kept beside:** per the plan, Gate 4c replaced the whole-conversation Mail block with turn-level restrictions. Cloud lanes now run in a Mail conversation, without the Mail turns or anything TAI said from them, and say so in one line. Private sources have no cloud switch yet (all stay local).
5. **`foundations-c`:** last receipt on record is VALID 10 PASS / 2 FAIL on `4134d9a` (echo route not shipped, #88 banner). Nothing newer found.

## Carried exceptions (from v6.8.6.4)

#88 Mac banners fail · echo route not shipped · held: #102 (2 vision tests), `v6863-voice`, `v6863-corrective-startup` (v6.8.6.6 Qwen cleanup) · Gmail not in the Mail app yet · `probe:verify` API path needs a read token (CI verifier works) · v6.8.6.4 Mail containment stays until Gate 4c passes. Details: [v6.8.6.4 close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md).

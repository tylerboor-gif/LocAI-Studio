# LocAI v6.8.5 changelog — TAI native nervous system

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

Version 6.8.5 is built on qualified v6.8.4.3 (`main` at `de3a459`). Entries are added per milestone; `docs/build-contract/v6.8.5/HANDOFF.md` holds the detail and test results.

## M0 — Gate D and owner decisions

- Gate D remote-verified lane: already present on `main` (commit `bd8cd93` is the owner's patch byte-for-byte). Added `tests/work-queue/gate-d4-adversarial.ts`, one named check for each of the twelve D4 cases; all fail closed. The live publisher (D5) stays off.
- Version set to 6.8.5; release manifest registers the new focused test.
- Owner decisions for v6.8.5 recorded in the constitution's §7 register; §1 checkpoint refreshed.

## M1 — Native spine

- Two background Mac apps of TAI's own: **LocAI Voice** (speech, migrated from the v6.8.3 helper) and **LocAI Senses** (future senses; answers capabilities). Built with `swiftc` by `scripts/tai-native/build.sh`, signed with `LocAI Local Code Signing` when present.
- Broker protocol v1 over a private Unix socket with per-launch tokens, version check, 1 MiB frames, deadlines, cancel and a receipt for every call (`docs/architecture/TAI_BROKER_PROTOCOL.md`). The launcher supervises both apps with a heartbeat and restarts with backoff.
- On the Mac, Test Lab speech now runs through LocAI Voice, so the microphone permission belongs to TAI instead of Terminal. The old helper stays available with `LOCAI_TAI_VOICE_PATH=legacy` until Mac loop A passes.
- Test Lab gains a **TAI native** rail section: main-thread stall monitor (badge over 250 ms with the responsible script), native app status and receipts, and the Acceptance panel with Mac loop A checks and an exportable report.
- `npm run tai:native-check` builds, launches and checks both apps and writes `.locai/native/report.json` for the owner to upload.

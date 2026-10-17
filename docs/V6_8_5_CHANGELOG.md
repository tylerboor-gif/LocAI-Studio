# LocAI v6.8.5 changelog — TAI native nervous system

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

Version 6.8.5 is built on qualified v6.8.4.3 (`main` at `de3a459`). Entries are added per milestone; `docs/build-contract/v6.8.5/HANDOFF.md` holds the detail and test results.

## M0 — Gate D and owner decisions

- Gate D remote-verified lane: already present on `main` (commit `bd8cd93` is the owner's patch byte-for-byte). Added `tests/work-queue/gate-d4-adversarial.ts`, one named check for each of the twelve D4 cases; all fail closed. The live publisher (D5) stays off.
- Version set to 6.8.5; release manifest registers the new focused test.
- Owner decisions for v6.8.5 recorded in the constitution's §7 register; §1 checkpoint refreshed.

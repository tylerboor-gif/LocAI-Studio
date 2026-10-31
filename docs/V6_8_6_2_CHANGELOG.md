# LocAI 6.8.6.2 — Capability Contract, Verification, Activity Ledger & Batch Model Integration

**Development candidate, not released. Built on the owner-accepted v6.8.6.1 development baseline (with exceptions). Independent qualification has not run.**

## In plain English

- **Batch model integration (Track I, done).** In New Models you can tick several discovered models and press **Learn & Integrate selected**. Each model still gets its own qualification packet and its own $1 Hub job, but one approval card covers the batch (it shows the batch total), the jobs run side by side (3 at a time by default), and a failing job never blocks the others. When they finish, one combined `INTEGRATION_BATCH_PLAN.md` lists every qualified model, a cross-model checklist and an Excluded section, and can be sent to Self-Build. Nothing is applied automatically.
- **Track M (in progress).** Every TAI capability under one contract and one governed dispatcher, shortcut tool cards, read-only tool calling for Apple's on-device model, checks after an action that decide whether it really happened, verified-outcome memories, the TAI Activity Ledger, and a persona that describes what LocAI can really do. This section is completed at Gate H.

## Status

- Owner-Mac smoke (Gate S) pending. The four v6.8.6.1 owner-Mac items stay pending.
- No spending capability exists in this build.

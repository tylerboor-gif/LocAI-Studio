# LocAI 6.8.6.2 — Capability Contract, Verification, Activity Ledger & Batch Model Integration

**Development candidate, NOT QUALIFIED / NOT RELEASED.** Built on the owner-accepted v6.8.6.1 development baseline (with exceptions). Owner-Mac smoke (Gate S): five rounds done and **accepted by the owner**; the temporary smoke panel is removed (Gate H). **Independent qualification has not started.** One known issue is open and deferred (see below).

## In plain English

- **Batch model integration (Track I).** In New Models you can tick several discovered models and press **Learn & Integrate selected**.
  - Each model still gets its own qualification packet and its own $1 Hub job, but one approval card covers the batch and shows the batch total.
  - Jobs run side by side (3 at a time by default), and a failing job never blocks the others.
  - One combined `INTEGRATION_BATCH_PLAN.md` lists the qualified models, a cross-model checklist and an Excluded section, and can go to Self-Build. Nothing is applied automatically.
- **One rulebook for everything TAI can do.** Every capability says what it does to the world (looks up, creates, sends, deletes, spends), where data goes, what it costs, how it is approved and how it is proven. It all runs through one governed dispatcher:
  - Reads run without prompts once you allowed them.
  - Creating follows your Ask-first / Run-freely choice.
  - Sending and deleting ask every time.
  - Nothing can spend money.
- **Your switches.** TAI Tuning → **What TAI can do** shows every capability with its switch, readiness and approval. **Let TAI decide** turns TAI's own look-ups on or off.
- **Shortcut tool cards.** When you approve a shortcut, three questions (what it takes in, gives back, does to the world) decide how it may run. A shortcut without a card asks every time.
- **Apple's on-device model can look things up itself**: your calendar for any days up to 90 days ahead, files by name in folders you chose, and LocAI Projects. Read-only, through LocAI, never able to act. A calendar answer is shown only after the read succeeded and only if its dates match what was read.
- **Checks after actions.** After TAI creates, saves or deletes something, LocAI checks independently whether it really happened: Notes through your "TAI Read Note" shortcut, calendar events through a calendar read, minutes through a Project read-back.
  - The turn shows Checking… → Verified, Unverified, Failed or Needs a look. TAI says one extra line only when something could not be confirmed.
  - The same request twice asks "Do it again?" instead of acting twice. An event you or TAI already deleted no longer blocks a new one.
- **Verified memories.** Outcomes LocAI verified become memories only the verifier can write; you can see and delete them. TAI reads them as LocAI's own action records: asked "did you save it?", the verified record decides, and a second copy you declined does not undo the first. Deleting an event TAI created removes its memory too. Memories are treated as the past, never as what is on your calendar or in Notes now.
- **TAI Activity** (TAI Tuning → TAI Activity): what TAI did, where, when, how and why, its proof, and undo where possible. It links to the Global Ledger but never copies amounts. JSON/CSV export; retention is yours to choose.
- **A truthful persona.** TAI describes what LocAI can really do right now. Anything switched off or not set up is named as not available, and the safety boundaries are unchanged (said once, last).
- **Honest calendar behavior.** Every turn carries your real date, time and time zone. Only events on the days you asked about are reported. With calendar reading off, LocAI itself says it can't check your calendar; no model guesses.

## Owner decisions recorded at Gate H

| Decision | Meaning |
|---|---|
| No TAI allowance | TAI gets no spending money of its own. Purchases come later, with your own payment methods and an approval per purchase. Nothing in 6.8.6.2 can spend. |
| Activity Ledger ≠ Global Ledger | The TAI Activity Ledger records actions; the Global Ledger records money. Activity links to ledger receipts and never copies amounts. |
| Verification decides outcomes | Whether an action happened is decided by an independent check, never by the action's own reply or a model. |
| Verified memories are verifier-written | Only the verifier writes `tai-verified` memories, and the memory store enforces it; models cannot. |
| Effect-class policy | Looks up: no prompt once allowed. Creates: your choice. Sends and deletes: always ask. Spends: refused. Unknown: treated as sends. An approval can only tighten a policy. |
| Capability-registry placement | One contract (TaiCapability, additive to CapabilityContract v1) resolved from code declarations, native manifests, the consent ledger and your existing approval stores. No second registry, and model facts are referenced, never copied. |
| Calendar consent stays temporary in 6.8.6.2 | Persistent, local-only calendar authorization after explicit opt-in (revocable) is your recorded preference for a separately scoped change (OWNER-PREF-01). |

## Status and follow-ups

- **Owner-Mac:**
  - Rounds 1–5 (`9650647`, `8941602`, `f31b105`, `9fea995`, `b519079`) are recorded in `build-contract/v6.8.6.2/PROGRESS.md`; Round 5's JSON is committed at `build-contract/v6.8.6.2/smoke/round-5-b519079.json`.
  - The day-use acceptance is in [OWNER_MAC_SMOKE.md](build-contract/v6.8.6.2/OWNER_MAC_SMOKE.md) (not required for qualification to start).
- **Qualification:** NOT STARTED. Runbook: [QUALIFIER_RUNBOOK.md](build-contract/v6.8.6.2/QUALIFIER_RUNBOOK.md); checkout identity: [HANDOFF.md](build-contract/v6.8.6.2/HANDOFF.md).
- **Known issue, deferred by the owner (KNOWN-DATE-01):** the owner observed a one-day relative-date error in TAI's calendar answers. It is open, not resolved, and no production date handling changed at closeout.
- **Follow-ups, not in this build:**
  - slow turns (55–70 s) and separate speaking-cadence and response-length controls (PERF-02);
  - main-thread stall attribution data (PERF-01);
  - persistent calendar authorization (OWNER-PREF-01).
- **Carried:** the four v6.8.6.1 owner-Mac items stay pending; issues #53, #56 and #26 are unchanged.

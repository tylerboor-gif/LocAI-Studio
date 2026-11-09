# v6.8.6.6 Ready to Act — gate reports

Plan: [LocAI_v6_8_6_6_READY_TO_ACT_BUILD_PLAN_2026-11-09.md](LocAI_v6_8_6_6_READY_TO_ACT_BUILD_PLAN_2026-11-09.md). Base: `main` `43e88925768c43ef7c37bbc89512d259e109144e`. Branch `claude/ecstatic-noether-xbuqcm`.

## Owner addition — the desk look (`c6a24cad`)

Ty added, with the plan: "TAI, look at my desk" / "What's on my desk?" as a voice trigger and response, visually related to "what's on my screen" but distinct.

- **Trigger.** `deskLookRequest` / `lookRequest`: "look at my desk", "what's on my desk", "check my desk", "can you look at my desk and find my keys", with or without "TAI"/"hey TAI". "What's on my desktop" is a **screen** look. Quoted words never trigger it.
- **Source.** Desk View (iPhone) first; otherwise the **desk camera** Ty chooses in TAI Tuning › Diagnostics › Preferred look sources (new row, shared `Select`). Neither: TAI says so and captures nothing. A chosen desk camera that is disconnected is never silently replaced.
- **Response.** A desk-specific instruction to local Qwen (what is on the desk surface and where; legible text only; answer the specific question first; no identifying people). The image receipt records `subject: desk`.
- **Visual state.** A new horizon kind `desk`: an amber tabletop drawn in perspective (narrow far edge), round object markers while Qwen examines, and a scanner bar crossing left to right. The screen look stays violet window frame, rectangular panes and a line running down; the camera look stays the lens. The Mini dock ring draws a trapezoid with ellipses. Ambient-confirmation copy says "your desk".
- **Same safety as every look:** origin-bound authorization, the 8 s ambient confirmation, per-use native consent, SHA-bound single-use image, workspace binding.
- Tests: `tests/live-session/v6866-desk-look.ts` 5/5; existing look tests 4/4.

## Gate 1 — One voice in charge, TAI yields

**1a measure first (`64602f3c`).** Every generated sentence's Pocket receipt carries `timings.waitForWorkerMs` (enqueue → synthesis start), `timings.synthesisMs` (→ first chunk) and `timings.playbackStartMs` (first chunk, or the due moment if later, → LocAI Voice accepted it), plus `warmAtEnqueue`, `pocketThreads`, `qwenChatActiveAtStart`, the fallback reason, and `chunksAfterStop`. New probe stage **`ready-a`** runs Astra's sequence in the app's selected voice: `ready-voice-cold-warm` (steps 1–2), `ready-voice-overlap` (3: local Qwen streaming a fixed prompt while Pocket synthesizes; the measured overlap is reported and no overlap is **NOT_EXERCISED**), `ready-voice-background` (4: Shelf re-scan loop), `ready-voice-failure` (5: Pocket worker stopped; the pass is the reasoned fallback, not Jean), `ready-voice-stop` (6–7: Stop, then a late sentence of the stopped reply and a new reply within 1 s), then `knowing-responsiveness` (the heavier p50/p95 load) and `ready-voice-extra`.

**1b selected voice first.** Unchanged resolver (saved choice → manifest default → first installed); every probe reads the app's own trace. Other voices are **measured only** (`ready-voice-extra`: load p50/max, worker memory before/after, per extra voice), after the contention steps; nothing warms them automatically. Ty decides from the numbers.

**1c slow first audio — what the code shows.** For Pocket, while Apple may still take the reply, the 1,500 ms limit is counted from **when the job started** (`job.at`), not from synthesis start: time spent waiting for the worker (behind a prefetch or another sentence) is inside the limit. A miss now records `slowPhase` (`waiting-for-worker` / `synthesizing`) and `deadlineFrom`. `LOCAI_POCKET_THREADS=<n>` pins torch's threads for the experiment (unset = torch default). **No limit was changed**: Ty sets it at Checkpoint A from the `ready-a` numbers.

**1d one playback owner.** After Stop, a chunk of a stopped reply is refused before hand-off and counted (`chunksAfterStop`); fixture shows no late sentence (Pocket or Apple) and one new reply after Stop.

**1e background yields mid-run (`ec069d93`).** `workPriority`: a running background job is preempted when interactive work queues on its worker or when Ty speaks/types (`noteOwnerActivity` from speech start/partials and composer typing); its own signal aborts (the native call is cancelled end to end, so Apple's model is released), it is re-queued at the head with its original wait, finished atomic steps are never re-run, and after `MAX_PREEMPTIONS` it is left to finish. The Shelf index waits between files while Ty is active (`yieldToOwner`). Yield latency is measured (`yieldP50/P95Ms`).

Tests: `v6866-voice-receipts.ts` 3/3, `v6866-background-yield.ts` 4/4, `probe:test` 31/31.

## Gate 2 — What TAI did, and to whom

**2a durable action records, A03 (`94c55ac0`).** `capabilities/actionRecords.ts`, wired into the one dispatcher for every consequential effect (create/send/delete/unknown: calendar create/delete, reminders, sends, Shortcuts runs). Intent first, durably (no in-memory fallback): approved capability, exact parameters (digest + brief), approval identity, attempt time. Outcome after: `completed` / `failed` / `uncertain` (a timeout or a cancel after the action started). An attempt with no outcome **reads** as uncertain everywhere (no impossible write). Stable action id (`request.actionId`, else the single-use confirmation): a retry, second tab or restart reads the record and never executes twice; uncertain is never retried blindly. Failed intent write → the action does not run; failed outcome write → said on the reply and shown in TAI Activity. Recovery records unfinished attempts as `uncertain` (was `interrupted`); TAI Activity labels both "Uncertain · check it". `v6866-action-records.ts` 7/7 (failed intent write, crash between action and outcome, timeout, restart recovery, same id from two tabs and after restart, outcome write failure).

**2b stable identities, R64-07 (`025dde60`).** Mail accounts carry their own id (Mail's `id of account`); grants name accounts `acct:<id>`; message refs are `<account id>/<message id>`, so reordering cannot redirect one, and an old index ref is refused. **Decision for several Gmail accounts:** each is its own switch; a legacy `gmail`/`icloud` grant reads an account only while it is the only one of that kind, otherwise none and TAI says so. What TAI can do shows one switch per account. `v6866-mail-identity.ts` 2/2. Contacts' stable identifiers arrive with the Contacts reader (Gate 4a).

## Gate 5 — done so far

- **5a** slash menu only on a typed `/` (full and Mini) — `c9d73acf`; `v6853-composer-action` and `taui-stage` rewritten (they asserted the focus-opens behaviour Ty called a bug).
- **5b** Mini composer travels with Mini-TAI or closes with its draft kept — `8846ce90`; `v6866-mini-navigation.tsx` (three workspaces; fails without the fix).
- **5c** `tai-void-composer` / `v684-tai-stage` captured calls (`POST /tai/pocket/trace`; `GET /tai/pocket/voices`, `/tai/retired/background-presence`) and now use `tests/support/launcherRoutes.ts` (every write except named local readiness writes, and every provider call, still forbidden; self-tested). `tai-ambient` expiry made consistent (ledger read expires, timer orders ledger → capture stop → event); targeted fixture in `v6866-gate5-fixes.tsx`. `app-root` re-run: passes. #102: `tai-vision-evidence`'s Stop step was selector drift (fixed); it now fails later ("Screen or camera?" never shown) — still held, reason updated; `tai-vision-turn-evidence` still held.
- **5e** retired Laya decide path and worker card removed — `8e260b22`.
- **5d** Qwen voice retirement: **not started** (42 test files reference it); after Checkpoint A.

## Quick lane at Checkpoint A

- `npm run test:quick` vs `origin/main` (65 changed files): **E1** `suites.ts`; **E2** `TaiReadersPanel.tsx`, `governor/laya.ts`; **E3** `consent.mjs`, `activity.mjs`, `TaiLookConsent.tsx`, `activity/client.ts`, `actionRecords.ts`, `dispatch.ts`, `pendingActivity.ts`; **E4** 492 s selected (102 protected run, 44 deferred); **deleted code** `src/utils/governor/layaWorker.ts`.
- Results: every executed test passed except the Swift simulations, which report NOT RUN without `swiftc` (`tai-senses`, `v686-mic`, `v6861-tts-playback`, `tai-ambient` engine sim, `v6862-apple-tools`, `v6861-scribe-capture`, `v686-shortcuts`). The deferred files were then run one by one: all pass except Swift NOT RUN (`tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`) and the two held #102 tests. `tai-persona-registry` caught the new probe's fixed Qwen prompt; registered.
- `npm run probe:test` 31/31; `scripts/preflight.mjs` PREFLIGHT_METADATA_PASS (new claims declared in `planIntent.ts`, which also joins the E2 list); `npm run typecheck` and `npm run build` pass. Swift Mail module change (account ids) is compiled and checked on Ty's Mac (`native-apps-build`, `mail-reader` in `ready-a`).

## Owner Checkpoint A — results and follow-ups

Ty: **passed** (Pocket ready on first use, the desk look works, action records look good). `ready-a` receipt on #101 for `34fa41ed`: VALID, 11 pass · 2 fail · 1 not run.

**What the receipt shows (selected voice, Pocket, M2 Pro, `pocketThreads` 1):**

| Step | First audio = wait + synthesis + playback start | Notes |
|---|---|---|
| 1 cold-ish (`warmAtEnqueue` true) | 0 + 69 + 188 = **257 ms** | selected voice spoke |
| 2 warm | 0 + 66 + 16 = 82 ms | |
| 3 while Qwen streams | 0 + 72 + 5 = 77 ms | overlap 72 ms: the whole synthesis ran inside Qwen's stream (152 text events). Exercised, if briefly |
| 4 while the Shelf is read | 0 + 90 + 7 = 97 ms | 268 Shelf scans during the step. Exercised |
| 5 worker stopped | Apple, reason `worker-crash` | correct fallback |
| 6–7 Stop, new reply | **NOT RUN** `S6_NEVER_AUDIBLE` | see below |
| extra voices | 8 voices, load p50 1 ms, max 5 ms, +0 MB | warming them all is cheap |
| load (recall) | p50 192, **p95 198 ms**, query wait p95 194 ms | `qwenSamples` 0: no Qwen first-text or cancel number |

**Defects found in the receipt and fixed:**
- `ready-voice-stop` used fixed reply ids. The launcher remembers every reply that was due when Stop was pressed (house rule 3), so a second run's step 6 was dropped before it spoke. Reply ids are now unique per run, and "no receipt at all" reports `S6_NO_RECEIPT`.
- `knowing-ready` failed `FIRST_REPLY_NOT_POCKET`, but the receipt keeps only 24 metrics and the first-reply facts were cut. The verdict's facts now come first (plus `firstReplyNoReceipt`, the fallback reason and slow phase). Cause still unknown; `appPrepared` was false at that moment. In `ready-b`.
- `knowing-responsiveness` took no Qwen sample (`"Say OK."`, 8 tokens). It now asks a short sentence with room to answer, and records the refusal status. No sample under load is NOT RUN, never in-budget.
- `mail-reader` `BROKER_EXITED` after 3,984 ms: Mail's AppleScript ran on LocAI Senses' main thread, so a read longer than the launcher's 3.5 s heartbeat limit got Senses restarted mid-read. Scripts now run one at a time on a background queue; answers go back on the main queue. Swift compile and the read are Mac checks (`ready-b`).

**Desk look camera picker** moved to Test Lab › Native capabilities › **Where TAI looks** (shared `Select` and `SettingRow`): every camera the Mac offers, the current choice, and the order in plain words ("TAI uses Desk View…; when it isn't, Logitech C960. If neither is there, TAI tells you and captures nothing"). Camera for other looks and the display are there too. Diagnostics keeps a read-only line. The camera list is shared (`senses/cameraList.ts`) for the Desk Lab; each keeps its own choice. `v6866-look-sources.tsx` 2/2; the held `tai-vision-evidence` updated to the read-only line.

# v6.8.6.6 Ready to Act — resume pointer

**OWNER CHECKPOINT A · candidate = branch tip of `claude/ecstatic-noether-xbuqcm`.** Based on `main` `43e88925` (v6.8.6.5, merged with named owner exceptions). Not released, not qualified. Plan and reports: [build folder](docs/build-contract/v6.8.6.6/). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md); test budget: [TESTING](docs/TESTING.md).

## Status

| Gate | State |
|---|---|
| Owner addition: desk look | **Done**: "TAI, look at my desk" / "What's on my desk?" ([report](docs/build-contract/v6.8.6.6/GATE_REPORTS.md#owner-addition--the-desk-look-c6a24cad)) |
| 1 One voice in charge, TAI yields | **Code done; numbers come from `ready-a`.** Receipts carry three timings; `ready-a` probe stage; background work yields mid-run |
| 2 What TAI did, and to whom | **Done**: durable action records (A03), per-account Mail identity (R64-07) |
| **Owner Checkpoint A** | **Waiting for Ty** (below) |
| 3 Shelf: local check, meaning search | Not started |
| 4 Contacts, Shortcuts tool, Mail summaries | Not started (4d may slide) |
| 5 Fixes and cleanup | 5a, 5b, 5c, 5e **done**; 5d Qwen voice retirement **not started** |
| 6 Desk Lab (optional) | Not started |
| 7 Close | Not started |

## Owner Checkpoint A — what Ty does

1. Pull the branch in GitHub Desktop, restart LocAI (`npm run dev`), open it in the browser, then straight away:
   ```bash
   npm run probe -- --stage ready-a
   ```
   It speaks fixed sentences aloud and stops the Pocket worker once on purpose (step 5). Step 4 needs at least one Shelf folder; without one it reports NOT_EXERCISED.
2. Talk with TAI normally, including stopping a long reply and asking again right away. Try "TAI, look at my desk" (Desk View, or choose a desk camera in TAI Tuning › Diagnostics › Preferred look sources).
3. Open TAI Activity and check the records from that session (an unconfirmed outcome shows "Uncertain · check it").
4. From the `ready-a` numbers, **set the voice first-audio limit and the regression budget.** Facts to read: `sNWaitForWorkerMs` / `sNSynthesisMs` / `sNPlaybackStartMs`, `sNSlowWhile_waiting` vs `_synthesizing`, `s3OverlapMs`, `sNQwenBusy`, `sNPocketThreads`, and the responsiveness p50/p95. The limit currently counts from when the job started, so worker wait is inside it (see the gate report, 1c). `LOCAI_POCKET_THREADS=<n>` pins Pocket's threads if you want to compare.

## Questions for Ty

1. **Desk look source:** Desk View first, then a desk camera you choose; never your webcam unless you chose it. OK?
2. **Several Gmail accounts:** each is its own switch; an older "Gmail" switch reads none of them while two exist, and TAI says so. OK?
3. **Plan vs code:** the plan says to record unfinished attempts as "uncertain"; TAI Activity used to say "Interrupted · check it". Both now read "Uncertain · check it" (old entries keep their stored status).

## Quick lane (builder budget), escalations for the milestone run

- `npm run test:quick` vs `origin/main` (65 changed files): **E1** `suites.ts`; **E2** `TaiReadersPanel.tsx`, `governor/laya.ts`; **E3** `consent.mjs`, `activity.mjs`, `TaiLookConsent.tsx`, `activity/client.ts`, `actionRecords.ts`, `dispatch.ts`, `pendingActivity.ts`; **E4** 492 s selected (102 protected run, 44 deferred); **deleted code** `src/utils/governor/layaWorker.ts`.
- Results: every executed test passed except the Swift simulations, which report NOT RUN without `swiftc` (`tai-senses`, `v686-mic`, `v6861-tts-playback`, `tai-ambient` engine sim, `v6862-apple-tools`, `v6861-scribe-capture`, `v686-shortcuts`). The deferred files were then run one by one: all pass except Swift NOT RUN (`tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`) and the two held #102 tests. `tai-persona-registry` caught the new probe's fixed Qwen prompt; registered.
- `npm run probe:test` 31/31; `scripts/preflight.mjs` PREFLIGHT_METADATA_PASS (new claims declared in `planIntent.ts`, which also joins the E2 list); `npm run typecheck` and `npm run build` pass. Swift Mail module change (account ids) is compiled and checked on Ty's Mac (`native-apps-build`, `mail-reader` in `ready-a`).

## After Checkpoint A (next steps)

Gate 3 (macOS local-volume check, scale numbers, hybrid meaning search), Gate 4 (Contacts reader with stable ids, Shortcuts allowlist with fingerprint-bound approval, local Mail summaries), Gate 5d (retire the Qwen voice code; then Ty runs `bash locai-voice-setup.sh cleanup`), Gate 6 if usage allows, Gate 7 close.

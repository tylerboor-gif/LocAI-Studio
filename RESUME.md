# v6.8.6.5 Knowing II — resume pointer

**IN DEVELOPMENT · NOT RELEASED · NOT FULLY QUALIFIED.** Branch `claude/brave-allen-ypz9mu`, based on the merged v6.8.6.4 development baseline (`main` at `becc3319db901ef10202a13df76e0d2cee115a92`). Plan and references: [build folder](docs/build-contract/v6.8.6.5/). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md); test budget: [TESTING](docs/TESTING.md).

## Status

| Gate | State |
|---|---|
| 1–5 | **Done** — [gate reports](docs/build-contract/v6.8.6.5/GATE_REPORTS.md) |
| Owner Checkpoint A | **Passed** (2026-11-08): both `knowing-a` receipts VALID 8/0/0 on `3efa1d0`; visual smoke PASS; Hub/Roundtable stay by kind; continue to B ([results](docs/build-contract/v6.8.6.5/GATE_REPORTS.md#owner-checkpoint-a--results-and-decisions-2026-11-08)) |
| Checkpoint A follow-up | **Done** — model context linked to usage receipts and the Hub Ledger |
| 6 The Shelf | **Done** |
| 7 Close | **Done** — [close notes](docs/build-contract/v6.8.6.5/CLOSE_NOTES.md): coverage matrix, stored data, rollback, exceptions |
| Close touches | **Done** — "Keep TAI ready while LocAI is open" (TAI Voice, on by default), version 6.8.6.5 and release notes, Background presence notice in every browser, owner answers and roadmap document recorded |
| **Owner Checkpoint B** | **Waiting for Ty** (below). The first `knowing-b` receipt (`4e8e0ea`: 9 pass, 1 fail `PARTS_NOT_READY`) stands as posted; fixes are on the branch tip. Not merged. |

## Owner Checkpoint B — what Ty does (round 2)

**Candidate SHA: the branch tip** of `claude/brave-allen-ypz9mu` (house rule 14); it is named in the builder's handoff and is what `git rev-parse HEAD` prints after you pull. Nothing is pushed after it. All earlier receipts stand as posted: `knowing-b` on `4e8e0ea` and on `77c1017` (each 9 pass, 1 fail `PARTS_NOT_READY`).

**Fast check first (about 30 seconds, one audible word):**

1. In GitHub Desktop, on the dev branch, press **Pull origin**.
2. Quit LocAI and start it again, then **open LocAI in the browser and leave it open**:
```bash
npm run dev
```
3. Wait about 15 seconds, then run only the readiness stage. It now says why within seconds instead of waiting four minutes:
```bash
npm run probe -- --stage knowing-ready-only --sha "$(git rev-parse HEAD)"
```
   - `OK` / `OK_ALREADY_WARM`: Pocket was ready in the voice the app selected and spoke the first reply. Then continue with step 4.
   - `APP_NEVER_PREPARED`: the browser never reported. LocAI is not open in a browser, or the tab is an old page: reload it and run again.
   - `APP_SKIPPED_OFF` / `APP_SKIPPED_MODE_NOT_LOCAL`: keep-ready decided to do nothing (setting off, or the chosen option has nothing local to prepare).
   - `APP_VOICE_NOT_POCKET`: the app's resolved voice is an Apple voice or "System default". The receipt's booleans say which (`appVoiceSaved`, `appVoiceSystemDefault`). Pick Paul in the composer's Voice menu and run again.
   - `APP_VOICE_NOT_INSTALLED`, `POCKET_WARM_FAILED`: the manifest or install, not the worker.
   - `PARTS_NOT_READY`: something else did not become ready in 90 seconds; the booleans (`warmAttempted`, `warmOk`, `workerModelLoaded`, `selectedVoiceLoaded`, `workerCrashed`) say how far Pocket got.
4. If that passes, run the full stage with the same SHA and then start the one milestone grid:
```bash
npm run probe -- --stage knowing-b --sha "$(git rev-parse HEAD)"
```
5. Use the Shelf for real (What TAI can do › **Shelf**), confirm "What the model saw" and its "Context" line, and that TAI stays responsive. Then the merge decision.

## Checkpoint B round 2: what the receipts show, what was fixed

**Evidence.** In both `knowing-b` receipts (`4e8e0ea`, `77c1017`), Senses, LocAI Voice, Qwen (and Apple on `77c1017`) were already ready at the first look; Pocket never became ready; the probe's own first reply was spoken by Apple with `warmAtEnqueue: false`; the Pocket worker held about 950 MB afterwards. The probe measured only `pocket:paul`, whatever the app had selected. The app, not the probe, is what decides: a pass needs the app's voice ready AND spoken by Pocket.

**Not yet proven: the exact reason on the owner's Mac.** The receipts cannot show the app's mode, saved voice, or warm attempt (they were not recorded anywhere the probe could read). The prime suspects, which the new trace will separate in one run: (a) the app resolved an Apple voice or "System default" for the chosen option (an old saved choice, or "System default" picked after the default had been applied, which the app respects); (b) keep-ready skipped (off, or an option with nothing local); (c) a failed warm that was never retried (fixed below). The `APP_*` codes above name which.

**Fixed (definite code defects):**
- A Pocket voice whose readiness read `unavailable` (one failed load, or the worker crash handling added in the previous round) was never warmed again: only a `cold` voice was. Transient failures (worker crash, load, busy) now warm again; permanent ones (no manifest, voice not installed or not in the manifest) are reported and not retried.
- The launcher now keeps what the browser's keep-ready says it did (`/tai/pocket/trace`, ids and state words only): mode, composer and chosen option, the voice and where it came from (saved, manifest default, first installed, System default), whether the roster had loaded, the Pocket state, and why it skipped. `/tai/pocket/status` also reports the last warm attempt (voice, ok, code), the voices the worker holds and its crash status.
- A voice the manifest refuses (not installed, unknown) now leaves a receipt, so the Apple fallback that follows is recorded on it with the real reason (`voice-missing`, `voice-unknown`, `worker-crash`), not "not loaded yet".
- The probe reads the app's selected voice from that trace, measures that voice, and requires the speech receipt's voice to equal it. It stops within seconds with a specific code; the wait is 90 s, not 240 s.

## Checkpoint B fixes (previous round)

- **Probe:** `knowing-ready` read `result.available`; Apple's `availability` answers `state: "available"`. It now reads `state` (fixture with the real shape).
- **Keep-ready on a fresh start:** one resolver (`src/utils/tai/effectiveVoice.ts`): saved choice, else the Pocket manifest's `defaultVoice` (else Paul if installed), else the first installed Pocket voice. Keep-ready, readiness, the composer, session start and the Voice settings read it. Pocket's roster loads at startup from the launcher and does not wait for LocAI Voice or the dropdown, so the composer lists installed voices at once. Keep-ready follows the composer's mode (a live session's own, else the chosen option).
- **Pocket worker safety:** one generation at a time is one atomic lock acquire; `/load` and `/unload` cannot change the model or voice states while a reply is generated (an already-loaded voice is a no-op). A worker that dies is noticed at once: the receipt says `failed` with a crash code (`worker-crash`, `crashCode` such as `SIGSEGV`), the rest of that reply falls to Apple, the worker restarts with a growing pause (no respawn from a sentence inside the pause), and keep-ready re-prepares it. After Stop or an interrupt, no sentence of the stopped reply plays; a new reply speaks normally.
- **Crash report on Ty's Mac:** `EXC_BAD_ACCESS` / `SIGSEGV` in `Python.framework 3.12` (Homebrew). The report names the interpreter, not which worker: the Pocket and Qwen workers both run on Homebrew Python 3.12. Suspects, not conclusions: (a) a `/load` mutating Pocket's voice states while a reply was generating (fixed above); (b) memory pressure with Pocket, Qwen and both helper apps warm at once (still open; the `knowing-ready` probe reports memory with everything warm). The Qwen chat worker already notices a crash, says so, aborts its streams and restarts a ready worker (bounded); Qwen3-TTS is retired and was not changed.

## Questions for Ty

None open. Your close answers (Shelf meaning search and the speed budget in v6.8.6.6, roadmap document added, rollback cost understood) are in the [close notes](docs/build-contract/v6.8.6.5/CLOSE_NOTES.md#owner-answers-at-close-2026-11-08).

## Escalations (for the one milestone run; not acted on)

- **Candidate quick lane** (`npm run test:quick` vs `origin/main`, 99 changed files) escalated:
  - E1: `suites.ts`.
  - E2: `ModelSawPanel.tsx`, `TaiCapabilitiesWorkspace.tsx`, `toolBridge.ts` and others.
  - E3: `inferenceBroker.ts`, `billingReceipt.ts`, `requestTrace.ts`, `tai-store/telemetry.mjs`, `activity/client.ts`.
  - E4: 758 s selected; 216 protected tests ran, 115 deferred.
  - Deleted code: Gate 1b.
- **Results:** every executed test passed except the expected environment failures:
  - `gallery-radial-preview.tsx` needs git object `94815e9` (shallow clone).
  - Swift simulations (`tai-senses.ts`, `v686-mic.ts`) report NOT RUN without `swiftc`.
- The 55 deferred files that directly import a changed file were then run one by one: see [the Gate 7 report](docs/build-contract/v6.8.6.5/GATE_REPORTS.md#gate-7--close).
- **Close quick lane** (`4e8e0ea`, 115 changed files): E1 and E4 as above, plus E2 on `TaiVoiceEngines.tsx`, `planIntent.ts` and others. Every executed test passed except the same environment failures (`gallery-radial-preview.tsx`; three Swift simulations NOT RUN). An earlier run on the merged tree failed six mounted host tests (a launcher call on mount); fixed in `4e8e0ea` and re-run green.
- Earlier gates' escalations are batched into the same milestone run.
- Not covered by a mounted test: the keep-ready wiring in `TaiAppHost.tsx` (scheduler, readiness pass and Pocket idle pause have fixtures in `v6865-keep-ready.ts`).

## Carried exceptions

See [close notes](docs/build-contract/v6.8.6.5/CLOSE_NOTES.md#exceptions-and-follow-ups-carried-not-fixed-here) and [v6.8.6.4 close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md).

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

## Owner Checkpoint B — what Ty does (re-run after the Checkpoint B fixes)

**Candidate SHA: the branch tip** of `claude/brave-allen-ypz9mu` (house rule 14). A commit cannot contain its own SHA, so it is named in the builder's handoff message and is whatever `git rev-parse HEAD` prints after you pull. Nothing is pushed after it. The earlier receipt on `4e8e0ea` (9 pass, 1 fail `PARTS_NOT_READY`) stands as posted; it is the evidence these fixes answer, not something re-read.

1. In GitHub Desktop, on the dev branch, press **Pull origin**.
2. Quit LocAI and start it again, so the launcher has the new Pocket worker and speech code:
```bash
npm run dev
```
3. **Open LocAI in the browser right after `npm run dev`**, then run the stage with the tip's SHA. First `knowing-ready` (cold start per part, which engine speaks the first reply, expected Pocket, memory with everything warm; it says one word aloud), then the Mac checks, the Knowing II fixture files, the Shelf launcher check and the speed measurement. It shows you the comment and asks before posting:
```bash
npm run probe -- --stage knowing-b --sha "$(git rev-parse HEAD)"
```
4. Start the one milestone grid on GitHub (Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow), with the tip's 40-character SHA and `AUTHORIZE_FULL_GRID`.
5. Use the Shelf for real (What TAI can do › **Shelf**): preview and add a small folder of your own documents; ask TAI with the word "Shelf"; open the citations; change a document and ask again; remove the folder and ask again.
6. Confirm "What the model saw" is understandable, including the "Context" line, and that TAI stays responsive.
7. Then the merge decision.

## Checkpoint B fixes (this tip)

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

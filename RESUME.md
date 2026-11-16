# v6.8.7.4 — On It

**CORRECTIVE ROUND 2 (AFTER CHECKPOINT A2) BUILT · STOPPED, WAITING FOR TY'S PROBE PARTS · NOT RELEASED · NOT QUALIFIED.**
Base: `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`. **The candidate
is the tip of this branch.** Linux-verified only; nothing here is proven on Ty's Mac.

Reports: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md) ·
[GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md) · [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md) ·
[GATE_2](docs/build-contract/v6.8.7.4/GATE_2.md) · [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md) ·
[Checkpoint A correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A_CORRECTIVES.md) ·
[GATE_4](docs/build-contract/v6.8.7.4/GATE_4.md) ·
[Checkpoint A2 correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A2_CORRECTIVES.md).

## Targets and where Checkpoint A2 left them

Receipts: the six `onit-a-*` comments for `0f664d19` on issue #101.

| Measure | onit-0 | A (`0333ebb6`) | A2 (`0f664d19`) | Target |
|---|---|---|---|---|
| Light turn, first sound | 6.1 s | 1.4 s | 4.5 s (3 turns) | 3.0 s |
| Thinking turn, answer | 9.9 s | 9.6 s | 8.8 s, no acknowledgment on two | acknowledgment by 2 s, answer by 5 s |
| Follow-up, first sound | 7.3 s | 1.9 s | misread as 0.1 s (repaired) | 4 s |
| Qwen reading its prompt | 3.3 s | 1.0–1.7 s | 3.1 s (every turn back to back) | 1.5 s |
| Finish-detection | 1.5–2.3 s | not measured | 350 ms on 2 of 5 spoken; "What is that?" 1.4 s | under 1 s |
| Desk look | 55–85 s | 38 s to a refusal | 18 s to a refusal, no picture | acknowledgment by 2.5 s, answer by 10 s |
| Replies never heard, a week | 28% | 23.5% | 23.2% (22 of 26 not recorded by this build) | under 10% |
| Browser holding launcher requests | — | — | 4.9–5.7 s typical, 10.8 s worst | none |

Do not rediscover (round 2; the earlier list is in the first correctives report): the page itself held five to eight
long-lived connections to the launcher against the browser's six, so every short call of a turn queued (R4); a look
rule fired on a verb anywhere plus "desk" anywhere (R1); a pointing question first in a conversation was answered from
the carried thread, and the stale check never asked one (R3); the speed check typed over Qwen's warm read (Q1); the
second conversation started before the first was saved or noted (Q2); a new probe run replaced an unposted result (Q5).

## Decisions (Ty and the planner, 2026-11-16)

- **B.** Follow-ups go straight to Qwen. **D.** Looks stay on Qwen until Ty has seen the side-by-side. **G.** Cache
  checkpoints stay 512 / 8. **H.** Picture turns keep no cache reuse. **I.** Audit C4 and C8 fixed; the rest at Gate 7.
  **J.** The rolling summary is saved when a conversation ends. **K.** Carried turns may reach Apple's private cloud
  after the explicit-only screen.
- Qwen stays out of Apple's Dynamic Profiles; Qwen's 512-token reply cap stays; routing to Apple's private cloud does
  not change in this build.
- **Round 2.** Ty accepts the six recommendations of the last RESUME as written (web lookup as its own job stays off
  until `onit-b`; the 350 ms close for a short pointing question; memory's half-second limit; a late reminder leads the
  next turn; unwrapped jobs wait for Gate 6; the `fm` picture flag is settled by the probe).
- **A sense never turns on because a sentence mentions its subject.** With the Desk Lab off, an unclear pointing
  question gets one short clarifying question and nothing turns on. Ty's reply is read by a model with the pending
  question and the senses available, not by a phrase list; it may resolve to what he is holding, his screen, what he is
  pointing at, TAI's last reply, or nothing. Existing permissions apply. No new trigger phrases; rules stay for obvious
  cases and as the guard. A look never falls back to a different camera than the one the turn was about.
- Holding: one reply per spoken sentence; warm reads; Qwen's head start (kept); threads in real use.

## State

| Gate | State |
|---|---|
| 0–3 | Built; `onit-0` passed. |
| Checkpoint A correctives, probe repairs P1–P6 | Built; read on `0f664d19` (above). |
| 4 (D4, jobs) | Built, Linux only. A slow answer as a job of its own is built and off; five things are not wrapped yet (GATE_4). |
| Round 2: R1–R7, Q1–Q6 | Built, Linux only. R1–R4 fix a named cause. R5 rests on R4 with one part open. R6 (the acknowledgment) and R7 ship a measurement, not a fix. |
| — | **STOPPED. Ty runs the probe parts below. Gates 5–7 not started.** |

## Ty: what to run

**Shut the sandbox VM down first.** GitHub Desktop: this branch, **Pull origin**. Restart LocAI, start Qwen, open a
conversation with TAI in the Pocket voice. Each part is one command and posts its own receipt; a part that fails can be
run again by itself. When a part waits for you it rings and says so; answer `r` to read the last run again without
doing it. If a part says an earlier result was never posted, answer `p` to post that one.

| Part | You do | Honest time |
|---|---|---|
| `onit-a-speed` | Health › "Feels fast" › **Run the speed check** | about 6 minutes (the check about 5: it now waits after every answer; not yet timed on your Mac) |
| `onit-a-spoken` | Start a new voice conversation; read five sentences aloud; after the first, TAI asks what you mean and you answer in your own words. No camera should come on at sentence 4 | about 5 minutes |
| `onit-a-continuity` | Health › **Run the continuity check** and wait for "Done" | 3 to 8 minutes (it waits up to 5 for TAI's note between the two conversations) |
| `onit-a-desk` | Desk Lab on, point, say "What's this?" once | about 3 minutes |
| `onit-a-checkup` | Nothing | about 12 minutes (it runs once more so its scores are on the receipt) |
| `onit-a-week` | Nothing | about 3 minutes (`fm` is given up to 90 seconds a call, two calls) |

```bash
npm run probe -- --stage onit-a-speed --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-a-spoken --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-a-continuity --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-a-desk --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-a-checkup --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-a-week --sha $(git rev-parse HEAD)
```

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the plan and the reports above. Read the new receipts on issue #101 yourself.
2. Read first: `onit-a-load` (`openWorst`, `turnsAtSixOrMore`, the `open…Worst` kinds, `stalled…` against `0f664d19`'s
   5.7 s: did R4 work, and was Remote access part of it); the desk part's two picture waits and `slowOp` (R5);
   `onit-a-spoken` (`pointingAsked`, `sentence4Looked`, the `pointing…` and `defaultCloses…` figures for R7);
   `onit-a-ack` (`noAck…` for R6); `routeModelMedianMs` beside `routeWaitMedianMs`; `onit-a-warm-read` after-pause
   against back-to-back; `onit-a-pcc`'s error line.
3. House rule 15: fix only what a receipt names. Then Gate 5 (D5), 6, 7.
4. Never merge, dispatch the milestone grid, rebase or force-push. Leave the test grid alone.
5. Swift on Linux and replaying a desk clip: [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#continue-here-for-a-fresh-session).
6. `npm ci` fails in the cloud container on one package's download; `npm ci --ignore-scripts` works. Chromium and
   Playwright are in the container: the six-connection stall was reproduced there.
7. Ty is not a coder: plain English, verdict first; he pulls in GitHub Desktop and pastes commands.

## Questions for Ty

1. **"What are you asking about?" is asked only for this/that/these/those, not for "it".** "What is it?" refers back to
   what was said, so it stays an ordinary turn. *Recommended: keep it.*
2. **After TAI has said something in the conversation, "What is that?" costs one short model read first** (is it about
   what he just said?). If yes he answers as before; if no he asks. The read is by Apple's on-device model and adds
   its time to that turn. *Recommended: keep it and look at `answerReadMs` on the receipt.*
3. **While you are talking to TAI, an automation that comes due starts up to a second later, and a Stop from your phone
   up to 0.4 s later,** because their polls no longer hold a connection during a conversation. *Recommended: keep it.*
4. **Is Remote access on?** If it is, the page held two more connections than otherwise. The new receipt shows the
   count either way; this only saves a guess.
5. **The clarifying question's wording** is "What are you asking about?". *Recommended: keep it short; change the words
   if you would rather hear something else.*
6. Carried from v6.8.7.3, still open: "Ty" as TAI's name while talking over him; a full shelf refuses a lift; an
   unnamed object kept as "Object kept ⟨date⟩".

## Carried from v6.8.7.3

The list is in the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#carried-to-v6874). Parked,
unchanged: "more sides", "where do I start?", name suggestions, `desk-select`. **Grid modernization stays OPEN and is
not this build's work.**

## Owner-accepted exceptions (1–8 carried unchanged from v6.8.7.2; 9–12 added at the v6.8.7.3 close)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** failed only on Ty's Mac (it read his real Pocket voices; made hermetic in Desk Checkpoint 1, kept by Ty's answer).

9. **`desk-2` on `bb9a2bd6`: 4 pass, 3 fail, 3 not run (issue #101), sorted by Ty on 2026-11-15:**
   - `desk2-what-is-this` (`LOOK_NOT_IN_ACTIVITY`): Ty repeated it by hand on `bb9a2bd6` and the look worked.
     **Owner-confirmed by hand.** The probe's result is attributed to answering before TAI's turn finished; not proven.
   - `desk2-look-switch` (not run): Ty turned the switch off by hand and no look was taken. **Owner-confirmed by hand.**
   - `desk2-hand-to-tai`: worked by hand, very slow. **Owner-accepted.**
   - `desk2-sides` (`NO_SIDE_ADDED`: 26 tried, 0 added, 23 no foreground): "more sides" does not work yet.
     **Owner-accepted debt.**
   - `desk2-where-to-start` (no desk look or decision recorded) and `desk2-names` (no suggestion): unproven on Ty's Mac.
     **Owner-accepted debt.**
10. **The three `desk-1` steps that never ran** (`desk-objects`, `desk-pickup`, `desk-replay`), **and `pickup-b` not re-run
    after the rework: owner-accepted.**

11. **`evals-package-build` fails on the sandbox VM only** (sandbox CI on `609c6f4e`, not the milestone grid): the VM has the Command Line Tools, not full Xcode, so the build reports `plugin for module 'TestingMacros' not found` (`xcodeUsed: false`). Environment, not code; Ty will address the VM separately.

12. **The milestone full grid did not complete on v6.8.7.3; Ty accepted both failed attempts** (attempt 1, run 43734884754:
    provisioning; attempt 2, run 43738723676: native preflight `screen-geometry Swift compile failed`, cause unclassified).
    Both stay NOT RUN / INCOMPLETE evidence. The grid modernization effort **remains OPEN** and is carried to v6.8.7.4.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **Corrective round 2 (Linux, 2026-11-16). The builder stopped at its budget before the hand run; what was and was
  not run:**
  - Run and passing: typecheck, production build (with design lint), repository hygiene; probe kit tests 284 of 284;
    the new round-2 test file; the look, desk-look, floor, Checkpoint A, jobs and continuity files.
  - Script tests: 594 of 604 on the first run. Nine failures are the five inherited Linux-only files. The tenth was
    this round's (the check-up's quick sample count, 10 → 11) and is fixed; `evals.test.mjs` passes 18 of 18. The whole
    script run was not repeated after that fix.
  - **Quick lane: run once, ended FAIL on one file, `tests/live-session/tai-senses.ts`**: the camera-policy case saw a
    camera request named in the new `pointingAsk.ts`. Fixed by keeping that inside `look.ts` (the test is unchanged and
    passes); the file's two remaining failures need Swift. **The quick lane was not run again after the fix.**
  - **Not run: the deferred tests by hand.** 136 test files import a module this round changed.
- **For the next session (Opus), before anything else, on Linux:**
  1. `npm ci --ignore-scripts`, then `git fetch --depth=50 origin main`.
  2. `npm run test:quick`. Expect ESCALATED (E1, E4), not FAIL. A FAIL on a file other than the inherited ones below is
     this round's: fix the code, never the test.
  3. Run by hand every test file that imports a changed module:

     ```bash
     node scripts/run-suites.mjs $(grep -rlE "galleryLock|launcherPool|triggers/runner|remoteRelay|nativeClient|turnRecorder|speedScript|senses/look'|lookDirect|pointingAsk|qwenResponder|appleSpeechAdapter|router/router|pageLoad|turnTimings|hybridBrain|sessionProtocol|host'" tests --include=*.ts --include=*.tsx | sort | tr '\n' ' ')
     ```

     Then the script tests: `node --test $(git ls-files 'scripts/**/*.test.mjs' 'scripts/*.test.mjs' 'server/**/*.test.mjs')`.
     Expected failures are only the inherited ones and the files that need Swift.
  4. If anything of this round fails, fix it, push, and name the new tip as the candidate **before** Ty runs his parts
     (house rule 14). If Ty has already run them on this tip, his receipts stand for this tip only.
- **Tests whose expectations followed this round's changes (none weakened or removed):** `onit-a-parts.test.mjs` (the
  warm-read classes, the spoken part's new figures, the check-up's kept scores, the times in the instructions),
  `onit-a-continuity.test.mjs` and `evals.test.mjs` (eleven quick samples), `v6874-checkpoint-a.ts` (the load record's
  new fields), `v6874-speed-check-second-conversation.ts` (no note wait in the test).
- **E3 in this round:** `scripts/tai-native/capture-shield.mjs`, `scripts/tai-native/services.mjs`,
  `scripts/tai-native/health.mjs`, `scripts/tai-store/telemetry.mjs`, `scripts/probe/kit.mjs`, `scripts/probe/probe.mjs`.
  **E2:** `src/utils/launcherPool.ts`, `senses/pointingAsk.ts`.
- **Earlier in this build (Checkpoint A correctives and Gate 4):** the quick lane ended ESCALATED (E1, E4; 103 protected
  tests passed, 124 deferred), and the deferred tests were run by hand then: only inherited and Swift failures.
- **Inherited, failing the same way on untouched `main`:** `tai-persona-registry.tsx`, `v686-macos27-readiness.ts`,
  `v6873-desk-routing.ts` (two cases), `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build), and the files
  that need Swift.
- **E3 in this build:** `scripts/tai-store/activity.mjs` (the jobs table), `scripts/tai-store/telemetry.mjs`,
  `triggers/nextConversation.ts`, `capabilities/capabilityList.ts`. **E2:** `memory/rollingSummary.ts`,
  `senses/lastLook.ts`, `insights/targets.ts`, `qwenPrompt.ts`.
- **A test whose wording followed a decision:** `v6862-persona-truth` (audit C8, decision I), `v6874-continuity`
  (a pointing sentence in a continued thread, C4), `v6863-u-corrections` (Stop reply also stops jobs, house rule 3).
  No test was weakened or removed.

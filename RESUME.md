# v6.8.7.4 — On It

**CHECKPOINT A CORRECTIVES AND GATE 4 BUILT · STOPPED, WAITING FOR TY'S PROBE PARTS · NOT RELEASED · NOT QUALIFIED.**
Base: `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`. **The candidate
is the tip of this branch.** Linux-verified only; nothing here is proven on Ty's Mac.

Reports: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md) ·
[GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md) · [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md) ·
[GATE_2](docs/build-contract/v6.8.7.4/GATE_2.md) · [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md) ·
[Checkpoint A correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A_CORRECTIVES.md) ·
[GATE_4](docs/build-contract/v6.8.7.4/GATE_4.md).

## Targets and where Checkpoint A left them

Receipt: the last `onit-a` comment on issue #101 (`0333ebb6`: 18 pass, 3 fail, 4 not run).

| Measure | onit-0 | onit-a | Target |
|---|---|---|---|
| Light turn, first sound | 6.1 s | 1.4 s | 3.0 s |
| Thinking turn, answer | 9.9 s | 9.6 s | acknowledgment by 2 s, answer by 5 s |
| Follow-up, first sound | 7.3 s | 1.9 s scripted (3 turns); 2.9 s over 14 real ones | 4 s |
| Qwen reading its prompt | 3.3 s | 1.0 s on plain follow-ups, 1.7 s later turns | 1.5 s |
| Finish-detection | 1.5–2.3 s | not measured (the script types) | under 1 s |
| Desk look | 55–85 s | about 38 s to a refusal, no picture | acknowledgment by 2.5 s, answer by 10 s |
| Replies never heard, a week | 28% | 23.5% | under 10% |

Do not rediscover: the findings and their causes are in the correctives report. Short form: the desk look sat behind
every step that gathers words; a revised sentence started a reply per revision; "What's this?" could not close early
(a five-word rule); Apple's session was reopened on the first turn that carried the note; three waits had no limit;
the warm-read counters were reset with the worker (the reads ran); conversation starts were refused by the store.

## Decisions (Ty and the planner, 2026-11-16)

- **B.** Follow-ups go straight to Qwen; the shadow run is removed. **D.** Looks stay on Qwen; Ty decides after the
  side-by-side on a real desk picture (Workbench › "Try Apple on a picture" › "The last desk look's picture").
- **G.** Cache checkpoints stay 512 / 8 until C5 is explained; then, only if reading still misses 1.5 s, try 256 in the
  probe and report memory. **H.** Picture turns keep no cache reuse.
- **I.** Audit contradictions C4 and C8 fixed now; the rest at Gate 7. **J.** The rolling summary is saved when a
  conversation ends. **K.** Carried turns may reach Apple's private cloud after the explicit-only screen.
- Earlier question 1 ("Stays fast" from real turns): accepted. 3 (reading and writing speed per model): Gate 7.
  4 (desk probes waiting about 11 s): fine.
- Qwen stays out of Apple's Dynamic Profiles; the Auto working mode is not this build's work. Qwen's 512-token reply cap
  stays. Routing to Apple's private cloud does not change in this build.

## State

| Gate | State |
|---|---|
| 0–3 | Built; `onit-0` passed; `onit-a` read (above). |
| Checkpoint A correctives C1–C9, probe repairs P1–P6 | Built, Linux only. C1's picture time, C6 and one part of C7 ship a measurement, not a fix (no cause named yet). |
| 4 (D4, jobs) | Built, Linux only. A slow answer as a job of its own is built and switched off; five things are not wrapped yet (GATE_4). |
| — | **STOPPED. Ty runs the probe parts below. Gates 5–7 not started (a fresh Opus session after the checkpoint).** |

## Ty: what to run

GitHub Desktop: this branch, **Pull origin**. Restart LocAI, start Qwen, open a conversation with TAI in the Pocket
voice. Each part is one command and posts its own receipt; a part that fails can be run again by itself. When a part
waits for you it rings and says so; answer `r` to read the last run again without doing it.

| Part | You do | Honest time |
|---|---|---|
| `onit-a-speed` | Health › "Feels fast" › **Run the speed check** | about 5 minutes (the check itself about 4; not yet timed on your Mac) |
| `onit-a-spoken` | Start a new voice conversation and read five sentences aloud | about 4 minutes |
| `onit-a-continuity` | Health › **Run the continuity check**, then wait for the note | 2 to 7 minutes (it waits up to 5 for TAI's note) |
| `onit-a-desk` | **Shut the sandbox VM down first.** Desk Lab on, point, say "What's this?" once | about 3 minutes |
| `onit-a-checkup` | Nothing | about 11 minutes (it runs because the prompt text changed) |
| `onit-a-week` | Nothing | about 2 minutes |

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

By hand, after the desk part: Decision Lab › TAI's models › Workbench › "Try Apple on a picture" › choose "The last
desk look's picture" › Ask. Qwen's time and answer from your look are beside Apple's.

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the plan and the reports above. Read the six receipts on issue #101 yourself.
2. Read first in the receipts: `onit-a-load` (where slow launcher calls go: it decides C1's picture and C3's 14 s),
   `onit-a-voice-start` (C6), `onit-a-warm-read` (C5, then decision G), `onit-a-spoken` (finish-detection and
   cut-offs on real speech), `onit-a-head-start` (C9), the desk look's waits.
3. House rule 15: fix only what a receipt names. Then Gate 5 (D5), 6, 7 (Opus).
4. Never merge, dispatch the milestone grid, rebase or force-push. Leave the test grid alone.
5. Swift on Linux and replaying a desk clip: [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#continue-here-for-a-fresh-session).
6. `npm ci` fails in the cloud container on one package's download; `npm ci --ignore-scripts` works.
7. Ty is not a coder: plain English, verdict first; he pulls in GitHub Desktop and pastes commands.

## Questions for Ty

1. **Should a web lookup you ask for become a job of its own, so you can keep talking?** It is built and off. On your
   Mac it would wait whenever you talk (one heavy thing at a time), and its spoken answer has no source pills (they are
   on the board card). *Recommended: leave it off until `onit-b`, then try it by hand once.*
2. **A short pointing question now closes after 350 ms** ("what's this", "who is that"). If you often go on after
   those words ("what's this … thing on the left called"), TAI will start early and restart once. *Recommended: keep it;
   `onit-a-spoken` counts the cut-offs.*
3. **Memory waits at most half a second.** Under heavy load a turn is now answered without memory instead of late.
   *Recommended: keep it; the record counts every time it happens.*
4. **A prepared reminder that arrives late leads your next turn, not the one in progress.** *Recommended: keep it.*
5. **Jobs not wrapped yet** (camera and screen looks, browser tasks, minutes, memory noticing, the morning brief):
   *recommended: Gate 6 wraps them with the heartbeat, which needs them anyway.*
6. **`fm respond` with a picture:** the probe guesses the flag is `--image`. If the receipt shows a picture exit code,
   tell the planner the right flag.
7. Carried from v6.8.7.3, still open: "what is it" left to Apple's routing decision; "Ty" as TAI's name while talking
   over him; a full shelf refuses a lift; an unnamed object kept as "Object kept ⟨date⟩".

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

- **Checkpoint A correctives and Gate 4 (final run on Linux):** typecheck, production build, preflight, repository
  hygiene, design lint: pass. Probe kit tests 117 of 117. Script tests 477 of 486; the 9 failures are in the five
  inherited Linux-only files. Each of the six probe parts dry-runs to a valid receipt (nothing posted).
- **The quick lane ends ESCALATED, not a pass:** E1 (`src/utils/bench/suites.ts` registers this build's tests), E4
  (about 908 s selected against 240 s; the 103 protected tests ran and pass, 124 deferred), E2/E3, and 29 probe module
  files UNCOVERED by a bundled test (they have script tests). The deferred tests were then run by hand: 118 files; the
  only failures are the inherited ones below and the files that need Swift. Two host changes made after that hand run
  (TAI appearing reads nothing from the launcher; the badge passed into Mini TAI) were re-run on the 12 files they touch:
  all pass.
- **Inherited, failing the same way on untouched `main`:** `tai-persona-registry.tsx`, `v686-macos27-readiness.ts`,
  `v6873-desk-routing.ts` (two cases), `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build), and the files
  that need Swift.
- **E3 in this build:** `scripts/tai-store/activity.mjs` (the jobs table), `scripts/tai-store/telemetry.mjs`,
  `triggers/nextConversation.ts`, `capabilities/capabilityList.ts`. **E2:** `memory/rollingSummary.ts`,
  `senses/lastLook.ts`, `insights/targets.ts`, `qwenPrompt.ts`.
- **A test whose wording followed a decision:** `v6862-persona-truth` (audit C8, decision I), `v6874-continuity`
  (a pointing sentence in a continued thread, C4), `v6863-u-corrections` (Stop reply also stops jobs, house rule 3).
  No test was weakened or removed.

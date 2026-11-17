# v6.8.7.4 — On It

**FINAL CORRECTIONS BUILT · CANDIDATE FOR THE CLOSE · STOPPED, WAITING FOR TY'S `onit-close` PARTS · NOT RELEASED · NOT QUALIFIED.**
Base: `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`. **The candidate
is the tip of this branch** (named in the session report; nothing is pushed after it). Linux-verified only; nothing here is
proven on Ty's Mac. **Gate 7 (the close's documentation) is not started:** a separate session does it after Ty's probes.

Reports: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md) ·
[GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md) · [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md) ·
[GATE_2](docs/build-contract/v6.8.7.4/GATE_2.md) · [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md) ·
[Checkpoint A correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A_CORRECTIVES.md) ·
[GATE_4](docs/build-contract/v6.8.7.4/GATE_4.md) ·
[Checkpoint A2 correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A2_CORRECTIVES.md) ·
[Correctives round 3](docs/build-contract/v6.8.7.4/CORRECTIVES_ROUND_3.md) ·
[GATE_5](docs/build-contract/v6.8.7.4/GATE_5.md) · [GATE_6](docs/build-contract/v6.8.7.4/GATE_6.md) ·
**[Final corrections](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md)**.

## Where `940bfeea` left the targets (Ty's `onit-b` receipts, issue #101)

| Measure | `940bfee` | Target |
|---|---|---|
| Light turn, first sound | 3.0 s (3 turns, memory warning) | 3.0 s |
| Thinking turn | acknowledgment 1.2 s, **answer 6.1 s** | by 2 s / by 5 s |
| Follow-up | answer 3.2 s, first sound 1.2 s | 4 s |
| Qwen reading its prompt | 1.8 s, 82% reused | 1.5 s |
| Desk look | acknowledgment 1.7 s, answer 8.8 s | 2.5 s / 10 s |
| Replies never heard, a week | **15.3%** (21 of 27 from before reasons were kept) | under 10% |

Passed and settled: spoken, continuity, check-up, desk, the Mac sense, the governor. The heartbeat's receipt never posted
(its results came through the planner).

## This round (final corrections): see [CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md)

C1 a turn never ends a job (only "never mind" or Stop); a quick web lookup is never a job. C2 the voice starts at the
first natural break. C3 the wake after a sleep is seen (the old 60 s tick test missed a three-minute sleep). C4 the beat's
state is saved before its reads. C5 Ty's answers 5, 2 and 4. C6 `fm` and the private cloud recorded; one on-device call.
R1–R5 the probe runner (Ty's waiting never counts toward a limit; a timed-out step takes its question with it; never silent
for 30 s; the Say counted; a look on Ty's answer; Mail left out).

## Decisions (Ty and the planner)

- **B, D, G, H, I, J, K** as recorded in the earlier rounds. The 350 ms early close stays **off** (answer 1).
- A spoken yes quits an app only within about 15 s of the question naming it (answer 2). A check-up Ty starts runs under
  pressure (3). "Off (your own Say automations still speak)" (4). The note and noticing run under "warning" and wait only
  under "critical"; Qwen's work and check-ups nobody asked for wait under "warning" (5). The mute read is carried (6).
  Speaking up keeps its own quiet hours (7). Round-2 items agreed; Remote access was on during the runs, unused (8).
- A quick web lookup is never a job; lookup-as-a-job stays off; no job types are added.
- **For the Hub build, not this one:** which requests become jobs ("size decides") is the Hub build's design.
- A sense never turns on because a sentence mentions its subject. A look never falls back to a different camera.
  Qwen stays out of Apple's Dynamic Profiles. Routing to Apple's private cloud is unchanged; the shortcut stays its route.

## Ty: what to run (about 14 minutes of your time)

**Shut the sandbox VM down first.** Then GitHub Desktop: this branch, **Pull origin**. Restart LocAI, start Qwen, and wait
about a minute after LocAI opens. Each part is one command and posts its own receipt; a part that fails can be run again by
itself. When a part waits for you it rings and says so; your waiting time never counts against it now.

| Part | You do | Honest time |
|---|---|---|
| `onit-close-speed` | Decision Lab › TAI's models › Health › Feels fast › **Thinking turns only**; wait for "Done" | about 2½ minutes |
| `onit-close-jobs` | Desk Lab off, start a voice conversation. TAI › Memory › "TAI's note for next time" › **Rewrite now**, then straight away say "What time is it?". Wait, without talking, until TAI says the note is written | about 2½ minutes |
| `onit-close-heartbeat` | Make a Say automation for **three** minutes ahead, then quit and restart LocAI; later put the Mac to sleep for about **two and a half** minutes and wake it; click a TAI notification if one appears | about 8 minutes |
| `onit-close-week` | Nothing | about 1 minute |

```bash
npm run probe -- --stage onit-close-speed --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-close-jobs --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-close-heartbeat --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-close-week --sha $(git rev-parse HEAD)
```

Not run again (passed on `940bfee`, and this round cannot make them worse): spoken, continuity, check-up, desk, the Mac
sense. Why, part by part: [CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md#the-close-probe-onit-close).

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the plan, [CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md)
   and the `onit-close-*` receipts on issue #101 (`npm run probe:verify -- --sha <sha> --stage <stage>`).
2. Read first: `onit-close-thinking` (thinking answer against 5 s; `qwenFirstCutBreak`), `onit-close-jobs` (`jobHeld`,
   resumed, delivered), `onit-close-hb-start` (`lastReasonStartUp`), `onit-close-hb-wake` (`wakeGapMs`), `onit-close-hb-speak`.
3. If the probes are clean or every failure is sorted with Ty: Gate 7 (version 6.8.7.4, release notes, a 10-step hands-on
   list, `RESUME` and `BUILD_STATE` true). House rule 15 for anything else.
4. Never merge, dispatch the milestone grid, rebase or force-push. Leave the test grid alone.
5. Swift on Linux: Apple's open-source Swift 6.0.3 (allowed by Ty): `mkdir -p /opt/swift && curl -sS https://download.swift.org/swift-6.0.3-release/ubuntu2404/swift-6.0.3-RELEASE/swift-6.0.3-RELEASE-ubuntu24.04.tar.gz | tar xz --strip-components=1 -C /opt/swift`, then `/opt/swift/usr/bin` on `PATH`. No Swift changed this round.
6. `npm ci` fails in the cloud container on one package's download; `npm ci --ignore-scripts` works. The quick lane needs
   `git fetch --depth=50 origin main` first.
7. Ty is not a coder: plain English, verdict first; he pulls in GitHub Desktop and pastes commands.

## Questions for Ty

1. **"Rewrite now" on TAI's note is now a job you asked for** (it starts at once, a conversation turn holds it, and TAI
   tells you when it is written). Before, it waited for two idle minutes like TAI's own background work, despite its name.
   It is the close's jobs part. *Recommended: keep.*
2. **The voice now starts at the first natural break** (a comma, a colon, a dash) once about 24 characters are written,
   on every streamed reply, not only Qwen's. Later pieces are whole sentences. If the first pause sounds odd, say so.
3. **A job whose turn you talk over is now finished and delivered** (for example Apple's private cloud answering after
   you asked something else). A look whose question you replaced goes to Today as a card, never said. *Recommended: keep.*

## Carried from v6.8.7.3, owner-accepted exceptions, inherited failures

Unchanged: see the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#carried-to-v6874) and its
owner-accepted exceptions 1–12. **Grid modernization stays OPEN and is not this build's work.**

## Escalations for the one milestone run

- **The final corrections, on Linux (2026-11-17), on the candidate's code:**
  - Typecheck and the production build (with the design lint): pass.
  - Probe kit tests: 320 of 320 (new `onit-close.test.mjs`: R1, R2, the close's verdicts, C6). Launcher tests
    (`scripts/tai-standing/standing.test.mjs`): 10 of 10 (answer 5, noticing held, answer 2).
  - Script tests: 641 pass, 9 fail; the 9 are the five inherited Linux-only files (`brand-check`, `check-auth-invariant`,
    `grok-pwa-plugin`, `with-app-env`, `write-atomic`).
  - **Quick lane (against `main`): ESCALATED, not FAIL.** Every test it ran passed. Escalations: E1 (`suites.ts`, the new
    test registered), E4 (over the time budget), UNCOVERED (thin probe step files, including the seven new `onit-close-*`
    ones; `onit-close.test.mjs` covers their library and reads each file).
  - **Hand run of this round's selection and deferred files (planned against `940bfeea`, 148 files):** 121 pass;
    10 only report "needs Swift" (skipped: no Swift changed this round); 3 are the inherited failures below
    (`tai-native-rail.tsx` does not build, `tai-persona-registry.tsx`, `v6873-desk-routing.ts` two cases); the 14 probe
    script tests in the plan run under `node --test` (above).
  - New test file: `tests/live-session/v6874-close.ts` (C1 release/hold/resume/deliver, only "never mind" or Stop end a
    job, "Rewrite now"; C2 the first natural break; C3 a three-minute sleep is a wake, a once-a-minute page is not; C4 the
    save order; answer 2; answer 5; R3).
- **Tests whose expectations followed Ty's decisions this round (none weakened or removed):** `v6874-jobs.ts` (a turn
  ending now releases the look instead of cancelling it; "never mind" still cancels it), `v6874-allowed.tsx` (the "Off"
  label), `onit-b.test.mjs` (R4: a look on Ty's answer passes; a look on his "no" still fails).
- **Earlier rounds' escalations** (E3/E2 modules, protected promises kept by changing code, Swift simulations): unchanged;
  see the [round 3 report](docs/build-contract/v6.8.7.4/CORRECTIVES_ROUND_3.md) and git history of this file.
- **Inherited, failing the same way on untouched `main`:** `tai-persona-registry.tsx`, `v686-macos27-readiness.ts`,
  `v6873-desk-routing.ts` (two cases), `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build), and the files
  that need Swift.

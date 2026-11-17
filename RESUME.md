# v6.8.7.4 — On It

**CORRECTIVE ROUND 3, GATE 5 AND GATE 6 BUILT · STOPPED, WAITING FOR TY'S `onit-b` PARTS · NOT RELEASED · NOT QUALIFIED.**
Base: `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`. **The candidate
is the tip of this branch** (named in the session report; nothing is pushed after it). Linux-verified only; nothing here is proven on Ty's Mac. Gate 7 is not started.

Reports: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md) ·
[GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md) · [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md) ·
[GATE_2](docs/build-contract/v6.8.7.4/GATE_2.md) · [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md) ·
[Checkpoint A correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A_CORRECTIVES.md) ·
[GATE_4](docs/build-contract/v6.8.7.4/GATE_4.md) ·
[Checkpoint A2 correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A2_CORRECTIVES.md) ·
[Correctives round 3](docs/build-contract/v6.8.7.4/CORRECTIVES_ROUND_3.md) ·
[GATE_5](docs/build-contract/v6.8.7.4/GATE_5.md) · [GATE_6](docs/build-contract/v6.8.7.4/GATE_6.md).

## Targets and where the `c4e3f88` receipts left them

| Measure | A2 (`0f664d19`) | `c4e3f88` | Target |
|---|---|---|---|
| Light turn, first sound | 4.5 s | 2.5 s | 3.0 s |
| Thinking turn | 8.8 s, no acknowledgment on two | acknowledgment 1.2 s, answer 6.0 s | acknowledgment by 2 s, answer by 5 s |
| Follow-up, first sound | misread | 1.2 s | 4 s |
| Qwen reading its prompt | 3.1 s | 3.5 s, 512 of ~1,800 tokens reused (K3) | 1.5 s |
| Desk look | 18 s to a refusal | acknowledgment 1.7 s, picture 1.5 s, answer 8.5 s | 2.5 s / 10 s |
| Replies never heard, a week | 23.2% | 17.7% (26 of 147) | under 10% |
| Browser holding launcher requests | 5.7 s | about 0 | none |
| Native app calls | — | 1.8 s typical, 4.5 s worst (K4: measured, not fixed) | — |

## Decisions (Ty and the planner)

- **B, D, G, H, I, J, K** as recorded in the earlier rounds (follow-ups straight to Qwen; looks stay on Qwen until the
  side-by-side; cache checkpoints 512 / 8; picture turns keep no cache reuse; audit C4 and C8 fixed, the rest at Gate 7;
  the rolling summary saved when a conversation ends; carried turns may reach Apple's private cloud after the
  explicit-only screen).
- Ty's six recommendations from round 2 are accepted, **except the 350 ms early close for a pointing question: now OFF
  (K1). Turns close on Ty's tuned delays.**
- A sense never turns on because a sentence mentions its subject.
- Desk Lab off and an unclear pointing question: one clarifying question; nothing turns on.
- A look never falls back to a different camera than the one the turn was about.
- Qwen stays out of Apple's Dynamic Profiles. Routing to Apple's private cloud is unchanged.

## State

| Gate | State |
|---|---|
| 0–4, Checkpoint A, round 2 | Built; read on `c4e3f88` (above). |
| Round 3: K1–K5, Q1–Q4 | Built, Linux only. K1 (swallowed speech), K2 (camera on a question), K3 (Qwen's reuse) fix a named cause; K4 ships a measurement; K5 the transcript sheet. |
| 5 (D5) | Built, Linux only: the Mac sense, "why is my Mac slow?", quitting an app with a yes, the memory governor. |
| 6 (D6) | Built, Linux only: the heartbeat, Mail counts, idle work, open loops, suggestions, Today, speaking up, "What TAI may do without asking". |
| — | **STOPPED. Ty runs the `onit-b` parts below. Gate 7 not started.** |

## Ty: what to run

**Shut the sandbox VM down first.** Then GitHub Desktop: this branch, **Pull origin**. Restart LocAI, start Qwen, and
wait about a minute after LocAI opens (TAI's first check of the day comes 30 seconds after it opens). Each part is one
command and posts its own receipt; a part that fails can be run again by itself. When a part waits for you it rings and
says so; answer `r` to read the last run again without doing it. If a part says an earlier result was never posted,
answer `p` to post that one.

| Part | You do | Honest time |
|---|---|---|
| `onit-b-speed` | Health › "Feels fast" › **Run the speed check** | about 6 minutes |
| `onit-b-spoken` | Start a voice conversation (Desk Lab off). Say "What is that?"; when TAI asks what you mean, answer in your own words **with a two-second pause in the middle**. Then "What is the capital of France?", then the desk sentence the part shows you. Open Apple Notes, say "Quit Notes", and answer **no**. No camera should come on and Notes must stay open. | about 6 minutes |
| `onit-b-jobs` | Ask "Look up the weather in Paris tomorrow"; while it runs ask "What time is it?"; then ask for train times from Paris to Lyon and say "never mind" straight after | about 5 minutes |
| `onit-b-mac` | Nothing (keep LocAI open) | about 2 minutes |
| `onit-b-heartbeat` | Quit LocAI and start it again; put the Mac to sleep for about **three** minutes and wake it; set a Say automation two minutes ahead; click a TAI notification if one appears | 10 to 12 minutes (the sleep and the restart are in it) |
| `onit-b-continuity` | Health › **Run the continuity check** and wait for "Done" | 3 to 8 minutes |
| `onit-b-desk` | Desk Lab on, point, say "What's this?" once | about 3 minutes |
| `onit-b-checkup` | Nothing (it waits for a check-up already running, and says so) | about 12 minutes |
| `onit-b-week` | Nothing | about 3 minutes |

```bash
npm run probe -- --stage onit-b-speed --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-spoken --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-jobs --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-mac --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-heartbeat --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-continuity --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-desk --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-checkup --sha $(git rev-parse HEAD)
```

```bash
npm run probe -- --stage onit-b-week --sha $(git rev-parse HEAD)
```

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the plan and the reports above. Read the `onit-b-*` receipts on issue #101.
2. Read first: `onit-b-spoken` (every sentence answered; `lateRevision` new-turn count; no look; Notes still running);
   `onit-b-speed`'s warm-read difference (`differs*`: `none` means the warm read was reused whole; anything else names
   where it broke) and cached tokens; `onit-b-load`'s native calls by name (`op*`, the main-thread wait) for K4;
   `onit-b-mac` and `onit-b-heartbeat`.
3. House rule 15: fix only what a receipt names. Then Gate 7 (close).
4. Never merge, dispatch the milestone grid, rebase or force-push. Leave the test grid alone.
5. Swift on Linux: Apple's open-source Swift 6.0.3 (allowed by Ty) compiles LocAI Voice's turn engine in the existing
   simulation: `mkdir -p /opt/swift && curl -sS https://download.swift.org/swift-6.0.3-release/ubuntu2404/swift-6.0.3-RELEASE/swift-6.0.3-RELEASE-ubuntu24.04.tar.gz | tar xz --strip-components=1 -C /opt/swift`, then `/opt/swift/usr/bin` on `PATH`.
6. `npm ci` fails in the cloud container on one package's download; `npm ci --ignore-scripts` works. The quick lane needs
   `git fetch --depth=50 origin main` first.
7. Ty is not a coder: plain English, verdict first; he pulls in GitHub Desktop and pastes commands.

## Questions for Ty

1. **LocAI's own early close is off for every sentence, not only the pointing question.** Turns close on your tuned
   delays. The swallowed-speech cause (K1) came from LocAI closing a turn LocAI Voice kept open, whichever rule closed it.
   *Recommended: keep it off until `onit-b-spoken` shows no swallowed words; then decide whether to bring back the close
   for long complete questions (never the short pointing one).*
2. **Quitting an app takes your spoken "yes" as the approval** (bound to that one app for a minute; anything else
   cancels). There is no extra card. *Recommended: keep it.*
3. **A check-up you start yourself runs even when memory is under pressure;** only a check-up nobody asked for waits.
   *Recommended: keep it, so your probes are never stalled.*
4. **Your own Say automations still speak when Speaking up is Off** (they now wait for you and for TAI, and Stop drops
   them). The plan lists them under "Important"; your own instruction seemed to outrank the general switch.
   *Recommended: keep it.*
5. **TAI's own background work (his note about you, noticing, the brief) waits while memory pressure is "warning",**
   which your receipts show on about half of all turns, so his note may often come later. *Recommended: keep it and look
   at `onit-b-mac`'s held count.*
6. **The Mac's mute is not read in this build,** so a spoken line on a muted Mac is still also on the board and in a
   notification. *Recommended: accept for now; a later build can add a mute read.*
7. **Quiet hours** existed only per automation; Speaking up now has its own (off until you set them). *Recommended: keep.*
8. Still open from round 2: "What are you asking about?" is asked only for this/that/these/those (not "it"); after TAI
   has said something, "What is that?" costs one short on-device read first; is Remote access on? *Recommended: keep
   the first two as they are.* Carried from v6.8.7.3: "Ty" as TAI's name while talking over him; a full shelf refuses a
   lift; an unnamed object kept as "Object kept ⟨date⟩".

## Carried from v6.8.7.3, owner-accepted exceptions, inherited failures

Unchanged: see the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#carried-to-v6874) and its
owner-accepted exceptions 1–12. **Grid modernization stays OPEN and is not this build's work.**

## Escalations for the one milestone run

- **This round, on Linux (2026-11-17), last run on the code of the tip (`ad13d093`; the commits after it change only
  `BUILD_STATE.md` and this file):**
  - Typecheck and the production build (with the design lint): pass.
  - Probe kit tests: 312 of 312. Launcher tests for Gates 5–6 (`scripts/tai-standing/standing.test.mjs`): 7 of 7.
  - Script tests: 630 pass, 9 fail; the 9 are the five inherited Linux-only files (`brand-check`, `check-auth-invariant`,
    `grok-pwa-plugin`, `with-app-env`, `write-atomic`).
  - **Quick lane: ESCALATED (E1, E4, and UNCOVERED: probe step files and the new standing modules, which the probe tests
    and the new Gate 6 tests cover), not FAIL.** Two cases failed once inside a quick-lane run under load and pass alone
    twice each on the same commit: `v6873-replicator` ("a copy on the stage", Gate 5 run) and `v6862-gate-s-r1`
    ("LocAI senses stopped before answering", Gate 6 run). Timing, not this build's code; worth watching.
  - **Hand run of the deferred files this work touches:** round 3, 161 files: only the inherited ones fail
    (`tai-native-rail.tsx` does not build, `v6873-desk-routing.ts` two cases) and `tai-voice-bargein.ts`'s two Linux
    Swift-simulation cases (`v685.gate_b.scripted_reproduction` "known limit", `v685.closure.aligned_gate_capture_paths`),
    which fail identically on the untouched Swift; Gates 5–6, 38 files: all pass. Files that only report "needs Swift" were
    skipped: Ty's `native-apps-build` and `evals-package-build` cover them.
  - Swift: Apple's open-source Swift 6.0.3 compiled LocAI Voice's turn engine in the simulation (round 3's K1 scenario
    fails on the old engine and passes on the new). `BrokerCore.swift` (K4) and `VoiceModule.swift` use macOS-only APIs and
    were not compiled here.
- **Tests whose expectations followed this build's changes (none weakened or removed):** `v6874-floor.ts` (the
  early-close tests switch the rule on explicitly, since Ty turned it off), `v6874-checkpoint-a.ts` (the load record's new
  `ops`), `tai-tuning-workspace.tsx`, `v6863-test-lab-nav.tsx`, `tai-companion.tsx` (TAI's views now include Today and
  What TAI may do without asking), `onit-a-parts.test.mjs` (an injection key renamed for the `fm` step).
- **Protected promises kept by changing the code, not the test:** a late revision during a look stays one request, and a
  revision of the same audio never authorizes a second answer (`v6853-speech-turn-integrity.ts`); TAI appearing reads
  nothing from the launcher (`v6853-tai-host-lifecycle.tsx`: the standing layer starts 30 s after LocAI opens).
- **E3/E2 in this build (new or changed modules the lane cannot place):** `scripts/tai-standing/*`,
  `src/utils/tai/standing/*`, `memory/conversationNote.ts`, `floor/finishRule.ts`, `senses/pointingAsk.ts`.
- **Inherited, failing the same way on untouched `main`:** `tai-persona-registry.tsx`, `v686-macos27-readiness.ts`,
  `v6873-desk-routing.ts` (two cases), `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build), and the files
  that need Swift.

> **Historical copy.** This is `RESUME.md` as it stood on the candidate `a59f943d` (the last corrective, J1), before Gate 7 shortened it (house rule 12). It keeps the Linux test runs and the escalations of that round. The close is in [CLOSEOUT](CLOSEOUT.md); the live status is the repository root `RESUME.md`.

# v6.8.7.4 — On It

**LAST CORRECTIVE (J1) BUILT · CANDIDATE FOR THE CLOSE · STOPPED, WAITING FOR TY'S ONE `onit-close-jobs` RE-RUN · NOT RELEASED · NOT QUALIFIED.**
Base: `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`. **The candidate
is the tip of this branch** (named in the session report; nothing is pushed after it). Linux-verified only; J1 is not yet
proven on Ty's Mac. **Gate 7 (the close's documentation) is not started:** a separate session does it after this re-run.

Reports: [build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md) ·
[GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md) · [GATE_1](docs/build-contract/v6.8.7.4/GATE_1.md) ·
[GATE_2](docs/build-contract/v6.8.7.4/GATE_2.md) · [GATE_3](docs/build-contract/v6.8.7.4/GATE_3.md) ·
[Checkpoint A correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A_CORRECTIVES.md) ·
[GATE_4](docs/build-contract/v6.8.7.4/GATE_4.md) ·
[Checkpoint A2 correctives](docs/build-contract/v6.8.7.4/CHECKPOINT_A2_CORRECTIVES.md) ·
[Correctives round 3](docs/build-contract/v6.8.7.4/CORRECTIVES_ROUND_3.md) ·
[GATE_5](docs/build-contract/v6.8.7.4/GATE_5.md) · [GATE_6](docs/build-contract/v6.8.7.4/GATE_6.md) ·
**[Final corrections and the last corrective](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md)**.

## Where `f435c808` left the close (Ty's `onit-close` receipts, issue #101)

| Measure | `f435c80` | Target |
|---|---|---|
| Thinking turn | acknowledgment 1.2 s, **answer 3.95 s** | by 2 s / by 5 s: **met** |
| Qwen reading its prompt | 1.8 s | 1.5 s: **accepted as is** |
| Heartbeat | start-up, wake and speaking up pass | — |
| `fm` on-device | answered in 1.0 s | report only |
| Jobs | **NOT RUN** (`NO_JOB_TURNS_FOUND`); "Rewrite now" stuck on "Waiting" over five minutes, twice | written and delivered |

Settled on `940bfeea` and not re-run: spoken, continuity, check-up, desk, the Mac sense, the governor, light and follow-up.
Replies never heard for a week: 15.3% on `940bfeea` (mostly from before reasons were kept), unchanged here.

## This round (the last corrective): see [CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md#the-last-corrective-2026-11-17-after-tys-onit-close-receipts-on-f435c808)

**J1, cause named:** TAI's own note pass, once running, held the one heavy slot while it waited up to five minutes for the
Mac to be idle (never, with a conversation open), and nothing put it back for a job Ty asked for; the turn-token hypothesis
is not supported by the code. **Fix:** TAI's own heavy work is put back for a job Ty asked for, and a waiting job's card
says why it waits (a fixed code the probe reads). **The probe** `onit-close-jobs` is rewritten: one instruction, one y, a
line every 15 s, at most three minutes. **Grid items:** G10 (preflight passes), G9 (three flagged Swift blocks), G8
(registry and the probe's light instruction from `persona.ts`), G5 (energy-gate scenarios say ordinary words; the command
path is reported handled; needs Swift, not run here). Grid question 4 is carried to the post-Hub Desk build.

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

## Ty: what to run (about 4 minutes; you act for under one)

**Shut the sandbox VM down first.** GitHub Desktop: this branch, **Pull origin**. **Quit and restart LocAI** (the launcher
changed). Then one command. It asks you one thing: start a voice conversation with TAI, open **TAI › Memory** and press
**Rewrite now** on TAI's note, then answer **y**. Nothing to time: talk to TAI or don't. For up to three minutes it prints
the job's state and the line on its card every 15 seconds, then posts its receipt (you approve the post).

```bash
npm run probe -- --stage onit-close-jobs --sha $(git rev-parse HEAD)
```

The other three `onit-close` parts are not re-run: speed, heartbeat and week passed on `f435c808`, and this round changes
only the jobs queue's order of TAI's own work, a job's waiting line and the probe (the heartbeat, the voice and the
turns are untouched).

## Continue here (for a fresh session)

1. Read this file, `docs/HOUSE_RULES.md`, the plan, [CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md)
   and the `onit-close-*` receipts on issue #101 (`npm run probe:verify -- --sha <sha> --stage <stage>`).
2. Read first: the new `onit-close-jobs` receipt (code; `jobDone`, `jobDelivered`, `jobHeld`, `firstStartMs`, the
   `waitedFor…` flags, `ownPassRunningAtStart`, `jobBeforePart`).
3. If it passes, or its failure is sorted with Ty: Gate 7 (version 6.8.7.4, release notes, a 10-step hands-on list,
   `RESUME` and `BUILD_STATE` true). House rule 15 for anything else.
4. Never merge, dispatch the milestone grid, rebase or force-push.
5. Swift on Linux: Apple's open-source Swift 6.0.3 (allowed by Ty): `mkdir -p /opt/swift && curl -sS https://download.swift.org/swift-6.0.3-release/ubuntu2404/swift-6.0.3-RELEASE/swift-6.0.3-RELEASE-ubuntu24.04.tar.gz | tar xz --strip-components=1 -C /opt/swift`, then `/opt/swift/usr/bin` on `PATH`.
   **In this round's session the install was refused by the session's permission check**, so `tai-voice-bargein` (G5)
   was not run here; run it first when Swift is available.
6. `npm ci` fails in the cloud container on one package's download; `npm ci --ignore-scripts` works. The quick lane and
   the preflight need history: `git fetch --unshallow origin` (the preflight reads `9b9152cf`).
7. Ty is not a coder: plain English, verdict first; he pulls in GitHub Desktop and pastes commands.

## Merging (for whoever merges, not Ty's run)

Merging this branch into `main` is clean (simulated). Merging `claude/grid-modernization` after it then conflicts in one
file, `tests/live-session/v686-macos27-readiness.ts`, as the grid's question 9 expected: **take this branch's version.**
It is the grid branch's file word for word plus the count of three flagged blocks (G9). No other file conflicts.

## Questions for Ty

1. **In the re-run you no longer have to talk over the note straight away**, so whether a conversation turn holds the
   note and it resumes is *reported* on your Mac, not required (it is proven by the Linux tests). If you do talk to TAI
   while it writes, the receipt shows it. *Recommended: accept.*
2. **Grid question 4 ("Where do I start?" never gets the desk decision) is carried to the post-Hub Desk build**, as the
   planner set; nothing changed here.

## Carried from v6.8.7.3, owner-accepted exceptions, inherited failures

Unchanged: see the [v6.8.7.3 RESUME](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#carried-to-v6874) and its
owner-accepted exceptions 1–12. **Grid modernization stays OPEN and is not this build's work.**

## Escalations for the one milestone run

- **The last corrective, on Linux (2026-11-17), on the candidate's code:**
  - Typecheck and the production build (with the design lint): pass. `node scripts/preflight.mjs`:
    **`PREFLIGHT_METADATA_PASS`** (495 tests).
  - Probe kit tests: 321 of 321 (`onit-close.test.mjs` rewritten for the jobs part, and a run of the part on a fake
    launcher: one y, a line every 15 s, three minutes). Script tests: 643 pass, 9 fail; the 9 are the five inherited
    Linux-only files (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`, `with-app-env`, `write-atomic`).
  - Hand run of every test that reaches the changed code: 17 of 17 pass (`v6874-*` live-session and mounted-ui files,
    `tai-persona-registry`, `v686-macos27-readiness`, `governor-evidence-integrity`). New cases in `v6874-close.ts`:
    `j1_rewrite_now_is_never_held_by_tais_own_note_pass` (fails on `f435c808`'s queue, naming the cause) and
    `j1_a_waiting_job_says_why_it_waits_and_the_store_keeps_it`; the store's case in `scripts/tai-store/jobs.test.mjs`.
  - `tai-voice-bargein.ts` (G5): **NOT RUN here (needs Swift; the install was refused in this session).**
  - **Quick lane (against `main`): ESCALATED, not FAIL.** Every test it ran passed; 4 files report "needs macOS" (Swift).
    Escalations: E1 (`suites.ts`, changed on this branch against `main`), E2 and E3 (modules this branch changed, their
    protected tests run), E4 (selection 1,096 s against the 240 s budget: 132 protected tests ran, 162 deferred), UNCOVERED
    (51 probe step files the probe kit's own tests cover).
- **Earlier rounds' escalations** (E3/E2 modules, protected promises kept by changing code, Swift simulations): unchanged;
  see [CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md), the
  [round 3 report](docs/build-contract/v6.8.7.4/CORRECTIVES_ROUND_3.md) and the git history of this file.
- **Inherited, failing the same way on untouched `main`:** `v6873-desk-routing.ts` (two cases; grid question 4, carried),
  `tai-vision-evidence.tsx`, `tai-native-rail.tsx` (does not build; fixed on the grid branch), and the files that need
  Swift. `tai-persona-registry.tsx` and `v686-macos27-readiness.ts` now pass on this branch (G8, G9).

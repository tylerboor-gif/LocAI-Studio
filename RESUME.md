# v6.8.7.3 — Pick It Up

**IN DEVELOPMENT · NOT RELEASED · NOT QUALIFIED.** Base: `main` at `25e25e69d6082664695091c88fc5635abeda23ca` (the
v6.8.7.2 merge). Branch `claude/brave-fermat-w9igus`.
Plan: [build plan](docs/build-contract/v6.8.7.3/LocAI_v6_8_7_3_PICK_IT_UP_BUILD_PLAN_2026-11-13.md) (revision 2).
Previous build's status at close: [v6.8.7.2 RESUME](docs/build-contract/v6.8.7.2/RESUME_AT_CLOSE.md).

## State

Version 6.8.7.3. Every gate is built and verified on Linux. **Owner Checkpoint B is ready to run.** Nothing in this
build is proven on Ty's Mac except what his `pickup-a` receipt on `9ea94cd6` passed. No candidate is named.

| Gate | State |
|---|---|
| 0 Debts and housekeeping | Done. [Cleanup](docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md) · [debts](docs/build-contract/v6.8.7.3/GATE_0_DEBTS.md). Archive branch `archive/evidence-pre-v6873` (stays a branch; never merged). |
| 1 Conversation (D1, D9) | Done. [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [barge-in and probes](docs/build-contract/v6.8.7.3/GATE_1_BARGEIN_AND_PROBES.md). |
| 2 Memory and the Mac-side store (D2, D3) | Done. [Gates 1–2](docs/build-contract/v6.8.7.3/GATES_1_2.md) · [screen and skills](docs/build-contract/v6.8.7.3/GATE_2_MEMORY_SCREEN_AND_SKILLS.md). |
| 3 Say, and source pills (D4, D5) | Done. [Gate 3](docs/build-contract/v6.8.7.3/GATE_3.md). |
| A | Run by Ty on `9ea94cd6` (12 pass, 4 fail). Fixes pushed, not yet re-run: [Checkpoint A](docs/build-contract/v6.8.7.3/CHECKPOINT_A.md). |
| 4 Desk Lab performance (D6) | Done. [Gate 4](docs/build-contract/v6.8.7.3/GATE_4.md). |
| 5 The replicator (D7) | Done. [Gate 5](docs/build-contract/v6.8.7.3/GATE_5.md). |
| 6 Keeping objects (D8) | Done. [Gate 6](docs/build-contract/v6.8.7.3/GATE_6.md) · [store](docs/build-contract/v6.8.7.3/GATE_6_STORE.md). |
| 7 Close | Done. [Gate 7](docs/build-contract/v6.8.7.3/GATE_7.md): the Checkpoint B command and the ten hands-on steps. |

## Continue here (for a fresh session)

1. **Ty runs Owner Checkpoint B** ([Gate 7](docs/build-contract/v6.8.7.3/GATE_7.md)): pull in GitHub Desktop,
   restart LocAI, `npm run probe -- --stage pickup-b --sha $(git rev-parse HEAD)`, the ten steps, then "receipts are
   in". `pickup-b` holds every `pickup-a` step, so it also re-checks the Checkpoint A fixes.
2. **When he says so, read the receipt** from issue #101 (`npm run probe:verify`, or the GitHub tools) and any
   conversation exports he attaches. Sort each failure: this build, inherited, environment or probe. Fix one thing at
   a time, with the receipt naming the cause (house rule 15).
3. **If talking over TAI works on his Mac,** retire `apple-bridge` (`v683.b.apple_end_to_end`), as he agreed.
4. **If Apple's voice still speaks first,** read the "Reply voice" section of that conversation's export before
   changing anything in `scripts/locai-tai-services.mjs` (the first-audio limit) or the Pocket warm-up.
5. **Then name the candidate** (the branch tip; push nothing after naming it). Ty starts the sandbox Mac, dispatches
   the milestone grid on that SHA and decides the merge. Never dispatch the grid or merge.
6. Run `npm run test:quick` before each push (a fresh clone needs `git fetch --depth=200 origin main` first).

## What the sandbox Mac has shown

`sandbox-ci` on `1a590077` (Gates 0–5 and the Checkpoint A fixes): typecheck, build, the three native apps (so this
session's Swift compiles: `Voice/BargeIn.swift`, `Senses/ObjectLiftModule.swift`), LocAI Browser, the Swift-only test
files (including the barge-in scenarios and the Swift-versus-twin word rules) and every quick-lane test PASS. Its one
failure, `evals-package-build` (`FRAMEWORK_NOT_USED`: Apple's Evaluations is not visible to that Mac's compiler), is
that Mac's toolchain; it passes on Ty's Mac. The quick lane reports ESCALATED (E1, E4, UNCOVERED), answered by the
one milestone run. No sandbox result yet for the Gate 6–7 merge.

## Loose ends

- `preflight` still fails on 5 "removed" claims from the v6.8.7.2 Ollama removal (Question 2). The 30 undeclared
  claims are declared.
- Not built as the plan words it (Gate 5 report): TAI's orb turns when he looks, not at the lift; "I don't see
  anything in your hand" is shown, not spoken; the lift sound has its own switch (LocAI has no single mute); labels
  sit around the copy's edge, not at positions.
- A kept object put back on the stage shows its saved notes; TAI does not look at it again (the launcher only sends
  cut-outs lifted in the current run).
- `pickup-b` has no step that keeps, recalls and deletes on the real stage; `pickup-objects` proves the store through
  the launcher, and hands-on step 10 covers the stage.
- Object phrases are caught in the local voice options only, not in Grok or Gemini Live sessions.
- `scripts/qualification/v6863-ui-interactions.cjs` drives the old stepped automation builder. Nothing runs it.
- A Say with no LocAI window open: a later build (Ty's answer).
- `docs/TEST_DISPOSITION.md`: section counts are current; the grand totals at the top were stale before this build.

## Questions for Ty

1. **Apple's voice at the start of a session.** Not fixed, on purpose: the record didn't say why Pocket was late. It
   does now ("Reply voice" in a conversation's export). If it happens again, export that conversation and attach it.
   Memory was tight during your run (2.4 GB available), the likeliest cause.
2. **Five old Ollama claims.** The claims register still lists four `v6833.ollama.*` claims and `governor.evidence`
   for test files that no longer make them. May I mark those five retired, so `preflight` passes?
3. **The probe-only memory route, in plain words.** To prove "an unused memory fades after 30 days" without waiting,
   the memory probe asks LocAI to age one memory. LocAI agrees only for a memory the probe itself just made and
   marked; it can't touch a real one. Left in, as built. Say if you'd rather have it behind a setting.
4. **Voice while a copy is enlarged.** After TAI's first answer, the next thing you say (within two minutes) also
   carries the picture to the local model, whatever you ask. Limit it to "what is this?" and "read the label"?
5. **Lifting.** A second lift becomes the other side of the copy on the stage (put the first on the shelf to lift
   something else), and a full shelf refuses a new lift. Both right?
6. **Keeping.** An unnamed object is kept as "Object kept ⟨date⟩"; "keep this object" also keeps a copy that isn't
   enlarged; "show me my ⟨name⟩" recalls only when a kept object matches; the drawer shows pictures for the 40
   newest. Say if any should differ.
7. **Text read on an object.** The cut-out passes through LocAI's private exchange folder for that one read and is
   deleted at once. Acceptable under "frames aren't saved"?

## Owner-accepted exceptions (carried unchanged from v6.8.7.2)

1. Native Hands on real Chrome was not demonstrated on Ty's Mac (LocAI Browser replaces it).
2. Gate 8 real parking booking: deferred, not run.
3. Shortcut creation: deferred.
4. Apple model retained-history and image-token accounting: unknown.
5. Model eval case 1 (arithmetic): both models missed it; informational only.
6. R3's stricter assertion in `v686-iphone-senses.ts`, and display capture cropped to the window.
7. Exceptions inherited from v6.8.6.6.
8. **apple-bridge `v683.b.apple_end_to_end`** fails only on Ty's Mac.

**Inherited:** five Linux-only script test failures (`brand-check`, `check-auth-invariant`, `grok-pwa-plugin`,
`with-app-env`, `write-atomic`). **Environment only:** `gallery-radial-preview` needs commit `94815e99` (shallow clone);
Swift files are NOT RUN without `swiftc`.

Full text: [v6.8.7.1 RESUME at close](docs/build-contract/v6.8.7.1/RESUME_AT_CLOSE.md#owner-accepted-exceptions).

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts`, `scripts/quick-lane.mjs`, `package.json` and `package-lock.json` (version 6.8.7.3).
- **E4:** `sessionProtocol.ts` changed (answered model, context record, sources): the selection exceeds 240 s.
- **E2/E3:** `scripts/tai-store/telemetry.mjs`, `scripts/tai-store/triggers.mjs` (the Say action, late reminders), `scripts/tai-native/consent.mjs` (objectLift), `scripts/locai-tai-services.mjs` (kept-objects routes), `scripts/heal/remote-lane.mjs` (checkpoint zip), cloud lanes, memory store, the quota read, preference modules.
- **Deleted code:** `scripts/check-current-authority.py` (paperwork script, D10).

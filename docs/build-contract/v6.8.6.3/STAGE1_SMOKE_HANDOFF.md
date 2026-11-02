# v6.8.6.3 — Stage 1 owner smoke handoff (Gate S, round 1)

**QUALIFICATION IN PROGRESS / NOT RELEASED.** Stage 1 (Gate 0, Gate A, Gate B) is built. The temporary smoke panel is in place. The builder is **STOPPED** until the owner runs smoke sections **A, A2, A3, A4 and B** and pastes the results back. Stage 2 (Gate C, the Tailscale probe script, §6.0 A02, then Gate D) must not start until then.

Branch `claude/elegant-bell-w7ohxz`. Baseline `d7af9b9`. Commits:
- Gate 0
- Gate A: `9741708`, `0ffa028` and `a7565f8`
- Gate B: `2f919fb`
- Gate S: the commit that adds this file

## How the owner runs the Stage 1 smoke (Mac)

1. Pull this branch. Start LocAI the usual way (launcher plus Vite) and open **Hub → Test Lab → TAI Companion**.
2. Open the fold **"v6.8.6.3 Smoke (temporary)"** at the bottom of the conversation.
3. Run each section with **Run section**, or one check at a time with **Run**. The sections don't depend on each other.
   - While a scripted check is talking to TAI, keep your hands off. The microphone is held during the check.
   - Some checks need you to start a session first; each check's text names the mode.
   - **A.2**: first choose a Qwen voice with "Use as TAI's voice", then reload and restart LocAI.
4. For the checks marked **Needs owner look**, tap **Pass**, **Fail** or **Unknown** under the check. These are A.2, A4.3, B.1 and B.3 in the dry run.
5. Tap **Copy results** (or **Save results**) and paste the JSON back with anything you noticed, in your own words.
   - Calendar checks B.x include TAI's reply text, so KNOWN-DATE-01 can be judged.
   - Also confirm the Swift build compiles. `VoiceModule.swift` gained AVAudioUnitTimePitch for Qwen speed; this is an owner-Mac VERIFY, because it can't compile on Linux.

## What was verified in this container ($0, fixtures only)

- Typecheck is clean.
- `node scripts/preflight.mjs` passes.
- Impacted sweep: **all 172 files in 17 suites passed**.
  - Selection: files whose recorded inputs include a changed code path, plus the new tests.
  - Not a full grid. The full grid was explicitly excluded.
- `tests/live-session/v6863-smoke-panel.ts` drives every Stage 1 check through the real panel runner. It uses the fixture launcher, the fixture Qwen worker, fixture LocAI Voice and the fixture calendar.

Dry-run statuses:

| Status | Checks |
|---|---|
| Pass | A.1, A.3, A2.1–A2.4, A3.1, A4.1, A4.2, B.2, B.4 |
| Needs owner look | A.2, A4.3, B.1, B.3 |
| Unknown | B.5 |

B.5 is Unknown because the fixture router doesn't classify that phrasing as a calendar question. The real Mac decides it.

## Open / known issues to carry into the next session

1. **Screenshots are incomplete.** `docs/build-contract/v6.8.6.3/screens/` holds 15 light-theme images at 1440 and 800 from an interrupted re-capture. `index.json` may be partial.
   - Re-run all three steps:
     - `node docs/build-contract/v6.8.6.3/screens/fixture-launcher.mjs`
     - `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5179 --strictPort`
     - `node docs/build-contract/v6.8.6.3/screens/capture.cjs http://127.0.0.1:5179`
   - This gives both themes at 1440/800/390. Then write `screens/README.md`, modeled on v6.8.6.2's.
   - The earlier full run (before the last CSS fix) had no page errors and no horizontal overflow.
2. **Screenshot findings fixed just before the stop.** They have not yet been re-checked with fresh screenshots:
   - The Reliability card now pluralizes ("1 action" / "2 actions"); it used to say "action(s)".
   - The "Wait for TAI's voice" menu is capped at 420 px. It used to stretch across the whole card.
3. **The 390 px layout is cramped (pre-existing, not changed by this build).**
   - The app's left sidebar stays 224 px wide at phone width, so Test Lab content gets about 100 px. Diagnostics cards render about 66 px wide at 390.
   - v6.8.6.2's screenshots have the same constraint. Record it as a pre-existing finding, not a v6.8.6.3 regression.
4. **The floating TAI presence** (the orb with Restore/Move/Close) overlaps the top-right of some cards in the screenshots. This is existing behavior, recorded for context.
5. **The plan-intent claim is registered.** `v6863.smoke_panel` is in `SUITE_INTENT`, in `CLAIM_MATRIX.md` and in the 6.8.6.3 manifest (`suites.ts`).
6. **Carry-forward, not done:** "start routing while speech finalizes" (§3.5) was not implemented. Decide in Stage 2 or record it as deferred.
7. **Temporary code that must go only at Gate H, and only when the owner says so:**
   - `src/utils/tai/v6863Smoke.ts`
   - `src/components/TaiSmokeV6863.tsx`
   - the smoke fold in `TaiConversation.tsx`
   - `smokeHost` and the `v6863SmokeFold` prop in `TaiAppHost.tsx`
   - `holdSpokenInput` / `spokenInputHeld` in `sessionController.ts`
   - the `.tai-v6863-*` CSS
   - the fixture-only `LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY` in `tests/support/qwen-worker-prefill-fixture.py`
   - the test `v6863-smoke-panel.ts`, together with its claim and manifest entry
8. **KNOWN-DATE-01** stays "possibly addressed" until the owner confirms it from the B reply text.
9. **Owner-Mac VERIFY items:**
   - the Swift time-pitch compile and its sound at 0.75×, 1.0× and 1.5×
   - real `status.cancels` records and probe results in Qwen health
   - APC `cachedPromptTokens` values
   - a cold start with no Apple voice, and no voice switch mid-reply
   - standing consent surviving a restart

## Resume steps for the next session

1. Read this file, `HANDOFF.md`, `PROGRESS.md` (decisions D-01…D-15) and the owner's pasted smoke JSON.
2. Fix any smoke failures as Gate S round 2: bump `SMOKE_ROUND` in `v6863Smoke.ts` and re-run the impacted sweep, typecheck and preflight. Push, then STOP again if anything changed that the owner must re-check.
3. Finish open items 1–2 (screenshots and README). Fold the results into `PROGRESS.md`, `V6_8_6_3_CHANGELOG.md` and `CLAIM_MATRIX.md`.
4. Only once the owner accepts Stage 1, start Stage 2:
   - Gate C.
   - Then give the owner the **Tailscale probe script for the Mac** (it shows which identity headers `tailscale serve` sets and whether it strips client-supplied copies), *before any remote code*.
   - Then §6.0 A02, then Gate D. STOP for C, D0 and D.

Rules that stay binding:
- the §0.3 lessons
- preflight green at every gate, and push at every gate
- no paid calls and no full grid
- no rebase or force-push
- no PR unless asked

# v6.8.6.3 — Stage 1 owner smoke handoff (Gate S, round 2)

**QUALIFICATION IN PROGRESS / NOT RELEASED.** Round 1 (Nov 2) found real defects; the round 2 corrective reissue (CORR-01…07) is pushed on `claude/elegant-bell-w7ohxz`. The builder is **STOPPED**. Stage 1 is **not** accepted; Stage 2 (Gate C, the Tailscale probe, Gate D) has not started.

- Round 1 evidence, kept exactly as observed: [PROGRESS.md › Gate S round 1](PROGRESS.md#gate-s-round-1-owner-smoke-evidence-nov-2-2026-retained-as-recorded).
- What changed and why: [PROGRESS.md › Gate S round 2](PROGRESS.md#gate-s-round-2-corrective-reissue-nov-3). Claims: [CLAIM_MATRIX.md](CLAIM_MATRIX.md).
- **No need to repeat** A2.1, A2.2, A.3, B.1, B.2 or B.3 (accepted in round 1; nothing they depend on changed in a way their round 1 runs did not cover). B.2's runner now also requires LocAI Senses to be running; re-run it only if you want that extra proof.

## Before you start (Mac)

1. Pull the branch and start LocAI the usual way (launcher + Vite). Open **Hub → Test Lab → TAI Companion**.
2. **Native Swift build.** `VoiceModule.swift` (time-pitch for Qwen speed) has never been compiled on a Mac. In Terminal, in the LocAI folder:

   ```bash
   npm run tai:native-build
   ```

   Then confirm in Diagnostics › Native apps that LocAI Voice and LocAI Senses build and start. If the build fails, paste the last 30 lines of its output.
3. The smoke panel is the fold **"v6.8.6.3 Smoke (temporary)"** at the bottom of the conversation. It now says **round 2**; round 1's results stay in your browser under their own key and in the JSON you already pasted.

## Round 2 checks, in recommended order

1. **Check Readiness (R.1).** With *no* session running, choose **Qwen + Apple Intelligence** and your Qwen voice. Click **Check Readiness** in the rail (or R.1's **Run**). Expect: LocAI Senses and Voice running afterwards, Qwen ready or warming, TAI's voice ready or warming, calendar consent reported (not changed), "Microphone · Not opened", and **no conversation started** (the orb stays at rest, the mic indicator off). Mark anything whose reason is untrue.
2. **Typed composer (R.2).** Stop any session. Type `What is 12 plus 30?` and press **Enter**; then type another question and click **Send**. Both should be answered with the microphone off. Also try once right after a fresh LocAI start. If something cannot be sent, your text must stay in the box with a reason. Answer R.2 Pass/Fail.
3. **Qwen voice (A.2, A4.1–A4.3).** Quit and restart LocAI; start Qwen + Apple Intelligence with your Qwen voice; run A4.1 straight away (cold start, no Apple voice), then A4.2 (sentence gaps ≤ 400 ms), then A4.3 (speed 0.75× / 1.0× / 1.5×: listen for slower/normal/faster with the same pitch). Answer A.2 by ear.
4. **Held voice recovery (R.3).** Quit and restart LocAI, start Qwen + Apple Intelligence with your Qwen voice, and run R.3 *immediately* (before Check Readiness or anything else loads the voice). It sets "Wait for TAI's voice" to 1 s for one reply and puts your setting back. Expect: the reply's **text is shown**, TAI goes back to resting, and a second turn is answered. If R.3 says *Blocked: already loaded*, the voice was warm; that is not a failure (repeat after a restart if you want the proof). Its export includes the voice diagnostics (why audio was held, with the launcher's detail): please paste them, they are how the Mac-only cause of round 1's `slow-first-audio` will be found.
5. **Latency (A3.1).** Session with TAI's voice ready. Run A3.1 (four samples: small talk, math, two pinned Qwen turns). Each sample counts only if the intended brain answered; automatic Apple Cloud is off *in memory* for this check only. Targets: ≤ 2.5 s (Apple/LocAI-rule turns), ≤ 4.5 s (Qwen) to first audio. A miss is reported with a cause category.
6. **Calendar model tool (B.5, then B.4).** Let TAI decide on, calendar reading on. B.5 asks "What appointments are coming up tomorrow?"; it passes **only** with a real tool receipt (Apple's calendar tool ran through LocAI's dispatcher). B.4 compares that with the host-first answer.
7. **Cloud safety (A2.3, A2.4).** Run after the above. Your stored cloud settings are **never touched**: the damaged record (A2.3) and Zero-egress (A2.4) exist in memory only, and any cloud request is stopped before it could leave this Mac. Pass needs zero cloud runs and zero attempts.
8. **Visual.** TAI's settings rail on a local card (Qwen + Apple Intelligence): **Ambient listening** should sit directly under Apple Cloud / Escalate automatically, in the same gray card with a right-hand switch; "Wake phrases and time" is a fold below it. Check light and dark theme. Background presence stays in the rail below Check Readiness, working as before.

Then **Copy results** (or **Save results**) and paste the JSON back with anything you noticed.

## What was verified in this container ($0, fixtures only)

Not a Mac. Nothing here proves real Qwen audio, native Swift compilation, AVFoundation time-pitch or macOS readiness.

- Typecheck clean; preflight; lint with no new errors in touched files (vs the starting commit).
- `tests/live-session/v6863-r2-corrections.tsx`: 6 regressions, one per correction area (held reply through the real adapter + controller + reducer; mounted composer → typed path → controller → responder with no microphone; readiness; routing/tool scope; smoke verdicts and cloud isolation; ambient card).
- `tests/live-session/v6863-smoke-panel.ts` dry run of every round 2 check against the fixture launcher. Dry-run statuses: R.1 Needs owner look (fixture voice warming, calendar off), R.2 Needs owner look, R.3 Blocked (voice already warm), A.1 Pass, A.2 Needs owner look, A.3 Pass, A2.1–A2.4 Pass, A3.1 Pass (all four samples on the intended route), A4.1/A4.2 Pass, A4.3 Needs owner look, B.1 Needs owner look, B.2 Pass, B.3 Needs owner look, **B.4 Unknown and B.5 Fail** — honest: the phrasing now reaches Apple as a calendar question by LocAI's rule, but the fixture Apple model never calls tools, so no receipt exists and no PASS is given. The real Mac decides.
- Focused change-impact sweep: see PROGRESS.md "Change-impact ledger".

## Known risks / Mac-only unknowns

- Why Qwen3-TTS missed its first-audio deadline on the Mac (round 1 A2.3) is **unknown**; round 2 instruments it, it does not guess.
- Whether Apple's model actually calls `calendar_read` for "What appointments…" on macOS (B.5) is unproven until your run.
- Real-Mac latency (A3.1) and sentence gaps (A4.2) are owner-Mac targets; fixture timings prove nothing.
- Typed turns started with no microphone show "Transport connected · microphone off". If you later want to talk, use the mic control as usual (it starts listening explicitly).
- The 390 px cramped sidebar is pre-existing and not addressed.

## Temporary code (removed only at Gate H, when the owner says so)

`src/utils/tai/v6863Smoke.ts`, `src/components/TaiSmokeV6863.tsx`, the smoke fold in `TaiConversation.tsx`, `smokeHost` and `v6863SmokeFold` in `TaiAppHost.tsx`, `holdSpokenInput` in `sessionController.ts`, the `.tai-v6863-*` CSS, the fixture-only `LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY`, `v6863-smoke-panel.ts` with its claim, and the round 2 smoke seams `setCloudPrefsIsolation` (`cloudPrefs.ts`) and `setCloudTransportIntercept` (`cloudLane.ts`).

## Resume steps for the next builder session

1. Read this file, `PROGRESS.md` (D-01…D-19, round 1 evidence, round 2) and the owner's round 2 JSON.
2. Fix only what round 2 shows broken (bump `SMOKE_ROUND`), lightweight change-impact qualification (D-16). Push, STOP again if the owner must re-check.
3. Only after the owner accepts Stage 1: Gate C, then the Tailscale probe script for the Mac before any remote code, then §6.0 A02 and Gate D. STOP for C, D0 and D.

Binding: no paid calls, no full grid, no rebase or force-push, no PR unless asked, no merge/tag/release.

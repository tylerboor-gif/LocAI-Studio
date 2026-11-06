# v6.8.6.3 — Stage 1 owner smoke handoff (Gate S, round 3)

**CANDIDATE / OWNER VALIDATION PENDING. QUALIFICATION IN PROGRESS / NOT RELEASED.** The round 3 corrective reissue is pushed on `claude/elegant-bell-w7ohxz`. The builder is **STOPPED**. Stage 1 is **not** accepted; Stage 2 (Gate C, the Tailscale probe, Gate D) has not started.

- Evidence kept exactly as observed: [round 1](PROGRESS.md#gate-s-round-1-owner-smoke-evidence-nov-2-2026-retained-as-recorded), [round 2 and your Qwen TTS diagnostic](PROGRESS.md#gate-s-round-2-owner-smoke-evidence-nov-3-2026-retained-as-recorded).
- What changed and why, with VERIFIED / HYPOTHESIS / UNKNOWN: [PROGRESS.md › Gate S round 3](PROGRESS.md#gate-s-round-3-corrective-reissue-nov-3-candidate). Claims: [CLAIM_MATRIX.md](CLAIM_MATRIX.md).

## No need to repeat

Accepted, and nothing they depend on changed: **A2.1, A2.2, A.3, B.1, B.2, B.3** (round 1), **R.2, B.3, A2.3** (round 2). Re-run only what is listed below. Your standalone Qwen TTS diagnostic is complete: no need to run it again.

## Before you start (Mac)

1. Pull the branch and restart LocAI the usual way (launcher + Vite), so the new voice engine code is running. Open **Hub → Test Lab → TAI Companion**.
2. If you never ran it: `npm run tai:native-build` (VoiceModule.swift has still not been compiled anywhere but your Mac). If it fails, paste the last 30 lines.
3. The smoke fold **"v6.8.6.3 Smoke (temporary)"** now says **round 3**; rounds 1 and 2 keep their own results.

## Round 3 checks, in order (affected behaviour only)

1. **Check Readiness, one button (R.1).** No session running. Choose **Qwen + Apple Intelligence** and your Qwen voice. Click **Check Readiness in the composer** (there is no other one now; the rail only shows the report). Expect the same per-part report in the rail and in the composer's status: a new first line *Selected option*, LocAI Senses and Voice, Qwen, Apple Intelligence, **TAI's voice**, calendar consent, "Microphone · Not opened"; no conversation started. TAI's voice now says *Ready* only after a real test phrase in that voice, with how long ago and how fast; *Loaded, not yet heard* is not ready. Then run R.1 from the panel: it presses that same button.
2. **Qwen voice from a cold start (A4.1, then A4.2).** Quit and restart LocAI. Start Qwen + Apple Intelligence with your Qwen voice and run **A4.1 straight away**. Then, in the same session, A4.2. **Acceptance (by ear):** the first sentence in your Qwen voice on **five consecutive replies** after a cold start and mid-conversation, with no Apple voice, no lost reply and no stuck session. Please also try one reply after leaving TAI idle for more than 10 minutes (the voice model unloads then).
   - If a first sentence is still late, you should now hear the **rest of that reply in your Qwen voice** (round 2: the whole reply stayed silent). That is still a FAIL for the 5-of-5 criterion; say so.
   - Either way, open **Diagnostics › Reliability & speed › Voice synthesis (last 10)** and click **Copy voice receipts**, then paste them. They show, per sentence, queue wait, model load, first audio against its limit, whether Qwen chat was generating, and when LocAI Voice started it. A4.1's export carries them too.
3. **Held voice recovery (R.3).** Quit and restart LocAI, start Qwen + Apple Intelligence with your Qwen voice, run **R.3 immediately**. Expect: the held sentence's text shown, no Apple voice, TAI back to resting, a second turn answered. Later sentences of that reply may now be heard in your Qwen voice. *Blocked: already loaded* means the voice was warm (not a failure).
4. **Unrelated question, no personal data (A2.4).** Re-run A2.4 (its third prompt is round 2's sidechain-compression question). Egress verdict as before, plus a separate **leastPrivilege** fact: it must say *Pass: no personal-data read*, with any refused tool calls listed as `not-relevant`. Then ask TAI one calendar question and one about a Project's files the usual way, to confirm legitimate reads still work.
5. **Calendar tool (B.5, then B.4).** Let TAI decide on, calendar reading on. B.5 as before (passes only with a real tool receipt). B.4 now runs the **tool sample first**, then host-first, and lists each sample's class (host-first read, Apple called the tool, Apple answered without it, fallback answered, first audio measurable). A comparison is reported only if the tool really ran; otherwise B.4 stays *Unknown*, with no PASS made up.
6. **Typed math (optional, R.2 follow-up).** Type `What is 12 plus 30?`: the answer should come without date or memory commentary.
7. **Visual (dark theme).** On a local card in the settings rail, the Ambient listening card in **dark theme** (light theme was verified in round 2). Background presence is unchanged and stays in the rail.

Then **Copy results** (or **Save results**) and paste the JSON back with anything you noticed.

## What was verified in this container ($0, fixtures only)

Not a Mac. Nothing here proves real Qwen audio, Metal/MLX timing, native macOS audio, Swift compilation or macOS readiness.

- Typecheck; preflight (383); version and authority checks; lint with no new errors.
- `tests/live-session/v6863-r3-corrections.tsx` (new, 5/5): receipts and verified readiness through the real launcher routes; a reply heard after its first sentence was held; one Check Readiness; least-privilege tool gating, memory skip and no date line on simple turns; calendar sample classes.
- `tests/live-session/v6863-voice.ts` (changed, 6/6): wait mode no longer mutes the reply; the held job completes with a receipt.
- `tests/live-session/v6863-smoke-panel.ts` (unchanged, 8/8): the round 3 dry run. B.5's fixture Pass and B.4's fixture Fail come from the fixture's wording and timing rules and mean nothing about your Mac.
- 15 directly impacted existing files run once, all runnable assertions passing; 2 Swift assertions blocked (no `swiftc` here). Details: PROGRESS.md.

## Known risks / owner obligations

- **The 3 s first-sentence limit versus your measured cold path** (load 1.5–4.4 s plus a first generation of 0.9–1.9 s): this reissue makes a miss visible and recoverable but does not change the limit. If the receipts confirm the cold path, deciding what TAI should do then (for example, a longer first-sentence wait only while a load is demonstrably in progress, or a longer idle unload) is yours. See PROGRESS.md "Flagged to the owner".
- Whether Qwen chat and Qwen TTS contend on the GPU is **unmeasured**; the receipts now record it per sentence. No extra script is needed unless the receipts leave it open; then I will send one bounded, copy-and-paste script first.
- The tool gate decides relevance from the request's words. A legitimate calendar or project question phrased without such words would be answered without the tool; please report any you hit. Owner read shortcuts are not gated by it.
- Check Readiness's warm-up may now speak one short test phrase into the voice engine (not played aloud) when the voice is loaded but unheard.
- The A2.3/A2.4 total times (≈ 53–58 s) have no measured cause and were not changed.
- The 390 px cramped sidebar is pre-existing and not addressed.

## Temporary code — removed at Gate H (Nov 6, 2026)

`src/utils/tai/v6863Smoke.ts`, `src/components/TaiSmokeV6863.tsx`, the smoke fold in `TaiConversation.tsx`, `smokeHost` and `v6863SmokeFold` in `TaiAppHost.tsx`, `holdSpokenInput` in `sessionController.ts`, the `.tai-v6863-*` CSS, the fixture-only `LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY`, `v6863-smoke-panel.ts` with its claim, and the smoke seams `setCloudPrefsIsolation` (`cloudPrefs.ts`) and `setCloudTransportIntercept` (`cloudLane.ts`). The voice receipts and the Diagnostics table are product diagnostics, not temporary. Gate H removed the temporary panel, fold, runner, spoken-input suppression hook, fixture identity bypass and panel CSS. The two cloud isolation/interception seams remain test-only because the focused round-two safety suite still consumes them. Historical receipts remain preserved.

## Resume steps for the next builder session

1. Read this file, `PROGRESS.md` (D-01…D-24, rounds 1–3) and the owner's round 3 JSON and voice receipts.
2. Fix only what round 3 shows broken (bump `SMOKE_ROUND`), within the lightweight qualification policy (D-16, D-20). Push and STOP again if the owner must re-check.
3. Only after the owner accepts Stage 1: Gate C, then the Tailscale probe script for the Mac before any remote code, then §6.0 A02 and Gate D. STOP for C, D0 and D.

Binding: no paid calls, no full grid, no rebase or force-push, no PR unless asked, no merge, tag or release, no version bump.

# v6.8.8.2 "Sleep" - close

**NOT RELEASED · candidate.** Built and checked on Linux and the sandbox Mac's CI. Nothing here is proven on Ty's Mac until his pass below. The milestone grid has not been run.

Candidate: the branch tip, named by its SHA in the pull request (house rule 14: nothing is pushed after it is named). Branch `claude/gifted-mayer-yywhg7`, from `main` at `90b04da1`. PR: the one pull request from this branch to `main`.

## Ty's verification list (total about 40 min today, about 5 min next morning, plus an optional 10 min check-up)

1. **Pull and restart (about 5 min).** Pull the tip in GitHub Desktop, run `npm install` (the lock changed), restart LocAI (`npm run dev` in Terminal).
2. **Probes (about 6 min).** `pcc-1`, then `sleep-1` (`npm run probe -- --stage sleep-1 --sha <tip>`). Both post to #101.
3. **The mic chain, by voice (about 5 min).**
   - "When do the Steelers play next?"
   - Then "Is the Shure SM7B a good microphone?" Look for a fresh answer or lookup about the mic, not Steelers pages.
   - If she offers a search, "Sure." She searches the mic, and the bridge line names the mic.
   - "It's a Shure SM7B." She answers from what she knows; no "my notes don't mention it".
4. **Looks (about 3 min).**
   - "What am I holding? Use the tyPhone camera" in one breath: no "which camera", no black frame.
   - "What am I holding?" again: the same camera, no question.
5. **Labels (about 3 min).** Where the private cloud answered, no "Qwen" in TIA Activity, under the big orb, in the route reasons, or in the receipts.
6. **Mini (about 1 min).** Open the composer; the ideas pill stays in front of the ring.
7. **Echo (about 5 min).** A few minutes of normal talk on the Mac mini speakers. None of her words show up as his; he can still interrupt her at his normal gain (TIA Tuning's meter shows `echoFloorMilli` and `ownerRelativeMilli`).
8. **Sleep (about 5 min today, about 5 min next morning).**
   - Today: Health › Sleep › Run sleep now. The line shows what it looked at, and which brains.
   - Next morning: any learned change shows on the pill with its replay score (lessons) or evidence (pins) and Undo. Run `sleep-1` again to compare.
9. **Optional (about 10 min).** Decision Lab › Skills › Check-up · Private cloud (about 41 calls), to confirm t02, w03, w04, i01 and i04.

Send back: the probe receipts (they post to #101), the session transcripts and turns export for items 3 to 7, and the check-up CSV if you run item 9.

## Ty's results

To come. Nothing below is claimed on Ty's Mac.

His earlier results are recorded in PLAN.md ("Changes after Gates A and C", "Changes after Gate B", "Changes after the 31d8c065 check") and in the Gate A section below. They were on earlier tips, not this candidate.

## Each gate's state

"Built" means built, pushed and checked on Linux, with the sandbox Mac's CI as the full check, read after each push. Gates A to E's reports are on the archive branch (see [The archive](#the-archive)). Gates F and S's reports stay here.

- **Gate A, measuring Apple's private cloud (`fm serve`), plus A1b: built.** Ty's `pcc-1` on `c2f7a714` passed the stop rule (below). Report: on the archive branch, `GATE_A.md`.
- **Gate B, the private cloud as the deep brain: built, then changed on Ty's 11-25 rulings (B6 to B10, F1 to F6, R1 to R7).** Report: archive branch, `GATE_B.md`.
- **Gate C, leftovers: built.** Each with its cause named from code. Report: archive branch, `GATE_C.md`.
- **Gate D, the sleep pass (consolidation, learning with replay, pins, lessons, the watchdog): built.** Report: archive branch, `GATE_D.md`; Gate S carries on from it.
- **Gate E, delivery (the pill, Mini's conversation, "what's waiting?", "Save this", Help): built.** Report: archive branch, `GATE_E.md`.
- **Gate F, Ty's 11-26 pass (web follow-ups and offers, "I don't know", repeated lines, echo and barge-in, looks, brain names, the pill): built.** [GATE_F](GATE_F.md). The Swift values (barge-in thresholds, warmed retry) are Mac-only.
- **Gate S, why six passes changed nothing: built.** Rolling 7-day window, wider signals, the private cloud drafting lessons and merges, `sleep-1`. [GATE_S](GATE_S.md). What a night changes is Mac-only.

Known failing, not from this build: `tests/hub-execution/v6875-gate8.ts` and `tests/hub-execution/v6821-contained-profile.ts` (in `KNOWN_FAILING`, for the later Hub build).

## Answers to questions

Every "Questions for Ty" in Gates A to F and S. **Answered** says who and when. **Default kept** means the builder's default stays as built until he says otherwise; it is not a yes.

### Gate A
1. Port 8896 for `fm serve`: **answered, kept** (Ty, 11-25: "all Gate A and Gate C defaults stand").
2. `fm serve` starts whenever LocAI runs on macOS 27 (`LOCAI_PCC_SERVE=off` turns it off): **kept** (same).
3. At most 2 private-cloud calls at once: **kept** (same).
4. The probe spends about 10 calls: **kept** (same).
5. A1b spends one call at each start to prove the route: **kept** (same).
6. Closing the "LocAI private cloud" window leaves the private cloud off until Restart: **kept** (same).

### Gate B
1. Deep prompts trimmed to 32,000 characters: **replaced** by Ty's ruling B8, 64,000.
2. Keep Qwen loaded if his cold load is over 8 s: **moot.** Qwen stays unloaded unless Ty picks him (B7). His cold load was 12,006 ms.
3. "Think harder" still uses the Shortcut: **replaced** (B9): it is a per-turn override read by the typed decision.

Gate B, after the first check:
1. Where her voice plays: **answered (Ty, 11-25)**: the Mac mini's built-in speakers, sometimes AirPods.
2. The `request` field: **answered**: keep, and fix its hold misread (R5).
3. Pictures: **answered**: `pcc1-image` said IMAGE_TAKEN, so pictures go to the private cloud (Apple on device the fallback).
4. The lookup bridge waits 2 s: **answered**: keep, and fix its wording (R7).
5. "Think harder" in Apple Intelligence or Qwen alone no longer reaches the private cloud: **answered**: accepted.
6. F4 covers the deep seat's hand-up only: **answered**: keep (his "go ahead" after her offer is his yes). Gate F's F1.3 extends the exception to an accepted offer from either seat.

Gate B, R1 to R7: all three **default kept**: (1) a late continuation joins its turn only inside the 4 s late-final window and only when no picture was captured for the first half; (2) the model reader for "which camera?" runs only while a camera question is pending; (3) her last two replies are kept for the echo judge.

### Gate C
1. Wait for a late decision up to 4,000 ms in all: **default kept.**
2. Settle bound of 1,400 ms (it was 6,000): **default kept.**
3. LocAI's other rule lines stay in history; only reminders, briefs and statuses are marked as host text: **default kept.**
4. The "Stretch your legs" automation is left as it is: **kept** (Ty, 11-25: Gate C defaults stand). He may still want it removed.
5. The `aside` rule (a reply that is only a bracketed note is not said): **default kept.**
6. The check-up runs Qwen under her real instructions: **default kept.**
7. A shorter about-Ty description: **answered (Ty, 11-25): no change.** It saves 21 ms.

### Gate D
1. How often: **answered (Ty, 11-25): at most one pass every 4 hours.**
2. A merge keeps the stronger memory's own words: **answered: agreed.**
3. A known memory used in a reply he corrected or re-asked fades in 30 days, not deleted: **answered: agreed.**
4. D4 to D7: check-ups run the base router, and decision records name the lessons revision; a pin needs at least 5 turns and 30% friction in a day; the guardrail set is not part of the replay: **default kept.** (Gate S lowered the pin bars and recall fit: see its S2b.)

### Gate E
1. "Keep" on a sleep change, beside Undo: **answered (Ty, 11-25): agreed.**
2. The pill counts finished jobs too: **answered: agreed.**
3. Mini's conversation collapses after 2 minutes idle: **default kept.**
4. The ideas neuron is the network's most upper-right front node: **default kept.**
5. Saves go to a Project named "TIA" when he names no place: **default kept.**
6. She does not offer to open what she saved: **default: next build.**
7. The save folder is one folder: **default kept.**

### Gate F (all default kept)
1. `continues_topic`'s cost after `c1-decide` on his Mac: keep unless it is over about 150 ms on those turns. The estimate (about 130 ms) is unmeasured.
2. The echo floor multiplier, 1.5: keep; revisit with his meter.
3. The warmed retry bound, 6 s: keep.
4. The hybrid is named "Apple Intelligence + private cloud" when Private cloud is the deep brain: keep.

### Gate S (all default kept)
1. `PCC_CALLS_PER_NIGHT` 15: keep; raise once `usage.jsonl` shows headroom.
2. The note rewrite replaces only the about lines, keeping in-progress and lately: keep.
3. Up to 3 drafted lessons a night share the 3-lesson cap: keep.
4. Protected intents for pins (small-talk, math, unit-conversion, definition): keep.

## Gate A's measurements

**`fm serve` on Ty's Mac (11-24, from his Terminal).**
- `fm serve` prints "Foundation Models Serve" at `http://127.0.0.1:1976`, loopback only, with `POST /v1/chat/completions`, `GET /v1/models` and `GET /health`. The models are `system` and `pcc`.
- `stream:true` on `pcc` streams standard `chat.completion.chunk` events. For "count slowly from 1 to 40": role at :43, first text at :45, done at :46.
- No entitlement is needed. `fm respond` also offers `--image`, `--schema`, `--tool barcode|ocr`, `--guardrails` and `--save-transcript`.
- Before this build the private cloud was the "TAI Cloud" Shortcut: not streamed, prompt capped at 24,000 characters, and only 3 automatic escalations in his turn records.
- Apple reports three quota states (below the limit, approaching, limit reached) and a reset date, never a percentage.

**The first `pcc-1` (on `c94ca5e7`, 11-25).** Every `pcc` call was HTTP 503 "not available in this context. Please use the Terminal app." In his Terminal `fm respond --model pcc` works, also under `env -i`, but fails with stdin, stdout and stderr redirected: `fm` serves the private cloud only when attached to a terminal. A1b fixed that (LocAI's own Terminal session, else a minimised "LocAI private cloud" Terminal window, else the Shortcut).

**`pcc-1` on `c2f7a714` (11-25): VALID, 8 pass, 0 fail.** Route 2 (the Terminal window), port 8896, 0 restarts.

| Step | Result |
|---|---|
| `pcc1-speed` | real-size prompt (6,072 characters, about 1,518 tokens): first text 1,119 ms median (worst 1,134), total 1,255 ms |
| `pcc1-size` | 64,000 characters accepted. First text 1,099 ms at 8K, 1,692 ms at 16K, 2,861 ms at 32K, 5,450 ms at 64K |
| `pcc1-tools` | `TOOLS_HONOURED` |
| `pcc1-system` | on device through `fm serve`: first text 1,486 ms median |
| `pcc1-quota` | unchanged after 10 calls |

The stop rule (first text over 4,000 ms, largest accepted under 16,000 characters, `fm serve` not staying up) did not hold. About 85 ms of first text per 1,000 characters.

**Later runs.** On `f7101dbb`: first text median 1,185 ms (worst 1,442 ms), 64K accepted, tools honoured, quota unchanged after 62 calls; `pcc1-qwen-cold` COLD_LOAD_OVER_8S, 12,006 ms. On `31d8c065`: `pcc1-image` IMAGE_TAKEN (891 ms), first text 1,171 ms, quota unchanged after 94 calls.

**Check-ups.** Full check-up `40efcd9c` before this build: 312/339 (routing 47/61; Apple guardrail 32/36; tool use 8/10). "Check-up · Private cloud" on `c0f8cb48`: 35/41 (carries-conversation 4/7: t02, i01, i04; web-faithfulness 3/5: w03, w04; picks-up 10/11: s07). Gate F rebuilt the check-up's web and conversation turns so they send what the deep seat sends; item 9 above reruns it.

**Gate S's finding.** On his Mac six sleep passes (11-25 13:54 to 11-26 09:55) all finished with 0 changes. Causes and fixes are in [GATE_S](GATE_S.md).

## The archive

House rule 16. The branch `archive/build-contracts-to-v6.8.8.2` (pushed and confirmed at `75fadcf3`, the commit before the move) holds `docs/build-contract/v6.8.8.1/` and v6.8.8.2's `GATE_A.md` to `GATE_E.md`, byte for byte, at the same path.

This folder keeps `PLAN.md`, this page, `GATE_F.md` and `GATE_S.md`. To see a moved file, open https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.2/ and use the same path, for example `docs/build-contract/v6.8.8.2/GATE_A.md` or `docs/build-contract/v6.8.8.1/CLOSEOUT.md`.

Older archives: `archive/build-contracts-to-v6.8.8.1` (v6.8.8 and v6.8.8.1's superseded reports) and `archive/build-contracts-to-v6.8.8` (v6.8.6 to v6.8.7.5).

## Carried to v6.8.8.3

1. **Ty's results on the closed tip.** Everything in the list above, and every Mac-only value: the barge-in thresholds (`absoluteMinimum` 0.002, `echoFloorMultiplier` 1.5, `minimumThresholdMilli` 2), the warmed retry (6 s, 5 warm frames), `continues_topic`'s measured cost, what a real night changes (`sleep-1` before and after), and the private cloud's quota headroom for `PCC_CALLS_PER_NIGHT`.
2. **The sleep pass-history view.** Health shows the last pass only.
3. **The big stage scrolling** (UI note U6).
4. **Eight activity records that ran but never wrote.** "8 actions TIA ran are not in this list yet" (U6). Cause not yet read from code.
5. **`tests/mounted-ui/v6863-test-lab-nav.tsx`.** Carried from this build's close; it needs a look before the next full run.
6. **The Hub top-bar spend chip** falls through to xAI's `sessionSpend`.
7. **The internal `qwen-apple` mode name.** The stored enum is kept (Gate F's F4 maps names for display only); old records still say Qwen.
8. **Not in this build (PLAN.md):** the ChatGPT refusal analysis; Apple flagging casual words as unsafe; the `afm3-permissive-profile` hang; the Hub list (`HUB_KNOWN_ISSUES_2026-11-19.md` on `archive/build-contracts-to-v6.8.8`, Gemini's 404 counted as deleted, `v6875-gate8`); Hunyuan3D; swapping Qwen for another local model; the move to an app platform; Mac banner notifications **[default]**; showing the facts run's browser on the big stage **[default]**.
9. **From the gate reports.**
   - She does not offer to open what she saved (Gate E, default: next build).
   - The save folder is one folder.
   - Qwen's cold load is 12 s on his Mac; Qwen stays unloaded until he picks it (B7), so the first Qwen turn is slow by design.
   - The "Stretch your legs" automation is still queued when missed; he may want it removed.
   - Apple's own hand-up still runs a lookup when the decision said not fresh, except after her offer.
   - Scan's carried list from v6.8.8.1 (tall objects, no Flip on a 3D copy, voice scan only in the hybrid modes) is unchanged.

## Merge steps for Ty

One PR to `main`, opened at the close. Ty merges; no builder merges anything.

1. In GitHub Desktop, open the PR link and press **Merge**.
2. In GitHub Desktop, switch to `main` and press **Pull origin**.
3. Quit LocAI.
4. In Terminal, in the LocAI-Studio folder, run `npm install`. (The lock changed.)
5. Start LocAI again (`npm run dev`).

The milestone grid runs only if Ty dispatches it. No builder does.

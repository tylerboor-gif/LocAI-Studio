# v6.8.8.4 Gate A6 - the Checkpoint 2 corrective: built

**Status: built on Linux with tests, not proven on Ty's Mac.** Code commit `2c9cc1e9`; tests and a fix in `14faba46`. The fixtures are built from the voice-log events of the two attached JSON exports: `tai-mx3nawbc-9nm2ox` (his own gain, 496 events) and `tai-mx3mcjlr-trnvwa` (raised, 414 events). The exports stay off git. Counts and codes only below; no speech text is kept here (house rule 1).

## 1. Where her own voice survived as his turn

**Cause.** LocAI Voice judged "is this turn hers" by when a result's text arrived: `playbackActive(at:)` on arrival time, with 600 ms of grace after her last segment. Recogniser results arrived 0.8 to 2.7 s after she stopped.
- 9nm2ox: 1,449, 1,905, 1,308 and 827 ms after her end.
- trnvwa: 909 and 2,678 ms after her end.

So late text of hers became a turn.
- 9nm2ox u11: results at seq 252 and 254 arrived 1.31 s after her end (seq 251). No live voice. The turn closed on quiet-input at seq 257 (18 characters).
- trnvwa: the merged 97-character sentence began with her own final (audio 95,100 to 99,060 ms, arrived 909 ms after her end). His words were appended to it in the same turn.

**Ended there.** The turn is now judged by its audio, not by when its text arrived (item 3).

## 2. The measured tail

- Audio clock is about wall clock + 60 ms. Stable: IQR about 38 to 67 ms, plus or minus 35 ms.
- Recognised echo of hers ended 23 to 259 ms before the logged segment end, never after. 5 cases: 9nm2ox seq 165: -77 ms; seq 232: -259 ms; trnvwa seq 156: -23 ms; seq 355: -175 ms; seq 369: -131 ms.
- The measured tail is 0 ms on the audio clock. The rule uses 100 ms (`herSoundTailMs`) to cover the clock mapping, and 50 ms of slack at her start.
- Correction to the kickoff. apple-u9's final had audio 108,120 to 109,320 ms against her end at about 109,579 ms. It ended 259 ms inside her sound. The kickoff's "about 60 ms after" was the clock offset, not a gap.

## 3. The one rule

`VoiceTurnEngine.fromHer(text:)` in `BargeIn.swift`. It is written once.

**Inputs.**
- The turn's audio range.
- Her sound windows, recorded on the recogniser's clock at each sentence start and end (acknowledgments too), with her spoken words.
- The live voice measured while the turn was open (`turnVoicedBuffers`).
- A confirmed interruption (`turnBargeConfirmed`), or a reopened turn of his. Neither is ever hers.

**The turn is hers when its audio overlaps her sound and either:**
- no live voice was measured in the turn (rule `her-sound`); or
- the live voice began inside her sound and its words are the end of what she said (`endsHerSpeech`: whole words, her order, among her last words, his last word one of her last two; rule `her-words`).

**Re-reported audio.** A result that begins inside audio already judged hers (a dropped turn, or a playback-turn drop) is that audio again (rule `her-audio-again`). The remembered window ends at the turn's last final's speech end. The test owner found the first version used the partial's clock position, which took his next sentence for hers; fixed in `14faba46`.

**What a hers verdict does.** Held partials carry `from: <rule>`. At the close the turn is dropped: a note is suppressed with the rule, `echoSuppressed`, no final.

**Removed (rule 19).** A5's page-side `playback-start` DROP rule in `judgeHerTurn` (the trim label of that name stays).

**Remaining layers (not removed).**
- The native during-playback hold: speech over her is held until a confirmed interruption. That is the interruption contract, not a second answer to "whose audio".
- The page's older text-echo rules for turns without an audio range.

**Residual risks.**
- A quiet genuine turn of his with no voiced buffer, whose recogniser range starts inside her sound (the range starts where the previous result ended), is dropped as hers. At his own gain all genuine first closes in 9nm2ox had voiced buffers (u1, u2, u4, u6, u8, u12, u15).
- trnvwa u16 was a confirmed barge-in (seq 307, cause speech) on her own garbled echo at raised gain. The rule never overrides a confirmed interruption, so it is not fixed here. It is the echo canceller and gate level question (item 5).

## 4. A turn that is not his takes no action and costs no call

A turn judged hers never emits a final, so it reaches no router, model or host action. turn-1 gains `echoTurnsRouted`; it fails `HER_OWN_VOICE_ANSWERED` when greater than 0.

## 5. His level against the gate (report only)

No code or default changed.
- His saved Lowest threshold is 6; his voice reads 5.9 thousandths at his own gain.
- The exports carry no route field (no `BuiltInSpeakerDevice`, `silentOutputWhileInputMoves`, echo level or floor). Whether voice processing cancels her voice cannot be read from them.
- The planner's figures (echo level 1.8, floor 2.6, his voice 5.9 thousandths) say her echo sits below his level at his own gain.
- At raised gain trnvwa had 19 suppressed turns and one barge-in confirmed on her own echo. That says the echo reaches the gate there.
- Speech-level counters handed to the recogniser (`input.speechMilli.asr`):

| Bucket (thousandths) | 9nm2ox | trnvwa |
|---|---|---|
| 0-5 | 230 | 227 |
| 5-10 | 24 | 8 |
| 10-15 | 9 | 16 |
| 15-20 | 5 | 8 |
| 20-30 | 0 | 24 |
| 30-50 | 0 | 7 |

Ask Ty for his re-run at threshold 2, if he made it.

## 6. Recognition errors

Nothing built beyond the level record. The close and suppressed notes now carry `asrLevelMilli` and `asrPeakMilli`: the mean and peak of every buffer handed to the recogniser while the turn was open, per mille, numbers only.

## 7. She still offered Qwen

**Cause.** `persona.ts` `brainFacts`, the private-cloud (`fm serve`) fact, said "Qwen, a local model, answers when Ty chooses him". That told her Qwen was a choice.
**Fix.** It now says which model writes the deeper replies is Ty's Deep brain setting, not something she changes or offers. With the private cloud in the seat her prompt names no Qwen. A5's no-Qwen test is extended to her prompt's facts.

## 8. The reminder on an answer

- The probe's `hostLine` now counts only a turn LocAI answered itself (`route.host.whole`) or a host action (waiting, save). A lead in front of her answer (a due reminder, a "checking" status) is counted as `hostLeads`.
- Is a due reminder meant to lead an unrelated answer? Yes, by design. `src/utils/tai/triggers/nextConversation.ts` says "Reminders lead the answer" and "Only an owner reminder (or a legacy notice with no kind) leads an unrelated answer". It is spoken before the model runs so a long answer cannot bury it. Not changed without Ty (Question 3).

## 9. The Mini pill

Mini's expanded conversation has "Show less" (`aria-expanded` true). The pill has `aria-expanded` false.

## 10. Carried from session 2

- **evals-package-build** is `not-applicable` on the VM (new receipt status). `counts.notApplicable` is present only when greater than 0, so old receipts still validate.
- **adm-zip 0.6.1 and katex 0.19.1** taken; the lock is committed with the code. `intake.mjs` `getData` is in try/catch: an unreadable entry refuses the archive and removes the half-written folder. katex needs Ty's visual check of a math message.
- **The red CI run's log tail.** `service.mjs` `jobLogTail`: `GET /actions/jobs/<id>/logs`; the one redirect goes to GitHub's Actions storage hosts only, and is read without the token. Last 40 lines of at most 240 characters, timestamps and colour codes stripped, 64 KB kept. `publisher` `ciRun` returns `logTail` on red. `hubCiLane` adds it to the repair evidence.

## Tests

Full dispositions are in `docs/TEST_DISPOSITION.md` (v6.8.8.4 Gate A6). Native simulator: 16 of 16 pass on Linux with Swift 6.1.2.

**New.**
- `tests/live-session/v6884-a6-native.ts` (in `REQUIRES_SWIFT_TESTS`): the rule on the recogniser's clock, from both logs' numbers. Covers her last words with no voice (`her-sound`), u10/u11 and a late final (`her-audio-again`), trnvwa's sentence and his clean next turn at both gains, u18/u19 echoes, keeps that pass before and after, `endsHerSpeech`, and the level record.
- `scripts/heal/intake.test.mjs`: an unreadable entry is refused by name and the destination removed (before: the throw escaped half-written).

**Rewritten under rule 19.**
- `tests/live-session/v6884-a5-echo.ts`: A5's page-side drop retired; the u8 late-turn cases send LocAI Voice's verdicts instead.
- `tests/live-session/v6884-turn-taking.ts`: held words with `from` never join the answered turn.
- `tests/live-session/v6884-a5-no-qwen.ts`: her prompt's facts, every rendering.
- `scripts/probe/turn-1.test.mjs`: `hostLeads`, `echoTurnsRouted`, `HER_OWN_VOICE_ANSWERED`; metrics at or under 64.
- `scripts/probe/probe.test.mjs`: `not-applicable`.
- `scripts/probe/insights.test.mjs`: `evals-package-build` returns `not-applicable` (was `not-run`).
- `tests/mounted-ui/v6884-gate-b-preview.tsx`: "Show less" case.
- `tests/work-queue/v6884-gate-c-publisher.ts` and `tests/support/publisherFixture.ts`: the log tail, its bounds, redirects refused.
- `tests/hub-execution/v6884-gate-c-hub.ts`: the tail in a red run's detail.

**Before the fix (each on the code before `2c9cc1e9`, as the test owner ran them).**
- Native a (9nm2ox u9): a `final` for the turn (his), so "no final" failed. b (u11): a final at the quiet-input close, so "no turn reached the page" failed. c (trnvwa u9): one turn with her words in front of his. d1, d2 (u18, u19 shapes): a `final` each. f: the `endsHerSpeech` row did not exist. e1 to e4 (genuine keeps): pass before and after, as they must.
- Found by the test owner after the code commit: case c failed the other way at both gains (his next sentence taken as `her-audio-again`, because the remembered window ended at a partial's clock position, 99,992 ms, not at her final's speech end, 99,060 ms). Fixed in `14faba46`; 16 of 16 pass.
- Page: before, no drop for the u8 audio 73,020 to 73,800 under the native verdict; `held` with `from` was joined ("her-sound: nothing joined" failed) and withheld as unsure.
- No-Qwen: before, failed on "Qwen, a local model, answers when Ty chooses him".
- turn-1: the reminder-lead and `echoTurnsRouted` cases failed before. Receipt `not-applicable` and the insights case failed before.
- Mini: before, "the pill says the conversation is collapsed" failed (no Show less).
- Intake: before, `extractZip` threw on the corrupted entry (2 of 3 cases failed).
- Publisher: before, "a red run carries logTail" failed and `jobLogTail is not a function`; hub: "no tail in the detail".
- Weak spots, named: the rewritten u8 cases in `v6884-a5-echo.ts` and the "clears the open turn" assertion also pass before (rule-19 rewrites, not fail-before proofs).

## CI

Gate A6 was pushed with Gates D and D3 and checked in the same runs. Run 46523424712 on `2167ac19` failed (a strict-build type error in Gate D's code and two tests pinned to replaced code, one of them A6's Mini import pin; see GATE_D.md). Sandbox CI run 46528411204 on `1d2655e6`: success. Receipt VALID: 7 pass, 0 fail, 1 not run (the quick lane's verdict, ESCALATED, code E1, three escalations; base 9c1c6295), 1 not applicable (`evals-package-build`, NEEDS_FULL_XCODE). Quick lane: 430 files, 430 passed, 0 failed, 13 deferred. Swift-only tests 16 of 16; browser-sim 32 of 32; typecheck, build, native build and design lint passed. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46528411204

## Questions for Ty

1. **Retire the page's older audio-and-text echo rules** (`sound`, `sound-tail`, `short-sound`, `sound-letters`, `tail-words`) now that LocAI Voice answers the question, in .5? Default: yes, in .5, after Checkpoint 3's turn-1 shows the native rule holding.
2. **Keep `herSoundTailMs` at 100 ms?** Default: yes.
3. **A due reminder leads an unrelated answer by design. Keep?** Default: keep.

## Carried to .5 (additions)

- Retire the page's older echo rules (Question 1).
- The echo canceller and gate level question (item 5), from Ty's re-run.
- A trial of another on-device recogniser, with the level record as baseline.

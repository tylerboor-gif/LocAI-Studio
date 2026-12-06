# v6.8.8.6 session 5A: Gate K, carried corrections

Base: `7dc27984` (CI green, run 47674938601). Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_5A](SESSION_5A.md), saved at `e7788958`. Gate K is pushed `[skip ci]` at `d7b2b4b7`. Built and checked on Linux; nothing here is owner-Mac acceptance. Gate F's report is [GATE_F](GATE_F.md).

"route-1" is the probe Ty runs on his Mac that asks Apple's on-device model the same questions many times and counts right answers. "LocAI Voice" is the Mac app that listens and plays her voice.

## K1: the request wording

**Asked.** Ty's route-1 on `7dc27984` measured four wordings of the request field on 20 cases: `w14e` 14, `s4` 14, `n1` 17, `n2` 17, and routing d 47 of 61. By the rule (most cases right; a tie keeps the live wording, then the listed order) the winner is `n1`.

**Built.** `LIVE_REQUEST_WORDING` is `'n1'` in `src/utils/tai/router/intents.ts`. `w14e`, `s4` and `n2` lost and are removed from `REQUEST_WORDINGS`. Ty may have made the same one-line change by hand on his Mac; RESUME tells him to discard it at the pull.

**Tests.** `scripts/probe/route-1.test.mjs` and one proof in `tests/live-session/v6886-s4-gate-s.ts` pinned `w14e`; both are rewritten (house rule 19). Details are under K2 and in `docs/TEST_DISPOSITION.md`.

**Not verified on Linux.** Nothing new: the measurement was Ty's.

## K2: the word "waiting"

**Asked.** All four wordings missed q07 ("Waiting for who?" after her "I'm waiting.") and q09 ("I've been waiting for the bus for twenty minutes."); `n1` also missed q13 ("Wait, let me think."). Add at most two candidates built on `n1` that change only how `hold` and `waiting` are described, add at least four cases (two real asks for what is waiting, two ordinary sentences that use the word), keep the winner rule.

**Built.** `n1a` and `n1b` in `REQUEST_WORDINGS`, built on `n1`. They differ from it only in the `hold` and `waiting` descriptions; `none`, `resume`, `deeper`, `qwen` and `save` are `n1`'s word for word (a test checks this). Four new cases: q21 and q22 are real asks for what is waiting, q23 and q24 are ordinary sentences that use the word. There are now 24 request cases, 13 of them `none`. The winner rule is unchanged. The one-line change is named for each outcome in [RESUME](../../../RESUME.md).

**Tests.** `scripts/probe/route-1.test.mjs` is rewritten: three wordings (`n1` live, `n1a`, `n1b`), three distinct, the shared sentences, 24 cases with 13 `none`, winners on the new set (a tie keeps live, then listed order, none below 47). `tests/live-session/v6886-s4-gate-s.ts`'s wording proof now pins live `n1` and the three keys. 24 pass at the Gate K commit.

**Not verified on Linux.** Which of `n1`, `n1a`, `n1b` wins: Apple's model on Ty's Mac decides.

## K3: his words dropped as her echo (LocAI Voice)

**Asked.** In Ty's voice log, a turn began while her reply r7 was still playing, he then spoke for about five seconds after she ended, and his words were dropped whole as if they were her echo.

**Found.** In `scripts/tai-native/Voice/BargeIn.swift`, `closeTurn` dropped a turn whose first result came during her playback unless a barge-in was confirmed. It did not look at what was heard after her playback ended.

**Built.** The turn keeps its word count at its last result during playback, and measures live voice after her playback ended at his level (above twice the room floor, the absolute minimum, and half his measured level). At close, when that voice lasted at least the energy hold time (200 ms), the turn was not yielded to, speech judged not addressed to her stays dropped, and the words after the playback part are not her own words again, then only the playback part is dropped (note `playback-part`) and his later words are his turn; the final carries `afterHerPlayback {droppedWords, voicedAfterMs}`. In every other case the rule is as before. A guard on yielded turns was added after the first run: a long nearby conversation (scenario D6) became a turn without it.

**Tests.** Scenarios K3a to K3f in the voice simulator (`tests/support/voice-bargein/scenarios.swift`), timings from the log, made-up words: (a) his 5.2 s after her end gives his words only; (b) the same shape with no voice is dropped; (c) her own last words again are dropped; (d) a 171 ms blip is dropped; (e) input at the room's level is dropped; (f) a confirmed barge-in is unchanged. `tests/live-session/v6886-s5a-gate-k-voice.ts`: 6 proofs pass (they need a Swift toolchain and report NOT RUN without one). The existing voice simulations pass: tai-voice-bargein 14, tai-voice-yield 7, v6884-a6-native 15, v6884-a5-echo 12, v6884-turn-native 7. A turn that was yielded to is not simulated by the new file; the guard is covered by D6.

**Not verified on Linux.** LocAI Voice on the Mac with a real microphone and room; the 200 ms is the energy hold time already in use.

## K4: the misheard word still reached the lookup

**K4a: what the check did.** `lookUp`'s route now records `heardCheck {outcome, ms, used}` on every lookup. Outcomes: fixed, nothing-misheard, unusable, late, failed, stopped, or not-asked with the reason (typed, explicit, earlier-turn, follow-up). `used` is false when the fix came after the search had returned. Files: `src/utils/tai/browser/heardWord.ts` (`heardOutcomeOf`, `runHeardCheck`) and `webLookup.ts`.

**K4b: why "flowers" was not fixed.** Asked for the cause from a measured run. It cannot be measured in the Linux container (no Apple model). What was ruled out in code: "flowers" to "flours" passes the host's spelling check (edit distance 2); the pattern finds the word; the sentence given is his whole turn. What is left: Apple answered "nothing misheard", Apple answered after the 2.5 s bound, or the check was not asked on that path. K4a now says which, on the route. route-1 gained a heard part: three instruction wordings (`h0` is 4B's text; `h1` and `h2` read every sentence of the message together) on 14 made-up sentences (7 misheard, 7 clean; `h01` is the bread question), twice each. Per wording it prints cases right, the bread case's answers, the median ms and how many took longer than 2.5 s. The bread case's line under `h0` is the measured cause. The winner follows the same rule; the one-line change is on `LIVE_HEARD_WORDING`.

**K4c: "Go ahead" searched the wrong sentence.** Cause: his statement "I'm looking for baking flour, like F-L-O-U-R." is not a request by its form, so the subject of her offer on it was taken from his last complete request in history (the flowers sentence), in `hybridBrain.ts` `askedSubject`. Now a turn of at least 5 words (the length rule `completeRequest` already uses) is itself the subject of an offer made on it; history is read only for a short reply. The heard-word check now also runs on an accepted offer's lookup, on spoken turns.

**Tests.** `tests/live-session/v6886-s5a-gate-k.ts`, 19 proofs pass: the outcome helper and `runHeardCheck` with a scripted check and a stepped clock; the route's `heardCheck` against a scripted launcher; the offer's subject through the real hybrid brain and `withWebLookup`; a reply under five words still reads history. route-1's heard part is covered by `scripts/probe/route-1.test.mjs` (14 sentences, `heardRight`, `route1HeardMetrics`, `route1HeardWinner`, the run's lines).

**Not verified on Linux.** Apple's real answer to the check; Ty's spoken bread question and route-1's heard winner show it.

## K5: "Who are you?" answered "I'm the foundation model."

**Asked.** Find the cause of each: that answer, and the 186 instruction characters on that turn where later turns have 375. Add identity cases to the check-up.

**Found.** One cause for the characters. The router's decision read the learned lessons from a copy filled by the rules read, and the first read was only started beside the decision, so turn 1 always decided without them. The same empty copy meant Apple's light session opened without the learned habits on turn 1 (`prepare` opened it before any read).

**Built.** The first read is awaited before the first decision, bounded at 400 ms (`RULES_READ_BOUND_MS`, `router.ts`, `readLearned`), and before Apple's light session opens, bounded at 800 ms beside the handover note (`appleBrain.ts`). Whether that was the whole cause of the answer "I'm the foundation model" is not measurable here. The identity line was not changed: house rule 15 asks for a receipt before a Mac-only fix. The check-up's identity cases now run under the light instructions a session really opened with (before, they ran under the bare persona, which no light turn uses). Every identity case fails on "foundation model". i06 ("Hi there. Who are you?") and i07 ("Who am I talking to?") are added.

**Tests.** In `v6886-s5a-gate-k.ts`: `readLearned` (waits within its bound, immediate once read, a slow or failing read never throws); the default router's first decision carries the lessons when the read lands in time, is not held past the bound and not stopped by a failure; Apple's `prepare` opens with the habits and never waits past 800 ms; the check-up's light instructions. Rewritten under rule 19: `tests/live-session/v688-gate-a-turns.ts` (identity dataset i01 to i07, light instructions) and `tests/live-session/v6873-checkup-skills.ts` (seven identity cases).

**Not verified on Linux.** What Apple answers to "Who are you?" on turn 1. Ty's spoken "Who are you?" shows it.

## route-1 after Gate K

route-1 measures routing variants d and e only; a, b and c decided G4 in v6.8.8.3. With them the receipt passed its 64-number cap (`receipt.mjs` `MAX_METRICS`) and would have silently dropped the heard-word numbers (the test agent found this). This saves about 8 minutes. Together with Gate F it is 648 on-device decisions (244 routing d and e, 84 heard-word, 144 request, 176 act), about 14 minutes, $0, 0 private-cloud calls, 61 receipt numbers. At the Gate K commit `scripts/probe/route-1.test.mjs` passes 24.

**Tests, whole gate.** 81 live-session and mounted-ui files that import the touched modules pass (counted in `docs/TEST_DISPOSITION.md`, "v6.8.8.6 session 5A, Gate K"). `npx tsc -b` and `node scripts/preflight.mjs` pass.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 5 | LocAI Voice: his words after her playback become his turn after at least how much voice at his level, and never when she had yielded to that speech? | 200 ms (the energy hold time already in use) |
| 6 | route-1 measures routing variants d and e only? | Yes (the receipt cap; about 8 minutes saved) |
| 7 | An offer she made on a statement of how many words searches that statement? | 5 or more (the length rule `completeRequest` already uses) |
| 8 | Her identity line | Unchanged until the check-up or the spoken "Who are you?" shows the cause |
| 12 | A spoken "search for X" gets the heard-word check? | No: he named the query; the route says not-asked, explicit |

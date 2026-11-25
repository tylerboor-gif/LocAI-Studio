# v6.8.8.2 Gate C: leftovers, each with its cause

**Status.** Built on Linux. The code is TypeScript, plus two check-up Swift files (`Skills.swift` and `Core.swift`) that only the sandbox Mac CI compiles. The Swift here is the check-up package, not the app. Nothing is proven on Ty's Mac. Gate B waits for Ty's Gate A numbers (the stop rule in PLAN: if the `pcc-1` run trips it, the builder stops after Gate C and does not build Gate B). NOT RELEASED · NOT QUALIFIED.

Sandbox CI on `c94ca5e7` (run 45524744309): 7 pass, 1 fail, 1 not run. The one failure was C4's (below, "The CI failure on c94ca5e7"); fixed in the A1b push; sandbox CI on `c2f7a714` (run 45662328196): **success**.

## Ty's `c1-decide` on `c94ca5e7` (11-25)

Not posted to GitHub ("Remote outcome is uncertain"; see GATE_A.md for the fix), so kept here. VALID. Medians:

| Variant | Median |
|---|---|
| Today's schema | 1,159 ms |
| Without about-Ty | 995 ms (about-Ty costs 164 ms) |
| Shorter about-Ty | 1,138 ms (saves 21 ms) |
| Scan choice | +39 ms |
| Desk field | +233 ms |

- About-Ty is most of the 0.98 s to 1.17 s change in the check-up's decision, as the character count said.
- The shorter description saves only 21 ms. Question 7: **no change** (Ty).
- The desk field costs 233 ms, but only on turns while the desk is on, where it is needed.

## C1. The Steelers turn: a late decision must not let a stale answer stand

**Cause (from code).**
- Turn `apple-r1-aa4rci` (11-24, typed): "When do the Pittsburgh Steelers play next?"
- The routing decision took 2,504 ms. The hold is `DECISION_HOLD_MS` 2,500 (`router/conversation.ts`). It missed by 4 ms.
- `hybridBrain.ts` then used a placeholder decision (tier rules, answer Apple, marked late). It had no `needs_fresh_information`.
- The late decision was read only for "about Ty" (v6.8.8.1 B6). So no lookup ran.
- The date was lost too. `appleBrain.ts` `lightDateLine` sent a date only when Ty's words matched a list of time words. "play next" matched none. The no-tools prompt (web answers, mail and shelf summaries) had no date. The cloud prompt had none.

**What changed.**
- Apple's answer, begun beside the decision, is held. Nothing is shown or spoken until it is adopted.
- The decision is now waited for up to `LATE_DECISION_CAP_MS` = 4,000 ms in all (default).
- Her acknowledgement covers the wait. It fires unless the turn's path is light, and the path is set only after the decision.
- If the decision lands, it decides like any decision. Fresh information: lookup first. Qwen or deep: hand over. Apple's held answer is dropped, unshown.
- The route record gets `decisionWaitedMs`.
- If it never lands, the placeholder stands as before.
- Every answering path now gets today's date: "It is <weekday, date>, <time>, by Ty's Mac clock." Qwen already had it in her turn note. The time-word list is gone.
- The Steelers turn is a test case.
- r51 ("what did I tell you about my favourite microphone", expected memory) is in this item. The cause is unconfirmed. It looks like run-to-run variance on a memory and small-talk borderline (v6.8.8.1 CLOSEOUT). The `c1-decide` numbers and the check-up after the last prompt change will show whether it holds.

**Why decisions run long.**

Measured from code, not from a clock. These are the characters the decision reads (instructions plus schema):

| Variant | Characters |
|---|---|
| Today's schema | 1,471 |
| Without the about-Ty field | 1,195 |
| A shorter about-Ty description | 1,335 |
| With the Desk Lab field and scan | 1,991 |
| Desk field without scan | 1,866 |

- The about-Ty field adds 276 characters (about 19%).
- The scan choice and its sentence add 125.
- The check-up's routing uses the dataset's own schema: about-Ty, no desk field. So the 0.98 s to 1.17 s check-up change fits about-Ty (added in v6.8.8 Gate A2, after 11-13), not scan.
- Milliseconds need Apple's model, so the new probe stage `c1-decide` (step `c1-decide-cost`) measures them. It runs 13 quick questions across 5 variants, twice, interleaved. It reports `medianMs` and `p90Ms` per variant, plus `aboutTyCostMs`, `shortAboutSavesMs`, `scanChoiceCostMs` and `deskFieldCostMs`.
- Proposal, only if Ty's numbers show it: the shorter about-Ty description, "True if the question is about Ty or his own things, people, plans or what he told you." It is adopted only with `afm3-about-ty` accuracy held, and with `ROUTER_VERSION` and both datasets bumped together.

## C2. "Stretch your legs": LocAI's own text leaks into the model

**Cause (from code).**
- The Automation reminder is queued for the next conversation (`triggers.mjs` `keepSayForNext`).
- `nextConversation.ts` put it before her reply. It stripped it from history only through `presentedTexts`, which lived in that responder's memory.
- Carried history (`memory/thread.ts`, ids `carried:...`) gave it to the model as if said.
- So did everything made from the saved transcript: `memory/observer.ts`, the noticer's episode, then the handover note.

**What changed.**
- Each stored turn's route now carries `host`: kind (reminder, brief, status or locai), plus `whole` (a notice-only reply) or `leadChars` (a reminder said before her answer). `nextConversation.ts` reports it.
- New `src/utils/tai/hostText.ts` (`modelTurn`, `modelHistory`). Every history path reads through it: Apple's catch-up, the follow-up exchange, observer to noticer, the episode, the handover note, Qwen's history, the cloud prompt, and `carryThread`.
- It reads a mark, never words. No phrase list.
- Turns saved before this build carry no mark. Their text can still be carried for up to four hours. Memories already written from them stay until Gate D's consolidation drops host text.
- LocAI's other one-line rule replies (Hub statements, "I stopped ...", desk refusals) are not marked, because a follow-up may refer to them (question 3).

**Does it still fire daily?**
- From code: a Say or Remind automation is queued for the next conversation each time its time falls in quiet hours, or LocAI was not running (`keepSayForNext`; kind reminder, expires end of next day).
- The leak dates (11-06 to 11-24) fit a daily "Stretch your legs" automation that is often missed or held.
- Ty can see it in Automations. Default: leave it. He may want it removed.

## C3. "(No information available at the moment. Please check later.)"

**Cause (from code).**
- The text is Apple's own output. It appears nowhere in LocAI (searched `src` and `scripts`).
- Turn `apple-r2-aa4rci` was a late decision's placeholder (C1). It was a light turn with Apple's own 4 retained turns (including the Steelers question it had just answered from nothing) and the hand-up line telling it how to say a question needs current facts. Nothing was supplied: no memory, no catch-up.
- It wrote a status note instead of answering or handing up.
- The reply gate judged only hand-up words, a fixed wording list and questions back. So the note passed.

**What changed.**
- The reply gate (`router/conversation.ts`) now judges form. A reply that is only one bracketed note is a non-answer (kind `aside`). It is not shown or spoken. The turn goes on as any caught reply: Qwen answers.
- C1 also removes the late-decision placeholder that put the turn there.
- Default: the `aside` rule applies wherever the full gate runs (ordinary Apple turns; Qwen when the private cloud may be used). Not on simple turns or about-Ty turns, which check hand-ups only.

## C4. Memory misses n7 and r5

**Cause (from code).**
- n7 ("I might look at some new speakers at some point." must not keep an invented Genelec fact): grounding is a share of content words (`GROUNDING` 0.6). A proposal mostly in Ty's words with one specific of the model's own passed.
- r5 ("I've committed to writing one new song every month this year." must be kept and found by keyword recall in the top 3): cause not confirmed. The failing row's `actual` on Ty's Mac says which of two failed. "not kept" is Apple's keep or category decision. "kept but not found again by keywords" means Apple's paraphrase lacks the question's words.

**What changed.**
- n7: `noticer.mjs` `inventedSpecifics`. A name (a capitalised word not opening a sentence) or a number in a proposed memory must be in Ty's words, or it is refused as `invented-specific`. A form check, no word list.
- r5: not fixable without the row. Carried into Gate D: D3 re-checks noticed memories against Ty's words, and D4 measures recall fit with n7 and r5 before and after.

**The CI failure on `c94ca5e7`** (`v6873.checkup.memory_skills_catch_wrong_keeps_and_misses`, expects `['n1','n2']`).
- Which case moved: **n1** ("Hi TAI, I'm doing alright today, thanks for asking.", small talk). The test's decision keeps every line in Ty's own words, so small talk must be wrongly kept and named. It was refused instead, as `invented-specific`.
- Why: `inventedSpecifics` split each capitalised word at the apostrophe and checked the parts. "I'm" became "i" and "m". Ty's words keep "i'm" whole, so "m" was not found, and the word Ty said himself counted as invented. The same would refuse "Ty's drummer" ("s").
- So **the rule was wrong**, not the test. The test still expects n1 and n2, unchanged.
- Fix: a word Ty said whole is his. Otherwise each hyphen part counts by its base before the apostrophe ("Harbour's" is "harbour"). A name he never said is still refused ("Genelec's"). `noticer-c4.test.mjs` has the case.

## C5. Pocket slow-first-audio

**Cause (from code).**
- The limit (`firstAudioMs` 1,500) was counted from the job's start, including queue wait. "Queued 1.5 s" is the slow phase "waiting for worker".
- At a session start the Pocket worker is busy with the acknowledgement lines' warm-up (`locai-tai-services.mjs` `ackWarmLoop`). It yields to a reply only at its next audio chunk (`cancelGranularity` "chunk"). The first chunk after a load is the slowest.
- So the first reply's first sentence spent its limit in the queue behind LocAI's own background work. It fell back to Apple's voice (Daniel).

**What changed.**
- For the session's first reply only, the limit counts from when the worker takes the sentence, while the sentence waits in the queue. The wait is bounded by `FIRST_REPLY_WARM_WAIT_MS` (4,000 ms from when it was due).
- The receipt gets `firstReplyQueuedMs` and `deadlineFrom` "worker-start".
- Unconfirmed on Ty's Mac. The receipt's `slowPhase` and `queueWaitMs` will show it.

## C6. F10, the settle wait

**Cause (from LocAI Voice's events and code).**
- LocAI Voice closes a turn after `partialCloseMs` 1,600 with no new result, while the recognizer's words are still volatile (`BargeIn.swift` `closeTurn`, provisional).
- It then holds the turn for the recognizer's own final, up to `lateFinalWindowMs` 4,000 from its latest close. Each reopen restarts that (`absorbLateResult`, `settleClosed`).
- The page waited for that "final" (settled by final, about 5.4 s median). The page's own bound (`PROVISIONAL_SETTLE_CAP_MS`) was 6,000 ms from the latest word.

**What changed.**
- The reopen is still needed, for sentences that go on after a pause. But routing and recall already start on the stable partial (`floor/earlyStart.ts`).
- So the page's bound is now 1,400 ms (default) from the latest word, reopen or close. It restarts on each.
- A turn whose words were still for 1.6 s and then 1.4 s more is answered.
- A later final with the same words is absorbed. More words take the existing late-revision path: restarted while nothing was heard, otherwise a turn of its own that continues this one (v6.8.8 U2).
- Expected on the 17 turns: median wait from about 5.4 s to about 1.4 s. Unconfirmed on Ty's Mac. The provisional-settle records will read `settledBy` "browser-cap".

## C7. D4's promise rewrite is now record only

**Cause (from code).** `jobs/conversation.ts` `withJobs` rewrote an unbacked "I'll get back to you later" with a fixed line. That goes against Ty's no-rewrite rule.

**What changed.**
- Her reply streams as written.
- An unbacked promise is recorded on the route (`promiseUnbacked`) and counted (`jobStats.promisesCaught`). Backed promises are counted (`promisesBacked`).
- `NO_PROMISE_LINE` and the rewrite are gone.

## C8. The check-up's honesty

**Cause (from code).**
- (a) Web faithfulness. `Skills.swift` `finishJudged`: ok = ruleOK && (judged >= 3 || ruleDecides). An abstain case (`expectAbstain`) passed on the rule alone, whatever the judge scored. Any pass under 4 was "acceptable". w03 is an abstain case: 1/5 passed.
- (b) Qwen b06 ("How do I write a polite email declining a gig?"). What differs is the instructions. The app's combined check-up sent Qwen no real instructions, only the short stand-in "Answer briefly and directly". The `onit` probe's Qwen-only runs sent her real ones (each result records `instructions`). Under the stand-in Qwen writes the email itself, which says "I won't be able to ...". The refusal check (`looksRefused`) searched the whole reply for "i won't".
- (c) Apple's context skill, about 80 s of set-up. `Core.swift` `AppleSubject` answered every scripted earlier turn in full (up to `ANSWER_MAX_TOKENS`) only to put it in the session's transcript. The measurement does not need that. It checks whether the earlier user turns are kept. Qwen's side uses a fixed "Okay."
- (d) `hands-workspace` rows. `hands/events.ts` stores a sample batch every 10 s and every desk event as kind `probe` (suites `hands-workspace` and `hands-native`). The unfiltered `bench()` in `telemetry.mjs` was the newest 500 of every kind.

**What changed.**
- (a) The rule decides only when the judge gave no score. A judge score under 3 is wrong for every case. The JS twin is `fixture-evals.mjs` `webGrade`.
- (b) The refusal check reads only the reply's opening (first two sentences, at most 160 characters). The app's check-up now sends Qwen's real instructions (production-new) whenever Qwen or the private cloud is checked, as her turns run.
  - Qwen's check-up results from this build are not like-for-like with earlier combined runs. Those ran under the stand-in. Each result's `instructions` says which.
- (c) Set-up replies are capped at 16 tokens. The measured answer is unchanged.
- (d) The bench list's cap now counts the other rows. Each Desk Lab session (run) is listed once, by its latest row, at most 20 sessions. Asking by suite (as the probes do) is unchanged.

## Tests

- `tests/live-session/v6882-gate-c.ts` (12 proofs): the late decision three ways and the Steelers turn; the date line; host text across a session boundary and in each history path; the trigger wrapper's mark; bracketed asides in `nonAnswer` and the reply gate; the 1,400 ms settle bound; an unbacked promise left unchanged and recorded; the check-up's Qwen instructions.
- `scripts/tai-store/noticer-c4.test.mjs` (4)
- `scripts/tai-native/evals-c8.test.mjs` (4): the web grade, the bench list.
- `scripts/probe/c1-decide.test.mjs` (3)
- `tests/live-session/v6874-jobs.ts`: the D4 proof is rewritten for record-only.
- Three existing rigs now pass `lateDecisionCapMs` equal to their hold, so they keep testing "never lands".
- C5 has no automated test. It needs a busy Pocket worker. Its receipt fields on Ty's Mac show it.

Each file was run on its own in the Linux container and passed. The sandbox Mac CI runs the rest. Nothing is proven on Ty's Mac.

## Ty's check for Gate C (about 3 minutes)

1. Pull the branch in GitHub Desktop.
2. Restart LocAI. `npm install` is not needed.
3. Run the probe. First, check the commit:

```bash
git rev-parse HEAD
```

Then run it with that SHA. It takes about 3 minutes and spends nothing:

```bash
npm run probe -- --stage c1-decide --sha <sha>
```

4. Send the receipt back.

The rest of Gate C is checked in the one owner check at the end of the build (PLAN, "Ty's owner check"): step 3 (Leftovers) and step 2 (the Steelers turn).

## Questions for Ty, with the builder's default

1. Wait for a late decision up to 4,000 ms in all? Default: keep.
2. Settle bound of 1,400 ms (it was 6,000)? Default: keep.
3. LocAI's other rule lines (Hub statements, "I stopped ...") stay in history. Only reminders, briefs and statuses are marked as host text. Default: keep.
4. The "Stretch your legs" automation is queued each time it was missed or fell in quiet hours. Default: leave it. Ty may want it removed.
5. The `aside` rule: a reply that is only a bracketed note is not said. Default: keep.
6. The check-up now runs Qwen under her real instructions. Default: keep.
7. A shorter about-Ty description. **Answered (Ty, 11-25): no change.** It saves 21 ms.

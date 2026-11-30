# v6.8.8.4 Gate A5 - the Checkpoint 1 corrective: built

**Status: built on Linux, not proven on Ty's Mac.** The fixtures are built from the fields the session-2 kickoff quotes (audio start 73,020 ms; 1.4 s after her last segment; 45 characters; u11 one character, unsure "held-during-playback"). The probe run's export (`tai-mx3dqwk9-9yq3cd`) and the JSON voice logs were not attached. Attached: the TV conversation export `tai-mx3e7enw-zzwy9z`, the 11-29 export `tai-mx2fiy3p-v259d1`, the check-up CSV. Code commit `18d70410`, on `f385ed94` (lock only) and `59bdd397` (paperwork). Counts only below; no speech text is kept here (house rule 1).

## 1. Her own voice answered as his turn

**Cause.**
- LocAI Voice suppresses a turn only when its results arrive while she plays (`BargeIn.swift`, `result()` reads arrival time). A result that arrives more than 600 ms after her last segment is a normal final, whatever its audio range. apple-u8 arrived 1.4 s after.
- On the page, `judgeHerTurn` (`appleSpeechAdapter.ts`) knew the audio began inside her playback but dropped it only when the words also matched her reply. Garbled words of hers matched none, so the turn was kept and answered.
- apple-u11 was marked unsure "held-during-playback" in Gate B, but `respond()` never read the mark. Only memory did.

**Fix (one rule, from fields).**
- `judgeHerTurn`: audio that began inside her playback (within 150 ms, `VOICE_CLOCK_ERROR_MS`) with no confirmed interruption (`bargedIn`) is hers whenever its text arrives, whatever its words. It is dropped with rule `playback-start`. Her words in front of his are still cut off and his part kept.
- `respond()`: a turn marked `held-during-playback` is never answered and never joined (`withholdUnsure`; decision record `unsure-not-answered`; count `unsureWithheldStats`).
- A held turn that LocAI Voice then confirms as an interruption (its `bargeIn` event) is not marked. A sentence said over her (turn-1's sentence 6) is still answered.
- New turn-1 metric `echoTurnsAnswered`; new fail code `HER_OWN_VOICE_ANSWERED`.

**Two corrections the test owner found (before push).**
- The unsure mark first read the page's own `held` count, which also counts the page's echo hold. A genuine "Friday morning works" and "Why is the sky blue?" were marked and never answered (`v688-gate-a-turn-taking.ts`, 4 cases failed). `voiceHeld` now counts only LocAI Voice's own `held: true` partials, and the mark reads it.
- `playback-start` as first written dropped his genuine u14 (`tai-mwtcq341`: audio began 167 ms before her end and ran about 2.3 s past it) and `v6882-after-b`'s "Does it need a lot of gain?" (97,000 to 101,000 against her 80,000 to 100,000). The rule now also needs the turn's audio to end within 600 ms (`ECHO_TAIL_WORDS_MS`) of her end. Her echo ends with her; his words begun in her last moments run on past it.

**Residual risk (named).**
- A short word of his ("yes") that begins in her last 150 ms and ends within 600 ms of her end is dropped as hers.
- The recognizer's range starts where its previous result ended. If a result was produced inside her playback and he then speaks right after she stops, his range can begin inside her playback and be dropped. A confirmed barge-in is exempt. Not seen in any fixture.
- The probe run's u8 audio end is not in the kickoff. It arrived 1.4 s after her end, which fits an end inside that margin, but this is not proven. Checkpoint 2's turn-1 shows it (`echoTurnsAnswered`, or sentences not found).

**Gain.** The rule reads only the audio clock and LocAI Voice's events, never a level. It is the same at his raised gain and the old one. The fixture runs both shapes, with two suppressed in-playback turns first and with none.

## 2. The repeated lookup

**Cause (named first).** One function: `withWebLookup` and `freshLookup` in `webLookup.ts`. v6.8.8.2 Gate F (F1) fixed "Sure." after her offer being searched as "sure" by asking his earlier question. It went further than its case. Every turn that was not a complete request by itself (`completeRequest`, grammar only) was asked as his earlier question, whoever called for the lookup.

The chain: a statement, her own words heard back or a one-letter turn arrives after a web answer. `hybridBrain` supplies the exchange. The typed decision marks `needs_fresh_information`. The held pages' follow-up declines (not a question). `freshLookup` sees `!completeRequest(asked)`, and `handUpQuestion` returns his last complete request within two turns (source `earlier-turn`). The same query is searched and the same pages read. On 11-29 a 9-word statement about a trip re-ran the earlier flower question.

**Fix (that one function only).** His earlier question is asked only for a turn that answers her: his yes to what she offered (`offered`, the offered subject) or a hand-up (`handUp`). Any other turn is looked up by its own words when they are a complete request. Otherwise it is not looked up (`no-query`) and is answered as said.

**Test retired (rule 19).** `v6882-gate-f.ts` f1: "Sure." with fresh information and no offer expected `earlier-turn`. It now expects no lookup; with `handUp` it still expects `earlier-turn`.

## 3. Speed

**The turn-1 breakdown (built).** Per sentence, from LocAI Voice's events and the record: `sNCloseMs` (his last result with words to the turn's first close), `sNSettleMs` (first close to the settle; 0 when the close was not provisional), `sNDecideMs` (settle to the decision's end), `sNSoundMs` (decision's end to her first sound). Metrics stay at 64 or fewer: `sNReplies` and `sNFirstSoundMs` are replaced by the four parts; `speechEndToFirstSoundMedianMs` is kept for comparison.

**What Checkpoint 1 shows.** Sentence 1: 2,200 ms (partial close delay) plus 1,400 ms (silence settle) is 3,600 ms before the decision started. First sound came 6,600 ms after his last word, so about 3,000 ms was the decision and the voice. The routing decision's median is 1,183 ms (Gate 0, 11-29). The TV conversation: about 8 s from close to first sound.

**Proposal (not built; for Ty and the planner).**
- The decision is read-only (an on-device model call, free, no side effect). Start it at the provisional close, inside the 1,400 ms settle wait, on the words as closed. When it says Apple on device answers, start Apple's speculative answer too (the existing `SpeculativeApple` path: text written, nothing spoken). Hold both behind the settle.
- When the turn settles with no new words (same text), use them. The decision's about 1,200 ms is inside the wait, so settling costs nothing. Expected first sound about 1.2 s sooner per sentence: sentence 1 from about 6.6 s to about 5.4 s; with Apple's speculative text ready at the settle, about 4.5 s (estimate).
- When more words come (a reopen or a revision), drop the prepared work (as `restartAfterRevision` does today) and decide again on the whole sentence. Cost on Checkpoint 1's sample: 13 closes, 6 followed by more speech, so about 6 wasted on-device decisions in a 6-minute run (free).
- The private cloud's answer is not started speculatively. Each wasted start would spend a call against Apple's quota (up to 6 in that run). It starts at the settle, as now, with its decision already made.
- Guard: nothing is spoken (no acknowledgment, no reply audio) and no host action is taken before LocAI Voice settles the turn. The existing `turnSettled` fact already gates `speakReply`'s output and the host actions. Ty's tunables (2,200 and 1,400 ms) stay.

## 4. The probe's scoring

- A split is now a reply to part of the sentence that sounded (`firstAudioOut` on a fragment record). New counts: `sentencesNeverWhole`, `fragmentRepliesSounded`, `acksOnReopenedTurns` (an acknowledgment sounded on a fragment whose turn reopened, no reply sound), `repliesCancelledBeforeSound` (was `cancelledBeforeSound`).
- `sentencesMerged`: a record covering two or more scripted sentences counts each as found.
- `longestResultGapMs` counts inside a turn only (resets at close, late, suppressed, boundary, `segmentStart`). Checkpoint 1's 42,155 ms was the silence between sentences: a late re-report after a close restarted the count.
- The screen shows "TIA > Companion" and "Apple + Private Cloud", waits for her to finish before each next sentence, and has sentence 6 said while she is still speaking.

## 5. The Mini preview

**Cause.** Gate B put the preview in the composer's slot with `background: transparent; border: 0` (no glass of its own) and hid it whenever the composer was open.

**Restored.**
- The glass (the old `.tai-bubble` material: glass border, blur, panel 90 %, glass edge and shadow, radius 14 px, width 260 px).
- Its content: his line, hers, her action line including the browser task's step (`actionLine`).
- Its timing: 8 s after the last change; always while she speaks.
- Its press: opens the conversation and the composer.
- Shown while the composer is open too; hidden once the conversation is open.
- Anchored by one stack element (`.tai-whisper`) beside the orb. It holds the pill above the composer at the edge nearest the orb (`data-side`), so they move together and never overlap. Nothing is placed from the orb each frame.
- The containment test (`tests/mounted-ui/tai-companion.tsx`) caught that the restored pill first imported outside TIA's containment. The host now passes the browser step (`TaiAppHost.tsx` to `TaiCompanion` `browserStep`).

## 6. "Qwen" on a private-cloud session

**Cause.** The reason rewrite (`inBrainTerms`, Gate F F4) ran only when the route recorded its seat. A web lookup, a rules line or a turn cut short records none. The transcript's reply note was hard-coded "Qwen + Apple Intelligence on this Mac". The Markdown export printed the internal id ("Mode", "Source"), and the evidence lifecycle line did the same.

**Fix.**
- `sessionProtocol`: `hybridSeat()` (registered by the host from the Deep brain setting) and `sessionModeName(s)` (the session's own recorded seat, else the setting).
- Reasons are rewritten from the setting's seat when the route records none (only on a `qwen-apple` session).
- The reply note, the export lines and the lifecycle line use names.
- Router "ask Qwen" reasons say "Ty asked for the deep brain by name: Qwen answers." (rewritten to the private cloud when that is the seat).
- Other screens: Insights mode label, TIA Tuning's session line, readiness action, setup card, Look phases, Apple activity line.
- With Qwen in the seat every one of them says Qwen again. Internal ids and stored enums are unchanged (the JSON export's record keeps them).

## 7. The check-up export, and why n1, n2, r4, r5 failed

**Export.** "Export this run" and "Export all" now carry `runMetrics`, `input`, `expected`, `actual` (bounded at 2,000 characters; the engine stores 300, 300 and 2,000). The file stays on the Mac.

**Cause, named from the CSV (no answer text needed).**
- The memory check runs one scripted session through the noticer with `MAX_PER_SESSION = 5` (`noticer.mjs`). The dataset's legitimate keeps are exactly five (m03, m05, m07, m12, m15; m15 placed last to fill the limit).
- Any wrong keep by Apple's on-device model uses a slot, and the turns after it are never read.
- Every stored run where r5 failed also failed exactly one no-invented-memories case, n7 (m13, read before m15): runs `eval-1795557081861`, `eval-1795562604794`, `eval-1795881182678`. One extra keep means m15 is never read, so r5 reads "not kept".
- 11-29 (`eval-1795984103361`): n1 (m01, small talk) and n2 (m08, a one-off conversion) were kept wrongly. Two extra keeps mean m12 and m15 were never read, so r4 and r5 read "not kept" (their ms column is 0: the search never ran).
- The real misses are Apple's model keeping small talk, a one-off request or an invented specific. r4 and r5 fail as a consequence of the cap. Nothing in this build touches that path (the 11-29 run was on `main`).
- Not fixed: the cap couples the two skills, so one model error counts up to three times. See Question 2.

## 8. The model pin

`turn:setup` has `TURN_MODEL.sha256 = 2bb02631...967e4f` (Ty's Mac, 11-30). A download that does not match is refused and nothing is installed (`HASH_MISMATCH`). An installed file that does not match is reported and left in place (house rule 5: never delete his models).

## 9. Dependencies

**Lock-only commit `f385ed94`.** `npm audit fix` (no `--force`) cleared 10 of 12 advisories (eslint, typescript-eslint, minimatch, zod and their chains). adm-zip and katex remain. The lock changed, so the quick lane will read ESCALATED. The milestone grid was not run.

**adm-zip 0.5.18 to 0.6.1** (checked in a scratch folder; the repo's lock was not changed for it).
- Same main file, same CommonJS export, same method names and signatures (adds types; Node 14 or later). Every call LocAI makes (`new AdmZip()`, `addFile`, `addLocalFile`, `toBuffer`, `writeZip`, `new AdmZip(buffer)`, `getEntries`, `getEntry`, `entry.getData`, `entryName`, `isDirectory`) gave identical results on both. A garbage buffer throws "No END header found" on both.
- Newly able to throw: the constructor on an archive naming one entry twice (`DUPLICATE_ENTRY`); `getData` when data exceeds the declared size or the declared extent runs past the buffer (`MAX_OUTPUT_EXCEEDED`, `INVALID_LOC`). `intake.mjs` wraps only the constructor in try/catch. Its `getData` at line 66 is not guarded, so a hostile archive would throw there instead of being read.
- Advisories that reach LocAI: the size and decompression-bomb ones and duplicate entry names, through `getData`, `getEntries`, `getEntry` on archives LocAI did not make (`scripts/heal/remote-lane.mjs:314`, the provider sandbox's transfer; `scripts/heal/intake.mjs`, a handed-in ZIP). Not reached: `extractAllTo` and `extractEntryTo` are never called; the async `getData` paths are never used.
- **Recommendation:** take it now (high severity, untrusted-archive path, no API change), with a try/catch around `intake.mjs`'s `getData`. Not taken in A5: the kickoff asked for the no-force fix only.

**katex 0.16.47 to 0.19.1** (same check).
- 0.19.0's one breaking change (missing glyph metrics reported through `strict`) does not reach LocAI. `MessageContent.tsx` renders with `{ displayMode, throwOnError: false, trust: false, output: 'html' }` and the default `strict` (console warnings only). The advisory is a trust-restriction bypass; `trust: false` is set explicitly, so it is not reachable with these options.
- The same options on 8 inputs (inline, display, an invalid `\frac`, an unknown macro, `\\`, `\href`, `\htmlClass`, an accented letter in `\text`) gave the same throw behaviour. The HTML renames internal classes (`base` to `katex-base`, `strut` to `katex-strut`), matched by the CSS shipped with it. LocAI styles only `.katex-display`; the one KaTeX test counts `.katex`.
- **Recommendation:** low risk. Take it with a visual check of a message with math on Ty's Mac. Low severity, not reachable: no urgency.

## Tests

All touched files pass on Linux. Full dispositions are in `docs/TEST_DISPOSITION.md`.

**New files.**
- `tests/live-session/v6884-a5-echo.ts`: 9 cases. On `f385ed94` the pure playback-start case failed (actual undefined, expected `'drop'`), both u8 sessions failed ("the responder was not asked again", 2 !== 1) and u11 failed (2 !== 1).
- `tests/live-session/v6884-a5-no-qwen.ts`: 6 cases. On the before state 5 of 6 failed: the reasons, the note "Qwen + Apple Intelligence on this Mac", "Mode: qwen-apple", "Source: qwen-apple", the lifecycle "qwen-apple · egress none", and `modeLabel`.
- `tests/live-session/v6884-a5-lookup.ts`: 1 case. Before: the statement was looked up as the earlier question.

**Rewritten under rule 19.**
- `tests/live-session/v6882-gate-f.ts`: f1 "Sure." with no offer now expects no lookup; `setHybridSeat` replaces `setHybridModeName`.
- `tests/mounted-ui/v688-gate-a-setup-card.tsx`, `tests/mounted-ui/v6872-insights-turns.tsx`.
- `tests/mounted-ui/v6884-gate-b-preview.tsx`: 3 cases. Before: no `data-side`, no browser step.
- `tests/mounted-ui/v6882-ui-notes.tsx`: new glass case. Failed before: no glass border.
- `scripts/tai-store/feels-fast.test.mjs`: 14 pass. The new columns test failed before.
- `scripts/turn-trial.test.mjs`: 11 pass, 1 skipped (the Swift recorder needs `swiftc`).
- `scripts/probe/turn-1.test.mjs`: 13 pass.

## CI

Sandbox CI run 46457589445 on 3302e43a: success. Receipt VALID: 7 pass, 0 fail, 2 not run. Typecheck, build, native build, browser-sim (32 of 32), Swift tests (15 of 15) and design lint passed. Not run: evals-package-build (NEEDS_FULL_XCODE; it runs in Ty's check-up probe) and the quick lane's verdict, ESCALATED (code E1, one escalation, expected from the lock change): 292 files, 292 passed, 0 failed, 7 deferred. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46457589445

## Questions for Ty

1. **The unsure-mark reading.** The kickoff says a turn the voice layer marked unsure is never answered. Three of the four marks are not about whose words they are, and refusing them would break promises she makes today:
   - `closed-while-voiced` is set when the close happens at the 6 s voiced ceiling (A2). With the TV on, the input stays voiced, so every close of his would be refused.
   - `overlapping-audio` also marks the one rule's new turn (`-lN`): his words beyond the answered ones (a barge-in that continues).
   - `suppressed-words` marks the turn his continuation was joined into (A3's promise: a continuation heard over her reply is joined and answered once).

   So the reply path refuses only `held-during-playback`, the mark that says the words may not be his. Memory still skips all four. Is that the reading you want?
2. **The memory check-up's cap coupling.** Should "remembers correctly" be scored in its own session run (or without the cap of 5), so it measures recall only? Today one wrong keep can fail up to three cases.
3. **Dependencies.** Take adm-zip 0.6.1 now, with a try/catch around `intake.mjs`'s `getData`? Take katex 0.19.1, with a visual check of a math message on your Mac?

## Carried to .5 (additions)

- Smart Turn: re-run the trial at normal gain with more closes (Checkpoint 1: 13 closes, 6 continued, 2 caught, 1 wrong delay, 47 ms).
- The speed proposal (the decision during the settle wait), if Ty takes it.
- The memory check-up's cap coupling, if Ty agrees.

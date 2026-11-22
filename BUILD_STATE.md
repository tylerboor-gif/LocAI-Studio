# v6.8.8 Gate A2 (BUILT · Linux-checked · Swift compiled and Swift-only tests run on the sandbox Mac CI · NOT RELEASED · NOT QUALIFIED · closing check pending)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is accepted on Ty's Mac, except the two probe receipts named below. Sandbox CI: runs 45063709299 (`74907721`) and 45065560876 (`b680f0ae`) green; the run on the A2 tip is named by the lead. Details: `docs/build-contract/v6.8.8/GATE_A2.md`. Ty's steps: `docs/build-contract/v6.8.8/CLOSEOUT.md`, "The closing check".

- **A2-1:** `v686-mic.ts` expects the rows written in `tests/support/voice-input/scenarios.swift`, in order (it stopped at a fixed 15 once Gate A added a 16th). Sandbox CI green on `74907721`.
- **A2-2:** the routing decision names her "Tia" from the persona record (`routerInstructionsNaming`); router version 3; probe part `afm3-about-ty` rebuilt as a control under three names plus the shipped decision. **Ty's receipt on `b680f0ae` (Mac):** `NO_ROUTER_TEXT_ANSWERS`; the ChatGPT question is declined 3 of 3 under TIA, Tia and no name. The name is not the trigger. Carried to v6.8.8.1: that question is not looked up today (a declined decision sends the turn to Qwen with intent unknown).
- **A2-3:** `about_ty` last in `ROUTER_SCHEMA` with Ty's wording; `ownThings` is the decision's `about_ty` and not fresh; one line (`ABOUT_TY_TURN_LINE`) goes to both models on an about-Ty turn; an answer begun before the decision is not kept on such a turn; a don't-know is the answer. **Receipt on `b680f0ae` (Mac):** about Ty 15 of 18, not about Ty 15 of 15 answered, fresh 15 of 15, stale 18 of 18, `aboutCalledFresh` 0. Not proven: that both models obey the line.
- **A2-4 (Swift):** `RecognizerChannelPicker` picks one input channel; LocAI Voice always sets `converter.channelMap`. Cause from Ty's export: 6 discrete channels, no map, `outRmsMilli` 0. Scenario rows E16 to E23. Not proven: that the converter honours the map on Ty's Mac.
- **A2-5 (Swift and TypeScript):** echo cancellation with any mic: `voiceProcessingPlan` decides before the engine is touched; a mic chosen by name that is not the Mac's input never turns it on and says `chosen-mic-not-mac-input`; no stored lock (`blockedWithEcho` dropped); the switch is never disabled. A start that fails says why: LocAI Voice error codes, Mini TIA's line, Test Lab, TIA Activity "The microphone didn’t start". Not fixed: a failed default-moved re-route still falls through silently.
- **A2-6:** her voice heard back is judged by the sound's own time (`audioMs` against her playback on LocAI Voice's clock), with digits set aside, a short-turn overlap rule (500 ms), her words in front of his trimmed, and held partials. First values: 500 ms, 150 ms. Not proven on the Mac.
- **A2-7:** her note's job says what it waits for ("Waiting for the last conversation's summary to be saved.").
- **A2-8:** a Hands task counts as just finished for 10 minutes.
- **A2-9:** names (decision 6): TIA where she is shown or spoken to Ty; TAI kept where it is stored, matched, historical or a name another program must find (list in GATE_A2). Saying "TIA" interrupts her. The Wake test card left the rail (its Swift flag, TypeScript forwarding and tally stay unused).
- **Known failing, not from this gate:** `tests/hub-execution/v6875-gate8.ts` "planning the Hub refuses…" is in `KNOWN_FAILING`, bisected to `1bc1a817`: a plain job's planning call is checked on its low estimate (low $0.109, high $0.419, limit $0.25, so it plans). Fails wherever it runs. Carried to the later Hub build.
- **Not in A2:** the older tool-less native profile (the 8-second fallback uses it); Apple's "Sure thing—I'll be right back!"; whether Apple's echo cancellation removes Pocket's voice (read from the closing check).
- **Verification:** `tsc` clean; preflight `PREFLIGHT_METADATA_PASS`; `check:design` PASS; pre-push lane PRE-PUSH PASS on each push (boot check included; Swift NOT RUN here). Sandbox CI on the A2 tip: <lead fills>.

# v6.8.8 Block A, Gate A (BUILT except item 3 and the echo-cancellation fix · Linux only · Checkpoint A pending · NOT RELEASED · NOT QUALIFIED)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. **Swift not compiled on Linux.** Details: `docs/build-contract/v6.8.8/GATE_A.md`.

- **Item 0:** probe part `afm3-about-ty` (stage `afm-3`). First run on c5e95da8: not-about-Ty 15 of 15 answered, about-Ty 9 of 18. Now an A/B of two descriptions on both question sets; a declined decision is counted per question; a control for the question that was declined. Measures only.
- **Item 1:** LocAI Voice's capture record names the tap's channels and levels, the converter and what the recognizer is handed. Ty's live exports: echo cancellation on with the webcam as the Mac's default input is heard (converted 49‰, 14 results). The failing arrangement is not captured; **no converter change**.
- **Item 2:** `src/utils/tai/analyst/`: one "look into it" path. Clean-up proposals in downtime (timer beat, no conversation live, at most every 6 hours) from GitHub issues, this clone's recent commits (read only) and Hub job history, shown on Today with evidence and four actions (Open in Work Queue, File as a ticket, Make a draft job, Dismiss). Model facts from LocAI's own web lookup on the New models card: every field sourced or "unknown after looking"; prices wait for Confirm. Local model only; she writes nothing to GitHub and starts no job.
- **Item 3: NOT BUILT** (Ty's ruling, 11-22). `ownThings` is as on the tip.
- **Item 4:** Apple's instructions close on an identity line; Apple's evaluation "Carries a conversation" asks "Who are you?" with the light profile's real instructions.
- **Item 5:** one migration names Ty in noticed memories, summaries and the note; her echo is never learned or noticed.
- **Item 6:** in a profile session the hand-up offer is a line of that turn's light instructions, never of the prompt.
- **Item 7:** her reply heard back within 3 s is dropped; the settle cap restarts when a turn is reopened; the decision record says what else Apple's model was doing. **Echo cancellation on: not changed.**
- **Item 8:** spoken replies are prose and at most three short sentences unless Ty asks for more; page tables reach the model one sentence per row; web answers send at most 4 passages (7,748 to 3,795 characters on the fixture).
- **Item 9:** her spaces read TIA; the working-mode buttons take the rail's tint; "How TIA is set up"; the speed slider is signposted.
- **Hygiene:** the v6.8.8 build folder's size limit is 700 KB (allowlist entry, as v6.8.6.5 has).
- **Check-up:** Qwen's spoken-style line changed, so a check-up run will be asked for.

# v6.8.8 Block T, Gate T corrective (BUILT · Linux only · Checkpoint T corrective pending · NOT RELEASED · NOT QUALIFIED)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. **Swift not compiled on Linux.** Details: the corrective section of `docs/build-contract/v6.8.8/GATE_T.md`.

- **C1:** in instructions, labels and memory frames he is Ty; "boss" appears once, in the identity sentence, as an address. Learned memories are rewritten once more ("Ty said: …"). P1b's labels and router instruction changed too.
- **C2:** speech says her name as "Tia" (`speakable.ts`, from the persona record).
- **C3:** "Rewrite now" is spoken again; a line outside a conversation waits up to 20 s for her voice, then Apple, and Today says why.
- **C4:** every Apple reply is judged for a hand-up word; replies LocAI did not use are left out of the history Apple sees (new `appleModel.discard`; Swift spellings unproven on Ty's SDK).
- **C5:** no tool name and no "check" in the lines Apple is given for a calendar turn.
- **C6:** both personas say facts about Ty come only from what he told her; the honest-answer rule reads recall's state, not the decision's intent.
- **C7:** grouped and split source labels are kept out of speech.
- **C8:** Qwen's head start is ended before a lookup begins (cause named from code; Ty's record not read).
- **Known failing, not from this gate:** `tests/hub-execution/v6875-gate8.ts` "planning the Hub refuses…" times out, as on the tips before Gate T.

# v6.8.8 Block T, Gate T (items 1 to 10) - TIA (BUILT · Linux only · Checkpoint T pending · NOT RELEASED · NOT QUALIFIED)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. **Swift not compiled on Linux.** Details: `docs/build-contract/v6.8.8/GATE_T.md`.

- **Item 1:** one persona record (`src/utils/tai/personaRecord.ts`): TIA written, "Tia" spoken, TAI the system name, she/her, spellings, boss, wake test phrase, one stored voice. Read so far by the voice card, the audition sentences, the ambient defaults and the wake test.
- **Item 2:** `POCKET_VOICE_PACK` has all 21 Kyutai presets; an unlisted preset is offered and served by name; the voice card has Play (three rotating sentences, voice loaded first, nothing spoken if it cannot load) and "Use for TIA"; no carets; her host voice (no conversation open) uses the record's voice first.
- **Item 3:** wake phrases and minutes are saved; a "Wake test" card (LocAI Voice answers nothing in a test; counts and two-letter stubs for the screen only, never stored or sent). Swift scenario T1 runs on the sandbox Mac only. Known limit: it cannot tell a correct rejection from a missed phrase.
- **Item 4:** identity "You are TIA, the conversational voice of LocAI, Ty's private workspace. Call Ty boss, but only now and then."; "the owner" is "the boss" in TIA's own model-facing files; memory frames say "The boss…" with a one-time migration of learned memories; Qwen's fixed prompt changed (check-up run will be asked for). Block P's files (Apple brain, router intents) left; a question for Ty. Risk: she may over-use "boss"; no filter.
- **Item 5:** "checked" is out of the persona for every brain (the "Checked:" opener). Not proven on the Mac.
- **Item 6:** more acknowledgment lines (7 thinking, 5 Apple Cloud bridge).
- **Item 7:** "Rewrite now" is never spoken (`fromSettings`); when an Apple voice stands in for a line with no conversation open, Today gets one note naming it. No fallback change.
- **Item 8:** typed and heard names read the persona record (TIA and TAI); `Ambient.swift` and `Scribe.swift` carry both spellings, the twin matches.
- **Item 9:** the surface sweep: her name and pronouns only, about 205 files under `src`; Hub and Desk Lab out of scope.
- **Item 10:** "Hey TIA" is the default wake phrase (Ty's wake test: woke 8 of 9, never written "ty"; spellings "tia" only); the "Also answer to Hey Ty" switch and the acceptance rules that only told TAI from Ty are retired; a wake test that counts nothing says it heard nothing. Her voice: as Ty set it on the voice card.
- **Tests:** new `v688-gate-t-voice-wake.ts` (4), `v688-gate-t-cards.tsx` (2) and `v688-gate-t-identity.ts` (7), in `V688_REGRESSIONS`; `v6864-pocket-voice.ts` and `tai-always-on-panel.tsx` changed (named in GATE_T).
- **Verification:** see GATE_T.

# v6.8.8 Block P, P1b - Apple's Dynamic Profiles and the turn judgement (BUILT · item 0 proven on Ty's Mac · the rest Linux only · NOT RELEASED · NOT QUALIFIED · Checkpoint P pending)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Items 1 to 5 are **not verified on Ty's Mac**; nothing here is owner-Mac acceptance. **Swift not compiled on Linux.** Details: `docs/build-contract/v6.8.8/GATE_P1B.md`.

- **Item 0 (proven on Ty's Mac):** `afm3-permissive-split` on `5a9c4ea7`: `ALL_FOUR_WORK` (issue #101, comment 7069828970). The permissive model works inside a profile, with and without a tool. Why the older `afm3-permissive-profile` hung is not named.
- **Item 1:** one Apple session per conversation with a light and a tool profile (`AppleTurnProfiles.swift`; `appleBrain.ts`); a silent profile session falls back to the two sessions after 8 s and the record says why (`route.appleProfile`); the routing decision runs under Ty's guardrails setting. Swift not compiled here; three spellings not proven on his SDK.
- **Item 2:** `needs_fresh_information` carries the measured candidate description; `ROUTER_VERSION` 2; the two check-up datasets updated.
- **Item 3:** one typed decision judges every turn the rules do not own; the word lists and the pre-screen are removed (one list left, `NOT_A_SIMPLE_SHAPE`, a question for Ty); Apple's hold for the decision is 2,500 ms (was 600); a fresh turn, follow-ups included, reaches the lookup by the decision. First-word changes are expected from measured numbers only; none measured in the app.
- **Item 4:** a decision with intent `memory` and nothing recalled makes the honest answer the answer (`ownThings`): no non-answer catch, no private cloud. Not verified that Apple labels Ty's desk question `memory`.
- **Item 5:** the working mode is one Segmented of seven (short visible names, full names as hover and spoken text); Auto marks and names the state the last reply ran in. Only the not-local look seen in the real rail.
- **Not named:** the in-app decision's extra second (Ty's transcripts were not available to this session). Each decision's record now carries `decisionParts` and `decisionAlongside`; Checkpoint P's export names it.
- **Tests:** new `v688-p1b-turns.ts` (12 proofs), `v688-p1b-profiles.ts` (8), `v688-p1b-working-mode.tsx` (4), all in `V688_REGRESSIONS`; script tests `turn-profiles.test.mjs` (4) and `afm-3.test.mjs` (15, 3 new for item 0, 1 changed). Existing tests moved to the new promises, none weakened; renamed proof ids are listed in GATE_P1B.
- **Not done:** P1a answer 3 (a Hands task counts as just finished for 10 minutes).
- **Verification:** see GATE_P1B.

# v6.8.8 Block P, P1a - how a turn reaches Apple (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · owner step pending)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. **Swift not compiled anywhere yet** (no `swiftc` in the container; the sandbox Mac compiles LocAI Senses on push; the `afm-3` programs compile only on Ty's Mac). Details: `docs/build-contract/v6.8.8/GATE_P1A.md`.

- **Item 1, probe stage `afm-3` (measures only, no owner step, no spend):** switch at real size, one session, the permissive profile, a guided light reply, the fresh field, decision warm-up, Qwen contention. Nothing is measured yet.
- **Item 2:** the current-facts reason is set after the lookup, from what it did (`FreshLookupOutcome`).
- **Item 3:** Swift has no goals table; TypeScript's `workingLine` is sent on open and every respond.
- **Item 4:** `workingProfileFor`'s keyword regex is gone; Auto reads state (`workingProfileFrom`, `workingStateOf`, `handsTaskState`, `routeIntent`).
- **Item 5:** a turn the remark rule sent to Apple carries no recalled memory, for either model (`withheld: remark` on the record).
- **Item 6:** a hand-up that is not a complete request looks up the owner's latest complete request in the conversation.
- **Tests:** new `tests/live-session/v688-p1a-turns.ts` (8 proofs, in `V688_REGRESSIONS`) and `scripts/probe/afm-3.test.mjs` (12); changed to state inputs, none weakened: `v687-working-mode`, `v6872-apple-answers`, `v6874-prompt-layers`, `v688-u4-web`, `hands-native.test.mjs`. Pre-push verdict: PRE-PUSH PASS (boot check, 203 test files; 403 left to sandbox-ci). Swift not compiled.
- **Moved out of v6.8.8 (Ty, 2026-11-21):** the Desk Lab correctives (capture, push, held, nothing new on a straight-up lift, D1/D1R/D2 first values) go to the iPhone scan track. The desk stages (`desk-1`, `desk-2`, `desk-3`, `desk-3-capture-measure`, `desk-gestures`) are not run again in v6.8.8; Checkpoints D1R and D2 and U3 step 4 are not asked of Ty.
- **Next owner step:** `npm run probe -- --stage afm-3 --sha <tip>` (no spend, no speaking), then TAI learned shows "Skipped: a scripted run".

# v6.8.8 Gate M2 - TAI recalls what is relevant, learns from typed turns, and says when recall gave up (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_M2.md`.

- **Item 1:** ordinary recall keeps a memory only when it and the sentence share a content word longer than two letters (the store's stemmed tokenizer; `sharesContentWord`, `gateWords`); the page sends the sentence as `about`; a pointing sentence goes by its topic. Core obeys the same check; `kinds` and `recent` and CORR-03 are unchanged.
- **Item 2:** the observer handles `user.typed` like `user.final` (learn, reinforce, correct). `correct` takes `sessionStartedAt`; a correction from a scripted conversation is skipped and logged. A paired device's turns arrive as typed turns, so they are learned now.
- **Item 3:** `route.memory` is never absent when recall was attempted (`basis: 'none'`, `gaveUpAfterMs` when it gave up). The store's `QUERY_EMBED_WAIT_MS` is 350 ms (was 600); the app's `MEMORY_WAIT_MS` stays 500 ms. The dispatcher's one-at-a-time `memory.recall` is not changed.
- **Item 4:** a memory with source owner is packed as `The owner told you: "…"` inside the same budgets.
- **Tests:** new `tests/live-session/v688-gate-m2-recall.ts` (in `V688_REGRESSIONS`; claims `v688.m2.recall_needs_a_shared_word`, `v688.m2.typed_turns_count`, `v688.m2.recall_says_when_it_gave_up`, `v688.m2.owner_memories_are_his_words` in `planIntent.ts`). Test results are filled in the gate report by the builder.
- **M2b corrective:** item 1's check now reads Apple's NaturalLanguage tagger (LocAI Senses op `contentWords`: nouns, names, adjectives as lemmas), not a hand stop list. Memories are tagged at write and by the index pass (`words` table); the turn is tagged alongside its embedding inside the query wait. The store's own framing and the `selfNames` setting never count. A turn with no content words recalls nothing by similarity. When Senses cannot tag, item 1's word rule runs; `route.memory.gate` says which (`tagger` or `words`, `tagFailed`). New test `tests/live-session/v688-gate-m2b-tagger.ts`; the real tagger is compiled in `tai-senses.ts` (sandbox Mac).
- **Next owner step:** Ty's Gate M2 check (about 5 minutes, no spend, typed), end of GATE_M2.

# v6.8.8 Gate M - TAI's memory learns only from Ty, plus five small probe fixes (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_M.md`.

- **Changed:** scripted windows on the launcher (`/tai/memory/scripted`; the probe kit's `runStage` and the speed check open and close them): a conversation that started inside one feeds no noticed memory or episode, reinforces nothing, and TAI's own "remember" puts are refused while one is open, each refusal logged as "Skipped: a scripted run"; the forget button removes everything TAI picked up by himself (any tier, summaries included; a noticed memory Ty later asked to remember is core and kept) and the confirm shows counts first; `route.memory.scores` (raw similarity, two decimals, same order as `ids`); probe fixes: `desk2-where-to-start` out of `open-1` and `talk-1`, `afm2-picture-compare` is a question, a `--only` run has its own receipt comment, `talk-lib.mjs` paths corrected.
- **Not done:** item 4d. The planner's premise was wrong: the quick lane strips comments before reading paths, so a one-line comment naming `entry.tsx` changes nothing; the layout tests' `entry.tsx` stays UNCOVERED. Left for the planner.
- **Tests:** new `tests/live-session/v688-gate-m-memory.ts` (in `V688_REGRESSIONS`), `scripts/probe/gate-m.test.mjs`; changed to the new promises, none weakened: `v6873-memory-screen.tsx`, `afm-2`, `k2-probe-truth`, `open-1`, `talk-1` script tests; two checks in `v6873-memory-tiers.ts` now really await their async body. Test results are filled in the gate report by the builder.
- **Next owner step:** Ty's Gate M check (about 5 minutes, no spend), end of GATE_M.

# v6.8.8 Gate K2 - probe truth and cleanup (BUILT · both slices (items 1 to 9); the candidate is the branch tip named in the session report · Linux only · NOT RELEASED · NOT QUALIFIED)

Branch `claude/zealous-lamport-joay5y`. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_K2.md`.

- **Changed (slice 1):** `--only <step id>` runs one step; stage `open-1`; `talk-waits` reports the answer's time and named waits per turn; the side-by-side cannot pass with no marked answer and carries Apple's error codes as counts; `desk2-where-to-start` accepts an attached object look; the sides receipt places every failed try; the desk hand-over default is the inline picture limit (180 KB); preflight claims declared; the Workbench picture picker is the shared Segmented control.
- **Slice 2 (item 9):** one row per capability on TAI > What TAI can do, drawn with the shared SettingRow; one switch per standing read; no row reads On and Cannot run together; Find files needs a folder; "Cannot run" only for macOS.
- **Tests:** new `tests/live-session/v688-k2-probe-truth.ts` (in `V688_REGRESSIONS`), `scripts/probe/open-1.test.mjs`, `scripts/probe/k2-probe-truth.test.mjs`; none weakened; also `v688-k2-capability-rows.tsx` and `-layout.ts`.
- **Next owner step:** stage `open-1` after Gate U4: `npm run probe -- --stage open-1 --sha <tip>`.

# v6.8.8 Block U, part 4 (U4) - current facts reach the web (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · Checkpoint U4 pending)

Branch `claude/zealous-lamport-joay5y`; base `dc5be44f`; **the candidate is the branch tip** named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_U4.md`.

- **Changed:** a second typed hand-up, `NEEDS_WEB` (`CURRENT_FACTS_SENTINEL`), for Apple and Qwen: nothing of it is shown or spoken and LocAI runs the existing web lookup (`context.freshLookup`) for it; Qwen's line rides the turn note only on a turn LocAI could look up; Apple's hand-up line rewritten (plain hand-up for reasoning, typed for current facts); the confirm note gives no phrase to paste; probe part `light-facts` now compares the hand-up line (30 asks).
- **Tests:** new `tests/live-session/v688-u4-web.ts` (5 proofs, in `V688_REGRESSIONS`); changed, none weakened: `v688-u3-turns` (one proof), `talk-1.test.mjs`. Results are in the gate report.

# v6.8.8 Block U, part 3 (U3) - the turn corrective (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · Checkpoint U3 pending)

Branch `claude/zealous-lamport-joay5y`; base `89bc21b6`; **the candidate is the branch tip** named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_U3.md`.

- **Changed:** a recognizer final for a turn closed on provisional words is absorbed into that turn (Swift `BargeIn.swift`); desk looks are recorded in Activity (`RECORDED_READS`); with the switch off "What is this?" and the copy's ask are refused by LocAI with one refused `desk-look` row; Apple's compact memory header and light prompt (`appleLightPrompt`) reworded; one closed class of question openers for the remark rule; the spoken-style line goes to Qwen with the turn and speech drops emphasis, heading and list marks; "Where do I start?" is told the reply before came from a desk look; probe stage `talk-1` gains `native-apps-build`, `talk-waits` and `light-facts` and measures waits per sentence.
- **Swift:** `BargeIn.swift` and `scenarios.swift` were not compiled on Linux; the Swift simulation tests are NOT RUN here.
- **Tests:** new `tests/live-session/v688-u3-turns.ts` (8 proofs, in `V688_REGRESSIONS`); changed, none weakened: `v6862-gate-s-r2`, `desk-2.test.mjs`, `talk-1.test.mjs`, `tai-voice-bargein`, `v6874-prompt-layers`. Results: typecheck, build and boot check passed; pre-push quick lane PRE-PUSH PASS (the boot check and 69 test files, 7 NOT RUN needs macOS, 84 left to the push). Item 1's Swift proof and scenarios are NOT RUN here and have never been compiled.

# v6.8.8 Block P, P0 - Apple's Dynamic Profiles measured, a real side-by-side for picture reading (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · Checkpoint P0 pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Pushed on the branch; the candidate is the branch tip named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. **Swift not compiled anywhere yet** (no `swiftc` on Linux; the sandbox Mac compiles on push). Waits on Checkpoint P0 (probe stage `afm-2`). Details: `docs/build-contract/v6.8.8/GATE_P0.md`.

- **Measurement and Workbench only:** nothing about how TAI takes or answers a turn changed; no change to routing, prompts, persona, or which model reads a picture in a conversation.
- **Item 1, probe stage `afm-2`:** standalone Swift programs for tools per profile, modifiers, the tool-call hook, history transform, continuity across a switch, switch cost, a picture in a profile session, and a Private Cloud Compute profile (a standalone program and the probe-only `afm2Probe` module in LocAI Senses, `pccProfile` op; `build.mjs` typechecks the `.model(_:)` lines first). Then `afm2-picture-compare`. One y; two calls of the free daily allowance.
- **Item 2, any-size picture in the Workbench:** over 180 KB goes through the exchange directory (LocAI Senses reads and deletes it at once; the launcher deletes it on every path); `respondImage` accepts `image.path`. A picture over Apple's bound (4 MB, 2,048 px) is drawn smaller in the page. Cause: `readDroppedPicture` refused over 200 KB; the launcher, supervisor (256 KiB) and broker (1 MiB) caps made raising one limit not enough.
- **Item 3, side-by-side:** the last eight desk looks (page memory, 15 minutes each, unchanged) in a table with Right / Wrong marks per answer and "Ask Apple about all of them"; one numbers-only row (suite `picture-compare`). Nothing is sent to Qwen from the Workbench.
- **Item 4, Today:** a done or failed job leaves Today at "Got it"; a conversation-given or heartbeat job leaves when it ends. Activity history keeps every one.
- **Found, not fixed:** the Desk Lab's no-conversation hand-over can fail with `args-too-large` for a picture between about 192 and 200 KB (a TAI path; for the planner).
- **Tests:** new `tests/mounted-ui/v688-p0-workbench-today.tsx` and `tests/live-session/v688-p0-picture-exchange.ts` (both in `V688_REGRESSIONS`) and `scripts/probe/afm-2.test.mjs`; changed: `v6874-apple-picture-trial` (the "over 200 KB" refusal now asserts an unreadable file is refused and never sent, since Ty reversed that promise on 2026-11-20). `v686-macos27-readiness` unchanged and passing.
- **Test results:** typecheck and boot check pass; every P0 test and every direct importer of a changed file pass on Linux; the pre-push lane's one FAIL (`gallery-radial-preview.tsx`) is this shallow clone missing an old commit and passes once it is fetched. Detail in GATE_P0 "Verification".
- **Not verified:** anything on the Mac; every Dynamic Profiles question is open until Checkpoint P0.

# v6.8.8 Block U, part 2 (U2) - how TAI takes and answers a turn (BUILT · Linux only · NOT RELEASED · NOT QUALIFIED · Checkpoint U2 pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; base `ee327c9f`; **the candidate is the branch tip** named in the session report. **Not verified on Ty's Mac**; nothing here is owner-Mac acceptance. Waits on Checkpoint U2 (probe stage `talk-1`). Details: `docs/build-contract/v6.8.8/GATE_U2.md`.

- **Item 1, joined turns:** words that arrive after a model's plain reply began carry `continues` and are judged, routed and answered as the whole sentence; Apple's hand-up line reworded; after a Qwen answer a turn takes the light lane only when it is plainly a remark, read from state.
- **Items 2 and 3, which turns wait:** an unrecognised turn waits for the typed decision only when the Desk Lab is live and Ty lets TAI see it, or the Hub is in play (switch on, or a TAI-started job alive). With the switch off and no live job a build request is an ordinary turn. Apple starts unheard while the decision is out.
- **Addendum 3a:** a hand holding something counts as indicated (only while a capture from the hand is on; LocAI Senses unchanged).
- **Item 4, persona:** truthfulness reworded (Qwen and Apple); voice and conversation style said to be settings. **Qwen's fixed prompt changed:** the planner will ask Ty for a check-up run.
- **Item 5:** short spoken Hub updates (one name, no path).
- **Item 6:** the Hub view's last branches say what is true instead of "needs setting up".
- **Item 7:** probe stage `talk-1` (`talk`, plus the two desk parts moved from `desk-2`).
- **Known failing:** `tests/live-session/v6873-desk-routing.ts` left `KNOWN_FAILING` (it passes, unchanged). It addresses "What is this?" and "Where do I start?" getting no desk decision, in code; unverified on the Mac.
- **Tests:** new `tests/live-session/v688-u2-turns.ts` (8 proofs, in `V688_REGRESSIONS`) and `scripts/probe/talk-1.test.mjs` (6 tests); changed, none weakened: `v6875-gate8-router`, `hub-execution/v6875-gate8`, `v6862-persona-truth`, `v6874-floor-routing`, `v6874-floor`.
- **Test results:** typecheck clean; pre-push quick lane PRE-PUSH PASS (boot check and 95 test files, 9 NOT RUN needing macOS; 129 left to the push; E1 `suites.ts` for the milestone run). Detail in `docs/build-contract/v6.8.8/GATE_U2.md`.
- **Not verified:** anything on the Mac; every "after" timing is expected from code, not measured.
- **Not done:** the long first reply after a quiet spell; "held" outside a capture; a question split into two turn ids by LocAI Voice's own close; a web lookup for a follow-up that stays with Qwen by rule.

# v6.8.8 Block D step D2 - handling a copy (BUILT · Linux-verified only · Swift not compiled here · NOT RELEASED · NOT QUALIFIED · Checkpoint D2 pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_D2.md`.

- **Cause:** Ty's receipt on 0b8d67c7 (capture FAIL, 7 captures, 6 copies, 85 tried, 27 kept; a USB stick came out as keyboard with a hand-shaped hole). The cut used every foreground instance touching the hand; a copy was let go whenever the hand was not read closed for 250 ms; "away" came from the corners; the hand that captured could then handle the new copy; objects across the edge never became events; Mini TAI had few spots; a no-conversation hand-over went through Qwen's readiness check.
- **Changed:** the capture's cut keeps only what differs from a no-hand picture at the hand (fallback: the one instance most in the grip); only an open hand (or 1.2 s unseen) lets a copy go; "away" from the hands' wrist-to-knuckle direction, every open-hand move off the copy reported; a hand is held off the new copy after a capture; objects across the edge get a dashed outline once no hand is in view for 1 s; more Mini TAI spots on the stage edges; no-conversation hand-over goes to Apple's on-device model; one shared switch drawing in the selected card's colour on TAI's panels; the memory line no longer names the sandbox; Mini TAI's placements counted first (`tai-dock` row) and soft overlap alone no longer moves him; probe parts `handling` and `dock`.
- **Swift:** changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift` and `tests/support/desk-memory/main.swift`; the twin mirrors it. Swift not compiled on Linux; `swift_matches_the_twin` NOT RUN here.
- **Tests:** new `tests/live-session/v688-desk-handling.ts` (6 proofs, in `V688_REGRESSIONS`, passes); new proofs in the desk-memory, desk-presence, dock-placement, rail-layout and desk-sense tests and the probe tests; existing tests changed only where this gate changed what they pin (list in GATE_D2). Typecheck PASS. Pre-push verdict: PRE-PUSH PASS on this tree: the boot check (62 views, 0 failed; its build runs the typecheck) and 173 test files, 2 NOT RUN (needs macOS: `tai-senses.ts`, `v686-mic.ts`); 334 test files left to the push (sandbox-ci, no budget). For the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts` (planned against `origin/main`; this gate only added one regression path), UNCOVERED `tests/support/desk-capture-layout/entry.tsx`, `tests/support/rail-layout/entry.tsx`. The pre-push verdict only, never a quick-lane PASS for the whole change..
- **Not verified:** anything on the Mac; the Swift compile; the first values; which of Mini TAI's moves Ty sees (needs the `dock` counts).
- **Found, not this gate's:** two desk-routing proofs already fail on 0b8d67c7 (U2's). U2 addressed them in code; unverified on the Mac.
- **Not done:** the sandbox VM's state is still unknown to LocAI; U2's items.

# v6.8.8 Gate C - TAI's settings rail (BUILT · Linux-verified only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_C.md`.

- **Changed:** Apple Cloud is a card like Ambient listening, with Off / When I ask / Automatic on one line (new `CapabilityCard`, `Segmented` `fill`; stored settings unchanged). Conversation style is open, no fold. Wake phrases and time is an open card under Ambient listening, with Hey Ty as the shared Toggle and the shared Field. Listening & minutes left the rail and sits with the Take minutes row in What TAI can do > Discover capabilities. Raw setting checkboxes (Hey Ty, Echo cancellation, model "use the default", Polish minutes, Apple Notes, Resume) are the shared Toggle; consents and approvals untouched; design-rules allowlist shrank by 6. A job of TAI's own that Ty cancels (never-mind, owner-stop) leaves Today; Activity history keeps it; other cancels stay. Plan amendment 1 committed unchanged.
- **Tests:** new `tests/mounted-ui/v688-gate-c.tsx` (7 proofs) and `v688-gate-c-rail-layout.ts` (headless Chrome, 270 px, light and dark; NOT RUN without Chromium), both in `V688_REGRESSIONS`, 7 claims in `planIntent.ts`. Seven existing tests updated where this gate changed what they describe, none weakened.
- **Verified on Linux:** typecheck; design-rules check; touched tests pass except `v686-mic` Swift simulation `v686.e.input_choice_sim` (NOT RUN, no swiftc; same on bbcd6612); preflight PREFLIGHT_METADATA_PASS.
- Pre-push verdict: PRE-PUSH PASS (boot check and 172 test files; 2 NOT RUN, needs macOS; 327 left to the push). Boot check PASS, 62 views. Owner check pending; not owner-Mac acceptance.
- **Not verified:** anything on the Mac; the Discover capabilities look (test only, not by eye).
- **Open:** GATE_C Questions (a) Ambient listening switch drawing, (b) other cancels on Today.

# v6.8.8 U1 part 1 - TAI's own screens (BUILT · Linux-verified only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_U1.md`.

- **Changed:** Mini TAI shows a line naming what TAI is doing (from his job board); the simulation line and Stop show only while a simulation runs. Accepted, rejected and stopped Hub jobs leave Today at once (Activity history still lists them until a restart); a rejected job now ends on TAI's side (it was read as "complete"). "Said by your automations" moved from Activity to What TAI can do > Automations; the Vision fold shows once, on Discover. Apple Cloud is one three-way control. Older switches on the Apple Cloud, MacGPT and What TAI can do panels are the shared Toggle.
- **Verified on Linux:** typecheck; new `v688-u1` (mounted-ui 6 proofs, hub-execution 1); updated Gate 8, capability-surfaces and r2-corrections tests; preflight pass. `tests/hub-execution/v6875-gate8.ts` still fails the known way.
- **Not verified:** anything on the Mac; the look in light and dark.
- **Pre-push lane (after merging Gate S parts 1 and 2):** PRE-PUSH PASS, boot check 62 views 0 failed, 168 test files (1 NOT RUN: needs macOS), 320 left to sandbox-ci; every test U1 touched run by hand on the merged tree: 7 of 7 pass; for the milestone run: UNCOVERED scripts/boot-check.mjs, E1 src/utils/bench/suites.ts.
- **Not done:** the phrase table in `taiHub.ts` got one entry for rejected jobs; TAI's turn decision is otherwise untouched, for the later session that owns it.

# v6.8.8 Gate S, parts 1 and 2 - the Hub's job save (BUILT · Linux-verified only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Scope is Ty's one exception to "Hub work is cosmetic only": how jobs are saved and loaded. Details: `docs/build-contract/v6.8.8/GATE_S.md`.

- **Cause (from the code):** Ty's `hub-tai` receipt (f99e2e5b) shows 88 freezes over 50 ms; the five longest (2.2 to 4.5 s) were an unnamed callback in `hub.ts`. `persist()` waited 250 ms after any job change, then serialised every stored job into one block on the main thread and wrote it.
- **Part 1 (pushed, `bf4fae4c`):** named save callback `hubSaveJobsAfterChange`; timed block write; `idbWriteBatch`, `idbReadKeysAndPrefix`; numbers-only `hub-save` row (`src/utils/hubSaveStats.ts`); probe stage `hub-save` (one free action, about 2 minutes, no spend).
- **Part 2 (fix):** `src/utils/hubJobStore.ts`: one record per job (`hub:job:<id>`) plus a small index; a save writes only the changed jobs in one transaction; saves run in a chain and `flushJobs` still writes now; the old block is moved once, verified before it is deleted, crash-safe, downgrade-merged. Planning, running, checks, self-build, ticket jobs, the remote lane, the publisher and wallet loading untouched. Loading is not slower (23 ms vs 21 ms, 200 jobs, Linux); the Hub's start wait is wallet hydration (#53), not changed.
- **Tests:** `tests/hub-execution/v688-gateS.ts` (in `V688_REGRESSIONS`; 9 claims, all pass), `scripts/probe/hub-save.test.mjs`. Three older tests read stored jobs through `readStoredJobsForTests()` now, same assertions.
- **Verified on Linux:** part 1: typecheck, boot check, quick lane PRE-PUSH PASS, preflight pass. Part 2: `v688-gateS` 9 of 9 and the neighbouring tests; quick lane and boot check for part 2 are filled in at push (GATE_S).
- **Not verified:** anything on the Mac; the real save time (expected: the size of the one changed job, a few ms, under 50 ms) and the one-time move's cost (2 to 4 s, once, in slices) come from the `hub-save` receipt.
- **Not done:** showing the job list before wallets load (#53), out of scope.

# v6.8.8 Block D step D1R - capture from the hand (BUILT · Linux-verified only · Swift not compiled here · NOT RELEASED · NOT QUALIFIED · Checkpoint D1R pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_D1R.md`.

- **Cause:** Ty's receipt on bbcd6612: 2 captures, both started by the button, both idle at 30 s on "Raise it", 0 tried. A view only counted when its object number matched the enlarged copy's, and the two never matched. The tracker was replaced or dropped by desk memory's own events, followed the palm nearest where the object lay, and ran only with a marked work area. The prompt card was dimmed text on a see-through backing.
- **Changed:** a capture is its own object (LocAI Senses id 300001 on), made in one place by the capture command, with no dependence on selecting, lifting, enlarging or a marked work area. One control on the preview, "Capture what I’m holding", or the C key. The hand that holds something is followed (longer palm if two); a hand that holds nothing never is. It ends by `released`, `full`, `idle`, `handGone` (new, 6 s with no hand), `discarded` or `stopped`. The copy is made from the views and put on the stage with its turntable. An ✕ on the prompt card and on the turntable line, and Escape, discard. Prompts have a nearly solid backing and full-contrast text (`src/styles/91-v688-d1r.css`). Arrow keys reach every view of both sets.
- **Removed:** `objectPickedUp`, `objectReturned`, `canCapture`, `viewsOf`, `copyOf`, the `pickups` map, "See more of it", Swift and twin `DeskSides` and the set-down rule. A capture is no longer tied to a copy.
- **Probe:** stage `desk-3` rewritten (capture of three objects from the hand, then the turntable by key); new metrics in `classifyCapture` and `classifyTurntable`; nothing in it asks for a selection, lift, enlarge or gesture.
- **Swift:** changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift` and `tests/support/desk-memory/main.swift`. Swift not compiled on Linux; the twin mirrors every change; `swift_matches_the_twin` is NOT RUN here.
- **Verified on Linux:** typecheck and production build; the touched Desk Lab tests; new layout proofs in `tests/mounted-ui/v688-desk-capture-layout.ts` (still in `V688_REGRESSIONS`; no new test file this gate, so `suites.ts` is unchanged). Pre-push verdict: `npm run test:quick -- --pre-push` on this tree, before the merge with Gate C's push: PRE-PUSH PASS, the boot check (its build runs the typecheck) and 168 test files, 1 NOT RUN (needs macOS: it compiles Swift); 321 test files left to sandbox-ci on the push; for the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`, UNCOVERED `tests/support/desk-capture-layout/entry.tsx`. The pre-push verdict only, never a quick-lane PASS for the whole change. On the tree merged with Gate C: typecheck, design-rules check, the boot check (62 views) and the touched Desk Lab tests run again, PASS (`swift_matches_the_twin` NOT RUN, no swiftc).
- **Not verified:** anything on the Mac; the Swift compile; `swift_matches_the_twin`; the real hand choice with the mouse under a hand; the first values (3 tries, 6 s, 2 palm lengths, 1 s).
- **Not done:** handling a lifted copy, the swipe-away gesture, the memory banner's wording and desk routing (D2 and U2); no gate threshold changed; D2 is not started.

# v6.8.8 Block D step D1, correction - capture with a hand full (BUILT · Linux-verified only · Swift not compiled here · NOT RELEASED · NOT QUALIFIED · Checkpoint D1 pending again)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_D1.md`, section "Correction".

- **Cause:** Ty's receipt on 0ae77481 (3 captures of 1 object, 25 tried, 5 kept; sameView 13, tooBig 7). The capture's prompts and buttons were under the fold, so he scrolled with a hand full.
- **Changed:** a capture needs no click, key or scroll. With a copy enlarged, picking the object up starts it. The prompts, the dots, the count and the coaching line are on the preview. It advances itself and ends by set-down, full sets, or idle (12 s; "Raise it" gives up at 30 s). "Next step" and "Done" are gone. The turntable (dots, "View 2 of 5", previous / next, arrow keys) is on the preview.
- **Spoken prompts:** each prompt is said once through the live voice session when one is on (`sayHostLine`); text only otherwise. Not heard on a Mac.
- **Cut-out:** only the hand's own bones make a grip; the forearm is trimmed; what lies more than 1 palm behind the wrist is never kept. The 12 square palm limit, the 2.5 palm crop and the 0.08 difference threshold are unchanged. The receipt now shows the spread of the difference and of the kept area in square palms.
- **Probe:** numbered steps and one short question per part; live "object N of 3 done" lines; `endedIdle` replaces `endedDone`; new metrics `startedByPickup`, `startedByButton` and the spreads.
- **Mac check:** `swift_matches_the_twin` was red because the twin pushed its G line in a different place from the Swift harness. Fixed on the twin's side; the failure now names the first differing line. A second difference may still be behind it.
- **Verified on Linux:** typecheck; new `v688-desk-capture-layout` (headless Chrome 1400 x 1100, in `V688_REGRESSIONS`; 1 proof, passes with Playwright and over DevTools); updated turntable (10 proofs), desk-watch, replica-stage, replicator, desk-memory and `desk-3.test.mjs` (8 tests).
- Pre-push verdict: `npm run test:quick -- --pre-push` on this tree: PRE-PUSH PASS, the boot check (its build runs the typecheck) and 168 test files, 1 NOT RUN (needs macOS: it compiles Swift); 321 test files left to sandbox-ci on the push; for the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`, UNCOVERED `tests/support/desk-capture-layout/entry.tsx`. The pre-push verdict only. Run on their own as well: the five touched Desk Lab test files and the 372 probe tests, all PASS except `swift_matches_the_twin` (NOT RUN here, no swiftc).
- **Not verified:** anything on the Mac; the Swift compile; `swift_matches_the_twin` (NOT RUN, no swiftc); whether the sandbox Mac has a browser for the layout test (no browser reads NOT RUN, counted as a failure).
- **Not done:** no threshold calibrated (1.0 palm behind the wrist, 12 s and 30 s waits are first values); the layout test page is the Desk Lab alone; D2 is not started.

# v6.8.8 Block D step D1, part 2 - guided capture and the turntable (BUILT · Linux-verified only · Swift not compiled here · NOT RELEASED · NOT QUALIFIED · Checkpoint D1 pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_D1.md`.

- **Changed:** after a lift, "See more of it" starts a guided capture (raise, turn round, turn over) with a coaching line when a try keeps nothing. LocAI Senses tries views only while a capture is on (the 30 s window and four-view cap are gone). A view is kept only if sharp enough, big enough, mostly not hand and different from the last one. Up to 12 views per object. The enlarged copy is a turntable: the turn gesture steps views, flip goes to the turned-over set, mouse buttons do the same. Keep saves all views (12 MB cap per object). A spoken look uses the view showing. New probe stage `desk-3`. Swift changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift`.
- **Planner's correction (from the 9cab4d60 receipt) is built in:** the cut sizes the object in palm lengths of the holding hand (0.1 to 12 square palms); the desk rule takes the hand away first (surface 0.85); the crop is 2.5 palms around the hand. The lift is measured only, and the receipt has `liftUnknown`. Not measured on the Mac.
- **Verified on Linux:** typecheck; design-rules check; new `v688-desk-turntable` (9 proofs); updated desk-memory, desk-watch, replica-stage, replicator and kept-objects tests; `desk-3.test.mjs` 7 tests.
- **Not verified:** anything on the Mac; the Swift compile (not compiled here; sandbox Mac CI compiles it on push, not read); `swift_matches_the_twin` (NOT RUN, no swiftc). The four capture thresholds (sharp 1.5, short side 48 px, hand share 0.85, difference 0.08) are first values, not measured on the Mac.
- **Not done:** the corrected cut and the capture thresholds are not measured on the Mac yet; the close-up camera is not used by guided capture; a kept copy's views cannot be shown to TAI as pictures; `desk2-sides` still exists (D2 desk debt).

# v6.8.8 Block D step D1, part 1 - the cut-out (BUILT · Linux-verified only · Swift not compiled here · NOT RELEASED · NOT QUALIFIED · Checkpoint D1 part 1 pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_D1.md`.

- **Changed:** from Ty's D0 receipt (26 tries; today's way kept 6, 11 too-big, 9 no-foreground), the area band punished distance: an object raised toward the camera looks bigger by the square of how much nearer it is. The upper limit is now 6 x area at rest x lift² (lift = palm now / palm at the desk, clamped 1 to 4; unknown palm gives lift 1, the old band). `restPalm2` uses the palm at the desk. The measuring row and receipt now name where each no-foreground was decided, show old band against new on the same tries, and drop the whole-frame ways (at most 61 numbers).
- **Verified on Linux:** typecheck; `v6873-desk-memory` JavaScript assertions including three new; `v688-desk-measure` 6/6; `desk-3.test.mjs` 4/4.
- **Not verified:** anything on the Mac; the Swift compile (none of it compiled here; sandbox Mac CI compiles it on push, not read); `swift_matches_the_twin` (NOT RUN, no swiftc); what the real lift is (the receipt's `medianLift` will show).
- **Not done:** the no-foreground cause (9 of 26) is not named and nothing was changed for it; the next receipt's counts name it. D1 part 2 (guided capture and the turntable) is not built yet.

# v6.8.8 Block D, D0 - measure the held-object cut-out (BUILT · Linux-verified only · Swift not compiled here · NOT RELEASED · NOT QUALIFIED · Checkpoint D0 pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_D0.md`.

- **Changed:** GATE_D0 section 1 names, from the code, what decides "no-foreground" and "too-big". The Desk Lab has a "Measure held objects" switch (off by default; off, the track call is unchanged). On, LocAI Senses measures each more-sides try four ways (crop or whole frame, hand taken away by capsules or by Apple's person mask) and, with a close-up camera chosen, one close-up still per try; the page records `desk-side-measure` rows of numbers and closed-list codes. New probe stage `desk-3-capture-measure` (report-only). The probe kit now speaks at least every 20 s (was 30 s), in every stage. Swift changed in `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift`, `ObjectLiftModule.swift`. New test `tests/live-session/v688-desk-measure.ts` (in `V688_REGRESSIONS`), `scripts/probe/desk-3.test.mjs`.
- **Verified on Linux:** typecheck, build and boot check (62 views), the new test files, the JS side of `v6873-desk-memory` (including the measured cut equal to the side cut), desk watch and tracker tests, probe tests 118/118. Quick lane verdict in GATE_D0 section 5.
- **Not verified:** anything on the Mac; the Swift compile (NONE of it compiled here; the sandbox Mac CI compiles it on push, not read); `swift_matches_the_twin` (NOT RUN, no swiftc); how Apple's masks really behave on held objects; the timing cost of measuring (estimated at a few hundred ms per try, not measured).
- **Not done:** D1 is not started (the planner names the cause from the Checkpoint D0 receipt first); the `desk-1` steps that never ran (`desk-objects`, `desk-pickup`, `desk-replay`) and `pickup-b` were not re-run.

# v6.8.8 Gate 0b - three things Gate 0 left, and one measurement (BUILT · Linux-verified only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Branch `claude/zealous-lamport-joay5y`; base `89b2064e`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance; the milestone grid was not run. Desk Lab (D0, above) is another session's work on this same branch. Details: `docs/build-contract/v6.8.8/GATE_0B.md`.

- **Changed:** "Waiting on you" no longer drawn over the card's status line (1); one "Needs you" pill per job (2); a job that ended before a restart is not put back on TAI's board, so it is not announced again or listed under "What TAI is working on" (3; within one session an accepted job still shows once on Today, Gate 8's design, Ty to decide); probe rows for `hub-tai-start`, `hub-tai-answer` and `hub-chess-build` carry the script and function names from long freezes, nothing else (4; measurement only); `goPressed` stays true after a Stop (5). New tests `tests/hub-execution/v688-gate0b.ts`, `tests/mounted-ui/v688-gate0b.tsx` (in `V688_REGRESSIONS`), `scripts/probe/freezes.test.mjs`.
- **Verified on Linux:** typecheck, build, the touched test files (all pass except the registered `v6875-gate8` failure), probe script tests 360/360, preflight `PREFLIGHT_METADATA_PASS`, `check-no-artifacts` OK. Item 1 measured in headless Chromium (list at 236 and 200 px, light and dark).
- **Not verified:** the Mac (owner check pending); whether the freezes record names real scripts (needs a `hub-tai` receipt from the Mac). Boot check and pre-push quick lane: PRE-PUSH PASS (boot check 62 views, 113 test files); after merging D0, the 287 files left to the push are sandbox-ci's.
- **Carried, not touched:** pressing Stop while TAI's plan is being made can throw an uncaught "Stopped by the owner." from the lease guard (`src/utils/hubOwnership.ts:37`, inside an IndexedDB callback). Hub engine code; later Hub build.

# v6.8.8 Gate 0 - what v6.8.7.5 left behind (BUILT · Linux-verified only · NOT RELEASED · NOT QUALIFIED · owner check pending)

Version is still **6.8.7.5** (Ty names builds). Branch `claude/zealous-lamport-joay5y`; product code at `177689fe`; **the candidate is the branch tip** named in the session report. Nothing here is owner-Mac acceptance. Details: `docs/build-contract/v6.8.8/GATE_0.md`.

- **Changed:** "Needs you" shows only the open job's items and jobs that need you are yellow in the list (1, 2); the side panel's spend chip reads the open job's settled amount instead of always "Hub $0.00" (3); "Review success criteria" opens the Checks sheet (4); no draft cockpit flash on first Hub entry (5); a removed held file leaves the job's goal (6); TAI no longer says "Waiting on you: the job needs setting up" in the moment it is starting or pressing Go (7); job names cut at a word (8); two probe numbers corrected (`soundOnMedianMs`, `estimateCents`) (9); the Mini TAI badge clears when Ty accepts the job (10); the Gemini retention line no longer says LocAI deletes stored interactions (11); Sonnet 5.5 cache-read rate $0.10 per million (12); long screen freezes are recorded in the probe rows (15); the five Shelf tests no longer fail on macOS (17a); two known failures registered in `KNOWN_FAILING` (17b); the v6.8.7.5 release label says the grid failed (18). New: `scripts/boot-check.mjs` loads the built app in a browser and visits 62 views (13). New tests `tests/hub-execution/v688-gate0.ts`, `tests/mounted-ui/v688-gate0.tsx`, registered as `V688_REGRESSIONS`.
- **Verified on Linux:** typecheck, build, boot check (PASS on the tip; FAIL on the deliberately broken local commit `c2f0fb40`, never pushed), preflight `PREFLIGHT_METADATA_PASS`, the two new test files, a focused run of the touched files (all pass except the registered `v6875-gate8` failure), probe tests 118/118. Quick lane (run once): FAILED on `tests/exact-models/sonnet-5-5-contract.ts`, which still pinned the old Sonnet 5.5 cache-read rate; its three pins now read $0.10 and it passes. The lane also escalated E1, E2, E3, E4 and UNCOVERED `scripts/boot-check.mjs`. Its 116 deferred tests, run afterwards: all pass except the registered `v6875-gate8` and 7 Swift files that need macOS. Not a quick-lane PASS. Details in GATE_0 "Test results" and "After the quick lane".
- **Not verified:** anything on the Mac (the owner check at the end of GATE_0 is pending); Swift tests (NOT RUN, needs macOS); the Gemini settings panel in the boot check (needs a key); no real provider call.
- **Not done:** Luna and Alibaba in the speed and model checks (item 16, Ty to say); the same untrue line after Ty answers a Lead's question (Block U); Gemini 404 counted as deleted (later Hub build); the contained-profile failure line (on the run page's step summary). Item 14: Ty chose A; built (`npm run test:quick -- --pre-push`; sandbox-ci runs `--no-budget` on push). Item 16: Alibaba no, Luna held.

# v6.8.7.5 — Bring It Home (CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · NOT RELEASED · NOT QUALIFIED)

Version **6.8.7.5** (`package.json`, `package-lock.json`, `APP_VERSION`). Base `main` at `073dae0b`; branch `claude/ecstatic-hopper-n3rktv`. **The candidate is the branch tip** (named in the session report; nothing is pushed after it). The last product code is the tree of `2426f871` (launch-crash fix `bbdd6e7c`); the close adds documents, the version number, the release notes entry and 86 claim declarations in `src/utils/bench/planIntent.ts`. Linux-verified only; **nothing is owner-Mac accepted.** The milestone grid ran and failed (see Grid below). Close-out: `docs/build-contract/v6.8.7.5/CLOSEOUT.md`; the Hub's known failures: `docs/build-contract/v6.8.7.5/HUB_KNOWN_ISSUES_2026-11-19.md`; status: `RESUME.md`.

- **Built:** Gates 0 to 10, Gate 3b, Gate 6a/6b/6c, Gate 7 and its three correctives, the Gate 9 follow-up and the launch-crash corrective, gate by gate in CLOSEOUT. Linux-verified.
- **Proven on Ty's Mac (his receipts, issue #101):** Checkpoints 0, 1 and 2 passed (`hub-0`, `hub-1`, `hub-chess`; chess against Grok built end to end for $0.35). Checkpoint 4 (TAI at the controls) passed on its main bar: `hub-tai` on `2426f871`, `hub-tai-start` PASS `STARTED_AND_TAI_PRESSED_GO`, `hub-tai-answer` FAIL `NO_QUESTION_WAS_ASKED` (a limit of the check: no crew member asked a question); job `job_mwnqdgjo_8mu3`, estimate $0.27 inside $2 per job and $3 per day, settled $0.162, about 4 min 40 s; with the Hub off TAI said "The Hub is switched off in What TAI can do."; about 7.4 s to first sound with the Hub on, about 3.5 s off, routing decision 2,306 ms; at most 5 launcher connections, longest launcher wait 659 ms. Not proven: a relayed crew question answered by voice. Ty reports lag on the Hub and TAI is more noticeable than before (the receipt does not measure the screen).
- **Checkpoint 3 NOT PASSED.** Three attempts (2026-11-18 $0.80 no plan; 2026-11-18 stopped at $0.04; 2026-11-19 job `job_mwnommee_vtdk`, planned in one call at $0.0075, then the publishing grant was refused before any macOS dialog: "Remote issue changed"). No provider sandbox, macOS dialog or GitHub write has ever run for real. Carried to a design pass in a later build (Ty's decision); it does not hold the close.
- **Owner checks not run:** Gate 6a "Run the checks again"; Gate 6b; Gate 9; Gate 10 except the Models pill (seen working).
- **Crashes found only on the Mac:** every launch on `d6001411` ("Illegal invocation" in `startModelChecks`), fixed in `bbdd6e7c` and confirmed; the Gemini settings panel (`xhigh`), fixed in `cfc910c9`. Standing gap: nothing loads the whole app in a real browser before Ty does (not built).
- **Builder questions:** defaults in force, not decisions Ty made: (a) keep, (c) keep, (e) keep, (f) keep, (g) leave, (j) accept, (k) leave, (l) leave, (G8a) to (G8f) keep. Open: (d) and (G10j) Gemini delete addresses, (G10i) the Claude cache-read rate, (G10k) Alibaba.
- **Verified at the close (Linux):** typecheck pass; build pass (design rules and version check inside it); `check:version` 6.8.7.5; preflight PREFLIGHT_METADATA_PASS (86 claims declared; native and grid NOT_RUN); v6875 test selection unchanged by the version bump (33 registered, 33 on disk). Quick lane: ESCALATED, exit 3, not a pass (E1 x3, UNCOVERED x3, E4: 1,404 s over 240 s; 255 changed files, 222 ran, 247 deferred); every test that ran passed, only the Swift NOT RUN lines fail. `app-root.tsx` (deferred by the lane) failed on a first draft of the release label, which was corrected with no test change, and passes. Sandbox CI for the starting tip `2426f871` (run 149) had landed and was success (read only; not a release verdict); the CI for the close commit could not exist before the push and was not waited for.
- **Grid:** run 44570297618 on `5836ba7b` (Ty dispatched it for analysis): **FAIL**, 528 files, 520 passed, 8 failed, 7 blocking. No corrective work in this build; merged with these failures recorded. Carried to the later Hub build: the `v6875-gate8` planning-limit finding and `v6821-contained-profile`. Test apparatus on macOS: the five Shelf tests. Already carried: `v6873-desk-routing`. (v6.8.8 U2 addressed it in code and removed it from `KNOWN_FAILING`; unverified on the Mac.) `docs/build-contract/v6.8.7.5/GRID_RESULT.md`.

# Gate records (written during the build; where one says "pending" or "in progress", the close above supersedes it)

Base `main` at `073dae0b`; branch `claude/ecstatic-hopper-n3rktv`. Linux-verified only; nothing is owner-Mac accepted. Details: `docs/build-contract/v6.8.7.5/GATE_0.md`.

- F1: Hub bottom edge fixed (12 px padding removed for Hub and Hub queue; Compare Projects keeps it). Measured 1080/900/720 of the same in headless Chromium.
- F2: `verifierVerdict`: a real failed check beside an inconclusive one now reads failed.
- F3: `fetchWithGatewayRetry` sends at most twice.
- F11 (half): `CURRENT_BENCH_RELEASE` is the newest manifest by version (6.8.7).
- New `hub-0` probe stage (`src/utils/hubEdge.ts`, `scripts/probe/probes/hub-edge.mjs`) for the Mac check.
- Gate 1 (conversation engine, Linux-verified only, not released, not qualified): `hubCommands`, `hubThread` (steer, queued note, `ask_owner`, derived thread), explicit `maxToolRounds`, attention reason `question`; hooks in `hub.ts`. New test `tests/hub-execution/v6875-conversation-engine.ts` passes; quick lane ESCALATED (E1, E3/E4, 68 deferred); tsc passes. No live provider turn. Details: `docs/build-contract/v6.8.7.5/GATE_1.md`.
- Gate 2 (conversation on screen, Linux-verified only, not released, not qualified; no real window, light or dark look): `HubThreadView` in four placements (Job tab default, peek, dock, room), "Waiting on you" marks, tabs Job/Board/Crew/Ledger/Team. Quick lane ESCALATED (E1, E3, E4, 69 deferred); tsc and design check pass. Hold: `runtime-ii-network-edge` `fault_budget` fails (also on Gate 0 tip) (closed in Gate 3). Details: `docs/build-contract/v6.8.7.5/GATE_2.md`.
- Gate 3 (the shell, Linux-verified only, not released, not qualified; no real window, light or dark look): job right rail replaced by a Job settings sheet, one primary action plus a More sheet, a Needs you strip, an artifact Host line, Ledger subscription moved to its tab; probe stage `hub-1`. Quick lane ESCALATED (E1, E3, E4, 73 deferred); tsc and design check pass. Hold closed: `runtime-ii-network-edge` (a `spend-policy` denial now reads inconclusive). Details: `docs/build-contract/v6.8.7.5/GATE_3.md`.
- Gate 3b (the corrective: one next step with a pulse, the rail's Job panel, the thread folds passing checks and ends in a decision card, full-window artifact Expand with the permission over the artifact, hub-talk ready on finished, stopped or paused jobs; Linux-verified only, not released, not qualified; no real window look): quick lane ESCALATED (E1, E3, E4, 76 deferred, no file failed); related files alone exit 0; probe tests 337/337; tsc and design check pass. Item 11 (first-open flicker) is a Hold: one frame load per open, cause not named. Next: Ty's by-eye check, then Gate 4 (not started). Details: `docs/build-contract/v6.8.7.5/GATE_3B.md`.
- Gate 4 (Say it: one sticky row with one state pill; a one-box brief; at most two questions from the Lead; job size from facts; the crew picks itself; one capability sheet; a plan check that blocks Go; Linux-verified only, not released, not qualified; no real window look): 207 of 207 related files pass; probe tests 343/343; tsc and design check pass; quick lane ESCALATED (E1, E2, E3, E4, 83 deferred). Details: `docs/build-contract/v6.8.7.5/GATE_4.md`.
- Gate 5 (Prove it: rehearsed or proven live, live proof asks first, manifest must declare capabilities, judged by what the host recorded, one page API, a patient driver, check_my_work, Watch this check, probe stage `hub-chess`; Linux-verified only, not released, not qualified; no Mac, no real Grok call): same test run as Gate 4. Gates 4 and 5 are pushed together. Next: Checkpoint 2 (chess), then Gate 6. Details: `docs/build-contract/v6.8.7.5/GATE_5.md`.
- Gate 6a (Checkpoint 2 fixes; Linux-verified only, not released, not qualified; no Mac, no real provider call): each check gets its own host session and waits for its calls (items 1); one reviewer turn per run that survives a cut-off reply (2); one 45 s host limit (3; the clock was not running during the owner prompt); viewer cost shown to three decimals and written to the job's ledger (4); the Lead is given the selectable model ids and the plan check blocks others (5); a reply box on the plan (6); an uncalled-model line (7); Expand shows only header, status and frame (8); no stale header over the box (9); box first, neutral examples, box settings (10, 11, 13); "Run the checks again" for blocked checks (12). Wide run: every related file passes after fixes. Quick lane ESCALATED (E1, E2, E3, E4: 1243 s over 240 s, 215 ran, 213 deferred) and `tests/recovery-review/discard-draft.tsx` failed (box-first screen); moved afterwards, it and all 8 `recovery-review` files pass alone; the lane was not re-run. tsc, design check, probe tests 343/343 and check:artifacts pass. Not verified: the Mac, a real Grok call, a real window. Next: owner check on the Mac, then Gate 6b. Details: `docs/build-contract/v6.8.7.5/GATE_6A.md`.
- Gate 6b slice A (packs and the remote lane; Linux-verified only, not released, not qualified; no Mac, no real provider call): `scripts/heal/codeMap.mjs` is a code map with no model (purpose, exports, imports, tests that reach each file), sharing the quick lane's one import graph (moved to `scripts/import-graph.mjs`) (A1); a pack is a task-sized selection from the map in one format, with a launcher route and a folder list on the code job screen (A2); the remote lane measured 2,229 entries and 24.4 MiB on `1cb26c03`, over the 2,000 cap, so a default pack (1,855 entries, 21.6 MiB) is used when the tree does not fit, checkpoints may write only inside the pack, and files written under an excluded prefix are now listed as `outside` and refused (A3); a code job runs one writing seat at a time (A4). Quick lane verdict `FAIL: tests/live-session/tai-senses.ts` (no Swift toolchain, Spotlight; fails the same alone), escalations E1, E2, E3, E4 (1270 s over 240 s; 130 changed files; 216 ran, 219 deferred), UNCOVERED `scripts/heal/remote-verify/verify.mjs`; the new tests were deferred and run alone. tsc, design check, probe tests 343/343 and check:artifacts pass. Not verified: a live remote run, the Mac, a real window. Details: `docs/build-contract/v6.8.7.5/GATE_6B.md`.
- Gate 6b slice B (provider copies; Linux-verified only, not released, not qualified; no real provider call): once LocAI has saved a result it deletes the run's stored OpenAI response or Gemini stored interaction, and when it retires a runtime it deletes the OpenAI container, the Claude session, environment and files, or the Gemini environment; one DELETE each, a failure is recorded, shown in the job log and never retried, and never fails a delivered result (B1; delete paths unconfirmed against provider docs; deleting after every run broke five protected tests, so it is question (c)). Antigravity stays out of the remote lane because it lacks an allowlisted network and binary input (B2, `remoteLaneAdmission.ts`). Every lane's consent sheet states what the provider keeps; environment choice is segmented, consent is a Toggle and clears on provider change (B3). Quick lane verdict `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, E1, E4). Not a pass.` (139 changed files, 25 always-on, 216 selected, ran 216, deferred 220, selection 1275 s over 240 s; no file failed; tai-senses and v686-mic NOT RUN, need macOS). tsc, design check, probe tests 343/343 and check:artifacts pass. Not verified: a live remote run, a real provider delete, the Mac, a real window.
- Gate 6c (a running Hub job crowds the launcher polls; Linux-verified only, not released, not qualified; no Mac, no real provider call): confirmed the cause of Ty's receipt (6 connections during a Hub run: the polls only gave way for events, reply or desk, and the Hub's provider streams were not counted); new held kind `hub` wraps the one place the Hub sends provider requests, never delaying or reordering one; a Hub stream open now makes the polls give way like a conversation (Remote Stop worst case about 400 ms plus one round trip, was about 250 ms); the hub-chess receipt gains `openHub` and `launcherWaitWorstMs`, numbers only. Chess-artifact first-open flicker stays a Hold (lead: Mini TAI, not changed). Tests: `tests/hub-execution/v6875-gate6c.ts` 3 of 3 (registered), `scripts/probe/hub-chess.test.mjs` 7 of 7. Quick lane verdict `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, E1, E4). Not a pass.` (141 changed files, 25 always-on, 216 selected, ran 216, deferred 221, selection 1280 s over 240 s, 5 min 52 s wall; no file failed; tai-senses and v686-mic NOT RUN, need macOS). check:artifacts passes. Not verified: whether the lag is gone on the Mac (Checkpoint 3 numbers), the Stop worst case with browser queue time. Owner check: none. Details: `docs/build-contract/v6.8.7.5/GATE_6C.md`.
- Gate 7 (issue to draft PR as one conversation; Linux-verified on substituted transports, Checkpoint 3 pending, not released, not qualified; no live remote run, no real provider call, no real native dialog, no real GitHub write): item 0 corrective, an Antigravity stored interaction is deleted with its environment, not after each run, so a second run continues; Work Queue "Fix with the Hub" starts a fix-mode code job from one GitHub issue with the copy staged; one consent sheet at Go binds provider, pack, checks, paths and spend limit to one approval; receipts, diff summary and the draft PR (against main, no closing keyword, never merged) appear in the thread, and the ticket moves to Review; Stop deletes an OpenAI Hosted Shell container and reports whether Anthropic confirmed the interrupt; probe stage `hub-build` (run, pr). Quick lane ESCALATED (UNCOVERED, E1, E4; 155 changed files, 25 always-on, 217 selected, ran 217, deferred 224, selection 1295 s over 240 s); no file failed; tai-senses and v686-mic NOT RUN, need macOS. tsc, design check, probe tests 350/350 and check:artifacts pass. Not verified: a live remote run, a real provider delete, the Mac, a real window. Next: Checkpoint 3 (Ty). Details: `docs/build-contract/v6.8.7.5/GATE_7.md`. Corrective: the draft PR targets the branch the staged copy was made from (not main); the consent sheet blocks until GitHub's tip of that branch is the copy's commit. Corrective 2 (`6d84802a`): planning a repository job is capped (tool results 24,000 characters), planned from the code map, limited by a planning budget, estimated honestly, cached on Hub tool loops, started by the Plan button, and the remote call is priced in the thread before it is sent; Linux-verified only, one file fails (`tests/mounted-ui/mission-control-polish.tsx`, header text and spend lanes); it was moved to the new header label after the lane and passes alone.
- Gate 7 corrective 3 (from Ty's Mac: planning stopped on its second call, tabs stopped answering, More > Team showed the old panel; Linux-verified only, pushed, not owner-Mac accepted; a quoted string with an ellipsis is searched part by part): repository planning is one request with no tool schemas assembled by LocAI (issue, code map, excerpts, 16,000 characters); the button and the check use one figure (`planCallFigure`); the Team sheet and consent sheet close when a tab is clicked; a ticket job's Team sheet is the crew only; free `scripts/hub/plan-check.mjs`. Results: tsc, check:design, check:artifacts pass; plan-check 2/2, codeMap 5/5, probe tests 118/118; the seven named files pass alone; quick lane `ESCALATED` (UNCOVERED x3, E1, E4; 211 changed, 219 ran, 234 deferred; no test file failed; Swift cases NOT RUN). Not verified: any real provider call, the real request size on Ty's ticket, the tabs and Team sheet on the Mac. Details: `docs/build-contract/v6.8.7.5/GATE_7.md`.
- Gate 8 (TAI at the controls; built on top of Gate 7 corrective 2 and pushed; Checkpoint 4 pending; Linux-verified only, not released, not qualified; nothing heard, spoken or run on the Mac): item 0 (pushed as `cfc910c9`) Gemini's "xhigh" is translated to 'extra' in `effortFor`, so the rail no longer crashes; the Hub switch (`hub.escalate`, "The Hub", off by default, refusal "The Hub is switched off in What TAI can do."), two unset-until-set dollar limits (per job, per day), TAI holds five `hubCommands` (start, go, answer, stop, state) and never accepts, sends back, raises a limit or approves live proof, a publishing grant, a draft PR or the consent sheet; Go by TAI only inside the full rule; the routing decision gains `work_size` and `hub_request` (Qwen + Apple brain only) and, by Ty's decision, is taken for every unrecognized local turn with the Hub on or off, a decided job being refused with "The Hub is switched off in What TAI can do." when off (no word count, technical-word test or phrase list; light rules, calendar, look, file search, host rules, a running heavy job, remote and trigger turns, and Apple-not-ready turns take no decision); TAI's Hub controls live in `src/utils/tai/controls/` (the boundary test treats `hub*` names as Hub agent surfaces); TAI's Stop still does not stop a Hub job and now says "I’ve stopped talking; the job is still running." versus "I’ve stopped the job." (Hub's own Stop); a Hub job is a mirrored view on Today; probe stage `hub-tai` (start, answer) also carries, as numbers, the speech-end-to-first-sound and decision-wait times with the Hub on and off (`controls/speed.ts`, never judged). Results on tip `7f348277`: tsc and build pass; probe tests 118/118 and `hub-tai.test.mjs` 6/6 pass; `scripts/preflight.mjs` exits 1 for 80 undeclared-claim lines (9 Gate 8, 71 older `v6875` files; build-wide since Gate 0, not new); quick lane vs `cfc910c9` (E2, E3, E4 876 s over 240 s, 216 ran, 110 deferred, no ESCALATED/UNCOVERED) FAIL list: `gallery-radial-preview.tsx` only (shallow clone, known); run alone, all PASS: gate 8 hub-execution 7, router 6, mounted 3, effort levels 4, shortcuts boundary 4, persona registry 5, v6862-dispatch 10, v6862-capability-contract 8, v6862-capability-surfaces 4, v6863-triggers 10, tai-telemetry-router 8; tai-senses and v686-mic NOT RUN, need macOS. Not verified: anything by voice or on the Mac; the real latency numbers; the Apple model filling `work_size`/`hub_request`; the early start shortening the wait; the spoken relay; `appleSameQuestion`; a real paid job; the Gemini fix in the running app. Next: push after Ty closes Checkpoint 3 and another session's planning corrective is pulled and merged, then Checkpoint 4 (Ty). Details: `docs/build-contract/v6.8.7.5/GATE_8.md`.
- Gate 9 (files on a job, the Roundtable writes the brief, second opinion, saved procedures; plus the follow-up with Ty's answers; start tip `e5495f01`; the follow-up code and tests are committed locally as `b4e20245` on top of `195273ee`, plus this docs commit; the builder pushes; owner check pending; Linux-verified only, not released, not qualified; no Mac, no real provider call): files can be attached to a new job (box) or a running one (thread), held on this Mac until Go, listed by the plan check, then released as job input files. Text files, PDF and Word (.docx) files are accepted; PDF and Word are read with the same two extractors Projects uses (a .txt of the text plus the unchanged original). The Lead sees file names, never content, before Go; a held file has a Remove button. Roundtable › Send to Hub writes the brief by script and starts the job through `hubCommands.start` with the room's real source evidence; "Open Hub draft" is removed. A plan waiting for Go can get an optional priced second opinion that never blocks Go or edits the plan; an accepted job, or a ticket job with its draft pull request, can be saved as a SKILL.md procedure that later jobs offer the Lead by name and description. Quick lane on `b4e20245` ESCALATED (UNCOVERED x3 in older scripts, E1, E4; 227 changed files; 219 ran, 237 deferred), no file failed other than the expected Swift NOT RUN lines; the five related suites pass alone; design and artifact checks pass. Details: `docs/build-contract/v6.8.7.5/GATE_9.md`.
- Gate 10 (carried items; code commits `8e2df6e5`, `ced1d06c`, `fc95138a` on start tip `d518d89e` era; owner check pending; Linux-verified only, not released, not qualified; no Mac, no real provider call, no real window): model lists of every keyed provider (OpenAI, Claude, Gemini, Kimi, xAI) are checked 15 s after launch and every 4 hours, skipping a list read in the last 10 minutes, failures recorded per provider (`src/utils/modelCheck.ts`); the models pill stays at zero as a quiet "Models" with its last check; claude-sonnet-5 has exact cache rates (5-minute write $2.50, 1-hour write $4, read $0.20 per MTok); the Gemini agent-environment delete sends `DELETE /environments/{id}:delete` from Google's API description (the interaction delete is still unconfirmed, and the human reference page was not read); Decision Lab › Governor › Candidates shows reading and writing speed for Qwen3.5-4B and Apple Intelligence (Apple reading not measured, writing an estimate; needs a launcher restart); the Bench runs its lanes in the candidate's folder (`scripts/bench-candidate.mjs`; first proof: a broken candidate fails while main passes, version case only); streams: nothing moved to a WebSocket, the decision waits for the next paid Hub run's numbers. Quick lane vs `origin/main`: ESCALATED (UNCOVERED x3 in older scripts, E1, E4); no file failed; the new tests ran alone and pass. See `docs/build-contract/v6.8.7.5/GATE_10.md`.
- Gate 10 launch-crash corrective (fault): `startModelChecks` held the bare `setTimeout`/`setInterval`/`clearTimeout`/`clearInterval` in an object and called them as members, which a browser rejects with "TypeError: Illegal invocation", so the App mount effect failed the root render at every launch; Node allows the call, so tests and sandbox CI passed.
- Gate 10 launch-crash corrective (fix): commit `bbdd6e7c` makes the default timers wrappers that call the globals (as `sessionController` and `fixtureAdapter` do); new test `v6875.gate10.default_timers_called_unbound` fails on the old line and passes; tsc passes; sweep of `src` found no other instance; the candidate is the new branch tip; Linux-verified only, owner check pending.
- Gate 0 tests: quick lane ESCALATED (E1 suites.ts, E3/E4 hub.ts, over budget); everything that ran passed; probe script tests 124/124; not run (macOS): tai-senses, v686-mic.

# Previous build — v6.8.7.4 — On It (closed; merged into main before 073dae0b)

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · NOT RELEASED · NOT QUALIFIED.** Version **6.8.7.4** (`package.json`,
`package-lock.json`, `APP_VERSION`). Branch `claude/locai-v6-8-7-4-gate-0-546rz2` from `main` at `2cb96156` (the v6.8.7.3 merge,
PR #110). **The candidate is the branch tip** (named in the session report; nothing is pushed after it). The last product code is
`a59f943d` (the last corrective, J1); the close adds documents and the version number only.

- **Built:** Gates 0–6 and every corrective round, in the build folder ([CLOSEOUT](docs/build-contract/v6.8.7.4/CLOSEOUT.md) has
  them gate by gate). Linux-verified; Ty's probe receipts on issue #101 are the Mac evidence. No owner-Mac acceptance is claimed.
- **Targets met** (latest receipts): thinking turn acknowledgment 1.2 s and answer 3.95 s; follow-up 1.2 s / 3.2 s; desk look
  1.7 s / 8.8 s; the jobs part written in 6.7 s and said aloud. **Missed:** Qwen reading 1.8 s against 1.5 s; replies never heard
  14.4% for the week (about 4% since reasons were recorded); knowing Ty has finished under 1 s (the early close stays off):
  all three **owner-accepted**. **Missed and not on Ty's accepted list:** the light turn's first sound 3.02 s against 3.0 s;
  the week's worst-tenth wait before routing 1.15 s against 0.5 s (0.07–0.36 s on the scripted turns).
- **Owner-accepted exceptions:** the above three; the heartbeat's notification check and Mail step not run; the Mac's mute
  setting not read.
- **Carried:** to the Hub build, the build after it, and after the Hub build; Apple's model on pictures is still Ty's decision
  ([CLOSEOUT](docs/build-contract/v6.8.7.4/CLOSEOUT.md#carried)). The instruction audit is settled ([INSTRUCTION_AUDIT](docs/build-contract/v6.8.7.4/INSTRUCTION_AUDIT.md#gate-7-resolution-2026-11-17-the-close)).
- **Verified at the close (Linux):** typecheck, production build (with the version check and design lint), and `check:design`: pass.
  No other test was run (no file changed in the close is code).
- **Grid: modernization on its own branch; Ty merges v6.8.7.4 first, then that branch, then starts the grid on main.** This build
  did not touch or dispatch the grid. Ty's hands-on list: [GATE_7](docs/build-contract/v6.8.7.4/GATE_7.md). Status: [RESUME](RESUME.md).

# v6.8.7.3 — Pick It Up (CLOSED with owner-accepted exceptions; merged into main at 2cb96156, PR #110)

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.3. Branch `claude/brave-fermat-w9igus` from
`main` at `25e25e69`. The candidate is the branch tip of the push that records this (its SHA is in the session report).
**The milestone full grid has not completed.** Attempt 1 (run 43734884754, source `289dd1b4`) failed provisioning (Python 3.15
and Pillow; fixed in `milestone-full-grid.yml`). Attempt 2 (run 43738723676, source `61ed832a`) passed provisioning and
readiness, then stopped in the native preflight (`screen-geometry Swift compile failed`) before any test. **Both are NOT RUN /
INCOMPLETE evidence, never a pass or a fail.** The preflight now reports the compiler's output; the screen-geometry cause is
not yet classified (the Swift is identical to `main` and passes on Linux; a sandbox diagnostic is waiting for the sandbox Mac).
Ty accepted both failures ("we'll fix it next time"); the testing apparatus / grid modernization effort from this build **remains OPEN**, carried to v6.8.7.4. No product code, test or grading rule changed. Separately, the sandbox CI on `609c6f4e` (run 43731794850, not the grid) passed
except `evals-package-build` (no full Xcode on the VM; environment; Ty accepted it). Pull request #110 (updated to the final tip)
was open for Ty to review and merge; it is merged (`main` at `2cb96156`, the base of v6.8.7.4).

**What is built:** every gate of the plan (routing, memory and its screen, Mac-side store, Say and late delivery, source
pills, talking over TAI, check-up skills, cleanup) and the reworked Desk Lab (corners, desk memory, numbered objects,
selecting by pointing or a closing hand, the copy from the at-rest picture, open and closed hand, TAI on the picture, the
look switch, names, "more sides").

**What Ty's Mac showed (his `desk-1` and `desk-2` runs):** desk memory held on his black mat (shimmer 0, no relearns);
handling was recognised; TAI flew onto the picture and moved out of a hand's way. His second `desk-2` run on `bb9a2bd6`
was 4 pass, 3 fail, 3 not run. By hand, he confirmed the "what is this" look and the look switch (the probe's failure is
put down to answering before TAI's turn finished; not proven), and accepted handing a copy to TAI (very slow).
**Accepted debt:** "more sides" does not work yet (26 tried, 0 added); "where do I start?" and name suggestions are
unproven on his Mac; the three `desk-1` steps that never ran; `pickup-b` not re-run after the rework. Looks are slow
(one: about 85 s from question to first audio; Qwen's own answer was 6.5 s of it). **Open and not on his accepted list:**
`desk-select` (1 of 3 by pointing in `desk-1`) was never re-run.

**What was checked where:** Linux (typecheck, quick lane, preflight, design lint: results in the session report) and the
sandbox Mac on `525a877a` (the code of the fixes; `bb9a2bd6`, the commit Ty ran, differs from it in documents only).
Nothing in the Desk Lab changed after `bb9a2bd6`. The closing pushes change documents, the words of the release notes and the milestone workflow file only.

Close-out: [CLOSEOUT](docs/build-contract/v6.8.7.3/CLOSEOUT.md) · status and exceptions: [RESUME](RESUME.md) (also kept as
[RESUME at close](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md)). Next: v6.8.7.4 (TAI optimization; Gate 0 is
diagnostics), then the Hub and code-map build.

# v6.8.7.3 — earlier state (superseded by the entry above; historical)

Desk Checkpoints 1 and 2 were built and run in turn on Ty's Mac (`c90d681b`, `37df728c`, `bb9a2bd6`); see the entry above
and [Desk Checkpoint 1](docs/build-contract/v6.8.7.3/DESK_CHECKPOINT_1.md) and
[Desk Checkpoint 2](docs/build-contract/v6.8.7.3/DESK_CHECKPOINT_2.md) for the working detail.

# v6.8.7.2 — Check-Up (merged into main at 25e25e69; historical)

**CLOSED AND MERGED into `main` (`25e25e69`, the baseline v6.8.7.3 was built on) · NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.2. Branch `claude/determined-goodall-sby9f7` from `main`
at `1033685b`. Done and pushed: Gate 0 (leftovers probe-first, exact Apple counts, Ollama removed, insight blocks), Gate 1
(Fable 5.2, GPT-6.1 Terra, Gemini 4 Carbon and Hydrogen through the shared authorities), Gates 3–6 (verdicts; the Decision
Lab's TAI's models lens with Overview, Health, Skills, Routing, Turns and Workbench; TAI Diagnostics retired; Squad › New
models), Gate 7 (version, release notes, reports, hands-on list, `insights-b`). Gate 2 (engine, twin, storage, skills, probe
stages, and the check-ups wrapped in Apple's `Evaluation` / `ModelJudgeEvaluator` / `ToolCallEvaluator`, written against
the interface from Ty's Xcode; its first compile is on Ty's Mac). Owner Checkpoint A receipts read 2026-11-13; fixes pushed, re-run pending (RESUME). Linux-verified only; no Mac receipt yet. Reports: [GATE_0](docs/build-contract/v6.8.7.2/GATE_0.md),
[GATES_1_6](docs/build-contract/v6.8.7.2/GATES_1_6.md), [GATE_7](docs/build-contract/v6.8.7.2/GATE_7.md); status:
[RESUME](RESUME.md).

# v6.8.7.1 — final candidate (v6.8.7.1.3; historical)

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.1. Candidate: the branch tip of this push
(SHA in the session report). Ty's browse-b on `b0ddf101` and his notes read; Q1 answered (option A). This push: LocAI
Browser supplies WebKit's WebCrypto master key from memory (never the keychain); the dialog failure was the fixture's;
partial reads for pages that never finish; thumbnail brings the window forward or says it closed; more site-search
wordings; Pause → Play; the summary display on the full stage; typed sessions can switch to voice; news questions are
looked up; sandbox-ci picks a Python with a ready-made Pillow. Linux-verified; Mac proof is Ty's ci and browse-b.
Details: [CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md#v68713--final-candidate-tys-receipts-and-notes-2026-11-12),
status: [RESUME](RESUME.md).

# v6.8.7.1 — closeout fixes (v6.8.7.1.2; historical)

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.1. Ty's ci and browse-b receipts on
`1da9d7eb` read. This push: JavaScript prompt now gets a real "no answer" (null) in LocAI Browser; per-page fetch
outcomes in browse-b; a browse-b keychain question; sandbox-ci provisions Python + Pillow; the date test sets its own
zone and locale. **Open (D2):** LocAI Browser can ask for the login keychain ("WebCrypto Master Key"); WebKit has no
public API to avoid it, so the fix waits for Ty's choice (RESUME Q1). No candidate named. Details:
[CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md#v68712--closeout-fixes-planner-2026-11-12), status: [RESUME](RESUME.md).

# v6.8.7.1 — fixes after Owner Checkpoint B (v6.8.7.1.1; historical)

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.1. Checkpoint B receipts on `8be699ae` (ci 8/2,
browse-b 10/1/1) and the first sandbox-ci run were read. This push: MiniTAI's Stop/Pause/Take over now reach the running
browser task (cause found and fixed, mounted test); takeover counted layer by layer and a click between steps now pauses;
test fixes (browser-sim dialogs, closed pure chain, apple-bridge reporting); preview, Activity, Gallery lock and icon
button fixes; LocAI Browser idle quit, parallel hidden readers, engine zero-result reasons; grid runner choice. Linux only:
Stop and takeover are not proven on Ty's Mac yet. No candidate named. Details: [CLOSEOUT](docs/build-contract/v6.8.7.1/CLOSEOUT.md#v68711--fixes-after-owner-checkpoint-b), status: [RESUME](RESUME.md).

# v6.8.7.1 — Show Me, Look It Up, TAI's Browser (closed for Owner Checkpoint B; historical)

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.1, built on main `cbb2507a8f050e9bb60b7e4449b355c3a09bd418`;
inherited v6.8.7 development baseline `d6603f984cf3991a61c6c18b35b6b515eb170ab7`. Gates 0–6 are implemented and
Linux-verified (twin and fixtures): LocAI Browser (Read and Interact tiers; Commit refused), Show me, search and fetch,
the one context packer, Gallery privacy. Their Mac proof is the owner's `ci` and `browse-b` probe stages (GitHub's
hosted runners stopped starting jobs; all workflows are manual-only; `sandbox-ci.yml` waits for a self-hosted runner).
No Mac receipt for this tip yet. Status and next steps: [RESUME](RESUME.md). Earlier entries are historical.

# v6.8.7 — Owner continuation

Closeout: version 6.8.7, release notes, state documents. No source behaviour changed.

Native continuation: SDK API receipt 3b38d7b1 VERIFIED / VALID (2 PASS /
0 FAIL / 1 NOT RUN); model receiver bindings compile. Native prompt/instruction/
tool counts and capacity are integrated for SDK27, with cancellation, SDK26
fallback and feature-aware helper cache invalidation. Owner runtime NOT RUN;
use registered afm-native-context stage after pulling the next pushed tip.
Native images/profiles/retained-context/AX/executor/evaluation remain unfinished.
ENGINEERING PARTIAL; latest detail is in ENGINEERING_DECISIONS.md.


Engineering continuation: c03ee7a8 owner receipt VERIFIED / VALID, 13 PASS /
0 FAIL / 2 NOT RUN. Current-request Apple input accounting corrected; native
SDK excerpts received; native API binding compile proof pending before adapters. ENGINEERING PARTIAL /
BLOCKED; Gates 1–7 remain unfinished. See [engineering decisions](docs/build-contract/v6.8.7/ENGINEERING_DECISIONS.md).


**CLOSED FOR OWNER GRID · NOT RELEASED · NOT QUALIFIED.**
The main development baseline remains `d6603f984cf3991a61c6c18b35b6b515eb170ab7`. Gate 8 explicitly owner DEFERRED / NOT RUN.
Native Gates 1–5 and applicable Gate 7 remain open. Exact 70497bf6 owner
corrective receipt reverified 9 PASS / 0 FAIL / 1 NOT RUN; original c7ce3fd0
9/2/1 remains immutable. Slice 1 visible local webpage, automatic host steps,
shared TAI/Mini task presence, grouped Activity and Desk cleanup implemented.
Focused local verification passes. Slice 2 provides local source-stamped events
and the fixture-tested hands-workspace stage (two short owner prompts).
Exact-tip CI/candidate evidence is reconciled in draft PR #107. Native Slice 3
remains mandatory and incomplete; this is an incremental owner checkpoint. See
[continuation](docs/build-contract/v6.8.7/CONTINUATION.md). Earlier entries are historical.

# v6.8.7 — R2 owner corrective implemented; live recheck pending

**QUALIFICATION IN PROGRESS / NOT RELEASED.** The development baseline is main at
`d6603f984cf3991a61c6c18b35b6b515eb170ab7`. The c7ce3fd0 owner receipt remains
9 PASS / 2 FAIL / 1 NOT RUN, verified against its exact source. R2 implements
eight gesture cards, stronger swipe trajectory checks, curl-aware and prioritized
middle Stop, and inward Collapse. The guided simulation now belongs to TAI
Activity's Actions panel with actual durable Activity receipts, legacy backfill,
explicit handoffs and restart-safe uncertain recovery. Its existing board layout
is preserved. See [R2 report](docs/build-contract/v6.8.7/CORRECTIVE_R2.md).

Owner-observed toolchain discovery PASS: macOS 27.2.1, selected standalone
CLT/SDK 27.2 and Swift 6.4.2. No full-Xcode assumption, native helper compile or
AFM/Vision runtime acceptance follows from that observation. No Swift source
changed; focused SDK/compiler fixtures only were revisited. Checkpoint A remains
unaccepted; native AFM/AX/executor and live model/contention gates remain open.
No full-grid run, real booking, merge, release or owner model/voice changes.
Earlier entries below are historical where superseded.

# v6.8.7 — Owner review corrective in progress

**QUALIFICATION IN PROGRESS / NOT RELEASED.** The posted c7ce3fd0 hands-a
receipt verifies: 9 PASS / 2 FAIL / 1 NOT RUN. macOS 27.2.1 with SDK 26.5,
native build/check and Apple model availability are measured. Ordinary-motion
gesture rejection, middle-finger Stop, rehearsal handoffs and uncertain recovery
failed. Owner requested complete gesture cards, Collapse, and a guided simulation
inside TAI Activity with actual history receipts. Corrections are in progress;
Checkpoint A is not accepted. See [owner review](docs/build-contract/v6.8.7/OWNER_REVIEW_2026-11-10.md).
Earlier status entries are historical where superseded.

# v6.8.7 — Gesture corrective / bounded Hands rehearsal

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT FULLY QUALIFIED.** Development
branch `claude/v6.8.7-sol-hands`, draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
The owner reported the prior gesture candidate failed acceptance. Start arming,
partial-landmark/cadence handling, guide completion and actual dispatch are now
corrected. Pointer/middle identity and the 450 ms captured-frame freshness bound
remain protected. Real-camera owner acceptance is NOT RUN on this corrective.

The local fake-parking rehearsal implements durable task/revision state, exact
approval, Stop/takeover, in-page lease, no duplicate retry, truthful uncertainty,
later read-only reconciliation and page/email matching. It has no native or
network action binding. `hands-a` is registered and fixture-tested; its native
readiness row deliberately reports the unimplemented native/model gates NOT RUN.
**Checkpoint A is not ready for acceptance.** AFM images/profiles, AX execution,
conversational planning, model comparisons and Mac contention remain pending.

All seven inherited failed files now have focused fixture recoveries; the two
#102 vision tests failed because their trigger-notice fixture returned the wrong
response shape. Their protected assertions remain intact and blocking. This does
not rewrite the original 411 executed / 404 PASS / 7 FAIL, replace the historical
v6.8.6 qualified baseline, or establish any whole-app/Mac qualification.

Native source, models and voices remain untouched. Site `parkrdu.com` cannot be
inspected under current cloud network policy. No real booking, full-grid run,
merge or release. Current handoff: [RESUME](RESUME.md). Details:
[execution report](docs/build-contract/v6.8.7/EXECUTION_REPORT.md),
[rehearsal](docs/build-contract/v6.8.7/HANDS_REHEARSAL.md).
Earlier status below is historical and superseded by this entry.

# v6.8.7 — Gate 0 / independent Desk Lab implementation

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT FULLY QUALIFIED.** The merged development baseline is `d6603f984cf3991a61c6c18b35b6b515eb170ab7` (tree `7368769ce67a764c39fb079c35871103b9cdb733`). Its original full-grid receipt remains 411 executed / 404 PASS / 7 FAIL; the historical qualified baseline remains v6.8.6. No grid or owner acceptance is inferred from this work.

Branch `claude/v6.8.7-sol-hands`, draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107). Gate 0 recovered five demonstrated fixture/status/inventory failures; both held vision failures remain FAIL. The owner's independent Desk Lab addition implements swipes, square/sphere widening and an isolated middle-finger camera Stop with per-run arming, confidence/freshness and release/cooldown. Pointer does not stop the camera. The `desk-gestures` source-bound owner probe is runnable; live Mac accuracy/contention is NOT RUN.

The owner selected `parkrdu.com`; network policy currently blocks inspection. Gate 0 still requires Mac OS/SDK/permissions/capability and performance receipts. Gates 1–5 and 7–9 are pending; Gate 6 is implementation-only, not live-qualified. Neither Hands checkpoint is being presented. No Swift changes, owner models/voices, actual booking, merge or release. Package version stays at the inherited 6.8.6.6 while the active development manifest is 6.8.7; version closeout belongs to Gate 9.

Current handoff: [RESUME](RESUME.md). Scope/evidence: [v6.8.7 folder](docs/build-contract/v6.8.7/), especially [inherited debt](docs/build-contract/v6.8.7/INHERITED_DEBT.md) and [gesture contract](docs/build-contract/v6.8.7/DESK_GESTURES.md). Earlier sections below are historical and superseded by this status.

# v6.8.6.6 — Owner-accepted development baseline for PR review (2026-11-09)

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT FULLY QUALIFIED.** Owner has elected to promote the v6.8.6.6 back-out as a **development baseline with exceptions**, rather than request another .6.6 corrective. The historical qualified baseline remains v6.8.6 (344/344); it is NOT replaced. Exact-source milestone run [42722652635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635) on `2f0dd9b9d0f189a9d09977586434d3311c2eb8c3`: **411 executed / 404 PASS / 7 FAIL / 0 skipped / 0 reused / 0 not run**. Of seven failures, five are blocking and two are previously held; all remain FAIL. The two named owner Mac exceptions are first-after-restart Apple voice fallback during Pocket/Qwen contention and potential Mail deadline on a ~30,000-message Gmail inbox. Owner reports macOS 27.2 is installed; runtime acceptance on that OS is NOT independently verified. Exact details: [development-baseline decision](docs/build-contract/v6.8.6.6/DEVELOPMENT_BASELINE_ACCEPTANCE_2026-11-09.md); unresolved items and native 27.2 checks are **Gate 0** of [the v6.8.7 plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md). No release designation, no rewritten receipt, no automatic merge. Earlier status sections below are historical and superseded by this decision.

# LocAI v6.8.6.6 — current authority checkpoint

**QUALIFICATION IN PROGRESS / NOT RELEASED.** The active v6.8.6.6 back-out is **NOT FULLY QUALIFIED**. The historical qualified baseline remains v6.8.6 (344/344 at the recorded source), not the current candidate. The exact-source macOS native build passed on 14676d9; the subsequent change is authority metadata only, with no new release claim. GitHub milestone attempt 42718586835 stopped at ENTRYPOINT_SCOPE before running product tests. The two named owner exceptions remain recorded in RESUME; raw failures stay failures. This paragraph supersedes older status language below.

# LocAI v6.8.6.6 Ready to Act — build state NOT RELEASED

**Status: CLOSED FOR OWNER CHECKPOINT B (final corrective after the `b999a9e` live session: Mail truthfulness, scope and account identity, Pocket warm-up readiness, voice attribution; earlier corrective after `e635473` kept) · NOT RELEASED · NOT QUALIFIED.** Branch `claude/ecstatic-noether-xbuqcm` from `main` `43e88925768c43ef7c37bbc89512d259e109144e` (v6.8.6.5 Knowing II, merged with named owner exceptions). App version **6.8.6.6**. The candidate is the branch tip named in `RESUME.md`.

Plan: [v6.8.6.6 build plan](docs/build-contract/v6.8.6.6/LocAI_v6_8_6_6_READY_TO_ACT_BUILD_PLAN_2026-11-09.md). Reports: [GATE_REPORTS.md](docs/build-contract/v6.8.6.6/GATE_REPORTS.md). Permanent rules: [HOUSE_RULES](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| Owner addition: desk look | Done; picker in Native capabilities › Where TAI looks | `c6a24cad`, `408f2d8c`; `v6866-desk-look.ts` 5/5, `v6866-look-sources.tsx` 2/2 |
| 1 One voice in charge, TAI yields | Done; budget provisional | `64602f3c`, `ec069d93`, `408f2d8c`; `ready-a` VALID on `34fa41ed` |
| 2 Action records and identities | Done | `94c55ac0`, `025dde60`; Mail ref gaps fixed in Gate 4 |
| Owner Checkpoint A | **Passed** (Ty, 2026-11-09) | |
| 3 Shelf: local check, scale, meaning search | Done | `c3cb331e`, `c1e0728c`; `v6866-shelf-local` 3/3, `-scale` 2/2 (+stress), `-meaning` 8/8 |
| 4 Contacts, Shortcuts tool, Mail summaries | 4a/4b/4c done; **4d slid** | `715e0fe8`, `9a86a9fe`, `c13f721f`; `v6866-contacts` 3/3, `v6866-mail-summary` 3/3 |
| 5 Fixes and cleanup | Done (5d: Qwen3-TTS removed) | `37f0f269`, `fed89bd5` |
| 6 Desk Lab | Done | `f5da4ee9`; `v6866-desk-lab.tsx` 6/6 |
| 7 Close | Done | version 6.8.6.6, release notes, `ready-b` |

**Final corrective tests:** `v6866-mail-truth.ts`, `v6866-pocket-warmup.ts` (+ real Python worker over a stand-in), `v6866-voice-attribution.ts`, `v6866-mail-identity.ts`/`v6864-readers.ts` (kept; one date expectation updated), `probe:test` 36/36. Mac-only and pending: Swift compile of `MailModule.swift`, real Mail speed, live local summary, real Pocket worker.

**Held tests:** #102 `tai-vision-evidence.tsx` (updated for the look-sources move; still held) and `tai-vision-turn-evidence.tsx`. The two Qwen saved-voice tests were deleted with Qwen3-TTS (owner-authorized, feature removed).

**Stored data added:** `locai:tai:action-records:v1`; `locai.tai.lookPreferredDesk`; `locai.deskLab.camera` (the Desk Lab's camera); Shelf vectors `shelf-vec:<source>@<revision>`, `shelf-gen`, `shelf-embed-model` (IndexedDB, derived and replaceable); shortcut rows gain `id`/`replacedAt`; consent ledger gains `contacts-read` (standing read) and `desk-lab` (per use). Removed: the saved-voice-count key and the `engines` voice setting (ignored if present).

**Migration:** a saved Qwen voice is dropped when read; the resolver picks the saved Pocket choice or the manifest default. Shelf files indexed by v6.8.6.5 get vectors on the next index run (text not re-read). An older "Run freely" shortcut reads as approved and asks before each run.

**Rollback:** reverting to `main` keeps stored data readable by the older build: new keys are ignored, `acct:` Mail grants are dropped by the older ledger's kind filter (Ty switches Mail on again), Shelf vectors are ignored. Qwen3-TTS does not come back by rollback alone if Ty has run the voice cleanup script (house rule 5: his models, his choice).

**Not verified here (Mac checks in `ready-b`):** Swift compile of the new Senses modules (volume, handPose, contacts, Mail off the main thread, shortcut identifiers), the real Apple embedder's relevance numbers, hand-tracking frame rate and delay per camera, the voice budget, Qwen first text and cancel under load.


v6.8.7 continuation: b5603736 native context receipt VERIFIED (5/0/0); retained
history/image accounting unknown. Selected-window AX/OCR read adapter and shared
owner inspection surface under focused qualification; native execution not yet
enabled. Gates 1–7 incomplete. QUALIFICATION IN PROGRESS / NOT RELEASED.

Native continuation: scoped AX/OCR and SDK27 AFM inspection adapters implemented;
a6db668e hosted native compile/probe/Desk browser checks PASS; quick lane exit 3
ESCALATED / UNCOVERED. Supervised native fixture executor and shared owner controls
implemented under focused checks, native compile/runtime pending. No full grid.

## v6.8.7 — November 11 owner-requested budget checkpoint

**QUALIFICATION IN PROGRESS / NOT RELEASED. ENGINEERING PARTIAL; paused at the
owner's request, not a claim that Gates 0–7 or final qualification are complete.**
Resume the remote tip of `claude/v6.8.7-sol-hands`, draft PR #107, on the existing
d6603f98 development baseline. All in-progress source is being preserved there.

The b5603736 afm-native-context receipt is VERIFIED / VALID (5 PASS / 0 FAIL /
0 NOT RUN). Its scope is native component accounting; retained-history and image
accounting remain unknown. Earlier Checkpoint A failures remain unchanged.

Pushed a6db668e and 123384b0 added selected-window AX/OCR/AFM inspection and a
separate supervised local native fixture executor. Hosted SDK26 native compilation,
probe fixtures and Desk browser checks passed on both tranches; quick CI on
123384b0 ran its selected tests successfully but exited 3 ESCALATED / UNCOVERED.
These are not owner-Mac AX, SDK27 image/profile or full-grid acceptance.

Newest checkpoint work adds compact independent working modes, native dynamic
profile adapters, local task continuity/source restrictions, bounded trip evidence
and reviewed drafts, stronger source/supervision checks, and consolidated hands-b
probe fixtures. This work remains subject to exact-tip CI, expanded UI review and
the owner-only SDK27/native/contention probe. The input monitor must demonstrate
real owner input before a native lease is granted; this fail-closed guard is
intentional and its agent/run-loop behavior is still unverified on the owner Mac.

Outstanding: finish newest UI/probe review; verify SDK27 compilation/profile
transitions and AFM images; prove actual AX actions, Stop/takeover/recovery,
conversation quality, Calendar/Mail source behavior and contention. No new full
grid, paid calls, model/voice replacement, release/version closeout, merge or live
financial action. Gate 8 stays DEFERRED / NOT RUN. See RESUME.md and the v6.8.7
ENGINEERING_DECISIONS.md for the continuation map.

Budget-checkpoint local checks: typecheck, production build, metadata preflight,
design lint, all 48 probe fixtures, and five focused native/task/privacy test files
PASS. Native macOS compilation was NOT RUN locally. Read the pushed checkpoint's
CI before resuming; these checks do not close the outstanding owner gates.

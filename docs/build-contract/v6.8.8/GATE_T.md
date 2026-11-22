# v6.8.8 Block T, Gate T: TIA - report (items 1 to 9)

**Gate.** Gate T (Block T: TIA). Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled in the Linux container; the sandbox Mac compiles LocAI Voice on push.

**Status: items 1 to 10 built and pushed (the candidate is the branch tip named in the session report). Linux only; Swift not compiled here. Her voice is whatever Ty set with "Use for TIA"; he has not named it in the session. NOT RELEASED · NOT QUALIFIED.**

The system is called TAI. The assistant is TIA, she/her, and Ty is "boss" to her.

## Item 1: the persona record

- **Cause.** The assistant's name, her spellings and her pronouns were spread over many files, so a rename had no single place to change.
- **Change.** New file `src/utils/tai/personaRecord.ts`. `PERSONA_RECORD` holds:
  - written name "TIA", spoken name "Tia", system name "TAI" (places, settings and features keep it);
  - pronouns she, her, her, herself;
  - the recognizer spellings of TIA: `["tia"]` for now (item 10 adds what Ty's wake test shows);
  - the TAI spellings: tai, tie, thai, tye, tay ("ty" is deliberately absent);
  - boss: name Ty, address "boss";
  - default wake phrases: still "Hey TAI" and "TAI" until item 10;
  - wake test phrase: "Hey TIA".
- **Helpers.** `personaNameSpellings`, `personaNamePattern`, `personaSelfNames` (TIA, TAI, Ty, boss), `personaVoice` and `setPersonaVoice` (one stored voice id, pref key `locai:tai:persona:voice:v1`).
- **Not in it.** No sentence the model sees. The identity sentence stays in `persona.ts`.
- **Who reads it so far.** The voice card, the audition sentences, the ambient defaults and the wake test. Items 4, 8 and 9 make the rest read it.
- **Test.** `tests/live-session/v688-gate-t-voice-wake.ts`, claim `v688.t.one_persona_record`.

## Item 2: the voice picker

- **Cause.** LocAI offered nine of Kyutai's 21 English presets. The roster lives in `POCKET_VOICE_PACK` and in Ty's manifest (written by his setup script, not in the repo).
- **Change.** `scripts/locai-pocket-service.mjs`: `POCKET_VOICE_PACK` now has all 21. The twelve added:
  - alba (alba-mackenna casual, CC BY 4.0);
  - azelma (VCTK p303, woman, CC BY 4.0);
  - eponine (VCTK p262, woman, CC BY 4.0);
  - fantine (VCTK p244, woman, CC BY 4.0);
  - george (VCTK p315, man, CC BY 4.0);
  - cosette (Expresso ex04, CC BY-NC 4.0, personal use only, like jean);
  - bill_boerst, caro_davy, peter_yearsley, stuart_bell (voice-zero, CC0);
  - javert (voice-donations Butter.wav, CC0);
  - marius (voice-donations Selfie.wav, CC0).
  Gender is left unset where the source states none.
- **A preset the manifest does not list is still offered** (`listed: false`, shown as "not in your voice manifest; served by name"). pocket-tts serves a preset by its name. If it does not load, the warm answers `voice-missing` and the row shows "This voice did not load: ...". LocAI still never downloads a voice (house rule 5).
- **The voice card** (`src/components/TaiPocketVoices.tsx`):
  - Every voice has a Play button and "Use for TIA".
  - Play says one of three sentences in that voice: "Hey boss, what are we working on?", "Tia here. How can I help?", "Okay, one sec. Let me work that out.". They rotate per voice (Ty's ask on 11-22).
  - The voice is loaded first. If it cannot load, nothing is spoken (never an Apple voice passing for it). If an Apple voice stood in anyway, the row says so (`src/utils/tai/voiceAudition.ts`; `sayAloud.ts` gained `warmFirst` and reports `fallback`).
  - "Use for TIA" sets the persona record's voice and every local option's voice with it (`TaiAppHost.tsx` `chooseHerVoice`). A voice picked in the composer for a local option does the same.
  - The preload choice ("When Kyutai Pocket TTS loads") is the shared Segmented with `fill` (it was a caret Select). "Credits and licences" is shown open (it was a caret fold).
- **Also.** What she says with no conversation open (an automation's Say, a job update) now uses the record's voice first (`TaiAppHost.tsx` `hostVoiceRef`). Before, with "Notes only" chosen, it fell to the manifest default.
- **Tests.** `tests/live-session/v688-gate-t-voice-wake.ts` (`v688.t.all_presets_offered`); `tests/mounted-ui/v688-gate-t-cards.tsx` (`v688.t.voice_card_audition_no_carets`).

## Item 3: the wake test and saved wake phrases

- **Cause 1.** `TaiAlwaysOnPanel.tsx` held the wake phrases and minutes in component state, so every open started from the defaults.
- **Fix 1.** They are saved under pref key `locai:tai:ambient:wake-setup:v1` (`ambient.ts` `loadWakeSetup` and `saveWakeSetup`).
- **Cause 2 (amendment 7.2).** A wake test could give a hit rate but not how the recognizer wrote the misses, because only counts leave LocAI Voice.
- **Fix 2.** A "Wake test" card under "Wake phrases and time" (Hub › Test Lab › TAI's settings › Ambient listening).
  - It arms Ambient listening as a wake test with one phrase ("Hey TIA" by default) for at most 5 minutes.
  - In a wake test LocAI Voice (`scripts/tai-native/Voice/Ambient.swift`, `Tuning.wakeTest`; `VoiceModule.swift` passes `ambient.wakeTest`) answers nothing: no turn, no engagement, no window after a bare wake phrase.
  - Each utterance leaves only as event `ambientWakeTest` `{woke}` and, for a miss, `{stub, greeted}`. The stub is the first two letters of the first heard word, or of the word after a leading greeting, never a whole word (a one- or two-letter word gives one letter fewer). Music, echo and her own speech are still gated first.
  - The launcher (`scripts/locai-tai-services.mjs`) writes that event to the page running the test or drops it: never queued, counted or logged.
  - The app (`appleSpeechAdapter.ts` to `src/utils/tai/ambient/wakeTest.ts`) keeps the tally in memory for the screen only: never stored, exported, sent or put in a receipt. It is gone at restart or the next test.
  - "Copy results" copies counts and stubs only, for example `Wake test, “Hey TIA”: woke 7, did not wake 5 (hey te…, hey te…, hey ti…, wh…, s…)`.
  - The Linux twin (`scripts/tai-native/fixture-broker.mjs`) does the same. Swift scenario T1 is added to `tests/support/voice-ambient/scenarios.swift` (runs on the sandbox Mac only). LocAI Voice's counters gain `wakeTest.wakes` and `wakeTest.misses` (counts).
- **Known limit.** The wake test cannot tell a correct rejection of ordinary talk from a missed "Hey TIA". Ty knows he said it ten times. Misses that begin with a greeting read "hey xx...".
- **Tests.** `tests/live-session/v688-gate-t-voice-wake.ts` (`v688.t.wake_test_counts_on_screen_only`, `v688.t.wake_phrases_saved`); `tests/mounted-ui/v688-gate-t-cards.tsx` (the same two claims).

## Item 4: identity and the boss in what the models are told

- **Cause.** The models were told "the owner" and the old name.
- **Change.** `persona.ts` identity is now: "You are TIA, the conversational voice of LocAI, Ty's private workspace. Call Ty boss, but only now and then." It is the short form because Qwen's fixed prompt is held under 3,000 characters (3,400 with preferences): a longer first wording put the check-up layout at 3,421; this one passes `tests/live-session/v6874-prompt-layers.ts`. Qwen's fixed prompt changed, so a check-up run will be asked for.
- **"the owner" is "the boss"** in every model-facing line of TIA's own files: `persona.ts` (all parts, the handover header, the turn-note header), `behaviorContract.ts`, `capabilities/personaFacts.ts`, `capabilityList.ts`, `declared.ts` (tool descriptions), `contracts/capability.ts`, `communicationProfile.ts`, `brains/cloudPrompt.ts` (transcript labels are now "Boss:" / "TIA:"), `browser/webLookup.ts`, `capabilities/appleTools.ts`, `memory/handoverNote.ts`, `packer.ts`, `learner.ts`, `thread.ts`, `rollingSummary.ts`, `now.ts`, `qwenConductor.ts`, `qwenResponder.ts` (the turn label is "The boss asks: "), `triggers/runner.ts`, `controls/taiHub.ts` (the routing fact), `workingMode.ts`, and `senses/` (deskLook, deskSense, hostFirst, look, pointingAsk, readers, shelfReader, senseContext, calendar); `scripts/tai-store/noticer.mjs`. Where those lines name her, they say TIA. The overlay label "Owner style:" is "Boss's style:".
- **Not changed, and why.**
  - The files Block P's corrective owns: `src/utils/tai/brains/appleBrain.ts`, `hybridBrain.ts`, `src/utils/tai/router/intents.ts` and `conversation.ts`, `scripts/tai-native/Senses/AppleModelModule.swift`, `AppleTurnProfiles.swift`. So Apple's on-device model gets "the boss" and "TIA" in its persona, but its turn label still reads "The owner says: " and the router's instruction still says "the owner said to TAI". This is a question for Ty (RESUME.md "Questions for Ty").
  - `src/utils/tai/legacyQwenPrompt.ts` (the frozen old layout for the check-up comparison).
  - The eval fixture in `scripts/tai-native/evals/.../Skills.swift` ("You are TAI…").
  - Route reasons and receipts that describe Ty in the third person ("The owner declined the web search…").
  - Code identifiers.
- **Risk.** She may over-use "boss". Every rule line now says "the boss" and each Qwen turn opens "The boss asks: ", which invites it; the identity line says "only now and then" and Ty asked (11-22) that it not be on every turn. Nothing in code strips the word from a reply. Checkpoint T step 2 shows it; if she says it every turn the next step is a wording change in the identity line or the turn label, not a filter.
- **Memory frames.**
  - `learner.ts` writes "The boss said: \"…\"", "The boss's name is …", "The boss prefers …".
  - `packer.ts` packs Ty's own memories as "The boss told you: \"…\"".
  - The store's correction frame is "The boss corrected TIA: …".
  - The noticer keeps sentences starting "The boss" (a model sentence starting "The owner" is rewritten).
- **Stored memories.** One migration in `scripts/tai-store/memory.mjs` rewrites, once, the frame of every memory TIA learned (source `tai-learned`) that starts "The owner " or "The owner'" to "The boss…", and "The boss corrected TAI:" to "The boss corrected TIA:". Ty's own memories (source `owner`) and his words inside a frame are untouched; the changed text is embedded and tagged again by its hash. M2b's frame-by-shape check (`memoryParts`) finds old and new frames (tested for both).
- **STOP in `memory.mjs`, what was found.** STOP is not on the tagger path at all. It feeds the keyword fallback search, the near-duplicate measure (`wordSimilarity`) and the shared-word gate used when tagging is not available. Those compare framed text, so the frame's words must still not count there: "owner" and "tai" came out and "boss" and "tia" went in, with the rewrite above. The noticer's own STOP keeps "owner" and gains "boss".
- **`selfNames`.** Each recall (`memory/client.ts memorySearch`) carries the record's names (TIA, TAI, Ty, boss); the store keeps them as its `selfNames` setting when they differ (`memory.mjs noteSelfNames`). No request of its own: one made when TAI's page appears broke "TAI appearing reads nothing from the launcher" (four fixtures), so it rides on the recall.
- **Test.** `tests/live-session/v688-gate-t-identity.ts`: `v688.t.she_is_tia_and_ty_is_the_boss`, `v688.t.memory_frames_say_the_boss`.

## Item 5: the "Checked:" fix

- **Cause.** `capabilities/personaFacts.ts` `lc.truth` said "Say something was checked only when LocAI checked it." and `persona.ts` truthfulness said "Say an action ran or was checked only if LocAI reports it". A small model repeats the word a rule restricts (U2's Cause E), and Apple opened replies "Checked:" even with no memory recalled (Ty's `tai-mwqvf338-iqttmd`: "thanks" gave "Checked: preheating a cast iron pan.").
- **Fix.** `lc.truth` is "Only say LocAI looked at or did something when it did. …"; truthfulness is "Say an action ran only if LocAI reports it; else say so."
- **Files.** `capabilities/personaFacts.ts`, `persona.ts`.
- **Test.** No rendering of the persona, for any brain, compact or full, contains "checked" (`v688.t.no_checked_in_the_persona`).
- **Not proven on the Mac.** Whether Apple stops opening with it is Checkpoint T step 2.

## Item 6: acknowledgment variety

- **Cause.** Three "thinking" lines and three Apple Cloud bridge lines repeated too soon.
- **Fix.** `ACK_LINES.thinking` gains "Give me a second.", "Hmm, let me think.", "Okay, one sec.", "Let me work that out." (7 lines). `BRIDGE_LINES['apple-cloud']` gains "Hang on, let me dig into that.", "Let me think that one through properly." (5 lines). Rotation and voicing ahead are unchanged (`ALL_ACK_LINES` is derived; `ackVoice.ts` rebuilds every line when her voice changes).
- **Test.** `v688.t.more_ways_to_say_one_moment`.

## Item 7: "Rewrite now" stays silent (undone by the corrective, C3)

- **Cause.** The button's job carries origin `conversation` so it is not held back as idle work, and `standing/live.ts` spoke every finished conversation-origin job when no conversation was live.
- **Fix.** A job flag `fromSettings` (`jobs/queue.ts`), set by `scheduleHandoverNote({ asked: true })`. The speak-up rule (now `speaksUpAboutJob` in `standing/live.ts`) and `deliverJob` (`jobs/conversation.ts`) never say such a job; it is marked shown and seen. It still takes Ty's place in the queue.
- **The fallback voice.** Named from the code, not from a receipt, so nothing about when Apple stands in was changed (house rule 15). A line spoken with no conversation open asks for her Pocket voice, and the launcher's rule for a Pocket voice that is not loaded at that instant is "the Apple voice speaks now" (`pocket-not-ready`, `scripts/locai-tai-services.mjs`), the rule built for a live reply; outside a conversation nothing has loaded her voice for the line. Two things were changed:
  1. The voice asked for is now her own from the persona record (before, with "Notes only" chosen it was the manifest default).
  2. The check that names it on Ty's Mac: when an Apple voice stands in for such a line, Today gets one note, "An Apple voice spoke that line instead of TIA’s voice." with LocAI Voice's reason. A fix (load her voice before such a line) waits for that note.
- **Test.** `v688.t.settings_job_is_never_spoken`.

## Item 8: what she hears reads the record

- **Cause.** The typed name patterns were separate copies.
- **Fix.**
  - `shortcutIntents.ts` LEAD, `navIntent.ts`, `standing/macTurn.ts` (quit) and `router/router.ts` SMALL_TALK take her typed names (TIA, TAI) from `personaRecord.ts`. The `router.ts` line is the one line of P1b's file in this gate.
  - `scribe/scribeIntent.ts` NAME takes every spelling from the record plus its own "ty" and "todd".
  - LocAI Voice (Swift cannot import the record): `Ambient.swift` has `tiaSpellings` (["tia"]) beside `taiSpellings`, compares each in its own form ("tia" / "tai"), labels wakes hey-tia / tia; `Scribe.swift`'s control-phrase names include both. The Linux twin (`fixture-broker.mjs`) matches. A test keeps the Swift and twin lists equal to the record.
  - "ty" stays where it was (scribe).
- **Left.** `acceptance.ts`'s wording about "Hey TAI" is left for item 10. `senses/look.ts` has no name pattern (as the planner found).
- **Test.** `v688.t.she_hears_tia_and_tai`.

## Item 9: the surface sweep

Four Opus subagents, each on its own files; the orchestrator reviewed every diff. About 950 changed lines in about 205 files under `src`: her name and pronouns only.

- **Review.** Mechanical and complete: every changed line was compared with its old line after normalising TIA/TAI and the pronouns. The only lines that differed otherwise were three added imports of the persona record (`transcriptExport.ts` heading, `calendarIntent.ts` approval label, `insights/verdicts.ts` fallback name). No data attribute, storage key, CSS class, route, event name or "Hey TAI" literal changed.
- **Places keep TAI:** TAI Activity, TAI memory, TAI Voice, TAI Tuning, TAI's settings, Mini TAI, the Companion's own controls, shortcut names, "TAI, take minutes" as Ty says it.
- **Consolidation spaces** changed in name and pronoun only: "What TIA can do", "What TIA may do without asking", "TIA's note to herself"; "TAI memory" keeps its name. The Apple Cloud card's "he/himself" is "she/herself".
- **Speaker label** on her turns is "TIA". `sessionProtocol.ts` keeps `who: 'TAI'` as its typed value and cannot import the record: a test holds that file import-free. `TaiConversation.tsx`'s `data-from` was corrected so her turns do not get one.
- **Also outside `src`:** the consent labels in `scripts/tai-native/consent.mjs`, and probe text that mirrors the app (`talk-lib.mjs` WHERE_SWITCH, `browse-fresh-answer.mjs`).
- **Not done, and why.**
  - The Hub (`Hub*.tsx`, `hub*.ts`) and the Desk Lab (`components/desklab`, `DeskLab.tsx`, the label "Let TAI see the desk while the Desk Lab is on") are out of this gate.
  - The remote page's "What TAI can do" fold (`scripts/remote/remote-page.mjs`) was not touched, because touching it would mean rebuilding a caret fold.
  - Some comments still call her "it".
  - Release notes for v6.8.4.2 and earlier keep TAI (it named the Test Lab experiment then).

## Item 10: "Hey TIA" is the default; the Ty rules retire

Ty's wake test on his Mac (2026-11-22, echo cancellation off): `Wake test, “Hey TIA”: woke 8, did not wake 2 (wh…, hey he…)`. The planner's reading: "wh…" was ordinary talk; "hey he…" was one missed "Hey TIA". So 8 of 9. The recognizer writes her name "tia" and never "ty".

- **Spellings:** "tia" only. "he" is not added: it is a common word ("hey, here's…" would wake her). `personaRecord.ts`, `Ambient.swift` and the twin are unchanged in this.
- **Default wake phrase:** `PERSONA_RECORD.wakePhrases` is `Hey TIA`, `TIA`. A wake setup saved as exactly the old defaults (`Hey TAI, TAI`) reads as the new ones; a list Ty wrote himself is kept (`ambient.ts loadWakeSetup`). The ambient consent label and the acceptance check say "Hey TIA".
- **Retired, because the test is clean on the Ty confusion:** the "Also answer to Hey Ty" switch in Ambient listening (`TaiAlwaysOnPanel.tsx`; `armedPhrases` no longer adds "Hey Ty"), and in `acceptance.ts` the rules that existed only to tell TAI from Ty: the hint that the recognizer may be writing TAI as Ty, the "Hey Ty was switched on" note, and the `armedWithHeyTy` and `wake.hey-ty` metrics. The check now counts `wake.hey-tia` and `wake.tia`.
- **Kept:** "ty" wherever it marks Ty himself: `scribeIntent.ts` NAME ("ty", "todd"), LocAI Voice's rejection reasons (`greeting-then-ty`, `ty-first`) and their words in `acceptance.ts`, and "Ty" alone never waking her (the launcher's `isOwnerNameAlone`, Swift's filter).
- **A wake test that counts nothing** says "It heard nothing." and names echo cancellation first when it is on; the copied line carries `(echo cancellation on|off)` and reads "heard nothing" for an empty count (`wakeTest.ts wakeTestSummary`, `nothingHeardLine`).
- **Her voice:** not set by this gate. Ty has not named his pick in the session; "Use for TIA" on the voice card sets it, and whatever he pressed there is already her voice.
- **Still understood, and a question for Ty:** the TAI spellings (tai, tie, thai, tye, tay) are still accepted by the name matchers and by LocAI Voice when a phrase Ty wrote uses them, so "TAI, take minutes" from habit still works. Drop them, or keep them?
- **Not changed:** LocAI Voice's built-in default (`Tuning.wakePhrases` in `Ambient.swift`, `hey tai` / `tai`) is used only when the app sends no phrases, which it always does; its scripted scenarios are written against it and Swift is not compiled here.

## Not done, and why

- Item 10: her voice is not set here (Ty has not named his pick).
- Items 4 to 9 are Linux only; Swift edits (`Ambient.swift`, `Scribe.swift`) are not compiled here.
- Swift is not compiled on Linux. `Ambient.swift`, `VoiceModule.swift` and scenario T1 are first compiled by the sandbox Mac on push.
- Nothing here has been run on Ty's Mac. No wake test has been run by Ty, so item 10's spellings are not set.
- The wake test cannot tell a correct rejection from a missed phrase (known limit above).
- The twelve added presets are not loaded by a real pocket-tts here (Linux uses the fixture worker). Ty reported on 11-19 that all 21 presets work on his Mac; if one does not load there, its row on the voice card says so.

## Tests

New, in `V688_REGRESSIONS` (`src/utils/bench/suites.ts`) and declared in `src/utils/bench/planIntent.ts`:

- `tests/live-session/v688-gate-t-voice-wake.ts`: 4 checks pass.
- `tests/mounted-ui/v688-gate-t-cards.tsx`: 2 checks pass.
- `tests/live-session/v688-gate-t-identity.ts` (items 4 to 9): 7 checks (`v688.t.she_is_tia_and_ty_is_the_boss`, `v688.t.no_checked_in_the_persona`, `v688.t.memory_frames_say_the_boss`, `v688.t.more_ways_to_say_one_moment`, `v688.t.settings_job_is_never_spoken`, `v688.t.she_hears_tia_and_tai`).

Existing tests whose wording assertions changed for items 4 to 9 are listed in the session report.

Existing tests changed in the first push, and why:

- `tests/live-session/v6864-pocket-voice.ts`: the pack assertion now checks the first nine in order and 21 in all.
- `tests/mounted-ui/tai-always-on-panel.tsx`: three wording assertions ("Call TIA by name...", "...also wakes TIA...", "TIA answers only when..."), because what she hears and does now reads TIA.

## Verification

First push (items 1 to 3), on Linux, 2026-11-22: typecheck clean; preflight `PREFLIGHT_METADATA_PASS`; `npm run test:quick -- --pre-push --base HEAD`: **PRE-PUSH PASS** (the boot check and 81 test files; 9 NOT RUN, they need macOS; 93 test files left to the push for sandbox-ci). Swift (`Ambient.swift`, `VoiceModule.swift`, scenario T1) is not compiled here: the sandbox Mac compiles it on the push. Not a quick-lane PASS for the whole change, and not owner-Mac acceptance.

Second push (items 4 to 10), on Linux, 2026-11-22: typecheck clean; boot check PASS (62 views, 0 problems); preflight `PREFLIGHT_METADATA_PASS`; script tests 170 pass, 0 fail (`probe`, `talk-1`, `pickup-memory`, `evals`, `quick-lane`); the 475 test files the quick lane selects for this change were run here in four shards, then the 126 affected files again after the fixes: all pass except the files that need Swift (NOT RUN on Linux) and one check that also fails on the tip before this gate (`tests/hub-execution/v6875-gate8.ts`, "planning the Hub refuses is said in the Hub's own words": timed out; not touched). `npm run test:quick -- --pre-push --base HEAD`: **PRE-PUSH PASS** (the boot check and 143 test files; 7 NOT RUN, they need macOS; the rest left to sandbox-ci on the push). Not owner-Mac acceptance.

Existing tests changed in the second push (59 files, about 160 lines): wording assertions only, each checked against the source, except these, which are named because they are more than a word swap:
- `v6862-persona-truth.ts`, `v688-u2-turns.ts`, `tai-persona-registry.tsx`: the new identity sentence and the two truth lines without "checked".
- `v6874-close.ts`: "Rewrite now" is shown, not said (item 7).
- `tai-ambient.ts`, `tai-always-on-panel.tsx`, `tai-rail-rehome.tsx`, `v688-gate-c.tsx`, `v688-gate-c-rail-layout.ts`, `v6863-r2-corrections.tsx`: rewritten for the retired "Hey Ty" switch and the retired acceptance rules (Ty's decision, 11-22); they now assert the switch is absent and "Ty" alone is still dropped.
- `v687-working-mode.ts`: the light prompt was compared whole with the full prompt and was shorter by 2 characters; two "the owner" → "the boss" lines made them equal. It now compares the light turn's own prompt (without the catch-up block it carries) and asks for a margin of 100. This is P1b's test: Ty or the P1b builder may prefer another form.
- `scripts/quick-lane.test.mjs`: its example of a file with no direct test was `TaiPocketVoices.tsx`, which now has one; the example is another file.
- Data that mirrors production text: `scripts/tai-native/evals/datasets/picks-up-where-left-off.json` (the note header, "About the boss:", the carried-thread frame); `fixture-broker.mjs` reads the memory header by either word.

## Ty's two steps (in the app, no probe stage, no spend)

**A. The wake test**

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI.
3. Hub › Test Lab. Choose a local voice option (Qwen + Apple Intelligence).
4. In TAI's settings find Ambient listening › Wake test. Leave the phrase "Hey TIA".
5. Press Start wake test.
6. Say "Hey TIA" ten times, a couple of seconds apart, with a few ordinary sentences in between.
7. Press Finish.
8. Press Copy results and paste the line into the builder session.

**B. Her voice**

1. TAI Voice › "TIA's voice · Kyutai Pocket TTS".
2. Press ▶ Play on voices (again for the next sentence).
3. Press Use for TIA on the one you want.
4. Tell the builder session which voice.

## Checkpoint T

After item 10; about 10 minutes, typed.

1. Pull, quit and restart LocAI.
2. A typed conversation: "thanks" · "What monitors do I use in the studio?" · "Remember that my snare is a Ludwig Black Beauty." · "Who are you?". Export it: no reply opens "Checked:"; she calls herself TIA and Ty boss, not in every line; the learned memory reads "The boss said: …".
3. TAI memory › Rewrite now: nothing is spoken.
4. Say "Hey TIA, what time is it?" with Ambient listening armed: she wakes, in the voice he picked.
5. A look at three places: the voice card, the Apple Cloud card, Today: she reads TIA and she/her; place names still say TAI.


# Gate T corrective (after Ty's Checkpoint P and M2+T check on 245a4f8c)

From Ty's spoken Checkpoint P (`tai-mwr70kdf-5uylxp`) and typed M2+T check (`tai-mwr7a1h1-qkq6ny`). His receipts were not read on Linux: each cause below is named from the code, and the item says so where the code alone could not settle it. P1b's session is finished, so this gate now owns the wording in `appleBrain.ts`, `hybridBrain.ts`, `router/` and the two Swift files.

## C1: "boss" is how she addresses Ty, never a title

- **Evidence.** "Who are you?" was answered "I'm here to help Ty—your boss—…"; memories read "The boss said: …".
- **Cause.** Gate T wrote "the boss" wherever the text had said "the owner", so every instruction, label and memory frame used the word as his title, and a small model repeats what it is handed.
- **Fix.** In instructions, labels and memory frames he is Ty. The identity is "You are TIA, the conversational voice of LocAI, Ty's private workspace. You talk with Ty, and call him boss now and then." The word reaches a model once, there. Changed: `QWEN_OWNER_LABEL` "Ty asks: ", `WEB_INSTRUCTION`, the capability list, the cloud prompt ("Ty:"), `OWNER_FRAME` "Ty told you: ", the learner ("Ty said: …"), the noticer ("Ty:", "Ty said: …"), and P1b's lines: Apple's turn label "Ty says: ", its catch-up labels "Ty:" / "TIA:", the router instruction "one message Ty said to TIA", the summary lines in `hybridBrain.ts` and `AppleModelModule.swift`. The two evaluation datasets that hold the router's instruction were updated to match.
- **Stored frames.** One more migration in `tai-store/memory.mjs` rewrites "The boss …" (and any "The owner …" left) to "Ty …" on learned memories only. Gate T's own migration is unchanged (migrations are positional). M2b's frame-by-shape check finds "Ty said"; "ty" never counts in recall (frame word and `selfNames`).
- **Kept.** `APPLE_EXIT_LINE_BEFORE_U4` (a record of a past line) still says "the owner". Receipt reasons shown to Ty ("The owner asked for Qwen.") and the Hub, Desk Lab and `legacyQwenPrompt.ts` were not touched.
- **Tests.** `v688.t2.boss_is_an_address_not_a_title`; `v688.t.she_is_tia_and_ty_is_the_boss` and `v688.t.memory_frames_say_the_boss` updated.

## C2: she said her name letter by letter

- **Cause.** `spokenName` in the persona record was read by the voice audition only. Every other spoken line gave the voice "TIA" in capitals.
- **Fix.** `speakable.ts`, the one path all speech takes, says her written name in the record's spoken form (whole word only; the text and "what you heard" keep "TIA"). The sentence made ahead for a Pocket voice (`ttsPrefetch`) is now made from the spoken words too (before, a sentence that needed cleaning was made twice), and the scribe's own line goes through the same cleaning.
- **Test.** `v688.t2.her_name_is_said_as_a_word`.

## C3: "Rewrite now" is spoken, in her voice

- **Ty's correction.** The line after TAI memory › Rewrite now is wanted. Gate T's item 7 silence is undone: the `fromSettings` flag is removed everywhere.
- **Cause of the Apple voice.** Outside a conversation nothing has loaded her Pocket voice, and the launcher's rule for a voice not loaded at that instant is "Apple speaks now" (built for a live reply).
- **Fix.** `sayInHerVoice` (`TaiAppHost.tsx`) loads her voice first and waits at most 20 seconds (`sayAloud` `warmFirst` + `warmOrAppleMs`). Apple speaks only if it has not loaded by then or cannot load, and Today gets one note that says which. A live reply's rule is unchanged.
- **Tests.** `v688.t2.a_line_outside_a_conversation_waits_for_her_voice`, `v688.t.rewrite_now_is_spoken` (replaces `v688.t.settings_job_is_never_spoken`).
- **Not known from Linux.** How long her voice takes to load cold on Ty's Mac. If it is over 20 seconds, Today's note will say so.

## C4: "thanks" was answered aloud with "PASS_TO_QWEN"

- **Cause, confirmed in code.** Two halves. (a) A simple turn LocAI's rules recognise was the one Apple path with no reply gate (`hybridBrain.ts`, the `simple` branch called `apple.respond` directly). (b) Its prompt has no hand-up line, so the word came from the history: P1b's one session keeps every Apple reply, including hand-up words and answers begun alongside a decision and then dropped, and the light profile shows the model the last eight entries.
- **Fix (a).** Every Apple reply is judged for a hand-up word before a character is shown or spoken: the simple branch now goes through `appleAnswer` (hand-up words only, and still not offered the hand-up), and the calendar hold checks its held reply. A caught reply goes to Qwen.
- **Fix (b).** TypeScript names each reply (`replyKey`) and tells LocAI Senses which ones it did not use (`appleModel.discard`): a caught hand-up or non-answer, and a finished speculative answer that was dropped. A reply cancelled while being written is left out by LocAI Senses itself. Both profiles' `historyTransform` leave those entries out. TypeScript also un-marks the turn, so Apple is caught up on it as text with the answer Ty was actually given.
- **Swift risk.** New spellings not proven on Ty's SDK: `session.transcript`, an entry's `id`, `historyTransform` on the tool profile. They are all in `AppleTurnProfiles.swift`, which is typechecked alone before the build. If one is wrong, LocAI Senses still builds, the profiles do not run, and each turn's record says "not-compiled" (the two-session fallback). **Check the native build report after the pull.**
- **Tests.** `v688.t2.a_hand_up_word_is_never_spoken` (real hybrid brain), `v688.t2.unused_replies_leave_apples_history`.

## C5: "Calendar_read: checked. No events on …"

- **Cause.** Cause E again. The calendar turn's scope line named the tool to the model ("Read the calendar with the calendar_read tool…"), and the model used the name as a label. "check" sat in `NO_TOOLS_LINE` ("do not offer to check the calendar…"), which earlier turns of the same session carry. The tool's own result text has neither.
- **Fix.** The scope line is "Read Ty's calendar now to answer this; what earlier turns said about it may be out of date." and `NO_TOOLS_LINE` says "read". No word is quoted to the model. The tool is still declared by name to Apple's framework (that cannot change), so whether the label is gone is for the checkpoint to show.
- **Test.** `v688.t2.no_tool_name_is_quoted_to_apple`.

## C6: "What am I building above my desk?" was answered with a guess

- **(a) Persona.** Nothing said where facts about Ty come from. Qwen's fixed prompt now has "Say things about Ty only from what he told you: memory, this conversation, your note. If those don't answer, say you don't know, or ask him." and Apple's has the same in one fact line. Qwen's fixed prompt still fits its budget (the room came from C1). **A Qwen check-up run will be needed: the fixed prompt changed.**
- **(b) From state, not intent.** `ownThings` is now: recall ran to its end and brought nothing (`context.recallRan`, set by `withMemory.ts`), and the decision asked for neither fresh information nor a frontier model. Then a don't-know or a question back is an answer for Apple and for Qwen. P1b's "no private cloud by the route" still applies only when the decision calls the turn a memory question, so a deep question with nothing recalled still goes up as before.
- **Tests.** `v688.t2.she_does_not_guess_about_ty`; `v688.p1b.own_things_honest_answer` updated to the new rule (a spec change: its "not a memory intent, still caught" case is now "recall did not run, still caught").

## C7: source labels were spoken

- **What the code showed.** A single "[W6]" was already removed from speech. Not removed: several labels in one pair of brackets ("[W6, W3]"), and such a group cut in two by the reply's first natural break (it cuts after a comma), which leaves "[W6," and "W3]" in two spoken pieces.
- **Fix.** All three shapes are removed from speech; the text keeps them.
- **Not confirmed.** Which shape Qwen wrote on Ty's turn. If labels are still spoken at the checkpoint, the transcript line is needed.
- **Test.** `v688.t2.source_labels_are_not_spoken`.

## C8: a current-facts question got only "Looking that up."

- **Cause, from the code.** The turn followed one Qwen answered, so Qwen had a head start. A head start was kept through the lookup whenever the decision's answer was Qwen. A held head start stops reading its stream at the first word, so Qwen's one request stays in flight; the pages' answer is written by Qwen through the same brain, and that request could not start behind the held one.
- **Fix (bounded).** The head start is ended before any lookup begins. If the lookup gives nothing (web pages off), Qwen is asked afresh.
- **Confidence.** This matches the order of Ty's typed check, but his turn record was not read. If the answer is still missing at the checkpoint, the turn's record (waits and the Qwen request) is needed.
- **Test.** `v688.t2.a_lookup_never_waits_behind_a_head_start`.

## Not in this corrective

Echo phantom turns, the settle wait and the decision's in-app time (the next gate, turn-taking). The Hub, the Desk Lab.

## Checkpoint T (corrective)

About 10 minutes.

1. Pull, quit and restart LocAI. Look at the native build report: LocAI Senses built, and the turn profiles compiled.
2. Type: "Who are you?" · "What am I building above my desk?" · "thanks". She is TIA and does not call Ty a boss in the third person; with nothing remembered she says she doesn't know or asks; "thanks" gets a plain reply.
3. Ask one calendar question. The reply has no tool name and does not open with "checked".
4. Ask one current-facts question after a turn Qwen answered. An answer from the pages follows "Looking that up."; spoken, it has no "W" labels.
5. With no conversation open, press TAI memory › Rewrite now. The line is spoken in her voice. If Apple's voice speaks, Today says why.
6. Listen for her name anywhere she says it: "Tia", not letters.

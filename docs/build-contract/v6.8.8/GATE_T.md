# v6.8.8 Block T, Gate T: TIA - report (first push: items 1 to 3)

**Gate.** Gate T (Block T: TIA). Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled in the Linux container; the sandbox Mac compiles LocAI Voice on push.

**Status: first push, items 1 to 3, built. Items 4 to 10: not built yet. Checkpoint T is not written yet. NOT RELEASED · NOT QUALIFIED.**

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

## Items 4 to 10: not built yet

(Later pushes add their sections here. Nothing below this line is done.)

## Not done, and why

- Items 4 to 10 are not built yet; they come in later pushes.
- Swift is not compiled on Linux. `Ambient.swift`, `VoiceModule.swift` and scenario T1 are first compiled by the sandbox Mac on push.
- Nothing here has been run on Ty's Mac. No wake test has been run by Ty, so item 10's spellings are not set.
- The wake test cannot tell a correct rejection from a missed phrase (known limit above).
- The twelve added presets are not loaded by a real pocket-tts here (Linux uses the fixture worker). Ty reported on 11-19 that all 21 presets work on his Mac; if one does not load there, its row on the voice card says so.

## Tests

New, in `V688_REGRESSIONS` (`src/utils/bench/suites.ts`) and declared in `src/utils/bench/planIntent.ts`:

- `tests/live-session/v688-gate-t-voice-wake.ts`: 4 checks pass.
- `tests/mounted-ui/v688-gate-t-cards.tsx`: 2 checks pass.

Existing tests changed, and why:

- `tests/live-session/v6864-pocket-voice.ts`: the pack assertion now checks the first nine in order and 21 in all.
- `tests/mounted-ui/tai-always-on-panel.tsx`: three wording assertions ("Call TIA by name...", "...also wakes TIA...", "TIA answers only when..."), because what she hears and does now reads TIA.

## Verification

First push (items 1 to 3), on Linux, 2026-11-22: typecheck clean; preflight `PREFLIGHT_METADATA_PASS`; `npm run test:quick -- --pre-push --base HEAD`: **PRE-PUSH PASS** (the boot check and 81 test files; 9 NOT RUN, they need macOS; 93 test files left to the push for sandbox-ci). Swift (`Ambient.swift`, `VoiceModule.swift`, scenario T1) is not compiled here: the sandbox Mac compiles it on the push. Not a quick-lane PASS for the whole change, and not owner-Mac acceptance.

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

To be written after item 10.

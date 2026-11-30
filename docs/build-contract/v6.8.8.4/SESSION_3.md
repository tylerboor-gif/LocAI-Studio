# v6.8.8.4 "Turn": session 3 kickoff (Ty, 2026-11-30)

Saved as given. This message wins over PLAN.md and SESSION_2.md where they differ. Ty attached two conversation exports as JSON (`tai-mx3nawbc-9nm2ox`, gain back to his original; `tai-mx3mcjlr-trnvwa`, gain raised). They stay off git (house rules 1 and 8); the fixtures are built from their voice-log events as counts, timings and the fields quoted here.

---

Continue LocAI v6.8.8.4 "Turn" on claude/tender-brahmagupta-9an06v (tip cdfcc101; sandbox CI green on 9c1c6295).

Read docs/HOUSE_RULES.md, RESUME.md, docs/build-contract/v6.8.8.4/PLAN.md (Gate D and Gate Z), GATE_A5.md, GATE_C.md, SESSION_2.md and BUILD_STATE.md. Rewrite RESUME and BUILD_STATE first if they are stale. This message wins over PLAN.md and SESSION_2.md where they differ. Save it as docs/build-contract/v6.8.8.4/SESSION_3.md and push.

Order: Gate A6 (the Checkpoint 2 corrective) → push → Gate D as PLAN.md has it → Gate D3 (the one box shows its crew) → push → stop for Checkpoint 3 → Gate Z.

Same rules as before: you write code; Sonnet subagents read and map code, run the touched tests, write and register tests, write the paperwork and read CI; push every gate; typecheck and touched tests only before a push; never merge; never dispatch the grid before Gate Z; no bolted-on fixes; no word lists or phrase triggers; do not integrate Gemini 4 Neon by hand (Ty's Hub job does that at Checkpoint 3). Never read src/utils/hub.ts or HubWorkspace.tsx whole. Put your questions for Ty in RESUME.md, each with your default.

## Checkpoint 2 results (Ty's Mac, cdfcc101, 11-30)

| | Result |
|---|---|
| build-0 | Pass, REACHED_THE_GRANT_DIALOG. New copy equals the commit (2,617 files); the old folder copy had 2,425 extra files; canary outside refused |
| The typo job from the one box | Staged from the branch at cdfcc10, base line shown, planned for $0.05, waiting at Go. Ty: "the Hub code pill, descriptions, etc. make sense." Both Go buttons say "Go · est $0.24" and nothing on screen says the first press opens the sheet and spends nothing (hubCommands.go returns needsBuildConsent). Ty read Go as spending. On a job whose sheet is not yet approved, the button must say what it does. |
| turn-1, gain raised | Fail: 5 of 6 found, 2 split with a sounded part reply, median first sound 5,473 ms, 8 quiet-input closes, 19 suppressed turns |
| turn-1, gain back to his original | Fail: 5 of 6 found, 1 split, 1 sounded part reply, median first sound 1,682 ms, 5 quiet-input closes, 4 suppressed turns |
| Dependencies | 2 advisories left; cleared by Ty |

Ty's answers to SESSION_2's questions: every default is agreed, including 2 (a helper-guard turn answers but takes no drawer or save action) and 3 (CONTINUATION_MS stays 1,500 ms).

## Gate A6: her own voice still becomes his turn

Sessions tai-mx3nawbc-9nm2ox (gain back, JSON) and tai-mx3mcjlr-trnvwa (gain raised). Build each fixture from the session's own voice-log events and show it failing before the fix. Both leaks happen at either gain; the fix must hold at both.

1. **Words held during her playback are released as his turn after it ends.**
   - 9nm2ox, apple-u11 "model model use" (her apple-r7 had just said "…a model to use…"). apple-u10 was suppressed at seq 246 (echo) and seq 250 (playback-turn); her last segment ended at seq 251; the close timer fired at seq 256 on the quiet-input fallback and closed an 18-character turn with no new result since playback. The final at seq 261 began inside her playback (audioStartMs 120540) and was absorbed into that turn.
   - trnvwa: "sc longer red and orange wave I want to bake bread this weekend…" (partialChars 0, finalChars 97): her tail is on the front of his sentence. Also "No I don't say those are for baking. stick to the edible ones from red".
   - Name where text recognised during playback survives the end of playback without a confirmed interruption, and end it there. His real next sentence must start clean.
2. **Her last words, recognised just after the logged end of playback.**
   - 9nm2ox, apple-u9 "favorite mind?": her apple-r6 ended "…a favorite brand in mind?" at seq 224; the result at seq 232 has audioStartMs 108120, about 60 ms after that logged end, so A5's rule passed it.
   - The logged end of a segment is not the end of the sound. Measure the real offset (output latency, the tail in the room, the recogniser's ranges) from the voice log across both sessions and put the number in GATE_A6.md. Then the rule uses the measured end.
   - The text comparison runs only while turnDuringPlayback is true (BargeIn.swift:722; interruptionDecision returns playback-inactive first, VoiceModule.swift:66) and matches whole words only. A turn that opens inside the measured tail and matches the end of what she just said is hers. Compare against her spoken text; no phrase lists.
3. **One rule, not three.** A5's rule, and items 1 and 2, are one question: "did this audio come from her?" Write it once, in one place, with its inputs (audio range, measured playback window, her spoken text, confirmed interruption). Remove what it replaces (rule 19). If it takes a third patch to one function, stop and write the question in RESUME.md.
4. **A turn that is not his takes no action and costs no call.** In these sessions a 3-character echo ("omm") ran the rules-only "what's waiting" action, "flowers." re-ran the previous web lookup, and each echo turn spent a private-cloud call. After item 3 none of these may reach the router. Count them in turn-1 as echoTurnsRouted.
5. **His level against the gate: a setting, not code [T]:** "we made almost all of those settings user facing so we wouldn't require a new build to tweak and adjust the voice/audio."
   - His saved "Lowest threshold" was 6, the default before v6.8.8.2 lowered it to 2 (saved 2026-10). currentThreshold() (BargeIn.swift:412-415) therefore sat at 6 while his voice read 5.9 at his original gain, so he could not talk over her: 0 interruptions and sentence 6 not found in the gain-back run, 2 interruptions at the raised gain. The planner asked him to set it to 2 in TIA Tuning and re-run; if he ran it, he adds the result under this kickoff when he pastes it.
   - No code change to the gate. Do not change his saved tunables or the defaults.
   - Report only, in GATE_A6.md: whether voice processing is cancelling her voice on this route (requested input the Blue USB microphone; voice-processing bound to BuiltInSpeakerDevice; silentOutputWhileInputMoves 8; echo level 1.8, echo floor 2.6 thousandths).
   - Useful for item 3: both echo turns closed on the quiet-input fallback (turnVoicedBuffers == 0): no live voice was measured during them.
6. **Recognition errors: nothing to build.** "likes" for "legs", "what this guy" for "why the sky", "went" for "want", at both gains. The planner checked Apple's documentation: SpeechTranscriber takes no contextual strings; DictationTranscriber does (AnalysisContext.contextualStrings) and also a custom language model; both add vocabulary and neither adapts to a speaker's accent. These errors are common words, so neither would fix them. Constraint [T]: no paid Apple Developer Program; work with what the Mac already has. A trial of another on-device recogniser is a .5 candidate. In this gate: record in the voice log the level of the audio handed to the recogniser per turn (a number, no audio), so the trial has a baseline.
7. **She still offers Qwen.** apple-r8, on a private-cloud session: "…or pick Qwen or the on-device model?" Find what tells her Qwen is a choice when the deep seat is the private cloud, and make it true to the session. Extend A5's test to her own prompt's facts.
8. **A reminder rode on an answer.** apple-r1: "Boss, you set this reminder: 'Stretch your legs.' Sounds like a solid plan…" then "Mount Elbrus." The probe counted it as a host line on a fragment; sentence 1 was whole. Fix the probe's count. Say in GATE_A6.md whether a due reminder is meant to be spoken in front of an unrelated answer; do not change it without Ty.
9. **The Mini pill cannot be collapsed [T]:** "there doesn't seem to be a way to minimize the expanded transcript down to its normal." Give it the same control that expands it.
10. **Carried from session 2:** mark evals-package-build "not applicable on the VM" instead of not-run; take adm-zip 0.6.1 and katex 0.19.1 if they are not already in; the bounded read of a red CI job's log tail.

## Gate D

As PLAN.md has it (D1 integrationGaps and the grandfather list; D2 "Integrate with the Hub"). Two additions from Checkpoint 2:

- The draft's crew sentence said "Claude leads, GPT builds, Gemini checks" while the started code job seated a Lead and an Implementer and showed "No checks yet". For a "LocAI's code" job the sentence must say who checks (the CI Mac, and the reviewing seat if one is seated). Name which of the two was wrong.
- The base line did not state the left-out counts on a clean folder, and two conversation lines share the heading "Repository copy staged" (the second is about the pull request's target). Give the second its own heading; state the counts when they are zero.

## Gate D3: the one box shows its crew [T]

"Can we tint the start button to the provider accent color based on the selected planner? … I should be able to make crew selections here before starting a job … the crew defaults should be shown at this new job draft page. The crew text on the job card would also change to reflect that."

Today the draft shows one sentence ("Claude leads, GPT builds, Gemini checks. You can change the crew when the plan arrives"), and the crew can be changed only after paying for a plan, or in "Set it up by hand".

- The draft shows the default crew: each seat with its provider and model, changeable in place before Start, so the plan is made by the Lead he chose.
- "Set it up by hand" stays exactly as it is: the full draft cockpit.
- Changing a seat uses the model chooser the Team editor already has (HubSayIt.tsx:137 opens it after a plan). Do not build a second chooser.
- Start takes the Lead's provider accent from the existing --provider-accent / --provider-tint tokens. The estimate on the button follows the chosen crew.
- The job card's crew text comes from the same crew (crewLine).
- The same crew display serves the "Integrate with the Hub" start from Gate D2.
- If the session is short on context, this gate moves to .5 whole; say so in RESUME.md. Do not build half of it.

Push. Stop for Checkpoint 3. Write Ty's steps at the top of GATE_D.md: the turn-1 re-run at his original gain; the one-time token step (add Actions: Read-only to "LocAI publisher"; nothing is removed); start the CI VM; the live Gemini 4 Neon job from the New models card, with its limit ($2 a job, $6 for the build) and what each of the two dialogs will say.

## Gate Z

As PLAN.md has it, after Ty's Checkpoint 3 results. CLOSEOUT.md carries a numbered list of what only Ty can verify; the planner relays it to him.

## Carried to .5 (do not build)

Smart Turn re-run at normal gain; a recogniser trial; several models in one job; TIA noticing and launching; generative models' contract; retiring selfbuild-locai, repair-ticket-backlog and the batch ending; lag; the Antigravity lane; one source for the registries; discovery for Alibaba, DeepSeek and Z.ai; #63.

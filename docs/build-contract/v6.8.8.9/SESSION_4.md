Repeat this line first, then begin: "v6.8.8.9 session 4: the replay and documents faults from Ty's run fixed first, then Gemma gets a seat beside Qwen, the Deep brain selector in two rows, her hands in Notes by cause. One push per gate with its tests. Swift changes in Gate H only. No model download, no private-cloud or paid call from here, nobody on Ty's Mac."
v6.8.8.9 SESSION 4: a second local model, and her hands in Notes
START

* Continue on `claude/gifted-bardeen-lzshfb` from its tip (`e925dc89` or later; run 49424990570 is green on `8f3932f4`).
* Read: `AGENTS.md`, `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.9/GATE_S3.md`, `PLAN.md`.
* Save this message as `docs/build-contract/v6.8.8.9/SESSION_4.md`, unchanged.
* Gates are in priority order: 0, D, G with S, A, H. If your context reaches 65% before Gate H, H opens session 5.

WHAT TY'S RUN SHOWED (12-14 evening, on `e925dc89`)

* The Conversation replay stopped after 5 of 30. `replay`: `RUN_FAILED`, `runDone` 5, not stopped by him, 57 s. All of conversation a ran; the first sentence of conversation b was never taken.
* Speed. Later turns: cached median 2,976, prompt reading 1,450 ms (the bar was 1,500). The one first turn measured: warm read "pending", nothing cached, 10,383 ms. It came right after the probe had restarted her.
* Wordings (30 sentences each): W0 26, W1 27, W2 27. Sampling under W1: temperature 0.6 scored 24 and 24 (the two runs identical), 0.3 scored 26, 0 scored 27.
* `documents-1`: Word 3 of 4, deck 4 of 4, sheet 3 of 4; one wrong part each in Word and sheet; about 1.8 s a request.
* A document by hand ("Make the 2nd bullet point of the attached document shorter."): she called `document` edit, correctly. The write was refused (`DOCUMENTS_WRITE_OFF`: he had not approved a folder). She then said "I'll make that second bullet point shorter... Let me shorten it. [W1]". Nothing told him it had failed or what to turn on. Her first sound came 25 s after he stopped; 11 s of that sat between her call and the refusal.
* Memory: 2.6 to 2.8 GB available with Qwen loaded, pressure not normal.

HOW THE SESSION RUNS (house rules 17 to 20, as written)
Session 3 made 13 pushes; each cancelled the check before it, and the one that finished ran 21 minutes and was red on six files.

* One push per gate: its code and its tests together (rule 20). A Sonnet sub-agent writes the gate's tests while you write its code; the push waits for both and for the push check.
* Gate 0 changes the check so a running run finishes and only the newest push waits behind it. After that, do not push again until you have read the last run.
* The tests named in each gate are the tests. Add another only for a fault you find. A test that pins a list LocAI holds and breaks is rewritten to read the list.
* No whole-manifest run in this session. The CI Mac is the lane (rule 20).
* Ready means: the run on the last code commit is green, and `RESUME.md`'s first line says "Ready: run <number> green on <commit>".
* At 65% of your context, stop at the gate you are on and write "Continue here". A question for Ty never stops you.
* Made-up data only. No word or phrase lists to read what he means.
* The private cloud's and the paid brain's requests stay byte for byte what they are now.

GATE 0: the check stops cancelling itself; the replay that stops; her temperature (push)

* 0.1 `.github/workflows/sandbox-ci.yml:27`: `cancel-in-progress: false`, so a running run finishes and GitHub keeps only the newest waiting push. Check that the lane's base (the branch's last green run) and its "failed last time" list still read correctly when a run was skipped while waiting, and say so in `GATE_S4.md`.
* 0.2 The replay that stops at the second conversation. `src/utils/tai/telemetry/speedScript.ts:128` ends a run as failed when the host does not take a sentence; the 6th sentence is the first after `endConversation` (`:100-106`). Session 3 changed two things on that path: the silent run, and Qwen staying loaded with a kept start between conversations. Reproduce it with the stand-in (a silent run of two conversations with the local seat's tools on), name the cause, fix it there. The run's reason goes into the `replay` receipt as a code, so a failed run names why.
* 0.3 Temperature. The local seat's default becomes 0.3 (26 against 24 and 24 at 0.6). A value Ty set himself is left alone. Say in `RESUME.md` that 0 scored 27 and gives the same words every time, so he can choose it on his slider.
* Tests: the two-conversation silent replay finishes. A failed run's receipt carries its reason code.

GATE D: documents, the faults of his first try (push)
Cause: `src/utils/tai/turn/deepTools.ts:140` (`tell`) hands every document result, a failure included, back to the brain and uses LocAI's own line only when she says nothing (`:156-157`). So a refused write became "Let me shorten it."

* D1 A document result is LocAI's to say. When an operation fails, LocAI's line is the whole reply and the brain is not asked again. When it succeeds, LocAI's line and the card are the reply; she may add one sentence. No reply about a document claims what the result does not show.
* D2 Writing switched off is asked for, once, at the moment. On `DOCUMENTS_WRITE_OFF` the reply says what is needed in one line and shows a card that approves a folder for documents (the attached file's save folder, or the Shelf file's own folder). On his yes the same edit runs without his asking again. On no, nothing is written. The switch in Abilities stays as it is.
* D3 The worker is ready before she needs it. It starts when a document comes into play (attached, matched on the Shelf, or an open draft), not on her first call. Its start time is in the turn's record.
* D4 No web label on a document turn. "[W1]" ended her reply; find where the label came from and keep source labels to web passages.
* D5 She is seen working. While a document operation runs, her working visual shows with a caption ("Reading <name>", "Writing the copy"), through the mechanism her other work uses (`beginWork` and `endWork`, `src/utils/tai/hands/events.ts:100-106`). No new visual.
* Tests (four, at the engine's seam): a failed edit ends the turn with LocAI's line and one brain call. Write off shows the card, and yes applies the same edit. A document in play starts the worker before any call. A document reply carries no web label.

GATE G: any local model can take the seat, and Gemma is the second (push)
Cause: the service starts the profile an environment value names, else the default (`scripts/locai-qwen-service.mjs:51`), so his choice in the app cannot pick a model. The seat's setting holds one local value, `qwen` (`src/utils/tai/brains/deepSeat.ts:69`). Ty, 12-14: "by the end of .9, the deep brain should be interchangeable for any onboard model to take the seat." Gemma is downloaded at `~/locai-models/gemma-4-e4b-it-4bit`.

* G1 A second profile in `scripts/local-models.json`, key `gemma4-e4b`, id `mlx-community/gemma-4-e4b-it-4bit`, label "Gemma 4 E4B", his folder above, the same Python and runtime as Qwen's profile, `toolParser` empty. Its `config` values, read from his Mac on 12-14: `model_type` `gemma4`, `text_config.num_hidden_layers` 42, `text_config.hidden_size` 2560, `quantization.bits` 4, `quantization.group_size` 64. Context, output limit and memory needed come from the model's own config where it states them; what it does not state is measured in G5 and left empty until then.
* G2 His choice picks the profile. The Deep brain setting names a local profile by its key. Choosing another local model stops the worker and starts it with that profile; one local model is loaded at a time. His stored `qwen` reads as `qwen3.5-4b`.
* G3 Everything the local seat has is the profile's, not Qwen's: the tools switch, the W1 wording, the kept stable start, the warm reads, the replay seat and its run line, the use table's row, the check-up's local subject, the turn record's model. List in `GATE_S4.md` every place that still says Qwen by name and what each became. A stored turn that says `qwen` still reads.
* G4 What Gemma may not support is found at load, never assumed: the tool parser, the prefix cache and its abort, thinking off, a picture. Each is probed as Qwen's are (`probe_features`), and a missing one is said in one line where he chooses the model.
* G5 The measure. `replay-qwen` becomes the local seat's step and runs for the profile in the seat (keep the step's name so old receipts still read; its title says which model). `--model <key>` runs it for another installed profile: it loads that model, measures, and leaves the seat as it found it. Same numbers as today, with the model's key.
* Tests (three): a second made-up profile takes the seat with no code edit and the request body differs only by what the profile says. Switching the choice stops one worker and starts the other. A profile whose parser is missing refuses a tools request with `tools-unsupported` and the selector says so.

GATE S: the Deep brain selector in two rows, and each brain's tint (push with Gate G)
Cause: "On this Mac: Qwen 3.5 4B" is cut off in the settings side rail (`src/utils/tai/brains/deepSeat.ts:89`, `src/components/TaiModelSettings.tsx`). Ty's design, 12-14: two rows.

* S1 Row one, "Apple's cloud": Private cloud, Cloud Pro. Row two, "On this Mac": one choice per installed profile, by its label. A profile whose folder is missing is not shown. No label is cut off at the side rail's width.
* S2 The tools switch sits under row two and applies to the local model chosen.
* S3 A tint per local model, named in its profile. Qwen keeps its purple. Gemma takes a new one that is none of the existing six accents (`src/utils/tai/brainAccent.ts:15`); put the two candidates you tried in `GATE_S4.md` as a screenshot for Ty.
* Test (one, mounted): two installed profiles show two choices on row two, uncut at the rail's width, and choosing one changes the accent.

GATE A: her first turn after she loads (push)
Cause: session 3 keeps the stable start once she is loaded, but the one first turn measured still found the warm read "pending" and read 10,383 ms from nothing. A turn that arrives during the read cancels it and starts over.

* A1 The stable start is read as soon as the worker is ready with the tools switch on, before any conversation starts.
* A2 A turn that arrives while that read is running does not start over: it continues from what has been read. Say in `GATE_S4.md` how (the checkpoints already made, or waiting for the read to finish), with the worst case in ms.
* Test (one): a turn sent mid-read is answered with cached prompt tokens above zero.

GATE H: her hands in Notes, by cause (Swift; push)
Cause, as far as his run shows: on 12-14 "Type milk and eggs in notes." with a note open and nothing clicked was refused with "offers no text insertion she can use" (`scripts/tai-native/Senses/HandsFront.swift:488`, the default line). She is meant to place the cursor herself when the window has exactly one place to type (`HandsExecutor.swift:120-132`, `handsTypingPlaces` `HandsFront.swift:283`). The refusal records nothing (`HandsExecutor.swift:321` sends no details on `acquire`), so which step failed is not known: the walk (1,500 elements or 1.5 s, `HandsFront.swift:288`) finding no place, or the cursor not placing. The Mac was under memory pressure.

* H1 Record first. A typing or pressing refusal carries its reason code and numbers: the readiness code, the focused element's role, places found, elements visited, the walk's ms, whether it was cut short. Codes and counts only. They reach the turn's record (`route.macCommand`) and the conversation export.
* H2 The probe names the case. `hands-front` gains a practice window like Notes: a list beside one text area, focus on the list. She must type into the text area. If it fails in the practice window, fix it at the cause. If it passes there, change nothing more and let H1's numbers from his Mac name the cause.
* H3 A walk cut short by time says so in her line ("I ran out of time looking for where to type in Notes"), not "offers no text insertion".
* Announce it: the top of `RESUME.md` says LocAI Senses was rebuilt and macOS may ask Ty to allow it again, with the exact clicks.
* Tests: the stand-in Senses returns the new details (rule 22: it reads the same list of codes). The Swift tests the CI Mac runs.

PAUSE: one stop for Ty
`RESUME.md` in plain words with exact clicks; every step states minutes, private-cloud calls and dollars. About 25 minutes, 0 private-cloud calls, $0. Say the real minutes.

1. Pull, restart, allow LocAI Senses if macOS asks.
2. The local seat's probe for Gemma (`--model gemma4-e4b`): her parser, right of 18 and of 30 under W1, speed, memory.
3. Deep brain on Gemma, tools on: the Conversation replay, silent, W1. Export. Then the `replay` read-back.
4. "Type milk and eggs in notes." with a note open and nothing clicked, once with Gemma and once with Qwen. Export the conversation.
5. A screenshot of the two-row selector with each model chosen.
6. Documents by hand, starting with writing off: attach a resume with "+", ask for one bullet shortened, say yes on the card, open the copy. Then one deck and one sheet. Export the conversation.

AFTER THE PAUSE, by the numbers

* The local model with the higher replay score under W1 becomes the default local profile; a tie keeps Qwen. Its tools go on by default only at 27 of 30 or better with no action he did not ask for and no false claim.

NOT IN THIS SESSION

* The on-device reader's tools, wording and yes or no (session 5). The settings layout, the use pane, Today and Activity (session 6).
* Provider computer use, realtime tools (v6.8.8.10). Training. A third model. LocAI Voice. The version, the grid, the merge.

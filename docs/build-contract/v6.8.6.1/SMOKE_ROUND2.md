# v6.8.6.1 owner smoke, round 1 findings → round 2 fixes (2026-10-30)

Evidence: owner smoke JSON (checks 3, 4, 7 Pass; 1, 2, 10 Fail; 5, 6 Unknown; 8, 9, 11 not run, with owner answers only and no
diagnostics), voice session transcript `tai-mvvj466e-c44a4e` (commit 060924d), the minutes file "Gate S launch review",
and the owner's notes. Voice Studio Preview now speaks on the owner's Mac (060924d).

| # | Finding (owner) | Cause (evidence) | Fix |
|---|---|---|---|
| 3 | "TAI, take minutes" got a conversational reply every time | Transcript: Apple wrote `Thai take minutes.  All right,` and `… All right, Todd, take minutes.` The matcher accepted only a literal "TAI" and only a whole-turn command. | `scribeIntent.ts`: every sentence of a turn is tried; TAI's recognized spellings (`thai/tie/ty/tye/tay/todd`) and lead filler ("all right", "okay") are allowed in front of a full command. Negatives still hold ("Thai food is great", "Do you take minutes?", "Todd took minutes last week"). |
| 3 | (same, for the stop) | `Scribe.swift` required a comma after a one-word name and a control phrase at the start of an utterance. | The stop/cancel/status phrases accept TAI's spellings without a comma, leading filler, and a phrase that ends a longer utterance (words before it stay transcript). "Ty"/"Todd" stay people's names for the stop. The fixture twin mirrors it. Real Swift compiled and run (scribe-sim S3b). |
| 2 | Minutes file was a skeleton with no record of what was said | Minutes provenance: 1 rolling note in a 3-min meeting at a 1-min interval; Apple's note was "Launch event meeting"; "Qwen was not available for the final pass" (reason discarded). Rolling intervals ran on the recognizer's audio clock only. | (a) intervals also close on the wall clock; (b) the final-pass failure reason is kept in provenance and in check 2's facts (`finalFailure`); (c) when no model writes the minutes, empty sections take the transcript's own sentences (decisions, "X will …" actions, open questions), grounding still deciding owners/dates, and the minutes say so. Regression test reproduces the owner's run. **Why Qwen's final pass failed on the Mac is not yet known**: the next run's check 2 shows the reason. |
| 2 | Minutes belong in a pill, not the conversation block | — | The conversation shows one pill per meeting; it opens the minutes window, which holds the full card (Copy, Apple Notes, Export, project). |
| 4 | Scribing visual froze | `TaiCompanion` forced the core into reduced-motion rendering while scribing, and nothing fed it speech activity. | Scribing keeps the 12 fps cap but stays animated; each line LocAI Voice hears (≤ 2/s) is one soft pulse on the core and horizon. |
| 5 | Deliberating still triggers incorrectly | Not determinable from the exports: blue "deliberating" is only set while a cloud lane runs; the scene's cluster flicker also fires on every `deciding/responding` turn. | Diagnostic only: check 10 now attaches a log of visual-state changes and scene "deliberate" reactions with their cause (state and lane names, no words). |
| 6 | Smoke panel too slow and unclear (8, 9, 11) | Answers were recorded without diagnostics. | Rows say what to do in one line. Answering a row also records its diagnostics. Check 2 records itself when the minutes are written. 6 is a 4-minute self-running test. 8 is one click. 9 designs, saves and replays a voice in one click. 11 ends everything and judges itself. |

Also fixed: `tai-companion` containment (pre-existing on this branch): `VoicePill` read TTS prefs inside `components/tai`.
The host now passes the Qwen-only voice choice as a prop.

Known, unchanged: `live-session/v686-closeout` and `v686-owner-shortcuts` fail identically at HEAD (they expect no smoke
panel). Gate H's panel removal applies to them.

Not claimed: real Mac recognition, minutes quality from Qwen, visuals, or heat. These are cloud fixture and simulation
results only.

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

## Round 2 results → round 3 fixes (2026-10-30, owner smoke at 6ee1cd5)

Owner results: 2 Pass (minutes with decisions, actions and questions), 8 Pass, 11 Pass, 6 Fail (auto, see below),
9 inconclusive ("both female, different cadence, maybe"). Minutes file and smoke JSON attached by the owner.

| Finding | Cause (evidence) | Fix |
|---|---|---|
| Final Qwen pass failed: `Qwen refused the request (HTTP 422)` | The minutes asked for 1,600 output tokens; `locai-qwen-worker.py` allows at most 768 (`MAX_OUTPUT_TOKENS`) and refuses anything larger with 422. | `QWEN_FINAL_MAX_TOKENS = 768`, with a test that reads the worker's limit. A refusal now carries the worker's own message. |
| Dana's item "Unassigned", Morgan's and the "I will" items missing | Without Qwen, the action items came from Apple's notes (no owners, incomplete). The Apple Cloud polish could also drop or unassign items. | Without Qwen, action items said in so many words come from the transcript (Dana/Friday, Morgan/Tuesday, Unassigned). The polish may reword, never add, drop or re-own an item. |
| "Ty, that's a wrap." became an open question and didn't stop scribing | Apple writes TAI as "Ty" for the owner; round 2 excluded "Ty" from the stop phrase. | "Ty" accepted in front of a full control phrase (Swift + fixture; scribe-sim S3b-4); control phrases are never minutes. |
| Scribing visual chunky and laggy | The 12 fps scribing cap (horizon and core). | Removed. Scribing draws at the resting cadence, honoring the owner's rest-fps choice; no frame cap on the core. |
| Need a full transcript link | — | The minutes card has **Full transcript** (while retained): the whole transcript with times, Copy and Export transcript .md. It stays in TAI's storage under the retention setting, never in the project. |
| Power test created minutes | Its capture ended early (~65 s in the samples) through a normal stop, which writes minutes; the panel's cancel came later. | The power test starts a discard-only capture: however it ends, nothing is kept and the session returns to idle. The panel reports `scribingEndedEarlyAtSec`. Check 6 is no longer auto-failed on draw rate. |
| Redundant minutes pill in composer and conversation | The composer strip stayed after capture ("Minutes ready · Open"). | Composer strip only while capturing. The conversation shows a TRANSCRIBING row with a pulsing indicator, then "Writing the minutes…", then the one minutes pill. Errors and discards are shown in that row with Dismiss. |
| Check 9 inconclusive | Owner judgement (designed voice vs Base clone of it). | Instructions now say what Pass means: the same person, cadence may differ. No code change. |

## Round 3 results (2026-10-30, owner smoke at 2fe8dc7) → owner accepted; Gate H authorized

Owner: "Other than that this tested out fine." Minutes `Minutes – Gate S launch review – 2026-10-30_2.md` were written by Apple
notes, Qwen's final pass and Apple Cloud polish. Dana/Friday, Morgan/Tuesday and the unassigned item were grounded; no
control phrases appeared. Two findings, fixed before Gate H:

| Finding | Cause | Fix |
|---|---|---|
| Full transcript "hidden in an out-of-sight popover" | The card reused the live preview pane, which is styled as the strip's anchored popover (`position: absolute; bottom: 100%`). | Inside the minutes window the pane is inline (`.taui-minutes-transcript .taui-scribe-pane { position: static }`). |
| Redundant minutes pill in the conversation | Not reproduced from the evidence. Records are unique per minutes id, so either one meeting's end was handled twice (two event paths) or two records shared a meeting. | `scribeStopped` is handled once per meeting, and the conversation shows one pill per meeting. Both are tested. |

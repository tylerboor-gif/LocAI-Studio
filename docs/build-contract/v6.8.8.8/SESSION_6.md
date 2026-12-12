LocAI v6.8.8.8, session 6 kickoff, version 1 of 12-11 20:33 ET: her commands on this Mac without the private cloud: the read's two faults found from its own answers, the gate hardened, and what she says she did made true. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/keen-faraday-rs7esi, tip c4e3e32f (session 5: Gates H, F, Z; code tip 4ca50c26 green). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.8/SESSION_5.md and GATE_S5.md, docs/PROBE_KIT.md, docs/LocAI_CODEMAP.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_6.md; your report is GATE_S6.md, one row per item, a missing row reads as not built. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

## Why this session exists

Ty (12-11): the next session finishes commands and "whatever is needed to support the AFM being able to execute them without hitting PCC". Today every command on the free path is one private-cloud call. He wants no more troubleshooting-only sessions: the diagnostics below are built first, he runs them while you keep building, and their answers are used in this same session.

## What Ty measured on c4e3e32f (12-11; receipt on issue #101 of 23:45 UTC, stage replay-1; conversation tai-mxjn52eq-inrjcp, Apple + Private Cloud)

The on-device read, 97 made-up sentences:

| candidate | commands right of 51 | false starts of 34 | pairs of 12 | acted / right / wrong | first question |
|---|---|---|---|---|---|
| plain | 12 | 34 (32 named open_app) | 2 | 96 / 14 / 82 | 730 ms |
| fewer | 22 | 30 (26 named open) | 4 | 91 / 26 / 65 | 725 ms |
| tools | 32 | 29 (open 14, shortcut 11) | 2 | 70 / 34 / 36 | 1,884 ms |
| gated | 28 | 9 (open 5, shortcut 2, media 1, timer 1) | 1 | 45 / 29 / 16 | 442 ms |

Facts in those numbers:
- On 0a94d4ad the same morning plain had 7 false starts and fewer 11. Session 5 made both answer the first choice after none to nearly everything (media kind right 0 of 12 in both). Changed between the two runs: the first question's wording and length (commandRead.ts PLAIN, KIND_WORDS, FEWER_WORDS, the `then` description, F1, F2, F5a, F5b) and the prewarmed session (97 of 97 first questions). The yes-or-no question has the new wording and the prewarm and did not collapse.
- Read in code by the planner, so do not chase it: a prewarmed decision session is not reused. `takeWarm` removes it and `putWarm` makes a new one (AppleModelModule.swift:242-255, :536, :552). A required enum field is decoded as before F3 (:176-179). `decide` does not cut a field's description.
- Through the `open` tool an app never becomes a command: tools has the tool right 6 of 6 and acted 0; gated 4 of 6 and acted 0. `fewer` asks the same open question through `decide` and reads apps 6 of 6. `openReading` and `readingOf` read right on paper (commandRead.ts), so the arguments Apple's tool call returns for an app are not what `decide` returns. Not known what they are: the receipt holds counts only.
- gated: the yes or no costs 442 ms; Apple's required mode ran on his SDK (60 sessions). Of what it acted on, with no wrong action: shortcut 5 of 5, browser 8 of 8, calendar event 3 of 3. Timer 7 of 9, reminder 2 of 3, media 3 of 7. Pairs 1 of 12.

His conversation on the private cloud (7 turns, all the private cloud's, tools through on_this_mac). Gate H holds in the app: the receipts' history carries calls 0, 1, 2, 3, 4, 4, 5. Faults:
1. He asked for the same named play twice. The second time no tool was called (answeredBy the deep brain, no deepTool, no macCommand) and she said the first turn's "Playing … in Music." line word for word. Nothing ran. capabilities/actionTruth.ts did not see it: its claim check reads set forms of words (actionState.ts:45 CLAIM), and that line is not one.
2. The first named play is recorded done with "Playing …" and nothing played (the track is not authorised on this Mac). Senses/MediaModule.swift plays item 1 and returns its name without reading Music's state.
3. A browser he named and a search in it, said as one sentence, came back as two calls (open_app the browser, then browser search), and the search words kept the engine's name he used as his verb; engine null. Session 5's H6 wording did not hold on the private cloud.

## How the session runs

- Gates D, T, PAUSE 1, G, PAUSE 2, then stop. Gate L is Ty's ruling after pause 2.
- Pushes [Ty 12-11]: push every gate as soon as it is whole, so nothing is lost if the session dies. A gate's push carries [skip ci] unless this kickoff says it runs CI. CI runs twice: on the push before each pause (Ty pulls only a green tip). The CI Mac's lane plans from the branch's last green run, so skipped commits are covered. House rule 20's "one code push per gate" and "done is the green run" gain this, written by you in this session: "done" for a gate is its push; the session's green runs are the ones before each pause and at its end. A red run is read once and fixed; while a run is going, keep building and hold your next push until it ends (a push cancels it).
- Documents go with their gate's push.
- No item may be left out, thinned or carried by you. If you cannot finish one, stop there, push what is whole, and say so.
- Rule 19: removed code takes its tests. Rule 21: no bolted-on patches. Rule 22: a stand-in obeys the real gate; what a model is sent is proven at the engine's seam.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only. Nobody but the CI VM is on Ty's Mac.
- No word or phrase lists to read what Ty means. No baked replies. No sentence from the samples, the replay or his conversations in any text a model reads.
- Ty is not a programmer. Plain words; each step names the page, the tab, the control and the line on screen that proves it. Each pause says its minutes and its private-cloud calls first.

## GATE D: the read's answers, kept, so a cause is read and not guessed (push, runs CI, then PAUSE 1)

- D1. The command probe writes, for every made-up sentence and candidate, what was asked and what came back: the sentence's id, the first question's values, each kind question's values, each tool call's name and arguments as Apple returned them (before any reading), the reading, the command or why there was none, and the times. One local file per run under .locai/probe/, named in the terminal with its path. The samples are made up, so this holds nothing of his. The receipt stays numbers, and gains per candidate the ids it false-started on and the ids it missed, as bitmasks like the replay's.
- D2. The collapse, measured apart, as probe-only arrangements of plain's first question (never offered to the app): today's text with the prewarm; today's text with no prewarm; the text of 0a94d4ad with the prewarm; today's text with `none` described first and the kinds after. On the 34 sentences that must not act and the 51 commands, first question only. Report false starts and kind right for each.
- D3. The `open` tool's app: from D1's file the cause will be plain on his Mac. Until then, add what the stand-in can prove: a test that every shape the tools route can return for an app (the field left empty, the name in another field, `which` absent) is recorded in D1's file as its own reason, never a bare null.
- D4. Pairs: per candidate, how many calls or kinds came back for each two-command sentence (0, 1, 2, more), so "the second was never asked for" is told from "it was asked for and not read". For gated, whether the second call arrived in the required session's first batch.
- D5. One command for Ty, on device only, at most 15 minutes, no private-cloud call.

## GATE T: what she says she did is true (build while Ty runs pause 1; push with [skip ci])

- T1. Cause first, at the request: follow the second identical request of fault 1 to the body the private cloud was sent, and say why a model that sees his sentence, her call, its result and her line answers the same sentence with the line alone. Then fix at that cause. Whatever the fix, hold this: a reply from a deep brain that is one of LocAI's own deed lines from this conversation (known from the turns' records, `macCommand.steps[].line`, never from its words) on a turn where nothing ran is not said as done. Prove it at the engine seam for the private cloud's short list and for Claude, with the fault put back failing.
- T2. A named play says what Music did. After `play`, read the player's state and the current track; "Playing …" only when it is playing that. When it is not, the result says so (found and did not start) and her line says that, with what he can do if Music gave a reason. The same for `control` play. The stand-in follows (rule 22).
- T3. One browser command, made by LocAI from what the model sent: when a turn's calls are opening an app that is one of his browsers (`mac/browsers.ts`) and a page or search with no other browser named, they are one browser command in that browser. When a search's words begin with the name of a search engine LocAI can search with and no engine was given, that name is the engine and leaves the words. Both in the one place that reads a deep brain's Mac calls (`turn/deepTools.ts`) and the one that reads the on-device read's, so every brain gets it. Proven with the two shapes from fault 3.
- T4. The stored red box: a failed check-up recorded before Z1 whose only failures are "no result" steps is shown as Z1 shows a new one (not run, with its cause), not as a red failure. Ty should not have to press Dismiss to be rid of a fault that is fixed.

## PAUSE 1: Ty's steps (write in RESUME; about 15 minutes; no private-cloud call; nothing to pay)

1. Get the code and restart (LocAI Senses rebuilds only if Gate D touched Swift; say which).
2. The probe's one command, and "Post it?".
3. Attach the file it names to the builder session and to the planner.

You keep building Gate T while he runs it.

## GATE G: the gate hardened, from pause 1's answers (push, runs CI, then PAUSE 2)

- G1. The collapse: fix plain's and fewer's first question at the cause D2 names, or remove the candidate whose shape D2 shows cannot hold (rule 19). Say which and why from the numbers.
- G2. The `open` tool: fix at the cause D1's file shows. If Apple's tool call cannot carry the open question's fields as `decide` does, opening an app and opening a page or search become two tools in the tools session (six, within Apple's limit), and say so.
- G3. A second opinion before acting. gated acts only when two differently framed yes-or-no questions agree, asked at the same moment on their own prewarmed sessions: the one it has (is he asking her, now, to do one of these), and one framed from the other side (is this only talk about one of these, a question about how it works, or something for her to answer). No sentence of the samples in either. A disagreement is a no: the turn goes on to the deep brain as today. Measured as a fifth candidate, `agreed`, beside gated, so the cost in commands acted on is seen.
- G4. LocAI checks what was named before it acts, for every candidate and for the live path, in `commandOfReading`'s one place: an app is one LocAI Senses finds on this Mac (`apps.find`); "time left" and "cancel" need a timer that is running; a shortcut is one of his (already); a page or search has an address, or names a browser or an engine. What fails the check is not a command: the turn goes on with `tried`. The probe is given a made-up list of installed apps and a made-up running-timer state per sentence, as it is given shortcuts and browsers.
- G5. The pairs: fix at the cause D4 shows.
- G6. Live behind his trial switch, ready for his ruling: his switch (TIA › Check-up, "Your Mac commands, read on this Mac first: try it") reads with the candidate and the kinds this session's last measurement leaves with no wrong action and no false start naming them; every other sentence goes on to the deep brain. A constant names the kinds (empty until measured on his Mac); nothing is live without the switch. The turn's record says the read ran, what it named, and that no deep brain was asked.
- G7. The bar, Ty's to change at pause 2, built as: a kind may go live when, in one run, no false start named it, it had no wrong action, and the first questions together add under 500 ms to a turn that is not a command. The receipt names the kinds that pass, per candidate.

## PAUSE 2: Ty's steps (write in RESUME; about 25 minutes; at most 6 private-cloud calls)

1. Get the code and restart.
2. The probe's one command (about 15 minutes, on device), and "Post it?". Attach its file.
3. With the trial switch on, on Apple + Private Cloud, Start fresh: a 30-second timer; how long is left; cancel it; open an app; a browser he names and a search in it, in one sentence; one of his shortcuts. Each should be done with no private-cloud call (his count on the chip should not move). Then the trial switch off: the same named play twice (T1, T2), and the one-sentence browser search (T3). Export.

Then stop. Gate L (which kinds are live without the switch) is ruled by Ty on those numbers.

Carried, not in this session, said so nobody thinks they were dropped: the teacher (Gates M, M2); her hands in apps; how she speaks and the close; the word rules for event and reminder adds and `triggers/nextConversation.ts`'s four patterns (they go with Gate L); Z4's 11 seconds on a named play (his export shows about 3.2 s from his last word to her line on the private cloud; closed unless it returns).

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

## Addendum to Gate D (from the planner, 12-11 20:55)

Add these rows; nothing in the kickoff is removed. They go in Gate D's push so PAUSE 1 measures with them.

- D6. Tool arguments keep each field's own optional mark. Cause (read at c4e3e32f): Senses/AppleModelModule.swift:84 appleToolSchema gives every tool argument isOptional: true, while appleSchema (:153, decide) takes the field's own; and router/commandRead.ts toolFields drops `optional` when it maps a question's fields to a tool's. So through a tool the model may leave out `which` and `target`, and openReading has nothing to read: the likeliest cause of the open tool's 0 of 6 apps (tools) and 0 of 4 (gated), and of the pairs that hold an app. Fix at the cause: a tool field carries `optional` (default: required) from commandRead.ts through the one list (scripts/tai-native/apple-tool-limits.mjs), AppleToolCalls.swift's AppleToolField and appleToolSchema, and the stand-in (rule 22). The deep brain's Apple read tools keep today's behaviour by marking their fields optional where they are today; say which you marked. D3 stays: D1's file still records the shape that came back.
- D7. Media is two tools and two readings, as session 5's F3 asked and did not build. A control (play, pause, next, previous, in an app) has no field for a name at all. A named play has what and what_is, both required. In the tools and gated candidates that is two tools (with D6 and G2, at most seven, within Apple's eight); in plain and fewer, two kinds of question after the first. No list of general words is added anywhere to clean a name.
- D2 gains two arms (probe only): plain's first question with the browser and look-up rule said once, short, in the instructions and not repeated in the field's description; and the yes or no (actQuestion) worded the same lean way. Report them beside the other four.

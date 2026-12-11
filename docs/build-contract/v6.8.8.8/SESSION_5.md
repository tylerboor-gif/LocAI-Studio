LocAI v6.8.8.8, session 5 kickoff, version 2 of 12-11 17:10: her commands proven at the request, and the on-device read given a fair test. Repeat this line as the first line of your first reply.

Version 2 replaces version 1 (15:20): the read is not removed in this session. A second review of the read's own text and samples found faults that held every candidate back; they are fixed and measured again before any ruling.

Fresh Opus builder with Sonnet sub-agents. Branch claude/keen-faraday-rs7esi, tip 0a94d4ad (session 4: Gates W, X, R; code tip 6409381f green). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.8/SESSION_4.md and GATE_S4.md, docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_5.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

## What Ty measured on 0a94d4ad (12-11; receipts on issue #101 of 19:02 and 19:04 UTC; conversation tai-mxjeh715-jfap1e, Apple + Paid Cloud, Claude Sonnet 5.5, the read off)

The on-device read, 97 made-up sentences (51 commands, 34 that must not act, 12 pairs):

| candidate | commands right | kind right | false starts of 34 | pairs of 12 | first question |
|---|---|---|---|---|---|
| plain | 20 | 22 | 7 | 4 | 620 ms |
| three | 4 | 5 | 0 | 5 | 397 ms |
| fewer | 31 | 33 | 11 | 3 | 612 ms |
| tools | 26 | 46 | 20 | 6 | 1,701 ms |

Facts in those numbers: the tools candidate, whose shortcut tool lists his shortcuts' names, read shortcuts 5 of 5; the three candidates whose first question does not name them read 0 or 1 of 5. Tools had the kind right on media 12 of 12 and the details right on 3.

The private cloud with history (`mac-history`): 8 of 8, nothing repeated. Its median time reads 1 ms, which is wrong.

His conversation on Claude: timer, time left, cancel, a named artist, pause: right. Faults:
1. Every request to Claude carried his messages only (receipts: history `messages` equals `userTurns`, `assistantTurns` 0, `historyChars` exactly the sum of his sentences: 27, 49, 66, 117, 123, 157, 175, 216). Nothing LocAI did reached Claude. On "Open Chrome and Google projectors." Claude called set_timer and a timer was set. Session 4's X1 is proven on `deepHistory.ts` and in the probe, not on a request the app sends.
2. "Open Google Chrome and Google Projectors." opened Chrome only. "Google projectors in that chrome window." searched for "Google projectors".
3. His first turn opened with "Reminder: Boss, you said: 'Stretch your legs.' …", a reminder he did not set.
Also: the named play took 11 s from his words to her line.

## How the session runs

- Gates H, F, Z, then a PAUSE for Ty. One code push per gate, code and tests together, after the pre-push list in RESUME ("Continue here"). A Sonnet agent watches each run; push the next gate only after the last run has finished.
- Documents go in the same push as their gate (GATE_S5 rows, RESUME). Do not hold documents for a CI result; the next push records the last run in one line.
- No item may be left out, thinned or carried by you. If you cannot finish one, stop there, push what is whole, and say so.
- Rule 19: removed code takes its tests. Rule 21: no bolted-on patches. Rule 22 gains a line in Gate H.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only: nothing from Ty's export goes into the repository. Nobody but the CI VM is on Ty's Mac.
- No word or phrase lists to read what Ty means. No baked replies. No sentence from the samples, the replay or his conversations in any text a model reads.
- Ty is not a programmer. Plain words; each step names the page, the tab, the control and the line on screen that proves it. His measurement may spend at most 10 private-cloud calls.

## GATE H: what LocAI did reaches the deep brain, proven at the request

- H1. Cause first. Follow a turn whose record is a Mac command run by the deep brain (`route.host` status and whole, `route.macCommand.steps`, `answeredBy` none) from the session's history to the body sent, for the paid model and for the private cloud, and find where it is lost. Report the cause in GATE_S5 before the fix.
- H2. Fix it at that cause: the request to Claude and to the private cloud carries each earlier deed as X1 wrote it, Gemini the plain line, and her own spoken answers as before.
- H3. Prove it at the boundary. A made-up conversation (timer set, time left, cancel, a named play, pause, then a new request) is driven through the app's real turn path (the hybrid brain, the responder, `paidGenerate`'s engine seam, the private cloud's fetch seam); the test asserts on the body each engine was handed. One test each for Claude, Gemini and the private cloud's short list. A self-test with the fault put back fails.
- H4. The turn receipt's history counts what was sent: his turns, her turns, calls and results.
- H5. docs/HOUSE_RULES.md, under rule 22: a claim about what a model is sent is proven on the request body at the engine's seam, never on the function that renders a part of it. Name this fault.
- H6. The full list's tools say which is which: opening an app is `open_app`; a web address or a search, in a browser he names or his own, is `open_in_browser`, and naming the browser does not make it two commands. The search words are what he wants found, never the engine's name or his verb. The same in `on_this_mac`'s browser line.
- H7. `on_this_mac` gains what the named thing is (artist, album, song, playlist, unsure), as `control_media` has.
- H8. `pccMacHistoryMedianMs` reports the real median. `mac-history` has two of its eight sentences replaced by a search in a named browser said as one sentence and an app that is not a browser (still 8 calls).

## GATE F: the read, without its handicaps, measured again (it stays off in the app)

Each item below was checked in the code at 0a94d4ad.
- F1. The first question names his approved shortcuts, as `turn/tools.ts`' shortcut tool does. Today it says only "do what one of his own shortcuts does" (`commandRead.ts:44`, `:75`), so a sentence that does what a shortcut does cannot be read as one.
- F2. The first question's "none" contradicts the samples: it says none is "a question about any of these" (`:46`), and three commands are questions (a polite "could you", and two askings of the time left). Reword by meaning: he is asking her to do it or tell him its state now, however he phrases it, against asking about it, mentioning it, or asking for anything else.
- F3. An absent value is absent. `decide`'s fields are all required (`AppleModelModule.swift` `appleSchema`; tool arguments are already optional, `:84`), so "nothing named" has to be written as some word, and `playWhat`, `timerLabel` and the browser's engine take any word as a name. Give `decide` optional fields (the field says so; `apple-decide-kinds.mjs`, the stand-ins and their tests follow, rule 22), and make what, what_is, label, amount and engine optional. Media becomes two readings: a control (play, pause, next, previous: no name) and a named play. In AppleModelModule.swift appleDecide, decode optional fields as optional (String?.self / Bool?.self) so omitted keys never throw. Also scrub literal sentinel words (none, null, n/a, empty, nothing) to null in playWhat, timerLabel, and browser.engine so optional tool/decide strings (including tools and gated's combined media tool) never treat "none" as a name.
- F4. A kind's question asks in the order he says it: the action and its target before the browser and the engine.
- F5. The samples agree with themselves and with her tools. "Open or launch a browser and search or visit X" is one browser command in singles and in pairs (p02 becomes a different two-command sentence). A request to look something up with no browser, page or engine named is `look_up`'s, so c40 moves to the sentences that must not act and a browser search that names a browser or an engine takes its place. Counts stay 51, 34 and 12. GATE_S5 lists each changed id.
- F6. The tools candidate: the answer cap fits two calls with their arguments (not 16 tokens); at most five tools (open: an app, a page or a search; media; timer; shortcut; add: an event or a reminder).
- F7. A new candidate, `gated`: the yes-or-no first (with F1 and F2), and only on yes a tools session with Apple's `toolCallingMode: .required` (macOS 27; LocAI Senses' `respond` takes the mode; end the session after its calls as Apple's guidance for the required mode says). The `three` candidate goes (rule 19); its gate lives on here. Reframe actQuestion away from 'on his Mac' to the concrete action list (open an app/page/search, control or play media, manage a timer, run one of his named shortcuts, or add an event/reminder) so it stops rejecting everyday commands like three did (5/51). Guard toolCallingMode: .required behind #if LOCAI_SDK_27 and exit via DynamicProfile switching .required → .disallowed after the first tool-call batch so 2-command pairs both run without looping.
- F8. The first question runs on a prewarmed session (Senses has `prewarm`); the receipt gives the first question's time with it. Hold a 1-deep prewarmed stateless LanguageModelSession per instruction hash (consume it on decide, then prewarm a fresh replacement in the background) so KV-prefix prewarming actually saves per-call latency without leaking prior turns.
- F9. The receipt adds, per candidate and per kind: acted (it named a command LocAI would run), acted right, acted wrong. A wrong action is counted with false starts as harm. Verify each candidate step stays at or under the 64-metric receipt cap (record acted and actedWrong per kind rather than all three, or drop static per-kind totals on sub-parts).
- F10. Four candidates: plain, fewer, tools, gated. One command for Ty, on device only, at most 12 minutes; if they cannot fit, say so and give two commands.
- Proposed bar, Ty's to change at the pause: no false start; no more than 1 wrong action in 20 acted; under 500 ms added to a turn that is not a command; and it must act on at least half of the 51. A kind goes live only if it had no wrong action in this run; every other sentence goes on to the deep brain as today.

## GATE Z: by cause

- Z1. The check-up's three private-cloud subjects end "swift test exited 1 with no result" (`scripts/tai-native/evals.mjs:281`). Reproduce on the CI Mac, fix the cause; until a subject can produce a result the check-up spends no private-cloud call on it and says so before it starts. The red box says what failed in words he can act on, or is not shown.
- Z2. A replay that withdraws a memory it kept withdraws that keep's own record too.
- Z3. Find where "Stretch your legs" came from and fix that cause: nothing a replay, a probe or a test creates may be due in his conversation. If one is in his store now, RESUME tells him where to see and remove it; you do not touch his store.
- Z4. Report only: where the 11 seconds of a named play went, from the turn's own timings.

## PAUSE: Ty's steps (write in RESUME; about 30 minutes; at most 10 private-cloud calls; a few cents)

1. Get the code and restart. LocAI Senses changed (F3, F7), so say that it rebuilds and what he sees.
2. The read, four ways (on this Mac only, no private-cloud call), with its command and "Post it?".
3. On Apple + Paid Cloud, Claude: Start fresh, then: a 30-second timer; how long is left; cancel it; play an artist from his library; pause; "open Chrome and google projectors"; "what did you just do for me?". Export.
4. On Apple + Private Cloud: Start fresh, then the same seven sentences (7 private-cloud calls, 1 more at the launcher's start). Export.

Then stop. Gate L (the read live for the kinds that earned it, or removed from the app with the probe kept) is ruled by Ty on those numbers.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

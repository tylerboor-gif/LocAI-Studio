LocAI v6.8.8.8, session 2 kickoff, version 1 of 12-09 19:00: test runs never teach her, and the private cloud on "deep brain first" with a short tool list.

Fresh Opus builder with Sonnet sub-agents. Branch claude/keen-faraday-rs7esi, tip b74b6436 (session 1: Gates B and D; CI green on 29cb97ff). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.8/PLAN.md, SESSION_1.md and GATE_S1.md, docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_2.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

How the session runs
- Gates S and P, then a PAUSE for Ty's measurements, then Gate L (only what Ty rules). One code push per gate, code and its tests together, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, **every test that reads the replay script, the tool list or the persona's fixed text** (session 1's two red runs were tests pinned to the script's length), the model-facing registry and completeness tests, the Accounts and Abilities composition tests, the three host tests that list local reads, and the `decide`-kinds test. A Sonnet agent watches each run to green. Push the next gate only after the last run has finished.
- No item may be left out, thinned or carried by you. If you cannot finish one, stop there, push what is whole, and say so.
- Rule 19: code you remove takes its tests with it, in the same push.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only; nothing of Ty's enters the repo. Nobody but the CI VM is on Ty's Mac.
- No bolted-on patches (rule 21). No word or phrase lists to read what Ty means. No baked replies. A stand-in refuses what the real call refuses.
- No live setting changes before the pause.
- Scope honesty: docs/build-contract/v6.8.8.8/GATE_S2.md, one row per numbered item.
- Ty is not a programmer. Plain words; each of his steps names the page, the tab, the control and the line on screen that proves the right thing is selected, with minutes, private-cloud calls and dollars. Each question: one plain sentence, the default taken, what he would notice, one example.

What Ty's session 1 measurements showed (tip b74b6436; exports of 12-09 22:19 and 22:33 UTC; receipts on issue #101 of 22:51 and 22:58 UTC; two screenshots)
- The paid model, deep brain first with tools: **30 of 30**; first sound median 1,263 ms; calculate ran three times, both errands started, both keeps kept.
- The private cloud, "As she is" (the first run of it on current code): **20 of 30**. Eight of the ten misses are the on-device reading before the cloud is ever asked: "Who are you?" and "Who am I?" answered "I am a large language model, developed by Apple."; both "remember…" sentences and one parking request read as "hold on"; the working-memory question opened the What's-waiting popover; the other parking request went to the web. The other two: a web search for bread flour; the sister's name not known.
- The tool lists, twelve sentences each, private cloud: today's full list (11 tools) 10 of 12 with 2 unwanted look-ups; **the five and calculate: 12 of 12, no unwanted look-up**; without look_up: 10 of 12.
- A reminder of Ty's was spoken into the replay's first reply again ("Reminder: Boss, you said: 'Stretch your legs.' …", a1 of the 22:19 run, answered by Apple on this Mac).
- **The replay has been teaching her.** A card on his screen: "TIA picked up a working habit: 'When asked for three things, provide only the first thing, formatted short.' Why: Ty steered the same way (formatting, shorter) in 5 conversations this week." That steering is the replay's own f2, "Actually, just the first thing.", from five replay runs. It is why f1 names one thing on both brains (your D5 found the spoken-style line; this is the larger cause, and you could not see it). Other things in his memory came from test sentences too ("Ty prefers not to reread pages").
- TIA › Memory says "15 things remembered" and lists 7.

GATE S: a test run never teaches her
- S1. Every part of sleep skips the turns of a replay or any scripted window: working habits (`scripts/tai-store/sleepHabits.mjs`, which has no such test today), routing lessons (`sleepLearn.mjs`), the heavier step (`sleepHeavy.mjs`), practice (`sleepPractice.mjs`), dreaming (`sleepDream.mjs`), tidying, the week's friction, the handover note and the about-you rewrite. One test of "this turn came from a test run" at the launcher, read by all of them: the session's `replay` mark session 1 added, and for older turns the scripted windows the launcher already records (`scripts/tai-store/memory.mjs`). Tests with made-up records: a steering sentence said in five replay conversations makes no habit; the same five in real conversations still do.
- S2. What test runs already taught is found and shown, not silently removed. A kept change (habit, lesson, note line, memory) whose evidence turns all fall inside scripted windows or replay sessions is marked "learned from a test run". TIA › Today lists every kept change that still stands (the "N changes while you were away" count is reachable there, not only from the stage's popover), with the marked ones first and one control, "Undo all learned from test runs", beside the per-change Undo. Nothing is undone without his press.
- S3. TIA › Memory's count and its list agree: every memory the count includes is listed, or the line says in plain words what the others are and where they show.
- S4. Nothing of Ty's is said in a replay, by any path. Session 5's U3 held speak-ups; a due reminder still reached a1's reply. Find the path (a due item said with her first answer of a conversation is one candidate) and hold it in the same one place the replay mark is read; it is said after the replay.
- S5. The spoken-style line, as your D5 proposed, in its one place (`src/utils/tai/persona.ts:63`): "Replies are spoken: at most three short sentences, no lists or markup; when Ty asks for several things, name each, one short sentence apiece, unless he asks for more." Update what pins it (the tests D5 named; Qwen's fixed-prompt bounds; the instruction registry). If Ty has edited that line in his settings his edit stands; say so in his steps.

GATE P: the private cloud on "deep brain first", with a short list
- P1. The tools a deep brain is handed are a per-brain setting, beside `LIVE_DEEP_TOOLS` (`router/intents.ts`): named lists in one place in `turn/tools.ts` (full: today's `turnToolsNow`; short: the five and calculate, plus what P2 adds), `LIVE_DEEP_TOOL_LIST = { pcc: 'full', paid: 'full' }` to start (no live change), read where the seat builds its list (`host.ts:149`, `brains/deepSeat.ts:174,264,415`). The errand answer and his shortcuts ride on either list as today.
- P2. One Mac tool for a short list. Six of the full list's tools are Mac commands and timers (open_app, control_media, set_timer, cancel_timer, time_left, run_shortcut apart). Add one tool, `on_this_mac`, with a `kind` (open an app, media, set a timer, cancel a timer, time left) and that kind's details, run through the same dispatcher and the same marked lines as the six; the short list carries it in place of the six, so the free path keeps her Mac commands. The full list keeps the six. No command behaves differently by which list named it; test that.
- P3. The replay offers the arrangement for the private cloud: a third pill, "Deep brain first, short list", shown when the private cloud is in the seat; "This run" names it. The paid model's pills do not change.
- P4. The reader step measures P2 before any replay spends calls: `replay-pcc-tools` gains a fourth list (the short list with `on_this_mac`) asked the twelve sentences and six made-up command sentences (open an app, play, pause, a one-minute timer, cancel it, time left): acts right of 18, unwanted look-ups, unwanted Mac commands, calls. About 18 calls; `--only-list` so Ty runs just this list.
- P5. Under "deep brain first" on the private cloud every turn that no rule owns spends a private-cloud call. The replay's result and the receipt say how many calls the run made and how many of them Apple on this Mac would have answered alone under "As she is" (from the turn records), so Ty can see what the arrangement costs his allowance.

PAUSE: Ty's measurements (write in RESUME; about 25 minutes; about 50 private-cloud calls; no dollars)
1. Get the new code and restart (3 min).
2. TIA › Today: read "learned from a test run"; press "Undo all learned from test runs" if he agrees (2 min).
3. The list (about 3 min; about 18 calls); asks "Post it?":
   ```bash
   npm run probe -- --stage replay-1 --only replay-pcc-tools --only-list short-mac --with-calls --sha $(git rev-parse HEAD)
   ```
4. The replay (about 10 min; about 30 calls): brain card "Apple + Private Cloud"; Check-up › Skills; pill "Deep brain first, short list"; the line above the button must read "This run: Apple's private cloud · Deep brain first, short list"; Conversation replay (or "Run it anyway" beside it); Export.
5. The stage, for the receipt (2 min; no calls):
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
Then stop. The planner reads the numbers with Ty.

GATE L: after the pause, only what Ty rules
- Proposed bar, his to change: at least 27 of 30, no action he did not ask for, no look-up of what she knows, no errand in the wrong conversation, P4's list at 16 of 18 or better with no unwanted Mac command. If met: the private cloud's arrangement becomes deep brain first, its tools on, its list short. If not: nothing changes and GATE_S2 says what missed.
- The trial switch then reads true for what is left to try, or goes if nothing is.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

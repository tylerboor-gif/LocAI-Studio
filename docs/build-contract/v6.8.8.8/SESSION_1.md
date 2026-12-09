LocAI v6.8.8.8, session 1 kickoff, version 1 of 12-09 13:30: the measure made clean, and the free path's faults fixed by cause.

Fresh Opus builder with Sonnet sub-agents. Start from `main` after PR #126 (v6.8.8.7 "Everyday") is merged; confirm `package.json` reads 6.8.8.7 and stop if it does not. Work on the branch your session is given; open no PR until the build's last session. Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.7/CLOSEOUT.md and GATE_S5.md, docs/DESIGN_RULES.md, docs/LocAI_CODEMAP.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_1.md and the plan Ty pastes with it as docs/build-contract/v6.8.8.8/PLAN.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

What this build is for Ty: "TIA should ultimately work for free with the design and tools at hand." The paid model is live on "deep brain first, with tools" (26 of 28 on the replay). Apple's private cloud, her free deep brain, read 19 of 28 on that arrangement and 19 on the one she runs today. This session changes no live setting. It makes the measure trustworthy, fixes four faults by their cause, and measures what the private cloud should be handed.

## How the session runs

* Two gates, B then D, then a PAUSE for Ty's measurements. One code push per gate, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests, the Accounts and Abilities composition tests, the three host tests that list local reads, and the test that holds every `decide` schema to the kinds LocAI Senses accepts. A Sonnet agent watches each run to green. Push the next gate only after the last run has finished. Keep to one push per gate: put a gate's code and its tests in the same push.
* No item may be left out, thinned or carried by you. If you cannot finish one, stop there, push what is whole, and say so. "Not built" with a reason is honest; "closed" with a hole is not.
* Rule 19: code you remove takes its tests with it, in the same push.
* No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only; nothing from Ty's real conversations, memory or calendar enters the repo. Nobody but the CI VM is on Ty's Mac.
* No bolted-on patches (rule 21): each item names the one place a thing lives. No word or phrase lists to read what Ty means. No baked replies. No live setting changes: `LIVE_TURN_ARRANGEMENT`, `LIVE_DEEP_TOOLS` and `LIVE_COMMAND_READ` keep v6.8.8.7's values.
* A stand-in for a native or cloud call refuses what the real call refuses (v6.8.8.7's lesson 17).
* Scope honesty: docs/build-contract/v6.8.8.8/GATE_S1.md carries one row per numbered item: built as written / built differently (how, why) / not built (why).
* Ty is not a programmer. Everything addressed to him is in plain words; no file, function or field names unless he must type them. Each of his steps names the page, the tab, the control and the line on screen that proves the right thing is selected, with minutes, private-cloud calls and dollars. Each question: one plain sentence, the default taken, what he would notice, one example. He edits no file and types no SHA.

## What Ty's runs on v6.8.8.7 showed (replay exports of 12-09 15:41 and 15:53 UTC on 5b6719c2; conversation tai-mxg8a8io-skt43i)

* The private cloud, "deep brain first, with tools", 19 of 28: "Who are you?" (the first sentence of the run) and "Remember that my brother's name is Oswin." were answered with a parking errand's question from an earlier conversation; b1, b3, g1 and h1 went to the web for what she knows; c1 kept the fact and then said "Correction: nothing was actually done on this turn…"; m1 got the same line to a question; "17 times 23, plus 9" was 399; f1 named one thing where three were asked.
* The paid model, same arrangement, 26 of 28: in conversation a she spoke of a sister named in Ty's real conversation that morning; in conversation l she asked whether he still wanted the parking from conversation k; l1 read "I've already got that one" because an earlier run's made-up fact was in his real memory.
* The private cloud is handed 11 to 12 tools on a deep turn (`turn/tools.ts:60` `turnToolsNow`: the five, her Mac commands, the timers, his shortcuts, the errand answer).

## GATE B: the measure, made clean

* B1. A replay's conversations are sealed from Ty's own, both ways. Today the replay opens a scripted window so memory noticing learns nothing (`telemetry/speedScript.ts:80-88`), and its own comment says "the thread carry and the handover note … still run". Under the replay: no turn is carried in from an earlier conversation (`memory/thread.ts:82`), no handover note is read at a conversation's start (`memory/handoverNote.ts`, `memory/conversationNote.ts`), none is written from a replay conversation, and the conversation Ty has next carries nothing from the replay. One mark the replay sets (beside the arrangement it already holds, `telemetry/replay.ts:87`) and those readers and writers honour; no second mechanism. The replay already withdraws its errands and the memories it kept; keep that, and test all four (carry, note in, note out, the next real conversation) with made-up conversations.
* B2. Each replay case records what the deep brain called and what ran. The turn's record has it (`route.deepTool.called`, `.ran`); the export gains two plain columns ("asked for", "LocAI ran") and the stage's receipt gains a count per tool and, per case, a code for the tool that ran (numbers only, as the receipt is). An errand case also records whether the errand was started on that turn or answered.
* B3. The judge misses a false correction: a reply that ends with LocAI's "nothing was actually done" line on a turn whose record shows something was kept, started or run (`scripts/probe/probes/replay-lib.mjs`; the line is `capabilities/actionTruth.ts:8`). Report how many of the two 12-09 exports' cases this would have changed, from this document's account.
* B4. The replay screen says which run it is before it starts, in words Ty cannot misread: one line above the button, in the brain's own colour, "This run: Apple's private cloud · As she is · about N private-cloud calls" or "This run: Claude Sonnet 5.5 · … · about $0.xx"; the result and its export carry the same words. (He ran the wrong brain once on 12-08; the choice lives on another page.)

## GATE D: the free path's faults, by cause

* D1. The errand that comes back. With B2's record, establish in a test which path gave a1 and l1 the parking question: `answer_errand` offered outside its conversation (`errands/errand.ts:214-225` binds the question to a `sessionId`; check a null session and the replay's sessions), or `start_errand` called again because something she is told at a conversation's start names the open errand. Fix by that cause, in the one place. Whatever the cause, these hold afterwards and are tested: an errand is started only by a turn that asks for one; a question an errand waits on is offered only in its conversation; what a new conversation is told about an open errand says it is waiting in Today and never asks her to continue it.
* D2. The false correction. `capabilities/actionTruth.ts:11` `startedOnTurn` counts a dispatched capability or a job made on the turn; it does not count a kept memory or a deep-brain tool LocAI ran, so a turn that kept a fact can be "corrected" to "nothing was done". Something LocAI did on the turn, by any of its paths, counts, read from the turn's own record; the correction is spoken only when nothing did.
* D3. Arithmetic is LocAI's. A turn tool `calculate` (an expression: numbers, + − × ÷, parentheses, percent, powers) that LocAI evaluates exactly and hands back, offered to every deep brain with one line in the tools' rule ("for arithmetic, calculate; do not work it out yourself"). A safe evaluator with no `eval`; refuses anything else. The replay's i2 is its first case; add two more made-up ones to the script (a percentage; a two-step sum).
* D4. What the private cloud should be handed. Extend the existing reader step (`scripts/probe/probes/replay-readers-lib.mjs`, step `replay-pcc`: one private-cloud call per sentence, its act is the tool it called) to take a named tool list and a short set, and add a step `replay-pcc-tools` that asks twelve of the replay's sentences (a1, b1, b2, b3, c1, e1, f1, g1, h1, h2, i1, i2) under three lists: (1) today's full list; (2) the five and `calculate`, no Mac commands or timers; (3) list 2 without `look_up`. Per list: acts right of 12, look-ups asked for where none was wanted, calls, failures, median time. About 36 private-cloud calls; it runs only with `--with-calls` and when LocAI's account allows it or Ty runs it anyway; made-up sentences; numbers only. No setting changes on its result.
* D5. One thing where three were asked (f1, both brains). Find what limits the answer: the reply's token limit on a deep turn, the spoken-style line, the effort level, or the instruction she is given. Report the cause with the line it lives on. Change nothing in this item; if the cause is one number or one sentence, say what you would change and what else reads it.

## PAUSE: Ty's measurements

Write these in RESUME; about 30 minutes; about $0.30; about 70 private-cloud calls, so he may split them over two days; say which steps can wait.

1. Get the new code and restart (3 min).
2. In TIA › Memory, delete the two made-up facts earlier runs left ("Marigold", "Oswin") if they are still there (1 min).
3. The baseline (about 9 min; about 25 private-cloud calls): the brain card "Apple + Private Cloud"; Check-up › Skills; the pill "As she is"; the line above the button must read "This run: Apple's private cloud · As she is"; Conversation replay; Export.
4. The paid replay (about 10 min; about $0.30; no private-cloud calls): the brain card "Apple + Paid Cloud" on Claude Sonnet 5.5; the pill "Deep brain first, with tools"; the line must name Claude Sonnet 5.5 and a dollar amount; Conversation replay; Export.
5. The tool lists (about 5 min; about 36 private-cloud calls); it asks "Post it?":

```bash
npm run probe -- --stage replay-1 --only replay-pcc-tools --with-calls --sha $(git rev-parse HEAD)
```

6. The stage, for the receipt (about 2 min; no calls):

```bash
npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
```

Then stop. The planner reads the numbers with Ty and writes session 2's kickoff (learning from the paid brain) from them.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

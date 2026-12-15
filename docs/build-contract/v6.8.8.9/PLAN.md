# v6.8.8.9 plan (locked 2026-12-14; amended 12-14 11:28 ET by Ty's four rulings, marked [T 12-14b]; session 2 rewritten 12-14 on session 1's numbers, marked [12-14c])

Marks: [T] Ty's words or ruling. [P] checked in code, receipts or a library's source. [G] from Gemini's plan of 12-14 after checking it in code. [S] planner's proposal that Ty accepted by locking this plan.

Starts from `main` after v6.8.8.8 (PR #127) is merged. This file goes into the repo as `docs/build-contract/v6.8.8.9/PLAN.md`, unchanged.

## The build in one line

[T 12-13, 12-14] Back to the core directive: "a free and unlimited local option", and "by the end of .9, the deep brain should be interchangeable for any onboard model to take the seat." "Tools, executions, commands, all of it."

## What the build must prove

1. Qwen, in the deep seat with her tools, does on his Mac what the private cloud does there, with no private-cloud call. The number to match: 27 of 30 on his conversation replay (12-10, "Deep brain first, short list").
2. Seating another local model is one profile entry and his install. No model's name or shape is written into the worker, the seat or the page.
3. The private cloud, Cloud Pro, a model on this Mac and a paid brain are equal choices in one selector.
4. She edits a Word file, a deck and a spreadsheet he hands her in the conversation and gives back a new copy he can open. His resume is the test [T 12-07, 12-14].

## What the homework found (12-14) [P]

- **The runtime he already has does most of the seat's work.** mlx-vlm 0.7.8, pinned and installed on his Mac:
  - `mlx_vlm/prompt_utils.py:929-931` passes `tools` to the model's own template and sorts them so the prefix cache holds. It keeps `tool_calls` and `tool` messages (`:219`, `:1030`).
  - `mlx_vlm/tools/` picks a tool-call parser from the model's own template (`registry.py:99-131`) and extracts calls (`extractor.py:20`). Its parsers include `json_tools` (Qwen's `<tool_call>` form), `gemma4` and `pythonic` (Liquid's form).
  - Its model list includes `qwen3_5`, `gemma4`, `lfm2` and `qwen4_exp`. So Liquid needs no second runtime. The planner's earlier note that Liquid needs mlx-lm is withdrawn.
- **What blocks Qwen today is LocAI's own code,** in five places:
  - `scripts/locai-qwen-worker.py:115-116` accepts one model's exact shape. `:213` refuses tools and tool messages. `:438` and `:597` render without tools. `:311-354` hides tool markup from a fixed tag list and throws the call away.
  - `scripts/locai-qwen-service.mjs:371` forwards a fixed set of fields.
  - `src/utils/tai/qwenResponder.ts:72` accepts one model's name. `:448` gives tools to the private cloud only. (`:576-578` already reads a `tool` frame from the local stream.)
  - `src/utils/tai/router/intents.ts:213-229` has no entry for a local model.
  - `src/utils/tai/host.ts:99` never lets a local model take a turn first. `src/utils/tai/brains/deepSeat.ts:312-322` asks Qwen with no tools.
- **The short tool list is small enough.** Seven tools, 5,497 characters, inside Qwen's 16,384-token window and inside the prefix cache.
- **The on-device read has no real time limit.** `src/utils/tai/router/commandRead.ts:515` waits 20 s. In his answers file of 12-14 (222 reads) the longest read took 5,042 ms and the last useful call always arrived by 3,352 ms. On 12-14 one plain question sat in the read for 21.5 s.
- **The screech of 12-12 has a named cause.** Pocket TTS 4.0.1 stops a sentence that never reaches its own end-of-speech only at `tokens / 3 per second + 2 s` (`pocket_tts/models/tts_model.py:84-85`, `:1056`), and only logs a warning (`:910-914`). The bad sentence ran 8.8 s against 3.2 s for its twin. LocAI's worker sends every chunk and bounds nothing (`scripts/locai-pocket-worker.py:248-268`). `src/utils/tai/speakable.ts` removes markdown marks, and leaves quote marks around a name in what is spoken.
- **Documents: reading exists, writing does not.** The page reads Word and PDF (`src/utils/documentSources.ts:126`, `:154`) and shows a Word file (`docx-preview`). The Shelf indexes text, Markdown, PDF and Word from folders he approved and never changes a file. Her composer's "+" takes one picture only (`src/components/tai/taiAttach.ts`). Nothing reads a deck or a spreadsheet, and nothing writes any of them.
- **The per-push check has a hole.** It picks tests by imports. `scripts/tai-native/supervisor.mjs:251` starts the stand-in app as a separate process, so a changed stand-in never selected `tests/live-session/tai-native-broker.ts`. That is the one file that failed .8's grid on 12-14.

## How this build runs (lessons from v6.8.8.8)

Each rule names what it prevents.

1. **Push at the end of every gate. Nobody waits on CI.** A red run is read by a Sonnet sub-agent and fixed in the next push. Paperwork and merge commits carry `[skip ci]`. (.8: waiting on CI; four stray runs on 12-13.)
2. **One stop for Ty per session, at its end, 20 minutes or less.** Every step states minutes, private-cloud calls and dollars, the exact clicks, and which check-up to run or that none is needed. (.8: probe, fix, probe loops; a RESUME that named no check-up.)
3. **Every command written for Ty is tested.** A test fails the push when RESUME.md names a probe stage or step that `scripts/probe/probe-list.json` does not hold. (.8: a stage name that did not exist.)
4. **A measured thing changes only with its number first.** The on-device reader's tools, wording and yes or no are one measured thing. So are the seat's tool list and its arrangement. A change is re-read against his committed answers file (`scripts/probe/fixtures/command-read-28c70b47.jsonl`) before he runs anything. (.8: three corrective sessions.)
5. **Everything new is off until his Mac proves it.** One switch, in the place he would look for it.
6. **No model download before the numbers.** Qwen 3.5 4B first. Then Liquid. The 9B only if a memory reading shows room [T 12-14]. He installs models himself (house rule 5).
7. **A Swift change is announced at the top of RESUME.md,** because macOS may ask him to allow LocAI Senses again. (.8: a probe re-run on 12-13.)
8. **Her voice path changes only in its own gate, for a cause named from his records** [T]. Nothing in echo, barge-in or turn-ending moves without one.
9. **Only a safety fault stops a session's close.** Any other miss is carried with its cause named.
10. **Each session ends with a build that could ship.** Nothing waits on a later session to be safe.
11. **A screen he looks at gets a mock-up first.** The planner supplies it before that session.
12. **A fresh Opus builder per session, with Sonnet sub-agents** for tests, paperwork and reading CI. At 65% of its context the builder stops at the gate it is on and writes "Continue here". (.8: sessions 7 and 9.)
13. **The whole manifest is run before he is asked for the grid.** The builder runs all files in the background during the close session, and the planner runs them all before saying "go". A sample is not a check. (.8: the grid failed on a file nobody had run.)
14. **The planner reads each session against its kickoff before Ty runs anything,** and re-reads his answers file through the new code.
15. **Outside reviews continue.** Their claims are checked in code. The repo's `SESSION_n.md` is the version in use.

## Sessions

Five was the aim; it is six since 12-14 (Gemma's seat and the Notes fix took a session of their own). The two places it could grow are named: an audition, if Qwen 4B falls short of the bar in session 1, and documents, now that decks and spreadsheets come with them.

### Session 1: Qwen takes the seat (0 private-cloud calls, $0)

- **Gate 0.** The build opened. The per-push hole closed. The RESUME command test. The stale test that failed v6.8.8.8's grid (`tests/live-session/tai-native-broker.ts:31`) corrected here, because v6.8.8.8 merged without it [T 12-14b].
- **Gate A, the profile.** One file both the worker and the page read: id, label, folder, runtime and version, the config it must match, context, output limit, thinking, pictures, memory needed, sampling, and a tool-parser override that is empty when the runtime infers it. It replaces `locai-qwen-worker.py:36`, `:115-116`, `locai-qwen-service.mjs:25` and `qwenResponder.ts:37`, `:72`. One profile exists at the end: the Qwen 3.5 4B he has.
- **Gate B, the worker takes her tools.** Tools go to the model's own template through the runtime, and into the prefix cache (`/tai/local/prime`, `prime_plan`). The call is parsed by the runtime's own parser for that model and written as the `tool` frame the page reads. What is hidden from her voice comes from that parser's markers, so another model's markup is never spoken.
- **Gate C, the seat.** A local model is a seat like the other two in `router/intents.ts`. It keeps today's behaviour until he turns on one switch: "Qwen uses her tools", under the Deep brain selector's Qwen. With it on, Qwen takes a turn first with the short list, and LocAI's checks run what it calls, as they do for the private cloud.
- **Gate D, the measure.** `replay-qwen` runs for the first time. The Conversation replay gets a Qwen row. Each reports right of 30, first text, tokens a second, cached prompt tokens and Qwen's memory.
- **Gate E, the read's limit.** 20 s becomes 6 s, from his 222 reads. His answers file is re-read first: no answer may change.
- **Gate V, her voice.** The Pocket worker stops a sentence that runs past its length. Double quote marks are left out of what is spoken. Nothing in LocAI Voice changes.
- **Proving bar.** `replay-qwen` VALID with a score. The Conversation replay under Qwen with 0 private-cloud calls. One live turn where Qwen calls a tool and LocAI runs it. Cached prompt tokens above zero on the second turn. Both command replay sets unchanged at 46 and 50 with no false start added.

### Session 2: the seat made fast, honest and visible (0 private-cloud calls, $0) [amended 12-14c on session 1's numbers]

Session 1's numbers: Qwen 24 of 30 on the conversation replay (the private cloud: 27), 17 of 18 on the short list, 0 calls unparsed, 40 tokens a second. An uncached prompt reads at about 250 tokens a second, so a first turn waited 12.6 s. [T 12-14: keep going with Qwen; no download yet.]

- **Her first turn is warm.** The first warm read carries her tools. Text that changes each turn moves out of the system message. A warm read after a tool turn. A measure of smaller cache checkpoints.
- **When she calls a tool, measured three ways** in one free run (today's wording; `wait` and `remember` reworded; that plus a persona line for a seat with tools), all 30 sentences each. The best becomes live after his run. At 27 or better her tools are on by default.
- **She never says she did what she did not.** A failed action is not carried into the next conversation as a fact.
- **Every brain's use in one place** [T 12-14b]: the launcher keeps paid and local use beside the private cloud's; one table in Check-up, Health, Activity, Today and the chip.
- **The Qwen model card retired, the seat named from the profile and tinted** [T 12-14c].
- **The check-up:** an "On this Mac only" button (0 private-cloud calls) and a "Uses her tools" skill [T 12-14c].
- Gemma 4 E4B, by his install, only if Qwen stays under 27 after the wording measure. Training stays behind both.

### Session 3: documents in the conversation [T 12-14]

Ruled: no document desk. A file comes in through her composer's "+" or from the Shelf. The result comes back on a card in the conversation. Word, decks and spreadsheets together.

- [12-14d] Carried into this session from session 2's numbers: W1 becomes Qwen's live wording (27 of 30 against 26); a silent replay; a temperature measure; and her first turn's speed in the page, which missed its bar (8.3 s of prompt reading on first turns), fixed by its cause.
- [T 12-14d] She can also start a new Word, deck, sheet or Markdown file. Long term she opens or starts a file of the right kind in the course of a task or a suggestion.
- **In.** The "+" takes a document as well as a picture. A Shelf file can be named in a sentence.
- **The edit is by parts.** She is shown the file as numbered parts (paragraphs, table cells, slide text boxes, sheet cells) and returns changes to parts. LocAI applies them to a copy, so fonts, layout and formulas survive and a small local model can do it. She never rewrites a whole file.
- **A draft she keeps.** One record per document on the launcher, with its versions, so "make the second bullet shorter" three turns later lands on the same file.
- **Out.** A new copy beside the original, never over it. LocAI reads the copy back and checks it before the card appears. The card has Preview and Reveal in Finder [G].
- **Formats.** Word, PowerPoint and Excel in and out in their own format. Markdown and text. PDF read, and PDF out for text documents. A spreadsheet's formulas are kept and changed as formulas. Their results refresh when he opens the file in Numbers or Excel.
- **One tool on the seat's list,** so whichever brain is in the seat can do it, Qwen included. A document goes to a paid brain only when his switch for it is on.
- **His installs.** Three small Python libraries (python-docx, python-pptx, openpyxl), one command, no model.
- No mock-up for the card [T 12-14b].
- **Proving bar.** His resume edited and opened in Word or Pages with its layout intact. One deck and one spreadsheet edited and opened. A build plan written with her and exported. A made-up resume, deck and sheet scored in tests for each brain.

### Session 4: a second local model, and her hands in Notes [12-14e]

- The check stops cancelling itself; one push per gate with its tests (house rule 20).
- Any local model takes the seat by his choice; Gemma 4 E4B is the second profile [T 12-14: downloaded]. Everything the local seat has belongs to the profile, not to Qwen.
- The Deep brain selector in two rows (Apple's cloud; on this Mac), a tint per local model [T 12-14].
- Her hands in Notes by cause: a refusal records its reason and numbers; a Notes-like case in the probe (Swift, announced).
- After his stop: the better local model under W1 becomes the default; its tools go on by default at 27 of 30 or better.

### Session 5: the on-device read and everyday commands (0 private-cloud calls) [was session 4]

- The yes or no's misses (ten real commands across the two sets). A timer's length and label. "Play X on YouTube". A stray second call. A reader repeating a call. The one wrong action (c07).
- Events and reminders: the brain hands a title, a day and a time as fields and LocAI's draft checks them. Times said in words.
- Play when Music is closed (failed again on 12-14). Typing into a web page after she places the cursor (`hands-front`'s one failure, `ONE_PLACE_NOT_TYPED`).
- Pause, skip, resume and shortcuts on this Mac, by his pill and the night's score.
- Moved here from session 2 [12-14c]: the seat's faults from 12-13 and 12-14 (a three-step sentence in one turn; a hands turn that looks and then acts; the weather for his place; plain questions without a look-up), measured for the brain then in the seat; the night's teacher [G]; the word matches around the seat (`qwenConductor.ts`, `host.ts:172-179`).
- Her hands in Notes: "Type milk and eggs in notes." was refused twice on 12-14 after working that morning. A hands refusal records its reason code and what it found (Swift, announced). The paid brain measured once on a real action.
- Spoken turns that split (`turn-1` on 12-14: 2 of 6). In its own gate, and only once the cause is named from his voice reports.
- Proving bar: both replay sets above 46 and 50 with no false start added. The live sentences of 12-13 and 12-14 done in one ask each.

### Session 6: a calmer TIA, and the close [was session 5]

- Her settings rethought. The planner's mock-up of the whole settings area comes first and Ty approves it before the session starts [T 12-14b: "I don't know where to start on making that more cohesive"; T 12-13, twice: "There are a fucking ton of settings here now and it's easy for me to get lost"]. Gemini's four groups are the starting sketch: brains and spend; hands and this Mac; voice and listening; memory, sleep and learning [G]. The Mac commands card joins the stacked cards.
- The composer loses "Check readiness" and "Start an errand" [T 12-13]. Today shows today, and "What she changed" moves [T 12-11]. Wide rows [T 12-11]. The Activity card opens beside its rows, and the scan look on window reads [T 12-13].
- Added by Ty, 12-14 16:48 [12-14d]: the "Private cloud use" pane renamed and rethought for every brain, its bar chart coloured by who answered. The sleep pane stops growing a row per run. Paid and local brains shown in Today and Activity, and a card per brain on the Check-up's overview. The Apple sliders that read "On" and cannot move, relabelled. The paid brain inside the Deep brain selector.
- The close: version, notes, the full manifest, the check-up, the grid, the map.

## Moved to v6.8.8.10 [T 12-14: "Agree for now"]

- Realtime tools for Grok and Gemini Live.
- Web errands beyond parking, and v6.8.8.6's carried items (ParkRDU checkpoint 2, the browser's "commit" label, the terms reader's 6,000 characters, the terms card's source).
- The Gallery's Timeline and Randomize. The readout drawer. The Welcome layout.
- The desktop bridge: "in .10 or sooner" [T 12-14b]. The Finder selection, a browser tab's address, the clipboard when asked, and "this" in a sentence.
- Her memory's upkeep: the noticer's two misses, the check-up's two wrong judges (w03, t02), the check-up's Swift result fix run on his Mac, and which test-era memories stay.

## After that [T 12-08, 12-12]

The Hub's UI and debts. The inbox. v6.9 "First Light".

## Models, as of 12-14

- No open Qwen 3.7 or 3.9. Qwen 4's only open model (35B-A3B) needs a 32 GB Mac. No official small Qwen 4 yet. [T 12-14: "we keep watching for Qwen 4 and any other contenders that could be a deep brain on my hardware."]
- On his Mac: Qwen 3.5 4B is about 4 GB, about 38 tokens a second, and loads cold in 12 to 15 s. With it loaded, 2.0 GB was free in two of three readings (11-17).
- The runtime on his Mac already lists `qwen4_exp`, `gemma4` and `lfm2`. With session 1's profile, a small Qwen 4 is one entry and his download.

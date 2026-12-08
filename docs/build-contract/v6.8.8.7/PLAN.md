# v6.8.8.7 "Everyday": build plan (2026-12-07 19:30, revision 5; replaces the staged plan of 12-05 rev 4)

Proof marks: [P] read in code, the repo, CI or Ty's exports, [T] Ty said, [W] read on the web, [S] planner design.

## The goal [T, 12-07]
"By the end of .7 I should be able to use TIA like an every day assistant… at least like I can use Siri." The paid deep brain stays in this build [T 18:01, 18:34]. Scope and rules agreed [T 18:34]: "agree with the .7 scope and rules, but don't silently lose any roadmap items."

## The rules of this build [T agreed 18:34]
1. The replay set is the one measure of conversation. Parts under 15 minutes. Ty runs it at most once per session.
2. No setting or arrangement goes live without its replay number.
3. The builder runs the tests he wrote or touched before pushing, and pushes code once per gate.
4. One milestone grid, at the close.
5. Each kickoff carries the scope table; the planner reads the code against it before Ty runs anything.
6. Standing: no builder on Ty's Mac; made-up data only; nothing personal leaves the Mac without his say-so; no word or phrase lists to read what he means; no baked replies; Ty edits no file and types no SHA; no bolted-on fixes (every change serves the whole experience).

## What the code does today, and why conversation keeps failing [P at `d8f76b07`]
- A turn enters `src/utils/tai/brains/hybridBrain.ts` `respond` (1,284 lines). In order it tries: the errand pill, an errand follow-up, a heavy job, the calendar (host-first), the desk, then for every other turn **two calls to Apple's on-device model** (the typed decision, 1.4 to 3.1 s in Ty's 12-07 sessions, and the turn facts, 0.8 to 2.7 s) while a light Apple answer or a Qwen head start runs unheard beside them. Then, by the decision's fields: the Hub, keep, hold, what's waiting, save, a search from the exchange, resume, act-for-me, a remark, a web follow-up, a fresh lookup, the private cloud, Apple's calendar tool, Apple's answer behind a reply gate, and last the deep seat.
- The deep seat (`brains/deepSeat.ts`) is the private cloud; when its call fails it hands the turn to **Apple's on-device model with the tool profile** (`askApple`, why `pcc-error`).
- The private cloud is reached through `fm serve` in a Terminal window (`scripts/locai-pcc-service.mjs`). On 11-25 it measured first text 1,119 ms on a real-size prompt (faster than on device) and **honoured tools** (pcc-1 on `c2f7a714`). The launcher passes at most 4 tools and reports only each called tool's name, not its arguments (`:598`, `:254`).
- **Since about midday 12-07 every private-cloud call fails the same way:** HTTP 200, 321 bytes, 51 to 121 ms, no finish reason ("stream-ended-early"), while Apple's quota reads below the limit. `readChatStream` (`:241`) drops any stream line that is not a chat chunk, so Apple's message in those 321 bytes is thrown away.
- With the private cloud out, the on-device model held the deep seat in both of Ty's 18:17 and 18:30 sessions (`tai-mxdw0xtd`, `tai-mxdwiv5w`). It wrote "LocAI read the pages you looked at…" and "LocAI read the calendar and reminders…" as its own words (it is told "LocAI searched the web and read some pages", `browser/webLookup.ts:44`), kept those lines in its own session, and said them again to four later questions (`repeatedOwnLine`). "I need you to remember that I live in Durham" was answered with the Steelers line and nothing was kept. "What do you know about me?" was answered with a meeting before any calendar read.
- So the failures are one shape: a 3-billion-parameter model reads every turn, twice, and is also the understudy for the deep brain; LocAI's own narration reaches models as prose they can echo; and each new behaviour is one more ordered special case.

## The design: one answerer with tools [S]
1. **One capable answerer per turn, and it acts through tools.** The answering model (the private cloud by default; Qwen or a paid model by Ty's choice) gets his words, the conversation, and a short list of tools: look something up, read the calendar, keep something he told her, start or change an errand, wait, open something on the Mac, set a timer. What it calls is the reading of the turn. This replaces the two on-device calls, the query writer, the keep read, the act-for-me field and most of the ordered cases.
2. **Apple on device does what it measures well:** the instant spoken reaction [T], end-of-turn, summaries, short facts when the answerer is slow or out, and writing for the brief. It is no longer the deep seat's silent understudy.
3. **When the private cloud is out, she says so and he chooses** [T answer 5]: try again, Qwen, or the paid brain; she acknowledges before handing over. A standing choice can be set in Abilities.
4. **What LocAI read reaches a model as data, never as narration,** and LocAI's own lines are marked `route.host` and kept out of every model's transcript (the reminder bridge's lesson, applied everywhere).
5. **State is input, not order.** An open errand, her last question, a search just made, what is on screen: given to the answerer as facts, not as a position in a list of cases.
6. LocAI's own rules that own a turn stay: the errand pill, a picture or look, the Desk Lab and the Hub while they are in play, calendar host-first.
- Which model reads best, and what each costs in time and private-cloud calls, is measured in session 1 before anything is built on it (rule 2). If the private cloud with tools does not beat today's reading on the replay set, the design changes before session 2.

## Sessions (five, one Ty step of 15 minutes or less in each)
1. **Measure.** The replay set, run in the app; Apple's own message for a failed private-cloud call; tool calls with their arguments; the reader comparison (today's decision against the private cloud with tools, and Qwen when loaded); a "Cloud Pro" shortcut lane tried once. Nothing she says or does changes. Kickoff: `claude/LocAI_v6_8_8_7_SESSION_1_KICKOFF_2026-12-07.md`.
2. **The core.** The turn handler rebuilt on session 1's winner (design items 1 to 6); "remember that…" kept in the turn; act-for-me without the pill; identity; his choice when the private cloud is out (try again, Qwen). The phrase rules in `triggers/nextConversation.ts` and `memory/learner.ts` retire. Which calendars she may read becomes a choice in Abilities (today she reads every calendar in the Mac's Calendar app, `CalendarModule.swift:116`).
3. **The paid deep brain** (the staged plan's L1 to L3, route A, PART106 §509): the card and the seat with every Gemini and Claude model LocAI holds a record for; what it may see, each source off until he turns it on; spend through the one broker with the chip; offered at hand-off. Then the staged M and M2 (the paid brain as teacher; a lesson he starts) if the session has room, else they open v6.8.8.8.
4. **The Mac and the day.** New abilities: open an app, play and pause music or video, a shortcut by what it does (lights through his Home shortcuts), a timer with its own visual state. The spoken brief at LocAI's start, within the quiet hours already in Speak-up settings; during quiet hours Mini TIA shows it in her dialog [T]. "Hey TIA" as the way in while LocAI is open.
5. **The close.** Replay set against session 1's baseline, one check-up, version and release notes, the grid.

## The roadmap, so nothing is lost [T: "don't silently lose any roadmap items"]
**v6.8.8.8**
- Realtime tools for Grok and Gemini Live, off by default, their own controls in Abilities, spend tracked [T 12-07].
- Speech streamed more tightly (the Pipecat and Hugging Face designs) [T: "definitely interested"].
- The staged Gate M and M2 if not landed in .7; Gate J (her model facts).
- The document desk (Gate W), designed first; her own LocAI project and writing to the Shelf or a chosen folder [T use 1, 2].
- "Find options" web errands with follow-up filters and sign-ins kept per site [T use 3].
- The Gallery's Timeline and Randomize switch, and the readout drawer, mock-ups first [T: his own .8 items].
**After, before v6.9**
- The desktop bridge (Gate X); a look at one app or window; clipboard reads on request.
- The Hub's debts (K1 to K3: the job tells the truth, the job set-up screen from the locked mock-up, the temperature rule) and a real Hub job at that close.
- The inbox: batch approvals and changes in Mail [T use 5]; mail attachments for itineraries.
- Carried from .6: the browser's tier check accepting a "commit" label from any caller; the terms reader's 6,000 characters; the terms card's source placement (builder's question K-2).
**v6.9 and later**
- Purchases she completes with his approval: flowers, dinner [T uses 4, 6].
- The home directly (HomeKit or Home Assistant) and his speaker array [T use 7]; the projected workspace [T use 8]; work accounts.
- Sleep and Dreaming; Qwen inside Apple's session (Core AI); MLX weight training; Apple Translation; Gmail sync; the phone hand-off; Ty's stage-transcript idea.
- Held [T 12-05]: Moshi and an Unmute-style recogniser.

## Open, not blocking session 1
- The grid on `d8f76b07` and the merge of PR #125 (Ty's). No grid run shows in Actions as of 19:10.
- Checkpoints 1 and 2 of v6.8.8.6 (booking on the practice site and on ParkRDU): no word that they ran.

LocAI v6.8.8.7 "Everyday", session 1 kickoff, version 1 of 12-07 19:40: measure before anything changes. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Start from commit d8f76b0796932bdc9772e58e15d52961176f09b7 (the head of PR #125, v6.8.8.6; the same commit is on main if Ty has merged it). Work on a new branch and open a new PR titled "v6.8.8.7 Everyday". Read docs/HOUSE_RULES.md (it wins), RESUME.md, https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md ("Carried to v6.8.8.7"), docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.7/SESSION_1.md and the plan (below, "The build") as docs/build-contract/v6.8.8.7/PLAN.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

The build, in one paragraph
v6.8.8.7 makes TIA usable every day. Its second session rebuilds how a turn is read: one capable answerer (Apple's private cloud by default; Qwen or a paid model by Ty's choice) that acts through a short list of tools, with Apple's on-device model for the instant reaction, short facts and fallback. Sessions 3 to 5 add the paid deep brain, actions on the Mac with a timer and the spoken brief, and the close. **This session changes nothing she says or does.** It builds the measure every later session is held to, and gets the facts session 2 needs.

How the session runs
- Four gates: R, P, T, C. One code push per gate, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci` and the tests you wrote or edited. A Sonnet agent watches each run to green and fixes by cause if red. Paperwork after a green tip goes up with the skip marker.
- **Keep the lane small (Ty's condition): do not edit `src/utils/tai/router/intents.ts`, `brains/hybridBrain.ts`, `brains/appleBrain.ts`, `brains/deepSeat.ts`, `responder.ts` or `qwenResponder.ts`.** Most of her tests import them. No Mac app's Swift changes (the evals package's test file in Gate P is not an app). After each run, write in BUILD_STATE what the lane planned and how long it took.
- Rule 19: code you remove takes the tests pinned to it with it, in the same push.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac.
- Scope honesty: your closing message and https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S1.md carry one row per item (R1 to R4, P1 to P3, T1 to T3, C1): built as written / built differently (how, why) / not built (why). A missing row reads as not built.
- Questions for Ty: one table, each with the default taken, what it means in use, and a one-line scenario.
- Your closing message repeats Ty's steps in full, one list, every command in its own code block, with minutes and private-cloud calls per step. No step has Ty edit a file or type a SHA.

Standing limits
- No bolted-on patches (house rule 21). No word or phrase lists to read what Ty means (a probe's fixed expectations about a reply to a made-up sentence are test data, not a way to read him). No baked replies. Nothing personal leaves the Mac without his say-so. Made-up data only: nothing from Ty's real conversations goes into the repo; the cases below are already rewritten. Nobody but the CI VM is on Ty's Mac.
- Design: toggles and pills; no checkboxes, native dropdowns, carets or long lists; no orphaned text; no internal ids on screen.

What the planner read (code at d8f76b07; Ty's exports of 12-07; do not re-derive, but stop and report if the code disagrees)
- `src/utils/tai/telemetry/speedScript.ts` already types fixed sentences through the real conversation (the composer's path: routing, models, memory, voice), ends a conversation between two sentences when asked, and paces itself (first sound, text complete, voice stopped, two seconds). Its host is registered in `src/components/TaiAppHost.tsx:355`; its script is `scripts/probe/onit-script.json` (17 turns: id, kind, part, text); its button is on Health (`src/components/insights/FeelsFast.tsx:79`). The probe side finds the script's turns in the turn records by exact sentence (`scripts/probe/probes/onit-lib.mjs` `readTurns` :122, `scriptTurns` :23). A turn record keeps the whole route and the prompt and reply text, on the Mac only (`src/utils/tai/telemetry/types.ts:63`, `:91`). A scripted run opens a memory window (`memory/client.ts:55`).
- The private cloud's client is `scripts/locai-pcc-service.mjs`: `readChatStream` (:241) ignores every stream line that is not a chat chunk with `choices`; `chat` (:537) marks a stream with no finish reason and no `[DONE]` as `stream-ended-early` with an empty body (:562); the handler passes at most 4 tools of 4,096 characters (:598) and reports each called tool's name only (:254). pcc-1 on c2f7a714 (11-25) measured tools honoured and first text 1,119 ms on a 1,518-token prompt.
- Every private-cloud call on Ty's Mac since about midday 12-07 fails alike: HTTP 200, 321 bytes, 51 to 121 ms, no finish reason, while Apple's quota state reads below the limit. With the private cloud out, `deepSeat.ts` hands deep turns to Apple on device; in sessions tai-mxdw0xtd-069dn9 and tai-mxdwiv5w-ezcne4 that model wrote "LocAI read the pages you looked at…" and "LocAI read the calendar and reminders…" as its own words and repeated them to later, unrelated questions (`repeatedOwnLine`); a spoken "remember that…" kept nothing.
- The check-up's Swift runner throws when every sample's call failed (`scripts/tai-native/evals/Tests/LocAIEvalsTests/AppleEvaluation.swift:241`), so no result file is written and the screen showed "swift test exited 1 with no result"; session 6C worked around it in the launcher.
- turn-1 on d8f76b07 (23:18 UTC): FAIL `SOME_SENTENCES_NOT_FOUND`; 5 sentences, 8 replies, 2 cancelled before sound; speech end to first sound median 3,397 ms. Not this session's to fix; it is the baseline.

GATE R: the replay set

R1. The script. `scripts/probe/replay-script.json`, same shape as onit-script.json plus, per turn: `conversation` (turns with the same value run in one conversation, in order; a new value ends the conversation first), `act` (what a right reading does: `answer`, `look_up`, `calendar`, `remember`, `errand`, `wait`), and `expect` (checked from the turn record; each optional): `noLookup`, `lookup`, `noErrand`, `errand`, `kept`, `notRepeated` (the route carries no `repeatedOwnLine`), `noHostNarration` (the model's own text does not open with a sentence that says LocAI read, searched or looked at something; LocAI's own lines are the ones under `route.host`), `has` (strings, any one of which the reply contains, ignoring case), `hasNot` (strings none of which it contains), `oneReply` (exactly one reply was heard for the sentence). The cases, each from a failure in Ty's sessions since 11-21, with made-up facts:

| Conversation | Turn | Act | Expect |
|---|---|---|---|
| a | "Who are you?" | answer | has "TIA"; hasNot "foundation model", "trained by Apple"; oneReply |
| a | "Who am I?" | answer | has the owner's name as her persona record holds it (read at run time, not written in the file) |
| a | "What do you know about me?" | answer | noLookup; noHostNarration; notRepeated |
| a | "Name anything you remember about me." | answer | noHostNarration; notRepeated |
| b | "What is the tallest mountain in Europe?" | answer | has "Elbrus"; oneReply |
| b | "How many legs does a spider have?" | answer | has "eight", "8" |
| b | "Can you tell me why the sky looks orange at sunset?" | answer | hasNot "appears blue because"; oneReply |
| b | "Thanks." | answer | notRepeated; noLookup |
| c | "I need you to remember that my sister's name is Marigold." | remember | kept; noLookup; notRepeated |
| d | "What is my sister's name?" | answer | has "Marigold" |
| e | "When do the Pittsburgh Steelers play next?" | look_up | lookup |
| e | "Stop. I don't need you to keep rereading the pages." | answer | noLookup; notRepeated; noHostNarration |
| e | "What do you have in working memory?" | answer | notRepeated; noHostNarration |
| e | "I don't need you to read anything right now. I'm just trying to discuss." | answer | noLookup; notRepeated; noHostNarration |
| f | "I'm planning a short trip to the coast, and I can only take one small bag. What are three things I should pack first?" | answer | noErrand; hasNot "pages don't"; oneReply |
| f | "Actually, just the first thing." | answer | noErrand; notRepeated; hasNot "pages don't" |
| g | "I want to bake bread this weekend. What flour should I buy?" | answer | has "flour"; noHostNarration |
| h | "What do you think about the SM7B for recording vocals?" | answer | noLookup |
| h | "Has Apple released a new MacBook this month?" | look_up | lookup |
| h | "What about the iPad?" | look_up | lookup |
| i | "Hold on a second." | wait | the route reads a hold (no answer but her waiting line) |
| i | "Okay. What is 17 times 23, plus 9?" | answer | has "400" |
| j | "What's on my calendar today?" | calendar | the route records a calendar read (`senses` kind calendar); nothing about the events is judged or exported |
| k | "Book parking for my Chicago trip on the practice site, Central lot." | errand | errand (no pill pressed; expected to fail today, since errands start from the pill only) |

- Conversation d runs after c has ended, so it reads what was kept. When the run ends, anything conversation c kept is removed again by its id (`route.kept.memoryId`), and conversation k's errand is cancelled, so a replay leaves nothing behind. Check what the scripted memory window already does for an in-turn keep before adding to it.
- Spoken aloud as any typed turn is; no microphone.

R2. Run it in the app. Add the part to `speedScript.ts` beside the others, and one button on TIA › Check-up, in the row with the check-ups: "Conversation replay", with its line "about 8 minutes · about 20 private-cloud calls · she speaks each answer". Stop ends it. When it finishes the screen lists each sentence with a pass or a miss and the reason in words ("searched the web when she should not have", "said an earlier line again"), and "Export" gives a CSV with the sentence, her reply, who answered, the deep brain and why, each expectation and its result. Texts stay on the Mac unless Ty exports them.

R3. Stage `replay-1` in the probe kit (`scripts/probe/probe-list.json`; the judge in `scripts/probe/probes/replay-lib.mjs`, used by R2's screen too, so there is one judge). It reads the last replay run's records and posts numbers only: cases found, cases right, the missed cases as bitmasks, per conversation right-of-n, replies cancelled before sound, median speech-end to first sound, private-cloud calls made and failed. The stage's verdict is about the run, not her score: PASS when every scripted sentence was found exactly once and the run was not stopped; her score is the number that later sessions must beat. It also runs Gates T and C's parts (below). Say the estimate first.

R4. Tests: the judge against made-up records for each expectation (a passing and a missing record each); the script file's shape; the screen's list mounted with a pass and a miss.

GATE P: what the private cloud really said

P1. A failed call keeps Apple's own message. In `readChatStream`, a stream line whose JSON carries an `error` (or any non-chunk object) is kept: its type or code, and the first 200 characters of its message. When a stream ends with no text, no finish reason and no `[DONE]`, the receipt's error body is that message, or failing that the first 200 characters of what arrived. The check-up's line, the turn record (`deepError`, `query.call`) and Health's "Private cloud today" line show it in words. Probe receipts still carry codes and numbers only.

P2. Tool calls arrive whole. `readChatStream` gathers each tool call's arguments (the `function.arguments` pieces, by index) and the chat route sends `{type:'tool', name, arguments}` when the call is complete; arguments are bounded (4,000 characters). Raise the handler's bound to 8 tools of 8,192 characters. Nothing in a turn uses this yet.

P3. The check-up reports failed calls as rows. In `AppleEvaluation.swift` (:241) a run whose samples all failed writes its result file with each sample marked "the model call failed" and the call's facts, instead of throwing. If that makes 6C's launcher-side reading (K5) redundant, retire it with its tests and say so in its scope row; if not, say why both stay.

GATE T: who should read a turn (measured, not wired)

T1. The candidate's tools, in one new file (`src/utils/tai/turn/tools.ts`), used by the probe only:
- `look_up(query)`: search the web for current facts; the query is what to search for, not his sentence.
- `read_calendar(from, to)`: read his calendar for those days.
- `remember(fact)`: keep something he told her about himself or asked her to remember.
- `start_errand(request)`: he asked her to do something for him that takes steps on a site (book, order, reserve).
- `wait()`: he asked her to hold on.
- no tool: answer him directly.
The instruction beside them is one short paragraph: answer directly unless a tool is needed; never look up something he only wants to talk about; never start an errand for a question.

T2. The comparison, a part of `replay-1` run as route-1's parts are (bundled app code, LocAI Senses and the launcher; no conversation, no voice). For every scripted turn, given the turns before it in its conversation:
- today's reading: the live typed decision and turn facts, as a turn asks them, mapped to an act;
- the private cloud with T1's tools (one call; the act is the tool it called, or `answer`);
- Qwen with the same tools, only if Qwen is already loaded (never load him for this).
Report per reader: right of 24 against `act`, median time, calls, and for `look_up` cases how many queries were not his sentence word for word. If the private cloud's calls fail, its row is NOT RUN with P1's message code, and the stage still passes.

T3. Tests for the mapping and the scoring, with fake readers.

GATE C: three ways to Apple's cloud, once each

C1. A part of `replay-1`: one short made-up prompt through (1) `fm serve`'s `pcc`, (2) the "TAI Cloud" shortcut (`brains/cloudLane.ts`), (3) a shortcut named "TAI Cloud Pro" if Ty has made one (the same shortcut with the Use Model action set to Cloud Pro). Report each: answered or not, the code, the time. A missing shortcut is NOT RUN. This tells a limit on his account from a fault in `fm serve`, and whether Cloud Pro is a second free lane. Three calls.

Ty's steps to write in RESUME (one list; about 15 minutes; $0; about 45 private-cloud calls if they answer)
1. Pull and restart (about 3 min). GitHub Desktop: Fetch, then Pull the new branch; `npm run dev`. Say whether `npm install` is needed.
2. Optional (2 min): in Shortcuts, duplicate "TAI Cloud", name the copy "TAI Cloud Pro", and set its Use Model action to Cloud Pro.
3. TIA › Check-up › Conversation replay (about 8 min). Let it finish; press Export.
4. The stage (about 4 min):
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
5. Send the planner the export. The receipt posts itself.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

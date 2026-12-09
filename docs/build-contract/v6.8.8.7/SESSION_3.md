LocAI v6.8.8.7 "Everyday", session 3 kickoff, version 1 of 12-08 10:15: session 2's faults in use, then the paid deep brain. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/inspiring-einstein-cg57ph, tip 2a21eef4 (PR #126; CI green on 01273018, run 47987671840). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.7/PLAN.md, SESSION_2.md, https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S2.md, docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.7/SESSION_3.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

How the session runs
- Four gates: F, L1, L2, L3. One code push per gate, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, and the model-facing registry and completeness tests. A Sonnet agent watches each run to green and fixes by cause if red. Push the next gate only after the last run has finished. Every run here is the whole lane.
- **If the session runs long, L3 is the gate to leave out, whole, and say so.** Do not thin L1 or L2 to fit it.
- Rule 19: code you remove takes its tests with it, in the same push.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to any paid provider from the container or CI: every paid test uses a stand-in.
- Scope honesty: closing message and https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S3.md carry one row per item: built as written / built differently (how, why) / not built (why). A missing row reads as not built.
- **Ty is not a programmer. Everything addressed to him is in plain words:** no file names, function names, codes or abbreviations in his steps or questions unless he must type them. Each question: one plain sentence, the default taken, what he would notice, a one-line example.
- Your closing message repeats Ty's steps in full, one list, each command in its own code block, with minutes, private-cloud calls and dollars per step. He edits no file and types no SHA.

Standing limits
- No bolted-on patches (house rule 21). No word or phrase lists to read what Ty means. No baked replies. Nothing personal leaves the Mac without his say-so: **every source the paid brain could see is off until he turns it on.** Made-up data only. Nobody but the CI VM is on Ty's Mac.
- `LIVE_DEEP_TOOLS` stays false and `LIVE_TURN_ARRANGEMENT` stays `split`. Ty's replay decides them after this session.
- TIA herself stays free: the paid brain is a brain he chooses, never a default, and never chosen for him.

What Ty's use of session 2 showed (tip 2a21eef4, 12-08 morning; conversation tai-mxes971b-8j8txj; replay-1 receipt; his screenshot)
- The chip read "285 of about 140". `scripts/locai-pcc-account.mjs:92` counts every logged row as used, the calls Apple refused included; `answered` is computed beside it and unused.
- The replay and the private-cloud check-up were refused: "sleep, check-ups and probes have 0 of their 40 left in the last 24 hours". The budget did what it was built to do with 12-07's checks in the window; there is no way for him to say "run it anyway".
- **The private cloud was not at its limit this morning. Every call got HTTP 503: "Model 'pcc' is unavailable: Private Cloud Compute is not available in this context. Please use the Terminal app."** That is the refusal `isContextRefusal` (`scripts/locai-pcc-service.mjs:119`) recognises when fm serve starts; in use, nothing acted on it: each deep turn tried the private cloud, failed in about 10 ms, and Cloud Pro answered (`deepWhy: pcc-error`), with LocAI's line "Apple's private cloud didn't answer that, so Cloud Pro is answering."
- The depth chart worked: Cloud Pro answered six deep turns.
- "Who are you?" → "I am a large language model, developed by Apple." (Apple's light seat; carried: it is what "deep brain first" is for.)
- **A yes to her offer was searched as his words.** She asked "Would you like me to look it up for you?"; "Yes, please…" was searched as "Yes, please" (`lookup.source: as-heard`). The query writer is the private cloud only (`src/utils/tai/browser/queryWriter.ts:33`, `LIVE_QUERY_WRITER = 'pcc'`); when it fails the search is his sentence as heard. Before that, a question was searched as his whole sentence, found nothing, and she offered to "look it up" as if she had not; after it she said "the pages still don't mention that" three times.
- replay-baseline: the 12-07 run re-scored with the stricter judge is **20 of the 24 it holds** (4 new cases not in it): misses identity, the keep, `fromMemory`, the errand.

Ty's rulings (12-08)
- An owner override on a refused check: yes.
- Conversation's reserve: **more than half** of each route's limit. These holds are temporary; once she is settled he wants everything that is not sleep's kept for him.
- Every private-cloud and Cloud Pro call is tracked, logged and kept, and he can see how many ran on any day and in any session, somewhere that is not her main stage (the chip is fine).
- Session 3 starts today.

GATE F: session 2 in use

F1. The count is of calls Apple answered. Refused calls are shown beside it, never added in ("62 answered in the last 24 hours, of about 140 · 9 refused"). The reserve and the budget read the answered count.

F2. Conversation's reserve is a share of each route's limit, 55% (77 of about 140; 28 of about 50), named in one place so it can be raised later.

F3. "Run it anyway." A check the budget refuses (not one Apple's limit refuses) shows what it would spend and what would be left for conversation, and a pill to run it that once. The run is logged as his override.

F4. He can see the use. TIA › Check-up › Health gains "Private cloud use": one row per day for the last 30 days and one per conversation today, each with answered and refused calls by route (private cloud, Cloud Pro) and by what they were for (conversation, sleep, check-ups and probes, overrides), with an export. The chip's detail leads there. Nothing on her main stage but the chip.

F5. "Not available in this context" in use. When a live call gets that refusal, the launcher treats the private cloud as down, not as a failed answer: it starts its route choice again (the Terminal window), once; the deep seat sends nothing more to it until the launcher says it is up; the chip and Health say in words that the private cloud's Terminal window is not open and that LocAI is reopening it, or what he can do. It is not counted as a refusal for a limit.
**Addition to Gate F5. The launcher's own route-proving call at start (becameReady, purpose test, scripts/locai-pcc-service.mjs) is not a check: give it its own purpose, never budgeted and never held back by the reserve, at most one per route per start, logged and shown in the use view under its own name. A route is never marked proved by a call that did not reach Apple. Cause on 12-08: with checks at 0 of 40, mayCall refused the proving call, the refusal was not a context refusal, and the route stayed on the first one, so the "LocAI private cloud" window never opened and every private-cloud call got HTTP 503. Test: with the check budget spent, a start still reaches the window route.

F6. One way to decide what to search for, on whoever can answer. The query writer is asked of the first brain in the depth chart that can answer now (private cloud, Cloud Pro, the paid brain when he has chosen it); if none can, Apple's typed writer (`QUERY_WRITERS` `apple`) is asked. His sentence as heard is searched only when the writer says it is a question to search as asked; a yes or a "try again" with no writer's answer searches nothing and she says she could not look it up just now. When a search has just run, the answering brain is given, as data, what was searched and that it found nothing she could use, so it does not offer the same search again.

GATE L1: the paid deep brain: the card and the seat (route A; the homework below was read on 12-06 and checked again at 2a21eef4)

- The seat: `src/utils/tai/brains/deepSeat.ts`. `DeepBrain` is `'pcc' | 'qwen'`; `DeepAnswerer` `'pcc' | 'qwen' | 'cloud-pro'`; `chooseDeep` (:96) is pure; the seat is built in `src/utils/tai/host.ts:119` from `responderOf(transport, manifest)`. `qwenResponder.ts` has three transports (`qwen-local`, `pcc`, `cloud-pro`, :182); Cloud Pro was added in session 2 as a transport that gets exactly what the private cloud gets (`brains/cloudPro.ts`). **The paid brain is a fourth transport on that pattern**, so its prompt (persona, memory pack, turns, working line, what LocAI read) is built by the same code as the private cloud's, minus what L2 withholds.
- The engines exist and have never been called from TIA: Claude `src/utils/anthropic.ts:532` `sendClaudeMessage` (streams, abort, each hosted tool its own switch, client tools through `onClientTool`, refuses settings the model's record does not allow); Gemini `src/utils/geminiTurn.ts:186` `geminiTurn` (key, model, `credentialTier`, thinking level, tools, stream, abort). Both send through the inference broker with `trace.budget`.
- The broker: `src/utils/inferenceBroker.ts`. `BudgetRef.mode: 'advisory'` (:37) meters every send and never refuses one: that is "no spend limit, a true record".
- Names reach every screen through `brains/deepBrainNames.ts` and `conversationBrains.ts` `brainOfTurn`.

L1.1. The Deep brain choice offers every Gemini and Claude model LocAI holds a record for, each with its own settings from that record (output, thinking or effort levels, default), on one card built on the rail's brain cards, in Gemini's cobalt and Claude's Clay. Gemini 4 Hydrogen is the pre-selected model inside the card; the seat's default stays the private cloud. Pills and toggles; no dropdown.
L1.2. Choosing a paid model is for this run of LocAI only: it is never written to `locai:tai:deep-brain:v1`, and choosing it does not turn the private cloud off (`saveDeepBrain` also sets the Apple Cloud consent today: keep them apart).
L1.3. In the depth chart: when he has chosen it, the paid brain answers deep turns; when it cannot (no key, an error before any word, a source L2 withholds), the chart goes on as session 2 built it (private cloud, Cloud Pro, his choice) and LocAI says so once. When the private cloud cannot answer and he is asked, the pills are "Try again", "Ask Qwen" and "Ask" with the paid model's name; she says which brain is answering before it answers.
L1.4. Money. Every paid turn goes through the broker with an advisory budget and records its model, tokens and cost on the turn; the chip on TIA's tab shows the session's spend beside the private-cloud count while a paid model is chosen; every "$0" line anywhere stays true. The Gemini key is Accounts › Gemini with `credentialTier: 'paid'` on his word, kept as one setting he can see; the Claude key is Accounts › Claude. The launcher holds no key: the page makes the calls.
L1.5. Her voice is her own (Pocket), whoever answers. Apple on device still decides and answers light turns.

GATE L2: what the paid brain may see

- Privacy follows a turn's `restrictedSources`, packed by `cloudSafeHistory` (`src/utils/tai/sourcePolicy.ts:48`). Five sources are marked today: Mail, Reminders, Contacts, the Shelf, Hands. The lane table is `SOURCE_CLOUD_PERMISSIONS` (`brains/cloudLane.ts:37`).
L2.1. Mark the rest on the turns that carry them: Calendar, Notes, Spotlight results, desk and screen descriptions, pictures and looks, errand records, and her memory of him.
L2.2. Each source's ability card in Abilities gains one toggle, "The paid brain may see this", off. Her memory of him has its own, off. The private cloud and Cloud Pro are untouched.
L2.3. A turn that needs a source he has left off is answered by the next brain in the chart that may see it, and LocAI says so once in its own marked line. Earlier turns that carried a withheld source are left out of what the paid brain is sent (`cloudSafeHistory` with the paid lane's row).
L2.4. A turn's record carries which brain answered and which sources it was sent, so the use view and a later lesson can tell.

GATE L3: its tools (the gate to leave out if time runs short)

L3.1. Each chosen model's own tools, from its record, as toggles under the card, all off (web search, URL or page reading, code execution and the rest; computer-use tools are not offered in this build). On, they are passed to the engine; a tool's cost shows in the turn's receipt.
L3.2. With `LIVE_DEEP_TOOLS` on (it is not), the paid brain is given the five tools of `src/utils/tai/turn/tools.ts` as the engine's client tools, run by `turn/deepTools.ts` as the private cloud's are. Tests with a stand-in engine.

Ty's steps to write in RESUME (plain words; about 15 minutes; a few cents; about 30 private-cloud calls)
1. Get the new code and restart (3 min). Check that a Terminal window named "LocAI private cloud" is open afterwards; if LocAI says it is not, send a screenshot.
2. TIA › Check-up › Conversation replay › "Deep brain first, with tools" (8 min; about 28 calls). If it says the budget is used, press "Run it anyway". Press Export when it finishes.
3. The stage (1 min; no calls):
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
4. One paid conversation (3 min; a few cents): choose a paid model on the Deep brain card; ask one question that needs thinking; turn on one source for it in Abilities and ask about that; ask about a source that is still off and hear who answers. End it and export.
5. Look at TIA › Check-up › Health › Private cloud use and at the chip: say whether the numbers match what you did. Send the planner both exports.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

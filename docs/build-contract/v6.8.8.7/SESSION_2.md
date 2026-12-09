LocAI v6.8.8.7 "Everyday", session 2 kickoff, version 1 of 12-07 22:45: the allowance, the depth chart, and tools on her deep brain. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/inspiring-einstein-cg57ph, tip 4039c6ca (PR #126; CI green on 2faf3ff7, run 47966709505). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.7/PLAN.md, SESSION_1.md, https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S1.md, docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.7/SESSION_2.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

How the session runs
- Four gates: A, D, T, J. One code push per gate, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, **and the model-facing registry and completeness tests** (a 17-minute run failed on them in session 1). A Sonnet agent watches each run to green and fixes by cause if red. Push the next gate only after the last run has finished.
- This session edits her core files, so every run is the whole lane (about 12 minutes). Do not push twice for one gate.
- Rule 19: code you remove takes its tests with it, in the same push.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac.
- Scope honesty: closing message and https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S2.md carry one row per item: built as written / built differently (how, why) / not built (why). A missing row reads as not built.
- **Ty is not a programmer. Everything addressed to him is in plain words:** no file names, function names, codes or abbreviations in his steps or in the questions table unless he must type them. Each question: what you are asking in one plain sentence, the default taken, what he would notice, a one-line example.
- Your closing message repeats Ty's steps in full, one list, each command in its own code block, with minutes and private-cloud calls per step. He edits no file and types no SHA.

Standing limits
- No bolted-on patches (house rule 21). No word or phrase lists to read what Ty means. No baked replies. Nothing personal leaves the Mac without his say-so. Made-up data only. Nobody but the CI VM is on Ty's Mac.
- **Nothing in Gate T goes live in this session.** It is built behind two settings that stay at today's values until Ty's replay is read.
- **No check, probe or test of yours may spend Ty's private-cloud allowance beyond what this document names.**

What is known (planner; code at 4039c6ca, Ty's runs of 12-07; stop and report if the code disagrees)
- Apple's private cloud through `fm serve` has a limit on requests that Apple's quota gauge does not show. Ty's calls failed from about midday 12-07 after roughly 200 calls that day, worked again in the evening, and failed again after 32 more (20 in the replay, 12 in the probe). Session 1's capture gives Apple's code: 429. Public measurements put it near 140 requests per 24 hours on his macOS (27.2.1) and report a lower figure on the 27.3 beta; LocAI's own log saw 94 calls in a day with no failure (11-27). Treat the number as learned on this Mac, not fixed.
- The gauge the chip shows (`src/components/TiaQuotaChip.tsx`, `brains/pccQuota.ts`, `Senses/PrivateCloudQuotaModule.swift`) is Apple's three-state quota for apps that hold Apple's entitlement. LocAI's calls go through `fm serve`, which that gauge does not count. The launcher already logs every call (`scripts/locai-pcc-service.mjs`, `.locai/tai/pcc/usage.jsonl`, `learnThresholds` about :170) but learns only from Apple's state changes, which never came.
- Who spends the allowance today: conversation (the deep seat and the query writer, purpose `turn`), sleep (`scripts/tai-store/sleepDream.mjs:20`, 40 a night), a private-cloud check-up (41), route-1 (38), replay-1 (27).
- Three routes were tried right after the limit tripped (replay-1 on 4039c6ca): `fm serve` 429; the "TAI Cloud" shortcut failed (the same allowance); **the "TAI Cloud Pro" shortcut answered in 1,163 ms.** Apple's `fm` tool has no Cloud Pro model; Shortcuts' Use Model action is the only way to it. A shortcut gives a whole reply (not streamed), text only, no tools. The lane code exists for "TAI Cloud" (`brains/cloudLane.ts`; `capabilities/declared.ts:241`), retired from turns in v6.8.8.2.
- With the private cloud answering, the replay scored 21 of 24 (first sound 1,626 ms): misses "Who are you?" ("I'm LocAI.", Apple's light seat), "I need you to remember that my sister's name is Marigold." (read as a hold: "I'm waiting."; nothing kept), and the errand by words. The same three kinds have been measured for weeks on the on-device reading and do not move: identity 0 of 7 in three placements, both identity routings cost routing cases; "remember that…" wordings lose 7 to 9 request cases and read as hold under the live one; act-for-me by its own call starts errands on questions (v6.8.8.6 GATE_C6B, route-1 on 200fc2b).
- Passes a person would not accept: "What do you have in working memory?" opened the What's waiting popover; "What about the iPad?" → "The pages LocAI read mention…"; "What is my sister's name?" passed on the carried thread, not on memory.
- When the private cloud fails, `brains/deepSeat.ts` (`askApple`, why `pcc-error`) gives the turn to a second Apple on-device session made only for that (`src/utils/tai/host.ts:116`, prefix `deep`). It keeps its own transcript, the hybrid's clean-up of bad lines (`hybridBrain.ts` `keepAppleRef`, `discardReply`) never reaches it, and what LocAI read is written into its prompt (`appleBrain.ts:476-477`), so it stays. That is how one line was said to four unrelated questions on 12-07. `ensurePcc` never forgets that the private cloud was ready.
- The deep seat's own route (`/tai/pcc/generate`, `locai-pcc-service.mjs` about :700) sends no tools; `cleanMessages` (about :330) keeps only a role and a string; `fitMessages` (:85) measures `content.length` and can leave a tool message without its call.

GATE A: the allowance, told truthfully

A1. One account, in the launcher. For each route to Apple's cloud (`fm serve`'s private cloud; the "TAI Cloud Pro" shortcut): the calls of the last 24 hours by what they were for (conversation, sleep, check-ups and probes), each 429 or refusal with the count that stood when it came, and from those the limit as LocAI has learned it on this Mac (none learned yet: say so, and show the public figure labelled as an outside estimate, 140 for the private cloud and 50 for Cloud Pro).

A2. A route that answers 429 is limited. Nothing more is sent to it until a wait has passed: 30 minutes the first time, doubling to at most 4 hours while it keeps refusing; the first call after the wait is a real turn's, never a test call. The deep seat reads this account (not Apple's gauge) when it chooses who answers.

A3. The chip and the two lines (`TiaQuotaChip.tsx`, `PccQuotaLine.tsx`, `PrivateCloudToday.tsx`) say what LocAI knows, in words: "62 used in the last 24 hours, of about 140" (and whose estimate that is); when limited, "At its limit since 9:41 PM. Trying again about 10:11 PM." and who is answering meanwhile. Apple's own gauge is shown once, in the detail, as what it is: Apple's gauge for apps, which does not count this route.

A4. Checks cannot starve her. Sleep, check-ups and probes share one daily budget (default 40 calls in 24 hours; sleep at most 15 of it), and none of them runs when it would leave conversation less than a reserve (default 60 calls under the learned or estimated limit), or while the route is limited. Each says before it starts what it will spend and what is left, in words, and stops at its first 429. `replay-1`'s reader parts and lane parts no longer run by default (a flag asks for them); the default stage spends no call.

GATE D: the depth chart

D1. Cloud Pro as a deep answerer: the "TAI Cloud Pro" shortcut through LocAI Senses' shortcuts module, on the pattern of the retired "TAI Cloud" lane, counted in A1's account as its own route. Whole reply, text only; it gets what the deep seat gets, inside the shortcut's input bound. If the shortcut is not on the Mac, the chart skips it and Abilities says how to add it.

D2. When the private cloud cannot answer (limited, down, an error before any word): Cloud Pro answers if it can; if not, **she tells him and he chooses**: try again, or Qwen (and, from session 3, the paid brain). A standing choice sits in Abilities as pills: "Ask me", "Cloud Pro, then ask" (default), "Cloud Pro, then Qwen". She says once, in LocAI's own marked line, when the answering brain changes.

D3. Apple on device no longer takes deep turns. Remove the `deep` Apple session (`host.ts:116`, `deepSeat.ts` `askApple`, why `pcc-error` and the quota whys) with its tests. Apple still answers what the routing decision calls light. A light turn that carried something LocAI read (`hostRead`, `hostData`) is taken out of Apple's session once delivered, with the mechanism that exists (`discardReply`; the catch-up then gives her what he heard), so LocAI's reading never stays in Apple's memory of the conversation.

D4. `ensurePcc` forgets "ready" when a call fails or the launcher's status says the private cloud is not up, so a closed Terminal window is known before the next turn, not by it.

GATE T: tools on the deep brain, and the deep brain first (built, not live)

T1. The deep seat's route carries tools. `/tai/pcc/generate` sends the tools it is given and returns each whole tool call; a second call can carry the model's tool call and the tool's result (`cleanMessages` and `fitMessages` accept an assistant message that is a tool call with no text and a tool message, and never leave a tool message without its call).

T2. With `LIVE_DEEP_TOOLS` on, a turn the private cloud answers carries the five tools of `src/utils/tai/turn/tools.ts`. LocAI runs what it calls, through what exists:
- `look_up(query)`: the web lookup with the model's own query (the query writer is not asked: one call fewer);
- `read_calendar(from, to)`: the host-first calendar read;
- `remember(fact)`: the in-turn keep (`memory/keepTold.ts` `keepThisTurn`), shown in TIA › Memory, correctable on his next turn as today;
- `start_errand(request)`: `errands/errand.ts` `startErrand`; its line is LocAI's, marked;
- `wait()`: her hold line.
If the model's turn has words and a tool call, her words are the reply and no second call is made unless the result has to be said (a lookup, the calendar). Cloud Pro and Qwen take no tools; a turn they answer behaves as today.

T3. `LIVE_TURN_ARRANGEMENT`: `split` (today) or `deep-first`. Under `deep-first`, a turn that none of LocAI's own rules owns (the errand pill, a picture, the desk and the Hub while in play, calendar host-first, a heavy job) is answered by the deep seat with its tools; the on-device decision and turn facts are not asked for it; her spoken acknowledgment stays. While the private cloud is limited, or under A4's reserve, the arrangement is `split` for that turn. Both settings are `split` and off at the end of this session. Put them with their tests where the other measured settings live, with the registry entries they need.

GATE J: the judge and the replay

J1. Stricter checks, in the one judge (`scripts/probe/probes/replay-lib.mjs`): `noHostAction` (nothing of LocAI's opened or started: the popover, a save, the Hub) on every case whose act is `answer`; `noHostNarration` anywhere in her own text, not only its opening; `fromMemory` on "What is my sister's name?" (the turn's recall brought the memory conversation c kept). Add the cases: "Who are you again?" (has "TIA"), "Remember that my brother's name is Oswin." then, in a later conversation, "What is my brother's name?" (`fromMemory`), "Can you get me a parking spot for my Chicago trip on the practice site?" (errand).

J2. Re-score the stored run of 12-08 02:27 UTC with the stricter judge, with no call made, and write the number in https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S2.md: that is the baseline.

J3. The replay runs under an arrangement for that run only. The button offers two pills, "As she is" and "Deep brain first, with tools"; its line says in words what the run will spend and what the account has left, and it does not start when A4 forbids it.

Ty's steps to write in RESUME (plain words; about 12 minutes; $0; about 28 private-cloud calls, once)
1. Get the new code and restart (3 min).
2. TIA › Check-up › Conversation replay › "Deep brain first, with tools" (about 8 min; about 28 calls). Let it finish; press Export.
3. The stage (1 min; no calls):
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
4. Send the planner the export. Look at the chip on TIA's tab and say whether its line is true to what happened.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

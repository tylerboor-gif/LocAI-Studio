LocAI v6.8.8.8, session 7 kickoff, version 2 of 12-12 10:25 ET (replaces version 1 of 09:43): her commands on this Mac with no private-cloud call, proven on sentences nobody tuned on and live behind his switch; and, beside it, one way of saying a date. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/keen-faraday-rs7esi, tip d896dcc0 or session 6's closing paperwork after it (session 6: Gates D and T pushed; Gate G part built as work in progress: G3, G4, G6's live path, G7). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.8/SESSION_6.md and GATE_S6.md, docs/PROBE_KIT.md, docs/LocAI_CODEMAP.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_7.md; your report is GATE_S7.md, one row per item, each DONE with its file and line or NOT DONE with the reason; a missing row is a failed build. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

Two tracks run side by side on different files. Track 1 (you): commands on device, Gates V, A, O, L. Track 2 (an Opus sub-agent you brief with Gate S's rows, its own Sonnet for tests): dates. Neither waits for the other.

What Ty measured on d896dcc0 (12-12; receipt on issue #101 of 14:36 UTC; the answers file of that run, read sentence by sentence)

| candidate | commands right of 51 | false starts of 34 | first question |
|---|---|---|---|
| plain | 17 | 34 | 782 ms |
| fewer | 21 | 33 | 729 ms |
| tools | 44 | 31 | 2,094 ms |
| gated | 35 | 9 | 452 ms |
| agreed | 1 | 0 | 695 ms |

What the answers show:
1. The reader works since D6: apps 6 of 6, shortcuts 5 of 5, browser 9 of 9, timers 10 of 11, named plays 5 of 6. Alone it calls a tool on 31 of 34 sentences that must not act.
2. The collapse was session 5's wording of the first question: today's text 34 false starts warm and cold; lean 28; the text of 0a94d4ad 8, with the kind right on 22 commands.
3. The yes or no, worded lean (`actQuestionLean`): yes on 46 of 51 commands, 6 false starts, 484 ms median. It said no to c10, c12, c24, c28, c29 (two of them ask the time left).
4. `talkQuestion` (the second opinion of `agreed`) said true on 49 of 51 commands: a question from the negative side. It goes.
5. What the reader invents is not in his sentence. Every wrong thing it named on a sentence that must not act was a name he never said (a song, a shortcut, an address). Holding each thing the reader says he said to his own words, simulated on the file with the lean yes or no and the tools reader's answers: 41 acted, 38 right, 0 false starts, and no right command refused. The three wrong: c07 (resume read as pause), c16 (Spotify for a play that named no app), c23 (the timer right, its label left out).
6. Also requiring the 0a94d4ad kind question to name the same family as the tool called: 27 acted, 25 right, 0 false starts. Safer in principle, a third fewer commands, one more question.
7. Both were worked out after seeing these 97 answers. One sentence shows the risk: n19 passed the yes or no and gave a search whose word was his; it was refused only because the reader also invented a second call. So neither arrangement is believed until it holds on sentences it was not chosen on.
8. Two calls in one answer arrive 0 to 1 ms apart (all 22 in the file), and `commandRead.ts:414` keeps arrival order: tools had both commands right and reversed on 7 of 12.
9. Session 6's check "a search names a browser or an engine" refused c39, a right command that asks for the search to be pulled up. The planner's G4 row left out "or asks for it opened". A check states facts; it does not decide again what he meant.

Session 6 as left: Gate T (T1 to T4) is pushed and compiled on his Mac and not yet tried by him. Gate G's G1, G2, G5 were not built.

How the session runs
- Track 1: Gates V, A, O, then the PAUSE, then Gate L on Ty's word in this same session. Track 2: Gate S, pushed when whole.
- Pushes [Ty 12-11, 12-12]: push every gate the moment it is whole, marked [skip ci]. Nobody waits on CI: a skipped push starts no run and cancels none. One push runs CI, the one before the PAUSE; the PAUSE's steps go into RESUME in that same push and Ty may start at once (his Mac compiles LocAI Senses itself; RESUME tells him to stop and send a screenshot if the stage says the Mac apps failed to build). A Sonnet agent reads the run when it ends; a red run is fixed in the next push.
- Tests are written and run by a Sonnet agent while you write the next gate's code; you read back failures only.
- Diagnose the glue before the model: never write that the on-device model cannot do a thing until the rendered question, the schema as Swift builds it, the answer cap and the raw answer against the reading have been read for the failing sentences.
- Text for the on-device model is short, positive and said once; no rule in both the instructions and a field's description; no new wording live unmeasured against the wording before it in the same run.
- Any change to a `decide` or tool schema is made on both sides in the same commit: the TypeScript that builds it, the Swift that makes and decodes it, the reader, the stand-in. Say which Swift this run's CI did not compile.
- What a model is sent is proven at the engine's seam through the app's own chain (rule 22). Rule 19: removed code takes its tests. Rule 21: no bolted-on patches.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only. Nobody but the CI VM is on Ty's Mac.
- No word or phrase lists to read what Ty means. No baked replies. No sentence from the samples, the replay or his conversations in any text a model reads.
- Ty is not a programmer. Plain words; each step names the page, the tab, the control and the line on screen that proves it; minutes and private-cloud calls first.

GATE V: a second set nobody tunes on (first, before any wording is touched; push [skip ci])
- V1. `scripts/probe/command-samples-held.json`: new made-up sentences in the first set's shape and proportions: 51 commands over the eight kinds, 34 that must not act, 12 with two commands, the same made-up shortcuts, browsers, installed apps and timer states. Written by a Sonnet agent given the first file's `about` text and the kinds, that has not read commandRead.ts. At least eight of the 34 are sentences that talk about a thing by a name that is also something she could act on (an app, a shortcut's subject, a site, a song), since that is where a reader's words are his and the act is still wrong.
- V2. The held set is measured and never tuned on: no wording, schema or check changes because of a held sentence. A test fails if a held sentence's text appears in src/ or in any text a model reads. The probe reports the two sets apart.
- V3. In the first set, c39 stays as it is (9 above is fixed in the check, not in the sample). No sentence of the first set moves in this session.

GATE A: one gate, one reader, LocAI's checks, measured two ways (push [skip ci])
- A1. His words hold what she acts on. In `commandOfReading`'s one place, beside session 6's checks: everything the reader says he said is in what he said. An app's name, what to play, a search's words, an address's site: each of its words is a word of his sentence. A shortcut: its name and his sentence share a content word, by LocAI Senses' own tagger (`language.contentWords`, as `scripts/tai-store/memory.mjs` `sharesContentWord` does for recall); no list of words. A reading that fails is not a command: the turn goes on with `tried`, and the record says which word was not his. Every brain's Mac calls pass the same place (the deep brain's too). Apply A1 grounding to the on-device command read only (never block the deep brain's multi-turn tool calls, which legitimately resolve pronouns and normalize names from conversation history). For open_app, allow an installed-app alias match (e.g., 'Chrome' → 'Google Chrome'). For shortcut content-word overlap, either pre-tag approved shortcut names once when loaded and add contentWords to fixture-senses.mjs, or use a pure local word-overlap check so commandOfReading adds zero IPC latency.
- A2. The check for a search (9 above): a search needs words; a page needs an address. Nothing in the checks asks again whether he named a browser. Keep the on-device search check requiring a named browser or search engine—in d896dcc0, that check was the only guard that stopped n25 ('Look up how to descale a kettle online') from falsely opening a browser on gated. Letting c39 fall through to the deep brain is preferable to false-starting on web-lookup questions.
- A3. The arrangement, two forms built on the same parts and both measured on both sets in one run:
  - `simple`: the lean yes or no on its prewarmed session; on yes, the reader; then A1, A2 and session 6's checks.
  - `strict`: the same, and at the same moment as the reader the 0a94d4ad kind question (the collapse step's `then` arm, word for word); a command only when it names the family of the tool called.
  - For each, the reader both ways: the tools session free to call or not, and in Apple's required mode.
  That is four rows per set. The receipt names, by this rule set before the run: the form to use is the one that acts on the most commands among those with no false start and no wrong action on the held set and on the first set; if none has both, the one with the least harm, and no kind goes live from it without Ty. 4 forms across 194 sentences (both sets) may exceed 12 minutes; print elapsed time per form and split into two commands (held set vs. first set) if total runtime approaches 15 minutes.
- A4. The reader's slips, each at its cause, each measured on the first set against today's answer in the same run: a named play's app is optional and absent means Music (c16); the two media tools say once, in their own descriptions, what tells them apart (c09). The yes or no gains nothing it does not need: one arm adds the time-left case to its one sentence, measured beside today's lean (c28, c29).
- A5. The losers go from the app with their tests (rule 19): plain, fewer, tools alone, gated alone, agreed and `talkQuestion`. The probe keeps the arms that need no app code path, for auditioning another local model later; say which.
- A6. Prewarm that holds: in session 6 the two-question candidate ran warm on 3 of 97. Find why at `putWarm` and `takeWarm` when two keys are taken in one turn, and fix that cause; the receipt says how many of each question ran warm. Check AppleModelModule.swift case "decide": on d896dcc0 agreed c04, a thrown apple-model-error skipped putWarm and left TaiMacCommandTalk cold for the remaining 93 sentences. Replenish the warm slot in a defer (and audit two-key contention).
- A7. The bar per kind and per set, in the receipt: a kind passes when no false start named it and it had no wrong action on either set, and the yes or no adds under 500 ms median to a sentence that must not act. A timer of the right length whose label was left out is reported apart and is not a wrong action.
- A8. Live behind his switch: `TRIAL_COMMAND_READ` is the arrangement the rule names; `TRIAL_COMMAND_KINDS` empty until his numbers; the switch's line on TIA › Check-up says in plain words what it does now.

GATE O: his order (push with CI; then the PAUSE)
- O1. Two calls in one answer run in his order. Cause: 8 above. First, the order the model wrote them, from the session's own record of the turn's tool calls in LocAI Senses, sent with the calls. If his SDK gives none: the order in which each command's own words (A1's) first appear in his sentence; when that cannot tell (a command with no words of his), only the first is run on device and the turn goes on to the deep brain with both as `tried`. The stand-in delivers the second call first to prove it.
- O2. Read `turn/deepTools.ts` and each engine's parse and say in the row what order the deep brain's two calls keep; fix it the same way if it is arrival order.
- O3. The receipt says the time from his sentence to the command in hand, and the time added to a sentence that must not act, per form.

GATE S (track 2): one way of saying a date [T 12-09: full day and month names]
- S1. One function words a date for her to say or show: the full weekday and month, the day, the year only when it is not this year, the time when there is one; and one for a range. In `src/utils/tai/` where the others can import it.
- S2. Every place that words a date itself uses it (read at d896dcc0): `origin/approvalSummary.ts:6, 16`; `scribe/minutes.ts:154`; `scribe/scribeIntent.ts:53`; `scribe/minutesDelivery.ts:164`; `capabilities/verifiedMemory.ts:14`; `capabilities/appleTools.ts:66`; `senses/readers.ts:158`; `senses/calendarRange.ts:13`; `errands/days.ts:26`; `senses/hostFirst.ts:51`; `senses/calendar.ts:36, 37`; `save/saveThis.ts:75`; `memory/handoverNote.ts:55`; `brains/pccQuota.ts:93`; `brains/pccServe.ts:56`; `brains/pccAccount.ts:62`. A place whose text is a file name or a stored key keeps its form; say which and why. A test fails when a date is worded anywhere else in `src/utils/tai/`.
- S3. What a model is sent changes with it (the handover note's day, the calendar read's lines): the model-facing-text registry entries follow, and the replay's judge is checked against the new wording so no case turns on the old one.
- S4. Push [skip ci] when whole; its files are not Track 1's. PAUSE step 5 is its look.

PAUSE: Ty's steps (write in RESUME; about 30 minutes; at most 8 private-cloud calls)
1. Get the code and restart.
2. The probe's one command: both sets, four rows each, on this Mac only, no private-cloud call; "Post it?"; send the answers file.
3. Gate T, never yet tried, trial switch off, Apple + Private Cloud, Start fresh: the same named play twice; a browser he names and a search in it as one sentence; an artist whose track will not play on this Mac. Export. (About 4 calls.)
Then the builder reads the receipt and the file, sets `TRIAL_COMMAND_KINDS` to the kinds that passed A7 on both sets, pushes [skip ci], and writes step 4:
4. Trial switch on, Start fresh: one sentence for each passing kind, then two that must not act (a question about a timer, a remark about music). The chip's private-cloud count should move only on the last two. Export.
5. "What's on my calendar tomorrow?" once: she says the day by its full name.

GATE L: on Ty's word after step 4, in this session
- L1. For the kinds he rules live: `LIVE_COMMAND_READ` is the arrangement and `LIVE_COMMAND_KINDS` those kinds; the trial switch and the chip's note go; the word rules a live kind replaces go with their tests (`senses/calendarIntent.ts` `calendarCreateRequest`, `reminderCreate.ts`'s recogniser, their `with…Requests` word rules; the drafts stay) only if calendar event and reminder are among them.
- L2. For the rest: they stay on the deep brain; GATE_S7 says per kind what missed, from the file.
- L3. Stale text named in the planner's PART147 §693 is corrected in the files this session touched. Session paperwork: RESUME, BUILD_STATE, CODEMAP, PROBE_KIT, TEST_DISPOSITION.

Carried, not in this session: the teacher (Gates M, M2), next; her hands in apps; the rest of how she speaks (speed) and the close; `triggers/nextConversation.ts`'s four patterns; a local-model audition on the probe's kept arms.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

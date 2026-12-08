LocAI v6.8.8.6 "Errand", session 4 kickoff, version 1 of 12-05 22:41: conversation carries, learning evidence, the heavier overnight step, a morning report. Repeat this line as the first line of your first reply.

Work on the build's branch, claude/exciting-lovelace-bouhrn (sessions 1 to 3 are on it; tip 14e4520b; Ty has it pulled). If this session gave you another branch, check that one out and push to it instead.

Read docs/HOUSE_RULES.md, RESUME.md, docs/LocAI_CODEMAP.md, docs/DESIGN_RULES.md, docs/build-contract/v6.8.8.6/PLAN.md, and GATE_C.md's questions. Save this message as docs/build-contract/v6.8.8.6/SESSION_4.md and push it with the skip marker.

Ty is asleep while you build. Nobody answers questions tonight. Take your default on everything, write it down, and finish. He reads the result in the morning, so Gate M (the morning report) matters as much as the code.

Where things stand (Ty, 12-05 22:36)
Session 3's CI is green. "Conversation feels like it's finally locking in."
route-1 on 14e4520b: the live arrangement is 47 of 61. That is the floor.
turn-1 on 14e4520b: FAIL SOME_SENTENCES_NOT_FOUND; 8 replies for 5 sentences; 3 replies to fragments. Smart Turn was asked 9 times, scored 3, timed out 5: its answers take 80 to 104 ms and the wait is 100 ms.
In his own conversation, "Yes, please. Keep going, please." was read as a hold three times and got silence each time; the turn waited 36.7 s. "Okay, carry on from where you were." resumed her cut reply correctly.
His rulings on session 3's questions: all the builder's defaults stand, except the flour question, where he wants a fix (S5).
He has not used her for days while the Hub was built, and probe conversations are skipped by her memory-making on purpose (scripts/locai-tai-services.mjs:266). So her memory and sleep have had little to work on. That is expected, not a fault.
How you work, all session
You write code. Sonnet agents map code, write and run tests, register them, write the gate reports and read CI. Use them for every read you do not need in your own context.
Push at the end of every gate, with the skip marker. The session's last push carries none anywhere in its message: commit, run node scripts/preflight.mjs --runs-ci, then push, so the CI Mac runs once.
Inside a gate: npx tsc -b, node scripts/preflight.mjs, and only the tests of the code that gate touched. Never the quick lane in the container.
Never read src/utils/hub.ts or HubWorkspace.tsx whole. No word lists, no baked replies. Never merge, never dispatch the grid.
Made-up data only. Nothing on Ty's Mac; the CI VM is the one exception.
A test pinned to code you replace is retired or rewritten in the same gate (rule 19), with its row in docs/TEST_DISPOSITION.md.
Sleep may never change her persona. Every change sleep keeps is shown with its evidence and can be undone.
Line numbers were read at 14e4520b. If the code says otherwise, stop that item, say what you found in the gate report, and carry on.
Gate S: five carries from session 3 (small)

S1. Smart Turn has time to answer. SMART_TURN_WAIT_MS is 100; the scorer's answers took 80 to 104 ms on his Mac. Raise the wait so a close is scored (about 250 ms; say what you chose and why). Count late answers in turn-1 as before.

S2. A hold is never silence, and "keep going" is not a hold.

The typed decision read "Yes, please. Keep going, please." as request: hold (session tai-mxbacz3g-sr88zx, replies r3, r4). Find why: the request field's wording in src/utils/tai/router/intents.ts (session 3 added resume beside hold). Fix it in the field's description, not with a list of phrases. Add the cases to the routing dataset: "keep going", "yes please, go on" after her offer, and a real "hang on, wait".
When the decision is a hold, she says so in a word or two of her own (she is waiting), once, and listens. A hold with nothing said is recorded as before, but it must not be the normal case.
route-1 must stay at or above 47 of 61. Ty runs it in the morning.

S3. The trip keyword rule. src/utils/tai/hands/taskContext.ts:6 (relevant, a keyword regex) still adds the Hands projection, and its source restriction, to ordinary questions that mention a trip (the packing sentence, no web read). The projection is added only when there is a Hands task to project. Remove the regex's part in that choice. Pin the trip-preparation case that must still work (tests/…/v687-trip-preparation.ts).

S4. One proposal per subject when the evidence differs. Today shows "Issue #102 may already be done" twice, for commits b34c2d7 and 31d8c06 (src/utils/tai/analyst/finding.ts, cleanup.ts). One open proposal per issue; newer evidence is added to it.

S5. A word that does not fit. "Flours" is heard as "flowers" and she looks up edible flowers. No new field in the routing decision. Her answering brains, and the step that writes a lookup's query (src/utils/tai/browser/webLookup.ts freshQuery), are told once, in general: Ty's words reach her through speech recognition; when a word makes the sentence odd and a word that sounds the same fits, she takes the fitting word and says which she took. No list of words. Report the fixed-instruction character counts before and after. If the query step cannot do this without a model call, say what it costs in time and take the cheaper of: Apple on device rewrites the query, or the answering brain is told and the query stays raw.

Push Gate S.

Gate D: her learning rests on true evidence

Map each first; say in GATE_D.md what you found, then fix.

D1. One measure of "the reply used this memory". Live, it is word overlap (src/utils/tai/memory/usage.ts usedMemories: two shared content words, or 40%). Find what the sleep pass uses for the same question. They become one function with one test set, used in both places.

D2. Credit is keyed by session and turn. A use, a reinforcement or a correction lands on the turn it belongs to (scripts/tai-store/memory.mjs noteUse, reinforce, around :417-425). A recall that arrives after its turn was answered is discarded, not credited to the next turn.

D3. A correction lands on the memory he named. usage.ts correctionOf and the store's correct: when more than one memory was used in the reply, his correction goes to the one his words are about, or she asks which. Never to all, never to the first.

D4. Unavailable is not wrong. In scripts/tai-store/sleepLearn.mjs (replayVariations, :297-312) a decide call that throws returns null and counts as a miss. A check that could not run leaves the candidate pending, with the reason. Only a check that ran and disagreed counts against it.

D5. An interrupted call is not a rejection. Same for habits and lesson variations (sleepHabits.mjs, sleepDream.mjs): a call cut off by a conversation starting, or by the pass yielding, is not evidence.

D6. A habit needs two conversations' worth of usable comparisons. sleepHabits.mjs:138 keeps a habit when pairs > 0 and it wins more than half: one usable pair can make a habit live. It needs usable comparisons from at least two separate conversations (HABIT_MIN_CONVERSATIONS).

D7. Recall.

In tai-mxbacz3g-sr88zx a story request recalled one item, an action record (action:act-…), with score 0, and 631 characters of memory went into the prompt. Say why a score-0 item is recalled and whether action records belong in recall at all. Fix what is wrong.
The week's recall-0: recall asked on 86 turns, found something on 6, never gave up at its wait, median 35 ms. The waits are not the problem; do not change them.
The check-up's memory skills n1, n2, r4 and r5 have missed since 11-29 (n7 and r5 on 11-28). The cases are in scripts/tai-native/evals/datasets/ (no-invented-memories.json and the recall set). Find what changed between those two days (the commits of 11-28 and 11-29) and why these four miss. Fix the cause. If the cause is the test, say so and fix the test under rule 19.

Push Gate D.

Gate E: the heavier overnight step

Built today (v6.8.8.2): overnight 01:00 to 06:00 plus a light pass in any 30 quiet minutes (scripts/tai-store/sleep.mjs); the private cloud proposes, Apple on device decides by replay (sleepDream.mjs); at most 3 drafted lessons a night; 40 private-cloud calls in 24 hours. That is "propose one, probe it".

Ty's rulings: the heavier step runs only in the overnight window; quiet-time passes stay light; never the persona; the caps stay.

Add, for a problem the night picks (a friction pattern, a failed practice step, a habit candidate):

Two candidates, not one: one general, one for that kind of turn.
All runs compared: as she is now, with candidate A, with candidate B, on the same source turns and variations.
Only supported edits kept: the parts of A or B that the comparison supports are composed into one change; the composed change is run once more before it is kept. A change that the comparison cannot support is not kept.
A lesson library: each kept change writes an entry (when it applies, the lesson, the evidence with its turn ids). Later nights look entries up by kind of problem before drafting; they do not inherit the last change whole.
The Hub's job lessons feed her simulated runs: src/utils/hubLessons.ts (lessonOf, JobLesson: when it applies, the lesson, the evidence) is captured per job and read by nothing. The night may read them as practice material for Hub-related turns. Say how they reach the launcher.
Evidence from another brain: an entry's evidence has a typed source (her own replay; a reference answer from a named brain). Build the slot and the judging path; nothing fills the second kind in this build.

Her check-ups stay the judge. Each kept change shows in Check-up › Health › Sleep with its own proof line (session 2B's per-kind proof) and Undo.

Push Gate E.

Gate M: what Ty reads in the morning
night-1, a dry read (no model call, counts and codes only, nothing personal): for each pass since the last time it was run: when, light or heavy, which steps ran, how many problems were picked, candidates per problem, runs compared, edits kept, library entries written and looked up, private-cloud calls, what stopped it (a conversation, the cap, nothing to try) in a code. Plus: memories made since the last report; how many of his real conversations the noticer took in and how many it skipped as scripted.
One heavy pass on request: a command Ty can run in the morning that asks the launcher for one overnight-style pass now, outside the window, with the same caps, and waits for it. It says how long it took and how many private-cloud calls it used. It never runs while a conversation is live.
Check-up › Health › Sleep shows the same facts for the last night in words, with what each kept change did. No new layout: the existing blocks.

Push Gate M.

End of the session
Sonnet: run the touched tests, register the new ones (suites.ts, planIntent.ts, TEST_DISPOSITION.md), write GATE_S.md, GATE_D.md, GATE_E.md, GATE_M.md.
Rewrite RESUME.md and BUILD_STATE.md. Commit with no skip marker, run node scripts/preflight.mjs --runs-ci, push, and read the CI Mac's run. Fix what is yours; report what is not.
RESUME.md opens with Ty's morning steps, in order, each with its true minutes and private-cloud calls:
pull and restart (say whether npm install is needed, and what rebuilds);
the heavy pass on request, then night-1;
turn-1 (Smart Turn now has time to score);
route-1 (the decision's wording changed);
a full check-up (Check-up › Workbench), the build's first since session 3 changed her fixed instructions;
practice-1, session 5's baseline;
one spoken conversation: say "keep going" after she offers more; ask the bread and flours question;
what to look at: Check-up › Health › Sleep, and Today's proposals. List nothing else.
Your last message lists every question you have for Ty, each with the default you took, in one table.
Stop. Session 5 is a new session.
Not in this session

The errand (sessions 5 and 6). Everything in v6.8.8.7, including the paid brain as a teacher.

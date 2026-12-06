LocAI v6.8.8.6 "Errand", session 4B corrections, version 1 of 12-06 10:51: the request field regressed; fix it by measurement. Repeat this line as the first line of your first reply.

Same branch (claude/exciting-lovelace-bouhrn, tip 3958837b), same rules as session 4. Save this as docs/build-contract/v6.8.8.6/SESSION_4B.md. Push each gate with the skip marker; the last push carries none, after node scripts/preflight.mjs --runs-ci. Your closing message to Ty repeats his steps in full, every command in its own code block, never a script path alone, and lists every question with its default in one table.

What Ty saw on 3958837b (12-06, sessions tai-mxbzxsuj-fghbjb and tai-mxc031u2-mosjni):
- "Hey, give me a short cliffhanger story about the robot wars." was read as request: hold. She said "I am waiting for him." He asked "Waiting for who?", which was read as request: waiting and opened the what's-waiting list. He asked for the story again: hold again, "I am waiting for you."
- In the probe's sentences, the first part of "I want to bake bread this weekend. So which flower should I buy?" was read as waiting; "I'm planning a short trip to the coast. But I can only take one small bag." ended in a hold, "I am waiting."
- On 14e4520b the day before, the same story request was request: none and was answered.
- route-1 on 3958837b passed: 47 of 61 and request: 3/3. The three request cases are all holds or resumes; none is an ordinary ask that must be none. The probe could not see this.
- The bread sentence still fetched pages about edible flowers and answered about flowers.

Gate Q: the request field, by measurement.
1. Session 4 changed the request description in src/utils/tai/router/intents.ts (hold and resume). Before, hold was "he asks her to wait or has not finished".
2. Now, so conversation works today: put back the wording 14e4520b had for hold and resume. That wording is known to answer ordinary asks; its one known fault is "keep going" read as a hold.
3. Request cases, at least 16, in routing-accuracy.json requestSamples, each with its expected value. At least half must be none: an ask for a story; "which flour should I buy"; a statement about a trip with nothing asked; a thank-you; a follow-up question; "waiting for who?" after she says she is waiting. Also: real holds ("hang on", "wait, let me think"), resumes ("keep going", "yes please, go on" after an offer, "carry on from where you were"), a real "what's waiting for me", a save.
4. Candidate wordings as variants in route-1, as it already does for the fields: the 14e4520b wording; session 4's; and up to two new ones of yours. route-1 prints, for each: the 61 routing cases right, and the request cases right. No word lists in any candidate.
5. Ty runs route-1 once. The wording that gets the most request cases right without dropping below 47 of 61 becomes the live one, in a one-line change you name in advance for each outcome.

Gate L: the hold line.
- src/utils/tai/floor/holdLine.ts holdPrompt says "say that you are waiting for him", and she said "I am waiting for him." The prompt speaks to her about Ty in the third person. She speaks to him. Fix the prompt; test that the written line never refers to him in the third person (a rule on the output, not a list of lines).
- A hold line is said only when LocAI Voice settled the turn and Smart Turn did not score the close as unfinished; say what you chose and why.
- Her hold line must not make his next words read as "what's waiting": cover it with a request case.

Gate W: the misheard word reaches the lookup (Ty agreed, 12-06). The query stays raw today, so the pages fetched are about the wrong word. When a lookup starts, Apple on device is asked once whether a word in his sentence does not fit and a word that sounds the same does; if so the query uses the fitting word and the route records both. It runs beside the lookup line, so it adds no wait of its own. Bound it; a late or failed answer means the raw query.

Gate C4: she asks which memory (Ty agreed). When a correction could mean either of two memories (session 4's "Not sure which" row), she asks which in a few words, and his answer lands the correction. Nothing changes until he answers.

Small:
- A "Run the heavier step now" button beside "Run sleep now" in Check-up › Health › Sleep (the route exists: sleepRunNow({ heavy: true })); it shows what the pass did when it ends.
- The stage transcript can slide under the composer; and it sometimes stops scrolling to the newest line. Find each cause; fix; a mounted test for each.
- In the transcript, a reply she began and dropped before any sound shows as a row of its own ("TIA …", "interrupted · nothing reported heard"). Fold it into the reply that followed, with the detail on demand.

Close: RESUME's steps for Ty: pull and restart; route-1 (say the minutes with the added variants); then the one-line change you named, if the winner is not the wording already live; one spoken conversation: ask for a story, say "keep going", ask the bread and flours question, correct her on something she remembers. Nothing else.

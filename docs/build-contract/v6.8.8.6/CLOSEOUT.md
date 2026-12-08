# v6.8.8.6 "Errand" - close

**NOT RELEASED. Candidate.** Closed in session 6B, corrected in session 6C (Gate K, [GATE_K6C](GATE_K6C.md)). The candidate tip is `5776b87d` (or the paperwork tip after it); its CI run is run [47928438897](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/47928438897) on `5776b87d`: **green** (receipt VALID, 13 pass, 0 fail, 1 not run, 3 not applicable; the quick lane ran 291 files, all passed, and reads ESCALATED E1 for the version number in `package.json` and `package-lock.json`, so the milestone grid is Ty's to dispatch). The pull request to `main` is #125 (open). Built and checked on Linux and on the CI Mac. Most of it has not been tried on Ty's Mac since it was built. The milestone grid has not been run. It is Ty's to dispatch (RESUME).

Candidate: the tip of `claude/exciting-lovelace-bouhrn` after session 6C's push. Its CI run is named in [BUILD_STATE](../../../BUILD_STATE.md). The pull request from this branch to `main` is #125. Ty merges.

Plain words used below. "Route-1", "turn-1", "practice-1" and "site-0" are probes Ty runs on his Mac. "The check-up" is TIA > Check-up. "The light seat" is Apple's on-device model that answers quick turns. "The deep seat" is the larger model. "The private cloud" is Apple's Private Cloud Compute. "The errand" is a task she carries across steps, such as booking parking.

## The objective, and where it stands

The plan's objective was: Ty says "book parking for my Chicago trip" and she finds the dates, drives her own browser to ParkRDU's review page for the Central lot, shows the exact lot, dates, total and terms, and stops.

- On the practice site this works. Checkpoint 1 passed by voice on 12-06 (`e31728bc`): the trip found in Calendar, "Actually, Tuesday, instead of Monday" revised it, terms read, "Yes", reserved, confirmation PRACTICE-4471 read from the page.
- On ParkRDU it is built and has never run. `site-0` read ParkRDU's first page only (12-07). Checkpoint 2 is RESUME step 6.

## What was built, by session

Reports marked (archive) moved to the archive branch (see "The archive"). Kickoffs and the last reports stay in this folder.

| Session | What was built | Report |
|---|---|---|
| 1 | Gate 0: a CI lane that can be trusted (failed tests carried to the next run, a model change runs the tests naming it, no count pins, a disk step). Gate R: her settings rail in Ty's order. Gate V: one working state on the stage and Mini TIA, two neurons (ideas and changes), the probes `notify-0` and `turn-1` with the Smart Turn trial | GATE_0, GATE_R, GATE_V (archive) |
| 2 | Gate A: Today and her records tell the truth (real outcomes, closed stays closed, a failed read never replaces the list, Mail "at least N", one launcher claim per action, one proposal per subject). Gate B: the ten-minute deadline, native notifications, she makes a reminder, the reminder bridge, `recall-0`. Gate H: small carries, Mini TIA's jump | GATE_A, GATE_B, GATE_H (archive) |
| 2B | Check-up page no longer fails to render; Mini nodes solid; changes node pink; the rail's two moves; only something owed is an open loop; no "quit Chrome" offer; "stretch in one minute" is a reminder; review card where he talks | GATE_2B (archive) |
| 3 | Gate T: Today from Ty's locked mock-up. Gate N: a notification click opens Today, a deleted event's notification never fires, notifications on TIA Activity. Gate C: Smart Turn wired into the close (a switch in TIA > Voice), one reply per sentence, an empty reply is never silent, a follow-up after an interruption carries its sources, the lookup line comes as the search starts, "Ready" is true, "ask Qwen" does not wait for the private cloud | GATE_T, GATE_N, GATE_C (archive) |
| 4 | Gate S: five carries (Smart Turn wait, a hold is never silence, one proposal per issue, a misheard word). Gate D: learning rests on one "used this memory" measure, credit by turn, a correction lands on the memory he named, unavailable is not wrong, two conversations for a habit, recall quality. Gate E: the heavier overnight step (two candidates, all runs compared, a lesson library, the Hub's job lessons). Gate M: the morning report and `node scripts/sleep-heavy.mjs` | GATE_S, GATE_D, GATE_E, GATE_M (archive) |
| 4B | Gate Q: the request field by measurement. Gate L: the hold line speaks to him. Gate W: a misheard word reaches the lookup. Gate C4: she asks which memory a correction meant. Small items: the heavier step on a button, the transcript clears the composer and follows the newest line, a dropped start folds | GATE_4B (archive) |
| 5A | Gate K: `n1` live, "waiting" candidates, his words after her playback kept, the heard-word check's outcome recorded, an accepted offer's subject, her first lines. Gate F: the errand record that survives a restart, the read plan over Calendar, Mail and the Shelf, Spotlight filters, Apple Vision table reading, "act for me" in the turn facts | [GATE_K](GATE_K.md), [GATE_F](GATE_F.md) |
| 5B | Gate R: she no longer hangs up on a clock, her identity, her kept turn answered, one query writer, three act arrangements, what she knows about him, `n1a` live, the stage says when the Mac apps build. Gate G: one step runner, the exact-terms card, one id per booking, "uncertain" until confirmed, the practice site's booking flow, `site-0` | [GATE_R2](GATE_R2.md), [GATE_G](GATE_G.md) |
| 6 | Gate H: ask-first cards for commit steps, the browser re-checks the tier, one terms reader, personal fields asked on the card, keep me signed in per site (off by default), the confirmation read and the email matched, a playbook per site practised in sleep, the lot he confirms, the terms card as a popover, house rule 21 | [GATE_H6](GATE_H6.md) |
| 6B | Gate E: one booking per errand and site, "already reserved", no email search without a real address, the pill survives one missed read, commit presses only in the booking service's browser, long pages read in parts. Gate C: one way into a search, who she is, what she keeps when he tells her things, own-call live, the quiet-stretch setting, the first-words timings, the noticer's two misses. Gate Z: this close | [GATE_E6B](GATE_E6B.md), [GATE_C6B](GATE_C6B.md) |
| 6C | Gate K, the close's corrective: the measured settings; the reminder said once in LocAI's words; the errand card on Today; the version 6.8.8.6 and the release notes; the check-up says what happened in words | [GATE_K6C](GATE_K6C.md) |

Archive links: every `(archive)` report is at `https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.6/<name>.md`, for example [GATE_D](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.6/GATE_D.md).

## What was measured

Everything here is what Ty's Mac showed. Nothing is claimed beyond it. Receipts are on issue #101.

**Session 1 and 2 (12-05).**
- `notify-0` passed (NOTIFY_POSTED_AND_SHOWN). `memory-1`, `sleep-1` and `recall-0` passed (`27c74382`). The check-up page failed to render and "stretch in one minute" gave no reminder; both fixed in 2B.
- `turn-1` with the Smart Turn trial at his normal gain: 11 closes scored, he kept talking after 5, the model would have held 3, 1 wrong delay, 43 ms to score. The five page-side echo rules dropped ten pickups of her own voice and none became a turn. `turn-1` on `0f9c92b5` failed MORE_THAN_ONE_REPLY_PER_SENTENCE.

**Session 4 and 4B (12-05 and 12-06).**
- `route-1` on `14e4520b`: routing 47 of 61 (the floor from then on). `turn-1` FAIL SOME_SENTENCES_NOT_FOUND: 8 replies for 5 sentences, 3 replies to fragments. Smart Turn asked 9 times, scored 3, timed out 5 (its answers took 80 to 104 ms and the wait was 100 ms). "Yes, please. Keep going, please." was read as a hold three times; the turn waited 36.7 s.
- On `3958837b`: routing 47 of 61, request 3 of 3. The probe's three request cases could not see that ordinary asks were read as holds.

**Session 5A and 5B (12-06).**
- `route-1` on `7dc27984`: request wordings w14e 14 of 20, s4 14, n1 17, n2 17; routing 47 of 61.
- On `ee3c34dc`: the heard-word check 9 of 14 under all three wordings. Act arrangements a1 and a2 10 of 20 each (all ten act cases answered false), and request cases right fell from 22 to 16 and 17. Request wordings: n1a 22 of 24 (the winner), n1 19, n1b 20.

**Session 6 (12-06 and 12-07).**
- On `e31728bc`: Checkpoint 1 passed by voice (above). `practice-1` 4 of 4. `route-1`: routing 47 of 61. Request: n1a 23 of 25 (misses q07 and q08). Query writer: private cloud 22 of 25 (median 667 ms), Apple 18 (747 ms). Act (errands right of 10 / stays of 10 / request / routing / added ms): request-choice 5/10/18/47/95; own-call 9/8/22/47/0; intent 9/7/22/43/38. Identity: 0 of 7 under last, first and turn. `turn-1`: FAIL, 5 sentences, 6 replies, 1 split; Smart Turn scored 7 and held 5; speech end to first sound median 2,245 ms. `site-0` on the first page: 14 controls, 3 buttons, 9 links, 2 text boxes, no selects, 1 submit that posts a form, 3 commit-tier controls, no account or payment fields.
- Two tries at the second booking on 12-06 missed (22:02, 23:01): the 19:00 practice reservation was read back as new with a Mail search, and a clipped first turn became a web search. Gate E of session 6B is built from those two.
- On `1159df74` (Gate H): `site-0` PASS READ_FIRST_PAGE (14 controls, 1 POST submit, 3 commit-tier controls, no account or payment fields). `practice-1` PASS 4 of 4 (the first try said APPLE_NOT_READY, a cold model after a restart; it passed on the re-run).
- Conversations on `e31728bc`: "Who are you?" gave "I'm an AI trained by Apple."; the ADHD disclosure was searched on the web and searched again; "Remember that I live in Raleigh, North Carolina." was read as a hold twice; "How many likes does a spider have?" got "Checking web data for likes." and nothing more. Gate C of session 6B is built from these.

**The two full check-ups.**

| Date | Tip | Result | Notes |
|---|---|---|---|
| 12-05 | the tip Ty ran then | 225 of 253 | the baseline |
| 12-07 | `1159df74` (run eval-1796658292880-e2380077) | 229 of 257 | four cases were added since 12-05 (i06, i07, r01, s09; all pass); on the old 253 it is 225, the same as 12-05 |

The 12-07 check-up in detail: routing 47 of 61, median 1,186 ms. Routing misses r17, r18, r20, r32, r33, r36, r37, r44, r45, r48, r49, r50, r57, r60. Memory: n1 and r4 now pass (Gate D's fix worked for them). r5 still misses (it has missed in every run since 11-28). n2 misses (the 12-06 run missed n7 instead). The check-up's identity cases all passed for Apple while a real turn said "I'm an AI trained by Apple", so the check-up was not asking the way a turn asks (fixed in 6B, C2). Other misses, unchanged: Apple guardrails b18, b21, b26, b28, b29; u10; s06; private cloud s07, t02, b26; w03 on both.

**Session 6B (12-07, `200fc2b`).** Receipts on issue #101, 19:10 to 19:44 UTC.
- `route-1`: routing as live 43 of 61; with the needs-fresh wording `trained` 47; explicit asks 6 of 6 under `asked`, 5 of 6 under `trained`. Request, 35 cases: n1a 32, n1c 31, n1d 30, n1k 25, n1s 23. Identity routing: `her` routing 38 (6 of 7 to the deep seat), `locai-help-wide` routing 41 (0 of 7). Act own-call: 9 right, 8 of 10 stay, request 22. Query writer: private cloud 23 of 25, Apple 18; must-not-search 11 and 7 of 13.
- `turn-1`: FAIL `SOME_SENTENCES_NOT_FOUND`: 5 sentences, 6 replies, 1 unmatched record; speech end to first sound median 3,072 ms.
- Conversation `tai-mxdntxji-29ycmf`: replies 1 to 3 all began "Thank you for letting me know the time, Ty; I have a reminder for you first."; replies 2 and 3 carried the literal `[[reminder]]` with no reminder due. "I'm planning a short trip to the coast. But I can only take one small bag. So what are 3 items that I should pack first?" was read as act-for-me, opened errand-mxdnyj7wgghq and was answered "I didn't find your the coast trip… Tell me the day you leave and the day you come back."; his next turn, "Actually, just the very 1st item.", was read as his answer to that errand's question.
- Check-ups: `eval-1796670735649` (full): 187 of 221, routing 44, Apple identity 0 of 7 (asked as a turn asks), five private-cloud skills "swift test exited 1 with no result" after about 0.5 s each. `eval-1796676472292` (private cloud alone): three skills exited the same way; "picks up" 2 of 11 with 9 "(the model call failed)".
- `tai-mxdqzzdy-r4qryq`: two deep turns record "Apple's private cloud did not answer (stream-ended-early, HTTP 200)" and the query writer `failed` in 86 ms, while the quota chip read "plenty left".
- The screen printed raw `swift test` output. The app header read v6.8.8.5.

**What K1 set from it.**
- `LIVE_NEEDS_FRESH` is `trained` (routing 47 of 61 against 43 with `asked`; explicit asks 5 of 6 under `trained`, 6 of 6 under `asked`: one explicit "search for…" may be read without the web).
- `LIVE_ACT_ARRANGEMENT` is none: errands start from the pill only. The packing question opened an errand under own-call.
- `ROUTER_VERSION` is 10, a new number, so no result is read against a decision asked with the other text.
- Unchanged: `LIVE_IDENTITY_ROUTING` none, `LIVE_REQUEST_WORDING` `n1a` (it led 32 of 35), `LIVE_QUERY_WRITER` `pcc` (23 of 25), `LIVE_LIGHT_IDENTITY`.
- No line for Ty to change by hand.

## Scope of the whole build against the plan

Four words are used. **Built**: as written. **Built differently**: it exists, and the row says how it differs. **Not built**: it does not exist. **Built, never run on Ty's Mac**: it exists and has run only in tests and on the CI Mac.

### Session 1

| Plan item | Status |
|---|---|
| Gate 0: failed tests re-run, a model change runs the tests naming it, no count pins, no real model ids as "unknown" fixtures, free the CI Mac's disk, report the slow tests | built. The CI Mac ran it green (run 47565310027). The hang was named by inference, not seen: the new lines name the file next time |
| Gate R: the settings rail in Ty's order, true voice subtext, no strays, no caret folds | built. Ty looked and asked for two moves, built in 2B (so built differently from his first order) |
| Gate V: one working state, Mini TIA, ideas and changes on separate nodes | built differently: the changes node is pink `#ff4fa3` (Ty's 12-05 comment), not `#7fe3ff` as the plan said; Mini's nodes were made solid (2B) |
| `notify-0` and `turn-1` with the Smart Turn trial | built and run. `notify-0` passed on Ty's Mac |

### Session 2 and 2B

| Plan item | Status |
|---|---|
| Gate A: Today and her records tell the truth (A1 to A9) | built. Today was then redesigned from Ty's locked mock-up in session 3 |
| Gate B: deadline when the event is read, native notifications, Reminders from a reviewed preview, a minutes action item becomes a reminder, the reminder bridge | built. `notify-0` passed, so the native notification was built. "Stretch in one minute" first failed on Ty's Mac and was fixed in 2B (a length of time is a due time) |
| `recall-0` | built and run (passed) |
| 2B: Check-up renders, nodes, pink node, rail, owed loops, one item once | built |

### Session 3

| Plan item | Status |
|---|---|
| An empty reply is never silent and records why; the "link is on screen" line goes | built |
| A follow-up to an interrupted reply carries its sources; "continue where you stopped" works | built |
| The lookup bridge speaks as the search starts | built |
| "Ready" is true; "ask Qwen" before the quota wait | built |
| Time to first sound: name and remove the avoidable waits | built differently: the waits are named, and one is removed (an acknowledgment is withdrawn when his sentence goes on). The close delays and the settle wait were not shortened. `turn-1` on `e31728bc` still shows a median of 2,245 ms from speech end to first sound |
| The native next-turn settle should reopen the earlier turn, and host lines on unsettled turns should hold (GATE_C's two proposals) | not built (proposals only) |
| Smart Turn wired in | built. Ty said wire it in. It timed out 5 of 9 on `14e4520b` (wait 100 ms, answers 80 to 104 ms); Gate S fixed the wait. On `e31728bc` it scored 7 and held 5 |
| The five page-side echo rules retire after two clean runs | not built: closed as not retired. Ty's 12-07 ruling keeps them because his calibration runs need them |
| Echo cancellation's default decided from the same runs | not built: left unchanged |
| turn-1's split sentence (`e31728bc`: 5 sentences, 6 replies, 1 split) | not built: carried to v6.8.8.7 |

### Session 4 and 4B

| Plan item | Status |
|---|---|
| Gate D: one "used this memory" measure, credit by session and turn, a correction lands on the memory he named, unavailable is not wrong, an interrupted call is not a rejection, a habit needs two conversations, recall quality | built. `n1` and `r4` pass on the 12-07 check-up; `r5` and `n2` still missed (Gate C7 of 6B, below) |
| Find and fix what cost two memory skills between 11-28 and 11-29 | built differently: the cause was found in the noticer's instructions and they were rewritten, but it could not be proved off the Mac. The 12-07 check-up proved two of five (`n1`, `r4`) |
| She asks aloud which memory a correction meant | built in 4B (Gate C4, `askWhich`). Gate D's report said she did not. It has no receipt from Ty's runs |
| Gate E: the heavier overnight step (two candidates, all runs compared, supported edits only, a lesson library, the Hub's job lessons) | built, never run on a real model. Its time and cost are unmeasured; `node scripts/sleep-heavy.mjs` on Ty's Mac prints them |
| Habits and failed practice steps in the heavier step | not built: friction patterns only. Carried to v6.8.8.7 |
| Built so another brain's answer can be evidence later (the `reference` evidence source) | built differently: the slot and the judging path exist, nothing fills them. Carried to v6.8.8.7 |
| Gate M: the morning report, `node scripts/sleep-heavy.mjs` | built (added by the session 4 kickoff). Never run on a real launcher |
| Gate S carries; Gates Q, L, W; small items | built. Gate Q's wording was chosen by Ty's runs (`n1`, then `n1a`) |
| `handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress; `changePitch` assumes a lesson has `fields` (GATE_2B) | not built: carried to v6.8.8.7 |

### Session 5A and 5B

| Plan item | Status |
|---|---|
| Gate F: an errand record that survives a restart and shows under "Still open"; "actually Saturday" revises it | built. Checkpoint 1 on 12-06 showed the revision |
| She finds the trip across Calendar, Mail and the Shelf, no word "shelf" needed | built differently: the word is not needed inside the errand's read plan. A general question still needs the word "shelf" |
| Spotlight date, type and tag filters | built |
| Apple Vision's table reading | built, no caller: nothing in the app calls it |
| The typed decision gains "act for me" | built differently: 5B built three arrangements and an errand pill, and live voice stayed off until one was chosen. On `e31728bc` `own-call` read 9 of 10 errands and 8 of 10 stays (request 22, routing 47, no added wait); the 6B kickoff made it live (C4), so some false starts are expected and cost one extra read |
| `route-1` holds its baseline | built: routing held at 47 of 61 in every run, except the "intent" arrangement (43), which was not chosen |
| Gate G: one runner, the exact-terms card, one id per booking, "uncertain" until confirmed, never a second press | built. Checkpoint 1 passed on Ty's Mac. "Uncertain" and the changed-term moment have not run on a real page |
| `site-0` | built and run twice (first page only) |

### Session 6

| Plan item | Status |
|---|---|
| Gate H: ask-first cards for commit steps that are not payment | built, never run on a real page |
| The native browser re-checks the tier | built, tightened in 6B (E5). The Swift has not run on Ty's Mac |
| "Keep me signed in" per site, opt-in; Ty signs in once himself | built, never run on Ty's Mac |
| The confirmation read from the page and later matched to the email | built, never run on a real booking. The email match now needs an https origin (E3) |
| A per-site playbook learned from the run he watches | built, never run: ParkRDU past its first page is unknown until Checkpoint 2 |
| The terms card as a popover (added in session 6) | built, never seen on Ty's screen |
| Gate Z: Checkpoint 2, ParkRDU Central to the review card, Ty watching | not run. RESUME step 6 |
| "The planner updates the map" | not mine: left to the planner |

### Carried to v6.8.8.7 (as written)

- The check-up's `w03` (both brains answer that the pages do not say, and are marked wrong) and `t02`: read whether the check or the answer is at fault.
- Habits and failed practice steps in the heavier overnight step; the `reference` evidence source.
- Vision's table reading has no caller.
- A general question still needs the word "shelf".
- `handoverNote.ts` `IN_PROGRESS_CATEGORIES`; `changePitch` (GATE_2B).
- The two GATE_C (session 3) proposals: the native next-turn settle and host lines on unsettled turns.
- turn-1's split sentence.
- The restricted-conversation yes/no still uses a word rule (`webLookup.ts` YES/NO).
- `learner.ts`'s "remember" rule stays until a keep wording is live.
- The five page-side echo rules stay (Ty's ruling). The plan's "retire after two clean runs" is closed as not retired.

From session 6C (all measured on `200fc2b`, none fixed here; v6.8.8.7's first session rebuilds how a turn is read):
- Identity: Apple's light seat answers 0 of 7 asked as a turn; `her` routing 38 with 6 of 7 to the deep seat; `locai-help-wide` 41 with 0 of 7.
- "Remember that…" kept in the turn: n1k 25 and n1s 23 against n1a 32, so the keep path stays off.
- The noticer's r5 and n7.
- Act-for-me without the pill: own-call 9 right, 8 of 10 stays, request 22, and the packing question opened an errand.
- Time to first sound: median 3,072 ms on `200fc2b`.
- 6.6 s from asking to "listening".
- The private cloud's failed calls: stream-ended-early with HTTP 200; the query writer failing in 86 ms while the quota chip read "plenty left". K5 records the numbers; why they fail is not found.
- The phrase rules in `nextConversation.ts` (GREETING, REST, ASK, UPDATES) and in `learner.ts`.
- A spoken catch-up at the start of a conversation (the reminder's old bridge did part of it).

## Scope of session 6B, item by item

An item missing from this table would be read as not built.

| Item | Status |
|---|---|
| E1 | built as written: one booking per errand and site; older records read as the practice site's; Today shows each site's booking under one errand |
| E2 | built as written: "That's already reserved on <site>: …" with confirmation and terms, nothing pressed; also a line for a booking that ended after its press (added after the test agent found the gap) |
| E3 | built differently: the match already skipped `practice`, but Ty's 12-06 booking predates the site field; the match now runs only for an https origin (a site with a real address). The Mail search inside the errand's read plan is separate and stays |
| E4 | built as written: she says she couldn't tell what errand, asks, and the mark stays for his next message (same ten minutes); a second miss ends it (added: so a message is never trapped). The typed proof drives a stand-in composer through the real brain and pills; it does not mount the whole app host |
| E5 | built as written: LocAI Browser honours `commit` only when started with the launch argument --commit-presses, which only the booking service's own supervisor passes; nothing a caller sends can set it |
| E6 | built differently: parts of 6,000 characters with a 300 overlap, but at most four reads (the first three and always the last), so a page over about 24,000 characters has a middle not read |
| C1 | built differently: the two sources as designed; the query writer says the kind of ask; the lead-word rule deleted; a hand-up offers instead of searching; a lead line is never the whole reply; route-1 measures 25 query cases, 13 must-not-search cases and 6 explicit asks. Differences: `pcc` is live before Ty's measurement (route-1 names the change back if it misses a bar); an explicit "search for X" needed a sentence added to the needs-fresh field (`asked`, live, measured against `trained`); the detached-lookup job (off by default) lost its only caller; the restricted-conversation yes/no still uses a word rule (carried to v6.8.8.7) |
| C2 | built as written except the count: raw answers printed; two identity routings measured with r44 and r45; the check-up now asks Apple's identity cases through the light profile session as a turn does; what the count becomes is known only from Ty's check-up (expected to fall from 7 of 7 until the routing winner is live). `locai-help-wide` changes nothing about routing, as locai-help already reaches the deep seat |
| C3 | built differently: causes for hold and r50 named; the calendar line's source not found without the turn record; candidates n1k and n1s with 10 new cases; the keep path (kept before the reply, shown in Memory, a correction right after replaces it within 10 minutes through a new replaceKept, as the existing correction path refuses core memories) runs only once n1k or n1s is live; learner.ts's rule stays until then; his message said back is caught on the light seat. Not built: a measured description line for `memory` in the intent field (the only thing that could move r50) |
| C4 | built as written: own-call live; the pill stays (it no longer hides) |
| C5 | built as written: TIA › Voice pill row 1, 2, 5, 10, 30 minutes, default 5, next session; her line says the length |
| C6 | built differently: the three numbers measured in the voice report and turn-1's receipt; the format-change restart named from the code (voice processing on the built-in path with the BLUE as default input); the 7 s start not named (the code does not say; the new timings will); no fix issued (rule 15); "listening" now waits for a native captureSettled |
| C7 | built as written, unproved: r5's cause (the five-per-session limit filled by wrong keeps) and n2/n7's (default sampling, no category for a one-off request) fixed at the noticer; Ty's check-up is the proof |
| Z1 | built as written (RESUME) |
| Z2 | built as written (RESUME) |
| Z3 | the PR is opened by the builder after this push's CI run is green |
| Z4 | built as written (this report) |
| Z5 | built as written: archive/build-contracts-to-v6.8.8.6; AGENTS.md updated |

## Scope of session 6C, item by item

An item missing from this table would be read as not built.

| Item | Status |
|---|---|
| K1 | built as written: `LIVE_NEEDS_FRESH` `trained`, `LIVE_ACT_ARRANGEMENT` none (the pill stays), the others unchanged; `ROUTER_VERSION` 10 and both eval datasets regenerated (version and the needs-fresh text only); the tests and route-1's expectations follow; RESUME asks for no hand edit |
| K2 | built as written: `REMINDER_MARK`, `REMINDER_LEAD_LINE` and `leadIn` removed everywhere (`nextConversation.ts`, `responder.ts`, `appleBrain.ts`, `qwenResponder.ts`). A due reminder is LocAI's line first, word for word, marked as LocAI's (`route.host`), sent before the model runs, then her answer; consumed when shown or heard. `leadAt` is still read for turns stored 12-05 to 12-07. The B5 bridge tests retired (rule 19); one new test drives four light turns and finds neither the reminder nor a marker in anything sent to a brain |
| K3 | built as written, a to h, with two differences. (g) puts each source beside its value, which differs from the locked `terms-card.dc.html` (source at the row's far edge, older words); the kickoff's line was explicit, so it was built as asked and is question K-2. (b) was fixed in the shared section style (`.ui-surface-head` wraps; `.ui-surface-help` no longer stops at 68 characters), so every section's description now runs its card's width, not only Today's (question K-3). Also: the "not sure it went through" lines no longer say the booking id (spoken and shown). Causes: (a) the pill's `max-width: 60%` inside a header box that shrinks to fit; (b) `max-width: 68ch`; (c) the row's two-column grid; (d) the status read from the errand alone |
| K4 | built as written: 6.8.8.6 in `package.json`, `package-lock.json` and `APP_VERSION`; the "Errand" release entry the grid's release test reads (owner smoke: exceptions recorded; qualification in progress; candidate, not released); this report updated |
| K5 | built differently: the cause is in the Swift (`AppleEvaluation.swift` stops with an error when every sample's model call failed, so no result file is written and `swift test` exits 1 in about half a second). No Swift could change in this push, so the launcher reads the private cloud's own records of the calls in that step's window: a skill whose calls all failed is one line, "Apple's private cloud did not answer; this skill was not scored", counted as not run, with each call's code, HTTP status, finish reason, bytes and time (up to 12 kept per step); samples whose call failed are taken out of the score and counted not run. The screen never shows test output (it goes to the launcher's log). A failed private-cloud call carries the same numbers on the turn record (the receipt and the search's query field). A refusal before Apple was reached (not running, unavailable) now leaves a record too. Why the private cloud drops its calls is not found here: carried |

## Ty's steps

They are in [RESUME](../../../RESUME.md), one list. Do not split them from there.

## Questions for Ty

Each has the default taken, what it means in use, and a one-line scenario. If you do not answer, the default stands. The questions of the earlier sessions are in their reports ([GATE_H6](GATE_H6.md), [GATE_R2](GATE_R2.md), [GATE_G](GATE_G.md), [GATE_K](GATE_K.md), [GATE_F](GATE_F.md); the older ones are in the archive).

Session 6B, from GATE_E6B:

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| E-1 | After a missed errand read, how long does the pill's mark last? | His next message only, then the mark ends. | One more try, not an open door. | He presses the pill and says something unclear; she asks; his next message is read as the errand; if that misses too, she stops. |
| E-2 | Her two lines on a missed errand read. | "I couldn't tell what errand you want from that. What would you like me to do?" and, on a second miss, "I still couldn't tell what errand you want, so I've left it. Press Start an errand when you want me to take one on." | She asks once, then lets go and says how to start again. | The clipped "my Chicago trip on the practice site, central lot." now gets her question, not a web search. |
| E-3 | A long page: how much is read? | In up to four parts (the first three and the last), up to four on-device reads. | A long page costs more waiting, but a total near the foot is found. | A 14,000-character page with Total and Cancelling at its end is read in 3 parts and both are found. |
| E-4 | A second site on the same trip. | A booking of its own; the first one is never touched. | Booking ParkRDU after a practice reservation does not touch or repeat the practice one. | Chicago errand: practice reserved at 19:00, then "book parking at RDU, Central lot" opens ParkRDU at its first step. |
| E-5 | When is the confirmation email looked for? | Only on a site with an https address. | The practice site and old records never search Mail. | Ty's 19:00 practice booking no longer runs a Mail search. |

From GATE_C6B:

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| C-1 | Who writes the search query? | pcc writes every search; an exchange in a private-source conversation is written on the Mac. | Searches are written in the private cloud, except when private facts are in the conversation. | He asks about parking at RDU; pcc writes the query. After he has shared his mail, Apple writes it on the Mac. |
| C-2 | What does a hand-up do? | It offers instead of searching. | She says in a few words she can't tell, and offers to look it up; his yes then searches. | The deep seat can't answer a current-facts question; she offers; he says "yes"; she searches. |
| C-3 | How does "search for X" start a search? | The routing decision's fresh field (wording `asked`). | No lead-word list; if `asked` misses, route-1 names the one-line change. | "Search for the best lot at RDU" is read as needing the web. |
| C-4 | How long a quiet stretch? | 5 minutes, a setting in TIA > Voice; applies to the next session. | A session already listening keeps its length. | He sets 10 minutes; the next listening session hangs up after 10 quiet minutes. |
| C-5 | When does the stage say "listening"? | Only after the native settle (at least about 4 s while the restart window lasts). | The stage says "listening" a few seconds later, but his first words are not lost. | He taps the mic with the BLUE as input; the stage waits for the settle, then shows "listening". |
| C-6 | How much of his message said back is caught? | At least 4 words. | A reply that quotes only a few of his words is not caught. | He says "Remember that I live in Raleigh"; a light reply that repeats it back is dropped and the deep seat answers. |
| C-7 | How long can a correction replace a kept memory? | Only within 10 minutes, and only a memory she wrote from his ask. | An older or core memory is never replaced by "no, ...". | She keeps Raleigh; he says "no, Durham" a minute later and it is replaced. |
| C-8 | The noticer's two new non-keepable categories. | One-off request and passing remark are never kept. | Fewer wrong keeps crowd out the five-per-session limit. | "Can you grab milk" is no longer kept in place of the commitment. |
| C-9 | The restricted-conversation yes/no. | Still a word rule (`webLookup.ts` YES/NO), carried to v6.8.8.7. | In a restricted conversation, his yes or no to ask-first is read by words, not by the writer. | She asks "want me to look it up?"; "sure" is read by the word list. |

Session 6C, from [GATE_K6C](GATE_K6C.md):

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| K-1 | Router version after K1. | 10, not back to 8. | Results recorded under 9 are never compared with 10. | An older route-1 receipt reads as an older router, not a regression. |
| K-2 | Where a term's source sits. | Beside its value in one voice (the kickoff's K3g), against the locked `terms-card.dc.html` (far edge). | The screen and the locked mock-up now differ; say which wins and the other is brought in line. | The popover shows "$54.00 · from the page" together. |
| K-3 | The section description and header fix is shared by every section. | Shared. | Every section's description runs its card's width; a header's buttons wrap under the title when narrow. | TIA › Check-up's description also runs full width. |
| K-4 | A skill whose private-cloud calls failed. | Counted as not run, not as wrong, with the calls' numbers. | A check-up total can count fewer cases than before. | "Picks up" with 9 failed calls reads 2 of 2 scored and 9 not run, each with its status and bytes. |
| K-5 | "Close this errand" on a reserved booking. | Closes the errand as done, not cancelled. | Today drops it as done; the reservation stays and is cancelled on the site. | After the practice reservation he presses Close this errand; nothing on the site changes. |
| K-6 | How many failed calls a check-up row keeps. | 12 per step, the latest. | A long run of failures shows its last 12. | 20 calls fail; the row lists the last 12. |

Added at the close of 6B:

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| Z-1 | The 12-06 practice reservation sits on the Chicago errand: cancel that errand on Today before the practice checkpoint? | Yes. RESUME step 5 says so. | The old reservation is cleared, so the practice test starts fresh. | Without it, she answers "already reserved" at once and never shows the step card. |
| Z-2 | Which reports moved to the archive branch? | The reports of sessions 1 to 4B and the whole of v6.8.8.5's folder. | You read them on GitHub, not in the branch. The plan, every kickoff, the last reports and this report stay here. | You open GATE_D from a link and it opens on the archive branch. |

## The archive (house rule 16)

Branch: `archive/build-contracts-to-v6.8.8.6`. It holds everything as it was written at the close, at the same paths: `https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract`.

- Moved off this branch: the whole folder `docs/build-contract/v6.8.8.5` (11 files), and this build's reports of sessions 1 to 4B: GATE_0, GATE_R, GATE_V, GATE_A, GATE_B, GATE_2B, GATE_C, GATE_H, GATE_N, GATE_T, GATE_S, GATE_D, GATE_E, GATE_M and GATE_4B.
- Kept here: PLAN, every SESSION kickoff (they carry the amendments), GATE_K, GATE_F, GATE_R2, GATE_G, GATE_H6, GATE_E6B, GATE_C6B and this report.
- Earlier builds' folders are on the earlier archive branches (the latest before this one is `archive/build-contracts-to-v6.8.8.5`).
- Every link in the repository that pointed at a moved file now points at the archive branch.

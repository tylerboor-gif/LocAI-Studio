v6.8.8.8 SESSION 7B (revised 12-12): session 7's close. The on-device model runs his Mac commands.
Planner, 12-12 14:30 ET (with review edits). A fresh session; session 7's builder stops at its PAUSE. Repeat the first line above as the first line of your first reply.

START
- Branch claude/keen-faraday-rs7esi, tip aa873011 (session 7 at its PAUSE; CI green on aa852729). Read docs/HOUSE_RULES.md, RESUME.md, docs/build-contract/v6.8.8.8/SESSION_7.md and GATE_S7.md, then docs/LocAI_CODEMAP.md. Session 7's papers are true as of that tip; this session continues them (its rows go in GATE_S7.md under "Session 7B").
- Goal [Ty, 12-12]: at this session's end the on-device read is live and Apple's on-device model runs his Mac commands, for every kind that is clean on both sets.

RULES
- House rules 1 to 22. Push each gate when it is whole, with [skip ci]. One push runs CI: the one before the PAUSE. Never wait on a run: keep building; a [skip ci] push cancels nothing.
- Nobody works on Ty's Mac. Made-up data only. No paid or private-cloud call from the container or CI.
- No list of phrases to read what he means. Tables of things LocAI holds (his apps, his browsers, his shortcuts, the engines, a tool's own declared values) are allowed.
- The held set is never tuned on: choose on the first set; the held set confirms.
- Before removing or changing a guard, find every sentence it stopped (lesson 28). One is named in F4.
- A small model's text is short, positive, said once. What a model is sent is proven at the engine's seam (rule 22). Swift and TypeScript sides of one fact change together.
- Sonnet agents write and run tests and paperwork and read CI; you write code (rule 18).

WHAT TY'S RUN SHOWED (aa873011; receipts on issue #101 at 17:18Z and 17:28Z; 97 sentences a set)
- Right of 51, held then first: simple 40, 37; simpleRequired 41, 40; strict 28, 25; strictRequired 29, 27. False starts of 34: simple 3, 0; simpleRequired 4, 1; strict and strictRequired 1, 0.
- Clean on both sets under simple: timer 16 of 22, browser 16 of 18, calendar event 3 of 8, reminder 4 of 8.
- False starts: h-n03 "I already opened Maps, thanks." (opens Maps; every form); h-n12 (runs Yurt Lights Off); h-n19 (plays Copper Wrens); h-n13 (opens Photos, required); n14 (plays "playlist", required).
- Wrong: c07 "Resume the music." paused (free reader); p12 and h-c29 play "music", what_is unsure; h-c28 "Hit play on Spotify." opened Spotify (required); h-p09 a search with engine Spotify (required).
- The kind question said none on right shortcuts (3 to 4 a set) and open_app on right page opens (5 to 6 a set): strict loses 12 to 13 right commands a set.
- Time: the yes or no 402 to 454 ms. The reader's first call arrives about 1.8 s (required) or 2.5 s (free) after it is asked; the read then waits 1.2 to 1.6 s for the reply to end. Sentence to command 3.4 s (required), 4.2 s (free). The private cloud's turns that day: 2.9 to 3.4 s to her voice.
- The free reader made a call in a later round on 11 sentences a form (never the required reader). On c44, c46, h-c44, h-c47 the first call was the right calendar event and the later call spoiled it. On c50, c51, h-c29, h-c46 the first call was a timer with no length and the later call was the right one.

GATE C: CI
- C1 `node scripts/preflight.mjs --runs-ci` also runs scripts/check-no-artifacts.mjs and refuses the push when it fails. Cause: run 48997211178 went red on DOC_SIZE alone.
- C2 scripts/ci-last-failed.mjs: a finished red run whose quick lane completed and covered the branch (covers: true) is a base, as a green one is; its failed files are carried, as now. Test with the 12-12 pair: 4cfb62c3 red on one file, aa852729 changing four .md files.
- C3 a step outside the lane that passed on that base run and whose inputs have not changed since answers N/A naming the run, as the Chromium checks do. Not a bounded change: write C3 NOT DONE with the reason.
- C4 house rule 20: remove "Ty pulls only a green tip" and "holds the next push until it ends (a push cancels it)". Say: the builder never waits on a run; a [skip ci] push cancels nothing; a red run's passes count, and its fix reruns what failed and what changed.
- C5 docs/TEST_DISPOSITION.md is 469 KB of 512: move closed builds v6.8.8.2 to v6.8.8.6's lines out as v6.8.8.7's were (rule 11), with pointers.

GATE F: the read finished
- F1 a play's name. In LocAI's checks for the on-device read: a play is not a command when its name (`what`) is one of the play tool's own declared values (its `app` and `what_is` values, read from the declaration, not typed again). Keep `what_is: "unsure"` valid when `what` is a real name (in live use Ty says "Play Periphery" or "Play Dance Gavin Dance" without stating artist/album/song). The turn goes on with tried. In Ty's files this stops n14, p12, h-c29 and h-n11 and no right command.
- F2 a play that belongs in a browser. (a) `src/utils/tai/mac/commands.ts` `SEARCH_ENGINES` gains YouTube (its results address), so every brain can search it. (b) In the same checks: a standalone `play` or `media` command read from a sentence that names one of his browsers or an engine LocAI holds is not a command on this Mac when no `browser` command was also emitted on that turn; the turn goes on. (A valid mixed pair that emits both a `browser` command and a `media`/`play` command is not blocked.) In Ty's files no right play or media command is in such a sentence. (c) Samples: two commands in the first set and two in the held set (a Sonnet agent that has not seen src/ or the first set's new ones writes the held ones) of the shape "Open Chrome and go to YouTube and play <song> by <artist>", wanting one browser search on YouTube in that browser; the counts and their tests change with them (rule 19).
- F3 a second opinion that names the act. After the reader and LocAI's checks, one yes or no through `decide` that asks whether he is asking for that concrete act now. Keep `instructions` static (one fixed string, prewarmed once in `decideWarm` so `warmKey` hits 100% prewarmed) and pass both his sentence and LocAI's own concrete wording of the proposed act ("Proposed action: open Maps." / "run shortcut Yurt Lights Off." / "play Copper Wrens in Music.") inside `prompt`. Short, positive, once. It replaces the kind question: `strict`, `strictRequired`, `kindQuestion` and `KIND_FAMILY` go with their tests (rule 19).
- F4 where the read ends. Today the read waits for the reply to end and takes the first two calls whatever round they came in. Add the other reading: the first batch only (calls that arrive before any tool answer), and the read ends there (the session is cancelled and closed; nothing waits on the reply). In `AppleModelModule.swift`, read the current turn's `.toolCalls` entry from `session.transcript` when emitting each `toolCall` chunk and include `batchCount` and `batchIndex` on the chunk (preserving model order). TypeScript ends the read as soon as `receivedCalls === batchCount` (never dropping call #2 on a 2-command pair); if `batchCount` is unavailable from the SDK at that moment, keep today's wait for two calls only. The guard this removes: on n19 "How do I clear the cache in Firefox?" the free reader's first call is a search for "cache" in Firefox, and only the later junk call made today's read refuse it. The first-batch reading must not act on n19 without F3 stopping it; the receipt says which it was.
- F5 the forms. `FORM_PARTS` becomes three parts: the reader free or required; the second opinion none or confirm; the read whole or first batch. Eight forms, each runnable by the app. The probe asks each question once per sentence and each form reads the same answers (as now); the confirm question is asked once per distinct reading. Receipt per form and set as now, with sentence-to-command time, and per kind. Keep every receipt step at or under the 64-metric cap (split parts if needed, tested).
- F6 the rule, set before the run. A kind is clean in a form when no false start and no wrong action named it on both sets and it was acted on at least once (a timer's label left out is not wrong). The form named is the one whose clean kinds hold the most right commands on both sets together; on a tie, the faster. The yes or no stays under 500 ms.
- F7 who read a turn. `src/components/insights/turnsView.ts` `whoLabel` and `src/utils/tai/sessionEvidence.ts` (which writes `evidence.telemetry.turnRefs`) say "Rules only" for a turn a deep brain read and LocAI ran (`answeredBy: "none"` with a `deepBrain`). Both read one shared label helper that names who read it and who did it, for the private cloud, Cloud Pro, the paid brain and the on-device read. `InsightsTurns.tsx:23`'s "Qwen" and "Apple then Qwen" filter labels follow the deep brain.

PAUSE 1 (the push before it runs CI)
- RESUME's steps for Ty, minutes and private-cloud calls first: pull and restart (Senses rebuilds because Swift changed in F4); the probe, two commands as now, no private-cloud call; the two answer files to you and the planner. Say the minutes from the files' own timings.
- Then read his files and receipts. Set `TRIAL_COMMAND_READ` to the form F6 names and `TRIAL_COMMAND_KINDS` to its clean kinds; push [skip ci]; write PAUSE 2.

PAUSE 2 (about 10 minutes of Ty's time)
- Trial switch on; Start fresh; one sentence per trial kind; two that must not act (a question about a timer, a remark about music); "What's on my calendar tomorrow?" once (Gate S's look, still owed); export. The chip's private-cloud count moves only on the last three. Say the calls.

GATE L: on Ty's word after PAUSE 2
- L1 `LIVE_COMMAND_READ` is the named form and `LIVE_COMMAND_KINDS` its clean kinds. The other seven forms go with their code and tests (rule 19); the probe keeps the arms that need no app code path. The trial switch and the chip's note go. The word rules for an event and a reminder go (`calendarCreateRequest`, `reminderCreateRequest`, the word rules in `withCalendarRequests` and `withReminderRequests`, keeping the drafts) only if those kinds are live.
- L2 the kinds not live stay on the deep brain; GATE_S7 says per kind which sentence held it back.
- L3 stale text named in the planner's PART147 section 693, in the files this session touches.
- If no kind is clean in any form: nothing goes live; say so and stop. Do not loosen the rule.

CLOSE
- RESUME, BUILD_STATE, CODEMAP, PROBE_KIT, TEST_DISPOSITION true (rule 10). CI on the last code commit. No grid, no merge, no version change: package.json stays 6.8.8.7.

NOT IN THIS SESSION
- The teacher, speech, the ideas cap (session 8). Cloud Pro on demand and its chip count (session 9). The Pocket voice's length guard (the build after, unless it happens again).

---

PLANNER'S NOTE, 12-12 16:15 ET (replaces the planner's 16:05 note). Ty's word is given: no PAUSE 2; Gate L now.

VERDICT from Ty's two receipts and answer files at 7332773a (check it against your own reading)
- The rule names `simple`: 39 right in clean kinds on both sets, tied with `confirm`, and faster (2.4 to 2.6 s). Clean kinds (cmdBothSimplePassKinds 232): timer 16 of 22, browser 16 of 22, calendar_event 3 of 8, reminder 4 of 8.
- Ty rules open_app and play live as well [T 12-12 15:55], knowing each has one false start on the held set under `simple` (h-n03 opens Maps; h-n19 plays Copper Wrens). Media (c07 paused on "Resume the music.") and shortcut (h-n12 ran Yurt Lights Off on a remark) stay on the deep brain.
- The confirm question answered yes on every false start and no on one right command a set: no effect. The first-batch reading let n19 through, so browser is not clean in it; it lifted calendar events to 7 of 8 and saved about 0.6 s.
- c52, c53, h-c52, h-c53: refused as "a page with no address" and sent on; none became a play.

GATE L, now
- L1 LIVE_COMMAND_READ 'simple'; LIVE_COMMAND_KINDS timer, browser, calendar_event, reminder, open_app, play. The other seven forms go with their code and tests (rule 19): the confirm question and its prewarm, the required reader's path and the first-batch reading, on the TypeScript and Swift sides, keeping only what `simple` uses. The probe keeps an arm only if it needs no app code path.
- L1b the switch stays, as the control and no longer a trial: TIA › Check-up › Skills, one switch, on by default, that turns reading Mac commands on this Mac on or off (off: every sentence goes to the deep brain, as before this session). Its line says which kinds are read on this Mac. The chip's trial note goes. TRIAL_COMMAND_READ and TRIAL_COMMAND_KINDS go. Session 8 replaces this switch with one pill per kind.
- L1c the word rules for an event and a reminder go (calendarCreateRequest, reminderCreateRequest, the word rules in withCalendarRequests and withReminderRequests), keeping the drafts.
- L2 in GATE_S7, per kind not live and for open_app and play: the sentences that count against it, and the numbers of the forms removed (the first-batch reading's 7 of 8 calendar events and 1.8 s; the confirm question's yes on every false start), so nobody builds them again without knowing.
- L3 stale text named in the planner's PART147 section 693, in the files this session touches.

CLOSE
- RESUME for Ty, minutes first: pull and restart only (say whether Senses rebuilds). Then, in plain words: which six kinds she now does on this Mac, that pause, skip, resume and shortcuts still go to the deep brain, where the switch is and what Off does, and that the spoken check of these and "What's on my calendar tomorrow?" (Gate S's look, still owed) are in session 8's pause.
- RESUME, BUILD_STATE, CODEMAP, PROBE_KIT, TEST_DISPOSITION true (rule 10). CI on the last code commit; do not wait on it to write the papers. No grid, no merge, no version change: package.json stays 6.8.8.7.

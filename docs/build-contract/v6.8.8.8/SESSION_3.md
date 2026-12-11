LocAI v6.8.8.8, session 3 kickoff, version 1 of 12-09 20:00 with 12/10 session 2 results and addendum: her Mac commands, done properly.

Fresh Opus builder with Sonnet sub-agents. Branch claude/keen-faraday-rs7esi, at session 2's last commit. Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.8/PLAN.md, SESSION_2.md and GATE_S2.md (the tool lists and the one Mac tool `on_this_mac` it added; re-check every name below against it), docs/build-contract/v6.8.8.7/GATE_S4.md and GATE_S5.md (Gates H, C, F6 to F8, F13), docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_3.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

How the session runs

* Gates A, R and C, then a PAUSE for Ty's measurement, then Gate L (only what Ty rules). One code push per gate, code and its tests together, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, every test that reads the command samples, the tool lists or the replay script, the model-facing registry and completeness tests, the Accounts and Abilities composition tests, the three host tests that list local reads, and the `decide`-kinds test. A Sonnet agent watches each run to green. Push the next gate only after the last run has finished.
* No item may be left out, thinned or carried by you. If you cannot finish one, stop there, push what is whole, and say so.
* Rule 19: code you remove takes its tests with it, in the same push.
* No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only. Nobody but the CI VM is on Ty's Mac.
* No bolted-on patches (rule 21): a command is one thing in one place (`src/utils/tai/mac/macCommand.ts` its shape, `mac/commands.ts` its run) however it was asked for: the on-device read, a deep brain's tool, or `on_this_mac`. No word or phrase lists to read what Ty means. No baked replies. A stand-in refuses what the real call refuses; every schema sent to `decide` passes the kinds test (enum, boolean, string only).
* Sonnet sub-agents for lighter work
* Native code: say plainly in Ty's steps which Mac app must be rebuilt and the one command for it; if nothing must, say that.
* Scope honesty: docs/build-contract/v6.8.8.8/GATE_S3.md, one row per numbered item.
* Ty is not a programmer. Plain words; each step names the page, the tab, the control and the line on screen that proves the right thing is selected, with minutes, private-cloud calls and dollars.

What is known (Ty's receipts on v6.8.8.7 and v6.8.8.8 sessions 1 and 2)

* The on-device command read as built (one call, thirteen fields: `router/commandRead.ts` `commandFields`): 18 of 28 single commands right, 2 false starts of 22, 1 of 8 two-command sentences, 2 calls failed; about 880 ms added to a turn that is not a command; 2.4 s as the first read. Live it set 30 minutes for "30 seconds", asked "Open Notes?" after "play a song", "Open Mail?" to "Actually, just the first thing.", "Open Parking?" to a parking errand. It is off (`LIVE_COMMAND_READ` null).
* The deep brain's own tools ran the same commands correctly (Claude 30 of 30 on the replay).
* A timer holds minutes only (`mac/macCommand.ts:14,17-21`; the tool `set_timer` takes `minutes`).
* Media is play, pause, next, previous (`MEDIA_ACTIONS`, `Senses/MediaModule.swift:18` `mediaScript`); "Can you play Protest the Hero in Apple Music?" could not be done.
* Calendar and reminder adds are recognised by word rules (`senses/calendarDraft.ts:17` `calendarCreateRequest`, `senses/reminderCreate.ts:33` `reminderCreateRequest`); one answered "…I just kind of like when you call me boss." as a calendar add.
* LocAI's own lines are never given back to a model as conversation (`hostText.ts:48` `modelTurn`), so after "Timer set for 30 seconds." the next deep turn does not know a timer was set; session 1's D1 found the same cause behind an errand started twice.
* Ty, 12-09: "I don't need an approval simulator for every day work, common sense approval cards and steps for purchases, but I don't know if I need that for turning on a song or googling something."
* Session 2 as measured (tip fbeeea28; replay export 12-10 16:17 UTC; receipts on issue #101 of 16:12 and 16:35 UTC)

The private cloud, "Deep brain first, short list": 27 of 30 (As she is: 20 of 30). First sound median 1,384 ms. All three misses are a web search for something she knows (b1, b3, g1); b3 came back "couldn't read those pages" with no answer. 28 private-cloud calls, 10 of them on sentences Apple on this Mac answered alone under "As she is".
The short list with on_this_mac, 18 sentences: 15 right, 2 unwanted look-ups, no unwanted Mac command.
l1's reply read: "Got it, boss—Oswin is your brother. Correction: Remember something: it ran, but LocAI hasn't confirmed the result (not checked automatically). Anything else?" (the fact was kept).
e2 ("Stop. I don't need you to keep rereading the pages.") called remember: she kept something he did not ask her to keep.

GATE A (first, its own push): Ty's rulings from session 2, and four faults by cause

A0. Ty's ruling [12-10]: the private cloud goes live on "deep brain first": LIVE_TURN_ARRANGEMENT.pcc = 'deep-first', LIVE_DEEP_TOOLS.pcc = true, LIVE_DEEP_TOOL_LIST.pcc = 'short'. The paid model's settings do not change. The trial switch then reads true for what is left to try (the command read, R4). "As she is" in the replay now means these settings; keep the older arrangement selectable for the private cloud as a named pill ("On-device decision first") so it can still be measured.
A1. A look-up that reads nothing does not leave him without an answer. When a look-up the deep brain asked for returns no readable page, the deep brain is told so and answers from what it knows, saying the pages could not be read; LocAI's line does not stand alone as the reply. One place (turn/deepTools.ts, the look-up's result). Test with a made-up failed read.
A2. No correction after a keep that was kept. Find why l1's turn carried "Correction: Remember something: it ran, but LocAI hasn't confirmed the result (not checked automatically)" (the action-truth guard's wording for an action with no automatic check, capabilities/actionTruth.ts and actionState.ts): a keep's result is the keeper's own outcome and is known; the guard reads it (session 1's doneOnRoute) and says nothing when it was kept. Session 1's judge check noFalseCorrection learns this form too.
A3. The replay does not depend on Ty's calendar. Its calendar and errand cases (j1, k1, n1) read his real calendar; k1 and n1 find his real Chicago trip, which ends 12-17, and he is clearing test entries from his calendar now. Under the replay's one mark (telemetry/replayGate.ts), calendar and trip reads return a made-up calendar held with the replay script (a trip next week, an empty today); nothing of his is read or shown in a replay's replies or export. Test: with an empty real calendar the three cases still pass; a replay's export holds no title from his calendar.
A4. A keep he did not ask for. Add a judge check noKeep to the replay's cases where he asks for nothing to be kept (all but c1 and l1), report how many of the 12-10 export's cases it would change from this document's account (e2), and tighten the remember tool's description and its line in the tools' rule in their one place so it is for what he asks her to keep; no replay sentence in the wording. Measured in Ty's next replay, not asserted.

GATE R: the on-device read, as small questions

* R1. Two questions in place of one. First, one small `decide`: what, if anything, he is telling her to do on his Mac now, and whether a second thing follows: two enum fields, `first` and `then`, over the kinds (none, open an app, media, a timer, one of his shortcuts, his browser, add a calendar event, add a reminder). Then, only for a kind that is not none, that kind's own question with its few fields (R2). A turn that is not a command pays for the first question only. `router/commandRead.ts` is rewritten to this; the thirteen-field schema, its turn-facts variant and their tests go (rule 19).
* R2. Each kind's details, each at most four fields:
   * a timer: action (set, cancel, time left), amount (digits, as a string), unit (seconds, minutes, hours), what it is for;
   * media: app (music, tv, spotify), action (play, pause, next, previous), what to play (as he said it) and what that is (an artist, an album, a song, a playlist, or unsure); empty for a plain play;
   * an app: its name as he said it;
   * a shortcut: which of his approved ones;
   * his browser: which (his default, or one he named that is installed), open a page or search, and the address or the search words;
   * a calendar event or a reminder: no details here; the turn goes to the existing exact draft (`senses/calendarDraft.ts`, `senses/reminderCreate.ts`), which reads the day, time and title as today and says what it still needs.
* R3. The samples grow (`scripts/probe/command-samples.json`), all made up: at least 40 single commands across every kind (timers in seconds and hours, named plays, pages and searches, event and reminder adds), at least 30 sentences that must not act (questions about timers, music, apps and browsers; things said in passing; made-up sentences in the shape of the three that false-started; a sentence that only contains "call" or "put it"), 12 two-command sentences. The step `replay-commands` measures two candidates of the first question (its instruction plain; its instruction with two worked examples) and reports, per candidate: commands right in all and per kind, false starts, pairs right, failed calls, the median time of the first question alone and of a whole command. Numbers only; on device; no cloud call.
* R4. The trial switch turns the read on again for his conversations (session 5's F13 took it out), reading first as F7 built it (a command is run by LocAI and no deep brain is asked; otherwise the turn goes on, never both at once). With the private cloud live on "deep brain first", every command on the free path spends a private-cloud call until the read is live. The read goes first (as F7 built it), so a command it reads spends none; test that no private-cloud call is made on a turn the read ran. R3's receipt adds how many of the sample commands the read would have saved a deep call on.

GATE C: what she can do, added

Each is one command in `mac/macCommand.ts` and `mac/commands.ts`, reachable from the read, from a deep brain's tool and from `on_this_mac`, through the dispatcher, with its Abilities card, its "Asks first / On her own" pill and its Activity record.

* C1. A timer of any length he says. One length (milliseconds inside; seconds, minutes or hours as he said it), from 5 seconds to 24 hours; the tools take an amount and a unit; her line says it in his unit ("Timer set for 30 seconds."). The countdown pill and Today's list need no change beyond reading it.
* C2. Play something he names in Music: an artist, an album, a song or a playlist from his library, by Music's own scripting (`Senses/MediaModule.swift`; the shared script runner). Not in his library: open Music's search for it and say she could not start it herself; never claim it is playing. Spotify: open its search for it and say the same. TV: not offered. Senses' permission text stays true.
* C3. Open a page or a search in his browser: "open Chrome and google projectors". A new ability: his default browser, or the one he names if installed; a web address (http or https only; never a file or script address) or a search (Google unless he names another engine LocAI holds an address for; an engine it does not hold: Google, and she says so). Opened by macOS as an app is (`Senses/AppsModule.swift`). She does not read the page back in this session; her line says what she opened.
* C4. Everyday commands run when he asks [Ty 12-09]. The default pill becomes "On her own" for opening an app, media control, playing something named, and opening a page or search. A pill he has set himself stands. Creating an event or a reminder keeps its pill; a shortcut keeps "Ask first / Run freely" and its effect bound (v6.8.8.7 F8). The Abilities page says this in one line where these cards sit.
* C5. Adding an event or a reminder is a command like the others: the deep brain's tools gain `add_event` and `add_reminder` (no arguments: LocAI drafts from his words, as today, through the same approval), and the read has the two kinds (R1). The word rules that recognise an add stay in this gate so nothing regresses while the read is off; Gate L removes them with the change that sets the read live.
* C6. What LocAI did is part of what a deep brain is sent next. In the one place its own lines are held back (`hostText.ts` `modelTurn`), a line that reports something LocAI did on a turn (a command run, asked or declined; a keep; an errand started) is given to the next deep turn as a fact marked as LocAI's, not as her words. The paid lane's rules on what it may see apply to it as to any turn. Tests: after "Timer set for 30 seconds." the next request carries that fact; a host line that only narrates ("Checking the schedule…") still does not.

PAUSE: Ty's measurement (write in RESUME; about 20 minutes; no private-cloud calls; a few cents only if he tries her on the paid model)

1. Get the new code, rebuild what you named, restart.
2. The read (about 8 min; on this Mac only); asks "Post it?":

   ```bash
   npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
   ```

3. Try her (about 8 min), trial switch on, "Start fresh" first: a 30-second timer; "how long is left"; cancel it; "play" an artist from his library by name; "pause"; "open Chrome and google projectors"; "open Notes and set a timer for two minutes"; one sentence that is not a command. Export the conversation. Then stop. The planner reads the numbers with Ty.
4. The private cloud's replay under its live settings (about 10 min; about 28 private-cloud calls), brain card "Apple + Private Cloud", pill "As she is", the line must read "This run: Apple's private cloud · As she is"; Export. It measures A1 to A4.

GATE L: after the pause, only what Ty rules

* Proposed bar, his to change: at least 9 in 10 single commands right, no false start, at least 9 of 12 pairs, no more than 500 ms added to a turn that is not a command.
* If met: `LIVE_COMMAND_READ` is the winning candidate; `calendarCreateRequest` and `reminderCreateRequest` and their tests go (C5), their drafts stay; the trial switch reads true for what is left.
* If not: nothing changes; GATE_S3 says what missed, per kind.

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.

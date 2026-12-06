Session 2B, same branch, same rules. You were given the first draft of session 2's kickoff. Ty's revision, written after his session 1 results, never reached you: the saved SESSION_2.md says his fill-in lines were blank. Everything below is what that revision added. Save this as docs/build-contract/v6.8.8.6/SESSION_2B.md. Your first reply repeats the title line of this message so Ty can see you have it.

Ty's results on 27c74382: memory-1, sleep-1 and recall-0 passed. Check-up still fails to render. "Remind me to stretch in one minute" did not give him a reminder. notify-0 passed on 12-05 (NOTIFY_POSTED_AND_SHOWN), so Gate B2 was right to build.

Gate H2, one push with the skip marker:

1. Check-up fails to render (first). "Cannot read properties of undefined (reading 'after')" at proofLine, src/components/SleepHistory.tsx:25-32. Line 27 reads r.sources.after and r.set.after on any change with a replay. scripts/tai-store/sleep.mjs:423 stores the practice step's replay (sleepPractice.mjs:132), a different shape. Name which writer's record breaks it. Each kind of change gets its own true proof line. One bad or unknown record never takes the page down. Test: one record of every kind the launcher can write, and one malformed.
2. Mini TIA's nodes are solid, not hollow, in Mini only (src/styles/78-ui-blocks.css:615, background: transparent). If the drawn neuron in the small orb is faint, raise it to match and say so.
3. The changes node is bright pink on both orbs: #7fe3ff becomes #ff4fa3 everywhere it is the changes colour (taiScene.ts:40 OPEN_COLOR, deliveryBus.ts, TaiDelivery.tsx, the CSS, docs/reference/tia-design/). Ty: cyan is her resting colour. Check pink is not one of her state or brain colours; if close, say which.
4. The rail: "Conversations and history · Activity" sits below Wake phrases and above Shortcuts. The Diagnostics pill sits below the TIA Native status, near the bottom. Everything else keeps session 1's order. Rewrite tests/mounted-ui/v6886-gate-r-rail-order.tsx for all eight cards.

Gate A2, one push with the skip marker:

5. Only something owed is an open loop. Ty's Today lists "Ty is in a long-term commitment." as his to do: a fact filed under the commitment category became a loop (standing/live.ts noticed read; board.ts). Find where the noticer decides the category (scripts/tai-store/noticer.mjs) and make it say, as a typed field, whether an action is owed. No phrase list. A fact stays a memory and is not a loop. Loops already stored from facts are closed as "not something to do", not silently deleted.
6. "Quit Google Chrome to free some memory?" was offered while LocAI runs in Chrome. The app LocAI's own page runs in is never offered (board.ts suggest; the ours and protected marks from scripts/tai-standing/macSense.mjs).
7. One item appears once on Today: the same loop showed in Still open and again as a suggestion, with a doubled full stop ("commitment.. Done with it?"). The "done with it?" offer rides on the loop's own row. No doubled punctuation.

Gate B2b, one push with the skip marker:

8. "Remind me to stretch in one minute": draftReminder (src/utils/tai/senses/reminderCreate.ts:59) reads a day and a clock time only, so "in one minute", "in 20 minutes", "in an hour" become part of the title with no due time. A length of time from now is a due time. The card says the exact time it worked out.
9. Say where the review card appears when he asks by voice on the stage, by voice in Mini, and typed. He must see it where he is talking, without opening another page. If he would not, fix it.

Then the close: tests for what you touched, GATE_2B.md, RESUME and BUILD_STATE, commit with no skip marker, node scripts/preflight.mjs --runs-ci, push, read the CI Mac's run. RESUME's steps for Ty: pull and restart; open Check-up; "Remind me to stretch in 20 minutes", approve, see it in Reminders; reload, wait a minute, close the tab, see the notification; look at Mini's solid nodes, the pink node on both orbs, the two rail moves, and Today without the commitment line or the Chrome offer. Nothing else. Then stop.

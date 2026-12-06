LocAI v6.8.8.6 "Errand", session 5A kickoff, version 1 of 12-06 12:55: carried corrections, then one task she can carry. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/exciting-lovelace-bouhrn, tip 7dc27984 (CI green, run 47674938601). Read docs/HOUSE_RULES.md, RESUME.md, docs/LocAI_CODEMAP.md, then docs/build-contract/v6.8.8.6/PLAN.md (session 5). Save this as docs/build-contract/v6.8.8.6/SESSION_5A.md. Push each gate with the skip marker; the session's last push carries none, after node scripts/preflight.mjs --runs-ci. Gate tests only for touched code, plus any test that scans the folder you add a file to (4B's CI failed on tests/mounted-ui/tai-companion.tsx's import list). No merge, no grid dispatch. Your closing message repeats Ty's steps in full, every command in its own code block, and lists every question with its default in one table.

This session is Gate K and Gate F only. Gate G (the step loop and the exact-terms card) is session 5B, with its own kickoff and a mock-up of the card. Do not start it.

Standing limits: she never types a password, card or one-time code; nothing personal leaves the Mac; made-up data only in tests and fixtures; no word or phrase lists to read what Ty means; a change to a routing or turn-facts field ships with cases that must not change and is chosen by route-1 on Ty's Mac.

GATE K: carried corrections (from Ty's run on 7dc27984, session tai-mxc402og-ylqwq6, and route-1 receipt on issue #101)

K1. The request wording. route-1 measured: w14e 14 of 20, s4 14, n1 17, n2 17; routing d 47 of 61. Winner by your rule: n1. Make LIVE_REQUEST_WORDING 'n1' in src/utils/tai/router/intents.ts and update scripts/probe/route-1.test.mjs (line 134 pins 'w14e'). Ty may have the same one-line change locally; RESUME tells him to discard it at the pull.

K2. The word "waiting". All four wordings miss q07 ("Waiting for who?" after her "I'm waiting.") and q09 ("I've been waiting for the bus for twenty minutes."); n1 also misses q13 ("Wait, let me think."). Add at most two candidate wordings built on n1 that change only how `waiting` and `hold` are described, add at least four more cases (two real asks for what is waiting, two ordinary sentences that use the word), and let route-1 measure them beside n1. Same winner rule; name the one-line change for each outcome in advance.

K3. His words dropped as her echo (LocAI Voice). In that session's voice log, turn apple-u8 began with an 8-character result at 1796577884170 while reply r7 was still playing, so `turnDuringPlayback` was set (BargeIn.swift:827). r7's last segment ended at 1796577890408. Ty then spoke for about five seconds (level events voiced, 10 to 50 milli, 1796577892621 to 1796577897822; results to 79 characters). At close, `turnDuringPlayback && !turnBargeConfirmed` (BargeIn.swift closeTurn, about line 1065) dropped all 79 characters as "playback-turn". He had said "I need to correct you" and more; she never received it. Fix by cause: speech heard after her playback ended, at his level, is his turn; only the part heard during playback is echo. Do not loosen echo protection: every existing barge-in scenario passes, and the same log's u12 to u15 (no voiced buffers, peak 0, her own audio) stay suppressed. Add a scenario built from these timings.

K4. The misheard word still reached the lookup, twice.
 a. r7's route has no `lookup.heard`, and nothing says whether the check found nothing, was late, failed or was not asked. Record the check's outcome and its ms on the route every time.
 b. Find why "…bake bread this weekend. So which flowers should I buy?" got no fix (flowers to flours passes the host's spelling check). Report the cause from a measured run on the check's own prompt, not a guess; if Apple's answer is the cause, measure up to three instruction wordings on at least 12 made-up sentences (half with nothing misheard) as a probe part, and Ty's run picks.
 c. After Ty said "I'm looking for baking flour, like F-L-O-U-R." she offered to search for baking flour; on "Go ahead" the lookup searched the earlier sentence again (hybridBrain.ts:293 `askedSubject` takes the last complete request from history; route `lookup.source: 'offer'`). The search after an accepted offer must be for what she offered. The heard-word check must also run on an offer's lookup (webLookup.ts:491 runs it only for `from === 'turn'`).

K5. "Who are you?" was answered "I'm the foundation model." (r1, Apple on device, light profile, first turn of the session; that turn's decision also ran with 186 instruction characters where later turns have 375, so the lessons were not in it). Find the cause of each. Add identity cases to the check-up so this is measured.

Push Gate K.

GATE F: one task she can carry (PLAN, session 5)

What the code has today (read at 7dc27984):
- The only code that acts on a real page is src/utils/tai/browser/browserInteract.ts ("search this site for X").
- src/utils/tai/hands/tripPreparation.ts `readTripEvidence` needs a hand-given window, account, sender and subject; it returns calendar and mail evidence with stable ids; nothing reads an email's contents into terms.
- The Shelf reader needs the word "shelf" (src/utils/tai/senses/shelfReader.ts:22).
- Spotlight matches the display name only (scripts/tai-native/Senses/SpotlightModule.swift). VisionModule.swift has no table reading.
- "Still open" on Today comes from src/utils/tai/standing/board.ts; `WorkSteps` in src/components/TaiJobs.tsx was built in session 3 for this and has no caller yet.
- `request` is asked in the turn-facts call (turnFactsSchema), not the routing decision.

Build:
F1. An errand record in the launcher: the goal, the fields Ty confirmed, the evidence with its ids, what is still missing, what was tried and its outcome. It survives a restart, shows under "Still open" on Today with its steps (WorkSteps), and a correction ("actually Saturday") revises the same errand, never a second one.
F2. She finds the trip herself: a read plan over the sources Ty has approved (Calendar, Mail, the Shelf) without him naming where things live. The Shelf no longer needs the word. What she found is shown with its source before anything is used, and a missing field is asked for, never guessed.
F3. Spotlight gains date, type and tag filters inside approved folders. Apple Vision's table reading sits beside the current text reading.
F4. The turn facts gain "act for me" (he asks her to do an errand for him, as against asking how). Measured by route-1: at least 8 act cases and at least 8 that must stay as they are (a question about how to book, a statement about a trip, a story about booking). Candidates as wordings on top of K's winner; request cases right must not fall, and routing d stays at or above 47 of 61.
F5. In 5A an errand ends at "ready to act": the terms she gathered, shown on Today. She presses nothing on any page in this session.

Design: Today's locked look (docs/reference/tia-design/today.dc.html). Toggles and pills; no checkboxes, native dropdowns, carets or long lists; no orphaned text.

Push Gate F, then close: RESUME's steps for Ty, in full: pull and restart; route-1 (say the minutes); the one-line change if a winner differs; turn-1; one spoken conversation (the bread and flour question; say a sentence right as she finishes a long answer; ask "who are you?"; correct something she remembers); then, with a made-up trip he adds to Calendar in one step you write out, "find my Chicago trip" and "actually Saturday", a restart, and a look at Today's "Still open". Nothing else.

LocAI v6.8.8.6 "Errand", session 5B kickoff, version 1 of 12-06 15:10: repair what 5A's run showed, then the step loop joins the app. Repeat this line as the first line of your first reply.

(Attached by Ty: the locked mock-up `Main.dc.html`, saved as `docs/reference/tia-design/terms-card.dc.html`.)

Fresh Opus builder with Sonnet sub-agents. Branch claude/exciting-lovelace-bouhrn, tip ee3c34dc (CI green on 1ba9c0cc, run 47686274831). Read docs/HOUSE_RULES.md, RESUME.md, docs/LocAI_CODEMAP.md, docs/build-contract/v6.8.8.6/PLAN.md (session 5), GATE_K.md and GATE_F.md. Save this as docs/build-contract/v6.8.8.6/SESSION_5B.md. Push each gate with the skip marker; the session's last push carries none, after node scripts/preflight.mjs --runs-ci. Gate tests only for touched code, plus any test that scans a folder you add a file to. No merge, no grid dispatch. Your closing message repeats Ty's steps in full, every command in its own code block, and lists every question with its default in one table.

Two gates, in this order. After Gate R's push, say how much of your context is used. Above half: close the session there, and Gate G is the next fresh session from this same document. Do not start Gate G above half.

Ty's rule for this session (12-06): no bolted-on patches. Each item is fixed at its cause, and where the cause is Apple's model, the fix is chosen by a measured run on his Mac. No word or phrase lists to read what Ty means. She never types a password, card or one-time code. Made-up data only in tests and fixtures. Ty has n1a and act-off as local one-line changes; RESUME tells him to discard them at the pull.

Evidence: route-1 and turn-1 receipts on ee3c34dc (issue #101, 19:20 and 19:25 UTC); Ty's sessions tai-mxc89mt4-uux205 (the probe sentences) and tai-mxc8s1ad-ir2vsv (a conversation that ended on its own).

GATE R: repairs

R1. She hung up on him after five minutes. tai-mxc8s1ad: mic.started 1796585768564, mic.stopped "timeout" 1796586070046, session left idle, nothing said. LocAI Voice arms a deadline from the start of listening (VoiceModule.swift about lines 644 to 648, max(10, min(maxSeconds, 1800))) and the page asks for 300 (appleSpeechAdapter.ts:1646). A conversation must not end on a clock that runs from its start. Listening ends only after a stretch with no speech from him and no reply from her (default 5 minutes; a setting later), and when it ends she says so in a few words and the stage shows it. That session's export was also incomplete (evidence.complete false, no voice log, no commit): an ended conversation is retained whole, however it ended.

R2. "I'm an AI trained by Apple." tai-mxc8s1ad r1 ("Who are you?"), and then the same line, word for word, to "What do you know about me?" (r4), "Can you tell me a short story?" (r9) and "By all means, continue." (r11). Apple on device, light profile, fixedTokens 770 each time, so the persona was there. The existing repeat check caught it once (r2, nonAnswer kind "repeat") and missed three. On 7dc27984 the same question got "I'm the foundation model."
 a. Find why the light session answers who it is with Apple's own identity, by a measured run: the check-up's identity cases (i01 to i07) as a probe part under up to three arrangements of where and how her identity is given to the light session. Ty's run picks.
 b. Find why the line came back to unrelated messages (the light session's own history is the first place to look). A reply that was wrong or not spoken must not stay in the session she answers from.
 c. A reply that is one of her earlier lines in this conversation again, word for word, to a different message, is not an answer: not spoken, and the turn is answered by the deep seat. Today's check looks only at her previous line.

R3. Two faults in K3's new path (tai-mxc89mt4, apple-u2).
 a. His turn kept after her playback is never answered: the page still marks it `held-during-playback` and that is in UNSURE_NOT_ANSWERED (appleSpeechAdapter.ts:256 and 1008). "…many legs does a spider have?" got no reply; he waited 37 seconds and asked "Are you still there?". A turn LocAI Voice kept as his (`afterHerPlayback`) is answered.
 b. Its first word was cut: "How" was heard over her last half second and dropped as the playback part (`playback-part`, 4 characters). The part heard during her playback is dropped only when it is her words (`looksLikeEcho` against what she was saying); otherwise it is his. Scenario from these timings.

R4. One way to decide what to search for. Measured: the heard-word check gets 9 of 14 under h0, h1 and h2, misses five of the seven misheard sentences, and says "nothing misheard" to the bread question both times in about 0.7 s. It does not work. In tai-mxc8s1ad: "Sure, go ahead." after her "Want me to look?" was read as `resume`, nothing was searched, and she said "I'll search the web… and report back" (r6; again at r8); "That didn't work. Can you try again?" was searched as those words and fetched pages about error messages (r7, heardCheck failed, 1090 ms).
 a. Retire the heard-word check, the five-word offer rule and the "explicit query" skip. One query writer takes his turn and the exchange before it (what she offered, what he corrected, what the last search was) and returns the search to run, or that no search is asked.
 b. Candidates: Apple on device, and the private cloud. Measured as a probe part on the 14 sentences plus at least 8 exchange cases (yes to an offer; "try again" after a failed search; a spelled-out correction; a new topic that must not inherit the old search; a statement that asks for no search). Printed per candidate: searches right, and the wait added. Ty's run picks. Bounded; a late or failed answer means his words as heard, and the route says so.
 c. She never says she will do something this turn does not do. Find why r5's route recorded no offer when her reply asked "Want me to look?", and why an accepted offer became `resume`.

R5. "Act for me" never fires. route-1: a1 and a2 both 10 of 20, with all ten act cases answered false; with the field in the turn facts, request cases right fell from 22 to 16 (a1) and 17 (a2). Ty has turned the field off. Print Apple's raw answers for the act cases first. Then measure three arrangements: an `act` choice in the request field; a typed call of its own beside the others; a value of the routing decision's intent. One qualifies with at least 8 of 10 act cases, 10 of 10 that must stay, request not below 22 of 24, routing d not below 47 of 61; among those, the least added wait. If none qualifies, an errand starts from a pill beside the composer and on Today, and voice stays off until one does.

R6. What she knows about him. tai-mxc8s1ad: "Tell me any facts you remember about me." recalled 0 memories and she recited the last conversation's summary (r3); "What do you know about me?" went to the light seat as small talk (r4). The summary carried from the conversation before turned a failed search into a fact ("you're still hunting for a bread-specific flower list"; later "you mentioned preferring flour with F-L-O-U-R in the name"). Find each cause. An open question about what she knows of him is answered from her note about him and her memories. A handover summary does not present a failed lookup or his correction of her as something he wants or prefers. Two new check-up cases.

R7. Request wording. n1a won (22 of 24; n1 19; n1b 20): make it live and remove the losers. Its misses stay as cases: q07 ("Waiting for who?") and q08 (his question after a hold). Add: a sentence that continues his last one ("And I can only take one small bag. So what are three things I should pack first?" after "I'm planning a short trip to the coast.") must not be a hold (tai-mxc89mt4 r7). Up to two candidates on n1a for those three; same winner rule.

R8. While LocAI's native apps build at start, the stage says so. Today it is blank until they finish (four apps rebuilt on Ty's pull because build.mjs is in every app's source hash, build.mjs:45).

Push Gate R. Report context used.

GATE G: the step loop joins the app (PLAN, session 5)

What the code has (read at ee3c34dc):
- The practice loop is scripts/tai-native/practice-run.mjs `followPlaybook` (playbook label first, Apple's typed pick among the page's own controls when a label is missing, host checks each step, the commit step found and never pressed). Its callers are sleep practice and the probes; nothing in src.
- The only code that acts on a real page is src/utils/tai/browser/browserInteract.ts (search this site for X).
- src/utils/tai/browser/commitRules.ts refuses every commit-tier step with no override. LocAI Browser's native `act` (BrowserModule.swift about line 405) trusts the host's tier and does not wait for the page after a press.
- Exact terms, approval bound to a digest, one action id, and "uncertain until a later read confirms" exist only in the fake pilot (src/utils/tai/hands/pilot.ts `approve`, `submit`, `reconcile`).
- 5A's errand (src/utils/tai/errands/errand.ts, scripts/tai-standing/errands.mjs) ends at `ready`.

Build:
G1. One runner, used by the app, sleep practice and the probes (not a copy): observe, pick the next control, host checks (site, staleness, tier), act, wait for the page, check what changed. An errand that is `ready` can go on to the practice site with it.
G2. The exact-terms card, to the locked mock-up (Ty attaches Main.dc.html; save it as docs/reference/tia-design/terms-card.dc.html). Lot, in, out, vehicle, price and fees, total, cancelling; each term with where it came from (the page, Calendar and confirmed, he told her). One primary pill. The five moments: she asks; a term changed since his yes (she stops before pressing and asks again, the changed term marked); the page did not answer (pressed once, not again, the booking's one id shown); reserved (the confirmation read from the page); a payment step (his to press; she has filled nothing in). The same errand's row and steps on Today. By voice she reads the terms in a sentence, and a spoken yes counts only for the terms she just read.
G3. His yes is bound to those exact terms, that one control and that page. One id per booking across every attempt. A press with no answer in time is "uncertain" until a later read of the page confirms or denies it; never a second press.
G4. Where she may press: on the practice site this Mac serves, after his yes, the card's one control, once. Everywhere else the commit rules refuse as today (session 6 opens real pages). practice-1 still passes 4 of 4.
G5. A new read-only probe, `site-0`: with Ty watching, her browser opens ParkRDU's booking page signed out, lists each step's controls and whether it posts a form, and stops before any account or payment step. Counts and labels only.

Push Gate G, then close: RESUME's steps for Ty, in full: pull (discarding his two local one-line changes) and restart; route-1 (say the minutes) and each one-line change it names; turn-1; practice-1; one spoken conversation (who are you; what do you know about me; the bread and flour question, then "go ahead" to her offer; talk past five minutes; say a sentence over the end of one of her answers); Checkpoint 1: with the made-up Chicago trip in Calendar, ask her to book parking for it on the practice site, to the card, a yes, and Reserved; then `site-0`. Nothing else.

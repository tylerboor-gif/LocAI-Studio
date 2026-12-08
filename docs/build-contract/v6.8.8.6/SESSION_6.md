LocAI v6.8.8.6 "Errand", session 6 kickoff, version 1 of 12-06 20:05: real pages on ParkRDU, then conversation by design, then the close. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/exciting-lovelace-bouhrn, tip e31728bc (CI green on f4a8ae9f, run 47711501957). Read docs/HOUSE_RULES.md, RESUME.md, docs/LocAI_CODEMAP.md, docs/build-contract/v6.8.8.6/PLAN.md (session 6), GATE_R2.md and GATE_G.md. Save this as docs/build-contract/v6.8.8.6/SESSION_6.md. Push each gate with the skip marker; the session's last push carries none, after node scripts/preflight.mjs --runs-ci, and an agent watches that run to green. Gate tests only for touched code, plus any test that scans a folder you add a file to. No merge, no grid dispatch. Your closing message repeats Ty's steps in full, every command in its own code block, and lists every question with its default in one table.

Three gates, in this order: H, C, Z. After Gate H's push, say how much of your context is used. Above half: write Ty's steps for Gate H only and close; Gates C and Z are the next fresh session from this same document.

Standing rules. Add the first to docs/HOUSE_RULES.md as a numbered rule in Ty's words:
- No bolted-on patches, in any development from now on (Ty, 12-06). Each fix resolves the issue at its cause, improves TIA and lifts the experience as a whole. Where the cause is a model's behaviour, the fix is chosen by a measured run on Ty's Mac.
- No word or phrase lists to read what Ty means. She never types a password, card or one-time code. Ty presses Pay himself in this build. Nothing personal leaves the Mac without his say-so. Made-up data only in tests and fixtures. Ty has two local one-line changes (the query writer to pcc, the act arrangement to own-call); RESUME tells him to discard them at the pull.
- Design: toggles and pills; no checkboxes, native dropdowns, carets or long lists; no orphaned text.

What Ty's runs on e31728bc showed (issue #101 receipts 23:36 to 00:35 UTC; sessions tai-mxchz042-mzl1bz, tai-mxcjc1ru-jj0o8d, tai-mxcjmxih-of3tp6):
- Checkpoint 1 passed by voice from the errand pill: trip found in Calendar, "Actually, Tuesday, instead of Monday" revised it, terms read, "Yes", "Reserved for $40.50. Confirmation PRACTICE-4471, read from the page." practice-1 4 of 4.
- route-1: routing d 47 of 61. Request: n1a 23 of 25 (stays). Query writer: private cloud 22 of 25, Apple 18. Act (right of 10 / stay of 10 / request / routing / added ms): request-choice 5/10/18/47/95, own-call 9/8/22/47/0, intent 9/7/22/43/38. Identity: 0 of 7 under last, first and turn.
- site-0: ParkRDU's first page read, nothing pressed: 14 controls, 3 buttons, 9 links, 2 text boxes, no selects, 1 submit that posts a form, 3 commit-tier controls, no account or payment fields.

GATE H: real pages (PLAN, session 6)

ParkRDU, for this gate. The booking page is https://parkrdu.com/RaleighDurhamBooking/ (title "Raleigh-Durham International Airport - Reservations", run by Chauntry; the airport's own parking page is https://www.rdu.com/parking). Its first step has an entry date and time and an exit date and time (the times are the site's own drop-downs in 30-minute steps, not native selects) and a promo code link; its submit posts a form. site-0's default address https://www.parkrdu.com/ was a guess: make the booking page the default. Ty parks in the Central lot. His real trip in Calendar is "Chicago December Monthly Trip", Mon, Dec 14 to Thu, Dec 17, 2026; he told her Tuesday instead of Monday. Nothing past the first page is known; the run Ty watches is how it is learned.

What the code has (read at e31728bc):
- scripts/tai-native/step-runner.mjs is the one runner (observe, pick, check, act, wait, changed). Its only press of a commit step is `pressApproved`, on an origin the caller allows; today that is the practice site.
- scripts/tai-native/commit-rules.mjs `classifyStep`: any POST submit and any control named with a commit word is commit tier; `takesPayment` marks payment. The app's src/utils/tai/browser/commitRules.ts shares it.
- scripts/tai-standing/booking.mjs: the booking service and store (`termsDigest(terms, control, pageUrl)`, one id per errand, PRESS_WAIT_MS 8000, states asking, changed, payment, uncertain, reserved, not-reserved, stopped, failed).
- scripts/tai-native/practice-booking.mjs reads terms by the practice site's own layout (`readTerms`, `readConfirmation`, BOOKING_STEPS). That reader is the practice site's; it does not read any other site.
- LocAI Browser keeps no cookies or sign-ins (one non-persistent store per task, BrowserModule.swift); its native `act` trusts the host's tier.
- src/components/TaiTermsCard.tsx is mounted in the stage's approvals slot (TaiAppHost.tsx:809); a reserved card stays for CARD_RECENT_MS (10 minutes).

Build:
H1. A commit-tier step that is not payment (ParkRDU's date search, "Continue", "Reserve") becomes an ask-first step: she says what she is about to press and why, the card names that one control on that one page, and his yes presses it once. Payment stays his: she stops, has filled nothing into payment fields, and shows him the page.
H2. LocAI Browser checks the tier itself before any press (the same rules, natively); a press the host called interact but the page makes commit is refused there too.
H3. Reading the terms from a page she has never seen: one reader for any site. Apple on device fills the terms (lot, in, out, vehicle, price, fees, total, cancelling) from the page's own text as a typed answer; the host keeps a value only when it appears on the page as written; a term the page does not show is "not shown", asked about or left out, never guessed. The practice site's own reader is replaced by this one, so practice measures the reader she will use.
H4. Personal fields. A page may ask for a name, email, phone or plate before payment. She types only a value he confirmed for this errand on this site, each shown on the step card before it is typed. Password, card and one-time-code fields are never hers.
H5. "Keep me signed in" per site: opt-in, off by default, in her browser only. He signs in himself, once, in her browser's window; she never sees or types the password. If ParkRDU lets him book as a guest, nothing is asked.
H6. After his payment: she reads the confirmation from the page, records it on the errand, and later matches the confirmation email by sender, subject and date (never the body).
H7. A per-site playbook is learned from the run he watches (the steps taken, by role and label) and practised in sleep on the practice site's copy of that shape; the real site is never visited in sleep.
H8. The lot is a term he confirms: Central. Where a page offers several, she picks the one he confirmed, by its name on the page, and says so.
H9. The exact-terms card becomes a popover beside the stage, where the ideas and changes popover opens (TaiDelivery.tsx `stagePopover`), and no longer shifts the stage or the composer. It opens by itself when she asks and stays until he answers; while it is open the ideas popover gives way. After "Reserved" (or any end) it closes when her reply ends; the errand stays on Today. In Mini it appears where he is talking, as the review card does. The card's contents are the locked mock-up's, unchanged (docs/reference/tia-design/terms-card.dc.html).

Push Gate H. Report context used.

GATE C: conversation, by design (the planner's designs; Ty: it must feel natural in conversation, the way a person would do it)

C1. Looking things up. She looks something up the way a person would: when he asks something that needs it, when he says yes to her offer to look, or when he asks her to try again. When she is unsure whether he wants a search, or a word seems misheard, she asks or offers ("Did you mean flour?", "Want me to look that up?"); she never searches on a guess.
- In the code: whether to look has exactly two sources. One, the routing decision's needs-fresh field for this turn. Two, his yes to a search she offered, or his asking her to try a search again. Nothing else starts one. Today hybridBrain.ts:785-787 asks the query writer whenever his turn answers any question of hers (`answersHer`) or follows a search (`afterSearch`), and the writer's "search" alone starts a lookup: in tai-mxchz042 he told her he has ADHD and she searched "ADHD and working habits of people with ADHD" and read pages to him, then ran the same search when he asked her to remember his Chicago trip.
- What to look for is always the query writer (the private cloud: make `pcc` live). Asked outside a fresh-marked turn, its answer says which it is: a yes to her offer, a retry, or neither. Its "no search" stands; it cannot start one by itself.
- Delete the lead-word rule (`explicitWebQuery`, webLookup.ts:64 and 434). An explicit "search for X" is the routing decision's needs-fresh field: prove it with at least six such cases in route-1.
- Measured before it is live: the 25 query cases plus at least 10 that must not search (a disclosure about himself after her question; "remember that…"; an answer to a question of hers that offered nothing; thanks; a new topic after a search). All ten must stay unsearched, and the 25 must not fall below 22.
- A search that finds nothing she can use says so. In tai-mxchfqlf r2 she said "Checking web data for likes." and nothing more.

C2. Who she is. Measured: where her identity line sits makes no difference (0 of 7 three ways); Apple's on-device model answers "who are you" with its own identity ("I'm an AI trained by Apple.", tai-mxchz042 r1). So questions about herself are not the light seat's. Print Apple's raw answers to i01 to i07 first. Then measure two ways for the routing decision to send them to the deep seat, with routing d held at 47: an intent for questions about her (not in the fast set), or `locai-help` widened to cover her. Ty's run picks. The repeat check stays as the net.

C3. Telling her things. "Remember that I live in Raleigh, North Carolina." was read as `hold` twice (tai-mxcjmxih r1, r2: "I am waiting."), and then the light seat repeated his own sentence back and added "I'm checking the calendar to see if we can meet on Tuesday instead of Monday" (r3). Find each cause. Design: when he tells her something about himself or asks her to remember something, she keeps it then, and says in a few words what she kept; it is in her memory before the turn ends, shown in TIA › Memory, and he can correct it at once. `save` today means saving a conversation or a write-up (intents.ts:64); do not overload it without measuring. Request cases: at least six "remember that…" and disclosure sentences that must not be hold, measured with candidates on n1a; n1a's two misses (q07, q08) stay as cases. A light-seat reply that repeats his own turn back is not an answer.

C4. Act for me. Make `own-call` live (9 of 10 errands recognised, request 22, routing 47, no added wait). Its false starts cost one extra on-device read, because an errand begins only when the errand read finds a task that needs a trip, and she shows what she found before doing anything. The errand pill stays.

C5. The quiet stretch that ends listening is a setting in TIA › Voice (a pill slider: 1, 2, 5, 10, 30 minutes; default 5), applied to the next session, with her closing line saying the length in use.

Push Gate C.

GATE Z: the close

RESUME's steps for Ty, naming only what this build changed: pull (discarding his two local lines) and restart; route-1 (say the minutes) and each one-line change it names; turn-1; practice-1; a full check-up; one conversation (who are you; tell her two things about himself and ask her to remember one; the bread and flour question and a yes to her offer; a sentence over the end of one of her answers; let five quiet minutes pass). Checkpoint 2, Ty watching her browser: "Book parking at RDU for my Chicago trip, Central lot", each ask-first step answered by him, to the exact-terms popover; he pays himself or stops. Then the milestone grid, which is his to dispatch: say exactly how. CLOSEOUT.md with what was built, what was measured, what is carried.

# v6.8.8.6 session 5B: Gate G, the step loop joins the app

Base: `ed0688db` (Gate R's push). Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_5B](SESSION_5B.md). Code is `46771390`; tests are `5b020d57` and `5ddcefc7`; this report is in the Gate G push. Built and checked on Linux; nothing here is owner-Mac acceptance.

"LocAI Browser" is the Mac app that drives her own browser. "The practice site" is the made-up booking site the launcher serves for her to try on. "The Linux twin" stands in for LocAI Browser's WebKit in tests.

## G1: one step runner

**Asked.** One runner for the step loop, so the sleep practice, the practice sites and a booking all obey the same rules.

**Found.** The sleep practice had its own loop and the commit rules lived only in the app, where the launcher could not use them. The errand client also read a 409 body's numeric code as the code, so `errand.ts`'s stale-write retry (it checks `http-409`) never ran.

**Built.** `scripts/tai-native/step-runner.mjs` `createStepRunner` has four parts.
- **observe:** after a press it reads until the address changes (up to `NAV_WAIT_MS`, 5 s); an observation past its expiry is read again; a page off the task's origin is `site-changed`.
- **act:** the host checks before LocAI Browser is called: site, staleness, and tier (the stricter of the step's own tier and the commit rules on the observed control). A commit-tier step is refused, never pressed.
- **pressApproved:** only on an origin the caller allows, fresh and on-site; it waits for the page and reports what changed (url, page or none).
- **extract.**

`followPlaybook` (sleep practice, practice-0, practice-1) now runs on it, with the same return shape and two new codes, `SITE_CHANGED` and `COMMIT_TIER`. The commit rules moved to `scripts/tai-native/commit-rules.mjs` (one file; `src/utils/tai/browser/commitRules.ts` re-exports it with its types), so the runner, which runs in the launcher, uses the same rules as the app. New: `takesPayment` (a card, password or one-time-code field, or a sensitive form). The practice site's extra-step button "Confirm details" became "Check these details": under the commit rules "confirm" is a commit step, so the runner would rightly refuse it. Practice-1's flow is otherwise unchanged and posts nothing. The errand client now reads a non-string code as `http-<status>`. An errand that is ready can go on, by voice (`afterReady`/`goOn`) and by "Go on to the practice site" on Today.

**Tests.** `step-runner.test.mjs` 14/14; `practice.test.mjs` 23/23 (test 15 rewritten, with a proof that every practice label the runner presses is interact and pay is commit, seeds 1 to 200); `sleepPractice.test.mjs`, `errands.test.mjs` and `browse-b.test.mjs` pass; `v6886-s5a-gate-f.ts` 21/21 (the F2 schema proof rewritten).

**Not verified on Linux.** See the end.

## The practice site's booking flow

`scripts/tai-native/practice-booking.mjs`. The pages run: park (drop-off, pick-up), lots (Central, covered, $18/day; Economy, open, $12; Garage, covered, $26), vehicle (licence plate), terms (Lot, In with 6:00 am, Out with 9:30 pm, Vehicle, Price, Fees $4.50, Total, Cancelling: free until the day before at 6:00 am) with one POST form "Reserve", then reserved (Confirmation PRACTICE-4471) and a bookings page for the later read. The only POST the site accepts is reserve; the pay scenario's POST is refused.

Four scenarios:
- `book`: the plain run.
- `book-changed`: the terms page's fees go to $7.00 after its first showing, so the total goes up $2.50.
- `book-slow`: recorded at once, but the page answers after 15 s, so the press is uncertain.
- `book-pay`: card fields and "Pay and reserve", a payment step.

The made-up Chicago trip, Sat Dec 12 to Mon Dec 14 2026, gives the mock-up's numbers: $36.00 + $4.50 = $40.50. The launcher serves the site on a loopback port of its own for its whole life; her own LocAI Browser, with loopback pages allowed (as for sleep practice), runs a booking. The Linux twin now submits POST forms in the background as WebKit does (act does not wait).

**Tests.** `practice-booking.test.mjs` 9/9. On the Linux twin all four scenarios behave: `book` reserved PRACTICE-4471 with one POST; `book-changed` came back changed, then reserved at the new total; `book-slow` was uncertain, then reserved by the later read; `book-pay` reached a payment step with nothing pressed.

## G2: the exact-terms card

**Asked.** The card to the locked mock-up (`docs/reference/tia-design/terms-card.dc.html`).

**Built.** `src/components/TaiTermsCard.tsx`: pill, headline, a line under it, the terms as rows each with its source (from the page; Calendar, you confirmed; you told her), and one primary pill. Moments:
- **ask:** "Reserve this for $40.50?", "Yes, press Reserve", Change something, Stop here.
- **changed:** the headline names the new total, the changed rows are marked with what they were, "Yes, reserve at $43.00".
- **unsure:** "She can't tell yet whether it went through.", pressed once, the booking's one id, "Check the page again".
- **reserved:** the confirmation read from the page.
- **payment:** "Ready for you to pay"; "Show me the page" brings her browser forward; nothing is filled in.

It shows where TIA's approvals show (`TaiAppHost`) and under the errand on Today with the booking's five steps (Found the trip, Found the lot and price, You approve the terms, Reserve, Confirmation read).

By voice she reads the terms in one sentence (`errands/booking.ts` `termsSentence`) and remembers the digest she read. His very next turn (within 10 minutes) is read by Apple (`BOOKING_REPLY_SCHEMA`: yes, no, change, none). A yes is sent with the digest she read, so it counts only for those terms; a 409 (the terms moved on) makes her read the current ones. The plate: Apple's errand read takes a plate he gives; if it is missing when the errand is ready she asks for it.

**Tests.** `v6886-s5b-terms-card.tsx` 11/11; `v6886-s5b-gate-g-errand.ts` 20/20; `tai-companion.tsx` 16/16.

## G3: binding, one id, uncertain

`termsDigest` is a sha256 of the exact terms, the control's role and name, and the page (origin and path). His yes (card or voice) names a digest; any other is refused (409). Before pressing, the page is loaded again and read: a different digest is `changed` (nothing pressed; the changed terms named). There is one booking id per errand (`booking-<errandId>`) across every attempt. The press is written down (`pressedAt`) before it happens; any failure after that is `uncertain` and never retried; yes again on a pressed booking returns it as it is. No answer within `PRESS_WAIT_MS` (8 s) is `uncertain` until `check` reads the site's bookings page: `reserved` (`confirmedBy` later-read: the newest matching booking no other record holds) or `not-reserved`. Check never presses.

**Tests.** `booking.test.mjs` 17/17; `v6886-s5b-gate-g-errand.ts` 20/20.

Two product notes from the test agent:
- (a) `booking.mjs` `yes()` on an already-pressed booking answers 200 with the booking before checking the digest. It never presses, but it differs from the 409 an unpressed booking gives.
- (b) A ready errand that wants a booking shows the booking's steps with "Found the lot and price" as the current step before any booking exists.

## G4: where she may press

Only the practice site this Mac serves (the runner's `allowPress` is the practice server's own origin), only the card's one control (the page's one commit control that submits a form), only after his yes, once. Everywhere else the commit rules refuse as before; the app's `browserInteract` path is unchanged (it refuses every commit step). Practice-1 still has no press of a commit step.

**Tests.** `step-runner.test.mjs`, `booking.test.mjs` and `v6886-s5b-gate-g-errand.ts` as above.

## G5: site-0

`scripts/probe/probes/site0.mjs`, stage `site-0`. Her own LocAI Browser (signed out, fresh data store) opens ParkRDU's booking site (`https://www.parkrdu.com/` by default; `LOCAI_SITE0_URL` overrides it; the address was found by search and is not verified), comes forward for Ty, observes once, and lists the controls: counts in the receipt, the public site's labels in the detail (by role, submits, POST submits, card/password/code fields, sensitive forms, Commit by the rules). It presses, types and selects nothing and stops on that page. Limit: it reads the first page only; following ParkRDU's steps needs dates typed, which session 6 does with Ty watching.

**Tests.** `site-0.test.mjs` 9/9; `scripts/probe` 628/628.

## Tests, whole gate

Passed in the container: `step-runner.test.mjs` 14/14; `practice-booking.test.mjs` 9/9; `booking.test.mjs` 17/17; `site-0.test.mjs` 9/9; `practice.test.mjs` 23/23; `sleepPractice.test.mjs`, `errands.test.mjs`, `browse-b.test.mjs` pass; `scripts/probe` 628/628; `v6886-s5b-gate-g-errand.ts` 20/20; `v6886-s5b-terms-card.tsx` 11/11; `v6886-s5a-gate-f.ts` 21/21; `tai-companion.tsx` 16/16. The two new app files are registered in `src/utils/bench/suites.ts`; `tests/bench-integrity/permanent-suites.ts` and `scripts/quick-lane.test.mjs` (47/47) pass. `npx tsc -b`, `node scripts/preflight.mjs` and `npm run check:design` pass.

Disposition of every rewritten test is in `docs/TEST_DISPOSITION.md` ("v6.8.8.6 session 5B, Gate G").

## Not verified on Linux

- LocAI Browser's real WebKit on the practice site (the twin stood in).
- The native supervisor for her booking browser on the Mac.
- Apple's reading of "book parking..." (`wants_booking`, plate) and of his yes.
- The card in Ty's running LocAI.
- ParkRDU's page.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 1 | Where may she press? | Only the practice site this Mac serves, the card's one control, once, after your yes |
| 2 | One booking id per what? | Per errand (`booking-<errand id>`), across every attempt |
| 3 | How long does a press wait for the page before it is "not sure yet"? | 8 seconds |
| 4 | Which lot? | The practice site's first lot, Central (covered); she does not choose among lots yet |
| 5 | "Change something" on the card | Stops before pressing and asks you what to change |
| 6 | The practice site's extra step "Confirm details" | Renamed "Check these details": the commit rules read "confirm" as a commit step |
| 7 | Checkpoint 1 by voice | Starts from the errand pill until route-1 makes an act arrangement live |
| 8 | site-0 reads how much? | The first page only, follows nothing; the address is https://www.parkrdu.com/ (not verified; `LOCAI_SITE0_URL` changes it) |
| 9 | Where is a booking kept? | `.locai/tai/preferences/bookings.json` on your Mac (last 30), and the practice server's memory |
| 10 | A spoken yes counts for | The terms she just read, on your very next turn, within 10 minutes |

# v6.8.8.6 session 6B: Gate E (session 6B): the errand's two faults

Base: `1159df74`. Branch `gate-e-tests`. Kickoff [SESSION_6B](SESSION_6B.md). Code is `bca6b470` and `27fbecde`; tests are `1524eef1`; this report is in this commit. Built and checked on Linux; nothing here is owner-Mac acceptance. (The session-4 [GATE_E](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.6/GATE_E.md) is a different gate.)

"LocAI Browser" is the Mac app that drives her own browser. "The practice site" is the made-up booking site the launcher serves. "The Linux twin" stands in for LocAI Browser's WebKit in tests. "The pill" is the Start an errand button beside the composer and on Today.

## E1: a different site is a booking of its own

**Asked.** A booking belongs to its errand and its site. A new site on the same trip starts at that site's first step. Today still shows one errand. Old stored bookings still read correctly.

**Found.** `bookingIdFor(errandId)` was the errand's id whatever the site, and `start` returned the stored booking unchanged when it had a final press or was reserved. So at 22:02 on 12-06 (tai-mxconj6y-e66alr) the 19:00 practice reservation came back for the new request, and its "Reserved" line was said as if it were new.

**Built.** One booking per errand and site: `booking-<errand>-<site>`. The store's `forErrand(errandId, site)` finds today's id or an older one. `withSite` reads a record from before session 6 (no `site`) as the practice site's. Today shows one errand row with each site's booking: the chosen site's leads with its card, the others are a line each with the site's name (`ErrandRow` `bookings`, `bookingsInOrder`).

**Tests.** `scripts/tai-standing/booking.test.mjs` (28); `tests/mounted-ui/v6886-s5b-terms-card.tsx` (13).

**Not verified on Linux.** The Today row on Ty's screen.

## E2: already reserved is said as already reserved

**Asked.** A repeated request for something already reserved on that site says so, with the confirmation and the terms. Nothing is pressed.

**Found.** Same cause as E1: the stored booking came back and was said as new.

**Built.** `start` answers `already: true` with the booking as it was. `goOn` says `alreadyLine`: "That's already reserved on <site>: <lot>, in …, out …, for <plate>, <total> in all. Confirmation …, read from the page. <cancelling> I didn't press anything again." A booking that was pressed but is not yet known says it pressed once and can't tell. One that ended after its press says how it ended. Nothing is opened for his next turn, so a "yes" then is not read as a yes to a booking.

**Tests.** `scripts/tai-standing/booking.test.mjs` (28); `tests/live-session/v6886-s5b-gate-g-errand.ts` (25).

**Not verified on Linux.** Her line spoken on Ty's Mac.

## E3: no email search without a real address

**Asked.** The practice site has no email. The match runs only for a site with a real address.

**Found.** `matchBookingEmail` already skipped `site === 'practice'`. But Ty's 19:00 booking was made on `e31728bc`, before bookings carried a site, so the check missed it and the Mail search ran (the `mail-read list` in that turn; LocAI Senses' mail operation is named `list` in search mode). Separately, re-reading the errand's sources runs a Mail search for the trip by design (the errand read plan). That is not the email match.

**Built.** The match runs only for a booking whose origin is https (a site with a real address). The practice site and records without an origin never search Mail.

**Tests.** `tests/live-session/v6886-s5b-gate-g-errand.ts` (25): no site and no origin, the practice site on an http loopback origin, an http origin and no origin never search; an https origin does.

**Not verified on Linux.** Mail on Ty's Mac.

## E4: the pill survives one missed read

**Asked.** When the errand read finds no errand, she says so and asks. The mark stays for his next message, which is read as the errand. It never becomes a web search. Typed after the pill goes the same way as spoken. The two sentences join C1's must-not-search cases.

**Found.** The pill's mark was taken by the first message whatever the errand read found. When it found none, the turn went on as any turn and became a web search (23:01, tai-mxcqrhcu-hj1tm1, the clipped "my Chicago trip on the practice site, central lot.").

**Built.** `errands/armed.ts` `errandMissed`: the mark comes back with its press time (the same ten minutes) for his next message only. She says "I couldn't tell what errand you want from that. What would you like me to do?" and the turn ends there (no lookup, no model reply). A second miss ends the mark: "I still couldn't tell what errand you want, so I've left it. Press Start an errand when you want me to take one on." A message typed after the pill goes the same way (the mounted proof uses a stand-in composer through the real brain and the real pill; it does not mount the whole app host). The two sentences join C1's must-not-search cases in Gate C.

**Tests.** `tests/live-session/v6886-s5b-gate-r-route.ts` (16); `tests/mounted-ui/v6886-s5b-errand-pill.tsx` (3).

**Not verified on Linux.** The pill and her two lines on Ty's screen and voice.

## E5: commit presses only in the booking service's browser

**Asked.** LocAI Browser accepts `commit` only from the booking service. Name how it is told apart.

**Found.** LocAI Browser honours a step called `commit` only when its launcher started it with the launch argument `--commit-presses 1`. Only the booking service's own supervisor (`scripts/locai-tai-services.mjs`, `browserCommit: true`) passes it. A launch argument is set by the process that starts the app; nothing sent over the socket can set it.

**Built.** The app's ordinary route goes through the main supervisor, which never passes the argument. So a `commit` sent there is checked as `interact`, and a press the page makes commit is refused in the page (`commit-tier`). Swift: `main.swift` `browserAcceptsCommit`; `BrowserModule.swift` `act` and its manifest's tiers. The Linux twin mirrors it (`acceptCommit`).

**Tests.** `scripts/tai-native/native-tier.test.mjs` (13); `scripts/tai-native/practice-booking.test.mjs` (9); `scripts/tai-standing/booking.test.mjs` (28).

**Not verified on Linux.** The launch argument on the Mac. The Swift compiles first on the CI Mac (no Swift toolchain here; the Swift is checked by text).

## E6: long pages are read in parts

**Asked.** The terms reader reads a page longer than 6,000 characters in parts, so a total or a cancellation line near the foot is found. Each value is still kept only when it appears as written.

**Built.** `pageParts`: parts of at most 6,000 characters, cut at a line end past the middle, else at a space, overlapping 300. At most 4 calls: the first 3 and always the last (where totals and cancelling usually sit). Each value is kept only when it appears as written in the part it was read from. Reading stops when every term is found. The result carries `parts` and `partsRead`. Cost: a long page takes up to four on-device reads instead of one.

**Tests.** `scripts/tai-native/terms-reader.test.mjs` (14).

**Not verified on Linux.** Apple's reads on a real long page.

## Tests

All ran in the container and passed. `npx tsc -b` and `node scripts/preflight.mjs` pass.

| File | Count |
|---|---|
| `scripts/tai-standing/booking.test.mjs` | 28 |
| `scripts/tai-native/practice-booking.test.mjs` | 9 |
| `scripts/tai-native/native-tier.test.mjs` | 13 |
| `scripts/tai-native/terms-reader.test.mjs` | 14 |
| `tests/live-session/v6886-s5b-gate-g-errand.ts` | 25 |
| `tests/live-session/v6886-s5b-gate-r-route.ts` | 16 |
| `tests/mounted-ui/v6886-s5b-errand-pill.tsx` | 3 |
| `tests/mounted-ui/v6886-s5b-terms-card.tsx` | 13 |

Ran and passed unchanged: `step-runner.test.mjs` (14), `supervisor-stop.test.mjs` (1), `practice.test.mjs` (23), `practice-shape.test.mjs` (6), `sleepPractice.test.mjs` (14), `browser.test.mjs` (5), `site-step.test.mjs` (16), `v6886-s6-gate-h-page-scripts.ts` (6), `v6886-s5b-gate-r-query.ts` (25), `v6886-s5a-today-errand.tsx` (4). No test file is deleted.

## Not verified on Linux

Apple's reads on a real long page; the launch argument on the Mac; the Swift (it compiles first on the CI Mac); the popover and Today row on Ty's screen.

## Questions for Ty

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| 1 | After a missed errand read, how long does the pill's mark last? | His next message only, then the mark ends. | One more try, not an open door. | He presses the pill and says something unclear; she asks; his next message is read as the errand; if that misses too, she stops. |
| 2 | Her two lines on a missed errand read. | "I couldn't tell what errand you want from that. What would you like me to do?" and, on a second miss, "I still couldn't tell what errand you want, so I've left it. Press Start an errand when you want me to take one on." | She asks once, then lets go and says how to start again. | The clipped "my Chicago trip on the practice site, central lot." now gets her question, not a web search. |
| 3 | A long page: how much is read? | In up to four parts (the first three and the last), up to four on-device reads. | A long page costs more waiting, but a total near the foot is found. | A 14,000-character page with Total and Cancelling at its end is read in 3 parts and both are found. |
| 4 | A second site on the same trip. | A booking of its own; the first one is never touched. | Booking ParkRDU after a practice reservation does not touch or repeat the practice one. | Chicago errand: practice reserved at 19:00, then "book parking at RDU, Central lot" opens ParkRDU at its first step. |
| 5 | When is the confirmation email looked for? | Only on a site with an https address. | The practice site and old records never search Mail. | Ty's 19:00 practice booking no longer runs a Mail search. |

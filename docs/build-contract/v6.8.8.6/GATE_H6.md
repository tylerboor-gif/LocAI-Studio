# v6.8.8.6 session 6: Gate H (session 6): real pages

Base: `e31728bc`. Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_6](SESSION_6.md). Built and checked on Linux; nothing here is owner-Mac acceptance. (The session-1 [GATE_H](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.6/GATE_H.md) is a different gate.)

"LocAI Browser" is the Mac app that drives her own browser. "The practice site" is the made-up booking site the launcher serves. "The Linux twin" stands in for LocAI Browser's WebKit in tests. A "playbook" is the list of steps she learned for one site.

This session closes after Gate H. Gates C and Z are the next fresh session from the same kickoff.

## What was built

**H1: ask-first commit steps.** `scripts/tai-standing/booking.mjs` is now one driver for any site. Its states add step, needs and sign-in. A commit-tier step that is not payment becomes an ask-first step card. It names that one control on that one page, what she is about to press and why. His yes is bound to a digest of the terms, the control, the page and the fills. She presses once, and writes it down before it is sent. A payment step is different: she stops at the page, fills nothing into payment fields and shows him the page. He pays himself and presses "I've paid".

**H2: the tier check in the browser.** `scripts/tai-native/commit-rules.mjs` has `nativeRefusal`. LocAI Browser puts commit-rules.mjs ahead of its page script `act.js` (`BrowserModule.swift`; the Linux twin `fixture-browser.mjs` does the same). The press is checked against the control as observed. A press called as interact on a commit control is refused in the page (`commit-tier`). A payment press is refused even when called commit (`payment-is-his`). Password, card and one-time-code fields are refused first, at any tier. Missing rules fail closed. The rules are part of the browser's hashed resources (`build.mjs`).

**H3: one terms reader.** New `scripts/tai-native/terms-reader.mjs`. Apple on device fills lot, in, out, vehicle, price, fees, total, cancelling, the confirmation and whether the page asks for payment. It is a typed answer from the page's text. A value is kept only when it appears on the page as written; otherwise it is "not shown", and her sentence names what the page did not show. The practice site's layout reader (`readTerms`, `readConfirmation`, `BOOKING_STEPS`) is gone. The practice site runs on the same driver with its own playbook (`PRACTICE_PLAYBOOK` in `practice-booking.mjs`).

**H4: personal fields.** Name, email, phone and plate are asked on the step card when a page asks for them, not up front. Each is shown on the card before it is typed, and kept for this errand on this site. The card has a "Give these to TIA" form. The plate is no longer asked when the errand is ready.

**H5: keep me signed in.** Opt-in per site, off by default. It is a Toggle on the sign-in card ("Keep me signed in on <host>"), stored in standing prefs (https origins only, at most 20). Her browser keeps one data store per such site (`BrowserCryptoKey.swift` `browserSiteDataStore`, its identifier derived from the origin). Every other site gets a new non-persistent store per task. He signs in himself in her window and presses "I've signed in". She never sees or types a password. A guest path, where a page offers one, is taken without asking.

**H6: after payment.** She reads the confirmation from the page ("I've paid" gives paid, or "no confirmation yet") and records it on the errand. Later she matches the confirmation email by sender domain, subject (the confirmation number, else the site's name) and date (since an hour before he paid). She never reads the body. It happens once per booking (`src/utils/tai/errands/errand.ts` `matchBookingEmail`; `TaiErrands.tsx`).

**H7: a playbook per site.** It is learned from the run he watches once that run reaches payment or a reservation. It holds the pages, and on each the controls by role and label with the name of the value each took, never the value. It is stored in `site-playbooks.json`. New `scripts/tai-native/site-step.mjs` finds the next step: the playbook first, else Apple picks from the page's controls with a typed answer, and every pick is checked. New `scripts/tai-native/practice-shape.mjs`: in sleep (`scripts/tai-store/sleep.mjs`) she practises up to 3 site playbooks on a made-up copy of each shape. The loopback practice site serves them (`/practice/shape/...`) among decoys, with made-up values. Commit steps are found and checked as commit, never pressed. The real site is never visited in sleep.

**H8: the lot.** A term he confirms (Central). The errand reads site, lot and times. Where a page offers several lots she presses the one named in its row, and says once which she picked.

**H9: the terms card as a popover.** On the stage it opens beside the stage, where the ideas popover opens (`TaiDelivery.tsx`, `.tai-terms-popover`). It no longer shifts the stage or the composer. The ideas popover gives way while it shows. It opens by itself when she asks and stays until he answers. After an end it stays until her reply ends (or 10 s when no reply is running), and the errand stays on Today. In Mini it shows where he talks, as the review card does (`TaiCompanion` `[data-tai-mini-terms]`). Its contents are the locked mock-up's (`docs/reference/tia-design/terms-card.dc.html`). The new moments step, needs, sign-in and stopped reuse its parts.

**Also.** House rule 21 is added (Ty's words, 12-06). site-0's default address is now https://parkrdu.com/RaleighDurhamBooking/.

## Checked in the container

On the Linux twin of LocAI Browser and the loopback practice server, with made-up model answers:

- The practice booking runs end to end on the generic driver: a plate step card, terms $40.50, yes, Reserved, PRACTICE-4471.
- The pay variant stops at payment.
- The changed-price variant asks again at $43.00.
- Exactly one POST per reservation.
- Shape practice of a made-up ParkRDU-like playbook: 6 of 6 steps found, 2 commit steps checked, 0 POSTs.
- A press called as interact on a commit control is refused in the page (`commit-tier`).
- `npx tsc -b` is clean. The design check passes.

## Not verified on Linux

- The Swift (`BrowserModule.swift`, `BrowserCryptoKey.swift`) compiles first on the CI Mac.
- Real WebKit and the kept per-site store.
- ParkRDU past its first page. The container cannot reach it; Ty's watched run is how it is learned.
- Apple's typed reading of terms, and of the next step, on a real page.
- The popover on Ty's screen.

## Tests

See TEST_DISPOSITION.md, session 6 Gate H.

Two faults the tests found were fixed at their cause before the push: her ask-first sentence said "next I'll I'll type" (`stepSentence`, `src/utils/tai/errands/booking.ts`), and an errand kept a time cut down to five characters, so `25:61x` passed (`scripts/tai-standing/errands.mjs` now keeps a time only when the whole value is a real `HH:MM`). Also found by a smoke run: shape practice looked at a page once and then typed twice, so its second step met a stale observation; it now looks again before each step, as the driver does. And a card field was refused as a payment press, not as a field she never touches; the field refusal now comes first, at any tier.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 1 | Payment controls are known by the page (card fields, a payment form) and by seven words on a control: pay, buy, purchase, checkout, order, donate, subscribe. These are safety rules for page controls, not for reading what Ty means. | These seven. |
| 2 | A date box that shows no format: which format? | MM/DD/YYYY (a US site). |
| 3 | Name, email, phone and plate: asked when? Kept where? | Asked when the page asks; kept for this errand on this site only. |
| 4 | Keep me signed in: where is it offered? | On the sign-in card only, off by default, per site. As built. |
| 5 | After an end, how long does the popover stay? | Until her reply ends, or 10 seconds when none is running. 10 seconds. |
| 6 | The email match: what does it read? | Subject has the confirmation number, else the site's name from the sender's domain, from an hour before he paid. The body is never read. As built. |
| 7 | How many site playbooks does sleep practise a night? | At most 3. |
| 8 | When is a playbook learned? | When a run reaches payment or a reservation, on real sites only (the practice site has its own). As built. |
| 9 | A results page reached by an address with a query: loaded again before the terms are re-read, so a changed price is seen? | Reload. |
| 10 | Limits on a page and a booking. | 24 controls offered to Apple per pick, 8 steps per page, 40 steps per booking. |
| 11 | A guest path offered by a sign-in page: taken without asking? (It is not commit tier.) | Taken. |
| 12 | On ParkRDU, does Ty want to pay in Checkpoint 2, or stop at the payment page? Reaching the payment page already teaches the playbook. | His choice on the day; stopping is fine. |

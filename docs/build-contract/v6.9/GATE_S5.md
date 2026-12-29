# v6.9 session 5: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `9be3b6f2` (session 4). Kickoff: [SESSION_5](SESSION_5.md). The close, with the CI run: [CLOSEOUT](CLOSEOUT.md). **Zero Swift changed**: no `.swift` file and not `scripts/tai-native/build.mjs`. **One Mac app is rebuilt, LocAI Browser**, because `scripts/tai-native/commit-rules.mjs` is one of its files. No provider was called; $0.

## Item by item

| Item | State | Where |
|---|---|---|
| **0** The colliding worlds say "Roundtable" | DONE. The collision is untouched. Both bodies had a name of their own at the freeze; they share one now, under the pair. Looked at in a real browser | `src/components/firstLight/film.ts:112`, `:113`, `:126` |
| **A1** Transfer, Sell, Trade, Withdraw, Place bid, Complete payment: never pressed, also after a yes | DONE | `scripts/tai-native/commit-rules.mjs:22`, `:74` |
| **A1** Complete booking: a Commit step, his yes first; a paid brain's run stops there | DONE | the same; `src/utils/tai/browser/computerUseDriver.ts:107` (unchanged) |
| **A2** A yes from a phone presses no booking; the step keeps waiting; a phone's no still stops it | DONE | `src/utils/tai/errands/errand.ts:427`, `:464` |
| **A2, changed by Ty during the session** That yes brings the exact step up on the iPhone, approved there with Face ID | DONE. Its own section below | `scripts/remote/link-bookings.mjs`, `link-passkey.mjs`; `src/pocket/passkey.ts` |
| **B1** "Every 30 minutes" is refused honestly, with one timer offered; no card | DONE, whether the on-device read or a deep brain takes it, and also when either reads it as a timer | `src/utils/tai/senses/reminderDraft.ts:70`, `:116`; `router/commandRead.ts:433`; `turn/deepTools.ts:731` |
| **B2** What a mail summary covers, from Mail's own counts; the unread ones by name; the next three | DONE, and "read me the next three" works | `src/utils/tai/senses/readers.ts:245`, `:257`, `:272` |
| **B2** "Unread" and "this week" choose the messages | DONE. The week begins on Sunday, as the calendar reads it | `readers.ts:126`, `:132` |
| **B2** The Routing tab's stale line | DONE. "It may read your Mail and other private sources, as you decided for Apple only; MacGPT never sees them." | `src/utils/tai/localBrain.ts:54` |
| **B3** "Good morning, TIA", "Hey TIA", "TIA" | DONE. Her names come from the persona record, so a new spelling needs one edit | `src/utils/tai/triggers/nextConversation.ts:18` |
| **B4** One Mac notification for a card that waits | DONE, taken back once the card is answered or runs out | `src/utils/tai/standing/live.ts:194` |
| **B5** A reminder she says is set, and is not | DONE. LocAI says "no reminder or timer was set on this turn" in place of the claim, once a reply | `src/utils/tai/capabilities/actionState.ts:100`, `actionTruth.ts:125` |
| Tests and their registration | DONE; 0 design allowlist entries added, 6 old ones gone | `src/utils/bench/suites.ts`, [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 5 and Gate Z" |

## Face ID for a booking's step

Asked for by Ty while the session ran; his words are at the end of [SESSION_5](SESSION_5.md).

| Rule | How it is kept |
|---|---|
| Words from the phone press nothing | `reviseBooking` never calls the press for a turn from away from the Mac; it asks the launcher to bring the step up on that phone |
| The phone shows the exact step | Site, terms, page address and button are made by the launcher from what it read off the page itself; no sentence of a page's or a model's is passed on, and a character that hides or turns text is written out. The phone writes the same words by itself and signs only if they match |
| Both keys, over that one approval | The phone's own key and the passkey sign the same digest, made of what was shown, the approval's name and a number of Home's that is good once and for two minutes. Origin, address (rpId), type, challenge, "the person was checked" and the signature are each checked |
| The passkey counts only after a yes at the Mac | It waits five minutes for **Allow it** under TIA › Settings › System & Remote. It is kept with that phone, and goes when the phone is removed. Either side can turn it off |
| Bookings only | A tier of its own, given by the launcher's booking desk and by nobody else. Sending, deleting and spending are refused from the phone as before, and `consentKey` is untouched |
| The yes is taken, then the button pressed | Home answers at once; she reads the page again, presses once, and the phone is told how it went, also as a note in Today if TIA was put away |
| Nothing is pressed | when Face ID is cancelled or belongs to another approval; when it comes from a phone other than the one you said yes from; when the phone was removed, its Face ID turned off, or Remote access or Zero-egress switched meanwhile (asked again right before the press); when you stopped it meanwhile, from either side; when the step was answered at the Mac first; when the terms changed (the new ones come up instead); after ten minutes |
| A button that may have reserved is pressed once | If it is back after his yes, for the same terms, she says that she cannot tell whether it went through, and never asks about it again. The button that reserves is asked about whatever it is called |
| A payment | raises nothing on the phone |

- **Safari shows Face ID only right after a touch.** So everything slow is done while he holds, and Face ID is asked for as the finger lifts. If iOS does not show it then, **Confirm with Face ID** stands under the button. Which of the two happens on a real iPhone is not known here.
- **iOS lets the passcode stand in for the face,** and LocAI cannot tell which it was. The setup, the sheet and the Mac's question all say so.
- **What it cannot prove.** iOS gives a web page no proof of where a passkey was made, so your **Allow it** at the Mac is what makes one count: allow it only when you have just set it up. And iOS's own Face ID sheet shows no terms; TIA's page behind it does.
- **One gap is open, and is a question for Ty.** What a button is called comes from the label a page gives it for screen readers. A page can label a button "Continue" and show "Pay $480" on it. Then she, the Mac's card and the iPhone all read "Continue". The fix is in `scripts/tai-native/Browser/page/observe.js`, one of LocAI Browser's own files, which this session was told not to touch. It is older than this build. A payment page is still told by its card fields and by what it says.
- **The next step comes up by itself** when a site has more than one, each with a yes of its own.
- The native iPhone app's code was not used.

## What was different from the kickoff, and why

- **B4: no notification while LocAI is in front of you.** That is how the iPhone's notice works, and how the Hub's do. The card waits four seconds first, so one you answer at once raises none. If you look away with the card still up, the notification comes then.
- **B5 is where her other claims are judged** (`actionTruth.ts`), not in `jobs/conversation.ts`: there a sentence is held until the turn's work has ended, so the false one is never said. On 11-24 you ruled that a *promise* is only recorded and never rewritten. That still holds for every other promise; reminders and timers are the exception you asked for.
- **"Review booking" now asks for your yes too.** The rule is by word, and "booking" is one now. It asks once more than it must; it never presses more than it may. The practice site's button of that name was renamed.
- **"Continue to payment" is yours now.** "Payment" is a word of the list, so on a real site she may stop one page before the card form. In a paid brain's web run, a link called "Booking", "Payment options" or "Transfer" ends the run there, by the same words.
- **"Check out" is paying too,** as "Checkout" was; "Check-out date" is not. So are PayPal, Venmo, Klarna and Afterpay by name, and a payment word hidden by invisible characters or by letters that only look the same. A button whose name is too long to read whole is yours to press; then say "go on".
- **"Every day" and "every Monday" are not covered.** The kickoff named minutes and hours. A reminder for "every day at 9" still makes one card for one time; you see it before it is made.

## What the independent reviews found

Three, by reviewers that had not written the code, each before anything went to CI.

- **Gates A and B: nine findings, eight fixed** in `e4f1fe29`. The worst: a true sentence next to a false reminder claim was taken away with it; the details you gave were dropped when the next button was "Continue to payment". The ninth is the web run's links above: as asked for, so left.
- **Face ID: the keys, the signature and the one-time number held; what happens after the yes did not.** Fourteen findings; thirteen fixed, and the last is the gap above. The worst: a yes at the Mac and one on the iPhone at the same moment could press twice; a site that showed the same page again after **Reserve** was asked to reserve again; Remote access switched off and on again let a yes through that was already on its way; a press the browser had refused was written down as made.
- **Face ID again, after those fixes: ten findings, all fixed.** Five were made by the fixes themselves. The worst: with your details typed, one yes could press "Complete reservation" twice; "Apple Pay™" was no longer read as paying. After them, 600 random orders of a yes, a stop, a go-on and a cancel gave no second press.
- **The phone's own tests found one more:** a finger that slid off the button and lifted still counted as a yes, and the button then stayed stuck. That was so for every "Hold to say yes" since v6.8.8.14, and is fixed for all of them.

## Not done and not claimed

Ty's Mac and a real iPhone; ParkRDU and any other real site; a paid brain's web errand; Mail's real counts; how macOS shows and withdraws the notification; the milestone grid; the merge. **Older, and left:** "Remind me tomorrow at 3 PM to call Mom" (the time before the words) reads no title from his words alone; a deep brain gives one, and without it she asks what the reminder should say.

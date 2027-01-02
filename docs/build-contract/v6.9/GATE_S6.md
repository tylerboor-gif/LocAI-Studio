# v6.9 session 6: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `4b493dab` (session 5). Kickoff, with Ty's two additions: [SESSION_6](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/SESSION_6.md). The close, with the CI run: [CLOSEOUT](CLOSEOUT.md). **Zero Swift changed.** **One Mac app is rebuilt, LocAI Browser**: `observe.js` and `commit-rules.mjs` are its files. No provider was called; $0. The version stays 6.9.0.

Every fix here comes from something that went wrong for Ty on 12-30 and 12-31, on his Mac and his iPhone.

## Item by item

| Item | State | Where |
|---|---|---|
| **0.1** A button is read by what is written on it and by its label, both | DONE. "Pay $480" labelled "Continue" is a payment and is never pressed; "Complete booking" labelled "Next" needs his yes. She says "Pay $480 (labeled Continue)", and both cards show that | `scripts/tai-native/Browser/page/observe.js:18`, `:58`; `commit-rules.mjs:38`; `site-step.mjs:112` |
| **0.2** The Face ID test runs alone in CI | DONE | `scripts/quick-lane.mjs:80` |
| **A1** One errand tool; LocAI decides what his words do | DONE. `answer_errand` is offered to no brain; an old call of it still works. What waits is asked first with his whole message, and only words about something else begin a new errand | `src/utils/tai/turn/tools.ts:117`; `turn/deepTools.ts:487`; `errands/errand.ts:455`, `:460` |
| **A1.3** The same without a deep brain first | DONE. The days she asked for, or a bare yes or no, go to the errand before any brain or calendar rule | `brains/hybridBrain.ts:496` to `:500`; `errands/errand.ts:479` |
| **A2** The days he gives on the first turn are used | DONE, across the new year too. With both days and a site nothing is searched for and she goes straight to the site. "Book parking for my Chicago trip" is looked up as before | `errands/errand.ts:53`, `:371`, `:377`, `:413`; `errands/days.ts:58`, `:130`, `:185` |
| **A3** What she asked is kept with the errand | DONE, for ten minutes, through a reload and in a new conversation | `scripts/tai-standing/errands.mjs:60`; `service.mjs:136`; `errands/errand.ts:294` |
| **A3, Ty's addition** A yes in another conversation presses nothing | DONE. She reads the terms again there and needs a yes to that reading. The digest check is as it was | `errands/errand.ts:624`, `:631`, `:648`; `errands/yes.ts` |
| **B1** Saved voice calibration, each time LocAI Voice starts | DONE. It is given as the app comes up and again before a phone's sound begins, and the page is told at once | `scripts/locai-tai-services.mjs:218`, `:1068`, `:1082`; `scripts/tai-native/services.mjs:139`; `scripts/dev-local.mjs:874` |
| **B2** A breath on the iPhone does not cut a sentence in two | DONE. What he goes on to say joins the same message, and her answer starts again from the whole of it. It is never logged as an interruption | `scripts/remote/link-ears.mjs:17`, `:58`; `tia-link.mjs:38`, `:87`; `remote-tai.mjs:417`; `src/utils/tai/sessionController.ts:267` |
| **B3** "." is not small talk and never a turn | DONE, at both ears, at the relay and in the session | `src/utils/tai/router/router.ts:305`; `scripts/tai-native/has-words.mjs:7` |
| **C1** "Booked" and "started" are said only when this conversation's record holds it | DONE. Each claim is judged by its own kind: a kept memory or a look at the web backs no booking, no mail sent, nothing deleted | `src/utils/tai/capabilities/actionState.ts:156`; `actionTruth.ts:58`, `:85`, `:139` |
| **C1.3** `l1`, "it ran", and Ty's addition | DONE. What the backup saver did is on the turn's record first. "Nothing was kept" is said only when nothing was; saved, already there and nothing saved each have their test. A fourth, the store has not answered yet, says that | `src/utils/tai/memory/learner.ts:36`, `:63`; `actionTruth.ts:142` |
| **C2** Tests and their registration | DONE; 0 design allowlist entries added | `src/utils/bench/suites.ts`; [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 6" |

## Where each root cause was

- **The loop of 12-31.** Two tools were offered while an errand waited. The brain called the one that starts, which found the errand that waited and asked its question again.
- **900 / 1600 instead of 1400 / 2200.** The calibration was given only when the Mac's own voice session opened. A phone opens LocAI Voice without one. The cause is in the launcher, so no Swift was touched.
- **"January 14th." as a turn of its own.** LocAI Voice did say that the turn was open again. The launcher had already sent the first half on, and had no way to add to a message that was sent. It has one now.
- **"Done! Parking … is booked."** Nothing checked a booking said in the passive, and anything LocAI did on a turn stood for anything she said.

## Found on the way and fixed, beyond the kickoff

| Found | What was done |
|---|---|
| A paid deep brain was never told that errands can go to the web: the words were set for one path only | It is told when Browser computer use is on (`brains/deepSeat.ts:62`) |
| Qwen may never call the errand tool at all | A plain request to book on a site she knows by name goes to the errand before any brain (`errands/errand.ts:471`). A correction of her words books nothing |
| When a brain said something beside its errand call, LocAI's own line was dropped | Both are said |
| "Tell me what to change." waited for nothing | It waits for his answer |
| "Actually the 2nd", said on 12-31 of a day in January, went to the wrong month; a day that has passed was taken | It is the nearest such day; for a day that has passed she asks |
| A day the on-device model wrote and he never said could be used | Only days in his own words count without asking him |
| The phone's spoken turns were learned from before he had finished the sentence | They wait as the Mac's do |
| Today said that she had found dates which he gave himself | "You gave the dates" |

## An independent review

A reviewer that had not written the code read all four gates and ran it. It found 11 defects. All are fixed, each with a test. **The first four could have pressed a button without a fresh yes to what was read.**

1. A yes to a newer question pressed the booking before it. One question waits now, the newest.
2. "Yes, but make it the 13th" pressed for the old days. A yes with another day in it presses nothing now, and she asks.
3. Terms he stopped her from saying could still be approved. They are read again.
4. After a step done with Face ID, a yes at the Mac pressed the next step unread. She reads it first. This changes a rule of session 5, and its test.
5. "Tuesday, January 12th" booked the Tuesday of another week. The number decides.
6. A sentence he went on with lost the question it answered. It keeps it, and nothing is done twice.
7. A finished errand was begun again, and days went onto the wrong trip. Other days are another trip. The same days on the same site are answered with "already reserved".
8. True sentences about his flight, a film or an earlier booking were corrected. They stand.
9. "Nothing was kept" was added after answers that promised no keep. It follows only a reply that agrees.
10. An old booking backed a new false one. It has to be on the site she names, and he has to be asking how it stands.
11. "Your reservation went through" and "I got your spot" were not caught. They are.

## A second independent review, of the fixes

Another reviewer read the fixes and ran them, through the real session and voice code as well. It found 11 more. All are fixed, each with a test.

1. **The check whether he had heard the terms whole never worked in the app.** The conversation given to a brain always ended with the empty reply that was being written, and that was taken for her last words. It is left out now, at the source, for every reader (`sessionProtocol.ts` `turnsBefore`). The same cause had switched off the check of "Your parking is booked" after his yes, and the taking of a bare yes in a new conversation. Two older rules begin to work in the app with it: an answer to her question is not read as a Mac command, and a conversation whose reply was cut short stays with the brain that was answering. "Anything else?" is an offer and not such a question, so "Play some jazz" after it is still a command.
2. **Only a plain yes presses a button** (`errands/yes.ts`). No list of "buts" was long enough: "Yes, one more day" and "Yes, just the 12th" still pressed. The rule is turned round. Each word has to be one a yes is made of, a name or the price she had just read, or this booking's own days or site. With anything more she says that she pressed nothing, and the step waits.
3. A yes to a later question of hers is not a yes to the booking. After other talk she reads the step again, unless he names the booking.
4. "Coming back the 15th instead", said of a trip in February, went to January. A day without its month is near the one it changes.
5. "Pick a lot", "go back to the practice site", "January 12th is when I leave", "arriving … and leaving …" and "next Friday" gave wrong days. They are read right.
6. LocAI Voice counts his turns from 1 again when it restarts, so a turn of a new conversation could be taken for one of the last. A turn is his only with its conversation.
7. "No, coming back January 15th" stopped the booking and lost the change. It is the change now.
8. True sentences about a hotel or how reservations work were corrected. They stand.
9. "The booking is complete", "You now have a confirmed reservation" and "I found a spot and booked it" were not caught. They are.
10. "Of course", "By all means" and "Please" were no answer. They are a yes.
11. "Tonight" was no day. It is today.

## Choices made here

- **`replay-script.json` is untouched**, so 30-turn replays still compare with older ones. The new conversation, days up front and days on the second turn, is a test in `tests/live-session/v69-s6-substrate-errands-voice-truth.ts`.
- **The tool keeps its name, `start_errand`.** Old replays and records hold it.
- **A trip's destination is optional when he gives both days.** The errand is then named by what he asked for.
- **When what he goes on to say still joins on the iPhone:** the whole time she is working on her answer, and until that answer has sounded for 1.5 s. If her answer is already there and silent, only for 4 s, and only for the sentence LocAI Voice opened again. After that it is a new message. These are the Mac's own two numbers.
- **"Correction: no errand or booking was started on this turn. Ask me again and I will open it."** is said once a reply, however many sentences claimed it.

## What it cannot prove

- **Nothing here was seen on Ty's Mac or iPhone.** Whether his breath joins, by ear, is step 2 of [RESUME](../../../RESUME.md).
- A price drawn as a picture with no text cannot be read by anyone but him. The payment rules on the page's address and fields still hold.
- She may still ask for a plain yes when he gave one in words LocAI does not know. That is on purpose: a button waits, and nothing is lost.
- After a yes that did something, words he goes on to add in the same breath are answered with how it stands. He has to say them again.
- Kept-live sessions (`keepLive`, off) were not looked at.

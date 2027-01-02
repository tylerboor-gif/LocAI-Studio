# v6.9 session 7: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `48bcebf9` (session 6). Kickoff: [SESSION_7](SESSION_7.md). The close, with the CI run: [CLOSEOUT](CLOSEOUT.md). **Zero Swift changed, and no Mac app is rebuilt.** No provider was called; $0. The version stays 6.9.0.

Everything here comes from what Ty saw on January 1, on his Mac and his iPhone.

## Item by item

| Item | State | Where |
|---|---|---|
| **0.1** The site is his own word for it | DONE. Apple's list of sites decides nothing; `none` stands first in it. "The practice one" counts only right after she asked which site | `src/utils/tai/errands/sites.ts:13`, `:19`; `errands/errand.ts:502`, `:722` |
| **0.2** "123 DMO." goes to the booking, not to a brain | DONE. A plate, a time or a lot she asked for is read by LocAI itself, with no model. "Go ahead" asks again, "Cancel it" stops, a question is a question | `errands/errand.ts:390`, `:407`, `:631` |
| **0.2** The same detail on the iPhone | DONE. A card on Talk, Thread and Today, by LocAI's own words, the site's name and the page's host. It leaves by itself when he says it or types it at the Mac. No Face ID for a detail; the step that commits needs it as before | `scripts/remote/link-bookings.mjs:36`, `:124`, `:141`; `tia-link.mjs:384`, `:579`; `contracts/tia-link/schema.json`; `src/pocket/detail.tsx:20` |
| **0.3** More words while her browser opens | DONE. The same days and site join what is going on. Other days or another site stop it and begin again. A ready errand that nobody asked about is found again on the next turn | `errands/errand.ts:287`, `:298`, `:303`, `:362`, `:582`; `scripts/tai-standing/booking.mjs` (stop by errand and site) |
| **0.4** "I'll book the parking" when nothing ran | DONE. Corrected while a booking is what he is talking about, and nowhere else | `src/utils/tai/capabilities/actionState.ts:185`; `actionTruth.ts:205` |
| **A1** The warm start holds while an errand waits | DONE. Her errand tool is one fixed text. What waits rides in the turn's note, after everything that is kept warm. The same for the deep brains | `src/utils/tai/turn/tools.ts:113`, `:120`; `qwenResponder.ts` `qwenTurnNote` |
| **A2** No five seconds in the Mac command reader while one waits | DONE: `commandFirstSkipped: 'errand-waiting'` | `src/utils/tai/brains/hybridBrain.ts:639` |
| **B1** The booking's card can be hidden | DONE. Hide leaves a pill, "Booking waiting · Practice site", in the stage's corner or under Mini TIA. Nothing is stopped. The pill opens it, and so does any news of the booking | `src/components/TaiTermsCard.tsx:70`, `:221`, `:223`, `:235`; `TaiAppHost.tsx:853` |
| **B1** The card never lies on her buttons, the top bar or the header row | DONE. It is placed beside her and goes where she goes; a card that floats is small enough to stand there whole, with its buttons always in sight | `src/components/tai/stageLayout.ts:96`, `:105`, `:118`; `useTaiDock.ts:51`, `:436`; `TaiDelivery.tsx:185` |
| **B2** What she is doing, on the iPhone | DONE. "Working · Opening practice site…", two lights that race round her, still with Reduce Motion and slow with Calm | `src/utils/tai/floor/turnFloor.ts:13`; `link/mindEvents.ts:45`; `src/pocket/screens.tsx:24`; `tiaBody.ts` `LOOKS.working` |
| **B2** A short word after about 2.2 s | DONE, for a spoken turn only, in her own voice, once, gone as soon as her answer begins, never in the conversation | `scripts/remote/link-speech.mjs:17`; `src/utils/tai/floor/acknowledgment.ts:26` |
| **B3** Her words never lie on her | DONE. The stage is planned from its own size: beside her where there is room, else under her, and she is as large as what is left | `src/components/tai/stageLayout.ts:55`, `:70`; `src/styles/103-v69-stage.css` |
| **B4** The readout in the header row | DONE, with its handle and the Visuals drawer as they were. No figure moves when one changes | `src/components/tai/StageReadoutDrawer.tsx:24`; `TestLabShell.tsx:25`; `TestLabGreeting.tsx` |
| **B5** `v6.9`, and the shimmer after First Light | DONE. About, the release notes and the badge's title say 6.9.0. Little motion gives a soft glow | `src/components/VersionBadge.tsx:10`, `:14`; `src/utils/firstLight.ts:49` |
| **Tests** and their registration | DONE; 0 design allowlist entries added | `src/utils/bench/suites.ts`; [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 7" |

## Where each root cause was

- **ParkRDU instead of the practice site.** Apple's on-device model must pick one of the sites it is given, and ParkRDU was the first. Its pick was written over the site he had named.
- **"123 DMO." answered with "I'll book the parking".** Only a yes or a no went to a waiting booking. Anything else went to Qwen, which called nothing and promised.
- **Her window open and nobody in it.** The question was put away before the browser was up, so a second sentence found no errand and stopped the first one half way.
- **14 seconds each turn.** The waiting question was written into the tool's own description, which is part of what Qwen keeps warm, so each such turn read all of it again.
- **His card over her buttons on Activity.** She moves to a clear spot by herself as a page fills. The card followed her size and not her place, and a card too tall for its side was pushed back over her.
- **Her words over her sphere.** The transcript was 560 px wide whatever was left beside her. On a 1920 px window with both sidebars it crossed her too.

## Found on the way and fixed, beyond the kickoff

| Found | What was done |
|---|---|
| **Gemini 3.6, 3.7 and 3.8 Flash would have kept their 2026 prices for good.** Their later price was in the record and was not read (it began on January 1, 2027) | Every Gemini text model with more than one price period is read by its date (`src/utils/pricingRegistry.ts:118`). Five tests that depended on the year were given a clock of their own |
| A booking's card showed nowhere while she was docked on her own page | It shows beside her there too |
| Her buttons could go out of the window's foot when a line appeared under her | She moves up, and only then |
| A page's rows could be read through the card | The card that floats is solid |
| The newest line left the transcript's view when a sidebar opened | It stays in view |
| On Talk, a press on the card's button could be lost as the keyboard went | The press keeps the keyboard |
| A hairline crossed the stage at her frame's edges | Her frame is lifted by whole pixels |
| With too little room in the header row the five figures ran over Focus stage | There the Visuals handle stands alone, and the figures are in its drawer |

## Three independent reviews

Two reviewers that had not written the code read it and ran it, one the booking talk and the phone link, one the screens. They found 18 defects. A third read the fixes of the booking talk and found ten more. All are fixed, each with a test.

**The booking talk. The first three could have booked against his word.**

1. **A yes he takes back while it is carried out.** "Yes. No, wait." reserved it, and so did "No." a second later. The page is read once more before the button, and until then a no, a wait, another day or site, or anything that makes his message more than a plain yes stops her. When the button was pressed already, she says so (`errands/errand.ts:576`, `:582`).
2. **A short word taken for a site.** After "ParkRDU, or the practice site?", "Give me a second." opened the practice site and "leaving on February first" ParkRDU. A short name counts only as his whole answer.
3. **Other talk taken for his plate.** "Volume 50.", "Play U2." and "June 14." were sent as the plate. With no model a plate is known by its shape alone, or by what he calls his plate.
4. "Remind me to call Mom tomorrow", said while her browser opened, stopped the booking, and "don't forget my plate" called it off. A question he added was lost; she says now that he asked it.
5. A stop was sent only when the site had opened, because its route was left out of the app. It goes at once.
6. "I'll take care of that", said of a timer she had set, was corrected.
7. "Booking it now." and six more promises with nothing behind them stood.
8. "Nothing was pressed" was said after an earlier step had been; and a plate given on the card and by voice at once ended in an error. She reads how it stands.

**The fixes of the booking talk, read again.** Lists of words had been the fix, and each list had a hole. There are two rules now, by what is at stake (`src/utils/tai/errands/underWay.ts`).

1. **"Never mind." and "Wait, is it refundable?", said as a new message while his yes was carried out, were passed over, and the button was pressed.** While a press is pending any no, wait, stop or don't holds her back, and whatever else he says is read for whether it takes the yes back.
2. **"Yes is that the total price", with no question mark, was a plain yes.** It is a question now, as speech writes it.
3. His "No, wait" that came too late was answered with "Reserved" alone. She says first that it had gone through before she could stop it, and for which days. After an earlier step, his "no" was answered with the old terms; it stops the booking now.
4. "Nothing was pressed" was said when an earlier button had been, because the record keeps that one apart.
5. "I'll drop the car off at 6", "Can I cancel it later?", "My wife gets back Friday" stopped a booking that was only being opened. Where nothing can be pressed yet, only a clause that says nothing but stop does.
6. "Yes. You're the best." threw the booking away. Thanks and praise add nothing to a yes. What he gives on the way, such as his plate, is kept.
7. A plate was cut at sixteen signs or taken half said ("7 ABC", then "1 2 3"). The page and the launcher read a plate by one rule (`scripts/tai-standing/plate.mjs`): "one two three D M O" is 123 DMO, and none is ever cut.
8. "Just the practice one." and "At RDU." were no answer to which site. They are.
9. "Tell me the days and I'll book the parking." was corrected. It is a condition.
10. "I'll get the lights on in the living room" was corrected while a plate was waited for.

**The screens.**

1. In a small window each new line pushed the composer further down.
2. The booking's card lay over the composer and Send, and so did everything else that opens beside her: it looked for the composer under a name nothing has.
3. Beside Mini TIA the card stood on the side list and under a pinned rail.
4. On Talk her words could not be seen while a detail waited.
5. A half-typed detail was lost when the line dropped.
6. Hide and the pill lost the keyboard's place.
7. With her closed, a waiting booking showed nowhere but on Today. Its pill is in the stage's corner, and wakes her.
8. Thread said "Working" after the line was lost.
9. The browser task's view lay over her in a small window.
10. A detail that could not be read twice did not bring its card back.

## The first CI run was red

Run [53218887551](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53218887551) on `e4595133`: 938 of 940 test files passed. Both failures were defects in the app, and neither was a slow machine.

| What failed | The cause | What was done |
|---|---|---|
| The badge's test: Escape at the black page, and the page stayed | The film listened for keys only after the page had been drawn. When the film's file came after everything else, his first Escape was lost and the page waited for good. Seen here too: 12 starts of 12 in that order, and now and then in any other | The keys are heard in the step that puts the page there (`src/components/FirstLightOverlay.tsx`): 0 of 12 and 0 of 24. The test holds the film's file back, so it meets that order every time |
| A Hub job stopped at its $2 limit; "Raise the limit to $5", and it stopped again at once | The raise looked at the limit and not at what was spent: $4.89 was, and the refused request needed $0.11 more. It came to light on January 1, when Gemini 3.8 Flash's price doubled. `main` has it too, and the same test fails there since that day | The raise is the first choice with room for the request it refused. Where no choice has room, the stop says what it needs and where to set it (`src/utils/hubStops.ts`). The test says what a reply costs, not how many tokens it has, and passes on a date in December 2026, today and in June 2027 |

The 20 test files that name the three repriced models and were not in that run pass here, and so do the 14 the lane leaves to the grid.

The next run, [53246667917](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53246667917) on `f6281016`, is green: 55 of 55, both of these files among them.

## Not done and not claimed

Nothing here was seen on Ty's Mac or on a real iPhone. So: the practice-site booking by voice from the iPhone with Face ID; how her short word sounds, and whether 2.2 seconds is right; how fast her answers start with an errand waiting (the warm start is proven by what is sent, not by a clock on his Mac); the shimmer and the stage on his own screen.

`npm run tai:native-check` cannot build on Linux. That no Mac app changes is read from git: no `.swift` file and nothing in `scripts/tai-native/` differs from session 6.

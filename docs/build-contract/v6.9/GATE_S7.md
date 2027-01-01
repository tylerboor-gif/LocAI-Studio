# v6.9 session 7: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `48bcebf9` (session 6). Kickoff: [SESSION_7](SESSION_7.md). The close, with the CI run: [CLOSEOUT](CLOSEOUT.md). **Zero Swift changed, and no Mac app is rebuilt.** No provider was called; $0. The version stays 6.9.0.

Everything here comes from what Ty saw on January 1, on his Mac and his iPhone.

## Item by item

| Item | State | Where |
|---|---|---|
| **0.1** The site is his own word for it | DONE. Apple's list of sites decides nothing; `none` stands first in it. "The practice one" counts only right after she asked which site | `src/utils/tai/errands/sites.ts:13`, `:17`; `errands/errand.ts:491`, `:697` |
| **0.2** "123 DMO." goes to the booking, not to a brain | DONE. A plate, a time or a lot she asked for is read by LocAI itself, with no model. "Go ahead" asks again, "Cancel it" stops, a question is a question | `errands/errand.ts:397`, `:402`, `:606` |
| **0.2** The same detail on the iPhone | DONE. A card on Talk, Thread and Today, by LocAI's own words, the site's name and the page's host. It leaves by itself when he says it or types it at the Mac. No Face ID for a detail; the step that commits needs it as before | `scripts/remote/link-bookings.mjs:36`, `:124`, `:141`; `tia-link.mjs:384`, `:579`; `contracts/tia-link/schema.json`; `src/pocket/detail.tsx:20` |
| **0.3** More words while her browser opens | DONE. The same days and site join what is going on. Other days or another site stop it and begin again. A ready errand that nobody asked about is found again on the next turn | `errands/errand.ts:285`, `:295`, `:300`, `:359`, `:563`; `scripts/tai-standing/booking.mjs` (stop by errand and site) |
| **0.4** "I'll book the parking" when nothing ran | DONE. Corrected while a booking is what he is talking about, and nowhere else | `src/utils/tai/capabilities/actionState.ts:179`; `actionTruth.ts:205` |
| **A1** The warm start holds while an errand waits | DONE. Her errand tool is one fixed text. What waits rides in the turn's note, after everything that is kept warm. The same for the deep brains | `src/utils/tai/turn/tools.ts:113`, `:120`; `qwenResponder.ts:162` |
| **A2** No five seconds in the Mac command reader while one waits | DONE: `commandFirstSkipped: 'errand-waiting'` | `src/utils/tai/brains/hybridBrain.ts:639` |
| **B1** The booking's card can be hidden | DONE. Hide leaves a pill, "Booking waiting · Practice site", in the stage's corner or under Mini TIA. Nothing is stopped. The pill opens it, and so does any news of the booking | `src/components/TaiTermsCard.tsx:70`, `:221`, `:223`, `:231`; `TaiAppHost.tsx:853` |
| **B1** The card never lies on her buttons, the top bar or the header row | DONE. It is placed beside her and goes where she goes; a card that floats is small enough to stand there whole, with its buttons always in sight | `src/components/tai/stageLayout.ts:93`, `:104`; `useTaiDock.ts:51`, `:436`; `TaiDelivery.tsx` `stagePopover` |
| **B2** What she is doing, on the iPhone | DONE. "Working · Opening practice site…", two lights that race round her, still with Reduce Motion and slow with Calm | `src/utils/tai/floor/turnFloor.ts:13`; `link/mindEvents.ts:45`; `src/pocket/screens.tsx:24`; `tiaBody.ts:27` |
| **B2** A short word after about 2.2 s | DONE, for a spoken turn only, in her own voice, once, gone as soon as her answer begins, never in the conversation | `scripts/remote/link-speech.mjs:17`; `src/utils/tai/floor/acknowledgment.ts:26` |
| **B3** Her words never lie on her | DONE. The stage is planned from its own size: beside her where there is room, else under her, and she is as large as what is left | `src/components/tai/stageLayout.ts:55`, `:67`; `src/styles/103-v69-stage.css` |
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

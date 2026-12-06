# v6.8.8.6 session 5A: Gate F, one task she can carry

Base: Gate K at `d7b2b4b7`. Gate F's code is pushed `[skip ci]` at `a7a37fae`. Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_5A](SESSION_5A.md). Gate F and the close are pushed together; the commit is in [BUILD_STATE](../../../BUILD_STATE.md). Built and checked on Linux; nothing here is owner-Mac acceptance. Gate K's report is [GATE_K](GATE_K.md). The errand in this gate is a trip: she finds Ty's trip herself, shows what she found and where it came from, asks for what is missing, and stops at "ready to act". She presses nothing and books nothing.

## F1: the errand record

**Asked.** A record in the launcher with the goal, the fields Ty confirmed, the evidence with its ids, what is missing and what was tried with its outcome. It survives a restart, shows on Today with its steps, and a correction revises the same errand, never a second.

**Built.** `scripts/tai-standing/errands.mjs` keeps the record in `.locai/tai/preferences/errands.json` (mode 0600). A record has: goal, kind, place, state (finding, asking, ready, closed), fields (destination, leaves, returns; each with value, day, source, evidence id and whether he confirmed it), evidence (source, the source's own id, title, when, detail), missing, tried (what, source, outcome: found, nothing, not-approved, failed and so on) and revisions. A record is replaced by its id and never added twice; a writer that gives a stale `baseRev` gets 409 and the stored record; a closed errand never reopens; the store is bounded to 50 and keeps closed ones 14 days. Routes under `/tai/standing/`: `errands`, `errand`, `errand/close`. The client is `src/utils/tai/standing/client.ts`; the page is `src/components/TaiErrands.tsx`, shown from `TaiToday.tsx`.

On Today the errand sits under "TIA is working on" (question 1): a status pill (Running, Waiting on you, Ready to act), the goal, `WorkSteps` (Found the trip, Confirm the dates, Ready to act), the terms line, Review and Cancel it. Review shows each field with its source and whether he confirmed it, the evidence with its source, where she looked, and what changed. "TIA is doing" counts errands. A correction such as "actually Saturday" revises the same record and keeps a revision.

**Tests.** `scripts/tai-standing/errands.test.mjs` (8, all pass): the store and its routes (replaced by id, baseRev 409, closed never reopens, bounds, a new store on the same folder reads the record). `tests/live-session/v6886-s5a-gate-f.ts` (22, all pass) proves with the real launcher store that "actually Saturday" after Fri 2026-12-11 gives Sat 2026-12-12 on the same errand (one record, one revision, ready) and that it survives a restart. `tests/mounted-ui/v6886-s5a-today-errand.tsx` (4, all pass): the real Today shows the row, its steps, Review (each field with its source) and Cancel.

**Not verified on Linux.** The page with a real errand in Ty's running LocAI; step 8 of RESUME looks at it.

## F2: she finds the trip herself

**Asked.** A read plan over the sources Ty approved (Calendar, Mail, the Shelf) without him naming where things live. The Shelf no longer needs the word. What she found is shown with its source before it is used; a missing field is asked for, never guessed.

**Built.** `src/utils/tai/errands/errand.ts`. On a turn Apple types as "act for me" (F4), Apple on device reads his request once (goal, whether it needs a trip, the place). When a trip is needed, the read plan runs over the approved sources:

- Calendar (calendar-read on): the next 90 days; events whose title or location names the place; the earliest gives the days; all-day end dates are handled.
- Mail (mail-read on): subjects naming the place, last 120 days; sender, subject and date only. No model reads a mail body (the standing rule in `readers.ts`; question 2).
- The Shelf: its active folders, its own search, checked against the files. No word "shelf" needed, only inside the errand (question 3).
- Spotlight (on): file names with the place, changed in the last 120 days, using F3's date filter.

Each source's outcome goes on `tried`. A source Ty has not approved is never read, and she says it was off. Her line names what she found with each source and asks him to confirm, or asks for what is missing; nothing is guessed. His next turn is read against the errand (`REVISE_SCHEMA`: confirm, change, cancel, none). The host turns a day into a date (`src/utils/tai/errands/days.ts`: the weekday nearest the day it corrects). A return before the departure is asked about and not saved. "Which trip?" answered with a place runs the read plan. An errand's follow-up window is 10 minutes (`ERRAND_FOLLOW_MS`). "Actually Saturday" in reply to "leaving Friday, back Monday, right?" also confirms Monday (question 4).

**Tests.** In `v6886-s5a-gate-f.ts`: the read plan never calls a source Ty has not approved (and the real dispatcher refuses `sense.calendar.read` when its ledger entry is off); a missing field is asked, never guessed (an empty calendar gives no days; no place gives "Which trip do you mean?" and reads nothing); the open errand for a place is reused; the hybrid brain's hooks (revise before routing, start on act_for_me) with stubbed hooks.

**Not verified on Linux.** Apple's reading of his request and his replies; Ty's calendar and mail; the real Spotlight index; the Shelf with Ty's folders. Step 7 of RESUME covers the calendar path.

## F3: Spotlight filters and Vision tables

**Asked.** Spotlight gains date, type and tag filters inside approved folders. Apple Vision's table reading sits beside the text reading.

**Built.** Spotlight (`scripts/tai-native/Senses/SpotlightModule.swift`, now version 2; `src/utils/tai/senses/spotlight.ts` `spotlightFilterArgs`): date (modified after or before), content type (`kMDItemContentTypeTree`) and Finder tag filters, inside the chosen folders; a filter can stand in for the name. Vision: `recognizeTable` beside `recognizeText` in the new `scripts/tai-native/Senses/VisionTables.swift` (`RecognizeDocumentsRequest`). It is type-checked alone at build (`scripts/tai-native/build.mjs`, `visionTablesFlags`), so a wrong spelling of Apple's newer API cannot stop LocAI Senses from building; it then answers `tables-not-compiled`, and the build report says `visionTables {compiled, firstError}`. Same grants as text reading. `src/utils/tai/senses/vision.ts`: `readDroppedImageTables`, `tableText`. No page calls it yet (question 11). `scripts/tai-native/consent.mjs` and `scripts/tai-native/fixture-senses.mjs` follow the new fields.

**Tests.** `tests/live-session/v6886-s5a-gate-f-senses.ts` (6, all pass): `spotlightFilterArgs`, a filter-only search through the executor, and the fixture Spotlight twin (version 2: date, type and tag filters, refusals as in the Swift module); the twin's `recognizeTable`; consent maps `recognizeTable` to the same grants. `scripts/tai-native/vision-tables.test.mjs` (9, all pass): `visionTablesFlags` passes `-D LOCAI_VISION_TABLES` only when the file typechecks alone, and the build report says so. The Swift itself (Spotlight predicate, RecognizeDocumentsRequest) compiles only on the Mac.

**Not verified on Linux.** LocAI Senses' Swift (both the Spotlight query and the Vision table request compile and run only on the Mac); whether the table request's spelling compiles on Ty's macOS (the build report says).

## F4: "act for me" in the turn facts

**Asked.** The turn facts gain "he asks her to do an errand for him, as against asking how", measured by route-1 on at least 8 act cases and 8 that must stay as they are; request cases right must not fall; routing d stays at or above 47 of 61.

**Built.** `src/utils/tai/router/intents.ts`: `ACT_WORDINGS` (`a1`, `a2`), `LIVE_ACT_WORDING = 'a1'`, `ACT_FIELD`, `actForMeOf`; `router.ts` carries `actForMe`; `sessionProtocol.ts` records the errand's id and state on the turn; the errand's reading instruction is registered in `src/utils/instructions/registry.ts`. `hybridBrain.ts` starts an errand only on Apple's typed `act_for_me` on a settled turn, and only when it needs a trip's days (question 9). route-1's act part (`scripts/probe/probes/route1.mjs`, cases in `scripts/tai-native/evals/datasets/routing-accuracy.json`): 10 act cases (a01 to a10) and 10 that must stay false (b01 to b10: how to book, statements about a trip, stories about booking, thanks), asked beside the run's request winner under each act wording. An act wording qualifies only when its request cases right are not below the request winner's own count, and routing d is at least 47. If none qualifies, the one-line change turns the field off and no errand starts by voice (question 10).

**Tests.** `scripts/probe/route-1.test.mjs` (31, all pass): the act dataset (10 act, 10 that stay false), `route1ActMetrics`, `route1ActWinner` (live, other with its one-line change, none qualifies, below the floor), the run's act lines, 648 decisions in the estimate, and 61 receipt numbers kept by `sanitizeResult` and `buildReceipt`. Rule-19 rewrites: `v6882-after-b.ts` and `v6883-corrective-g4.ts` (the facts schema now ends with act_for_me); route-1 tests 10 and 12. The router carries actForMe into the decision and its record (`v6886-s5a-gate-f.ts`).

**Not verified on Linux.** Apple's answers to the act wordings; route-1's act winner on Ty's Mac.

## F5: it ends at "ready to act"

**Asked.** The errand ends when everything needed is found and confirmed; nothing is pressed.

**Built.** The last line is, for example: "Got it: Chicago, Sat, Dec 12, 2026 to Mon, Dec 14, 2026. That's ready to act and it's on Today. I won't book or press anything." The record's state is `ready`. No page calls anything that presses or books.

**Tests.** In `v6886-s5a-gate-f.ts`: the ready line says ready to act and that she won't book or press anything; the Today test shows the ready row. Not asserted by a test, read from the code: the errand code dispatches only `sense.calendar.read`, `sense.mail.read` and `sense.spotlight.search`, plus the Shelf's own search; it calls no browser or Hands capability. Also passing: the folder scans (`tai-companion.tsx`, `tai-persona-registry.tsx`, `v686-shortcuts-boundary.ts`), the Today, standing, Spotlight, Vision and broker tests, 62 of 64 live-session files importing the touched modules plus the two rewritten, `scripts/tai-standing` 43/43, `scripts/tai-native` 142/142, `scripts/probe` 618/618. `tai-senses.ts` fails only its NaturalLanguage case, a Linux toolchain limit. `npx tsc -b`, `node scripts/preflight.mjs` and `npm run check:design` pass.

**Not verified on Linux.** Her spoken line; step 7 of RESUME.

## Not built

Gate G (the step loop and the exact-terms card) is session 5B. Nothing reads mail bodies. Vision's table reading has no caller yet.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 1 | Where do errands show on Today? The locked look puts "Live jobs and errands" under "TIA is working on"; no section is named "Still open". | Under "TIA is working on" |
| 2 | May the errand read mail bodies? | No: sender, subject and date only; no model reads a mail body (the standing rule in `readers.ts`), so dates come from Calendar or she asks |
| 3 | Does the Shelf need the word "shelf"? | Not inside the errand's read plan; a general question still needs the word |
| 4 | "Actually Saturday" in reply to "leaving Friday, back Monday, right?" also confirms Monday? | Yes (a correction confirms the other details she showed) |
| 9 | When does an errand start? | Only when it needs a trip's days; any other act-for-me turn is answered as before (trips only in 5A) |
| 10 | Does act-for-me ship live before Ty's route-1? | Yes, as `a1`, with the one-line change to `a2` or off |
| 11 | Vision's table reading has no page that calls it yet. | A capability for session 6 |

# v6.8.8.6 session 6C: Gate K, the close's corrective

Base: `200fc2b0` (CI green on `8eb4d4de`, run 47887163451). Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_6C](SESSION_6C.md). Code is `4b933394`; tests are `d91e50ea`, `6c9df86d` and `cf1cf317`; the K5 carry and the test disposition are `25fd60d9`; the claim fix is `5776b87d`. This report is in the paperwork after them. Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift file changed, so the native builds read unchanged. CI on the push: run [47928438897](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/47928438897) on `5776b87d`: **green** (receipt VALID, 13 pass, 0 fail, 1 not run, 3 not applicable; the quick lane ran 291 files, all passed, and reads ESCALATED E1 for the version number in `package.json` and `package-lock.json`, so the milestone grid is Ty's to dispatch).

"Route-1" and "turn-1" are probes Ty runs on his Mac. "The private cloud" is Apple's Private Cloud Compute. "The errand" is a task she carries across steps, such as booking parking. "The pill" is the Start an errand button.

## What was asked

One gate, five items. Each is in [SESSION_6C](SESSION_6C.md), under "GATE K".

- K1: set the measured settings (needs-fresh `trained`, own call off), with the tests and route-1's expectations.
- K2: take the reminder bridge out; a due reminder is LocAI's line, said once, never sent to a brain.
- K3: the errand card on Today, faults a to h, with mounted tests.
- K4: the version 6.8.8.6, the release notes, CLOSEOUT brought up to date.
- K5: the check-up says what happened, in words; a failed private-cloud call records what came back; find why the Swift step exits with no result.

## What was built

### K1: the measured settings

`LIVE_NEEDS_FRESH` is `trained` (routing 47 of 61 against 43 with `asked`). `LIVE_ACT_ARRANGEMENT` is none: errands start from the pill only, and the pill stays visible. `LIVE_IDENTITY_ROUTING` (none), `LIVE_REQUEST_WORDING` (`n1a`), `LIVE_QUERY_WRITER` (`pcc`) and `LIVE_LIGHT_IDENTITY` are unchanged. `ROUTER_VERSION` is 10, a new number, so no result is read against a decision asked with the other text. Both eval datasets were regenerated (the version and the needs-fresh text only). RESUME asks Ty to change no line by hand.

Files: `src/utils/tai/router/intents.ts`, `src/utils/tai/errands/armed.ts` (a comment), `scripts/tai-native/evals/datasets/routing-accuracy.json`, `scripts/tai-native/evals/datasets/typed-output.json`, `scripts/probe/route-1.test.mjs`.

### K2: the reminder, said once in LocAI's words

`REMINDER_MARK`, `REMINDER_LEAD_LINE` and `leadIn` are removed everywhere. A due reminder is LocAI's line first, word for word, marked as LocAI's (`route.host`), sent before the model runs, then her answer. It is consumed when shown or heard. No brain is asked to write anything for it, and neither the reminder nor a marker enters a brain's prompt or transcript. `leadAt` is still read for turns stored 12-05 to 12-07.

Files: `src/utils/tai/triggers/nextConversation.ts`, `src/utils/tai/responder.ts`, `src/utils/tai/brains/appleBrain.ts`, `src/utils/tai/qwenResponder.ts`, `src/utils/tai/hostText.ts`.

### K3: the errand card on Today, a to h

Built as written, with two differences (below). Causes found: (a) the pill's `max-width: 60%` inside a header box that shrinks to fit; (b) `max-width: 68ch` on the description; (c) the row's two-column grid; (d) the status read from the errand alone.

- a. "Start an errand" shows whole (the Today pill is the design-system button).
- b. The description runs the card's width.
- c. Review and the second button sit in one row under the title; the booking card takes the full width.
- d. With a booking, the badge and line say that booking's state for the site he chose ("Reserved on the practice site", "Waiting for your yes", "Stopped at payment"); "she presses nothing yet" shows only while there is no booking.
- e. No internal id on screen: "Pressed once." The "not sure it went through" lines no longer say the booking id, spoken or shown.
- f. The title starts with a capital.
- g. Each source sits beside its value, in one voice: "from the page", "from Calendar, confirmed by you", "from you".
- h. On a reserved booking the second button reads "Close this errand", with "This closes the errand here. The reservation stays; cancel it on the site." under it. Review stays.

Differences. (g) differs from the locked `terms-card.dc.html`, which puts the source at the row's far edge in older words. The kickoff's line was explicit, so it was built as asked (question K-2). (b) was fixed in the shared section style (`.ui-surface-head` wraps; `.ui-surface-help` no longer stops at 68 characters), so every section's description now runs its card's width, not only Today's (question K-3).

Files: `src/components/TaiErrands.tsx`, `src/components/TaiTermsCard.tsx`, `src/components/TaiErrandPill.tsx`, `src/styles/78-ui-blocks.css`, `src/styles/79-insights.css`, `src/utils/tai/errands/booking.ts`.

### K4: the version and release notes

6.8.8.6 in `package.json`, `package-lock.json` and `APP_VERSION`. The "Errand" release entry the grid's release test reads is written (owner smoke: exceptions recorded; qualification in progress; candidate, not released). CLOSEOUT and this report are updated.

Files: `package.json`, `package-lock.json`, `src/pages/Releases.tsx`, `src/types.ts`.

### K5: the check-up says what happened

Built differently. The cause is in the Swift: `AppleEvaluation.swift` stops with an error when every sample's model call failed, so no result file is written and `swift test` exits 1 in about half a second. No Swift could change in this push, so the launcher reads the private cloud's own records of the calls in that step's window.

- A skill whose calls all failed is one line, "Apple's private cloud did not answer; this skill was not scored", counted as not run, with each call's code, HTTP status, finish reason, bytes and time (up to 12 kept per step).
- Samples whose call failed are taken out of the score and counted not run.
- The screen never shows test output; it goes to the launcher's log.
- A failed private-cloud call carries the same numbers on the turn record (the receipt and the search's query field).
- A refusal before Apple was reached (not running, unavailable) now leaves a record too.

Why the private cloud drops its calls is not found here. It is carried to v6.8.8.7.

Files: `scripts/tai-native/evals.mjs`, `scripts/locai-pcc-service.mjs`, `scripts/tai-store/telemetry.mjs`, `src/components/insights/InsightsSkills.tsx`, `src/utils/tai/insights/client.ts`, `src/utils/tai/browser/queryWriter.ts`, `src/utils/tai/browser/webLookup.ts`, `src/utils/tai/sessionProtocol.ts`, `src/utils/tai/brains/appleBrain.ts`, `src/utils/tai/qwenResponder.ts`, `scripts/locai-tai-services.mjs`, `scripts/tai-store/feels-fast.test.mjs`, `scripts/tai-native/evals-gate-a.test.mjs`, `scripts/tai-native/evals.test.mjs`.

## The tests

Detail is in `docs/TEST_DISPOSITION.md`, "v6.8.8.6 session 6C, Gate K".

Rewritten (rule 19):
- `route-1.test.mjs`, `v6872-eval-datasets.ts` and the eight live-session and mounted files that pinned the router version, the live wording or the own call follow K1 (`ROUTER_VERSION` 10, `trained`, own call off).
- `v6886-s5b-gate-g-errand.ts`, `v6886-s5b-terms-card.tsx` and `v6886-s6-gate-h-popover.tsx` follow K3 (the new source words, "Pressed once.", "Close this errand", a capital in the done line, no booking id).
- `evals-gate-a.test.mjs`, `evals.test.mjs` and `feels-fast.test.mjs` follow K5 (the reason in words, the new `calls` column, a failed sample leaves the score).

Retired under rule 19:
- The B5 bridge tests in `v6886-s2-gate-b-bridge.ts` (the lead line, the marker, the streamed order, `leadIn` on every brain), because `REMINDER_MARK`, `REMINDER_LEAD_LINE`, `LEAD_MAX_CHARS` and `leadIn` are gone.
- The "swift test exited 1 with no result" reason and its tail detail in `evals-gate-a.test.mjs`.

New:
- K2: one test in `v6886-s2-gate-b-bridge.ts` drives four light turns and finds neither the reminder nor a marker in anything sent to a brain; LocAI says it first, word for word, once.
- K3: `v6886-s6c-errand-card.tsx` (the pill whole, the actions row, the status from the booking, no id, "Close this errand").
- K5: `evals-k5.test.mjs`, `v6886-s6c-k5-call-facts.ts`, `v6886-s6c-k5-call-carried.ts` and `v6886-s6c-k5-skills-not-run.tsx`; `locai-pcc-service.test.mjs` is extended (refusals keep a receipt).

## Checks before the push

- `npx tsc -b`: clean.
- Design rules: PASS.
- `check-version`: 6.8.8.6.
- `node scripts/preflight.mjs --runs-ci`: PREFLIGHT_METADATA_PASS, 725 tests.
- All 26 touched test files pass on the combined tree.
- No Swift file changed, so the native builds read unchanged.
- One builder edit to a test file (rule 18: the builder writes code; this was a registration fix, not a test change): in the K5 mounted test (`tests/mounted-ui/v6886-s6c-k5-skills-not-run.tsx`), the `claim` constant is now `undefined as never`, like the other new tests, because preflight refused an undeclared claim. One line, commit `5776b87d`.
- CI: Run [47928438897](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/47928438897) on `5776b87d`: **green**. Queued 3.7 min, ran 12 min 56 s (created 21:56:03 UTC, finished 22:12:40); the probe stage took 12 min 16 s. Receipt VALID: 13 pass, 0 fail, 1 not run (the quick lane, ESCALATED), 3 not applicable (LocAIEvals needs full Xcode; two browser checks, browser unchanged). Native: the native-apps check skipped all four Mac apps (Voice, Senses, Browser, Shape: skipped, 0 ms), so they read unchanged; the production build step (`ci-build`, 95.6 s) compiled them inside the app build, as it builds the app. Swift-only tests 19 of 19. **What the lane planned** (base: the last green run, `8eb4d4de`; nothing carried, since that run had no failures): the 25 always-on tests and 266 change-impact tests, 291 in all; 10 milestone-tier tests deferred. Every change-impact test was chosen because it imports, reaches through imports, or reads by path a file this push changed. The most-reached files (about this many tests each, read from the plan): `src/utils/tai/sessionProtocol.ts` (45 tests), `scripts/locai-tai-services.mjs` (36), `src/utils/tai/responder.ts` (34), `scripts/tai-store/telemetry.mjs` (34), `src/utils/tai/brains/appleBrain.ts` (23), `src/types.ts` (11, APP_VERSION), `src/utils/tai/qwenResponder.ts` (13), `nextConversation.ts` (10), `webLookup.ts` (8), and the tests that read `src/styles` (3). `telemetry.mjs` and `nextConversation.ts` are protected modules, so their protected tests ran too (E3). `suites.ts` only registered the 4 new tests (REGISTERED). E1 was raised by `package.json` and `package-lock.json` (the version number); it caps the verdict at ESCALATED and does not add tests. **How long:** the lane took 397 s (three shards at once, 291 s, then 11 files alone, 106 s); the slowest file was `v6886-s2b-nodes-colour.ts` at 105 s (it reads `src/styles`). **Against Ty's condition:** no file ran because it passed or failed in run 47887163451; each one reaches a file this gate changed. The run is large because K2 and K5 changed files most of TIA's tests import (the turn protocol, the responder, the services and the telemetry). Free disk at the lane's start was 1.4 GiB (the runner warned under 8 GiB).

## Not verified on Linux

Everything on Ty's screen and Mac: the card on Today, the reminder said once in a real conversation, a check-up's one line when the private cloud does not answer. Why the private cloud drops its calls.

## Questions for Ty

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| K-1 | Router version after K1. | 10, not back to 8. | Results recorded under 9 are never compared with 10. | An older route-1 receipt reads as an older router, not a regression. |
| K-2 | Where a term's source sits. | Beside its value in one voice (the kickoff's K3g), against the locked `terms-card.dc.html` (far edge). | The screen and the locked mock-up now differ; say which wins and the other is brought in line. | The popover shows "$54.00 · from the page" together. |
| K-3 | The section description and header fix is shared by every section. | Shared. | Every section's description runs its card's width; a header's buttons wrap under the title when narrow. | TIA › Check-up's description also runs full width. |
| K-4 | A skill whose private-cloud calls failed. | Counted as not run, not as wrong, with the calls' numbers. | A check-up total can count fewer cases than before. | "Picks up" with 9 failed calls reads 2 of 2 scored and 9 not run, each with its status and bytes. |
| K-5 | "Close this errand" on a reserved booking. | Closes the errand as done, not cancelled. | Today drops it as done; the reservation stays and is cancelled on the site. | After the practice reservation he presses Close this errand; nothing on the site changes. |
| K-6 | How many failed calls a check-up row keeps. | 12 per step, the latest. | A long run of failures shows its last 12. | 20 calls fail; the row lists the last 12. |

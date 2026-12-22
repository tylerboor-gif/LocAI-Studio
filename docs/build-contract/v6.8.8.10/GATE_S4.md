# v6.8.8.10 session 4: report (Gates 0, A, B and C)

Work continued from `12a8c55e` (session 3's tip on `claude/wonderful-dijkstra-0c9gdm`; its run 50704989028 on `762e9d05`) on `claude/great-pascal-xgebkz`. Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift changed. The session first stopped at its context guard after C1 (run 50724532559); Ty's 12-21 follow-up finished C2 and C3 and the three tests that run found stale.

## Ty's session 3 rulings (12-20)

1. The realtime switches stay under the existing Controls masters (Zero-egress, Spending money, What they may see, Camera and screen).
2. Live 1's Minimal thinking is omitted on the wire (Google's default): approved.
3. Session 3's 0.2 truthful correction line for a false document edit (no silent retry): approved.

His 12-20 ruling on the model-named switches is this session's Gate 0.5.

## Ty's session 4 rulings (12-21)

1. Screenshots: keep the safer reading (at most two a run sent as pictures; no earlier message is ever edited).
2. Final buttons on a general errand: keep the safer reading (her window comes forward and he presses it himself).
3. The switch reads plain "Browser computer use" (no brain named on it, as Gate 0.5's switches).

## Commits

All carry the skip marker except the session's one CI push (named in RESUME). `6e2e7c6f` Gate 0 code; `661f936a` Gate A code; `b080e22f` Gate 0 and A tests, the fixes their reports found, B1's switch; `94ea3807` Gate B code; `c8594752` Gate B's tests, C1 and the first report (run 50724532559: all Swift, 4 of 4 native simulations, 9 of 9 model integration; three mounted tests red, each a stale pin to a renamed line); then the follow-up push (the three fixed, the label, C2, C3) is the session's last CI run, named in RESUME.

## Scope

| Item | State |
|---|---|
| 0.1 A paid brain's look keeps `deepBrain` and `pictureBy` 'paid' (the private-cloud route is an `else if`) | Built as written |
| 0.2 The Gemini Live profile line says `tools on (N)` or `tools off` from what the session's model takes (`TaiAdapterDisclosure.takes`, a fact of the adapter) and his switches | Built at the cause |
| 0.3 Gemini Live 1's spoken turn ends on her answer, a tool call, `turnComplete` or Stop (`flushInput`, as Grok's `flushUser`); `geminiLiveTerms(tier, model)` carries Live 1's own source and date (2026-12-16). The test agent found Stop's flush lost through the controller (it aborts the session's signal before stopping the adapter); the abort itself now carries his last words to the sink | Built at the cause |
| 0.4 `look_camera`'s frame rides inside its own `toolResponse` as a FunctionResponsePart (`camera_snapshot`, `$ref`); no separate `realtimeInput.video` | Built as written |
| 0.5 No model names on a switch: "Cloud voice sessions" and "Tools in cloud voice sessions" under Spending money and Zero-egress; What they may see holds data sources only; the camera switch is gone: every cloud brain that takes pictures reads one policy (`cloudLookAllowed`: her camera ability and pictures and looks); whether a voice's model takes pictures is the adapter's fact. Every user-facing line renamed | Built as written |
| A1 Why she stopped, in plain words (`whyWords`; the host code stays on the record) on her lines, the terms card's Why line and its failure note | Built as written |
| A1 `termSource`: every term reads "from the page", with what it was matched to (your lot when she chose it by the page's name; the days from Calendar or from you) | Built as written |
| A1 Keep me signed in: cause found. The window was opened before he could flip the switch (the card offers it at the sign-in), so his sign-in went into the forgotten store. At a sign-in, `show` reopens the window on the same page with the store his choice asks for; the card's switch brings it forward after saving. `service.mjs` → `booking.mjs` → `BrowserModule.swift` pass the origin as before (audited, unchanged) | Built at the cause |
| A1 `errand.ts`: an errand that needs no trip goes to the paid brain in LocAI Browser with Browser computer use on (`siteInWords` for the start page); the trip path is unchanged | Built (with Gate B's driver) |
| B1 "Browser computer use" (Ty 12-21: no brain on the label), off by default, under Spending money and Zero-egress; the paid card says which | Built as written |
| B2 `browser/computerUseDriver.ts`: refs LocAI handed out (ref_N from observe's eN) or points hit-tested to the smallest observed control (screenshot pixels scaled to 1180x820, or Gemini's 0-999 grid); never a coordinate click; commit-rules.mjs on each press, type and select (and again in the page): sign-in, payment and final actions stop for Ty, her window forward; https only; no tabs, scripts, uploads or raw keys (Enter presses the field's own submit, classified); 12 actions a run | Built; a final press is Ty's own in her window (his 12-21 ruling) |
| B3 Claude: `browser_toolset_20260801` (GA, no beta header, no name; members LocAI Browser does not run switched off, the four optional ones among them) through `anthropic.ts` `onToolset` (ordered batch, `toolset_name` echoed, the API's halt text after a failure, image results). Gemini: `computer_use` (browser, prompt-injection detection) through the Interactions engine's `onComputerUse`; Google's confirmation request is a stop | Built; no network call made here |
| B3 Screenshots: at most 2 a run sent as pictures | Built as his 12-21 ruling keeps it |
| B4 `web_errand` in `realtime-tools.mjs`, declared with Tools in cloud voice sessions and Browser computer use on; the paid brain's `start_errand` covers a task on a site while the switch is on | Built as written |
| C1 A Qwen or Gemma check-up no longer pulls in Apple's router (`planRun`, `checkupMs`) | Built as written |
| C2 Cause found: the check-up's judge read a call's raw words, while LocAI makes a turn's commands whole before running them (an engine's name leaves a search's words; Safari opened beside a search is one Safari search; a stand-in `what` is none). mac2, mh3 and mh4 are now judged on that live reading (`liveMacsOf`, the app's own `wholeBrowserCommands` and `playWhat`, bundled). Four cases added on a check-up-only list (the short list with `desktop_context` and `document`): dc1 Finder selection, dc2 clipboard, doc1 an edit, doc2 the next part; right only when the tool and its kind are called. 36 cases; the probe's private-cloud steps plan no new calls | Built at the cause |
| C3 No turn added or removed (pinned ids and counts stand): a3 and a4 now also need her answer to come with memories recalled (`recalled`, the .10 s1 fix), and every case checks that no Finder, tab or clipboard read was made unasked (`noDesktopRead`) and that LocAI replaced no false file-change claim (`noFalseDocClaim`) | Built as written |

## Tests

New: `tests/live-session/v68810-s4-gate-0.ts`, `-gate-a.ts`, `-gate-b.ts` (registered); cases added to `scripts/tai-standing/booking.test.mjs` (show reopens with the kept store), `scripts/tai-native/evals-gate-g.test.mjs` and `tests/mounted-ui/v6889-s9-gate-k-ui.tsx` (C1), `v68810-s3-gate-c-cloud-picture.ts` (the paid look's route). Rule 19 rewrites, each in TEST_DISPOSITION: the session 3 realtime, look_camera, Controls and rail tests (the renamed switches, the camera switch gone, the frame inside its toolResponse, web_errand in the one list), and the errand and terms-card tests (plain stop reasons, term sources, the keep-signed-in switch's show).

Defects the tests found, fixed before the push: Stop's last words lost through the controller (0.3); the driver returned a press without awaiting it, so an in-page refusal (commit-tier, payment-is-his, excluded-field) escaped as a failure instead of a stop (B2); `browser/computerUse.ts`'s errand line had no entry in the instruction registry.

Checked here, as the kickoff asked (no container sweep): `npx tsc -b` clean; `node scripts/preflight.mjs` PREFLIGHT_METADATA_PASS; `tai-persona-registry.tsx` and every new and touched test pass, run one file at a time. The CI Mac is the lane.

## The follow-up (Ty, 12-21)

Run 50724532559 on `c8594752`: all Swift, 4 of 4 native simulations, 9 of 9 model integration; red only `tai-rail-legibility.tsx`, `tai-composer.tsx` (Grok's billing line renamed by 0.5) and `v6887-s4-paid-card.tsx` ("computer use is never offered", from v6.8.8.7, now a Browser computer use line, off by default). All three rewritten (Rule 19). New: `scripts/tai-native/evals-v68810-s4-c2.test.mjs`, `scripts/probe/replay-v68810-s4-c3.test.mjs`; Rule 19 rewrites for the 36 cases, the sixth (check-up-only) list and the three replay checks, each in TEST_DISPOSITION. One defect the tests found, fixed before the push: the Qwen reader judged with the app's functions it was never handed, so every Qwen command row read as not answered; it is passed them now. Checked here: `npx tsc -b` clean; preflight PREFLIGHT_METADATA_PASS; `tai-persona-registry.tsx`, the three fixed tests and every new and touched test pass, one file at a time.

## Not proven here

Everything spoken; the four new check-up cases on Qwen, Gemma and the private cloud (measured on Ty's Mac); Google's acceptance of the FunctionResponsePart frame and of `computer_use` on the paid models; Anthropic's acceptance of the toolset request and results; LocAI Browser driven by a provider on the Mac; ParkRDU's sign-in reopening with the kept store.

## Questions for Ty

1. Session 2's open question `mh5` (the unit of a timer, the next Gemma CSV's `actual`) is carried.

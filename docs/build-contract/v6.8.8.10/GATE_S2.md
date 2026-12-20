# v6.8.8.10 session 2: report (Gates 0, A and B)

Branch `claude/optimistic-dirac-hcs5bn`, started at `e28f0564` (session 1's paperwork; session 1's CI run 50661750964 is green on `f5675f64`; its screen-geometry run 50661750931 was cancelled). Built and checked on Linux; nothing here is owner-Mac acceptance. The session finished its three gates, so there is no "Continue here".

## Ty's session 1 rulings (12-20)

- The Sending and Deleting rows under Pressing in your apps: approved as built, no mock-up needed.
- The `Thought` popover pill: approved as built.
- The media-only last-did line: stays live.

## Commits

`a4f02a35` kickoff and rulings (skip marker); `93cb9e3d` Gate 0 code (skip marker); `34e93c55` Gate 0 tests and Gate A code (skip marker); `32fe44d3` Gate B code (skip marker); `90dde74e` Gate A and B tests, the desktop capabilities' `defaultOff`, RESUME and this report (the session's one CI push).

## Scope

| Item | State |
|---|---|
| 0.1 About him beside action records: a recall that held only LocAI's action records counted as no memory of him; `aboutHimRecall` now runs and the records ride along (route counts both) | Built as written |
| 0.2 Acknowledgments: cause found. The launcher refused any `ackPrepare` over 16 lines and session 1 sent 33, so the whole warm-up was refused (422) and no line was ever held. The bound is one file now (`scripts/tai-native/ack-limits.mjs`, 48 lines) read by the launcher, the page and the test's stand-in; lines are asked core first (`One moment.`, then each row's first line) and each can play as soon as its own audio is held; a refused warm-up is named on the turn's record (`not-ready/0 refused 422`) | Built at the cause |
| 0.3 Gemma's edit: other list names (`edits`, `change`, `updates`, `modifications`) and one flat edit (`{kind, part, text}`, `{part_id, new_text}`) read as `changes` in the page and the worker (`call_changes`, held equal by test); an edit with no change is not sent and `route.document.why` names the call's key names only; BAD_CHANGE and NO_SUCH_PART lines rotate, never twice running | Built as written |
| 0.3 The pin with his starred examples: cause found. The warm read's busy retry was spent once per responder, so the start with the examples, refused while the launcher's read at readiness ran, was never asked again. The retry is per start now, and the first pin waits up to 1.5 s for the examples' first read | Built at the cause |
| 0.3 `prime-messages`: the start read ahead drops trailing messages of his (or is the system message alone) so it always ends on her reply or a tool's result (`primeMessagesOf`) | Built as written |
| 0.4 Check-up › Skills: Export CSV beside each finished Quick or Full check-up row (`locai-tia-checkup-<brain>-YYYY-MM-DD-HH-MM.csv`, that run only); `localModel` column after `subject` | Built as written |
| A1 LocAI Senses `desktopBridge`: `finderSelection` (paths and names, 20 at most, never contents), `browserTab` (front Chrome or Safari by WindowServer order; never-touch refused; incognito and Safari private windows not read; http(s) only), `clipboard` (on demand only; 4,000 characters; card numbers, one-time codes and secrets refused `SENSITIVE_CLIPBOARD`; macOS 27.2's "always deny" is `CLIPBOARD_DENIED` behind a compile check). Rules in one file (`desktop-bridge.mjs`, Swift twin `DesktopBridgeRules.swift`); registered in `SensesModules.swift`, `native-operations.mjs`, `consent.mjs`, `fixture-senses.mjs` | Built as written; Safari's private-window check is VERIFY on the Mac (fails closed when Accessibility cannot read the window) |
| A2 Three standing reads, off by default (`desktop-finder`, `desktop-browser`, `desktop-clipboard`), as switches under Abilities › This Mac and under Controls › Camera and screen (on only when the switch is set and the consent armed); paid source `desktop`, off by default | Built as written |
| A3 `senses/desktopBridge.ts` through the dispatcher (counts only in Activity); tool `desktop_context`, offered only while a kind is on (and for the paid brain only with `desktop` on); the result goes to the seat as labelled data; the noticer never learns from that reply | Built as written |
| B1 `w03`: abstain phrases added; a short pure abstention (nothing the sources do not hold) is not failed by a low judge score, in `Skills.swift` and `fixture-evals.mjs`; `t02` takes a pronoun answer; "You are TIA" in the conversation instructions and `TAI_INSTRUCTIONS`; uses-her-tools rows say why they are wrong (`macWrongWhy`) | Built as written |
| B1 `mh5`: a timer unit other than exactly "seconds", "minutes" or "hours" read as minutes in the app and in the judge alike; both read `timer-units.mjs` now (second, Seconds, sec). Not proven to be mh5's cause: the next Gemma CSV's `actual` names it | Built; cause not proven |
| B2 TIA › Memory › **Prune test-era memories**: count first (taught by a test run, the memory probe's marker, a replay's keep that stayed), removal only on his press; owner and imported memories and her note are never touched | Built as written |
| B3 A skipped native build keeps its last compile checks when the sources are the same (`keptCompileChecks`) | Built as written |

## Not proven here

Mac-only, so nothing below is proven: everything spoken; all Swift (`DesktopBridgeModule.swift`, `DesktopBridgeRules.swift`, `DesktopPasteboardAccess.swift`, `Skills.swift`); the Automation and clipboard prompts; Safari's private-window check; whether `NSPasteboard.accessBehavior` compiles on the owner's SDK (`report.json` `pasteboardAccess`); the acknowledgments heard in Pocket's voice.

## Tests

New: `tests/live-session/v68810-s2-gate-0-about-him.ts`, `-gate-0-acks.ts`, `-gate-0-docs.ts`, `-gate-0-prime.ts`, `-gate-a-bridge.ts`, `-gate-a-swift.ts` (with `tests/support/desktop-bridge-rules/main.swift`; NOT RUN here, needs swiftc), `-gate-b-timer-unit.ts`; `tests/mounted-ui/v68810-s2-checkup-export.tsx`, `-test-era-prune.tsx`; `scripts/tai-native/desktop-bridge.test.mjs`, `evals-v68810-b.test.mjs` (with `evals/pure-abstention-cases.json`), `evals-not-run-local-model.test.mjs`, `build-skip-checks.test.mjs`; `scripts/tai-store/checkup-local-model.test.mjs`, `test-era-prune.test.mjs`; Swift `evals/Tests/LocAIEvalsTests/PureAbstentionTests.swift` (not run here; it reads the same cases file). Extended: `scripts/locai-doc-aliases.test.mjs` (`call_changes`).

Rule 19 rewrites (each in TEST_DISPOSITION.md): `v68810-s1-gate-0-docs` (the why carries the call's key names; an edit with no change is not sent); `feels-fast` (the `localModel` cell); `v6874-floor` (its stand-in launcher refuses past the one bound, rule 22); `v6863-reads` (STANDING_READS gains the three desktop reads); `v6887-s1-turn-tools` (`desktop_context` is an extra tool); `v6887-s3-paid-sight` (PAID_SEEABLE and the capability map gain `desktop`); `v6889-s9-gate-s-controls-ui` (its resolver reads the stand-in ledger's armed map); `evals-gate-g` (a wrong row's `actual` says why).

Run here, all passing: every new file above but the two Swift ones, and the existing files that read the changed sources most directly (about 60: the s1 Gate 0 and A files, `v6874-floor`, `v688-gate-t-identity`, `v6889-s9-gate-0-docs`, the paid-sight, capability, standing-read, tool-list, deep-tool, controls and memory-panel files, `v6888-s4-gate-w`, `tai-native-launcher`, the evals, build and replay-readers script tests; each agent's list is in its hand-back). Not run here, by Ty's kickoff (no container sweep): the rest of `preflight --runs-ci`'s PUSH_TEST_FILES (483 in all); the CI Mac's lane runs them.

A finding of the Gate A tests, fixed before the push: the three desktop capabilities lacked `defaultOff`, so a consent armed some other way read as on; they are off until his switch now.

## Pushes and runs

The one CI push is `90dde74e` (no skip marker); Gates 0, A and B before it went up with the skip marker, and the lane plans from the last run that covered the branch (`f5675f64`), so they are covered. Runs: 50675734044 (LocAI sandbox CI, self-hosted Mac) and 50675734040 (screen-geometry diagnostic). Read by Ty (12-20): sandbox CI on `90dde74e` passed every Swift compile, all 4 native simulations and 538 of 539 quick-lane files. The one red file was `tests/live-session/tai-persona-registry.tsx` (`v685.m2.identity_only_in_persona` and `v685.m2.every_instruction_site_registered`, 2 production assertions). Cause: the new Gate B test `scripts/tai-native/evals-v68810-b.test.mjs` wrote the persona's identity sentence ("You are TIA, …") and an `_INSTRUCTIONS =` assignment literally in its own source, and the registry test scans every `.ts`, `.tsx` and `.mjs` under `src/` and `scripts/` (not `.swift` or `.json`, so `Skills.swift` and the dataset were not what it caught). Fix (`[skip ci]`, by Ty's word): the test builds both from parts and checks the same lines; the registry test and its allowlist are unchanged. Run here after the fix: `tai-persona-registry.tsx` passes, `evals-v68810-b.test.mjs` 10 of 10. No new CI run.

## Noted, not changed

- Voice path untouched (echo, barge-in, turn-ending tunables). No model, voice or Python package downloaded; mlx-vlm 0.7.8 unchanged.
- The Desktop Bridge's switches were not mocked up first (plan standing rule 7): they are the existing standing-read rows, the same component as Contacts and web pages.

## Questions for Ty

1. The Desktop Bridge's Controls switches sit under **Camera and screen**. Ty (12-20): keep them there.
2. `mh5`: the next Gemma CSV's `actual` will say what she sent; if it is not the unit, is a follow-up fix wanted in session 3?

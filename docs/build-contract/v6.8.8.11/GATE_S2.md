# v6.8.8.11 session 2: report (background work on the stage, cloud voice previews, the first Automation question)

Kickoff: [SESSION_2](SESSION_2.md). From `70cb2043` on `claude/beautiful-dijkstra-5j1qyg`. Built and checked on Linux. No provider was called and nothing was spent. Nothing here is owner-Mac acceptance.

## Scope

| Gate | Commit | State |
|---|---|---|
| 0: an app's old build stamp goes before the new app is moved into place | `e0b06715` | Built. The test kills a build between the two and reverts the source: it fails without the fix |
| A: Dreaming, Check-up running, Handover note | `e172e85e`, `1d38bc70` | Built as locked |
| B: cloud voice previews in TIA › Voice | `c8e0e662` | Built as locked |
| C: the first macOS Automation question | `021148f6` | Built; the Swift needs the Mac |
| The review's fixes, all three gates | `9899328c` | Built |

## Gate A: what she does by herself

- **Where the signals come from.** No new polling. Sleep: the 20 s read the page already made, now with when the run began (a new field of the launcher's status). Check-up and replay: the Check-up page's own run; that page stays mounted, so its run and her look go on when he leaves it. Handover note: the job on her queue, only while it runs. They live in `src/utils/tai/jobs/background.ts`, apart from her "working" marks, which is why a sleeping TIA read "processing".
- **Dreaming** (`dreaming.ts`): one 28 s loop. 7 s of camouflage, 13 s of colour bands while the network changes shape, 8 s back to indigo. Both strengths are continuous, so no phase snaps. The bloom steps down with her: it lifts the whole stage to a pale field, which hid the dark.
- **Sliders:** Shapeshift depth, Chromatophore richness, Camouflage fade; 100% by default, saved with the look. "Reset horizon" leaves them alone. They work with the horizon off.
- **Calm and reduced motion:** the shape holds still and the colours cross at 30% speed, eight frames a second.
- **Nodes:** each has its own neuron in its own cluster, at least two hops from every other marked one. Labels move up or down so none covers another, a countdown or the composer. The popover says where the work is, how long it has run, and offers Open in Check-up, Pause sleep, Stop, Cancel or Open Memory.
- **The stage's corner** shows only work he is waiting on; a Hub job or a model's facts are on Mini's line and in Activity. The text there wraps instead of being cut.

## Gate B: hear a voice, pay once

- `scripts/tai-voice-preview-rules.mjs` is the one copy of the rosters (30 Gemini, 5 Grok), what makes two clips the same clip, and the prices. `scripts/tai-voice-preview.mjs` keeps the clips.
- The disk is read first, always: a saved clip costs $0 and plays under Zero-egress. A miss is made once, however often he presses.
- **What a clip cost** is a row the launcher keeps until the page has it in the Global Ledger (`voice-preview`). A page closed midway, or a cleared cache, never hides spend.
- **Checked against the providers' pages on 2026-12-22:** the Gemini model, its 30 voices, the request's field names, the WAV answer and both prices.

## Gate C: the first question

- An app that has not answered this build of LocAI Senses gets 28 s an event and 30 s in all; once it has, 4 s and 5 s. Which have answered is kept per build, and macOS's refusal takes one out.
- Each app has its own script, so a Safari read no longer ends the question about Finder. A read he stopped starts no script.
- Nobody answering macOS is now said as that (`AUTOMATION_PENDING`), with what to do.
- **Test permission** asks an app only how many windows it has: it reads no file name, address or title. The browser card asks Chrome, then Safari, and never opens an app that is closed.

## Where this differs from the kickoff

| Kickoff | Built | Why |
|---|---|---|
| Spend row `what: 'voice-preview'` | A Global Ledger row, operation `voice-preview` | The `what` rows count paid brains: a speech model would have appeared as one, and the launcher turns unknown kinds into `answer` |
| `CloudVoicePreviews.tsx` | `TaiCloudVoicePreviews.tsx` | The strict design check covers files named `Tai…` only |
| "First play ~$0.001" | The estimate for this text and date | The default line costs about $0.0004; Google's price doubles on 2027-01-01 |
| The page waits longer on a first read | It always waits 35 s for Finder and browser reads | The page cannot know which browser is in front or what this build was allowed. LocAI Senses still ends an ordinary read at 5 s |
| `firstGrant` runs the read with more time | It asks only for a window count | A permission test should not read what he has open |
| Confirmed per code signature | Per build: the executable's size and date | Reading the code signature is unproven Swift, and this build has one Swift push |

## Found on the way, fixed

- A check-up whose launcher had restarted "ran" for ever; after ten missed reads (about 15 s) it now ends as failed, with the reason.
- A saved look that lacks a setting took the value on screen, so an unsaved change to it read "Saved". It now reads its default.
- A finished camera or screen look was still counted as live, which kept the previewer's Play disabled until the next look.
- The web errand's tab read ignored Stop.
- The Grok card's model name is now the connection's own constant (it was already right).
- Thirty harness screenshots went into `e172e85e` by mistake; removed in `1d38bc70` (they remain in the branch's history).

## The review

Four reviewers looked for defects in the whole change, and four more tried to refute what they found. Of 14 findings, 12 stood and are fixed; one described behaviour from before this session that the kickoff keeps (an app stays confirmed after an ordinary slow read), and one was already fixed. The ones that mattered:

- **Under Calm or reduced motion she did not dream at all.** The scene drew one frame and stopped. Measured after the fix in a real browser: about 8 frames a second, the loop in real time, the colours at 30% speed, nothing drawn at rest.
- **A press shown as "$0" could have cost.** If the saved clip had gone meanwhile, the launcher would have used its own xAI key and paid for a new one. Such a press can now only play or say the clip is gone.
- **A provider that charged but sent no clip left no record.** It does now; when nobody can tell whether it charged, the ledger says unknown.
- **Stop did not stop a clip on its way**, and with "Hey TIA" on, the Stop key ended her listening instead.
- **A private Safari window** opened while macOS was asking could have been read. The window in front is looked at again before anything is handed over.
- **"Test permission" could have called an open app closed:** macOS's own list of running apps goes stale inside LocAI Senses.

## Checked here

`npx tsc -b`, the design check and the repository hygiene check are clean. Of the 340 files `node scripts/preflight.mjs --runs-ci` lists, 337 pass. The other three:

- `tai-senses.ts` needs Apple's NaturalLanguage module: the CI Mac's.
- `v6873-replicator.tsx` (a lifted copy on the Desk Lab's stage) times out in this Linux container on `70cb2043` too, before this session. It was not among the three red files of the CI Mac's 853-file run 50878456321.
- `tests/support/capability-rows-layout/entry.tsx` is the page a test opens, not a test; its test, `v688-k2-capability-rows-layout.ts`, passes. That test had been red wherever a browser runs it since v6.8.8.10 session 1: its page lacked the layout TIA's pages have.

The Swift: the rules compiled with Swift 6.3.2 on Linux and gave the JS's answer for every app, every set of allowed apps and every way a script can end. `DesktopBridgeModule.swift` was typechecked there against small stand-ins for AppKit and Accessibility, and the scripts it writes were printed and read.

## The CI run

First run: [50972852047](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50972852047) on `f0bc8d93`, red, 10 min 10 s. 12 of 13 steps passed; the quick lane passed 437 of 438 files.

- **The one failure was a test's own fault.** Gate 0's new test in `build-skip-checks.test.mjs` asked whether its made-up build was fresh without naming the made-up toolchain, so on a real Mac it was compared with that Mac's macOS and compiler. It now names it. The code it tests did not change.
- **Swift:** LocAI Senses compiled, all 24 Swift tests ran and passed, and so did the four native simulations.
- **Session 1's savings:** the kept Python was reused (under a second, against 6 s). All four Swift apps were rebuilt, as they had to be once `build.mjs` changed, so their reuse shows in the next run.
- `v6873-replicator.tsx` and `tai-senses.ts`, which cannot pass in this container, passed there.

The fix's run: [50974692110](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50974692110) on `31501cfd`, **green in 1 min 50 s**. 13 of 13 steps; the failed file and the always-on tests, 28 of 28 files. The kept Swift apps were reused for the first time: the build step took 2.4 s, against 74 s in the run before it.

## Not proven here

- Everything on RESUME's 10-minute check: a real clip from Google and xAI, macOS's own question, and how the three looks read on Ty's screen.
- Whether macOS keeps its question up after 30 s, and whether a late Allow counts. If it does not, the card says so and Test permission asks again.
- Safari on LocAI's page playing a clip that took seconds to arrive (handled, not tried).
- A check-up started by the probe kit shows on the stage only once the Check-up page has been opened in that window: the page learns of it there.

## Ty's rulings at the close (2026-12-22)

This session's builder ran out of context before logging them; session 3's kickoff carries them ([SESSION_3](SESSION_3.md)).

1. **Grok's voice model:** move from `grok-voice-think-fast-2.0` to `grok-voice-3.0` (the same $0.08 a minute) and offer all 28 built-in xAI voices. Session 3, Gate 0.
2. **Music, TV and Spotify's first-permission timeouts** (`MediaModule.swift`): v6.9. No Swift changes in sessions 3 to 5.
3. **Voice previews while Cloud voice sessions is off:** kept as built; only Zero-egress gates them.

His Mac check found two things for session 3: the Handover note and Check-up running looks are too subtle (Dreaming is right as it is), and the first private-cloud turn after a start falls to Cloud Pro while the Terminal window is still opening.

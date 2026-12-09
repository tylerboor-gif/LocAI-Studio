# v6.8.8.7 "Everyday", session 5: what she does and what he sees, then a pause for Ty's measurements (Gates F and U; L and Z not started)

Base: `e726a548` (session 4's tip). Branch `claude/inspiring-einstein-cg57ph`. Kickoff [SESSION_5](SESSION_5.md); plan [PLAN](PLAN.md). Built and checked on Linux; nothing here is owner-Mac acceptance. Gates F and U are built. Gates L and Z wait for Ty's numbers and rulings (the pause). Everything that changes how she behaves stays off or behind his trial switch until he rules.

## Commits and CI

| Gate | Commit | CI |
|---|---|---|
| Setup | SESSION_5.md saved in Gate F's code commit | none |
| F | code `8f4cc901`, tests `4b8fe3ad` | run [48199926775](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48199926775) on `4b8fe3ad` **green** (00:52:45Z to 01:06:12Z): receipt VALID 14 pass 0 fail 0 not run; quick lane 280 files 280 passed 0 escalations 3 deferred 378.7 s; typecheck 0 errors; Swift tests 19/19; preflight 764; model integration 8/8; browser sim 32/32; design lint pass; "Native components ready: built LocAI Voice, LocAI Senses (48,896 ms), LocAI Browser, LocAI Shape" |
| U | code `1dea7845`, tests `6510b76e`, CI fix `e4673f48` | run [48202105862](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48202105862) on `6510b76e` red, read once: `tests/mounted-ui/tai-companion.tsx`'s containment proof "the countdown pills import React and the timers only" refused `TaiCountdowns` importing the horizon bus (quick lane 408 files, 407 passed, 1 failed). Fixed by cause in `e4673f48`: the pills stay a pure view; `TaiDelivery` reads Calm or reduced motion and passes it as a prop; the U4 test follows the prop. Green run [48204847381](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48204847381) on `e4673f48` (01:26:26Z to 01:40:34Z): receipt VALID 10 pass 0 fail 0 not run 7 not applicable; quick lane 408 files 408 passed 0 escalations 9 deferred 493.6 s; typecheck 0 errors; Swift 19/19; preflight 769; model integration 8/8; browser sim 32/32; design lint pass; Native components ready lists LocAI Senses |

The session's last code commit is `e4673f48`; this paperwork follows it with `[skip ci]`.

Before each push (rule 20, and the kickoff): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests written or edited (43 files for F, 226 files run for U; the U-run failures in the container were 8 tests needing `swiftc`, one timing test that passed alone, and one support file that is not a test), the model-facing registry and completeness tests, the Accounts and Abilities composition tests (mission-control-composition, v6862-capability-surfaces, v688-k2-capability-rows, v6887-s4-hands-ui, v6887-s3-paid-sight-ui, v6887-s4-paid-card, v688-gate-c, v688-u1, about-locai, v684-live-accounts), the three host tests (test-lab, tai-rail-legibility, tai-composer), and the design lint. The quick lane was not run in the container.

## Scope, item by item

A missing row reads as not built.

| Item | Status |
|---|---|
| F1 | built as written: in `sourcePolicy.ts` `effectiveRestrictions`, for the paid lane a reply whose route says `deepBrain: 'paid'` inherits nothing (it was packed through the same policy). Carried turns and what LocAI read stay withheld. Test: a carried turn, memory off, three paid replies kept; a calendar turn and a non-paid reply after it left out; the private-cloud lane unchanged |
| F2 | built as written: `commandRead.ts` asks `minutes` as a string (also the second command's minutes); `macCommand.ts` `timerMinutes` reads its first decimal number ("1.5", "10 minutes"); no native change. The one list is `scripts/tai-native/apple-decide-kinds.mjs` (`APPLE_DECIDE_KINDS`, `decideSchemaProblem`); the fixture broker uses it, and the probe tests' stand-ins (replay-commands, replay-readers, route-1) refuse what Senses refuses. One test (`v6887-s5-decide-kinds`) holds the Swift guard equal to the list, about 27 schemas to it, and a scan of every caller of `decide`, which fails on a new unlisted caller |
| F3 | built as written: `remember` is "anything he asks you to keep or remember, about anyone or anything", `wait` is "hold on, wait or give him a moment; call this instead of answering in words", and the rule says both. No replay sentence in any description (tested). Measured by Ty's replays, not asserted |
| F4 | built differently. There was one place: `hybridBrain`'s early "errand follows, revise" branch, which took his very next turn and then read it against the errand on device; its read filled fields from the errand's own facts, which is how l1 got k's parking question. That branch is gone. The question an errand waits on now belongs to its conversation and waits there up to 10 minutes; a turn takes it only when the turn's reading says it answers it: under deep brain first, the deep brain's `answer_errand` tool (offered only while a question waits); otherwise a field `answers_errand` in the on-device turn facts (built as its own yes-or-no field rather than a new choice of the request field, so the request field's choices and their measured wording stay as they are). Any other turn goes on and the errand keeps waiting. `errand.ts` lists each source and each finding once. A replay withdraws its errands and clears any waiting question in its `finally` (finished, stopped or failed) |
| F5 | built as written: `look_up` is "for facts that may have changed since you learned them, or that you cannot know yourself; not for general knowledge", and the rule says "answer what you already know yourself". b1 b2 b3 f1 g1 gained `noLookup` in `scripts/probe/replay-script.json` (the file `speedScript.ts` reads; h1 had it). How many of the two exports would now miss: the two export files are on Ty's Mac, not in the container; from the kickoff's account, the private cloud's export would now miss three more (b1, b3, g1); the paid export's look-ups are not stated there, so its count waits for the judge on his next replay |
| F6 | built as written, with two choices: up to two Mac commands run in the order called through `mac/commands.ts` `runMacCommands`, each through the dispatcher with its own pill, said in one marked line; a second call that is not a Mac command is not run and the route records it (`deepTool.notRun`). Choices: a command that asks first stops there and holds the next; his yes runs it, then the next by its own pill; a command that does not happen, or a shortcut that asks, stops the rest, recorded as `notRun`. The on-device read names a second command in its own fields (`then_command` and four more; within Senses' 16 fields with the turn facts). Eight two-command sentences in `command-samples.json` (`pairs`), reported separately (`PairsRight` of `cmdPairs`) |
| F7 | built as written: `router.ts` `readCommandsFirst`; under deep brain first with the command read on, the turn is read on this Mac first; a command runs and no deep brain is asked; none, the deep brain is asked after the read ended (never both at once). The route records `commandFirst` (how, its time, what it named). The probe reports the time it adds to a turn that is not a command (`FirstMs`, median over the sentences that must not act). Still behind the trial switch |
| F8 | built as written, with one safer reading: "Run freely" is back on the shortcut's row in the Shortcuts panel, with one line that LocAI cannot see edits to a shortcut. Reads and creates run at his word without a question (chat, the command read, the deep brain's tool); sends, deletes, spending and a shortcut with no tool details still ask every time. Enforced where a run is allowed (`senses/shortcuts.ts` `runRefusal`, `shortcutPrefs.ts` `shortcutRunsFreely`). Safer reading: the consent counts only when chosen from this build on (an older "Run freely" reads as approved and asks until he chooses it again), and is bound to the macOS identity the shortcut had then; a changed identity loses it (question S5-2) |
| U1 | built as written: the chip shows the selected paid model's own dollars beside its own mark (`paidSpendOfModel`), and its hover line lists each model with its own figure when another also answered this run |
| U2 | built as written: the hybrid's name and the session's name say "Apple Intelligence + Claude Sonnet 5.5" (the model's name) for paid turns; `privacy.egress` gains `paid-gemini` and `paid-anthropic` (the audio still stays on this Mac, and every screen that speaks of audio still says so); `session.requested` and its evidence line say deep turns go to that provider; a paid receipt has a `paid-` id, runtime "provider" and its provider, never `fm-serve` or `pcc-`; a turn that ended at a tool call carries token counts from the broker's settled rows, as its cost already did |
| U3 | built as written: one gate, `telemetry/replayGate.ts`; reminders, Says, timers (chime and line) and the start brief wait while a replay runs and are delivered after it. A Stop that ends a replay does not drop what was waiting for it (question S5-3) |
| U4 | built as written: the pills sit inside the horizon at 12 o'clock, just below the ring's 12 o'clock recording mark (room is always left for it), stacking down, never in the composer; on Mini TIA the same place at her size. The rim pulses white once a second while a timer runs (a "due" mark alone does not), and is still under Calm motion and reduced motion (also the system setting in the stylesheet) |
| U5 | built as written (the planner's proposal; Ty may strike it): the card starts each model at the lowest level its record allows and says so under the pills; his own choice this run wins. Before and after: Gemini 4 Hydrogen high to low; Claude Sonnet 5.5 high to low (all eight models in the line-up now start at low) (question S5-1) |
| L1 | not started: after Ty's measurements (the pause) |
| L2 | not started: after Ty's measurements (the pause) |
| L3 | not started: after Ty's measurements (the pause) |
| L4 | not started: after Ty's measurements (the pause) |
| Z1 | not started: after Ty's measurements (the pause) |
| Z2 | not started: after Ty's measurements (the pause) |
| Z3 | not started: after Ty's measurements (the pause) |
| Z4 | not started: after Ty's measurements (the pause) |
| Z5 | not started: after Ty's measurements (the pause); the kickoff's list is still to be written into CLOSEOUT and RESUME at the close |

## Known

- The U3 gate holds what waits in this page only (a replay run in this page).
- The deep-first errand tool is offered to the paid brain and the private cloud only (Qwen and Cloud Pro take no tools, as before).
- Not tested on his Mac: everything in this session. No Swift changed; the CI Mac built Senses on both gates.

## Questions for Ty

| # | What I am asking | Default taken | What you would notice | Example |
|---|---|---|---|---|
| S5-1 | Should the paid card keep starting at its lowest thinking or effort level? | Yes | Quicker first words; you can raise it for a run | Claude Sonnet 5.5 shows "Low (for a spoken answer)"; you press High for this run |
| S5-2 | Should a shortcut you set to "Run freely" before this build ask until you choose "Run freely" again? | Yes, choose it once more | That shortcut still asks once you name it | "Turn the yurt lights on" asks "Run Yurt Lights On with no input?" until you press Run freely on its row |
| S5-3 | If you press Stop to end a replay, should a reminder that came due during it still be said afterwards? | Yes, just after the replay ends | A reminder spoken a moment after the replay stops | "Call the plumber" came due mid-replay; she says it when the replay stops |

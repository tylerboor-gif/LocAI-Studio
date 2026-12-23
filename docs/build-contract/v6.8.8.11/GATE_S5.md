# v6.8.8.11 session 5: report (the smoke fixes, her Thought on the stage, the paid model picker, her supporting pages)

Kickoff: [SESSION_5](SESSION_5.md). From `ebec3c5b` on `claude/beautiful-dijkstra-5j1qyg`. Built and checked on Linux. No Swift changed and `scripts/tai-native/build.mjs` is untouched. No provider was called; $0. Nothing here is owner-Mac acceptance. **Stopped before Gate Z** on Ty's instruction: no version bump, no close report, no pull request, no merge, no grid.

## Scope

| Gate | Commit | State |
|---|---|---|
| Kickoff | `d78ce29c` | Saved |
| 0: five smoke fixes | `75c3e835` | Built |
| A: her Thought on the stage | `75c3e835` | Built |
| B: the right rail and the paid model picker | `75c3e835` | Built |
| C1: reading width, `System & Remote` | `7d01b0d8` | Built |
| C2: Abilities in four rooms | `7d01b0d8` | Built |
| C3: Memory in three views | `7d01b0d8` | Built |
| C4: Check-up in three views, the run kept by LocAI | `75c3e835` | Built |
| Gate A and B tests, the place names | `a0273882` | Done |
| Gate C tests, the crash's fix | `f8b78226` | Done |
| Last fixes, the push check's two test fixes, the CI push | `45a2a7e3` | Green |

Commits before the CI push carry the skip marker.

## Gate 0

1. **The pill that shook** (`Handover note`, and every marked neuron).
   - Cause: the pill sat on the neuron's drawn place. Her volatility moves that place every frame (a wobble, and a kick outwards for each pulse that lands), through a camera that shakes.
   - Fix: the pill sits where the neuron rests (`taiScene.ts` `calm`, `calmAt`). The neuron keeps a quarter of the flicker (`MARKED_SWAY`). Labels also keep their side and ease a jump (`TaiDelivery.tsx`).
   - Measured here, `v68811-s5-gate-0.ts`: the marked pill's worst second difference is **0.059 px**, against **9.61 px** for an unmarked neighbour on the same pulses. The neuron stays within 4.73 px of its pill.
2. **A read answered with nothing** (`desktop_context`).
   - Cause: the answer after a read is asked with the same tools. She called the read again, said nothing, and the turn ended.
   - Fix: when all she gives is another call, she is asked once more with no tools and the same data (`deepTools.ts` `reading`). `recall_past`, the look-up and the calendar read go the same way. A front tab that is LocAI itself, or an empty tab, is now said to be that.
3. **Thanks taken for a calendar question.**
   - Cause: "calendar" and "on" anywhere in what Ty said made it a question.
   - Fix: it is read sentence by sentence. Thanks, and a change spoken of as made, are taken out first; what is left has to ask (`calendarRange.ts`).
4. **"himself".** Two insights strings now say "on this Mac" (`insights/view.ts`, `insights/workbench.ts`).
5. **A new paid model was never offered.**
   - Cause: `PAID_LINEUP` decided which records were offered at all.
   - Fix: every record that can hold a conversation and is not retired is offered. The line-up is an order only; a model outside it comes first in its provider's group, newest first (`paidChoice.ts`).

## Gate A: her Thought

- `turn/thoughtNow.ts` is the one view: the newest reply's thinking, only when the model really sent some.
- The big stage gets a violet neuron, pathways that run to it, and a pill: "Thinking…" while it arrives, then "Thought". Clicking it opens the model's name, the text, Copy and Close. Mini TIA's status word says "Thinking".
- The stage transcript no longer shows a second pill. A kept conversation now keeps the thinking.
- The paid card says that her lowest level may show no Thought.

## Gate B: the rail and the paid picker

- Gone from the rail: the Local brain switch and the "How TIA is set up" recap. A saved Local brain choice is ignored, not deleted.
- MacGPT and Notes only wait under "More brains". Tools, Wake phrases, Shortcuts, Readiness and Diagnostics are quiet pills. Links to Activity, Abilities, System & Remote and Check-up close the rail.
- Paid picker: Claude or Gemini, never mixed. Up to three pins per provider, "All models ▸" with a filter. A picked model sets Thinking or Effort, Output and Tools from its record.

## Gate C

- **C1.** Every TIA page but the stage and the Desk Lab keeps a reading width. `This Mac` is called `System & Remote`; page and view ids are unchanged.
- **C2.** Abilities has four rooms: Overview, Permissions & Sources, Hands & Guardrails, Automations & Retention. A source's three answers (On, How she uses it, Cloud may see) stand in one row. What only repeated another place is gone.
- **C3.** Memory has three views: What TIA knows (one list beside an inspector, with topics, links and the Briefing Card), Past conversations, Manage & export. The retired Browser copy card is gone.
- **C4.** Check-up has three views: Scoreboard, System & Spend, Lab. Every older tab name still resolves. The check and the replay run in `insights/checkRunStore.ts`, so leaving the page does not end them. Spoken is off by default. The read ideas moved from Today to the Scoreboard.

## Where this differs from the kickoff, and known limits

- **The locked mockup, `tia-spaces-overhaul-v68811.html`, was not in the repository**, and it was not found among Ty's artifacts. Gate C was built from the kickoff's written spec. The look needs Ty's eye against the mockup.
- **Qwen is not expected to light Thought.** Both local profiles have `thinking: false` (`scripts/local-models.json`). Gemma can write its thinking marks all the same.
- `DesktopBridgeModule.swift` still says "Abilities › This Mac" (no Swift this session). The browser rewrites it to the new name when it shows it (`placeNow`). For v6.9.
- At 1440 px wide there is no free column beside a 1080 px page, so Mini TIA can still stand over page controls there. Where there is a free column (`BOUNDED_PAGE`) she stands beside the page, never against a spot Ty chose.
- A few topic labels made by LocAI's fallback labeller are weak (such as `#called`): from before this session, server side.
- An ability with no switch has no row of its own: it is named in the "Always on" line under its group, with "(asks every time)" where that holds.
- The Mac commands, music names, Let TIA decide, deep fallback and Governor advice are under Automations & Retention › Advanced.
- Corrected in Gate Z.0: LocAI's own words sent Ty to Abilities › Permissions & Sources › Where TIA looks, but the picker stood in System & Remote until Gate Z.0 moved it.

## Checked here

- `npx tsc -b`, the design check (no new allowlist entry), the repository hygiene check and `node scripts/preflight.mjs` are clean. `tai-companion` passes unchanged; `tai-persona-registry` passes.
- The push check, under Node 24 on the frozen code: 12 of 12 script tests and 475 of 484 test files passed. (The list names six more, helper pages under `tests/support/`, which are not tests.) Of the other nine:
  - Six need a Swift compiler, which this container lacks, and fail for that reason only: `tai-ambient`, `tai-senses`, `tai-voice-bargein`, `tai-voice-yield`, `v6862-apple-tools`, `v6886-s5b-gate-r-voice`.
  - `v6882-ui-notes` fails under this container's Node 24, as it did in session 4 (GATE_S4).
  - `v6889-s1-gate-c` was pinned to one wrapper round the seat; Gate 0 adds a second. The test is updated and passes.
  - `tai-rail-rehome` was pinned to the old Check-up tabs. Its other proof counted any address ending in `/status` as its panel's, and lost on a busy machine (11 of 15 loaded runs) to the abilities' own read of the private cloud's status. It counts its panel's address now and passes, four at once.
  - Only those two test files changed after the check.
- The boot check (`node scripts/boot-check.mjs`), with no launcher as it is meant to run: 69 of 69 views.
- The new test files: `v68811-s5-gate-0`, `-gate-a` (and `-ui`), `-gate-b` (and `-ui`), `-gate-c` (and `-ui`, against the real memory store), `-gate-c4` (and `-ui`), `v68811-s5-layout`. Rule 19 rewrites are in `docs/TEST_DISPOSITION.md`.
- "Zero controls lost": every setter a page called before this session is still called from one, but for those the kickoff removes (the Local brain switch), and "Every source" and "Zero-egress", which the Overview masters now do.
- Visual check: the real app in headless Chromium on Linux, with a real launcher and made-up data, light at 1720 px and dark at 1440 px. No page errors.

## Faults found and fixed

- **An intermittent crash, found by the boot check:** more than 45 views red in one run and none in the next, on the same build. Leaving Check-up while its summary was still arriving ended the read half way, and `insights/client.ts` returned `{}` as a good answer, which the Scoreboard drew and fell over ("Cannot read properties of undefined (reading 'filter')"). The old client had the same hazard. An unreadable body on a good answer is now an error (`readAnswer`), and the page ignores an answer that comes after it left.
- While a Workbench trial ran, the Scoreboard's Start looked usable and did nothing. Each side now waits and says why.
- A pinned model whose record was gone would have been lost on the next press of a pin. It is kept.
- One data attribute (`taiThought`) had two meanings. The host's is now `taiThoughtState`.
- `transcriptStore.ts` silently dropped `thoughtText`, so a kept conversation lost it. It is kept now.
- Seen in a real browser and fixed: the Customize pill over the tabs, content centred under a left-aligned header, the segmented control stacking, Check-up cards touching, the Memory search row wrapping, Mini TIA docking on content, the inspector hidden under a pinned rail, the thought pathways lost in bloom, a doubled Automations heading, Overview's nine masters two across where three fit.
- LocAI's own directions that named the old Abilities rooms were corrected across the app and the launcher's night texts.

## The CI run

One run, as asked: [51155791121](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51155791121) on `45a2a7e3`, **green in 8 min 9 s** (the lane itself 6 min 48 s). The receipt is valid: 8 probes passed, 0 failed, 1 not run.

- **The lane ran 545 files: 0 failed.** The probe not run is the lane's own verdict, `ESCALATED`: every test that ran passed, and it asks for the milestone grid. That is not a formal pass. Its four reasons: `suites.ts` changed (E1), and three test pages under `tests/support/` (`capability-rows-layout`, `controls-layout`, `rail-layout`) that its planner ties to no test. The three layout tests that open those pages ran in the lane and passed.
- **One file failed beside others and passed alone:** `tests/surface-parity/source-iterative-authority.tsx`, a Projects and Roundtable test this session did not touch. It waits a fixed 30 ms. The lane suggests running it by itself (`SERIAL_TESTS`); left for Gate Z, so this session stays at one CI run.
- `v6882-ui-notes`, which fails in this container, did not fail on the Mac.
- **Swift:** none changed.

## Not proven here

- Everything on RESUME's check.
- A real thinking stream from Qwen, Claude or Gemini.
- The look against the mockup.
- The frame rate on Ty's Mac with the Thought neuron.
- The `desktop_context` fix with the real Qwen.

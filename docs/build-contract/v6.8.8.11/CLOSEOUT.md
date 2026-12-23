# v6.8.8.11 "Fast Lane, Living Stage, Eyes Everywhere & Sharp Memory": close

**NOT RELEASED. Candidate.** Built in five sessions, then Gate Z.0 and Gate Z, on `claude/beautiful-dijkstra-5j1qyg`, from `main` at `8a6c6a45` (v6.8.8.10 merged). The close's CI push: run 51190532343 on `89d0951a`, green, receipt valid with 0 failed. Pull request: [tylerboor-gif/LocAI-Studio#130](https://github.com/tylerboor-gif/LocAI-Studio/pull/130), open. Ty dispatches `milestone-full-grid.yml` once on the candidate and merges; nobody else does either.

Built and checked on Linux. Nothing here is owner-Mac acceptance.

## The goals, and where each stands

The plan's five things to prove ([PLAN](PLAN.md)):

1. **Faster CI and less builder friction.** Built (session 1). A green run took 293 s where a run had taken 600 to 1440 s, on a smaller set of files, so the two are not like for like ([GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.11/docs/build-contract/v6.8.8.11/GATE_S1.md)). The kept Python and the kept Swift apps were seen reused in session 2's runs. The compile cache was left out (Ty, 12-22).
2. **Background work on the stage, cached voice previews, the Desktop Bridge grant.** Built (session 2). Ty's Mac check then found the Handover note and Check-up running looks too subtle and Dreaming right; session 3 made the two stronger. A real preview clip and macOS's own Automation question are not proven.
3. **Model-callable look tools and one context across brains.** Built (session 3). The paid window is 64K, where the plan said 48K to 80K. No real look on any brain is proven.
4. **Tip-and-label memory and recall.** Built (session 4). The upgrade of Ty's own memory file is not proven.
5. **TIA's supporting pages and the close.** Built (session 5), then changed by Ty's ruling before the version bump: the plan's 1080 px reading width is replaced by pages that use the whole canvas (Gate Z.0, [SESSION_5Z](SESSION_5Z.md)). The layout reference is now in the repository (`docs/reference/tia-design/supporting-spaces-v68811.html`). The look needs Ty's eye on their own screen.

## What was built, by session

**Session 1** (tip `70cb2043`; CI run 50960486695 on `8e554742`, green): faster CI (one shared test queue, a kept Python, kept Swift apps, one typecheck), the slowest tests fixed at their causes, one pre-push rule in `docs/TESTING.md`, v6.8.8.10's archive branch. No app code.

**Session 2** (tip `4e736c90`; CI run 50972852047 on `f0bc8d93` red on one test's own fault, then 50974692110 on `31501cfd` green): Dreaming, Check-up running and Handover note on the stage; cloud voice previews in TIA › Voice; the first macOS Automation question waited for (up to 30 s; the page waits 35 s). The build's one Swift change (LocAI Senses); `build.mjs` changed too, so all four apps rebuild once.

**Session 3** (tip `acfb2cf1`; CI run 51096485471 on `d29b7bee`, green): the two stage looks made stronger, the first private-cloud turn waiting for its window, Grok Voice 3.0 with 28 voices, `look_camera` and `look_screen` for every deep brain, one context window per brain, six deep-first traps fixed.

**Session 4** (tip `ebec3c5b`; CI run 51121981038 on `1f49c290` red on one test's own setup, then 51126325682 on `4ddcefa9` green): one command for named test files; labels, links and a word index beside every memory; recall by words, topic and meaning; the Briefing Card; `recall_past`.

**Session 5** (tip `06328105`; CI run 51155791121 on `45a2a7e3`, green): the smoke fixes, her Thought on the stage, the paid model picker, Abilities in four rooms, Memory and Check-up in three views, System & Remote. Stopped before Gate Z.

**Gate Z.0** (`bc8ab528`, `59b7c55a`; no Swift):
- **Her pages use the whole canvas.** The 1080 px cap is gone. Layouts step by the page's own width, so a pinned rail counts. Memory: the list, the open memory and the Briefing Card in three columns from a page of about 1180 px (a window of about 1500), two under that with the card on a button, one under 700. The first memory and the first past conversation are open on load.
- **Memory.** `tai-verified` records are Receipts behind their own chip, out of All and the topics. Confirm shows only on links Ty has not confirmed. The handover note is one line with Rewrite now; its list opens from a pill. A past conversation has Export JSON: the retained transcript, else its summary, and it says which.
- **Abilities.** Masters up to four across, Permissions & Sources in up to three columns, automations beside what she does on her own. In a narrow column a source keeps its title and three answers on one line, with its description under them (Gate Z.0's own test found every row stacked at 1440 px; fixed).
- **"Where TIA looks"** is in Abilities › Permissions & Sources, and only there. The instruction said session 5 dropped it with the `vision` prop. The host did not pass that prop before session 5 either (at `ebec3c5b` too). The picker (`LookSourcesSettings`) stood at the foot of System & Remote, while session 5's own wording sent Ty to Abilities for it.
- **Other pages.** Check-up's toolbar stays at the top, whole, while the page scrolls; the run card stands beside the headline and latest results; System & Spend is in two or three columns. Activity: from a page of 1180 px the conversation being read stands beside the ledger (the newest from the start; Close puts it away), the sheet below that. Today: "Who answered today" is in the side column. System & Remote: readiness beside remote access.
- **Mini TIA.** The reading-width rule is gone. When corners and edges give no clear spot she looks over the open canvas for one, then the blank part of a card, before text. After a route change she looks once more when the page has been quiet for a second, and moves at most once. On a page full of controls she used to keep the last page's spot, on top of two switches (Abilities at 1440 px): a page's head is now only as wide as what it shows when nothing else is clear, then she may stand closer to things, and in a small window that is all controls she takes the spot that covers least. Measured in the real app: no control covered on the eleven pages and views looked at, at 1720 and at 1440 px; at 1100 px she touches one tab's edge in Abilities. On a full page she can still stand over text.
- **Side rail.** Apple + Paid Cloud runs in the same session mode as the pair card, so it showed Deep brain; the paid choice decides now. The deep brain's sliders stand right under it. Apple's open from "Apple on-device", the long explanation from "What goes where", the card's facts from "About this pair". With a paid brain chosen the rail said "No cost. No paid provider request."; it now says whose key pays. "(trial)" is gone from "uses her tools".
- **A flaky test.** `tests/surface-parity/source-iterative-authority.tsx` waits for the real state (the button enabled, the send finished, the answer on the page) for at most 5 s, instead of a fixed 30 ms. With six copies at once on a busy machine, three rounds: the old file failed 4 of 18, the new one 0 of 18. Its fixtures' own assertions were caught by the pages and could fail in silence; they are raised now, and none was failing.
- **Also fixed:** the transcript sheet printed the characters `\u00b7` in "Review only · no live connection".
- **Visual check:** the real app in headless Chromium on Linux, a real launcher, made-up data; light at 3440, 1720, 1440 and 1100 px, dark at 1720.

**Gate Z** (this close): the version 6.8.8.11 in five places (`package.json`, `package-lock.json` twice, `APP_VERSION`, `DEVELOPMENT_RELEASE` and its release manifest); the native apps' own versions unchanged. The release entry in `Releases.tsx`; this report; BUILD_STATE, AGENTS, the code map, TEST_DISPOSITION and RESUME.

## Every CI run of the build

| Run | On | Result | Time | From |
|---|---|---|---|---|
| [50960486695](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50960486695) | `8e554742` (S1) | Green; 107 of 107 files; ESCALATED E1 | 293 s | GATE_S1 |
| [50972852047](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50972852047) | `f0bc8d93` (S2) | Red; 437 of 438 files, one test's own fault; all 24 Swift tests passed | 10 min 10 s | GATE_S2 |
| [50974692110](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50974692110) | `31501cfd` (S2) | Green; 28 of 28 files | 1 min 50 s | GATE_S2 |
| [51096485471](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51096485471) | `d29b7bee` (S3) | Green; 453 files, 452 passed, 0 failed, one passed on its rerun | 6 min 35 s | GATE_S3 |
| [51121981038](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51121981038) | `1f49c290` (S4) | Red; 529 of 530 files, one test's own setup | 8 min 53 s | GATE_S4 |
| [51126325682](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51126325682) | `4ddcefa9` (S4) | Green; 31 of 31 files | 1 min 43 s | GATE_S4 |
| [51155791121](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51155791121) | `45a2a7e3` (S5) | Green; 545 files, 0 failed; ESCALATED | 8 min 9 s | GATE_S5 |
| [51190532343](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51190532343) | `89d0951a` (Gate Z) | Green; 356 of 356 files, 0 flaky; receipt valid (8 passed, 0 failed, 1 not run); ESCALATED (E1, two test pages) | 4 min 44 s | the close |

## Tests

Test files under `tests/` and `*.test.mjs` under `scripts/`, without the helpers in `tests/support/`, counted from git by each session's tips. Each is listed with what it protects in [TEST_DISPOSITION](../../TEST_DISPOSITION.md).

| Session | New | Changed |
|---|---|---|
| 1 | 1 | 18 |
| 2 | 8 | 10 |
| 3 | 5 | 14 |
| 4 | 5 | 18 |
| 5 | 10 | 73 |
| Sessions 1 to 5 together (a file counted once) | 29 | 117 |
| Gate Z.0 and Z | 4 | 22 |

No test file was deleted in sessions 1 to 5. Over `tests/` alone, helpers included, the build changed 150 files.

## E1: what the milestone grid answers

Broad changes the gate reports name:

- `tests/support/evidence.ts` (session 1).
- `src/utils/bench/suites.ts` (sessions 1 and 5; Gate Z's version change).
- `scripts/run-bundled-test.mjs` (sessions 1 and 4).
- Four test pages under `tests/support/` that the lane's planner ties to no test: `capability-rows-layout`, `controls-layout`, `rail-layout` (session 5; the first two again in Gate Z.0) and `tia-pages-layout` (Gate Z.0). The tests that open them run in the lane.
- `package.json` and `package-lock.json` (the version).

The close's run left nine milestone-tier files to the grid; all nine passed in the builder's container.

Over the whole build the CI workflows and the quick lane's own scripts changed too (session 1). The grid has not run. Eight milestone-tier files that touch session 3's code were run in the container then and passed.

## Deferred to v6.9

- `MediaModule.swift`: the first-permission timeouts for Music, TV and Spotify (Ty, 12-22).
- `DesktopBridgeModule.swift` still says "Abilities › This Mac" (the Swift stand-in in `fixture-senses.mjs` says the same). The browser rewrites it to the new name when it shows it.
- A few topic labels made by LocAI's fallback labeller are weak (such as `#called`), from before session 5 ([GATE_S5](GATE_S5.md)).
- The plan parks real-site airport parking acceptance, among other things, for v6.9 or later.

## Not proven on Ty's Mac

- Gate Z.0: the new layouts on their 3440 px display and a laptop's width, Mini TIA's new spot, the compact rail.
- A real thinking stream from Qwen, Claude or Gemini, and the frame rate with the Thought neuron. Qwen is not expected to light it: both local profiles have thinking off.
- A real look on any brain, and how often a small local model calls `look_camera` or `recall_past` unasked.
- Grok Voice 3.0 connecting and xAI taking all 28 voice names; a real preview clip from Google and xAI; Safari playing a clip that took seconds to arrive.
- macOS's Automation question: whether it stays up after 30 s and whether a late Allow counts.
- The private cloud's window opening inside the first turn.
- The upgrade of Ty's own memory file; the 0.58 floor for recall on meaning alone; the quality of labels from Apple's model; how long the re-read of the kept start takes.
- The `desktop_context` fix with the real Qwen.
- A check-up started by the probe kit shows on the stage only once the Check-up page has been opened in that window.

`tests/ui-honesty/approval-resolvers.tsx` failed once in this container beside three other tests and passed 4 of 4 alone. It waits a fixed 30 ms, as the source-authority test did; its cause was not proven and it was left as it is. No Hub code changed in this build's close.

`v6882-ui-notes` fails under this container's Node 24 and passed on the CI Mac (sessions 4 and 5); its cause was not looked for.

## The archive (house rule 16)

To be made in the next build's first session from the merged candidate, as v6.8.8.10's was: `archive/build-contracts-to-v6.8.8.11`, with every build folder at the same paths. Until then this folder keeps the plan, the kickoffs and every gate report.

## Questions for Ty

None open.

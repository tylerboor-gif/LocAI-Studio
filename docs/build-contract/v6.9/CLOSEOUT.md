# v6.9.0 "First Light": close

**NOT RELEASED. Candidate.** Built in seven sessions on `claude/loving-wright-aojtfz`, from `main` at `992bd7eb` (v6.8.8.14 merged). CI: green, [53246667917](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53246667917) on `f6281016`. Pull request: [tylerboor-gif/LocAI-Studio#137](https://github.com/tylerboor-gif/LocAI-Studio/pull/137), open into `main`. Ty does the final check in [RESUME](../../../RESUME.md), dispatches `milestone-full-grid.yml` once on the candidate and merges; nobody else does any of the three.

No provider was called by the builder in any session; $0. Built and checked on Linux in Chromium and, by CI, on the sandbox Mac. **Nothing in this build has been seen by the builder on Ty's Mac or on a real iPhone.** Plan: [PLAN](PLAN.md).

## What was built, by session

| Session | What | Report | Green CI |
|---|---|---|---|
| 1 | The build's one Swift pass: words up to 3.5 s late still stop her, and she looks through Chrome's windows. What waits for you is one count on Today, her network and the iPhone. Revising a Hub result is the Mac's alone. Shelf pictures and a search inside files on the phone, off until you turn them on | [GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S1.md) | [52028801433](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52028801433) on `3d9e635b` |
| 2 | Generate's modes, full Redo and your own photos on the iPhone; one Roundtable loop, so a whole table answers live there; Distill to Build Plan | [GATE_S2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S2.md) | [52047515635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52047515635) on `92d77078` |
| 3 | Test Bench's views in the page header, light-theme contrast, a CI bar that goes by how long runs of its size took | [GATE_S3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S3.md) | [52130753629](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52130753629) on `e9065b9c` |
| 4 | First Light on the Mac and the iPhone; TIA's stage is the front door; Cmd+K; Apple cloud's switch holds against a phone | [GATE_S4](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S4.md) | [52410050544](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52410050544) on `1dafc1a7` |
| 5 and Gate Z | Safety before a real errand; a booking's step approved on the iPhone with Face ID (Ty's addition during the session); five honesty fixes; 6.9.0 and these papers | [GATE_S5](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S5.md) | [52590399285](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52590399285) on `9a74b203` |
| 6 | What went wrong on December 30 and 31: one errand tool that takes the days he gives; what she asked is kept; his voice calibration and his breath; "booked" only when the record holds it; a button read by what is written on it and by its label (with Ty's two additions during the session) | [GATE_S6](GATE_S6.md) | [53049155526](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53049155526) on `59874ee7` |
| 7 | What Ty saw on January 1: the site is his own word for it; a detail she asks for goes to the booking, from the iPhone too; a message that grows while her browser opens joins it; a booking only promised is corrected; the warm start is kept; the iPhone shows her working; the stage, the booking's card and the version badge | [GATE_S7](GATE_S7.md) | [53246667917](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53246667917) on `f6281016` |

## Which Mac apps change

| App | Session | Why |
|---|---|---|
| LocAI Voice, LocAI Senses | 1 | Their Swift |
| LocAI Browser | 5, 6 | Its rule file, `commit-rules.mjs`, and how it reads a page, `Browser/page/observe.js`; its Swift is as it was |
| LocAI Shape, LocAI Vault | none | |
| none | 7 | Zero Swift changed; no Mac app is rebuilt |

If sessions 1's apps are built on your Mac already, only LocAI Browser is rebuilt.

## 6.9.0 in five places

`package.json`; `package-lock.json` (both); `src/types.ts` `APP_VERSION`; `src/utils/bench/suites.ts` `DEVELOPMENT_RELEASE` and its manifest; `src/pages/Releases.tsx`. `scripts/check-version.mjs` and `scripts/preflight.mjs` pass. `contracts/tia-link/` holds no version. It gained a booking's approval, its answer and the passkey, with one new recorded session (`fixtures/booking-approval.json`). Session 7 added a booking's waiting detail, its answer and what she is working on, with `fixtures/booking-details.json`.

## Reviewed before CI

Session 5 was read three times by reviewers that had not written it. Everything it found was fixed but one gap, a button's name read from its label alone ([GATE_S5](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S5.md), "One gap is open"). Session 6 closed it.

Session 6 was read twice by reviewers that had not written it: once whole, and once for the fixes. Each found 11 defects, and all are fixed with tests. Several could have pressed a booking's button without a fresh, plain yes ([GATE_S6](GATE_S6.md), the two reviews).

Session 7 was read by two reviewers that had not written it, one for the booking talk and the phone link, one for the screens; they found 18 defects. A third read the fixes of the booking talk and found ten more. All 28 are fixed with tests ([GATE_S7](GATE_S7.md), the reviews).

## What each session left, and where it stands

| Session | Left as "not done and not claimed" | Now |
|---|---|---|
| 1 | Late words and barge-in by ear; Chrome with several windows; `mdfind` on real files; HEIC on iOS | Yours, in [GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S1.md)'s 8-minute check, if you have not done it |
| 2 | A real provider's answer, so also how good a distilled plan is; Safari and Tailscale on the phone | One real Roundtable is step 8 of the final check; the rest is [GATE_S2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.9/docs/build-contract/v6.9/GATE_S2.md)'s 10-minute check |
| 3 | The CI page against the real GitHub through your launcher | Open Test Bench › GitHub Actions while the milestone grid runs: it should say "Typical 29–39 min" |
| 3 | Mini-TIA can lie on Test Bench's run list when the page is full | Left. She can be moved or closed |
| 4 | How the film, the piano and her live line sound and run on your Mac and iPhone | Step 3 of the final check |
| 5 | Face ID in the Home Screen app, above all whether iOS shows it as the finger lifts; a real booking site; the paid web errand; the Mac notification; Mail's real counts | Steps 4 to 7 of the final check |
| 6 | His breath on the iPhone by ear; the calibration on the real LocAI Voice | Step 2 of the final check |
| 7 | A real practice-site booking by voice on the iPhone; the spoken word while she works, by ear; the badge's shimmer and the stage on your screen | Steps 2 and 3 of the final check |
| All | The milestone grid; the merge | Step 9 |

## Deferred on purpose, by Ty's calls of 12-29

- **The desktop app wrapper** (native `WKWebView` or Electron). PLAN had it in session 5. It is a session of its own right after the merge, once you have done the 10-minute Safari check.
- **Gallery out of the top bar.** It stays there in v6.9.

## Carried on

- Sending, deleting and spending by Face ID. The passkey opens bookings alone; `consentKey` in `scripts/remote/link-approvals.mjs` is as it was.
- Repeating reminders themselves ("every 30 minutes", "every day"). She now says that she cannot.
- One place for her tools and abilities (the unified capability spine).
- Everything PLAN parks after v6.9, the Hub's execution first.

## Tests

| | New test files | Changed | Deleted |
|---|---|---|---|
| Sessions 1 to 7 | 19 | 72 | 0 |

Counted from git against `992bd7eb`, `tests/` and `*.test.mjs` under `scripts/`, without the helpers in `tests/support/`. Each is in [TEST_DISPOSITION](../../TEST_DISPOSITION.md) with its reason.

Session 5, run here on Node 24:

- `npx tsc -b` clean; `npm run check:design` passes with no new allowlist entry; `check-no-artifacts` passes; `scripts/preflight.mjs --runs-ci` passes. It lists 555 test files to run before the push, because the version changed; by the kickoff's rule they were left to CI, and the new and directly touched ones run here.
- `scripts/boot-check.mjs`: 56 views, 0 failed.
- `scripts/remote/*.test.mjs` with the booking, commit-rule and practice-site files: 342 of 342.
- The 30 files under `tests/` that touch the booking, the rules or Remote access: all pass, the phone's own pages in Chromium with real touches among them.

Session 6, run here on Node 24:

- `npx tsc -b` clean; `npm run check:design` passes with no new allowlist entry; `check-no-artifacts` and `scripts/preflight.mjs --runs-ci` pass.
- `scripts/boot-check.mjs`: passes, 0 failed.
- `scripts/remote/*.test.mjs`: 235 of 235. With the other launcher and Mac-app test files that touch what changed: 1163 of 1163.
- The new test file, and the 391 files under `tests/` that load what changed: all pass, but for the ten that need Apple's Swift compiler. Those cannot run on Linux; CI's Mac ran them, and they pass.
- Session 6's CI run, 53049155526: 722 test files, all passed, no reruns, with the five Swift simulations and LocAI Browser's 32 steps on the Mac.

Session 7, run here on Node 24:

- `npx tsc -b` clean; `npm run check:design` passes with no new allowlist entry; `check-no-artifacts` passes.
- `scripts/boot-check.mjs`: 56 views, 0 failed.
- `scripts/remote/*.test.mjs`: 256 of 256. `scripts/tai-standing/*.test.mjs` with the lane's own tests: 171 of 171.
- The two new test files, and the 200 files under `tests/` that name what changed: all pass, but for two that need Apple's Swift compiler (`tai-senses.ts`, `v6862-apple-tools.ts`). Three failed on the first run: two by this session's own change, mended, and `v6882-ui-notes.tsx`, which fails only beside other tests and runs alone in CI from now on.

- Session 7's CI, two runs. [53218887551](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53218887551) on `e4595133`: 938 of 940 test files passed. The two that failed had found two defects in the app, fixed in `f6281016` ([GATE_S7](GATE_S7.md), "The first CI run was red"). [53246667917](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53246667917) on `f6281016`: green, 55 of 55, no reruns: both of those files, the files that touch the fix, and the ones that always run. It builds on the first run and does not repeat its other files. LocAI Browser's 32 steps passed on the Mac in both.

## The milestone grid

`src/utils/bench/suites.ts`, `package.json` and `package-lock.json` changed (E1), so CI's lane is not the last word: the grid is. It has not run for this build. In session 6 the lane's verdict is ESCALATED (UNCOVERED) for `src/utils/tai/home/homeMind.ts`: no lane test imports it, because its own tests (`scripts/tai-home/home.test.mjs`, 12 of 12) load it as a packed file. The lane left 8 files of the milestone tier to the grid; all 8 pass in the container. In session 7 the lane escalated nothing. It left 14 files of the milestone tier to the grid, and all 14 pass in the container, as do 20 more that name the models whose price changed on January 1. In session 5's CI run one older test, `tests/mounted-ui/v6882-ui-notes.tsx`, failed while others ran beside it and passed alone. The new Face ID test, a minute of Chromium, was the likely load; session 6 put it in `SERIAL_TESTS`.

## The archive (house rule 16)

`archive/build-contracts-to-v6.9`, made at v6.9.1's start from merged `main` `9b66d5d7`, before the trim. It holds all seven kickoffs and seven reports. This folder keeps the plan, the last kickoff (`SESSION_7.md`), the last reports (`GATE_S6.md`, `GATE_S7.md`) and this page.

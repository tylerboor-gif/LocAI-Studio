# Testing

From v6.8.6.4 on, each test file has two independent labels in [`TEST_DISPOSITION.md`](TEST_DISPOSITION.md): its **disposition** (Keep, Rewrite, Hold, Delete), which says whether it stays, and its **execution tier**, which says when it runs. Keeping a test and running it on every build are separate decisions. The table was approved at Owner Stop A (2026-11-07) and carried out in Gate 3.

## What runs where

| Where | What | Who starts it |
|---|---|---|
| **The builder's container** | `npx tsc -b`, `node scripts/preflight.mjs` and the tests being written or changed. Never the quick lane. | The builder ([Before a push](#before-a-push-house-rule-20)) |
| **The CI Mac** (`locai-sandbox`) | The whole of stage `sandbox-ci`: typecheck, build, the five Swift apps, browser simulation, preflight, model integration, native simulations, the quick lane, design lint | A push to `claude/**` or `locai/**` without `[skip ci]` |
| **The CI Mac, milestone grid** | Every kept test, uncached, against one exact commit | Ty, once per build |
| **Ty's Mac** | The probe kit | Ty |

## Execution tiers

| Tier | Runs | Files (v6.8.8.11) |
|---|---|---|
| **Always-on** | In every quick lane | 25 |
| **Change-impact** | In the quick lane, when the change selects it | 912, and 220 script tests (`scripts/**/*.test.mjs`, run with `node --test`) |
| **Milestone** | Only in the milestone grid, or when the file itself changed | 35 |

## Quick lane (the CI Mac's test step)

It checks repository hygiene first, then runs the 25 always-on tests and every change-impact test the change selects. The time limits, the queue and the runner's kept folders are under [How the CI Mac spends its time](#how-the-ci-mac-spends-its-time).

The quick lane never reports PASS for what it didn't run. Two rules run **more tests** and can still pass:

- **E2:** a changed source file has no directly importing test. The lane runs that file's transitive set instead.
- **E3:** a protected module changed (dispatcher and approvals, spend and pricing, launcher boundary, GitHub, remote access, consent, egress). The lane also runs that file's transitive set of protected tests.

One rule runs **fewer**: a test that reaches a changed data file (`src/data/*.ts` or `.json`) only by naming its path as text, with no import, and whose recorded time is over 5 s, is listed as **left to the grid** and not run (v6.8.8.6 session 2). A test that imports the file always runs.

These end as **ESCALATED, milestone run required** or **UNCOVERED**, and the job fails:

- **E1:** a broad file changed: `package.json`, `package-lock.json`, the runner, `suites.ts`, the shared test harness, `tsconfig*` or `vite.config.ts`. Exception: a `suites.ts` change that only adds test paths to a regression list (`*_REGRESSIONS` or a manifest's `newRegressions`) is **REGISTERED**, not E1, and those tests run.
- **E4:** the selected tests would take longer than 240 s. Protected tests run first; the rest are deferred. The CI Mac plans with `--no-budget`, so nothing is deferred for time there.
- **Deleted code:** a `src/` or `scripts/` code file was deleted and the commit it is compared with cannot be read. Normally the tests that imported it there run instead.
- **UNCOVERED:** no always-on or change-impact test reaches a changed source file. A probe-kit step (`scripts/probe/probes/*.mjs`) that none reaches is noted **PROBE** instead: the probe kit runs it on Ty's Mac.

**What it plans against:** the branch's last finished run whose own lane covered the branch (so commits pushed with `[skip ci]` are covered too), else where the branch left `main`. Every test file that failed in the branch's last finished run runs again, whatever the push changed. A pull request and Ty's Mac plan against `origin/main`.

`npm run test:quick:plan` prints a plan and runs nothing; it is safe anywhere.

### Before a push (house rule 20)

This is the only pre-push rule. While coding: `npx tsc -b` and only the test files being written or changed. Before any push:

```bash
npx tsc -b
```

```bash
node scripts/preflight.mjs
```

and the tests written or edited, each by path, with the one command that runs named test files:

```bash
node scripts/run-bundled-test.mjs tests/live-session/tai-persona-registry.tsx
```

It takes any number of paths (`tests/**/*.ts`, `.tsx`, `.mjs` and every `*.test.mjs`) and exits 0 only when every one ran and passed, 1 when one failed, and 2 when something named could not run at all: a missing file, no file, or a helper or page under `tests/support/` (v6.8.8.11 session 4; before, it had no command line and exited 0 having run nothing).

Run it with the Node the CI Mac and Ty's Mac have (24). Claude Code's container starts on Node 22 and has 24 beside it: put `/opt/node24/bin` first on `PATH`. A test whose steps fell in another order under 24 passed the whole push check under 22 and failed on the Mac (v6.8.8.11 session 4).

A push that runs CI also needs the push check: a Sonnet agent runs every file this lists under `PUSH_TEST_FILES`, and the push waits for them to pass:

```bash
node scripts/preflight.mjs --runs-ci
```

One exception: a push made only to learn something from the Mac runs nothing in the container beyond typecheck.

One code push per gate; paperwork goes up with `[skip ci]`. The quick lane is never run in the container; printing its plan (`npm run test:quick:plan`) runs no test and is fine. A red run is read once and fixed from its output, with no plain re-run. For a Mac-only failure, use a focus run, not a full lane.

### Focus run (v6.8.8.5 session 2)

`sandbox-ci.yml` dispatched by hand with the `focus` input (test file paths, space- or comma-separated) runs typecheck and those files only. Its receipt is marked `FOCUS RUN`, its probe stage is `sandbox-focus`, and it is never a gate's green or a job's CI evidence (the Hub reads only `push` runs of the `sandbox-ci` stage).

### How it selects

The selector is `scripts/quick-lane.mjs`. Its data:
- tiers and holds: `src/utils/bench/suites.ts`;
- per-file times and protected tags: `scripts/quick-lane-data.json`.

It selects a test when the test itself changed, when the change touches a file the test imports directly (including through `tests/support/` helpers), or when it touches a path the test reads by name. A test that walks a whole folder, such as `src`, is also selected, but that doesn't count as coverage of the file, so E2 can still apply. Script tests (`scripts/**/*.test.mjs`) run with `node --test` and are selected by import.

**Swift tests** compile Swift and are listed in `REQUIRES_SWIFT_TESTS` (`src/utils/bench/suites.ts`). The quick lane is their only owner on the CI Mac:

- A changed `.swift` file, or a simulation script (`scripts/tai-native/*-sim.mjs`), runs all of them. A test never names the Swift file it depends on (its simulation script does), so no smaller set can be trusted.
- Otherwise a Swift test runs only when the change reaches it by import, like any other test.
- They run one at a time after the queue, because `swiftc` uses every core.
- Without `swiftc` (Claude Code's Linux container) they report NOT RUN (needs macOS): neither a pass nor a fail. Any other failure in them still fails. The ones that compile only Foundation-only Swift also run in a Linux container when `LOCAI_SWIFTC` points at a Linux Swift toolchain.

### How the CI Mac spends its time

- **One queue.** The lane's files run on three processes, about three quarters of the Mac's cores. Each takes the next file from one queue, longest recorded time first. After a run that changed many times, `node scripts/quick-lane-timings.mjs --run <run id>` records them in `scripts/quick-lane-data.json`.
- **Deadlines.** A process past its deadline (three times the expected time, at least 10 minutes) is ended, and only the file it was on fails.
- **Alone.** Files in `SERIAL_TESTS` and the Swift tests run after the queue, one at a time. A file that fails beside others and passes alone is reported `BESIDE OTHERS`; put it in `SERIAL_TESTS` with its reason.
- **Kept on the Mac between runs:** the five built Swift apps in `.locai/native`, rebuilt only when their sources, macOS, the SDK or the compiler change (`scripts/tai-native/build.mjs` decides by its stamp; LocAI Vault only when its own sources change), and one Python with the pinned packages in `~/.locai-ci/python`, proven before each use (`scripts/ci-python.mjs`, `scripts/ci-python-requirements.txt`). Everything else is cleaned.
- **Compiled test bundles are not kept.** Measured on six pushes, a kept bundle would have matched 9 to 27 of the 87 to 730 files a push selects, saving 1 to 3 seconds, for about 2 GB on a Mac with 2 to 3 GB free.

**Writing a test that stays fast.** Before v6.8.8.11 the slowest files mostly waited on real clocks. Wait for the event, not for a fixed time; pass a short delay through the module's own option, or drive the clock with the test runner's mock timers. To prove that something does **not** happen within a time, advance the clock past that time.

## Boot check

Two launch crashes in v6.8.7.5 (`bbdd6e7c`, `cfc910c9`) passed every test and the sandbox CI and were found on Ty's Mac, because nothing opened the whole app in a browser first. Run it when a change touches how the app starts or a whole space (the shell, the top bar, a top-level import), and at a build's close. It is not part of every push:

```bash
node scripts/boot-check.mjs
```

It builds the app (`--no-build` reuses `dist/`), serves the build with `vite preview`, opens it in headless Chromium and visits every top-bar space, every page in each space's side list, and every TAI area in Hub › Test Lab (62 views at v6.8.8 Gate 0, about 3 minutes with the build). It needs no Mac, no provider key and no launcher; failed network requests are expected and are not failures.

- **FAIL** (exit 1): the "Something in this view failed to render" panel appeared, the page threw an uncaught error (or the console reported one), the page stopped answering for 20 s, or TAI's areas never appeared. The failing views are named, with screenshots in the system temp folder (never in git).
- **NOT RUN** (exit 2): Playwright or Chromium is missing. Not a pass.
- It reaches only what opens without credentials: the provider spaces behind a key (Grok, GPT, Gemini …) are not visited.

## Tests that open a browser

**The CI Mac has Google Chrome and no Playwright**, so a test that asks for `playwright` is NOT RUN there, and the lane counts that as a failure (run 52406104193). Drive the browser over its DevTools socket instead: `tests/support/pocket-app/browser.mjs` finds and starts one, `tests/support/front-door/page.mjs` adds clicks, keys and waits for the desktop app. A desktop drive also tells the page it is on a Mac, or shortcuts such as ⌘K behave differently in the container and on the Mac.

## Milestone lane (on purpose only)

All Keep and Rewrite tests, plus the held tests, run uncached against one exact commit:

- Workflow **"LocAI milestone full grid (manual only, NOT release)"** (`.github/workflows/milestone-full-grid.yml`). Start it by hand with the 40-character SHA and `AUTHORIZE_FULL_GRID`.
- **Runner:** GitHub's hosted Actions budget is used up, so choose **`locai-sandbox`** (the self-hosted sandbox Mac; the VM must be on). It has Node 24, a Python with a ready-made Pillow, and Apple's Swift 6.4.2 from the Command Line Tools, which is everything the grid needs. It has no Apple Intelligence, no camera and no full Xcode. No grid test needs those: they are probe steps on Ty's Mac (see `TEST_DISPOSITION.md`, "Where tests run").
- **Before any test,** the grid compiles and runs the nine native Swift simulations. If one does not pass, the run is marked failed and the verify step lists it, but every test still runs and reports (grid modernization, 2026-11-17; before that, one failed simulation stopped the run with nothing tested).
- **When a run fails,** `node scripts/grid-diagnose.mjs --run <run id>` reads its log and names the step that failed and why, in one line, with the evidence lines. It reads logs only.
- It's required at least once per build on the candidate SHA before the merge decision, once per build, after all escalations are batched.
- Held tests (`HELD_TESTS`, issue #102) and named known failures (`KNOWN_FAILING`) are executed and reported, but they don't block while listed. Everything else must pass.
- A green milestone run is automated evidence only. Mac, device and paid-provider checks are separate; the probe kit (`docs/PROBE_KIT.md`) covers the Mac.

## Builder test budget

- While you work, run only the tests you are writing or changing (house rule 20). The quick lane is the CI Mac's.
- An escalation doesn't trigger a run. Note it in `RESUME.md` and keep going. All escalations are answered by one milestone run at the end of the build.
- Never trigger the milestone grid yourself. Ty triggers it once, on the final candidate SHA.
- Afterward, read only the verifier's verdict and the names of any failing files. Don't read raw grid logs.
- For each failure, run that one file in the container to find its cause (not again on the Mac). If the cause isn't clear after one focused look, mark it Hold with what's unknown, and move on.

## Closing a build

Every build's close moves the older build folder and its own superseded gate reports to an archive branch (house rule 16). Do it in this order, from the dev branch with a clean tree. `<version>` is the build being closed, `<previous>` the build before it; this is how v6.8.8.4 was closed.

1. **Archive first, at the tip, before trimming** (the branch holds every file as it is at that commit, at the same paths):

   ```bash
   git branch archive/build-contracts-to-v<version> <tip>
   git push -u origin archive/build-contracts-to-v<version>
   ```

2. **Trim the dev branch:**

   ```bash
   git rm -r docs/build-contract/<previous version>/
   git rm docs/build-contract/<version>/GATE_0.md docs/build-contract/<version>/GATE_A.md   # ...each superseded gate report
   ```

   Keep the last gate reports (for v6.8.8.4: `GATE_F.md`, `GATE_GH.md`).
3. **Rewrite every link** into a removed file (in `AGENTS.md`, `docs/LocAI_START_HERE.md`, `BUILD_STATE.md`, `RESUME.md`, the docs) to `https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v<version>/<path>`, with the same path as before.
4. **Check the folder:** `node scripts/check-no-artifacts.mjs` (also `npm run check:artifacts`) must pass. It limits a `docs/build-contract/<version>/` folder to 400 KB and takes no allowlist entry to fit one.
5. **What the build folder keeps (house rule 16):** its plan, its amendments and session kickoffs, its last gate reports, its `BUILD_STATE.md` and its close report `CLOSEOUT.md`. Name the archive branch in CLOSEOUT, `AGENTS.md` and BUILD_STATE.
6. Push, wait for green sandbox CI, open the one pull request to `main`, name the candidate SHA (rule 14). Nothing is pushed after that. Do not merge; do not dispatch the milestone grid.

## Mac checks

Linux CI can't build Swift helpers, launch the native apps or see notification banners. Those checks live in the probe kit's stage list (`scripts/probe/probe-list.json`), which Ty runs with one command. Receipts post to issue #101, and builders read them with `npm run probe:verify`.

## Evidence and artifacts

- Evidence never goes in git (house rule 8). Old evidence and build contracts before v6.8.6 are on the archive branch `archive/evidence-pre-v6873` (v6.8.7.3 cleanup; report in `docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md`). Earlier build folders are on the `archive/build-contracts-to-v<version>` branches, one per close (house rule 16; same paths; the list is in `docs/LocAI_CODEMAP.md`, section 8).
- **Repository hygiene check:** `npm run check:artifacts` (`scripts/check-no-artifacts.mjs`). The quick lane runs it first, and the quick-lane workflow runs it too. It checks file types and sizes on the tracked tree, never a document's wording. It fails when:
  - an image, video, audio file, archive, log, HAR, trace, packet capture, NDJSON/JSONL stream, PDF or office file is tracked anywhere except `public/`, `src/assets/` or a small fixture folder (`fixture*/` or `fixtures/` under `scripts/` or `tests/`, 256 KB per file at most);
  - a JSON file sits in a run-output folder (`receipts/`, `evidence/`, `smoke/`, `screens/`, `screenshots/`, `traces/`, `runs/`) outside a fixture folder;
  - a file under `docs/` is not a text document (`.md`, `.txt`; `.html` only inside a build folder or `docs/reference/`), or is larger than 512 KB;
  - a file sits loose in `docs/build-contract/` instead of its version folder (house rule 11);
  - a `docs/build-contract/<version>/` folder is over 400 KB in total.
- `scripts/artifact-guard-allowlist.json` names the 13 files that predate the check (the first archive's ledgers in `docs/engineering/modernization/`, the TAI Wormhole reference source). It has no folder limits: every build folder stays under 400 KB. It only shrinks; nothing is added to it to fit a folder.
- CI output goes to GitHub Actions artifacts with 14-day retention (every workflow).
- Before-and-after screenshots for UI work go in the pull request description.

## Where things live

| What | Where |
|---|---|
| Suites and release manifests | `src/utils/bench/suites.ts` |
| One or more named test files | `node scripts/run-bundled-test.mjs <file> …` |
| Runner | `scripts/run-suites.mjs` (pass reuse and impact analysis: `scripts/test-impact.mjs`) |
| Quick lane | `scripts/quick-lane.mjs`, `scripts/quick-lane-data.json`, workflow `sandbox-ci.yml` (and `lightweight-qualification.yml` on GitHub's runners) |
| The CI Mac's Python | `scripts/ci-python.mjs`, `scripts/ci-python-requirements.txt` |
| Repository hygiene check | `scripts/check-no-artifacts.mjs`, `scripts/artifact-guard-allowlist.json` |
| Test files | `tests/<suite>/` (shared helpers in `tests/support/`) |
| Repository-job rig (box or Integrate; scripted or real engine; stubbed provider fetch) | `tests/support/repositoryJobRig.ts`; real-engine wire test `tests/hub-execution/v6885-gate-a-wire.ts` |
| Disposition and tier of every test file | `docs/TEST_DISPOSITION.md` |
| Probe kit (owner Mac) | `scripts/probe/`, `docs/PROBE_KIT.md` |

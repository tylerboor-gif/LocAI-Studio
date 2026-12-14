# Testing

From v6.8.6.4 on, each test file has two independent labels in [`TEST_DISPOSITION.md`](TEST_DISPOSITION.md): its **disposition** (Keep, Rewrite, Hold, Delete), which says whether it stays, and its **execution tier**, which says when it runs. Keeping a test and running it on every build are separate decisions. The table was approved at Owner Stop A (2026-11-07) and carried out in Gate 3.

## Execution tiers

| Tier | Runs | Files | Time |
|---|---|---|---|
| **Always-on** | Every build, automatically | 25 | 11.4 s wall (v6.8.7.3) |
| **Change-impact** | Automatically, but only the tests the change selects | 397 eligible (v6.8.7.3) | Measured plans: docs 0 files, a UI page or stylesheet 5–15 files (40–85 s), `sessionProtocol.ts` 61 files (~195 s). Over 240 s escalates. |
| **Milestone** | Only in the milestone lane: before a merge, after an escalation, or on request | 35 (v6.8.7.3) | 257 s for 38 files (v6.8.6.4) |

## Quick lane (the default for builds)

Every build runs:

1. `npm run typecheck` (43 s cold)
2. `npm run build` (50 s)
3. `node scripts/preflight.mjs` (4 s)
4. `npm run probe:test` (24 s; it had crept to 84 s by v6.8.7.2)
5. Repository hygiene, `npm run check:artifacts` (under 1 s; the quick lane runs it first)
6. The 25 always-on tests (11 s)
7. The change-impact tests the change selects

The fixed part takes about 2¼ minutes (timed in the Linux container at v6.8.7.3). There are also 37 script tests (`scripts/**/*.test.mjs`, run with `node --test`). A change to one of the two widest files (`sessionProtocol.ts`, `hub.ts`) takes about 4½–5 minutes. The measured breakdown is in `TEST_DISPOSITION.md`.

The quick lane never reports PASS for what it didn't run. Two rules run **more tests** and can still pass:

- **E2:** a changed source file has no directly importing test. The lane runs that file's transitive set instead.
- **E3:** a protected module changed (dispatcher and approvals, spend and pricing, launcher boundary, GitHub, remote access, consent, egress). The lane also runs that file's transitive set of protected tests.

One rule runs **fewer**: a test that reaches a changed data file (`src/data/*.ts` or `.json`) only by naming its path as text, with no import, and whose recorded time is over 5 s, is listed as **left to the grid** and not run (v6.8.8.6 session 2). A test that imports the file always runs.

These end as **ESCALATED, milestone run required** or **UNCOVERED**, and the job fails:

- **E1:** a broad file changed: `package.json`, `package-lock.json`, the runner, `suites.ts`, the shared test harness, `tsconfig*` or `vite.config.ts`. Exception: a `suites.ts` change that only adds test paths to a regression list (`*_REGRESSIONS` or a manifest's `newRegressions`) is **REGISTERED**, not E1, and those tests run.
- **E4:** the selected tests would take longer than 240 s. Protected tests run first; the rest are deferred.
- **Deleted code:** a `src/` or `scripts/` code file was deleted.
- **UNCOVERED:** no always-on or change-impact test reaches a changed source file. A probe-kit step (`scripts/probe/probes/*.mjs`) that none reaches is noted **PROBE** instead: the probe kit runs it on Ty's Mac.

**Run it locally:**

```bash
npm run test:quick
```

This plans against `origin/main` and runs the always-on tests plus the selected change-impact tests. `npm run test:quick:plan` only prints the plan. The sandbox Mac's `sandbox-ci` plans each push against the commit before it (the pushed "before"), so it covers what that push changed; it falls back to `origin/main` on a branch's first push or a force push. Ty's Mac and pull requests plan against `origin/main`.

### Before a push (house rule 20, rewritten in v6.8.8.5 session 2)

While coding: `npx tsc -b` and only the test files being written or changed. Before a push:

```bash
npx tsc -b
node scripts/preflight.mjs
```

and the tests written or edited, each by path. The quick lane is not run in the container: sandbox CI on the VM is the lane. One code push per gate. A red run is read once and fixed from its output (no plain re-runs). For a Mac-only failure, use a focus run (below), not a full lane.

### Focus run (v6.8.8.5 session 2)

`sandbox-ci.yml` dispatched by hand with the `focus` input (test file paths, space- or comma-separated) runs typecheck and those files only. Its receipt is marked `FOCUS RUN`, its probe stage is `sandbox-focus`, and it is never a gate's green or a job's CI evidence (the Hub reads only `push` runs of the `sandbox-ci` stage).

### Before a push: the pre-push verdict (Ty's option A, v6.8.8)

On every gate of v6.8.7.5 the selection was about 1,300–1,400 s against the 240 s budget, so no builder ever had a verdict before pushing. Builders now run:

```bash
npm run test:quick -- --pre-push
```

It runs repository hygiene, the boot check (its build includes the typecheck), the 25 always-on tests and the tests that import a changed file directly, inside the 240 s budget (protected tests first). It does **not** expand E2 or E3 to transitive sets, and it does not escalate for time: those tests are listed as **left to the push**.

- **PRE-PUSH PASS** (exit 0): everything it ran passed. It names how many test files it left to the push and any E1, UNCOVERED or deleted-code entries for the milestone run. It is the pre-push verdict only, never a quick-lane PASS for the whole change.
- **FAIL** (exit 1): the boot check, hygiene or a test failed. **NOT COMPLETE** (exit 3): the boot check could not run here.

**On the push,** `sandbox-ci` runs the quick lane with `--no-budget`: the full selection, E2 and E3 included, nothing deferred for time. Its verdict covers what the pre-push run left. Builders name that CI run in the session report; Ty reads its verdict before pulling. A fault in a left-to-the-push test is therefore found minutes after the push, not before.

The selector is `scripts/quick-lane.mjs`. Its data:
- tiers and holds: `src/utils/bench/suites.ts`;
- per-file times and protected tags: `scripts/quick-lane-data.json`.

It selects a test when the test itself changed, when the change touches a file the test imports directly (including through `tests/support/` helpers), or when it touches a path the test reads by name. A test that walks a whole folder, such as `src`, is also selected, but that doesn't count as coverage of the file, so E2 can still apply. Script tests (`scripts/**/*.test.mjs`) run with `node --test` and are selected by import.

**Swift simulations:** twenty-three live-session tests compile Swift, all listed in `REQUIRES_SWIFT_TESTS` (`src/utils/bench/suites.ts`). Without `swiftc` (for example in Claude Code's Linux container) they report NOT RUN (needs macOS): neither a pass nor a fail. The ones that compile only Foundation-only Swift (the rules files, `BargeIn.swift`, `MusicLibrary.swift` without its framework) also run in a Linux container when `LOCAI_SWIFTC` points at a Linux Swift toolchain; the ones that need AppKit, Accessibility or Speech run only on the CI Mac. Any other failure in them still fails. The sandbox Mac runs them in `sandbox-ci`; a Swift change is also compiled there on push by the screen-geometry diagnostic (all eight native simulations), before a grid is started.

## Boot check (every builder, before every push)

Two launch crashes in v6.8.7.5 (`bbdd6e7c`, `cfc910c9`) passed every test and the sandbox CI and were found on Ty's Mac, because nothing opened the whole app in a browser first. `npm run test:quick -- --pre-push` runs it; on its own:

```bash
node scripts/boot-check.mjs
```

It builds the app (`--no-build` reuses `dist/`), serves the build with `vite preview`, opens it in headless Chromium and visits every top-bar space, every page in each space's side list, and every TAI area in Hub › Test Lab (62 views at v6.8.8 Gate 0, about 3 minutes with the build). It needs no Mac, no provider key and no launcher; failed network requests are expected and are not failures.

- **FAIL** (exit 1): the "Something in this view failed to render" panel appeared, the page threw an uncaught error (or the console reported one), the page stopped answering for 20 s, or TAI's areas never appeared. The failing views are named, with screenshots in the system temp folder (never in git).
- **NOT RUN** (exit 2): Playwright or Chromium is missing. Not a pass.
- It reaches only what opens without credentials: the provider spaces behind a key (Grok, GPT, Gemini …) are not visited.

## Milestone lane (on purpose only)

All Keep and Rewrite tests, plus the held tests, run uncached against one exact commit:

- Workflow **"LocAI milestone full grid (manual only, NOT release)"** (`.github/workflows/milestone-full-grid.yml`). Start it by hand with the 40-character SHA and `AUTHORIZE_FULL_GRID`.
- **Runner:** GitHub's hosted Actions budget is used up, so choose **`locai-sandbox`** (the self-hosted sandbox Mac; the VM must be on). It has Node 24, a Python with a ready-made Pillow, and Apple's Swift 6.4.2 from the Command Line Tools, which is everything the grid needs. It has no Apple Intelligence, no camera and no full Xcode. No grid test needs those: they are probe steps on Ty's Mac (see `TEST_DISPOSITION.md`, "Where tests run").
- **Before any test,** the grid compiles and runs the eight native Swift simulations. If one does not pass, the run is marked failed and the verify step lists it, but every test still runs and reports (grid modernization, 2026-11-17; before that, one failed simulation stopped the run with nothing tested).
- **When a run fails,** `node scripts/grid-diagnose.mjs --run <run id>` reads its log and names the step that failed and why, in one line, with the evidence lines. It reads logs only.
- It's required at least once per build on the candidate SHA before the merge decision, once per build, after all escalations are batched.
- Held tests (`HELD_TESTS`, issue #102) and named known failures (`KNOWN_FAILING`) are executed and reported, but they don't block while listed. Everything else must pass.
- A green milestone run is automated evidence only. Mac, device and paid-provider checks are separate; the probe kit (`docs/PROBE_KIT.md`) covers the Mac.

## Builder test budget

- Run the quick lane while you work; it's your only routine test.
- An escalation doesn't trigger a run. Note it in `RESUME.md` and keep going. All escalations are answered by one milestone run at the end of the build.
- Never trigger the milestone grid yourself. Ty triggers it once, on the final candidate SHA.
- Afterward, read only the verifier's verdict and the names of any failing files. Don't read raw grid logs.
- For each failure, re-run that one file. If the cause isn't clear after one focused look, mark it Hold with what's unknown, and move on.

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

- Evidence never goes in git (house rule 8). Old evidence and build contracts before v6.8.6 are on the archive branch `archive/evidence-pre-v6873` (v6.8.7.3 cleanup; report in `docs/build-contract/v6.8.7.3/GATE_0_CLEANUP.md`). Earlier build folders are on the `archive/build-contracts-to-v6.8.8` … `archive/build-contracts-to-v6.8.8.4` branches, one per close (house rule 16; same paths; the list is in `AGENTS.md`).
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
| Runner | `scripts/run-suites.mjs` (pass reuse and impact analysis: `scripts/test-impact.mjs`) |
| Quick lane | `scripts/quick-lane.mjs`, `scripts/quick-lane-data.json`, workflow `lightweight-qualification.yml` |
| Repository hygiene check | `scripts/check-no-artifacts.mjs`, `scripts/artifact-guard-allowlist.json` |
| Test files | `tests/<suite>/` (shared helpers in `tests/support/`) |
| Repository-job rig (box or Integrate; scripted or real engine; stubbed provider fetch) | `tests/support/repositoryJobRig.ts`; real-engine wire test `tests/hub-execution/v6885-gate-a-wire.ts` |
| Disposition and tier of every test file | `docs/TEST_DISPOSITION.md` |
| Probe kit (owner Mac) | `scripts/probe/`, `docs/PROBE_KIT.md` |

# Testing

From v6.8.6.4 on, LocAI has two test lanes. Builds use the quick lane. The milestone lane runs only when someone starts it on purpose. Which tests are Core is decided in [`TEST_DISPOSITION.md`](TEST_DISPOSITION.md) (approved at Owner Stop A, carried out in Gate 3).

## Quick lane (the default for builds)

Builds run this, and only this:

1. `npm run typecheck`
2. `npm run build`
3. The tests the change touches, plus the Core tests. Until Gate 3 encodes the Core list, "the tests the change touches" means:
   - the specific files for the changed code: `node scripts/run-suites.mjs --suite <suite> <file-filter>`, or
   - the dependency-aware selection: `node scripts/run-suites.mjs --changed-since origin/main --report`. It fails closed to every test when `package-lock.json` or `src/utils/bench/suites.ts` changes, so in that case pick the files by hand.
4. Anything the change adds its own runner for, for example `npm run probe:test` for the probe kit.

The quick lane never runs the full grid. A green quick lane proves only the checks that ran; the rest are NOT RUN, never PASS.

## Milestone lane (on purpose only)

The full Core set plus the current build's suites, run on GitHub, uncached, against one exact commit:

- Workflow **"LocAI milestone full grid (manual only, NOT release)"** (`.github/workflows/milestone-full-grid.yml`), started by hand with the 40-character SHA and the word `AUTHORIZE_FULL_GRID`.
- Held tests (see `TEST_DISPOSITION.md`) run here. They're reported, but they don't block a release while held.
- A green milestone run is automated evidence only. Mac, device and paid-provider checks are separate: the probe kit covers the Mac (`docs/PROBE_KIT.md`).

## Mac checks

Linux CI can't build Swift helpers, launch the native apps, or see notification banners. Those go in the probe kit's stage list (`scripts/probe/probe-list.json`), which Ty runs with one command. Builders read the receipt with `npm run probe:verify` instead of asking Ty for logs.

## Evidence and artifacts

- **Nothing generated goes into git:** no screenshots, run reports, or logs under `docs/` or `tests/` (house rule 8). Gate 3 adds a CI guard for this.
- **CI output goes to GitHub Actions artifacts with 14-day retention.** Older workflows still keep 30–90 days; Gate 3 brings them to 14.
- **Before-and-after screenshots for UI work** go in the pull request description, not the repository.

## Where things live

| What | Where |
|---|---|
| Suites and release manifests | `src/utils/bench/suites.ts` |
| The runner | `scripts/run-suites.mjs` (`--suite`, `--changed-since`, `--report`, `--timeout`) |
| Test files | `tests/<suite>/` (shared helpers in `tests/support/`) |
| Disposition of every test file | `docs/TEST_DISPOSITION.md` |
| Probe kit (owner Mac) | `scripts/probe/`, `docs/PROBE_KIT.md` |

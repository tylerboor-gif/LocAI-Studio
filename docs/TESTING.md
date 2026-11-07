# Testing

From v6.8.6.4 on, each test file has two independent labels in [`TEST_DISPOSITION.md`](TEST_DISPOSITION.md): its **disposition** (Keep, Rewrite, Hold, Delete), which says whether it stays, and its **execution tier**, which says when it runs. Keeping a test and running it on every build are separate decisions. (The table is waiting for Ty's approval; Gate 3 carries it out.)

## Execution tiers

| Tier | Runs | Files | Time |
|---|---|---|---|
| **Always-on** | Every build, automatically | 25 | 11.7 s wall |
| **Change-impact** | Automatically, but only the tests that directly import what the change touches | 319 eligible | Typically 0–5 files; at most 240 s before escalation |
| **Milestone** | Only in the milestone lane: before a merge, after an escalation, or on request | 38 | 257 s |

## Quick lane (the default for builds)

Every build runs:

1. `npm run typecheck` (46 s cold)
2. `npm run build` (54 s)
3. `node scripts/preflight.mjs` (5 s)
4. `npm run probe:test` (1 s)
5. The 25 always-on tests (12 s)
6. The change-impact tests the change selects

The fixed part takes about 2 minutes. A change to one of the two widest files (`sessionProtocol.ts`, `hub.ts`) takes about 4½–5 minutes. The measured breakdown is in `TEST_DISPOSITION.md`.

The quick lane never reports PASS for what it didn't run. It reports **ESCALATED, milestone run required** when:

- **E1:** a broad file changed: `package.json`, `package-lock.json`, the runner, `suites.ts`, the shared test harness, `tsconfig*` or `vite.config.ts`.
- **E2:** a changed source file has no directly importing test. The lane then runs that file's transitive set. If no test reaches the file at all, it reports **UNCOVERED**.
- **E3:** a protected module changed (dispatcher and approvals, spend and pricing, launcher boundary, GitHub, remote access, consent, egress). The lane also runs that file's transitive set of protected tests.
- **E4:** the selected tests would take longer than 240 s. Protected tests run first.

**Until Gate 3 lands the selector**, pick the change-impact tests by hand: the test files that import the changed files by name. Run them with `node scripts/run-suites.mjs --suite <suite> <file-filter>`. The runner's own `--changed-since` currently selects every test (see `TEST_DISPOSITION.md`, "Rules that keep it safe," item 6).

## Milestone lane (on purpose only)

All Keep and Rewrite tests, plus the held tests, run uncached on GitHub against one exact commit:

- Workflow **"LocAI milestone full grid (manual only, NOT release)"** (`.github/workflows/milestone-full-grid.yml`). Start it by hand with the 40-character SHA and `AUTHORIZE_FULL_GRID`.
- It's required at least once per build on the candidate SHA before the merge decision, and after any escalated quick lane.
- Held tests are reported but don't block while held.
- A green milestone run is automated evidence only. Mac, device and paid-provider checks are separate; the probe kit (`docs/PROBE_KIT.md`) covers the Mac.

## Mac checks

Linux CI can't build Swift helpers, launch the native apps or see notification banners. Those checks live in the probe kit's stage list (`scripts/probe/probe-list.json`), which Ty runs with one command. Receipts post to issue #101, and builders read them with `npm run probe:verify`.

## Evidence and artifacts

- No screenshots, run reports or logs under `docs/` or `tests/` (house rule 8). Gate 3 adds a CI guard.
- CI output goes to GitHub Actions artifacts with 14-day retention. Gate 3 brings the older workflows (30–90 days) down to 14.
- Before-and-after screenshots for UI work go in the pull request description.

## Where things live

| What | Where |
|---|---|
| Suites and release manifests | `src/utils/bench/suites.ts` |
| Runner and impact selection | `scripts/run-suites.mjs`, `scripts/test-impact.mjs` |
| Test files | `tests/<suite>/` (shared helpers in `tests/support/`) |
| Disposition and tier of every test file | `docs/TEST_DISPOSITION.md` |
| Probe kit (owner Mac) | `scripts/probe/`, `docs/PROBE_KIT.md` |

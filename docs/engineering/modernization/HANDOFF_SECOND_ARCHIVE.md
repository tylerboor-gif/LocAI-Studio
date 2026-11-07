# Handoff: second evidence archive (for a lighter model)

**Owner approval:** Ty, 2026-11-07: "Second archive: leave this grunt work for a lighter model like Sonnet or Haiku. Put instruction in the handoff for them to do this work." That approves *this* task only, as described here. It does not approve anything else.

**Goal:** move the remaining grandfathered evidence out of the checked-out tree, restore-backed, exactly the way v6.8.6.4 Gate 3 removed 251 images:
- the 226 evidence images under `docs/` and `tests/`;
- the 2,729 log files (about 9.8 MB).

Every one of them is currently listed in `scripts/artifact-guard-allowlist.json`.

**Do it on its own branch and pull request.** Never on a feature branch, and never mixed with code changes. Don't rewrite git history; don't force-push `main`.

## Steps

1. **Pick the archive base.** Use the current `main` commit that contains all the files. Record its SHA and tree (`git rev-parse <sha> <sha>^{tree}`).

2. **Create the archive release.** Copy `.github/workflows/historical-archive.yml` and `scripts/archive-baseline.py` to new names, e.g. `historical-archive-2.yml` and `archive-baseline-2.py`. Change only:
   - `BASE`, `TREE` and `TAG` (e.g. `archive-locai-v6.8.6.4-<short sha>`);
   - the hard-coded file count and byte total (compute them with `git ls-tree -r -l <sha>`).

   Run the workflow from the Actions tab. It must keep the same checks: private-repo refusal, tarball built with `git archive`, and per-file blob, mode and size verification. It also needs the download-and-restore rehearsal the first archive passed, which writes `ARCHIVE_RECEIPT`-style sha256 values.

3. **Check before deleting.** For every path you'll remove, confirm three things:
   - its blob in the current tree equals its blob at the archive base, so the archive copy is byte-identical;
   - no code, test or doc links to it (`git grep -n "<basename>"`, excluding the allowlist and `RETIREMENT.json`);
   - it's not under `tests/support/fixtures/`. Those stay.

   If a file fails any of these checks, keep it and list it in the PR.

4. **Record each removal** in `docs/engineering/modernization/RETIREMENT.json`:
   - append to `removed` with the same fields Gate 3 used: path, blob, mode, bytes, sha256, rationale;
   - update `count` and `bytes`;
   - add a `later_retirements` entry naming the new archive tag.

   `scripts/historical-evidence.mjs` (`retiredEntry`) needs this to accept a missing historical file. Gate 3 entries pointed at the first archive. If the ledger has no per-entry archive field, add one (`archive_tag`) for the new rows and teach `retiredEntry` to accept it. Keep the old rows valid.

5. **Shrink the guard allowlist.** Remove each deleted path from `scripts/artifact-guard-allowlist.json`. The file may only shrink.

6. **Run these checks** (quick lane only, never the full grid):

   ```bash
   node scripts/check-no-artifacts.mjs
   ```
   The artifact guard.

   ```bash
   node scripts/preflight.mjs
   ```
   Metadata and baseline checks.

   ```bash
   npx tsx scripts/run-suites.mjs --file tests/bench-integrity/v6843-evidence-hygiene.ts
   ```
   This proves every historical file is either present or restore-backed. If the runner flag differs, see `docs/TESTING.md`.

   ```bash
   npm run test:quick
   ```
   It will escalate if it touches broad files. Say so in the PR; don't hide it.

7. **Report in the PR** the tracked tree before and after (`git ls-tree -r -l HEAD | awk '{s+=$4} END {print s}'`) and the file counts. Link the archive release and the workflow run.

## Don'ts

- Don't delete anything that isn't byte-identical in the archive.
- Don't touch models, voices or anything outside `docs/` and `tests/` evidence.
- Don't commit images or logs again; the guard will fail you.
- Don't include model names or identifiers in commits.

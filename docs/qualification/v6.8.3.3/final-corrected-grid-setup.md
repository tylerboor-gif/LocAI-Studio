# Clean-tree qualification setup — v6.8.3.3

Use this procedure only after the owner separately authorizes the next complete grid. It preserves the release runner's integrity check; do not change the runner to ignore dirty state.

1. Create a detached worktree at the exact candidate commit. Confirm `git status --porcelain` is empty before installing dependencies or running checks. Do not put timestamp markers, logs, report directories, or other generated files inside this worktree.
2. Install from the lockfile and run the required version, typecheck, and build checks. Confirm tracked source/configuration/dependency files remain unchanged.
3. Put the start marker and runner output outside the checkout. For example:

   ```sh
   GRID_OUT=/tmp/locai-v6.8.3.3-final-grid
   date -u '+%Y-%m-%dT%H:%M:%SZ' > "${GRID_OUT}.started-at.txt"
   node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir "$GRID_OUT"
   ```

   Do not create `$GRID_OUT` beforehand; the runner creates it. Because both the start marker and report directory are under `/tmp`, they cannot make the checkout dirty before the runner captures its source identity.
4. Preserve the complete output directory and runner exit code. After the run, compare the recorded commit/tree identity and source status with the preflight record.
5. Archive receipts under `docs/qualification/v6.8.3.3/` in a separate evidence-only documentation commit after the run. The archive commit is not the qualified product-source commit. Keep the full-grid worktree at the tested source revision and do not rerun to incorporate the receipts.

The prior attempt on `b480ec1` was marked dirty because a start-time file was placed in the checkout's report directory before runner startup. Its failure evidence remains preserved in `final-corrected-grid/`; do not modify or replace those receipts. The attempt also had four assertion failures, so this setup guidance does not authorize another grid.

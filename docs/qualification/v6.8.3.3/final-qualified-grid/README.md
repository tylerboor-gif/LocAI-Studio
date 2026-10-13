# v6.8.3.3 clean, uncached qualification — historical evidence archive

**OWNER ACCEPTED · QUALIFICATION PASS · INTEGRATED DEVELOPMENT BASELINE · NOT RELEASED.**

Qualified commit: `94815e9994ea1eb04b2b29730e02a56bacd049e9`, from `fix/v6.8.3.3-final-qualification-corrections`. The original detached checkout was clean before and after the run. The owner authorized this single complete grid after the four corrective regressions passed. This archive copies the original accessible `/tmp` artifacts; no qualification was repeated or evidence reconstructed during archival.

## Recorded results

| Check | Result |
|---|---|
| `npm run check:version` | PASS; 6.8.3.3 |
| `npm run typecheck` | PASS |
| `npm run build` | PASS; existing large-chunk and dynamic-import advisories |
| Four affected files, exact committed source, clean checkout | 4 executed / 4 passed; no reuse, skips, failures, unknowns or unrun files |
| One full uncached grid | **216 executed / 216 passed / 0 reused / 0 skipped / 0 failed / 0 unknown / 0 not run**, 17 suites, exit 0 |

Command: `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/locai-v6.8.3.3-final-grid-94815e9`.

The original run timestamps remain unchanged in `summary.json`: `2026-10-12T23:10:59.597Z` through `2026-10-12T23:16:27.397Z`. Its runner fingerprint is `c72ebf28ca11abd88b128243db48b0248aeda6e55e97f5a38e745a8187b8ac36`; `dirty` is `false`, `complete` is `true`, and `unqualified` is empty. The formerly nondeterministic HX-502 file passed in this execution. No provider-live qualification is claimed. Paid provider spend was **$0**.

## Preservation and identity

`summary.json`, `results.ndjson`, `timing.json`, `done.json`, all 216 per-file logs, the runner console, external start marker, precheck/install logs, and both exact-source targeted reports are copied byte for byte. `archive-manifest.json` records each original path, archived path, byte count and SHA-256. Log paths inside the original receipts intentionally still refer to `/tmp`; matching archived logs are under `logs/`. `source-identity.json` records the qualified Git tree and a mode/blob/path fingerprint for every tracked file except release documentation (`docs/**`, `BUILD_STATE.md`, `RESUME.md`). That scope includes all application code, tests, scripts, configuration, dependency declarations and lockfile.

The earlier 216/212/4 failed grid at `b480ec1`, the corrective targeted receipts, visual approvals, Tesseract verification exceptions, Global Ledger outcome and financial records remain intact. This documentation archive changes no qualified application, test, configuration or dependency file.

## Integration preflight — 2026-10-12

Authenticated Git confirms default/stable branch `v6.8.3.2` at `fd2564625ba3a11f3251a206ee701732067812c7`. Current PR merge-reference parents match the approved stack:

| PR | Base commit | Head commit | Corresponding branches |
|---|---|---|---|
| #34 | `fd2564625ba3a11f3251a206ee701732067812c7` | `f5379c0393c79fcb5cc8131d27927ef516c01f4c` | `v6.8.3.2` ← `claude/busy-cannon-pyaddj` |
| #40 | `f5379c0393c79fcb5cc8131d27927ef516c01f4c` | `40d23a22798aadb1662644e4fe6cdea892d01570` | `claude/busy-cannon-pyaddj` ← `fix/v6.8.3.3-corrective-closure` |
| #42 | `40d23a22798aadb1662644e4fe6cdea892d01570` | `33d3697055ecb02605f8bdf3f3fa6a63ac0cff86` | `fix/v6.8.3.3-corrective-closure` ← `fix/v6.8.3.3-final-visual-reissue` |

The corrected commit descends from the #42 head. All three base commits are ancestors of their respective heads. GitHub GraphQL and REST API reads return `Forbidden`, so API PR states, review requirements and descriptions remain unverified. The owner authorizes normal authenticated Git integration, with server-enforced branch protections respected. At this archive checkpoint no branch integration has yet occurred; no integrated baseline SHA or official RELEASE is claimed. v6.8.3.4 must wait for successful integration and source-equivalence verification.

## Completed integration checkpoint

The archive was pushed at `7901539e1d4568de2cac35395a61d5291073385f`, then incorporated into #42's branch with a normal fast-forward push. Three explicit merge commits preserved all history and were accepted by GitHub's normal receive-pack endpoint:

| Operation | Commit |
|---|---|
| #42 lineage into #40's branch | `bcfe3e2b0284598a33d6210a35ffd0557cb1651c` |
| #40 lineage into #34's branch | `465226c30d49d9151b880cf382cff0fe188b85c0` |
| #34 lineage into the existing stable branch | `5a1721d96a07d296f77b129b83313ee56d5c8dff` |

The default/stable branch remains `v6.8.3.2` and contains the qualified, owner-accepted **v6.8.3.3** product source. All three merge trees equal archive commit `7901539`'s tree (`6e353536aeb3ea2c99f9be260d9c7ee7159fda45`). Every tracked file outside `docs/**`, `BUILD_STATE.md`, and `RESUME.md` matches `94815e9` exactly by Git mode, blob and path. The old baseline remains the stable integration commit's first parent. Original archive hashes have been reverified. No application, test, script, dependency, configuration, financial or persistence change was introduced. No full grid was repeated and paid provider spend remains $0.

Git verifies that each PR head is an ancestor of its expected base and all three `refs/pull/*/merge` references are absent after integration. This establishes completed source integration. Exact API/UI `MERGED` states and description updates cannot be independently read or written while GitHub API access returns Forbidden; those remain a metadata/access limitation, not a product-source equivalence claim. No issue closure, release tag or official RELEASE declaration occurred. Machine-readable source and integration references are in `integration.json`. Subsequent closeout commits change documentation only.

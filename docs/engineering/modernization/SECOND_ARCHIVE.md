# Second evidence archive — immutable preservation verified; all candidates retained

Source: `d2617ea173ab37d87b3af753548f812468c856d0`, tree `d88af8e69bb196f8584393aa1536218376e27def`; verified live main before creating `chore/second-evidence-archive-v6864`. No main writes. PR #103's merged owner-accepted development baseline remains NOT FULLY QUALIFIED / NOT RELEASED. Its original failed qualification and exception attribution to `4134d9a` remain unchanged. No v6.8.6.5 implementation.

## Durable private archive and preservation gate

[Archive release 438026084](https://github.com/tylerboor-gif/LocAI-Studio/releases/tag/archive-locai-v6.8.6.4-d2617ea1), tag `archive-locai-v6.8.6.4-d2617ea1`, resolves directly to the exact source above. GitHub independently reports **draft:false, immutable:true**. Published as a historical prerelease, not latest; this is not a product release. The private-repository refusal and `git archive` construction follow the first archive; its scripts, receipts and release remain unchanged.

The integration first received HTTP 403 on the repository immutability setting (Administration read required). The owner then explicitly confirmed enabling release immutability. Only after that confirmation did the branch's archive workflow publish the prepared draft. No repository/organization setting was changed by this worker. GitHub's release-level `immutable:true` and exact tag identity, not checksums or tag stability alone, establish the preservation guarantee. The first archive still reports `immutable:false` and is not relabeled. No account-independent backup or separately verified tag-ruleset claim is made. GitHub immutability protects this release's assets and associated tag; it does not make the entire repository/account undeletable.

[Fresh post-publication GitHub-hosted rehearsal 42446532484](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42446532484), assessed source `cac7e488b367a8728222558456371f8fab459cb5`, independently downloaded both release assets, checked both digests, restored the full path set, and verified every restored byte size, Git blob, executable mode and SHA-256: **7,673 files / 127,180,663 logical bytes, PASS**. [Published receipt](SECOND_ARCHIVE_PUBLISHED_RECEIPT.json) records `immutable:true`, `draft:false`, `removal_authorized:true`, and the exact tag commit. This is a real release download, not a local-only tarball or expiring workflow artifact.

| Asset | Durable download | SHA-256 |
|---|---|---|
| `locai-source-v6.8.6.4-d2617ea1.tar.gz` | [archive](https://github.com/tylerboor-gif/LocAI-Studio/releases/download/archive-locai-v6.8.6.4-d2617ea1/locai-source-v6.8.6.4-d2617ea1.tar.gz) | `8a8805fc19e677885c338d1200e76bf7c20cbba552c9f6516a8b222eaeb2a3bf` |
| `locai-source-v6.8.6.4-d2617ea1.manifest.json` | [manifest](https://github.com/tylerboor-gif/LocAI-Studio/releases/download/archive-locai-v6.8.6.4-d2617ea1/locai-source-v6.8.6.4-d2617ea1.manifest.json) | `2959ec6e878da681e8648479dbcfe5af9479715e4f089fbdb5a384c2cea67d4f` |

Manifest: per-file original path, source commit, Git blob, mode, byte size and SHA-256. Asset IDs 722850545 / 722850549; GitHub API digests independently agree. Compressed archive 38,765,417 bytes; manifest 2,800,791 bytes. The restore validates the entire tree, including every candidate, rather than only a sample.

Historical draft receipts are preserved separately: [42446136678](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42446136678), [SECOND_ARCHIVE_RECEIPT.json](SECOND_ARCHIVE_RECEIPT.json), still `draft:true`, `immutable:false`, `removal_authorized:false`. Its receipt asset was uploaded before publication and is now protected too. The first rehearsal [42445974886](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42445974886) uploaded assets but failed at draft tag lookup. The collection-based lookup correction reused those assets without replacing/deleting them. No prior result was overwritten.

## Per-candidate disposition: no eligible removal

[Plan](SECOND_ARCHIVE_PLAN.json) and `RETIREMENT.json` → `second_archive_assessment.retained` list exact paths and retention reasons. All 2,955 live candidates were checked against the source for exact blob, byte size, executable mode and SHA-256. No candidate is under `tests/support/fixtures/`.

| Kind | Original files | Original bytes | Removed files / bytes | Retained files / bytes |
|---|---:|---:|---:|---:|
| Images | 226 | 15,564,808 | 0 / 0 | 226 / 15,564,808 |
| Logs | 2,729 | 9,794,283 | 0 / 0 | 2,729 / 9,794,283 |
| Total | 2,955 | 25,359,091 | 0 / 0 | 2,955 / 25,359,091 |

Literal basename search of the pinned tracked tree, excluding only guard allowlist and retirement ledger, found references for **2,838 paths**. Each retention row records an example source/line. The remaining **117** have directory/glob/referenced-data dependencies or ambiguity; their rows record those sources. Examples include historical handoffs naming complete evidence directories, current Bench run-directory enumeration, and retained scripts' visual-output directories. The owner explicitly required keeping referenced, required or ambiguous candidates; archive availability does not waive that requirement. No approximate count was forced. Historical reports were not rewritten to remove dependencies.

The scope scan is conservative lexical analysis, not a runtime trace. Archive constructors and first-archive planners read pinned Git, not the candidate live payload; hygiene replay already validates missing copies through its resolver. No new exceptions to application/test behavior were introduced. Per-path reasons live in the ledger, which is excluded from future dependency searches, avoiding self-created basename dependencies in a new report.

No retirement occurred: original `removed`, `consolidated`, `count`, `bytes`, `later_retirements`, recovery identity and first-archive receipts are unchanged. The new ledger assessment records **0 removed / 2,955 retained**, not new approved missing files. The guard allowlist remains exactly unchanged. No per-entry resolver extension is necessary with no second-archive retirements; the existing resolver remains fail-closed, and no resolver-specific adversarial check is needed without a resolver change.

Active tracked source started at **7,673 files / 127,180,663 bytes**. All original files remain; final totals in the PR include preparation and per-path review documentation overhead. There is **no active-tree reduction** and no claim of Git history shrinking. Immutable preservation and full restore are complete; the requested footprint reduction cannot proceed under the current no-dependency removal rule. Owner review must decide whether any future separately scoped migration of those references is desired.

## Focused qualification

Safe preparation checks before publication passed: artifact guard; metadata preflight; complete uncached historical-evidence hygiene file (one selected, both assertion groups PASS, zero reused/skipped/failed/unknown/NOT RUN); existing quick lane, 27 files PASS, no escalation. These remain preliminary observations and are not relabeled as final retirement evidence.

Final checks after immutable publication and per-path assessment:

- Artifact guard: exit 0, 6,554 tracked docs/tests files, 2,955 grandfathered paths.
- Preflight: exit 0, `PREFLIGHT_METADATA_PASS`, 389 registered tests. Existing 465 unresolved bindings / 3 dynamic expressions remain disclosed; native/grid NOT RUN.
- Complete hygiene command: `node scripts/run-suites.mjs --suite bench-integrity v6843-evidence-hygiene.ts --no-cache --report-dir /tmp/locai-second-archive-final-hygiene`. Exit 0, complete=true, exactly 1 file PASS; both assertion groups passed, zero reuse/skips/failures/unknown/NOT RUN. Compile 19 ms, run 40,902 ms. The log and summary stay in cloud `/tmp`, not Git.
- Existing `npm run test:quick`: executed once after the final assessment, exit 0, **27 files PASS** (25 always-on + `tai-persona-registry.tsx` / `v6862-verification.ts`); no deferred files, no escalation codes. Log `/tmp/locai-second-archive-final-quick.log`. No app-root selection and no additional build/typecheck sweep.

The final checks ran against `cac7e488b367a8728222558456371f8fab459cb5` plus the staged assessment/documentation changes. Only this result paragraph was recorded afterward; final commit/tree identities are in the PR. Focused PASS does not imply full product qualification. No app-root rerun, full grid, owner-Mac command, provider call, model/voice operation, merge or product release. Application behavior and original historical qualification files remain unchanged.

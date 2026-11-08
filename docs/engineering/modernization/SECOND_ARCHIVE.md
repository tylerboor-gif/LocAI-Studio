# Second evidence archive — immutable preservation verified; two bounded retirements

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

## Bounded actual-use review and disposition

The initial automated ancestor-token screen was too broad and missed five overlapping basename content matches. It is superseded by this bounded review, not treated as proof of application input dependency. The explicit literal-basename rule is unchanged. Match text was inspected independently of grep filename prefixes and own-file self references.

| Review of the 117 initial directory-scope paths | Count | Disposition |
|---|---:|---|
| Additional overlapping literal content matches | 5 | Retain under the exact basename rule |
| Specific historical evidence collection citations | 102 | Retain as doc references; not application input proof |
| Unresolved association with historical receipts | 8 | Retain as ambiguous; no input dependency claimed |
| Demonstrated unreferenced console outputs | 2 | Retire, 522 bytes total |

Output-only producers overlap 14 retained paths. They are not input readers. Current Bench directory enumeration reads newly created JSON manifests; it does not read the four historical command logs. Those four remain in the unresolved historical-receipt group because the historical record cites command receipts collectively. Generic version-folder mentions, source-comparison scopes and glob text in old lint output were rejected as sufficient residency evidence.

Representative actual source uses (line numbers at archive baseline):

- `docs/build-contract/v6.8.5.4/HANDOFF.md:60`: “Raw per-file logs, commands, timings, summaries, exit receipts and build log: [gate-g/evidence](gate-g/evidence/).” This is an explicit historical collection citation, not product input enumeration.
- `docs/build-contract/v6.8.5.4/reissue/HANDOFF-REISSUE-II-91b67ac.md:88`: “Exploratory failures are preserved under [exploratory/](evidence/visual-ii/exploratory/).” Retained as historical failure evidence.
- `scripts/qualification/fixtures/v6863-final-browser-check.cjs:11`: `await p.screenshot({path:...})` writes generated captures; it does not read old images. The associated retained historical before/after PNG collection remains referenced by `corrective/README.md:68`.
- `scripts/dev-local.mjs:1069`: new run entries are filtered with `n.endsWith('.json') && !before.has(n)` before reading the manifest. Historical `.log` files are not inputs. `src/App.tsx:105` likewise imports only `runs/*.json`.
- `docs/qualification/v6.8.4/gate-f/receipts/protected-source-comparison.json:20`: the version-folder token belongs to a Git comparison between old pinned commits. It is not a live file-read requirement.

Literal content controls, not filename-prefix matches:

- `docs/build-contract/v6.8.6.1/screens/index.json:157`: `"file": "minutes-card-dark-1440.png"`.
- `docs/build-contract/v6.8.5.4/reissue/HANDOFF-REISSUE-I-c8dc830.md:33`: `[log](evidence/candidate/frozen-manifest.log)` contains the literal shorter basename `manifest.log`; both shorter-name candidates remain, even though the link targets another file.
- The same source at line 32 contains `[log](evidence/candidate/frozen-mounted.log)`; both shorter `mounted.log` candidates remain. This correction does not relax substring/basename search.

Only two paths were removed: the R1.1 browser console JSON output duplicating retained linked `flows.json`, and its empty final timer console output. Both have no literal basename reference and no input use. The failed timer console remains: `r1.1/README.md:46` explicitly preserves the original bundle-resolution error. The removed payloads remain byte-for-byte in the immutable archive; exact paths/blob/mode/bytes/SHA-256 and archive identity are appended to `RETIREMENT.json`.

| Kind | Original files / bytes | Removed files / bytes | Retained files / bytes |
|---|---:|---:|---:|
| Images | 226 / 15,564,808 | 0 / 0 | 226 / 15,564,808 |
| Logs | 2,729 / 9,794,283 | 2 / 522 | 2,727 / 9,793,761 |
| Total | 2,955 / 25,359,091 | 2 / 522 | 2,953 / 25,358,569 |

All candidate bytes/blob/mode/SHA-256 were checked against the pinned source; no candidate is a fixture. Exact retained paths/reasons are in `RETIREMENT.json → second_archive_assessment.retained`: 2,843 literal matches, 102 historical collection citations, eight ambiguous receipt associations. Original retirement rows and first-archive receipts remain unchanged. Totals and `later_retirements` add only the two actual removals. The guard allowlist shrinks by precisely those two paths.

The resolver now selects the second receipt only for entries naming its archive tag. It requires matching registry/entry/receipt source, tree, archive/manifest digests, file count, published immutable state and exact tag commit, and rechecks individual original bytes/blob/mode/SHA-256 from the pinned Git tree. Original rows retain their first-archive authority. Missing or wrong archive/source/digest/blob fails closed.

The requested bulk footprint reduction is still blocked by references and ambiguity for 2,953 targets. No approximate count was forced and no historical report was rewritten to manufacture eligibility. Final active tracked counts/bytes and commit/tree are in the PR; no Git-history reduction is claimed.

## Focused qualification

Safe preparation checks before publication passed: artifact guard; metadata preflight; complete uncached historical-evidence hygiene file (one selected, both assertion groups PASS, zero reused/skipped/failed/unknown/NOT RUN); existing quick lane, 27 files PASS, no escalation. These remain preliminary observations and are not relabeled as final retirement evidence.

Final checks after immutable publication and per-path assessment:

- Artifact guard: exit 0, 6,554 tracked docs/tests files, 2,955 grandfathered paths.
- Preflight: exit 0, `PREFLIGHT_METADATA_PASS`, 389 registered tests. Existing 465 unresolved bindings / 3 dynamic expressions remain disclosed; native/grid NOT RUN.
- Complete hygiene command: `node scripts/run-suites.mjs --suite bench-integrity v6843-evidence-hygiene.ts --no-cache --report-dir /tmp/locai-second-archive-final-hygiene`. Exit 0, complete=true, exactly 1 file PASS; both assertion groups passed, zero reuse/skips/failures/unknown/NOT RUN. Compile 19 ms, run 40,902 ms. The log and summary stay in cloud `/tmp`, not Git.
- Existing `npm run test:quick`: executed once after the final assessment, exit 0, **27 files PASS** (25 always-on + `tai-persona-registry.tsx` / `v6862-verification.ts`); no deferred files, no escalation codes. Log `/tmp/locai-second-archive-final-quick.log`. No app-root selection and no additional build/typecheck sweep.

The final checks ran against `cac7e488b367a8728222558456371f8fab459cb5` plus the staged assessment/documentation changes. Only this result paragraph was recorded afterward; final commit/tree identities are in the PR. Focused PASS does not imply full product qualification. No app-root rerun, full grid, owner-Mac command, provider call, model/voice operation, merge or product release. Application behavior and original historical qualification files remain unchanged.

## Parent-review follow-up checks

No suites were run for the read-only classification review. After the two demonstrated safe retirements, only the required focused verification and a minimal resolver-specific adversarial check were run. Results are recorded in the PR; the earlier preparation observations above retain their original scope. The resolver negative test initially used a default parameter that supplied a receipt instead of omitting it; its setup was corrected, then both tests passed. The first artifact-guard invocation still saw the not-yet-staged deletions; final verification uses the staged tracked set. No protected assertion was relaxed.

The first retirement-stage complete hygiene run and quick lane failed only the unchanged `working historical evidence clean` assertion: `git status` reported the two staged deletions. The resolver tests (2/2) and the other 30 quick-lane files passed; all 11 legacy modernization controls passed. No archive/blob mismatch was reported. The bounded change is committed before a clean-tree focused hygiene rerun; no assertion or shared runner change is made. Final follow-up outcome is recorded in the PR.

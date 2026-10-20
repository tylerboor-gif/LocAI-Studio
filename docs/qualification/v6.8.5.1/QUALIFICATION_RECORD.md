# LocAI v6.8.5.1 — independent qualification record and original-evidence locator

**Record type:** Git-tracked secondary qualification receipt reconstructed from the independent Cloud-Luna owner-delivered closeout and the preserved GitHub #1 closure. **The original report, 302 per-file logs, 17 suite reports and binary evidence archives are NOT attached to this commit.** This file is not a substitute for their bytes or a claim of having independently executed the grid.

**Authority/status:** Independently qualified **development baseline**, owner accepted with documented Mac-native exceptions. **Not** an official packaged desktop release. No new source/tests were run or changed when this index was committed.

## Exact source and promotion identity

| Item | Value |
| --- | --- |
| Repository | `tylerboor-gif/LocAI-Studio` |
| Product version | `6.8.5.1` |
| Independently qualified Git commit | `369e2685ccb26a1496aad0306d8410f8ff8d94cd` |
| Frozen product source before docs closeout | `d5bb8803d86953ac4b2d50d59f66793643d4e0a8` |
| Prior main | `0a557f3108c9a535645a1ad70fd67cb7c952b0c9` (qualified v6.8.5) |
| Promoted main | `369e2685ccb26a1496aad0306d8410f8ff8d94cd` (fast-forward, no rewrite) |
| Git tree | `c40ae95f029a280cf055a893fbb1f35538d008d8` |
| Non-documentation source fingerprint (1,227 entries) | `f218444ba33fbdf908189fa326a125e809d262522b0323b581de847cad140bd3` |
| Original implementation/reissue source branch | `codex/v6.8.5.1-owner-smoke-reissue` |
| GitHub closure authority | [Backlog issue #1, qualifier closeout](https://github.com/tylerboor-gif/LocAI-Studio/issues/1#issuecomment-6280945677) |

## Independent qualification result (Luna's report, 2026-10-20 UTC)

- **17/17** release-blocking suites completed and passed.
- **302/302** executable test files executed and passed.
- **0** failed, skipped, reused, unknown, or unrun.
- Qualification was described as **full and uncached** (no passing result reused).
- Product version, version consistency, typecheck, production build, native ONNX binding preflight, claim parser, manifest integrity, and 11 new manifest regression files all **PASS**.
- **No paid or live provider calls** by the qualifier.
- The qualifier performed no code, test, manifest, dependency, or lockfile changes to make the grid pass.

### The truthful `dirty:true` caveat

Every original suite receipt recorded `dirty:true` because native ONNX binding initialization created an untracked file under the isolated qualification checkout:

- Relative file: `:memory:.ses`
- Full path from qualification: `/tmp/locai-v6851-final-qual/:memory:.ses`
- Length: **51 bytes**
- SHA-256: `81b6dd672b9f27b392bdbeb45e171f33e56a34e4139964bca64bde2cdf779658`
- Generated at `2026-10-20T00:18:50.274Z`.
- Reported content: timestamp and generated telemetry identifier, not application/test inputs.
- Corroborating warning: native telemetry device ID persistence failed and an in-memory identifier was used.

Luna's bounded source/test audit found no test reference to this file; discovery/integrity scans enumerated `tests/`, and the ambient test used its own explicitly scoped temporary store. Luna concluded the artifact did not affect test inputs or outcomes, **but it legitimately changed cleanliness/tree-hash metadata**. Original `dirty:true` receipts were **not modified or rewritten**; the untracked file was removed after evidence was preserved and the final source checkout was clean. This is **not represented as a clean-tree execution**.

## Original evidence inventory — bytes NOT YET STORED IN GIT

The original qualification artifacts were produced in Luna's separate cloud execution environment. Names and SHA-256 digests below come from Luna's owner-delivered closeout and [GitHub #1](https://github.com/tylerboor-gif/LocAI-Studio/issues/1#issuecomment-6280945677). **A checksum is a locator/verification target, not a copy of a file.**

| Original artifact | Reported SHA-256 | Local/Git availability |
| --- | --- | --- |
| `LocAI-v6.8.5.1-independent-qualification-final.tar.gz` (17 suite reports, 302 per-file logs, two preserved blocked reports) | `f61ea770725280fa8d7cc338f32cbe04bc1452358a018ac9639a3cbd49b8dc42` | **NOT in this Git commit** |
| `LocAI-v6.8.5.1-independent-qualification-final/qualification-report.md` | Not separately specified | **NOT in this Git commit** |
| `LocAI-v6.8.5.1-independent-qualification.Ya0EQE.tar.gz` (earlier BLOCKED attempt) | `4a124fef30134274f11a7de0642df8a78f14442d260567dc2d181718d2a35af9` | **NOT in this Git commit** |
| `LocAI-v6.8.5.1-independent-qualification-recovery-1.tar.gz` (earlier BLOCKED attempt) | `a6cd133666514aff3e8332e07b17ffa08bfb2b01d5d0620057063f6e6c11f28d` | **NOT in this Git commit** |

**Original raw-evidence transfer remains outstanding.** Obtain the files from the Luna cloud output, verify SHA-256 before any upload, confirm archive sizes and any private content, then add them via an explicitly approved storage path (normal repository if appropriate or Git LFS/external immutable storage if large). Do not fabricate per-file log contents or mark this task complete solely because a text index exists.

## Owner Mac acceptance versus deterministic results

**Owner-observed, not reproduced by Luna's cloud grid:**
- Local Qwen camera image understanding of an owner-approved still.
- Local Qwen display screenshot interpretation (visual description, **not** proven CSS/layout root-cause diagnosis).
- Qwen with Apple voice responding in the observed vision turns.
- Roundtable JSON transcript export/download.
- Stable Universal Composer geometry while typing.
- Legible TAI Tuning Diagnostics UI.
- Full-size Event Horizon retained during Look; favorable screen-scan visuals.

**Open/deferred (neither PASS nor FAIL):**
- Full ambient wake/unaddressed speech/music/consent expiry-disarm lifecycle.
- Logic Pro and TAI simultaneous recording/audio coexistence.
- Always On/background presence.
- Automated Qwen memory recall (manual owner-observed recall succeeded).
- Some warm M10 measurements.
- First-attempt barge-in reliability (natural interruptions worked across local modes but not consistently first try).

Deferred v6.8.5.2 planning includes revised camera iris, natural vision invocation, conversation-linked bounded **local-only** image retention, model settings/personality, conversational barge-in, and mini/full void composer. [#69 is planning only](https://github.com/tylerboor-gif/LocAI-Studio/issues/69); no build authorization here.

## Refs and integrity policy

- [Qualification/promotion closeout, issue #1](https://github.com/tylerboor-gif/LocAI-Studio/issues/1#issuecomment-6280945677) — source for the detailed qualification report and dirty-receipt reconciliation in this index.
- [Owner acceptance / .1-to-.2 planning disposition, issue #69](https://github.com/tylerboor-gif/LocAI-Studio/issues/69#issuecomment-6280021526).
- [Native vision owner evidence, issue #59](https://github.com/tylerboor-gif/LocAI-Studio/issues/59#issuecomment-6279890816).
- [Frozen qualifying source commit](https://github.com/tylerboor-gif/LocAI-Studio/commit/369e2685ccb26a1496aad0306d8410f8ff8d94cd).

This evidence-index commit is intentionally on a **separate Git branch**, so qualified `main` and its exact tested Git SHA remain unchanged. The index commit itself was **not requalified** and makes no software-release claim.

# Repository modernization — owner review candidate

Main and parallel v6.8.6.1 remain untouched. [Draft PR #80](https://github.com/tylerboor-gif/LocAI-Studio/pull/80); stop before merge. Current modernization has not run the full release grid and is not RELEASED.

| Gate | Recoverable checkpoint and evidence |
| --- | --- |
| A baseline | f284c680c6313239831d02cfe6e893ace5664272; [PASS 41145053682](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41145053682) |
| B safeguards | 3bffa3e5ee9efe7b8a46ab56ee047bdf1466b567; [PASS 41145777260](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41145777260); first failed preflight retained in GATE_B.md |
| C authority | 7340efc36bfdb4d8e366c4880ff61b4ea3302900; [PASS 41146051701](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146051701) |
| D preservation | fcb87526032b6ab3de0cb4a3c5c608e45ecb93ef; [download/restore PASS 41146283048](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146283048), all original 10,516 files / 669,242,214 bytes |
| E historical mechanisms | f5aae486807ed6dd555499e9e98513c925deb38a; [PASS 41146829128](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146829128), original claims and 344 blockers retained |
| D exact retirement | [reference plan PASS 41147814630](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41147814630); removal verified by successor focused checks below |

Read [AUTHORITY.md](AUTHORITY.md), [current qualification pointer](../../qualification/current.json), [history/recovery index](HISTORY_INDEX.md), [exact retirement ledger](RETIREMENT.json), [restore receipt](ARCHIVE_RECEIPT.json) and per-gate notes. The existing canonical owner decision register remains authoritative for standing intent. The original v6.8.6 344/344 PASS is scoped to e4627cc, integrated at 9b9152c; it is not qualification of modernization.

This branch retires 3,267 generated historical working-tree copies (463,678,319 original bytes) and compacts three cumulative handoffs after verified preservation. The net tree count/bytes are reported from GitHub after the final commit; ledger bytes are gross originals, not net savings. Necessary referenced payloads, plans/contracts, current evidence, failed reports, source and every release test remain. No unique owner safety decision is retired. Inherited unresolved claim bindings remain explicit review obligations.

Recovery and archive limitations are in HISTORY_INDEX.md. Release assets are separate private GitHub payloads; immutability is false and tag protection is unverified. They are not an account-independent external backup. Git history and the pinned archive branch remain. No owner-Mac access, local clone, paid calls, force pushes or history rewrite occurred.

## Final bounded verification and remaining gates

Tested source: `9c7b06c7554d7c65142a35a60c2d9d145be53046`. [Hosted run 41149938699](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41149938699) passed 11 adversarial checks and 13 fresh focused TypeScript files, plus metadata/authority/retirement integrity; it is the final machinery/retirement verification; the final handoff-only successor runs baseline, authority and retirement-integrity checks without repeating unrelated tests. Results and archived raw reports are recorded in GATE_D.md. This tested tree contains 7,272 files / 208,414,531 logical bytes; the final PR records the final handoff tree's exact totals. Git history storage is not reduced.

Qualification reuse now requires the original commit/run, working-tree identity and exact test SHA-256; malformed/unattributable records refuse reuse. Full runtime/native reuse remains disabled. No original failure was converted into PASS. The 8060283 bench campaign remains 17 PASS / 2 FAIL; the correction and exact-source replay are separate observations. No whole test is retired, and all production blobs remain unchanged.

Read-only integration check: parallel v6.8.6.1 advanced to `be29da7d0d03c1dd9de70f084f803c15e463bec9` (25 commits / 208 changed paths). Three overlaps now exist: BUILD_STATE.md, RESUME.md and docs/LocAI_START_HERE.md. At integration, carry its new Scribe/Voice handoff and pending owner obligations into the concise current handoff and version-scoped contracts; do not restore accumulated historical instructions or overwrite its new status with this branch's v6.8.6 baseline. Reconcile new manifest/version/test discovery and native drivers, then run their affected checks. Neither branch was merged or rebased here. Recheck both heads before merge.

Pending: owner PR approval; merge-time product integration; semantic review of 500 inherited unresolved claim bindings/three dynamic expressions; separate release qualification, owner-device/macOS 27 SDK and provider-live acceptance when applicable. A passing focused workflow does not discharge these. Archive immutability/tag protection remains unavailable or unverified as recorded; arrange account-independent disaster recovery separately if required. No measured full-grid speedup is claimed. Early refusal, bounded focused selection and reduced checkout payload are implemented; end-to-end runtime savings require observation.

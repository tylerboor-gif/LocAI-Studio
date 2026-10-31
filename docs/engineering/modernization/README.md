# Repository modernization — owner review candidate

Main and parallel v6.8.6.1 remain untouched. [Draft PR #80](https://github.com/tylerboor-gif/LocAI-Studio/pull/80); stop before merge. Current modernization has not run the full release grid and is not RELEASED.

| Gate | Recoverable checkpoint and evidence |
| --- | --- |
| A baseline | f284c680c6313239831d02cfe6e893ace5664272; [PASS 41145053682](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41145053682) |
| B safeguards | 3bffa3e5ee9efe7b8a46ab56ee047bdf1466b567; [PASS 41145777260](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41145777260); first failed preflight retained in GATE_B.md |
| C authority | 7340efc36bfdb4d8e366c4880ff61b4ea3302900; [PASS 41146051701](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146051701) |
| D preservation | fcb87526032b6ab3de0cb4a3c5c608e45ecb93ef; [download/restore PASS 41146283048](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146283048), all original 10,516 files / 669,242,214 bytes |
| E historical mechanisms | f5aae486807ed6dd555499e9e98513c925deb38a; [PASS 41146829128](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146829128), original claims and 344 blockers retained |
| D exact retirement | [reference plan PASS 41147814630](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41147814630); this removal checkpoint still requires its own affected checks |

Read [AUTHORITY.md](AUTHORITY.md), [current qualification pointer](../../qualification/current.json), [history/recovery index](HISTORY_INDEX.md), [exact retirement ledger](RETIREMENT.json), [restore receipt](ARCHIVE_RECEIPT.json) and per-gate notes. The existing canonical owner decision register remains authoritative for standing intent. The original v6.8.6 344/344 PASS is scoped to e4627cc, integrated at 9b9152c; it is not qualification of modernization.

This branch retires 3,267 generated historical working-tree copies (463,678,319 original bytes) and compacts three cumulative handoffs after verified preservation. The net tree count/bytes are reported from GitHub after the final commit; ledger bytes are gross originals, not net savings. Necessary referenced payloads, plans/contracts, current evidence, failed reports, source and every release test remain. No unique owner safety decision is retired. Inherited unresolved claim bindings remain explicit review obligations.

Recovery and archive limitations are in HISTORY_INDEX.md. Release assets are separate private GitHub payloads; immutability is false and tag protection is unverified. They are not an account-independent external backup. Git history and the pinned archive branch remain. No owner-Mac access, local clone, paid calls, force pushes or history rewrite occurred.

# Gate D preservation rehearsal

Prerequisites passed: Gate A at f284c680 (run 41145053682), Gate B at 3bffa3e5 (run 41145777260), Gate C at 7340efc3 (run 41146051701). Historical v6.8.6 344/344 qualification remains separate from these focused observations.

This checkpoint adds an isolated GitHub-hosted preservation job; it removes nothing. It creates a private, evidence-only prerelease asset at tag archive-locai-v6.8.6-9b9152cf targeting the exact pre-cleanup source, explicitly not Latest and not a product release. The full source tar and per-entry path/blob/mode/bytes/SHA-256 manifest are separately stored release assets. The job then downloads them through GitHub CLI, restores into a fresh hosted directory and compares every entry against the original Git blobs.

The write token is confined to the archive job; no dependency install, project build, provider call or product test executes with it. Checkout credentials are not persisted. Main and parallel branches are not written. Raw archive data stays outside the tracked working tree.

Release assets are a separately retrievable payload within GitHub, not an account-independent external backup. Branch/tag protection or release immutability must be reported from actual evidence, never assumed. The script records those limits. A failure to create/download/restore this archive blocks historical removal. Existing mutable refs alone do not discharge this prerequisite.

After successful preservation, a narrowly scoped removal ledger still requires reference/dependency analysis and migrated historical live-tree tests. No file, test, contract or owner decision is approved for retirement by this rehearsal alone. All 344 blockers and important historical reports remain unchanged.

## Verified prerequisites

[Run 41146283048](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146283048) passed complete source upload/download/restore at fcb87526032b6ab3de0cb4a3c5c608e45ecb93ef: 10,516 original files / 669,242,214 bytes. ARCHIVE_RECEIPT.json records exact asset IDs and SHA-256. Release immutability is false; tag protection is unverified. No account-independent external copy is claimed.

[Gate E run 41146829128](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146829128) passed at f5aae486807ed6dd555499e9e98513c925deb38a: lifecycle/retirement controls, original handoff and evidence-hygiene regressions and current wallet behavior. All 344 blockers and original claims remain.

This checkpoint traces references for older generated logs, images and bundles only. Current v6.8.6 evidence, runtime run JSON, source paths/directories/globs and referenced JSON/Markdown closure are protected. No removals happen yet. Important owner decisions, plans, summaries and contracts are not classified obsolete merely by age.

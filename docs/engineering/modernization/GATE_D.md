# Gate D preservation rehearsal

Prerequisites passed: Gate A at f284c680 (run 41145053682), Gate B at 3bffa3e5 (run 41145777260), Gate C at 7340efc3 (run 41146051701). Historical v6.8.6 344/344 qualification remains separate from these focused observations.

This checkpoint adds an isolated GitHub-hosted preservation job; it removes nothing. It creates a private, evidence-only prerelease asset at tag archive-locai-v6.8.6-9b9152cf targeting the exact pre-cleanup source, explicitly not Latest and not a product release. The full source tar and per-entry path/blob/mode/bytes/SHA-256 manifest are separately stored release assets. The job then downloads them through GitHub CLI, restores into a fresh hosted directory and compares every entry against the original Git blobs.

The write token is confined to the archive job; no dependency install, project build, provider call or product test executes with it. Checkout credentials are not persisted. Main and parallel branches are not written. Raw archive data stays outside the tracked working tree.

Release assets are a separately retrievable payload within GitHub, not an account-independent external backup. Branch/tag protection or release immutability must be reported from actual evidence, never assumed. The script records those limits. A failure to create/download/restore this archive blocks historical removal. Existing mutable refs alone do not discharge this prerequisite.

After successful preservation, a narrowly scoped removal ledger still requires reference/dependency analysis and migrated historical live-tree tests. No file, test, contract or owner decision is approved for retirement by this rehearsal alone. All 344 blockers and important historical reports remain unchanged.

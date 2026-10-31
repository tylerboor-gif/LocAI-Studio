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

## Exact retirement checkpoint

Reference plan [run 41147814630](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41147814630), source 9067463aa9b636429a7c9d8395738ce2caff2f9a, traced 2,031 code/data/document files. It identified 3,267 generated historical copies (463,678,319 bytes) without retained-reference requirements; 2,762 candidate payloads remain protected. Reviewed broad prefixes were source-egress exclusions, publication-denial classifiers, temporary hostile fixtures or dated run inventories; the six code classifications are pinned to unchanged source blobs. They are not interpreted as permission to weaken those guards.

RETIREMENT.json is the exact path/blob/mode/bytes/SHA-256 ledger for current-copy removal and three root handoff consolidations. Original private archive assets and Git history remain intact. No test file, current claim, product source, active contract, current v6.8.6 evidence or runtime run JSON is removed. Important owner observations and failed runs remain recoverable byte-for-byte. Main is not changed by this branch.

The initial conservative plan selected zero files because it treated provenance/denial/navigation prefixes as live-residency requirements. That plan remains in the evidence assets. An optimized planner quoting failure is preserved at run 41147461301; syntax validation now precedes scans. These are planning observations, not product qualification or waived failures.

Acceptance for this retirement checkpoint is pending hosted verification: exact original hashes, current authority, all 19 bench-integrity files including packaging/historical contracts, NOT RUN corrective, current wallet behavior, two egress/checkpoint guard files and complete-source contained compatibility. No full release grid is launched. If a substantive unexpected regression appears, retain this checkpoint and evidence for review rather than silently changing financial/authority semantics.

## Compaction acceptance findings retained

[Run 41148288285](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41148288285), source 8060283628ff18a6cccbe0631804eb46771a5f1c: 19 bench files executed, 17 PASS, two FAIL, zero reused/unknown/not run within that campaign. Packaging and the migrated historical guards passed. Later workflow steps were not executed because the campaign failed; they are not claimed as passes.

The two failures are owner-plan-authority and v6821-claim-traceability. Inspection found current handoff owner status was insufficiently explicit, and two further historical text-residency/cross-version assumptions. The successor makes current OWNER ACCEPTANCE PENDING explicit, retains old acceptance/212-pass-4-fail observations at pinned original source, and binds v6.8.2.1's incomplete 34-claim disposition to its own original handoff. Its parser, all original claim/status checks, and current no-release/no-unearned-qualification safeguards remain. No product/financial/permission code changes.

A replay at exact source 8060283 requires those two intended metadata failures, not missing-file exceptions. Original console logs and new focused raw reports are copied into private evidence assets. The successor runs only the affected bench files and previously not-run scopes; the original 17 observations remain original-source evidence, not a fabricated fresh 19/19 run.

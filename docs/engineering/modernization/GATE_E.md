# Gate E — historical mechanisms, no protection retirement

Preservation prerequisite passed at fcb87526032b6ab3de0cb4a3c5c608e45ecb93ef in [run 41146283048](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41146283048). ARCHIVE_RECEIPT.json records complete download/restore verification; assets are private, non-Latest evidence only. They are not assumed immutable or protected; an account-independent external copy is not claimed.

This stage migrates historical mechanisms before Gate D removal. No test file, claim, meaningful safety assertion or historical path is removed in this checkpoint.

| Old mechanism | Replacement and preserved protection |
| --- | --- |
| Root handoffs must append entire R1/R2 snapshots forever | Replay exact original suffixes at pinned pre-cleanup source; validate current lifecycle separately. No original snapshot is erased. |
| Historical R1 durableBudget corrected-byte hash freezes today's file | Verify that exact corrected hash in pinned historical source. Current wallet read-only hydration behavior remains in its existing storage-integrity regression and is run explicitly. Product financial bytes stay unchanged. |
| Two duplicated lifecycle validators perform filesystem I/O inside negative assertions | One pure validator with typed refusal codes; a complete positive control and exact negatives cover missing summary, wrong counts/source, dirty input, ambiguous lifecycle and release misstatement. |
| Every old qualification blob must live in current tree | Every original blob must match the pinned baseline and exist in Git; retained copies still hash to their originals; missing copies additionally need exact path/blob/SHA-256 membership in the restore-backed retirement ledger. Batch Git operations preserve coverage while avoiding one subprocess per historical file. |

Claims and all 344 release blockers remain. Original failed reports and the 344/344 baseline observation stay unchanged and separately scoped. Inherited unknown claim bindings are not declared obsolete. Source/permission/spending/Governor/privacy/recovery/execution authority is not relaxed. Native inputs are unchanged, so hosted CI reports them separately rather than re-running unchanged scripted simulations after this history-only migration. The release runner still requires native preflight before a full release run.

This checkpoint's verification is pending. A later Gate D removal must name its exact entries and pass affected checks; this change does not authorize arbitrary missing evidence.

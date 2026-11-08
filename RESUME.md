# v6.8.6.4 Foundations — resume pointer

**MERGED OWNER-ACCEPTED DEVELOPMENT BASELINE · NOT RELEASED · NOT FULLY QUALIFIED.** PR [#103](https://github.com/tylerboor-gif/LocAI-Studio/pull/103) merged at `d2617ea173ab37d87b3af753548f812468c856d0`, tree `d88af8e69bb196f8584393aa1536218376e27def`. The owner's exception names `4134d9aebdbad122a7eb110262b24e383f52931a` and [milestone 42428121738](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42428121738): 389 executed, 386 PASS, 3 FAIL, zero skips/reuse/NOT RUN. Preserve that failed verdict and its scope.

The later `55569ee` correction has a complete focused app-root PASS, not full qualification. No new grid or Mac run is authorized by this archive task.

## Current work: second evidence archive

Dedicated branch `chore/second-evidence-archive-v6864`, based on the merged main above. [Second archive status and preservation gate](docs/engineering/modernization/SECOND_ARCHIVE.md). The owner enabled release immutability; the historical archive is published with `immutable:true`, and fresh full download/restore passed. Bounded review retired two unreferenced console outputs (522 bytes); all 226 images and 2,727 other logs remain due to literal references, specific historical collection citations or unresolved receipt associations. Per-path retention reasons are in the retirement ledger. Owner review is next; v6.8.6.5 has not begun.

## Open exceptions

- [Foundations-c receipt](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6714690603), attributed to `4134d9a`: VALID, 10 PASS / 2 FAIL. Echo `LISTENING_ROUTE_NOT_USED` (not shipped); #88 banner `OWNER_NO_BANNER`.
- Held: #102's two vision tests; `v6863-voice` and `v6863-corrective-startup` await later voice cleanup. Historical failures remain.
- **Mail:** quoted Mail makes the whole conversation local-only (cloud blocked). [Containment scope and limits](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md#mail-containment-astra-r64-04); turn-level work remains for v6.8.6.5, local-only summaries for v6.8.6.6. Reader VERIFY context remains: iCloud `account type`, Gmail server name, INBOX order; no new Mac check is authorized here.
- **Voice licences:** owner manifest flag `voiceLicensesVerified` remains an owner action; [recorded licences and limits](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md#owner-answers-to-questions-for-ty). Pocket binary benchmark NOT RUN (`BINARY_NOT_INSTALLED`); Python package remains the runtime.
- **Later cleanup:** Qwen modules/voice holds and Laya source removal remain separate work; [close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md), [gate reports](docs/build-contract/v6.8.6.4/GATE_REPORTS.md). Pre-existing macOS screen-geometry compile exception and #87 remain.
- Prior quick-lane E1/E4/UNCOVERED escalation is historical; no new full qualification is claimed. Archive checks are recorded separately.

Authorities: [house rules](docs/HOUSE_RULES.md), [testing](docs/TESTING.md), [gate reports](docs/build-contract/v6.8.6.4/GATE_REPORTS.md), [close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md). Historical gate and qualification reports are unchanged.

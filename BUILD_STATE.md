# LocAI v6.8.3.3 — build state

**Latest checkpoint: OWNER ACCEPTED · clean qualification PASS · CANDIDATE / BLOCKED on integration · NOT RELEASED.** Exact qualified source `94815e9994ea1eb04b2b29730e02a56bacd049e9` passed the separately authorized single uncached grid: **216 executed / 216 passed / 0 failed / 0 skipped / 0 reused / 0 unknown / 0 not run**. Version, typecheck and production build passed. Original external receipts have been recovered and archived without rerunning qualification in [final-qualified-grid](docs/qualification/v6.8.3.3/final-qualified-grid/README.md). This archive changes release documentation only. The PR stack and stable baseline are not yet integrated at this checkpoint; v6.8.3.4 has not begun.

## Historical corrective checkpoint (superseded by the qualification above)

**OWNER ACCEPTED · CANDIDATE / BLOCKED · NOT RELEASED.** The owner has accepted v6.8.3.3, including the final mini TAI and Gallery Test Lab Radial preview with future-work notes. The final corrected-source qualification attempt is incomplete as a release gate: 216 files executed, 212 passed, 4 failed, 0 reused/skipped/unknown/not-run. No PR stack integration or release designation occurred.

Frozen authority: `docs/build-contract/LocAI_v6.8.3.3_GITHUB_NATIVE_DEBT_CLOSURE_GOVERNOR_RESET_RADIAL_PREVIEW_SOURCE_AUDITED_BUILD_PLAN_2026-10-12.md` (SHA-256 `5daa2cc347ae74ed89d0df8aa18c372487aa2309b20823a0f70d8348e43bc829`). Input baseline: `v6.8.3.2` at `fd2564625ba3a11f3251a206ee701732067812c7`.

The exact product-source candidate is `b480ec1c96a3ef895edaaf75c203a42dde0bde08` (commit tree `c0bda9c811bed3dd495f12c696a1f24213461a02`). Its corrected-source run is documented in [the qualification manifest](docs/qualification/v6.8.3.3/final-corrected-grid/qualification-manifest.md) with full suite receipts and logs. The historical 216/216 report remains tied only to `23d2d4cdb7f9a70a0e1d082b0335be0019e0017e`; it is not evidence for `b480ec1`.

At qualification preflight the unintegrated PR stack was: #34 head `f5379c0393c79fcb5cc8131d27927ef516c01f4c` targeting `v6.8.3.2` (`fd2564625ba3a11f3251a206ee701732067812c7`); #40 head `40d23a22798aadb1662644e4fe6cdea892d01570` targeting the #34 head; #42 product-source head `b480ec1c96a3ef895edaaf75c203a42dde0bde08` targeting the #40 head. GitHub API reads returned `Forbidden`; exact branch and pull merge refs were verified over Git. No integration merge was attempted because the qualification gate failed.

The required prechecks passed: `check:version`, `typecheck`, and `build`. The one uncached full grid completed with four assertion failures: two mounted UI failures (`app-root.tsx`, `mission-control-composition.tsx`) and two stale owner-smoke-pending assertions (`owner-plan-authority.ts`, `v6821-claim-traceability.ts`). The runner marked its workspace dirty because an untracked start-time file was placed inside the requested report directory before launch; the exact product commit remained unchanged. This run cannot be represented as a clean-tree qualification.

Owner decisions preserved: Tesseract accepted with its documented verification exceptions and approximately `$0.31` settlement; Global Ledger outcome accepted; Gallery #19 and mini TAI #36 visually accepted. Future work remains open, including Mission Control viewport and inspector review, Gallery production-promotion follow-up, mini TAI visual research, optional local model removal, and other issue-register items. No GitHub issue was closed.

No paid provider call, owner-Mac command, financial-authority change, persistence redesign, Gallery production promotion, or TAI image-drop implementation was made. Canonical pricing and the existing model-census artifact are unchanged.

## Targeted qualification corrections

Follow-up branch `fix/v6.8.3.3-final-qualification-corrections` addresses the four failures recorded above. The four affected files now pass uncached targeted execution; `check:version`, typecheck, and build also pass. See [the corrective checkpoint and receipts](docs/qualification/v6.8.3.3/final-qualification-corrections/README.md). The full grid has not been repeated, so the candidate remains **OWNER ACCEPTED / CANDIDATE / BLOCKED** until a separately authorized clean-tree qualification.

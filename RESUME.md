# v6.8.7 — Owner-requested engineering checkpoint

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT QUALIFIED.**
Development baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`.
Owner requested a budget stop on November 11. Preserve and resume the pushed
branch tip of `claude/v6.8.7-sol-hands`; do not branch from main.
Draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).

## Verified evidence

- b5603736 afm-native-context: VERIFIED / VALID, 5 PASS / 0 FAIL / 0 NOT RUN,
  issue #101 comment 6781268091. Native component accounting works in that scope;
  retained-history and image accounting remain unknown. Do not request another copy.
- SDK bindings on 3b38d7b1: VERIFIED, 2 PASS / 0 FAIL / 1 NOT RUN.
- a6db668e native inspection and 123384b0 supervised native fixture tranche:
  hosted SDK26 native compilation, probe fixtures and Desk browser CI passed.
  123384b0 quick CI executed tests passed; exit 3 E1/E4/UNCOVERED is not PASS.
- Original Checkpoint A c7ce3fd0 failure (9/2/1) remains historical. Corrective
  70497bf6 (9/0/1) and c03ee7a8 workspace (13/0/2) accept only their tested scope.

## Implemented / awaiting qualification

Selected-window AX/OCR, bounded SDK27 AFM image interpretation, separate native
execution consent/leases, five dummy AX steps, shared TAI/Mini status and Activity
recovery are implemented. Native execution allows only the local Chrome fixture;
no coordinate fallback, unrestricted browsing or live transactions.

This checkpoint also includes working-mode guidance independent of communication
style, SDK27 dynamic-profile adapters, bounded local task projections with source
privacy, owner requirement revision, and Calendar/Mail trip preparation saved in
the existing task store. These newest changes are in-progress engineering, not
owner-Mac acceptance. New `hands-b` / `hands-native` probe stages consolidate
profile, AFM/Qwen quality, native inspection/execution/Stop and contention checks.

## Resume next

1. Verify remote tip, PR #107 and the checkpoint CI; fix focused failures first.
2. Review the newest native profile/supervision adapters on SDK27. In particular,
   supervision deliberately refuses execution until owner input has been observed;
   prove the event monitor works in the Senses agent before relaxing any guard.
3. Finish expanded working-mode/trip-form light/dark/narrow browser QA and review
   the consolidated probe's timing, recovery and owner instructions. Earlier native
   panel browser checks passed; those are not proof of the newest expanded forms.
4. Run the owner-only exact-source `hands-b` probe when a reviewed checkpoint is
   ready. Extended conversation/pauses, actual Calendar/Mail source correctness,
   SDK27 profiles/images, AX actions/takeover and hardware contention remain NOT RUN.
5. Reconcile evidence and grid readiness; stop before the final full grid and
   administrative closeout. Gate 8 remains DEFERRED / NOT RUN.

No full grid, paid provider calls, model/voice replacement, merge, release or live
purchase was performed. PR description publication remains blocked by an earlier
automatic approval rejection; do not bypass it with a different publishing tool.

Details: [engineering decisions](docs/build-contract/v6.8.7/ENGINEERING_DECISIONS.md),
[active plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md).

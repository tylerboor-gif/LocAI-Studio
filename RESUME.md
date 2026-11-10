# v6.8.7 — Owner corrective R2

**QUALIFICATION IN PROGRESS / NOT RELEASED.** Development branch
`claude/v6.8.7-sol-hands`; draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
The merged development baseline on main remains `d6603f984cf3991a61c6c18b35b6b515eb170ab7`; historical grid
411 executed / 404 PASS / 7 FAIL is unchanged.

The c7ce3fd0 owner hands-a receipt is VERIFIED / VALID: 9 PASS / 2 FAIL /
1 NOT RUN. Ordinary-motion rejection, middle Stop, handoffs and uncertain
recovery failed. Original receipt and passing evidence remain intact.

R2 adds all eight gesture cards, tighter swipe intent, curl-aware middle Stop
with priority/feedback, and slow inward Collapse. Parking simulation now lives
under TAI Activity → Actions → Parking simulation, preserving the existing board.
Start Simulation and an in-app guide replace raw inspection controls. Actual
Activity receipts cover simulated work, uncertainty/reconciliation, outages and
one-time recovery of earlier browser-only attempts. Live Middle/Stop acceptance
still requires a new Mac observation.

Later owner-observed toolchain discovery PASS: CLT 27.2 selected (full Xcode not
assumed), Swift 6.4.2, SDK 27.2, macOS 27.2.1. Native helper compile and AFM/Vision
runtime remain separately gated; SDK/compiler cache invalidation already exists.
Revisit affected native checks only. No full grid, real booking, merge or release.

Next: reconcile exact-tip CI, then pull this branch with GitHub Desktop, restart
LocAI and use `npm run probe -- --stage hands-corrective --sha <FULL_PUSHED_TIP>`.
This focused stage omits unchanged permission/model-availability checks; hands-a
and all original receipts remain intact. The app guides simulations; the probe
records observations and previews any minimal-facts post for owner approval. Verify its receipt before an acceptance
question. Checkpoint A is not accepted; AFM image/profile, native AX/executor and
model/contention work remain pending.

Details: [R2 correction](docs/build-contract/v6.8.7/CORRECTIVE_R2.md),
[verified owner receipt/toolchain](docs/build-contract/v6.8.7/OWNER_REVIEW_2026-11-10.md).

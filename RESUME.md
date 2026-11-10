# v6.8.7 — Gate 0 and Desk Lab gesture slice

**QUALIFICATION IN PROGRESS / NOT RELEASED.** Development baseline: merged
`d6603f984cf3991a61c6c18b35b6b515eb170ab7`; historical grid 411 executed /
404 PASS / 7 FAIL remains unchanged. This is not Owner Checkpoint A.

- Branch: `claude/v6.8.7-sol-hands`; draft [PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).
- Original product slice: `11bd50fb2738582ff583b15506f5db9b1bdabe82`; current tip also includes natural thumb-on-folded-pointer Stop recognition (11 gesture/lifecycle cases rechecked PASS); manifest registration: `b54892f347980583e73cbc79054a644746f71502`. Use the branch tip for owner probes, not a detached commit.
- Implemented: left/right one-hand swipes (local guide), square/sphere widening (camera view 2×, screen-capped), held middle finger (camera Stop); pointer cannot Stop. Per-run arming, release/cooldown and confidence/freshness guards.
- Focused tests: five new gesture and six inherited Desk Lab cases pass; five non-held inherited failures recovered. Two held vision tests remain FAIL and block dependent Hands work.
- Owner target: `parkrdu.com`. Read-only inspection blocked by cloud domain policy (CONNECT 403). Dedicated browser/profile remains open; no real account or payment touched.
- Gate 0 macOS 27.2/SDK, AFM APIs, native permissions and live performance/gesture/voice measurements remain NOT RUN. Gates 1–5 and 7–9 pending; Gate 6 live acceptance pending.

Local typecheck/build/guards, five recovered files, 11 gesture/lifecycle cases and 43 selected quick files pass. Browser light/dark/narrow checks pass. Final cumulative CI may escalate for manifest/script coverage; no full grid dispatched. Details: [execution report](docs/build-contract/v6.8.7/EXECUTION_REPORT.md).

Next: reconcile final-tip CI, then owner capability receipts.
Pull this branch with GitHub Desktop, restart LocAI, and run `npm run probe -- --stage os-check --sha <branch-tip>` and optionally `npm run probe -- --stage desk-gestures --sha <branch-tip>`.
The probe previews minimal facts and asks before any issue #101 post. A receipt
is not an acceptance decision. `hands-a`/`hands-b` still must be built before their
named checkpoints; `desk-gestures` does not replace them. Ty alone dispatches the
milestone grid; no merge, release or financial action authorized here.

Details: [Gate 0](docs/build-contract/v6.8.7/GATE_0.md),
[debt and capability matrix](docs/build-contract/v6.8.7/INHERITED_DEBT.md),
[gestures](docs/build-contract/v6.8.7/DESK_GESTURES.md),
[prior handoff](docs/build-contract/v6.8.7/INHERITED_RESUME.md).

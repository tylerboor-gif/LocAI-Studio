> Superseded by [CORRECTIVE_R2.md](CORRECTIVE_R2.md): simulation now lives in TAI Activity → Actions → Parking simulation, with Start Simulation, an in-app guide, actual Activity receipts and ten fixture files. Earlier Desk Lab location, raw inspection workflow and nine-file counts below describe the prior candidate. Current toolchain evidence is in OWNER_REVIEW_2026-11-10.md.

# Hands rehearsal and checkpoint preparation

This is a bounded local fake site, exposed in Test Lab → Desk Lab. It has search,
results, options, login/CAPTCHA handoff, payment proposal and confirmation pages,
plus fake email checks. All trip/vehicle/prices are visibly dummy data. No native
executor or network transport is bound; nothing can reach parkrdu.com or charge.
The real site could not be inspected because cloud network policy refused it;
this is a generic parking flow, not verified parity with the RDU site.

`HandsPilot` stores task/revision/constraints/proposal/outcome in the existing
strict IndexedDB store. It uses existing durable action records for intents and
immutable attempt outcomes. No second action log was added. The fake site's
independent booking state also persists locally so a lost confirmation can be
read after a restart without repeating the submission.

Observations bind task revision, window, page, timestamp and control tags.
Reinspection, owner takeover, Stop, requirement or price changes invalidate
approval. Only an exact, current payment proposal can be approved. The fake-only
observation budget is provisionally 30 seconds, checked before and after queued
work. One in-page lease prevents competing rehearsal tasks. This is not a native
or cross-process lease implementation. Page/email prose cannot revise the goal
or authorize an action. Tags from an older snapshot cannot execute.

An intent is saved before the fake action. A timeout, Stop during execution or
unconfirmed result stays uncertain and blocks retry. Later read-only inspection
may match the fake site's confirmation and exact terms; it preserves the
original uncertain action receipt. Correct-account email with the exact booking
reference can match; missing/wrong/disconnected email cannot erase a confirmed
page or cause another booking. Restart restores paused/uncertain/confirmed
truthfully and never resumes queued work.

Seven production host cases and the streamed browser workflow cover those
safeguards. Nine `hands-fixtures` files include the gesture lifecycle, existing
dispatcher/action-record tests, direct-look recovery and both repaired vision
retention canaries. Fixture children have hard 45-second bounds; failures and
timeouts fail the probe. Probe unit cases cover failures, timeouts, partial/no
owner answers, privacy metrics and native gaps.

## Runnable stage, not checkpoint acceptance

`hands-a` is registered and fixture-tested. It runs source identity, launcher,
OS/build/permission/model checks, design lint, nine protected fixture files,
native-readiness gaps, gestures and eight owner-observed fake-booking checks.
The existing preview/explicit-post approval flow remains intact. The builder
posts no owner receipt. Missing native/model gates produce
`NOT RUN / NATIVE_MODEL_GATES_PENDING` even if every fake-site check passes.

**Checkpoint A is not ready for acceptance.** AFM image input and native dynamic
profiles, scoped AX/OCR observations, native bounded execution, real-model
comparisons/context/image limits, conversational Hands planning and actual Mac
voice/vision/gesture contention are not implemented or verified by this slice.
Gate 0 still needs an owner macOS 27.2/SDK/permissions receipt and browser/profile
selection. Gates 1/3/4/5 therefore remain incomplete; Gate 7 deterministic work
has progressed, but its full exit contract has not passed. The fake UI is an
executable rehearsal of host safeguards, not a simulated claim that TAI completed
those native/model gates. `hands-b` and all real-site work remain pending.

Pull the development branch with GitHub Desktop and restart LocAI. At the frozen
pushed tip, run `npm run probe -- --stage hands-a --sha <FULL_TIP>`. The receipt
precedes any request to accept Checkpoint A. Builder verification of a real Mac
receipt and completion of the listed gates are still required. No full grid,
real booking, merge or release has been authorized or performed.

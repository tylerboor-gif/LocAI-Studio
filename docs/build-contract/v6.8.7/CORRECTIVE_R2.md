# v6.8.7 owner corrective R2

The c7ce3fd0 owner receipt remains VERIFIED / VALID: 9 PASS, 2 FAIL, 1 NOT RUN.
Its failed gesture checks were ordinary-motion rejection and middle-finger Stop;
its failed simulation checks were handoffs and uncertain recovery. Passing Mac
evidence stays bound to that source. New fixtures do not overwrite owner FAIL.
See [owner review and later toolchain facts](OWNER_REVIEW_2026-11-10.md).

| Owner request | Implemented correction |
| --- | --- |
| Every gesture has a card | Eight shared Readout cards: pinch, pointer, open palm, middle finger, both swipes, Expand, Collapse. Motion cards show progress and accepted state; guide completes five actual action gestures. |
| Fine-tune swipes | Palm-scaled stroke, minimum speed, horizontal/straight trajectory, stable scale and path efficiency reduce ordinary reaching. No stationary prelude; replay/freshness guards preserved. |
| Improve middle, distinguish pointer | Curl and palm-axis geometry allow a folded tip above its knuckle. Required pointer/middle confidence remains 50%; point, two raised fingers and forward pinch still refuse Stop. Live card explains the blocking finger. Stop takes priority over a preceding gesture cooldown. Actual Mac recognition remains unproven. |
| Opposite of Expand | Deliberate slow inward two-hand Collapse closes only the enlarged preview. It requires an expanded target; fast claps and two-hand translation refuse. Reversing a paired motion does not require lowering hands. |
| Move rehearsal intelligently | TAI Activity's existing Conversations / Actions & inspector board geometry is preserved. Actions now has History and Parking simulation tabs with keyboard navigation. Desk Lab contains no rehearsal. |
| Record fake activity | Uses the actual Activity HTTP/SQLite store, canonical act- IDs and existing durable pending journal. Start, steps, pause, attempt, outcome, later check and email checks are visibly simulated. No cost receipt or verified memory is fabricated. |
| Guide within the UI | Start Simulation → find parking → choose lot → options/handoffs → exact review → approve and simulate → check outcome/email. No Inspect fake page button. New simulations reset their page and dummy terms. Paused/restarted tasks resume explicitly from their saved place. |

## Host safeguards and recovery

The old UI exposed internal page inspection and could leave a new simulation on
the previous page. Secure pages now produce an explicit handoff before any
proposal, and the guided host transitions require owner continuation. Lost
confirmation is a selectable scenario with one simulated effect, durable
uncertainty, and a read-only Check booking outcome action after restart.

Approval refreshes the fake page on the owner's explicit approval click, then
compares against the exact displayed terms. The existing 30-second observation
budget is unchanged. A changed price or requirement invalidates approval; Stop
is checked across awaited work. Malformed/oversized terms and invalid dates or
timezones cannot yield a usable observation. Even a failed inspection invalidates
old approval and observations. No real browser/OS executor is bound.

Activity intent is durable before a simulated effect. A write outage preserves
local pending receipts and shows it; recording/recovery never repeats the fake
effect. Later reconciliation gets a separate linked receipt, preserving the
original uncertain action record. Receipt inspection shows exact approved trip,
vehicle/options, total/fees, material terms, approval digest, task/attempt and
confirmation. Older browser-only attempts are backfilled once from their actual
records without inventing missing terms. The migration marker stays in the
existing task context; owner-deleted historical receipts do not reappear.

## Qualification

Behavior fixtures cover the actual Activity HTTP handler and SQLite store,
guided handoffs, fresh exact approval after a long review, pause/revision, lost
confirmation and restart, pending-record recovery, and one-time legacy migration.
They retain all prior permission, lease, stale-target, Stop, duplicate and image
retention checks. The new mounted file is registered in the development manifest
and hands-a's deterministic list (10 files). Owner probes ask for observations;
the app itself guides the simulation.

Browser qualification streams five actions and checks all eight gesture cards,
then enters TAI Activity and completes guided handoffs, revised pricing, receipt
inspection, email, lost confirmation, restart and reconciliation in light/dark
and narrow layouts. Images/receipts belong in CI artifacts, never git. Local dirty
runs are diagnostic; exact pushed-tip CI remains the source-bound evidence.

The first R2 browser CI on `9a7d9fd3` timed out awaiting the first synthetic
swipe. That failed run did not capture the gesture readout, so its precise timing
cause is unproven. Inspection found insufficient sampling margin: the six-position
0.20-wide stroke yields only 0.16 travel if the first position is missed, below
this fixture hand's approximately 0.166 palm-scaled threshold. The script now
crosses 0.27, preserving product thresholds, and captures failure diagnostics.
The failed run is retained, not promoted to passing evidence. On `47b75412`,
final browser CI passes all four scenarios. Gesture, host and Activity recording
logic are unchanged after `9a7d9fd3`. Narrow booking details stack labels/values;
the browser waits for pane/Mini scroll reflow before a second simulation.

A later repeat on `2be22eb6` timed out on the first swipe in the dark scenario,
with the camera on and zero accepted actions. The fixture also lacked a startup
barrier: Start arms immediately, before the async consent/native stream delivers
its first landmarks. It now starts with a neutral fist, waits for that actual
frame to reach the production pose cards, then begins the stroke. The fake server
adds a 500 ms connection delay to exercise this boundary. Product thresholds and
freshness remain unchanged; the failed run remains preserved.

The owner handoff uses `hands-corrective`: checkout/launcher, toolchain discovery,
SDK/compiler-affected native build/check, design, the 10 deterministic files,
native/model readiness and the two owner-observation probes. It omits unchanged
permission and Apple-model-availability checks. The original `hands-a` stage is
unchanged, and all previous source-bound receipts remain verifiable. No broader
native qualification or full grid is requested for the toolchain update.

## Updated toolchain scope

Owner-observed discovery: standalone CLT 27.2 selected, Swift 6.4.2, SDK 27.2,
macOS 27.2.1, default arm64-apple-macosx27.2.0 target. Full Xcode is not assumed.
The native build already invalidates its bundle stamp for SDK/compiler changes.
The focused macOS-27 readiness fixture passes; this is build-logic proof, not a
new Swift compile or runtime receipt. The helper deployment minimum stays 26.0.
No Swift source changed in this corrective; SDK-27 feature flags remain off.
None of the prior hands-a failures was a compiler/SDK failure. Only affected
native build/check and targeted API/runtime checks need revisiting on the updated
owner toolchain. No full qualification grid was run or dispatched.

This advances deterministic Gates 2/4/5/6/7 and Gate 0 evidence. Checkpoint A is
not accepted. Native AFM image/profile integration, scoped AX observations and
execution, model comparison and live contention still require implementation and
proof; installing SDK 27.2 does not complete them. No hands-b or live booking.

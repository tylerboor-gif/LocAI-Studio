# v6.8.7 scoped execution — Gate 0 and independent Desk Lab gestures

This is an in-progress development PR, not the completed Hands build or Owner
Checkpoint A. Baseline: `d6603f984cf3991a61c6c18b35b6b515eb170ab7`, tree
`7368769ce67a764c39fb079c35871103b9cdb733`. Branch:
`claude/v6.8.7-sol-hands`; [draft PR #107](https://github.com/tylerboor-gif/LocAI-Studio/pull/107).

## Implemented and pushed

- `66d85c7f`: execution authority and actual push proof; startup quick CI PASS.
- `14cde6dd`: swipes, expand, middle-finger Stop and source-bound `desk-gestures` probe.
- `11bd50fb`: five inherited failures recovered and explicit square L-corner support.
- `b54892f3`: v6.8.7 development test manifest; inherited manifests retained.
- `c2bc2191`: bounded browser workflow and source-bound artifact receipt.

## Verification actually run

| Check | Result / scope |
| --- | --- |
| `npm ci --ignore-scripts --no-audit --no-fund --cache /workspace/.npm-cache` | PASS; Node 24.19.0 / npm 11.9.0 |
| `npm run typecheck`, `npm run build` | PASS locally; native compilation explicitly NOT RUN on Linux |
| Metadata preflight / design lint / artifact guard / current authority | PASS; 412 executable files registered; historical evidence unchanged |
| New gesture test | 5 behavior cases PASS, including mounted navigation, expand and real run-abort call through synthetic transport |
| Existing Desk Lab lifecycle test | 6 cases PASS; comparison measures from first frame and has a bounded startup wait |
| Five inherited non-held files | Focused reruns PASS; exact causes in INHERITED_DEBT.md |
| Two held vision files | Reproduced FAIL; retained as blockers for dependent vision/Hands evidence |
| Probe kit | 37 fixtures PASS in the local quick run; owner absence, partial answers and failures cannot pass the new stage |
| Local quick run | 43 selected files PASS. Selection began before development-manifest registration; not a PASS claim for the final cumulative branch delta. Final CI must classify its E1/UNCOVERED result honestly. |
| Actual Chromium app | Baseline light; updated light/dark at 1440 px; dark at 900 px all PASS. Keyboard Previous/Next works; narrow layout one column; no Desk Lab overflow or browser page errors. Camera off and synthetic launcher only. |

Browser receipts/screenshots remain in ignored `.locai/desk-visual/` locally and
in the `Desk Lab browser visuals (NOT Mac acceptance)` workflow's 14-day
artifacts. The PR links the workflow; no images or raw logs were committed.
The visual script records actual source/baseline hashes. It does not prove
native rendering or owner-Mac visual acceptance.

## CI reconciliation

The first gesture push's quick lane passed typecheck/build but failed metadata
preflight because the new test was not registered. The v6.8.7 development
manifest fixes that omission; no failed receipt is relabeled. On `b54892f3`,
quick CI passed typecheck, build, preflight, current authority, artifact guard
and all kit/selector/design fixtures before entering selected tests. The source
manifest change triggers E1 and the visual script may trigger UNCOVERED: an
escalated lane is not a product assertion failure or a PASS. The owner alone
dispatches the single later milestone grid. No full grid was dispatched here.

Probe-kit CI on `14cde6dd`:
[42739725988](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42739725988) PASS.
Current-tip CI is available in PR #107; final status must be read there, not
inferred from an older source. Native sources did not change; no new macOS
compile or owner runtime success is claimed.

The first visual CI attempt stopped before browser tests: `ubuntu-latest`
resolved to Ubuntu 26.04, unsupported by pinned Playwright 1.58.2. The workflow
now pins Ubuntu 24.04; this changes no application source. Local browser checks
passed all four scenarios. Linux `desk-gestures` on
`e12e5fdeac77ffab06df4582e5ce227f75fb1f08` produced a VALID source-bound receipt:
3 PASS / 0 FAIL / 1 NOT RUN (`PLATFORM` for the owner-camera check), saved locally
without posting. This is not owner-camera acceptance.

## Work still gated

Gate 0 needs source-bound `os-check` receipts on the owner's macOS 27.2 machine,
actual SDK/API and native permission proof, voice/Stop/contention budgets and
the dedicated browser/profile. The owner chose `parkrdu.com`; cloud network
policy currently blocks read-only inspection. No lot, dates, prices, sign-in or
payment details were invented or accessed.

AFM image input, native profiles, scoped AX observations, the durable Hands
loop/executor, trip proposals, fake booking and `hands-a`/`hands-b` remain
pending. `desk-gestures` is an independent owner addition, not a replacement for
the Hands checkpoints. No Mac receipt was posted by the builder, no owner
decision requested for an unbuilt checkpoint, and no booking, merge or release
performed. The two held vision failures remain FAIL.

## Recognition follow-through

A final anatomical negative case identified natural thumb contact with the folded
pointer during middle-finger Stop. The recognizer now prioritizes the isolated
middle-finger pose and requires pinch fingertips away from the palm. Both thumb
positions are covered, and the temporal/mounted Stop tests use the natural folded
thumb pose. A forward curled pointer engaged in a pinch remains refused even at
Loose sensitivity: Stop's folded-finger boundary does not loosen. Static and
temporal negative cases cover this distinction. This is a new product tip after `0dc86745`; applicable gesture/lifecycle
checks and final-tip CI must be read on the new source. Prior screenshots remain
applicable to the unchanged layout, not evidence of new recognition accuracy.

The source-bound Linux probe on `e0da4e21` exposed an intermittent native-fixture
stall after camera-gone/comparison assertions failed; it is not passing evidence.
The new Desk Lab fixture probe now imposes a hard 45-second child-process limit
per file, captures raw output locally and returns `FIXTURE_TIMEOUT` as FAIL.
It does not rely solely on the kit's outer timer while a synchronous child is
running. Fixture tests prove timeout/failure cannot pass. Prior valid receipts
remain bound to their own sources, not silently promoted to this new source.

## Owner-reported failure corrective (2026-11-10)

This section supersedes prior current-status statements. The owner reported that
new poses were acknowledged but none accepted, advanced the guide or acted.
Previous fixture PASS was insufficient evidence; owner outcome is FAIL.

Demonstrated barriers: all 21 joints had to exceed 65%, a >250 ms frame gap
reset motion, the display watchdog reset at 350 ms, swipes required an unnatural
stationary prelude, and Start left controls unarmed. Left swipe also navigated
backward rather than completing its step. The corrective uses per-pose needed
joints, realistic cadence, natural stroke onset, visible Start arming and
completion by actual dispatched action. Critical pointer/middle confidence and
the existing 450 ms maximum captured-frame age stay protected. Six new gesture
cases include 120–500 ms intervals/occluded joints; six inherited lifecycle cases
remain passing. See DESK_GESTURES.md for exact thresholds and negative cases.

The two held vision failures now have a demonstrated fixture cause: every turn
queries trigger notices; these launcher fixtures returned `{ok:true}` instead of
`{notices:[]}`. The trigger wrapper failed on `undefined.filter` before a look.
Both mounted canaries pass with the real empty response, leaving protected
look/hash/cancel/retention assertions intact. They return to blocking status.
All seven inherited failed files now have focused recoveries; raw historical
411/404/7 evidence remains immutable.

Continued Gate 7 work: local fake parking UI and host with durable task/revision
context, exact terms, bounded in-page lease, Stop/takeover, fresh observation tags,
no duplicate retry, uncertain outcome, durable fake-site state and later read-only
reconciliation. Existing action records retain the original outcome unchanged.
Page/email prose has no action authority. Seven host cases plus the protected
look/dispatcher/action-record/gesture checks pass across nine fixture files.
This proves deterministic host behavior only, not native/model behavior. The browser visual review also exposed Mini TAI covering Desk Lab controls after scrolling; Desk Lab controls now join its hard obstacles, with one debounced geometry refresh after scrolling settles. Existing dock behavior tests pass; the browser checks control clearance in all updated layouts.

`hands-a` is registered and fixture-tested; its native-readiness probe explicitly
returns NOT RUN for unimplemented AFM image/profile and native executor gates.
Eight owner-observed fake-booking checks complement the existing eight gesture
checks. The stage preserves exact-source fingerprinting and the existing
preview/approval before posting. No owner receipt was posted here.

Local verification: typecheck/build and design/artifact guards pass; preflight
passes its applicable metadata checks (native/product grid NOT RUN); probe kit
38/38 PASS; hands-fixtures 9/9 files PASS. Streamed browser checks use actual
NDJSON/real clocks and synthetic partial landmarks; final browser CI and its
light/dark/narrow artifact are source-bound to the pushed candidate. Local runs
from a dirty tree are diagnostic evidence only. No full grid was dispatched.

**Checkpoint A remains incomplete**, with prerequisites and limitations in
HANDS_REHEARSAL.md. Native AFM image/profile APIs, AX/native execution, model
comparisons and owner Mac contention are pending. Generic dummy parking flow is
not verified site parity; parkrdu.com is blocked by cloud network policy. These
are explicit gaps, not deferred evidence being counted as a completed gate.

### CI reconciliation and selector follow-up

On `2996fb0202c51a8ebb42a279ad026d5355648439` (tree
`bb9788310a78d27c2964bcb0684eabd601d78958`), [browser CI
42761998741](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42761998741)
passed all streamed gestures, fake-site workflows, themes/layouts and Mini control
clearance. [Source-bound screenshots/receipt](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42761998741/artifacts/13737729056)
are retained 14 days. Probe-kit CI 42762003888 and receipt-verifier CI
42761998619 passed. Linux `hands-a` was VALID and verified offline: 3 PASS /
0 FAIL / 9 NOT RUN; no post and no owner-Mac claim.

Quick CI 42762003896 passed typecheck/build/preflight/authority/artifact guards,
then failed its selector fixture **before the selected product files ran**:
`HELD_TESTS[0].file` assumed a nonempty hold list. The current hold list is empty
because both vision fixtures were repaired. The follow-up uses an explicit
synthetic hold, still proves touched held tests are deferred, and proves a
recovered test returns to selection with an empty hold list. Local selector
fixtures pass 15/15. No test is re-held to satisfy the harness.

The same follow-up freezes browser receipt identity at run start, records tree
and any mid-run identity change, and rejects changed-source or dirty-CI evidence.
No application/native source changes after `2996fb02`. This is a new candidate:
recheck selector/quick/probe-kit CI and rerun browser qualification on its exact
tip. Cumulative quick plan selects 62 files, defers two milestone-tier files,
and retains E1 manifest / UNCOVERED browser-script escalation. The changed dock
behavior was also tested directly; no full grid was dispatched.

## Owner corrective R2 (November 10, 2026)

This section supersedes earlier current-status notes. The owner probe on c7ce3fd0
is VERIFIED / VALID (9 PASS / 2 FAIL / 1 NOT RUN); the original receipt and prior
passing evidence remain intact. See [R2](CORRECTIVE_R2.md) for all seven owner
requests, changes and remaining native/model gates, and
[owner findings](OWNER_REVIEW_2026-11-10.md) for the later CLT 27.2 / Swift 6.4.2 /
SDK 27.2 discovery. Standalone CLT selection is not full Xcode or runtime proof.

The bounded deterministic Hands list passed all 10 files. After additional
receipt-link and duplicate-click corrections, all 21 cases across the gesture,
host and actual Activity-store integration files passed again. The focused
macOS-27 build/cache fixture passed; native compilation on the updated owner
toolchain remains pending. No Swift source changed. Probe-kit fixtures passed
38/38; preflight registered 414 executable files. Design lint, artifact guard and
current authority checks passed. Browser diagnostic runs covered baseline, light,
dark and narrow layouts; review added an Activity overflow check after finding
that a nested grid item's minimum width could clip history in a narrow pane.
Final source-bound CI and artifact links belong in PR #107 after push.

No full grid was dispatched, no historical failure was erased, no owner-Mac
acceptance was inferred and no real site was controlled or booked. Checkpoint A
remains unaccepted; this is a corrective checkpoint for owner observation.

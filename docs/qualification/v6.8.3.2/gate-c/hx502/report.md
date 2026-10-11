# HX-502 — bounded instrumented investigation (owner-approved, 2026-10-11)

**Question:** at AC-counter (click Ask → fixed `wait 50 ms` → assert `#answer` = "Ready."), is the failure a *delayed successful* recovery or a *missing/failed* one?

**Instrumentation** (diagnostic copies only; the real test untouched during investigation): record step observations from the acceptance driver and count/timestamp every "Return Ready." provider call.

| run | step 9 observed | "Return Ready." calls | result |
|---|---|---|---|
| current #1 | `Waiting` | 1 | FAIL |
| current #2 | `Waiting` | 1 | FAIL |
| baseline #1 | `Waiting` | 1 | FAIL |
| baseline #2 | `Ready.` | 1 | PASS |
| current, window = driver bound 1500 ms, ×3 | `Ready.` ×3 | 1 each | PASS ×3 |

**Finding:** every failure observed the placeholder `Waiting` — the click handler had not resolved — never an error code (denied/failed call would write `e.code`). Exactly one provider call happened in passing and failing runs alike, and the actual reply always arrived within the driver's own bound. This is **delayed successful recovery**: the 502 retry completed, the artifact made its single model call and displayed the real reply, later than 50 ms. The 50 ms sleep raced a host-mediated round trip (permission/grant, spend estimate, broker admission with durable IndexedDB writes, SSE parse, settle), which also explains the baseline's ~50% rate and its sensitivity to any added settlement work.

**Fix (owner rule: replace an invalid fixed sleep with bounded condition-based waiting preserving the requirement):**
- `src/utils/artifactAcceptance.ts`: `assert` gains optional `withinMs` (≤ 1500, counted in the 5000 ms script wait budget): re-observe every 10 ms until the expectation holds or the bound elapses; a mismatch still FAILS. Default (absent) is unchanged: one immediate observation. Regression: `tests/artifact-runtime/acceptance-condition-wait.ts`.
- `tests/hub-execution/502-complete-job.tsx`: `{wait 50}` + `assert #answer = "Ready."` → `assert #answer = "Ready." withinMs 1500`. Same functional requirement (the actual model reply is displayed); nothing weakened, nothing deleted.
- Verification: 3/3 file passes (all three 502 cases). No statistical campaign.

**Status:** root cause identified and fixed; **OPEN until the single final full grid confirms**. Remains on `KNOWN_NONDETERMINISTIC` (always executed, never reused) until then.

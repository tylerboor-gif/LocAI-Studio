# LocAI v6.8.3.2 — cumulative issue status

Disposition: **CANDIDATE / BLOCKED — not RELEASE.** Deterministic results are in `docs/qualification/v6.8.3.2/final-report.md`; the inherited v6.8.3.1 register follows in the archived source document. No owner-live, provider-live, paid or browser geometry claim is inferred from fixtures.

## v6.8.3.2 status

| ID | Area | State | Evidence / remaining limit |
|---|---|---|---|
| GATEE-01 | Full-grid Hub draft header pill | OPEN — unexpected failure; review required | One full-grid occurrence: `tests/mounted-ui/draft-header-pill.tsx` expected `ready` for a goal plus default crew and observed `blocked`. Root cause is not established. Evidence is retained under `qualification/v6.8.3.2/gate-e-stop/attempt-1/`; the grid was stopped and not retried. |
| E-OPT | Optimization and standard-path parity | See qualification report | Standard execution and existing financial authority must remain usable with optimization off, unsupported or unknown. No automatic optimization authority. |
| E-CACHE | Provider prompt caching | Documented/fixture coverage only; provider-live pending | Provider-specific wire behavior is not live account evidence; rates and actual savings are not established. |
| E-BATCH | Explicit independent Hub Batch | Deterministic eligible OpenAI/Anthropic path covered; provider-live pending | No paid request was sent. Actual provider account eligibility, asynchronous completion timing and discount are unverified. |
| E-LEDGER | Reconciliation and savings visibility | Deterministic coverage subject to full-grid report | Derived estimates remain distinct from actual/unknown charges. No historical savings backfill. |
| E-TAI | TAI owner geometry | OWNER-VISUAL-PENDING | Mounted UI and CSS/build evidence do not establish pixel geometry. |
| E-OWNER | Owner acceptance | OWNER-PENDING | Owner checks in `V6_8_3_2_OWNER_SMOKE.md` have not been run. |
| HX-502 | Hub completion timing | OPEN unless the single full-grid result proves pass | Preserve the full-grid occurrence; isolated historical passes do not erase failures. |
| C-01, C-06, C-07, D-01, LY-02 | Inherited Tesseract, estimate calibration, Hosted Shell, Hub scroll, Laya quality | OPEN / UNKNOWN / OWNER-PENDING per inherited register | Retain exact states and evidence in `docs/archive/v6.8.3.1/V6_8_3_1_ISSUE_STATUS.md`. |
| GEM-01c | Gemini Search in Compare | DEFERRED—OWNER-APPROVED | No Compare modernization in this scope. |
| O-01..O-09, SW, paid Grok | Inherited owner Mac/provider checks | OWNER-LIVE-PENDING | No owner Mac or paid provider call was made. |

## Inherited cumulative register

The v6.8.3.1 register, including inherited v6.8.3 and v6.8.2.3 IDs and evidence, is preserved verbatim at `docs/archive/v6.8.3.1/V6_8_3_1_ISSUE_STATUS.md`.


## Reissue status (2026-10-11)
| ID | Status |
|---|---|
| TAI composer / left panel / boundary / HUD | Corrected; real-browser evidence captured; owner acceptance PENDING |
| Mission Control Batch presentation | Corrected (settings rail); owner acceptance PENDING |
| GATEE-01 | RESOLVED (test locator) — unchanged |
| GATEE-02 | RESOLVED FOR TEST RUNNER (per-test heap setting) — preserved |
| GATEE-03a/b | Pass in this environment; environmental explanation (nested Node launch denied in the prior environment) strongly supported, not universally proven; prior failure evidence preserved |
| HX-502 | Root cause fixed earlier (bounded condition wait); confirmed or not by the reissue full grid — see final report |
| Runner stop behaviour | Corrected: full independent results, narrow safety stop, NOT RUN recorded |


**Grid update:** frozen-candidate grid 211/211 (`32785570`). HX-502 CLOSED (PASS in that grid; history preserved). GATEE-03a/b PASS (environmental explanation strongly supported, not universally proven). Owner/live items PENDING.

# v6.8.6.2 — issue status

**Development candidate · QUALIFICATION IN PROGRESS (not started) · NOT RELEASED**

v6.8.6.2 is a feature candidate on the owner-accepted v6.8.6.1 development baseline. It does not change the status of the carried issues:

| Issue | Status at 6.8.6.2 | Note |
|---|---|---|
| #53 | OPEN · owner-accepted deferral (unchanged) | Not in scope. |
| #56 | OPEN · lint FAIL (unchanged) | Measured again at Gate H (information only). |
| #26 | OPEN · test-efficiency work, staged separately | Not in scope; no test infrastructure is restructured in this build. |

## Gate S owner-smoke issues (v6.8.6.2 build register)

Found by the owner's Round 1 on `9650647`. "Fixed (fixtures)" means fixed and proved with fixture twins and focused tests; acceptance waits for the owner's Round 2.

| ID | Issue | Status |
|---|---|---|
| CAL-01 | Calendar create without an explicit preview in the smoke; duplicate guard by history only; cleanup check by flag; created ids lost on a Senses restart; unexpected event times | Fixed (fixtures). Swift v3 is owner-Mac VERIFY; event times are confirmed in Round 2 check 6. |
| CAL-02 | Calendar questions answered by Qwen with no read (frozen tool list, no calendar rule, ISO dates not parsed, temporary consent not explained) | Fixed (fixtures). Round 2 check 4. |
| SMOKE-01 | Scripted turns returned before replies finished and interrupted each other | Fixed (fixtures). Round 2 checks 1b, 3, 12. |
| SMOKE-02 | Mode prerequisites and Apple Cloud completion not enforced | Fixed (fixtures). Round 2 check 3. |
| SESSION-01 | Qwen worker stopped after a cancel exceeded the 2 s grace | Cause found in the smoke runner (overlapping cancels, mic feedback). Cancellations are now recorded with their cause; the safeguard is unchanged. Open until Round 2 shows no recurrence. The Senses heartbeat link is unproven. |
| NOTES-01 | "TAI Save to Notes" missing but listed as present | Fixed (fixtures): Installed / Missing / Not checked, with the recipe; checks 5 and 8 are Blocked until it is present. The owner builds the shortcut. |
| SWITCH-01 | Qwen offered to check the calendar while reading was off | Fixed (fixtures). Round 2 check 12. |
| PERSONA-01 | Repeated authority language; "your tools" wording | Fixed, with regression checks. Round 2 check 10. |
| UX-01 | Conversations panel not in the rail's visual language | Fixed (screenshots). |
| UX-02 | Installed, missing and reserved shortcuts not distinguished; pill spacing | Fixed (screenshots, mounted test). |
| PERF-01 | Stall badge 3,292 ms, 17 stalls | Open. Attribution added (scripts, layout split, hidden page, TAI state, Copy stall report); no rendering change until a report shows the cause. |
| BG-01 | Background Presence and calendar reads | No defect: optional, off by default, not needed for a calendar read; the switch now says so. |

### Round 2 (`8941602`) additions

| ID | Issue | Status |
|---|---|---|
| R2-DATES | Apple described November 2026 calendar reads as February 2025; adversarial create looped four reads into a generation error | Fixed (fixtures): per-turn date line for Apple and Qwen, years in every calendar line, held reply checked against the read, change requests off the read tool, repeated calls answered once. Round 3 check 4. |
| R2-NOTES | "TAI Read Note" returned nothing; verifier said "could not run" | Fixed (fixtures): empty is retried as not-found; permission / failure / timeout / non-text / mismatch distinguished; recipe corrected; diagnostic probe. Owner rebuilds the shortcut; Round 3 checks 5, 8. |
| R2-NAV | No `nav.open` receipt for a navigation that worked | Fixed: the receipt carries its turn. Round 3 checks 1b, 3. |
| R2-LATENCY | Median dispatcher-added delay 52.4 ms (target < 50) | Fixed (fixtures): decisions from cached native facts; thresholds unchanged. Round 3 check 1b. |
| R2-ACTIVITY | Check 9 failed on its own bookkeeping | Fixed: permanent round history, ledger lifecycle checks. Round 3 check 9. |
| R2-MEMORY | A deleted event recalled as current while calendar reading was off | Fixed (fixtures): delete removes the verified memory; memories framed as the past; no events from memory when the calendar is unavailable; check 12 detects it. Round 3 check 12. |
| OWNER-PREF-01 | Persistent, local-only calendar-reading authorization after explicit opt-in, revocable | Recorded for a separately scoped change (D-26); not built in v6.8.6.2 Gate S. |

### Round 3 (`f31b105`) and the final corrective pass

| ID | Issue | Status |
|---|---|---|
| CORR-01 | Notes postcheck compared the whole payload (title + body) with the body Apple Notes returns | Fixed (fixtures). Owner replay: check 5, then 8. |
| CORR-02 | A smoke event TAI had deleted blocked every new one (`stillExists: null`) | Fixed (fixtures): a confirmed TAI delete counts as gone; existing stays a duplicate; unknown still asks. Owner replay: check 6, then 9. |
| CORR-03 | With calendar reading off, Qwen asserted a deleted event from an earlier build's verified memory | Fixed (fixtures): LocAI answers calendar questions itself when the calendar is unavailable; calendar turns never recall calendar-action memories; earlier memories of confirmed-deleted events reconciled. Owner replay: check 12. |
| CORR-04 | Election Day (Tuesday) reported in a "tomorrow = Monday" answer | Fixed for the range-boundary cause (fixtures, DST-tested); a model-only cause is not excluded. Owner replay: check 4. |
| CORR-05 | Checks 8 and 9 blocked by 5 and 6 | No expectation changed; replayed after 5 and 6. |
| PERF-02 | Turns of 55–70 s feel slow; separate speaking-cadence and response-length controls requested | Recorded, nonblocking, not built. |

### Round 4 (`9fea995`) and the final corrective reissue

| ID | Issue | Status |
|---|---|---|
| CORR-01, CORR-02 | Notes verification; calendar duplicate/lifecycle | **Owner-verified** in Round 4 (checks 5, 6). Closed. |
| CORR-03, CORR-04 | Calendar-off truthfulness; date boundary | Owner-verified in Round 4 (check 12 behavior, owner's assessment; check 4 owner PASS). Closed. |
| FINAL-01 | Check 8: TAI denied a verified save after a declined duplicate | Fixed (provenance: verified action records with Activity outcome and stopped repeats; fixtures and real stores). **OWNER-MAC PENDING**: final replay of check 8. |
| FINAL-02 | Check 12 automated FAIL: the offer detector read "I can’t check…" as an offer | Fixed (smoke-runner defect); focused tests. Product behavior was correct. |
| FINAL-03 | Check 9 displayed Round 3's unverified Notes entry instead of Round 4's verified one | Fixed (smoke-runner defect); history kept with true outcomes; focused tests. |

### Round 5 (`b519079`), Gate S acceptance and Gate H

| ID | Issue | Status |
|---|---|---|
| FINAL-01 | TAI denied a verified save after a declined duplicate | **Owner-verified** (Round 5 check 8: "Yes, I saved it earlier today at 9:17 AM. I verified it landed in Notes."). Closed. |
| FINAL-02 | Check 12 offer detector read a refusal as an offer | Confirmed on the Mac (Round 5 check 12: `offeredToCheck: false`). The detector was panel code and left with the panel. Closed. |
| FINAL-03 | Check 9 displayed an older Notes entry | A panel display defect; the fix was proven by focused tests but not replayed on the Mac (optional). The panel and its tests are removed; the ledger itself was correct in Rounds 1 and 4. Closed as a panel defect. |
| Gate S | Smoke acceptance | **Accepted by the owner** after Round 5. |
| Gate H | Closeout | **Done**: panel removed, Round 5 results committed, final source frozen. |
| **KNOWN-DATE-01** | A one-day relative-date error observed by the owner in TAI's calendar answers | **OPEN. Deferred by the owner. Not resolved, not claimed resolved.** The builder has only the owner's description (the Round 5 JSON holds no reply text); cause and relation to CORR-04 are not established. No production date handling changed at closeout. |

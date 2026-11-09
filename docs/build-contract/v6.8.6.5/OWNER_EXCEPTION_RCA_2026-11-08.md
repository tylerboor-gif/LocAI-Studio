# v6.8.6.5 Knowing II — Owner exception and independent RCA (2026-11-08)

**Disposition: DEVELOPMENT BASELINE PROPOSED FOR OWNER REVIEW · AUTOMATED QUALIFICATION FAILED · NOT RELEASED · NOT FULLY QUALIFIED.** This record does not convert failures to passes, grant a release approval, or authorize a merge by itself.

## Exact evidence and source identity

- **Application/test source run:** `fadbdd9a470d91033e6557c0818a160a9875f92b`.
- **Tested tree:** `57b0f5699420f2662a07efd12caa0e5569ad8a934a73f471f3f582cb3c0357dc`.
- **GitHub Actions:** [milestone run #42538010171](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42538010171), job #128906517882.
- **Preserved complete run artifact:** [artifact #13640682095](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42538010171/artifacts/13640682095), retention ends 2026-11-23. Artifact archive SHA-256: `d2a3db871001570709e9159f86229437f9aaa13acd64808f23d1aaf31344c0db`.
- **Verifier result:** `verified: false`, `releaseQualified: false`, `complete: true`, `unqualified: []`, `EXECUTED: 403`, `PASSED: 397`, `FAILED: 6`, `REUSED/SKIPPED/UNKNOWN/NOT_RUN: 0`. Four failures are **blocking** and two are explicitly held; the verifier's failed disposition must stand.
- **Mac receipts:** [probe issue #101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101), including earlier `knowing-b` 9 PASS / 1 FAIL on `4e8e0ea` and `77c1017`, and [focused `knowing-ready-only` VALID 3 PASS / 0 FAIL / 0 NOT RUN on `fadbdd9`](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6726771589). The latter confirms all five readiness parts and a controlled Pocket first-spoken-reply check; it **does not** establish reliable first audio in actual conversations.
- **Owner live acceptance:** owner reported the Shelf functional smoke as proven. This is an owner assertion, not a CI/Mac receipt for every Shelf edge case.
- **Documentation closeout delta:** this PR changes owner exception/authority documents and the user-visible release-notes entry. Its final PR head SHA will therefore differ from the full-grid's tested source. There is **no new complete grid** on the docs-closeout SHA and no claim of one.

## Independent root-cause review of six failed test files

| File | Result / status | Evidence and interpretation | Carry-forward |
|---|---|---|---|
| `tests/mounted-ui/tai-vision-evidence.tsx` | FAILED, **HELD** under [#102](https://github.com/tylerboor-gif/LocAI-Studio/issues/102) | Scripted camera-look rehearsal could not find Stop after the earlier Stop reply / End session split; prior hold explicitly says selector drift **or** real lifecycle change still unknown. | Keep as held; reconcile in its existing issue, no invented pass. |
| `tests/mounted-ui/tai-vision-turn-evidence.tsx` | FAILED, **HELD** under [#102](https://github.com/tylerboor-gif/LocAI-Studio/issues/102) | Scripted camera look did not reach the answered stage. Root cause still unknown. | Preserve hold and evidence. |
| `tests/mounted-ui/app-root.tsx` | FAILED, **BLOCKING** | `release.current_ui_notes_render` requires current version's heading to state owner-smoke disposition, qualification lifecycle and candidate status. `src/pages/Releases.tsx` heading omitted those states; its .5 caveat falsely said Shelf was absent and owner Mac / milestone checks had not run. | **Confirmed stale release authority.** This PR corrects the displayed entry. Test was not rerun after docs edit; original failure stands. |
| `tests/mounted-ui/tai-void-composer.tsx` | FAILED, **BLOCKING** | `v6852.e1.one_composer_full_void_and_summoned_mini` asserted `calls.filter(method !== GET).length === before`, failing **1 !== 0** at the broad “nothing was sent at any point” check. In .5, `keepReady.ts` legitimately POSTs local Pocket settings and trace and prepares local engines asynchronously. The test treats **every** non-GET launcher request as send/spend, without checking route/method semantics. The exact counted URL was not logged. | **High-confidence obsolete test instrumentation; exact request unconfirmed.** Rewrite to assert no prohibited mic start, cloud/provider request, consent mutation or expenditure while allowing non-mutating local readiness/trace traffic. Do not rubber-stamp without endpoint-level verification. |
| `tests/mounted-ui/v684-tai-stage.tsx` | FAILED, **BLOCKING** | `v684.stage.real_host_contextual_portal_history_mode_containment` asserted `network === 0`, failing **2 !== 0**. The fixture increments for almost all launcher fetches (even GET), then labels any such request as mic/provider session activity. .5 adds lawful keep-ready launch/status/trace calls during Test Lab mount. Exact two URLs were not captured. | **High-confidence obsolete counter; exact endpoints unconfirmed.** Classify requests by prohibited side-effect, not total loopback traffic. Preserve meaningful no-unapproved-mic/provider contract. |
| `tests/live-session/tai-ambient.ts` | FAILED, **BLOCKING** | `v685.m9.consent_end_stops_capture_and_says_why` observed `ambientDisarmed` with `reason: timeout` and browser `endedBy: timeout`, but raw `ledger.expiresAt('ambient-listening')` returned an epoch timestamp rather than `null`. Launcher `stopAmbient()` reports/disarms speech separately from `native.consent.expireDue()`; the accessor returns the raw Map value without expiring it. `consent.authorize()` and `consent.status()` **do** call `expireStanding` to reject/reconcile expired grants, and `ambientCapture()` rejects an elapsed local deadline. Whether the test observed early event delivery or a cleanup timing race is not definitively established. | **Unresolved lifecycle/ledger synchronization issue, not demonstrated ongoing access.** Verify the real consent denial after expiry and event ordering, then make state/read accessor expiration-consistent. Do not classify as fully resolved or downgrade a privacy invariant without focused evidence. |

**Additional evidence:** the full grid **passed** Knowing II-specific fixtures including `v6865-keep-ready`, `v6865-privacy-follows-data`, `v6865-model-saw`, `v6865-live-beats-background`, `v6865-model-context-link`, `v6865-preview-revisions`, and `v6865-shelf-panel`. The full-history `gallery-radial-preview` passed. These results do **not** override the four blocking failures.

## Owner-approved scope and outstanding obligations

The owner authorized documenting this exception package and creating a PR for review; **the merge itself remains a separate owner decision**. The owner previously opted to defer inconsistent real-conversation Pocket delivery to v6.8.6.6 rather than keep re-running voice probes.

1. **v6.8.6.6: Pocket first-audio delivery.** A real TAI conversation requested `pocket:jean` but the launcher reported `fallback: slow-first-audio` and Apple Daniel Enhanced spoke. A passing controlled readiness probe doesn't resolve this. Investigate the 1,500 ms Pocket first-audio deadline versus actual speech production and preserve a truthful fallback receipt.
2. **Test modernization: Void and Stage UI cases.** Capture the actual two/one launcher endpoints; replace total GET/POST counts with route-aware prohibited-action assertions. Keep the underlying privacy/spend/no-mic contract.
3. **v6.8.6.6: ambient timeout reconciliation.** Use one targeted fixture to prove authorization denies expired consent, raw expiry/status reflects expiry, ambient capture stops, and event ordering is consistent. This is *not* waived as a proven-safe behavior.
4. **Issue #102:** both vision tests remain held; their historical failure codes are retained.
5. **Docs closeout:** the .5 release notes in this PR now state Shelf's presence, scoped owner acceptance, the 397/403 failed grid, and the Pocket exception. Historical run artifacts and test results remain immutable.

## Merge and qualification boundary

The owner's proposed merge would **promote a development baseline with named exceptions**. It must **not** be called `RELEASE`, `fully qualified`, or a green full grid. The failed run's exact-source artifact, failed test names, unknowns, and future remediation must remain accessible from the PR and from `RESUME.md` / `BUILD_STATE.md`.

This RCA is an evidence-backed static analysis and an owner decision record, **not** a new test run or proof that every suspected cause is correct. No production-authority logic, consent enforcement, provider routing, test fixture, or test disposition is changed by this document.

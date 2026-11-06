# v6.8.6.2 — owner-accepted DEVELOPMENT baseline (qualification exception)

**Decision date:** 2026-11-02
**Disposition:** **DEVELOPMENT_BASELINE_ACCEPTED_WITH_EXCEPTIONS**, on the same terms as v6.8.6.1 ([its record](../v6.8.6.1/DEVELOPMENT_BASELINE_ACCEPTANCE.md)).
**Purpose:** v6.8.6.2 is the development baseline for v6.8.6.3. This is not a production release, a deployment, live-provider validation or a full-grid PASS. No release tag.

**Owner authorization:** in the v6.8.6.3 kickoff (2026-11-02) the owner wrote: "Record the v6.8.6.2 qualification exception as accepted by the owner, on the same terms as v6.8.6.1. The original FAIL (373/375) stays on record. The two test-harness fixes in `RECOVERY_REPORT.md` and their focused passes are accepted, and v6.8.6.2 is an owner-accepted development baseline."

## Identity and evidence

- `main` after the merge of [PR #82](https://github.com/tylerboor-gif/LocAI-Studio/pull/82): `d7af9b9da1c6afc23cc87af0cd10392aa0e9401a` (tree `a4b19aeedaa9a17a1586d177363687b63b309728`).
- Frozen v6.8.6.2 product source F `d546d0785497c2d4c81a60356770d3e60a8b28fb`; qualifier checkout R `5cfa60e9ee3ae731b8f56e3f17190e27e63839fb` ([HANDOFF.md](HANDOFF.md)).
- Independent full grid [run 41471731249](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41471731249) on R: 375 executed, 373 PASS, **2 FAILED**, 0 reused, skipped or unknown. **This FAIL stays on record.**
- Surgical recovery ([RECOVERY_REPORT.md](RECOVERY_REPORT.md)): test-harness changes only, to `tests/mounted-ui/workspace-recovery.tsx` and `tests/live-session/v6861-dev-startup.ts`, at `08401f8`. Focused [run 41479567484](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41479567484) passed both, run fresh one at a time with no reuse, plus typecheck. Product code did not change.

## Known exceptions the owner accepts

1. **No fresh full-grid 375/375 PASS.** The 373 passes are historical evidence at R, and the two corrected files passed only in focused runs.
2. **`v6861-dev-startup.ts`: root cause not demonstrated.** The harness now retries the status request within a bounded limit and logs every attempt (RECOVERY_REPORT.md "Remaining risk").
3. **KNOWN-DATE-01** (a one-day relative-date error) is open. The owner deferred it in v6.8.6.2 and assigned it to v6.8.6.3 Gate B.
4. **Still pending on the owner's Mac** (carried forward): tool cards on a real shortcut, a real paid batch, the day-use acceptance, and the four v6.8.6.1 items.
5. **Inherited qualification debt:** 500 unresolved claim bindings and three dynamic expressions, unchanged.

**Limits:** permission, financial authority, secrets and privacy, destructive safeguards and source integrity are not waived. A new development check that fails is a real failure. This record authorizes development on this baseline only. It does not authorize a full grid, paid calls or a release.

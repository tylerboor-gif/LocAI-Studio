# LocAI v6.8.5 issue status

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / NOT RELEASED. Scope is `docs/build-contract/v6.8.5/BUILD_PLAN.md`; this register lists only what v6.8.5 changes.

| Item | State | Evidence |
| --- | --- | --- |
| Gate D remote lane (v6.8.4.3 carry-over) | On main since bd8cd93; D4 twelve cases PASS (fixtures); D5 live run NOT RUN (needs owner authorization) | `tests/work-queue/gate-d4-adversarial.ts` |
| Native broker (M1) | OWNER LOOP A PASS (5/5, Oct 17); fixture tests PASS | `tests/live-session/tai-native-*.ts`, `tests/mounted-ui/tai-native-rail.tsx`; OWNER_ACCEPTANCE.md loop A |
| Contracts, persona, instruction registry (M2) | BUILT; fixture tests PASS | `tests/live-session/tai-persona-registry.tsx` |
| Apple Intelligence brain / hybrid (M3), typed router and adaptation (M5) | BUILT; fixture tests PASS; Swift compile and live behaviour pending owner loop B | `tests/live-session/tai-apple-brain.ts`, `tai-telemetry-router.tsx`, `tai-acceptance-loop-b.ts` |
| Apple Governor candidate (M8) | NOT STARTED | — |
| Telemetry and benchmarks (M4) | BUILT; fixture tests PASS; Tahoe 26.5.2 baseline pending owner loop B | `tests/live-session/tai-telemetry-router.tsx` |
| Senses (M6), memory (M7), always-on (M9), acceptance (M10) | NOT STARTED | — |
| Natural mic barge-in through LocAI Voice | UNVERIFIED; owner check in loop B (acceptance `natural-barge-in`, OWNER_ACCEPTANCE step 5); not attributed to v6.8.5 without reproduction | owner loop A note |
| Stop shown as "interrupted" (pre-existing since v6.8.3) | FIXED (`endedBy`) | `tests/live-session/tai-ended-by.ts` |
| Acceptance report signing "Unknown" | FIXED (launcher reads saved build report) | `v685.loopa.signing_read_from_saved_build` |

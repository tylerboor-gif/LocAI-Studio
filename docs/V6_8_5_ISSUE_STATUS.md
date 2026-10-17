# LocAI v6.8.5 issue status

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / NOT RELEASED. Scope is `docs/build-contract/v6.8.5/BUILD_PLAN.md`; this register lists only what v6.8.5 changes.

| Item | State | Evidence |
| --- | --- | --- |
| Gate D remote lane (v6.8.4.3 carry-over) | On main since bd8cd93; D4 twelve cases PASS (fixtures); D5 live run NOT RUN (needs owner authorization) | `tests/work-queue/gate-d4-adversarial.ts` |
| Native broker (M1) | OWNER LOOP A PASS (5/5, Oct 17); fixture tests PASS | `tests/live-session/tai-native-*.ts`, `tests/mounted-ui/tai-native-rail.tsx`; OWNER_ACCEPTANCE.md loop A |
| Apple Intelligence brain / hybrid / Governor (M3, M5, M8) | NOT STARTED | — |
| Telemetry and benchmarks (M4) | NOT STARTED | — |
| Senses (M6), memory (M7), always-on (M9), acceptance (M10) | NOT STARTED | — |
| Natural mic barge-in through LocAI Voice | UNVERIFIED; check in loop B; not attributed to v6.8.5 without reproduction | owner loop A note |
| Stop shown as "interrupted" (pre-existing since v6.8.3) | FIXED (`endedBy`) | `tests/live-session/tai-ended-by.ts` |
| Acceptance report signing "Unknown" | FIXED (launcher reads saved build report) | `v685.loopa.signing_read_from_saved_build` |

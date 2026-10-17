# LocAI v6.8.5 issue status

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / NOT RELEASED. Scope is `docs/build-contract/v6.8.5/BUILD_PLAN.md`; this register lists only what v6.8.5 changes.

| Item | State | Evidence |
| --- | --- | --- |
| Gate D remote lane (v6.8.4.3 carry-over) | On main since bd8cd93; D4 twelve cases PASS (fixtures); D5 live run NOT RUN (needs owner authorization) | `tests/work-queue/gate-d4-adversarial.ts` |
| Native broker (M1) | BUILT; fixture tests PASS; Mac loop A PENDING (owner) | `tests/live-session/tai-native-*.ts`, `tests/mounted-ui/tai-native-rail.tsx`; OWNER_ACCEPTANCE.md loop A |
| Apple Intelligence brain / hybrid / Governor (M3, M5, M8) | NOT STARTED | — |
| Telemetry and benchmarks (M4) | NOT STARTED | — |
| Senses (M6), memory (M7), always-on (M9), acceptance (M10) | NOT STARTED | — |

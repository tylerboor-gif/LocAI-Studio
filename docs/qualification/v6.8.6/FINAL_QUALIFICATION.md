> **SUPERSEDED FOR THE NEXT CANDIDATE (historical FAIL evidence, kept unchanged).** This qualification ran on `4c90cb2`. Corrective work is in `CORRECTIVE_REQUALIFICATION_HANDOFF.md` (source `1bdda6c`). The FAIL result and its receipts are not withdrawn.

# v6.8.6 — independent qualification

**Status: QUALIFICATION COMPLETE · DISPOSITION: FAIL · NOT RELEASED**

Qualified head: `348faa7d3e8288b20bc7846b6a489ec49890a139` (frozen source `b49b58ad2d00015518475563622cc12153643353`).

The release grid ran to completion: 343 files, 341 passed, 2 failed, 0 unknown, 0 reused. The two failures are deterministic (`storage-integrity`):

- `governor-evidence-integrity.tsx`: `appleBrain.ts` imports `governor/apple` (added in `7cfa519`, a 6.8.6 change).
- `tai-model-config.ts`: the expected model-card list lacks `macgpt` (new in 6.8.6).

The ambient native simulation does not compile (`scripts/tai-native/` `tests/support/voice-ambient/scenarios.swift`, `Step` enum; defect from `1dff606`, 2026-10-25). Lint is 273 errors against the 272 baseline.

Owner-Mac items (explicit iPhone microphone route, `OWNER_MAC_SMOKE.md`) remain pending and were not simulated as passes.

Full detail: [QUALIFICATION_REPORT.md](QUALIFICATION_REPORT.md). Evidence logs: [evidence/](evidence/).

No merge, tag, release or paid provider call was made.

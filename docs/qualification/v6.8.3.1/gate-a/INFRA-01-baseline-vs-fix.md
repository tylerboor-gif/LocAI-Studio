# INFRA-01 — baseline vs fix under the same injected fault

Fault: a speech-helper child whose stdin fails asynchronously with `EPIPE` (the helper died between writes). One `command` is written.

| Module | Result |
|---|---|
| `baseline-v6.8.3:scripts/locai-tai-services.mjs` | **process exit 1** — unhandled `'error'` event `write EPIPE` (the owner-observed launcher death signature) |
| v6.8.3.1 `scripts/locai-tai-services.mjs` | **process survives (exit 0)**; fault recorded `{kind:'helper-stdin', code:'EPIPE'}`; further commands refused with 409 |

Status: the helper-stdin path **reproduces** the owner's crash signature. That this was the exact pipe on the owner's Mac remains **unproven** (owner repetition O-01). Subscriber-socket and stdout/stderr paths are owned the same way and covered by `tests/live-session/launcher-resilience.ts` (3/3, bounded, step-traced).

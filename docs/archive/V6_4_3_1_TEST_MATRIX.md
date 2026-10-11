# v6.4.3.1 test matrix

All builder checks are `$0`, offline and deterministic.

| Corrective contract | Coverage |
|---|---|
| Listing omits external directory/file symlinks and names | real temporary filesystem, workspace suite |
| Read/write/delete/move containment remains green | workspace suite |
| Runner requires allowlist ∩ package scripts | real npm child + absent/daemon/arbitrary refusals |
| Runner timeout/cancellation remain operational | workspace suite |
| Worker declared-check production linkage | v6431 contract |
| Pass/fail/inconclusive outcome mapping; no synthetic verifier | v6431 contract |
| Alibaba exact HTTPS provenance, host/path denial, expiry and one-use | v6431 contract |
| Qwen/Wan archive through observed-result route into Gallery bytes | v6431 contract |
| One progressive well initially, next after fill, capacity and inline CSS | v6431 contract |
| Passed declared artifact reaches idempotent Project registry path | v6431 contract |

Preserved gates: `test:v643`, `test:v642`, `test:v64`, `test:v631`,
`test:regression`, `test:imagine-wire`, `test:xai-files`, `test:veo-wire`,
plus `typecheck` and production `build`.

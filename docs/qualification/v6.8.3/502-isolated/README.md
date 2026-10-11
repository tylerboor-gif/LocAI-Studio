# v6.8.3 — isolated `hub-execution/502-complete-job` regression (owner-requested)

**Disposition: PRE-EXISTING NONDETERMINISM on the unmodified v6.8.2.3 baseline. No Hub code was changed.**

The full baseline grid (`../baseline-suites.log`, pinned worktree at tag `baseline-v6.8.2.3`) produced 916 PASS / 1 FAIL, the failure being `hub.complete_502-same`. Run in isolation, twice per tree, on this builder machine (1 CPU, 4 GB):

| Tree | Run | complete_502-same | complete_502-replacement | complete_502-stop-backoff |
|---|---|---|---|---|
| baseline v6.8.2.3 (`58dcdd4`) | 1 | FAIL | FAIL | PASS |
| baseline v6.8.2.3 | 2 | FAIL | PASS | PASS |
| candidate v6.8.3 (`a2ed08c`) | 1 | FAIL | PASS | PASS |
| candidate v6.8.3 | 2 | PASS | PASS | PASS |

Every failure has the identical signature: `AC-counter FAIL: Provider call(s) completed (1); artifact behavior failed: step 9: observed state differs from approved expectation`. Step 9 is the final assertion of the fixed verifier script (`click #ask` → `wait 50 ms` → `assert #answer == "Ready."`), which awaits an asynchronous deterministic-stub model reply within a fixed 50 ms window.

Observed, not proven: the failure occurs on the untouched baseline and passes intermittently on both trees, which is consistent with a timing race under CPU contention. The v6.8.2.3 final report recorded this suite passing on its own qualification host. No v6.8.3 change touches Hub execution, Runtime II verification or the verifier script. Per owner instruction the test and Hub behavior are left unmodified; the item is carried in the deferred register for a separate root-cause audit (do not relax the 50 ms window or the assertion to make it green).

Logs: `baseline-wt-{1,2}.log`, `repo-{1,2}.log` with `.exit` files beside them.

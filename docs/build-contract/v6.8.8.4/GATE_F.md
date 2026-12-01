# Gate F: the whole path, rehearsed (sessions 4 and 5)

**Checkpoint 3: ready** (session 5). build-1, G1, G2 and G5 are built on Linux with tests. Nothing here is verified on Ty's Mac. These steps replace GATE_D's owner steps (F3). The same steps are at the top of RESUME.md.

**Ty's decisions, 12-01 [T]:** build the smaller build-1 below the page (not "Use my own change"); the product path is rehearsed by a real one-line typo job; G1, G2 and G5 are built before the Neon job.

## Ty's steps

If any step fails: stop, send the output (or the export).

**0. Set up.** Start the CI VM. Pull in GitHub Desktop. Then:

```bash
npm install
```

Restart LocAI. One time, add **Actions: Read-only** to the "LocAI publisher" fine-grained token: github.com > your avatar > Settings > Developer settings > Personal access tokens > Fine-grained tokens > LocAI publisher > Edit > Repository permissions > Actions > Read-only > Update. Nothing is removed.

**1. build-1.**

```bash
npm run probe -- --stage build-1 --sha $(git rev-parse HEAD)
```

It stages, shows the real grant dialog (dialog 1), pushes one fixed harmless change as a wip commit, waits for the real CI run on the VM (about 15 minutes now; it prints how long it has waited every 30 seconds), then shows the real draft dialog (dialog 2). Approve both (text below). It reports counts and codes only and names the first failing step. Afterwards on github.com close the draft pull request, then delete the branch `locai/job-build1-...`. The grant does not let LocAI delete. If it fails: stop, send the output. Do not go on to step 2.

**2. The typo job, from the Hub's one box.** Cost cap $0.50.
1. Turn "LocAI's code" on. Type "Fix a typo in a code comment in src/utils/hubCost.ts".
2. Press **Start**. It is a paid planning turn; the estimate is on the button.
3. When the plan arrives the button reads "Open the sheet · nothing is spent yet". Press it. Read the sheet: the commit and branch, what is left out, "Checked on your CI Mac".
4. Set the limit to **$0.50** and **Approve**. Dialog 1 appears.
5. Watch the thread: the plan, the writer turn, the push, the CI run on the VM, the checker's read.
6. Close the page during the CI wait. Reopen the job. It should say "Reopened ..." and offer "Continue from the push" (G1). Press it.
7. The draft's summary line says "Ready for your review" or "Offered as a draft, not ready: ..." (G5). Press **Open draft PR**. Dialog 2 appears; its body carries the summary and names the checks.
8. On github.com read the draft's changed files. Merge it into the build branch (not `main`), or close it and delete the branch.

**3. The live Gemini 4 Neon job** ($2 a job, $6 in all, at most three attempts). Only after steps 1 and 2 pass.
1. Hub > Squad > New models > Gemini 4 Neon. Ask TIA to gather the facts (free). Check them: id `gemini-4-neon`; $3.00 input, $15.00 output, $0.15 cached input per million tokens; one 1,048,576-token window; 65,536 output tokens by default; thinking low, medium, high (default) and xhigh, with "minimal" and a thinking budget rejected.
2. **Confirm** the price. **Mark ready**.
3. Press **Integrate with the Hub**. The one box opens with the ask, the acceptance lines (Neon's gaps, the completeness test last), the brief attached, "LocAI's code" on, and the crew seat by seat.
4. Press **Start**. Then "Open the sheet · nothing is spent yet". Read the sheet.
5. Set the limit to $2 and **Approve**. Dialog 1 appears.
6. Watch the thread through the push, the CI run and the checker's read.
7. When CI is green, press **Open draft PR**. Dialog 2 appears.
8. On github.com read the draft's changed files. **Ready for review**, then **Merge pull request** (into the build branch, not `main`).
Passes when a draft PR exists that you merged, CI was green on it, and the model has zero gaps.

**4. After the merge.** Pull in GitHub Desktop, restart LocAI, send Gemini 4 Neon one message in Interact. The card should read Proven. Then:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

**5. Export each job's diagnostics** (the typo job and the Neon job) and send them to the planner, pass or fail.

**What the two macOS dialogs say** (both from `scripts/github/keychain.swift`, action `approve-publish`; same title, text and buttons; they differ in the scope below).

Title: "Approve this exact LocAI publishing step?"

Text: "Only approve if YOU started this in LocAI. A worker or local script cannot grant consent. LocAI publishes only to its own job branch (locai/job-<id>, or locai/issue-<n>-job-<id> for a ticket) or opens a DRAFT pull request; it never merges, tags, force-pushes or touches main. Review the exact scope below."

Buttons: "Approve exact step" and "Deny". It times out after 120 seconds and counts as declined.

- **Dialog 1, the publishing grant.** Scope JSON: `kind: "publishing-grant"`; `repository`; `issue` (null for this job); `jobId`; `branch: locai/job-<id>`; `baseSHA`; `lane: ci-verified`; `environmentId: null`; `allowedPaths`; `dependencyChanges` (false unless you granted it); `spendLimitUSD` (0.50 for the typo job, 2 for Neon); `egress`; `expiresAt`; `contractSHA256` and `contract`; `scripts`; `spendDisclaimer` ("Declared metadata only: provider spend is governed by existing economic authority and approved Unknown exposure, not a hard billing cap enforced by this publisher."); `effect: "Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write."`
- **Dialog 2, the draft pull request.** Scope: `kind: "draft-pull-request"`; `repository`; `issue` (null); `head: locai/job-<id>`; `headSHA`; `target` (the build branch) and `targetSHA`; `title`; `body` (names the green CI run and any steps not run, says "No ticket."); `effect: "Opens or updates a DRAFT pull request. No merge or issue closure."` Check the branch name in dialog 1.

**build-1's two dialogs.** Same title, text and buttons.
- Dialog 1: `kind: "publishing-grant"`; `issue` null; `jobId: build1-<id>`; `branch: locai/job-build1-<id>`; `baseSHA`; `lane: ci-verified`; `allowedPaths: ["docs/build-contract/v6.8.8.4/rehearsal/"]`; `dependencyChanges: false`; `spendLimitUSD: 0`; `egress: github-source-only`; expires in 3 hours; `scripts: []`; `contract`: "build-1 rehearsal (v6.8.8.4): one fixed line in a new file under the rehearsal folder, pushed as a work-in-progress checkpoint, checked by sandbox CI, offered as a draft pull request. No model call; $0. Close the draft and delete the branch afterwards."; the same `effect` as above.
- Dialog 2: `kind: "draft-pull-request"`; `head: locai/job-build1-<id>`; `headSHA`; `target: claude/tender-brahmagupta-9an06v` and `targetSHA`; `title`: "build-1 rehearsal: close this draft and delete its branch"; `body` starting "AI-authored LocAI proposal." then "Rehearsal by build-1 (v6.8.8.4): no model call, no spend. ... Close this draft and delete its branch on github.com: LocAI cannot delete.", "Head <sha>.", then the lane line naming the checks (for example "7 passed, 1 not applicable: evals-package-build (NEEDS_FULL_XCODE)"); the same `effect` as above.

Also look (carried from GATE_D): the Mini transcript has "Show less"; a math message renders; Carbon and Hydrogen read NOT "Wired in" (grandfathered, carried to .5).

## F1. The whole no-ticket path, rehearsed with stand-ins (built with tests)

`tests/hub-execution/v6884-gate-f-path.ts`. Stand-ins: the provider, GitHub (a local bare repository with an actions stand-in) and the dialog seam. Not stand-ins: the sheet's rules, `approveBuild`, the publisher's grant and push, the Hub's settle code, the classifiers.

The main case runs, in order:
- A fixture repository (12 files since session 5; see Session 5 below).
- CI-lane Approve (E1).
- The grant on `locai/job-<id>`.
- A GPT writer adding the fixture model's file.
- The wip push.
- The CI read for exactly that commit.
- The checker, on Gemini.
- The draft, opened by `settleBuild`.
- The merge.
- `classifyRun` gives `RESULT_REACHED`. `classifyPr` gives `MODEL_STILL_HAS_GAPS` (it would be `MERGED_AS_RECORDED` without the model's gaps).

Other cases:
- Red CI: no draft.
- Wrong head: `PR_NOT_FROM_THE_JOB_BRANCH` and `PR_HEAD_NOT_THE_CHECKED_COMMIT`.
- The G1 cases (session 5) replace the old reload case: the reply after the grant dropped, and the page closed after the push before the first CI result. See GATE_GH, G1.

**Session 5.**
- The path cases use a small repository (12 files). One case holds 2,014 files, over the cap: the sheet's cap rules, the provider lane refused, Approve on the CI lane, the grant. Waits are back to 30, 40, 20 and 30 s. A plan that does not land throws "plan not landed in 30 s: status=...; heal=...; events=...".
- On the VM (run 46711050891): the over-cap case took 1,137 ms to grow the repository, 1,410 ms for the launcher to stage 2,014 files, and the plan landed after 1,607 ms. Each other case took 1.2 to 1.9 s. Staging 2,000 files is not slow in the product. No product finding.
- Earlier on the VM the plan never landed (run 46692628513 at 30 s; run 46700969284 at 180 s, 1,455 s for F1 and still timed out). It did not recur after the lane was split and run in shards. Staging was not slow (1.4 s when it worked, run 46711050891). The cause is very likely the product finding below (not proven for those two runs): the launcher's stage could not read the commit out of the folder when the folder was repacked meanwhile (`git clone` exit 128). Run 46714995987 on 27e541a6 (red) failed only the over-cap case, both tries, "plan not landed in 30 s ... The repository copy could not be staged" (stage refused in 113 to 201 ms). The test now names where planning stops. See "Product finding (session 5)" in [GATE_GH](GATE_GH.md).

## F2. build-1: built (session 5)

Stage `build-1` (`scripts/probe/probes/build-1.mjs`; Mac only, 3,600 s). Ty chose the smaller build below the page (12-01 [T]). The probe drives the launcher's publisher itself, like `build-0`, and goes on past the dialog.

**Steps:**
1. Stage from the folder's commit (as `build-0`).
2. The publisher's authorize on the CI lane with real owner presence (dialog 1).
3. One fixed line in a new file `docs/build-contract/v6.8.8.4/rehearsal/build-1-build1-<id>.md`, written through heal's `workspace_write`.
4. The Hub's own `ciVerifyCodeChange` (bundled from `hubCiLane.ts`; its GitHub client points at the probe's publisher): the wip checkpoint push to `locai/job-build1-<id>`, then the CI wait for that exact commit (up to 50 minutes). The terminal prints "build-1: waited N min S s · sandbox CI: <state>" every 30 s.
5. `preview-pr` and `approve-pr` to the build branch (dialog 2).
6. The PR is read back (draft, head, commit, target).
7. It prints that the draft is to be closed and the branch deleted on github.com. Nothing else needs deleting: the rehearsal file exists only on that branch.

**Codes.** Pass: `REACHED_THE_DRAFT`. Failures: `STAGE_FAILED`, `STAGED_COPY_NOT_THE_COMMIT`, `ORIGIN_NOT_LOCAI`, `DETACHED_HEAD`, `NOT_CONNECTED`, `BRANCH_NOT_ON_GITHUB`, `LOCAL_AHEAD_OF_GITHUB`, `GITHUB_HAS_MORE`, `JOB_BRANCH_EXISTS`, `GRANT_DECLINED` (declined or timed out), `GRANT_REFUSED`, `CHANGE_REFUSED`, `PUSH_FAILED`, `ACTIONS_NOT_READABLE` (the token cannot read Actions), `CI_READ_FAILED`, `NO_CI_RUN` (no run started for the branch), `CI_STILL_RUNNING`, `CI_CANCELLED`, `CI_RED`, `CI_EVIDENCE_MISSING`, `DRAFT_DECLINED`, `DRAFT_REFUSED`, `DRAFT_READBACK_MISMATCH`, `PROBE_ERROR` (an unexpected error; the metric `stepReached`, 1 stage to 6 draft, says where).

**Proves:** the two dialogs, the push, the VM, the token's Actions read, the CI read and the draft. **Does not prove:** the sheet or the Hub's job engine. F1's fixture and the typo job cover those. Cost: $0 in model spend; one CI run on the VM.

**Tests:** `scripts/probe/build-1.test.mjs` (the classifier with synthetic rows: every code reachable, the first failure wins, `ciCode` for each CI outcome; the probe-list entry). `tests/work-queue/v6884-session5-build-1.ts` runs the whole probe at $0 on the publisher fixture (the real publisher and GitHub service over a local stand-in, the Actions stand-in running then green with a valid receipt): `REACHED_THE_DRAFT`, the two dialogs in order, one push adding one file under the rehearsal folder, the draft read back, numbers and true/false only in the metrics; a declined dialog 1 gives `GRANT_DECLINED` with no push; a red run `CI_RED` with no draft dialog; a 403 on the Actions read `ACTIONS_NOT_READABLE`. `probe.test.mjs` and `build-0.test.mjs` now expect the build-1 stage's DIRTY_TREE allowance.

**Why no product path without a model today.** The Hub's replay of a saved output (`recoverableOutput`, `hub.ts`) needs a saved result and output checkpoint that a fresh job lacks. Planning (Start) is a model call. On a repository job the checker that reads the diff is a model call on another provider (`diffReviewer`); `$0` verification marks it BLOCKED, not skipped. No seat or tool lets Ty supply the change himself.

## .5 idea: "Use my own change" (not built; judge on its own merits)

Ty, 12-01 [T]: do not build this now. Put it on the .5 list. The design text, kept as written:

1. In the one box with "LocAI's code" on, Ty attaches a patch file (unified diff) and chooses "Use my own change" instead of a crew. Start makes a repository job with one task, written by Ty (a seat `owner`, no provider, $0), and no planning call. The patch is the task's output.
2. The launcher applies the patch to the job's contained copy through the same write path and path rules a writer uses (`healTool` `workspace_edit`; `allowedPaths`, dependency rules, secret scan). That records the task's output checkpoint. From there the job is on the existing path: the sheet, the grant dialog, the wip push, the CI wait, the draft dialog.
3. The checker: a model does not read the diff of a change Ty wrote, unless he seats a reviewer. The draft says "No independent check: you wrote this change" (with G5's one summary). The CI run is the check.
4. A probe like `hub-build` would start it with a fixed rehearsal patch and read the page's row.
- Cost: $0 in model spend; one CI run on the VM.
- It would also give Ty a governed way to push a hand fix through the same lane, which today needs GitHub Desktop.

## F3. GATE_D's owner steps are superseded by this file's steps.

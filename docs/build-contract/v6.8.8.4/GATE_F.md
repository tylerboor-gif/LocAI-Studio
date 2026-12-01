# Gate F: the whole path, rehearsed (session 4)

**Checkpoint 3: not ready.** build-1, G1, G2 and G5 are built in session 5 first. Nothing here is verified on Ty's Mac. These steps replace GATE_D's owner steps (F3).

**Ty's decisions, 12-01 [T]:** build the smaller build-1 below the page (not "Use my own change"); the product path is rehearsed by a real one-line typo job; G1, G2 and G5 are built before the Neon job.

## Ty's steps (when Checkpoint 3 is ready)

1. Start the CI VM. Pull the branch in GitHub Desktop, then run `npm install`. Restart LocAI.
2. **build-1.** NOT YET BUILT: session 5. Run:

```bash
npm run probe -- --stage build-1 --sha $(git rev-parse HEAD)
```

   It stages, shows the real grant dialog, pushes one fixed harmless change as a wip commit, waits for the real CI run on the VM, then shows the real draft dialog. It reports counts and codes only and names the first failing step. Approve both dialogs (text below). At the end, close the draft and delete the branch on github.com. The grant does not let LocAI delete. If it fails: stop, send the output. Do not go on to step 3.
3. **The typo job, from the Hub's one box.** This is the whole product path with a real job. Cost cap $0.50.
   1. Find one real typo in a comment or a doc. What to type is up to you. Open the one box with "LocAI's code" on and ask for that one-line fix.
   2. Press **Start**. It is a paid planning turn; the estimate is on the button.
   3. When the plan arrives the button reads "Open the sheet · nothing is spent yet". Press it. Read the sheet: the commit and branch, what is left out, "Checked on your CI Mac".
   4. Set the limit to **$0.50** and **Approve**. macOS dialog 1 appears (text below).
   5. Watch the thread: the plan, the writer turn, the push, the CI run on the VM (about 25 minutes), the checker's read. Keep the page open until G1 is built; after G1, reopening recovers the job.
   6. When CI is green, press **Open draft PR**. macOS dialog 2 appears (text below).
   7. On github.com read the draft's changed files. If the fix is right, **Ready for review** and **Merge pull request** (into the build branch, not `main`). If not, close the draft and delete the branch.
   8. Pull in GitHub Desktop if you merged. Run the closing probe:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

   9. If any step fails: stop, export the job's diagnostics, send them.
4. **The live Gemini 4 Neon job** ($2 a job, $6 in all, at most three attempts). Only after steps 2 and 3 pass.
   1. Hub > Squad > New models > Gemini 4 Neon. Ask TIA to gather the facts (free). Check them: id `gemini-4-neon`; $3.00 input, $15.00 output, $0.15 cached input per million tokens; one 1,048,576-token window; 65,536 output tokens by default; thinking low, medium, high (default) and xhigh, with "minimal" and a thinking budget rejected.
   2. **Confirm** the price. **Mark ready**.
   3. Press **Integrate with the Hub**. The one box opens with the ask, the acceptance lines (Neon's gaps, the completeness test last), the brief attached, "LocAI's code" on, and the crew seat by seat.
   4. Press **Start**. It is a paid planning turn; the estimate is on the button.
   5. When the plan arrives, press "Open the sheet · nothing is spent yet". Read the sheet: the commit and branch, what is left out, "Checked on your CI Mac".
   6. Set the limit to $2 and **Approve**. macOS dialog 1 appears.
   7. Watch the thread through the push, the CI run and the checker's read.
   8. When CI is green, press **Open draft PR**. macOS dialog 2 appears.
   9. On github.com read the draft's changed files. **Ready for review**, then **Merge pull request** (into the build branch, not `main`).
   10. Pull in GitHub Desktop, restart LocAI, and send Gemini 4 Neon one message in Interact. The card should read Proven.
   11. Run the closing probe:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

   12. Export the job's diagnostics and send them to the planner, pass or fail.

   If any step fails: stop, export, send. Passes when a draft PR exists that you merged, CI was green on it, and the model has zero gaps.

**What the two macOS dialogs say** (both from `scripts/github/keychain.swift`, action `approve-publish`; same title, text and buttons; they differ in the scope below).

Title: "Approve this exact LocAI publishing step?"

Text: "Only approve if YOU started this in LocAI. A worker or local script cannot grant consent. LocAI publishes only to its own job branch (locai/job-<id>, or locai/issue-<n>-job-<id> for a ticket) or opens a DRAFT pull request; it never merges, tags, force-pushes or touches main. Review the exact scope below."

Buttons: "Approve exact step" and "Deny". It times out after 120 seconds and counts as declined.

- **Dialog 1, the publishing grant.** Scope JSON: `kind: "publishing-grant"`; `repository`; `issue` (null for this job); `jobId`; `branch: locai/job-<id>`; `baseSHA`; `lane: ci-verified`; `environmentId: null`; `allowedPaths`; `dependencyChanges` (false unless you granted it); `spendLimitUSD` (0.50 for the typo job, 2 for Neon); `egress`; `expiresAt`; `contractSHA256` and `contract`; `scripts`; `spendDisclaimer` ("Declared metadata only: provider spend is governed by existing economic authority and approved Unknown exposure, not a hard billing cap enforced by this publisher."); `effect: "Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write."`
- **Dialog 2, the draft pull request.** Scope: `kind: "draft-pull-request"`; `repository`; `issue` (null); `head: locai/job-<id>`; `headSHA`; `target` (the build branch) and `targetSHA`; `title`; `body` (names the green CI run and any steps not run, says "No ticket."); `effect: "Opens or updates a DRAFT pull request. No merge or issue closure."` Check the branch name in dialog 1.

Also look (carried from GATE_D): the Mini transcript has "Show less"; a math message renders; Carbon and Hydrogen read NOT "Wired in" (grandfathered, carried to .5).

## F1. The whole no-ticket path, rehearsed with stand-ins (built with tests; sandbox CI pending)

`tests/hub-execution/v6884-gate-f-path.ts`. Stand-ins: the provider, GitHub (a local bare repository with an actions stand-in) and the dialog seam. Not stand-ins: the sheet's rules, `approveBuild`, the publisher's grant and push, the Hub's settle code, the classifiers.

The main case runs, in order:
- A fixture repository of 2,100+ files, so the pack is over the cap.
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
- Reload during the CI wait: today's behaviour is asserted and named. After the reload no CI receipt is recorded, and `draftPrOffer` says "No sandbox CI run has finished for this job yet." even when CI turns green. This is Gate G1, built in session 5. The reload is simulated (jobs replaced by a JSON copy), not a real page reload.

## F2. build-1: decided, to be built in session 5

The kickoff asks for a real, no-model rehearsal. The product has no path that makes a change without a model, so a page-level build-1 needs a product feature. Ty chose the smaller one below the page (12-01 [T]).

**Decided: build-1 below the page.** The probe drives the launcher's publisher itself, like `build-0` (which stops at the dialog):
1. Stage.
2. The real grant dialog.
3. A wip push of a fixed harmless change (one line in a new file under `docs/build-contract/v6.8.8.4/rehearsal/`; no code).
4. The real CI run on the VM.
5. The real draft dialog.

It reports counts and codes only and names the first failing step. At the end Ty closes the draft and deletes the branch on github.com (the grant does not allow LocAI to delete). Cost: $0 in model spend; one CI run on the VM. It proves the publisher, the dialogs, the VM and the token. It does not prove the sheet, the Hub's job engine or the page's record. The typo job in Ty's step 3 covers those with a real job. F1's fixture covers them with stand-ins.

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

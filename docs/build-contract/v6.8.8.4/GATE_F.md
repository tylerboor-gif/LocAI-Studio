# Gate F: the whole path, rehearsed (session 4)

**Checkpoint 3: not ready. build-1 is not built (F2 stopped for Ty's design decision, see below).** Nothing here is verified on Ty's Mac. These steps replace GATE_D's owner steps (F3).

**Do not start the Neon job until build-1 exists and passes.** The kickoff says build-1 first, then the Neon job.

## Ty's steps (when Checkpoint 3 is ready)

1. Start the CI VM. Pull the branch in GitHub Desktop, then run `npm install`. Restart LocAI.
2. **build-1.** NOT YET AVAILABLE. It waits for your answer to RESUME question 1 and for session 5. Do not go on to step 3 until it passes.
3. The live Gemini 4 Neon job ($2 a job, $6 in all, at most three attempts).
   1. Hub > Squad > New models > Gemini 4 Neon. Ask TIA to gather the facts (free). Check them: id `gemini-4-neon`; $3.00 input, $15.00 output, $0.15 cached input per million tokens; one 1,048,576-token window; 65,536 output tokens by default; thinking low, medium, high (default) and xhigh, with "minimal" and a thinking budget rejected.
   2. **Confirm** the price. **Mark ready**.
   3. Press **Integrate with the Hub**. The one box opens with the ask, the acceptance lines (Neon's gaps, the completeness test last), the brief attached, "LocAI's code" on, and the crew seat by seat.
   4. Press **Start**. It is a paid planning turn; the estimate is on the button.
   5. When the plan arrives the button reads "Open the sheet · nothing is spent yet". Press it. Read the sheet: the commit and branch, what is left out, "Checked on your CI Mac". On this lane the sheet now says what it pushes and shows no file-limit refusal.
   6. Set the limit to $2 and **Approve**. macOS dialog 1 appears.
   7. Watch the thread: the plan, the writer turns, the push, the CI run on the VM (about 25 minutes on your VM), and the checker's read. If you close the page, today's build does not recover the job on reopen (Gate G1, carried). Keep the page open.
   8. When CI is green, press **Open draft PR**. macOS dialog 2 appears.
   9. On github.com read the draft pull request's changed files. **Ready for review**, then **Merge pull request** (into the build branch, not `main`).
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

- **Dialog 1, the publishing grant.** Scope JSON: `kind: "publishing-grant"`; `repository`; `issue` (null for this job); `jobId`; `branch: locai/job-<id>`; `baseSHA`; `lane: ci-verified`; `environmentId: null`; `allowedPaths`; `dependencyChanges` (false unless you granted it); `spendLimitUSD` (2); `egress`; `expiresAt`; `contractSHA256` and `contract`; `scripts`; `spendDisclaimer` ("Declared metadata only: provider spend is governed by existing economic authority and approved Unknown exposure, not a hard billing cap enforced by this publisher."); `effect: "Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write."`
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
- Reload during the CI wait: today's behaviour is asserted and named. After the reload no CI receipt is recorded, and `draftPrOffer` says "No sandbox CI run has finished for this job yet." even when CI turns green. This is Gate G1, carried to session 5. The reload is simulated (jobs replaced by a JSON copy), not a real page reload.

## F2. build-1: stopped for Ty's design decision

The kickoff asks for a real, no-model rehearsal on Ty's Mac, on the product's own path, with no test seam in the job path. If that needs a writer stand-in in product code, stop and write the design. It does. Nothing was built.

**What was found.** The product has no path that makes a change without a model:
- The Hub's replay of a saved output (`recoverableOutput`, `hub.ts`) re-settles a task whose worker already ran. It needs the task's saved result and output checkpoint (hashes of the files written, and the input fingerprint). A fresh job has neither. So the first writer turn is always a model call.
- Planning (Start) is a model call. On a repository job the checker that reads the diff is a model call on another provider (`diffReviewer`). `$0` verification (`zeroCostVerification`) marks that check BLOCKED, not skipped.
- There is no owner-written change in the Hub. No seat, task or tool lets Ty supply the change himself.

**Default design, for Ty's yes or no: "Use my own change" on a repository job.** A real feature, not a test seam.
1. In the one box with "LocAI's code" on, Ty attaches a patch file (unified diff) and chooses "Use my own change" instead of a crew. Start makes a repository job with one task, written by Ty (a seat `owner`, no provider, $0), and no planning call. The patch is the task's output.
2. The launcher applies the patch to the job's contained copy through the same write path and path rules a writer uses (`healTool` `workspace_edit`; `allowedPaths`, dependency rules, secret scan). That records the task's output checkpoint. From there the job is on the existing path: the sheet, the grant dialog, the wip push, the CI wait, the draft dialog.
3. The checker: a model does not read the diff of a change Ty wrote, unless he seats a reviewer. The draft says "No independent check: you wrote this change" (with G5's one summary). The CI run is the check.
4. build-1 is then a probe like `hub-build`. Ty starts "Use my own change" with the fixed rehearsal patch the probe writes (one line in a new file under `docs/build-contract/v6.8.8.4/rehearsal/`; harmless; no code). He approves the sheet and both dialogs. The probe reads the page's row (counts and codes, first failing step named). At the end Ty closes the draft and deletes the branch on github.com (the grant does not allow LocAI to delete).
- Cost: $0 in model spend; one CI run on the VM.
- It also gives Ty a governed way to push a hand fix through the same lane, which today needs GitHub Desktop.

**Alternative (smaller, no product change): build-1 below the page.** The probe drives the launcher's publisher itself, like `build-0`: stage, the real grant dialog, a wip push of the fixed change, the real CI run, the real draft dialog. It proves the publisher, the dialogs, the VM and the token. It does not prove the sheet, the Hub's job engine or the page's record (F1's fixture covers those with stand-ins). It is not "the product's own path", so it is not the default.

**Question for Ty:** build "Use my own change" in session 5, with Gate G's remaining items (G1, G2, G5) before the Neon job? Default: yes. (Also in RESUME.)

## F3. GATE_D's owner steps are superseded by this file's steps.

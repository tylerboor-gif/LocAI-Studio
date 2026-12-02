# v6.8.8.4 "Turn": session 5 kickoff (Ty, 2026-12-01)

Saved as given. This message wins over SESSION_4.md, GATE_E.md, GATE_F.md, GATE_GH.md and BUILD_STATE.md where they differ.

---

Continue LocAI v6.8.8.4 "Turn" on `claude/tender-brahmagupta-9an06v` (tip `8a6be67c` when this was written).

Read `docs/HOUSE_RULES.md`, `RESUME.md`, then in `docs/build-contract/v6.8.8.4/`: `SESSION_4.md` (Gates F and G), `GATE_E.md`, `GATE_F.md`, `GATE_GH.md` and `BUILD_STATE.md`. This message wins where they differ. Save it as `SESSION_5.md` and push.

This session builds five things and stops: CI time first, then G2, G1, G5 and build-1 (below the page). Nothing else. Then Checkpoint 3.

The tip moved after this was first written: `8a6be67c` (a CI fix by session 4). Read its sandbox CI run (46700969284) first.

**Order:** CI time → push → G2 → G1 → G5 → build-1 → push → CI green → stop for Checkpoint 3. (build-1 reads CI through G2 and G3, so it comes last.)

## CI time: first, because every later push pays for it

Ty [T, 12-01]: "I thought that was getting fixed in .4, not .5? ... this is painful." He agreed the CI speed items for .4 on 11-30. Session 4 built one of three and carried the rest to .5; that is reversed. Sandbox CI has taken 22 to 30+ minutes on every push of this build, and most of this build's gate pushes went red first, each costing a second full run.

- **The F1 fixture costs four minutes and its fix was longer waits.** On run 46692628513 `tests/hub-execution/v6884-gate-f-path.ts` took 254 s on the VM and failed "timed out waiting for the plan landed" (30 s). `8a6be67c` raised four waits to 180 s each and trimmed the fixture from about 2,100 files to about 2,010. A longer wait is not a fix. Find what is slow on the VM (staging and hashing about 2,000 files is the first suspect) and say so with numbers. Only the cap case needs a repository over 2,000 entries; the rest of the path does not. If staging 2,000 files is slow in the product too, that is a product finding: report it, with the time on the VM.
- **Run the quick lane in several processes at once.** Session 4 found the runner synchronous throughout (`spawnSync` in `run-bundled-test.mjs` and `quick-lane.mjs:327`) and called it a rewrite. Do not rewrite the runner: split the lane's computed file list into shards and run one lane process per shard at the same time, from the sandbox stage. Measure on the VM by pushing: report the VM's core count, the lane's time before (1,217 s and 1,354 s on the last two full runs) and after, and any test that fails only when run beside others. Tests that cannot share the machine (Swift builds, fixed ports) go in a serial shard, each named with its reason.
- **Budget.** Put the lane's time and its five slowest files in the receipt's summary line so a slow test is seen the day it lands. The slowest today: the F1 fixture 254 s, `recovery-review/owner-decision.tsx` 98 s, `surface-parity/gemini-surfaces-projects-ledger.tsx` 75 s.
- **Time box:** if two pushes have not brought the full lane under 10 minutes, write what you measured in RESUME.md and go on to G2; do not spend the session here.

**Rules, as before:** you write code; Sonnet subagents read and map code, run tests, write and register tests, write the paperwork and read CI; never merge; never dispatch the grid before Gate Z; no bolted-on fixes; do not integrate Gemini 4 Neon by hand. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole. Before each push: `npx tsc -b` and the quick lane's own computed list (house rule 20).

Three rules from session 4's faults:
- A push that carries code does not end on a `[skip ci]` commit. Session 4 pushed code five times and sandbox CI ran once, at the end.
- Do not end your turn while a subagent is still working. Ty read a status note as "done" twice.
- "Done" means two things Ty can check: a green sandbox CI run number on the tip, and RESUME.md opening with his Checkpoint 3 steps. If the work will not fit, stop at a gate boundary with CI green and say which items are left.

## What session 4 left (checked by the planner in the code at `156e3a4f`)

- **Built:** E1 (`sheetApproveBlock`, `hubBuild.ts:334-339`: the cap applies only off the CI lane), E2 (a permanent `gemini-4-unwired-fixture`, with a before and after world), E3 (the probe takes the head from the grant; `MERGED_AS_RECORDED_MODEL_PROVEN`), F1 (the no-ticket path with stand-ins), G3, G4, G6 (`repairLimitOf`), H1 (Export lists JSON first), H2, H3's stop on a failed typecheck.
- **Not built:** build-1, G1, G2, G5, and the quick lane running several files at once (now first in this session).
- **Ty's decisions [T, 12-01]:** build-1 is the smaller rehearsal below the page; "Use my own change" is a .5 idea, not built now; the product path is rehearsed by a real one-line typo job with a $0.50 limit; G1, G2 and G5 are built before the Neon job.

## G2. What ran, shown as what ran

- `ciRun` reads the workflow's conclusion and its steps (`publisher.mjs:482-515`). The workflow runs the whole probe stage in one step, so a check that did not run is invisible and the run reads green.
- The sandbox receipt already leaves the VM two ways: printed in the job log between `===== LOCAI SANDBOX RECEIPT JSON BEGIN =====` and `END` (`.github/workflows/sandbox-ci.yml:149-151`), and uploaded as the artifact `locai-sandbox-<sha>-<run>` (`:160-162`). The publisher can already read a job's log (`service.jobLogTail`, `service.mjs:59`, used at `publisher.mjs:510` for red runs). Use one of the two; say which and why in GATE_GH.md. GETs only.
- Check the receipt before trusting it: its commit is the candidate's, its stage is `sandbox-ci`, it is `VALID`.
- Carry each check's result (passed, failed, not run, not applicable) into the job's CI receipt, the checker's context and the summary in G5. A receipt that cannot be read is "evidence missing", shown as that; it is not green and it is not red.
- Fixture: the real shape of run 46470632142 (every GitHub step succeeded; the receipt had 7 pass, 0 fail, 2 not run), and a missing-receipt case.

## G1. Reopening recovers the job

- `recordRemoteReceipts` returns nothing unless the lane is remote-verified (`hubBuild.ts`, the function's first check); `draftPrOffer` on the CI lane needs a saved CI receipt; the receipt is written only after `ciVerifyCodeChange`'s poll returns (`hubCiLane.ts`). So closing the page during the CI wait (about 25 minutes on Ty's VM) strands the job.
- A reply lost after the grant is reported as a refusal (`grantFor`'s catch), and a second try meets `ALREADY_GRANTED`.
- The publisher already has a read-only `status` action (`publisher.mjs:710`); the older panel uses it (`IssueJobPublishing.tsx:56`). On reopening a job, and after any uncertain reply, read it: match the grant to the approved scope, base, plan and expiry; match the push and the CI run by commit; restore the job's state and offer the next valid step. A grant with different terms goes back to the sheet.
- Proof, in F1's fixture: (a) the reply after the grant is dropped; (b) the page closes after the push and before the first CI result. Each recovers the same job with one grant, one push and no extra writer call. Replace F1's "today's behaviour" assertion for the reload case with this.

## G5. One summary of the candidate

- `draftPrOffer` does not look at the checker's verdict. The commit and pull request text say "Model/cost: Unknown" (`publisher.mjs:406`, `:607`).
- One summary, built once and used by the job thread, the draft dialog's scope and the pull request body: the head commit, the writer that ran (G4's record), CI coverage from G2, the checker's findings, and the recorded spend with its basis.
- A green build with a blocking or missing review may still be offered as a draft, and says so. The ordinary "ready" wording is for a candidate whose required checks all passed.
- Tests: the same commit with a passing review and with a blocking one.

## build-1: the path below the page, real, with no model call

A probe like `build-0` that goes on past the grant. It runs on Ty's Mac from the terminal. $0: no provider call.

1. Stage the job's copy from the folder's commit, as `build-0` does.
2. The publisher's `authorize` on the CI lane with real owner presence: macOS dialog 1 appears and Ty approves it.
3. Apply one fixed, harmless change in the contained copy: one line in a new file under `docs/build-contract/v6.8.8.4/rehearsal/`. No code.
4. The publisher's `checkpoint` as a work-in-progress push to the job's own `locai/job-…` branch.
5. Wait for the sandbox CI run on that exact commit, through the same functions the Hub uses (`ciVerifyCodeChange`'s read, with G2's per-check results and G3's "no access" distinction). Say on screen how long it has waited.
6. The draft pull request to the build branch: macOS dialog 2 appears and Ty approves it. Read it back.
7. Report counts and codes only, and name the first step that failed. At the end tell Ty to close the draft and delete the branch on github.com (the grant does not let LocAI delete).

- Use the product's own modules for every step (publisher, `hubCiLane`, the changed-path rules). No copies of their logic in the probe.
- It proves the two dialogs, the push, the VM, the token's Actions read, the CI read and the draft. It does not prove the sheet or the Hub's job engine: F1's fixture and Ty's typo job do. Say that in the probe's own description.
- Codes for each way it can stop, including: the token cannot read Actions; no CI run started for the branch; CI red; the dialog was declined or timed out; the branch already exists.
- Unit-test the classifier with synthetic rows, as `build-0` and `hub-build-pr` do.

## Stop for Checkpoint 3

RESUME.md and the top of GATE_F.md open with Ty's steps, exact commands one per line:

0. Start the CI VM. Pull in GitHub Desktop. `npm install`. Restart LocAI. One time: add **Actions: Read-only** to the "LocAI publisher" token (nothing is removed).
1. build-1, with what each of the two dialogs will say and what to delete afterwards.
2. The typo job from the Hub's one box: "LocAI's code" on, "Fix a typo in a code comment in src/utils/hubCost.ts", limit $0.50; through the sheet, both dialogs, CI, the draft; he merges or closes it.
3. The Gemini 4 Neon job from the New models card: $2 a job, $6 in all.
4. After the merge: pull, restart, one message to Neon in Interact, then the closing probe.
5. Export each job's diagnostics. If any step fails he stops and sends the export.

## Gate Z

As PLAN.md has it, after Ty's results, in whichever session has room. CLOSEOUT.md carries a numbered list of what only Ty can verify.

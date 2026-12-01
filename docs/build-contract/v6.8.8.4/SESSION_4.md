# v6.8.8.4 "Turn": session 4 kickoff (Ty, 2026-12-01)

Saved as given. This message wins over PLAN.md, GATE_C.md, GATE_D.md, SESSION_3.md and BUILD_STATE.md where they differ.

---

Continue LocAI v6.8.8.4 "Turn" on `claude/tender-brahmagupta-9an06v` (tip `5f09d2ca`; sandbox CI green on `1d2655e6`).

Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.4/PLAN.md` (Gate Z), `GATE_C.md`, `GATE_D.md`, `SESSION_3.md` and `BUILD_STATE.md`. This message wins over all of them where they differ. Save it as `docs/build-contract/v6.8.8.4/SESSION_4.md` and push.

**What this session is for.** The Hub's repository job has never run past the first macOS dialog. Ty stopped before the paid Gemini 4 Neon job and three faults were found that would each have failed it. His ruling [T]: "I don't want to attempt this milestone by running a workaround procedure. That's a gap that needs fixed." This session makes the whole path true, proves it at no model cost, and only then hands Ty the real run.

**Order:** Gate E (the three blocks) → Gate F (the whole path, rehearsed) → push → Gate G (truth during and after the CI wait), if room → Gate H (small correctives) → push → stop for Checkpoint 3 → Gate Z.

**Rules, as before:** you write code; Sonnet subagents read and map code, run tests, write and register tests, write the paperwork and read CI; push every gate; never merge; never dispatch the grid before Gate Z; no bolted-on fixes; do not integrate Gemini 4 Neon by hand. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole. Questions for Ty go in RESUME.md, each with your default.

Two changes to how you test before a push:
- Typecheck with `npx tsc -b`.
- Run the quick lane's own computed list for your diff (`scripts/quick-lane.mjs`), not a hand-picked set. All four gate pushes this build failed CI on a test pinned to code the gate replaced.

Every finding below was read by the planner in the code at `5f09d2ca`. The line numbers are where it was seen. If a line has moved, find it; if a finding is not there, say so in RESUME.md and stop on that item.

## What Ty saw on `5f09d2ca` (12-01)

- `turn-1`: 6 of 6 sentences matched, `echoTurnsAnswered` 0, `echoTurnsRouted` 0, 1 interruption stopped in 2 ms, median first sound 2,087 ms. One split (38 ms of a reply sounded in a two-second pause). Voice needs nothing more in .4.
- The sheet: the button reads "Open the sheet · nothing is spent yet"; the crew line names the CI Mac as checker. Both as built.
- The sheet also read "2,086 of 2,000 entries · 25.2 MB · over the limit: untick a folder before a remote check can run" with "Checked on your CI Mac" chosen.
- His answers to SESSION_3's questions: 1 yes, but only after two clean `turn-1` runs (this is the first); 2 yes; 3 keep in .4 (he wants a smoother bridge, later); 4 yes; 5 yes.

## Gate E: the three blocks

**E1. The remote file limit gates the CI Mac lane.**
- `approveBuild` refuses an over-limit pack on every lane (`hubBuild.ts:358`); `ci` is computed at `:352` and not consulted. The limit is the remote transfer cap (`scripts/heal/codeMap.mjs:31`, 2,000 entries; `remote-lane.mjs:43`). The CI Mac lane sends no pack: the change is pushed to a branch (`egress: 'github-source-only'`, `hubBuild.ts:412`).
- The repository has 2,628 tracked files; the default pack counts 2,086. So Approve is refused on the default lane for every repository job.
- The sheet shows `HubPackList` ("What a remote check receives", `HubPackList.tsx:20`) under "What is sent" on every lane (`HubBuildSheet.tsx:79`).
- Fix it where the lanes differ, once: on the CI Mac lane the sheet says what that lane does (which branch is pushed, that nothing else leaves, who checks it) and the transfer cap does not apply. What a checkpoint may change (`allowedPaths`) is still Ty's to set there.
- Name why `build-0` did not catch this, in GATE_E.md.

**E2. The completeness suite requires Neon to stay unwired (Astra's H9).**
- `tests/exact-models/v6884-integration-gaps.ts:75-80` asserts the real `gemini-4-neon` has six gaps, is on no roster, is not grandfathered and has no request-shape test. Lines 95-101 and 110-114 also use it as the unwired example. The suite is registered (`src/utils/bench/suites.ts:376`) and is the job's own acceptance line.
- So a correct integration turns the job's CI red.
- Give the missing-state cases a permanent unwired fixture model that no job will integrate. Feed explicit gap lists to the presentation and registry-file cases. Keep the production roster invariant, the shrink-only grandfather list and the real request-shape evidence.
- Proof: the same suite, unchanged, passes on a before and an after fixture pair: before finds the missing pieces; after reaches zero gaps with the roster entry and the request-shape test present; an after with one wire-up left out fails.
- Carbon and Hydrogen have the same trap at lines 67-72 for the day their disagreement is fixed. Fix it now.

**E3. The closing probe rejects the documented success (Astra's H10).**
- `scripts/probe/probes/hub-build-pr.mjs:35-66`: fails `JOB_NOT_FROM_A_TICKET` unless `fromTicket`; requires a head matching `locai/issue-<n>-job-…`; fails `PR_ALREADY_MERGED`. `hub-build-run.mjs` waits for a job "that started from a ticket". Stage `hub-build` runs both (`probe-list.json:1209`). GATE_D's steps run it after merge, on a job with no ticket, whose branch is `locai/job-<id>` (`hubBuild.ts:415`).
- Keep the ticket coverage. Take the expected head from the job's publishing grant. Record the draft when it is opened; after merge, reconcile the same pull request by number, head, target and the commit CI tested. Keep the model id and the after-restart Interact result with that job's evidence.
- Tests: a no-ticket job passes; a wrong head fails; a ticket job still passes; a merged pull request that matches the recorded draft passes.

## Gate F: the whole path, rehearsed at no model cost

`build-0` stops where the grant dialog would open (`scripts/probe/probes/build-0.mjs:1-14`). Nothing after that point has ever run: Approve, the writer, the push, the CI wait, the checker, the draft, the merge, the probe. All three blocks above sat there.

1. **In CI, a fixture of the whole no-ticket sequence.** From "Integrate with the Hub" to the reconciled pull request, with stand-ins for the provider, GitHub and the dialogs: start with the model brief, the sheet's Approve on the CI Mac lane with the repository at its real size, the grant, a writer turn that makes a fixture model's integration, the push, a CI result read for that commit, the checker's read, the draft, the merge, and E3's classifier on the result. Include: a red CI run, a wrong head, and a page reload during the CI wait (Gate G decides what that case must show; if Gate G does not fit, assert today's behaviour and name it in GATE_F.md).
2. **On Ty's Mac, `build-1`:** the same path, real, with no model call. The real sheet, the real grant dialog, a real push to a rehearsal branch, the real CI run on the VM, the real draft pull request dialog. The change is a fixed, harmless one that needs no model. At the end the draft is closed and the branch removed, by Ty or by the publisher's existing rules, never by a force or a delete the grant does not allow.
   - It must use the product's own path. If it needs a writer stand-in inside product code, stop and write the design in RESUME.md first: Ty will not take a test seam bolted into the job path. The Hub's existing replay of a saved output is the first place to look.
   - It reports counts and codes only, like `build-0`, and names the first step that failed.
3. GATE_D's owner steps are rewritten around this: `build-1` first; the Neon job only after it passes.

## Gate G: truth during and after the CI wait (if the session has room; else it moves to .5 whole)

The CI run takes about 25 minutes on Ty's VM. He will close the page.

- **G1. Reopen recovers the job (H5).** `recordRemoteReceipts` returns nothing unless the lane is `remote-verified` (`hubBuild.ts:438`); `draftPrOffer` on the CI lane needs a saved CI receipt (`:476-478`); the receipt is written only after the poll returns (`hubCiLane.ts:55-66`). A lost reply after the grant is reported as refused (`grantFor`'s catch, `hubBuild.ts:417`) and a second try meets `ALREADY_GRANTED`. On reopen or an uncertain reply, read the publisher's existing status for the job: match the grant to the approved scope, base, plan and expiry; match the push and the CI run by commit; restore the state and offer the next valid step. One grant, one push, no extra writer call.
- **G2. What ran, shown as what ran (H2).** `ciRun` reads the workflow's conclusion and its steps' conclusions (`publisher.mjs:482-500`); the workflow runs the whole probe in one step, so a probe that did not run is invisible and the run reads green. Carry the sandbox receipt's own per-check results for that exact commit and run into the job, the checker and the draft's text: passed, failed, not run, not applicable, evidence missing. Missing evidence is not green.
- **G3. No access is not "still waiting" (H3).** The poll turns any error into "no run yet" (`hubCiLane.ts:57`) for up to 40 minutes (`CI_WAIT_MS`). Keep the publisher's reason; retry a passing fault a bounded number of times; show a definite refusal at once with its remedy (the token's Actions permission).
- **G4. The checker is independent of the writer that ran (H6).** `hub.ts:5781` excludes the provider of the task's assigned role; a replaced writer is recorded on `task.workerOverride` (`hub.ts:354`). `repositoryCrew` keeps only the Lead and writing seats (`hubCiLane.ts:75`), so a read-only reviewer Ty seated is dropped while `diffReviewer` prefers exactly such a seat. Bind the check to the writer recorded for that revision; keep a seated reviewer; say before any spend whether the crew can supply an independent check.
- **G5. The draft says who and what (H7).** `draftPrOffer` does not consult the checker's verdict; the commit and pull request text say "Model/cost: Unknown" (`publisher.mjs:406`, `:607`). One summary of the candidate, used by the thread, the dialog and the draft: the head, the writer that ran, CI coverage from G2, the checker's findings, the recorded spend with its basis. A green build with a blocking review may still be offered, said as such.
- **G6. Zero repairs means zero (H8).** `hubCommands.ts:149`: `maxRepairs: job.settings.maxRepairs || 2`. Use the unset default only when unset; show the limit in force on the plan. Tests for 0, 1 and unset.

## Gate H: small correctives

1. Export defaults to JSON [T]: "Let's switch that Export button to default to JSON format." `TaiTranscriptHistory.tsx:43` lists markdown first.
2. The sheet's wording. "Start a new job from the ticket so its copy matches" on a job with no ticket (`hubBuild.ts:48`). "No Anthropic text model is available to do the writing." shown under the CI Mac choice (`hubBuild.ts:223`): say it where it applies.
3. CI speed [T agreed]:
   - The sandbox stage stops when the typecheck fails (on `2167ac19` it failed at 26 s and ran 24 more minutes).
   - The quick lane runs its files several at a time on the VM, if you measure it safe (it took 1,217 s one at a time; `quick-lane.mjs:327`). Report the before and after.
   - The pre-push rule above goes into `docs/HOUSE_RULES.md`.

Push. Stop for Checkpoint 3. Ty's steps at the top of GATE_F.md, in order: start the VM, pull, `npm install`, restart; `build-1`; then the Gemini 4 Neon job from the New models card ($2 a job, $6 in all), with what each dialog will say; the Interact message after restart; the closing probe; export the job's diagnostics. If any step fails he stops and sends the export.

## Gate Z

As PLAN.md has it, after Ty's results. CLOSEOUT.md carries a numbered list of what only Ty can verify.

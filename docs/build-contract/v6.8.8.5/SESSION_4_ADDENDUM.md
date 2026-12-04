For the session 4 builder (Opus), after its compaction. Paste this whole file and attach the three files named under "Attachments". Save it as docs/build-contract/v6.8.8.5/SESSION_4_ADDENDUM.md in your next paperwork commit. Where it differs from SESSION_4.md, this wins.

First
Re-read RESUME.md and SESSION_4.md (you were compacted).
Do not lose Gate P. Commit what you have now with [skip ci]. Then do Gate F1 below before finishing Gate P, because Ty is waiting on it.
What happened on Ty's Mac (job job_mx7mlc44_6mv6, 12-03 evening ET)

Read by the planner from Ty's full export of 12-04 13:37 UTC, his screenshots, GitHub and the code at c0f101c2.

Ty pressed "Accept what is written" on task 1 (your Gate 0 choice). Task 2 ran 4 turns. The Hub pushed 836a5967; sandbox CI run 47249206037 failed ("9 passed, 1 failed: ci-quick-lane (TESTS_FAILED), 5 not applicable").
One automatic repair was given the failing check by name, added one row to tests/exact-models/gemini-capability-authority.tsx in 48 seconds for $0.34, and the Hub pushed 5d128f07. Run 47250958988 green ("10 passed, 5 not applicable"). First green CI run on LocAI code a Hub job wrote. Gates R and 0 worked as built.
Lead review "achieved". Job done, waiting on Ty's Accept. Spend $5.52 against a plan estimate of $1.92.
Then the Job tab: "Draft pull request not approved. The draft pull request was not prepared. The folder this job was staged from has moved since (it was at 9b59a30, it is at c0f101c). Start a new job so its copy matches." No pull request exists.
A trial merge of 5d128f07 into c0f101c2 conflicts in 8 files, because Gate M moved the same facts into one record: geminiArgonContract.ts, geminiPricing.ts, geminiProfiles.ts, gemini.ts, modelCapabilities.ts, modelContract.ts, modelIntegration.ts, docs/TEST_DISPOSITION.md.
Gate F1: a target that only moved forward does not cancel the draft

Read in code by the planner:

The refusal is the page's, not the publisher's. baseCheck (hubBuild.ts:53-65) refuses when the folder's head differs from the head recorded at staging (:58), and also when GitHub has commits the folder does not (relation !== 'same', :64). So an open job is stranded by Ty pulling or by any push of yours to the build branch. Both happen in every build.
openDraftPr (hubBuild.ts:703) calls that same check. So does checkBaseForPlan before planning.
The publisher's previewPR (publisher.mjs:727-739) needs only that the target exists on GitHub and the job branch's tip is the head it pushed, then the CI gate for that head. approvePR (:824) needs the target's tip unchanged between preview and approval. Neither requires the target to still be at the grant's baseSHA.
The comment above baseCheck gives the reason for the strict rule: a draft into a different branch would carry that branch's whole difference. A draft into the same branch after it moved forward carries only the job's change.

Build:

For the draft only (not for planning, which stays strict because nothing is spent yet): when the recorded head is an ancestor of the target's tip on GitHub, the draft is offered. A different branch, a detached head, or a target that is not a descendant are refused as today.
The draft says the truth in its summary and in the macOS dialog: the commit CI checked, the commit the job was staged from, how many commits the target has moved since, and whether GitHub reports the pull request as mergeable or conflicting once it is open (read it back; say "not known yet" while GitHub computes it).
A draft whose target moved is never called ready. Its caveat line says CI ran on the older commit.
Walk it: the target moves during planning, mid-turn, during the CI wait, after green, and between the preview dialog and approval (BRANCH_MOVED at :824: say what Ty sees and that pressing again works).
Tests from this job's shape: green candidate, target 34 commits ahead, same branch. And the three refusals that must remain.

Push F1 by itself. RESUME opens with Ty's steps, all at $0:

Pull the branch. Restart LocAI. No npm install unless you changed the package files; say which.
Open the job "Integrate gemini-4-neon…" ($5.52). If it says the grant has ended, "Renew the publishing grant" (macOS dialog).
Press "Open draft PR…". Approve the macOS dialog.
Send the pull request link. Do not merge it and do not resolve conflicts on GitHub.

If the draft cannot open for a reason you could not see from the code, stop and say so; Gate N goes ahead either way.

Gate N: the Hub's Neon work lands on the build branch

Ty's ruling [T, 12-04]: the finished Neon work is not thrown away; you bring it in. This lifts "do not integrate Gemini 4 Neon by hand" for this one merge only. You add no Neon fact and change none.

Merge origin/locai/job-job_mx7mlc44_6mv6 into the build branch so the Hub's commits stay in history under their own author. If the Hub's draft from F1 is open, this merge is what completes it: GitHub marks it merged when its head is in the target. Say in GATE_N whether it did. If a commit-message or preflight rule refuses those commits, say which and propose the nearest way that keeps the authorship visible.
Resolve the conflicts into Gate M's shape. Neon is one record in src/data/geminiArgonContract.ts carrying its price periods, roster line and request-shape test path. Rows the Hub wrote by hand elsewhere go where the record now derives them. Facts, sources, dates and the unknowns list stay exactly as the Hub wrote them.
Keep the Hub's test tests/provider-wire/v6886-gemini-neon.ts and its row in the capability-authority test. Say if its file name (v6886) breaks a naming rule; default is leave it.
Proof: zero integration gaps for gemini-4-neon with nothing grandfathered; price resolves to the Hub's $3 in and $15 out with its source and date; M1 and M2 still pass.
GATE_N.md says, file by file, which lines are the Hub's and which are your resolution.
Ty's step after the green run: pull, restart, send one message to Gemini 4 Neon in Interact, and say what the New models card then reads. Give the cost of that one message.
Gate T: the screen, the export and the draft agree on who checked the change

Read in code by the planner:

Accept is acceptArtifact (hub.ts:7321). It is allowed only when artifactReviewReadiness says ready, or when a warning may be overridden. On acceptance it records the producer's outcome as succeeded (which feeds the Squad's ranking), resolves mapped tickets, and completes the job. It does not open the draft.
The export computes the same readiness (hubDiagnostics.ts:45) and says: ready: false, canAcceptDespiteWarning: false, verifierTaskIds: [], and c1 to c7 "NOT EXERCISED — No independent evidence for this artifact revision". That line is written when no acceptance evidence matches this artifact's id, revision and content hash (hubLifecycle.ts:329-333).
Ty's Job tab shows c1 to c7 each "Pass" with a line of evidence, then "Lead review · achieved". The header says "1/1 verified". The crew line says "your CI Mac checks each change and Gemini reads the diff"; the Gemini seat's only task was the first mapping task. The Lead read a diff cut at 24,000 of 41,843 characters.

So by the record, a job that passed CI and the Lead's review cannot be accepted, while the screen offers Accept and shows seven passes. Ty will press Accept once and report what it says.

Build, at the cause:

Name why the seven passes on screen are not evidence for revision 18 (which revision or hash they were recorded against; whether a code change carries a content hash at all). Fix it where the evidence is recorded, so a judged revision is the accepted revision.
One statement of who checked what, the same on the Job tab, the header, the export and candidateSummary: the CI checks by count (passed, failed, not applicable), who read the diff and how much of it, and what nobody checked. The crew line says what the crew did.
If an independent reader on another provider was meant to run and did not, name why and fix it where it is decided.
"Checks 15 of 15 passed" was 10 passed and 5 not applicable. Say it that way.
Every task.output-checkpoint in this export reads "0 file(s) · durable" after tasks that wrote files. Say whether that is a wrong label or a wrong record.

The planner did not check the working audit's H6, H13 and H14 against the code at this tip. A subagent does, and GATE_T lists each as fixed, still true, or not applicable.

Gate F2: bringing a job's change onto a moved target (design only)

F1 opens the draft; it does not remove conflicts. Read in code: the grant is bound to one baseSHA and base fingerprint (publisher.mjs:295-297, :347-348), every checkpoint is built from a scratch checkout of that commit (:488) and refused if the staged base differs (:446), and the job branch only moves by a non-forced update from the last head (:572). So re-basing a job means new grant terms and a second staging. Do not build it this session. Put in GATE_T's report two or three designs with their size and your default; Ty rules whether it is .5 or .6.

Order

Commit Gate P as it stands → F1 (push, tell Ty) → finish Gate P (push) → N (push, tell Ty) → T → G → D → X → close. A finished gate does not wait behind another gate.

Ty's next paid checkpoint (replaces "a two-model job in one run")

After F1 and N are on his Mac: GPT-6.2 Sol and GPT-6.2 Astra, in one job, started by Ty from the New models card [T].

TIA gathers each model's facts (free; say the private-cloud call count). Ty confirms prices and marks both ready.
Give him the estimate from real turns, not scripted ones, and the spend limit to pick.
Until F1 is on his Mac, hold every push to the build branch while his job is open, and tell him not to pull. After F1, say plainly that pulling or your pushes no longer cancel the draft.
Pass or fail he sends the pull request link before merging and the full export.
Answers to your questions
Q13: answered 12-03 (RESUME has it).
Q14: both audits are attached. Check the discovery and registry claims in Gate D as planned.
Q15 (IDLE_TURNS_STOP = 2): keep.
Q16 (five-cent gap) [T]: not in this build. Ty's writers are now Claude, so there is no fresh OpenAI console figure to compare. Gate P keeps the price modes and the "derived from token counts" label. Record the gap as untraced in CLOSEOUT's carried list.
Q17: Ty added the host to your environment. Try docs.x.ai again. If it still does not resolve, Grok 4.7 keeps its record's rates, marked not re-checked.
Q6 to Q9: stand as RESUME has them.

Put new questions in RESUME with a default. Ty's silence means the default. Ask only what changes what you build.

Attachments (from Ty)
locai-hub-diagnostics-full-Integrate_gemini-4-neon_-2026-12-04-13-37-53.json
LocAI_Hub_and_TIA_working_audit.md
locai_architecture_audit_build_supplement_v6_8_8_4.md
Unchanged

Every rule in SESSION_4.md: nobody works on Ty's Mac; no one-off fixes; pushing; rehearsal seats from a real export's tool log; walk each decision point as a real model, a hidden page and a slow clock would hit it; costs and private-cloud call counts in every step for Ty. Ty does not read code and is new to GitHub: every step for him is a click or one command, with what he will see.

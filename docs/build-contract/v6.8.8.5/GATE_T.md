# Gate T (session 4): the screen, the export and the draft agree on who checked the change

Code: `c920a17f`. Tests and a second fix: `21b5c2ab` (a change with no diff fingerprint binds no verdict; the crew line takes what the crew did). CI: run result filled in when it ends. Nothing here was tried on Ty's Mac. Orders: [SESSION_4_ADDENDUM](SESSION_4_ADDENDUM.md). Previous gate report: [GATE_N](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_N.md).

## What was asked

Ty's job showed seven passes and "Lead review: achieved", and Accept was on offer. The export said the checks were "NOT EXERCISED". Name the cause. Make one statement of who checked what. Say whether a reader on another provider was meant to run. Say what "15 of 15" and "0 file(s) · durable" meant. Check the working audit's H6, H13 and H14. Design F2 (not build it).

## The cause of "NOT EXERCISED"

A checker's verdict is stored with the revisions it judged. The line that stamped them read those revisions from the job's **interactive artifacts only**: `hub.ts:6277` at `aeb043fb`, via `jobArtifactRecords`. A code change is not an interactive artifact. So it was never in the list.

- In Ty's export, all 14 verdict rows carry an empty list of revisions.
- Readiness (`hubLifecycle.ts:330` and `:385`) and Accept (`hub.ts:7298` and `:7329`) accept a verdict only when its id, revision and content hash match the artifact being accepted. An empty list never matches. So the answer was always "NOT EXERCISED", whatever the checker said.
- A code change also had no content hash of its own. It had only a diff fingerprint (`diffHash`). Even a stamped verdict could not have named it.
- The screen did not use the same rule. It showed the latest verdict per line whatever revision it was for. So the screen showed seven passes the record could not bind to revision 18.
- In the export: the first checker run (at 1796350816535) passed c1, c4 and c5 and failed c2, c3, c6 and c7. The second run, after the repair, passed all seven. The artifact was updated at 1796351252214.

## The fix

The fix is where the evidence is recorded, not where it is shown.

- Verdicts are now stamped from the job's **review records**, which include the code change. A code change's content hash is its diff fingerprint. So a verdict is bound to the exact change and diff it judged. The accept path reads the same records.
- A change with no diff fingerprint yet binds no verdict (`21b5c2ab`).
- On a code job, readiness and the summary count only a verdict given for the change's **current** revision and diff (`verdictsForCurrentChange`). A verdict for another revision or diff does not count.

**Ty's old job keeps its unbound verdicts.** The 14 verdicts in `job_mx7mlc44_6mv6` have no recorded revision. They cannot be re-bound safely: binding them to revision 18 would be a guess. So if Ty presses Accept on that job, it will still say "NOT EXERCISED". Its work is merged either way (PR #122, by Gate N's push at 16:03 UTC). New jobs bind.

## One statement of who checked what

One function, `checkedStatement` (`src/utils/hubCandidate.ts`). It says:

- the CI checks by count: passed, failed, not run, not applicable (with the names of the ones not applicable) and the CI run number;
- who read the diff, and how much of it ("the whole diff (N characters)" or "N of M diff characters"), and how many required lines passed;
- what nobody checked: CI checks not applicable or not run, a required line with no verdict for this revision, "the Lead's closing review did not read the diff (it read the task reports)", and "nobody has run it on your Mac".

It is used in four places, so they cannot disagree:

1. The **Job tab**, through `candidateSummaryText` ("Who checked it: ...").
2. The **header's checks label** and the **crew line**. The crew line says what the crew did, not what the plan said.
3. The **export**, as `job.checkedBy`.
4. The **draft pull request's body**.

## The reviewer truth

The planner's reading was that "Gemini's only task was the first mapping task", so the crew line was false. The export's trace shows otherwise.

- **Gemini 3.8 Flash did read the diff.** The two checker turns (the c1 to c7 batches) went to `gemini/gemini-3.8-flash`. The checker is sent the whole diff (`checkerContentFor`, with a 128,000-character envelope). The crew line "Gemini reads the diff" was true. What it did not say was how much.
- **The Lead's closing review did not read the diff.** `gpt-6.1-sol` read the task reports and the checks (`closingReviewInputs`, `hub.ts:1178`, at 3,000 characters per report), never a repository job's diff. The statement now says so.
- **"24,000" was a stored copy.** The Lead did not read a diff cut at 24,000 of 41,843 characters. 24,000 is the trace's own limit on how much of a prompt it keeps (`PROMPT_KEEP`, `hub.ts:3457`). It is the copy in the export, not what was sent.
- **An independent reader on another provider did run.** The writer was Claude (Anthropic). The checker was Gemini (Google). The Lead was GPT (OpenAI). So nothing needs fixing there. The audit's H6 is also fixed (below).

## "Checks 15 of 15 passed"

That was not "10 passed and 5 not applicable". It was a coincidence of counting. The number was one CI script check, plus the seven c1 to c7 lines restated inside the repair task's eight results, plus the seven latest verdicts: 15. The same seven lines were counted twice.

Now: the header on a code job reads the one statement's short form ("CI 10 passed · 5 not applicable · checker 7 of 7"), and a task's restated acceptance results are not counted again.

## "0 file(s) · durable"

It is a **wrong label**, not a wrong record. The record counts the job's output files (`task.producedFiles`). A repository writer's work is not a job file. It is the contained diff (`codeJob.change`). So the record was right about what it records, and the label read as "nothing was written".

The label on a repository job now names the candidate: "candidate N file(s) changed (diff XXXXXXXX) · cc_... r18 · durable".

## The publications line

The draft's body listed every push as "WIP / INCOMPLETE; receipt Unknown", even the green head. That is true of the commit message. A CI-lane checkpoint is pushed before its CI run (`hubCiLane.ts:295`), and a commit message cannot be edited afterwards. So the draft's body now says: "pushed before its CI run, then checked: sandbox CI run N green for this commit" for the head, and "pushed before its CI run; superseded by a later push" for the earlier ones. The same body also said "Checker: passing" while readiness said not exercised. That now follows the one statement.

## Audit H6, H13 and H14 (checked by a subagent at `aeb043fb`)

| Item | Verdict | Where |
|---|---|---|
| H6: reviewer independence after a writer is replaced | **Fixed** | `writerThatRan` (`hubCiLane.ts:365`) takes the override first; the diff reviewer is chosen against the writer that ran (`hub.ts:4419`, `:6263`); the repository crew keeps read-only seats (`hubCiLane.ts:352`). Residual: it binds to the task's last override, not to a record per revision. |
| H13: required checks judged | **Fixed** | A required check that did not run makes the CI verdict "incomplete" (`hubCiLane.ts` about `:186`); the publisher refuses with `CI_REQUIRED_NOT_RUN` (`publisher.mjs:651`). Residual by design: a check that is not required and was not run stays green. |
| H14: cancellation and polling | **Fixed** | `hubCiLane.ts:292`, `:311`, `:329`; `steadyTimer.ts:54`, `:57`. Residual: an abort after the push and before the CI read does not reconcile. |
| H14: mixed attachments | **Was still true; fixed in this gate** | Three files with one too large used to give two accepted and one dropped silently, with paid planning going on. Now nothing starts until every attached file fits, each problem is named, and "Nothing was spent." is said. (`hubCommands.ts`.) |

The H14 residual (an abort between push and CI read) is not fixed here; it is carried for CLOSEOUT.

## Gate F2: bringing a job's change onto a moved target (design; built later in this session, see the end of this section)

F1 opens the draft. It does not remove conflicts. The grant is bound to one base commit and fingerprint, every checkpoint is built from a scratch copy of that commit, and the job branch only moves by a non-forced update. So re-basing a job needs new grant terms and a second staging. This section was the design written in Gate T. Three designs:

**A. Carry onto the new tip (default; size: one gate).** A continuation job. Stage a fresh copy at the target's tip. Apply the old job's diff there with a three-way merge. Conflicts become one writer task with both sides in its brief. A new grant (new base), CI, and a new draft that names the old one. The publisher is unchanged, because a new job means a new grant. About 300 lines in the page and the staging, and tests from #122's real shape (8 conflicting files).

**B. Re-base the grant in place (size: large).** A new publisher action, a macOS dialog with new terms (base = the target's tip), a scratch copy from the new base, and the job branch moving by a merge commit so the update stays non-forced. It touches the publisher's trust boundary: grant terms, fingerprint rules, the checkpoint path and adversarial tests. Not for a first pass.

**C. What we do today (no code).** The build seat merges the job branch by hand, as Gate N did. It costs a builder session and keeps the authorship visible. Stays as the fallback.

Default was **A**, in .6. Ty answered Q19 on 12-04: design A is built in this session (.5). It is built as `src/utils/hubCarryOnto.ts`, with a "Carry onto the new tip" button on the job's thread. Commits `50d0caed` and `52846487`, CI run 47377976784 green.

## Tests

- `tests/hub-execution/v6885-s4-gate-t.ts`, with the fixture `fixtures/v6885-gate-t-neon.json` (Ty's export of `job_mx7mlc44_6mv6`, trimmed). New, change-impact.
  - Verdicts stored with no revision read as missing on readiness, in the summary and in the one statement.
  - The same verdicts stamped for the change and its diff read as passing and name CI, the reader and what nobody checked. Another revision or diff does not count.
  - The header count is 8, not 15. The label and the crew line say what the crew did.
  - `jobReviewRecords` names the code change; the export has `checkedBy`.
  - A set of files with one over the limit is refused and no job is made.
  - The draft's publication line says the green head was checked and the earlier push was superseded.
- No existing test pinned the old behaviour, so there are no rewrites. More than 25 files that touch the changed symbols ran and passed unchanged. See `docs/TEST_DISPOSITION.md`.

## Cost for Ty

Gate T itself: paid $0, private-cloud calls 0. Ty has no step of his own for it. It rides on his next pull. He will see the new statement on the next code job he starts. The estimate and the private-cloud call count for the next paid checkpoint (GPT-6.2 Sol and Astra in one job) are not in this report. The builder adds them when they are measured, not guessed.

## CI result

Run 47374459325: green. Nothing was verified on Ty's Mac.

# Gate F1 (session 4): a target that only moved forward does not cancel the draft

Code: `819b773a` on `claude/trusting-bardeen-2ywdhk`. Paperwork after it: `a67dede7` (RESUME steps, [skip ci]). CI: run 47364776072 green (quick lane 68 of 68). Ty's Mac: the draft opened as written (below). Orders: [SESSION_4_ADDENDUM](SESSION_4_ADDENDUM.md). Previous gate report: [GATE_M](GATE_M.md).

## The cause

Ty's job `job_mx7mlc44_6mv6` finished, spent $5.52, and then said: "The folder this job was staged from has moved since. Start a new job so its copy matches." No draft was offered.

The refusal came from the page, not from the publisher.

- The page's check (`baseCheck`, `src/utils/hubBuild.ts`) refused any folder or branch that had moved since staging. It refused when the folder's head changed. It also refused when GitHub had commits the folder did not.
- Pulling the branch moves the folder. Any push by the builder moves GitHub. Both happen in every build. So every open job was stranded.
- The publisher asks for much less. For a draft it needs only two things: the target branch exists on GitHub, and the job branch's tip is the commit it pushed. Then it needs CI green on that commit.

The strict rule has a reason: a draft into a different branch would carry that branch's whole difference. That reason does not hold for the same branch moved forward. The draft carries only the job's change.

## What was built

- **`draftBaseCheck`** is a new check used by the draft only. If the target on GitHub is a descendant of the commit the job was staged from, the draft is offered.
- **Still refused, as before:** a different branch, a detached head, a branch not on GitHub, and a target that is not a descendant of the staged commit (rewound or rewritten).
- **Planning and Go stay strict.** `baseCheck` is unchanged. Nothing is spent yet at that point, so a fresh job is the cheap answer.
- **`recordedToTip`** is new on the base read. It says how GitHub's tip relates to the staged commit: same, a descendant (and how many commits), not a descendant, or unknown (the folder has not seen that commit yet).
- **The draft says the truth.** The summary, the macOS dialog and the pull request body say four things:
  - the staged commit (what the job was made from);
  - the commit CI checked;
  - how many commits the target has moved;
  - whether GitHub says the pull request can merge. It is read back a few seconds after the draft opens. It says "not known yet" while GitHub is still computing it.
- **A draft whose target moved is never called ready.** Its caveat line says CI ran on the older commit.
- **Two refusals have their own sentences.** `TARGET_MOVED` (the target moved while the dialog was open) is no longer called `BRANCH_MOVED` (the job's own branch moved).
- **A grant that has ended, or ends within 10 minutes, is renewed first.** The renewal has its own macOS dialog, then the draft's. Before this, a finished job's grant had usually ended, and the publisher refused with "no valid publishing grant... Press Go". A finished job has no Go.
- **A new read-only action, `pr-state`,** asks GitHub whether the draft merges. It is a read, so it waits its turn and is never refused for another read.

## Walking the decision points

1. **The target moves during planning.** Plan and Go stay strict. The job is refused before any spend, with one of two sentences.
   - If Ty's folder moved: "The folder this job was staged from has moved since (it was at ..., it is at ...). Start a new job so its copy matches."
   - If only GitHub moved: "Pull first: GitHub has commits on ... that this job's copy does not (GitHub Desktop > Pull origin). Then start a new job so its copy matches."
2. **The target moves mid-turn.** Unaffected. Every checkpoint is built from a scratch copy of the grant's own base commit. The grant does not follow the target.
3. **The target moves during the CI wait.** Unaffected. CI reads the job branch's commit, not the target.
4. **The target moves after green.** The draft is offered, with the move stated: "... has moved N commits since this job was staged from ... Sandbox CI checked the job's commit, which is built on ...". It is not called ready.
5. **The target moves between the preview dialog and the approval.** The publisher refuses with `TARGET_MOVED`. Ty sees: "The target branch moved on GitHub while the macOS dialog was open, so nothing was opened. Press Open draft PR again: the new dialog shows the new tip." Nothing was opened. Pressing again prepares a new preview at the new tip, with a new dialog.
6. **GitHub is ahead of Ty's folder.** The draft is not offered yet. Ty sees: "Pull first: GitHub has commits on ... that this Mac's folder has not seen (GitHub Desktop > Pull origin). Then press Open draft PR again; the draft is not cancelled."

## Result on Ty's Mac

Draft pull request [#122](https://github.com/tylerboor-gif/LocAI-Studio/pull/122) opened from this gate, as written. Its body said the target had moved 36 commits since the job was staged, that the merge had conflicts, and that it was not ready. Gate N's push later completed it (see [GATE_N](GATE_N.md)). From now on, pulling the branch or a push by the builder does not cancel a job's draft.

## Tests

- `tests/hub-execution/v6885-s4-gate-f1.ts` (new, Protected: action truth). It uses the shape of Ty's job: the target 34 commits ahead on the same branch.
  - Green candidate, 34 commits ahead: the draft is offered and says it moved.
  - The three refusals that must remain: a different branch, a detached head, a rewritten tip. An unseen tip says "Pull first". `baseCheck` stays strict.
  - A moved target is never "ready" and says CI ran on the older commit. `TARGET_MOVED` has its sentence.
  - An ended grant is renewed before the preview. A declined renewal opens nothing.
  - The real publisher: `base` returns the tip relation, `previewPR` works on a moved target, `approvePR` gives `TARGET_MOVED` for the target and `BRANCH_MOVED` for the job branch, and `pr-state` is a read.
- One rewrite (rule 19): `tests/hub-execution/v6885-gate-a-lane.ts`, one assertion. The list of read actions now includes `pr-state`.
- Sixteen other files that touch the base check or the publisher ran and passed unchanged. See `docs/TEST_DISPOSITION.md`.

## Cost

Gate F1 itself: paid $0, private-cloud calls 0. Ty's step: pull, restart, press **Open draft PR...**, approve the macOS dialog. Paid $0, private-cloud calls 0.

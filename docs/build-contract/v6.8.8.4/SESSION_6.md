# v6.8.8.4 "Turn": session 6 kickoff (Ty, 2026-12-02)

Saved as given. This message wins over PLAN.md (Gate Z), RESUME.md and BUILD_STATE.md where they differ.

---

Close LocAI v6.8.8.4 "Turn" on claude/tender-brahmagupta-9an06v (tip ffe4fd42, sandbox CI green on it, run 46724416494).

Read docs/HOUSE_RULES.md, RESUME.md, docs/build-contract/v6.8.8.4/PLAN.md (Gate Z) and BUILD_STATE.md. This message wins where they differ. Save it as docs/build-contract/v6.8.8.4/SESSION_6.md.

This session is Gate Z and nothing else. No feature work and no fixes beyond the one dependency below. Ty [T, 12-01]: "I'm bored of .4 and we are spinning our wheels." The Hub's repository job is not finished; it is carried to v6.8.8.5, said plainly.

Rules: you write code; Sonnet subagents do the paperwork, run tests and read CI; npx tsc -b and the quick lane's computed list before a push; no code push ending on [skip ci]; do not end your turn while a subagent is working; never merge; do not integrate Gemini 4 Neon by hand. "Done" is a green sandbox CI run number on the tip and RESUME.md opening with Ty's steps.

## What Ty's Mac showed on ffe4fd42 (Checkpoint 3, 12-01)

| Step | Result |
|---|---|
| turn-1 (on 5f09d2ca) | 6 of 6 sentences, 0 echo turns answered or routed, 1 interruption stopped in 2 ms, median first sound 2,087 ms; one split of 38 ms |
| build-1 | Pass, REACHED_THE_DRAFT: 2,645 files staged, both dialogs approved, pushed, sandbox run 46741290847 green for that commit, draft #119 read back. Ty closed it and deleted the branch |
| The typo job (job_mx58ut6l_or0u) | Failed at the writer. $0.05 spent. Nothing was pushed |
| The Gemini 4 Neon job | Not run |

The typo job, as seen on his screen:

1. The sheet's first box read "LocAI could not read this job's branch or GitHub (Remote issue changed. Reload and review both versions.)" on three opens over an hour; a page reload and one more try cleared it. GitHub answered 200 for the ref throughout. On the base action that sentence can only be PUBLISHER_BUSY (publisher.mjs:758) or a 409/412/422 from GitHub (service.mjs:133), so the publisher was busy; what held it is not known. The sheet printed the sentence and dropped the named reason.
2. After Approve and the grant, the Implementer (gpt-6.1-sol) answered: "No project files are in scope for this job, so I could not read or edit src/utils/hubCost.ts. No files were changed." and asked the Lead to "enable access … in the job settings". It used no workspace tool.
   That is filesIndex's sentence (hub.ts:1757-1759: "No project files are in scope for this job. Say so rather than guessing at file contents — the user chooses which files a crew may see, in the job settings."). A contained code job gets it alongside the code-job briefing that tells the writer to use workspace_search and workspace_read (hub.ts:4246). The two instructions contradict each other and the model followed the first. Only output === 'repo' gets the other wording.
   The planner has not confirmed whether the workspace tools were offered on that turn.
3. Then "script ci:push · Not run · The candidate could not be pushed to the job branch: Rem…" on a candidate with 0 files changed, and the job stopped at "Needs review · 1 of 1 check could not run".

Do not fix these here. Record all three in CLOSEOUT.md's carried list, in these words, with the line numbers.

## Gate Z

As PLAN.md has it, with these particulars:

- Version 6.8.8.4 in the four places; the release entry with its required label.
- Release notes, true to what happened. Lead with what works on Ty's Mac: voice turn-taking (the numbers above). Then what was built and proven below the page: staging from the commit, the publishing grant, the push, the sandbox check on the CI Mac and the draft pull request (build-1). Then, in its own plain sentence: a Hub job has not yet changed LocAI's code; the first real one stopped at the writer, and "Integrate with the Hub" cannot finish until v6.8.8.5. No softer wording.
- The "Integrate with the Hub" control says the same thing where Ty meets it: if the release ships a control that cannot complete, its own text says so. Use an existing honest-state pattern; if there is none that fits without new UI, stop and put the question in RESUME.md.
- cross-spawn: the advisory of 12-01 (7.0.0 to 7.0.6, critical, Windows-only, dev dependency; package-lock.json). Bump it.
- CLOSEOUT.md: a numbered list of what only Ty can verify, and the carried list below.
- Master docs updated and the build's superseded documents moved to the archive branch, as at each close [T].
- Tell Ty when to dispatch the milestone grid, and what he merges.

## Carried to v6.8.8.5, in CLOSEOUT.md

- The three faults of the typo job, above.
- The repository job's writer has never been exercised by a test: F1 uses a stand-in writer. The first gate of .5 is a test that runs the real job engine and the real writer tool loop against a scripted provider at the wire, in CI, on a model-integration change; Ty is not asked to try a Hub job again until it is green.
- The publisher refuses a read while another action is in flight; reads should wait their turn. The fixture should drive the real lock.
- "1 not run: ci-quick-lane (ESCALATED)" on a lane that ran 552 files and passed.
- The sheet's spend limits start at $2; the steps said $0.50.
- Retiring the page's five older echo rules: after a second clean turn-1.
- "Use my own change" as an idea.
- Everything already listed for .5 and .6 in RESUME.md.

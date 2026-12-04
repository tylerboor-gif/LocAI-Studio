For a fresh Opus builder. Paste this whole file. Nothing to attach. Save it as `docs/build-contract/v6.8.8.5/SESSION_5.md` in your first paperwork commit. Where it differs from PLAN.md, SESSION_4.md, the addendum or RESUME's "Still open" list, this wins.

## Where things stand

* Branch `claude/trusting-bardeen-2ywdhk`, tip `d5b3bc28`. Last code commit `3abdab52`, sandbox CI run 47393113667 green. `main` is `60b3f1e2` (v6.8.8.4).
* Session 4 built Gates 0, M, F1, P, N, T, F2, G and D; each is green on CI. Read `RESUME.md` first.
* On Ty's Mac so far: F1 worked (the Neon job's draft opened as pull request #122); Gate N's merge completed #122; Gemini 4 Neon answered live in Interact with a "derived from token counts" receipt. Accept on the old Neon job is still refused, as expected. Nothing else from session 4 has been tried on his Mac.
* Ty is running the paid checkpoint: GPT-6.2 Sol and Astra in one job parallel to this work, from the New models card. If it finishes successfully during this session, please ensure the paperwork and documentation account for those models being added during this build.

## Rules

* You (Opus) write code. Sonnet subagents read and map code, run tests, write and register tests, write the paperwork and read CI. The close (Gate Z) is a Sonnet subagent's work under your review, except its few code edits.
* The only firm rule: nobody works on Ty's Mac. The CI VM is the exception. You never see or ask for Ty's own data: not his job store, his gallery, his image or video history, or his conversations. Measurements use made-up data.
* No one-off fixes. Rehearsal seats come from a real export's tool log. Walk each decision point as a real model, a hidden page and a slow clock would hit it.
* Rule 20 before each push: `npx tsc -b`, `node scripts/preflight.mjs`, the tests you wrote or edited. One code push per gate; a finished gate does not wait behind another; paperwork after a green tip uses `[skip ci]`. No test depends on today's date.
* Never merge. Never dispatch the milestone grid. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
* Ty does not read code and is new to GitHub. Every step for him is a click or one command, with what he will see, its cost and its private-cloud call count. Never a typed SHA.
* Questions go in RESUME with a default; his silence means the default. Ask only what changes what you build.

## Gate X

### X1. Hub lag on entry: measure, design, change nothing

Ty [T, 12-04]: "The initial lag spike occurs on entry to the Hub because of all the wallets saturating on initial navigation to the Hub." The decision is how to handle it "without putting all the receipts/telemetry/history at risk".

Start from what is already on record, GitHub issue #53 (open, P1), its two comments of 10-25:

* The source audit named the seams: `ensureJobsLoaded()` reads and normalises saved jobs, builds every job's and role's wallet reference, hydrates wallets in sequential groups of 32, and only then sets `loaded` and notifies; archived jobs are included (no `archivedAt` filter); readiness is deliberately tied to wallet authority; the Ledger loads on its own path (`ensureLedgerLoaded`, `readLedgerHotTail`).
* The only measurement so far used five empty profiles on Linux, which the note itself calls unrepresentative.
* Its conditions for reopening stand: a populated synthetic profile, cold and warm entries from the same source, and zero loss or change in wallet authority, archived economics, receipt and Ledger equality, recovery and unarchive. No paid calls.

Do:

* Re-read those seams at this tip and say what has changed since `888bf8b7`.
* Build a made-up store of Ty's shape (about 20 active and recent jobs plus archived ones; the 11-19 note recorded 275 MB of job records read in full at start) and measure on the CI VM in a real browser: time to first usable Hub screen, long tasks, what blocks, how many wallets hydrate, how many launcher connections are held.
* Confirm or correct Ty's reading with the numbers.
* GATE_X gives two or three designs with a recommended one, each saying what it does to wallet authority, archived jobs, receipts, the Ledger and telemetry. Change nothing. Ty rules: this build or v6.8.8.6.

The Compare space is out of scope [T]. Do not measure or touch it. Gate G's Compare notes go to CLOSEOUT's carried list as they are.

### X2. The launcher's one connection, only from X1's numbers

The 11-19 receipt showed 5 connections held (4 polls, 1 event stream) and a 659 ms wait. If X1 shows the connections are a cause of the lag, put the single stream among X1's designs with its numbers. Do not build it in this session; it goes to Ty with X1.

### X3. A Lessons Learned entry per job, at no extra spend

What Ty asked for [T, 12-01, groundwork PART20 §141]: Hub Lessons Learned entries captured from real job outcomes in the shape "when it applies, the lesson, the evidence". On 12-04 he added that what he wants from Lessons Learned is that it be easy to read and understand.

Read by the planner: "Lessons Learned" today is statistics. `aggregateLessons` (`telemetry.ts:290`) rolls task outcomes up by model, provider, role, task class or project; the Global Ledger shows them with a leaderboard (`HubGlobalLedger.tsx:43`, `HubLedgerEvidence.tsx:47`); accepting a job records the producer's outcome, which feeds those scores. The Job tab also has "Save how this was done" and "Saved procedures". The planner has not read those two.

* A subagent maps all three first. Build on what is there: one more kind of record, not a second store.
* The entry is written when a job ends, from the job's own record, with no model call. In plain sentences: what kind of job it was (when it applies); what went wrong and what fixed it (the lesson: each stop and its named cause, each CI failure by check id and what the repair changed, spend against the estimate); and where to look (the evidence: task id, run id, commit).
* Shown beside the statistics in the Global Ledger, in that page's existing blocks. No new page.
* It is not fed into any model's prompt in this build. That is a v6.8.8.6 question for Ty.
* Rehearse from Ty's Neon export (`job_mx7mlc44_6mv6`; ask him for the file): its entry should name the turn cap on task 1, the red run on `v67.authority.matrix_matches_official_table`, the one-row repair, $5.52 against $1.92, and the draft held by a moved target.

### X4. "Carry onto the new tip…" shows its cost before it spends

Read by the planner: the button calls `carryOntoNewTip` (`hubCommands.ts`), which calls `start`, and a repository start plans on the same press. In the one box Ty sees the estimate before pressing Start. On this button he sees no figure first. Show the planning estimate on the button, or behind one confirm, as the one box does. RESUME tells Ty what the press costs.

### X5. The lock's browser test on the CI VM

`scripts/hub-ownership-browser.test.mjs` runs only in your container. Propose the cheapest way to run it on the VM. If it needs something installed there, give Ty the exact steps for the VM and their size. Default: install Playwright's Chromium on the VM and add the test to the conditional lane that runs when its files change.

### X6. Small items

* Issue #63: Roundtable's ticket banner becomes a compact pill with two clear actions, "attach this reply" and "attach the room's findings".
* `tests/live-session/v687-trip-preparation.ts`: its hard-coded 2027 dates made relative.
* Grok 4.7 batch prices, settled by Ty's screenshot of `docs.grok.com/docs/models/grok-4.7` with "Show batch API pricing" on (12-04): input $1.60, output $4.80, cached $0.40 per 1M. So the 20% applies to cached input too. Gate P priced a cached token in a batch at the batch input rate; set it to $0.40, and cite the toggle and the date in the record and GATE_P.
* The intake card and brief carry a model's price modes. Gate P gave the price log modes, but the card has four price fields only (input, output, cached input, tools). OpenAI's pages for GPT-6.2 Sol and Astra state a cache-write price, a long-context tier above 272K input tokens (input and cache rates double, output 1.5 times), Batch at 50% and Fast at twice the standard rate. A subagent maps what the card, the packet and the brief can hold; then a model's modes can be entered with their source and reach the record. If Ty's Sol and Astra job has already run without them, say what its records lack and how they get them through the Hub, not by hand.
* Q20 (Antigravity priced at the seat's model rates): keep, said on the receipt. Ty thinks Antigravity may also carry an environment charge. Look it up on Google's own page; if one exists and is not reported back, the receipt says so in the same line. Mark what you could not confirm.
* `BUILD_STATE.md` still opens with 12-03. Make it true.
* Not to build unless Ty says: "Use my own change".

Push Gate X. Tell Ty.

## Moved out of this build [T, 12-04]

* All design clean-ups (the toggle rows, the 13 caret folds, the checkboxes, selects and inline cards on the allowlist): v6.8.8.6, where Ty reviews them first. Do not touch them. Carry them in CLOSEOUT with fresh counts.
* TIA's fact gathering: its mistakes on chat models and its lack of image and video models both go to v6.8.8.6. From Ty's GPT-6.2 Sol card on 12-04, for the carried list: thinking levels read "medium" only; the Thinking line repeats the input kinds; the retirement date reads Jun 11, 2026, which is in the past; "Other names" holds the page's tagline; "How it can be called" holds a template sentence; the default level and temperature are stated from a page that does not give them for this model.
* The Compare space.

## Ty's checkpoints before the close

Do not start Gate Z until Ty says the Sol and Astra job is in, pass or carried. The release notes must say what happened on his Mac, and the models the Hub integrates should be in this release.

* GPT-6.2 Sol and Astra in one job. He sends the pull request link and the full export, and presses Accept on that job and says what it reads (Gate T's first proof on his Mac). The planner reads the pull request before he merges it. You do not merge it and you do not resolve it by hand; if it conflicts, X4's button is the way on.
* [T] If that job succeeds, no other checkpoint is needed for this build. If it fails and is corrected, one more run.
* If it fails twice on one cause, stop and offer the parked option (a real-model dress rehearsal on the CI VM with a capped key).
* After his pull, he sends a screenshot of Hub > Squad > New models: the first live answer for Gate D's three unverified addresses. Correct the code from what he sends.

His export becomes a rehearsal case.

## Gate Z: the close

A Sonnet subagent does this under your review. Every item below has tripped a past close.

1. Version 6.8.8.5 in four places: `package.json`; `package-lock.json` (`version` and `packages[''].version`); `APP_VERSION` in `src/types.ts`; the first entry of `RELEASES` in `src/pages/Releases.tsx` as `v6.8.8.5`. `DEVELOPMENT_RELEASE` stays as it is unless preflight says otherwise. The grid refuses if these disagree.
2. The release entry's label must pass `tests/mounted-ui/app-root.tsx` (the v6.8.8.4 entry at `Releases.tsx:28` is the pattern): an owner-smoke phrase, "Qualification in progress (the milestone grid has not run)", "Candidate, not released", and never the whole words that test forbids. Read the test before writing the label.
3. Release notes, true to what happened. Lead with what worked on Ty's Mac: the first Hub job to change LocAI's code (Gemini 4 Neon: written, checked on the CI Mac, repaired by the Hub, its own pull request #122, merged, a live reply), then the Sol and Astra result in plain words whichever way it went. Then what was built and is unproven on his Mac, said as unproven. No softer wording.
4. Every new test is registered (50 test files were added since `main`): a regressions list in `src/utils/bench/suites.ts`, its claims in `src/utils/bench/planIntent.ts`, a row in `docs/TEST_DISPOSITION.md`. `node scripts/preflight.mjs` must pass; the v6.8.8.4 close found two undeclared claims only at the grid.
5. Native simulations. `scripts/tai-native` changed in this build (5 files). Confirm the lane ran the four simulations (`bargein`, `ambient`, `voice-input`, `shortcuts`) on a push that touched them and name the run. The grid blocks unless all four pass.
6. CLOSEOUT.md, in v6.8.8.4's shape (`docs/build-contract/v6.8.8.4/CLOSEOUT.md`):
   * Ty's verification list, timed, in the order he can run it, each step with its cost and private-cloud call count: pull and `npm install` (the lock changes with the version); the probes on the candidate with `--sha $(git rev-parse HEAD)` (`turn-1`, `practice-1`, `memory-1`, `sleep-1`, `pcc-1`, `build-0`, with their call counts); the full check-up to the end, exported from Check-up › Skills (routing at least 47 of 61); one voice and one typed conversation; New models; Releases.
   * "Ty's results": empty, for the planner to record after the candidate is named.
   * What each gate did, with its run number, and whether it was seen on Ty's Mac.
   * Every answer Ty gave this build (Q1 to Q20 and this file's [T] lines), and the planner's defaults where he was silent, marked as such.
   * Carried, each with its cause or what is unknown: everything under "Moved out of this build"; X1's designs; the five-cent gap (Q16); Gate G's unmoved image and video models and hand-written Generate lists; any Gate D address still unseen live; the audit's H6 and H14 residuals (GATE_T); F2 unproven on his Mac if it was not used; the check-up misses; everything already listed for v6.8.8.6 in SESSION_4.md.
   * When to dispatch the grid and what he merges, as v6.8.8.4's CLOSEOUT has it: one pull request to `main`, merged with a merge commit; then switch to `main`, pull, `npm install`, restart.
7. Master docs: `AGENTS.md` (its first lines still say a Hub job has not changed LocAI's code), `docs/LocAI_CODEMAP.md`, `RESUME.md` cut short (rule 12), `BUILD_STATE.md` true.
8. Archive (rule 16). Push `archive/build-contracts-to-v6.8.8.5` at the commit just before the move and confirm it with `git ls-remote` before anything is removed. Move `docs/build-contract/v6.8.8.4` and this build's superseded gate reports; keep PLAN, the session files, the last gate reports and CLOSEOUT. The folder must stay under the 400 KB limit without an allowlist entry (it is about 288 KB now). First grep for anything that reads the moved paths (tests, scripts, preflight, docs) and fix what reads them; no test may hard-code a build folder the next close moves.
9. Dependencies: run `npm audit`; bump what has an advisory and say what changed.
10. Open one pull request from the branch to `main` with CLOSEOUT's summary (`gh api …/pulls`; GraphQL is blocked). Ty merges.
11. The candidate. The version bump and the lock are a code push and need a green sandbox run. Name the candidate SHA only when that run is green, and push nothing after it. If Ty's list finds a fault, the fix makes a new candidate.
12. List the 11 unmerged branches with a one-line recommendation each. The 39 merged ones are in the project's branch tidy doc; Ty deletes them.

"Done" is a green sandbox CI run number on the candidate, the pull request open, and RESUME opening with Ty's steps.

## Homework the planner did not do

* The code of Gates G and D was read only through their reports and file lists; Gate T and F2 were read as diffs.
* "Save how this was done" and "Saved procedures" (X3) are unread. The seams named in issue #53 were not re-read at this tip (X1).
* No outside fact in Gate D was checked (DeepSeek's and Z.ai's list addresses, the Antigravity model address, any Antigravity environment charge). A subagent does each reading before the item that needs it, and the gate report says so.

## v6.8.8.6, do not build

Voice carry-overs; an empty reply never delivered silently; TIA's working state everywhere; guest deep brain; Harness² overnight step; reminder bridge; Today page fixes; Astra T12 to T20; ideas and changes on separate nodes of her network; the design clean-ups; TIA's fact gathering.

## Added from Ty's GPT-6.2 Sol and Astra job (job_mx9fic89_l0dw, 12-04), Gate X6

Ask Ty for the job's full export; it becomes a rehearsal case.

1. New models page: the "N picked" bar slides behind a model's card once that card's switch is on. It must stay above every card.
2. A several-model job is named for its models. This one is named "Integrate gpt-6.2-sol (`gpt-6.2-sol`…": the id twice, cut off, Astra missing; the export file is named for Sol twice.
3. The per-task estimates shown were $0.61 and $0.62; the tasks cost $2.04 and at least $1.17. Your own estimate in RESUME ($3.50 to $6.00) was right. Name why the shown figure is low and make it use the same basis.
4. The spend limit control moves one step a press: Ty's limit went from $1.50 to $8.00 in eight logged changes. Let him pick a limit in one press, in the control that is already there.
5. Both new records list the long-context tier, cache-write, Batch and Fast prices as unknown, because the card cannot hold them. This is the price-modes item above; say how these two records get those facts through the Hub, not by hand.
6. The records cite OpenAI's model page for the thinking levels, the default level and temperature. The planner fetched that page and the reasoning guide on 12-04 and neither states them for these models. They are Ty's hand entries. A fact Ty enters by hand is recorded as his, with the place he names beside it, as the prices already are.
7. Do not touch: the caret dropdown in "Add what you found" and the "More ways to do this" fold. They go to the v6.8.8.6 design review with the rest.

[T, 12-04] Hold the Gate X CI push until the Sol and Astra job's current CI run is completed.

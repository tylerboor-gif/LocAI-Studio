# v6.8.8.4 "Turn" session 5 done; stopped for Checkpoint 3 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Kickoff, which wins where they differ: [SESSION_5](docs/build-contract/v6.8.8.4/SESSION_5.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

## Ty's Checkpoint 3 steps

Detail, with both dialogs' text: [GATE_F](docs/build-contract/v6.8.8.4/GATE_F.md). If any step fails, stop and send the output or the export.

**0. Set up.** Start the CI VM. Pull in GitHub Desktop. Then:

```bash
npm install
```

Restart LocAI. One time, add **Actions: Read-only** to the "LocAI publisher" token: github.com > your avatar > Settings > Developer settings > Personal access tokens > Fine-grained tokens > LocAI publisher > Edit > Repository permissions > Actions > Read-only > Update. Nothing is removed.

**1. build-1.**

```bash
npm run probe -- --stage build-1 --sha $(git rev-parse HEAD)
```

Two macOS dialogs, same title and buttons. Dialog 1 is the publishing grant: branch `locai/job-build1-...`, one rehearsal folder, spend limit 0, "Automatic checkpoint commits to this one branch only." Dialog 2 is the draft pull request: head `locai/job-build1-...`, the build branch as target, body starting "AI-authored LocAI proposal." and naming the checks, "Opens or updates a DRAFT pull request." Approve both. It then waits for CI (about 15 minutes now) and says how long it has waited. Afterwards on github.com close the draft pull request and delete its `locai/job-build1-...` branch. If it fails: stop, send the output.

**2. The typo job, from the Hub's one box.** "LocAI's code" on. Type "Fix a typo in a code comment in src/utils/hubCost.ts". Press Start. Press "Open the sheet · nothing is spent yet". Set the limit to $0.50. Approve (dialog 1). Watch the thread: the push, CI, the checker. Close the page during the CI wait, then reopen the job. It should say "Reopened ..." and offer "Continue from the push" (G1). Press it. If it does not, stop and export the job's diagnostics. The draft's summary line says "Ready for your review" or "Offered as a draft, not ready: ..." (G5). Press Open draft PR (dialog 2: the body carries the summary and names the checks). On github.com merge it into the build branch (not `main`), or close it and delete the branch.

**3. The Gemini 4 Neon job** ($2 a job, $6 in all, at most three attempts). Hub > Squad > New models > Gemini 4 Neon: check the facts, Confirm, Mark ready, Integrate with the Hub, Start, open the sheet, limit $2, Approve (dialog 1), watch the thread, Open draft PR (dialog 2), merge into the build branch. Every step is in GATE_F.

**4. After the merge.** Pull in GitHub Desktop, restart LocAI, send Gemini 4 Neon one message in Interact (the card should read Proven). Then:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

**5. Export each job's diagnostics** (the typo job and the Neon job) and send them, pass or fail.

## Status

- Gate E ([GATE_E](docs/build-contract/v6.8.8.4/GATE_E.md)): built in session 4.
- Gate F ([GATE_F](docs/build-contract/v6.8.8.4/GATE_F.md)): F1 built (12-file repository, plus an over-cap case); build-1 built below the page. Checkpoint 3 is ready.
- G2 ([GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md)): per-check results read from the sandbox receipt in the job log; a green run without a trusted receipt is not green.
- G1 ([GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md)): reopening a job restores the grant and offers "Continue from the push". The reload is simulated here; your typo job checks the real one.
- G5 ([GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md)): one summary of the candidate, in the thread, dialog 2 and the draft.
- Gate H ([GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md)): quick lane now runs in 3 shards plus a serial shard. 481 s on the VM (4 cores), against 1,217 s and 1,354 s on the last two full runs before. No test failed only beside others. Whole CI run 13m24s, against 22m25s to 27m26s.
- Found and fixed: staging could fail when the folder is repacked meanwhile (git clone exit 128); see [GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md).
- CI: sandbox run 46721946163 green on 6f173ed9 (the last code commit): 8 pass, 0 fail, 1 not applicable (evals-package-build, NEEDS_FULL_XCODE); quick lane 350 of 350 in 442 s; whole run 11m54s; the F1 over-cap case staged 2,014 files in 1,014 ms with the clone fix. The commits after it are paperwork only and have their own run.
- Nothing here is verified on Ty's Mac.

## Next

1. Ty runs Checkpoint 3 (above).
2. Then Gate Z. No builder merges or dispatches the grid before Gate Z.

## Questions for Ty

None. One note: G1's reload is simulated, so the real page close is checked only by your typo job (step 2).

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/SESSION_5.md`, `GATE_F.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, and the quick lane's own computed list for the diff (`scripts/quick-lane.mjs --base <last green>`), not a hand-picked set. Sandbox CI is the full check. Never run the full selection in the container.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.

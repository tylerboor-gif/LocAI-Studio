# v6.8.8.5 "Intake" - close

**NOT RELEASED · candidate.** Built and checked on Linux and the sandbox Mac's CI. The Hub changed LocAI's code on Ty's Mac twice this build (Gemini 4 Neon, then GPT-6.2 Sol and Astra); the rest is not proven on his Mac until his pass. The milestone grid has not been run.

Candidate: the branch tip after the version push; its sandbox run is named in the pull request. Branch `claude/trusting-bardeen-2ywdhk`, from `main` at `60b3f1e2`. PR: the one pull request from this branch to `main`, opened by the builder after the candidate run.

## Summary

**What worked on Ty's Mac.**

- **Gemini 4 Neon, by the Hub.** The first Hub job to change LocAI's code. Its crew wrote it, the CI Mac checked it (run 47249206037 red on two tests), the Hub's one repair fixed it (run 47250958988 green), and the draft pull request #122 opened on a target that had moved (Gate F1, seen on his Mac). Gate N's merge completed #122. Gemini 4 Neon then answered live in Interact with a "derived from token counts" receipt (Gate P). The job cost $5.52 against $1.92 estimated at Go.
- **GPT-6.2 Sol and GPT-6.2 Astra, in one job** (`job_mx9fic89_l0dw`, started by Ty from the New models card). It passed after four repairs, for $5.22: the writer's two tasks $2.04 and $1.18, the four repairs $0.69, $0.45, $0.52 and $0.34. Its branch `locai/job-job_mx9fic89_l0dw` at `5df3d8d6`, CI run 47444777502 green, the checker 6 of 6, draft pull request #123. It is merged into this build as merge commit `e4f48845` (the Hub's ten files untouched; one conflict, in `docs/TEST_DISPOSITION.md`, both sides kept). Its CI runs on the job branch: 47421832717 failed (the two request-shape tests, and seven quick-lane files), 47425541068 green, 47426986154 failed (one test, `v6665.b.roster_and_provenance` in `tests/exact-models/frontier-contracts.ts`), 47444777502 green.
- **The Accept fix is not proven.** Ty could not press Accept on that job: it was held at "Needs review" by the stale decision card of superseded repair 2 (`decisionTask`, `src/utils/hubNextStep.ts:62`). So Gate T's fix (a verdict bound to the change it judged) has no proof on his Mac. It is carried to v6.8.8.6 with six more faults the job showed (below).

**What was built and is unproven on Ty's Mac.** Everything else. One record per model, so a new chat model is three files, not eleven plus a test (Gate M); a task that cannot finish has a way forward (Gate 0, session 4); price modes and "derived from token counts" everywhere (Gate P); "Carry onto the new tip…" and its cost on the button (Gates F2 and X); image and video models through the same intake (Gate G); discovery for DeepSeek, Z.ai and Alibaba and Antigravity offered to Gemini seats (Gate D, whose three addresses have not been seen answering live); a Lessons Learned entry per job (Gate X); the Sol and Astra job's own items (estimates on real turns, one-press spend ceiling, the "N picked" bar, the job's name, hand entries cited as Ty's); and sessions 1 to 3's gates (the CI lane that repairs itself, several models in one job, a lease and a run lock that hold in a hidden page, TIA's intake, the sticky row). None of it was tried on his Mac except the three things named above.

**Close work.** Version 6.8.8.5 in four places and the release entry; minimatch 11.0.10 (below); the Sol and Astra merge; the Sol and Astra export as a rehearsal case for the Lessons Learned entry (`tests/hub-execution/v6885-s5-sol-astra-lesson.ts`); registration checked; master docs; the archive `archive/build-contracts-to-v6.8.8.5`.

## Ty's verification list (total about 50 min; about 57 private-cloud calls in all)

A "private-cloud call" is a call to Apple's Private Cloud Compute. Never type a SHA; each command fills it in. If a step shows something not written here, stop and send a screenshot or the output. There is no Accept step: the Accept fix is not proven and the job that could have shown it is merged.

1. **Pull and `npm install` (about 5 min).** GitHub Desktop: Fetch origin, then Pull origin on this branch. In Terminal, in the LocAI-Studio folder, run `npm install` (the lock changes with the version and minimatch). Restart LocAI with `npm run dev`. Cost $0; private-cloud calls 0.
2. **Probes (about 18 min).** Run each as its own command and send back the receipts:
   - `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)` (about 6 min). You read six sentences to TIA from the screen. **Uses the private cloud: about 6 calls.** $0.
   - `npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)` (about 5 min). On device only. $0; private-cloud calls 0.
   - `npm run probe -- --stage memory-1 --sha $(git rev-parse HEAD)` (about 2 min). A dry read of the noticer's decisions. $0; private-cloud calls 0.
   - `npm run probe -- --stage sleep-1 --sha $(git rev-parse HEAD)` (about 1 min). A dry run of sleep; changes nothing. $0; private-cloud calls 0 (it only reads the private cloud's state).
   - `npm run probe -- --stage pcc-1 --sha $(git rev-parse HEAD)` (about 3 min). **Uses the private cloud: about 10 calls.** $0. LocAI must be running (`npm run dev`).
   - `npm run probe -- --stage build-0 --sha $(git rev-parse HEAD)` (about 1 min). A free rehearsal of the Hub's repository job on your folder: $0, no model call, no dialog, no GitHub write. Private-cloud calls 0.
3. **The full check-up (about 15 min). Uses the private cloud: about 41 calls. $0.** Run it to the end. Routing should be at least 47 of 61 (the baseline on `main`). Export it from Check-up › Skills and send the file.
4. **Voice and typing (about 7 min).** One voice conversation with pauses in the middle of sentences: she should answer each whole sentence once. One typed conversation. $0; no private-cloud call beyond the check-up's.
5. **New models (about 3 min).** Hub › Squad › New models, then send a screenshot. It shows (a) the first live answer for DeepSeek's and Z.ai's list addresses and for the Antigravity check's address; (b) GPT-6.2 Sol and GPT-6.2 Astra as wired in. Do not press Start on anything. $0; private-cloud calls 0.
6. **Releases (about 1 min).** Releases shows v6.8.8.5 with its label, and its first lines say the Hub changed LocAI's code twice and that Accept on the second job could not be pressed. $0; private-cloud calls 0.

## When to dispatch the milestone grid, and what Ty merges

Ty merges the one PR from `claude/trusting-bardeen-2ywdhk` to `main`. Nothing else.

Dispatch the grid once, on the candidate SHA named in the PR, after your verification list passes and before you merge. Workflow "LocAI milestone full grid (manual only, NOT release)": the 40-character SHA, `AUTHORIZE_FULL_GRID`, runner `locai-sandbox`, VM on (see `docs/TESTING.md`). If your list finds a fault, the fix makes a new candidate and the grid runs on that one instead. No builder dispatches the grid or merges.

Merge steps, one PR to `main`, opened by the builder after the candidate run. Ty merges with a merge commit.

1. In the PR on GitHub, press **Merge** (a merge commit, not squash or rebase).
2. In GitHub Desktop, switch to `main` and press **Pull origin**.
3. Quit LocAI.
4. In Terminal, in the LocAI-Studio folder, run `npm install`. (The lock changed.)
5. Start LocAI again (`npm run dev`).

## Ty's results

Nothing below is claimed beyond what his Mac showed. His verification list above has not run.

(Empty, for the planner to fill after the candidate is named.)

## What each gate did

"Built" means built, pushed and checked on Linux, with the sandbox Mac's CI as the full check. "Seen on Ty's Mac" says only what his Mac showed. Reports marked (archive) moved to `archive/build-contracts-to-v6.8.8.5` (base URL under "The archive"); GATE_D, GATE_T and GATE_X stay in this folder.

| Gate | What it did | CI run | Seen on Ty's Mac |
|---|---|---|---|
| Gate 0, session 1 ([GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_0.md), archive) | CI covers what the grid covers: preflight and the four native simulations became named sandbox checks | 46903751670 green | Not on its own |
| Gate A ([GATE_A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_A.md), archive) | One job, true: the real job engine against providers stubbed at the wire; the prompt contract read from the assembled turns | 46918862246 on `271955e3` green | Checkpoint 1 (12-02): job 1 passed with no change, job 2 stopped at the round limit (led to Gate L) |
| Gate L, session 1B ([GATE_L](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_L.md), archive) | Every limit a repository job can hit is visible and sized from a rehearsal of the real five-task plan | 46966228760 on `7812483e` green | Not on its own |
| Gate 0, session 2 ([GATE_R](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_R.md), archive) | How the session tests (rule 20) | `4e2e3d82` red on 47004987653, fixed in Gate R's push | No |
| Gate R (archive) | A red CI run is repaired from what CI said; the blocked job is bounded | 47012499138 on `0bb1e0b6` green | Its first proof was the Neon job's one repair (below) |
| Gate B ([GATE_B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_B.md), archive) | Several models in one job; every parameter the transport can send is on the card; tools are an essential fact | 47018737811 on `f9e61e91` green | The Sol and Astra job was one job for two models |
| Gate 0, session 3 ([GATE_0_S3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_0_S3.md), archive) | A REMAINING report continues the task; the lease holds in a hidden page (the run lock is the page's, not one lease's); a stop says what Continue does; estimates read the cache; the CI wait shows; a grant can be renewed | 47148307421 red on a full CI Mac disk, 47150934677 red on the Web Lock bug, full run 47163028692 on `b3aec46b` green (364 of 364); fingerprint fix 47184671511 on `ea7f582a` green | Ty's retest of the Neon job resumed, worked and dead-ended (led to session 4's Gate 0) |
| Gate U, session 3 ([GATE_U](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_U.md), archive) | One sticky row, one clear next step for every stopped job | 47165912024 on `b01c9640` green (native sims all four, below) | No |
| Gate C, session 3 ([GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_C.md), archive) | TIA gathers a model's facts, says once when a provider lists a new model, starts the intake as the card does | 47168451415 on `b062d48a` green (native sims all four, below) | No |
| Gate 0, session 4 ([GATE_0_S4](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_0_S4.md), archive) | A task that cannot finish has a way forward: accept as written, hand over, send to the Lead, more turns, stop; spend estimates from real turns | 47212924038 on `a25272cf` green (358 of 358) after 47208138835 red on four spend tests | The Neon job's task 1 was "accepted as written" |
| Gate M ([GATE_M](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_M.md), archive) | One record per model that prices, rosters, profiles, log rows, caps and the brief read; a new chat model is 3 files | 47218995995 on `2095af69` green (321 of 321), after 47216073580 red on one test (rewritten under rule 19) | Neon's live reply read from its record; the record itself was not inspected |
| Gate F1 ([GATE_F1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_F1.md), archive) | A target that only moved forward does not cancel the draft; the draft says so | 47364776072 on `819b773a` green | **Yes**: Neon's draft opened as #122 on a moved target |
| Gate P ([GATE_P](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_P.md), archive) | Price-log modes (Fast, long-context, Batch), Opus 5.5 combinations, Grok 4.7 re-read, "derived from token counts" | 47368889148 green (314 files) | **Yes** for the label: Neon's receipt read "derived from token counts" |
| Gate N ([GATE_N](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_N.md), archive) | The Hub's three Neon commits merged under their own author into Gate M's one record | 47371697275 green (308 files) | **Yes**: the merge completed #122 |
| Gate T ([GATE_T](GATE_T.md)) | A verdict is bound to the change it judged; one statement of who checked what; audit H6, H13, H14 checked; F2 designed | 47374459325 on `c920a17f` green | **No: Accept could not be pressed on the Sol and Astra job** |
| Gate F2 and Q18 (in [GATE_T](GATE_T.md)) | "Carry onto the new tip" (design A); Neon's cached input $0.15 | 47377976784 on `50d0caed` green | No (the Sol and Astra job did not need it) |
| Gate G ([GATE_G](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_G.md), archive) | An image or video model goes through the same intake as a chat model; one generative record file; CompareVideo's clock | 47385812642 on `cf0f26f4` green | No (checkpoint 3 not run) |
| Gate D ([GATE_D](GATE_D.md)) | Scheduled discovery for DeepSeek, Z.ai and Alibaba; TIA says a new model once; Antigravity offered to Gemini seats honestly | 47393113667 on `5a7316f2` green (161 files) | No (the three addresses not seen live) |
| Gate X ([GATE_X](GATE_X.md)) | The Hub entry lag measured (nothing changed); a Lessons Learned entry per job; "Carry onto the new tip" shows its cost; the CI VM's browser lane; Roundtable's banner; price modes on the intake card; Q20's receipt line; the Sol and Astra job's items | 47437029890 on `88ceb8e8` green (quick lane 596 files, 595 passed, 1 flaky passed alone; ESCALATED, code UNCOVERED, left to the grid) and 47440124304 on `2513b88d` green | No |
| Sol and Astra merge | The Hub's job `job_mx9fic89_l0dw` (draft #123) merged into the build branch as `e4f48845` | 47450824830 on `e4f48845` **failed**: 9 pass, 1 fail, 7 not applicable; quick lane 308 files, 306 passed, 1 failed (`tests/model-discovery/v67-discovery-truth.tsx`, `v67.closure.admission_is_not_listing`: `model.selectability.qualified_only`, `model.selectability.surface_lifecycle`, `pricing.no_neighbor_frontier_fallback`), 1 flaky passed alone (`tests/surface-parity/source-iterative-authority.tsx`); `ci-model-integration` passed 8 of 8. The test's assumption, not the code: its proof used gpt-6.2-sol as a made-up "listed but not admitted" model and the merge made it a real record. Fixed by a rule 19 rewrite in the candidate push; the candidate's run is named in the pull request | The job ran and passed on his Mac; the merge itself is Linux |
| Gate Z, this close | Version 6.8.8.5 in four places and the release entry; the Sol and Astra rehearsal case; registration; master docs; the archive; minimatch | Named in the pull request | No |

Gate Z's own list:

- Version 6.8.8.5 in `package.json`, `package-lock.json` (`version` and `packages[''].version`), `APP_VERSION` in `src/types.ts` and the first `RELEASES` entry in `src/pages/Releases.tsx`, as `v6.8.8.5`; the label passes `tests/mounted-ui/app-root.tsx`. These are the builder's code push; the sandbox run of that push is the candidate.
- The Sol and Astra rehearsal case: `tests/hub-execution/v6885-s5-sol-astra-lesson.ts` with its fixture (11 KB, no prompts or reports; the build block is hand-written from the four public CI runs and #123, and its `_source` says so). It asserts what `lessonOf` says of the real job. `lessonOf` reads the job correctly in what it says (the job's kind, each red run by check and test id, the repairs after red runs, $5.22, the evidence) and leaves out three things, carried below.
- Registration: every test file added since `main` is in `src/utils/bench/suites.ts` and has a row in `docs/TEST_DISPOSITION.md` (script tests are found by the quick lane's own listing, `scriptTests`, and are not in `suites.ts`); two script tests lacked rows and got them (`scripts/probe/ci-focus.test.mjs`, `scripts/quick-lane-timings.test.mjs`); `node scripts/preflight.mjs` passes.
- Native simulations: `scripts/tai-native` changed in three commits (`ce79d42a` Gate 0 session 3, `b01c9640` Gate U, `b062d48a` Gate C; the last is the latest, nothing after it touches the folder). Sandbox run 47168451415 on `b062d48a` ran all four and passed: `ci-native-bargein` 149 scenarios (2 known limits), `ci-native-ambient` 44, `ci-native-voice-input` 26, `ci-native-shortcuts` 22. Run 47165912024 on `b01c9640` ran the same four with the same counts. Runs after them mark the four "NATIVE_UNCHANGED" (the folder did not change), which is correct, so the grid's block does not apply.

## The release notes say

They lead with what worked on Ty's Mac (the Neon job, #122, the live reply), then the Sol and Astra job in plain words: it passed after four repairs for $5.22 and opened #123, and Accept could not be pressed so Gate T's fix is not proven. Then what was built and is unproven on his Mac, said as unproven, then the exceptions and the carried items.

## CI

Last green runs on code: 47440124304 on `2513b88d` (Gate X), and run 47444777502 on the Sol and Astra job's branch at `5df3d8d6`. The merge commit `e4f48845`: run 47450824830 red on one test (`tests/model-discovery/v67-discovery-truth.tsx`, the test's assumption, not the code); fixed by a rule 19 rewrite in the candidate push, whose run is named in the pull request. The candidate's own run on the tip after the version push is read after the push and named in the PR.

## Questions for Ty

None open. Q21 and Q22 are answered (below).

## Every answer Ty gave this build

Ty's words are marked **Ty**; where he was silent the planner's or builder's default stood and is marked **default**.

| Q | Question | Answer |
|---|---|---|
| Q1 | Keep the per-request Keychain read of the publisher token | Keep (listed as answered in SESSION_2; the builder's default) |
| Q2 | A checker FAIL or BLOCKED still opens a draft marked "not ready" | Keep (as Q1) |
| Q3 | Trim the Lead's web-page material on repository jobs | Yes, done in Gate B (as Q1) |
| Q4 | Keep 16 tool calls a turn and 4 turns a task | Keep (as Q1) |
| Q5 | Seat wallets follow the job's spend limit | Follow (as Q1) |
| Q6 to Q9 | Keep one-passed-one-failed offering no draft; keep "unknown" blocking Mark ready; no default spend limit growth with models (RESUME's list; detail in GATE_B) | **default**: Ty was silent; they stand |
| Q10 | TIA speaks up about a new model under "Important", once per model | **Ty**: yes |
| Q11 | The repair prompt does not filter a finished model's failure lines | **Ty**: build it (built in Gate M) |
| Q12 | The same start heard twice within two minutes returns the first job | **Ty**: keep |
| Q13 | The Antigravity lane | **Ty** (12-03): Antigravity is a Gemini seat's environment (built in Gate D) |
| Q14 | The outside audit | **Ty**: both audits attached; the discovery and registry claims were checked in Gate D |
| Q15 | `IDLE_TURNS_STOP` = 2 | **Ty**: keep |
| Q16 | The five-cent gap between LocAI's spend and the OpenAI console | **Ty**: not in this build. His writers are Claude now, so there is no fresh OpenAI console figure. Untraced; carried |
| Q17 | docs.x.ai for Grok 4.7's page | **Ty** added the host; the page (now docs.grok.com) was read 12-04 and the rates match; the batch figure came from his screenshot (12-04) |
| Q18 | Neon's cached input | **Ty** (12-04): $0.15 per 1M, from Google's pricing page as LocAI recorded it on 12-03 |
| Q19 | Bringing a job's change onto a moved target (F2) | **Ty** (12-04): design A, built here ("Carry onto the new tip") |
| Q20 | Antigravity's model charge | **Ty** (12-04): the charge stays as it is; the receipt says it is priced at the seat's model and that Google's page names no environment charge (not confirmed after the preview) |
| Q21 | The Hub's lag on entry | **Ty** (12-04): A, the job list first with full records when needed, in v6.8.8.6 |
| Q22 | The Gate L rehearsal accepts a writing task's estimate up to 4 times its scripted cost, never under | **Ty** (12-04): keep |

**Ty's [T] lines** (his words as the kickoffs record them):

- The build's goal [T]: a working new-model intake that TIA can launch; the Hub produces a new LocAI that integrates the models (several in one job) through every registry, ledger, Squad and receipt surface, the same for generative models. The first model is Gemini 4 Neon and the Hub does it, not the builder.
- No bolted-on fixes and no workaround in Ty's steps; fix the cause where the thing is made, once.
- The one firm rule: nobody works on Ty's Mac. The CI VM is the exception.
- A limit that can stop a job is shown before Go with its value and is his to change (SESSION_1B). Tools are an essential fact: "tools are not optional lol they are used on every surface the model is offered."
- Tools offered are visible per turn and in the export and Ledger (R4). A job he left blocked on purpose must not shape the build, but jobs saved before still load (R5). Intake carries every parameter the transport can send (B5).
- While TIA gathers facts she shows her working state (SESSION_3).
- The voice carry-overs (Smart Turn re-run, a recogniser trial, retiring the page's five older echo rules, the echo canceller and gate level question) move to v6.8.8.6 (PLAN).
- Gate N: the finished Neon work is brought in, under its own author, for this one merge only (12-04).
- Hub lag on entry (12-04): "The initial lag spike occurs on entry to the Hub because of all the wallets saturating." Measure, do not change; the Compare space is out of scope. He wants Lessons Learned easy to read and understand.
- Moved out of this build (12-04): all design clean-ups (he reviews them first), TIA's fact gathering, the Compare space.
- Hold the Gate X CI push until the Sol and Astra job's current CI run was complete; if that job succeeds no other checkpoint is needed.
- From his Sol and Astra job (12-04): the "N picked" bar, the job's name, estimates, the one-press ceiling, price modes entered through the Hub, a hand-typed fact recorded as his.

## Carried

### First: the Sol and Astra job's seven Hub faults and the unproven Accept (the first items of v6.8.8.6, none fixed in this build)

Accept is **not proven** on Ty's Mac. The Sol and Astra job passed (run 47444777502 green, checker 6 of 6, #123) but sat at "Needs review" and Ty could not press Accept. The seven faults the job showed:

1. `tests/exact-models/frontier-contracts.ts` pins the count of exact records; every new record fails it (`v6665.b.roster_and_provenance`, runs 47421832717 and 47426986154). The fourth repair ($0.34) changed it.
2. On a job branch the quick lane gave a green (run 47425541068) without re-running a test that failed on the push before (it ran 52 files; the failing `frontier-contracts.ts` was in the next run, 47426986154). The same hole shows once more: `tests/model-discovery/v67-discovery-truth.tsx` (`v67.closure.admission_is_not_listing`) failed in run 47421832717 and was never re-run on the job branch; it failed on the merge commit `e4f48845` (run 47450824830) because the test used gpt-6.2-sol as a made-up unadmitted model; rewritten under rule 19 in the candidate push.
3. The checker failed "has a price-log row" because the diff did not touch `src/data/priceChangeLog.ts`; the rows are built from the record (`priceChangeLog.ts:124-126`). Repair 2 ($0.45) added the rows by hand.
4. The probe step hung on the CI Mac after the last quick-lane shard ended (run 47426986154, attempt 1; the run reads 3 attempts and ended at 22:17 UTC).
5. "Run the checks again" re-pushed under the old checkpoint name and was refused (`GATE_REUSED`).
6. A repair was offered after that push refusal and briefed on it; the writer could change nothing ($0.52, repair 3).
7. After the pass, the job still shows the decision card of superseded repair 2 (`decisionTask`, `src/utils/hubNextStep.ts:62`). That is the cause of the unpressable Accept.

**Observation after the seven (not one of them).** The merge commit's run 47450824830 was red because four tests used gpt-6.2-sol or gpt-6.2-astra as made-up "new, not admitted, not priced" models, and the Sol and Astra records made them real: `tests/model-discovery/v67-discovery-truth.tsx`, `tests/live-session/v688-gate-a-analyst.ts` (6 proofs), `tests/live-session/v6881-gate-b.ts` (1) and `tests/mounted-ui/v688-gate-a-proposals.tsx` (1). The job's green run 47444777502 did not select them; they failed only on the build branch's full lane. Fixed in the candidate push by a rule 19 rewrite (fixture ids renamed to `gpt-9.9-*-fixture`, no assertion changed; rows in `docs/TEST_DISPOSITION.md`). A job that adds a model needs the tests that name that model's id run on its branch (v6.8.8.6, with fault 2).

Also from this job, the entry `lessonOf` writes leaves out, as the new rehearsal case shows: the checker's price-log refusal after green run 47425541068 (it says that run "passed"), the repair that changed nothing (repair 3), and the refused push. Asserted as they are; not changed (rule: no `src/` edit in the close).

### From "Moved out of this build" (SESSION_5, Ty 12-04)

- **All design clean-ups** (v6.8.8.6, where Ty reviews them first; nothing touched). Counts from `scripts/design-rules-allowlist.json` at this tip (`node scripts/check-design-rules.mjs` passes): raw checkboxes 48 in 23 files; native selects 154 in 52 files; inline cards 20 in 16 files; TIA caret folds 13 in 7 files (`DeskLab` 3, `TaiAppHost` 3, `TaiReliabilityCard` 2, `TaiTuningWorkspace` 2, `TaiRemoteAccessPanel`, `DeskReadouts`, `KeptObjects` 1 each); 91 grandfathered card class names. The toggle rows (a wide row with the label far left and the control far right, `docs/DESIGN_RULES.md`) are not counted by any check or allowlist, so there is no fresh count; Ty's v6.8.8.3 list named them. Also untouched: the caret dropdown in "Add what you found" and the "More ways to do this" fold.
- **TIA's fact gathering.** Her mistakes on chat models and her lack of image and video models. From Ty's GPT-6.2 Sol card (12-04), six faults: thinking levels read "medium" only; the Thinking line repeats the input kinds; the retirement date reads Jun 11, 2026, which is in the past; "Other names" holds the page's tagline; "How it can be called" holds a template sentence; the default level and temperature are stated from a page that does not give them for this model. (The planner fetched OpenAI's model page and reasoning guide on 12-04; neither states them, so they are Ty's hand entries, now cited as his.)
- **The Compare space**, with Gate G's Compare notes as they are: Compare's history keeps images as base64 (a suspect for the lag, not measured); Compare's lag was not measured; only CompareVideo's per-second clock was fixed. Do not read Gate G as "Compare is fast now". ([GATE_G](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_G.md))

### Other carried items

- **X1's designs** ([GATE_X](GATE_X.md)). Ty chose design A (the job list first, full records when needed; wallets, receipts, Ledger and telemetry unchanged) for v6.8.8.6; B (the same reads in slices) and C (slim the records, rewriting every stored job once) were not chosen. About 70% of the wait is reading every job record, archived included; the wallets about a tenth; the launcher held at most 3 of its 6 connections, so the single stream (X2) is not a cause. **The CI Mac measurement did not run**: the CI VM cannot download Chromium from cdn.playwright.dev (a timeout, run 47440124304). Numbers are from the builder's Linux container with made-up data. RESUME's optional VM step (Chromium's headless shell, about 100 MB download, about 280 MB on disk) is the way; if it times out the step is carried.
- **The five-cent gap** (Q16): LocAI's spend figure against Ty's OpenAI console. Untraced: his writers are Claude now, and the one export read could not explain five cents from a single $0.0434 OpenAI call.
- **Gate G**: other image and video models are not moved into the one generative record file (they stay in `costs.ts`, `openai.ts`, `geminiPricing.ts`, `zai.ts`, `alibaba.ts` and the rosters in `types.ts`, `gemini.ts`); the Generate lists are still written by hand, so a new generative model needs a second edit; checkpoint 3 (one generative model through intake) not run.
- **Gate D's addresses not yet seen live**: DeepSeek's `GET /deepseek/v1/models`, Z.ai's `GET /zai/api/paas/v4/models` (unverified; a 404, 405 or 501 is recorded as "offers no model list at this address"), and the Antigravity account check `GET /gemini/v1beta/models/antigravity-preview-09-2026` (assumed). Their documentation sites could not be reached from the builder's container. Alibaba's documented paging may use `page_no` and `page_size`, which LocAI does not read; this is from a search summary and is unconfirmed. Ty's New models screenshot (verification step 5) is the first live answer. Antigravity's environment charge could not be confirmed after the preview.
- **The audit's H6 and H14 residuals** ([GATE_T](GATE_T.md)): H6, reviewer independence binds to the task's last override, not to a record per revision; H14, an abort after the push and before the CI read does not reconcile. (H13's residual is by design: a check that is not required and was not run stays green.)
- **F2 unproven on Ty's Mac.** "Carry onto the new tip" (and its cost on the button) was not used; the Sol and Astra job needed no carry. A merged or closed draft is not carried.
- **The check-up misses** from v6.8.8.4's CLOSEOUT (baseline 224 of 253, routing 47 of 61): routing r17, r18, r32, r33, r36, r37, r44, r45, r48, r49, r50, r51, r57, r60; Apple b18, b21, b26, b28, b29, f03, u10, s06, n1, n2, r4, r5; private cloud t02, b21, s07. This build did not work on them.
- **Everything listed for v6.8.8.6 in SESSION_4 and SESSION_5** ("v6.8.8.6, do not build"): voice carry-overs (Smart Turn re-run at normal gain, a recogniser trial, retiring the page's five older echo rules, the echo canceller and gate level question); an empty reply never delivered silently; TIA's working state everywhere; guest deep brain; Harness² overnight step; reminder bridge; Today page fixes; Astra T12 to T20; ideas and changes on separate nodes of her network; the design clean-ups; TIA's fact gathering. Also SESSION_4's: the lock's browser test on the CI VM (X5, built, Chromium not installed there); "Use my own change" (Ty, 12-01: not built; the design text is in the archived GATE_F of v6.8.8.4); Lessons Learned entries are not fed into any model's prompt (a v6.8.8.6 question for Ty).
- **Gate B's own list** ([GATE_B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_B.md) "Carried"): `earlierTaskNotes` stops at the first note that does not fit; `recordCiRun` replaces the receipt with the same gate id, so a red run's evidence is lost; `diffByFile` could split a hunk on a removed line reading `-- a/`; the two slowest tests (`tests/recovery-review/owner-decision.tsx`, `tests/surface-parity/gemini-surfaces-projects-ledger.tsx`).
- **Flaky tests.** `tests/mounted-ui/v6873-replicator.tsx` failed beside other files and passed alone (run 47437029890; cause unknown). `tests/mounted-ui/v6862-capability-surfaces.tsx` did the same on run 47018737811 (Gate U later fixed the supervisor). `tests/mounted-ui/v6821-roundtable-conversation.tsx` was flaky beside others on run 47421832717.
- **The quick lane's UNCOVERED escalation** (run 47437029890): verdict ESCALATED, code UNCOVERED, a changed file no test reaches; left to the milestone grid.
- **Release-note and tooling leftovers.** `src/pages/Releases.tsx` has a v6.7-era release note (a shipped string) that still names `LocAI_ARCHITECTURE`; changing it is a `src/` behaviour edit. `scripts/plan-evidence-retirement.py` did not run clean (the container blocks its `gh release download`, and it stops at the exemption hash check for `src/utils/bench/report.ts`, the same on `main`).
- **From v6.8.8.4's CLOSEOUT, not taken in this build:** the typo job's three faults were addressed by this build's gates; the retirement of `selfbuild-locai`, `repair-ticket-backlog` and `IssueJobPublishing` onto the one path, and Carbon and Hydrogen's profile against their contract, are not claimed done here (archive: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.4/docs/build-contract/v6.8.8.4/CLOSEOUT.md).

## Dependencies

`npm audit` found one low advisory: minimatch 11.0.9 (a dependency of eslint and typescript-eslint, development only). It is bumped to 11.0.10 in `package-lock.json`. `npm audit` shows 0 vulnerabilities after.

## The unmerged branches (item 12: 12 found, where the kickoff counted 11)

Read 12-05 with `git ls-remote --heads origin` and, for each, `gh api repos/tylerboor-gif/LocAI-Studio/compare/main...<branch>` (ahead by commits `main` lacks). Excluding `main`, this build's branch and every `archive/*` branch, 15 branches remain. **12 have commits `main` lacks, not 11** (the twelfth is `locai/job-job_mx6nj1lw_072l`, which may be the one not counted before; the build's own `locai/job-job_mx7mlc44_6mv6` and `locai/job-job_mx9fic89_l0dw` no longer exist on GitHub). Three are merged (0 commits ahead).

| Branch | Ahead / behind `main` | What it is | Recommendation |
|---|---|---|---|
| `ci/v6862-single-qualification-20261102` | 1 / 709 | One CI commit for the v6.8.6.2 qualification | Delete; the run is history |
| `ci/v6863-gate-h-independent-20261106` | 3 / 701 | CI for the v6.8.6.3 independent Gate H | Delete |
| `claude/modest-heisenberg-7qgcqn` | 1 / 942 | v6.8.5.1 Gate F handoff note (2026-10-19) | Delete |
| `docs/independent-qualification-launch-guard-20261106` | 1 / 701 | QA doc: full-grid identity and CI launch guard | Delete, or fold into `archive/evidence-pre-v6873` first if its text is still wanted |
| `docs/tai-native-hub-lead-2026-10-15` | 2 / 1056 | Parks physical TAI and native Matter home control until the desktop app | Keep as a note if Ty wants the idea; otherwise delete |
| `docs/tai-wormhole-reference-20261023` | 1 / 908 | The TAI Wormhole visual prototype source (its files are on `main`'s artifact allowlist) | Keep until the reference is archived |
| `docs/v6.8.3.4-vendor-issue-evidence-2026-10-12` | 1 / 1122 | Vendor and owner issue evidence snapshot | Delete (house rule 8: evidence is not kept in git) |
| `evidence/v6.8.5.1-luna-qualification` | 1 / 935 | v6.8.5.1 Luna receipt and archive hashes | Delete (rule 8) |
| `evidence/v6.8.5.2-composer-void-visual-reference` | 1 / 923 | The approved composer-only void reference and its PNG hash | Keep if the design reference is still used; otherwise delete |
| `fix/v6.8.4.1-r2-corrective-reissue` | 1 / 1032 | R2 source provenance and build receipts (docs) | Delete |
| `planning/v6.8.3.4-build-contract-2026-10-12` | 1 / 1128 | A v6.8.3.4 build-contract draft | Delete |
| `locai/job-job_mx6nj1lw_072l` | 14 / 0 | The Hub's first blocked Neon job's branch (14 WIP commits; its grant ended and it cannot finish) | Delete after Ty confirms he does not want to continue it; the Neon work landed through `job_mx7mlc44_6mv6` |

Merged, nothing `main` lacks (Ty deletes): `claude/elegant-bell-w7ohxz`, `fix/v6.8.6.3-stage3-corrective-sol`, `v6.8.3.2`. The project's branch tidy doc named in the kickoff (the 39 merged branches) was not found in this repository (searched `docs` for "branch tidy" and "tidy"; only SESSION_4 and SESSION_5 mention it), so its list could not be pointed to.

## The archive

Per house rule 16, v6.8.8.4's folder and this build's superseded gate reports (GATE_0, GATE_0_S3, GATE_0_S4, GATE_A, GATE_B, GATE_C, GATE_F1, GATE_G, GATE_L, GATE_M, GATE_N, GATE_P, GATE_R, GATE_U) moved to `archive/build-contracts-to-v6.8.8.5`, same paths: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract

This folder keeps PLAN, every SESSION file and the addendum, GATE_D, GATE_T, GATE_X and this file. Older archives: `archive/build-contracts-to-v6.8.8.4`, `-v6.8.8.3`, `-v6.8.8.2`, `-v6.8.8.1`, `-v6.8.8` (same paths).

Nothing reads a moved path. The `build-1` probe wrote its rehearsal file under `docs/build-contract/v6.8.8.4/rehearsal/`; it now writes under `docs/rehearsal/`, a folder no close moves (the file is only written on the probe's own job branch), in the candidate push.

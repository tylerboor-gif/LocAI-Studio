# v6.8.7.5 Gate 6b - report (packs, the remote lane, provider copies)

**Verdict: Gate 6b is built and verified on Linux, in two slices. Slice A: a code map with no model in it, packs, the remote lane under its entry cap with a default pack, checkpoints write only inside the pack, one writing seat at a time. Slice B: LocAI now deletes the provider's copy of a run (the stored response or interaction after the result is saved; the runtime when LocAI retires it), a failed delete is shown and never retried, Antigravity stays out of the remote lane by a capability check, and every lane's consent sheet says what the provider keeps. NOT RELEASED · NOT QUALIFIED · Linux-verified only; no real provider call; nothing here is owner-Mac acceptance.** Start tip `1cb26c03` (Gate 6a). Slice A code commit `1a879bfb` (report `7d540731`). Slice B code commit `58fdda0d`.

## Slice A - what changed, by item

**A1. The code map.**
- New `scripts/heal/codeMap.mjs`, a script with no model. For each file under `src/`, `scripts/`, `tests/` and `server/` it gives the purpose line (the first comment line), the exports, the resolved imports, and the tests that reach it: direct, as the quick lane selects, and transitive.
- It reuses the quick lane's import graph, so there is still one graph. The graph functions (`listFiles`, `buildGraph`, `directInputs`, `transitiveInputs`) were moved verbatim from `scripts/quick-lane.mjs` into `scripts/import-graph.mjs`, and `quick-lane.mjs` re-exports them.
- Cause of the move: `remote-lane.mjs` now imports the code map. Importing `quick-lane.mjs` pulled the quick lane's runner and esbuild into every bundled test that imports `remote-lane.mjs`, and in a bundle `import.meta.url === argv[1]` is true, so the quick lane's `main()` ran inside `tests/work-queue/remote-lane.ts` and `gate-d4-adversarial.ts` (`ERR_AMBIGUOUS_MODULE_SYNTAX`). `codeMap.mjs`'s own command-line guard also checks its file name for the same reason.
- Non-code files that code imports (JSON, images) are added as graph nodes so `import x from './data.json'` resolves.
- `repoIndex.mjs` now exports `jsFacts` so exports are read the same way the Prepared Repository reads them.
- CLI: `node scripts/heal/codeMap.mjs --map | --pack [--touch <path>] | --prove-default-pack --touch <path> --out <dir>`.

**A2. Packs.**
- A pack is a task-sized selection from the code map. There is one format: entries `{path, bytes, hash, purpose}`. `src/utils/hubPacks.ts` turns the same entries into worker files (paths) or passages (60-line ranges labelled with path and purpose) for a small model later.
- A task pack is the touched files, what they import (with each `.mjs`'s sibling `.d.mts`), the tests that import them directly, what those import, top-level files, and the `src` type declarations.
- Launcher route: `heal/pack` in `scripts/dev-local.mjs`. GET shows what the next transfer would send. POST saves Ty's choice `{touches, omit, add}` in the job workspace beside `repo/`, never inside it. A choice only narrows the transfer.
- Screen: new `src/components/HubPackList.tsx` inside the code workspace panel (`HubCodeJobUI.tsx`), shown for a staged fix-mode code job. It says "What a remote check receives", gives the count line (for example "1,855 of 2,000 entries · 21.6 MB"), and has one Toggle per folder row, pre-ticked. A partial folder says "3 of 231 files"; an unticked folder says "N files stay on this Mac". Styles are in `src/styles/86-hub-packs.css`.

**A3. The remote lane under its cap.**
- Measured first, on a clean `git archive` of `1cb26c03`: the lane transferred 2,225 files plus 4 LocAI tool entries, 2,229 entries and 24.4 MiB. That is over the 2,000-entry cap (and under the 64 MiB size cap). Largest folders: `src/utils` 606, `src/components` 260, `scripts/probe` 231, `tests/live-session` 152, `scripts/tai-native` 131, `tests/mounted-ui` 131. The plan's 1,811 was not trusted.
- Default pack on the slice-A tree: 1,855 entries (1,851 files plus 4 tools), 21.6 MiB. The whole tree is now 2,230. The default keeps everything except `scripts/probe/` and `scripts/tai-native/`, but pulls back what kept code imports from them (`src` imports 4 such files: `onit-script.json`, `onit-targets.json`, `routing-accuracy.json`, and `onit-a-apple-picture-pictures.mjs` with its `.d.mts`), and leaves out tests that need a left-out file they cannot have.
- The lane uses a saved choice if there is one; otherwise the whole tree while it fits, and the default pack when it does not.
- Pack exclusions travel as excluded prefixes in `transfer.json`, so the remote helper and LocAI fingerprint the same set.
- Checkpoints may write only inside the pack. A changed path outside the pack is refused (`CHECKPOINT_OUTSIDE_PACK`); a new file is allowed only in a pack folder.
- Found while testing, and fixed: a file the remote run writes under an EXCLUDED prefix was invisible to the remote helper's fingerprint, so the checks ran with it but LocAI never received it and the receipt still passed. The verify helper (`scripts/heal/remote-verify/verify.mjs`) now lists such files as `outside`, and a pack checkpoint with any is refused. Transfers without a pack keep the old behaviour (a known gap, not changed here).
- Proof in a clean folder: `node scripts/heal/codeMap.mjs --prove-default-pack --touch src/utils/hubSelectable.ts --out <tmp>` copied the default pack (1,855 entries) into an empty folder (`node_modules` linked, not copied). Typecheck (`tsc -b`) exit 0 in 41 s. The 2 tests the quick lane selects for that file (`tests/hub-execution/v6875-gate6a.ts`, `tests/hub-execution/v6875-say-it.ts`) PASS in that folder.
- The first attempt failed typecheck: TS7016 for `scripts/probe/probes/onit-a-apple-picture-pictures.mjs`, because the pack followed imports but TypeScript also reads that file's sibling `.d.mts`. The closure now carries sibling declarations.

**A4 (C1). One writer at a time.** New `src/utils/hubWriterLock.ts`, with one hook in `runJob`'s scheduler loop (`hub.ts`). In a code job, a task whose seat may write waits while another writing seat is running or picked. Read-only tasks run alongside. Jobs without a staged copy are unchanged. The job keeps its one staged copy.

## Where the code lives

- `scripts/heal/codeMap.mjs`, `scripts/import-graph.mjs` (moved graph), `scripts/quick-lane.mjs` (re-exports), `scripts/heal/repoIndex.mjs` (`jsFacts`), `scripts/heal/remote-verify/verify.mjs` (`outside`), `scripts/dev-local.mjs` (`heal/pack`), `scripts/heal/remote-lane.mjs` (pack, `transfer.json`, `CHECKPOINT_OUTSIDE_PACK`).
- `src/utils/hubPacks.ts`, `src/utils/hubWriterLock.ts` (hook in `src/utils/hub.ts` `runJob`).
- `src/components/HubPackList.tsx`, `src/components/HubCodeJobUI.tsx`, `src/styles/86-hub-packs.css`.

## New tests

- `scripts/heal/codeMap.test.mjs` (5 cases): the A1 map; the A2 task pack and format; the A3 default pack under the cap, with writes inside and outside; the A3 task pack for a fixture change transferring under the cap; and a tree under the cap still sending everything. It is discovered automatically and not registered.
- `tests/hub-execution/v6875-gate6b.ts`: real `runJob` on a staged code job, `maxParallel` 3, two writers and one reader. The writers never overlap and the reader overlaps a writer. A plain job keeps parallel writers. The rule itself. Removing the hook makes the first case fail (checked).
- `tests/mounted-ui/v6875-gate6b.tsx`: `CodeWorkspacePanel` with a substituted launcher. The folder list is pre-ticked, the count reads "1,855 of 2,000 entries · 21.6 MB", and unticking `docs` saves `{omit:['docs']}` and the count updates. No raw checkbox or native dropdown.
- The two TypeScript tests are registered in `src/utils/bench/suites.ts` (`V6875_REGRESSIONS`), path lines only.

## Test results (Linux)

- Run by the builder before this bookkeeping: `codeMap.test.mjs` 5/5 and `scripts/quick-lane.test.mjs` pass (22 total); `tests/work-queue/remote-lane.ts` PASS; `tests/work-queue/gate-d4-adversarial.ts` PASS; `v6875-gate6b.ts` PASS; `v6875-gate6b.tsx` PASS.
- **Quick lane** (`npm run test:quick`, against `origin/main`, with the two registrations in `suites.ts`): 130 changed files, 25 always-on, 216 change-impact selected, selection 1270 s against the 240 s budget (E4), ran 216, deferred 219. Escalation codes: E1 `src/utils/bench/suites.ts` (read as a broad change); E2 for `scripts/heal/repoIndex.mjs`, `scripts/import-graph.mjs`, `scripts/probe/probes/hub-rows.mjs`, `src/components/HubJobPanel.tsx`, `HubJobSettings.tsx`, `HubPackList.tsx`, `HubSayIt.tsx`, `HubShell.tsx`, `src/utils/acceptanceSettle.ts` (431 transitive), `src/utils/hubBoxDefaults.ts`; E3 for `src/utils/budgetErrors.ts` and `src/utils/hub.ts` (265 protected tests); E4 as above; UNCOVERED `scripts/heal/remote-verify/verify.mjs` (no always-on or change-impact test reaches it; `codeMap.test.mjs` covers it but was deferred by E4). The two new tests and `codeMap.test.mjs` were deferred ("test file changed", over budget) and were run by the builder alone, above.
- Lane verdict line: `FAIL: tests/live-session/tai-senses.ts`. That file fails here for reasons outside this change: no Swift toolchain (`NOT RUN: Swift toolchain missing`) and Spotlight does not index the hidden worktree folder. It fails the same way run alone. It is the known macOS-only file; `tests/live-session/v686-mic.ts` also logs NOT RUN. No other file failed.
- `npx tsc -b --pretty false`: exit 0. Design rules: PASS. Probe tests (`node --test scripts/probe/*.test.mjs`): 343 of 343 pass. `npm run check:artifacts`: OK.

## Not verified (slice A)

- A live remote run (Checkpoint 3, after Gate 7).
- Anything on the Mac.
- The panel's look in a real window.
- The quick lane did not run the two new tests or `codeMap.test.mjs` (deferred by E4); they were run alone, not in the lane.
- Note on `/context`: the builder cannot run `/context` from inside the session (it is a CLI command, not a tool), and the rule forbids estimating, so the 60% stop rule was not invoked and slice B continues in this session.

## Slice B - what changed, by item

**B1. Deleting the provider's copy.**
- What existed first: nothing in `src/utils` deleted anything at a provider. The one path the brief described (`providerExecution.ts`, the stale-runtime and ambiguous-dispatch branches) only retired LocAI's own saved record of an old container, environment or session. The provider kept it.
- What happens now (new `src/utils/providerCopy.ts`; hooks in `providerExecution.ts`, `executionBinding.ts`, `hub.ts`):
  - Once LocAI has saved the result ("deliverables saved to LocAI"), the run's own stored copy is deleted: the OpenAI stored response, the Gemini stored interaction.
  - When LocAI retires a runtime (the stale and ambiguous-dispatch branches), the runtime is deleted at the provider: the OpenAI container; the Claude managed session, its environment and the uploaded files; the Gemini agent environment.
  - Each copy gets one DELETE. A 2xx, 404 or 410 counts as deleted. Anything else is recorded (beside the delivery in IndexedDB under `<deliveryKey>:provider-copy`, and on the retired runtime's lineage record), reported to the Hub task (`task.providerCopy`) and shown as a job-log line: "Provider copy not deleted: <what> <id> (<reason>). It stays with the provider until you delete it there." It is never retried. A failed delete never turns a delivered result into a failure.
- Why runtimes are not deleted right after each run: this was tried first and broke five existing protected tests in the Hub surface: "a reused session does not reserve a new container" (`corrective.execution.runtime_once`, money), "a cleanly completed runtime is reused" (`corrective.6.6`), and three provisioning-recovery cases (`hub.lifecycle.crash_stop_resume_ownership`). The plan and the code disagree, so the safer reading was taken (delete when LocAI retires the runtime) and the question goes to Ty (c).
- The delete paths are the resource paths LocAI already reads (`GET /containers/{id}`, `/sessions/{id}`, `/environments/{id}`, `/interactions/{id}`, plus `/responses/{id}` and `/files/{id}`) sent as DELETE. They were NOT confirmed against provider documentation: a research helper could not reach platform.openai.com, docs.anthropic.com or aistudio.google.com from the build machine. A path a provider does not offer fails visibly as "provider copy not deleted", never as deleted. Question (d).
- Moved test: `tests/provider-wire/execution-environments.ts` (Antigravity fixture). Its fixture matched URLs without the method, so the new DELETE of the stored interaction was counted as a poll read and the later cancel was never reached. The fixture now answers DELETE first; every assertion is unchanged.

**B2. Antigravity decision.** See the section below.

**B3. What the provider keeps, on the consent sheet.** Every lane's consent sheet (`src/components/IssueJobPublishing.tsx`, before enrolling and once enrolled) carries a retention line from `laneRetentionLine`:
- OpenAI: "OpenAI keeps the code and the results: stored responses for 30 days by default, and the container while LocAI may reuse it. LocAI deletes each stored response once it has the result, and the container when it retires it."
- Anthropic: "Anthropic keeps the code and the results in the managed session until it is deleted. LocAI deletes the session, its environment and the uploaded files when it retires the session."
- Each ends "A shorter retention set in the provider's console also applies; LocAI cannot see that setting." Gemini's line (55 days on paid accounts) exists for when it qualifies.
- The line says what LocAI actually does; it does not claim "deletes after use" for the runtime.
- Since the screen was touched, it follows the house rules: the native environment dropdown is now a segmented choice, the consent checkbox is a Toggle, and choosing another provider clears the consent so the approval stays bound to the provider shown (rule 2). The design allowlist shrank by 2.

## Antigravity decision

Antigravity stays OUT of the remote lane, and not because of retention. The lane's capability contract (what `hubExecutionContract` asks of a remote-verified job: shell, Node, file read and write, package install, export, and network limited to an allowlist LocAI sets) and its input (one ZIP archive) were checked against the registry in `executionEnvironment.ts` by new `src/utils/remoteLaneAdmission.ts`. Antigravity lacks exactly two:
1. Network limited to an allowlist LocAI sets (its network is provider-managed).
2. Binary file input (the source transfer is one ZIP archive; it accepts source and text files only).

Ty's rule on retention (make it private if possible, otherwise allow) was therefore not needed. The comment in `scripts/heal/remote-lane.mjs` now says this. OpenAI Hosted Shell and Claude Managed Agent meet the contract.

## New tests (slice B)

- `tests/provider-wire/v6875-provider-copy.ts` (4 proofs): the copies per environment; a failed delete recorded, shown and not retried, on a substituted transport; on the wire through `runProviderExecution`, the stored interaction deleted only after LocAI has the output, then a 500 on delete shown and saved with the result still completed; a retired runtime deleted with a 503 shown. Registered in `V6875_REGRESSIONS`.
- `tests/mounted-ui/v6875-gate6b.tsx` gained 2 proofs: the consent sheet shows each lane's retention line, no native dropdown, and switching provider clears consent; Antigravity admission computed from the contract.

## Test results (slice B, Linux)

- Run by the builder before this bookkeeping: all new proofs pass; `execution-environments`, `hosted-shell-export`, `execution-delivery`, `managed-provisioning-recovery`, `remote-lane-hosted`, `task-scoped-execution`, `v6821-execution-provenance`, `execution-recovery`, `execution-cost-composition`, `workspace-recovery`, `remote-lane-ui`, `remote-lane`, `v6875-gate6a` pass.
- Run alone in the bookkeeping pass, all exit 0: `v6875-provider-copy.ts`, `v6875-gate6b.tsx`, `v6875-gate6b.ts` (hub-execution), `execution-environments.ts`; `node --test scripts/heal/codeMap.test.mjs` 5 of 5.
- **Quick lane** (`npm run test:quick`, against `origin/main`, with the registration): 139 changed files, 25 always-on, 216 change-impact selected, selection 1275 s against the 240 s budget (E4), ran 216, deferred 220. Verdict: `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, E1, E4). Not a pass.` Escalation codes: E1 `src/utils/bench/suites.ts` (it plans against `origin/main`, and this build's diff to it includes earlier non-registration edits); E2 for `scripts/heal/repoIndex.mjs`, `scripts/import-graph.mjs`, `scripts/probe/probes/hub-rows.mjs`, `HubJobPanel.tsx`, `HubJobSettings.tsx`, `HubPackList.tsx`, `HubSayIt.tsx`, `HubShell.tsx`, `src/utils/acceptanceSettle.ts` (432 transitive), `src/utils/hubBoxDefaults.ts`; E3 for `src/utils/budgetErrors.ts` and `src/utils/hub.ts` (265 protected tests); E4 as above; UNCOVERED `scripts/heal/remote-verify/verify.mjs`. No file failed. `tests/live-session/tai-senses.ts` and `v686-mic.ts` logged NOT RUN (no Swift toolchain; need macOS). The new provider-copy test was deferred ("test file changed") and was run alone, above.
- `npx tsc -b --pretty false`: exit 0. Design rules: PASS. Probe tests: 343 of 343. `npm run check:artifacts`: OK.

## Questions for Ty

- (c) Delete a finished task's runtime too (container; Claude session, environment and files), at the cost of the existing "reuse the runtime" promise? Today it is deleted when LocAI retires it; deleting after every run broke five protected tests on reuse and crash recovery.
- (d) The delete paths need one check against the provider docs on a machine that can reach them; a wrong one shows "provider copy not deleted".

## Not verified (slice B, with slice A above)

- A live remote run (Checkpoint 3, after Gate 7).
- A real provider delete.
- Anything on the Mac.
- The look in a real window.
- Note on `/context`: the builder could not run `/context` from inside the session, so the stop rule was not invoked and both slices ran in one session.

## Owner check

```
OWNER CHECK (no spend, about 3 minutes)
 1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI. VM off.
 2. Hub › ＋ New job › Set it up by hand › Create job. Then More › Team › Make contained code job › Stage copy (LocAI). Under the code workspace, the panel "What a remote check receives" shows the pre-ticked folder list. Ty should see a line like "1,855 of 2,000 entries · 21.6 MB" (the count against 2,000 and the size), with "scripts/probe" and "scripts/tai-native" showing only part of their files. Nothing is sent.
 3. Work › any GitHub ticket › Repair with Hub, then in that job More › Team › Make contained code job › Stage copy › "Branch publishing · local lane BLOCKED". With "OpenAI Hosted Shell" chosen, the line under the consent switch reads "OpenAI keeps the code and the results: stored responses for 30 days by default, … LocAI cannot see that setting." Choose "Claude Managed Agent": it reads "Anthropic keeps the code and the results in the managed session until it is deleted. …" and the consent switch turns Off. Do not press "Enable remote-verified lane".
```

# v6.8.7.5 Gate 6b - report (packs and the remote lane)

**Verdict: Gate 6b slice A is built and verified on Linux: there is a code map with no model in it, a pack is a task-sized selection from that map, the remote lane now fits under its entry cap with a default pack, checkpoints may write only inside the pack, and a code job lets only one writing seat run at a time. Slice B is still in progress. NOT RELEASED · NOT QUALIFIED · Linux-verified only; no real provider call; nothing here is owner-Mac acceptance.** Start tip `1cb26c03` (Gate 6a). Slice A code commit `1a879bfb`.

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

## Not verified

- A live remote run (Checkpoint 3, after Gate 7).
- Anything on the Mac.
- The panel's look in a real window.
- The quick lane did not run the two new tests or `codeMap.test.mjs` (deferred by E4); they were run alone, not in the lane.
- Note on `/context`: the builder cannot run `/context` from inside the session (it is a CLI command, not a tool), and the rule forbids estimating, so the 60% stop rule was not invoked and slice B continues in this session.

## Slice B

In progress in the same session; this section is filled in when slice B is pushed.

# v6.8.7.5 Gate 5 - report ("Prove it")

**Verdict: Gate 5 is built and verified on Linux: a pass now says whether it was rehearsed or proven live, live proof asks Ty first, a missing manifest fails in words, the host's own record decides, the page API is one thing, the check driver waits like a person, and a producer can check its own work. NOT RELEASED · NOT QUALIFIED · Linux-verified only; the screen was exercised by mounted tests in a DOM without layout, not looked at in a real window. Nothing here is owner-Mac acceptance.** No real Grok call was made. Next is Checkpoint 2: chess (`hub-chess`) on the Mac.

The four causes the planner named (C1 to C4) each got one fix.

## What changed, by item

**5.1 Two words** (new `src/utils/hubProof.ts`).
- Rehearsed: passed on the stand-in host, $0. Proven live: passed against Ty's real accounts.
- A host-script pass carries one of the two words in the thread (instead of "Pass"), on the result card and on the Ledger tab ("Success criteria: 2 proven live · 5 rehearsed · 1 not proven").
- A criterion the Lead marks evidenceKind "runtime" (it depends on a live model or tool call) is not passed on rehearsal alone. It reads "Not proven" with the reason, and it is not a pass.
- A pass during which a live call was refused is also not a pass.
- Criteria a reviewer judged carry neither word.

**5.2 Live proof with consent (C2).** When the plan names a model outside the crew, the first press of Go (on the sticky row and in the plan reply) shows "Proving this live will call <model>, at most $0.25." with "Approve and Go" and "Go without live proof".
- The answer is stored against the exact plan fingerprint. A new plan asks again.
- Approved models that Squad can select join the acceptance host's allowed list, each through a tool-less, read-only seat with its own $0.25 wallet.
- Not selectable reads "Not proven: <model> isn't available on your accounts". Declined reads "Not proven: you chose to go without live proof".

**5.3 The manifest (C1).** A `locai.runtime.json` without a "capabilities" list is invalid in verification, with the reason in words. Every producer whose plan declares host abilities is handed the exact file text.
- One deliberate exception, and a question for Ty: a revision saved BEFORE this build keeps the model access it had when opened in the viewer (its saving was already refused). The builder took the safer reading rather than switch off Ty's existing chess artifact.

**5.4 Judged by what the host recorded (C1).** The rehearsal runs the page. Any call the host refused as undeclared fails the check in plain words, however the page wrote the call (a helper such as `locai().state.write` is caught).
- A page with no manifest is still run. If it asks the host for anything, that fails.
- `usedRuntimeCapabilities` remains a hint.
- The acceptance check applies the same rule per criterion.

**5.5 One page API (C3).** One goal changed in `src/data/benchmarks.ts`: "Tiny stateful website" now names `window.locai.state.read()` / `window.locai.state.write(state)` and tells the worker to write `locai.runtime.json` as given. That benchmark now carries the manifest { capabilities: ["state.read","state.write"] } for the producer. No other goal named `window.locaiArtifact`.

**5.6 The driver waits like a person (C4).**
- After a load and each reload, steps start only when the page has settled (no host call in flight, the page quiet for a moment; at most 1.5 s).
- A click or type waits for its control to exist and be enabled. It fails with "control stayed disabled" or "is missing".
- An assertion is retried for about 1.5 s. The script's own `withinMs` still wins.
- While a host call is in flight (a live model answering), the driver keeps waiting, at most 45 s. One loaded frame is capped at 75 s (was 12 s). All waits are finite.

**5.7 `check_my_work`** (new `src/utils/hubSelfCheck.ts`). A producer tool that runs the task's own checks free (no reviewer, no live model, nothing recorded on the job) and returns the failures. At most three times per turn. It is not offered on code jobs (they have `workspace_run_check`) or to read-only members.

**5.8 Evidence.** Each acceptance line in the thread can show its steps and what the host observed. "Watch this check" opens the artifact and replays the check's steps in the viewer at human speed (new `src/utils/artifactReplay.ts`), with the step named above the page.
- It is a look, not a verdict. It drives the real page, so it may save state or ask permission for a model call.
- The replay itself was tested only at the store and program level, not in a real window.

**5.9 Probe stage `hub-chess`** (`scripts/probe/probes/hub-chess-build.mjs`, `hub-chess-play.mjs`; rows in `src/utils/hubProbeRows.ts`; `docs/PROBE_KIT.md` updated). Two parts, one y each, numbers and flags only.
- build reads the job's counts, including openWorst and the open kinds during the run.
- play passes only if a live model call completed. It carries the first-open counts (stage height changes, frame size reports, scrollbar toggles in the first five seconds).
- The flicker Hold (item 11) is measured only. Nothing was changed for it.

## New and moved tests

- New: `tests/artifact-runtime/v6875-prove-it.ts` (registered). It covers: a slow-start page passes and a never-enabled control fails with "control stayed disabled"; a slow model reply is waited for; a rehearsed pass is labelled; a live-dependent line refuses without consent and when unavailable; a manifest without saving rights fails with the reason; the helper-style call is caught; Go shows the model and records the answer bound to the plan; `check_my_work` three times; Watch's store and program; the benchmark goal.
- New: `scripts/probe/hub-chess.test.mjs`, 6 tests.
- The chess benchmark canaries (`tests/benchmark-canaries/chess-vs-grok.ts` and `chess-owner-path.ts`) pass on this tip.
- Moved: `tests/benchmark-canaries/runtime-verifier-truth.tsx`. Two fixture manifests that declared only model.invoke now carry "capabilities": ["model.invoke"] (required by 5.3). What the test asserts is unchanged.

## Test results (Linux)

Run on the code tip `5f0b5ae2`. These are the same runs reported in GATE_4.
- **Files run one by one**: 207 of 207 passed (see GATE_4 for the folders). None was flaky under load.
- `v6875-prove-it.ts`, `chess-vs-grok.ts`, `chess-owner-path.ts` and `runtime-verifier-truth.tsx` are among those 207 and passed.
- `npx tsc -b --pretty false`: clean. `node scripts/check-design-rules.mjs`: PASS. `node --test scripts/probe/*.test.mjs`: 343 pass, 0 fail.
- **Quick lane: ESCALATED, not a pass.** 97 changed files; E1 (suites.ts registration), E2 (five files with no direct test), E3 (`hub.ts`, 265 protected tests selected), E4 (719 s over a 240 s budget; 215 ran, 83 deferred). Every test that ran passed. Only the known Swift "NOT RUN" lines failed (`tests/live-session/tai-senses.ts` and the mic picker); `tests/live-session/v686-mic.ts` is NOT RUN (macOS).
- **Sandbox CI** (self-hosted Mac, NOT release): the run on tip `5f0b5ae2` showed "success" (read only). Not owner acceptance.

## Not verified

- Anything on the Mac.
- A real Grok call.
- The look of the screen in a real window.
- The replay ("Watch this check") in a real window.
- Whether a real Lead marks live-dependent criteria as "runtime". If it does not, such a line can read "Rehearsed" rather than "Not proven", unless the host recorded a refused call.

## Questions for Ty

1. Saved revisions without a "capabilities" list keep their model access in the viewer. Keep that, or switch it off?
2. With no jobs at all, the hand set-up shows first. Make the box the first screen?

## Holds

- **Item 11** (first-open flicker of the chess artifact): HOLD, now measured by `hub-chess` play; nothing was changed for it.

## Untouched

Workflows, the milestone grid, the quick lane's selection, `docs/TEST_DISPOSITION.md`.

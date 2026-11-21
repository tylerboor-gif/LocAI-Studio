# v6.8.8 Block P, P1b: Apple's Dynamic Profiles and the turn judgement - report

**Gate.** Gate P1b (plan amendment 1, section 6.4 P1). Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled in the Linux container; the sandbox Mac compiles LocAI Senses on push, and the `afm-3` programs compile only on Ty's Mac.

**Status: item 0 pushed first (this section). Items 1 to 5 follow in later pushes on the same branch.**

## Item 0: which Permissive route works (probe part `afm3-permissive-split`)

- **Cause.** Stage `afm-3` part `afm3-permissive-profile` hung on Ty's Mac (RUN_TIMED_OUT at 90 s on `d41f15ae`). The program asked both variants and wrote its result only at the end, so the receipt could not say which one hung, or where.
- **Change.** One new part in stage `afm-3`, after the old one: `afm3-permissive-split`. No owner step, no spend. Four small programs, each compiled and run by itself with its own 20 s limit. Each writes its result line before it opens the session, before every ask and after it, so a hang names the ask it hung in.
  - `profileBare`: `Profile { Instructions }.model(permissive)`, no tools. One plain ask.
  - `profileTool`: the same with one stub tool. A plain ask, then an ask that needs the tool.
  - `dynamicBare`: `LanguageModelSession(model: permissive, dynamicInstructions:)`, whose conditional instruction block is off for the first ask and on for the second.
  - `dynamicTool`: as `dynamicBare`, and the conditional block also carries the stub tool. A third ask needs the tool.
- **Beyond the brief (one variant).** The brief named three variants; `dynamicTool` is a fourth. A dynamic-instructions route for item 1 has to carry tools, and without this variant that would be built unproven.
- **Spellings not yet proven on Ty's SDK** (from Apple's "Composing dynamic sessions with instructions and profiles" and the `LanguageModelSession` reference): `struct X: DynamicInstructions { var body: some DynamicInstructions { ... } }` with a plain `if`, and `init(model:dynamicInstructions:history:)`. The reference lists `history:`; Apple's article leaves it out. Both spellings are tried in order (`<variant>SpellingUsed` 1 or 2). A variant that does not compile is named with the compiler's first error, and the others still run.
- **Receipt.** Per variant: `<variant>Compiled`, `<variant>Opened`, `<variant>TimedOut`, `<variant>Pass`, `<variant>RunMs`; per ask `<variant><Ask>Answered`, `<variant><Ask>FirstMs` (first-word time), `<variant><Ask>Correct`; `<variant>ToolCalls`; error codes as numbers. When not everything passes, detail carries one word per variant: `PASS`, `TIMED_OUT_OPENING`, `TIMED_OUT_IN_<ASK>`, `ERROR_IN_<ASK>` (with the error's type, case and domain), `STOPPED_IN_<ASK>`, `RUN_EXIT_<n>`, `DOES_NOT_COMPILE`.
- **Step codes.** `ALL_FOUR_WORK` (pass). Otherwise the step reads **fail** and its code says which route item 1 can be built on: `BOTH_ROUTES_WORK`, `PROFILE_ROUTE_WORKS_ONLY`, `DYNAMIC_INSTRUCTIONS_ROUTE_WORKS_ONLY`, `BOTH_WORK_WITHOUT_TOOLS_ONLY`, `PROFILE_WORKS_WITHOUT_TOOLS_ONLY`, `DYNAMIC_INSTRUCTIONS_WORK_WITHOUT_TOOLS_ONLY`, `NO_PERMISSIVE_ROUTE_WORKS`. A "fail" here is still the answer the build needs. Not run: `PLATFORM`, `SDK_27_REQUIRED`, `AFM_UNAVAILABLE`, `MACOS_27_REQUIRED`.
- **Length.** Not measurable on Linux. From the parts: four to six compiles and four runs of at most 20 s each, so under 3 minutes unless the compiler itself is slow. The receipt's `durationMs` gives the measured length.
- **Files.** `scripts/probe/probes/afm3-lib.mjs` (`permissiveSplitPrograms`), `afm3-steps.mjs` (`runPermissiveSplit`, `splitVerdict`, `judgeSplit`), `afm3-permissive-split.mjs`, `scripts/probe/probe-list.json`; `afm2-lib.mjs` `compileAndRun` also returns `timedOut` and `exit`.
- **Tests.** `scripts/probe/afm-3.test.mjs`, three new script tests (15 in all, all pass): the four programs and their spellings; a verdict per variant and the route they prove; a fake Mac where one variant hangs and one spelling does not compile.

### Ty's step for item 0 (no spend, no speaking, under 3 minutes)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Terminal, LocAI-Studio folder: `npm run probe -- --stage afm-3 --only afm3-permissive-split --sha <tip>`
3. Paste the receipt (or its comment number on issue #101) into the P1b session. The other parts read NOT_SELECTED; that is expected with `--only`.

## Verification (item 0 push)

Linux container, before the push:
- `npm run test:quick -- --pre-push`: PRE-PUSH PASS, the boot check (its build includes the typecheck) and 203 test files (2 NOT RUN, need macOS: `tai-senses.ts`, `v686-mic.ts`); 404 left to the push (sandbox-ci). For the milestone run it lists the same entries as P1a and M2 (E1 `suites.ts` against `origin/main`, UNCOVERED `boot-check.mjs` and the three layout tests' `entry.tsx`).
- `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS.
- `node --test scripts/probe/afm-3.test.mjs`: 15 pass. `afm-2.test.mjs` and `probe.test.mjs`: 128 pass.
- Swift: the four programs are not compiled anywhere until Ty runs the step.

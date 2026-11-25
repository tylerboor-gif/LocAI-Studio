# v6.8.8.2 "Sleep" - in progress

**NOT RELEASED.** Branch `claude/gifted-mayer-yywhg7`, from `main` at `90b04da1`. Plan: [PLAN](docs/build-contract/v6.8.8.2/PLAN.md).

## Status

- Gate A (measure PCC through `fm serve`) built, plus A1b (PCC through Terminal, after Ty's 11-25 `pcc-1` got 503 "not available in this context" on every call): [GATE_A](docs/build-contract/v6.8.8.2/GATE_A.md).
- Gate C (leftovers) built; Ty's `c1-decide` in, question 7 answered (no change): [GATE_C](docs/build-contract/v6.8.8.2/GATE_C.md).
- Changes from Ty's 11-25 note: PLAN.md, "Changes after Gates A and C".

## Next

1. Ty: pull, restart LocAI with `npm run dev` in Terminal, re-run `pcc-1` and "Check-up · Private cloud" (GATE_A.md, "Ty's check"). Allow Terminal control if macOS asks.
2. Builder, meanwhile: Gate E, and the parts of Gate D that do not need the deep brain (D2: PCC when reachable, else AFM).
3. Builder: fill GATE_A.md's "Which way worked" from the receipt. Gate B only once a `pcc-1` passes the stop rule.

## Questions for Ty

In each gate report under "Questions for Ty"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN and the gate reports. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push.

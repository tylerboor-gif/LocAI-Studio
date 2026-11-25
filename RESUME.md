# v6.8.8.2 "Sleep" - in progress

**NOT RELEASED.** Branch `claude/gifted-mayer-yywhg7`, from `main` at `90b04da1`. Plan: [PLAN](docs/build-contract/v6.8.8.2/PLAN.md).

## Status

- Gate A (measure PCC through `fm serve`) built, plus A1b (PCC through Terminal, after Ty's 11-25 `pcc-1` got 503 "not available in this context" on every call): [GATE_A](docs/build-contract/v6.8.8.2/GATE_A.md).
- Gate C (leftovers) built; Ty's `c1-decide` in, question 7 answered (no change): [GATE_C](docs/build-contract/v6.8.8.2/GATE_C.md).
- Gate B (the private cloud in the deep seat): built: [GATE_B](docs/build-contract/v6.8.8.2/GATE_B.md).
- Gate D (sleep pass) and Gate E (delivery): first slices built: [GATE_D](docs/build-contract/v6.8.8.2/GATE_D.md), [GATE_E](docs/build-contract/v6.8.8.2/GATE_E.md).
- Changes from Ty's 11-25 note: PLAN.md, "Changes after Gates A and C".

## Next

1. Ty: `pcc-1` on `c2f7a714` passed (8 of 8; the Terminal window route). Still to send: "Check-up · Private cloud".
2. Builder, meanwhile: the rest of Gate D (D4 what fits the turn; D5 mining; D6 replay; D7 pins, lessons, watchdog) and Gate E (E2 "what's waiting?" by the typed decision; E3 Save this; E4 Help).
3. Ty: Gate B's check (GATE_B.md, about 10 minutes): deep turns on the private cloud, a look on Qwen, `pcc-1` again for Qwen's cold load.

## Questions for Ty

In each gate report under "Questions for Ty"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN and the gate reports. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push.

# v6.8.8.2 "Sleep" - in progress

**NOT RELEASED.** Branch `claude/gifted-mayer-yywhg7`, from `main` at `90b04da1`. Plan: [PLAN](docs/build-contract/v6.8.8.2/PLAN.md).

## Status

- Gates A, B and C built; Ty's 11-25 results on `f7101dbb` are in (PLAN.md, "Changes after Gate B").
- After Gate B: B6–B10 and fixes F1–F6 built: [GATE_B](docs/build-contract/v6.8.8.2/GATE_B.md), "After Gate B".
- Gate E's E1–E3 redone on Ty's design notes: [GATE_E](docs/build-contract/v6.8.8.2/GATE_E.md).
- Gate D first slice: [GATE_D](docs/build-contract/v6.8.8.2/GATE_D.md).
- U1–U5 and D4–D7 built ([GATE_E](docs/build-contract/v6.8.8.2/GATE_E.md), [GATE_D](docs/build-contract/v6.8.8.2/GATE_D.md)). Left: Gate E's E2 "what's waiting?", E3 Save this, E4 Help; then Ty's verification pass; then the close by a Sonnet session.
- Ty's 11-25 check on `31d8c065`: R1–R7 built ([GATE_B](docs/build-contract/v6.8.8.2/GATE_B.md), "After the 31d8c065 check").

## Next

1. Builder: Gate E's UI notes U1–U5; Gate D (D4 what fits the turn, D5 mining, D6 replay, D7 pins, lessons, watchdog); Gate E ("what's waiting?" by the typed decision, Save this, Help).
2. Ty: one verification pass on the full SHA (listed in the session report and the last gate report).
3. Then the close, by a Sonnet session after Ty's results.

## Questions for Ty

In each gate report under "Questions for Ty"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN and the gate reports. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push.

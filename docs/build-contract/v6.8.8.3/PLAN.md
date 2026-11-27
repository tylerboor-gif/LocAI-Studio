# v6.8.8.3 plan (Gate 0 kickoff; the rest of .3's plan follows when Ty gives it)

Status: Ty's Gate 0 kickoff (11-27) is the only part of the plan so far. When he gives the rest, it is added to this file.

## Base

- Base: `main` at `7ada15d6` (v6.8.8.2 "Sleep", merged 11-27).
- Branch: `claude/adoring-mccarthy-efele7`.
- Starting point: v6.8.8.2 CLOSEOUT's "Carried to v6.8.8.3" (`docs/build-contract/v6.8.8.2/CLOSEOUT.md`).

## Gate 0

Gate 0 changes no UI and adds no features. Four parts, then it closes:

- G0.1: fix the `sleep-1` probe's receipt.
- G0.2: two sleep-efficiency bugs from Ty's overnight data (failed lessons re-drafted every pass, spending the private cloud's calls; learning with no new turns), plus the intent `unknown`.
- G0.3: the Mac diagnostics stage `g0` (memory life, sleep learning, cut-offs, activity stuck, hands-0). Counts and codes only.
- G0.4: the code inventory (nine items).
- G0.5: close Gate 0 and stop. No .3 gate starts before Ty's plan.

## Who does what

- House rules 17 and 18 (`docs/HOUSE_RULES.md`): Opus writes code and reviews diffs; Sonnet runs tests, writes tests and paperwork, and reads CI.
- Testing rule as in `RESUME.md`: fix first, run only touched tests between fixes, never run the full selection in the container.
- Never merge. Never claim owner-Mac results from Linux.

## Reports

- [GATE_0](GATE_0.md)
- [GATE_0_INVENTORY](GATE_0_INVENTORY.md)

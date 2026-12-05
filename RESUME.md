# v6.8.8.6 "Errand": session 1 in progress (NOT RELEASED)

## Ty's steps

None yet. Session 1 is being built; its steps (pull and restart, `turn-1` with the Smart Turn trial on, `notify-0`, a look at the rail and both orbs) are written here at the end of the session.

## Questions for Ty

None open yet. Each gate report carries its own questions with the builder's default.

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939` (v6.8.8.5 "Intake", merged as PR #124). Branch `claude/exciting-lovelace-bouhrn`.
- Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md) (locked by Ty, 12-05). Session 1's kickoff: [SESSION_1](docs/build-contract/v6.8.8.6/SESSION_1.md).
- Session 1: Gate 0 (a CI lane that can be trusted), Gate R (her settings rail in Ty's order), Gate V (she shows what she is doing). Gate by gate: [BUILD_STATE](BUILD_STATE.md).

## Carried

From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Never the quick lane in the container; the CI Mac is the lane. Gate pushes in session 1 carry `[skip ci]`; the session's last push does not.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract

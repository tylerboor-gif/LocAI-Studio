# LocAI build authority

Read `docs/HOUSE_RULES.md` first; it wins. The last closed build is v6.8.8
"TIA" (merged to `main` at `8fd27e4`): see `docs/build-contract/v6.8.8/`
(`CLOSEOUT.md`, and the locked plan and Amendment 1 beside it). The current
build is v6.8.8.1: its plan is `docs/build-contract/v6.8.8.1/PLAN.md`; follow
it, the plan is the kickoff. Its testing rule (PLAN.md, "Testing rule") is
binding: fix first, run only touched tests between fixes, never run the full
selection in the container. Older build folders and v6.8.8's
superseded gate reports are on the archive branch
`archive/build-contracts-to-v6.8.8`, same paths. Also read `docs/TESTING.md`,
`docs/DESIGN_RULES.md`, and `docs/PROBE_KIT.md` before changes. Never read
`src/utils/hub.ts` whole; open the functions your gate names.

Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Work on a development
branch, push bounded verified slices, and preserve owner checkpoints. Never
dispatch the milestone grid, merge, or claim owner-Mac acceptance from Linux.

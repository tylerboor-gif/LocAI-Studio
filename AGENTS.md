# LocAI build authority

Read `docs/HOUSE_RULES.md` first; it wins. The last closed build is v6.8.8
"TIA": see `docs/build-contract/v6.8.8/` (`CLOSEOUT.md`, and the locked plan
and Amendment 1 beside it). The next build's plan is not written yet; when it
is, follow it and the kickoff for your gate. Older build folders and v6.8.8's
superseded gate reports are on the archive branch
`archive/build-contracts-to-v6.8.8`, same paths. Also read `docs/TESTING.md`,
`docs/DESIGN_RULES.md`, and `docs/PROBE_KIT.md` before changes. Never read
`src/utils/hub.ts` whole; open the functions your gate names.

Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Work on a development
branch, push bounded verified slices, and preserve owner checkpoints. Never
dispatch the milestone grid, merge, or claim owner-Mac acceptance from Linux.
